# -*- coding: utf-8 -*-
"""Свой сервер для сетевой игры (режим «По IP»).

Хост запускает его у себя (кнопка «Я хост» в окне сети), его страница подключается к ws://127.0.0.1:ПОРТ,
гость — к ws://<IP хоста>:ПОРТ. Сервер ничего не считает: держит комнаты и пересылает сообщения между игроками.
Ведёт себя как Photon (места выпавших держатся TTL, те же коды ошибок), поэтому net.js с ним работает так же.

Тот же файл можно запустить отдельно на своём компьютере с Linux или на арендованном сервере:
    python3 netrelay.py 47800
Только стандартная библиотека Python, ничего ставить не нужно.
"""
import asyncio, base64, hashlib, ipaddress, json, re, socket, struct, sys, threading, time, urllib.error, urllib.parse, urllib.request

PORT = 47800
GUID = b'258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
MAX_MSG = 1 << 20          # 1 МБ на сообщение — с запасом (состояние машины идёт кусками по 8 КБ)
MAX_CONN = 32


class Conn:
    def __init__(self, w, addr):
        self.w = w; self.addr = addr; self.uid = ''; self.nick = ''; self.room = None; self.nr = 0; self.alive = True

    def send(self, obj):
        if not self.alive:
            return
        data = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        n = len(data)
        hdr = bytes([0x81, n]) if n < 126 else bytes([0x81, 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x81, 127]) + struct.pack('>Q', n)
        try:
            self.w.write(hdr + data)
            if self.w.transport.get_write_buffer_size() > 8 << 20:      # гость не успевает принимать — рвём
                self.close()
        except Exception:
            self.close()

    def close(self):
        if self.alive:
            self.alive = False
            try:
                self.w.close()
            except Exception:
                pass


