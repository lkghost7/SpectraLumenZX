// ---------- Транспорты для сетевой игры ----------
// Логика сети (net.js) не знает, по какому проводу идут сообщения. Здесь два «провода»:
//  ZXRtc      — прямой канал WebRTC между двумя игроками. Знакомит их сервер (Photon или свой),
//               дальше сообщения идут напрямую, сервер только держит комнату.
//  ZXWsClient — клиент своего сервера по WebSocket (режим «По IP»: сервер запускает у себя хост).
//               Повторяет ту часть клиента Photon, которой пользуется net.js, поэтому net.js почти не меняется.

// Публичные STUN-серверы: подсказывают компьютеру его внешний адрес. Через них сами данные не идут.
const ZX_ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' }
];

class ZXRtc {
  // o: { signal(msg) — отправить «приглашение» второму через сервер, onMsg(ev, data), onState(), ice, timeout }
  constructor(o) {
    this.o = o; this.pc = null; this.sid = ''; this.st = 'idle'; this.why = '';
    this.lastRx = 0; this.hb = 0; this.to = 0; this.pend = { s: '', c: [] };
    this.kind = ''; this.rtt = 0; this.opened = 0;
  }
  // канал жив: оба канала открыты и от второго что-то приходило за последние 3,5 с
  get ok() { return this.st === 'open' && performance.now() - this.lastRx < 3500; }
  _emit() { try { this.o.onState && this.o.onState(this); } catch (e) { } }
  _mk(sid) {
    const keepPend = this.pend && this.pend.s === sid ? this.pend : { s: sid, c: [] };
    this.close(true);
    this.sid = sid; this.st = 'connecting'; this.why = ''; this.kind = ''; this.rtt = 0;
    // для разбора неудач: какие адреса нашёл я (lc) и какие прислал второй (rc), состояние проверок ICE
    this.lc = { host: 0, srflx: 0, prflx: 0, relay: 0 }; this.rc = { host: 0, srflx: 0, prflx: 0, relay: 0 };
    this.gath = false; this.ice = 'new'; this.t0 = performance.now(); this.wasOpen = false;
    this.pend = keepPend;
    for (const x of keepPend.c) { const t = ZXRtc.ctype(x && x.candidate); if (t in this.rc) this.rc[t]++; }
    const pc = this.pc = new RTCPeerConnection({ iceServers: this.o.ice || ZX_ICE });
    // Два канала с заранее оговорёнными номерами — второму не нужно ждать события ondatachannel.
    // r — надёжный и по порядку (старт, подпись, состояние), f — быстрый: без повторов и без очереди (нажатия, пинг).
    const r = pc.createDataChannel('r', { negotiated: true, id: 0, ordered: true });
    const f = pc.createDataChannel('f', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.r = r; this.f = f;
    const chk = () => {
      if (this.pc !== pc || this.st === 'open') return;
      if (r.readyState === 'open' && f.readyState === 'open') {
        this.st = 'open'; this.wasOpen = true; this.opened = this.lastRx = performance.now(); clearTimeout(this.to);
        clearInterval(this.hb); this.hb = setInterval(() => this._beat(pc), 1000);
        this._stats(pc); this._emit();
      }
    };
    for (const ch of [r, f]) {
      ch.onopen = chk;
      ch.onclose = () => { if (this.pc === pc) this._dead('канал закрыт'); };
      ch.onmessage = e => { if (this.pc === pc) this._rx(e.data); };
    }
    pc.onicecandidate = e => {
      if (this.pc !== pc) return;
      if (!e.candidate) { this.gath = true; return; }
      const t = e.candidate.type || ZXRtc.ctype(e.candidate.candidate); if (t in this.lc) this.lc[t]++;
      this.o.signal({ s: sid, c: e.candidate.toJSON() });
    };
    pc.onicegatheringstatechange = () => { if (this.pc === pc && pc.iceGatheringState === 'complete') this.gath = true; };
    pc.oniceconnectionstatechange = () => { if (this.pc === pc) this.ice = pc.iceConnectionState; };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === 'failed' || s === 'closed') this._dead(s === 'failed' ? 'прямой путь не найден' : 'закрыто');
      else this._emit();
    };
    clearTimeout(this.to);
    this.to = setTimeout(() => { if (this.pc === pc && this.st === 'connecting') this._dead('нет прямого пути за ' + Math.round((this.o.timeout || 6000) / 1000) + ' с'); }, this.o.timeout || 6000);
    return pc;
  }
  // хост: новое приглашение
  async start() {
    const sid = Math.random().toString(36).slice(2, 10);
    const pc = this._mk(sid);
    this._emit();
    try {
      await pc.setLocalDescription(await pc.createOffer());
      if (this.pc === pc) this.o.signal({ s: sid, o: pc.localDescription.sdp });
    } catch (e) { if (this.pc === pc) this._dead('ошибка: ' + (e.message || e)); }
  }
  // пришло от второго через сервер: приглашение (o), ответ (a) или адрес-кандидат (c)
  async onSignal(m) {
    if (!m || !m.s) return;
    try {
      if (m.o) {
        const pc = this._mk(m.s); this._emit();
        await pc.setRemoteDescription({ type: 'offer', sdp: m.o });
        await pc.setLocalDescription(await pc.createAnswer());
        if (this.pc !== pc) return;
        this.o.signal({ s: m.s, a: pc.localDescription.sdp });
        await this._flush(pc);
      } else if (m.a) {
        if (!this.pc || m.s !== this.sid || this.pc.signalingState !== 'have-local-offer') return;
        const pc = this.pc;
        await pc.setRemoteDescription({ type: 'answer', sdp: m.a });
        if (this.pc !== pc) return;
        await this._flush(pc);
      } else if (m.c) {
        if (m.s === this.sid && this.rc) { const t = ZXRtc.ctype(m.c.candidate); if (t in this.rc) this.rc[t]++; }
        // кандидат может обогнать приглашение — откладываем до него
        if (!this.pc || m.s !== this.sid || !this.pc.remoteDescription) {
          if (this.pend.s !== m.s) this.pend = { s: m.s, c: [] };
          this.pend.c.push(m.c); return;
        }
        await this.pc.addIceCandidate(m.c);
      }
    } catch (e) { /* чужой или устаревший сигнал — не страшно, сработает таймаут */ }
  }
  async _flush(pc) {
    if (this.pend.s !== this.sid) return;
    const c = this.pend.c; this.pend = { s: this.sid, c: [] };
    for (const x of c) { try { await pc.addIceCandidate(x); } catch (e) { } }
  }
  _beat(pc) {
    if (this.pc !== pc) return;
    try { if (this.f.readyState === 'open') this.f.send('h'); } catch (e) { }
    if (performance.now() - this.lastRx > 12000) { this._dead('второй молчит 12 с'); return; }
    if (((performance.now() - this.opened) / 1000 | 0) % 5 === 0) this._stats(pc);
    this._emit();
  }
  _rx(data) {
    const was = this.ok;
    this.lastRx = performance.now();
    if (!was) this._emit();
    if (data === 'h') return;
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (Array.isArray(m)) this.o.onMsg(m[0], m[1]);
  }
  // какой путь выбран: host — локальная сеть или один компьютер, srflx/prflx — через интернет напрямую, relay — ретранслятор TURN
  async _stats(pc) {
    try {
      const rep = await pc.getStats(); let pair = null; const c = {};
      rep.forEach(s => {
        if (s.type === 'transport' && s.selectedCandidatePairId) pair = rep.get(s.selectedCandidatePairId);
        if (s.type === 'local-candidate' || s.type === 'remote-candidate') c[s.id] = s;
      });
      if (!pair) rep.forEach(s => { if (!pair && s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated) pair = s; });
      if (!pair || this.pc !== pc) return;
      const l = c[pair.localCandidateId] || {}, r = c[pair.remoteCandidateId] || {};
      const t = [l.candidateType, r.candidateType];
      this.kind = t.includes('relay') ? 'relay' : t[0] === 'host' && t[1] === 'host' ? 'host' : 'net';
      if (pair.currentRoundTripTime) this.rtt = Math.round(pair.currentRoundTripTime * 1000);
    } catch (e) { }
  }
  send(ev, data, fast) {
    if (this.st !== 'open') return false;
    const ch = fast ? this.f : this.r;
    try {
      if (ch.readyState !== 'open' || ch.bufferedAmount > 1 << 20) return false;
      ch.send(JSON.stringify([ev, data])); return true;
    } catch (e) { return false; }
  }
  _dead(why) {
    if (this.st === 'fail') return;
    this.close(true); this.st = 'fail'; this.why = why || ''; this._emit();
  }
  close(quiet) {
    clearTimeout(this.to); clearInterval(this.hb);
    const pc = this.pc, r = this.r, f = this.f;
    this.pc = null; this.r = null; this.f = null; this.sid = '';
    this.pend = { s: '', c: [] };
    if (r) { try { r.onopen = r.onclose = r.onmessage = null; r.close(); } catch (e) { } }
    if (f) { try { f.onopen = f.onclose = f.onmessage = null; f.close(); } catch (e) { } }
    if (pc) {
      try { pc.onicecandidate = pc.onicegatheringstatechange = pc.oniceconnectionstatechange = pc.onconnectionstatechange = null; pc.close(); } catch (e) { }
    }
    this.st = 'idle';
    if (!quiet) this._emit();
  }
  static ctype(c) { const m = /\btyp (\w+)/.exec(c || ''); return m ? m[1] : ''; }
  // сводка для журнала: мои адреса / адреса второго / ICE
  diag() {
    const f = o => o ? 'host ' + o.host + ', stun ' + o.srflx + (o.relay ? ', turn ' + o.relay : '') : '—';
    return 'мои адреса: ' + f(this.lc) + (this.gath ? '' : ' (сбор не закончен)') + '; адреса второго: ' + f(this.rc) + '; ICE: ' + (this.ice || '?');
  }
  // почему не вышло напрямую — человеческими словами
  explain() {
    if (this.wasOpen) return 'соединение было, но оборвалось (' + (this.why || '?') + ')';
    const L = this.lc || {}, Rm = this.rc || {};
    const rAll = (Rm.host | 0) + (Rm.srflx | 0) + (Rm.relay | 0) + (Rm.prflx | 0);
    const lAll = (L.host | 0) + (L.srflx | 0) + (L.relay | 0);
    if (!lAll && !rAll) return 'ни у вас, ни у второго WebRTC не нашёл ни одного сетевого адреса';
    if (!rAll) return 'от второго игрока не пришло ни одного адреса (у него WebRTC не запустился или сообщения через сервер не доходят)';
    if (!L.srflx && !Rm.srflx) return 'ни у вас, ни у второго не отвечают STUN-серверы (свой внешний адрес не узнать — похоже, блокирует провайдер или VPN)';
    if (!L.srflx) return 'у вас не отвечают STUN-серверы — свой внешний адрес не узнать (похоже, блокирует провайдер или VPN)';
    if (!Rm.srflx) return 'у второго игрока не отвечают STUN-серверы — его внешний адрес не узнать (похоже, блокирует провайдер или VPN)';
    return 'адреса известны у обоих, но роутер, провайдер или VPN одного из игроков не пропускает прямое соединение (строгий NAT)';
  }
  // словами — для значка на экране и окна сети
  label() {
    if (this.ok) return this.kind === 'relay' ? 'напрямую (ретранслятор)' : this.kind === 'host' ? 'напрямую (локальная сеть)' : 'напрямую';
    if (this.st === 'connecting') return 'ищу прямой путь…';
    return 'через сервер';
  }
}

