"use strict";
(function () {
  const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
  const BUILD_META = /*__BUILD_META__*/;
  const APP_VER = (BUILD_META && BUILD_META.ver) || '__APP_VER__';
  const root = document.documentElement, app = $('#app'), APP = 'Spectra Lumen ZX', VER = 'ver ' + APP_VER;
  const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const roms = { r48: b64(ROM48_B64), r128: b64(ROM128_B64), trdos: b64(ROMDOS_B64) };
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const svg = d => '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>';
  const IC = {
    open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', pause: 'M9 5v14M15 5v14', play: 'M8 5l11 7-11 7z',
    save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', load: 'M12 4v10M8 10l4 4 4-4M5 20h14', reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5', home: 'M4 11l8-7 8 7M6 10v10h12V10',
    kbd: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8', rew: 'M11 6l-7 6 7 6zM20 6l-7 6 7 6z', ff: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
    pad: 'M6.5 6.5h11c2.3 0 3.7 1.5 4.1 3.7l.9 4.7c.4 2.1-1 3.6-2.5 3.6-1.1 0-1.9-.6-2.7-1.7l-1-1.3H7.7l-1 1.3c-.8 1.1-1.6 1.7-2.7 1.7-1.5 0-2.9-1.5-2.5-3.6l.9-4.7C2.8 8 4.2 6.5 6.5 6.5zM7.6 9.3v3.4M5.9 11h3.4M15.3 12.3h.01M17.6 10h.01',
    keys: 'M4 5h16v14H4zM8 9h2M14 9h2M8 13h8', vol: 'M4 10v4h4l5 4V6L8 10z',
    gear: 'M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'
  };

  // ---------- sound: every emulated frame is an AudioBuffer scheduled right after the previous one ----------
  let actx = null, rate = 48000, gain = null, audioReady = false, nextS = 0;
  let lastActxTime = -1, lastActxWall = 0, audioStalled = false;
  const live = [];
  {
    const AC = window.AudioContext || window.webkitAudioContext, want = +(/[?&]rate=(\d+)/.exec(location.search) || [0, 48000])[1];
    try { actx = new AC({ latencyHint: 'interactive', sampleRate: want }); } catch (e) { try { actx = new AC(); } catch (e2) { } }
    if (actx) rate = actx.sampleRate;
  }
  function initAudio() { if (!actx) return; gain = actx.createGain(); gain.connect(actx.destination); audioReady = true; setVolume(); }
  const audioOK = () => audioReady && actx.state === 'running';
  const buffered = () => Math.max(0, nextS - actx.currentTime * rate);
  function pushAudio() {
    const n = zx.audioN; if (!n) return;
    const b = actx.createBuffer(2, n, rate);
    b.getChannelData(0).set(zx.audioL.subarray(0, n)); b.getChannelData(1).set(zx.audioR.subarray(0, n));
    const src = actx.createBufferSource(); src.buffer = b; src.connect(gain);
    const now = actx.currentTime * rate;
    if (nextS < now + rate * 0.004 || nextS > now + rate * 0.16) nextS = Math.ceil(now + rate * 0.035);
    src.start(nextS / rate); nextS += n;
    live.push(src); if (live.length > 24) live.shift();
  }
  function audioFlush() { for (const x of live) { try { x.stop(); } catch (e) { } } live.length = 0; nextS = 0; }
  function toggleMute() { if (cfg.vol > 0) { cfg.volPrev = cfg.vol; cfg.vol = 0; } else cfg.vol = cfg.volPrev > 0 ? cfg.volPrev : 70; $('#vol').value = cfg.vol; setVolume(); save(); }
  function setVolume() { if (gain) gain.gain.value = Math.pow(cfg.vol / 100, 1.6); $('#volBox').classList.toggle('zero', cfg.vol <= 0); $('#volBox').title = cfg.vol <= 0 ? 'Звук выключен' : 'Громкость ' + cfg.vol + '%'; }
  const wake = () => { if (actx && actx.state !== 'running') actx.resume().catch(() => { }); };
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'keyup', 'click', 'drop', 'touchend']) addEventListener(ev, wake, true);

  // Защита от браузерных «Назад/Вперёд» (боковые кнопки мыши, Alt+←/→, BrowserBack/Forward, свайп/история),
  // чтобы после горячего обновления окно нельзя было «отмотать» на старый ZX.html.
  (() => {
    for (const ev of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick']) {
      addEventListener(ev, e => {
        if (e.button === 3 || e.button === 4) { e.preventDefault(); e.stopPropagation(); }
      }, true);
    }
    addEventListener('keydown', e => {
      if (e.key === 'BrowserBack' || e.key === 'BrowserForward' || e.code === 'BrowserBack' || e.code === 'BrowserForward'
        || (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    const lockHist = user => {
      try {
        if (!history.state || !history.state.slzx) history.replaceState({ slzx: 1 }, '');
        history.pushState({ slzx: 2, u: user ? 1 : 0 }, '');
      } catch (e) { }
    };
    lockHist(false);
    const lockOnGesture = () => {
      try { if (!history.state || !history.state.u) history.pushState({ slzx: 2, u: 1 }, ''); } catch (e) { }
    };
    addEventListener('pointerdown', lockOnGesture, { capture: true, once: true });
    addEventListener('keydown', lockOnGesture, { capture: true, once: true });
    addEventListener('popstate', () => { lockHist(true); });
    try {
      if (window.navigation && window.navigation.addEventListener) {
        window.navigation.addEventListener('navigate', e => {
          if (e.navigationType === 'traverse' && e.cancelable) e.preventDefault();
        });
      }
    } catch (e) { }
  })();

  // ---------- machine ----------
  const zx = Spectrum(roms, rate), tape = Tape(zx);
  zx.tape = tape; zx.onTrap = tape.trap;
  let powered = false, paused = false, current = null, archive = null, quick = null, tAcc = 0, tLast = 0, coreNote = '', loadedSnap = null, afterLoad = 0;
  let ffHeld = false, rewHeld = false, backAcc = 0, histN = 0; const hist = [];

  // ---------- settings ----------
  const K = n => ZX_KEY_ID[n];
  const TURBO = 200;                 // особая «клавиша»: автоматический повтор огня
  const SCHEMES = {
    kempston: { n: 'Kempston', up: 103, down: 102, left: 101, right: 100, fire: 104, turbo: TURBO },
    sinclair1: { n: 'Sinclair 1', left: K('6'), right: K('7'), down: K('8'), up: K('9'), fire: K('0'), turbo: TURBO },
    sinclair2: { n: 'Sinclair 2', left: K('1'), right: K('2'), down: K('3'), up: K('4'), fire: K('5'), turbo: TURBO },
    cursor: { n: 'Cursor', left: K('5'), down: K('6'), up: K('7'), right: K('8'), fire: K('0'), turbo: TURBO },
    qaop: { n: 'QAOP + Space', up: K('Q'), down: K('A'), left: K('O'), right: K('P'), fire: K('SPACE'), turbo: TURBO }
  };
  const ACTS = [['up', 'Вверх'], ['down', 'Вниз'], ['left', 'Влево'], ['right', 'Вправо'], ['fire', 'Действие']];
  const ROLE_N = { up: 'Вверх', down: 'Вниз', left: 'Влево', right: 'Вправо', fire: 'Действие', turbo: 'Турбо' };
  const rowName = r => r.role ? ROLE_N[r.role] : 'клавиша Спектрума ' + tName(r.t);
  const PAD_IN = [['up', '↑'], ['down', '↓'], ['left', '←'], ['right', '→'], ['b0', 'A'], ['b1', 'B'], ['b2', 'X'], ['b3', 'Y'], ['b4', 'LB'], ['b5', 'RB'], ['b6', 'LT'], ['b7', 'RT'], ['b8', 'Back'], ['b9', 'Start'], ['b10', 'L3'], ['b11', 'R3']];
  const PAD_ROLE = { up: 'up', down: 'down', left: 'left', right: 'right', b0: 'fire' };
  // id, mode, accent, accent 2, base colour (10 = plain black)
  const THEMES = [['1', 'dark', '#e0208a', '#ff6ac0', '#12041a'], ['2', 'dark', '#e8451e', '#ffb347', '#150406'], ['3', 'dark', '#12b886', '#4de3c0', '#03121a'], ['4', 'dark', '#4f6bff', '#9a8bff', '#06061e'],
    ['5', 'dark', '#c8234b', '#ff6f8f', '#1a060d'], ['6', 'dark', '#2f7df6', '#5aa8ff', '#070c1a'], ['7', 'light', '#c98a12', '#9a6400', '#f7ecd5'], ['8', 'light', '#6a6cf0', '#4a4fd0', '#e7eaf4'],
    ['9', 'dark', '#9a5cff', '#ffc24a', '#07040d'], ['10', 'dark', '#3a82f6', '#8ab4ff', '#000000'],
    ['11', 'dark', '#4f74ff', '#3fd3e8', '#070618', 1], ['12', 'dark', '#e02949', '#ff9a3c', '#160406', 1],
    ['13', 'dark', '#a24dff', '#2fd8ff', '#09051c', 1], ['14', 'medium', '#774632', '#704734', '#9b7561'],
    ['15', 'medium', '#635078', '#685677', '#a69ca9']];
  const MODELS = { auto: 'Авто', 48: '48K', 128: '128K', pent: 'Pentagon 128' };
  const KB_DEF = () => [
    ['up', 'ArrowUp', 'KeyW'], ['down', 'ArrowDown', 'KeyS'], ['left', 'ArrowLeft', 'KeyA'],
    ['right', 'ArrowRight', 'KeyD'], ['fire', 'ControlLeft', 'ControlRight'], ['turbo', 'ShiftLeft', 'ShiftRight']
  ].flatMap(([role, primary, alternate]) => [
    { code: primary, role, t: SCHEMES.kempston[role], alternate: false },
    { code: alternate, role, t: SCHEMES.kempston[role], alternate: true }
  ]);
  const defaults = () => ({
    model: 'auto', vol: 70, volPrev: 70, theme: '4', ctl: 'classic', kbAlternate: false, kempMouse: true, hk: {}, tapeShow: false, tapeSpeed: 0, ff: 4, rew: 4, filter: 'none', bil: 50, lv: 50, lvRev: 2, sc: 2, xb: 2, lc: 40, lx: 50, cpu: 1, fps: 0, assocAsked: false, barOrder: null, barLock: true, cacheData: false, crashLog: false, autoUpdate: true,
    barItems: ['save', 'load', 'sep', 'rew', 'ff', 'sep', 'power', 'reset', 'sep', 'kbd', 'pad', 'open', 'pause'],
    bar: { open: false, save: true, load: true, rew: true, ff: true, pause: false, power: true, reset: true, kbd: true, pad: true },
    nk: { up: ['KeyW', 'ArrowUp', 'Numpad8'], down: ['KeyS', 'ArrowDown', 'Numpad2', 'Numpad5'], left: ['KeyA', 'ArrowLeft', 'Numpad4'], right: ['KeyD', 'ArrowRight', 'Numpad6'], fire: ['KeyO', 'ControlRight', 'Numpad0'] },
    pad: { scheme: 'kempston', map: { up: 103, down: 102, left: 101, right: 100, b0: 104, b1: K('SPACE'), b2: -1, b3: -1, b4: -1, b5: -1, b6: -1, b7: -1, b8: -1, b9: K('ENTER'), b10: -1, b11: -1 } },
    kb: { scheme: 'kempston', rows: KB_DEF() }
  });
  function migrateKbRows(rows) {
    const counts = {};
    for (const row of rows) {
      if (!row.role) continue;
      counts[row.role] = (counts[row.role] || 0) + 1;
      // In saved layouts the second binding for each joystick action was the second column.
      row.alternate ??= counts[row.role] === 2;
    }
    if (!counts.turbo) rows.push(...KB_DEF().filter(r => r.role === 'turbo' && !rows.some(x => x.code === r.code)));
  }
  let cfg = defaults();
  try {
    const s = JSON.parse(localStorage.getItem('zx.cfg3') || 'null');
    if (s && typeof s === 'object' && s.pad && s.kb && s.nk) {
      const d = defaults(); cfg = Object.assign(d, s);
      cfg.pad = Object.assign(defaults().pad, s.pad);
      cfg.pad.map = Object.assign(defaults().pad.map, s.pad.map);
      cfg.bar = Object.assign(defaults().bar, s.bar);
      cfg.nk = Object.assign(defaults().nk, s.nk);
      cfg.kb = Object.assign(defaults().kb, s.kb);
    }
    if (!Array.isArray(cfg.kb.rows)) cfg.kb.rows = KB_DEF();
    else cfg.kb.rows = cfg.kb.rows.filter(r => r && typeof r === 'object');
    if (cfg.kb.sets && typeof cfg.kb.sets === 'object') {
      for (const k of Object.keys(cfg.kb.sets)) {
        if (!Array.isArray(cfg.kb.sets[k])) delete cfg.kb.sets[k];
        else cfg.kb.sets[k] = cfg.kb.sets[k].filter(r => r && typeof r === 'object');
      }
    } else delete cfg.kb.sets;
    cfg.ctl = 'classic'; if (!cfg.hk || typeof cfg.hk !== 'object') cfg.hk = {};
    cfg.autoUpdate = cfg.autoUpdate !== false;
    delete cfg.themeMotion;                          // анимации фона больше нет — старая настройка не нужна
    if (cfg.lvRev !== 2) { cfg.lv = 50; cfg.lvRev = 2; }   // у Lumen Vision ползунок теперь — гамма ±40% от 50; старое значение значило другое
    if (cfg.kb.sets && Array.isArray(cfg.kb.sets[cfg.kb.scheme])) cfg.kb.rows = cfg.kb.sets[cfg.kb.scheme];
    if (!(cfg.cpu >= 1) || cfg.cpu > 2) cfg.cpu = 1; cfg.cpu = Math.round(cfg.cpu * 20) / 20; cfg.fps = cfg.fps >= 0 && cfg.fps <= 100 ? Math.round(cfg.fps) : 0; if (s && s.fpsOn === false) cfg.fps = 0; delete cfg.fpsOn;
    zx.wantCpu = cfg.cpu; zx.setCpu(cfg.cpu);
    if (!THEMES.some(t => t[0] === cfg.theme)) cfg.theme = '4'; cfg.model = 'auto'; const OLDF = { scale2x: ['scale', 2], scale3x: ['scale', 3], scale4x: ['scale', 4], xbr2x: ['xbr', 2], lumen1: ['lumenclear', 40], lumen2: ['lumenmix', 40], lumen3: ['lumenmix', 70] };
    if (OLDF[cfg.filter]) { const o = OLDF[cfg.filter]; cfg.filter = o[0]; cfg[FILTERS[o[0]].par] = o[1]; }
    if (!FILTERS[cfg.filter]) cfg.filter = 'none';
    for (const k in FILTERS) { const F = FILTERS[k]; if (F.par && !(cfg[F.par] >= F.min && cfg[F.par] <= F.max)) cfg[F.par] = F.def; }
    for (const rows of new Set([cfg.kb.rows, ...Object.values(cfg.kb.sets || {})])) if (Array.isArray(rows)) migrateKbRows(rows);
  } catch (e) { cfg = defaults(); zx.wantCpu = cfg.cpu; zx.setCpu(cfg.cpu); }
  const save = () => { try { localStorage.setItem('zx.cfg3', JSON.stringify(cfg)); } catch (e) { } };
  // Each control type keeps its own keys, so a key can be changed for one type or for all of them at once.
  function kbSets() {
    cfg.kb.sets ??= {};
    for (const sc in SCHEMES) {
      cfg.kb.sets[sc] ??= cfg.kb.rows.map(r => ({ ...r, t: r.role ? SCHEMES[sc][r.role] : r.t }));
    }
    if (cfg.kb.scheme === 'custom') cfg.kb.sets.custom = cfg.kb.rows;
    return cfg.kb.sets;
  }
  function checkBox(label, checked, change) {
    const wrap = el('label', 'chk'), input = el('input'), mark = el('span', 'checkMark');
    input.type = 'checkbox';
    input.checked = checked;
    input.onchange = () => change(input);
    mark.setAttribute('aria-hidden', 'true');
    wrap.append(input, mark, document.createTextNode(label));
    return wrap;
  }
  function setTheme(id) {
    const t = THEMES.find(x => x[0] === id) || THEMES[3]; cfg.theme = t[0]; save();
    root.dataset.mode = t[1]; root.dataset.theme = t[0];
    if (t[5]) root.dataset.collage = '1'; else delete root.dataset.collage; const st = root.style;
    st.setProperty('--acc', t[2]); st.setProperty('--acc2', t[3]); st.setProperty('--base', t[4]);
    st.setProperty('--bgimg', t[0] === '10' ? 'none' : 'var(--bg' + t[0] + ')'); st.setProperty('--icimg', 'var(--ic' + (t[0] === '10' ? '9' : t[0]) + ')');
    $$('.sw button').forEach(b => {
      const chosen = b.dataset.th === cfg.theme;
      b.classList.toggle('sel', chosen);
      b.setAttribute('aria-pressed', chosen);
    });
  }
  function themeSquares() {
    const sw = el('div', 'sw');
    const names = { 1: 'Малиновая', 2: 'Огненная', 3: 'Бирюзовая', 4: 'Сине-фиолетовая', 14: 'Шоколад', 15: 'Персидский жемчуг' };
    for (const [id, mode] of THEMES) {
      const chosen = cfg.theme === id, b = el('button', chosen ? 'sel' : '');
      b.dataset.th = id;
      b.setAttribute('aria-label', names[id] || 'Тема ' + id);
      if (mode === 'medium') b.title = names[id];
      b.setAttribute('aria-pressed', chosen);
      if (id !== '10') b.style.backgroundImage = 'var(--bg' + id + ')';
      b.onclick = ev => { ev.stopPropagation(); setTheme(id); };
      sw.appendChild(b);
    }
    return sw;
  }
  const tName = t => t < 0 || t === undefined ? 'не назначено' : t === TURBO ? 'Турбо (автоогонь)' : t >= 100 ? 'Kempston ' + ['→', '←', '↓', '↑', 'огонь'][t - 100]
    : ({ CAPS: 'Caps Shift', SYM: 'Symbol Shift', ENTER: 'Enter', SPACE: 'Space' })[ZX_KEYS[t]] || ZX_KEYS[t];
  const codeName = c => ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ControlRight: 'Right Ctrl', ControlLeft: 'Left Ctrl', AltRight: 'Right Alt', AltLeft: 'Left Alt',
    ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Space: 'Пробел', Backquote: '`', '': '—' })[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

  // ---------- hot keys: id, name, default key, action, hold ----------
  const HK = [
    ['open', 'Открыть файл', 'F4', () => pickFile(false)], ['restart', 'Перезапустить игру', 'F1', () => restart()], ['power', 'Сброс к стартовому экрану', 'F12', () => powerOff()],
    ['rew', 'Перемотка назад (держать)', 'F2', null, true], ['ff', 'Перемотка вперёд (держать)', 'F3', null, true],
    ['save', 'Сохранить состояние', 'F5', () => quickSave()], ['load', 'Загрузить состояние', 'F7', () => quickLoad()],
    ['pause', 'Пауза', 'Escape', () => togglePause()], ['mute', 'Звук выключить / включить', 'F6', () => toggleMute()],
    ['kbd', 'Клавиатура Спектрума', 'Tab', () => toggleOsk()], ['ctl', 'Управление', 'F8', () => openCtl()],
    ['settings', 'Настройки', 'F10', () => toggleSheet('set')], ['full', 'Полный экран', 'F11', () => fullscreen()]];
  const hkCode = id => { const h = HK.find(x => x[0] === id); if (!h) return ''; return cfg.hk[id] !== undefined ? cfg.hk[id] : h[2]; };
  function hkOf(code) { return HK.find(h => hkCode(h[0]) === code) || null; }
  // В сетевом режиме (комната, «НАЧАТЬ», игра) выключено: перемотка, сохранения, пауза эмулятора — сбили бы синхронность машин;
  // открыть файл, сброс, клавиатура Спектрума, управление, настройки — как и кнопки верхней панели (заблокированы, см. .netLock).
  const NET_OFF = ['rew', 'ff', 'save', 'load', 'pause', 'open', 'restart', 'power', 'kbd', 'ctl', 'settings'];
  const netLock = () => !!(window.ZXNet && ZXNet.active());
  const hkName = id => { const c = hkCode(id); return c ? codeName(c).replace('Escape', 'Esc') : '—'; };

  // ---------- input ----------
  // held: source → Spectrum targets; heldA: source → action of the new controls (expanded to whatever the game reads)
  const held = new Map(), heldA = new Map();
  let autoS = 'qaop', autoKemp = false, candS = '', seenFrames = 0;
  const kbRowOn = row => !row.alternate || cfg.kbAlternate;
  // Турбо: та же кнопка огня, но нажимается и отпускается сама, примерно десять раз в секунду.
  let turboN = 0, turboOn = true, turboUsed = false;
  function fireTargets(dev) {
    if (dev === 'p') { const t = cfg.pad.map.b0; return t >= 0 && t !== TURBO ? [t] : [SCHEMES[cfg.pad.scheme] ? SCHEMES[cfg.pad.scheme].fire : 104]; }
    const ts = cfg.kb.rows.filter(r => kbRowOn(r) && r.role === 'fire' && r.t >= 0 && r.t !== TURBO).map(r => r.t);
    return ts.length ? ts : [(SCHEMES[cfg.kb.scheme] || SCHEMES.kempston).fire];
  }
  function turboTick() {
    if (!turboUsed) { if (!turboOn) { turboOn = true; } turboN = 0; return; }
    if (plus && plus.active) return;      // в Plus турбо щёлкает по шагам игры (plusTurbo), а не по кадрам экрана
    turboN++;
    const on = (turboN % 6) < 3;
    if (on !== turboOn) { turboOn = on; refresh(); }
  }
  function refresh() {
    if (window.ZXNet && ZXNet.active()) return;   // в сетевой игре нажатия раскладывает сеть
    zx.keys.fill(0); let k = 0; turboUsed = false;
    const put = t => { if (t >= 100 && t !== TURBO) k |= 1 << (t - 100); else if (t >= 0 && t < 100) zx.setKey(t, true); };
    for (const [id, ts] of held) for (const t of ts) {
      if (t === TURBO) { turboUsed = true; if (turboOn) for (const ft of fireTargets(id[0])) put(ft); }
      else put(t);
    }
    for (const a of heldA.values()) { k |= 1 << (SCHEMES.kempston[a] - 100); if (autoS) zx.setKey(SCHEMES[autoS][a], true); }
    zx.kempston = k;
  }
  // look at what the program reads and choose the keys to press for it
  function autoDetect() {
    const rr = zx.rowReads, R = []; for (let i = 0; i < 8; i++) if (rr[i] >= 4) R.push(i);
    const kemp = zx.kempReads >= 4; rr.fill(0); zx.kempReads = 0; zx.multiReads = 0;
    const has = n => R.includes(n);
    let s;
    if (R.length === 0) s = kemp ? '' : autoS;
    else if (R.length === 8) s = 'qaop';
    else if (R.length === 1 && has(4)) s = 'sinclair1';
    else if (R.length === 1 && has(3)) s = 'sinclair2';
    else if (R.length === 2 && has(3) && has(4)) s = 'cursor';
    else s = 'qaop';
    if (kemp) autoKemp = true;
    if (s === candS && s !== autoS) { autoS = s; refresh(); updatePadChip(); }
    candS = s;
  }
  const NAT = {
    Enter: [K('ENTER')], NumpadEnter: [K('ENTER')], Space: [K('SPACE')], ShiftLeft: [K('CAPS')], ShiftRight: [K('SYM')], ControlLeft: [K('SYM')], ControlRight: [K('SYM')],
    Backspace: [K('CAPS'), K('0')], Delete: [K('CAPS'), K('0')], CapsLock: [K('CAPS'), K('2')],
    Comma: [K('SYM'), K('N')], Period: [K('SYM'), K('M')], Semicolon: [K('SYM'), K('O')], Quote: [K('SYM'), K('7')], Slash: [K('SYM'), K('V')], Minus: [K('SYM'), K('J')], Equal: [K('SYM'), K('L')]
  };
  for (let i = 0; i < 26; i++) { const c = String.fromCharCode(65 + i); NAT['Key' + c] = [K(c)]; }
  for (let i = 0; i < 10; i++) { NAT['Digit' + i] = [K('' + i)]; NAT['Numpad' + i] = [K('' + i)]; }
  const actOf = code => { for (const a in cfg.nk) if (cfg.nk[a].includes(code)) return a; return null; };
  function keyTargets(code, net) {
    if (cfg.ctl === 'classic') {
      const rows = (net ? kempRows() : cfg.kb.rows).filter(r => r.code === code && kbRowOn(r));
      if (rows.length) return rows.map(r => r.t).filter(t => t >= 0);
    }
    return NAT[code] || null;
  }
  let capRow = -1, capAct = null, capHk = null;
  const downT = {}, relT = {};
  // пишут в чат сетевой игры или форму обратной связи — клавиши не идут ни в игру, ни в горячие
  const inChat = e => !!(e.target && e.target.closest && e.target.closest('.netChat'));
  const fbOpen = () => !!($('#fbSheet') && $('#fbSheet').classList.contains('show'));
  addEventListener('keydown', e => {
    if (fbOpen()) {
      if (e.code === 'Escape') { e.preventDefault(); closeFb(); }
      else if (e.ctrlKey && e.code === 'KeyN' && !e.altKey) { e.preventDefault(); if (netLock()) { if (!e.repeat) toast('В сетевой игре это выключено'); } else if (window.ZXNet) ZXNet.open(); }
      else if (e.ctrlKey && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); sendFb(); }
      return;
    }
    if (inChat(e)) {
      if (e.code === 'Escape') { e.preventDefault(); e.target.blur(); if (window.ZXNet) ZXNet.escape(); }
      return;
    }
    if (capAct) {
      e.preventDefault();
      if (e.code !== 'Escape') { for (const a in cfg.nk) cfg.nk[a] = cfg.nk[a].filter(c => c !== e.code); cfg.nk[capAct].push(e.code); save(); }
      capAct = null; renderSheet(); ctlHint(); return;
    }
    if (capHk) {
      e.preventDefault();
      if (e.code !== 'Escape' || capHk === 'pause') { for (const k in cfg.hk) if (cfg.hk[k] === e.code) cfg.hk[k] = ''; for (const h of HK) if (h[0] !== capHk && hkCode(h[0]) === e.code) cfg.hk[h[0]] = ''; cfg.hk[capHk] = e.code; save(); }
      capHk = null; renderSheet(); renderBar(); return;
    }
    if (capHint) {
      e.preventDefault();
      if (e.code === 'Escape') { capHint = null; pendKey = null; hideMenus(); refreshHints(); }
      else { pendKey = e.code; capHint.el.textContent = codeName(e.code); capHint.el.classList.remove('cap'); applyMenu(); }
      return;
    }
    if (e.code === 'Tab' && !e.repeat && plus && plus.two && current && current.plusMode === 'two' && plus.prof.coop && plus.prof.coop.dualView) {
      e.preventDefault(); plus.localSlot = plus.localSlot ? 0 : 1; return;
    }
    if (capRow >= 0) {
      e.preventDefault();
      if (e.code !== 'Escape') {
        const clash = cfg.kb.rows.find((r, i) => i !== capRow && r.code === e.code);
        if (clash) toast(codeName(e.code) + ' уже занята: ' + rowName(clash) + '. Выберите другую клавишу.', true);
        else { const r = cfg.kb.rows[capRow]; if (r) r.code = e.code; save(); ctlHint(); }
      }
      capRow = -1; renderSheet(); return;
    }
    if (window.ZXNet && ZXNet.asking()) {             // «Вы точно хотите прервать сетевую игру?»
      e.preventDefault();
      if (e.code === 'Escape') ZXNet.hideAsk(); else if (e.code === 'Enter' || e.code === 'NumpadEnter') ZXNet.confirm();
      return;
    }
    const net = window.ZXNet && ZXNet.active();
    // Esc (или своя клавиша паузы) в сетевой игре — пауза у обоих / продолжить
    if (net && !sheetOpen() && !pickerOpen() && !ZXNet.isOpen() && (e.code === 'Escape' || (hkOf(e.code) || [])[0] === 'pause')) {
      e.preventDefault(); if (!e.repeat && performance.now() - rvEscAt >= 250) ZXNet.escape(); return;
    }
    if (net && !e.ctrlKey && !sheetOpen() && !pickerOpen() && !ZXNet.isOpen()) {
      const h0 = hkOf(e.code);                         // перезапуск и сброс — можно: они прерывают сетевую игру
      if (h0 && NET_OFF.includes(h0[0])) { e.preventDefault(); if (!e.repeat) toast('В сетевой игре это выключено'); return; }
    }
    if (window.ZXNet && ZXNet.isOpen() && !sheetOpen() && !pickerOpen()) {
      if (e.code === 'Escape') { e.preventDefault(); ZXNet.back(); }      // шаг назад: пароль/комната → список игр → «выйти?»
      else if (e.target.tagName !== 'INPUT') e.preventDefault();
      return;
    }
    if (plusWinOpen()) {
      if (e.code === 'Escape') { e.preventDefault(); plusWin(false); }
      else if (e.ctrlKey && e.code === 'KeyN' && !e.altKey) { e.preventDefault(); if (netLock()) { if (!e.repeat) toast('В сетевой игре это выключено'); } else if (window.ZXNet) ZXNet.open(); }
      else if (e.target.tagName !== 'INPUT') e.preventDefault();
      return;
    }
    if (window.ZXCat && ZXCat.isOpen()) {
      if (e.code === 'Escape') { e.preventDefault(); ZXCat.close(); }
      else if (e.ctrlKey && e.code === 'KeyN' && !e.altKey) { e.preventDefault(); if (netLock()) { if (!e.repeat) toast('В сетевой игре это выключено'); } else if (window.ZXNet) ZXNet.open(); }
      else if (e.target.tagName !== 'INPUT') e.preventDefault();
      return;
    }
    hideMenus();
    if (netLock() && e.ctrlKey && (e.code === 'KeyO' || e.code === 'KeyL' || e.code === 'KeyN' || e.code === 'KeyA')) { e.preventDefault(); if (!e.repeat) toast('В сетевой игре это выключено'); return; }
    if (e.ctrlKey && e.code === 'KeyO') { e.preventDefault(); pickFile(e.shiftKey && powered); return; }
    if (e.ctrlKey && e.code === 'KeyL') { e.preventDefault(); plusWin(false); if (window.ZXCat) ZXCat.open(); return; }
    if (e.ctrlKey && e.code === 'KeyA' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); plusWin(true); return; }
    if (e.ctrlKey && e.code === 'KeyN') { e.preventDefault(); if (window.ZXNet) ZXNet.open(); return; }
    if (e.altKey && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); if (!e.repeat) fullscreen(); return; }
    if (pickerOpen()) { if (e.code === 'Escape') closePicker(); e.preventDefault(); return; }
    if (sheetOpen()) {
      const h = hkOf(e.code);
      if (e.code === 'Escape' && aboutOpen()) { e.preventDefault(); closeAbout(); }  // сначала закрывается окно поверх
      else if (e.code === 'Escape' && advOpen()) { e.preventDefault(); closeAdv(); }
      else if (e.code === 'Escape') { e.preventDefault(); toggleSheet(null); }
      else if (h && (h[0] === 'ctl' || h[0] === 'settings') && !e.repeat) { e.preventDefault(); h[3](); }
      else {
        flashKbRow(e.code);
        const activates = (e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('button,summary');
        if (e.code !== 'Tab' && !activates && !e.target.closest?.('input,select')) e.preventDefault();
      }
      return;
    }
    if (e.target.closest?.('#empty') && (e.code === 'Space' || e.code === 'Enter') && e.target.matches('button,input')) return;
    const h = hkOf(e.code);
    if (h) { e.preventDefault(); if (h[4]) { if (h[0] === 'rew') rewHeld = true; else ffHeld = true; } else if (!e.repeat) { if (h[0] === 'pause' && performance.now() - rvEscAt < 250) return; h[3](); } return; }
    if (e.ctrlKey && (e.code === 'KeyR' || e.code === 'KeyW' || e.code === 'KeyT')) return;
    const a = cfg.ctl === 'new' ? actOf(e.code) : null, ts = a ? null : keyTargets(e.code, net);
    if (!a && !ts) return;
    e.preventDefault(); if (e.repeat) return;
    clearTimeout(relT[e.code]); downT[e.code] = performance.now();
    if (a) heldA.set('k:' + e.code, a); else held.set('k:' + e.code, ts);
    refresh();
  });
  // a very short tap must still last long enough for the Spectrum to see it
  addEventListener('keyup', e => {
    if (inChat(e)) return;
    { const h = hkOf(e.code); if (h && h[4]) { if (h[0] === 'rew') rewHeld = false; else ffHeld = false; return; } }
    const id = 'k:' + e.code; if (!held.has(id) && !heldA.has(id)) return;
    const left = 50 - (performance.now() - (downT[e.code] || 0)), rel = () => { const a = held.delete(id), b = heldA.delete(id); if (a || b) refresh(); };
    if (left > 0) relT[e.code] = setTimeout(rel, left); else rel();
  });
  // перемотка одним щелчком: клавишу держать нельзя, поэтому мотаем примерно секунду и останавливаемся
  let nudgeT = null;
  function nudge(which) {
    if (netNo()) return;
    if (!powered) return;
    clearTimeout(nudgeT); ffHeld = rewHeld = false;
    if (paused) togglePause();
    if (which === 'rew') rewHeld = true; else ffHeld = true;
    nudgeT = setTimeout(() => { ffHeld = rewHeld = false; }, 1000);
  }
  function releaseKeys() { for (const m of [held, heldA]) for (const k of [...m.keys()]) if (k[0] === 'k') m.delete(k); ffHeld = rewHeld = false; refresh(); }
  addEventListener('blur', releaseKeys);

  // gamepads
  let padSig = '', padActive = new Set(), padName = '', comboWas = false;
  const seenPads = new Set(), deadPads = new Set();
  function pollPads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const act = new Set(); let name = '';
    for (const p of pads) {
      if (!p || !p.connected || deadPads.has(p.index)) continue;
      if (!name) name = p.id;
      if (!seenPads.has(p.index + p.id)) { seenPads.add(p.index + p.id); toast('Геймпад подключён: ' + shortPad(p.id) + (cfg.ctl === 'new' ? ' · управление подстроится само' : ' · раскладка ' + schemeName(cfg.pad.scheme))); }
      const std = p.mapping === 'standard', B = i => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5);
      for (let i = 0; i < 12; i++) if (B(i)) act.add('b' + i);
      if (std) { if (B(12)) act.add('up'); if (B(13)) act.add('down'); if (B(14)) act.add('left'); if (B(15)) act.add('right'); }
      else {
        const hat = p.axes[9];
        if (hat !== undefined && hat >= -1.01 && hat <= 1.01) {
          const d = Math.round((hat + 1) * 3.5);
          if (d === 7 || d === 0 || d === 1) act.add('up'); if (d >= 1 && d <= 3) act.add('right'); if (d >= 3 && d <= 5) act.add('down'); if (d >= 5 && d <= 7) act.add('left');
        }
        if (p.axes.length >= 8 && p.axes.length !== 10) { if (p.axes[6] < -0.5) act.add('left'); if (p.axes[6] > 0.5) act.add('right'); if (p.axes[7] < -0.5) act.add('up'); if (p.axes[7] > 0.5) act.add('down'); }
      }
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (ax < -0.5) act.add('left'); if (ax > 0.5) act.add('right'); if (ay < -0.5) act.add('up'); if (ay > 0.5) act.add('down');
    }
    const sig = [...act].sort().join(',');
    if (name !== padName) { padName = name; updatePadChip(); if (sheetOpen()) renderSheet(); }
    if (sig === padSig) return;
    padSig = sig; padActive = act;
    const combo = act.has('b8') && act.has('b9');           // Select + Start → start screen
    if (combo && !comboWas && powered && !sheetOpen()) powerOff();
    comboWas = combo;
    for (const [id] of PAD_IN) {
      const on = act.has(id), role = cfg.ctl === 'new' ? PAD_ROLE[id] : null, t = cfg.pad.map[id];
      if (role) { if (on) heldA.set('p:' + id, role); else heldA.delete('p:' + id); held.delete('p:' + id); }
      else { heldA.delete('p:' + id); if (on && t >= 0) held.set('p:' + id, [t]); else held.delete('p:' + id); }
    }
    refresh(); wake();
    if (sheetOpen()) $$('.bind[data-in]').forEach(x => x.classList.toggle('act', act.has(x.dataset.in)));
  }
  const shortPad = id => id.replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*$/i, '').replace(/\s*\(.*?\)\s*$/, '').trim() || 'геймпад';
  addEventListener('gamepadconnected', e => { if (e.gamepad) deadPads.delete(e.gamepad.index); pollPads(); });
  addEventListener('gamepaddisconnected', e => { if (e.gamepad) { deadPads.add(e.gamepad.index); seenPads.delete(e.gamepad.index + e.gamepad.id); } toast('Геймпад отключён'); padSig = '?'; pollPads(); updatePadChip(); });
  const schemeName = s => SCHEMES[s] ? SCHEMES[s].n : 'своя';
  function updatePadChip() {
    $('#cPad').classList.toggle('live', !!padName);
    const net = window.ZXNet && ZXNet.active();
    $('#padTxt').textContent = (padName ? 'геймпад: ' : 'клавиатура: ') + (net ? 'Kempston · сеть' : schemeName(padName ? cfg.pad.scheme : cfg.kb.scheme));
    ctlHint();
  }
  let capHint = null, pendKey = null;
  const ALT_WARNING = 'Этот пресет может мешать нестандартному управлению в играх.';
  function alternateToggle() {
    const wrap = checkBox('Дополнительное управление', cfg.kbAlternate, input => {
      cfg.kbAlternate = input.checked;
      capHint = pendKey = null;
      capRow = -1;
      releaseKeys();
      save();
      ctlHint();
      if (sheetKind === 'kb') {
        renderSheet();
        $('#sheetBody [data-kb-alternate-check] input').focus({ preventScroll: true });
      }
      if (activeNetKeysEl && activeNetKeysEl.isConnected) renderNetKeys(activeNetKeysEl);
    });
    wrap.dataset.kbAlternateCheck = '';
    return wrap;
  }
  $('#ctlPresetToggle').appendChild(alternateToggle());
  $('#ctlPresetWarning').textContent = ALT_WARNING;
  function ctlHint() {
    const primary = $('#ctlPrimary'), alternate = $('#ctlAlternate');
    primary.replaceChildren(el('span', 'ctlScheme', 'Управление: ' + schemeName(cfg.kb.scheme)));
    alternate.replaceChildren();
    alternate.classList.toggle('bindingsOff', !cfg.kbAlternate);
    $('#ctlPresetToggle input').checked = cfg.kbAlternate;
    const chip = (role, idx, row) => {
      const on = capHint && capHint.role === role && capHint.idx === idx;
      const b = el('button', 'kbd' + (on ? ' cap' : ''), on ? 'нажмите клавишу…' : codeName(row.code));
      b.disabled = !kbRowOn(row);
      if (b.disabled) return b;
      if (on) capHint.el = b;                      // ctlHint() rebuilds the chips, keep pointing at the live one
      b.title = 'Щёлкните и нажмите новую клавишу';
      b.onclick = e => { e.stopPropagation(); hideMenus(); capHint = { role, idx, alternate: row.alternate }; pendKey = null; ctlHint(); };
      b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); hideMenus(); capHint = { role, idx, alternate: row.alternate, el: b }; pendKey = null; applyMenu(); };
      return b;
    };
    for (const role of ['up', 'left', 'down', 'right', 'fire', 'turbo']) {
      cfg.kb.rows.filter(r => r.role === role).forEach((row, index) => {
        if (!row.code) return;
        const group = row.alternate ? alternate : primary;
        if (role === 'fire' || role === 'turbo') group.appendChild(el('b', 'rl', role));
        group.appendChild(chip(role, index, row));
      });
    }
  }
  let activeNetKeysEl = null;
  function refreshHints() {
    ctlHint();
    if (activeNetKeysEl && activeNetKeysEl.isConnected) renderNetKeys(activeNetKeysEl);
  }
  function renderNetKeys(line) {
    activeNetKeysEl = line;
    line.replaceChildren();
    const rows = kempRows();
    const byRole = {};
    for (const role of ['up', 'left', 'down', 'right', 'fire', 'turbo']) {
      byRole[role] = rows.filter(r => r.role === role);
    }
    const chip = (role, idx, row) => {
      const on = capHint && capHint.role === role && capHint.idx === idx && capHint.scheme === 'kempston';
      const b = el('button', 'kbd' + (on ? ' cap' : ''), on ? 'нажмите клавишу…' : codeName(row.code));
      if (on) capHint.el = b;
      b.title = 'Щёлкните и нажмите новую клавишу (правая кнопка — сбросить)';
      b.onclick = e => { e.stopPropagation(); hideMenus(); capHint = { role, idx, alternate: !!row.alternate, scheme: 'kempston' }; pendKey = null; refreshHints(); };
      b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); hideMenus(); capHint = { role, idx, alternate: !!row.alternate, scheme: 'kempston', el: b }; pendKey = null; applyMenu(); };
      return b;
    };
    const lab = t => el('b', 'rl', t);
    const maxIdx = Math.max(...Object.values(byRole).map(a => a.length));
    let shown = 0;
    for (let i = 0; i < maxIdx; i++) {
      const active = ['up', 'left', 'down', 'right', 'fire', 'turbo'].some(role => byRole[role][i] && byRole[role][i].code && kbRowOn(byRole[role][i]));
      if (!active) continue;
      if (shown++) line.appendChild(document.createTextNode(' или '));
      for (const a of ['up', 'left', 'down', 'right']) {
        const r = byRole[a][i];
        if (r && r.code && kbRowOn(r)) line.appendChild(chip(a, i, r));
      }
      const rf = byRole.fire[i];
      if (rf && rf.code && kbRowOn(rf)) { line.appendChild(lab('огонь')); line.appendChild(chip('fire', i, rf)); }
      const rt = byRole.turbo[i];
      if (rt && rt.code && kbRowOn(rt)) { line.appendChild(lab('турбо')); line.appendChild(chip('turbo', i, rt)); }
    }
  }
  function applyMenu() {
    const sc = (capHint && capHint.scheme) || cfg.kb.scheme;
    const m = $('#mFil'); m.innerHTML = '';
    m.appendChild(el('div', 'cap', pendKey ? 'Новая клавиша: ' + codeName(pendKey) + ' — применить' : ROLE_N[capHint.role] + ' — вернуть клавишу по умолчанию'));
    const mk = (t, fn) => { const b = el('button', 'it', t); b.onclick = () => { hideMenus(); fn(); }; m.appendChild(b); };
    if (pendKey) {
      mk('Только для «' + schemeName(sc) + '»', () => hintApply(false));
      mk('Для всех видов управления', () => hintApply(true));
      m.appendChild(el('hr'));
    }
    mk('Сбросить · только «' + schemeName(sc) + '»', () => hintReset(false));
    mk('Сбросить · все виды управления', () => hintReset(true));
    mk('Отмена', () => { capHint = null; pendKey = null; refreshHints(); });
    const r = (capHint && capHint.el ? capHint.el : $('#ctlHint')).getBoundingClientRect();
    placeMenu(m, Math.max(6, r.left - 40), r.bottom + 8);
  }
  // one key — one job: refuse a key that is already used in the sets we are about to change
  function keyBusy(sets, names, role, idx, code) {
    for (const sc of names) {
      const rows = sets[sc], mine = rows.filter(r => r.role === role)[idx];
      const clash = rows.find(r => r.code === code && r !== mine);
      if (clash) return { sc, clash };
    }
    return null;
  }
  function hintApply(all) {
    if (!capHint || !pendKey) return;
    const sc0 = capHint.scheme || cfg.kb.scheme;
    const role = capHint.role, idx = capHint.idx, code = pendKey, sets = kbSets();
    const names = all ? Object.keys(sets) : [sc0];
    const busy = keyBusy(sets, names, role, idx, code);
    if (busy) {
      toast(codeName(code) + ' уже занята: ' + rowName(busy.clash) + (all ? ' в «' + schemeName(busy.sc) + '»' : '') + '. Выберите другую клавишу.', true);
      capHint = null; pendKey = null; refreshHints(); return;
    }
    for (const sc of names) {
      const rows = sets[sc], mine = rows.filter(r => r.role === role)[idx];
      if (mine) mine.code = code;
      else rows.push({ code, role, t: (SCHEMES[sc] || SCHEMES.kempston)[role], alternate: capHint.alternate });
    }
    cfg.kb.rows = sets[cfg.kb.scheme];
    capHint = null; pendKey = null; save(); refreshHints(); updatePadChip(); if (sheetOpen()) renderSheet();
    toast(all ? 'Клавиша изменена для всех видов управления' : 'Клавиша изменена для «' + schemeName(sc0) + '»');
  }
  function hintReset(all) {
    if (!capHint) return;
    const sc0 = capHint.scheme || cfg.kb.scheme;
    const role = capHint.role, idx = capHint.idx, def = KB_DEF().filter(r => r.role === role)[idx], sets = kbSets();
    for (const sc of (all ? Object.keys(sets) : [sc0])) {
      const rows = sets[sc], mine = rows.filter(r => r.role === role)[idx];
      if (!mine) continue;
      if (def) { for (const r of rows) if (r.code === def.code && r !== mine) r.code = ''; mine.code = def.code; }
      else rows.splice(rows.indexOf(mine), 1);
      for (let i = rows.length - 1; i >= 0; i--) if (!rows[i].role && !rows[i].code) rows.splice(i, 1);
    }
    cfg.kb.rows = sets[cfg.kb.scheme];
    capHint = null; pendKey = null; save(); refreshHints(); updatePadChip(); if (sheetOpen()) renderSheet();
    toast(all ? 'Клавиша возвращена по умолчанию везде' : 'Клавиша возвращена по умолчанию для «' + schemeName(sc0) + '»');
  }

  // ---------- picture ----------
  const canvas = $('#screen'), c2d = canvas.getContext('2d');
  const small = document.createElement('canvas'); small.width = 320; small.height = 240;
  const s2d = small.getContext('2d'), img = s2d.createImageData(320, 240), fb8 = new Uint8ClampedArray(zx.fb.buffer);
  const stage = document.createElement('canvas'), st2d = stage.getContext('2d'); let stImg = null;
  const mid = document.createElement('canvas'); mid.width = 640; mid.height = 480; const mid2d = mid.getContext('2d');
  let gLut = null, gLutFor = 0, lensNow = 1;
  const prevFb = new Uint32Array(320 * 240), fbufs = []; let dirty = true;
  let srcFb = zx.fb, srcB8 = fb8;
  const views = new Map([[zx.fb, fb8]]);
  function setSrc(buf) { let v = views.get(buf); if (!v) { v = new Uint8ClampedArray(buf.buffer); views.set(buf, v); } srcFb = buf; srcB8 = v; }
  // Каждый фильтр настраивается своим ползунком; план — что именно делать при отрисовке.
  function filVal(k) { const F = FILTERS[k]; if (!F || !F.par) return 0; const v = cfg[F.par]; return (v >= F.min && v <= F.max) ? v : F.def; }
  function filPlan() { const F = FILTERS[cfg.filter] || FILTERS.none; return F.plan(filVal(cfg.filter)); }
  // «Линза» Lumen Vision: яркость всего экрана поверх картинки (CSS), в эмуляцию и в пиксели не лезет.
  // Только у Lumen Vision; любой другой фильтр — ровно 1. Ставится сразу при смене фильтра или ползунка,
  // не дожидаясь нового кадра, — иначе на стоящей картинке оставалось прежнее затемнение.
  function syncLens() {
    const lens = filPlan().lens || 1;
    if (lens !== lensNow) { lensNow = lens; canvas.style.setProperty('--lens', String(lens)); }
  }
  function draw() {
    syncLens();
    const fb = srcFb;
    if (!dirty) { let same = true; for (let i = 0; i < fb.length; i++) if (fb[i] !== prevFb[i]) { same = false; break; } if (same) return; }
    prevFb.set(fb); dirty = false;
    const F = filPlan(), soft = F.soft, blend = F.blend === undefined ? 1 : F.blend;
    img.data.set(srcB8);
    if (F.gamma && Math.abs(F.gamma - 1) > 0.01) {
      if (gLutFor !== F.gamma) { gLut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) gLut[v] = Math.round(255 * Math.pow(v / 255, F.gamma)); gLutFor = F.gamma; }
      const d = img.data; for (let i = 0; i < d.length; i += 4) { d[i] = gLut[d[i]]; d[i + 1] = gLut[d[i + 1]]; d[i + 2] = gLut[d[i + 2]]; }
    }
    s2d.putImageData(img, 0, 0);
    let srcCanvas = small;
    if (F.f) {
      let src = fb, w = 320, h = 240;
      F.f.forEach((f, i) => { const k = f === fScale3x ? 3 : 2; if (!fbufs[i] || fbufs[i].length !== w * h * k * k) fbufs[i] = new Uint32Array(w * h * k * k); src = f(src, w, h, fbufs[i]); w *= k; h *= k; });
      if (stage.width !== w) { stage.width = w; stage.height = h; stImg = st2d.createImageData(w, h); }
      stImg.data.set(new Uint8ClampedArray(src.buffer, 0, w * h * 4)); st2d.putImageData(stImg, 0, 0); srcCanvas = stage;
    }
    if (F.blur2) { mid2d.imageSmoothingEnabled = true; mid2d.imageSmoothingQuality = 'high'; mid2d.drawImage(srcCanvas, 0, 0, 640, 480); srcCanvas = mid; }
    c2d.globalAlpha = 1; c2d.imageSmoothingQuality = 'high';
    // при blend < 1 под фильтр подкладываются чистые пиксели, и эффект проявляется постепенно
    if (blend < 1) { c2d.imageSmoothingEnabled = false; c2d.drawImage(small, 0, 0, canvas.width, canvas.height); }
    c2d.globalAlpha = blend; c2d.imageSmoothingEnabled = !!F.f && (canvas.width % srcCanvas.width !== 0);
    c2d.drawImage(srcCanvas, 0, 0, canvas.width, canvas.height);
    if (soft > 0) { c2d.globalAlpha = soft * blend; c2d.imageSmoothingEnabled = true; c2d.drawImage(srcCanvas === mid ? mid : (F.f ? stage : small), 0, 0, canvas.width, canvas.height); }
    const ss = plus && plus.on ? plus.subScroll : null;
    if (ss && (ss.subX || ss.subY)) {
      const kx = canvas.width / 320, ky = canvas.height / 240;
      const sx = srcCanvas.width / 320, sy = srcCanvas.height / 240;
      const vx = (32 + ss.x0) * kx, vy = (24 + ss.y0) * ky, vw = ss.w * kx, vh = ss.h * ky;
      const dx = ss.subX * kx, dy = ss.subY * ky;
      c2d.save();
      c2d.beginPath(); c2d.rect(vx, vy, vw, vh); c2d.clip();
      if (blend < 1) { c2d.globalAlpha = 1; c2d.imageSmoothingEnabled = false; c2d.drawImage(small, 32 + ss.x0, 24 + ss.y0, ss.w, ss.h, vx + dx, vy + dy, vw, vh); }
      c2d.globalAlpha = blend; c2d.imageSmoothingEnabled = !!F.f && (canvas.width % srcCanvas.width !== 0);
      c2d.drawImage(srcCanvas, (32 + ss.x0) * sx, (24 + ss.y0) * sy, ss.w * sx, ss.h * sy, vx + dx, vy + dy, vw, vh);
      if (soft > 0) {
        c2d.globalAlpha = soft * blend; c2d.imageSmoothingEnabled = true;
        const sc2 = srcCanvas === mid ? mid : (F.f ? stage : small);
        const sx2 = sc2.width / 320, sy2 = sc2.height / 240;
        c2d.drawImage(sc2, (32 + ss.x0) * sx2, (24 + ss.y0) * sy2, ss.w * sx2, ss.h * sy2, vx + dx, vy + dy, vw, vh);
      }
      c2d.restore();
    }
    c2d.globalAlpha = 1;
  }
  function fit() {
    const m = $('#main'), cs = getComputedStyle(m);
    const w = m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = m.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const sc = Math.max(0.5, Math.min(w / 320, h / 240));
    canvas.style.width = Math.floor(320 * sc) + 'px'; canvas.style.height = Math.floor(240 * sc) + 'px';
    const k = Math.max(1, Math.min(8, Math.ceil(sc * (window.devicePixelRatio || 1))));
    if (canvas.width !== 320 * k) { canvas.width = 320 * k; canvas.height = 240 * k; }
    dirty = true; if (powered) draw();
  }
  new ResizeObserver(fit).observe($('#main'));

  // ---------- main loop ----------
  let smoother = null, frameWall = 0;
  function smoothOn() {
    if (!cfg.fps || !powered || paused || ffHeld || rewHeld || hideLoad()) return null;
    if (filPlan().hv) return null;
    if (plus && plus.active) return null;          // в Plus плавность своя, по объектам
    if (!smoother) smoother = Smoother(320, 240);
    return smoother;
  }
  function emuFrame() {
    ravenTick();
    zx.frame(); tape.frameEnd();
    if (zx.stuck) {   // игра не выдержала разгон — возвращаем обычную частоту и говорим об этом
      zx.stuck = false;
      if (cfg.cpu > 1) { const was = (3.5 * cfg.cpu).toFixed(2); setCpu(1); toast('Игра не выдержала ' + was + ' МГц — частота возвращена на 3.5 МГц'); }
      else toast('Игра зациклилась — попробуйте перезапустить её (F1)');
    }
    // a tape game: once the tape has been read, remember the machine so a restart is instant
    if (!loadedSnap && current && isTape(current.fmt) && tape.ended && !tape.playing && ++afterLoad > 25) loadedSnap = { zx: zx.saveState(), tape: tape.getState() };
    if (zx.sound && !(window.ZXNet && ZXNet.active()) && ++histN % 5 === 0) { hist.push({ zx: zx.saveState(), tape: tape.getState(), plus: plus && plus.on && plus.saveState ? plus.saveState() : null }); if (hist.length > 300) hist.shift(); }   // history for rewind (not while loading or in netplay)
    if (cfg.ctl === 'new' && ++seenFrames >= 25) { seenFrames = 0; autoDetect(); }
    syncKempMouse();
  }
  // Обычно кадры идут от requestAnimationFrame. Свёрнутое окно его не получает вовсе — в сетевой игре
  // это остановило бы и второго игрока, поэтому там же подстраховывает таймер.
  let lastRaf = 0;
  let netLocked = false;
  function tick(now) {
    requestAnimationFrame(tick); lastRaf = performance.now();
    const nl = netLock();
    if (nl !== netLocked) { netLocked = nl; root.classList.toggle('netLock', nl); if (nl) hideMenus(); }
    step(now);
  }
  setInterval(() => {
    const t = performance.now();
    if (t - lastRaf > 150 && window.ZXNet && ZXNet.active()) step(t);
  }, 15);
  function step(now) {
    pollPads();
    const dt = Math.max(0, Math.min(100, now - tLast)); tLast = Math.max(tLast, now);
    if (!powered || paused) return;
    if (window.ZXNet && ZXNet.active()) { ZXNet.tick(dt); return; }
    turboTick();
    if (rewHeld) {                       // rewind: step back through the saved states
      backAcc += dt * cfg.rew; let moved = false;
      while (backAcc >= 100 && hist.length > 1) { hist.pop(); backAcc -= 100; moved = true; }
      if (backAcc > 200) backAcc = 0;
      if (moved) { const s = hist[hist.length - 1]; zx.loadState(s.zx); tape.setState(s.tape); if (plus && plus.on && plus.loadState && s.plus) plus.loadState(s.plus); zx.sound = false; zx.video = true; zx.frame(); tape.frameEnd(); if (smoother) smoother.reset(); setSrc(zx.fb); dirty = true; draw(); audioFlush(); }
      status('назад ×' + cfg.rew + (hist.length <= 1 ? ' · дальше нет' : '')); return;
    }
    const loading = tape.turbo, diskBusy = zx.beta && zx.beta.busy();
    let mult = 1, unl = false;
    if (ffHeld) mult = cfg.ff;
    else if (loading) { if (!cfg.tapeShow || cfg.tapeSpeed >= 100) unl = true; else if (cfg.tapeSpeed > 0) mult = 1 + Math.pow(cfg.tapeSpeed / 100, 2) * 40; }
    else if (diskBusy) unl = true;
    if (unl || mult > 1) {
      zx.sound = false; zx.video = false; const t0 = performance.now(); let n = 0;
      if (unl) { const cap = loading ? 3000 : 40, lim = loading ? 26 : 12; do { emuFrame(); n++; } while ((tape.turbo || (zx.beta && zx.beta.busy())) && n < cap && performance.now() - t0 < lim); }
      else { tAcc += dt * mult; const fms = 1000 / zx.fps; while (tAcc >= fms * 2 && performance.now() - t0 < 12) { tAcc -= fms; emuFrame(); n++; } if (tAcc > 400) tAcc = 0; }
      zx.video = true; emuFrame(); if (smoother) smoother.reset(); setSrc(zx.fb); if (!hideLoad()) draw(); audioFlush(); if (unl) tAcc = 0;
      status(ffHeld ? 'вперёд ×' + cfg.ff : loading ? 'загрузка…' : 'диск'); return;
    }
    status('');
    zx.sound = true; let n = 0;
    const sm = smoothOn(), emuStep = () => { emuFrame(); if (sm) sm.push(zx.fb); };
    let useAudio = audioOK();
    if (useAudio) {
      const ct = actx.currentTime;
      if (ct !== lastActxTime) {
        lastActxTime = ct; lastActxWall = now;
        if (audioStalled) { audioStalled = false; audioFlush(); }
      } else if (lastActxWall && buffered() >= rate * 0.065 && now - lastActxWall > 180) {
        audioStalled = true;
      }
      if (audioStalled) useAudio = false;
    } else {
      lastActxTime = -1; lastActxWall = 0; audioStalled = false;
    }
    if (useAudio) { const target = rate * 0.065; while (buffered() < target && n < 3) { emuStep(); pushAudio(); n++; } }
    else { tAcc += dt; const fms = 1000 / zx.fps; while (tAcc >= fms && n < 3) { tAcc -= fms; emuStep(); n++; } if (tAcc > 100) tAcc = 0; }
    if (hideLoad()) { status('загрузка…'); zx.sound = false; audioFlush(); return; }
    const pf = plus ? plus.present(now) : null;
    if (pf && plus && pf === plus.SAME) { if (dirty) draw(); }      // тот же кадр на высоком Гц — не гоняем холст впустую
    else if (pf) { setSrc(pf); dirty = true; draw(); }              // Plus: готовый кадр с объектами в промежуточных точках
    else if (sm) { const tf = sm.trail(cfg.fps); if (tf) { setSrc(tf); dirty = true; draw(); } }
    else if (n) { setSrc(zx.fb); draw(); }
  }
  // instant tape mode: the screen stays as it was until the tape stops
  const hideLoad = () => !cfg.tapeShow && tape.playing && !ffHeld;
  let lastStatus = '';
  function status(s) { if (s !== lastStatus) { lastStatus = s; const b = $('#badge'); b.textContent = s; b.classList.toggle('show', !!s); } }

  // ---------- starting things ----------
  function typeKeys(names) { for (const k of names) zx.setKey(K(k), true); for (let i = 0; i < 4; i++) zx.frame(); zx.keys.fill(0); for (let i = 0; i < 8; i++) zx.frame(); }
  function hidden(fn) { const v = zx.video; zx.video = false; zx.sound = false; try { fn(); } finally { zx.video = v; zx.ldCount = 0; } }
  function tapeMode() {
    zx.onTrap = tape.trap; tape.auto = true;
    zx.cpu.trapPC = cfg.tapeShow ? -1 : 0x0556; tape.sound = !!cfg.tapeShow;
  }
  const coreName = () => (zx.model === 48 ? 'ZX Spectrum 48K' : zx.pent ? 'Pentagon 128' : 'ZX Spectrum 128K') + (zx.hasDisk() ? ' · TR-DOS' : '') + coreNote;
  function coreChip() { const cm = $('#cModel'); cm.classList.toggle('live', powered); cm.lastElementChild.textContent = powered ? coreName() + (paused ? ' · пауза' : '') : 'выключен'; renderBar(); }
  function power(on) {
    capHint = null; pendKey = null;
    if (!on) { rvUnlock(true); kempMouseMode = false; kempMouseHinted = false; ravenInitDone = false; }
    powered = on; paused = false; app.classList.toggle('off', !on);
    if (on) { const n = $('#netMsg'); if (n) n.style.display = 'none'; } hist.length = 0; histN = 0;
    autoS = 'qaop'; autoKemp = false; candS = ''; zx.rowReads.fill(0); zx.kempReads = 0;
    coreChip(); audioFlush(); held.clear(); heldA.clear(); padSig = '?'; refresh(); if (smoother) smoother.reset(); setSrc(zx.fb); fit(); updatePadChip(); status('');
  }
  function makeDisk(fmt, data) { return fmt === 'trd' ? diskFromTRD(data) : fmt === 'scl' ? diskFromSCL(data) : fmt === 'fdi' ? diskFromFDI(data) : fmt === 'udi' ? diskFromUDI(data) : diskFromHobeta(data); }
  function tapeEntries(fmt, data) { return fmt === 'tap' ? tapEntries(data) : fmt === 'csw' ? cswEntries(data, inflate) : tzxEntries(data, inflate); }
  const isTape = f => f === 'tap' || f === 'tzx' || f === 'csw';
  function startGame(name, fmt, data) {
    plusOff();
    rvUnlock(true); kempMouseMode = false; kempMouseHinted = false; ravenInitDone = false;
    quick = null; coreNote = ''; loadedSnap = null; afterLoad = 0; tapeMode();
    if (cfg.cpu !== 1) { setCpu(1); toast('Частота процессора сброшена на 3.5 МГц'); }   // разгон мог подвесить загрузку
    const m = cfg.model;
    if (isTape(fmt)) {
      const entries = tapeEntries(fmt, data);
      if (!entries.some(e => e.k === 'data' || e.k === 'raw' || e.k === 'tone')) throw new Error('на ленте нет данных');
      const model = m === 'auto' ? (/48k?\b/i.test(name) && !/128/.test(name) ? 48 : 128) : m === '48' ? 48 : 128;
      zx.reset(model, true, m === 'pent'); tape.load(entries);
      hidden(() => { for (let i = 0; i < 100; i++) zx.frame(); typeKeys(['J']); typeKeys(['SYM', 'P']); typeKeys(['SYM', 'P']); typeKeys(['ENTER']); });
    } else if (DISKS.includes(fmt)) {
      const disk = makeDisk(fmt, new Uint8Array(data));
      if (!disk.trk.some(t => t && t.length)) throw new Error('на диске не найдено ни одного сектора');
      const run = trdAddBoot(disk);
      tape.eject(); zx.reset(m === '48' ? 48 : 128, true, m !== '128' && m !== '48'); zx.insertDisk(disk);
      hidden(() => {
        for (let i = 0; i < 100; i++) zx.frame();
        for (const k of [['T'], ['CAPS', 'SYM'], ['L'], ['1'], ['5'], ['6'], ['1'], ['6'], ['ENTER']]) typeKeys(k);
        for (let i = 0; i < 120; i++) zx.frame();
        if (run) { typeKeys(['R']); typeKeys(['ENTER']); }
      });
      if (!run) toast('На диске нет программы для автозапуска — открыт TR-DOS, наберите команду сами');
    } else if (fmt === 'rom') {
      tape.eject(); zx.reset(data.length >= 32768 ? 128 : 48, false); zx.setRom(new Uint8Array(data)); coreNote = ' · своё ПЗУ';
    } else {
      const s = fmt === 'z80' || fmt === 'slt' ? snapZ80(data) : fmt === 'sna' ? snapSNA(data) : fmt === 'szx' ? snapSZX(data) : fmt === 'sp' ? snapSP(data) : snapSCR(data);
      tape.eject(); zx.applySnapshot(s);
    }
    current = { name, fmt, data };
    if (isTape(fmt) && !cfg.tapeShow) { c2d.fillStyle = '#000'; c2d.fillRect(0, 0, canvas.width, canvas.height); }
    const nice = name.replace(/^.*[\\/]/, '');
    $('#title').textContent = nice; $('#title').title = nice; document.title = nice.replace(/\.[a-z0-9$!#]+$/i, '') + ' — ' + APP;
    power(true);
    if (actx && actx.state !== 'running' && cfg.vol > 0) setTimeout(() => { if (actx.state !== 'running') toast('Чтобы включился звук, нажмите любую клавишу или щёлкните в окне'); }, 700);
  }
  // ---------- Plus: улучшенные версии игр (plus.js) ----------
  // Игра — оригинальная программа, а профиль даёт ей ровный такт без тормозов и плавный показ.
  // mode 'plus' — улучшенная версия, 'orig' — та же игра как есть (для сравнения).
  let plus = null;
  // Турбо в Plus: игра читает кнопки раз за шаг, поэтому «нажато» и «отпущено» чередуются ровно по шагам —
  // ни одно нажатие не теряется и не сливается (Exolon принимает выстрел каждые 2 шага; по просьбе пользователя — раз в 4, ~0,15 с).
  function plusTurbo(n) {
    if (!turboUsed) return;
    const div = (plus && plus.prof.turboDiv) || 4;
    const on = n % div === 0;      // нажато 1 проход, отпущено div-1
    if (on !== turboOn) { turboOn = on; refresh(); }
  }
  function plusOff() { rvUnlock(true); zx.muteAy = false; zx.sfxMix = null; if (plus) { plus.detach(); plus = null; perfChips(); } }
  const plusBootCache = {};
  // ---------- Чёрный Ворон (бесшовные 2 диска 1P + PvP по сети) и универсальная Kempston Mouse ----------
  const isRavenAny = () => !!(current && current.plus && current.plus.id === 'raven');
  const isRaven1P = () => !!(isRavenAny() && current.plusMode !== 'net' && current.plusMode !== 'two');
  const isRavenNet = () => !!(isRavenAny() && window.ZXNet && ZXNet.active());
  // Универсальная Kempston Mouse (порты 0xFADF / 0xFBDF / 0xFFDF) для любых игр Спектрума (включая Чёрный Ворон Plus):
  // включается автоматически при опросе игрой, если включена галочка «Kempston Mouse» в настройках (по умолчанию вкл).
  let kempMouseMode = false, kempMouseHinted = false, ravenInitDone = false;
  const isKempMouseLocal = () => !isRavenNet() && !(window.ZXNet && ZXNet.active()) && kempMouseMode;
  const ravenMouseOn = () => powered && (isRavenNet() || isKempMouseLocal())
    && !sheetOpen() && !pickerOpen() && !plusWinOpen()
    && !(window.ZXCat && ZXCat.isOpen()) && !(window.ZXNet && ZXNet.isOpen());
  function syncKempMouse() {
    if (!powered || (window.ZXNet && ZXNet.active()) || cfg.kempMouse === false) {
      if (kempMouseMode) { kempMouseMode = false; rvUnlock(true); }
      return;
    }
    const polled = zx.mouseReads >= 6 && (zx.frameNo - zx.mouseFrame) <= 30;
    if (polled === kempMouseMode) return;
    kempMouseMode = polled;
    if (kempMouseMode) {
      if (!zx.kempMouse) zx.kempMouse = { x: 128, y: 96, buttons: 0xFF };
      if (!kempMouseHinted) {
        kempMouseHinted = true;
        toast('Kempston Mouse активна: нажмите на экран для захвата мыши · Esc — вернуть курсор');
      }
    } else {
      rvUnlock(true);
    }
  }
  let rvLocked = false, rvUnlockSelf = false, rvEscAt = 0, rvMxAcc = 0, rvMyAcc = 0, rvBtn = 0;
  let rvNetDx = 0, rvNetDy = 0, rvNetLmb = 0, rvNetRmb = 0;
  function rvLock() {
    if (!ravenMouseOn() || paused || (window.ZXNet && ZXNet.isPaused && ZXNet.isPaused())) return;
    if (document.pointerLockElement === canvas) return;
    try { const pr = canvas.requestPointerLock && canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => { }); } catch (e) { }
  }
  function rvUnlock(silent) {
    rvBtn = 0; rvNetLmb = 0; rvNetRmb = 0; rvNetDx = 0; rvNetDy = 0; rvMxAcc = 0; rvMyAcc = 0;
    if (zx.kempMouse) zx.kempMouse.buttons = 0xFF;
    if (document.pointerLockElement === canvas) {
      rvUnlockSelf = !!silent;
      try { document.exitPointerLock(); } catch (e) { }
    }
  }
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    canvas.classList.toggle('rvLock', locked);
    if (rvLocked && !locked) {
      rvLocked = false; rvBtn = 0; rvNetLmb = 0; rvNetRmb = 0; rvMxAcc = 0; rvMyAcc = 0;
      if (zx.kempMouse) zx.kempMouse.buttons = 0xFF;
      if (!rvUnlockSelf && powered && (isRavenNet() || kempMouseMode)) {
        rvEscAt = performance.now();
        if (window.ZXNet && ZXNet.active()) {
          if (ZXNet.pauseFromMouse) ZXNet.pauseFromMouse();
        } else if (!paused) {
          paused = true; audioFlush(); coreChip();
          status('пауза · нажмите на экран игры, чтобы вернуть мышь');
        }
      }
      rvUnlockSelf = false;
    } else {
      rvLocked = locked; rvUnlockSelf = false;
    }
  });
  canvas.addEventListener('mousedown', e => {
    if (!ravenMouseOn()) return;
    if (window.ZXNet && ZXNet.active()) {
      if (ZXNet.isPaused && ZXNet.isPaused()) {
        if (e.button === 0) { e.preventDefault(); ZXNet.resumeFromMouse(); rvLock(); }
        return;
      }
    } else if (paused) {
      if (e.button === 0) { e.preventDefault(); togglePause(); rvLock(); }
      return;
    }
    if (document.pointerLockElement !== canvas) {
      if (e.button === 0) { e.preventDefault(); rvLock(); }
      return;
    }
    e.preventDefault();
    // Kempston Mouse (0xFADF): бит 0 = правая кнопка, бит 1 = левая кнопка, бит 2 = средняя (активный 0).
    if (e.button === 0) { rvBtn |= 2; rvNetLmb = 1; }
    else if (e.button === 2) { rvBtn |= 1; rvNetRmb = 1; }
    else if (e.button === 1) { rvBtn |= 4; }
    if (isKempMouseLocal()) {
      if (!zx.kempMouse) zx.kempMouse = { x: 128, y: 96, buttons: 0xFF };
      zx.kempMouse.buttons = (~rvBtn) & 0xFF;
    }
  });
  addEventListener('mouseup', e => {
    if (e.button === 0) { rvBtn &= ~2; rvNetLmb = 0; }
    else if (e.button === 2) { rvBtn &= ~1; rvNetRmb = 0; }
    else if (e.button === 1) { rvBtn &= ~4; }
    if (isKempMouseLocal() && zx.kempMouse) zx.kempMouse.buttons = (~rvBtn) & 0xFF;
  });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== canvas || !ravenMouseOn()) return;
    const sens = 0.55;
    rvMxAcc += (e.movementX || 0) * sens;
    rvMyAcc += (e.movementY || 0) * sens;
    const dx = Math.trunc(rvMxAcc), dy = Math.trunc(rvMyAcc);
    rvMxAcc -= dx; rvMyAcc -= dy;
    if (!dx && !dy) return;
    if (isKempMouseLocal()) {
      if (!zx.kempMouse) zx.kempMouse = { x: 128, y: 96, buttons: 0xFF };
      zx.kempMouse.x = (zx.kempMouse.x + dx) & 255;
      zx.kempMouse.y = (zx.kempMouse.y - dy) & 255;
    } else {
      rvNetDx = Math.max(-127, Math.min(127, rvNetDx + dx));
      rvNetDy = Math.max(-127, Math.min(127, rvNetDy + dy));
    }
  });
  canvas.addEventListener('contextmenu', e => { if (document.pointerLockElement === canvas || isRavenNet()) { e.preventDefault(); e.stopPropagation(); } });
  addEventListener('blur', () => { if (rvLocked) rvUnlock(true); });
  function ravenTick() {
    if (!isRaven1P()) return;
    const b2 = zx.ram[2], b5 = zx.ram[5];
    // 1. Автоподхват Диска 2 с дисковода B без красного окна «Вставьте диск 2 (A/B)» (0xA372 → LD A,1; LD (4003h),A; RET)
    if (b2[0x2372] === 0xCD && b2[0x2373] === 0x35 && b2[0x2374] === 0x43 && b2[0x2375] === 0xCD && b2[0x2376] === 0xBF && b2[0x2377] === 0x43 && b2[0x2378] === 0x11 && b2[0x2379] === 0x05 && b2[0x237A] === 0x01) {
      b2[0x2372] = 0x3E; b2[0x2373] = 0x01; b2[0x2374] = 0x32; b2[0x2375] = 0x03; b2[0x2376] = 0x40; b2[0x2377] = 0xC9;
    }
    // 2. Автовыбор дисковода A для диска отгрузок (0xA2F5 → XOR A; NOP; NOP)
    if (b2[0x22F5] === 0xCD && b2[0x22F6] === 0x2E && b2[0x22F7] === 0xA3 && b2[0x22F8] === 0x32 && b2[0x22F9] === 0x04 && b2[0x22FA] === 0x40) {
      b2[0x22F5] = 0xAF; b2[0x22F6] = 0x00; b2[0x22F7] = 0x00;
    }
    // 3. По умолчанию включаем Кемпстон джойстик (0x79B1) и Кемпстон мышку (0x79B2) один раз после полной распаковки движка (0x42B1 + 0x6935);
    //    дальше игрок может свободно отключить мышь прямо в настройках игры.
    if (b5[0x02B1] === 0x2A && b5[0x02B2] === 0xCE && b5[0x02B3] === 0x77 && b5[0x02B4] === 0x01 && b5[0x02B5] === 0xDF && b5[0x02B6] === 0xFB
      && b5[0x2935] === 0x3A && b5[0x2936] === 0x7D && b5[0x2937] === 0x77 && b5[0x2938] === 0xB7) {
      if (!ravenInitDone && b5[0x39B1] <= 1 && b5[0x39B2] <= 1) {
        ravenInitDone = true;
        b5[0x39B1] = 1;
        b5[0x39B2] = 1;
        if (!zx.kempMouse) zx.kempMouse = { x: 128, y: 96, buttons: 0xFF };
      }
    } else {
      ravenInitDone = false;
    }
  }
  // mode: 'plus' — один, 'two' — вдвоём на одном ПК (второй на 6–0), 'net' — вдвоём по сети, 'orig' — без улучшений.
  // В сети машина обязана быть одинаковой у обоих: модель «авто» (Pentagon), 128 КБ, темп ×1 — свои настройки не учитываются.
  function startPlus(p, mode, slot, netSpeed, opts) {
    const net = mode === 'net', isTwo = mode === 'two' || net;
    const noMusic = p.id === 'lode' ? (net ? !!(opts && opts.noMusic) : plusNoMusic(p.id)) : false;
    if (!net && window.ZXNet && ZXNet.active()) { ZXNet.stop(); toast('Сетевая игра прервана'); }
    const use2Disk = !isTwo && p.disks1p && PLUS_DATA[p.disks1p[0]] && PLUS_DATA[p.disks1p[1]];
    if (use2Disk) {
      const d1 = diskFromFDI(inflate(b64(PLUS_DATA[p.disks1p[0]])));
      const d2 = diskFromFDI(inflate(b64(PLUS_DATA[p.disks1p[1]])));
      const cacheKey = p.id + ':1p2d';
      const cached = plusBootCache[cacheKey];
      plusOff(); quick = null; coreNote = ''; loadedSnap = null; afterLoad = 0; tape.eject(); tapeMode();
      const keep = { ram: zx.wantRam, cpu: zx.wantCpu };
      zx.wantRam = 128; zx.wantCpu = 1;
      try {
        if (cached) {
          zx.loadState(cached);
          zx.insertDisk(d1, 0); zx.insertDisk(d2, 1);
        } else {
          zx.reset(128, true, true);
          zx.insertDisk(d1, 0); zx.insertDisk(d2, 1);
          hidden(() => {
            for (let i = 0; i < 100; i++) zx.frame();
            for (const k of [['T'], ['CAPS', 'SYM'], ['L'], ['1'], ['5'], ['6'], ['1'], ['6'], ['ENTER']]) typeKeys(k);
            for (let i = 0; i < 120; i++) zx.frame();
            typeKeys(['R']); typeKeys(['ENTER']);
            for (let i = 0; i < 190; i++) zx.frame();
          });
          plusBootCache[cacheKey] = zx.saveState();
        }
      } finally { zx.wantRam = keep.ram; zx.wantCpu = keep.cpu; }
      zx.video = true; zx.sound = false;
      current = { name: p.file, fmt: 'fdi', data: null, plus: p, plusMode: mode, plusSlot: slot, plusNetSpeed: netSpeed, plusOpts: opts };
      power(true);
      if (mode !== 'orig') {
        plus = PlusRunner(zx, p); plus.speed = plusSpeed(p.id); plus.two = false;
        plus.localSlot = 0; plus.onPass = plusTurbo; plus.attach();
      }
      const t = p.title + (mode === 'orig' ? ' (оригинал)' : ' Plus');
      $('#title').textContent = t; $('#title').title = t; document.title = t + ' — ' + APP;
      ravenInitDone = false; kempMouseMode = false; kempMouseHinted = false;
      afterRestart(); perfChips();
      return;
    }
    if (!PLUS_DATA[p.id]) throw new Error('Данные Plus-игры не найдены');
    const data = b64(PLUS_DATA[p.id]);
    const cacheKey = p.id + ':' + (isTwo && p.coop && p.coop.start ? '2' : '1');
    const cached = plusBootCache[cacheKey];
    if (cached) {
      plusOff(); quick = null; coreNote = ''; loadedSnap = null; afterLoad = 0; tape.eject(); tapeMode();
      const keep = { ram: zx.wantRam, cpu: zx.wantCpu };
      zx.wantRam = 128; zx.wantCpu = 1;
      try { zx.loadState(cached); } finally { zx.wantRam = keep.ram; zx.wantCpu = keep.cpu; }
      zx.video = true; zx.sound = false;
      current = { name: p.file, fmt: p.fmt, data, plus: p, plusMode: mode, plusSlot: slot, plusNetSpeed: netSpeed, plusOpts: opts };
      power(true);
    } else {
      const keep = { model: cfg.model, ram: zx.wantRam, cpu: zx.wantCpu };
      cfg.model = 'auto'; zx.wantRam = 128; zx.wantCpu = 1;
      try { startGame(p.file, p.fmt, data); } finally { cfg.model = keep.model; zx.wantRam = keep.ram; zx.wantCpu = keep.cpu; }
      hidden(() => {
        for (const op of isTwo && p.coop && p.coop.start ? [...p.boot, ...p.coop.start] : p.boot) {
          if (typeof op === 'number') { for (let i = 0; i < op; i++) zx.frame(); continue; }
          if (typeof op[0] === 'number') { zx.kempston = op[0]; for (let i = 0; i < op[1]; i++) zx.frame(); zx.kempston = 0; continue; }
          zx.setKey(K(op[0]), true); for (let i = 0; i < op[1]; i++) zx.frame(); zx.keys.fill(0);
        }
      });
      plusBootCache[cacheKey] = zx.saveState();
      current.plus = p; current.plusMode = mode; current.plusSlot = slot; current.plusNetSpeed = netSpeed; current.plusOpts = opts;
    }
    if (mode !== 'orig') {
      plus = PlusRunner(zx, p); plus.speed = net ? (netSpeed > 0 ? netSpeed : 1) : plusSpeed(p.id); plus.two = isTwo;
      plus.localSlot = slot | 0; plus.noMusic = noMusic;
      if (!net) plus.onPass = plusTurbo;
      plus.attach();
    } else {
      zx.muteAy = noMusic;
    }
    const t = p.title + (mode === 'orig' ? ' (оригинал)' : mode === 'plus' ? ' Plus' : ' Plus · вдвоём');
    $('#title').textContent = t; $('#title').title = t; document.title = t + ' — ' + APP;
    afterRestart();
    perfChips();
  }
  // Темп Plus-игры: ползунок −30…+30 %, скорость = 1 + v/100 (×0.70…×1.30).
  const plusTempoOk = v => { v = Math.round(+v); return isFinite(v) ? Math.max(-30, Math.min(30, v)) : 0; };
  const plusVal = id => { try { return plusTempoOk(localStorage.getItem('zx.plusTempo.' + id) || 0); } catch (e) { return 0; } };
  const plusSpeedOf = v => 1 + plusTempoOk(v) / 100;
  const plusSpeed = id => plusSpeedOf(plusVal(id));
  const plusTempoSync = {};
  function setPlusVal(id, v) {
    v = plusTempoOk(v);
    try { localStorage.setItem('zx.plusTempo.' + id, String(v)); } catch (e) { }
    if (plus && plus.prof.id === id && !(window.ZXNet && ZXNet.active())) plus.speed = plusSpeedOf(v);
    if (plusTempoSync[id]) plusTempoSync[id](v);
    perfChips();
  }
  const tempoPct = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
  const tempoTxt = v => tempoPct(v) + ' · ×' + plusSpeedOf(v).toFixed(2);
  const plusNoMusic = id => { try { return localStorage.getItem('zx.plusNoMusic.' + id) === '1'; } catch (e) { return false; } };
  const plusNoMusicSync = {};
  function setPlusNoMusic(id, on) {
    const v = !!on;
    try { localStorage.setItem('zx.plusNoMusic.' + id, v ? '1' : '0'); } catch (e) { }
    if (current && current.plus && current.plus.id === id && !(window.ZXNet && ZXNet.active())) {
      zx.muteAy = v;
      if (plus) plus.noMusic = v;
    }
    if (plusNoMusicSync[id]) plusNoMusicSync[id](v);
  }
  let plusBox = null;
  const plusWinOpen = () => !!plusBox && plusBox.classList.contains('on');
  function plusWin(on) {
    if (on && !plusBox) {
      plusBox = el('div', 'cat plusWin');
      const top = el('div', 'catTop'), head = el('div', 'catHead');
      const h = el('h2', '', 'Spectra Lumen Plus'), sub = el('div', 'plusSub', 'Улучшенные версии');
      const x = el('button', 'mini'); x.title = 'Закрыть (Esc)';
      x.innerHTML = '<svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>'; x.onclick = () => plusWin(false);
      head.append(h, sub, el('div', 'sp'), x); top.append(head);
      const list = el('div', 'plusList');
      for (const p of PLUS_PROFILES) {
        const c = el('div', 'plusCard');
        const pic = el('div', 'plusPic'); if (PLUS_DATA[p.id + '_pic']) { const im = new Image(); im.src = 'data:image/png;base64,' + PLUS_DATA[p.id + '_pic']; pic.append(im); }
        const tag = el('span', 'plusTag', 'PLUS'); pic.append(tag);
        const name = el('h3', '', p.title + ' Plus');
        const btns = el('div', 'plusBtns');
        const go = el('button', 'pill plusGo', 'Играть Plus'), orig = el('button', 'pill', 'Оригинал');
        go.onclick = () => { plusWin(false); try { startPlus(p, 'plus'); } catch (e) { toast('Не запустилось: ' + e.message, true); console.error(e); } };
        orig.onclick = () => { plusWin(false); try { startPlus(p, 'orig'); } catch (e) { toast('Не запустилось: ' + e.message, true); console.error(e); } };
        orig.title = 'Та же игра без улучшений — для сравнения';
        btns.append(go, orig);
        const tempo = el('div', 'plusTempo'), tl = el('span', 'plusTl', 'Темп'), tv = el('b', 'plusTv', tempoTxt(plusVal(p.id)));
        const rg = el('input'); rg.type = 'range'; rg.min = -30; rg.max = 30; rg.step = 1; rg.value = plusVal(p.id);
        rg.title = 'Темп игры: от −30% (×0.70) до +30% (×1.30). Двойной щелчок — 0%. Меняется прямо во время игры.';
        rg.oninput = () => setPlusVal(p.id, +rg.value);
        rg.ondblclick = () => setPlusVal(p.id, 0);
        rg.onkeydown = e => e.stopPropagation();
        plusTempoSync[p.id] = v => { rg.value = v; tv.textContent = tempoTxt(v); };
        tempo.append(tl, rg, tv);
        // Место под 2 настройки для каждой Plus-игры (выравнивает карточки и готово под будущие опции)
        const opts = el('div', 'plusOpts');
        if (p.id === 'lode') {
          const ml = el('label', 'plusOptChk');
          ml.title = 'Выключить фоновую музыку, оставив все звуки игры';
          const mc = el('input'); mc.type = 'checkbox'; mc.checked = plusNoMusic(p.id);
          mc.onchange = () => setPlusNoMusic(p.id, mc.checked);
          plusNoMusicSync[p.id] = v => { mc.checked = !!v; };
          ml.append(mc, el('span', '', 'Без музыки'));
          opts.append(ml);
        }
        c.append(pic, name, tempo, opts, btns);
        list.append(c);
      }
      const info = el('div', 'catInfo', 'Игра остаётся оригинальной программой: Plus выравнивает темп и дорисовывает движение между кадрами игры.');
      plusBox.append(top, list, info);
      $('#main').appendChild(plusBox);
    }
    if (!plusBox) return;
    if (on) rvUnlock(true);
    if (on && window.ZXCat && ZXCat.isOpen()) ZXCat.close();
    plusBox.classList.toggle('on', !!on);
  }
  $('#bPlus').onclick = () => plusWin(!plusWinOpen());
  const isSwappableExt = ext => DISKS.includes(/^[$!]/.test(ext) ? 'hobeta' : ext) || isTape(ext);
  function insertMedia(name, fmt, data, disk) {
    const nice = name.replace(/^.*[\\/]/, '');
    if (isTape(fmt)) { loadedSnap = null; afterLoad = 0; tape.load(tapeEntries(fmt, data)); tape.auto = true; toast('Лента вставлена (без сброса): ' + nice); }
    else if (DISKS.includes(fmt)) { zx.insertDisk(disk || makeDisk(fmt, new Uint8Array(data))); toast('Диск вставлен (без сброса): ' + nice); }
    else throw new Error('без сброса можно сменить только ленту или диск');
    $('#title').textContent = nice; $('#title').title = nice;
    coreChip();
  }
  const WHY = { dsk: 'диски +3 (.dsk) пока не поддерживаются', rar: 'архивы RAR и 7z не поддерживаются — распакуйте или упакуйте в ZIP', otherdisk: 'этот формат диска пока не поддерживается' };
  function openFile(name, data, insert, fromNet) {
    capHint = null; pendKey = null;
    if (!fromNet && window.ZXNet && ZXNet.active()) { ZXNet.stop(); toast('Сетевая игра прервана'); }
    try {
      const fmt = detectFormat(data, name);
      if (fmt === 'zip') {
        const all = zipList(data), list = all.filter(e => PLAY_EXT.test(e.name)).map(e => ({ e, ext: (/\.([a-z0-9$!#]+)$/i.exec(e.name) || [, ''])[1].toLowerCase() }));
        if (!list.length) throw new Error(all.some(e => /\.dsk$/i.test(e.name)) ? 'в архиве ' + WHY.dsk : 'в архиве нет файлов Спектрума');
        const rank = x => { const i = PLAYABLE.indexOf(/^[$!]/.test(x.ext) ? 'hobeta' : x.ext); return i < 0 ? 99 : i; };
        list.sort((a, b) => rank(a) - rank(b) || a.e.name.localeCompare(b.e.name));
        if (!insert) archive = { name, list };
        return openEntry(0, insert, insert ? { name, list } : archive);
      }
      if (WHY[fmt]) throw new Error(WHY[fmt]);
      if (!fmt) throw new Error('не удалось определить формат файла «' + name + '»');
      if (insert && powered) return insertMedia(name, fmt, data);
      archive = null; showZip(); startGame(name, fmt, data);
    } catch (err) { toast('Не запустилось: ' + err.message, true); console.error(err); }
  }
  function openEntry(i, insert, arc) {
    arc = arc || archive;
    try {
      const x = arc.list[i], data = x.e.read(), fmt = detectFormat(data, x.e.name);
      if (!fmt || !PLAYABLE.includes(fmt)) throw new Error(WHY[fmt] || 'не удалось определить формат «' + x.e.name + '»');
      if (insert && powered) {
        if (arc === archive && DISKS.includes(fmt) && zx.beta && zx.beta.disk && arc.cur != null && arc.list[arc.cur]) arc.list[arc.cur].disk = zx.beta.disk;
        const reused = arc === archive && DISKS.includes(fmt) ? x.disk : null;
        insertMedia(x.e.name, fmt, data, reused);
        if (arc === archive) {
          if (DISKS.includes(fmt) && zx.beta) x.disk = zx.beta.disk;
          arc.cur = i; showZip();
        }
        return;
      }
      if (arc === archive) for (const it of arc.list) delete it.disk;
      arc.cur = i; startGame(x.e.name, fmt, data);
      if (current && arc === archive) current.arcIdx = i;
      showZip();
    } catch (err) { toast('Не запустилось: ' + err.message, true); console.error(err); }
  }
  function showZip() {
    const c = $('#cZip');
    if (!archive || archive.list.length < 2) { c.style.display = 'none'; return; }
    c.style.display = ''; $('#zipTxt').textContent = 'файлов в архиве: ' + archive.list.length;
    const hasSwap = powered && archive.list.some(x => isSwappableExt(x.ext));
    const m = $('#mZip');
    m.innerHTML = '<div class="cap">' + (hasSwap ? 'Щелчок — вставить без сброса · ↻ — запустить со сбросом' : 'Запустить файл из архива') + '</div>';
    archive.list.forEach((x, i) => {
      const swap = powered && isSwappableExt(x.ext);
      const label = x.e.name.replace(/^.*[\\/]/, '');
      const b = el('button', 'it' + (i === archive.cur ? ' on' : ''), label);
      b.onclick = ev => { hideMenus(); openEntry(i, swap ? !ev.shiftKey : false); };
      if (!swap) { m.appendChild(b); return; }
      const row = el('div', 'zrow');
      row.appendChild(b);
      const r = el('button', 'zboot'); r.title = 'Запустить со сбросом'; r.innerHTML = svg(IC.reset);
      r.onclick = ev => { ev.stopPropagation(); hideMenus(); openEntry(i, false); };
      row.appendChild(r);
      m.appendChild(row);
    });
  }
  // В сетевой игре перезапуск и сброс обрывают её: выходим на стартовый экран с надписью.
  function netCut() {
    if (!(window.ZXNet && ZXNet.active())) return false;
    ZXNet.stop(); goHome('Сетевая игра прервана'); return true;
  }
  function goHome(msg) {
    if (powered) { clearGame(); toggleOsk(false); power(false); }
    const n = $('#netMsg'); if (n) { n.textContent = msg || ''; n.style.display = msg ? '' : 'none'; }
  }
  const netNo = () => { if (window.ZXNet && ZXNet.active()) { toast('В сетевой игре это выключено'); return true; } return false; };
  function restart() {
    if (netCut()) return;
    if (loadedSnap && current && isTape(current.fmt)) { zx.loadState(loadedSnap.zx); tape.setState(loadedSnap.tape); tapeMode(); afterRestart(); return; }
    if (current && current.plus) startPlus(current.plus, current.plusMode);
    else if (current) {
      const idx = current.arcIdx;
      if (archive && idx !== undefined) { for (const it of archive.list) delete it.disk; archive.cur = idx; }
      startGame(current.name, current.fmt, current.data);
      if (current && idx !== undefined) { current.arcIdx = idx; showZip(); }
    } else if (powered) startBasic();
  }
  function afterRestart() { audioFlush(); held.clear(); heldA.clear(); ffHeld = rewHeld = false; clearTimeout(nudgeT); padSig = '?'; refresh(); hist.length = 0; quick = null; if (smoother) smoother.reset(); setSrc(zx.fb); dirty = true; coreChip(); }
  function clearGame() { plusOff(); current = null; loadedSnap = null; archive = null; showZip(); tape.eject(); quick = null; coreNote = ''; $('#title').textContent = ''; $('#title').title = ''; document.title = APP; }
  function startBasic() { clearGame(); tapeMode(); zx.reset(cfg.model === '48' ? 48 : 128, false, cfg.model === 'pent'); power(true); }
  function powerOff() { if (netCut()) return; if (!powered) return; clearGame(); toggleOsk(false); power(false); }
  function quickSave() { if (!powered) return; quick = { zx: zx.saveState(), tape: tape.getState(), plus: plus && plus.on && plus.saveState ? plus.saveState() : null }; toast('Состояние сохранено · ' + hkName('load') + ' — загрузить'); }
  function quickLoad() { if (netNo() || !powered) return; if (!quick) return toast('Сохранения ещё нет · ' + hkName('save') + ' — сохранить'); zx.loadState(quick.zx); tape.setState(quick.tape); if (plus && plus.on && plus.loadState && quick.plus) plus.loadState(quick.plus); tapeMode(); audioFlush(); held.clear(); heldA.clear(); padSig = '?'; refresh(); coreChip(); if (smoother) smoother.reset(); setSrc(zx.fb); dirty = true; toast('Состояние загружено'); }
  function togglePause() { if (netNo() || !powered) return; paused = !paused; if (paused) rvUnlock(true); audioFlush(); coreChip(); status(paused ? 'пауза · ' + hkName('pause') : ''); }
  let nativeFs = false;
  function fullscreen() {
    if (window.pywebview && pywebview.api && pywebview.api.fullscreen) {
      pywebview.api.fullscreen()?.catch?.(() => { }); nativeFs = !nativeFs; root.classList.toggle('fs', nativeFs); setTimeout(fit, 120); setTimeout(fit, 500);
      if (nativeFs) toast('Полный экран · вернуть: Alt+Enter, F11 или кнопка в правом верхнем углу');
      return;
    }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); else root.requestFullscreen().catch(() => toast('Полный экран недоступен в этом окне', true));
  }
  document.addEventListener('fullscreenchange', () => {
    root.classList.toggle('fs', !!document.fullscreenElement); fit();
    if (document.fullscreenElement) toast('Полный экран · вернуть: Alt+Enter, F11 или кнопка в правом верхнем углу');
  });
  $('#bUnfull').onclick = $('#wFull').onclick = fullscreen;
  let toastT = 0;
  function toast(msg, err, ms) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', ms > 0 ? ms : (err ? 6000 : 2600)); }

  // ---------- files ----------
  let insertNext = false;
  function pickFile(insert) { insertNext = !!insert; $('#file').click(); }
  async function takeFile(f, insert) {
    if (!f) return;
    try { openFile(f.name, new Uint8Array(await f.arrayBuffer()), insert); }
    catch (err) { toast('Не удалось прочитать файл: ' + ((err && err.message) || err), true); console.error(err); }
  }
  $('#file').onchange = e => { takeFile(e.target.files[0], insertNext); e.target.value = ''; };
  $('#bOpen2').onclick = $('#orb').onclick = () => pickFile(false);
  $('#bCat2').onclick = () => { plusWin(false); if (window.ZXCat) ZXCat.open(); };
  if ($('#bPlus2')) $('#bPlus2').onclick = () => plusWin(true);
  let dragN = 0;
  addEventListener('dragenter', e => { e.preventDefault(); dragN++; app.classList.add('dragging'); });
  addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
  addEventListener('dragleave', e => { e.preventDefault(); if (--dragN <= 0) { dragN = 0; app.classList.remove('dragging'); } });
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; app.classList.remove('dragging'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) takeFile(f, e.shiftKey); });

  // ---------- top bar: icons chosen in the settings ----------
  const BAR = [['open', 'Открыть файл', 'open', IC.open, () => pickFile(false)], ['save', 'Сохранить состояние', 'save', IC.save, () => quickSave()], ['load', 'Загрузить состояние', 'load', IC.load, () => quickLoad()],
    ['rew', 'Перемотка назад (держать)', 'rew', IC.rew, 'rew'], ['ff', 'Перемотка вперёд (держать)', 'ff', IC.ff, 'ff'], ['pause', 'Пауза', 'pause', IC.pause, () => togglePause()],
    ['power', 'Сброс к стартовому экрану', 'power', IC.home, () => powerOff()], ['reset', 'Перезапустить игру', 'restart', IC.reset, () => restart()],
    ['kbd', 'Клавиатура Спектрума', 'kbd', IC.kbd, () => toggleOsk()], ['pad', 'Управление', 'ctl', IC.pad, () => openCtl()],
];
  const MAX_SEP = 5;
  // The bar is a row of items: icons and separators ('sep'). A separator is an empty gap one icon wide;
  // dragging it moves it together with every icon that follows it, up to the next separator.
  function barItems() {
    const ids = BAR.map(b => b[0]);
    let it = Array.isArray(cfg.barItems) ? cfg.barItems.filter(x => x === 'sep' || ids.includes(x)) : (cfg.barOrder || []).filter(x => ids.includes(x));
    for (const id of ids) if (!it.includes(id)) it.push(id);
    cfg.barItems = it; return it;
  }
  function barSave(bar) {
    const vis = [...bar.children].filter(n => n.dataset.sep || n.dataset.id).map(n => n.dataset.sep ? 'sep' : n.dataset.id);
    cfg.barItems = vis.concat(barItems().filter(x => x !== 'sep' && !cfg.bar[x] && !vis.includes(x)));
    save();
  }
  let barDrag = false, gearEl = null;
  const barLocked = () => !!cfg.barLock;
  function renderBar() {
    const bar = $('#bar'); bar.innerHTML = '';
    bar.classList.toggle('lock', barLocked());   // закреплённая панель: разделители становятся просто пустотой
    const mk = (id, title, icon, fn, on) => {
      const b = el('button', 'mini' + (on ? ' on' : '')); b.title = title; b.innerHTML = svg(icon);
      if (id) b.dataset.id = id;
      if (typeof fn === 'string') {
        b.classList.add('hold');
        b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (err) { } if (fn === 'rew') rewHeld = true; else ffHeld = true; });
        const up = () => { if (fn === 'rew') rewHeld = false; else ffHeld = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      } else b.onclick = () => { if (!barDrag) fn(b); };
      if (id) dragify(b, bar);
      b.addEventListener('focus', () => b.blur()); bar.appendChild(b); return b;
    };
    for (const it of barItems()) {
      if (it === 'sep') {
        const d = el('div', 'sep'); d.dataset.sep = '1'; if (!barLocked()) d.title = 'Разделитель · пустое место шириной со значок';
        dragify(d, bar); bar.appendChild(d); continue;
      }
      const e = BAR.find(x => x[0] === it); if (!e || !cfg.bar[it]) continue;
      mk(it, e[1] + (hkCode(e[2]) ? ' (' + hkName(e[2]) + ')' : '') + ' · тащите, чтобы переставить', it === 'pause' && paused ? IC.play : e[3], e[4], (it === 'pause' && paused && !sheetOpen()) || (it === 'kbd' && oskOpen()));
    }
    gearEl = mk('', 'Настройки (' + hkName('settings') + ')', IC.gear, () => toggleSheet('set'));
  }
  function dragify(node, bar) {
    node.addEventListener('pointerdown', e => {
      if (e.button || barLocked()) return;
      const sx = e.clientX; let on = false;
      const move = ev => {
        if (!on) { if (Math.abs(ev.clientX - sx) < 7) return; on = barDrag = true; rewHeld = ffHeld = false; node.classList.add('drag'); }
        for (const o of [...bar.children]) {
          if (o === node || o === gearEl) continue;
          const r = o.getBoundingClientRect();
          if (ev.clientX > r.left && ev.clientX < r.right) { bar.insertBefore(node, (node.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING) ? o.nextSibling : o); break; }
        }
      };
      const up = () => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        if (!on) return;
        node.classList.remove('drag'); barSave(bar); renderBar();
        setTimeout(() => { barDrag = false; }, 30);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }
  // right click on the bar: turn icons on and off, add or remove separators
  function barMenu(x, y, sepIdx) {
    hideMenus(); const m = $('#mCtx'); m.innerHTML = '';
    const seps = barItems().filter(v => v === 'sep').length;
    if (sepIdx >= 0) {
      const b = el('button', 'it', 'Убрать этот разделитель');
      b.onclick = () => { hideMenus(); const n = $('#bar').children[sepIdx]; if (n) n.remove(); barSave($('#bar')); renderBar(); };
      m.appendChild(b); m.appendChild(el('hr'));
    }
    m.appendChild(el('div', 'cap', 'Значки в панели'));
    for (const it of barItems()) {
      if (it === 'sep') continue;
      const e = BAR.find(q => q[0] === it); if (!e) continue;
      const b = el('button', 'it' + (cfg.bar[it] ? ' on' : ''), e[1].replace(' (держать)', ''));
      if (hkCode(e[2])) b.appendChild(el('u', '', hkName(e[2])));
      b.onclick = ev => { ev.stopPropagation(); cfg.bar[it] = !cfg.bar[it]; save(); renderBar(); barMenu(x, y, -1); };
      m.appendChild(b);
    }
    m.appendChild(el('hr'));
    const add = el('button', 'it', 'Добавить разделитель (' + seps + ' из ' + MAX_SEP + ')');
    if (seps >= MAX_SEP) add.style.opacity = .4;
    add.onclick = ev => { ev.stopPropagation(); if (seps >= MAX_SEP) return; cfg.barItems = ['sep'].concat(barItems()); save(); renderBar(); barMenu(x, y, -1); };
    m.appendChild(add);
    if (seps) { const dl = el('button', 'it', 'Убрать все разделители'); dl.onclick = ev => { ev.stopPropagation(); cfg.barItems = barItems().filter(v => v !== 'sep'); save(); renderBar(); barMenu(x, y, -1); }; m.appendChild(dl); }
    m.appendChild(el('hr'));
    const lk = el('button', 'it' + (cfg.barLock ? ' on' : ''), 'Закрепить панель');
    lk.onclick = ev => { ev.stopPropagation(); cfg.barLock = !cfg.barLock; save(); renderBar(); barMenu(x, y, -1); };
    m.appendChild(lk);
    m.appendChild(el('div', 'cap', cfg.barLock ? 'Панель закреплена: значки не перетаскиваются.' : 'Значки и разделители переставляются мышью. Разделитель — пустое место шириной со значок.'));
    placeMenu(m, x, Math.max(y, document.querySelector('#app > header').getBoundingClientRect().bottom + 8));
  }
  $('#bar').addEventListener('contextmenu', e => {
    if (netLock()) { e.preventDefault(); e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    const sep = e.target.closest('.sep');
    barMenu(e.clientX, e.clientY, sep ? [...$('#bar').children].indexOf(sep) : -1);
  });
  document.querySelector('#app > header').addEventListener('contextmenu', e => { if (e.target.closest('#bar') || e.target.closest('.wb')) return; if (netLock()) { e.preventDefault(); e.stopPropagation(); return; } e.preventDefault(); e.stopPropagation(); barMenu(e.clientX, e.clientY, -1); });

  // ---------- menus ----------
  function hideMenus() { $$('.menu').forEach(m => m.classList.remove('show')); }
  function placeMenu(m, x, y, up) {
    m.classList.add('show');
    m.style.left = Math.max(6, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px';
    m.style.top = Math.max(6, Math.min(up ? y - m.offsetHeight : y, innerHeight - m.offsetHeight - 6)) + 'px';
  }
  $('#cZip').onclick = e => { e.stopPropagation(); const was = $('#mZip').classList.contains('show'); hideMenus(); if (!was) { const r = $('#cZip').getBoundingClientRect(); placeMenu($('#mZip'), r.left, r.top - 6, true); } };
  // Щелчок мимо меню закрывает его; внутри меню щелчки не доходят сюда, поэтому ползунки крутятся спокойно.
  const filOpen = () => $('#mFil').classList.contains('show');
  addEventListener('click', () => { hideMenus(); if (capHint) { capHint = null; pendKey = null; refreshHints(); } });
  addEventListener('auxclick', () => hideMenus());
  function ctxMenu(x, y) {
    hideMenus(); const m = $('#mCtx'); m.innerHTML = '';
    const it = (icon, label, key, fn, on, dis) => { const b = el('button', 'it' + (on ? ' on' : '')); b.innerHTML = svg(icon); b.appendChild(el('span', '', label)); if (key) b.appendChild(el('u', '', key)); if (dis) { b.style.opacity = .4; b.disabled = true; } b.onclick = () => { hideMenus(); fn(); }; m.appendChild(b); };
    const hr = () => m.appendChild(el('hr'));
    const inNet = !!(window.ZXNet && ZXNet.inRoom()), net = !!(window.ZXNet && ZXNet.active());
    it(IC.open, 'Открыть файл…', 'Ctrl+O', () => pickFile(false));
    it('M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z', 'Вставить диск / ленту…', 'Ctrl+Shift+O', () => pickFile(true), false, !powered || net);
    it('M4 5h6v6H4zM14 5h6v6h-6zM4 13h6v6H4zM14 13h6v6h-6z', 'Каталог игр', 'Ctrl+L', () => { plusWin(false); if (window.ZXCat) ZXCat.open(); });
    it('M5 12a7 7 0 0114 0M8 12a4 4 0 018 0M12 16v3M7 19h10', 'Игра по сети', 'Ctrl+N', () => { if (window.ZXNet) ZXNet.open(); });
    it('M12 3.5l2.3 5.4 5.7.6-4.3 3.9 1.3 5.7L12 16.2 7 19.1l1.3-5.7L4 9.5l5.7-.6z', 'Улучшенные версии', 'Ctrl+A', () => plusWin(true));
    if (inNet) it('M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10', 'Прервать сетевую игру', '', () => ZXNet.askStop(), true);
    hr();
    it(paused ? IC.play : IC.pause, paused ? 'Продолжить' : 'Пауза', hkName('pause'), togglePause, paused, !powered || net);
    it(IC.save, 'Сохранить состояние', hkName('save'), quickSave, false, !powered || net);
    it(IC.load, 'Загрузить состояние', hkName('load'), quickLoad, false, !powered || !quick || net);
    hr();
    it(IC.rew, 'Перемотать назад', hkName('rew'), () => nudge('rew'), false, !powered || net);
    it(IC.ff, 'Перемотать вперёд', hkName('ff'), () => nudge('ff'), false, !powered || net);
    hr();
    it(IC.reset, 'Перезапустить игру', hkName('restart'), restart, false, !powered);
    it(IC.home, 'Сброс к стартовому экрану', hkName('power'), powerOff, false, !powered);
    hr();
    it(IC.kbd, 'Клавиатура Спектрума', hkName('kbd'), () => toggleOsk(), oskOpen());
    it(IC.pad, 'Управление', hkName('ctl'), openCtl);
    it(IC.keys, 'Горячие клавиши', '', () => toggleSheet('hk'));
    it(IC.gear, 'Настройки', hkName('settings'), () => toggleSheet('set'));
    hr();
    m.appendChild(themeSquares());
    placeMenu(m, x, y);
  }
  addEventListener('contextmenu', e => { if (e.target.tagName === 'INPUT') return; e.preventDefault(); if (netLock()) return; if (filOpen()) { hideMenus(); return; } if (sheetOpen() || pickerOpen() || (window.ZXNet && (ZXNet.isOpen() || ZXNet.asking()))) return; ctxMenu(e.clientX, e.clientY); });
  $('#bBasic').onclick = startBasic;
  function filterChip() { syncLens(); const F = FILTERS[cfg.filter] || FILTERS.none; $('#filTxt').textContent = 'фильтр: ' + F.n + (F.par ? ' ' + filTxt(cfg.filter) : ''); }
  function filTxt(k) { const F = FILTERS[k]; return F.unit === '×' ? F.unit + filVal(k) : filVal(k) + F.unit; }
  function setFilter(k) { cfg.filter = k; save(); dirty = true; if (powered) draw(); filterChip(); if (sheetOpen()) renderSheet(); }
  function filterMenu(anchor) {
    const m = $('#mFil'); m.innerHTML = ''; m.appendChild(el('div', 'cap', 'Фильтр картинки'));
    for (const k in FILTERS) {
      const F = FILTERS[k], row = el('div', 'frow' + (cfg.filter === k ? ' on' : ''));
      // выделяем строку сразу при нажатии — и по названию, и по ползунку, без второго щелчка
      const take = () => { for (const x of m.querySelectorAll('.frow')) x.classList.remove('on'); row.classList.add('on'); if (cfg.filter !== k) setFilter(k); };
      row.addEventListener('pointerdown', take);
      const nb = el('button', 'fname', F.n); nb.onclick = take;
      row.appendChild(nb);
      if (F.par) {
        const sl = el('input'); sl.type = 'range'; sl.min = F.min; sl.max = F.max; sl.step = F.step; sl.value = filVal(k);
        const vv = el('b', '', filTxt(k));
        sl.oninput = () => {
          cfg[F.par] = +sl.value; if (cfg.filter !== k) cfg.filter = k;
          vv.textContent = filTxt(k); save(); dirty = true; if (powered) draw(); filterChip();
        };
        row.appendChild(sl); row.appendChild(vv);
      } else row.appendChild(el('span', 'fgap'));
      m.appendChild(row);
    }
    const r = (anchor || $('#cFil')).getBoundingClientRect(); placeMenu(m, r.left, r.top - 6, true);
  }
  function cpuMenu(anchor) {
    const m = $('#mFil'); m.innerHTML = '';
    if (plus && plus.on) {
      const p = plus.prof, curV = plusVal(p.id);
      m.appendChild(el('div', 'cap', 'Темп ' + p.title + ' Plus'));
      const r2 = el('div', 'mrow'); r2.appendChild(el('span', '', 'Темп'));
      const sl = el('input'); sl.type = 'range'; sl.min = -30; sl.max = 30; sl.step = 1; sl.value = curV;
      const vv = el('b', '', tempoTxt(curV));
      sl.oninput = () => { const v = +sl.value; setPlusVal(p.id, v); vv.textContent = tempoTxt(v); };
      sl.ondblclick = () => { sl.value = 0; sl.oninput(); };
      sl.onkeydown = e => e.stopPropagation();
      r2.appendChild(sl); r2.appendChild(vv); m.appendChild(r2);
      m.appendChild(el('div', 'cap', 'От −30% до +30% от базового темпа. Двойной щелчок по ползунку — сброс на 0%. Плавность 60–240 Гц остаётся прежней.'));
      const r = (anchor || $('#cCpu')).getBoundingClientRect(); placeMenu(m, r.left, r.top - 6, true);
      return;
    }
    m.appendChild(el('div', 'cap', 'Частота процессора'));
    const r2 = el('div', 'mrow'); r2.appendChild(el('span', '', 'Z80'));
    const sl = el('input'); sl.type = 'range'; sl.min = 20; sl.max = 40; sl.step = 1; sl.value = Math.round(cfg.cpu * 20); const vv = el('b', '', cpuTxt());
    sl.oninput = () => { setCpu(+sl.value / 20); vv.textContent = cpuTxt(); };
    r2.appendChild(sl); r2.appendChild(vv); m.appendChild(r2);
    m.appendChild(el('div', 'cap', 'Шаг — 0.05 (по 0.175 МГц), от 3.5 до 7 МГц. Игра идёт быстрее, картинка и звук остаются ровными. Многие игры ломаются от разгона — тогда верните 3.5 МГц.'));
    const r = (anchor || $('#cCpu')).getBoundingClientRect(); placeMenu(m, r.left, r.top - 6, true);
  }
  function fpsMenu(anchor) {
    const m = $('#mFil'); m.innerHTML = '';
    const row = el('div', 'fmRow');
    row.appendChild(el('span', '', 'Frame Mesh'));
    const sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = 100; sl.step = 5; sl.value = cfg.fps;
    const vv = el('b', '', cfg.fps > 0 ? cfg.fps + '%' : '');
    sl.oninput = () => { setFps(+sl.value); vv.textContent = cfg.fps > 0 ? cfg.fps + '%' : ''; };
    row.append(sl, vv); m.appendChild(row);
    m.appendChild(el('div', 'cap', 'Кадры Спектрума смешиваются между собой: движение идёт плавнее.'));
    const r = (anchor || $('#cFps')).getBoundingClientRect(); placeMenu(m, r.left, r.top - 6, true);
  }
  function setFps(v) { cfg.fps = v; if (smoother) smoother.reset(); save(); setSrc(zx.fb); dirty = true; if (powered) draw(); perfChips(); }
  const cpuTxtK = k => k > 1.001 ? '×' + k.toFixed(2).replace(/0$/, '') + ' · ' + (3.5 * k).toFixed(2).replace(/0$/, '') + ' МГц' : '3.5 МГц';
  const cpuTxt = () => cpuTxtK(cfg.cpu);
  // В сетевой комнате частоту выбирает хост: внизу показываем её, а не свою (своя вернётся после выхода из сети)
  let netCpuK = 0;
  function setCpu(k) { cfg.cpu = Math.round(k * 20) / 20; zx.wantCpu = cfg.cpu; zx.setCpu(cfg.cpu); save(); perfChips(); }
  function perfChips() {
    let plusCpu = null;
    if (plus && plus.on) {
      const v = plusTempoOk(Math.round((plus.speed - 1) * 100));
      plusCpu = 'Plus · ' + (v ? tempoPct(v) : '0%');
    }
    $('#cpuTxt').textContent = 'ЦП: ' + (plusCpu || (netCpuK ? cpuTxtK(netCpuK) + ' · хост' : cpuTxt()));
    const isPlus = !!(plus && plus.on), fmOff = !isPlus && cfg.fps <= 0;
    $('#cFps').title = isPlus ? 'Frame Mesh: режим Plus' : fmOff ? 'Frame Mesh: 0 (выкл)' : 'Frame Mesh: ' + cfg.fps + '%';
    $('#fpsTxt').textContent = isPlus ? 'Mesh: Plus' : fmOff ? 'Mesh: 0' : 'Mesh: ' + cfg.fps + '%';
  }
  const popClick = (chip, fn) => { const h = e => { e.stopPropagation(); const was = $('#mFil').classList.contains('show'); hideMenus(); if (!was) fn(); }; chip.onclick = h; chip.oncontextmenu = e => { e.preventDefault(); h(e); }; };
  popClick($('#cCpu'), () => { if (netLock()) { toast(plus && plus.on ? 'В сетевой игре темп меняется только в комнате до старта' : 'В сетевой игре частота процессора не меняется'); return; } cpuMenu(); }); popClick($('#cFps'), () => fpsMenu());
  popClick($('#cFil'), () => filterMenu());
  $('#mFil').addEventListener('click', e => e.stopPropagation());
  function ctlMenu() {
    const dev = padName ? 'pad' : 'kb', m = $('#mCtl'); m.innerHTML = '';
    if (window.ZXNet && ZXNet.active()) {        // в сети у обоих игроков Kempston, выбрать другое нельзя
      m.appendChild(el('div', 'cap', 'Тип управления · сетевая игра'));
      const on = el('button', 'it on net', 'Kempston · сетевой'); on.title = 'В сетевой игре у обоих игроков Kempston. Игра получит управление в том виде, какое ей нужно.';
      on.onclick = () => hideMenus(); m.appendChild(on);
      for (const sName in SCHEMES) { const b = el('button', 'it', SCHEMES[sName].n); b.disabled = true; b.title = 'Недоступно в сетевой игре'; m.appendChild(b); }
      const r0 = $('#cPad').getBoundingClientRect(); placeMenu(m, r0.left, r0.top - 6, true); return;
    }
    m.appendChild(el('div', 'cap', padName ? 'Тип управления · геймпад' : 'Тип управления · клавиатура'));
    for (const sName in SCHEMES) { const b = el('button', 'it' + (cfg[dev].scheme === sName ? ' on' : ''), SCHEMES[sName].n); b.onclick = () => { hideMenus(); applyScheme(dev, sName); if (sheetOpen()) renderSheet(); }; m.appendChild(b); }
    const r = $('#cPad').getBoundingClientRect(); placeMenu(m, r.left, r.top - 6, true);
  }
  $('#cPad').onclick = e => { e.stopPropagation(); const was = $('#mCtl').classList.contains('show'); hideMenus(); if (!was) ctlMenu(); };
  $('#cPad').oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); hideMenus(); ctlMenu(); };
  $('#vol').oninput = e => { cfg.vol = +e.target.value; if (cfg.vol > 0) cfg.volPrev = cfg.vol; setVolume(); save(); };
  $('#volIcon').onclick = toggleMute;

  // ---------- sheets: controls (new / classic pad / classic keys) and settings ----------
  let sheetKind = null, wasPaused = false;
  const sheetOpen = () => sheetKind !== null, pickerOpen = () => $('#picker').classList.contains('show');
  const openCtl = () => toggleSheet(sheetKind === 'pad' || sheetKind === 'kb' ? null : padName ? 'pad' : 'kb');
  function toggleSheet(kind) {
    if (kind === sheetKind) kind = null;
    const was = sheetKind; sheetKind = kind; capRow = -1; capAct = null; capHk = null; capHint = null; pendKey = null; hideMenus();
    if (kind === null) {
      closeAdv(); closeAbout();
      if (!updChecking && (updMsgKind === 'none' || updMsgKind === 'err')) { updMsg = ''; updMsgKind = ''; }
    }
    $('#sheet').classList.toggle('show', kind !== null);
    // настройки открылись поверх сетевого окна — показываем, как вернуться
    $('#netBack').style.display = (kind !== null && window.ZXNet && ZXNet.isOpen()) ? '' : 'none';
    if (kind !== null) {
      rvUnlock(true);
      if (was === null) {
        $('#sheetBody').scrollTop = 0;
        wasPaused = paused; paused = !(window.ZXNet && ZXNet.active()); held.clear(); heldA.clear(); refresh(); audioFlush();
      }
      renderSheet();
    }
    else {
      paused = wasPaused; padSig = '?'; closePicker(); updatePadChip(); coreChip(); ctlHint();
      if (!window.ZXNet?.active()) tapeMode();
      dirty = true; if (powered) draw();
    }
  }
  $('#bCtlClose').onclick = () => toggleSheet(null);
  $('#netBack').onclick = () => toggleSheet(null);
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') toggleSheet(null); };
  function roleTargets(dev) {
    const o = {};
    if (dev === 'pad') { for (const id in PAD_ROLE) o[PAD_ROLE[id]] = cfg.pad.map[id]; return o; }
    for (const r of cfg.kb.rows) if (r.role && o[r.role] === undefined) o[r.role] = r.t; return o;
  }
  function detectScheme(dev) { const o = roleTargets(dev); cfg[dev].scheme = Object.keys(SCHEMES).find(s => ['up', 'down', 'left', 'right', 'fire'].every(r => SCHEMES[s][r] === o[r])) || 'custom'; }
  function applyScheme(dev, s) {
    const sc = SCHEMES[s]; cfg[dev].scheme = s;
    if (dev === 'pad') for (const id in PAD_ROLE) cfg.pad.map[id] = sc[PAD_ROLE[id]];
    else { const sets = kbSets(); cfg.kb.rows = sets[s]; for (const r of cfg.kb.rows) if (r.role) r.t = sc[r.role]; }
    save(); if (sheetOpen()) renderSheet(); updatePadChip();
  }
  function tgBtn(t, onclick) { const b = el('button', 'tg' + (t >= 100 ? ' k' : t < 0 ? ' none' : ''), tName(t)); b.onclick = onclick; return b; }
  function segRow(body, label, items, cur, fn, order) {
    const r0 = el('div', 'row0'); if (label) r0.appendChild(el('span', 'lbl', label)); const seg = el('div', 'seg');
    for (const k of order || Object.keys(items)) { const b = el('button', cur === k ? 'sel' : '', items[k]); b.onclick = () => fn(k); seg.appendChild(b); }
    r0.appendChild(seg); body.appendChild(r0); return r0;
  }
  function slider(body, label, min, max, val, fmt, fn) {
    const r = el('div', 'row0 sl'); r.appendChild(el('span', 'lbl', label));
    const s = el('input'); s.type = 'range'; s.min = min; s.max = max; s.value = val; const v = el('span', 'val', fmt(val));
    s.oninput = () => { v.textContent = fmt(+s.value); fn(+s.value); }; r.appendChild(s); r.appendChild(v); body.appendChild(r); return r;
  }
  function padRows(grid, ids) {
    for (const [id, label] of PAD_IN) {
      if (!ids(id)) continue;
      const row = el('div', 'bind' + (padActive.has(id) ? ' act' : '')); row.dataset.in = id;
      row.appendChild(el('span', 'in', label)); row.appendChild(el('span', 'ar', '→'));
      row.appendChild(tgBtn(cfg.pad.map[id], () => openPicker('pad', id, 'кнопку геймпада «' + label + '»')));
      grid.appendChild(row);
    }
  }
  function renderSheet() {
    const sheet = $('#sheet'), body = $('#sheetBody');
    if (sheet.dataset.pane !== sheetKind) body.scrollTop = 0;
    body.innerHTML = '';
    const tabs = $('#tabs'); tabs.innerHTML = '';
    sheet.dataset.pane = sheetKind;
    $('#sheetTitle').textContent = sheetKind === 'set' ? 'Настройки' : sheetKind === 'hk' ? 'Горячие клавиши' : 'Управление';
    for (const [t, n] of [['set', 'Настройки'], ['pad', 'Геймпад'], ['kb', 'Клавиатура'], ['hk', 'Горячие клавиши']]) {
      const b = el('button', sheetKind === t ? 'sel' : '', n); b.onclick = () => { sheetKind = t; capRow = -1; capAct = null; capHk = null; renderSheet(); }; tabs.appendChild(b);
    }
    if (sheetKind === 'set') { syncSetLang(); return renderSettings(body); }
    if (sheetKind === 'hk') return renderHotkeys(body);
    const dev = sheetKind, dv = el('div', 'dev');
    if (dev === 'new') {
      dv.textContent = 'Включено новое управление: одни и те же клавиши работают в любой игре. Эмулятор сам смотрит, что читает игра (Kempston, Sinclair 1 и 2, Cursor или клавиши QAOP), и нажимает нужное. Что подхватилось — написано справа внизу.';
      body.appendChild(dv);
      const grid = el('div', 'binds'); grid.style.gridTemplateColumns = '1fr';
      for (const [a, label] of ACTS) {
        const row = el('div', 'bind tall'); row.appendChild(el('span', 'in', label));
        const ks = el('div', 'keys');
        cfg.nk[a].forEach(c => { const k = el('button', 'kc', codeName(c)); k.title = 'Убрать клавишу'; k.onclick = () => { cfg.nk[a] = cfg.nk[a].filter(x => x !== c); save(); renderSheet(); }; ks.appendChild(k); });
        const add = el('button', 'kc addk' + (capAct === a ? ' cap' : ''), capAct === a ? 'нажмите клавишу…' : '+'); add.title = 'Добавить клавишу'; add.onclick = () => { capAct = capAct === a ? null : a; renderSheet(); }; ks.appendChild(add);
        row.appendChild(ks); grid.appendChild(row);
      }
      body.appendChild(grid);
      body.appendChild(el('div', 'note', 'Эти клавиши ПК перестают печатать свои буквы. Если в игре нужно нажать именно букву — откройте клавиатуру Спектрума (Tab) или переключитесь на классику.'));
      body.appendChild(el('div', 'sec', 'Геймпад' + (padName ? ' — ' + shortPad(padName) : ' — не подключён')));
      body.appendChild(el('div', 'note', 'Крестовина, стик и кнопка A работают так же, как клавиши выше. Остальные кнопки назначаются вручную. Select + Start — сброс к стартовому экрану.')).style.marginTop = '4px';
      const g2 = el('div', 'binds'); g2.style.marginTop = '8px'; padRows(g2, id => !PAD_ROLE[id]); body.appendChild(g2);
      return;
    }
    if (dev === 'pad') dv.innerHTML = padName ? 'Подключён: <b></b>. Тип управления быстро меняется и щелчком по надписи справа внизу.' : 'Геймпад не найден — подключите его и нажмите любую кнопку. Раскладку можно настроить заранее.';
    else dv.textContent = 'Нажмите на клавишу, чтобы переназначить её.';
    if (dev === 'pad' && padName) dv.querySelector('b').textContent = shortPad(padName);
    body.appendChild(dv);
    const names = {}; for (const s in SCHEMES) names[s] = SCHEMES[s].n; if (cfg[dev].scheme === 'custom') names.custom = 'Своя';
    segRow(body, dev === 'pad' ? 'Крестовина, стик и A:' : 'Стрелки и огонь:', names, cfg[dev].scheme, s => { if (s !== 'custom') applyScheme(dev, s); });
    const grid = el('div', dev === 'kb' ? 'keyboardBinds' : 'binds');
    if (dev === 'pad') padRows(grid, () => true);
    else {
      const mainKeys = el('div', 'keyColumn'), extraKeys = el('div', 'keyColumn');
      const mainList = el('div', 'keyList'), alternate = el('fieldset', 'keyList');
      mainKeys.append(el('div', 'keyColumnTitle', 'Основное управление'), mainList);
      alternate.setAttribute('aria-label', 'Клавиши дополнительного управления');
      alternate.disabled = !cfg.kbAlternate;
      alternate.classList.toggle('bindingsOff', alternate.disabled);
      extraKeys.append(alternateToggle(), alternate);
      grid.append(mainKeys, extraKeys);
      cfg.kb.rows.forEach((r, i) => {
        const row = el('div', 'bind'); row.dataset.code = r.code;
        const kb = el('button', 'in key' + (capRow === i ? ' cap' : ''), capRow === i ? 'нажмите клавишу…' : codeName(r.code));
        kb.onclick = () => { capRow = capRow === i ? -1 : i; renderSheet(); };
        row.appendChild(kb); row.appendChild(el('span', 'ar', '→'));
        row.appendChild(tgBtn(r.t, () => openPicker('kb', i, 'клавишу «' + codeName(r.code) + '»')));
        if (!r.role) { const d = el('button', 'del', '✕'); d.title = 'Убрать'; d.onclick = () => { cfg.kb.rows.splice(i, 1); capRow = -1; save(); renderSheet(); }; row.appendChild(d); }
        (r.alternate ? alternate : mainList).appendChild(row);
      });
    }
    body.appendChild(grid);
    const br = el('div', 'row0'); br.style.marginTop = '10px';
    if (dev === 'kb') { const add = el('button', 'ib'); add.innerHTML = '<b>+ Добавить клавишу</b>'; add.onclick = () => { cfg.kb.rows.push({ code: '', t: -1 }); capRow = cfg.kb.rows.length - 1; renderSheet(); }; br.appendChild(add); }
    const rs = el('button', 'ib'); rs.innerHTML = '<b>Сбросить по умолчанию</b>';
    rs.onclick = () => { if (dev === 'kb') resetKb(); else cfg.pad = defaults().pad; save(); renderSheet(); updatePadChip(); ctlHint(); toast('Раскладка сброшена'); }; br.appendChild(rs);
    body.appendChild(br);
  }
  function renderHotkeys(body) {
    body.appendChild(el('div', 'dev', 'Щёлкните по клавише и нажмите новую. Одна клавиша — одно действие: если она была занята, прежнее действие остаётся без клавиши.'));
    const grid = el('div', 'binds');
    for (const h of HK) {
      const row = el('div', 'bind'); row.appendChild(el('span', 'in', h[1])); row.firstChild.style.minWidth = '0';
      const k = el('button', 'tg' + (capHk === h[0] ? ' capk' : hkCode(h[0]) ? '' : ' none'), capHk === h[0] ? 'нажмите клавишу…' : hkName(h[0]));
      k.onclick = () => { capHk = capHk === h[0] ? null : h[0]; renderSheet(); }; row.appendChild(k); grid.appendChild(row);
    }
    body.appendChild(grid);
    const br = el('div', 'row0'); br.style.marginTop = '10px'; const rs = el('button', 'ib'); rs.innerHTML = '<b>Сбросить по умолчанию</b>';
    rs.onclick = () => { cfg.hk = {}; save(); renderSheet(); renderBar(); toast('Горячие клавиши сброшены'); }; br.appendChild(rs); body.appendChild(br);
    body.appendChild(el('div', 'note', 'Всегда работают: Ctrl+O — открыть файл, Alt+Enter — полный экран, на геймпаде Select + Start — сброс к стартовому экрану.'));
  }
  function renderSettings(body) {
    body.append(el('div', 'sec', 'Тема'), themeSquares());
    // Компактные строки: название настройки слева, сама настройка справа
    const optRow = (name, ctl) => { const r = el('div', 'optRow'); r.append(el('span', 'optLbl', name), ctl); return r; };
    const tapeChk = checkBox('Показывать ленту и звук', cfg.tapeShow, input => {
      cfg.tapeShow = input.checked; save(); renderSheet();
      const cb = $('#sheetBody .optRow input[type=checkbox]'); if (cb) cb.focus({ preventScroll: true });
    });
    body.appendChild(optRow('Лента', tapeChk)).classList.add('optFirst');
    if (cfg.tapeShow) slider(body, 'Скорость:', 0, 100, cfg.tapeSpeed, v => v >= 100 ? 'мгновенно' : '×' + (1 + Math.pow(v / 100, 2) * 40).toFixed(v < 30 ? 1 : 0), v => { cfg.tapeSpeed = v; save(); }).classList.add('optSub');
    const kmChk = checkBox('Kempston Mouse', cfg.kempMouse !== false, input => {
      cfg.kempMouse = input.checked; save();
      if (!cfg.kempMouse) { kempMouseMode = false; rvUnlock(true); }
      else syncKempMouse();
    });
    kmChk.title = 'Захват мыши ПК для игр с поддержкой Kempston Mouse (включается автоматически при опросе игрой)';
    body.appendChild(optRow('Мышь', kmChk));
    if (assocSt && assocSt.ok) {
      body.appendChild(el('div', 'sec', 'Файлы'));
      const fr = el('div', 'row0');
      const b1 = el('button', 'ib'); b1.innerHTML = '<b>Связать файлы с программой</b>'; b1.onclick = () => assocAsk('on');
      const b2 = el('button', 'ib'); b2.innerHTML = '<b>Убрать связь</b>'; b2.onclick = () => assocAsk('off');
      fr.appendChild(b1); fr.appendChild(b2); body.appendChild(fr);
      body.appendChild(el('div', 'note', 'tap · tzx · csw · z80 · sna · szx · slt · sp · trd · scl · fdi · udi · scr'));
    }
    body.appendChild(el('div', 'sec', 'Обновления'));
    const ur = el('div', 'row0 updRow');
    const ub = el('button', 'ib');
    ub.disabled = updChecking || updBusy;
    ub.innerHTML = '<b>' + (updChecking ? 'Проверяю…' : 'Проверить обновления') + '</b>';
    ub.onclick = () => checkForUpdate(true);
    ur.appendChild(ub);
    ur.appendChild(checkBox('Автообновление', cfg.autoUpdate !== false, input => {
      cfg.autoUpdate = input.checked;
      save();
      if (cfg.autoUpdate) {
        checkForUpdate(false);
      } else if (updInfo && updInfo.has_update) {
        updInfo = null;
        if (updMsgKind === 'ok') { updMsg = ''; updMsgKind = ''; }
        renderUpdBadge();
      }
      renderSheet();
    }));
    if (updInfo && updInfo.has_update) {
      const ib = el('button', 'ib updNow');
      ib.disabled = updBusy;
      ib.replaceChildren(el('b', '', updBusy ? 'Обновляю…' : 'Обновить до ' + updInfo.latest));
      ib.onclick = () => { toggleSheet(null); doApplyUpdate(); };
      ur.appendChild(ib);
    }
    body.appendChild(ur);
    if (updMsg) body.appendChild(el('div', 'note updSt' + (updMsgKind ? ' ' + updMsgKind : ''), updMsg));
    const af = el('div', 'aboutFoot'), ab = el('button', 'ib aboutBtn');
    ab.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>';
    ab.appendChild(el('b', '', 'О программе'));
    ab.onclick = e => { e.stopPropagation(); openAbout(); };
    af.appendChild(ab); body.appendChild(af);
  }
  // ---------- Переключатель языка в заголовке настроек (EN · RU · ES · PL) ----------
  function syncSetLang() {
    const box = $('#setLang'); if (!box || !window.ZXI18n) return;
    if (!box.childElementCount) for (const [code, shortCode, nativeName] of ZXI18n.LANGS) {
      const b = el('button', '', shortCode); b.dataset.lang = code; b.title = nativeName;
      b.onclick = e => { e.stopPropagation(); ZXI18n.setLang(code); syncSetLang(); };
      box.appendChild(b);
    }
    for (const b of box.children) b.classList.toggle('sel', b.dataset.lang === ZXI18n.lang);
  }
  // ---------- О программе: окно с автором и контактами поверх настроек ----------
  const aboutOpen = () => $('#aboutSheet').classList.contains('show');
  function openAbout() { $('#abVer').textContent = 'Версия ' + APP_VER; $('#aboutSheet').classList.add('show'); }
  function closeAbout() { $('#aboutSheet').classList.remove('show'); }
  $('#bAboutClose').onclick = closeAbout;
  $('#aboutSheet').addEventListener('pointerdown', e => { if (e.target.id === 'aboutSheet') closeAbout(); });
  $('#abCopyMail').onclick = () => {
    const mail = 'LkGhost7@gmail.com';
    const ok = () => toast('Почта скопирована: ' + mail);
    try { navigator.clipboard.writeText(mail).then(ok, () => toast(mail)); } catch (e) { toast(mail); }
  };
  // ---------- Advanced Settings: отдельное окно поверх настроек ----------
  const advOpen = () => $('#advSheet').classList.contains('show');
  function openAdv() { renderAdv(); $('#advSheet').classList.add('show'); }
  function closeAdv() { $('#advSheet').classList.remove('show'); }
  $('#bAdv').onclick = e => { e.stopPropagation(); openAdv(); };
  $('#bAdvClose').onclick = closeAdv;
  $('#advSheet').addEventListener('pointerdown', e => { if (e.target.id === 'advSheet') closeAdv(); });
  function renderAdv() {
    const body = $('#advBody'); body.innerHTML = '';
    body.appendChild(el('div', 'sec', 'Перемотка'));
    slider(body, 'Вперёд (' + hkName('ff') + '):', 2, 8, cfg.ff, v => '×' + v, v => { cfg.ff = v; save(); });
    slider(body, 'Назад (' + hkName('rew') + '):', 2, 8, cfg.rew, v => '×' + v, v => { cfg.rew = v; save(); });
    body.appendChild(el('div', 'sec', 'Файлы рядом с программой'));
    body.appendChild(checkBox('Кэшировать скачанные игры и картинки каталога', cfg.cacheData, input => { cfg.cacheData = input.checked; save(); pushOpts(); }));
    body.appendChild(el('div', 'note', 'Появится папка data: каталог и картинки не будут скачиваться заново. Выключено — всё хранится во временной папке и удаляется при выходе.'));
    body.appendChild(checkBox('Сохранять журнал сбоев (crash.log)', cfg.crashLog, input => { cfg.crashLog = input.checked; save(); pushOpts(); }));
    body.appendChild(el('div', 'note', 'Ошибки программы, падения и сетевые проблемы пишутся в crash.log рядом с SpectraLumenZX.exe.'));
    body.appendChild(el('div', 'sec', 'Обновления'));
    const urow = el('div', 'row0');
    urow.appendChild(el('span', 'lbl', 'Версия ' + APP_VER));
    const ub = el('button', 'ib', ''); ub.disabled = updChecking || updBusy;
    ub.innerHTML = '<b>' + (updChecking ? 'Проверяю…' : 'Проверить сейчас') + '</b>';
    ub.onclick = () => checkForUpdate(true);
    urow.appendChild(ub);
    if (updInfo && updInfo.has_update) {
      const ib = el('button', 'ib updNow', ''); ib.disabled = updBusy;
      ib.replaceChildren(el('b', '', updBusy ? 'Обновляю…' : 'Обновить до ' + updInfo.latest));
      ib.onclick = () => { closeAdv(); toggleSheet(null); doApplyUpdate(); };
      urow.appendChild(ib);
    }
    body.appendChild(urow);
    if (updMsg) body.appendChild(el('div', 'note updSt' + (updMsgKind ? ' ' + updMsgKind : ''), updMsg));
  }
  // Галочки кэша и журнала знает и программа (run.py): она пишет файлы ещё до загрузки страницы.
  // В программе их хранит она сама, страница только показывает и меняет.
  let optsApi = null;
  function pushOpts() {
    if (optsApi) optsApi.set_opts({ cache: !!cfg.cacheData, crash: !!cfg.crashLog }).catch(() => { });
  }
  function pullOpts(api) {
    if (!api || !api.set_opts) return;
    optsApi = api;
    api.set_opts({}).then(o => {
      if (!o) return;
      cfg.cacheData = !!o.cache; cfg.crashLog = !!o.crash; save();
      if (advOpen()) renderAdv();
    }).catch(() => { });
  }
  function resetKb() {
    const scheme = SCHEMES[cfg.kb.scheme] ? cfg.kb.scheme : 'kempston';
    cfg.kb = { scheme, rows: KB_DEF() };
    cfg.kb.rows = kbSets()[scheme];
  }
  function flashKbRow(code) { if (sheetKind !== 'kb') return; $$('.bind[data-code]').forEach(r => { if (r.dataset.code === code && !r.closest('fieldset:disabled')) { r.classList.add('act'); setTimeout(() => r.classList.remove('act'), 250); } }); }

  // picker: Spectrum keyboard + Kempston, shows what is already taken on this device
  let pick = null;
  function openPicker(dev, key, what) {
    pick = { dev, key };
    $('#pickTitle').textContent = 'Назначить на ' + what;
    const cur = dev === 'pad' ? cfg.pad.map[key] : cfg.kb.rows[key].t, used = {};
    if (dev === 'pad') for (const [id, label] of PAD_IN) { const t = cfg.pad.map[id]; if (t >= 0 && id !== key && !(cfg.ctl === 'new' && PAD_ROLE[id])) (used[t] = used[t] || []).push(label); }
    else cfg.kb.rows.forEach((r, i) => { if (r.t >= 0 && i !== key) (used[r.t] = used[r.t] || []).push(codeName(r.code)); });
    const body = $('#pickBody'); body.innerHTML = '';
    const mk = (t, label, wide) => {
      const b = el('button', 'k' + (wide ? ' w' : '') + (t === cur ? ' sel' : ''), label);
      if (used[t]) { const em = el('em', '', used[t].join(' ')); em.title = 'уже назначено: ' + used[t].join(', '); b.appendChild(em); }
      b.onclick = () => setTarget(t); return b;
    };
    body.appendChild(el('div', 'cap2', 'Kempston-джойстик'));
    const kr = el('div', 'kemp'); [[101, '←'], [100, '→'], [103, '↑'], [102, '↓'], [104, 'Огонь'], [TURBO, 'Турбо']].forEach(([t, l]) => kr.appendChild(mk(t, l))); body.appendChild(kr);
    body.appendChild(el('div', 'cap2', 'Клавиатура Спектрума'));
    const kb = el('div', 'kb');
    for (const line of ['1 2 3 4 5 6 7 8 9 0', 'Q W E R T Y U I O P', 'A S D F G H J K L ENTER', 'CAPS Z X C V B N M SYM SPACE']) {
      const r = el('div', 'kr');
      for (const n of line.split(' ')) r.appendChild(mk(K(n), ({ CAPS: 'Caps', SYM: 'Sym', ENTER: 'Enter', SPACE: 'Space' })[n] || n, n.length > 1));
      kb.appendChild(r);
    }
    body.appendChild(kb);
    body.appendChild(el('div', 'note', 'Зелёная метка на клавише — она уже назначена на другую кнопку (на какую — написано в метке).'));
    $('#picker').classList.add('show');
  }
  function setTarget(t) {
    if (!pick) return;
    if (pick.dev === 'pad') cfg.pad.map[pick.key] = t; else cfg.kb.rows[pick.key].t = t;
    detectScheme(pick.dev); save(); closePicker(); renderSheet(); updatePadChip();
  }
  function closePicker() { $('#picker').classList.remove('show'); pick = null; }
  $('#bPickClose').onclick = closePicker; $('#bPickNone').onclick = () => setTarget(-1);
  $('#picker').onclick = e => { if (e.target.id === 'picker') closePicker(); };

  // ---------- on-screen Spectrum keyboard ----------
  const OSK = [
    [['1', '!', 'EDIT'], ['2', '@', 'CAPS LK'], ['3', '#', 'TR VID'], ['4', '$', 'INV VID'], ['5', '%', '←'], ['6', '&', '↓'], ['7', "'", '↑'], ['8', '(', '→'], ['9', ')', 'GRAPH'], ['0', '_', 'DELETE']],
    [['Q', '<=', 'PLOT'], ['W', '<>', 'DRAW'], ['E', '>=', 'REM'], ['R', '<', 'RUN'], ['T', '>', 'RAND'], ['Y', 'AND', 'RETURN'], ['U', 'OR', 'IF'], ['I', 'AT', 'INPUT'], ['O', ';', 'POKE'], ['P', '"', 'PRINT']],
    [['A', 'STOP', 'NEW'], ['S', 'NOT', 'SAVE'], ['D', 'STEP', 'DIM'], ['F', 'TO', 'FOR'], ['G', 'THEN', 'GOTO'], ['H', '↑', 'GOSUB'], ['J', '-', 'LOAD'], ['K', '+', 'LIST'], ['L', '=', 'LET'], ['ENTER']],
    [['CAPS'], ['Z', ':', 'COPY'], ['X', '£', 'CLEAR'], ['C', '?', 'CONT'], ['V', '/', 'CLS'], ['B', '*', 'BORDER'], ['N', ',', 'NEXT'], ['M', '.', 'PAUSE'], ['SYM'], ['SPACE']]
  ];
  const osk = $('#osk'), oskOpen = () => osk.classList.contains('show');
  const latch = new Set();
  function buildOsk() {
    osk.innerHTML = '<div class="top"><div class="logo">ZX Spectrum<span>Caps Shift и Symbol Shift залипают до следующей клавиши</span></div><button class="x" title="Убрать (Tab)"><svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button></div><div class="rainbow"></div>';
    osk.querySelector('.x').onclick = () => toggleOsk(false);
    OSK.forEach((row, ri) => {
      const r = el('div', 'r r' + (ri + 1));
      for (const [n, sym, kw] of row) {
        const id = K(n), mod = n === 'CAPS' || n === 'SYM';
        const b = el('button', 'zk' + (n.length > 1 ? (n === 'SPACE' ? ' wide sp' : ' wide') : ''));
        b.innerHTML = n === 'CAPS' ? '<b>CAPS<br>SHIFT</b>' : n === 'SYM' ? '<b style="color:#ff8a80">SYMBOL<br>SHIFT</b>' : n === 'SPACE' ? '<b>BREAK<br>SPACE</b>' : n === 'ENTER' ? '<b style="top:15px">ENTER</b>' : '<b>' + n + '</b><s></s><i></i>';
        if (sym) { b.querySelector('s').textContent = sym; b.querySelector('i').textContent = kw; }
        b.dataset.k = id;
        const up = () => {
          if (!b.classList.contains('dn')) return; b.classList.remove('dn');
          setTimeout(() => { held.delete('o:' + id); if (!mod) { for (const m of latch) held.delete('o:' + m); latch.clear(); osk.querySelectorAll('.lat').forEach(x => x.classList.remove('lat')); } refresh(); }, 60);
        };
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); wake();
          if (mod) { if (latch.has(id)) { latch.delete(id); held.delete('o:' + id); b.classList.remove('lat'); } else { latch.add(id); held.set('o:' + id, [id]); b.classList.add('lat'); } refresh(); return; }
          b.classList.add('dn'); held.set('o:' + id, [id]); refresh(); try { b.setPointerCapture(e.pointerId); } catch (err) { }
        });
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
        r.appendChild(b);
      }
      osk.appendChild(r);
    });
    const top = osk.querySelector('.top');
    top.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const r = osk.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; try { top.setPointerCapture(e.pointerId); } catch (err) { }
      const mv = ev => { osk.style.transform = 'none'; osk.style.left = Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)) + 'px'; osk.style.top = Math.max(0, Math.min(innerHeight - 60, ev.clientY - dy)) + 'px'; osk.style.bottom = 'auto'; };
      const upx = () => { top.removeEventListener('pointermove', mv); top.removeEventListener('pointerup', upx); top.removeEventListener('pointercancel', upx); top.removeEventListener('lostpointercapture', upx); };
      top.addEventListener('pointermove', mv); top.addEventListener('pointerup', upx); top.addEventListener('pointercancel', upx); top.addEventListener('lostpointercapture', upx);
    });
  }
  function toggleOsk(on) {
    if (on === undefined) on = !oskOpen();
    if (on && !osk.firstChild) buildOsk();
    osk.classList.toggle('show', on);
    if (!on) { for (const k of [...held.keys()]) if (k[0] === 'o') held.delete(k); latch.clear(); osk.querySelectorAll('.lat,.dn').forEach(x => x.classList.remove('lat', 'dn')); refresh(); }
    renderBar();
  }

  // ---------- Windows: open Spectrum files with this program ----------
  let assocApi = null, assocSt = null;
  function assocAsk(action) {
    if (!assocApi) return;
    assocApi.assoc(action).then(r => {
      assocSt = r;
      if (action !== 'status') { toast(r.text, !r.ok); cfg.assocAsked = true; save(); }
      if (sheetOpen()) renderSheet();
      assocOffer();
    }).catch(() => { });
  }
  function assocOffer() { $('#assoc').style.display = (assocSt && assocSt.ok && !assocSt.on && !cfg.assocAsked) ? '' : 'none'; }
  $('#assocYes').onclick = () => assocAsk('on');
  $('#assocNo').onclick = () => { cfg.assocAsked = true; save(); assocOffer(); };

  // ---------- автообновление без перезапуска ----------
  let updApi = null, updInfo = null, updBusy = false, updChecking = false, updManual = false, updMsg = '', updMsgKind = '', liveFeedbackUrl = (BUILD_META && BUILD_META.feedbackUrl) || '';
  function refreshUpdUi() {
    renderUpdBadge();
    if (sheetOpen() && sheetKind === 'set') renderSheet();
    if (advOpen()) renderAdv();
  }
  function parseVer(s) {
    const m = String(s || '').match(/\d+/g);
    return m ? m.map(Number) : [0];
  }
  function verGt(a, b) {
    const pa = parseVer(a), pb = parseVer(b), n = Math.max(pa.length, pb.length);
    for (let i = 0; i < n; i++) {
      const da = pa[i] || 0, db = pb[i] || 0;
      if (da !== db) return da > db;
    }
    return false;
  }
  function renderUpdBadge() {
    const fn = $('#fname'), btn = $('#bUpdate'), chk = $('#bCheckUpd');
    if (chk) {
      chk.classList.toggle('spin', updChecking);
      chk.disabled = updChecking || updBusy;
    }
    if (!fn || !btn) return;
    const has = !!(updInfo && updInfo.has_update);
    fn.classList.toggle('hasUpd', has);
    btn.style.display = has ? '' : 'none';
    if (has) {
      btn.classList.toggle('busy', updBusy);
      btn.disabled = updBusy;
      btn.textContent = updBusy ? 'Updating…' : 'Update';
      const kb = updInfo.size ? ' (' + Math.max(1, Math.round(updInfo.size / 1024)) + ' КБ)' : '';
      const notes = updInfo.notes ? '\n' + updInfo.notes : '';
      btn.title = 'Доступна версия ' + updInfo.latest + kb + notes + '\nНажмите, чтобы обновить интерфейс';
    }
  }
  function checkForUpdate(manual) {
    if (updBusy) return;
    if (updChecking) {
      if (manual) { updManual = true; updMsg = 'Проверяю обновления…'; updMsgKind = ''; refreshUpdUi(); }
      return;
    }
    updChecking = true;
    updManual = !!manual;
    const updPanelOpen = () => (sheetOpen() && sheetKind === 'set') || advOpen();
    if (manual) { updMsg = 'Проверяю обновления…'; updMsgKind = ''; }
    refreshUpdUi();
    const onFail = msg => {
      const show = updManual;
      updChecking = false; updManual = false;
      if (show) { updMsg = msg; updMsgKind = 'err'; if (!updPanelOpen()) toast(msg, true); }
      refreshUpdUi();
    };
    const onRes = r => {
      const show = updManual;
      updChecking = false; updManual = false;
      if (!r || !r.ok) {
        const msg = (r && r.text) || 'Не удалось проверить обновления';
        if (show) { updMsg = msg; updMsgKind = 'err'; if (!updPanelOpen()) toast(msg, true); }
        refreshUpdUi();
        return;
      }
      if (r.feedback_url) liveFeedbackUrl = r.feedback_url;
      updInfo = r;
      if (r.has_update) {
        updMsg = 'Доступна версия ' + r.latest;
        updMsgKind = 'ok';
        if (show && !updPanelOpen()) toast('Найдена новая версия ' + r.latest + ' — нажмите Update внизу');
      } else {
        if (show) {
          updMsg = 'Обновлений нет (версия ' + APP_VER + ')';
          updMsgKind = 'none';
          if (!updPanelOpen()) toast(updMsg);
        } else if (updMsgKind === 'ok') {
          updMsg = ''; updMsgKind = '';
        }
      }
      refreshUpdUi();
    };
    if (updApi && updApi.update_check) {
      updApi.update_check(APP_VER).then(onRes).catch(() => onFail('Нет связи с GitHub'));
      return;
    }
    const url = BUILD_META && BUILD_META.versionUrl;
    if (!url) { onFail('Не удалось проверить обновления'); return; }
    fetch(url + (url.includes('?') ? '&' : '?') + '_t=' + Date.now(), { cache: 'no-store' })
      .then(x => x.ok ? x.json() : Promise.reject(new Error('HTTP ' + x.status)))
      .then(m => onRes({
        ok: true,
        current: APP_VER,
        latest: m.version,
        has_update: verGt(m.version, APP_VER),
        needs_exe: false,
        notes: m.notes || '',
        size: m.size || 0,
        feedback_url: m.feedback_url || '',
        exe_url: m.exe_url || '',
      }))
      .catch(() => onFail('Нет связи с GitHub'));
  }
  function doApplyUpdate() {
    if (updBusy || !updInfo || !updInfo.has_update) return;
    if (window.ZXNet && ZXNet.active()) { toast('Сначала выйдите из сетевой игры', true); return; }
    if (!updApi || !updApi.update_apply) {
      const url = (updInfo && updInfo.exe_url) || ('https://github.com/' + ((BUILD_META && BUILD_META.repo) || 'lkghost7/SpectraLumenZX') + '/releases/latest');
      window.open(url, '_blank');
      return;
    }
    updBusy = true;
    renderUpdBadge();
    try { zx.sound = false; audioFlush(); } catch (e) { }
    toast('Загружаю обновление ' + updInfo.latest + '…');
    updApi.update_apply().then(r => {
      if (r && r.ok) {
        toast(r.mode === 'exe' ? 'Обновляю приложение до ' + r.version + '…' : 'Обновлено до ' + r.version + '!');
      } else {
        updBusy = false;
        renderUpdBadge();
        toast((r && r.text) || 'Не удалось применить обновление', true);
      }
    }).catch(() => {
      updBusy = false;
      renderUpdBadge();
      toast('Ошибка при установке обновления', true);
    });
  }
  if ($('#bUpdate')) $('#bUpdate').onclick = doApplyUpdate;
  if ($('#bCheckUpd')) $('#bCheckUpd').onclick = () => checkForUpdate(true);

  // ---------- обратная связь (баг-репорт / пожелание) ----------
  let fbKind = 'bug', fbSending = false;
  function setFbKind(kind) {
    fbKind = kind === 'wish' ? 'wish' : 'bug';
    const isBug = fbKind === 'bug';
    if ($('#fbTabBug')) $('#fbTabBug').classList.toggle('sel', isBug);
    if ($('#fbTabWish')) $('#fbTabWish').classList.toggle('sel', !isBug);
    $('#fbText').placeholder = isBug
      ? 'Опишите, что произошло и в какой игре/момент…'
      : 'Напишите, что хотелось бы улучшить или добавить…';
  }
  function openFb(kind) {
    if (netLock()) { toast('В сетевой игре это выключено'); return; }
    hideMenus();
    setFbKind(kind || fbKind);
    $('#fbText').value = '';
    let savedAuthor = '';
    try { savedAuthor = localStorage.getItem('zx.fbAuthor') || localStorage.getItem('zx.netNick') || ''; } catch (e) { }
    if (!$('#fbAuthor').value && savedAuthor) $('#fbAuthor').value = savedAuthor;
    const gameTxt = current && current.name ? ' · игра: ' + current.name : '';
    $('#fbMeta').textContent = 'Версия: ' + APP_VER + gameTxt;
    const st = $('#fbSt'); st.textContent = ''; st.className = 'fbSt';
    $('#bFbSend').disabled = false;
    $('#fbSheet').classList.add('show');
    setTimeout(() => { try { $('#fbText').focus(); } catch (e) { } }, 30);
  }
  function closeFb() {
    $('#fbSheet').classList.remove('show');
  }
  function sendFb() {
    if (fbSending) return;
    const text = ($('#fbText').value || '').trim();
    const author = ($('#fbAuthor').value || '').trim();
    const st = $('#fbSt');
    if (text.length < 3) {
      st.textContent = 'Напишите хотя бы пару слов';
      st.className = 'fbSt err';
      $('#fbText').focus();
      return;
    }
    if (author) { try { localStorage.setItem('zx.fbAuthor', author); } catch (e) { } }
    fbSending = true;
    $('#bFbSend').disabled = true;
    st.textContent = 'Отправка…';
    st.className = 'fbSt';
    const payload = {
      type: fbKind,
      text,
      author,
      version: APP_VER,
      game: (current && current.name) || '',
      attach_log: fbKind === 'bug' && !!cfg.crashLog,
      url: liveFeedbackUrl,
    };
    const done = r => {
      fbSending = false;
      $('#bFbSend').disabled = false;
      if (r && r.ok) {
        st.textContent = r.text || 'Отправлено!';
        st.className = 'fbSt ok';
        toast(fbKind === 'bug' ? 'Спасибо! Баг-репорт отправлен.' : 'Спасибо! Пожелание отправлено.');
        setTimeout(() => { if (fbOpen()) closeFb(); }, 700);
      } else {
        st.textContent = (r && r.text) || 'Не удалось отправить';
        st.className = 'fbSt err';
      }
    };
    if (updApi && updApi.feedback) {
      updApi.feedback(payload).then(done).catch(() => done({ ok: false, text: 'Ошибка при отправке' }));
      return;
    }
    if (!liveFeedbackUrl) {
      done({ ok: false, text: 'Сервер приёма сообщений ещё не подключён' });
      return;
    }
    fetch(liveFeedbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: payload.type, text: payload.text, author: payload.author, version: payload.version, os: navigator.platform || 'Browser', game: payload.game }),
    })
      .then(x => x.json().catch(() => ({ ok: x.ok })))
      .then(d => done(d && d.ok ? { ok: true, text: 'Спасибо! Сообщение отправлено.' } : { ok: false, text: (d && d.error) || 'Ошибка сервера' }))
      .catch(() => done({ ok: false, text: 'Нет связи с сервером' }));
  }
  if ($('#bFb')) $('#bFb').onclick = () => openFb('bug');
  if ($('#fbTabBug')) $('#fbTabBug').onclick = () => { setFbKind('bug'); $('#fbText').focus(); };
  if ($('#fbTabWish')) $('#fbTabWish').onclick = () => { setFbKind('wish'); $('#fbText').focus(); };
  if ($('#bFbClose')) $('#bFbClose').onclick = closeFb;
  if ($('#bFbSend')) $('#bFbSend').onclick = sendFb;
  if ($('#fbSheet')) $('#fbSheet').addEventListener('pointerdown', e => { if (e.target.id === 'fbSheet') closeFb(); });

  // ---------- переключатель языка (EN / RU / ES) ----------
  if ($('#bLang') && window.ZXI18n) {
    $('#bLang').onclick = e => {
      e.stopPropagation();
      const m = $('#mLang'), was = m.classList.contains('show');
      hideMenus();
      if (was) return;
      m.innerHTML = '';
      for (const [code, shortCode, nativeName] of ZXI18n.LANGS) {
        const b = el('button', 'it' + (ZXI18n.lang === code ? ' on' : ''));
        const tag = el('b', '', shortCode); tag.style.minWidth = '26px';
        b.append(tag, el('span', '', nativeName));
        b.onclick = () => { hideMenus(); ZXI18n.setLang(code); };
        m.appendChild(b);
      }
      const r = $('#bLang').getBoundingClientRect();
      placeMenu(m, r.left, r.bottom + 6);
    };
  }

  // Проверка обновлений: через 2.5 с после запуска и каждые 10 минут (если включено автообновление)
  setTimeout(() => { if (cfg.autoUpdate !== false) checkForUpdate(false); }, 2500);
  setInterval(() => { if (cfg.autoUpdate !== false && !(window.ZXNet && ZXNet.active())) checkForUpdate(false); }, 10 * 60 * 1000);

  // ---------- native window (pywebview) ----------
  function nativeReady() {
    const api = window.pywebview && pywebview.api; if (!api || !api.info) return;
    updApi = api;
    root.classList.add('native');
    api.info().then(info => {
      if (info && info.frameless) root.classList.add('frameless');
      if (info && info.file) openFile(info.file.name, b64(info.file.data));
      fit();
    }).catch(() => { });
    if (api.assoc) { assocApi = api; assocAsk('status'); }
    pullOpts(api);
    $('#wClose').onclick = () => api.close()?.catch?.(() => { }); $('#wMin').onclick = () => api.minimize()?.catch?.(() => { });
    document.querySelector('#app > header').addEventListener('dblclick', e => {
      if (e.target.closest('button')) return;
      // already filling the screen → back to the size the program started with
      if (innerWidth >= screen.availWidth - 40 && api.restore_default) api.restore_default()?.catch?.(() => { }); else api.maximize()?.catch?.(() => { });
    });
    $$('.grip').forEach(g => {
      g.addEventListener('pointerdown', e => {
        e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch (err) { }
        const d = g.dataset.d, sx = e.screenX, sy = e.screenY, w0 = innerWidth, h0 = innerHeight; let pend = null, busy = false;
        const move = ev => {
          let w = w0, h = h0;
          if (d.includes('e')) w = w0 + ev.screenX - sx; if (d.includes('w')) w = w0 - (ev.screenX - sx);
          if (d.includes('s')) h = h0 + ev.screenY - sy; if (d.includes('n')) h = h0 - (ev.screenY - sy);
          pend = [Math.max(560, Math.round(w)), Math.max(500, Math.round(h))];
          if (!busy) { busy = true; requestAnimationFrame(() => { busy = false; if (pend) api.resize(pend[0], pend[1], d)?.catch?.(() => { }); }); }
        };
        const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); g.removeEventListener('lostpointercapture', up); };
        g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up); g.addEventListener('lostpointercapture', up);
      });
    });
  }
  // another copy of the program sends a file here instead of opening a second window
  window.__openFile = (name, data) => { try { openFile(name, b64(data)); } catch (e) { console.error(e); } };
  if (window.pywebview && pywebview.api) nativeReady(); else addEventListener('pywebviewready', nativeReady);

  // ---------- go ----------
  $$('button').forEach(b => b.addEventListener('focus', () => b.blur()));
  $('#vol').value = cfg.vol; filterChip(); perfChips(); setTheme(cfg.theme); tapeMode(); renderBar(); updatePadChip(); ctlHint(); if (window.ZXI18n) ZXI18n.start(); fit(); initAudio();
  requestAnimationFrame(tick);
  function closeOtherWindows() {
    hideMenus();
    capHint = null; pendKey = null;
    if (window.ZXCat && ZXCat.isOpen()) ZXCat.close();
    if (plusWinOpen()) plusWin(false);
    if (fbOpen()) closeFb();
    if (pickerOpen()) closePicker();
    if (aboutOpen()) closeAbout();
    if (advOpen()) closeAdv();
    if (sheetOpen()) toggleSheet(null);
    if (oskOpen()) toggleOsk(false);
  }
  // Мост для сетевого режима: всё, что ему нужно от эмулятора.
  window.ZXNetApi = {
    closeWindows: () => closeOtherWindows(),
    key: K,
    current: () => current && { name: current.name, data: current.data },
    openFile: (n, d) => openFile(n, d, false, true),
    home: msg => goHome(msg),
    restart: () => {
      if (!current) return;
      if (current.plus) { startPlus(current.plus, current.plusMode, current.plusSlot, current.plusNetSpeed, current.plusOpts); return; }
      const show = cfg.tapeShow, keepCpu = cfg.cpu; cfg.tapeShow = false;      // одинаково у обоих
      cfg.cpu = 1; zx.wantCpu = 1; zx.setCpu(1);
      try { startGame(current.name, current.fmt, current.data); } finally { cfg.tapeShow = show; cfg.cpu = keepCpu; }
    },
    frame: () => emuFrame(),
    fps: () => zx.fps || 50,
    // частота процессора сетевой игры: одна на обоих (выбирает хост). k — множитель 1…2 (3.5…7 МГц), 0 — вернуть свою
    netCpu: k => {
      netCpuK = k > 0 ? Math.max(1, Math.min(2, Math.round(k * 20) / 20)) : 0;
      zx.wantCpu = netCpuK || cfg.cpu;
      if (!plus || !plus.on) zx.setCpu(zx.wantCpu);
      perfChips();
    },
    fb: () => zx.fb,
    smooth: () => smoothOn(),
    present: sm => {
      const pf = plus ? plus.present(performance.now()) : null;            // Plus: свой показ (локальный, на игру не влияет)
      if (pf && plus && pf === plus.SAME) { if (dirty) draw(); return; }
      if (pf) { setSrc(pf); dirty = true; } else if (sm) { const tf = sm.trail(cfg.fps); if (tf) { setSrc(tf); dirty = true; } else setSrc(zx.fb); } else setSrc(zx.fb);
      draw();
    },
    plusOn: () => !!(plus && plus.on),
    plusStart: (id, slot, speed, opts) => { const p = PLUS_PROFILES.find(x => x.id === id); if (!p) throw new Error('нет Plus-игры ' + id); startPlus(p, 'net', slot, speed, opts); },
    plusSetNoMusic: on => { zx.muteAy = !!on; if (plus) plus.noMusic = !!on; },
    audioPush: () => { zx.sound = true; if (audioOK()) pushAudio(); },
    status: s => status(s),
    toast: (s, e, ms) => toast(s, e, ms),
    hash: () => {                       // короткая подпись состояния для сверки
      let h = 2166136261 >>> 0;
      const add = v => { h ^= v & 255; h = Math.imul(h, 16777619) >>> 0; };
      const s = zx.cpu.getState(); for (const k in s) { const v = s[k] | 0; add(v); add(v >> 8); }
      for (const p of zx.ram) if (p) for (let i = 0; i < p.length; i += 64) add(p[i]);
      if (tape.entries.length) { add(tape.idx); add(tape.idx >> 8); }
      if (zx.kempMouse) { add(zx.kempMouse.x); add(zx.kempMouse.y); add(zx.kempMouse.buttons); }
      if (zx.idleEarHigh) add(1);
      if (plus && plus.on) plus.hash(add);
      return h;
    },
    netSave: () => {                    // состояние машины в строку
      const s = zx.saveState();
      const pg = s.pages.map(p => p ? b64u8(p) : null);
      const media = tape.entries.length ? { ...tape.getState(), loader: zx.cpu.trapPC } : undefined;
      return JSON.stringify({ m: s.model, pent: s.pent, cpu: s.cpu, border: s.border, p7ffd: s.p7ffd,
        lastFE: s.lastFE, ramMask: s.ramMask, ay: s.ay, dos: s.dos, ayActive: s.ayActive, frameNo: s.frameNo,
        fb: s.frameBase, cpuK: s.cpuK, pg, media,
        beep1x: s.beep1x || undefined, beep1xBase: s.beep1x ? s.beep1xBase : undefined, beep1xReal: s.beep1x ? s.beep1xReal : undefined,
        plus: plus && plus.on ? plus.saveState() : undefined,
        idleEarHigh: s.idleEarHigh || undefined, kempMouse: s.kempMouse || undefined });
    },
    netLoad: str => {
      const j = JSON.parse(str);
      if (!j || !Array.isArray(j.pg)) throw new Error('повреждённое состояние сети');
      const cur = zx.saveState();
      cur.model = j.m; cur.pent = j.pent; cur.cpu = j.cpu; cur.border = j.border; cur.p7ffd = j.p7ffd;
      cur.lastFE = j.lastFE; cur.ramMask = j.ramMask; cur.ay = j.ay; cur.dos = j.dos; cur.ayActive = j.ayActive;
      cur.frameBase = Number.isFinite(j.fb) ? j.fb : 0;
      cur.cpuK = j.cpuK || undefined;
      cur.idleEarHigh = j.idleEarHigh === true;
      cur.beep1x = !!j.beep1x;
      cur.beep1xBase = Number.isFinite(j.beep1xBase) ? j.beep1xBase : 0;
      cur.beep1xReal = Number.isFinite(j.beep1xReal) ? j.beep1xReal : 0;
      cur.kempMouse = j.kempMouse;
      cur.pages = j.pg.map(x => x ? unb64u8(x) : undefined);
      zx.loadState(cur);
      zx.frameNo = Number.isSafeInteger(j.frameNo) && j.frameNo >= 0 ? j.frameNo : 0;
      tape.sound = false;
      if (j.media && tape.entries.length) {
        tape.setState(j.media); tape.auto = false;
        zx.cpu.trapPC = j.media.loader;
        zx.onTrap = j.media.loader === 0x0556 ? tape.trap : () => tape.trap(true);
      } else {
        tape.eject(); zx.cpu.trapPC = -1;
      }
      if (plus && plus.on && j.plus) plus.loadState(j.plus);
    },
    openControls: () => openCtl(),
    peek: (address, bank) => bank === undefined ? zx.mem(address) : (zx.ram[bank] ? zx.ram[bank][address & 0x3FFF] : 0),
    poke: (address, val, bank) => {
      if (address < 0x4000) return;
      if (bank === undefined) zx.poke(address, val & 255);
      else if (zx.ram[bank]) zx.ram[bank][address & 0x3FFF] = val & 255;
    },
    screenByte: offset => zx.ram[(zx.get7ffd() & 8) ? 7 : 5][offset],
    kempKeys: () => {                            // клавиши Kempston, как они настроены у игрока сейчас
      const r = { up: [], left: [], down: [], right: [], fire: [], turbo: [] };
      for (const x of kempRows()) if (kbRowOn(x) && x.role && x.code && r[x.role]) r[x.role].push(codeName(x.code));
      return { keys: r, pad: !!padName };
    },
    renderNetKeys: line => renderNetKeys(line),
    hold: on => { const w = $('#screenWrap'); if (w) w.classList.toggle('netHold', !!on); },   // первый кадр на паузе, затемнён
    ctlRefresh: () => { updatePadChip(); if ($('#mCtl').classList.contains('show')) hideMenus(); },
    release: () => { held.clear(); heldA.clear(); zx.keys.fill(0); zx.kempston = 0; rvUnlock(true); },
    unlockMouse: () => rvUnlock(true),
    // Свои кнопки: 6 бит «джойстика» (вверх, вниз, влево, вправо, огонь, турбо) плюс обычные клавиши Спектрума.
    // В сети каждый игрок — Kempston: всё, что у него назначено джойстиком (стрелки, Ctrl, кнопки и крестовина геймпада),
    // уходит только битами, а в какие клавиши или порт их превратить, решает игра (applyInputs). Иначе при раскладке
    // Sinclair его цифры попадали бы прямо в клавиатуру общей машины и управляли чужим бойцом.
    localInput: () => {
      let v = 0; const roles = ['up', 'down', 'left', 'right', 'fire', 'turbo'];
      const KEMP = { 100: 'right', 101: 'left', 102: 'down', 103: 'up', 104: 'fire' };
      const m = [0, 0, 0, 0, 0, 0, 0, 0];
      const bit = r => { const i = roles.indexOf(r); if (i >= 0) v |= 1 << i; };
      const rows = kempRows();                         // в сети у всех Kempston — его клавиши и читаем
      for (const [id, ts] of held) {
        const code = id.slice(2);
        if (id[0] === 'p' && PAD_ROLE[code]) { bit(PAD_ROLE[code]); continue; }       // крестовина и A геймпада
        let role = false;
        for (const r of rows) if (r.code === code && r.role && kbRowOn(r)) { bit(r.role); role = true; }
        if (role) continue;
        for (const x of ts) {
          if (KEMP[x]) bit(KEMP[x]); else if (x === TURBO) bit('turbo');
          else if (x >= 0 && x < 100) m[(x / 5) | 0] |= 1 << (x % 5);              // обычная клавиша Спектрума
        }
      }
      for (const a of heldA.values()) { const i = roles.indexOf(a); if (i >= 0) v |= 1 << i; }
      if (isRavenNet()) {
        const dx = rvNetDx, dy = rvNetDy; rvNetDx = 0; rvNetDy = 0;
        v |= 128 | (((dx + 128) & 255) << 8) | (((dy + 128) & 255) << 16) | (rvNetLmb ? (1 << 24) : 0) | (rvNetRmb ? (1 << 25) : 0);
      }
      return [v, m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7]];
    },
    applyInputs: (p1, p2, da, db, nf, extra, p3, dc) => {  // раскладываем нажатия игроков по устройствам; nf — сетевой кадр; p3/dc — третий (игра на троих)
      zx.keys.fill(0); let k = 0;
      const put = (t, on) => {
        if (!on || t == null) return;
        if (Array.isArray(t)) for (const key of t) zx.setKey(key, true);
        else if (t >= 100) k |= 1 << (t - 100);
        else zx.setKey(t, true);
      };
      const one = (inp, kind) => {
        const a = Array.isArray(inp) ? inp : [inp | 0, 0, 0, 0, 0, 0, 0, 0, 0];
        const v = a[0] | 0;
        if (kind === 'kempstonMouse') {
          const mouse = zx.kempMouse ??= {x: 0, y: 0, buttons: 255};
          mouse.x = (mouse.x + 3 * (Number(!!(v & 8)) - Number(!!(v & 4)))) & 255;
          mouse.y = (mouse.y + 3 * (Number(!!(v & 1)) - Number(!!(v & 2)))) & 255;
          const fire = (v & 16) !== 0 || ((v & 32) !== 0 && ((nf >> 2) & 1) !== 0);
          mouse.buttons = fire ? 254 : 255;
          return;
        }
        const d = netDev(kind), roles = ['up', 'down', 'left', 'right', 'fire', 'turbo'];
        for (let i = 0; i < 5; i++) put(d[roles[i]], v & (1 << i));
        if (v & 32) put(d.fire, ((nf | 0) >> 2) & 1);        // турбо — автоогонь (по общему кадру, а не по счётчику машины)
        for (let r = 0; r < 8; r++) { const m = a[r + 1] | 0; for (let c = 0; c < 5; c++) if (m & (1 << c)) zx.setKey(r * 5 + c, true); }
      };
      one(p1, da); one(p2, db); if (p3) one(p3, dc);
      if (plus && plus.on && plus.prof.id === 'raven' && plus.feedRvMouse) {
        const feed = (slot, inp) => {
          const v = (Array.isArray(inp) ? inp[0] : inp) | 0;
          if (v & 128) {
            const dx = ((v >> 8) & 255) - 128, dy = ((v >> 16) & 255) - 128;
            plus.feedRvMouse(slot, dx, dy, (v >> 24) & 1, (v >> 25) & 1, 1);
          } else plus.feedRvMouse(slot, 0, 0, 0, 0, 0);
        };
        feed(0, p1); feed(1, p2);
      }
      if (extra) for (const n of extra) zx.setKey(K(n), true);   // нажатия сценария запуска игры
      zx.kempston = k;
    }
  };
  const kempRows = () => (cfg.kb.sets && cfg.kb.sets.kempston) || cfg.kb.rows;
  function netDev(kind) {
    if (Array.isArray(kind)) {
      const [up, down, left, right, fire] = kind.map(key => key?.includes('+') ? key.split('+').map(K) : K(key));
      return { up, down, left, right, fire };
    }
    if (kind === 'kempston') return { up: 103, down: 102, left: 101, right: 100, fire: 104 };
    if (kind === 'sinclair1') return { left: K('6'), right: K('7'), down: K('8'), up: K('9'), fire: K('0') };
    if (kind === 'sinclair2') return { left: K('1'), right: K('2'), down: K('3'), up: K('4'), fire: K('5') };
    if (kind === 'cursor') return { left: K('5'), down: K('6'), up: K('7'), right: K('8'), fire: K('0') };
    return { up: K('Q'), down: K('A'), left: K('O'), right: K('P'), fire: K('SPACE') };
  }
  const b64u8 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const unb64u8 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  window.ZXApp = { zx, tape, openFile, cfg, save, toast, startBasic, hist, render: renderBar, setFilter, setCpu, setFps, snap: () => loadedSnap, sm: () => smoother, plus: () => plus, closePlus: () => plusWin(false),
    setCache: on => { cfg.cacheData = !!on; save(); pushOpts(); if (advOpen()) renderAdv(); }, dbg: () => ({ actx, gain }) };
})();