class Relay:
    def __init__(self, port=PORT, log=None):
        self.port = port; self.log = log or (lambda m: None)
        self.rooms = {}          # код → {props, ttl, max, actors: {uid: {conn, nr, nick, active, gen}}, next}
        self.conns = set()
        self.loop = None; self.server = None; self.thread = None; self.error = ''

    # ---------- комнаты ----------
    def room_list(self):
        return [{'name': c, 'n': len(r['actors']), 'props': r['props']} for c, r in self.rooms.items()]

    def bcast_rooms(self):
        lst = self.room_list()
        for c in list(self.conns):
            c.send({'op': 'rooms', 'list': lst})

    def others(self, r, uid):
        return [a['conn'] for u, a in r['actors'].items() if u != uid and a['active'] and a['conn']]

    def actor_of(self, c):
        r = self.rooms.get(c.room) if c.room else None
        if r and c.uid in r['actors'] and r['actors'][c.uid]['conn'] is c:
            return r, r['actors'][c.uid]
        return None, None

    def on_msg(self, c, m):
        op = m.get('op')
        if op == 'hb':
            return
        if op == 'ev':
            r, a = self.actor_of(c)
            if a and a['active']:
                out = {'op': 'ev', 'ev': m.get('ev'), 'd': m.get('d'), 'from': a['nr']}
                for o in self.others(r, c.uid):
                    o.send(out)
            return
        if op == 'hello':
            c.uid = str(m.get('uid') or ('u%d' % id(c)))[:64]; c.nick = str(m.get('nick') or '')[:40]
            c.send({'op': 'hello', 'rooms': self.room_list(), 'v': 1})
            return
        if op == 'name':
            c.nick = str(m.get('nick') or '')[:40]
            return
        req = 'create' if op == 'create' else 'join'
        err = lambda code, msg: c.send({'op': 'err', 'err': code, 'msg': msg, 'req': req})
        if op == 'create':
            code = str(m.get('code') or '')[:16]
            if not code or code in self.rooms:
                return err(32766, 'комната с таким номером уже есть')
            if len(self.rooms) >= 16:
                return err(32765, 'слишком много комнат')
            self.leave(c)
            r = {'props': m.get('props') or {}, 'ttl': int(m.get('ttl') or 0), 'max': max(1, min(8, int(m.get('max') or 2))), 'actors': {}, 'next': 1}
            self.rooms[code] = r
            self.enter(c, code, r, True)
            self.bcast_rooms()
        elif op == 'join':
            code = str(m.get('code') or '')[:16]
            r = self.rooms.get(code)
            if not r:
                return err(32758, 'комнаты нет')
            a = r['actors'].get(c.uid)
            if m.get('rejoin'):
                if not a:
                    return err(32748, 'места нет')
                old = a['conn']
                if a['active'] and old is not None and old is not c:   # старое соединение ещё не умерло — забираем место
                    old.room = None; old.close()
                a['active'] = True; a['conn'] = c; a['gen'] += 1; c.room = code; c.nr = a['nr']
                c.send({'op': 'joined', 'code': code, 'props': r['props'], 'nr': a['nr'], 'n': len(r['actors'])})
                for o in self.others(r, c.uid):
                    o.send({'op': 'aj', 'nr': a['nr'], 'n': len(r['actors'])})
            else:
                if a:
                    return err(32749 if not a['active'] else 32746, 'место уже занято вами')
                if len(r['actors']) >= r['max']:
                    return err(32765, 'комната полная')
                self.enter(c, code, r, False)
                self.bcast_rooms()
        elif op == 'leave':
            self.leave(c)

    def enter(self, c, code, r, created):
        nr = r['next']; r['next'] += 1
        r['actors'][c.uid] = {'conn': c, 'nr': nr, 'nick': c.nick, 'active': True, 'gen': 0}
        c.room = code; c.nr = nr
        n = len(r['actors'])
        c.send({'op': 'joined', 'code': code, 'props': r['props'], 'nr': nr, 'n': n, 'created': created})
        for o in self.others(r, c.uid):
            o.send({'op': 'aj', 'nr': nr, 'n': n})

    def leave(self, c):
        """Ушёл по своей воле — место освобождается сразу."""
        r, a = self.actor_of(c)
        if not a:
            c.room = None; return
        code = c.room; del r['actors'][c.uid]; c.room = None
        n = len(r['actors'])
        for o in self.others(r, c.uid):
            o.send({'op': 'al', 'nr': a['nr'], 'n': n})
        if not any(x['active'] for x in r['actors'].values()):
            self.rooms.pop(code, None)
        self.bcast_rooms()

    def drop(self, c):
        """Связь пропала — место держим TTL мс, второй видит «выпал»."""
        r, a = self.actor_of(c)
        if not a:
            return
        code = c.room
        if r['ttl'] <= 0:
            self.leave(c); return
        a['active'] = False; a['conn'] = None; a['gen'] += 1
        for o in self.others(r, c.uid):
            o.send({'op': 'as', 'nr': a['nr']})
        self.loop.call_later(r['ttl'] / 1000, self.expire, code, c.uid, a['gen'])

    def expire(self, code, uid, gen):
        r = self.rooms.get(code)
        if not r or uid not in r['actors']:
            return
        a = r['actors'][uid]
        if a['active'] or a['gen'] != gen:
            return
        del r['actors'][uid]
        n = len(r['actors'])
        for o in self.others(r, uid):
            o.send({'op': 'al', 'nr': a['nr'], 'n': n})
        if not any(x['active'] for x in r['actors'].values()):
            self.rooms.pop(code, None)
        self.bcast_rooms()

    # ---------- WebSocket вручную (без сторонних библиотек) ----------
    async def handle(self, reader, writer):
        addr = writer.get_extra_info('peername')
        try:
            writer.get_extra_info('socket').setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)   # без задержки Нейгла
        except Exception:
            pass
        c = None
        try:
            head = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 10)
            lines = head.decode('latin-1').split('\r\n')
            hdr = {}
            for ln in lines[1:]:
                if ':' in ln:
                    k, v = ln.split(':', 1); hdr[k.strip().lower()] = v.strip()
            key = hdr.get('sec-websocket-key')
            if not key or 'websocket' not in hdr.get('upgrade', '').lower():
                # обычный браузер: http://IP:порт — проверка, что порт открыт
                body = ('Spectra Lumen ZX: сервер сетевой игры работает (порт %d). Комнат: %d.\n' % (self.port, len(self.rooms))).encode('utf-8')
                writer.write(b'HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: %d\r\nConnection: close\r\n\r\n' % len(body) + body)
                await writer.drain(); writer.close(); return
            if len(self.conns) >= MAX_CONN:
                writer.write(b'HTTP/1.1 503 Busy\r\nContent-Length: 0\r\n\r\n'); await writer.drain(); writer.close(); return
            acc = base64.b64encode(hashlib.sha1(key.encode('latin-1') + GUID).digest())
            writer.write(b'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + b'\r\n\r\n')
            c = Conn(writer, addr); self.conns.add(c)
            last = time.monotonic(); buf = b''
            while c.alive:
                try:
                    h = await asyncio.wait_for(reader.readexactly(2), 9)    # клиент шлёт «я тут» каждые 2 с
                except asyncio.TimeoutError:
                    break
                op = h[0] & 0x0F; fin = h[0] & 0x80; ln = h[1] & 0x7F; masked = h[1] & 0x80
                if ln == 126:
                    ln = struct.unpack('>H', await asyncio.wait_for(reader.readexactly(2), 9))[0]
                elif ln == 127:
                    ln = struct.unpack('>Q', await asyncio.wait_for(reader.readexactly(8), 9))[0]
                if ln > MAX_MSG:
                    break
                mask = await asyncio.wait_for(reader.readexactly(4), 9) if masked else None
                data = await asyncio.wait_for(reader.readexactly(ln), 9) if ln else b''
                if mask:
                    data = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
                if op == 8:                       # закрыть
                    break
                if op == 9:                       # ping → pong
                    p = data[:125]
                    writer.write(bytes([0x8A, len(p)]) + p)
                    continue
                if op == 10:
                    continue
                buf += data
                if len(buf) > MAX_MSG:
                    break
                if not fin:
                    continue
                msg, buf = buf, b''
                if time.monotonic() - last > 2:
                    last = time.monotonic(); c.send({'op': 'hb'})
                try:
                    m = json.loads(msg.decode('utf-8'))
                except Exception:
                    continue
                if isinstance(m, dict):
                    if m.get('op') == 'hb':
                        last = time.monotonic(); c.send({'op': 'hb'})
                    else:
                        self.on_msg(c, m)
        except (asyncio.IncompleteReadError, ConnectionError, asyncio.TimeoutError, asyncio.LimitOverrunError, OSError):
            pass
        except Exception as e:
            self.log('netrelay: %r' % e)
        finally:
            if c:
                self.conns.discard(c)
                if c.alive or c.room:
                    c.alive = False
                    self.drop(c)
            try:
                writer.close()
            except Exception:
                pass

    # ---------- запуск ----------
    async def _main(self, ready):
        try:
            self.server = await asyncio.start_server(self.handle, host=None, port=self.port)   # все адреса (IPv4 и IPv6)
        except OSError as e:
            busy = e.errno in (98, 48, 10048) or 'in use' in str(e)
            self.error = ('порт %d уже занят — его держит другая программа или вторая копия эмулятора' % self.port) if busy \
                else 'порт %d недоступен (%s)' % (self.port, e.strerror or e)
            ready.set(); return
        ready.set()
        try:
            async with self.server:
                await self.server.serve_forever()
        except asyncio.CancelledError:
            pass

    def start(self):
        """Запустить в фоновом потоке. Возвращает '' или текст ошибки."""
        ready = threading.Event()

        def run():
            loop = asyncio.new_event_loop()
            self.loop = loop
            asyncio.set_event_loop(loop)
            try:
                loop.run_until_complete(self._main(ready))
            except asyncio.CancelledError:          # остановили — это нормально
                pass
            except Exception as e:
                self.error = self.error or str(e); ready.set()
            finally:
                try:
                    pending = asyncio.all_tasks(loop)
                    for t in pending:
                        t.cancel()
                    if pending:
                        loop.run_until_complete(asyncio.gather(*pending, return_exceptions=True))
                except Exception:
                    pass
                try:
                    loop.close()
                except Exception:
                    pass
                self.server = None
                self.loop = None
        self.thread = threading.Thread(target=run, daemon=True)
        self.thread.start()
        ready.wait(5)
        return self.error

    def stop(self):
        loop = self.loop
        srv = self.server
        if loop and not loop.is_closed():
            def _s():
                for c in list(self.conns):
                    c.close()
                if srv:
                    srv.close()
            try:
                loop.call_soon_threadsafe(_s)
            except RuntimeError:
                pass
        th = self.thread
        if th and th.is_alive() and th is not threading.current_thread():
            th.join(timeout=2.0)
        self.thread = None

    @property
    def running(self):
        srv = self.server
        return bool(srv) and not self.error and srv.is_serving()


# ---------- адреса: внешний IP, адреса в локальной сети, проброс порта на роутере (UPnP) ----------
def is_gray(ip):
    """Серый адрес: локальная сеть или NAT провайдера (100.64/10) — из интернета до него не достучаться."""
    try:
        a = ipaddress.ip_address(ip)
        return a.is_private or a in ipaddress.ip_network('100.64.0.0/10') or a.is_loopback or a.is_link_local
    except ValueError:
        return True


def external_ip():
    for url in ('https://api.ipify.org', 'https://ipv4.icanhazip.com', 'https://ifconfig.me/ip', 'https://checkip.amazonaws.com'):
        try:
            with urllib.request.urlopen(url, timeout=4) as resp:
                s = resp.read().decode('ascii', 'replace').strip()
            ipaddress.IPv4Address(s)
            return s
        except Exception:
            pass
    return ''


def lan_ips():
    out = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(('8.8.8.8', 53))
            out.append(s.getsockname()[0])
    except Exception:
        pass
    try:
        for x in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = x[4][0]
            if ip not in out and not ip.startswith('127.'):
                out.append(ip)
    except Exception:
        pass
    return out


class Upnp:
    """Проброс порта на роутере по UPnP: SSDP-поиск роутера, затем SOAP-запрос AddPortMapping."""
    def __init__(self):
        self.url = ''; self.st = ''; self.lan = ''; self.port = 0

    def _find(self):
        msg = 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: %s\r\n\r\n'
        sts = ['urn:schemas-upnp-org:device:InternetGatewayDevice:1', 'urn:schemas-upnp-org:device:InternetGatewayDevice:2',
               'urn:schemas-upnp-org:service:WANIPConnection:1', 'urn:schemas-upnp-org:service:WANPPPConnection:1']
        locs = []
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP) as s:
            s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
            s.settimeout(0.5)
            for st in sts:
                s.sendto((msg % st).encode(), ('239.255.255.250', 1900))
            end = time.time() + 2.5
            while time.time() < end:
                try:
                    data = s.recv(4096).decode('latin-1', 'replace')
                except socket.timeout:
                    continue
                m = re.search(r'^location:\s*(\S+)', data, re.I | re.M)
                if m and m.group(1) not in locs:
                    locs.append(m.group(1))
        for loc in locs:
            try:
                with urllib.request.urlopen(loc, timeout=3) as resp:
                    xml = resp.read().decode('utf-8', 'replace')
            except Exception:
                continue
            base = (re.search(r'<URLBase>\s*([^<\s]+)\s*</URLBase>', xml) or [None, loc])[1]
            for blk in re.findall(r'<service>(.*?)</service>', xml, re.S):
                st = re.search(r'<serviceType>\s*([^<\s]+)', blk); cu = re.search(r'<controlURL>\s*([^<\s]+)', blk)
                if st and cu and ('WANIPConnection' in st.group(1) or 'WANPPPConnection' in st.group(1)):
                    self.url = urllib.parse.urljoin(base, cu.group(1)); self.st = st.group(1)
                    host = urllib.parse.urlparse(self.url).hostname
                    try:
                        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as u:
                            u.connect((host, 1900))
                            self.lan = u.getsockname()[0]
                    except Exception:
                        pass
                    return True
        return False

    def _soap(self, action, args):
        body = ''.join('<%s>%s</%s>' % (k, v, k) for k, v in args)
        env = ('<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
               's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:%s xmlns:u="%s">%s</u:%s></s:Body></s:Envelope>'
               % (action, self.st, body, action))
        rq = urllib.request.Request(self.url, env.encode(), {'Content-Type': 'text/xml; charset="utf-8"', 'SOAPAction': '"%s#%s"' % (self.st, action)})
        try:
            with urllib.request.urlopen(rq, timeout=4) as resp:
                return resp.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            txt = e.read().decode('utf-8', 'replace')
            code = re.search(r'<errorCode>(\d+)</errorCode>', txt)
            raise RuntimeError('ошибка роутера %s' % (code.group(1) if code else e.code))

    def open(self, port):
        """(ok, текст, внешний IP роутера)"""
        try:
            if not self._find():
                return False, 'роутер не ответил по UPnP (выключен в настройках или его нет)', ''
        except Exception as e:
            return False, 'поиск роутера не удался (%s)' % e, ''
        wan = ''
        try:
            wan = (re.search(r'<NewExternalIPAddress>([^<]*)<', self._soap('GetExternalIPAddress', [])) or [None, ''])[1]
        except Exception:
            pass
        last = ''
        for lease in (0, 7200):
            try:
                self._soap('AddPortMapping', [('NewRemoteHost', ''), ('NewExternalPort', port), ('NewProtocol', 'TCP'),
                                              ('NewInternalPort', port), ('NewInternalClient', self.lan), ('NewEnabled', 1),
                                              ('NewPortMappingDescription', 'Spectra Lumen ZX'), ('NewLeaseDuration', lease)])
                self.port = port
                return True, 'порт %d открыт на роутере автоматически (UPnP → %s)' % (port, self.lan), wan
            except Exception as e:
                last = str(e)
        return False, 'роутер отказал открыть порт (%s)' % last, wan

    def close(self):
        if self.port and self.url:
            try:
                self._soap('DeletePortMapping', [('NewRemoteHost', ''), ('NewExternalPort', self.port), ('NewProtocol', 'TCP')])
            except Exception:
                pass
            self.port = 0


