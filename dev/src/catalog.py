# -*- coding: utf-8 -*-
"""Каталог игр: читает один ZIP в интернете по кускам (HTTP Range).

Скачивается только то, что нужно: оглавление архива (~270 КБ), иконки раздела одним
куском (~4.5 МБ) и сама игра при запуске (~50–150 КБ). Всё складывается в кэш на диск
и больше не качается.
"""
import base64, http.client, json, os, ssl, struct, sys, threading, time, urllib.parse, urllib.request, zlib

URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v1/GamesZX.zip'
ALL_URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v2/GamesZX.zip'
ALL_IDX_FILE = 'catall.json.gz'
ALL_IDX_URL = 'https://raw.githubusercontent.com/lkghost7/SpectraLumenZX/main/updates/catall.json.gz'
NET_URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v3/NetGamesZX.zip'
NET_IDX_FILE = 'netindex.json.gz'
NET_IDX_URL = 'https://raw.githubusercontent.com/lkghost7/SpectraLumenZX/main/updates/netindex.json.gz'
PLUS_URL = 'https://github.com/lkghost888-a11y/zx-games/releases/download/v3/PlusGamesZX.zip'
PLUS_IDX_FILE = 'plusindex.json.gz'
PLUS_IDX_URL = 'https://raw.githubusercontent.com/lkghost7/SpectraLumenZX/main/updates/plusindex.json.gz'
ROOT = 'GamesZX/'
SECTIONS = ['Russian', 'Demo', 'Translate', 'Remix', '123'] + [chr(c) for c in range(65, 91)]
# сводные разделы: EN — всё латинское (0–9 и A–Z), ALL — вообще всё
VIRTUAL = {'EN': ['123'] + [chr(c) for c in range(65, 91)], 'ALL': list(SECTIONS)}
ALL_SECTIONS = SECTIONS + ['EN', 'ALL']
GAME_EXT = ('.scl', '.trd', '.tap', '.tzx', '.z80', '.sna', '.szx', '.slt', '.sp', '.fdi', '.udi', '.csw', '.scr', '.rom')
IDX_FILE = 'catindex.json.gz'   # указатель, лежит рядом с программой
UA = {'User-Agent': 'SpectraLumenZX/1.0'}
TIMEOUT = 30
_CTX = ssl._create_unverified_context()      # без проверки сертификатов — просто берём файл
CHUNK = 16384                               # читаем ответ кусками: картинки отдаются по мере прихода


