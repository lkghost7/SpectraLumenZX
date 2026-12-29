"use strict";
// ---------- Игра вдвоём по сети ----------
// Эмулятор работает у обоих, по сети идут только нажатия: кадры считаются строго
// по очереди, поэтому обе машины идут такт в такт. Игры для сети вшиты в программу.
(function () {
  const APP_ID = 'dfbc98d5-0a90-44ba-acbc-b65e72744719';
  const REGION = 'ru';
  const PROTO = 9;
  const EV = { IN: 1, LOBBY: 2, START: 3, HASH: 4, STATE: 5, BYE: 6, PING: 7, PONG: 8, NEED: 9, REDO: 10, RESET: 11, READY: 12, OVER: 13, SIG: 14, NOP2P: 15,
    CHAT: 16, PAUSE: 17, RST: 18, GONE: 19 };
  // Ревизия сетевого протокола: чат, общая пауза и рестарт с согласия второго. Входит в номер комнаты,
  // чтобы старые версии не видели новых комнат (у них пауза не работает, игра бы встала).
  const NET_REV = 5;            // 3: частота процессора хоста в START; 4: комнаты на троих (места, GONE); 5: бесконечные жизни хоста в LOBBY/START
  // Нажатия и пинг — по быстрому каналу WebRTC (без повторов, без очереди: потерю закроет NEED), остальное — по надёжному.
  const FAST = new Set([EV.IN, EV.PING, EV.PONG, EV.NEED]);
  // ---------- способ связи ----------
  // rtc — знакомство через Photon (запас — Epic, если Photon недоступен), дальше игра идёт напрямую по WebRTC;
  // epic — комнаты и P2P/ретранслятор Epic Online Services (в т.ч. игра на троих);
  // ip — свой сервер у хоста, гость вводит адрес; photon — всё через сервер Photon.
  const MODES = [
    { k: 'rtc', t: 'WebRTC', s: 'напрямую', n: 'Прямое соединение с минимальным пингом (знакомство через Photon, запас — Epic). Если напрямую не выйдет — выберите Epic.' },
    { k: 'epic', t: 'Epic', s: 'P2P / ретранслятор', n: 'Прямая связь, а при проблемах — запасной сервер Epic. Аккаунт не нужен.' },
    { k: 'ip', t: 'По IP', s: 'свой сервер', n: 'Подключение по IP-адресу хоста. Нужны «белый» IP и открытый порт.' },
    { k: 'photon', t: 'Photon', s: 'через сервер', n: 'Всё идёт через европейский сервер. Запасной вариант, если напрямую и через Epic не выходит.' }
  ];
  const IP_PORT = 47800;
  const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  if (lsGet('zx.netmode_def', '') !== 'rtc1') { lsSet('zx.netmode_def', 'rtc1'); lsSet('zx.netmode', 'rtc'); }
  let netMode = lsGet('zx.netmode', 'rtc'); if (!MODES.some(m => m.k === netMode && !m.off)) netMode = 'rtc';
  let ipRole = '', ipAddr = lsGet('zx.netip', ''), ipInfo = null, ipPoll = 0, modeMenu = null;
  let eosPort = 0, eosProm = null, eosErr = '', eosInfo = null, eosFailed = false, photonFailed = false, eosWsFails = 0, eosWaitSeq = 0;
  let peekC = null, peekKind = '', peekRooms = [];
  let rtcSig = 'auto';             // 'auto' (Photon по умолчанию) | 'photon' | 'eos' (вход в старые R-комнаты Epic или при переполнении Photon)
  const PHOTON_MAX = 18;           // из 20 CCU Photon: 18 под комнаты Photon (9×2), 2 в резерве для знакомства WebRTC
  const useEosClient = () => netMode === 'epic' || (netMode === 'rtc' && rtcSig === 'eos');
  const pyNet = () => window.pywebview && window.pywebview.api && window.pywebview.api.net;
  let link = null, closingLinks = [], rtcTries = 0, rtcNext = 0, rtcNote = '', peerOff = false, early = [];
  // p2p — прямой канал открылся и от сигнального сервера мы отключились: дальше всё только напрямую, запасного пути нет
  let p2p = false, p2pViaEos = false, p2pLostAt = 0, p2pDropT = 0, p2pDropC = null, rtcGiveUpT = 0, roomAt = 0, rtcFallbackEos = false;
  let connSeq = 0, eosP2pErr = '', peerJoinAt = 0, peerEverReady = false, netAlert = '', connTimeoutShown = false;
  const RTC_TRIES = 2, RTC_WAIT = 25000;     // две попытки по 8 с; гость ждёт не дольше 25 с
  const OP_JOIN = 226, OP_CREATE = 227;
  const CHUNK = 8000;              // состояние после расхождения — кусками по 8 КБ
  const TTL = 20000;               // столько сервер держит место выпавшего игрока (можно вернуться)
  const RECONN_MS = 18000;         // столько пытаемся переподключиться сами
  const DEV = { kempston: 'Kempston', sinclair1: 'Sinclair 1', sinclair2: 'Sinclair 2', cursor: 'Cursor', qaop: 'QAOP' };
  const DEVS = Object.keys(DEV);

  const $ = s => document.querySelector(s);
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  const api = () => window.ZXNetApi;
  const unb64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  // Plus: улучшенные игры, у которых есть режим вдвоём (plus.js, PLUS_PROFILES[].coop). Своя вкладка «Plus».
  // Свой roomVersion (PROTO + 2): несовместим со старыми v53/v54, но все 283 обычные игры остаются совместимыми.
  const PLUS_WIP = new Set(['nether', 'raven']);
  const PLUSNET = typeof PLUS_PROFILES === 'undefined' ? [] : PLUS_PROFILES.filter(p => p.coop).map(p => ({
    id: 'plus_' + p.id, t: p.title + ' Plus', n: p.year + ' · вдвоём, Plus: без тормозов и плавно', plus: p.id,
    wip: PLUS_WIP.has(p.id),
    roomVersion: (p.id === 'raven' || p.id === 'lode') ? PROTO + 6 : PROTO + 5,
    ic: (typeof PLUS_DATA !== 'undefined' && PLUS_DATA[p.id + '_pic']) || '' }));
  const gameById = id => NETGAMES.find(g => g.id === id) || PLUSNET.find(g => g.id === id);
  const roomVersion = game => (game.roomVersion ?? PROTO) * 100 + NET_REV;
  // Особенности игр. Игроки всегда «Kempston»: по сети идут логические кнопки (вверх, вниз, влево, вправо, огонь, турбо),
  // а a/b — какие устройства игра на самом деле читает у игрока 1 и 2 (в них кнопки и превращаются).
  // alt — клавиша, которую получает игра, когда игрок жмёт пробел (или кнопку B геймпада), у каждого своя.
  // Меню игры проходить не нужно: игра стартует с готового снимка NETREADY (tools_netready.js), где выбор уже сделан.
  // over(peek) проверяет состояние игры в памяти после кадра.
  // Проигрыш замечают обе машины на одном и том же кадре (состояние одинаковое) — игра сразу возвращается к первому кадру.
  const PROFILE = {
    // Exolon Plus вдвоём: первый — Kempston, второй — Sinclair 1 (его кнопки видит только второй герой). Жизни общие.
    plus_exolon: { a: 'kempston', b: 'sinclair1', over: peek => peek(0x8E7A) === 0 },
    // R-Type Plus вдвоём: первый — Kempston (+Пробел капсула Force), второй — Sinclair 1 (+M капсула Force). Жизни общие.
    plus_rtype: { a: 'kempston', b: 'sinclair1', alt: ['SPACE', 'M'], altLabel: 'капсула Force', over: peek => peek(0x7AA0) === 0 && peek(0x7A8D) > 0 },
    // Nether Earth Plus PvP: Хост — Люди (левая сторона), Гость — Инопланетяне (правая сторона, вместо ИИ). Раздельные камеры и меню.
    plus_nether: { a: 'kempston', b: 'sinclair1', alt: ['SPACE', 'M'], altLabel: 'подменю / выход / выстрел', over: peek => (peek(0xFD3A) === 0 || peek(0xFD42) === 0) && peek(0xFD60) >= 35 },
    // Чёрный Ворон Plus PvP: Хост — Люди (восток), Гость — Кунги (северо-запад, вместо ИИ). Раздельные камеры, туман и миникарта.
    plus_raven: { a: 'kempston', b: 'sinclair1', alt: ['SPACE', 'M'], altLabel: 'меню / стройка / отмена', over: peek => peek(0x7A66) > 0 && peek(0x7A65) >= 70 },
    // Lode Runner 128K Plus вдвоём: первый — Kempston, второй — Sinclair 1. Общие жизни, ямы и золото.
    plus_lode: { a: 'kempston', b: 'sinclair1', over: peek => peek(0x9186) === 0 },
    barbarian: { a: 'sinclair1', b: 'sinclair2', rawKeys: true },
    xecutor: { a: 'sinclair1', b: 'sinclair2', rawKeys: true, over: peek => peek(0xD733) === 82 },
    ikari: { a: 'kempston', b: 'sinclair1', rawKeys: true, alt: ['Z', 'M'], over: peek => [74, 26, 10].includes(peek(0xE53E)) },
    targetrenegade: {
      a: 'kempston', b: 'sinclair2', rawKeys: true,
      // В 128K оба счётчика жизней лежат в странице 0, даже когда в $C000 подключена другая страница.
      over: peek => peek(0xF935, 0) === 0 && peek(0xF936, 0) === 0
    },
    // Batty: в снимке NETREADY оба игрока были на Cursor — ставим 1P на Kempston (0xB7EF=1), 2P на Interface II / Sinclair 1 (0xB7F7=3).
    batty: { a: 'kempston', b: 'sinclair1', patch: A => { A.poke(0xB7EF, 1); A.poke(0xB7F7, 3); A.poke(0x92BE, 124); A.poke(0x92C0, 156); } },
    basketmaster: { a: 'kempston', b: ['0', 'O', 'H', 'J', 'M'] },
    zybex: { a: 'sinclair1', b: ['I', 'M', 'J', 'K', 'O'] },
    doubledragon2: { a: 'kempston', b: 'sinclair1' },
    doubledragon: { a: 'kempston', b: 'sinclair1', alt: ['CAPS', 'CAPS'], altLabel: 'загрузить миссию' },
    goldenaxe: { a: 'kempston', b: 'sinclair2', alt: ['Z', 'M'], altLabel: 'магия' },
    silkworm: { a: 'kempston', b: 'sinclair2' },
    turtles: { a: ['A', 'Z', 'X', 'C', 'V'], b: 'sinclair1' },
    victoryroad: { a: 'kempston', b: 'sinclair1', alt: ['Z', 'M'] },
    xeno: { a: ['Q', 'A', 'O', 'P', 'M'], b: ['T', 'G', 'F', 'H', 'Y'] },
    zx10: { a: 'kempston', b: 'sinclair1' },
    zx38: { a: ['W', 'S', 'A', 'D', 'X'], b: ['I', 'K', 'J', 'L', 'M'] },
    zx40: { a: ['D', null, '1', '2', 'X'], b: ['ENTER', null, '9', '0', 'SPACE'] },
    // Combat School: в оригинале POWER падал на -2 каждый тик при +4 за смену направления (нужно >15 нажатий/с — невозможно на клавиатуре).
    // Смягчаем делитель спада (1→3) и прирост (+4→+8) симметрично для 1P (0x8C67/0x8C9B) и 2P (0x8CB4/0x8CE8).
    zx64: { a: 'kempston', b: 'sinclair2', patch: A => { A.poke(0x8C67, 3); A.poke(0x8C9B, 8); A.poke(0x8CB4, 3); A.poke(0x8CE8, 8); } },
    zx76: { a: ['O', 'P', 'A', 'Q', 'M'], b: ['F', 'H', 'G', 'T', 'Y'] },
    zx107: { a: 'kempston', b: ['7', '6', '5', '8', '0'] }
  };
  const devsOf = id => PROFILE[id] || gameById(id)?.controls || { a: 'kempston', b: 'sinclair1' };
  // В новых профилях игрок может нажимать только кнопки своего джойстика и своё дополнительное действие.
  function gameInput(inp, key, rawKeys, extraKeys) {
    if (!Array.isArray(inp) || (rawKeys && !key)) return inp;
    const out = rawKeys ? inp.slice() : [inp[0], 0, 0, 0, 0, 0, 0, 0, 0];
    if (!rawKeys && extraKeys) {
      for (const name of extraKeys) {
        const button = api().key(name);
        const row = ((button / 5) | 0) + 1, mask = 1 << (button % 5);
        out[row] |= inp[row] & mask;
      }
    }
    if (!key) return out;
    const sp = api().key('SPACE'), row = ((sp / 5) | 0) + 1, mask = 1 << (sp % 5);
    if (inp[row] & mask) {
      const button = api().key(key);
      out[row] &= ~mask;
      out[((button / 5) | 0) + 1] |= 1 << (button % 5);
    }
    return out;
  }
  let staged = false, gen = 0, rst = null, goBox = null, joinT = 0;
  const others = () => { try { return (lbc && lbc.isJoinedToRoom() ? lbc.myRoomActorCount() : 1) - 1; } catch (e) { return 0; } };

  // ---------- состояние ----------
  let lbc = null, host = false, code = '', st = 'pick', rooms = [];
  let nick = '', pick = null, pwd = '', myDev = 'kempston', myReady = false;
  let peer = { nick: '', dev: 'sinclair1', ready: false, here: false };
  let devA = 'kempston', devB = 'sinclair1', delay = 4, lobbyPing = null, askExit = false;
  let frame = 0, mine = [], theirs = [], started = false;
  let stalls = 0, ping = 0, pingAt = 0, desync = false, acc = 0, rxState = null;
  let box = null, log = null, pendingJoin = null, lastErr = '';
  let catalogScroll = 0, pendingCenterPick = false;
  let catalogLetter = 'ALL';
  let catalogQuery = '';
  const letters = ['ALL', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'Plus'];
  const catalog = [...NETGAMES].sort((a, b) => a.t.localeCompare(b.t, 'en', {numeric: true, sensitivity: 'base'}));
  const firstLetter = game => game.t.normalize('NFD')[0].toUpperCase();
  const normSearch = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function filteredGames() {
    const q = normSearch(catalogQuery.trim());
    if (!q) {
      if (catalogLetter === 'Plus') return PLUSNET;
      if (catalogLetter === 'ALL') return catalog;
      return catalog.filter(g => firstLetter(g) === catalogLetter);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const pool = catalogLetter === 'Plus' ? PLUSNET : [...catalog, ...PLUSNET];
    const hits = [];
    for (const g of pool) {
      const title = normSearch(g.t);
      const hay = title + ' ' + normSearch(g.id) + ' ' + normSearch(g.n);
      if (!tokens.every(t => hay.includes(t))) continue;
      let rank = 3;
      if (title.startsWith(q)) rank = 0;
      else if (title.split(/[\s\-:._/]+/).some(w => w.startsWith(q))) rank = 1;
      else if (title.includes(q)) rank = 2;
      hits.push({ g, rank });
    }
    hits.sort((a, b) => a.rank - b.rank || a.g.t.localeCompare(b.g.t, 'en', { numeric: true, sensitivity: 'base' }));
    return hits.map(x => x.g);
  }
  // Эти шесть раньше не были объявлены: весь скрипт идёт в строгом режиме ("use strict" из app.js),
  // поэтому begin() падал на первом же присваивании — окно оставалось сверху, игра по сети не шла.
  let nextIn = 0, syncing = false, waitSince = 0, peerHash = {}, stallWin = 0, tuneAt = 0;
  let syncSeq = 0, syncT = 0, syncTries = 0, syncLastSentGen = -1, syncLastSentFrame = -1, syncLastSentAt = 0, syncTargetDelay = 0, syncAcks = null;
  // для журнала: сколько кадров игры и сколько отрисовок окна за последние 10 с, и сколько уже ждём второго
  let perfAt = 0, perfN = 0, perfT = 0, perfLogAt = -1e9, stallStart = 0, stallLogged = false;
  // Пауза в сети: pauseAt — кадр, на котором обе машины встанут (свои нажатия дальше него не пишем,
  // поэтому второй тоже не может уйти дальше). pausedBy: 0 — хост, 1 — второй игрок. rstAsk — запрос рестарта.
  let pauseAt = -1, pausedBy = -1, rstAsk = null, pzBtn = null;
  // Частота процессора в сети: выбирает хост в комнате (множитель 1…2 = 3.5…7 МГц), у второго подтягивается сама.
  // шаг ×0.05, как у ползунка частоты внизу окна: ×1.00 … ×2.00 = 3.5 … 7 МГц
  const cpuOk = k => { k = +k; return k >= 1 && k <= 2 ? Math.round(k * 20) / 20 : 1; };
  const mhz = k => (3.5 * k).toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
  const cpuLabel = k => (k > 1 ? '×' + k.toFixed(2).replace(/0$/, '') + ' · ' : '') + mhz(k) + ' МГц';
  let cpuDrag = false, renderLater = false;           // пока хост тянет ползунок, окно комнаты не перерисовываем
  // ---------- игра на троих (пока Grand Prix Simulator 2: game.players === 3) ----------
  // Комната на троих соединяет всех через Epic Online Services (или через Photon / свой «По IP» в качестве запаса).
  // Прямой WebRTC здесь не открываем — он рассчитан на пару. Игра вдвоём идёт прежним путём.
  // Места: 0 — хост, 1 и 2 — гости по порядку входа. Стартовать можно вдвоём (третьей машиной едет компьютер) или втроём.
  const P3 = () => !!(pick && pick.players === 3);
  const ZERO = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let roster = [];           // хост: гости в комнате [{u, n, a}]; гость — то же, по сообщению хоста
  let hostA = 0, lobbyNp = 2;  // гость: номер хоста на сервере; сколько игроков сейчас в комнате
  let np = 2, mySlot = 0, slotU = [], slotA = [], devC = 'kempston';   // в игре: число игроков, моё место, кто на каком месте
  let tin = {};              // нажатия других мест: место → массив по кадрам
  let goneAt = {};           // место → кадр, с которого машина выпавшего стоит (нажатия нулевые)
  let rxMax = {};            // хост: до какого кадра дошли нажатия каждого места
  let rstVotes = null;       // хост: кто согласился начать заново (на троих)
  const G3 = () => P3() && started;                    // идёт игра в комнате на троих (2 или 3 игрока)
  const myActorNr = () => { try { return lbc.myActor().actorNr | 0; } catch (e) { return 0; } };
  const slotName = s => s === 0 ? 'Хост' : s === 1 ? 'Второй игрок' : 'Третий игрок';
  const rosterNp = () => Math.min(3, 1 + roster.length);
  let netCpuSel = cpuOk(lsGet('zx.netcpu', '1')), hostCpu = 1, startK = 1;
  const roomK = () => host ? netCpuSel : hostCpu;
  // Задержка ввода в сети: 0 — Авто (подбирается по пингу), 1..8 — вручную в кадрах (20..160 мс); выбирает хост.
  const delayOk = v => { v = Math.round(+v); return (isFinite(v) && v >= 0 && v <= 8) ? v : 0; };
  let netDelaySel = delayOk(lsGet('zx.netdelay', '0')), hostDelaySel = 0, startDelaySel = 0;
  const roomDelaySel = useStart => delayOk(useStart ? startDelaySel : (host ? netDelaySel : hostDelaySel));
  const delayLabel = v => v ? (v + ' кадр. · ' + (v * 20) + ' мс') : ('Авто' + (ping ? ' (' + autoDelay() + ' кадр.)' : ''));
  let startT = 0, starting = false, lastStallFrame = -1;
  // Темп Plus-игры в сети (−30…+30%): выбирает хост в комнате до старта, гость получает его в LOBBY и START (в игре менять нельзя).
  const plusTempoOk = v => { v = Math.round(+v); return isFinite(v) ? Math.max(-30, Math.min(30, v)) : 0; };
  const plusTempoSpeed = v => 1 + plusTempoOk(v) / 100;
  const plusTempoPct = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%';
  const plusTempoLabel = v => plusTempoPct(v) + ' · ×' + plusTempoSpeed(v).toFixed(2);
  let netPlusTempo = 0, hostPlusTempo = 0, startPlusTempo = 0;
  const roomPlusTempo = useStart => plusTempoOk(useStart ? startPlusTempo : (host ? netPlusTempo : hostPlusTempo));
  // Бесконечные жизни (читы): выбирает хост в комнате рядом с частотой ЦП, у второго подтягивается сама.
  const hasInf = g => !!(g && typeof NETCHEATS !== 'undefined' && NETCHEATS[g.id]);
  let netInfSel = false, hostInf = false, startInf = false;
  const roomInf = useStart => !!(hasInf(pick) && (useStart ? startInf : (host ? netInfSel : hostInf)));
  // Без музыки (для Lode Runner 128K Plus): выключает фоновую AY-музыку у обоих, оставляя все звуки игры.
  const hasNoMusic = g => !!(g && g.plus === 'lode');
  let netNoMusic = false, hostNoMusic = false, startNoMusic = false;
  const roomNoMusic = useStart => !!(hasNoMusic(pick) && (useStart ? startNoMusic : (host ? netNoMusic : hostNoMusic)));
  // Чат комнаты: у каждого свой цвет по месту — хост красный, второй зелёный, третий фиолетовый.
  const CHAT_COLORS = ['#ff5b5b', '#3fd97f', '#b47cff'];
  let chatLog = [], chatEl = null, chatList = null, chatInp = null, chatSide = null;
  // Системные сообщения (вошёл, вышел, пауза…) в чате — по галочке, у каждого игрока своя; по умолчанию скрыты.
  let chatSysOn = lsGet('zx.chatsys', '0') === '1';
  // Общий хаб-чат (EOS Lobby SLZX_GLOBAL_HUB_V1): видят все, кто онлайн, со статистикой игр по наведению.
  let hubOff = lsGet('zx.huboff', '0') === '1';
  let hubWs = null, hubHb = 0, hubJoined = false, hubMembers = [], hubLog = [], hubLastStatusKey = '';
  let hubEl = null, hubList = null, hubInp = null, hubSendBtn = null, hubClrBtn = null, hubOnlineTxt = null, hubPop = null, hubToggleBtn = null, hubVeilTxt = null;
  const NICK_COLOR_CNT = 10;
  let nickColor = (() => { const v = parseInt(lsGet('zx.nickcolor', '0'), 10); return (v >= 0 && v < NICK_COLOR_CNT) ? v : 0; })();
  let clrPop = null;
  const nickColorIdx = (puid, name, explicit) => {
    if (explicit !== undefined && explicit !== null && explicit >= 0 && explicit < NICK_COLOR_CNT) return explicit | 0;
    const s = String(puid || name || 'x');
    let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h % NICK_COLOR_CNT;
  };
  let hud = null, hudTxt = null, hudAt = 0, askBox = null, hudKind = null, hudPing = null, pings = [], pingShown = 0;
  let reconn = 0, reconnTry = 0, peerAway = 0, needAt = 0;   // переподключение, «второй выпал», запрос пропавших нажатий
  // mode: '' — всё хорошо; 'down' — связь потеряна, сами вернуться не смогли; 'redo' — перезаходим заново
  let mode = '', redoUntil = 0, redoT = 0, redoW = 0, peerBye = false, peerGoneAt = 0, dropBox = null, waitStart = false;
  // Свой userId на время работы программы: по нему новое соединение возвращается на своё место в комнате.
  const uid = 'zx-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  function makeNick() {
    try { const s = localStorage.getItem('zx.nick'); if (s) return s; } catch (e) { }
    return 'Игрок#' + String(Math.floor(1000 + Math.random() * 9000));
  }
  const saveNick = () => { try { localStorage.setItem('zx.nick', nick); } catch (e) { } };
  const hash4 = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return String(h % 100000); };

  function say(t) { if (log) log.textContent = t || ''; }
  let netAlertT = 0, netAlertFadeT = 0, netAlertSeq = 0, netAlertFading = false;
  function clearNetErrTimers() {
    clearTimeout(netAlertT); netAlertT = 0;
    clearTimeout(netAlertFadeT); netAlertFadeT = 0;
  }
  function scheduleNetErrAutoHide() {
    clearNetErrTimers();
    if (!netAlert || st !== 'pick') return;
    const seq = netAlertSeq;
    netAlertFading = false;
    netAlertT = setTimeout(() => {
      if (seq !== netAlertSeq || !netAlert) return;
      netAlertFading = true;
      const b = $('#netErrBanner');
      if (b) b.classList.add('fade');
      netAlertFadeT = setTimeout(() => {
        if (seq !== netAlertSeq) return;
        clearNetErr();
      }, 480);
    }, 1000);
  }
  function showNetErr(msg) {
    clearNetErrTimers();
    netAlertSeq++;
    netAlertFading = false;
    netAlert = String(msg || '').trim();
    if (st === 'pwd') { netAlert = ''; return; }
    const b = $('#netErrBanner'), tx = $('#netErrText');
    if (b && tx) { b.classList.remove('fade'); tx.textContent = netAlert; b.classList.toggle('show', !!netAlert); }
    else if (box && isOpen() && (st === 'pick' || st === 'lobby' || st === 'ask')) render();
    if (log && netAlert) log.textContent = '';
    if (netAlert && st === 'pick') scheduleNetErrAutoHide();
  }
  function clearNetErr() {
    clearNetErrTimers();
    netAlertSeq++;
    netAlertFading = false;
    netAlert = '';
    const b = $('#netErrBanner'), tx = $('#netErrText');
    if (b) b.classList.remove('show', 'fade');
    if (tx) tx.textContent = '';
  }
  function flushClosingLinks() {
    for (const l of closingLinks.splice(0)) { try { l.close(true); } catch (e) { } }
  }
  function transportLabel(m, viaEos) {
    const k = m || netMode;
    if (k === 'ip') return 'По IP';
    if (k === 'epic') return 'Epic';
    if (k === 'photon') return 'Photon';
    if (k === 'rtc') return (viaEos !== undefined ? viaEos : useEosClient()) ? 'WebRTC (через Epic)' : 'WebRTC (через Photon)';
    return 'Photon';
  }
  // Соединение действительно установлено: есть обмен LOBBY и прошёл хотя бы один PING/PONG (для WebRTC — по прямому каналу)
  function connReady() {
    if (st !== 'lobby' && st !== 'ready') return false;
    if (P3()) return roster.length > 0 && peer.here && ping > 0;
    if (!peer.here) return false;
    if (netMode === 'rtc') {
      if (rtcFallbackEos) return ping > 0;
      return p2p && direct() && ping > 0;
    }
    return ping > 0;
  }
  // журнал сети для разбора проблем: ZXNet.log() в консоли (последние 200 строк)
  const jl = [];
  const J = (...a) => { jl.push((performance.now() / 1000).toFixed(2) + ' ' + a.join(' ')); if (jl.length > 200) jl.shift(); };
  // Сетевые беды — в журнал сбоев (crash.log рядом с программой); с хвостом журнала связи, если просят.
  const NLOG = (msg, tail) => {
    try { if (window.ZXLog) ZXLog('Сеть', msg + ' [' + netMode + (host ? ', хост' : ', гость') + (pick ? ', ' + pick.id : '') + ', пинг ' + ping + ', задержка ' + delay + ']' + (tail ? '\n  ' + jl.slice(-30).join('\n  ') : '')); } catch (e) { }
  };

  // ---------- связь ----------
  // адрес своего сервера в режиме «По IP»: хост — к себе, гость — к введённому адресу
  function ipUrl() {
    if (ipRole === 'host') return 'ws://127.0.0.1:' + ((ipInfo && ipInfo.port) || IP_PORT);
    if (ipRole === 'guest' && ipAddr) {
      let a = ipAddr.trim().replace(/^(wss?|https?):\/\//i, '').replace(/\/.*$/, '');
      if (/^\[.*\]:\d+$/.test(a) || /^[^:]+:\d+$/.test(a)) return 'ws://' + a;     // порт указан
      if (a.includes(':') && !a.startsWith('[')) a = '[' + a + ']';                 // IPv6 без порта
      return 'ws://' + a + ':' + IP_PORT;
    }
    return '';
  }
  const ST = () => (lbc instanceof ZXWsClient || (!lbc && (netMode === 'ip' || useEosClient()))) ? ZXWsClient.State
    : window.Photon ? window.Photon.LoadBalancing.LoadBalancingClient.State : ZXWsClient.State;
  function photonLoad() {
    const src = (netMode === 'photon' || (netMode === 'rtc' && !useEosClient())) ? rooms : (peekKind === 'photon' ? peekRooms : []);
    let used = 0;
    for (const r of (src || [])) {
      const m = r.getCustomProperty ? (r.getCustomProperty('m') || '') : '';
      const pc = r.playerCount | 0;
      if (m === 'rtc') used += pc;
      else {
        const g = r.getCustomProperty && gameById(r.getCustomProperty('g'));
        used += Math.max(pc, g && g.players === 3 ? 3 : 2);
      }
    }
    return { used, max: PHOTON_MAX, full: used >= PHOTON_MAX };
  }
  function eosEnsure() {
    if (eosPort > 0) return Promise.resolve(eosPort);
    const f = pyNet();
    if (!f) { eosErr = 'Epic работает только в окне программы (SpectraLumenZX.exe или ZX.cmd).'; return Promise.resolve(0); }
    if (eosProm) return eosProm;
    eosErr = '';
    eosProm = Promise.resolve().then(() => f({ w: 'eos_start' })).then(r => {
      eosProm = null;
      if (r && r.ok !== false && r.port) { eosPort = r.port | 0; eosFailed = false; eosInfo = { puid: r.puid || '', nat: r.nat | 0, conn: r.connType || '' }; eosErr = ''; return eosPort; }
      eosErr = (r && (r.err || r.text)) || 'Не удалось запустить Epic Online Services.';
      return 0;
    }, e => { eosProm = null; eosErr = String(e && e.message || e); return 0; });
    return eosProm;
  }
  let connectThen = null, connectQuiet = false;
  const lbcReady = () => !!(lbc && lbc.isConnectedToMaster && lbc.isConnectedToMaster() && (!lbc.isJoinedToRoom || !lbc.isJoinedToRoom()));
  function connect(then, quiet) {
    connectThen = then; connectQuiet = !!quiet;
    const mySeq = connSeq;
    if (netMode === 'ip') {
      const url = ipUrl();
      if (!url) { say('Выберите: «Я хост» или «Ввести IP-адрес».'); return; }
      if (lbcReady()) { then(); return; }
      if (lbc) dropClient(true);
      if (!quiet) say(ipRole === 'host' ? 'Подключаюсь к своему серверу…' : 'Соединяюсь с ' + url.slice(5) + '…');
      lbc = new ZXWsClient(url);
    } else if (useEosClient()) {
      if (lbcReady()) { then(); return; }
      if (lbc) dropClient(true);
      if (!eosPort) {
        if (!quiet) say(netMode === 'rtc' && !P3() ? 'Знакомлю WebRTC через Epic…' : 'Подключаюсь к Epic Online Services…');
        const myWaitSeq = ++eosWaitSeq;
        eosEnsure().then(p => {
          if (mySeq !== connSeq || myWaitSeq !== eosWaitSeq || !useEosClient()) return;
          if (p) connect(connectThen, connectQuiet);
          else if (netMode === 'rtc' && rtcSig === 'eos' && !p2p && !started && window.Photon) {
            eosFailed = true; rtcSig = 'photon';
            J('Epic не запустился (' + eosErr + ') — возврат на Photon');
            connect(connectThen, connectQuiet);
          } else {
            if (!connectQuiet) showNetErr('Ошибка Epic: ' + (eosErr || 'не удалось подключиться к Epic Online Services.'));
            updRooms();
          }
        });
        return;
      }
      if (!quiet) say(netMode === 'rtc' && !P3() ? 'Знакомлю WebRTC через Epic…' : 'Подключаюсь к Epic Online Services…');
      lbc = new ZXWsClient('ws://127.0.0.1:' + eosPort);
    } else {
      const P = window.Photon;
      if (!P) { say('Сетевой модуль не загрузился.'); return; }
      if (lbcReady()) { then(); return; }
      if (lbc) dropClient(true);
      if (!quiet) say(netMode === 'rtc' ? 'Соединяюсь с Photon (знакомство WebRTC)…' : 'Соединяюсь с сервером Photon…');
      lbc = new P.LoadBalancing.LoadBalancingClient(P.ConnectionProtocol.Wss, APP_ID, '1.0');
    }
    const cur = lbc;
    if (cur instanceof ZXWsClient && useEosClient()) {
      cur.onEosInfo = info => { if (lbc !== cur) return; eosInfo = info; updPath(); if (started) updHud(false, true); else hudIdle(); };
      cur.onP2pErr = m => { if (lbc !== cur) return; onEosP2pErr(m); };
    }
    try { cur.setUserId(uid); } catch (e) { }
    cur.__born = performance.now();
    const isEosConn = useEosClient();
    let phTo = 0;
    const clearPhTo = () => { if (phTo) { clearTimeout(phTo); phTo = 0; } };
    const fallbackRtc = why => {
      clearPhTo();
      if (lbc !== cur || netMode !== 'rtc' || p2p || started || P3() || (st !== 'wait' && st !== 'pick')) return false;
      // Второй контур для WebRTC: если Photon недоступен, завис или переполнен — знакомимся через Epic
      if (!isEosConn && rtcSig === 'auto' && !eosFailed && pyNet()) {
        photonFailed = true; rtcSig = 'eos';
        J('Photon недоступен (' + why + ') — запасное знакомство WebRTC через Epic');
        if (!connectQuiet) say('Photon недоступен — знакомлю WebRTC через Epic…');
        dropClient(true);
        if (st === 'wait') render();
        connect(connectThen, connectQuiet);
        return true;
      }
      return false;
    };
    if (!isEosConn && netMode === 'rtc' && rtcSig === 'auto' && !eosFailed && pyNet() && !p2p && !started) {
      phTo = setTimeout(() => { if (lbc === cur && !done) fallbackRtc('timeout'); }, 6000);
    }
    cur.onOperationResponse = (err, msg, op) => {
      if (lbc !== cur) return;
      if (err && mode === 'redo' && (op === OP_JOIN || op === OP_CREATE)) redoFail(err, msg);
      else if (err && op === OP_CREATE && st === 'wait' && host) {
        if (fallbackRtc('create ' + err)) return;
        const reason = (err === 32757 || err === 32762)
          ? 'Сервер Photon переполнен (достигнут лимит игроков). Выберите Epic или По IP.'
          : 'Не удалось создать комнату: ' + (msg || ('код ' + err));
        leave(false); toPick(reason);
      } else if (err && op === OP_JOIN && st === 'wait' && !host) {
        if (err === 32746 && msg) { leave(false); toPick(msg); }
        else if (err === 32765) { leave(false); toPick('Не удалось войти: в комнате уже нет свободных мест.'); }
        else if (err === 32757 || err === 32762) { leave(false); toPick('Сервер Photon переполнен (достигнут лимит игроков). Попробуйте Epic.'); }
        else notFound(msg || '');
      }
    };
    const S = ST();
    let done = false, eosFailCounted = false;
    const noteEosWsFail = () => {
      if (!isEosConn || done || eosFailCounted) return;
      eosFailCounted = true;
      if (++eosWsFails >= 2) { eosPort = 0; eosWsFails = 0; }
    };
    cur.onError = (c, m) => {
      if (lbc !== cur) return;
      noteEosWsFail();
      lastErr = (m || '') + ' [' + c + ']';
      if (fallbackRtc('err ' + c)) return;
      if (st === 'pick') { updRooms(); return; }
      const reason = (c === 32757 || c === 32762)
        ? 'Сервер Photon переполнен (достигнут лимит игроков). Выберите Epic или По IP.'
        : 'Ошибка связи (' + transportLabel() + '): ' + (m || ('код ' + c));
      if (st === 'wait') { leave(false); toPick(reason); }
      else showNetErr(reason);
    };
    cur.onStateChange = s => {
      if (lbc !== cur) return;
      J(isEosConn ? 'eos' : 'photon', s, 'st=' + st, 'started=' + started);
      setTimeout(netStatus, 0);
      if ((s === S.JoinedLobby || s === S.ConnectedToMaster) && !done) { done = true; clearPhTo(); if (isEosConn) eosWsFails = 0; else photonFailed = false; then(); }
      if (s === S.Error) {
        noteEosWsFail();
        if (fallbackRtc('error')) return;
        if (st !== 'pick') {
          const reason = netMode === 'ip'
            ? 'Не получилось соединиться с сервером хоста (проверьте IP-адрес, порт и брандмауэр).'
            : useEosClient()
            ? 'Не получилось соединиться с Epic Online Services (проверьте интернет или VPN).'
            : 'Не получилось соединиться с сервером Photon (проверьте интернет или VPN).';
          if (st === 'wait') { leave(false); toPick(reason); }
          else showNetErr(reason);
        }
      }
      // Во время игры связь пропала — не сдаёмся: переподключаемся и возвращаемся в ту же комнату.
      if (mode === 'redo') return;                        // перезаход ведёт свой обработчик
      // Во время игры связь пропала — не сдаёмся. Прямой канал жив — то же и между играми (экран «НАЧАТЬ», лобби).
      if ((s === S.Disconnected || s === S.Error) && (started || keepDirect())) { if (mode !== 'down') startReconn(); return; }
      if (s === S.Joined && reconn) { reconnOk(); return; }
      if (s === S.Disconnected && st !== 'pick') lost(lastErr ? ' (' + lastErr + ')' : '');
    };
    cur.onRoomListUpdate = () => { if (lbc !== cur) return; rooms = cur.availableRooms ? cur.availableRooms() : []; if (st === 'pick') updRooms(); };
    cur.onRoomList = cur.onRoomListUpdate;
    cur.onJoinRoom = () => {
      if (lbc !== cur) return;
      if (mode === 'redo') { redoJoined(); return; }
      if (started) { if (reconn) reconnOk(); return; }   // вернулись в ту же комнату посреди игры
      st = 'lobby'; myReady = false; roomAt = performance.now(); rtcFallbackEos = false;
      peerJoinAt = host ? 0 : performance.now(); peerEverReady = false; eosP2pErr = ''; connTimeoutShown = false;
      ping = 0; pings = [];
      chatReset(); chatSys(host ? 'Комната ' + code + ' создана — ждём второго игрока' : 'Вы вошли в комнату ' + code);
      netInfSel = false; hostInf = false; startInf = false;
      hostNoMusic = false; startNoMusic = false;
      netNoMusic = !!(host && hasNoMusic(pick) && lsGet('zx.plusNoMusic.' + pick.plus, '0') === '1');
      if (!host) { hostCpu = 1; hostPlusTempo = 0; hostDelaySel = 0; }
      else if (pick && pick.plus) netPlusTempo = plusTempoOk(lsGet('zx.plusTempo.' + pick.plus, '0'));
      startDelaySel = 0;
      if (!host) myDev = DEVS[0];        // уточним, когда узнаем выбор хозяина
      peer = { nick: '', dev: 'sinclair1', ready: false, here: false };
      if (!host) { const r = cur.myRoom(); const g = r.getCustomProperty('g'); if (g) pick = gameById(g); }
      stage(); sendLobby(); say(''); render(); lobbyPingLoop();
    };
    cur.onActorJoin = a => { if (lbc !== cur) return; if (a && cur.myActor && a.actorNr === cur.myActor().actorNr) return;
      if (!started && !peerJoinAt) { peerJoinAt = performance.now(); connTimeoutShown = false; eosP2pErr = ''; }
      if (P3()) { if (host) sendLobby(); if (!started) render(); return; }   // на троих: новичка опишет его LOBBY
      if (started) {                                   // второй вернулся после обрыва
        peerAway = 0; peerGoneAt = 0; needAt = 0; peerOff = false; showDrop();
        if (waitStart && host) { sendStart(); return; }
        send(EV.NEED, { f: frame }); return;
      }
      sendLobby(); render(); if (host && netMode === 'rtc' && !p2p) rtcTick(); };
    // второй выпал (связь), но сервер держит его место TTL мс: в игре ждём, в лобби считаем, что ушёл
    cur.onActorSuspend = a => { if (lbc !== cur) return; if (a && cur.myActor && a.actorNr === cur.myActor().actorNr) return;
      J('actorSuspend', 'started=' + started);
      if (P3()) { actorGone3(a); return; }
      if (rtcBusy()) return;                 // прямой канал есть или открывается — Photon нам больше не указ
      if (started || keepDirect()) { peerAway = performance.now(); return; }
      if (!host) { hostGone(); return; }
      peerLeft(); };
    cur.onActorLeave = a => { if (lbc !== cur) return; if (a && cur.myActor && a.actorNr === cur.myActor().actorNr) return;
      if (P3()) { J('actorLeave3'); actorGone3(a); return; }
      J('actorLeave', 'started=' + started, 'direct=' + direct(), 'bye=' + peerBye, 'away=' + !!peerAway);
      if (!peerBye && rtcBusy()) return;     // второй отключился от Photon, потому что канал открылся (или вот-вот)
      // сервер потерял второго, но прямой канал жив — играем дальше; порвётся и он — тогда считаем, что второй ушёл
      if (!peerBye && keepDirect()) { peerOff = true; peerAway = 0; return; }
      if (!host) { hostGone(); return; }                  // хост ушёл — гость возвращается к списку комнат
      if (!started) { peerLeft(); return; }
      // ушёл сам — конец игры; пропал по связи (сервер не дождался) — ждём, вдруг перезайдёт
      if (started && (peerBye || !peerAway)) { gone('Сетевая игра прервана: второй игрок вышел'); return; }
      peerAway = 0; peerGoneAt = performance.now(); showDrop(); };
    cur.onEvent = (c, d) => { if (lbc !== cur) return; onEvent(c, d); };
    cur.connectToRegionMaster(REGION);
  }
  const photonSend = (ev, data) => { try { if (lbc instanceof ZXWsClient) lbc.raiseEvent(ev, data, FAST.has(ev)); else lbc.raiseEvent(ev, data); } catch (e) { } };
  // Есть прямой канал — сообщение идёт по нему; нет (или порвался) — через сервер, игра не прерывается.
  // связь с сервером пропала вне игры — сессия закончена
  function lost(why) {
    J('lost', why); NLOG('связь разорвана' + why, true);
    const was = started || staged;
    leave(false);
    if (was) api().home('');
    toPick('Сетевая игра прервана: связь разорвана' + why + '. Попробуйте создать комнату заново.');
  }
  // сервер пропал, а прямой канал жив — в комнате остаёмся (в игре, на экране «НАЧАТЬ» и в лобби)
  const keepDirect = () => direct() && (started || st === 'ready' || st === 'lobby');
  const send = (ev, data) => {
    if (link && link.st === 'open' && link.send(ev, data, FAST.has(ev))) { if (ev === EV.BYE && !p2p) photonSend(ev, data); return; }
    if (!p2p) photonSend(ev, data);          // после отключения от Photon другого пути нет
  };
  const rtcBusy = () => netMode === 'rtc' && !!link && (link.st === 'open' || link.st === 'connecting');
  const direct = () => !!(link && link.ok);
  const sendLobby = () => send(EV.LOBBY, host
    ? { n: nick, d: myDev, r: myReady, k: netCpuSel, dl: netDelaySel, pt: pick && pick.plus ? netPlusTempo : undefined, inf: hasInf(pick) ? (netInfSel ? 1 : 0) : undefined, nm: hasNoMusic(pick) ? (netNoMusic ? 1 : 0) : undefined, ...(P3() ? { a: myActorNr(), ro: roster.map(x => ({ u: x.u, n: x.n })), np: rosterNp(), pl: started ? slotU : undefined } : {}) }
    : { n: nick, d: myDev, r: myReady, u: uid, a: myActorNr() });
  // чем хуже связь, тем больше кадров задержки: один кадр Спектрума — 20 мс (1 кадр = 20 мс при пинге ≤ 23 мс)
  const autoDelay = () => {
    const pm = pingMed() || ping;
    if (!pm) return 2;
    return Math.max(1, Math.min(8, Math.floor((pm / 2 + 8) / 20) + 1));
  };
  function pingNow() { pingAt = performance.now(); send(EV.PING, { t: pingAt }); }
  function onEosP2pErr(m) {
    const why = (m && m.msg) || 'ошибка Epic P2P';
    eosP2pErr = why;
    J('eos p2p_err:', why); NLOG('EOS P2P ошибка: ' + why, true);
    if (started || st !== 'lobby' || connReady()) return;
    if (!host) {
      connFailGuest('канал Epic P2P не установился: ' + why);
    } else {
      connFailHost('Игрок пытался подключиться, но Epic P2P не установился: ' + why + '. Попробуйте Photon или проверьте VPN.');
    }
  }
  function connFailHost(msg) {
    J('connFailHost:', msg); NLOG(msg, true);
    connTimeoutShown = true;
    chatSys(msg);
    showNetErr(msg);
    api().toast(msg, true);
  }
  function connFailGuest(why) {
    J('connFailGuest:', why); NLOG('гость не подключился: ' + why, true);
    try { if (!p2p && lbc && lbc.isJoinedToRoom && lbc.isJoinedToRoom()) photonSend(EV.NOP2P, { w: why }); } catch (e) { }
    const was = started || staged;
    leave(false);
    if (was) api().home('');
    const msg = 'Не удалось соединиться с хостом (' + transportLabel() + '): ' + why + '. Попробуйте другой способ связи (например, Photon).';
    toPick(msg);
  }
  function lobbyPingLoop() {
    clearInterval(lobbyPing);
    let tickN = 0;
    lobbyPing = setInterval(() => {
      if (st !== 'lobby' && st !== 'ready') return;
      tickN++;
      const now = performance.now();
      const ready = connReady();
      // Пока соединение не установлено — проверяем таймаут (для Epic/Photon/IP; WebRTC ведёт rtcTick)
      if (!ready && st === 'lobby' && (netMode !== 'rtc' || P3() || rtcFallbackEos)) {
        const there = peer.here || others() > 0;
        if (there || !host) {
          if (!peerJoinAt) peerJoinAt = now;
          const lim = (useEosClient() || rtcFallbackEos) ? 22000 : 12000;
          if (!connTimeoutShown && now - peerJoinAt > lim) {
            const why = eosP2pErr || (useEosClient() || rtcFallbackEos
              ? 'канал Epic P2P/ретранслятор не установился за ' + Math.round(lim / 1000) + ' с (проверьте VPN, интернет или брандмауэр)'
              : 'нет ответа от второго игрока за ' + Math.round(lim / 1000) + ' с (проверьте интернет или VPN)');
            if (!host) { connFailGuest(why); return; }
            connFailHost('Игрок вошёл в комнату, но соединение не установилось: ' + why + '. Попробуйте другой способ связи.');
          }
        }
      }
      if (!peer.here) {
        // Повторяем LOBBY каждую секунду, пока P2P-туннель прогревается
        if (st === 'lobby' && tickN % 2 === 0 && ((!host && lbc && lbc.isJoinedToRoom && lbc.isJoinedToRoom()) || (host && others() > 0) || p2p)) {
          sendLobby();
        }
        return;
      }
      // До первого замера пинга шлём PING каждые 500 мс (быстрая активация кнопки «Начать игру»), затем раз в 1,5 с
      if (!ping || tickN % 3 === 0) {
        if (netMode !== 'rtc' || p2p || rtcFallbackEos || P3()) pingNow();
      }
      if (ping > 0) {
        const d = roomDelaySel(false) || autoDelay(); if (d !== delay) { delay = d; }
        if (st === 'ready') hudIdle();
        else if (tickN % 3 === 0) render();
      }
    }, 500);
  }

  // ---------- комната ----------
  function roomTransport(r, src, g) {
    const rm = (r && r.getCustomProperty && r.getCustomProperty('m')) || '';
    const isRtcOnEos = src === 'epic' && (rm === 'rtc' || /^R\d+/.test(String((r && r.name) || '')));
    const mode = isRtcOnEos ? 'rtc'
      : src === 'epic' ? 'epic'
      : src === 'ip' ? 'ip'
      : (rm === 'photon' || (g && g.players === 3) ? 'photon' : 'rtc');
    return { mode, viaEos: isRtcOnEos };
  }
  function switchTransportForRoom(effMode, viaEos) {
    const wantSig = effMode === 'rtc' ? (viaEos ? 'eos' : 'photon') : 'auto';
    const wasEos = useEosClient();
    const wasIp = netMode === 'ip';
    const wantEos = effMode === 'epic' || (effMode === 'rtc' && wantSig === 'eos');
    const wantIp = effMode === 'ip';
    const modeChanged = effMode !== netMode;
    const transportChanged = wasEos !== wantEos || wasIp !== wantIp;
    peekDrop();
    rtcClose(false); flushClosingLinks(); rtcFallbackEos = false; eosP2pErr = '';
    if (modeChanged || rtcSig !== wantSig || transportChanged) {
      if (wasIp && ipRole === 'host' && !wantIp) ipStopHost(true);
      if (wasEos && !wantEos && pyNet()) { try { pyNet()({ w: 'eos_stop' }); } catch (e) { } }
      if (transportChanged || !lbcReady()) {
        dropClient(); rooms = [];
      }
      lastErr = ''; eosErr = '';
      if (modeChanged) { netMode = effMode; lsSet('zx.netmode', effMode); ipRole = ''; }
      rtcSig = wantSig;
      modeBtnUpd();
      if (modeChanged) api().toast('Способ связи: ' + MODES.find(x => x.k === effMode).t);
    }
    return { modeChanged, transportChanged };
  }
  function createRoom(withPwd) {
    if (!pick || pick.wip) return;
    clearNetErr(); flushClosingLinks(); connSeq++;
    if (netMode === 'rtc' && rtcSig !== 'auto' && !(rtcSig === 'eos' && photonFailed)) {
      const wasEos = useEosClient();
      rtcSig = 'auto';
      if (wasEos !== useEosClient()) {
        if (wasEos && pyNet()) { try { pyNet()({ w: 'eos_stop' }); } catch (e) { } }
        dropClient(); rooms = [];
      }
    }
    if (netMode === 'photon') {
      const pl = photonLoad(), need = P3() ? 3 : 2;
      if (pl.used + need > pl.max) {
        toPick('Сервер Photon заполнен (' + pl.used + '/' + pl.max + ' MAX) — 2 слота в резерве для WebRTC. Выберите WebRTC или Epic.');
        modeBtnUpd(); return;
      }
    }
    peekDrop();
    pwd = withPwd ? ($('#netPwd').value || '').trim() : '';
    host = true;
    const digits = String(Math.floor(1000 + Math.random() * 9000));
    code = (netMode === 'rtc' && !P3() && useEosClient() ? 'R' : '') + digits;
    st = 'wait'; render();
    connect(() => {
      if (netMode === 'rtc' && !P3() && useEosClient()) { if (!code.startsWith('R')) code = 'R' + code; }
      else if (code.startsWith('R')) code = code.slice(1);
      lbc.myActor().setName(nick);
      const roomMode = P3() && !useEosClient() && netMode === 'rtc' ? 'photon' : netMode;
      lbc.createRoom(code, {
        maxPlayers: P3() ? 3 : 2, isVisible: true, playerTTL: TTL, emptyRoomTTL: 0,
        customGameProperties: { g: pick.id, n: nick, p: pwd ? hash4(pwd) : '', v: roomVersion(pick), m: roomMode },
        propsListedInLobby: ['g', 'n', 'p', 'v', 'm']
      });
    });
  }
  function joinRoom(name, prot, targetMode, viaEos) {
    clearNetErr();
    const effMode = (targetMode && MODES.some(x => x.k === targetMode && !x.off)) ? targetMode : netMode;
    // Сразу выстраиваем нужный транспорт по тегу комнаты (Photon, Epic или WebRTC) — ещё до ввода пароля
    peekDrop();
    const sw = switchTransportForRoom(effMode, viaEos);
    if (prot) {
      pendingJoin = { name: name, p: prot, m: effMode, ve: !!viaEos };
      st = 'ask'; render();
      // Пока игрок вводит пароль, заранее подключаемся к нужному транспорту
      if (!lbcReady()) connect(() => { }, true);
      return;
    }
    connSeq++;
    host = false; code = name; st = 'wait'; render();
    clearTimeout(joinT);
    joinT = setTimeout(() => {
      if (!host && st === 'wait') {
        const why = eosErr || lastErr || (useEosClient()
          ? 'сервер Epic не ответил за 18 с (проверьте интернет или VPN)'
          : 'сервер не ответил или комната уже закрыта');
        leave(false); toPick('Не удалось войти в комнату (' + transportLabel() + '): ' + why);
      }
    }, (useEosClient() || sw.modeChanged || sw.transportChanged) ? 18000 : 10000);
    connect(() => { lbc.myActor().setName(nick); lbc.joinRoom(name); });
  }
  function joinWithPwd() {
    const v = ($('#netAsk').value || '').trim();
    if (hash4(v) !== pendingJoin.p) { showNetErr('Пароль не подошёл.'); return; }
    const n = pendingJoin.name, tm = pendingJoin.m || '', ve = pendingJoin.ve; pendingJoin = null; joinRoom(n, null, tm, ve);
  }
  function cleanLeaveAndDisconnect(c) {
    if (!c) return;
    try {
      if (c.isJoinedToRoom && c.isJoinedToRoom()) {
        if (c instanceof ZXWsClient) c.leaveRoom();
        else if (c.gamePeer && c.gamePeer.isConnected && c.gamePeer.isConnected()) c.gamePeer.sendOperation(254, []);
      }
    } catch (e) { }
    try { c.disconnect(); } catch (e) { }
  }
  function leave(tell) {
    J('leave', tell ? 'bye' : '', st);
    connSeq++; connectThen = null;
    const wasEos = useEosClient() || p2pViaEos;
    if (tell && (lbc || p2p)) { try { send(EV.BYE, { u: uid, h: host ? 1 : 0 }); } catch (e) { } }
    const onlyStaged = staged && !started; clearTimeout(joinT);
    stopGame(); unstage();
    if (onlyStaged) api().home('');
    reconn = 0; clearTimeout(reconnTry); peerAway = 0; peerGoneAt = 0; mode = ''; clearTimeout(redoT); clearTimeout(redoW); waitStart = false; showDrop();
    if (p2pDropT) {
      clearTimeout(p2pDropT); p2pDropT = 0;
      const pc = p2pDropC; p2pDropC = null;
      cleanLeaveAndDisconnect(pc);
    }
    if (lbc) {
      const c = lbc; lbc = null;
      c.onStateChange = () => { }; c.onActorLeave = () => { }; c.onActorSuspend = () => { }; c.onActorJoin = () => { };
      c.onEvent = () => { }; c.onJoinRoom = () => { }; c.onOperationResponse = () => { }; c.onError = () => { };
      c.onRoomListUpdate = () => { }; c.onRoomList = () => { }; c.onEosInfo = () => { }; c.onP2pErr = () => { };
      cleanLeaveAndDisconnect(c);                                        // насовсем, а не «выпал»
    }
    // Гарантированно сбрасываем EOS-лобби и все P2P-сокеты, даже если WS уже был закрыт после goP2P()
    if (wasEos && eosPort > 0 && pyNet()) { try { pyNet()({ w: 'eos_stop' }); } catch (e) { } }
    clearInterval(lobbyPing); lobbyPing = null; askExit = false;
    clearTimeout(rtcGiveUpT); rtcGiveUpT = 0;
    rtcClose(tell); early = []; peerOff = false; roomAt = 0; rtcFallbackEos = false;
    if (eosInfo) eosInfo.conn = '';
    eosP2pErr = ''; peerJoinAt = 0; peerEverReady = false; connTimeoutShown = false;
    if (netMode === 'rtc') { rtcSig = 'auto'; photonFailed = false; }
    st = 'pick'; host = false; myReady = false; hostCpu = 1; startK = 1; hostPlusTempo = 0; startPlusTempo = 0;
    cpuDrag = false; renderLater = false;
    hostDelaySel = 0; startDelaySel = 0; clearTimeout(startT); startT = 0; starting = false; lastStallFrame = -1;
    netInfSel = false; hostInf = false; startInf = false;
    netNoMusic = false; hostNoMusic = false; startNoMusic = false;
    roster = []; hostA = 0; lobbyNp = 2; np = 2; mySlot = 0; slotU = []; slotA = []; tin = {}; goneAt = {}; rxMax = {}; rstVotes = null;
    peer = { nick: '', dev: 'sinclair1', ready: false, here: false };
    ping = 0; pings = [];
    api().netCpu(0);                                   // своя частота процессора снова своя
    hideAsk(); render(); netStatus(); updHeadPing();
    if (isOpen()) setTimeout(() => { if (st === 'pick' && isOpen()) refreshRooms(); }, 220);
  }
  // ---------- переподключение посреди игры ----------
  // Сервер держит наше место TTL мс. Пробуем вернуться каждые 2,5 с, пока не выйдет RECONN_MS.
  // Нажатия, пропавшие за это время, второй пришлёт заново по запросу NEED.
  let inReconnStep = false;
  function startReconn() {
    if (!lbc || inReconnStep) return;
    if (!reconn) { reconn = performance.now(); NLOG('связь с сервером пропала, переподключаюсь' + (lastErr ? ' (' + lastErr + ')' : '')); updHud(true, true); netStatus(); setTimeout(showDrop, 1500); }
    clearTimeout(reconnTry);
    reconnTry = setTimeout(reconnStep, 600);
  }
  function reconnStep() {
    if (!reconn || !lbc) return;
    if (performance.now() - reconn > RECONN_MS && !direct()) {
      if (!started) { reconn = 0; lost(lastErr ? ' (' + lastErr + ')' : ''); return; }
      reconn = 0; mode = 'down'; showDrop(); netStatus(); return;
    }
    inReconnStep = true;
    try {
      const S = ST(), s = lbc.state();
      if (s === S.Joined) { reconnOk(); return; }
      if (s === S.Disconnected || s === S.Error) {
        // место в комнате держат TTL; прошло больше (игра шла напрямую) — входим как новый
        if (performance.now() - reconn > TTL - 2000 && direct()) {
          dropClient(); reconn = performance.now() - RECONN_MS;
          connect(() => { try { lbc.myActor().setName(nick); lbc.joinRoom(code); } catch (e) { } }, true);
          clearTimeout(reconnTry);
          reconnTry = setTimeout(reconnStep, 5000); return;
        }
        lbc.reconnectAndRejoin();
      }
      else if (performance.now() - (lbc.__try || 0) > 6000) { lbc.__try = performance.now(); try { lbc.disconnect(); } catch (e) { } }
    } catch (e) { } finally { inReconnStep = false; }
    if (!reconn || !lbc) return;
    clearTimeout(reconnTry);
    reconnTry = setTimeout(reconnStep, 2500);
  }
  function reconnOk() {
    reconn = 0; clearTimeout(reconnTry); lastErr = '';
    if (syncing) {
      if (host) sendState();
      else { rxState = null; send(EV.STATE, { ask: 1, n: gen }); armSyncTimeout(); }
    } else {
      // заново отправляем свои нажатия и просим пропавшие у второго
      const batch = []; for (let f = Math.max(0, frame - 3); f < nextIn; f++) if (mine[f]) batch.push([f, mine[f]]);
      if (batch.length) sendIn(batch);
      if (G3()) {
        for (let s = 0; s < np; s++) if (s !== mySlot && (goneAt[s] === undefined || frame < goneAt[s])) send(EV.NEED, { f: frame, s });
      } else send(EV.NEED, { f: frame });
      needAt = performance.now();
    }
    showDrop(); netStatus(); api().toast('Связь восстановлена');
  }

  // ---------- полный перезаход: закрыть соединение, войти в ту же комнату, начать игру заново ----------
  function dropClient(keepSeq) {
    if (!keepSeq) { connSeq++; connectThen = null; }
    clearTimeout(reconnTry); reconn = 0;
    if (p2pDropT) {
      clearTimeout(p2pDropT); p2pDropT = 0;
      const pc = p2pDropC; p2pDropC = null;
      cleanLeaveAndDisconnect(pc);
    }
    if (lbc) {
      const c = lbc; lbc = null;
      c.onStateChange = () => { }; c.onActorLeave = () => { }; c.onActorSuspend = () => { }; c.onActorJoin = () => { };
      c.onEvent = () => { }; c.onJoinRoom = () => { }; c.onOperationResponse = () => { }; c.onError = () => { };
      c.onRoomListUpdate = () => { }; c.onRoomList = () => { }; c.onEosInfo = () => { }; c.onP2pErr = () => { };
      try { c.disconnect(); } catch (e) { }      // без Leave: место в комнате остаётся за нами (TTL)
    }
    if (eosInfo) eosInfo.conn = '';
    eosP2pErr = '';
  }
  function redoEnter() {
    if (!code) return;
    dropClient();
    mode = 'redo'; redoUntil = performance.now() + 30000; peerBye = false; showDrop(); netStatus();
    connect(() => { try { lbc.myActor().setName(nick); } catch (e) { } redoJoin(true); });
    clearTimeout(redoW); redoW = setTimeout(redoWatch, 4000);
  }
  // сторож перезахода: соединение упало или застряло — начинаем с нуля; вышло время — «Отключено»
  function redoWatch() {
    if (mode !== 'redo') return;
    if (performance.now() > redoUntil) { dropClient(); mode = 'down'; showDrop(); netStatus(); return; }
    const S = ST(), s = lbc ? lbc.state() : S.Disconnected;
    if (s === S.Disconnected || s === S.Error || (lbc && performance.now() - (lbc.__born || 0) > 8000 && s !== S.Joined && s !== S.JoinedLobby)) {
      dropClient(); mode = 'redo';
      connect(() => { try { lbc.myActor().setName(nick); } catch (e) { } redoJoin(true); });
      if (lbc) lbc.__born = performance.now();
    }
    redoW = setTimeout(redoWatch, 3000);
  }
  function redoJoin(rejoin) {
    if (mode !== 'redo' || !lbc) return;
    try { if (rejoin) lbc.joinRoom(code, { rejoin: true }); else lbc.joinRoom(code); } catch (e) { redoFail(-1, String(e)); }
  }
  function redoFail(err, msg) {
    if (mode !== 'redo') return;
    if (performance.now() > redoUntil) { mode = 'down'; lastErr = (msg || '') + ' [' + err + ']'; showDrop(); netStatus(); return; }
    clearTimeout(redoT);
    if (err === 32748) redoT = setTimeout(() => redoJoin(false), 100);        // нашего места уже нет — входим как новый
    else if (err === 32749) redoT = setTimeout(() => redoJoin(true), 100);    // место держат — возвращаемся на него
    else if (err === 32758 && host) redoT = setTimeout(() => {              // комнаты нет — хозяин создаёт её заново
      const roomMode = P3() && !useEosClient() && netMode === 'rtc' ? 'photon' : netMode;
      try { lbc.createRoom(code, { maxPlayers: P3() ? 3 : 2, isVisible: true, playerTTL: TTL, emptyRoomTTL: 0,
        customGameProperties: { g: pick.id, n: nick, p: pwd ? hash4(pwd) : '', v: roomVersion(pick), m: roomMode }, propsListedInLobby: ['g', 'n', 'p', 'v', 'm'] }); } catch (e) { }
    }, 100);
    else redoT = setTimeout(() => redoJoin(true), 2000);                    // нет комнаты у гостя и прочее — пробуем ещё
    showDrop();
  }
  function redoJoined() {
    mode = ''; clearTimeout(redoT); clearTimeout(redoW); lastErr = ''; netStatus();
    if (host) {
      if (others() > 0) sendStart(); else { waitStart = true; showDrop(); }   // второй придёт — сразу начнём
    } else { waitStart = true; send(EV.REDO, {}); showDrop(); }
  }
  function sendStart() {
    waitStart = false;
    clearTimeout(startT); startT = 0;
    gen++; startK = netCpuSel; startPlusTempo = pick && pick.plus ? plusTempoOk(netPlusTempo) : 0;
    startDelaySel = netDelaySel;
    delay = startDelaySel || autoDelay();
    startInf = !!(hasInf(pick) && netInfSel);
    startNoMusic = !!(hasNoMusic(pick) && netNoMusic);
    if (P3()) {                                          // места: хост и гости по порядку входа; двое — с компьютером, трое — без
      np = rosterNp(); slotU = [uid, ...roster.slice(0, 2).map(x => x.u)]; slotA = [myActorNr(), ...roster.slice(0, 2).map(x => x.a)]; mySlot = 0;
      const P = prof3(); devA = P.a; devB = P.b; devC = P.c || 'kempston';
      send(EV.START, { a: devA, b: devB, c: devC, d: delay, dl: startDelaySel, g: pick.id, n: gen, k: startK, inf: startInf ? 1 : 0, np, pl: slotU, ac: slotA });
    } else send(EV.START, { a: devA, b: devB, d: delay, dl: startDelaySel, g: pick.id, n: gen, k: startK, inf: startInf ? 1 : 0, pt: pick && pick.plus ? startPlusTempo : undefined, nm: hasNoMusic(pick) ? (startNoMusic ? 1 : 0) : undefined });
    // Выравниваем фазу старта: хост запускает кадр 0 через полпинга, чтобы обе машины шли вровень и хост не убегал вперёд
    const half = Math.min(120, Math.round((pingMed() || ping) / 2));
    if (half >= 8) {
      const curGen = gen;
      starting = true;
      startT = setTimeout(() => { startT = 0; if (starting && curGen === gen && inRoom() && (G3() ? others() > 0 : peer.here)) begin(); else starting = false; }, half);
    } else {
      starting = false;
      begin();
    }
  }

  // ---------- карточка на экране: связь потеряна / второй пропал / перезаход ----------
  function showDrop() {
    const why = !started ? '' : mode === 'down' ? 'down' : mode === 'redo' ? 'redo' : waitStart ? 'wait'
      : reconn && !direct() && performance.now() - reconn > 1200 ? 'reconn' : peerGoneAt ? 'peer' : '';
    if (!why) { if (dropBox) dropBox.classList.remove('show'); return; }
    if (!dropBox) {
      const wrap = $('#screenWrap'); if (!wrap) return;
      dropBox = el('div'); dropBox.id = 'netDrop'; wrap.appendChild(dropBox);
    }
    dropBox.innerHTML = '';
    const c = el('div', 'card');
    const T = {
      reconn: ['Связь с сервером потеряна', 'Пытаюсь вернуться в игру сам…'],
      down: ['Отключено', 'Вернуться само не получилось' + (lastErr ? ' (' + lastErr + ')' : '') + '. Можно закрыть соединение полностью и перезайти — игра начнётся заново.'],
      redo: ['Перезахожу…', 'Соединяюсь заново и вхожу в комнату ' + code + '.'],
      wait: ['Вы снова в комнате', host ? 'Ждём второго игрока — как только он вернётся, игра начнётся заново.' : 'Ждём, пока хозяин комнаты начнёт игру заново.'],
      peer: ['Второй игрок потерял связь', 'Ждём, пока он перезайдёт. Игра начнётся заново.']
    }[why];
    c.appendChild(el('div', 'netQ', T[0]));
    const n = el('div', 'note', T[1]); n.id = 'netDropNote'; c.appendChild(n);
    const r = el('div', 'netExit');
    if (why === 'reconn' || why === 'down') {
      const re = el('button', 'netOut on'); re.textContent = 'Перезайти заново'; re.title = 'Закрыть соединение полностью, войти в ту же комнату и начать игру сначала';
      re.onclick = redoEnter; r.appendChild(re);
    }
    const q = el('button', 'netOut'); q.textContent = 'Выйти'; q.onclick = () => { abort(); };
    r.appendChild(q); c.appendChild(r);
    dropBox.appendChild(c); dropBox.classList.add('show');
    dropBox.dataset.why = why;
  }

  // ---------- статус онлайн: точка на значке сети, строка в лобби и в углу экрана ----------
  function netStatus() {
    const S = ST();
    let k = 'off';
    if (mode === 'down') k = 'down';
    else if ((reconn && !direct()) || mode === 'redo') k = 'reconn';
    else if (p2p) k = direct() ? 'p2p' : 'reconn';
    else if (lbc && S) { const s = lbc.state(); k = s === S.Joined || s === S.JoinedLobby || s === S.ConnectedToMaster ? 'on' : s === S.Error ? 'down' : 'reconn'; }
    const b = $('#bNet');
    if (b) { b.dataset.net = k; b.title = 'Игра по сети вдвоём (Ctrl+N) · ' + STATUS[k]; }
    const l = $('#netStat'); if (l) { l.dataset.net = k; l.lastChild.textContent = STATUS[k]; }
    return k;
  }
  const STATUS = { off: 'не в сети', on: 'онлайн', p2p: 'напрямую', reconn: 'переподключение…', down: 'отключено' };

  // игра оборвалась не по нашей воле — выходим из комнаты и показываем причину на стартовом экране
  function gone(msg) { J('gone', msg); const was = started || staged; leave(false); if (was) api().home(''); toPick(msg); }
  // прервать по своей воле (крестик, меню, кнопка в углу): второй узнает, у нас — список сетевых игр
  function abort() {
    const was = started || staged;
    leave(true);
    if (was) api().home('');
    toPick(was ? 'Сетевая игра прервана' : '');
  }
  const inRoom = () => st === 'lobby' || st === 'ready' || st === 'play' || st === 'wait';

  // ---------- прямой канал WebRTC ----------
  // Photon только знакомит. Хост, как только второй в комнате, шлёт ему через Photon «приглашение»,
  // второй отвечает, оба обмениваются адресами. Канал открылся — каждый отключается от Photon (место на сервере свободно),
  // дальше всё идёт только напрямую. Не открылся за две попытки — отключаемся и объясняем почему.
  // Канал порвался посреди игры — запасного пути нет: игра прерывается.
  function rtcWanted() {
    return netMode === 'rtc' && typeof RTCPeerConnection !== 'undefined' && !!lbc && !p2p && !rtcFallbackEos && !P3()
      && (st === 'lobby' || st === 'ready' || st === 'play') && (peer.here || others() > 0);
  }
  function rtcLink() {
    if (!link) link = new ZXRtc({ ice: ZX_ICE, timeout: 8000, signal: m => photonSend(EV.SIG, m), onMsg: (c, d) => onEvent(c, d), onState: rtcState });
    return link;
  }
  function rtcSignal(d) { if (d && (d.o || d.a)) J('sig in', d.o ? 'приглашение' : 'ответ'); if (netMode === 'rtc' && typeof RTCPeerConnection !== 'undefined' && inRoom() && !p2p && !rtcFallbackEos) rtcLink().onSignal(d); }
  // soft — дать последнему сообщению (BYE) уйти: закрытие канала сразу выбрасывает неотправленное
  function rtcClose(soft) {
    clearTimeout(rtcGiveUpT); rtcGiveUpT = 0;
    if (link) {
      const l = link; link = null;
      l.o.onMsg = () => { }; l.o.onState = () => { }; l.o.signal = () => { };
      if (soft && l.st === 'open') {
        closingLinks.push(l);
        setTimeout(() => {
          const idx = closingLinks.indexOf(l); if (idx >= 0) closingLinks.splice(idx, 1);
          l.close(true);
        }, 600);
      } else l.close(true);
    }
    rtcTries = 0; rtcNext = 0; rtcNote = ''; p2p = false; p2pViaEos = false; p2pLostAt = 0;
  }
  // Напрямую по WebRTC не вышло, но игроки уже в комнате Epic — остаёмся в комнате и продолжаем игру через Epic.
  function rtcFallbackToEos(why) {
    if (rtcFallbackEos || p2p || !inRoom()) return;
    rtcClose(false);
    rtcFallbackEos = true;
    peerJoinAt = performance.now(); connTimeoutShown = false;
    clearTimeout(joinT);
    J('WebRTC не открылся (' + (why || '?') + ') — автоматический переход на Epic');
    chatSys('Напрямую (WebRTC) не получилось — автоматически перешли на Epic');
    api().toast('Напрямую не вышло — игра идёт через Epic');
    if (st === 'lobby') render();
    pingNow();
    netStatus(); updPath(); updHeadPing(); if (started) updHud(false, true); else hudIdle();
  }
  function rtcTick() {
    const now = performance.now();
    if (p2p) {                                   // напрямую: канал молчит 8 с или закрылся — конец
      if (!inRoom()) return;
      if (direct()) { p2pLostAt = 0; return; }
      if (!p2pLostAt) p2pLostAt = now;
      if (now - p2pLostAt > 8000 || !link || link.st !== 'open') p2pLost();
      return;
    }
    if (rtcFallbackEos) return;
    if (netMode === 'rtc' && !P3() && typeof RTCPeerConnection === 'undefined' && useEosClient() && inRoom() && st !== 'wait' && (peer.here || others() > 0)) {
      if (host) photonSend(EV.NOP2P, { w: 'WebRTC недоступен', eos: 1 });
      rtcFallbackToEos('WebRTC недоступен'); return;
    }
    if (netMode === 'rtc' && !P3() && !host && inRoom() && st !== 'wait' && roomAt && now - roomAt > RTC_WAIT) {
      const why = rtcNote || (link && link.explain()) || 'прямое соединение не открылось за ' + Math.round(RTC_WAIT / 1000) + ' с (возможен строгий NAT, VPN или брандмауэр)';
      if (useEosClient()) { photonSend(EV.NOP2P, { w: why, eos: 1 }); rtcFallbackToEos(why); return; }
      photonSend(EV.NOP2P, { w: why });
      const seq = connSeq;
      clearTimeout(rtcGiveUpT);
      rtcGiveUpT = setTimeout(() => { rtcGiveUpT = 0; if (seq === connSeq && !p2p && inRoom()) rtcGiveUp(why); }, 250);
      roomAt = now + 1e9;
      return;
    }
    if (!rtcWanted()) { if (link && !inRoom()) rtcClose(); return; }
    if (!host || (link && (link.st === 'open' || link.st === 'connecting'))) return;    // приглашает всегда хост
    if (!lbc.isJoinedToRoom || !lbc.isJoinedToRoom()) return;                          // приглашение идёт через сигнальный сервер
    if (now < rtcNext) return;
    if (rtcTries >= RTC_TRIES) {                   // напрямую не вышло: объясняем обоим игрокам причину
      const why = rtcNote || (link && link.explain()) || 'прямое соединение не открылось';
      if (useEosClient()) {
        photonSend(EV.NOP2P, { w: why, eos: 1 });
        rtcFallbackToEos(why);
        return;
      }
      photonSend(EV.NOP2P, { w: why });
      const seq = connSeq;
      rtcTries = 99; rtcNext = now + 1e9;
      clearTimeout(rtcGiveUpT);
      rtcGiveUpT = setTimeout(() => { rtcGiveUpT = 0; if (seq === connSeq && !p2p && inRoom()) rtcGiveUp(why); }, 450); return;
    }
    rtcTries++; rtcNext = now + 1000;
    J('rtc start, попытка', rtcTries);
    rtcLink().start(); if (st === 'lobby') render();
  }
  function rtcState(l) {
    if (l !== link) return;
    if (l.st + l.ok !== l.__j) {
      l.__j = l.st + l.ok; pings = [];                  // путь сменился — пинг меряем заново
      J('rtc', l.st, 'ok=' + l.ok, l.why || '', l.st === 'open' ? 'путь=' + (l.kind || '?') : '', l.st === 'fail' ? l.explain() + ' | ' + l.diag() : '');
    }
    if (l.st === 'open' && !p2p) goP2P();
    else if (l.st === 'fail' && !p2p) { rtcNote = l.explain(); if (st === 'lobby') render(); }
    else if (l.st === 'fail' && p2p) p2pLost();
    netStatus(); if (started) updHud(false); else hudIdle(); updPath();
  }
  // канал открылся — отключаемся от сигнального сервера (Epic/Photon) насовсем: комната пропадает из списка, место свободно
  function goP2P() {
    p2p = true; p2pViaEos = useEosClient(); rtcTries = 0; rtcNote = ''; clearTimeout(joinT); peer.here = true;
    J('напрямую — отключаюсь от ' + (p2pViaEos ? 'Epic' : 'Photon'));
    if (lbc) {
      const c = lbc; lbc = null;
      c.onStateChange = () => { }; c.onActorLeave = () => { }; c.onActorSuspend = () => { }; c.onEvent = () => { };
      c.onJoinRoom = () => { }; c.onOperationResponse = () => { }; c.onError = () => { }; c.onActorJoin = () => { };
      if (p2pDropT) clearTimeout(p2pDropT);
      p2pDropC = c;
      p2pDropT = setTimeout(() => {          // чуть позже: пусть последние сообщения успеют дойти
        p2pDropT = 0; if (p2pDropC === c) p2pDropC = null;
        cleanLeaveAndDisconnect(c);
      }, 1500);
    }
    reconn = 0; clearTimeout(reconnTry); mode = ''; clearTimeout(redoT); clearTimeout(redoW);
    ping = 0; pings = [];
    sendLobby(); pingNow(); setTimeout(() => { if (p2p && inRoom() && !ping) pingNow(); }, 350);
    if (st === 'lobby') render(); netStatus(); updHeadPing();
  }
  // прямой канал порвался — другого пути нет, сессия окончена
  function p2pLost() {
    if (!p2p) return;
    J('прямой канал потерян'); NLOG('прямой канал (WebRTC) потерян', true);
    const was = started || staged;
    const why = 'Сетевая игра прервана: прямое соединение со вторым игроком потеряно';
    leave(false);
    if (was) api().home('');
    toPick(why + '.');
  }
  // напрямую не соединились — выходим и объясняем причину обоим игрокам
  function rtcGiveUp(why) {
    J('напрямую не вышло:', why); NLOG('напрямую не соединились: ' + why, true);
    const was = started || staged;
    const roleWho = host ? 'со вторым игроком' : 'с хостом';
    leave(false);
    const msg = 'Не удалось соединиться ' + roleWho + ' (WebRTC): ' + why + '. Попробуйте ещё раз или выберите вверху «Epic» (рекомендуется) или «Photon».';
    if (was) api().home('');
    toPick(msg);
  }
  setInterval(rtcTick, 1000);
  const pathShort = () => netMode === 'ip' ? 'по IP' : (netMode === 'epic' || (netMode === 'rtc' && (rtcFallbackEos || (P3() && useEosClient())))) ? (eosInfo && eosInfo.conn === 'direct' ? 'Epic P2P' : 'Epic') : netMode === 'photon' ? 'через сервер' : link ? link.label() : 'через сервер';
  function pathLong() {
    if (netMode === 'ip') return 'Связь: по IP, через сервер хоста' + (ipRole === 'guest' && ipAddr ? ' (' + ipAddr + ')' : '');
    if (netMode === 'epic') {
      const ct = eosInfo && eosInfo.conn;
      if (ct === 'direct') return P3() ? 'Связь: напрямую, Epic P2P (игра на троих)' : 'Связь: напрямую, Epic P2P';
      if (ct === 'relay') return P3() ? 'Связь: через ретранслятор Epic (игра на троих)' : 'Связь: через ретранслятор Epic';
      if (P3()) return 'Связь: через Epic Online Services — игра на троих';
      return (peer.here || others() > 0) ? 'Связь: Epic Online Services — соединяюсь…' : 'Связь: Epic Online Services — ждём второго игрока';
    }
    if (netMode === 'photon') return 'Связь: через сервер Photon';
    if (P3()) {
      if (useEosClient()) {
        const ct = eosInfo && eosInfo.conn;
        if (ct === 'direct') return 'Связь: напрямую, Epic P2P (игра на троих)';
        if (ct === 'relay') return 'Связь: через ретранслятор Epic (игра на троих)';
        return 'Связь: через Epic Online Services — игра на троих';
      }
      return 'Связь: через сервер Photon — игра на троих идёт через сервер';
    }
    if (rtcFallbackEos) {
      const ct = eosInfo && eosInfo.conn;
      if (ct === 'direct') return 'Связь: напрямую, Epic P2P (перешли после WebRTC)';
      if (ct === 'relay') return 'Связь: через ретранслятор Epic (перешли после WebRTC)';
      return 'Связь: Epic Online Services (перешли после WebRTC)';
    }
    if (typeof RTCPeerConnection === 'undefined') return 'Связь: WebRTC в этом окне недоступен — выберите Epic, Photon или По IP';
    if (link && link.ok) return 'Связь: напрямую, WebRTC' + (p2p ? (p2pViaEos ? ', от Epic отключились' : ', от Photon отключились') : '') + (link.kind === 'host' ? ' — локальная сеть или один компьютер'
      : link.kind === 'relay' ? ' — через ретранслятор' : ' — через интернет') + (link.rtt ? ' · ' + link.rtt + ' мс' : '');
    if (p2p) return 'Связь: напрямую, WebRTC — нет ответа от второго игрока…';
    const viaEos = useEosClient();
    if (link && link.st === 'connecting') return 'Связь: соединяюсь напрямую… (попытка ' + rtcTries + ' из ' + RTC_TRIES + ')' + (viaEos ? ' · через Epic' : '');
    if (rtcNote) return 'Связь: напрямую не вышло (' + rtcNote + '), пробую ещё раз…';
    return (peer.here || others() > 0) ? (viaEos ? 'Связь: напрямую, WebRTC (знакомство через Epic)…' : 'Связь: соединяюсь напрямую…')
      : (viaEos ? 'Связь: напрямую, WebRTC (знакомство через Epic) — ждём второго игрока' : 'Связь: напрямую — как только второй игрок войдёт');
  }
  function updPath() { const e = $('#netPath'); if (e) e.textContent = pathLong(); }

  // ---------- события ----------
  function onEvent(c, d) {
    if (c === EV.SIG) { rtcSignal(d); return; }
    if (c === EV.NOP2P) {
      const why = (d && d.w) || 'соединение не удалось';
      if (!p2p && netMode === 'rtc') {
        if (d && d.eos && useEosClient()) rtcFallbackToEos(why);
        else rtcGiveUp(why);
      } else if (host && st === 'lobby' && !started) {
        connFailHost('Второй игрок не смог соединиться: ' + why + '. Попробуйте другой способ связи.');
      } else if (!host && st === 'lobby' && !started) {
        connFailGuest(why);
      }
      return;
    }
    if (c === EV.LOBBY) {
      if (P3()) { lobby3(d); return; }
      if (!peer.here) chatSys((d.n || 'Игрок') + (host ? ' присоединился' : ' (хост) в комнате'));
      if (!host && d.k !== undefined) {               // частоту выбирает хост
        const k = cpuOk(d.k);
        if (k !== hostCpu) { if (peer.here) chatSys('Хост поставил частоту ' + cpuLabel(k)); hostCpu = k; if (!started) api().netCpu(k); }
      }
      if (!host && d.dl !== undefined) {              // задержку ввода (авто или вручную) выбирает хост
        const dl = delayOk(d.dl);
        if (dl !== hostDelaySel) {
          hostDelaySel = dl;
          delay = dl || autoDelay();
          if (peer.here) chatSys('Хост поставил задержку ввода: ' + (dl ? (dl + ' кадр. (' + (dl * 20) + ' мс)') : 'Авто'));
        }
      }
      if (!host && pick && pick.plus && d.pt !== undefined) {
        const v = plusTempoOk(d.pt);
        if (v !== hostPlusTempo) {
          hostPlusTempo = v;
          if (peer.here) chatSys('Хост поставил темп ' + plusTempoLabel(v));
        }
      }
      if (!host && d.inf !== undefined) {
        const inf = !!(d.inf && hasInf(pick));
        if (inf !== hostInf) {
          hostInf = inf;
          if (peer.here) chatSys(inf ? 'Хост включил бесконечные жизни' : 'Хост выключил бесконечные жизни');
        }
      }
      if (!host && d.nm !== undefined) {
        const nm = !!(d.nm && hasNoMusic(pick));
        if (nm !== hostNoMusic) {
          hostNoMusic = nm;
          if (api().plusSetNoMusic) api().plusSetNoMusic(nm);
          if (peer.here) chatSys(nm ? 'Хост выключил музыку' : 'Хост включил музыку');
        }
      }
      const wasHere = peer.here;
      peer = { nick: d.n, dev: d.d, ready: !!d.r, here: true };
      clearTimeout(joinT);
      if (host && !wasHere) { sendLobby(); if (netMode === 'rtc' && !p2p) rtcTick(); }
      if (!wasHere && (netMode !== 'rtc' || p2p || rtcFallbackEos || P3())) pingNow();
      if (!host && peer.dev === myDev) {           // хозяин главнее: берём первое свободное по порядку
        myDev = DEVS.find(k => k !== peer.dev) || myDev; myReady = false; sendLobby();
      }
      render();
    }
    else if (c === EV.START) {
      const re = started; devA = d.a; devB = d.b;
      startDelaySel = delayOk(d.dl); hostDelaySel = startDelaySel;
      delay = startDelaySel || (d.d | 0) || autoDelay();
      pick = gameById(d.g) || pick; gen = d.n | 0; startK = cpuOk(d.k); hostCpu = startK;
      startInf = !!(d.inf && hasInf(pick)); hostInf = startInf;
      startNoMusic = !!(d.nm && hasNoMusic(pick)); hostNoMusic = startNoMusic;
      if (pick && pick.plus) { startPlusTempo = plusTempoOk(d.pt); hostPlusTempo = startPlusTempo; }
      if (P3()) {
        np = d.np === 3 ? 3 : 2; slotU = d.pl || []; slotA = d.ac || []; devC = d.c || 'kempston'; mySlot = slotU.indexOf(uid);
        if (mySlot < 0) { busy3(); return; }             // меня в этой гонке нет — она уже идёт без меня
      }
      begin(); if (re) api().toast('Игра перезапущена');
    }
    else if (c === EV.GONE) {
      if (!G3() || (d.n | 0) !== gen) return;
      const s = d.s | 0;
      if (s === mySlot) { gone('Вы выпали из гонки — связь прервалась'); return; }
      if (Array.isArray(d.tail) && tin[s]) {
        for (const it of d.tail) if (Array.isArray(it) && tin[s][it[0]] === undefined) tin[s][it[0]] = it[1];
      }
      if (goneAt[s] === undefined) { goneAt[s] = d.f | 0; chatSys(slotName(s) + ' выпал — его машина стоит, гонка продолжается'); api().toast(slotName(s) + ' выпал из гонки'); }
    }
    else if (c === EV.RESET) { if (host && started && (d.n | 0) === gen) { sendStart(); api().toast('Второй игрок перезапустил игру'); } }
    else if (c === EV.READY) { if (!host && !started) { if (P3()) lobbyNp = d.np === 3 ? 3 : 2; toReady(false); } }
    else if (c === EV.OVER) { if (started && (d.n | 0) === gen) gameOver(false); }
    else if (c === EV.CHAT) {
      if (!d || typeof d.t !== 'string') return;
      chatAdd({ n: String(d.n || 'Игрок').slice(0, 24), c: Math.min(2, Math.max(0, d.c | 0)), nc: d.nc, t: d.t.slice(0, 200) });
    }
    else if (c === EV.PAUSE) {
      if (!started || (d.n | 0) !== gen) return;
      if (d.r) { if (pauseAt >= 0) { chatSys(roleName(d.by | 0) + ' продолжил игру'); resumeGame(false); } return; }
      const was = pauseAt >= 0;
      const f = Math.max(d.f | 0, frame);
      if (!was || f < pauseAt) pauseAt = f;
      if (!was) { pausedBy = d.by | 0; rstAsk = null; chatSys(roleName(pausedBy) + ' поставил игру на паузу'); showPause(); }
    }
    else if (c === EV.RST) {
      if (!started || (d.n | 0) !== gen) return;
      if (G3()) { rst3(d); return; }
      if (d.q) {
        rstAsk = { by: d.by | 0, mine: false }; chatSys(roleName(d.by | 0) + ' хочет начать игру заново');
        if (pauseAt < 0) {
          pauseAt = Math.max(nextIn, frame); pausedBy = d.by | 0;
          send(EV.PAUSE, { f: pauseAt, by: pausedBy, n: gen });
        }
        showPause();
      } else if (d.a) {
        const mine = rstAsk && rstAsk.mine; rstAsk = null;
        if (!mine) return;
        chatSys(d.ok ? 'Второй игрок согласился — начинаем заново' : 'Второй игрок отказался начинать заново');
        if (d.ok && host) { sendStart(); return; }
        showGo(true);
      }
    }
    else if (c === EV.IN) {
      // n — номер запуска игры: нажатия прошлой игры (опоздавшие по быстрому каналу) не должны попасть в новую,
      // а нажатия, обогнавшие START (или пришедшие за полпинга до старта хоста), ждут begin().
      if (starting || (d.n !== undefined && (d.n | 0) !== gen)) {
        if ((starting ? (d.n | 0) >= gen : (d.n | 0) > gen) && early.length < 64) early.push(d);
        return;
      }
      if (G3()) { in3(d); return; }
      for (const it of d.v) if (theirs[it[0]] === undefined) theirs[it[0]] = it[1];
    }
    else if (c === EV.HASH) {
      if (d.n !== undefined && (d.n | 0) !== gen) return;
      if (G3()) {                                        // на троих сверяется хост с каждым, гость — только с хостом
        const s = d.s | 0; if (!host && s !== 0) return;
        peerHash[d.f * 4 + s] = d.h;
        if (mine.hashAt && mine.hashAt[d.f] !== undefined && mine.hashAt[d.f] !== d.h) onDesync();
        return;
      }
      peerHash[d.f] = d.h;
      if (mine.hashAt && mine.hashAt[d.f] !== undefined && mine.hashAt[d.f] !== d.h) onDesync();
    } else if (c === EV.STATE) {
      if (!started || !d) return;
      if (d.n !== undefined && (d.n | 0) !== gen) return;
      if (d.ask) {
        if (!host) return;
        const now = performance.now();
        if (syncing || (syncLastSentGen === gen && syncLastSentFrame === frame && now - syncLastSentAt < 1500)) return;
        syncing = true; syncTries = 0; sendState(); return;
      }
      if (d.ok) {
        if (!host || !syncing) return;
        if (d.sq !== undefined && (d.sq | 0) !== syncSeq) return;
        if (G3()) {
          if (!syncAcks) syncAcks = new Set([mySlot]);
          if (d.s !== undefined) syncAcks.add(d.s | 0);
          checkSyncAcks();
        } else {
          resumeAt(frame, syncTargetDelay || delay);
        }
        return;
      }
      if (d.err) {
        if (host && syncing && (d.sq === undefined || (d.sq | 0) === syncSeq)) {
          NLOG('гость не смог загрузить состояние — повторяю');
          if (++syncTries <= 3) sendState();
          else { resumeAt(frame, syncTargetDelay || delay); api().toast('Не удалось выровнять состояние', true); }
        }
        return;
      }
      const chunk = typeof d.c === 'string' ? d.c : (typeof d.d === 'string' ? d.d : undefined);
      if (chunk !== undefined) {
        if (host) return;
        const sq = d.sq !== undefined ? (d.sq | 0) : 0;
        const syncDelay = (typeof d.d === 'number' && d.d >= 1 && d.d <= 8) ? (d.d | 0) : delay;
        if (rxState && sq && rxState.sq && sq < rxState.sq) return;
        syncing = true;
        armSyncTimeout();
        if (!rxState || rxState.t !== (d.t | 0) || rxState.f !== (d.f | 0) || rxState.sq !== sq) {
          rxState = { t: d.t | 0, f: d.f | 0, sq, dl: syncDelay, got: 0, parts: new Array(d.t | 0) };
        }
        const idx = d.i | 0;
        if (idx >= 0 && idx < rxState.t && rxState.parts[idx] === undefined) { rxState.parts[idx] = chunk; rxState.got++; }
        if (rxState.got === rxState.t && rxState.t > 0) {
          const s = rxState.parts.join(''), at = rxState.f, dl = rxState.dl, okSq = rxState.sq;
          rxState = null;
          try {
            api().netLoad(s);
            if (!pick?.plus) api().netCpu(startK);
            resumeAt(at, dl);
            send(EV.STATE, G3() ? { ok: 1, s: mySlot, n: gen, sq: okSq } : { ok: 1, n: gen, sq: okSq });
            say('Выровнялись, продолжаем.');
          } catch (e) {
            NLOG('ошибка netLoad при выравнивании: ' + (e && e.message || e));
            say('Не удалось выровнять состояние — пробую ещё раз…');
            send(EV.STATE, { err: 1, n: gen, sq: okSq });
            armSyncTimeout();
          }
        }
      }
    } else if (c === EV.REDO) { if (host && started) sendStart(); }      // второй перезашёл — начинаем заново
    else if (c === EV.BYE) {
      J('BYE');
      if (P3()) {                                        // на троих: ушёл хост — конец; ушёл гость — его убирает хост
        if (!host) { if (d && d.h) hostGone(); return; }
        const r = roster.find(x => x.u === (d && d.u)); if (r) actorGone3({ actorNr: r.a }); return;
      }
      peerBye = true;
      if (!host) { hostGone(); return; }
      if (started) { gone('Сетевая игра прервана: второй игрок вышел'); return; }
      peerLeft(); say('Второй игрок вышел.');
    }
    else if (c === EV.NEED) {
      if (!started || !d) return;
      const from = Math.max(0, d.f | 0);
      if (G3()) {
        const s = d.s | 0;
        if (s !== mySlot) {                              // на троих просят нажатия конкретного места (хост отвечает за выпавших)
          if (host && goneAt[s] !== undefined && tin[s]) {
            const lim = goneAt[s], batch = [];
            for (let f = from; f < lim && batch.length < 64; f++) if (tin[s][f] !== undefined) batch.push([f, tin[s][f]]);
            if (batch.length) send(EV.IN, { v: batch, n: gen, s });
          }
          return;
        }
      }
      const batch = []; for (let f = from; f < nextIn && batch.length < 64; f++) if (mine[f]) batch.push([f, mine[f]]);
      if (batch.length) sendIn(batch);
    }
    else if (c === EV.PING) send(EV.PONG, { t: d.t });
    else if (c === EV.PONG) {
      if (!d || !Number.isFinite(d.t)) return;
      const wasZero = !ping;
      ping = Math.max(1, Math.round(performance.now() - d.t));
      pings.push(ping); if (pings.length > 5) pings.shift();
      updHeadPing();
      if (st === 'lobby' && (wasZero || !peerEverReady)) {
        if (connReady()) { peerEverReady = true; peerJoinAt = 0; eosP2pErr = ''; connTimeoutShown = false; clearNetErr(); }
        render();
      }
    }
  }

  // ---------- чат комнаты ----------
  // Один и тот же чат живёт справа в окне комнаты, а на экране «НАЧАТЬ» и на паузе — справа поверх игры.
  const myRole = () => {
    if (host) return 0;
    if (!P3()) return 1;
    if (started) return mySlot;
    const i = roster.findIndex(x => x.u === uid); return i >= 0 ? i + 1 : 1;
  };
  const roleName = r => r === myRole() ? 'Вы' : slotName(r);
  function chatLine(m) {
    const d = el('div', 'chatMsg' + (m.sys ? ' sys' : ''));
    if (m.sys) d.textContent = m.sys;
    else {
      const b = el('b', '', String(m.n || 'Игрок') + ': ');
      if (m.nc !== undefined && m.nc !== null && m.nc >= 0 && m.nc < NICK_COLOR_CNT) b.dataset.nc = String(m.nc | 0);
      else b.style.color = CHAT_COLORS[m.c | 0] || CHAT_COLORS[2];
      d.appendChild(b); d.appendChild(document.createTextNode(String(m.t)));
    }
    return d;
  }
  const chatShown = () => !!chatEl && chatEl.isConnected && chatEl.offsetParent !== null;
  function chatAdd(m) {
    chatLog.push(m); if (chatLog.length > 300) chatLog.shift();
    if (chatList) {
      chatList.appendChild(chatLine(m));
      while (chatList.childNodes.length > 300) chatList.firstChild.remove();
      chatList.scrollTop = chatList.scrollHeight;
    }
    // идёт игра, чата не видно — короткая подсказка внизу экрана
    if (!m.sys && (m.c | 0) !== myRole() && !chatShown()) api().toast(m.n + ': ' + m.t);
  }
  function chatSys(text) { chatAdd({ sys: text }); }
  function chatSend() {
    const t = chatInp.value.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!t || !inRoom()) return;
    chatInp.value = '';
    const m = { n: nick, c: myRole(), nc: nickColor, t };
    send(EV.CHAT, { ...m, g: gen });
    chatAdd(m);
  }
  function chatBuild() {
    if (chatEl) return;
    chatEl = el('div', 'netChat' + (chatSysOn ? '' : ' noSys'));
    const head = el('div', 'chatHead');
    head.appendChild(el('span', '', 'Чат'));
    const lab = el('label', 'chatSysChk'), cb = el('input');
    cb.type = 'checkbox'; cb.checked = chatSysOn;
    cb.onchange = () => {
      chatSysOn = cb.checked; lsSet('zx.chatsys', chatSysOn ? '1' : '0');
      chatEl.classList.toggle('noSys', !chatSysOn); chatList.scrollTop = chatList.scrollHeight;
    };
    lab.title = 'Показывать системные сообщения: вход и выход игроков, пауза, рестарт';
    lab.appendChild(cb); lab.appendChild(document.createTextNode('sys msg'));
    head.appendChild(lab);
    chatEl.appendChild(head);
    chatList = el('div', 'chatList');
    const form = el('form', 'chatForm');
    chatInp = el('input', 'chatInp'); chatInp.placeholder = 'Сообщение… Enter — отправить'; chatInp.maxLength = 200; chatInp.autocomplete = 'off';
    const b = el('button', 'chatSend', '➤'); b.type = 'submit'; b.title = 'Отправить (Enter)';
    form.onsubmit = e => { e.preventDefault(); chatSend(); chatInp.focus(); };
    form.appendChild(chatInp); form.appendChild(b);
    const foot = el('div', 'chatFoot');
    const clr = el('button', 'chatClrBtn', 'Очистить'); clr.type = 'button'; clr.title = 'Очистить все сообщения чата';
    clr.onclick = () => { chatLog = []; if (chatList) chatList.innerHTML = ''; };
    foot.appendChild(clr);
    chatEl.appendChild(chatList); chatEl.appendChild(form); chatEl.appendChild(foot);
    for (const m of chatLog) chatList.appendChild(chatLine(m));
  }
  function chatMount(where) {
    chatBuild();
    if (chatEl.parentNode !== where) { where.innerHTML = ''; where.appendChild(chatEl); chatList.scrollTop = chatList.scrollHeight; }
  }
  function chatReset() { chatLog = []; if (chatList) chatList.innerHTML = ''; if (chatInp) chatInp.value = ''; }

  // ---------- общий хаб-чат и онлайн-статусы (через EOS) ----------
  function hubMemberColor(puid, name, explicit) {
    if (explicit !== undefined && explicit !== null) return nickColorIdx(puid, name, explicit);
    const u = puid ? hubMembers.find(x => x.puid === puid) : null;
    const sc = u && u.st && u.st.c;
    return nickColorIdx(puid, name, sc);
  }
  function hubMyStatus() {
    if (started && pick) {
      let opp = '';
      if (P3()) opp = roster.map(x => x.n).filter(Boolean).join(', ');
      else if (peer.here && peer.nick) opp = peer.nick;
      return { s: 'play', g: pick.t, p: opp, m: netMode, c: nickColor };
    }
    if ((st === 'lobby' || st === 'ready') && pick) {
      return { s: 'wait', g: pick.t, p: peer.here && peer.nick ? peer.nick : '', m: netMode, c: nickColor };
    }
    return { s: 'idle', c: nickColor };
  }
  function hubSendWs(o) {
    if (!hubWs || hubWs.readyState !== 1) return false;
    try { hubWs.send(JSON.stringify(o)); return true; } catch (e) { return false; }
  }
  function hubPushStatus(force) {
    if (hubOff || !hubWs || hubWs.readyState !== 1) return;
    const stObj = hubMyStatus(), nn = nick || makeNick();
    const key = nn + '|' + JSON.stringify(stObj);
    if (!force && key === hubLastStatusKey) return;
    hubLastStatusKey = key;
    hubSendWs({ op: 'hub_status', nick: nn, st: stObj });
  }
  function hubDisconnect() {
    clearInterval(hubHb); hubHb = 0;
    const ws = hubWs; hubWs = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try { if (ws.readyState === 1) ws.send(JSON.stringify({ op: 'hub_leave' })); } catch (e) { }
      try { ws.close(); } catch (e) { }
    }
    hubJoined = false; hubMembers = []; hubLastStatusKey = '';
    hubUpdUi();
  }
  const hubActive = () => !hubOff && !!pyNet() && (isOpen() || inRoom() || started);
  function hubEnsure() {
    if (!hubActive()) { hubDisconnect(); return; }
    if (hubWs && (hubWs.readyState === 0 || hubWs.readyState === 1)) { hubPushStatus(false); return; }
    if (!eosPort) {
      eosEnsure().then(p => { if (p && hubActive()) hubEnsure(); else hubUpdUi(); });
      return;
    }
    let ws;
    try { ws = new WebSocket('ws://127.0.0.1:' + eosPort + '/hub'); } catch (e) { return; }
    hubWs = ws;
    ws.onopen = () => {
      if (hubWs !== ws) return;
      if (!hubActive()) { hubDisconnect(); return; }
      const nn = nick || makeNick(), stObj = hubMyStatus();
      hubLastStatusKey = nn + '|' + JSON.stringify(stObj);
      hubSendWs({ op: 'hub_join', nick: nn, st: stObj });
      clearInterval(hubHb);
      hubHb = setInterval(() => { if (hubWs === ws) hubSendWs({ op: 'hb' }); }, 4000);
    };
    ws.onmessage = e => {
      if (hubWs !== ws || !hubActive()) return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.op === 'hub_state') {
        hubJoined = !!m.joined;
        hubMembers = Array.isArray(m.members) ? m.members : [];
        hubUpdUi();
      } else if (m.op === 'hub_roster') {
        hubMembers = Array.isArray(m.members) ? m.members : [];
        hubUpdUi();
      } else if (m.op === 'hub_msg') {
        hubAddMsg({ puid: m.puid || '', n: m.nick || 'Игрок', t: m.t || '' });
      }
    };
    ws.onclose = () => {
      if (hubWs !== ws) return;
      clearInterval(hubHb); hubHb = 0; hubWs = null; hubJoined = false;
      hubUpdUi();
      if (hubActive()) setTimeout(() => { if (hubActive() && !hubWs) hubEnsure(); }, 3000);
    };
    ws.onerror = () => { };
  }
  function hubLine(m) {
    const d = el('div', 'chatMsg');
    const b = el('b', '', String(m.n || 'Игрок') + ': ');
    b.dataset.nc = String(hubMemberColor(m.puid, m.n, m.nc));
    d.appendChild(b); d.appendChild(document.createTextNode(String(m.t)));
    return d;
  }
  function hubAddMsg(m) {
    if (hubOff || !m || !m.t) return;
    hubLog.push(m); if (hubLog.length > 300) hubLog.shift();
    if (hubList) {
      hubList.appendChild(hubLine(m));
      while (hubList.childNodes.length > 300) hubList.firstChild.remove();
      hubList.scrollTop = hubList.scrollHeight;
    }
  }
  function hubSend() {
    if (hubOff || !hubInp) return;
    const t = hubInp.value.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!t) return;
    hubInp.value = '';
    const nn = nick || makeNick();
    if (!hubSendWs({ op: 'hub_msg', nick: nn, t })) { hubEnsure(); return; }
    hubAddMsg({ puid: eosInfo && eosInfo.puid || 'me', n: nn, nc: nickColor, t });
  }
  function hubSetOff(off) {
    hubOff = !!off;
    lsSet('zx.huboff', hubOff ? '1' : '0');
    if (hubOff) {
      hubLog = []; if (hubList) hubList.innerHTML = '';
      hubDisconnect();
    } else {
      hubUpdUi();
      hubEnsure();
    }
  }
  function hubRenderPop() {
    if (!hubPop) return;
    hubPop.innerHTML = '';
    if (hubOff || !pyNet()) return;
    const playing = [], waiting = [], idle = [], seenPairs = new Set();
    for (const u of hubMembers) {
      const s = u.st || { s: 'idle' };
      const nm = u.nick || 'Игрок';
      if (s.s === 'play' && s.g) {
        const opp = (s.p || '').trim();
        const key = opp ? [nm, opp].sort().join('|') + '|' + s.g : nm + '|' + s.g;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          playing.push({ names: opp ? nm + ' + ' + opp : nm, game: s.g });
        }
      } else if (s.s === 'wait' && s.g) {
        waiting.push({ name: nm, game: s.g });
      } else {
        idle.push({ name: nm, me: !!u.me, nc: nickColorIdx(u.puid, nm, s.c) });
      }
    }
    if (playing.length) {
      hubPop.appendChild(el('div', 'hubPopSec', 'Играют сейчас'));
      for (const p of playing) {
        const r = el('div', 'hubPopRow');
        r.appendChild(el('b', '', p.names));
        r.appendChild(el('span', '', p.game));
        hubPop.appendChild(r);
      }
    }
    if (waiting.length) {
      hubPop.appendChild(el('div', 'hubPopSec', 'Ждут в комнате'));
      for (const w of waiting) {
        const r = el('div', 'hubPopRow');
        r.appendChild(el('b', '', w.name));
        r.appendChild(el('span', '', w.game));
        hubPop.appendChild(r);
      }
    }
    hubPop.appendChild(el('div', 'hubPopSec', 'В сети'));
    const chips = el('div', 'hubPopNames');
    const allNames = idle.length ? idle : (!playing.length && !waiting.length ? [{ name: nick || 'Вы', me: true, nc: nickColor }] : []);
    if (allNames.length) {
      for (const u of allNames) {
        const ch = el('span', 'hubPopChip' + (u.me ? ' me' : ''), u.name);
        ch.dataset.nc = String(u.nc);
        chips.appendChild(ch);
      }
      hubPop.appendChild(chips);
    } else {
      hubPop.appendChild(el('div', 'note', 'Все игроки сейчас в играх'));
    }
  }
  function hubUpdUi() {
    if (!hubEl) return;
    const noApp = !pyNet();
    const isOff = hubOff || noApp;
    hubEl.classList.toggle('off', isOff);
    if (hubToggleBtn) {
      hubToggleBtn.style.display = noApp ? 'none' : '';
      hubToggleBtn.classList.toggle('off', hubOff);
      hubToggleBtn.innerHTML = '<i></i>' + (hubOff ? 'Оффлайн' : 'Онлайн');
      hubToggleBtn.title = hubOff ? 'Включить общий чат и видимость игроков' : 'Отключить общий чат (Оффлайн)';
    }
    if (hubOnlineTxt) {
      if (noApp) hubOnlineTxt.textContent = 'Оффлайн';
      else if (hubOff) hubOnlineTxt.textContent = 'Оффлайн';
      else if (!hubJoined) hubOnlineTxt.textContent = 'Подключение…';
      else hubOnlineTxt.textContent = 'Онлайн: ' + Math.max(1, hubMembers.length);
    }
    if (hubVeilTxt) {
      hubVeilTxt.innerHTML = noApp
        ? '<b>Общий чат недоступен</b><span>Доступен в приложении SpectraLumenZX.exe</span>'
        : '<b>Чат отключён (Оффлайн)</b><span>Вы видите игры и комнаты, но чат и статусы скрыты. Нажмите «Оффлайн» выше, чтобы вернуться.</span>';
    }
    const dis = isOff || !hubJoined;
    if (hubInp) hubInp.disabled = dis;
    if (hubSendBtn) hubSendBtn.disabled = dis;
    if (hubClrBtn) hubClrBtn.disabled = isOff;
    hubRenderPop();
  }
  function hubBuild() {
    if (hubEl) return;
    hubEl = el('div', 'netChat hubChat');
    const head = el('div', 'hubHead');
    const ow = el('div', 'hubOnlineWrap');
    const ob = el('div', 'hubOnlineBtn');
    ob.appendChild(el('i'));
    hubOnlineTxt = el('span', '', 'Онлайн');
    ob.appendChild(hubOnlineTxt);
    hubPop = el('div', 'hubPop');
    ow.appendChild(ob); ow.appendChild(hubPop);
    hubToggleBtn = el('button', 'hubToggle'); hubToggleBtn.type = 'button';
    hubToggleBtn.onclick = () => hubSetOff(!hubOff);
    head.appendChild(ow); head.appendChild(hubToggleBtn);
    hubEl.appendChild(head);

    const body = el('div', 'hubBody');
    hubList = el('div', 'chatList');
    const form = el('form', 'chatForm');
    hubInp = el('input', 'chatInp'); hubInp.placeholder = 'Общий чат… Enter — отправить'; hubInp.maxLength = 200; hubInp.autocomplete = 'off';
    hubSendBtn = el('button', 'chatSend', '➤'); hubSendBtn.type = 'submit'; hubSendBtn.title = 'Отправить (Enter)';
    form.onsubmit = e => { e.preventDefault(); hubSend(); if (!hubInp.disabled) hubInp.focus(); };
    form.appendChild(hubInp); form.appendChild(hubSendBtn);
    const foot = el('div', 'chatFoot');
    hubClrBtn = el('button', 'chatClrBtn', 'Очистить'); hubClrBtn.type = 'button'; hubClrBtn.title = 'Очистить все сообщения чата';
    hubClrBtn.onclick = () => { hubLog = []; if (hubList) hubList.innerHTML = ''; };
    foot.appendChild(hubClrBtn);
    hubVeilTxt = el('div', 'hubVeil');
    body.appendChild(hubList); body.appendChild(form); body.appendChild(foot); body.appendChild(hubVeilTxt);
    hubEl.appendChild(body);
    for (const m of hubLog) hubList.appendChild(hubLine(m));
    hubUpdUi();
  }
  function hubMount(where) {
    hubBuild();
    if (hubEl.parentNode !== where) { where.innerHTML = ''; where.appendChild(hubEl); hubList.scrollTop = hubList.scrollHeight; }
    hubUpdUi();
  }
  // чат поверх игры: на экране «НАЧАТЬ» и на паузе
  function screenChat(on) {
    if (on && !chatSide) {
      const w = $('#screenWrap'); if (!w) return;
      chatSide = el('div'); chatSide.id = 'netChatSide'; w.appendChild(chatSide);
    }
    if (!chatSide) return;
    if (on) chatMount(chatSide);
    chatSide.classList.toggle('show', !!on);
  }

  // ---------- пауза и рестарт с согласия второго ----------
  // Esc в игре: пауза у обоих. Встаём на кадре, до которого второй уже получил мои нажатия, — дальше него
  // он без меня пройти не может, поэтому обе машины останавливаются на одном и том же месте.
  function pauseGame() {
    if (!started || syncing || pauseAt >= 0) return;
    if (api().unlockMouse) api().unlockMouse();
    pauseAt = Math.max(nextIn, frame); pausedBy = myRole(); rstAsk = null;
    send(EV.PAUSE, { f: pauseAt, by: pausedBy, n: gen });
    chatSys('Вы поставили игру на паузу');
    showPause();
  }
  function resumeGame(tell) {
    if (!started || pauseAt < 0) return;
    if (tell) { send(EV.PAUSE, { r: 1, by: myRole(), n: gen }); chatSys('Вы продолжили игру'); }
    pauseAt = -1; pausedBy = -1; rstAsk = null; acc = 0; stallStart = 0; perfAt = 0; waitSince = 0;
    api().hold(false); showGo(false); screenChat(false); updPauseBtn();
    if (chatInp && document.activeElement === chatInp) chatInp.blur();
  }
  function showPause() { api().hold(true); showGo(true); screenChat(true); updPauseBtn(); }
  function askRestart() {
    if (!started || rstAsk) return;
    rstAsk = { by: myRole(), mine: true };
    if (G3() && host) rstVotes = new Set([0]);
    send(EV.RST, { q: 1, by: myRole(), n: gen });
    chatSys('Вы предложили начать игру заново');
    showGo(true);
    if (G3() && host) rst3check();
  }
  function answerRestart(ok) {
    if (!rstAsk || rstAsk.mine) return;
    rstAsk = null;
    send(EV.RST, G3() ? { a: 1, ok: ok ? 1 : 0, n: gen, by: myRole() } : { a: 1, ok: ok ? 1 : 0, n: gen });
    chatSys(ok ? 'Вы согласились начать заново' : 'Вы отказались начинать заново');
    if (G3()) {
      if (host) { if (ok && rstVotes) { rstVotes.add(0); rst3check(); return; } if (!ok) rstVotes = null; }
      if (ok) { rstAsk = { by: -1, mine: true }; }          // ждём остальных
      showGo(true); return;
    }
    if (ok && host) { sendStart(); return; }               // перезапуск всегда даёт хост
    showGo(true);
  }
  // Esc: окно сети открыто — шаг назад; идёт игра — пауза / продолжить
  function escape() {
    if (asking()) { hideAsk(); return; }
    if (isOpen()) { if (st === 'play') close(); else back(); return; }
    if (started) { if (pauseAt >= 0) resumeGame(true); else pauseGame(); }
  }

  // ---------- игра на троих: помощники ----------
  const G3pre = () => P3() && np >= 2 && slotU.length >= 2;      // в begin(): START на троих уже разобран
  const sendIn = batch => send(EV.IN, G3() ? { v: batch, n: gen, s: mySlot } : { v: batch, n: gen });
  // управление: вдвоём — как у игры обычно (третьей машиной едет компьютер), втроём — controls3 (третий на Kempston)
  function prof3() {
    const c = np === 3 && pick.controls3 ? pick.controls3 : (pick.controls || devsOf(pick.id));
    return { ...devsOf(pick.id), ...c };
  }
  // нажатия места s на кадре f: своё, чужое или ноль, если игрок выпал
  function inOf(s, f) {
    if (s === mySlot) return mine[f];
    if (goneAt[s] !== undefined && f >= goneAt[s]) return ZERO;
    return tin[s] && tin[s][f];
  }
  // какого места не хватает на кадре f (-1 — все есть)
  function missing3(f) { for (let s = 0; s < np; s++) if (s !== mySlot && inOf(s, f) === undefined) return s; return -1; }
  function in3(d) {
    const s = d.s | 0, a = tin[s];
    if (!a || s === mySlot) return;
    for (const it of d.v) if (a[it[0]] === undefined) { a[it[0]] = it[1]; if (host && it[0] > (rxMax[s] ?? -1)) rxMax[s] = it[0]; }
  }
  function hashBad3(f, h) {
    for (let s = 0; s < np; s++) {
      if (s === mySlot || (!host && s !== 0)) continue;
      const v = peerHash[f * 4 + s]; if (v !== undefined && v !== h) return true;
    }
    return false;
  }
  // гость в комнате на троих: хост прислал, кто в комнате
  function lobby3(d) {
    if (host) {
      if (!d.u) return;
      let r = roster.find(x => x.u === d.u);
      if (!r) {
        if (started || roster.length >= 2) { sendLobby(); return; }   // идёт гонка или мест нет — новичок увидит и уйдёт
        r = { u: d.u, n: String(d.n || 'Игрок').slice(0, 24), a: d.a | 0 }; roster.push(r);
        chatSys(r.n + ' присоединился'); sendLobby();
      } else { r.n = String(d.n || r.n).slice(0, 24); r.a = d.a | 0 || r.a; }
      const wasHere = peer.here;
      peer = { nick: roster[0] ? roster[0].n : '', dev: 'sinclair1', ready: false, here: roster.length > 0 };
      if (!wasHere && peer.here) pingNow();
      if (!cpuDrag) render(); return;
    }
    if (d.u) return;                                     // от другого гостя — список ведёт хост
    hostA = d.a | 0 || hostA;
    if (d.pl && !d.pl.includes(uid) && !started) { busy3(); return; }   // гонка уже идёт без меня
    const before = new Set(roster.map(x => x.u));
    const wasHere = peer.here;
    if (!wasHere) chatSys((d.n || 'Игрок') + ' (хост) в комнате');
    roster = Array.isArray(d.ro) ? d.ro.filter(x => x && x.u).slice(0, 2) : [];
    if (roster.length >= 2 && !roster.some(x => x.u === uid) && !started) { busy3(); return; }   // оба места заняты другими
    for (const x of roster) if (!before.has(x.u) && x.u !== uid && before.size) chatSys(x.n + ' присоединился');
    for (const u of before) if (!roster.some(x => x.u === u) && u !== uid) chatSys('Игрок вышел из комнаты');
    lobbyNp = d.np === 3 ? 3 : 2;
    if (d.k !== undefined) { const k = cpuOk(d.k); if (k !== hostCpu) { if (peer.here) chatSys('Хост поставил частоту ' + cpuLabel(k)); hostCpu = k; if (!started) api().netCpu(k); } }
    if (d.dl !== undefined) { const dl = delayOk(d.dl); if (dl !== hostDelaySel) { hostDelaySel = dl; delay = dl || autoDelay(); if (peer.here) chatSys('Хост поставил задержку ввода: ' + (dl ? (dl + ' кадр. (' + (dl * 20) + ' мс)') : 'Авто')); } }
    if (d.inf !== undefined) { const inf = !!(d.inf && hasInf(pick)); if (inf !== hostInf) { hostInf = inf; if (peer.here) chatSys(inf ? 'Хост включил бесконечные жизни' : 'Хост выключил бесконечные жизни'); } }
    peer = { nick: d.n, dev: d.d, ready: !!d.r, here: true };
    clearTimeout(joinT);
    if (!wasHere) pingNow();
    render();
  }
  function busy3() {
    leave(false); api().home('');
    toPick('В этой комнате уже идёт гонка или нет мест — зайдите, когда она закончится.');
  }
  // кто-то ушёл с сервера (или пропал) в комнате на троих
  function actorGone3(a) {
    const nr = a && a.actorNr;
    if (!host) { if (nr && nr === hostA) hostGone(); return; }
    if (started) { const s = slotA.indexOf(nr); if (s > 0) dropSlot(s); }
    const r = roster.find(x => x.a === nr);
    if (r) { roster = roster.filter(x => x !== r); chatSys(r.n + ' вышел'); sendLobby(); }
    peer = { nick: roster[0] ? roster[0].n : '', dev: 'sinclair1', ready: false, here: roster.length > 0 };
    if (!started && !roster.length && st === 'ready') { st = 'lobby'; showGo(false); screenChat(false); showHud(false); open(); }
    if (!started) render();
  }
  // хост: игрок выпал посреди гонки — с кадра f его машина стоит (до него у всех те же его нажатия: сервер
  // доставляет их всем по порядку, поэтому хост, получивший больше всех, знает последний кадр)
  function dropSlot(s) {
    if (goneAt[s] !== undefined) return;
    const f = Math.max(frame, (rxMax[s] ?? -1) + 1);
    goneAt[s] = f;
    const tail = [];
    if (tin[s]) {
      for (let k = Math.max(0, f - 24); k < f; k++) {
        if (tin[s][k] !== undefined) tail.push([k, tin[s][k]]);
      }
    }
    send(EV.GONE, { s, f, n: gen, tail });
    chatSys(slotName(s) + ' выпал — его машина стоит, гонка продолжается'); api().toast(slotName(s) + ' выпал из гонки');
    if (rstVotes) rst3check();
    if (host && syncing && syncAcks) checkSyncAcks();
  }
  // рестарт на троих: предложил один — согласиться должны все остальные, кто ещё в гонке; решает хост
  const activeSlots = () => { const a = []; for (let s = 0; s < np; s++) if (goneAt[s] === undefined) a.push(s); return a; };
  function rst3(d) {
    if (d.q) {
      rstAsk = { by: d.by | 0, mine: false }; chatSys(roleName(d.by | 0) + ' хочет начать игру заново');
      if (host) rstVotes = new Set([d.by | 0]);
      if (pauseAt < 0) {
        pauseAt = Math.max(nextIn, frame); pausedBy = d.by | 0;
        send(EV.PAUSE, { f: pauseAt, by: pausedBy, n: gen });
      }
      showPause(); return;
    }
    if (!d.a) return;
    if (!d.ok) {
      rstAsk = null; rstVotes = null;
      chatSys(roleName(d.by | 0) + ' отказался начинать заново'); showGo(true); return;
    }
    chatSys(roleName(d.by | 0) + ' согласился начать заново');
    if (host && rstVotes) { rstVotes.add(d.by | 0); rst3check(); }
  }
  function rst3check() {
    if (!rstVotes || !activeSlots().every(s => rstVotes.has(s))) return;
    rstVotes = null; rstAsk = null; sendStart();
  }

  // ---------- запуск ----------
  function play() {
    if (!host || !pick || !connReady()) return;
    if (st === 'ready') { go(); return; }
    toReady(true);                                  // оба: первый кадр на паузе, «НАЧАТЬ» у хоста
  }
  function loadGame(n, useStart) {
    if (pick.plus) {
      api().plusStart(pick.plus, host ? 0 : 1, plusTempoSpeed(roomPlusTempo(!!useStart)), { noMusic: roomNoMusic(!!useStart) });
      if (roomInf(!!useStart) && typeof applyNetCheats === 'function') applyNetCheats(pick.id, api(), false);
      return;
    }          // Plus: та же игра с диска, загрузка и темп одинаковы у обоих (slot 0 хост / 1 гость)
    api().openFile(pick.t + '.' + (pick.ext || 'z80'), unb64(pick.d));
    // на троих — свой снимок: в меню игры все три водителя люди (третий на Kempston)
    const r = typeof NETREADY !== 'undefined' && ((n === 3 && NETREADY[pick.id + '_3p']) || NETREADY[pick.id]);
    if (r) api().netLoad(r);
    const prof = PROFILE[pick.id];
    if (prof && prof.patch) prof.patch(api());
    if (roomInf(!!useStart) && typeof applyNetCheats === 'function') applyNetCheats(pick.id, api(), false);
  }
  // Игра стоит на первом кадре, на паузе и затемнена — ждём, когда хост нажмёт «Начать игру».
  function stage() {
    if (!pick) return;
    if (api().closeWindows) api().closeWindows();
    stopGame(); loadGame(P3() ? (host ? rosterNp() : lobbyNp) : 2); api().netCpu(pick.plus ? 1 : roomK());
    try {
      const z = [0, 0, 0, 0, 0, 0, 0, 0, 0], d = devsOf(pick.id);
      api().applyInputs(z, z, d.a, d.b, 0);
      for (let i = 0; i < (pick.plus ? 4 : 1); i++) api().frame();
      api().present(null);
    } catch (e) { }
    staged = true; api().hold(true); if (box) box.classList.add('staged'); api().ctlRefresh();
  }
  function unstage() { if (!staged) return; staged = false; api().hold(false); if (box) box.classList.remove('staged'); api().ctlRefresh(); }
  // «Рестарт» — сразу заново с первого кадра. Запускает всегда хост (START с новым gen), гость его просит.
  function restartNet() {
    if (!started) return;
    if (host) { sendStart(); api().toast('Игра перезапущена'); }
    else { send(EV.RESET, { n: gen }); api().toast('Перезапускаю…'); }
  }
  // Первый кадр на паузе, затемнён, посреди экрана «НАЧАТЬ» (у гостя — «Игру начинает хост»).
  function toReady(tell) {
    if (tell) send(EV.READY, { n: gen, np: P3() ? rosterNp() : 2 });
    stopGame(); stage();
    st = 'ready'; askExit = false; hideAsk(); close(); showHud(true); showGo(true); screenChat(true); hudIdle();
  }
  // Проигрыш: обе машины видят флаг на одном кадре. Экран «GAME OVER» и заставку не показываем вовсе.
  function gameOver(tell) {
    if (tell) send(EV.OVER, { n: gen });
    toReady(false);
    api().toast(host ? 'Игра окончена — нажмите «НАЧАТЬ»' : 'Игра окончена — хост начнёт заново');
  }
  function go() {
    if (!host || st !== 'ready' || starting) return;
    if (!(peer.here || others() > 0)) { api().toast('Ждём второго игрока'); return; }
    delay = netDelaySel || autoDelay();
    const d = devsOf(pick.id); devA = d.a; devB = d.b;
    sendStart();
  }
  function showGo(on) {
    if (on && !goBox) { const w = $('#screenWrap'); if (!w) return; goBox = el('div'); goBox.id = 'netGo'; w.appendChild(goBox); }
    if (!goBox) return;
    if (on) {
      goBox.innerHTML = '';
      const c = el('div', 'netGoCard');
      if (started && pauseAt >= 0) {                  // пауза: сверху рестарт (с согласия второго), ниже «ПРОДОЛЖИТЬ»
        c.appendChild(el('div', 'netGoTitle', pausedBy === myRole() ? 'Вы поставили игру на паузу'
          : slotName(pausedBy) + ' поставил игру на паузу'));
        if (rstAsk && !rstAsk.mine) {
          c.appendChild(el('div', 'netGoAsk', slotName(rstAsk.by) + ' хочет начать игру заново'));
          const r = el('div', 'netGoRow');
          const y = el('button', 'netGoSmall on', 'Да, заново'); y.onclick = e => { e.stopPropagation(); answerRestart(true); };
          const n = el('button', 'netGoSmall', 'Нет'); n.onclick = e => { e.stopPropagation(); answerRestart(false); };
          r.appendChild(y); r.appendChild(n); c.appendChild(r);
        } else if (rstAsk && rstAsk.mine) c.appendChild(el('div', 'netGoAsk', G3() && np === 3 ? 'Ждём ответа остальных игроков…' : 'Ждём ответа второго игрока…'));
        else {
          const r = el('button', 'netGoSmall', 'Рестарт'); r.title = 'Начать игру заново — второй игрок должен согласиться';
          r.onclick = e => { e.stopPropagation(); askRestart(); };
          c.appendChild(r);
        }
        const b = el('button', 'netGoBtn', 'ПРОДОЛЖИТЬ'); b.title = 'Продолжить игру (Esc)';
        b.onclick = e => { e.stopPropagation(); resumeGame(true); };
        c.appendChild(b); c.appendChild(el('div', 'netGoNote', 'или Esc'));
      } else if (host) {
        const b = el('button', 'netGoBtn', 'НАЧАТЬ'); b.title = 'Начать игру (Enter)';
        b.onclick = e => { e.stopPropagation(); go(); };
        c.appendChild(b); c.appendChild(el('div', 'netGoNote', 'или Enter'));
      } else c.appendChild(el('div', 'netGoWait', 'Игру начинает хост'));
      goBox.appendChild(c);
    }
    goBox.classList.toggle('show', !!on);
  }
  function hudIdle() { hudAt = 0; updHud(); }
  // второй игрок ушёл до начала игры — хост остаётся в комнате и ждёт нового
  function peerLeft() {
    clearTimeout(startT); startT = 0; starting = false;
    if (p2p) {                                       // комнаты на сервере уже нет — ждать нового игрока негде
      const was = staged || started; leave(false); if (was) api().home('');
      toPick('Второй игрок вышел.'); return;
    }
    const failedBeforeConn = host && !peerEverReady && (peerJoinAt > 0 || !!eosP2pErr || !!(link && link.st === 'fail'));
    const failReason = eosP2pErr || rtcNote || (link && link.st === 'fail' ? link.explain() : '');
    if (peer.here) chatSys((peer.nick || 'Второй игрок') + ' вышел');
    peer = { nick: '', dev: 'sinclair1', ready: false, here: false };
    ping = 0; pings = [];
    peerJoinAt = 0; peerEverReady = false; eosP2pErr = ''; connTimeoutShown = false;
    rtcFallbackEos = false; rtcClose(false);
    if (st === 'ready') { st = 'lobby'; showGo(false); screenChat(false); showHud(false); open(); }
    if (failedBeforeConn && !netAlert) {
      const msg = 'Игрок пытался подключиться, но соединение не установилось' + (failReason ? ': ' + failReason : ' (возможен VPN, строгий NAT или обрыв связи)') + '.';
      chatSys(msg);
      showNetErr(msg);
      api().toast(msg, true);
    }
    render(); updHeadPing();
  }
  // хост ушёл — гость возвращается к списку комнат
  function hostGone(msg) {
    J('hostGone', msg || '');
    const loaded = started || staged;
    leave(false); if (loaded) api().home('');
    toPick(msg || 'Хост вышел из игры.');
  }
  // вошли в старую комнату: хоста там нет — объясняем причину
  function notFound(reason) {
    clearTimeout(joinT);
    const c = code; leave(false);
    rooms = (rooms || []).filter(r => r.name !== c);
    toPick(reason ? ('Не удалось войти в комнату: ' + reason) : 'Игра не найдена — комната уже закрыта.');
  }
  function begin() {
    if (api().closeWindows) api().closeWindows();
    clearTimeout(startT); startT = 0; starting = false; lastStallFrame = -1;
    const again = started;
    pauseAt = -1; pausedBy = -1; rstAsk = null; screenChat(false); api().hold(false);
    clearTimeout(joinT); showGo(false);
    chatSys(again ? 'Игра началась заново' : 'Игра началась');
    unstage();
    loadGame(G3pre() ? np : 2, true);
    api().netCpu(pick && pick.plus ? 1 : startK);      // после загрузки: загрузка игры сбрасывает частоту на 3.5 МГц
    if (pick && pick.id === 'plus_raven') {
      api().toast('Мышка включена: нажмите на экран игры · Esc — пауза и курсор');
    }
    frame = 0; mine = []; mine.hashAt = []; theirs = []; stalls = 0; desync = false; acc = 0;
    const zero = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < delay; i++) { mine[i] = zero; theirs[i] = zero; }
    tin = {}; goneAt = {}; rxMax = {}; rstVotes = null;
    if (G3pre()) for (let s = 0; s < np; s++) if (s !== mySlot) { tin[s] = []; for (let i = 0; i < delay; i++) tin[s][i] = zero; rxMax[s] = delay - 1; }
    const e0 = early.filter(x => (x.n | 0) === gen); early = [];
    for (const x of e0) {
      if (G3pre()) {
        const s = x.s | 0, a = tin[s];
        if (a) for (const it of x.v) if (a[it[0]] === undefined) { a[it[0]] = it[1]; if (host && it[0] > (rxMax[s] ?? -1)) rxMax[s] = it[0]; }
        continue;
      }
      for (const it of x.v) if (theirs[it[0]] === undefined) theirs[it[0]] = it[1];
    }
    clearTimeout(syncT); syncT = 0; syncTries = 0; rxState = null; syncAcks = null; syncTargetDelay = 0;
    nextIn = delay; syncing = false; waitSince = 0; peerHash = {}; stalls = 0; stallWin = 0; tuneAt = 0;
    perfAt = 0; perfN = 0; perfT = 0; stallStart = 0; stallLogged = false;
    pingAt = 0; peerAway = 0; needAt = 0; peerGoneAt = 0; peerBye = false; mode = ''; waitStart = false; peerOff = false;
    if (!(reconn && direct())) { reconn = 0; clearTimeout(reconnTry); }   // сервер ещё переподключается, а прямой канал жив — пусть дальше
    clearTimeout(redoT);
    started = true; st = 'play'; askExit = false; hideAsk(); close(); render(); showHud(true); showDrop(); netStatus(); api().ctlRefresh();
  }
  function stopGame() { clearTimeout(startT); startT = 0; starting = false; lastStallFrame = -1;
    clearTimeout(syncT); syncT = 0; syncing = false; syncTries = 0; rxState = null; syncAcks = null; syncTargetDelay = 0;
    mine = []; mine.hashAt = []; theirs = []; nextIn = 0;
    if (pauseAt >= 0) { try { api().hold(false); } catch (e) { } }   // вышли с паузы — снять затемнение паузы
    pauseAt = -1; pausedBy = -1; rstAsk = null; screenChat(false); showHud(false); showGo(false); if (rst) rst.classList.remove('show'); if (dropBox) dropBox.classList.remove('show'); if (started) { started = false; try { api().release(); api().status(''); } catch (e) { } } }

  // ---------- значок в правом верхнем углу: пинг и выход ----------
  function showHud(on) {
    if (on && !hud) {
      const wrap = $('#screenWrap'); if (!wrap) return;
      hud = el('div'); hud.id = 'netHud';
      hudKind = el('b', 'netKind', '…');                    // слева — через что идёт связь
      hudTxt = el('span', 'netPing');                         // справа — только пинг
      hudTxt.appendChild(el('i')); hudPing = el('b', '', '…'); hudTxt.appendChild(hudPing); hudTxt.appendChild(el('small', '', 'мс'));
      hud.appendChild(hudKind);
      const q = el('button'); q.id = 'netQuit'; q.title = 'Выйти из сетевой игры';
      q.innerHTML = '<svg viewBox="0 0 24 24"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/></svg><span>выйти</span>';
      q.onclick = e => { e.stopPropagation(); askStop(); };
      // «Пауза» — то же, что Esc: пауза у обоих; на паузе — «продолжить»
      pzBtn = el('button'); pzBtn.id = 'netPause';
      pzBtn.onclick = e => { e.stopPropagation(); if (pauseAt >= 0) resumeGame(true); else pauseGame(); };
      hud.appendChild(hudTxt); hud.appendChild(pzBtn); hud.appendChild(q);
      wrap.appendChild(hud);
      // кнопки «Рестарт» поверх игры больше нет: рестарт — на паузе (Esc), с согласия второго игрока
    }
    if (hud) hud.classList.toggle('show', !!on);
    if (rst) rst.classList.toggle('show', !!on && started);
    updPauseBtn();
  }
  function updPauseBtn() {
    if (!pzBtn) return;
    const p = pauseAt >= 0;
    pzBtn.style.display = started ? '' : 'none';       // на экране «НАЧАТЬ» паузы нет
    pzBtn.title = p ? 'Продолжить игру (Esc)' : 'Поставить игру на паузу у обоих (Esc)';
    pzBtn.innerHTML = p ? '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg><span>продолжить</span>'
      : '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg><span>пауза</span>';
  }
  // Значок на экране: слева плашка — через что идёт связь, справа — только пинг.
  // Пинг показывается раз в секунду и это медиана последних 5 замеров — число не скачет.
  // Временные «ждём» сюда не пишутся; настоящие беды (обрыв, перезаход) объясняет карточка посреди экрана.
  function kindNow() {
    if (netMode === 'ip') return ['IP', 'ip', 'По IP: через сервер хоста'];
    if (netMode === 'epic') {
      const dir = eosInfo && eosInfo.conn === 'direct';
      return ['Epic', dir ? 'rtc' : 'epic', P3()
        ? (dir ? 'Напрямую (Epic P2P · игра на троих)' : 'Через Epic Online Services (игра на троих)')
        : (dir ? 'Напрямую (Epic P2P)' : 'Через ретранслятор Epic')];
    }
    if (netMode === 'photon') return ['Photon', 'srv', P3() ? 'Через сервер Photon (игра на троих)' : 'Через сервер Photon'];
    if (netMode === 'rtc' && P3()) {
      if (useEosClient()) {
        const dir = eosInfo && eosInfo.conn === 'direct';
        return ['Epic', dir ? 'rtc' : 'epic', dir ? 'Напрямую (Epic P2P · игра на троих)' : 'Через Epic Online Services (игра на троих)'];
      }
      return ['Photon', 'srv', 'Через сервер Photon (игра на троих)'];
    }
    if (netMode === 'rtc' && rtcFallbackEos) {
      const dir = eosInfo && eosInfo.conn === 'direct';
      return ['Epic', dir ? 'rtc' : 'epic', dir ? 'Напрямую (Epic P2P · запас после WebRTC)' : 'Через ретранслятор Epic (запас после WebRTC)'];
    }
    if (netMode === 'rtc') return ['WebRTC', direct() ? 'rtc' : 'fb', direct() ? (p2pViaEos ? 'Напрямую (WebRTC), Epic отключён' : 'Напрямую (WebRTC), Photon отключён') : 'Напрямую (WebRTC): нет ответа от второго'];
    return ['Photon', 'srv', 'Через сервер Photon'];
  }
  const pingMed = () => { if (!pings.length) return 0; const a = pings.slice().sort((x, y) => x - y); return a[a.length >> 1]; };
  const pingQuality = ms => !ms ? '' : ms <= 60 ? 'good' : ms <= 110 ? 'mid' : ms <= 170 ? 'warm' : 'bad';
  function updHeadPing() {
    const elP = $('#netHeadPing'), elV = $('#netHeadPingVal');
    if (!elP || !elV) return;
    const connected = inRoom() && (peer.here || others() > 0) && (netMode !== 'rtc' || p2p || rtcFallbackEos || P3());
    const pm = pingMed() || ping;
    if (!connected || !pm) { elP.classList.remove('show'); elP.dataset.q = ''; return; }
    elV.textContent = String(pm);
    elP.dataset.q = pingQuality(pm);
    elP.title = 'Пинг: ' + pm + ' мс · задержка ввода ' + delay + ' кадр.';
    elP.classList.add('show');
  }
  function updHud(waited, force) {
    if (!hud) return;
    const now = performance.now(); if (!force && now - hudAt < 250) return; hudAt = now;
    const K = kindNow();
    if (hudKind.textContent !== K[0]) hudKind.textContent = K[0];
    if (hudKind.dataset.k !== K[1]) { hudKind.dataset.k = K[1]; pingShown = 0; }
    const trouble = mode || waitStart || peerGoneAt || (reconn && !direct()) || syncing || (p2p && !direct());
    if (trouble || force || now - pingShown >= 1000) {
      pingShown = now;
      const v = trouble ? '—' : pingMed() ? String(pingMed()) : '…';
      if (hudPing.textContent !== v) hudPing.textContent = v;
    }
    const pm = pingMed();
    hud.dataset.q = mode === 'down' ? 'bad' : trouble ? 'mid' : pingQuality(pm);
    hud.title = K[2] + '\n' + pathLong().replace(/^Связь: /, '') + '\n' + (host ? 'Игрок 1' : 'Игрок 2') + ' · задержка ввода ' + delay + ' кадр. (' + (startDelaySel ? 'вручную' : 'авто') + ')';
    updHeadPing();
  }

  // ---------- «Вы точно хотите прервать сетевую игру?» ----------
  // Окно «Вы точно…?» поверх всего: вопрос, пояснение, кнопка «да» и что она делает. Esc — отмена, Enter — да.
  let askAction = null;
  function ask(q, note, yes, action) {
    if (!askBox) {
      askBox = el('div'); askBox.id = 'netConfirm';
      askBox.onclick = e => { if (e.target === askBox) hideAsk(); };
      askBox.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true);
      ($('#app') || document.body).appendChild(askBox);
    }
    askBox.innerHTML = '';
    const c = el('div', 'card');
    c.appendChild(el('div', 'netQ', q));
    if (note) c.appendChild(el('div', 'note', note));
    const r = el('div', 'netExit');
    const y = el('button', 'netOut on'); y.textContent = yes; y.onclick = confirmAsk;
    const n = el('button', 'netOut'); n.textContent = 'Отмена'; n.onclick = hideAsk;
    r.appendChild(n); r.appendChild(y); c.appendChild(r); askBox.appendChild(c);
    askAction = action;
    askBox.classList.add('show');
  }
  function confirmAsk() { const a = askAction; hideAsk(); if (a) a(); }
  function askStop() {
    if (!inRoom()) { back(); return; }
    ask('Вы точно хотите прервать сетевую игру?', 'Второй игрок тоже выйдет из игры. Вы вернётесь к списку сетевых игр.', 'Прервать', abort);
  }
  // Из списка сетевых игр — уже наружу, в главное меню: только после подтверждения.
  function askQuit() {
    ask('Выйти из игры по сети?', 'Вы вернётесь в главное меню.', 'Выйти', () => {
      if (netMode === 'ip' && ipRole === 'host') ipStopHost(true);
      close();
      if (lbc && st === 'pick') dropClient();
    });
  }
  // Esc и крестик окна: шаг назад. Пароль → список; комната → список; список → «Выйти из игры по сети?».
  function back() {
    if (asking()) { hideAsk(); return; }
    if (clrPop && clrPop.classList.contains('show')) { closeClrPop(); return; }
    if (modeMenu && modeMenu.classList.contains('show')) { closeModeMenu(); return; }
    if (st === 'pick' && catalogQuery && document.activeElement && document.activeElement.id === 'netSearch') {
      catalogQuery = '';
      const si = $('#netSearch'); if (si) si.value = '';
      if ($('#netGrid')) fillGames();
      return;
    }
    if (st === 'pwd') { st = 'pick'; render(); return; }
    if (st === 'ask') { pendingJoin = null; st = 'pick'; render(); refreshRooms(); return; }
    if (st === 'wait') { leave(true); toPick(''); return; }
    if (st === 'lobby') { ask('Выйти в меню с играми?', 'Вы покинете комнату' + (peer.here ? ', второй игрок останется без вас.' : '.'), 'Выйти', () => { leave(true); toPick(''); }); return; }
    if (st === 'play' || st === 'ready') { close(); return; }      // окно открыли посреди игры — обратно в игру
    askQuit();
  }
  // После выхода из комнаты, конца игры или обрыва — к списку сетевых игр, а не в главное меню.
  function toPick(msg) {
    st = 'pick';
    if (pick) {
      if (pick.plus) { catalogLetter = 'Plus'; catalogQuery = ''; }
      else if (!filteredGames().some(g => g.id === pick.id)) { catalogLetter = 'ALL'; catalogQuery = ''; }
      pendingCenterPick = true;
    }
    if (msg) {
      clearNetErrTimers();
      netAlertSeq++;
      netAlertFading = false;
      netAlert = String(msg).trim();
    } else {
      clearNetErr();
    }
    open();
    if (netAlert) scheduleNetErrAutoHide();
    if (msg) api().toast(msg, /Не удалось|прервана|Ошибка|переполнен|не найдена|не установилось|не вышло/i.test(msg), 1000);
  }
  function hideAsk() { if (askBox) askBox.classList.remove('show'); askAction = null; }
  const asking = () => !!askBox && askBox.classList.contains('show');

  const active = () => started || staged;

  function tick(dt) {
    if (!started || starting) return;  // первый кадр на паузе или фаза выравнивания старта — ждём begin()
    const A = api();
    if (syncing) { perfAt = 0; updHud(false); return; }
    if ((reconn && !direct()) || mode || waitStart || peerGoneAt) {   // переподключаемся / перезаходим / ждём второго — машина стоит
      perfAt = 0; stallStart = 0;
      updHud(true);
      if (reconn && dropBox && !dropBox.classList.contains('show') && performance.now() - reconn > 1200) showDrop();
      const nn = $('#netDropNote');
      if (nn && reconn && dropBox && dropBox.dataset.why === 'reconn')
        nn.textContent = 'Пытаюсь вернуться в игру сам… ещё ' + Math.max(0, Math.ceil((RECONN_MS - (performance.now() - reconn)) / 1000)) + ' с';
      if (nn && peerGoneAt && dropBox && dropBox.dataset.why === 'peer')
        nn.textContent = 'Ждём, пока он перезайдёт (' + Math.floor((performance.now() - peerGoneAt) / 1000) + ' с). Игра начнётся заново.';
      return;
    }

    // Свои нажатия записываем на КАЖДЫЙ будущий кадр без пропусков.
    // Дырка в этом ряду означала бы, что второй навсегда застрял в ожидании.
    // на паузе свои нажатия дальше кадра паузы не пишем — второй без них дальше не уйдёт
    const my = A.localInput(), target = pauseAt >= 0 ? Math.min(frame + delay, pauseAt - 1) : frame + delay;
    if (nextIn <= target) {
      const batch = [];
      for (let f = Math.max(0, nextIn - 3); f < nextIn; f++) if (mine[f]) batch.push([f, mine[f]]);
      while (nextIn <= target) { mine[nextIn] = my; batch.push([nextIn, my]); nextIn++; }
      sendIn(batch);
    }
    if (!pingAt || performance.now() - pingAt > 1000) { pingAt = performance.now(); send(EV.PING, { t: pingAt }); }

    acc += dt; const fms = 1000 / (A.fps ? A.fps() : 50); let n = 0, waited = false;
    const sm = A.smooth();
    const onPause = () => pauseAt >= 0 && frame >= pauseAt;
    while (acc >= fms && n < 4) {
      if (onPause()) { acc = 0; break; }                 // дошли до кадра паузы — стоим
      if (G3() ? missing3(frame) >= 0 : theirs[frame] === undefined) {
        waited = true; stalls++;
        if (lastStallFrame !== frame) { lastStallFrame = frame; stallWin++; }
        // Не копим лишний запас времени в acc во время ожидания — иначе после прихода пакета снова убежим вперёд
        if (acc > fms) acc = fms;
        break;
      }
      acc -= fms;
      const P = G3() ? prof3() : devsOf(pick.id);
      const inputFor = (inp, slot) => gameInput(inp, P.alt?.[slot], P.rawKeys, P.extraKeys?.[slot]);
      if (G3()) {
        const q = s => inOf(s, frame);
        A.applyInputs(inputFor(q(0), 0), inputFor(q(1), 1), devA, devB, frame, null,
          np === 3 ? inputFor(q(2), 2) : undefined, devC);
      } else {
        const p1 = host ? mine[frame] : theirs[frame], p2 = host ? theirs[frame] : mine[frame];
        A.applyInputs(inputFor(p1, 0), inputFor(p2, 1), devA, devB, frame);
      }
      A.frame();
      if (startInf && frame > 0 && frame % 30 === 0 && typeof applyNetCheats === 'function') applyNetCheats(pick.id, A, true);
      A.audioPush();
      // У части игр конец раунда определяется по надписи в экранной памяти.
      const ended = P.over?.(A.peek) || pick.endScreens?.some(pattern => pattern.every(([offset, value]) => A.screenByte(offset) === value));
      if (ended) { gameOver(true); return; }
      if (sm) sm.push(A.fb());
      if (frame % 60 === 0) {
        const h = A.hash(); mine.hashAt[frame] = h; send(EV.HASH, G3() ? { f: frame, h: h, n: gen, s: mySlot } : { f: frame, h: h, n: gen });
        if (G3() ? hashBad3(frame, h) : (peerHash[frame] !== undefined && peerHash[frame] !== h)) { onDesync(); return; }
      }
      if (frame > 300) {
        delete mine[frame - 300]; delete theirs[frame - 300]; delete mine.hashAt[frame - 300]; delete peerHash[frame - 300];
        if (G3()) for (const s in tin) { delete tin[s][frame - 300]; delete peerHash[(frame - 300) * 4 + (+s)]; }
      }
      frame++; n++;
    }
    if (acc > 400) acc = 0;
    if (n) A.present(sm);
    else if (pauseAt < 0 && A.plusOn && A.plusOn()) A.present(null);   // Plus рисует промежуточные кадры на каждую отрисовку окна

    // Раз в 10 с: игра шла заметно медленнее 50 кадров/с — в журнал, не чаще раза в минуту.
    // Мало отрисовок окна — тормозит сам этот ПК; отрисовок хватает — ждали нажатий второго игрока.
    {
      const t = performance.now();
      if (pauseAt >= 0) { perfAt = 0; stallStart = 0; }  // пауза — не тормоза и не обрыв
      perfN += n; perfT++;
      if (!perfAt) { perfAt = t; perfN = 0; perfT = 0; }
      else if (t - perfAt >= 10000) {
        const sec = (t - perfAt) / 1000, fps = perfN / sec, draws = perfT / sec;
        if (fps < 40 && t - perfLogAt > 60000) {
          perfLogAt = t;
          NLOG('игра шла ' + fps.toFixed(0) + ' кадр/с вместо 50: ' + (draws < 45
            ? 'окно этого ПК успевает обновляться только ' + draws.toFixed(0) + ' раз/с (медленная отрисовка)'
            : 'ждали нажатий второго игрока (связь или его ПК)'));
        }
        perfAt = t; perfN = 0; perfT = 0;
      }
      // stallStart — когда игра последний раз продвинулась; 3 с без нового кадра — в журнал (один раз за остановку)
      if (n && stallLogged) NLOG('игра пошла дальше после остановки в ' + ((t - stallStart) / 1000).toFixed(1) + ' с');
      if (n || !stallStart) { stallStart = t; stallLogged = false; }
      else if (!stallLogged && t - stallStart > 3000) { stallLogged = true; NLOG('больше 3 с нет нажатий второго игрока, игра стоит', true); }
    }

    // Задержка ввода: если хост выбрал вручную — держим строго её; в режиме Авто мягко держимся около autoDelay()
    // (без разгона на 144 Гц и без «накрутки» хосту до 12 кадров за ожидание чужой фазы).
    const now = performance.now();
    if (pauseAt >= 0) tuneAt = now;                       // на паузе задержку не трогаем
    if (startDelaySel > 0) {
      delay = startDelaySel;
      stallWin = 0;
    } else if (!tuneAt) tuneAt = now;
    else if (now - tuneAt > 1000) {
      tuneAt = now;
      const want = autoDelay();
      if (delay < want) delay++;
      else if (stallWin >= 6 && delay < Math.min(8, want + 2)) delay++;
      else if (stallWin <= 1 && delay > want) delay--;
      stallWin = 0;
    }

    if (waited) {               // долго ждём — повторяем свои нажатия, вдруг потерялись
      if (!waitSince) waitSince = performance.now();
      // и просим у второго его нажатия с нужного кадра (быстрое восстановление при потере UDP-пакета)
      if (performance.now() - waitSince > 60 && performance.now() - needAt > 120) {
        needAt = performance.now();
        if (G3()) { for (let s = 0; s < np; s++) if (s !== mySlot && (goneAt[s] === undefined || frame < goneAt[s]) && tin[s] && tin[s][frame] === undefined) send(EV.NEED, { f: frame, s }); }
        else send(EV.NEED, { f: frame });
      }
      else if (performance.now() - waitSince > 1200) {
        waitSince = performance.now();
        const batch = [];
        for (let f = frame; f <= frame + delay; f++) if (mine[f]) batch.push([f, mine[f]]);
        if (batch.length) sendIn(batch);
      }
    } else waitSince = 0;

    updHud(waited);
  }

  // ---------- выравнивание после расхождения ----------
  function armSyncTimeout() {
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      syncT = 0;
      if (!started || !syncing) return;
      if (++syncTries > 3) {
        NLOG('выравнивание не удалось после повторных попыток на кадре ' + frame);
        say('Не удалось выровнять состояние.');
        if (host) resumeAt(frame, syncTargetDelay || delay);
        else { syncing = false; desync = false; rxState = null; }
        return;
      }
      NLOG('таймаут выравнивания состояния на кадре ' + frame + ' — повторяю (' + syncTries + ')');
      if (host) sendState();
      else { rxState = null; send(EV.STATE, { ask: 1, n: gen }); armSyncTimeout(); }
    }, 6000);
  }
  function checkSyncAcks() {
    if (!host || !syncing) return;
    if (G3()) {
      if (!syncAcks || !activeSlots().every(s => syncAcks.has(s))) return;
    }
    resumeAt(frame, syncTargetDelay || delay);
  }
  function onDesync() {
    if (syncing) return;
    syncing = true; desync = true; syncTries = 0;
    NLOG('машины разошлись на кадре ' + frame + ', выравниваю');
    say('Машины разошлись, выравниваю…');
    if (host) sendState(); else { send(EV.STATE, { ask: 1, n: gen }); armSyncTimeout(); }
  }
  function sendState() {
    syncSeq++;
    const sq = syncSeq, dly = delay;
    syncTargetDelay = dly;
    syncLastSentGen = gen; syncLastSentFrame = frame; syncLastSentAt = performance.now();
    if (G3()) syncAcks = new Set([mySlot]); else syncAcks = null;
    let s;
    try { s = api().netSave(); } catch (e) {
      NLOG('ошибка netSave при выравнивании: ' + (e && e.message || e));
      say('Не удалось сохранить состояние.');
      syncing = false; clearTimeout(syncT); syncT = 0; return;
    }
    const n = Math.ceil(s.length / CHUNK);
    for (let i = 0; i < n; i++) send(EV.STATE, { f: frame, i: i, t: n, c: s.slice(i * CHUNK, (i + 1) * CHUNK), d: dly, n: gen, sq: sq });
    armSyncTimeout();
    if (G3()) checkSyncAcks();
  }
  function resumeAt(f, syncDelay) {
    clearTimeout(syncT); syncT = 0; syncTries = 0;
    if (syncDelay >= 1 && syncDelay <= 8) delay = syncDelay | 0;
    const zero = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    frame = f; mine = []; mine.hashAt = []; theirs = []; peerHash = {}; rxState = null; rxMax = {}; syncAcks = null; syncTargetDelay = 0;
    for (let i = f; i < f + delay; i++) { mine[i] = zero; theirs[i] = zero; }
    if (G3()) for (const s in tin) { tin[s] = []; for (let i = f; i < f + delay; i++) tin[s][i] = zero; rxMax[s] = f + delay - 1; }
    nextIn = f + delay; acc = 0; syncing = false; desync = false; waitSince = 0;
  }

  // ---------- окно ----------
  function build() {
    box = el('div', 'pywebview-drag-region'); box.id = 'netSheet';
    const card = el('div', 'card');
    const head = document.createElement('header'); head.className = 'pywebview-drag-region';
    head.appendChild(el('h2', '', 'Игра по сети'));
    const nw = el('div', 'netNickWrap');
    const nb = el('div', 'netNickBox'); nb.id = 'netNickBox'; nb.title = 'Ваше имя в сетевой игре';
    const cb = el('button', 'netNickClrBtn'); cb.id = 'netNickClrBtn'; cb.type = 'button'; cb.title = 'Выбрать цвет ника в чате';
    const dot = el('i'); dot.id = 'netNickDot'; dot.dataset.nc = String(nickColor);
    cb.appendChild(dot); cb.appendChild(el('span', '', 'Имя'));
    cb.addEventListener('pointerdown', e => e.stopPropagation());
    cb.onclick = e => { e.stopPropagation(); toggleClrPop(); };
    nb.appendChild(cb);
    const nk = el('input'); nk.id = 'netNickInp'; nk.type = 'text'; nk.maxLength = 20;
    nk.placeholder = 'Игрок'; nk.autocomplete = 'off'; nk.spellcheck = false;
    nk.oninput = () => {
      const v = nk.value.slice(0, 20).trim();
      nick = v || makeNick();
      if (v) saveNick();
      updClrPrev();
    };
    nk.onblur = () => {
      const v = nk.value.slice(0, 20).trim();
      nick = v || makeNick();
      saveNick();
      nk.value = nick;
      hubPushStatus(false);
    };
    nk.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); nk.blur(); } };
    nb.appendChild(nk);
    clrPop = el('div', 'netClrPop'); clrPop.id = 'netClrPop';
    clrPop.addEventListener('pointerdown', e => e.stopPropagation());
    nw.appendChild(nb); nw.appendChild(clrPop);
    head.appendChild(nw);
    head.appendChild(el('div', 'sp pywebview-drag-region'));
    const hp = el('div', 'netHeadPing'); hp.id = 'netHeadPing';
    hp.appendChild(el('span', '', 'Ping'));
    const hpv = el('b', '', ''); hpv.id = 'netHeadPingVal';
    hp.appendChild(hpv);
    head.appendChild(hp);
    const mb = el('button', 'netModeBtn'); mb.id = 'netModeBtn';                  // способ связи
    mb.onclick = e => { e.stopPropagation(); toggleModeMenu(); };
    head.appendChild(mb);
    modeMenu = el('div', 'menu'); modeMenu.id = 'netModeMenu';
    modeMenu.addEventListener('pointerdown', e => e.stopPropagation());
    head.appendChild(modeMenu);
    const ns = el('div', 'netStat'); ns.id = 'netStat'; ns.appendChild(el('i')); ns.appendChild(el('span', '', ''));
    head.appendChild(ns);                            // статус в заголовке — виден всегда
    const x = el('button', 'mini'); x.innerHTML = '<svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>';
    x.title = 'Закрыть';
    x.onclick = () => { if (st === 'play') askStop(); else back(); };   // как Esc: шаг назад; посреди игры — «прервать?»
    head.appendChild(x);
    const body = el('div', 'body'); body.id = 'netBody';
    // в комнате справа от неё — чат (колонку видно только в лобби, см. render)
    const row = el('div', 'netRow'), side = el('div'); side.id = 'netChatCol';
    row.appendChild(body); row.appendChild(side);
    card.appendChild(head); card.appendChild(row); box.appendChild(card);
    ($('#app') || document.body).appendChild(box);
  }

  function closeClrPop() { if (clrPop) clrPop.classList.remove('show'); }
  function updClrPrev() {
    const p = $('#netClrPrev'); if (p) { p.textContent = nick || makeNick(); p.dataset.nc = String(nickColor); }
    const d = $('#netNickDot'); if (d) d.dataset.nc = String(nickColor);
    const nk = $('#netNickInp'); if (nk) nk.dataset.nc = String(nickColor);
  }
  function setNickColor(idx) {
    nickColor = Math.max(0, Math.min(NICK_COLOR_CNT - 1, idx | 0));
    lsSet('zx.nickcolor', String(nickColor));
    updClrPrev();
    closeClrPop();
    hubPushStatus(true);
    hubRenderPop();
  }
  function toggleClrPop() {
    if (!clrPop) return;
    if (clrPop.classList.contains('show')) { closeClrPop(); return; }
    closeModeMenu();
    clrPop.innerHTML = '';
    const hd = el('div', 'netClrHead');
    hd.appendChild(el('span', '', 'Цвет ника'));
    const pv = el('span', 'netClrPrev', nick || makeNick()); pv.id = 'netClrPrev'; pv.dataset.nc = String(nickColor);
    hd.appendChild(pv);
    clrPop.appendChild(hd);
    const grid = el('div', 'netClrGrid');
    for (let i = 0; i < NICK_COLOR_CNT; i++) {
      const sw = el('button', 'netClrSw' + (i === nickColor ? ' on' : ''));
      sw.type = 'button'; sw.dataset.nc = String(i);
      sw.onclick = e => { e.stopPropagation(); setNickColor(i); };
      grid.appendChild(sw);
    }
    clrPop.appendChild(grid);
    clrPop.classList.add('show');
  }

  function nickUpd() {
    const nb = $('#netNickBox'), nk = $('#netNickInp');
    if (!nb || !nk) return;
    if (!nick) nick = makeNick();
    const lock = inRoom();
    nb.classList.toggle('lock', lock);
    nk.disabled = lock;
    nb.title = lock ? 'Имя можно сменить, выйдя из комнаты' : 'Ваше имя в сетевой игре';
    if (document.activeElement !== nk) nk.value = nick;
    updClrPrev();
  }

  function fillGames() {
    const grid = $('#netGrid');
    if (!grid) return;
    const list = filteredGames();
    if (pick && (!list.some(g => g.id === pick.id) || pick.wip)) pick = null;
    grid.innerHTML = '';
    if (!list.length) {
      grid.appendChild(el('div', 'netGridEmpty', 'Ничего не найдено'));
    } else {
      for (const g of list) {
        const wip = !!g.wip;
        const on = !wip && !!(pick && pick.id === g.id);
        const c = el('button', 'netCard' + (on ? ' on' : '') + (wip ? ' wip' : ''));
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
        const im = el('div', 'netPic'); im.style.backgroundImage = 'url(data:image/png;base64,' + g.ic + ')';
        if (wip) {
          c.disabled = true;
          c.title = 'В разработке';
          im.appendChild(el('span', 'netWipTag', 'В разработке'));
        } else {
          c.onclick = () => {
            pick = g;
            for (const card of grid.querySelectorAll('.netCard.on')) { card.classList.remove('on'); card.setAttribute('aria-pressed', 'false'); }
            c.classList.add('on'); c.setAttribute('aria-pressed', 'true');
            const b1 = $('#netCreateBtn');
            if (b1) { b1.disabled = false; b1.className = 'ib on'; }
            c.focus({ preventScroll: true });
          };
        }
        c.appendChild(im); c.appendChild(el('div', 'netName', g.t));
        grid.appendChild(c);
      }
    }
    const b1 = $('#netCreateBtn');
    if (b1) { b1.disabled = !pick; b1.className = 'ib' + (pick ? ' on' : ''); }
    const clr = $('#netSearchClr');
    if (clr) clr.classList.toggle('show', !!catalogQuery);
    const alpha = $('#netAlphabet');
    if (alpha) alpha.classList.toggle('searching', !!catalogQuery.trim() && catalogLetter !== 'Plus');
  }

  // Управление: у обоих Kempston. Клавиши можно переназначить прямо здесь, как на стартовом экране.
  function ctlNote(body) {
    body.appendChild(el('div', 'sec', 'Управление'));
    const k = api().kempKeys(), line = el('div', 'netKeysLine');
    if (api().renderNetKeys) {
      api().renderNetKeys(line);
    } else {
      const K = k.keys, chip = t => el('span', 'kbd', t), lab = t => el('b', 'rl', t);
      let blocks = 0; for (const a of ['up', 'left', 'down', 'right']) blocks = Math.max(blocks, K[a].length);
      const n = Math.max(blocks, K.fire.length, K.turbo.length);
      for (let i = 0; i < n; i++) {
        if (i) line.appendChild(document.createTextNode(' или '));
        for (const a of ['up', 'left', 'down', 'right']) if (K[a][i]) line.appendChild(chip(K[a][i]));
        if (K.fire[i]) { line.appendChild(lab('огонь')); line.appendChild(chip(K.fire[i])); }
        if (K.turbo[i]) { line.appendChild(lab('турбо')); line.appendChild(chip(K.turbo[i])); }
      }
    }
    body.appendChild(line);
    const P = pick && devsOf(pick.id);
    const extra = [];
    if (k.pad) extra.push('Геймпад: крестовина или стик — движение, A — огонь.');
    if (P && P.alt) extra.push('Пробел' + (k.pad ? ' или B на геймпаде' : '') + ' — ' + (P.altLabel || 'переключение оружия') + '.');
    P?.extraKeys?.forEach((keys, slot) => extra.push('Игрок ' + (slot + 1) + ' — дополнительные клавиши ' + keys.join(', ') + '.'));
    if (extra.length) body.appendChild(el('div', 'note', extra.join(' ')));
  }

  // ---------- фоновый просмотр комнат второго транспорта (единый список Epic + WebRTC/Photon) ----------
  function peekDrop() {
    const c = peekC; peekC = null; peekKind = ''; peekRooms = [];
    if (c) {
      c.onStateChange = () => { }; c.onRoomListUpdate = () => { }; c.onRoomList = () => { }; c.onError = () => { };
      try { c.disconnect(); } catch (e) { }
    }
  }
  function peekSync() {
    if (st !== 'pick' || !isOpen() || netMode === 'ip') { if (peekC || peekRooms.length) peekDrop(); return; }
    const want = useEosClient() ? (window.Photon ? 'photon' : '') : (pyNet() ? 'epic' : '');
    if (!want) { if (peekC || peekRooms.length) peekDrop(); return; }
    if (peekKind && peekKind !== want) peekDrop();
    if (want === 'epic') {
      if (!eosPort) {
        if (!eosProm) eosEnsure().then(p => { if (p && st === 'pick' && isOpen() && !useEosClient() && netMode !== 'ip') peekSync(); });
        return;
      }
      if (!peekC) {
        const c = new ZXWsClient('ws://127.0.0.1:' + eosPort);
        peekC = c; peekKind = 'epic';
        c.onRoomListUpdate = () => { if (peekC === c) { peekRooms = c.availableRooms(); updRooms(); } };
        c.onStateChange = s => {
          if (peekC !== c) return;
          if (s === ZXWsClient.State.Disconnected || s === ZXWsClient.State.Error) { peekC = null; peekKind = ''; peekRooms = []; updRooms(); }
        };
        c.connectToRegionMaster();
      } else if (peekC.state() === ZXWsClient.State.JoinedLobby) {
        peekRooms = peekC.availableRooms();
        updRooms();
      }
    } else if (want === 'photon') {
      const P = window.Photon; if (!P) return;
      const PS = P.LoadBalancing.LoadBalancingClient.State;
      if (!peekC) {
        const c = new P.LoadBalancing.LoadBalancingClient(P.ConnectionProtocol.Wss, APP_ID, '1.0');
        peekC = c; peekKind = 'photon';
        c.onRoomListUpdate = () => { if (peekC === c) { peekRooms = c.availableRooms(); updRooms(); } };
        c.onRoomList = c.onRoomListUpdate;
        c.onStateChange = s => {
          if (peekC !== c) return;
          if (s === PS.Disconnected || s === PS.Error) { peekC = null; peekKind = ''; peekRooms = []; updRooms(); }
        };
        c.connectToRegionMaster(REGION);
      } else if (peekC.state() === PS.JoinedLobby) {
        peekRooms = peekC.availableRooms();
        updRooms();
      }
    }
  }

  // список открытых комнат: обновляется сам, листается (объединяет WebRTC/Photon и Epic)
  function fillRooms(list) {
    list.innerHTML = '';
    const primarySrc = netMode === 'ip' ? 'ip' : useEosClient() ? 'epic' : 'photon';
    const merged = [];
    const seen = new Set();
    const pushRooms = (arr, src) => {
      for (const r of (arr || [])) {
        const game = r.getCustomProperty && gameById(r.getCustomProperty('g'));
        if (!game || r.getCustomProperty('v') !== roomVersion(game)) continue;
        const pc = r.playerCount | 0;
        if (pc < 1 || pc >= (game.players === 3 ? 3 : 2)) continue;
        const key = src + ':' + r.name;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push({ r, src, game });
      }
    };
    pushRooms(rooms, primarySrc);
    if (netMode !== 'ip' && peekKind && peekKind !== primarySrc) pushRooms(peekRooms, peekKind);
    if (!merged.length) list.appendChild(el('div', 'note', netMode === 'ip'
      ? (!ipUrl() ? 'Введите адрес хоста и нажмите «Подключиться».' : lbc && lbc.isConnectedToMaster() ? 'Хост ещё не создал комнату — список обновляется сам.' : 'Подключаюсь к хосту…')
      : useEosClient()
      ? (eosErr ? '✗ ' + eosErr : lbc && lbc.isConnectedToMaster() ? 'Пока никто не играет — список обновляется сам.' : 'Подключаюсь к Epic Online Services…')
      : (lbc && lbc.isConnectedToMaster() ? 'Пока никто не играет — список обновляется сам.'
        : lastErr ? '✗ Нет связи с сервером Photon (' + lastErr + ') — переподключаюсь…' : 'Подключаюсь к серверу Photon…')));
    for (const item of merged) {
      const r2 = item.r, g = item.game, prot = r2.getCustomProperty('p');
      const rt = roomTransport(r2, item.src, g);
      const targetMode = rt.mode, isRtcOnEos = rt.viaEos;
      const row = el('button', 'netRoom');
      const im = el('div', 'netRoomPic'); if (g) im.style.backgroundImage = 'url(data:image/png;base64,' + g.ic + ')';
      row.appendChild(im);
      row.appendChild(el('div', 'netName', (r2.getCustomProperty('n') || 'Игрок') + ' · ' + (g ? g.t : '?')));
      row.appendChild(el('div', 'netNote', (prot ? 'с паролем · ' : '') + 'игроков ' + r2.playerCount + ' из ' + (g && g.players === 3 ? 3 : 2)));
      if (item.src !== 'ip') {
        const tag = el('span', 'netRoomTag', targetMode === 'rtc' ? 'WebRTC' : targetMode === 'epic' ? 'Epic' : 'Photon');
        tag.dataset.k = targetMode === 'rtc' ? 'rtc' : targetMode === 'epic' ? 'epic' : 'srv';
        row.appendChild(tag);
      }
      row.onclick = () => { pick = g; joinRoom(r2.name, prot, targetMode, isRtcOnEos); };
      list.appendChild(row);
    }
  }
  function updRooms() { const l = $('#netRoomsList'); if (l && st === 'pick') fillRooms(l); updIpNote(); modeBtnUpd(); }
  // пока открыт список — держим связь с сервером и обновляем комнаты
  function roomTick() {
    if (st !== 'pick' || !isOpen()) { if (peekC) peekDrop(); return; }
    peekSync();
    if (netMode === 'ip' ? !ipUrl() : useEosClient() ? !pyNet() : !window.Photon) return;
    const S = ST();
    let s0 = null; try { s0 = lbc ? lbc.state() : null; } catch (e) { }
    if (!lbc || s0 === S.Disconnected || s0 === S.Error) {
      if (lbc) dropClient();
      connect(() => { if (lastErr && log && /Ошибка связи|Не получилось/.test(log.textContent)) say(''); lastErr = ''; rooms = lbc.availableRooms ? lbc.availableRooms() : []; updRooms(); }, true);
      return;
    }
    if (s0 === S.JoinedLobby) { rooms = lbc.availableRooms ? lbc.availableRooms() : []; updRooms(); }
  }
  function refreshRooms() { roomTick(); for (const t of [700, 1600, 3200]) setTimeout(roomTick, t); }
  setInterval(roomTick, 2500);

  function restoreNetGridScroll(centerPick) {
    const grid = $('#netGrid');
    if (!grid || !isOpen()) return;
    const card = pick && grid.querySelector('.netCard.on');
    if (card) {
      const gRect = grid.getBoundingClientRect();
      if (gRect.height > 0) {
        grid.scrollTop = catalogScroll;
        const cRect = card.getBoundingClientRect();
        const visible = cRect.top >= gRect.top + 4 && cRect.bottom <= gRect.bottom - 4;
        if (centerPick || !visible) {
          const targetTop = grid.scrollTop + (cRect.top - gRect.top) - Math.round((gRect.height - cRect.height) / 2);
          grid.scrollTop = Math.max(0, targetTop);
          catalogScroll = grid.scrollTop;
        }
        return;
      }
    }
    grid.scrollTop = catalogScroll;
  }

  function render() {
    if (cpuDrag) { renderLater = true; return; }
    if (!box) build();
    const body = $('#netBody');
    const priorGrid = body.querySelector('.netGrid');
    if (priorGrid && isOpen()) catalogScroll = priorGrid.scrollTop;
    body.innerHTML = '';
    body.classList.toggle('pick', st === 'pick');
    const inLobby = st === 'lobby';
    const inPick = st === 'pick';
    box.classList.toggle('room', inLobby);
    box.classList.toggle('hub', inPick);
    if (inLobby) chatMount($('#netChatCol'));
    else if (inPick) hubMount($('#netChatCol'));
    hubPushStatus(false);

    // Понятная заметная плашка причины ошибки/сбоя соединения (во 2-м окне ввода пароля новой комнаты не показывается)
    if (st !== 'pwd') {
      const errBan = el('div', 'netErr' + (netAlert ? ' show' : '') + (netAlert && netAlertFading ? ' fade' : '')); errBan.id = 'netErrBanner';
      const errTx = el('span', 'netErrTx', netAlert); errTx.id = 'netErrText';
      const errX = el('button', 'netErrX', '×'); errX.type = 'button'; errX.title = 'Скрыть'; errX.onclick = clearNetErr;
      errBan.appendChild(errTx); errBan.appendChild(errX);
      body.appendChild(errBan);
    }

    if (st === 'pick') {
      if (netMode === 'ip') ipBlock(body);
      const showGames = netMode !== 'ip' || (ipRole === 'host' && ipInfo && ipInfo.running);
      const showRooms = netMode !== 'ip' || ipRole === 'guest';
      if (showGames) {
      const gh = el('div', 'netGamesHead');
      gh.appendChild(el('div', 'sec', 'Игра для сети'));
      const sw = el('div', 'netSearchWrap');
      const si = el('input', 'catSearch netSearch'); si.id = 'netSearch'; si.type = 'search';
      si.placeholder = 'Поиск игры…'; si.autocomplete = 'off'; si.spellcheck = false; si.value = catalogQuery;
      si.oninput = () => { catalogQuery = si.value; const g = $('#netGrid'); if (g) g.scrollTop = 0; fillGames(); };
      const clr = el('button', 'netSearchClr' + (catalogQuery ? ' show' : ''), '×');
      clr.id = 'netSearchClr'; clr.type = 'button'; clr.title = 'Очистить поиск';
      clr.onclick = () => { catalogQuery = ''; si.value = ''; const g = $('#netGrid'); if (g) g.scrollTop = 0; fillGames(); si.focus(); };
      sw.appendChild(si); sw.appendChild(clr); gh.appendChild(sw);
      body.appendChild(gh);
      const alphabet = el('div', 'netAlphabet'); alphabet.id = 'netAlphabet';
      alphabet.setAttribute('role', 'group');
      alphabet.setAttribute('aria-label', 'Фильтр игр по букве');
      for (const letter of letters) {
        const button = el('button', letter === catalogLetter ? 'on' : '', letter);
        button.setAttribute('aria-pressed', String(letter === catalogLetter));
        button.disabled = letter === 'Plus' ? !PLUSNET.length : letter !== 'ALL' && !catalog.some(g => firstLetter(g) === letter);
        if (letter === 'Plus') { button.classList.add('plusTab'); button.title = 'Улучшенные версии вдвоём: без тормозов и плавно'; }
        button.onclick = () => {
          if (catalogLetter === letter && !catalogQuery) return;
          catalogLetter = letter;
          catalogQuery = '';
          if (pick && letter !== 'ALL' && (letter === 'Plus' ? !pick.plus : pick.plus || firstLetter(pick) !== letter)) pick = null;
          const previous = body.querySelector('.netGrid');
          if (previous) previous.scrollTop = 0;
          render();
          body.querySelector('.netAlphabet .on').focus({preventScroll: true});
        };
        alphabet.appendChild(button);
      }
      body.appendChild(alphabet);
      const grid = el('div', 'netGrid'); grid.id = 'netGrid';
      grid.onscroll = () => { if (isOpen()) catalogScroll = grid.scrollTop; };
      body.appendChild(grid);

      const r = el('div', 'row0');
      const b1 = el('button', 'ib' + (pick ? ' on' : '')); b1.id = 'netCreateBtn'; b1.innerHTML = '<b>Создать комнату</b>';
      b1.disabled = !pick; b1.onclick = () => { clearNetErr(); st = 'pwd'; render(); };
      r.appendChild(b1); body.appendChild(r);
      fillGames();
      if (isOpen()) {
        restoreNetGridScroll(pendingCenterPick);
        pendingCenterPick = false;
      }
      }
      if (showRooms) {
      const hd = el('div', 'netRoomsHead');
      hd.appendChild(el('div', 'sec', netMode === 'ip' ? 'Комнаты на сервере хоста' : 'Открытые комнаты'));
      const b3 = el('button', 'ib'); b3.innerHTML = '<b>Обновить</b>'; b3.onclick = refreshRooms;
      hd.appendChild(b3); body.appendChild(hd);
      const list = el('div', 'netRooms'); list.id = 'netRoomsList';
      fillRooms(list); body.appendChild(list);
      }

    } else if (st === 'pwd') {
      body.appendChild(el('div', 'sec', 'Пароль комнаты · ' + transportLabel()));
      const r = el('div', 'row0');
      const inp = el('input', 'catSearch'); inp.id = 'netPwd'; inp.placeholder = 'пароль, если нужен'; inp.style.maxWidth = '240px';
      r.appendChild(inp); body.appendChild(r);
      const r2 = el('div', 'row0');
      const b1 = el('button', 'ib'); b1.innerHTML = '<b>Создать с паролем</b>';
      const b2 = el('button', 'ib'); b2.innerHTML = '<b>Создать без пароля</b>';
      const upd = () => {            // доступна ровно одна кнопка, вторая гаснет
        const has = !!inp.value.trim();
        b1.className = 'ib' + (has ? ' on' : ''); b1.disabled = !has;
        b2.className = 'ib' + (has ? '' : ' on'); b2.disabled = has;
      };
      inp.oninput = upd; upd();
      b1.onclick = () => { if (inp.value.trim()) createRoom(true); };
      b2.onclick = () => createRoom(false);
      setTimeout(() => inp.focus(), 30);
      r2.appendChild(b1); r2.appendChild(b2); body.appendChild(r2);
      const r3 = el('div', 'row0');
      const bb = el('button', 'ib'); bb.innerHTML = '<b>Назад</b>'; bb.onclick = () => { st = 'pick'; render(); };
      r3.appendChild(bb); body.appendChild(r3);

    } else if (st === 'ask') {
      body.appendChild(el('div', 'sec', 'Комната с паролем · ' + transportLabel()));
      const r = el('div', 'row0');
      const inp = el('input', 'catSearch'); inp.id = 'netAsk'; inp.placeholder = 'пароль'; inp.style.maxWidth = '200px';
      inp.onkeydown = e => { if (e.key === 'Enter') joinWithPwd(); };
      const b = el('button', 'ib on'); b.innerHTML = '<b>Войти</b>'; b.onclick = joinWithPwd;
      const bb = el('button', 'ib'); bb.innerHTML = '<b>Назад</b>'; bb.onclick = () => { pendingJoin = null; st = 'pick'; render(); };
      r.appendChild(inp); r.appendChild(b); r.appendChild(bb); body.appendChild(r);

    } else if (st === 'wait') {
      body.appendChild(el('div', 'sec', 'Подключение · ' + transportLabel()));
      body.appendChild(el('div', 'note', 'Соединяюсь через ' + transportLabel() + '…'));

    } else if (st === 'play') {   // окно открыли посреди игры
      const r0 = el('div', 'netHead');
      const im = el('div', 'netPic'); if (pick) im.style.backgroundImage = 'url(data:image/png;base64,' + pick.ic + ')';
      const info = el('div');
      info.appendChild(el('div', 'netName', pick ? pick.t : '—'));
      info.appendChild(el('div', 'netNote', 'Идёт сетевая игра · комната ' + code));
      info.appendChild(el('div', 'netNote', 'Вы — ' + (G3() ? 'игрок ' + (mySlot + 1) : (host ? 'игрок 1' : 'игрок 2')) + ' · Kempston'
        + (pick && pick.plus ? ' · темп ' + plusTempoPct(roomPlusTempo(true)) : '')
        + (roomInf(true) ? ' · бесконечные жизни' : '')
        + (roomNoMusic(true) ? ' · без музыки' : '')
        + ' · пинг ' + (ping ? ping + ' мс' : '…') + ' · задержка ' + delay + ' кадр. (' + (startDelaySel ? 'вручную' : 'авто') + ')'));
      r0.appendChild(im); r0.appendChild(info); body.appendChild(r0);
      const acts = el('div', 'netActs');
      const bb = el('button', 'netPlay on'); bb.textContent = 'ВЕРНУТЬСЯ В ИГРУ'; bb.onclick = close;
      const bx = el('button', 'netRdy'); bx.textContent = 'Прервать игру'; bx.onclick = askStop;
      acts.appendChild(bb); acts.appendChild(bx); body.appendChild(acts);
      const pn = el('div', 'note netPath'); pn.id = 'netPath'; pn.textContent = pathLong(); body.appendChild(pn);
    } else {   // лобби
      const r0 = el('div', 'netHead');
      const im = el('div', 'netPic'); if (pick) im.style.backgroundImage = 'url(data:image/png;base64,' + pick.ic + ')';
      const info = el('div');
      info.appendChild(el('div', 'netName', pick ? pick.t : '—'));
      info.appendChild(el('div', 'netNote', pick ? (pick.n ? pick.n + ' · ' : '') + 'у обоих Kempston' : ''));   // у новых игр описания нет — было «undefined»
      info.appendChild(el('div', 'netNote', 'Комната ' + code + (pwd ? ' · пароль ' + pwd : '')));
      r0.appendChild(im); r0.appendChild(info); body.appendChild(r0);

      body.appendChild(el('div', 'sec', P3() ? 'Игроки · до трёх' : 'Игроки'));
      const slot = (name, me, isHost, empty, tag, wait) => {
        const s = el('div', 'netSlot' + (empty ? ' empty' : ' rdy'));
        s.appendChild(el('div', 'netName', empty ? (wait || 'свободно — ждём второго игрока') : name + (me ? ' · это вы' : '')));
        s.appendChild(el('div', 'netNote', empty ? '' : 'Kempston'));
        s.appendChild(el('div', 'netTag', empty ? '' : (tag || (isHost ? 'хост' : 'игрок 2'))));
        return s;
      };
      const there = peer.here || others() > 0;
      if (P3()) {                                          // хост и два места для гостей по порядку входа
        body.appendChild(slot(host ? nick : (peer.nick || 'хост'), host, true, false, 'хост'));
        for (let i = 0; i < 2; i++) {
          const g = roster[i];
          body.appendChild(slot(g ? g.n : '', !!g && g.u === uid, false, !g, i ? 'игрок 3' : 'игрок 2',
            i ? 'свободно — третий игрок (можно начать и без него)' : 'свободно — ждём второго игрока'));
        }
      } else {
        body.appendChild(slot(nick, true, host, false));
        body.appendChild(slot(peer.nick || 'подключается…', false, !host, !there));
      }

      ctlNote(body);

      const acts = el('div', 'netActs');
      const ready2 = connReady();
      const connecting = there && !ready2;
      if (host) {
        const bp = el('button', 'netPlay' + (ready2 ? ' on' : connecting ? ' connecting' : ''));
        bp.textContent = connecting ? 'ИДЁТ СОЕДИНЕНИЕ…' : 'НАЧАТЬ ИГРУ';
        bp.disabled = !ready2; bp.onclick = play;
        acts.appendChild(bp);
        // темп Plus (−30…+30%) или частота ЦП: выбирает хост в комнате до старта
        const cb = el('div', 'netCpu');
        if (pick && pick.plus) {
          cb.appendChild(el('div', 'netCpuLab', 'Темп Plus для обоих'));
          const val = el('div', 'netCpuVal', plusTempoLabel(netPlusTempo));
          const sl = el('input', 'netCpuSl'); sl.type = 'range'; sl.min = -30; sl.max = 30; sl.step = 1; sl.value = netPlusTempo;
          sl.title = 'От −30% до +30% от базового темпа. Двойной щелчок — 0%. В процессе игры не меняется.';
          const done = () => {
            window.removeEventListener('pointerup', done);
            window.removeEventListener('pointercancel', done);
            if (!cpuDrag) return;
            cpuDrag = false; if (renderLater) { renderLater = false; render(); }
          };
          sl.addEventListener('pointerdown', () => {
            cpuDrag = true;
            window.addEventListener('pointerup', done, { once: true });
            window.addEventListener('pointercancel', done, { once: true });
          });
          sl.addEventListener('pointerup', done); sl.addEventListener('pointercancel', done); sl.addEventListener('blur', done);
          const commit = v => {
            netPlusTempo = plusTempoOk(v); sl.value = netPlusTempo; val.textContent = plusTempoLabel(netPlusTempo);
            lsSet('zx.plusTempo.' + pick.plus, String(netPlusTempo)); sendLobby();
          };
          sl.oninput = () => { netPlusTempo = plusTempoOk(sl.value); val.textContent = plusTempoLabel(netPlusTempo); };
          sl.onchange = () => commit(sl.value);
          sl.ondblclick = () => commit(0);
          cb.appendChild(sl); cb.appendChild(val);
        } else {
          cb.appendChild(el('div', 'netCpuLab', P3() ? 'Частота ЦП для всех' : 'Частота ЦП для обоих'));
          const val = el('div', 'netCpuVal', cpuLabel(netCpuSel));
          const sl = el('input', 'netCpuSl'); sl.type = 'range'; sl.min = 20; sl.max = 40; sl.step = 1; sl.value = Math.round(netCpuSel * 20);
          sl.title = 'От 3.5 до 7 МГц, шаг 0.175 МГц. У второго игрока частота подтянется сама. Не все игры выдерживают разгон.';
          const done = () => {
            window.removeEventListener('pointerup', done);
            window.removeEventListener('pointercancel', done);
            if (!cpuDrag) return;
            cpuDrag = false; if (renderLater) { renderLater = false; render(); }
          };
          sl.addEventListener('pointerdown', () => {
            cpuDrag = true;
            window.addEventListener('pointerup', done, { once: true });
            window.addEventListener('pointercancel', done, { once: true });
          });
          sl.addEventListener('pointerup', done); sl.addEventListener('pointercancel', done); sl.addEventListener('blur', done);
          sl.oninput = () => { netCpuSel = cpuOk(sl.value / 20); val.textContent = cpuLabel(netCpuSel); api().netCpu(netCpuSel); };
          sl.onchange = () => { netCpuSel = cpuOk(sl.value / 20); lsSet('zx.netcpu', String(netCpuSel)); api().netCpu(netCpuSel); sendLobby(); };
          cb.appendChild(sl); cb.appendChild(val);
        }
        // Задержка ввода: по умолчанию Авто (0), можно задать вручную 1..8 кадров (20..160 мс)
        cb.appendChild(el('div', 'netCpuLab netCpuSep', 'Задержка ввода'));
        const dVal = el('div', 'netCpuVal', delayLabel(netDelaySel));
        const dSl = el('input', 'netCpuSl'); dSl.type = 'range'; dSl.min = 0; dSl.max = 8; dSl.step = 1; dSl.value = netDelaySel;
        dSl.title = '0 — Авто (подбирается по пингу). 1–8 кадров (20–160 мс) — вручную для обоих игроков. Двойной щелчок — Авто.';
        const dDone = () => {
          window.removeEventListener('pointerup', dDone);
          window.removeEventListener('pointercancel', dDone);
          if (!cpuDrag) return;
          cpuDrag = false; if (renderLater) { renderLater = false; render(); }
        };
        dSl.addEventListener('pointerdown', () => {
          cpuDrag = true;
          window.addEventListener('pointerup', dDone, { once: true });
          window.addEventListener('pointercancel', dDone, { once: true });
        });
        dSl.addEventListener('pointerup', dDone); dSl.addEventListener('pointercancel', dDone); dSl.addEventListener('blur', dDone);
        const commitDelay = v => {
          netDelaySel = delayOk(v); dSl.value = netDelaySel; dVal.textContent = delayLabel(netDelaySel);
          delay = netDelaySel || autoDelay();
          lsSet('zx.netdelay', String(netDelaySel)); sendLobby();
        };
        dSl.oninput = () => { netDelaySel = delayOk(dSl.value); dVal.textContent = delayLabel(netDelaySel); };
        dSl.onchange = () => commitDelay(dSl.value);
        dSl.ondblclick = () => commitDelay(0);
        cb.appendChild(dSl); cb.appendChild(dVal);
        if (hasInf(pick)) {
          const il = el('label', 'netInfChk');
          il.title = 'Бесконечные жизни для обоих игроков. Включается до старта.';
          const ic = el('input'); ic.type = 'checkbox'; ic.checked = netInfSel;
          ic.onchange = () => {
            netInfSel = ic.checked;
            if (peer.here) chatSys(netInfSel ? 'Вы включили бесконечные жизни' : 'Вы выключили бесконечные жизни');
            sendLobby();
          };
          il.appendChild(ic); il.appendChild(el('span', '', 'Бесконечные жизни'));
          cb.appendChild(il);
        }
        if (hasNoMusic(pick)) {
          const ml = el('label', 'netInfChk');
          ml.title = 'Выключить фоновую музыку для обоих игроков, оставив все звуки игры.';
          const mc = el('input'); mc.type = 'checkbox'; mc.checked = netNoMusic;
          mc.onchange = () => {
            netNoMusic = mc.checked;
            lsSet('zx.plusNoMusic.' + pick.plus, netNoMusic ? '1' : '0');
            if (api().plusSetNoMusic) api().plusSetNoMusic(netNoMusic);
            if (peer.here) chatSys(netNoMusic ? 'Вы выключили музыку' : 'Вы включили музыку');
            sendLobby();
          };
          ml.appendChild(mc); ml.appendChild(el('span', '', 'Без музыки'));
          cb.appendChild(ml);
        }
        acts.appendChild(cb);
        body.appendChild(acts);
        if (!there) body.appendChild(el('div', 'note', 'Ждём второго игрока — кнопка загорится, когда соединение установится.'));
        else if (P3() && ready2 && roster.length === 1) body.appendChild(el('div', 'note', 'Можно начать вдвоём — третьей машиной поедет компьютер. Или подождите третьего игрока.'));
        else if (P3() && ready2 && roster.length >= 2) body.appendChild(el('div', 'note', 'В комнате трое — гонка без компьютера.'));
        else if (!ready2) body.appendChild(el('div', 'note', (netMode === 'rtc' && !p2p && !P3() && !rtcFallbackEos)
          ? 'Идёт установка прямого соединения (WebRTC) — кнопка загорится, когда канал откроется.'
          : (netMode === 'epic' || rtcFallbackEos || (P3() && useEosClient()))
          ? 'Идёт установка соединения через Epic — кнопка загорится, когда связь установится.'
          : 'Идёт проверка соединения со вторым игроком — кнопка станет активной, когда связь установится.'));
      } else {
        acts.appendChild(el('div', 'netOnly' + (ready2 ? '' : ' connecting'), ready2 ? 'Только хост может запустить игру' : 'Идёт соединение…'));
        const cb = el('div', 'netCpu');
        if (pick && pick.plus) {
          cb.appendChild(el('div', 'netCpuLab', 'Темп Plus (выбирает хост)'));
          cb.appendChild(el('div', 'netCpuVal', plusTempoLabel(hostPlusTempo)));
        } else {
          cb.appendChild(el('div', 'netCpuLab', 'Частота ЦП (выбирает хост)'));
          cb.appendChild(el('div', 'netCpuVal', cpuLabel(hostCpu)));
        }
        cb.appendChild(el('div', 'netCpuLab netCpuSep', 'Задержка ввода (выбирает хост)'));
        cb.appendChild(el('div', 'netCpuVal', delayLabel(hostDelaySel)));
        if (hasInf(pick)) {
          cb.appendChild(el('div', 'netInfState' + (hostInf ? ' on' : ''), hostInf ? 'Бесконечные жизни: вкл' : 'Бесконечные жизни: выкл'));
        }
        if (hasNoMusic(pick)) {
          cb.appendChild(el('div', 'netInfState' + (hostNoMusic ? ' on' : ''), hostNoMusic ? 'Музыка: выкл' : 'Музыка: вкл'));
        }
        acts.appendChild(cb);
        body.appendChild(acts);
        body.appendChild(el('div', 'note', 'Игра загружена и стоит на первом кадре. Начнётся, когда хост нажмёт «Начать игру».'));
      }

      // кнопки «Выйти» нет: выход — крестиком или Esc, с вопросом «Выйти в меню с играми?»
      const curDl = roomDelaySel(false);
      body.appendChild(el('div', 'note', there
        ? 'Пинг: ' + (ping ? ping + ' мс' : 'меряю…') + ' · задержка ввода: ' + (curDl ? (curDl + ' кадр. · ' + (curDl * 20) + ' мс (вручную)') : (autoDelay() + ' кадр. · ' + (autoDelay() * 20) + ' мс (авто)'))
        : (curDl ? ('Задержка ввода задана вручную: ' + curDl + ' кадр. (' + (curDl * 20) + ' мс).') : 'Задержка ввода подберётся сама (Авто), когда второй игрок подключится.')));
      const pn = el('div', 'note netPath'); pn.id = 'netPath'; pn.textContent = pathLong(); body.appendChild(pn);
      if (netMode === 'ip' && host && ipInfo && ipInfo.running) {
        const a = el('div', 'note'); a.textContent = 'Адрес для друга: ' + ipShare(); body.appendChild(a);
      }
    }
    log = el('div', 'note'); body.appendChild(log);
    nickUpd(); modeBtnUpd(); netStatus(); updHeadPing();
  }

  // ---------- переключатель «Способ связи» в заголовке окна ----------
  function photonCapEl() {
    const pl = photonLoad();
    return el('span', 'netCap' + (pl.full ? ' max' : ''), '(' + pl.used + '/' + pl.max + (pl.full ? ' MAX' : '') + ')');
  }
  function modeBtnUpd() {
    const b = $('#netModeBtn'); if (!b) return;
    const m = MODES.find(x => x.k === netMode);
    b.innerHTML = '';
    b.appendChild(el('span', '', m.t)); b.appendChild(el('small', '', m.s));
    if (netMode === 'photon') b.appendChild(photonCapEl());
    b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 10 10"><path d="M2 3.5l3 3 3-3"/></svg>');
    const lock = inRoom();
    b.classList.toggle('lock', lock);
    b.title = lock ? 'Способ связи можно сменить, только выйдя из комнаты' : 'Способ связи: ' + m.t + ' — ' + m.n;
    if (lock) closeModeMenu();
  }
  function toggleModeMenu() {
    if (!modeMenu) return;
    if (modeMenu.classList.contains('show')) { closeModeMenu(); return; }
    if (inRoom()) { api().toast('Способ связи можно сменить, только выйдя из комнаты'); return; }
    modeMenu.innerHTML = '';
    modeMenu.appendChild(el('div', 'cap', 'СПОСОБ СВЯЗИ'));
    for (const m of MODES) {
      const off = m.off || (m.k === 'epic' && !pyNet() ? 'Epic работает только в окне программы (SpectraLumenZX.exe или ZX.cmd).' : '');
      const it = el('button', 'it netModeIt' + (m.k === netMode ? ' on' : ''));
      const tx = el('div', 'netModeTx');
      const head = el('b', '', m.t + ' · ' + m.s);
      if (m.k === 'photon') head.appendChild(photonCapEl());
      tx.appendChild(head);
      tx.appendChild(el('span', '', off || m.n));
      it.appendChild(tx);
      if (off) it.disabled = true;
      else it.onclick = e => { e.stopPropagation(); setMode(m.k); };
      modeMenu.appendChild(it);
    }
    modeMenu.classList.add('show');
  }
  function closeModeMenu() { if (modeMenu) modeMenu.classList.remove('show'); }
  addEventListener('pointerdown', () => { closeModeMenu(); closeClrPop(); });
  function setMode(k) {
    closeModeMenu();
    if (k === netMode) return;
    if (inRoom()) return;
    clearNetErr(); flushClosingLinks();
    if (netMode === 'ip' && ipRole === 'host') ipStopHost(true);
    const wantEos = k === 'epic';
    if (useEosClient() && !wantEos && pyNet()) { try { pyNet()({ w: 'eos_stop' }); } catch (e) { } }
    peekDrop(); dropClient(); rooms = []; lastErr = ''; eosErr = ''; rtcSig = 'auto'; photonFailed = false;
    if (k === 'epic' || k === 'rtc') eosFailed = false;
    netMode = k; lsSet('zx.netmode', k); ipRole = '';
    st = 'pick'; render(); say(''); refreshRooms(); netStatus();
    api().toast('Способ связи: ' + MODES.find(x => x.k === k).t);
  }

  // ---------- «По IP»: хост запускает свой сервер, гость вводит адрес ----------
  const ipShare = () => ipInfo ? (ipInfo.ext || (ipInfo.lan && ipInfo.lan[0]) || '?') + ':' + (ipInfo.port || IP_PORT) : '';
  function ipBlock(body) {
    body.appendChild(el('div', 'sec', 'Подключение по IP'));
    const r = el('div', 'row0 netIpRow');
    const bh = el('button', 'ib' + (ipRole === 'host' ? ' on' : '')); bh.innerHTML = '<b>Я хост — открыть игру</b>';
    bh.disabled = !pyNet();
    bh.title = pyNet() ? 'Запустить у себя сервер на порту ' + IP_PORT + ' — друг подключится по вашему IP' : 'Хостом можно быть только в окне программы (ZX.cmd или exe)';
    bh.onclick = ipHost;
    const bg = el('button', 'ib' + (ipRole === 'guest' ? ' on' : '')); bg.innerHTML = '<b>Ввести IP-адрес</b>';
    bg.title = 'Подключиться к другу, который открыл игру как хост';
    bg.onclick = () => {
      if (ipRole === 'guest') return;
      if (ipRole === 'host') ipStopHost(true);
      ipRole = 'guest'; dropClient(); rooms = []; lastErr = ''; render();
      if (ipAddr) refreshRooms();
      setTimeout(() => { const i = $('#netIp'); if (i) i.focus(); }, 30);
    };
    r.appendChild(bh); r.appendChild(bg); body.appendChild(r);
    if (!pyNet() && ipRole !== 'guest') body.appendChild(el('div', 'note', 'Хостом можно быть только в окне программы (ZX.cmd или exe). Подключиться к хосту можно и отсюда.'));
    if (ipRole === 'host') { const c = el('div', 'netIpCard'); c.id = 'netIpCard'; body.appendChild(c); fillIpCard(c); }
    if (ipRole === 'guest') {
      const g = el('div', 'row0');
      const inp = el('input', 'catSearch'); inp.id = 'netIp'; inp.placeholder = 'IP-адрес хоста, например 93.184.216.34';
      inp.value = ipAddr; inp.style.maxWidth = '320px'; inp.spellcheck = false;
      const go = () => {
        const v = inp.value.trim(); if (!v) { inp.focus(); return; }
        ipAddr = v; lsSet('zx.netip', v); dropClient(); rooms = []; lastErr = ''; render(); refreshRooms();
      };
      inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') go(); };
      const b = el('button', 'ib on'); b.innerHTML = '<b>Подключиться</b>'; b.onclick = go;
      g.appendChild(inp); g.appendChild(b); body.appendChild(g);
      const n = el('div', 'note'); n.id = 'netIpNote'; body.appendChild(n); updIpNote();
    }
  }
  function updIpNote() {
    const n = $('#netIpNote'); if (!n) return;
    if (!ipUrl()) { n.textContent = 'Адрес даст хост: он нажимает «Я хост» и копирует его. Порт по умолчанию ' + IP_PORT + ', можно писать адрес:порт.'; n.dataset.q = ''; return; }
    const a = ipUrl().slice(5);
    if (lbc && lbc.isConnectedToMaster && lbc.isConnectedToMaster()) { n.textContent = '✓ Подключено к ' + a + '. Выберите комнату ниже.'; n.dataset.q = 'ok'; return; }
    if (lastErr) { n.textContent = '✗ Не удалось подключиться к ' + a + ' (' + lastErr.replace(/ \[\d+\]$/, '') + '). Проверьте адрес; у хоста должна быть нажата «Я хост» и открыт порт. Пробую ещё…'; n.dataset.q = 'bad'; return; }
    n.textContent = 'Соединяюсь с ' + a + '…'; n.dataset.q = '';
  }
  async function ipHost() {
    const f = pyNet(); if (!f) return;
    if (ipRole === 'host' && ipInfo && ipInfo.running) return;
    ipRole = 'host'; ipInfo = { starting: true }; dropClient(); rooms = []; lastErr = ''; render();
    let r; try { r = await pyNet()({ w: 'host', port: IP_PORT }); } catch (e) { r = { ok: false, text: String(e && e.message || e) }; }
    if (netMode !== 'ip' || ipRole !== 'host') return;
    ipInfo = r && r.ok !== false && r.running ? r : { err: (r && r.text) || 'не получилось' };
    render();
    if (ipInfo.running) { refreshRooms(); ipPollLoop(); }
  }
  function ipPollLoop() {
    clearTimeout(ipPoll);
    if (netMode !== 'ip' || ipRole !== 'host' || !pyNet()) return;
    ipPoll = setTimeout(async () => {
      try {
        const r = await pyNet()({ w: 'info' });
        if (netMode !== 'ip' || ipRole !== 'host') return;
        if (r && r.running) { const was = JSON.stringify(ipInfo); ipInfo = r; if (JSON.stringify(r) !== was) { const c = $('#netIpCard'); if (c) fillIpCard(c); } }
      } catch (e) { }
      ipPollLoop();
    }, ipInfo && ipInfo.busy ? 800 : 3000);
  }
  function ipStopHost(quiet) {
    clearTimeout(ipPoll);
    if (pyNet()) { try { pyNet()({ w: 'stop' }); } catch (e) { } }
    ipInfo = null; ipRole = '';
    if (!quiet) { dropClient(); rooms = []; render(); }
  }
  function copyText(t) {
    const fall = () => { const i = el('textarea'); i.value = t; i.style.position = 'fixed'; i.style.opacity = '0'; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); } catch (e) { } i.remove(); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(fall); else fall(); } catch (e) { fall(); }
    api().toast(t.length > 60 ? 'Скопировано в буфер обмена' : 'Скопировано: ' + t);
  }
  function fillIpCard(c) {
    c.innerHTML = '';
    const I = ipInfo || {};
    const line = (t, q) => { const d = el('div', 'netIpLine', t); if (q) d.dataset.q = q; c.appendChild(d); return d; };
    if (I.starting) { line('Запускаю сервер…'); return; }
    if (I.err) { line('✗ ' + I.err, 'bad'); return; }
    const top = el('div', 'netIpAddr');
    top.appendChild(el('span', 'netIpCap', 'Адрес для друга'));
    const code = el('b', '', I.ext ? I.ext + ':' + I.port : I.busy ? 'узнаю внешний адрес…' : 'внешний адрес не узнать');
    top.appendChild(code);
    if (I.ext) { const cp = el('button', 'ib'); cp.innerHTML = '<b>Скопировать</b>'; cp.onclick = () => copyText(I.ext + ':' + I.port); top.appendChild(cp); }
    const sb = el('button', 'ib'); sb.innerHTML = '<b>Остановить</b>'; sb.title = 'Остановить сервер и закрыть порт'; sb.onclick = () => ipStopHost(false);
    top.appendChild(sb);
    c.appendChild(top);
    if (I.direct) line('✓ Компьютер подключён к интернету напрямую — роутер не мешает.', 'ok');
    else if (I.gray) line('✗ Провайдер выдаёт роутеру «серый» адрес (' + I.wan + ') — из интернета к вам не подключиться. Выберите WebRTC.', 'bad');
    else if (I.upnpOk) line('✓ ' + I.upnp[0].toUpperCase() + I.upnp.slice(1) + '.', 'ok');
    else if (I.busy) line('Открываю порт на роутере…');
    else line('! ' + (I.upnp ? I.upnp[0].toUpperCase() + I.upnp.slice(1) : 'Порт на роутере не открыт') + '. Откройте вручную в настройках роутера: TCP ' + I.port + ' → ' + ((I.lan && I.lan[0]) || 'этот компьютер') + '.', 'mid');
    if (I.mismatch) line('Роутер видит адрес ' + I.wan + ', а интернет — ' + I.ext + ': похоже, роутеров два подряд. Тогда порт нужно открыть на обоих.', 'mid');
    if (I.lan && I.lan.length) line('Локальная сеть, Radmin VPN, ZeroTier: ' + I.lan.map(x => x + ':' + I.port).join(', '));
    line('Если Windows спросит про брандмауэр — нажмите «Разрешить». Проверка: друг открывает в браузере http://' + (I.ext || 'ваш-IP') + ':' + I.port + ' — должна появиться строка «сервер работает».');
    if (I.players > 1) line('Подключено к серверу: ' + I.players + ' (вы и друг).', 'ok');
  }

  function open() {
    if (api().closeWindows) api().closeWindows();
    if (api().unlockMouse) api().unlockMouse();
    if (!nick) nick = makeNick();
    if (netMode === 'epic' && !pyNet()) netMode = 'rtc';
    if (!inRoom()) { photonFailed = false; if (netMode === 'rtc') rtcSig = 'auto'; }
    render(); box.classList.add('show');
    const appEl = $('#app'); if (appEl) appEl.classList.add('netOpen');
    if (st === 'pick') {
      restoreNetGridScroll(pendingCenterPick);
      pendingCenterPick = false;
      refreshRooms();
    }
    if (!hubOff) hubEnsure();
    if (netMode === 'ip' && ipRole === 'host' && ipInfo && ipInfo.running) ipPollLoop();
  }
  function close() {
    const g = $('#netGrid');
    if (g && isOpen()) catalogScroll = g.scrollTop;
    if (box) box.classList.remove('show');
    const appEl = $('#app'); if (appEl) appEl.classList.remove('netOpen');
    closeModeMenu(); closeClrPop(); peekDrop();
    if (!inRoom()) clearNetErr();
    if (!inRoom() && !started) { clearTimeout(ipPoll); ipPoll = 0; hubDisconnect(); dropClient(); rooms = []; netStatus(); }
  }
  const isOpen = () => !!box && box.classList.contains('show');

  const b = $('#bNet'); if (b) b.onclick = () => (isOpen() ? close() : open());
  const b2 = $('#bNet2'); if (b2) b2.onclick = () => open();      // «Игра по сети» на стартовом экране
  // Enter у хоста на экране «НАЧАТЬ»
  addEventListener('keydown', e => {
    if (e.target && e.target.closest && e.target.closest('.netChat')) return;     // Enter в чате — отправка сообщения, не старт
    if (st === 'ready' && host && !isOpen() && !asking() && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); go(); }
  }, true);
  setInterval(() => { if (lbc || mode) netStatus(); if (st === 'pick' && netMode === 'ip') updIpNote(); if (hubWs && !hubActive()) hubDisconnect(); else if (hubActive() && hubWs) hubPushStatus(false); }, 1000);
  window.ZXNet = { open, close, isOpen, active, tick, stop: () => { leave(true); close(); }, state: () => st,
    // для проверок и для строки состояния: способ связи и прямой канал
    log: () => jl.join('\n'),
    path: () => ({ mode: netMode, link: link ? link.st : '', direct: direct(), kind: link ? link.kind : '', why: rtcNote, text: pathLong(), ping: ping, delay: delay }),
    _dbg: { killRtc: () => { if (link && link.pc) { link.pc.close(); link._dead('проверка'); } }, link: () => link },
    inRoom, askStop, asking, hideAsk, back, escape, paused: () => pauseAt >= 0, isPaused: () => started && pauseAt >= 0,
    pauseFromMouse: () => { if (started && pauseAt < 0) pauseGame(); },
    resumeFromMouse: () => { if (started && pauseAt >= 0) resumeGame(true); },
    confirm: confirmAsk,
    seat: () => ({ np: started ? np : 0, slot: started ? mySlot : -1, gone: { ...goneAt } }) };   // для проверок: сколько игроков и моё место
})();