# ---------- то, что зовёт окно программы ----------
class Host:
    """Хост «По IP»: сервер + сведения об адресах. info() — для окна сети."""
    def __init__(self, log=None):
        self.relay = None; self.upnp = None; self.log = log or (lambda m: None)
        self.inf = {}
        self._lock = threading.Lock()
        self._gen = 0

    def start(self, port=PORT):
        port = int(port or PORT)
        with self._lock:
            if self.relay and self.relay.running and self.relay.port == port:
                return self.info()
        self.stop()
        relay = Relay(port, self.log)
        err = relay.start()
        if err:
            return {'ok': False, 'text': 'Не получилось запустить сервер: ' + err}
        with self._lock:
            self._gen += 1
            gen = self._gen
            self.relay = relay
            self.inf = {'ok': True, 'port': port, 'lan': lan_ips(), 'ext': '', 'wan': '', 'upnp': '', 'upnpOk': False, 'busy': True}
        threading.Thread(target=self._probe, args=(port, gen), daemon=True).start()
        return self.info()

    def _probe(self, port, gen):
        u = Upnp()
        ok, txt, wan = False, '', ''
        try:
            ok, txt, wan = u.open(port)
        except Exception as e:
            txt = 'UPnP: %s' % e
        stale = False
        with self._lock:
            if gen != self._gen:
                stale = True
            else:
                self.upnp = u
                self.inf.update(upnp=txt, upnpOk=ok, wan=wan)
        if stale:
            try:
                u.close()
            except Exception:
                pass
            return
        ext = ''
        try:
            ext = external_ip()
        except Exception:
            pass
        with self._lock:
            if gen == self._gen:
                self.inf['ext'] = ext
                self.inf['busy'] = False

    def info(self):
        with self._lock:
            relay = self.relay
            d = dict(self.inf)
        if not relay or not relay.running:
            return {'ok': False, 'running': False, 'text': 'Сервер не запущен.'}
        d['running'] = True
        d['rooms'] = len(relay.rooms); d['players'] = len(relay.conns)
        ext, wan, lan = d.get('ext'), d.get('wan'), d.get('lan') or []
        d['direct'] = bool(ext and ext in lan)                  # внешний адрес прямо на этом компьютере — роутера нет
        d['gray'] = bool(wan and is_gray(wan))                  # роутер сам получил серый адрес — провайдер за NAT
        d['mismatch'] = bool(ext and wan and not is_gray(wan) and wan != ext)
        return d

    def stop(self):
        with self._lock:
            self._gen += 1
            upnp, self.upnp = self.upnp, None
            relay, self.relay = self.relay, None
        if upnp:
            try:
                upnp.close()
            except Exception:
                pass
        if relay:
            relay.stop()
        return {'ok': True, 'running': False}


if __name__ == '__main__':
    p = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    r = Relay(p, print)
    e = r.start()
    if e:
        print(e); sys.exit(1)
    print('Сервер сетевой игры Spectra Lumen ZX слушает порт %d. Ctrl+C — остановить.' % p)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        r.stop()