// ---------- Свой сервер по WebSocket ----------
// Состояния и коды ошибок — как у Photon, чтобы net.js работал с обоими одинаково.
const ZX_WS_STATE = { Error: -1, Uninitialized: 0, ConnectingToNameServer: 1, ConnectedToNameServer: 2, ConnectingToMasterserver: 3,
  ConnectedToMaster: 4, JoinedLobby: 5, ConnectingToGameserver: 6, ConnectedToGameserver: 7, Joined: 8, Disconnected: 10 };

class ZXWsClient {
  constructor(url) {
    this.url = url; this.st = 0; this.uid = ''; this.nick = ''; this.ws = null; this.room = null; this.rooms = [];
    this.nr = 0; this.n = 0; this._rj = false; this.hb = 0; this.lastRx = 0; this.eosInfo = null;
    const nop = () => { };
    this.onStateChange = nop; this.onError = nop; this.onRoomListUpdate = nop; this.onJoinRoom = nop;
    this.onActorJoin = nop; this.onActorSuspend = nop; this.onActorLeave = nop; this.onEvent = nop; this.onOperationResponse = nop; this.onEosInfo = nop; this.onP2pErr = nop;
  }
  static get State() { return ZX_WS_STATE; }
  setUserId(u) { this.uid = u; }
  state() { return this.st; }
  _set(s) { if (this.st === s) return; this.st = s; try { this.onStateChange(s); } catch (e) { console.error(e); } }
  isConnectedToMaster() { return this.st === ZX_WS_STATE.JoinedLobby || this.st === ZX_WS_STATE.ConnectedToMaster || this.st === ZX_WS_STATE.Joined; }
  isJoinedToRoom() { return this.st === ZX_WS_STATE.Joined; }
  connectToRegionMaster() { this._open(null); return true; }
  _tx(m) {
    const ws = this.ws; if (!ws || ws.readyState !== 1) return false;
    try { ws.send(JSON.stringify(m)); return true; } catch (e) { return false; }
  }
  _open(after) {
    const S = ZX_WS_STATE;
    if (this.ws) {
      const old = this.ws; this.ws = null; clearInterval(this.hb);
      try { old.onopen = old.onmessage = old.onclose = old.onerror = null; old.close(); } catch (e) { }
    }
    this._set(S.ConnectingToMasterserver);
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { this.ws = null; this._fail(null, 'неверный адрес'); return; }
    this.ws = ws;
    const to = setTimeout(() => { if (this.ws === ws && ws.readyState !== 1) { try { ws.close(); } catch (e) { } this._fail(ws, 'сервер не отвечает'); } }, 6000);
    ws.onopen = () => {
      clearTimeout(to); if (this.ws !== ws) return;
      this.lastRx = performance.now();
      this._tx({ op: 'hello', uid: this.uid, nick: this.nick, v: 1 });
      clearInterval(this.hb);
      let lastTick = performance.now(), graceUntil = 0;
      this.hb = setInterval(() => {         // сервер и клиент раз в 2 с говорят «я тут»; 8 с тишины — связь пропала
        if (this.ws !== ws) return;
        const now = performance.now(), dt = now - lastTick;
        lastTick = now;
        this._tx({ op: 'hb' });
        if (dt > 6000) { graceUntil = now + 1900; return; }   // после сна ОС/вкладки даём 1 интервал на ответ hb
        if (now < graceUntil) return;
        if (now - this.lastRx > 8000) { try { ws.close(); } catch (e) { } this._fail(ws, 'сервер молчит'); }
      }, 2000);
    };
    ws.onmessage = e => {
      if (this.ws !== ws) return;
      this.lastRx = performance.now();
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || typeof m !== 'object') return;
      this._rx(m, after);
    };
    ws.onclose = () => { clearTimeout(to); if (this.ws === ws) this._fail(ws, 'соединение закрыто'); };
    ws.onerror = () => { };
  }
  _fail(ws, why) {
    if (ws && this.ws !== ws) return;
    this.ws = null; clearInterval(this.hb); this._rj = false;
    try { this.onError(1040, why); } catch (e) { }
    this._set(ZX_WS_STATE.Error); this._set(ZX_WS_STATE.Disconnected);
  }
  _rx(m, after) {
    const S = ZX_WS_STATE;
    if (m.op === 'hello') {
      this.rooms = m.rooms || []; this._set(S.JoinedLobby);
      try { this.onRoomListUpdate(); } catch (e) { }
      if (after) after();
    } else if (m.op === 'rooms') { this.rooms = m.list || []; try { this.onRoomListUpdate(); } catch (e) { } }
    else if (m.op === 'hb') return;
    else if (m.op === 'eos') { this.eosInfo = m; try { this.onEosInfo(m); } catch (e) { } return; }
    else if (m.op === 'p2p_err') { try { this.onP2pErr(m); } catch (e) { } return; }
    else if (m.op === 'joined') {
      this._rj = false; this.room = { name: m.code, props: m.props || {} }; this.nr = m.nr; this.n = m.n;
      this._set(S.Joined); this.onJoinRoom(!!m.created);
    } else if (m.op === 'err') {
      if (this._rj) { this._rj = false; const ws = this.ws; try { ws && ws.close(); } catch (e) { } this._fail(ws, m.msg || 'нет места'); return; }
      if (this.st === S.ConnectingToGameserver) this._set(S.JoinedLobby);
      this.onOperationResponse(m.err, m.msg || '', m.req === 'create' ? 227 : 226);
    } else if (this.st !== S.Joined) return;
    else if (m.op === 'ev') this.onEvent(m.ev, m.d);
    else if (m.op === 'aj') { this.n = m.n; this.onActorJoin({ actorNr: m.nr }); }
    else if (m.op === 'as') this.onActorSuspend({ actorNr: m.nr });
    else if (m.op === 'al') { this.n = m.n; this.onActorLeave({ actorNr: m.nr }); }
  }
  createRoom(code, o) {
    o = o || {}; this._set(ZX_WS_STATE.ConnectingToGameserver);
    this._tx({ op: 'create', code: code, props: o.customGameProperties || {}, ttl: o.playerTTL || 0, max: o.maxPlayers || 2, nick: this.nick });
  }
  joinRoom(code, o) {
    this._set(ZX_WS_STATE.ConnectingToGameserver);
    this._tx({ op: 'join', code: code, rejoin: !!(o && o.rejoin), nick: this.nick });
  }
  raiseEvent(ev, d, fast) {
    if (this.st !== ZX_WS_STATE.Joined) throw new Error('не в комнате');
    this._tx(fast ? { op: 'ev', ev: ev, d: d, f: 1 } : { op: 'ev', ev: ev, d: d });
  }
  leaveRoom() { this._tx({ op: 'leave' }); this.room = null; this._set(ZX_WS_STATE.JoinedLobby); }
  disconnect() {
    const ws = this.ws; this.ws = null; clearInterval(this.hb);
    if (ws) { try { ws.close(); } catch (e) { } }
    this._set(ZX_WS_STATE.Disconnected);
  }
  reconnectAndRejoin() {
    if (!this.room || this.ws) return false;
    const code = this.room.name; this._rj = true;
    this._open(() => { this._set(ZX_WS_STATE.ConnectingToGameserver); this._tx({ op: 'join', code: code, rejoin: true, nick: this.nick }); });
    return true;
  }
  myActor() { const me = this; return { actorNr: this.nr, setName(n) { me.nick = n; me._tx({ op: 'name', nick: n }); } }; }
  myRoom() { const r = this.room; return { getCustomProperty: k => r && r.props[k] }; }
  myRoomActorCount() { return this.n; }
  availableRooms() { return (this.rooms || []).map(r => ({ name: r.name, playerCount: r.n, getCustomProperty: k => r.props[k] })); }
}