class Catalog:
    def __init__(self, cache_dir):
        self.dir = cache_dir
        self.lock = threading.Lock()
        self.size = 0
        self.ent = None          # {section: {'games': [...], 'icons': {base: entry}}}
        self.prog = {'t': '', 'd': 0, 'n': 0}   # что сейчас качается, для показа в окне
        self.direct = None; self.direct_t = 0    # прямая ссылка на архив (GitHub переадресует на свой склад файлов)
        self.all_idx = None                      # индекс полного архива всех релизов (v2)
        self.all_url = ALL_URL
        self.all_direct = None; self.all_direct_t = 0
        self.pack_idx = {}                       # 'net' | 'plus' -> загруженный индекс
        self.pack_direct = {}                    # 'net' | 'plus' -> (direct_url, ts)
        self.pool = []; self.plock = threading.Lock()   # открытые соединения: повторно, без новых рукопожатий
        self.ui_at = 0                           # когда окно последний раз просило картинки — фоновая докачка уступает
        os.makedirs(os.path.join(self.dir, 'games'), exist_ok=True)

    # ---------- сеть ----------
    # ---- быстрый путь: одна переадресация на всё время, соединения держим открытыми ----
    def _proxy(self):
        try:
            p = urllib.request.getproxies().get('https')
            if p:
                u = urllib.parse.urlsplit(p if '//' in p else 'http://' + p)
                return u.hostname, u.port or 8080
        except Exception:
            pass
        return None

    def _conn(self, host):
        with self.plock:
            for i, (h, c) in enumerate(self.pool):
                if h == host:
                    del self.pool[i]
                    return c
        px = self._proxy()
        if px:
            c = http.client.HTTPSConnection(px[0], px[1], timeout=TIMEOUT, context=_CTX)
            c.set_tunnel(host, 443)
        else:
            c = http.client.HTTPSConnection(host, timeout=TIMEOUT, context=_CTX)
        return c

    def _give(self, host, c):
        with self.plock:
            if len(self.pool) < 6:
                self.pool.append((host, c)); return
        c.close()

    def _resolve(self):
        """GitHub отдаёт файл релиза переадресацией на подписанную ссылку (живёт несколько минут).
        Узнаём её один раз и ходим прямо туда — без лишнего запроса и рукопожатия каждый раз."""
        if self.direct and time.time() - self.direct_t < 240:
            return self.direct
        url = URL
        for _ in range(6):
            u = urllib.parse.urlsplit(url)
            c = self._conn(u.hostname)
            try:
                c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=0-0'))
                r = c.getresponse(); r.read()
            except Exception:
                c.close(); raise
            if r.status in (301, 302, 303, 307, 308) and r.getheader('Location'):
                self._give(u.hostname, c)
                url = urllib.parse.urljoin(url, r.getheader('Location'))
                continue
            self._give(u.hostname, c)
            if r.status != 206:
                raise IOError('HTTP %d' % r.status)
            break
        self.direct, self.direct_t = url, time.time()
        return url

    def _get_fast(self, a, b, what, sink):
        url = self._resolve()
        u = urllib.parse.urlsplit(url)
        c = self._conn(u.hostname)
        try:
            c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
            r = c.getresponse()
            if r.status != 206:
                r.read(); c.close()
                self.direct = None                 # ссылка устарела (403) или что-то не так — в следующий раз узнаем заново
                raise IOError('HTTP %d' % r.status)
            buf = self._pull(r, b - a + 1, what, sink)
            if r.will_close:
                c.close()
            else:
                self._give(u.hostname, c)
            return buf
        except Exception:
            c.close(); raise

    def _pull(self, f, n, what, sink):
        big = n >= 262144
        buf = bytearray()
        while len(buf) < n:
            part = f.read(min(CHUNK, n - len(buf)))
            if not part:
                break
            buf += part
            if big:
                self.prog = {'t': what, 'd': len(buf), 'n': n}
            if sink:
                sink(buf)
        if big:
            self.prog = {'t': '', 'd': 0, 'n': 0}
        return bytes(buf)

    def _get(self, a, b, what='', sink=None):
        for _ in range(2):                         # быстрый путь (с одной повторной попыткой: ссылка могла устареть)
            try:
                return self._get_fast(a, b, what, sink)
            except Exception:
                pass
        r = urllib.request.Request(URL, headers=dict(UA, Range='bytes=%d-%d' % (a, b)))   # запасной: как раньше
        with urllib.request.urlopen(r, timeout=TIMEOUT) as f:
            return self._pull(f, b - a + 1, what, sink)

    def _size(self):
        r = urllib.request.Request(URL, headers=dict(UA, Range='bytes=0-0'))
        with urllib.request.urlopen(r, timeout=TIMEOUT) as f:
            cr = f.headers.get('Content-Range') or ''
        return int(cr.rsplit('/', 1)[-1]) if '/' in cr else 0

    # ---------- оглавление ----------
    def _cd(self):
        """Центральный каталог ZIP: из кэша или из сети."""
        meta = os.path.join(self.dir, 'cd.json')
        blob = os.path.join(self.dir, 'cd.bin')
        size = self._size()
        if not size:
            raise IOError('сервер не сообщил размер файла')
        try:
            with open(meta, 'r', encoding='utf-8') as f:
                m = json.load(f)
            if m.get('size') == size and os.path.isfile(blob):
                with open(blob, 'rb') as f:
                    self.size = size
                    return f.read()
        except Exception:
            pass
        tail = self._get(max(0, size - 66000), size - 1)
        base = max(0, size - 66000)
        i = tail.rfind(b'PK\x05\x06')
        if i < 0:
            raise IOError('не найден конец ZIP')
        cdsz = struct.unpack('<I', tail[i + 12:i + 16])[0]
        cdoff = struct.unpack('<I', tail[i + 16:i + 20])[0]
        # ZIP64: больше 65535 файлов или больше 4 ГБ — настоящие числа лежат в отдельной записи
        if cdsz == 0xFFFFFFFF or cdoff == 0xFFFFFFFF or struct.unpack('<H', tail[i + 10:i + 12])[0] == 0xFFFF:
            j = tail.rfind(b'PK\x06\x07', 0, i)
            z64 = -1
            if j >= 0:
                z64 = struct.unpack('<Q', tail[j + 8:j + 16])[0]
            if z64 >= base:
                k = z64 - base
            else:
                k = tail.rfind(b'PK\x06\x06', 0, i)
                if k < 0 and z64 >= 0:
                    head = self._get(z64, min(z64 + 80, size - 1))
                    cdsz = struct.unpack('<Q', head[40:48])[0]
                    cdoff = struct.unpack('<Q', head[48:56])[0]
                    k = -1
            if k is not None and k >= 0:
                cdsz = struct.unpack('<Q', tail[k + 40:k + 48])[0]
                cdoff = struct.unpack('<Q', tail[k + 48:k + 56])[0]
        cd = self._get(cdoff, cdoff + cdsz - 1, 'оглавление архива')
        with open(blob, 'wb') as f:
            f.write(cd)
        with open(meta, 'w', encoding='utf-8') as f:
            json.dump({'size': size}, f)
        self.size = size
        return cd

    @staticmethod
    def _parse(cd):
        out, p = [], 0
        while p + 46 <= len(cd) and cd[p:p + 4] == b'PK\x01\x02':
            meth = struct.unpack('<H', cd[p + 10:p + 12])[0]
            csz, usz = struct.unpack('<II', cd[p + 20:p + 28])
            fn, ex, cm = struct.unpack('<HHH', cd[p + 28:p + 34])
            lo = struct.unpack('<I', cd[p + 42:p + 46])[0]
            flag = struct.unpack('<H', cd[p + 8:p + 10])[0]
            raw = cd[p + 46:p + 46 + fn]
            # Windows кладёт русские имена в cp866 и не ставит пометку UTF-8
            if flag & 0x800:
                name = raw.decode('utf-8', 'replace')
            else:
                try:
                    name = raw.decode('cp866')
                except Exception:
                    name = raw.decode('utf-8', 'replace')
            extra = cd[p + 46 + fn:p + 46 + fn + ex]
            # ZIP64: если размер или смещение помечены как 0xFFFFFFFF, настоящие лежат в поле 0x0001
            if 0xFFFFFFFF in (csz, usz, lo):
                q = 0
                while q + 4 <= len(extra):
                    hid, hsz = struct.unpack('<HH', extra[q:q + 4])
                    if hid == 1:
                        v, r = extra[q + 4:q + 4 + hsz], 0
                        if usz == 0xFFFFFFFF and r + 8 <= len(v):
                            usz = struct.unpack('<Q', v[r:r + 8])[0]; r += 8
                        if csz == 0xFFFFFFFF and r + 8 <= len(v):
                            csz = struct.unpack('<Q', v[r:r + 8])[0]; r += 8
                        if lo == 0xFFFFFFFF and r + 8 <= len(v):
                            lo = struct.unpack('<Q', v[r:r + 8])[0]
                        break
                    q += 4 + hsz
            p += 46 + fn + ex + cm
            if csz:
                out.append({'n': name, 'm': meth, 'c': csz, 'u': usz, 'o': lo})
        return out

    def _idx(self):
        """Готовый указатель, собранный заранее и положенный рядом с программой.

        Если он сделан для этого самого архива, оглавление качать не нужно.
        """
        for d in (self.dir, os.path.dirname(os.path.abspath(__file__)),
                  os.path.dirname(os.path.abspath(sys.argv[0])),
                  getattr(sys, '_MEIPASS', '') or ''):
            if not d:
                continue
            p = os.path.join(d, IDX_FILE)
            if not os.path.isfile(p):
                continue
            try:
                import gzip
                with gzip.open(p, 'rb') as f:
                    j = json.loads(f.read().decode('utf-8'))
                if j.get('size') == self.size:
                    return j
            except Exception:
                continue
        return None

    def _index(self):
        with self.lock:
            if self.ent is not None:
                return self.ent
            if not self.size:
                self.size = self._size()
            j = self._idx()
            if j:
                ent = {s: {'games': [], 'icons': {}} for s in SECTIONS}
                for sec, rows in j.get('s', {}).items():
                    if sec not in ent:
                        continue
                    for f, go, gc, gm, gu, io, ic, im in rows:
                        ent[sec]['games'].append({'n': ROOT + sec + '/' + f, 'm': gm, 'c': gc, 'u': gu, 'o': go})
                        if io >= 0:
                            ent[sec]['icons'][f.rsplit('.', 1)[0].lower()] = {'n': '', 'm': im, 'c': ic, 'u': 0, 'o': io}
                for s in ent:
                    ent[s]['games'].sort(key=lambda e: e['n'].rsplit('/', 1)[-1].lower())
                self.ent = ent
                return ent
            ent = {s: {'games': [], 'icons': {}} for s in SECTIONS}
            for e in self._parse(self._cd()):
                n = e['n']
                if not n.startswith(ROOT):
                    continue
                rest = n[len(ROOT):]
                sec, _, tail = rest.partition('/')
                if sec not in ent or not tail:
                    continue
                if tail.startswith('icons/'):
                    base = tail[6:]
                    if base.lower().endswith('.png'):
                        ent[sec]['icons'][base[:-4].lower()] = e
                elif '/' not in tail and tail.lower().endswith(GAME_EXT):
                    ent[sec]['games'].append(e)
            for s in ent:
                ent[s]['games'].sort(key=lambda e: e['n'].rsplit('/', 1)[-1].lower())
            self.ent = ent
            return ent

    # ---------- распаковка одной записи ----------
    def _read(self, e, what=''):
        raw = self._get(e['o'], e['o'] + e['c'] + 128, what)
        if raw[:4] != b'PK\x03\x04':
            raise IOError('повреждён заголовок записи')
        fn, ex = struct.unpack('<HH', raw[26:30])
        data = raw[30 + fn + ex:30 + fn + ex + e['c']]
        if len(data) < e['c']:
            data += self._get(e['o'] + 30 + fn + ex + len(data), e['o'] + 30 + fn + ex + e['c'] - 1)
        return zlib.decompress(data, -15) if e['m'] == 8 else data

    @staticmethod
    def _title(part, fname):
        return fname.rsplit('.', 1)[0].replace('_', ' ').strip()

    # ---------- публичное ----------
    def _parts(self, sec):
        """Разделы, из которых состоит этот раздел (обычный — сам из себя)."""
        return VIRTUAL.get(sec, [sec])

    def _list(self, sec, allrel=False):
        """Игры раздела: [(раздел, запись, название)], по названию.

        Без allrel разные издания одной игры схлопываются в одно: остаётся первое.
        """
        ent = self._index()
        out = []
        for part in self._parts(sec):
            if part not in ent:
                continue
            for e in ent[part]['games']:
                f = e['n'].rsplit('/', 1)[-1]
                out.append((part, e, self._title(part, f)))
        out.sort(key=lambda pe: (pe[2].lower(), pe[1]['n'].rsplit('/', 1)[-1].lower()))
        if allrel:
            return out
        seen, uniq = set(), []
        for it in out:
            k = it[2].strip().lower()
            if k in seen:
                continue
            seen.add(k)
            uniq.append(it)
        return uniq

    def open(self):
        ent = self._index()
        secs = [{'name': s, 'n': len(ent[s]['games'])} for s in SECTIONS]
        for v in ('EN', 'ALL'):
            secs.append({'name': v, 'n': sum(len(ent[p]['games']) for p in VIRTUAL[v] if p in ent)})
        return {'ok': True, 'sections': secs}

    def games(self, sec, allrel=False):
        if sec not in VIRTUAL and sec not in self._index():
            return {'ok': False, 'text': 'нет такого раздела'}
        ent = self._index()
        items = self._list(sec, allrel)
        out = []
        for part, e, title in items:
            f = e['n'].rsplit('/', 1)[-1]
            b = f.rsplit('.', 1)[0]
            out.append({'f': f, 'p': part, 't': title, 'i': 1 if b.lower() in ent[part]['icons'] else 0, 's': e['u']})
        total = sum(len(ent[p]['games']) for p in self._parts(sec) if p in ent)
        return {'ok': True, 'games': out, 'total': total}

    # ---------- картинки ----------
    def _icdir(self, sec):
        d = os.path.join(self.dir, 'ic', sec)
        os.makedirs(d, exist_ok=True)
        return d

    @staticmethod
    def _safe(name):
        return ''.join(ch if ch.isalnum() or ch in '-_. ' else '_' for ch in name)[:120]

    def _fetch_icons(self, want, what='картинки', emit=None, polite=False):
        """Докачивает только те картинки, которых нет на диске.

        Записи лежат в архиве подряд, поэтому соседние берём одним запросом. Ответ читаем кусками
        и каждую картинку отдаём (emit) сразу, как только её байты пришли, — не дожидаясь остальных.
        polite — фоновая докачка: пока окно каталога просит картинки, ждём.
        """
        miss = [w for w in want if not os.path.isfile(w[2])]
        if not miss:
            return
        miss.sort(key=lambda w: w[1]['o'])
        groups, cur = [], [miss[0]]
        for w in miss[1:]:
            last = cur[-1][1]
            if w[1]['o'] - (last['o'] + last['c']) <= 262144:
                cur.append(w)
            else:
                groups.append(cur); cur = [w]
        groups.append(cur)
        for g in groups:
            while polite and time.time() - self.ui_at < 5:
                time.sleep(0.5)
            a = g[0][1]['o']
            b = g[-1][1]['o'] + g[-1][1]['c'] + 256
            st = {'i': 0}

            def sink(span, g=g, a=a, st=st):
                while st['i'] < len(g):
                    key, e, path = g[st['i']]
                    at = e['o'] - a
                    if at + 30 > len(span):
                        return
                    if span[at:at + 4] != b'PK\x03\x04':
                        st['i'] += 1; continue
                    fn, ex = struct.unpack('<HH', span[at + 26:at + 30])
                    end = at + 30 + fn + ex + e['c']
                    if end > len(span):
                        return
                    st['i'] += 1
                    d = bytes(span[at + 30 + fn + ex:end])
                    try:
                        png = zlib.decompress(d, -15) if e['m'] == 8 else d
                    except Exception:
                        continue
                    try:
                        with open(path, 'wb') as f:
                            f.write(png)
                    except OSError:
                        pass
                    if emit:
                        emit(key, png)
            span = self._get(a, min(b, self.size - 1), what, sink)
            sink(span)

    def _want(self, items):
        out = []
        ent = self._index()
        for owner, e, _t in items:
            f = e['n'].rsplit('/', 1)[-1]
            key = f.rsplit('.', 1)[0]
            ic = ent[owner]['icons'].get(key.lower())
            if ic:
                out.append((key, ic, os.path.join(self._icdir(owner), self._safe(key) + '.png')))
        return out

    def icons(self, sec, start=0, count=60, allrel=False):
        items = self._list(sec, allrel)[start:start + count]
        want = self._want(items)
        self._fetch_icons(want)
        out = {}
        for key, _e, path in want:
            try:
                with open(path, 'rb') as f:
                    out[key] = base64.b64encode(f.read()).decode('ascii')
            except OSError:
                pass
        return {'ok': True, 'icons': out, 'total': len(self._list(sec, allrel)), 'next': start + len(items)}

    def icons_at(self, sec, idx, allrel=False, emit=None):
        """Картинки для игр с этими номерами в списке раздела. Что есть на диске — отдаём сразу,
        остальное качаем и отдаём по одной, по мере прихода. Игры без картинки — emit(key, None)."""
        self.ui_at = time.time()
        lst = self._list(sec, allrel)
        items = [lst[i] for i in idx if isinstance(i, int) and 0 <= i < len(lst)]
        want = self._want(items)
        have = {w[0] for w in want}
        for _o, e, _t in items:
            key = e['n'].rsplit('/', 1)[-1].rsplit('.', 1)[0]
            if key not in have and emit:
                emit(key, None)
        for key, _e, path in want:
            if os.path.isfile(path) and emit:
                try:
                    with open(path, 'rb') as f:
                        emit(key, f.read())
                except OSError:
                    pass
        self._fetch_icons(want, 'картинки', emit)
        self.ui_at = time.time()
        return {'ok': True}

    def prefetch(self, step=400):
        """Тихо докачивает все недостающие картинки, раздел за разделом."""
        ent = self._index()
        done = 0
        for sec in SECTIONS:
            if not ent[sec]['games']:
                continue
            items = self._list(sec, True)
            for i in range(0, len(items), step):
                want = self._want(items[i:i + step])
                miss = [w for w in want if not os.path.isfile(w[2])]
                if miss:
                    self._fetch_icons(want, 'картинки впрок', polite=True)
                    done += len(miss)
        self.prog = {'t': '', 'd': 0, 'n': 0}
        return {'ok': True, 'added': done}

    def game(self, sec, fname):
        fname = os.path.basename(fname)
        ent = self._index()
        owner = sec if sec in ent else None
        e = None
        if owner:
            e = next((x for x in ent[owner]['games'] if x['n'].rsplit('/', 1)[-1] == fname), None)
        else:
            for part, x, _t in self._list(sec, True):
                if x['n'].rsplit('/', 1)[-1] == fname:
                    owner, e = part, x
                    break
        if not owner:
            return {'ok': False, 'text': 'нет такого раздела'}
        p = os.path.join(self.dir, 'games', owner)
        os.makedirs(p, exist_ok=True)
        p = os.path.join(p, fname)
        if os.path.isfile(p):
            with open(p, 'rb') as f:
                return {'ok': True, 'name': fname, 'data': base64.b64encode(f.read()).decode('ascii'), 'cached': True}
        if not e:
            return {'ok': False, 'text': 'игра не найдена в архиве'}
        data = self._read(e)
        try:
            with open(p, 'wb') as f:
                f.write(data)
        except OSError:
            pass
        return {'ok': True, 'name': fname, 'data': base64.b64encode(data).decode('ascii'), 'cached': False}

    def cache_info(self):
        n = sz = 0
        for root, _, files in os.walk(self.dir):
            for f in files:
                try:
                    sz += os.path.getsize(os.path.join(root, f))
                    if os.path.basename(root) != os.path.basename(self.dir):
                        n += 1
                except OSError:
                    pass
        return {'ok': True, 'games': n, 'bytes': sz}

    def cache_clear(self):
        import shutil
        for name in os.listdir(self.dir):
            p = os.path.join(self.dir, name)
            try:
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
            except OSError:
                pass
        self.ent = None
        os.makedirs(os.path.join(self.dir, 'games'), exist_ok=True)
        return {'ok': True}

    # ---------- полный архив всех релизов (v2: GamesZX.zip, 16 702 игры) ----------
    def _all_search_dirs(self):
        here = os.path.dirname(os.path.abspath(__file__))
        exe_dir = os.path.dirname(os.path.abspath(sys.argv[0]))
        meipass = getattr(sys, '_MEIPASS', '') or ''
        dirs = [
            self.dir,
            here, os.path.join(here, 'updates'), os.path.dirname(here),
            exe_dir, os.path.join(exe_dir, 'updates'), os.path.dirname(exe_dir),
            meipass,
        ]
        seen, out = set(), []
        for d in dirs:
            if d and d not in seen:
                seen.add(d); out.append(d)
        return out

    def _load_all_index(self):
        if self.all_idx is not None:
            return self.all_idx
        import gzip
        for d in self._all_search_dirs():
            p = os.path.join(d, ALL_IDX_FILE)
            if os.path.isfile(p):
                try:
                    with gzip.open(p, 'rb') as f:
                        j = json.loads(f.read().decode('utf-8'))
                    if isinstance(j, dict) and 's' in j:
                        self.all_idx = j
                        if j.get('url'):
                            self.all_url = j['url']
                        return j
                except Exception:
                    continue
        # Если рядом нет файла — скачиваем компактный индекс (~480 КБ) один раз в кэш
        req = urllib.request.Request(ALL_IDX_URL, headers=UA)
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=_CTX) as f:
            raw = f.read()
        try:
            with open(os.path.join(self.dir, ALL_IDX_FILE), 'wb') as out:
                out.write(raw)
        except OSError:
            pass
        j = json.loads(gzip.decompress(raw).decode('utf-8'))
        self.all_idx = j
        if j.get('url'):
            self.all_url = j['url']
        return j

    def all_index(self):
        j = self._load_all_index()
        return {'ok': True, 'data': j}

    def _all_local_zip(self, expected_size=0):
        for d in self._all_search_dirs():
            p = os.path.join(d, 'GamesZX.zip')
            if os.path.isfile(p):
                try:
                    sz = os.path.getsize(p)
                    if expected_size and sz == expected_size:
                        return p
                    if not expected_size and sz > 500_000_000:
                        return p
                except OSError:
                    pass
        return None

    def _all_resolve(self):
        if self.all_direct and time.time() - self.all_direct_t < 240:
            return self.all_direct
        url = self.all_url
        for _ in range(6):
            u = urllib.parse.urlsplit(url)
            c = self._conn(u.hostname)
            try:
                c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=0-0'))
                r = c.getresponse(); r.read()
            except Exception:
                c.close(); raise
            if r.status in (301, 302, 303, 307, 308) and r.getheader('Location'):
                self._give(u.hostname, c)
                url = urllib.parse.urljoin(url, r.getheader('Location'))
                continue
            self._give(u.hostname, c)
            if r.status == 404:
                raise IOError('архив всех релизов (v2) ещё не загружен на GitHub')
            if r.status != 206:
                raise IOError('HTTP %d' % r.status)
            break
        self.all_direct, self.all_direct_t = url, time.time()
        return url

    def _all_get(self, a, b, what=''):
        for _ in range(2):
            try:
                url = self._all_resolve()
                u = urllib.parse.urlsplit(url)
                c = self._conn(u.hostname)
                try:
                    c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
                    r = c.getresponse()
                    if r.status != 206:
                        r.read(); c.close()
                        self.all_direct = None
                        raise IOError('HTTP %d' % r.status)
                    buf = self._pull(r, b - a + 1, what, None)
                    if r.will_close:
                        c.close()
                    else:
                        self._give(u.hostname, c)
                    return buf
                except Exception:
                    c.close(); raise
            except IOError as e:
                if 'ещё не загружен' in str(e):
                    raise
            except Exception:
                pass
        req = urllib.request.Request(self.all_url, headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT, context=_CTX) as f:
                return self._pull(f, b - a + 1, what, None)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise IOError('архив всех релизов (v2) ещё не загружен на GitHub')
            raise

    def all_game(self, sec, archive, offset=None, csz=None):
        sec = str(sec or '')
        archive = os.path.basename(str(archive or ''))
        if not archive:
            return {'ok': False, 'text': 'не указан файл игры'}
        cache_dir = os.path.join(self.dir, 'games_all', self._safe(sec) or '_')
        os.makedirs(cache_dir, exist_ok=True)
        cp = os.path.join(cache_dir, archive)
        if os.path.isfile(cp):
            with open(cp, 'rb') as f:
                return {'ok': True, 'name': archive, 'data': base64.b64encode(f.read()).decode('ascii'), 'cached': True}

        j = self._load_all_index()
        if offset is None or csz is None:
            row = None
            for r in j.get('s', {}).get(sec, []):
                if r[3] == archive:
                    row = r; break
            if not row:
                return {'ok': False, 'text': 'игра не найдена в индексе'}
            offset, csz = int(row[4]), int(row[5])
        else:
            offset, csz = int(offset), int(csz)

        raw = self._all_get(offset, offset + csz + 160, archive)
        if raw[:4] != b'PK\x03\x04':
            return {'ok': False, 'text': 'повреждён заголовок записи'}
        meth = struct.unpack('<H', raw[8:10])[0]
        fn, ex = struct.unpack('<HH', raw[26:30])
        raw_data = raw[30 + fn + ex:30 + fn + ex + csz]
        if len(raw_data) < csz:
            raw_data += self._all_get(offset + 30 + fn + ex + len(raw_data), offset + 30 + fn + ex + csz - 1)
        data = zlib.decompress(raw_data, -15) if meth == 8 else raw_data
        try:
            with open(cp, 'wb') as f:
                f.write(data)
        except OSError:
            pass
        return {'ok': True, 'name': archive, 'data': base64.b64encode(data).decode('ascii'), 'cached': False}

    # ---------- пакеты сетевых (NetGamesZX.zip) и Plus-игр (PlusGamesZX.zip) ----------
    def _pack_cfg(self, kind):
        if kind == 'plus':
            return PLUS_IDX_FILE, PLUS_IDX_URL, 'PlusGamesZX.zip', PLUS_URL, 'files'
        return NET_IDX_FILE, NET_IDX_URL, 'NetGamesZX.zip', NET_URL, 'games'

    def _pack_load_index(self, kind, force_net=False):
        if not force_net and kind in self.pack_idx:
            return self.pack_idx[kind]
        import gzip
        idx_file, idx_url, _zip_name, default_url, map_key = self._pack_cfg(kind)
        if not force_net:
            for d in self._all_search_dirs():
                p = os.path.join(d, idx_file)
                if os.path.isfile(p):
                    try:
                        with gzip.open(p, 'rb') as f:
                            j = json.loads(f.read().decode('utf-8'))
                        if isinstance(j, dict) and map_key in j:
                            j.setdefault('url', default_url)
                            self.pack_idx[kind] = j
                            return j
                    except Exception:
                        continue
        req = urllib.request.Request(idx_url, headers=UA)
        with urllib.request.urlopen(req, timeout=TIMEOUT, context=_CTX) as f:
            raw = f.read()
        try:
            with open(os.path.join(self.dir, idx_file), 'wb') as out:
                out.write(raw)
        except OSError:
            pass
        j = json.loads(gzip.decompress(raw).decode('utf-8'))
        j.setdefault('url', default_url)
        self.pack_idx[kind] = j
        return j

    def _pack_local_zip(self, zip_name, expected_size=0):
        cands = []
        for d in self._all_search_dirs():
            cands.append(os.path.join(d, 'netpacks', zip_name))
            cands.append(os.path.join(d, zip_name))
        for p in cands:
            if os.path.isfile(p):
                try:
                    sz = os.path.getsize(p)
                    if not expected_size or sz == expected_size:
                        return p
                except OSError:
                    pass
        return None

    def _pack_resolve(self, kind, base_url):
        cur = self.pack_direct.get(kind)
        if cur and time.time() - cur[1] < 240:
            return cur[0]
        url = base_url
        for _ in range(6):
            u = urllib.parse.urlsplit(url)
            c = self._conn(u.hostname)
            try:
                c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=0-0'))
                r = c.getresponse(); r.read()
            except Exception:
                c.close(); raise
            if r.status in (301, 302, 303, 307, 308) and r.getheader('Location'):
                self._give(u.hostname, c)
                url = urllib.parse.urljoin(url, r.getheader('Location'))
                continue
            self._give(u.hostname, c)
            if r.status == 404:
                raise IOError('архив ещё не загружен на GitHub')
            if r.status != 206:
                raise IOError('HTTP %d' % r.status)
            break
        self.pack_direct[kind] = (url, time.time())
        return url

    def _pack_http_range(self, kind, base_url, a, b, label=''):
        for _ in range(2):
            try:
                url = self._pack_resolve(kind, base_url)
                u = urllib.parse.urlsplit(url)
                c = self._conn(u.hostname)
                try:
                    c.request('GET', u.path + ('?' + u.query if u.query else ''), headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
                    r = c.getresponse()
                    if r.status != 206:
                        r.read(); c.close()
                        self.pack_direct.pop(kind, None)
                        raise IOError('HTTP %d' % r.status)
                    buf = self._pull(r, b - a + 1, label, None)
                    if r.will_close:
                        c.close()
                    else:
                        self._give(u.hostname, c)
                    return buf
                except Exception:
                    c.close(); raise
            except IOError as e:
                if 'ещё не загружен' in str(e):
                    raise
            except Exception:
                pass
        req = urllib.request.Request(base_url, headers=dict(UA, Range='bytes=%d-%d' % (a, b)))
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT, context=_CTX) as f:
                return self._pull(f, b - a + 1, label, None)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise IOError('архив ещё не загружен на GitHub')
            raise

    def _pack_read_entry(self, kind, idx, off, csz, label=''):
        _idx_file, _idx_url, zip_name, default_url, _mk = self._pack_cfg(kind)
        local = self._pack_local_zip(zip_name, int(idx.get('size') or 0))
        if local:
            with open(local, 'rb') as f:
                f.seek(off)
                raw = f.read(csz + 160)
            src = 'local'
        else:
            base_url = idx.get('url') or default_url
            raw = self._pack_http_range(kind, base_url, off, off + csz + 160, label)
            src = 'remote'
        if raw[:4] != b'PK\x03\x04':
            raise IOError('повреждён заголовок записи в архиве')
        meth = struct.unpack('<H', raw[8:10])[0]
        fn, ex = struct.unpack('<HH', raw[26:30])
        pos = 30 + fn + ex
        comp = raw[pos:pos + csz]
        if len(comp) < csz:
            if local:
                with open(local, 'rb') as f:
                    f.seek(off + pos)
                    comp = f.read(csz)
            else:
                base_url = idx.get('url') or default_url
                comp += self._pack_http_range(kind, base_url, off + pos + len(comp), off + pos + csz - 1, label)
        data = zlib.decompress(comp, -15) if meth == 8 else comp
        return data, src

    def _pack_clean_old(self, folder, prefix, keep_name):
        try:
            for fn in os.listdir(folder):
                if fn.startswith(prefix) and fn != keep_name:
                    try:
                        os.remove(os.path.join(folder, fn))
                    except OSError:
                        pass
        except OSError:
            pass

    def net_game(self, gid):
        gid = self._safe(str(gid or ''))
        if not gid:
            return {'ok': False, 'text': 'не указан id сетевой игры'}
        idx = self._pack_load_index('net', force_net=False)
        ent = (idx.get('games') or {}).get(gid)
        if not ent:
            try:
                idx = self._pack_load_index('net', force_net=True)
                ent = (idx.get('games') or {}).get(gid)
            except Exception:
                pass
        if not ent:
            return {'ok': False, 'text': 'сетевая игра не найдена в индексе: ' + gid}
        off, csz = int(ent[0]), int(ent[1])
        sha = self._safe(str(ent[2] if len(ent) > 2 else '0'))
        cdir = os.path.join(self.dir, 'net')
        os.makedirs(cdir, exist_ok=True)
        fname = f'{gid}_{sha}.json'
        cp = os.path.join(cdir, fname)
        if os.path.isfile(cp):
            try:
                with open(cp, 'rb') as f:
                    obj = json.loads(f.read().decode('utf-8'))
                if obj.get('d'):
                    return {'ok': True, 'id': gid, 'd': obj['d'], 'r': obj.get('r') or '', 'r3': obj.get('r3') or '', 'cached': True}
            except Exception:
                pass
        raw, src = self._pack_read_entry('net', idx, off, csz, gid)
        obj = json.loads(raw.decode('utf-8'))
        try:
            self._pack_clean_old(cdir, gid + '_', fname)
            with open(cp, 'wb') as f:
                f.write(raw)
        except OSError:
            pass
        return {'ok': True, 'id': gid, 'd': obj['d'], 'r': obj.get('r') or '', 'r3': obj.get('r3') or '', 'cached': False, 'source': src}

    def plus_files(self, keys):
        if isinstance(keys, str):
            keys = [keys]
        keys = [self._safe(str(k or '')) for k in (keys or []) if k]
        if not keys:
            return {'ok': False, 'text': 'не указаны файлы Plus-игры'}
        idx = self._pack_load_index('plus', force_net=False)
        fmap = idx.get('files') or {}
        if any(k not in fmap for k in keys):
            try:
                idx = self._pack_load_index('plus', force_net=True)
                fmap = idx.get('files') or {}
            except Exception:
                pass
        cdir = os.path.join(self.dir, 'plus')
        os.makedirs(cdir, exist_ok=True)
        out = {}
        all_cached = True
        src_used = 'cache'
        for k in keys:
            ent = fmap.get(k)
            if not ent:
                return {'ok': False, 'text': 'файл Plus не найден в индексе: ' + k}
            off, csz = int(ent[0]), int(ent[1])
            sha = self._safe(str(ent[2] if len(ent) > 2 else '0'))
            fname = f'{k}_{sha}.bin'
            cp = os.path.join(cdir, fname)
            if os.path.isfile(cp):
                try:
                    with open(cp, 'rb') as f:
                        out[k] = base64.b64encode(f.read()).decode('ascii')
                    continue
                except Exception:
                    pass
            raw, src = self._pack_read_entry('plus', idx, off, csz, k)
            all_cached = False
            src_used = src
            try:
                self._pack_clean_old(cdir, k + '_', fname)
                with open(cp, 'wb') as f:
                    f.write(raw)
            except OSError:
                pass
            out[k] = base64.b64encode(raw).decode('ascii')
        return {'ok': True, 'files': out, 'cached': all_cached, 'source': src_used}
