"use strict";
// Spectra Lumen Plus — улучшенные версии игр.
// Игра остаётся оригинальной программой; профиль описывает, где у неё главный цикл и чем она рисует.
//  1. Ровный такт: внутри главного цикла процессор разогнан, а каждый проход цикла занимает
//     ровно `tick` кадров. Тяжёлая сцена больше не замедляет игру — тормозов нет.
//  2. Готовые кадры: показывается экран в момент конца прохода, а не недорисованный — без мерцания.
//  3. Плавность: вызовы процедур рисования спрайтов перехватываются; между двумя проходами
//     каждый движущийся объект показывается в промежуточной точке — с частотой монитора.
//     Пиксели берутся те, что нарисовала сама игра, цвета — её атрибуты, поэтому выглядит так же.
const PLUS_PROFILES = [
  {
    id: 'exolon', title: 'Exolon', year: '1987 · Raffaele Cecco / Hewson',
    note: 'Без замедлений в тяжёлых сценах, ровный темп, плавное движение героя, врагов и выстрелов.',
    file: 'Exolon.SCL', fmt: 'scl',
    boot: [1000, ['3', 12], 400, ['5', 12], 30],   // диск: меню трейнера → «3 — нормальная игра» → меню игры → «5 — Kempston»
    loop: 0x75BE,                     // начало главного цикла (JP 75BE в конце прохода)
    tick: 1.75,                       // кадров на проход: темп игры в лёгкой сцене
    boost: 8,                         // разгон процессора внутри цикла
    maxMove: 32,                      // дальше — это не движение, а появление
    sprites: [
      { at: 0x76DA, kind: 'self', draw: [0x7800, 0x7837] },   // герой: за вызов стирает старый кадр и рисует новый
      { at: 0x795C, kind: 'pair' },                           // 16×16: враги, взрывы, детали
      { at: 0x92FB, kind: 'pair' }                            // мелочь: выстрелы, осколки
    ],
    // Вдвоём (кооператив): процедуры героя вызываются второй раз с переменными второго героя.
    coop: {
      start: [['1', 12], 60],         // вдвоём (на одном ПК и по сети): сразу «1 — START GAME», меню проходить некому
      dual: [0x7B72, 0x81A4, 0x8485, 0x8338, 0x9208, 0x9CE3, 0x9942, 0x98BA, 0x9F2D],   // ввод, движение+рисование, смена зоны, огонь, граната, смерть/возрождение, ящики, телепорт, экзоскелет
      from: [0x75BE, 0x768C],          // двоятся только вызовы из главного цикла
      move: 0x81A4, exit: 0x8485,      // выход за край зоны случается в движении, перестройка зоны — в 8485
      hit: 0x9BD6,                     // «враг/предмет касается героя?» (A≠0 — да): проверяется и для второго
      nonKillHits: [0xA324],           // возвраты из 9BD6 для бонусов (не убивают — не взводить killP2)
      clearKill: [0xABCF],             // прямые проверки лазеров только по первому (сбросить старый killP2)
      kill: 0x9CAF,                    // гибель героя: после касания второго — гибнет второй
      zone: 0x8523,                    // номер зоны: сменился — второй встаёт рядом с тем, кто вышел
      exitFlag: 0x82F2,                // флаг смены зоны
      dying: 0x9CE2,                   // ≠0 — герой гибнет (второго не проверяем на касание)
      pos: 0x82F5,                     // x/2, следом y
      respawn: 0x82F3,                 // точка возрождения в зоне: x/2, следом y
      img: [0xB181, 0x80],             // прошлый кадр героя для стирания: у нового героя пусто
      frame: 0x8269,                   // текущий кадр анимации: FF — ещё не нарисован
      offset: 6,                       // второй появляется на 12 пикселей правее (если там свободно)
      map: 0x6100,                     // настоящая карта твёрдых стен и пола 32×24 (из 80C1; 5B00 — это только передние колонны)
      bulletSpawn: 0x83CB,             // запись X новой пули в слот (HL = 845F + slot*3) — запоминаем, кто выстрелил
      bulletRange: 0x8426,             // проверка дальности пули: в оригинале всегда от 82F5 первого героя
      bulletDel: 0x8459,               // удалить пулю (вышла за дальность)
      bulletKeep: 0x8436,              // продолжить полёт пули
      bulletTab: 0x845F,               // таблица пуль (8 слотов по 3 байта)
      bulletSlots: 8,
      fallGuard: 0x8284,               // перед проверкой пола/падением (+4 px): Y обязан быть кратен 4, иначе пол (Y%8==0) проскочится
      zeroOnClone: [0x82F2, 0x82F7, 0x82F8, 0x82FB, 0x8294, 0x83DC, 0x9CE2, 0x9935, 0x9F6D,
                    0x7B92, 0x7B93, 0x7B94, 0x7B95, 0x7B96, 0x7B98],
      // Таблица спрайтов героя EF80..F87F зеркалится в памяти целиком по флагу 7BDA.
      // 7BDA нельзя просто подменять в блоке без разворота таблицы — иначе герои ходят спиной вперёд.
      flip: { flag: 0x7BDA, dir: 0x82FA, table: 0xEF80, rows: 0x300, lut: 0x6400 },
      colour: [0x8231, 0x47, 0x47],    // байт кода «LD C,47» — цвет клеток героя (игра красит их только в движении); свой цвет второго — в показе
      tint: 13,                        // второй герой в показе: ярко-голубой поверх атрибутов
      keys: ['9', '8', '6', '7', '0'], // второй игрок: Sinclair 1 (вверх, вниз, влево, вправо, огонь) → биты Kempston
      block: [[0x82F2, 0x82FB], [0x8294], [0x8269], [0x83DC], [0x7B92, 0x7B98], [0x9CE2], [0xB181, 0xB200],
              [0x7CB6, 0x7CB9], [0x7CC8], [0x7CD0], [0x7CDC, 0x7CDD], [0x9935], [0x9F6D], [0x8231]]
    }
  },
  {
    id: 'rtype', title: 'R-Type', year: '1988 · Bob Pape / Electric Dreams',
    note: 'Без тормозов даже при взрывах и боссах, ровный темп, плавное попиксельное движение корабля, врагов, капсулы и выстрелов.',
    file: 'R-TYPE.SCL', fmt: 'scl',
    boot: [1450, ['1', 12], 2300],    // диск Родионова: «1 — Normal play» → титульный экран («PRESS FIRE TO PLAY», Kempston)
    loop: 0x8656,                     // сразу после call 8979 (сдвиг фона + сброс буфера 6000→4000: экран готов)
    skipWait: [0x868C, 0x8693],       // пропускаем встроенное ожидание 3 прерываний (темп ведёт PlusRunner)
    slowIsr: [0xBE23, 0xBE5D],        // 50 Гц IM2 ISR с бипером звуковых эффектов: держим точный тон 3,5 МГц
    tick: 3.0,                        // 3 кадра на проход (16,67 Гц логики = родной темп без просадок)
    boost: 8,                         // разгон процессора внутри главного цикла
    turboDiv: 2,                      // автоогонь (TURBO/Shift): короткие нажатия через проход (~8/с, не заряжая BEAM)
    maxMove: 24,                      // корабль/враги ±8 px, пули/BEAM +16 px за проход
    sprites: [],
    // R-Type рисует все спрайты в буфер 6000..77FF + 7800..7A7F с картой занятости 7E00..7FFF через 4 процедуры.
    backbuf: {
      plotters: [0x8CFD, 0x8D65, 0x8DD3, 0x8E29],
      pxBase: 0x6000, atBase: 0x7800, mapBase: 0x7E00, idAddr: 0x7A9C,
      rows: 20, colMin: 1, colMax: 30,
      ignoreRet: [0xC446, 0xFF55],    // взрывы (на месте) и перестройка карты
      enemyRet: 0x917D,               // враги 8501: уникальный слот = mem(7A9C) (81..9C)
      playerRet2: [0x9563, 0x8CAC],   // корабль игрока
      thrusterRet: [0x959D, 0x95A2],  // выхлоп при взлёте
      chargeRet: [0x9AA0],            // свечение заряда BEAM перед носом
      podRet2Range: [0x95F6, 0x9920], // капсула Force
      beamRet2Range: [0x9EB0, 0x9ED0] // выстрел BEAM
    },
    // Вдвоём (кооператив): второй корабль R-9 (зелёно-золотой), общий пул пуль 5EB4, независимый BEAM,
    // общая капсула Force (цепляется к тому, кто подобрал), раздельные гибель/возрождение со щитом и общие жизни 7AA0.
    coop: {
      mode: 'rtype',
      start: [[16, 12], 215],         // Kempston Fire (выбирает Kempston 8B19) → пропуск вылета корабля сразу к игре
      dual: [0x8B06, 0x94F1, 0x9E6B], // ввод, движение+рисование+огонь+BEAM, полёт заряда BEAM
      from: [0x8649, 0x8693],         // двоятся только вызовы из главного цикла
      podHooks: [0x95F6, 0xA01F],     // капсула Force и её лазеры (идут от владельца капсулы)
      podGrab: [0x9811, 0x981F],      // захват капсулы ближайшим кораблём
      beamHud: [0x9A84, 0x9AE5],      // шкала BEAM на HUD: не мигает, когда заряжают оба
      kill: 0x91F2,                   // единая точка гибели игрока (стена 956D, тело 9574, пуля врага C3CE)
      aim: 0xC324,                    // прицеливание вражеских пуль по ближайшему живому кораблю
      tint: [12, 14],                 // второй R-9: ярко-зелёный корпус (12) + золотая кабина (14)
      keys: ['9', '8', '6', '7', '0'],// второй игрок: Sinclair 1 → биты Kempston
      altKey: 'M',                    // отцеп/вызов капсулы Force второго игрока (в сети — Пробел/B)
      block: [[0x74FA], [0x7AA1, 0x7AA2], [0x7AA3], [0x7AA4], [0x7A98],
              [0x7ABF], [0x7ABA], [0x7A97], [0x83E2, 0x83E4], [0x7AC0]]
    }
  },
  {
    id: 'nether', title: 'Nether Earth', year: '1987 · Argus Press / Кидди 1995',
    note: 'В 2,5× выше базовая частота (вместо 5 к/с), без тормозов даже при 48 роботах, плавный 60–240 Гц изометрический скролл и PvP 1 на 1 по сети.',
    file: 'NETH_R_K.SCL', fmt: 'scl',
    boot: [760, ['2', 10], 20],       // меню Кидди 1995 → «2..Кемпстон дж.» (далее «0..Старт игры» или сразу в PvP)
    loop: 0xAE1D,                     // конец такта (перед ожиданием 10 прерываний FD34; общий для полёта, приказов и прямого управления)
    skipWait: [0xAE1D, 0xAE24],       // пропускаем искусственную задержку cp 0A (5 к/с), оставляя сброс FD34=0 и RET
    slowSpans: [[0xD566, 0xD59D], [0xCCAC, 0xCCBC]],   // IM2-сирена/взрыв и бипер меню — точный тон 3,5 МГц
    tick: 4.0,                        // 4 кадра на проход (12,5 Гц вместо 5 Гц оригинала)
    boost: 12,                        // разгон ЦП ×12: тяжёлая изометрия (~8,5 кадра при 3,5 МГц) укладывается в ~0,7 кадра
    maxMove: 16,
    sprites: [],
    // Плавный попиксельный + субпиксельный изометрический скролл окна 160×160 (x=8..167, y=8..167): 1 шаг камеры FD0A = (-8, +4) px.
    isoScroll: { camAddr: 0xFD0A, x0: 8, y0: 8, w: 160, h: 160, dxPerStep: -8, dyPerStep: 4, smoothCam: true },
    // PvP 1 на 1 (StarCraft-стиль): Хост — Люди (левый край, 2 базы), Гость — Инопланетяне (правый край, 2 базы, вместо ИИ).
    // Полёт клавишей Огонь (как в оригинале), посадка на базу (H) и на своих роботов открывает оригинальный неблокирующий интерфейс.
    coop: {
      mode: 'nether',
      dualView: true,
      start: [['0', 10], 80],         // «0..Старт игры» → сразу на поле боя
      dual: [],
      aiSkip: 0xB7F4,                 // отключаем ИИ Инопланетян
      mainStep: 0xA69A,               // такт PvP-командиров (оба игрока в реальном времени)
      postFly: 0xA6A0,                // синхронизация летающей машины 1-го игрока и проверка посадки обоих
      skipOrigMenu: [0xA6A9, 0xA70D], // пропускаем блокирующие 1P-меню (неблокирующие оригинальные меню для обеих сторон)
      dirCheck: 0xB184,               // прямое управление роботом (0x02 Люди / 0x82 Инопл.)
      dirCam: 0xB49E,                 // привязка камеры игрока к управляемому роботу
      winHook: 0xAE6B,                // не выкидываем сразу при победе — даём 3,5 с баннера победы
      keys: ['9', '8', '6', '7', '0'],// 2-й игрок: Sinclair 1 → биты Kempston (0 = полёт / выбор)
      altKey: 'M',                    // подменю / отмена / выстрел в прямом управлении (1-й — Пробел, 2-й — M; по сети оба Пробел/B)
      block: []
    }
  },
  {
    id: 'raven', title: 'Чёрный Ворон', year: '1997 · Copper Feet',
    note: 'В 2,6× выше частота логики (20 к/с вместо 7,8 к/с), без тормозов в больших битвах, плавный 60–240 Гц скролл карты и PvP 1 на 1 (Люди против Кунгов).',
    file: 'raven.z80', fmt: 'z80',
    disks1p: ['raven_d1', 'raven_d2'], // 1P запускается с оригинальных 2 дисков FDI (заставка + меню + автоподхват диска 2)
    boot: [],                         // 128K-снимок начала 1-й миссии для мгновенного старта PvP по сети
    loop: 0x6935,                     // сразу после 693C/676C (общая точка после рендера и после каждого шага скролла)
    loopSig: [0x3A, 0x7D, 0x77, 0xB7],
    skipWait: [0x67BF, 0x67C0],       // пропускаем HALT в цикле скролла — темп ведёт PlusRunner ровно на tick
    skipWaitSig: [0x76, 0xCD, 0x2D, 0x43],
    tick: 2.5,                        // 2,5 кадра на проход (20 Гц вместо 7,8 Гц оригинала)
    boost: 10,                        // разгон ЦП ×10: проход за 0,56 кадра, AY-музыка в 50 Гц ISR сохраняет точный тон
    maxMove: 16,
    sprites: [],
    // Плавный 2D-скролл окна 192×192 (12×12 тайлов по 16×16 px): сдвиг камеры (797F, 7980) на 1 тайл = (-16, -16) px.
    isoScroll: { camXAddr: 0x797F, camYAddr: 0x7980, x0: 0, y0: 0, w: 192, h: 192, dxPerStep: -16, dyPerStep: -16 },
    // PvP 1 на 1 на 1-й карте: Хост — Люди (восток, 42,22), Гость — Кунги (северо-запад, 24,10, вместо ИИ).
    // Раздельные камеры, раздельный туман войны, живая 64×64 миникарта, сбор ресурсов, стройка, найм и бой в реальном времени.
    coop: {
      mode: 'raven',
      dualView: true,
      dual: [],
      aiSkips: [
        [0x6E68, 0x6E6B], // ИИ авторемонт зданий Кунгов (CE20)
        [0x6E6E, 0x6E71], // ИИ патруль юнитов Кунгов (C9F6)
        [0x6E74, 0x6E77], // ИИ выбор цели атаки (E3EA)
        [0x6E77, 0x6E7A], // 1P клики/приказы (C464) — заменены симметричным PvP-управлением обоих игроков
        [0x6E98, 0x6E9B], // ИИ волны и автоспавн врагов (E1C6)
        [0x6E9E, 0x6EA1], // скрипт 1-й миссии «построй 7 домов» (7A6B)
        [0x6EA4, 0x6EA7], // 1P проверка победы/поражения (6D0C)
        [0x6932, 0x6935]  // 1P блокирующий цикл скролла (676C)
      ],
      mainStep: 0x6E65,
      keys: ['9', '8', '6', '7', '0'],
      altKey: 'M',
      block: []
    }
  },
  {
    id: 'lode', title: 'Lode Runner 128K', year: '1984 · Brøderbund / Software Projects',
    note: 'Плавные 60–240 Гц без рывков и наложения цветов, ровный темп с сохранением 128K AY-музыки и звуков, кооператив вдвоём (общие жизни, ямы и золото).',
    file: 'LODE_128.SCL', fmt: 'scl',
    boot: [500, ['SPACE', 8], 120, ['ENTER', 8], 180, ['SPACE', 8], 40, ['2', 8], 20],   // заставка → экран читов → титульник → меню с «2 KEMPSTON»
    loop: 0x92A6,                     // HALT после EI (92A5): ждём ровный такт с включённым 50 Гц IM2 AY-драйвером
    loopSig: [0x76, 0xF3, 0xED, 0x4B],
    skipWaits: [[0x92A6, 0x92A7], [0x93C7, 0x93C8]],   // оба HALT главного цикла — темп ведёт PlusRunner ровно на tick
    tick: 2.0,                        // 2 кадра на проход (25 Гц логики = родной темп; ползунок −30%…+30% = 17,5..32,5 Гц)
    boost: 1,                         // родные 3,5 МГц (тик занимает ~0,5 кадра — 100% точные ROM-звуки 03B5 и 50 Гц AY без скачков cpu.t)
    maxMove: 8,
    sprites: [],
    lodeMode: true,                   // попиксельная 60–240 Гц отрисовка бегунов и стражей без color-clash
    // Кооператив вдвоём: 2-й бегун (ярко-голубой), общая таблица ям A136..A171, общее золото и жизни 9186,
    // стражи преследуют ближайшего живого игрока, раздельная гибель и возрождение со щитом.
    coop: {
      mode: 'lode',
      start: [['0', 8], 80, ['SPACE', 8], 420, ['SPACE', 8], 4],   // сразу Level 1 в активной игре
      dual: [],
      keys: ['9', '8', '6', '7', '0'],// 2-й игрок: Sinclair 1 → биты Kempston (0 = копать)
      block: [[0xA174, 0xA182], [0xA132, 0xA135], [0xA172]]
    }
  }
];

function PlusRunner(zx, prof) {
  const cpu = zx.cpu, F = () => zx.clock / zx.fps;   // тактов в кадре
  const tab = new Uint8Array(65536);
  tab[prof.loop] = 1;
  const SPR = {};
  for (const s of prof.sprites) { tab[s.at] = 1; SPR[s.at] = s; s.vis = new Map(); s.last = null; }
  const bb = prof.backbuf || null;
  const iso = prof.isoScroll || null;
  const slowSpans = prof.slowSpans || (prof.slowIsr ? [prof.slowIsr] : null);
  const BB_PLOT = new Set(bb ? bb.plotters : []);
  const BB_IGN = new Set(bb ? bb.ignoreRet : []);
  const BB_PLR = new Set(bb ? bb.playerRet2 : []);
  const BB_THR = new Set(bb ? bb.thrusterRet : []);
  const BB_CHG = new Set(bb ? bb.chargeRet : []);
  function initTabs() {
    tab[prof.loop] = 1;
    for (const s of prof.sprites) tab[s.at] = 1;
    if (prof.skipWait) tab[prof.skipWait[0]] |= 1;
    if (prof.skipWaits) for (const sw of prof.skipWaits) tab[sw[0]] |= 1;
    if (slowSpans) for (const sp of slowSpans) { tab[sp[0]] |= 1; tab[sp[1]] |= 1; }
    if (bb) for (const a of bb.plotters) tab[a] |= 1;
    if (prof.lodeMode) { tab[0x8A55] |= 1; tab[0x8FA1] |= 1; tab[0x920C] |= 1; tab[0x9CD3] |= 1; }
  }
  initTabs();
  let ev = null, moves = [], prevEv = null, loose = 0, next = 0, lastLoop = -1e12;
  let bbEv = null, curBb = [], prevBb = [];
  let prevCam = -1, prevCamY = -1;
  let visInit = false, visCam = 0, visFlyX = 0, visFlyY = 0, visFlyZ = 0;
  let neShipTmpl = null, neShadTmpl = null;
  const ticks = [];
  const SAME = {};
  const R = { prof, ticks, on: false, active: false, frames: 0, speed: 1, passN: 0, onPass: null, two: false, localSlot: 0, noMusic: false, subScroll: null, SAME, stat: { kill2: 0, exit1: 0, exit2: 0, hit2: 0 } };
  const co = prof.coop || null;

  // Буферы записей спрайта без выделения Map на каждый вызов рисования (меньше мусора для GC)
  const wBuf = new Uint8Array(6144), eBuf = new Uint8Array(6144);
  const wMark = new Uint32Array(6144), eMark = new Uint32Array(6144);
  const wIdx = [], eIdx = [];
  let evSeq = 0;

  // ---------- вдвоём ----------
  // Второй герой — те же процедуры игры, вызванные второй раз, когда в памяти на месте переменных героя лежат его переменные.
  // Всё состояние второго — в p2 (копия блока), поэтому машина двух игроков одинакова на обоих компьютерах.
  const NON_KILL = new Set(co && co.nonKillHits ? co.nonKillHits : []);
  const CLEAR_KILL = new Set(co && co.clearKill ? co.clearKill : []);
  function coopTab() {
    if (!co) return;
    for (const a of co.dual) tab[a] |= 1;
    if (co.hit) tab[co.hit] |= 1;
    if (co.kill) tab[co.kill] |= 1;
    for (const a of CLEAR_KILL) tab[a] |= 1;
    if (co.bulletSpawn) tab[co.bulletSpawn] |= 1;
    if (co.bulletRange) tab[co.bulletRange] |= 1;
    if (co.fallGuard) tab[co.fallGuard] |= 1;
    if (co.podHooks) for (const a of co.podHooks) tab[a] |= 1;
    if (co.podGrab) for (const a of co.podGrab) tab[a] |= 1;
    if (co.beamHud) for (const a of co.beamHud) tab[a] |= 1;
    if (co.aim) tab[co.aim] |= 1;
    if (co.aiSkip) tab[co.aiSkip] |= 1;
    if (co.mainStep) tab[co.mainStep] |= 1;
    if (co.postFly) tab[co.postFly] |= 1;
    if (co.skipOrigMenu) tab[co.skipOrigMenu[0]] |= 1;
    if (co.dirCheck) tab[co.dirCheck] |= 1;
    if (co.dirCam) tab[co.dirCam] |= 1;
    if (co.winHook) tab[co.winHook] |= 1;
    if (co.aiSkips) for (const sk of co.aiSkips) tab[sk[0]] |= 1;
    if (co.mode === 'lode') {
      for (const a of [0x8FA1, 0x8FD1, 0x920C, 0x9260, 0x92A8, 0x93B3, 0x958F, 0x9685, 0x9892, 0x9CD2, 0x9CD3]) tab[a] |= 1;
    }
  }
  const BA = [];
  if (co) for (const [a, b] of co.block) for (let x = a; x <= (b === undefined ? a : b); x++) BA.push(x);
  const DUAL = new Set(co ? co.dual : []);
  const POD_HOOKS = new Set(co && co.podHooks ? co.podHooks : []);
  const BEAM_HUD = new Set(co && co.beamHud ? co.beamHud : []);
  coopTab();
  const hero = [null, null, null];   // последний нарисованный кадр каждого героя (1 — первый, 2 — второй)
  const bulletOwner = new Uint8Array(co && co.bulletSlots ? co.bulletSlots : 8);
  bulletOwner.fill(1);
  let p2 = null, dual = null, inP2 = false, killP2 = false, p2keys = 0, p2alt = 0, zone0 = 0, trigger = 0, savedKemp = 0;
  let p1Dead = 0, p2Dead = 0, p1Inv = 0, p2Inv = 0, podOwner = 1, p1Cells = [];
  let ne = null;   // состояние PvP Nether Earth (2 независимых командира)
  let rv = null;   // состояние PvP Чёрный Ворон (Люди vs Кунги на 1-й карте)
  let lr = null;   // состояние кооператива Lode Runner 128K (2 бегуна)
  let lrPrevHero = [null, null, null];   // прошлые координаты P1/P2 для 60–240 Гц интерполяции
  let lrGuardVis = [];                   // плавное 2-тактовое скольжение стражей (12,5 Гц → 25 Гц → 60–240 Гц)
  const mkRvM = () => ({ on: 0, dx: 0, dy: 0, lmb: 0, rmb: 0, lmbNow: 0, rmbNow: 0 });
  let rvMouse = [mkRvM(), mkRvM()];
  R.feedRvMouse = (slot, dx, dy, lmb, rmb, on) => {
    const m = rvMouse[slot ? 1 : 0];
    if (!on) { m.on = 0; m.dx = 0; m.dy = 0; m.lmb = 0; m.rmb = 0; m.lmbNow = 0; m.rmbNow = 0; return; }
    m.on = 1;
    m.dx = Math.max(-256, Math.min(256, m.dx + (dx | 0)));
    m.dy = Math.max(-256, Math.min(256, m.dy + (dy | 0)));
    if (lmb) m.lmb = 1;
    if (rmb) m.rmb = 1;
    m.lmbNow = lmb ? 1 : 0;
    m.rmbNow = rmb ? 1 : 0;
  };
  const p1tmp = new Uint8Array(BA.length);
  const KB = co && typeof ZX_KEY_ID !== 'undefined' ? co.keys.map(k => ZX_KEY_ID[k]) : (co && R.keyIds ? R.keyIds : null);
  const ALT_ID = co && co.altKey && typeof ZX_KEY_ID !== 'undefined' ? ZX_KEY_ID[co.altKey] : -1;
  const SPACE_ID = typeof ZX_KEY_ID !== 'undefined' ? ZX_KEY_ID['SPACE'] : -1;
  const isKey = id => (zx.keys[(id / 5) | 0] >> (id % 5)) & 1;
  const idx = a => BA.indexOf(a);
  function readBlock() { const b = new Uint8Array(BA.length); for (let i = 0; i < BA.length; i++) b[i] = zx.mem(BA[i]); return b; }
  function writeBlock(b) { for (let i = 0; i < BA.length; i++) zx.poke(BA[i], b[i]); }
  // Приводим таблицу спрайтов героя (EF80..F87F) в соответствие с направлением взгляда активного героя (82FA).
  function syncFlip() {
    const fl = co && co.flip; if (!fl) return;
    const want = zx.mem(fl.dir) === 0xFF ? 1 : 0;
    if (zx.mem(fl.flag) === want) return;
    zx.poke(fl.flag, want);
    const lut = fl.lut, end = fl.table + fl.rows * 3;
    for (let a = fl.table; a < end; a += 3) {
      const b0 = zx.mem(lut | zx.mem(a)), b1 = zx.mem(lut | zx.mem(a + 1)), b2 = zx.mem(lut | zx.mem(a + 2));
      zx.poke(a, b2); zx.poke(a + 1, b1); zx.poke(a + 2, b0);
    }
  }
  // Проверка настоящей карты стен/пола 0x6100 (как в 80C1/80F3/814E): герой занимает 3..4 клетки в ширину и 4..5 в высоту.
  function solidScore(px, py) {
    if (!co || !co.map) return 0;
    let hit = 0;
    const cx = (px & 0x7C) >> 2, cw = (px & 3) ? 4 : 3;
    const cy = (py & 0xF8) >> 3, ch = (py & 7) ? 5 : 4;
    for (let r = 0; r < ch; r++) {
      const row = cy + r;
      if (row < 0 || row >= 24) continue;
      for (let dc = 0; dc < cw; dc++) {
        const col = cx + dc;
        if (col >= 0 && col < 32 && zx.mem(co.map + row * 32 + col) !== 0) hit++;
      }
    }
    return hit;
  }
  function hasFloor(px, py) {
    if (!co || !co.map || (py & 7)) return false;
    const cx = (px & 0x7C) >> 2, cw = (px & 3) ? 4 : 3, row = (py >> 3) + 4;
    if (row < 0 || row >= 24) return false;
    for (let dc = 0; dc < cw; dc++) {
      const col = cx + dc;
      if (col >= 0 && col < 32 && zx.mem(co.map + row * 32 + col) !== 0) return true;
    }
    return false;
  }
  // Выравниваем Y на сетку 8 px (после выхода из зоны в прыжке Y бывает, например, 94 —
  // при сброшенном прыжке падение по +4 проскакивало бы проверку пола Y%8==0 и герой проваливался в текстуры).
  function snapY(x, y) {
    const yUp = y & 0xF8, yDn = Math.min(152, (y + 7) & 0xF8);
    if (yUp === y && solidScore(x, yUp) === 0) return yUp;
    for (const cy of [yUp, yDn, Math.max(0, yUp - 8), Math.min(152, yDn + 8)]) {
      if (solidScore(x, cy) === 0) return cy;
    }
    return yUp;
  }
  function pathClear(x0, x1, y, maxSolid) {
    const step = x1 >= x0 ? 2 : -2;
    for (let x = x0; x !== x1; x += step) {
      if ((step > 0 && x > x1) || (step < 0 && x < x1)) break;
      if (solidScore(x, y) > maxSolid) return false;
    }
    return solidScore(x1, y) <= maxSolid;
  }
  function pickOffset(x, y, wantDx) {
    if (!wantDx) return 0;
    const base = solidScore(x, y), baseFloor = hasFloor(x, y);
    const cands = [wantDx, 4, 2, -4, -6, 0];
    // Сначала ищем свободную позицию с полом под ногами (если у первого тоже есть пол), иначе любую свободную.
    for (const needFloor of baseFloor ? [true, false] : [false]) {
      for (const d of cands) {
        const nx = x + d;
        if (nx < 0 || nx >= 0x74) continue;
        if (!pathClear(x, nx, y, base)) continue;
        if (needFloor && !hasFloor(nx, y)) continue;
        return d;
      }
    }
    return 0;
  }
  // Новый герой из блока другого: рядом (dx на свободной клетке), выровнен по Y на сетку 8 px, свой цвет, без прошлого кадра.
  function cloneFor(b, colour, dx) {
    const c = b.slice(), ix = idx(co.pos), iy = idx(co.pos + 1);
    const rx = idx(co.respawn), ry = idx(co.respawn + 1);
    const ny = snapY(c[ix], c[iy]);
    const shift = pickOffset(c[ix], ny, dx);
    const nx = (shift && c[ix] + shift >= 0 && c[ix] + shift < 0x74) ? c[ix] + shift : c[ix];
    c[ix] = nx; c[iy] = ny;
    c[rx] = nx; c[ry] = ny;
    for (let i = 0; i < co.img[1]; i++) c[idx(co.img[0] + i)] = 0;
    if (co.zeroOnClone) for (const a of co.zeroOnClone) { const j = idx(a); if (j >= 0) c[j] = 0; }
    c[idx(co.frame)] = 0xFF; c[idx(co.dying)] = 0; c[idx(co.colour[0])] = colour;
    return c;
  }
  function swapIn() {
    for (let i = 0; i < BA.length; i++) { p1tmp[i] = zx.mem(BA[i]); zx.poke(BA[i], p2[i]); }
    savedKemp = zx.kempston; zx.kempston = p2keys; inP2 = true;
    syncFlip();
  }
  function swapOut() {
    for (let i = 0; i < BA.length; i++) { p2[i] = zx.mem(BA[i]); zx.poke(BA[i], p1tmp[i]); }
    zx.kempston = savedKemp; inP2 = false;
    syncFlip();
  }
  const regsOf = s => ({ a: s.a, f: s.f, b: s.b, c: s.c, d: s.d, e: s.e, h: s.h, l: s.l, ix: s.ix, iy: s.iy });
  const retOf = sp => zx.mem(sp) | (zx.mem((sp + 1) & 0xFFFF) << 8);
  // Повторный вызов той же процедуры: адрес возврата снова на стек, PC — на вход, регистры — как при первом вызове.
  function recall(d) {
    cpu.setState(Object.assign(regsOf(d.regs), { sp: d.sp, pc: d.X }));
    zx.poke(d.sp, d.R & 255); zx.poke((d.sp + 1) & 0xFFFF, d.R >> 8);
  }
  function finish(d) { tab[d.R] &= ~4; dual = null; }
  // ---------- R-Type кооператив ----------
  function rtypeCellFree(x, y, margin = 1) {
    if (y < 2 || y > 16 || x < 2 || x > 26) return false;
    for (let dy = -margin; dy <= margin; dy++) {
      const r = y + dy; if (r < 0 || r >= 20) return false;
      for (let dx = -1; dx <= 4; dx++) {
        const c = x + dx;
        if (c >= 1 && c <= 30 && zx.mem(0x7E00 + (r << 5) + c) >= 0xDC) return false;
      }
    }
    return true;
  }
  function rtypeFindY(x, prefY) {
    const cands = [prefY, prefY - 3, prefY + 3, 8, 9, 7, 10, 6, 11, 5, 12, 4, 13, 3, 14, 2, 15];
    for (const y of cands) if (rtypeCellFree(x, y, 1)) return y;
    for (const y of cands) if (rtypeCellFree(x, y, 0)) return y;
    return Math.max(2, Math.min(15, prefY));
  }
  function spawnRtypeP2() {
    const b = readBlock();
    const x1 = b[idx(0x7AA1)], y1 = b[idx(0x7AA2)];
    const y2 = rtypeFindY(x1, y1 - 3 >= 2 ? y1 - 3 : y1 + 3);
    b[idx(0x74FA)] = 0; b[idx(0x7AA1)] = x1; b[idx(0x7AA2)] = y2; b[idx(0x7AA3)] = 0; b[idx(0x7AA4)] = 3;
    b[idx(0x7A98)] = 0; b[idx(0x7ABF)] = 0; b[idx(0x7ABA)] = 0; b[idx(0x7A97)] = 0;
    b[idx(0x83E2)] = 0; b[idx(0x83E3)] = 0; b[idx(0x83E4)] = 0; b[idx(0x7AC0)] = 0;
    p2 = b; p1Dead = 0; p2Dead = 0; p1Inv = 0; p2Inv = 0; podOwner = 1; p1Cells.length = 0;
  }
  function respawnRtype(who) {
    const oy = who === 1 ? (p2 && p2[idx(0x7AA4)] ? p2[idx(0x7AA2)] : 8) : (zx.mem(0x7AA4) ? zx.mem(0x7AA2) : 8);
    const x = 4, y = rtypeFindY(x, oy);
    zx.poke(0x7AA1, x); zx.poke(0x7AA2, y); zx.poke(0x7AA3, 0); zx.poke(0x7AA4, 3);
    zx.poke(0x7A98, 0x20); zx.poke(0x7ABF, 0); zx.poke(0x7ABA, 0); zx.poke(0x7A97, 0);
    if (who === 1) p1Inv = 38; else p2Inv = 38;
  }
  function saveClearP1Cells() {
    p1Cells.length = 0;
    if (zx.mem(0x7AA4) === 0) return;
    const x1 = zx.mem(0x7AA1), y1 = zx.mem(0x7AA2);
    for (let dy = -1; dy <= 1; dy++) {
      const r = y1 + dy; if (r < 0 || r >= 20) continue;
      for (let dx = -2; dx <= 5; dx++) {
        const c = x1 + dx; if (c < 1 || c > 30) continue;
        const off = (r << 5) | c, v = zx.mem(0x7E00 + off);
        if ((v >= 2 && v <= 4) || v === 0x62 || (v >= 0x63 && v <= 0x6A)) {
          p1Cells.push(off, v);
          zx.poke(0x7E00 + off, 0);
        }
      }
    }
  }
  function restoreP1Cells() {
    for (let i = 0; i < p1Cells.length; i += 2) {
      const off = p1Cells[i], v = p1Cells[i + 1];
      if (zx.mem(0x7E00 + off) === 0) zx.poke(0x7E00 + off, v);
    }
    p1Cells.length = 0;
  }
  function rtypeDetachPod() {
    for (const a of [0x7AA8, 0x7AAB, 0x7AAE]) {
      const v = zx.mem(a);
      if (v === 1 || v === 2) zx.poke(a, 3);
    }
    podOwner = 1;
  }
  function rtypeSpawnExpl(x, y) {
    for (let i = 0; i < 20; i++) {
      const a = 0x5FC1 + i * 3;
      if (zx.mem(a) === 0) {
        zx.poke(a, 0x28); zx.poke(a + 1, x); zx.poke(a + 2, y > 0 ? y - 1 : 0);
        return;
      }
    }
  }
  function rtypeClearCol() {
    zx.poke(0x7A95, 0); zx.poke(0x71E0, 0);
    for (let a = 0x7AD8; a <= 0x7AE6; a++) zx.poke(a, 0);
  }
  function rtypeCoopHook(pc) {
    if (dual && pc === dual.R && cpu.getState().sp === ((dual.sp + 2) & 0xFFFF)) {
      const d = dual;
      if (d.phase === 1) {
        if (d.X === 0x94F1) saveClearP1Cells();
        swapIn(); d.phase = 2;
        if (d.X === 0x94F1) {
          const infLives = zx.mem(0x91FE) === 0x00;
          if (p2Dead > 0) { if (--p2Dead === 0) respawnRtype(2); }
          else if (p2Inv > 0) p2Inv--;
          else if (zx.mem(0x7AA4) === 0 && (infLives || zx.mem(0x7AA0) > 0) && zx.mem(0x83F2) === 0) {
            if (!infLives) zx.poke(0x7AA0, zx.mem(0x7AA0) - 1);
            p2Dead = 15;
          }
        }
        recall(d); return true;
      }
      if (d.X === 0x8B06) zx.poke(0x74FA, (zx.mem(0x74FA) & ~0x20) | (p2alt ? 0x20 : 0));
      if (d.X === 0x94F1) restoreP1Cells();
      swapOut(); finish(d);
      return false;
    }
    if (!p2) return false;
    // Не даём шкале BEAM второго игрока перетирать активную шкалу первого на HUD.
    if (inP2 && BEAM_HUD.has(pc) && p1tmp[idx(0x7ABF)] > 0) {
      cpu.setState({ pc: (pc + 3) & 0xFFFF }); cpu.t += 10; return true;
    }
    // Захват капсулы Force ближайшим живым игроком (9811: LD A,(7AA1); 981F: после LD (7AA3),A).
    if (co.podGrab) {
      if (pc === co.podGrab[0]) {
        const s = cpu.getState(), hl = (s.h << 8) | s.l;
        const px = zx.mem((hl + 1) & 0xFFFF), py = zx.mem((hl + 2) & 0xFFFF);
        const p1A = inP2 ? p1tmp[idx(0x7AA4)] : zx.mem(0x7AA4);
        const p2A = inP2 ? zx.mem(0x7AA4) : p2[idx(0x7AA4)];
        const x1 = inP2 ? p1tmp[idx(0x7AA1)] : zx.mem(0x7AA1), y1 = inP2 ? p1tmp[idx(0x7AA2)] : zx.mem(0x7AA2);
        const x2 = inP2 ? zx.mem(0x7AA1) : p2[idx(0x7AA1)], y2 = inP2 ? zx.mem(0x7AA2) : p2[idx(0x7AA2)];
        const d1 = p1A ? Math.abs(px - x1) + Math.abs(py - y1) : 999;
        const d2 = p2A ? Math.abs(px - x2) + Math.abs(py - y2) : 999;
        podOwner = d2 < d1 ? 2 : 1;
        cpu.setState({ a: podOwner === 2 ? x2 : x1, pc: 0x9814 }); cpu.t += 13; return true;
      }
      if (pc === co.podGrab[1]) {
        const side = zx.mem(0x7AA3);
        if (podOwner === 2 && !inP2) { p2[idx(0x7AA3)] = side; zx.poke(0x7AA3, 0); }
        else if (podOwner === 1 && inP2) { p1tmp[idx(0x7AA3)] = side; zx.poke(0x7AA3, 0); }
        return false;
      }
    }
    // Прицеливание вражеских пуль (C324..C340): выбираем ближайший живой корабль.
    if (co.aim && pc === co.aim) {
      const s = cpu.getState();
      const p1A = zx.mem(0x7AA4) !== 0, p2A = p2[idx(0x7AA4)] !== 0;
      const x1 = zx.mem(0x7AA1), y1 = zx.mem(0x7AA2), x2 = p2[idx(0x7AA1)], y2 = p2[idx(0x7AA2)];
      let tx = x1, ty = y1;
      if (p2A && (!p1A || (Math.abs(x2 - s.c) + Math.abs(y2 - s.b)) < (Math.abs(x1 - s.c) + Math.abs(y1 - s.b)))) {
        tx = x2; ty = y2;
      }
      let e = 0x10;
      if (ty > s.b) e |= 2; else if (ty < s.b) e |= 1;
      if (tx > s.c) e |= 8; else if (tx < s.c) e |= 4;
      cpu.setState({ e, pc: 0xC340 }); cpu.t += 48; return true;
    }
    // Единая точка гибели 91F2 (из 94F1: 956D/9574, или из вражеских пуль C3CE).
    if (pc === co.kill) {
      const s = cpu.getState();
      const inMove = !!(dual && dual.X === 0x94F1);
      let who = 1;
      if (inMove) {
        who = inP2 ? 2 : 1;
      } else {
        const p2A = p2[idx(0x7AA4)] !== 0, x2 = p2[idx(0x7AA1)], y2 = p2[idx(0x7AA2)];
        const p1A = zx.mem(0x7AA4) !== 0, x1 = zx.mem(0x7AA1), y1 = zx.mem(0x7AA2);
        const hit2 = p2A && s.b === y2 && s.c >= x2 && s.c <= x2 + 2;
        const hit1 = p1A && s.b === y1 && s.c >= x1 && s.c <= x1 + 2;
        who = hit2 && !hit1 ? 2 : (hit1 ? 1 : (p2A && !p1A ? 2 : 1));
        const bul = ((s.h << 8) | s.l) - 2;
        if (bul >= 0x8386 && bul < 0x83DA) zx.poke(bul, 0);
      }
      if ((who === 1 && p1Inv > 0) || (who === 2 && p2Inv > 0)) {
        rtypeClearCol();
        if (inMove) { cpu.setState({ pc: 0x9577 }); cpu.t += 10; return true; }
        cpu.setState({ pc: retOf(s.sp), sp: (s.sp + 2) & 0xFFFF }); cpu.t += 10; return true;
      }
      const infLives = zx.mem(0x91FE) === 0x00;
      const lives = zx.mem(0x7AA0);
      let wx, wy, otherAlive;
      if (who === 2) {
        R.stat.kill2++;
        if (inP2) {
          wx = zx.mem(0x7AA1); wy = zx.mem(0x7AA2);
          zx.poke(0x7AA4, 0); zx.poke(0x7AA3, 0); zx.poke(0x7A98, 0); zx.poke(0x7ABF, 0); zx.poke(0x7ABA, 0); zx.poke(0x7A97, 0);
          otherAlive = p1tmp[idx(0x7AA4)] !== 0 || p1Dead > 0;
        } else {
          wx = p2[idx(0x7AA1)]; wy = p2[idx(0x7AA2)];
          p2[idx(0x7AA4)] = 0; p2[idx(0x7AA3)] = 0; p2[idx(0x7A98)] = 0; p2[idx(0x7ABF)] = 0; p2[idx(0x7ABA)] = 0; p2[idx(0x7A97)] = 0;
          otherAlive = zx.mem(0x7AA4) !== 0 || p1Dead > 0;
        }
      } else {
        wx = zx.mem(0x7AA1); wy = zx.mem(0x7AA2);
        zx.poke(0x7AA4, 0); zx.poke(0x7AA3, 0); zx.poke(0x7A98, 0); zx.poke(0x7ABF, 0); zx.poke(0x7ABA, 0); zx.poke(0x7A97, 0);
        otherAlive = p2[idx(0x7AA4)] !== 0 || p2Dead > 0;
      }
      if (podOwner === who) rtypeDetachPod();
      rtypeClearCol();
      if (infLives || lives > 0) {
        if (!infLives) zx.poke(0x7AA0, lives - 1);
        if (who === 1) p1Dead = 25; else p2Dead = 25;
        rtypeSpawnExpl(wx, wy);
        // Вызываем F87C (звук взрыва HL=0983), затем C48D (перерисовка иконок жизней), затем обычный возврат.
        const nsp = (s.sp - 2) & 0xFFFF;
        zx.poke(nsp, 0x8D); zx.poke((nsp + 1) & 0xFFFF, 0xC4);
        cpu.setState({ sp: nsp, h: 0x09, l: 0x83, pc: 0xF87C }); cpu.t += 20; return true;
      }
      if (otherAlive) {
        if (who === 1) p1Dead = 0; else p2Dead = 0;
        rtypeSpawnExpl(wx, wy);
        cpu.setState({ h: 0x09, l: 0x83, pc: 0xF87C }); cpu.t += 20; return true;
      }
      // Последний живой игрок погиб при 0 жизней → штатный 91F2 (GAME OVER).
      if (inP2) { restoreP1Cells(); swapOut(); }
      if (dual) finish(dual);
      zx.poke(0x7AA0, 1);
      return false;
    }
    if (dual) return false;
    if (DUAL.has(pc)) {
      const s = cpu.getState(), R0 = retOf(s.sp);
      if (R0 < co.from[0] || R0 >= co.from[1]) return false;
      if (pc === 0x94F1) {
        const infLives = zx.mem(0x91FE) === 0x00;
        if (p1Dead > 0) { if (--p1Dead === 0) respawnRtype(1); }
        else if (p1Inv > 0) p1Inv--;
        else if (zx.mem(0x7AA4) === 0 && (infLives || zx.mem(0x7AA0) > 0) && zx.mem(0x83F2) === 0) {
          if (!infLives) zx.poke(0x7AA0, zx.mem(0x7AA0) - 1);
          p1Dead = 15;
        }
      }
      dual = { X: pc, R: R0, sp: s.sp, regs: regsOf(s), phase: 1 }; tab[R0] |= 4;
      return false;
    }
    if (POD_HOOKS.has(pc) && podOwner === 2 && p2[idx(0x7AA4)] !== 0) {
      const s = cpu.getState(), R0 = retOf(s.sp);
      if (R0 < co.from[0] || R0 >= co.from[1]) return false;
      swapIn(); dual = { X: pc, R: R0, sp: s.sp, regs: regsOf(s), phase: 2 }; tab[R0] |= 4;
      return false;
    }
    return false;
  }
  // ---------- Nether Earth: плавный слой фона/платформы и PvP 1 на 1 с оригинальными интерфейсами ----------
  const NE_PARTS = [
    { name: 'БИПОД',    cost: 3,  res: 6, h: 0x0B },
    { name: 'ТРАКИ',    cost: 5,  res: 6, h: 0x07 },
    { name: 'АНТИГРАВ', cost: 10, res: 6, h: 0x08 },
    { name: 'ПУШКИ',    cost: 2,  res: 5, h: 0x06 },
    { name: 'РАКЕТЫ',   cost: 4,  res: 4, h: 0x06 },
    { name: 'ФАЗОРЫ',   cost: 4,  res: 3, h: 0x07 },
    { name: 'А-БОМБА',  cost: 20, res: 2, h: 0x07 },
    { name: 'ЭЛЕКТР.',  cost: 3,  res: 1, h: 0x07 }
  ];
  function runZ80Sub(addr, regs, maxSteps = 140000, stopPC = -1) {
    const st = cpu.getState();
    const sp0 = (st.sp - 2) & 0xFFFF;
    const s0 = zx.mem(sp0), s1 = zx.mem((sp0 + 1) & 0xFFFF);
    const SENT = 0x0038;
    zx.poke(sp0, SENT & 255); zx.poke((sp0 + 1) & 0xFFFF, SENT >> 8);
    cpu.setState(Object.assign({}, regs || {}, { sp: sp0, pc: addr, iff1: 0, iff2: 0, halted: 0, t: 0 }));
    for (let i = 0; i < maxSteps; i++) {
      cpu.step();
      const cur = cpu.getState();
      if (cur.pc === stopPC || (cur.pc === SENT && cur.sp === st.sp)) break;
    }
    zx.poke(sp0, s0); zx.poke((sp0 + 1) & 0xFFFF, s1);
    cpu.setState(st);
  }
  const neMapAddr = (x, y) => ((0xDD + ((y & 15) << 1) + ((x >> 8) & 1)) << 8) | (x & 255);
  function neEnsureShipSprites() {
    if (neShipTmpl && neShadTmpl) return;
    // Извлекаем точные непрозрачные спрайты летающей платформы (0) и тени (1) один раз через штатный CF2D.
    const svBuf = new Uint8Array(3200), svStk = new Uint8Array(64), svCf = zx.mem(0xCF3F);
    const spTop = cpu.getState().sp;
    for (let i = 0; i < 3200; i++) svBuf[i] = zx.mem(0x5B00 + i);
    for (let i = 0; i < 64; i++) svStk[i] = zx.mem((spTop - 64 + i) & 0xFFFF);
    const extract = spriteA => {
      for (let i = 0; i < 3200; i++) zx.poke(0x5B00 + i, 0x00);
      zx.poke(0xCF3F, 0);
      runZ80Sub(0xCF2D, { a: spriteA, e: 16, d: 8 });
      const b0 = new Uint8Array(3200);
      for (let i = 0; i < 3200; i++) b0[i] = zx.mem(0x5B00 + i);
      for (let i = 0; i < 3200; i++) zx.poke(0x5B00 + i, 0xFF);
      zx.poke(0xCF3F, 0);
      runZ80Sub(0xCF2D, { a: spriteA, e: 16, d: 8 });
      const pts = [];
      for (let row = 0; row < 160; row++) {
        const base = row * 20;
        for (let col = 0; col < 20; col++) {
          const i0 = b0[base + col], i1 = zx.mem(0x5B00 + base + col);
          const mask = i0 | (~i1 & 255);
          if (!mask) continue;
          for (let k = 0; k < 8; k++) {
            if ((mask >> (7 - k)) & 1) pts.push(8 + col * 8 + k, 8 + row, (i0 >> (7 - k)) & 1);
          }
        }
      }
      return Int16Array.from(pts);
    };
    neShipTmpl = extract(0);
    neShadTmpl = extract(1);
    for (let i = 0; i < 3200; i++) zx.poke(0x5B00 + i, svBuf[i]);
    for (let i = 0; i < 64; i++) zx.poke((spTop - 64 + i) & 0xFFFF, svStk[i]);
    zx.poke(0xCF3F, svCf);
  }
  function neRenderBgScr(cam, flyX, flyY, hideX2 = -1, hideY2 = -1) {
    // Чистый рендер поля боя 160×160 БЕЗ летающей платформы и её тени (восстанавливает всю память бит-в-бит).
    const svScr = new Uint8Array(6144), svBuf = new Uint8Array(3200), svStk = new Uint8Array(64), svFd = new Uint8Array(64);
    const spTop = cpu.getState().sp;
    for (let i = 0; i < 6144; i++) svScr[i] = zx.mem(0x4000 + i);
    for (let i = 0; i < 3200; i++) svBuf[i] = zx.mem(0x5B00 + i);
    for (let i = 0; i < 64; i++) svStk[i] = zx.mem((spTop - 64 + i) & 0xFFFF);
    for (let i = 0; i < 64; i++) svFd[i] = zx.mem(0xFD00 + i);
    const svCf = zx.mem(0xCF3F), svP0 = zx.mem(0xCCD0), svP1 = zx.mem(0xCCD1), svP2 = zx.mem(0xCCD2);
    const m1 = neMapAddr(flyX, flyY), v1 = zx.mem(m1);
    const m2 = hideX2 >= 0 ? neMapAddr(hideX2, hideY2) : -1, v2 = m2 >= 0 ? zx.mem(m2) : 0;
    zx.poke(m1, v1 & ~0x80);
    if (m2 >= 0) zx.poke(m2, zx.mem(m2) & ~0x80);
    // Пропускаем ccd0..cce5 (рисование тени) на время одного прохода CCBD
    zx.poke(0xCCD0, 0xC3); zx.poke(0xCCD1, 0xE8); zx.poke(0xCCD2, 0xCC);
    const f6 = (0xDD00 + cam) & 0xFFFF;
    zx.poke(0xFD0A, cam & 255); zx.poke(0xFD0B, cam >> 8);
    zx.poke(0xFD06, f6 & 255); zx.poke(0xFD07, f6 >> 8);
    zx.poke(0xFD11, 0); zx.poke(0xFD12, 0);
    runZ80Sub(0xCCBD);
    const outBg = new Uint8Array(6912);
    for (let i = 0; i < 6912; i++) outBg[i] = zx.mem(0x4000 + i);
    // Восстанавливаем всё бит-в-бит
    for (let i = 0; i < 6144; i++) zx.poke(0x4000 + i, svScr[i]);
    for (let i = 0; i < 3200; i++) zx.poke(0x5B00 + i, svBuf[i]);
    for (let i = 0; i < 64; i++) zx.poke((spTop - 64 + i) & 0xFFFF, svStk[i]);
    for (let i = 0; i < 64; i++) zx.poke(0xFD00 + i, svFd[i]);
    zx.poke(0xCF3F, svCf); zx.poke(0xCCD0, svP0); zx.poke(0xCCD1, svP1); zx.poke(0xCCD2, svP2);
    if (m2 >= 0) zx.poke(m2, v2);
    zx.poke(m1, v1);
    return outBg;
  }
  function neCheckCost(side, mask) {
    const base = side ? 0xFD4A : 0xFD22;
    const res = [];
    for (let i = 0; i < 7; i++) res.push(zx.mem(base + i));
    let def = 0;
    for (let b = 0; b < 8; b++) {
      if (!(mask & (1 << b))) continue;
      const p = NE_PARTS[b];
      if (res[p.res] >= p.cost) res[p.res] -= p.cost;
      else { def += p.cost - res[p.res]; res[p.res] = 0; }
    }
    if (res[0] < def) return null;
    res[0] -= def;
    return res;
  }
  function neCountRobots(side) {
    let n = 0;
    const start = side ? 24 : 0;
    for (let i = 0; i < 24; i++) if (zx.mem(0xDA00 + (start + i) * 16 + 1)) n++;
    return n;
  }
  function nePadFree(bx, by) {
    const m = neMapAddr(bx, by);
    let v = zx.mem(m) | zx.mem((m + 0x200) & 0xFFFF) | zx.mem((m + 0x1FF) & 0xFFFF) | zx.mem((m + 0x201) & 0xFFFF);
    return (v & 0x40) === 0;
  }
  function neEnsureHelipads() {
    // Ставим посадочную площадку 'H' (type 0 в FF01) на крышу ВСЕХ 4 баз (включая базы Инопланетян),
    // чтобы оба игрока визуально видели площадку и могли садиться на свои базы как в оригинале!
    for (let b = 0; b < 4; b++) {
      const a = 0xFD70 + b * 5;
      const bx = zx.mem(a) | (zx.mem(a + 1) << 8), by = zx.mem(a + 2);
      const hl = neMapAddr(bx, by - 4), lo = hl & 255, hi = hl >> 8;
      let found = false;
      for (let i = 0; i < 0x38; i++) {
        const e = 0xFF01 + i * 3;
        if (zx.mem(e) === lo && zx.mem(e + 1) === hi && zx.mem(e + 2) === 0) { found = true; break; }
      }
      if (!found) runZ80Sub(0xBC43, { h: hi, l: lo, c: 0 });
    }
  }
  function neSpawnRobot(side, baseIdx, mask, free = false) {
    if (!(mask & 7) || !(mask & 0x78)) return false;
    const a = 0xFD70 + baseIdx * 5;
    const bx = zx.mem(a) | (zx.mem(a + 1) << 8), by = zx.mem(a + 2);
    if (!nePadFree(bx, by)) return false;
    const start = side ? 24 : 0;
    let slot = -1;
    for (let i = 0; i < 24; i++) if (zx.mem(0xDA00 + (start + i) * 16 + 1) === 0) { slot = start + i; break; }
    if (slot < 0) return false;
    let nextRes = null;
    if (!free) {
      nextRes = neCheckCost(side, mask);
      if (!nextRes) return false;
      const base = side ? 0xFD4A : 0xFD22;
      for (let i = 0; i < 7; i++) zx.poke(base + i, nextRes[i]);
    }
    let hgt = 0;
    for (let b = 0; b < 8; b++) if (mask & (1 << b)) hgt += NE_PARTS[b].h;
    const iy = 0xDA00 + slot * 16;
    zx.poke(iy + 5, 0x04); zx.poke(iy + 6, 0x05); zx.poke(iy + 7, mask);
    zx.poke(iy + 8, 0x04); zx.poke(iy + 9, hgt); zx.poke(iy + 10, side ? 0x80 : 0x00);
    zx.poke(iy + 11, 0x00); zx.poke(iy + 12, 0x64); zx.poke(iy + 13, 0x00);
    zx.poke(iy + 14, 0xFF); zx.poke(iy + 15, 0x01);
    runZ80Sub(0xCC7C, { iy, h: bx >> 8, l: bx & 255, b: by });
    runZ80Sub(0xBB40);
    runZ80Sub(0xD293);
    return true;
  }
  function neInitPvp() {
    // Очищаем случайно созданных ботом роботов во время загрузки
    for (let i = 0; i < 48; i++) {
      const iy = 0xDA00 + i * 16;
      if (!zx.mem(iy + 1)) continue;
      const ma = zx.mem(iy) | (zx.mem(iy + 1) << 8);
      zx.poke(ma, zx.mem(ma) & ~0x40);
      const rx = zx.mem(iy + 2) | (zx.mem(iy + 3) << 8), ry = zx.mem(iy + 4);
      const b = (zx.mem(iy + 10) >> 7) & 1;
      runZ80Sub(0xD65A, { h: rx >> 8, l: rx & 255, c: ry, b });
      for (let k = 0; k < 16; k++) zx.poke(iy + k, 0);
    }
    // Симметричный баланс PvP: 2 базы Людям (0, 1) и 2 базы Инопланетянам (2, 3), по 50 ресурсов и по 1 стартовому роботу.
    runZ80Sub(0xBB86, { a: 0, b: 0 });
    runZ80Sub(0xBB86, { a: 1, b: 0 });
    runZ80Sub(0xBB86, { a: 2, b: 1 });
    runZ80Sub(0xBB86, { a: 3, b: 1 });
    neEnsureHelipads();
    runZ80Sub(0xBB09);
    for (let i = 0; i < 7; i++) { zx.poke(0xFD22 + i, i === 0 ? 50 : 0); zx.poke(0xFD4A + i, i === 0 ? 50 : 0); }
    zx.poke(0xFD60, 0);
    neSpawnRobot(0, 0, 0x0A, true);   // стартовый робот Людей у базы 0 (Гусеницы + Пушки)
    neSpawnRobot(1, 3, 0x0A, true);   // стартовый робот Инопланетян у базы 3 (Гусеницы + Пушки)
    runZ80Sub(0xBB40);
    runZ80Sub(0xD293);
    const mkP = (side, cam, flyX, flyY) => ({
      side, cam, flyX, flyY, flyZ: 2, hover: 0,
      mode: 'fly', buildBase: side ? 3 : 0, buildCol: 2, buildRow: 0, buildMask: 0,
      robotIdx: -1, rmCur: 4, roCur: 1, distDir: 1, distVal: 10, subKind: 0, rsCur: 1, rcCur: 6, directRet: 'rmenu',
      inp: 0, prevInp: 0, alt: 0, prevAlt: 0, fireCool: 0, msg: ''
    });
    ne = { P: [mkP(0, 0x0000, 0x0011, 10), mkP(1, 0x01D8, 0x01E9, 8)], winner: 0, baseSig: 0 };
    ne.baseSig = (zx.mem(0xFD3A) << 4) | zx.mem(0xFD42);
  }
  function neExitToFly(p) {
    // Выход из базы/робота в полёт: ставим hover = 5, как в оригинале (A80D / CB93), чтобы платформа сама взлетела!
    p.mode = 'fly'; p.robotIdx = -1; p.hover = 5; p.msg = '';
    if (p.side === 0) zx.poke(0xFD30, 5);
  }
  function neMoveFlyP2(p, inp) {
    // Сохраняем состояние летающей машины 1-го игрока (P1) и двигаем P2 штатным AF11 (все 5 бит, включая Огонь=Полёт!).
    const sCam = zx.mem(0xFD0A) | (zx.mem(0xFD0B) << 8), sF6 = zx.mem(0xFD06) | (zx.mem(0xFD07) << 8);
    const sX = zx.mem(0xFD0E) | (zx.mem(0xFD0F) << 8), sY = zx.mem(0xFD0D), sZ = zx.mem(0xFD10);
    const sH = zx.mem(0xFD30), sC = zx.mem(0xFD0C), sE = zx.mem(0xFD1E);
    const p1m = neMapAddr(sX, sY), p1mv = zx.mem(p1m);
    zx.poke(p1m, p1mv & ~0x80);
    const p2m0 = neMapAddr(p.flyX, p.flyY);
    zx.poke(p2m0, zx.mem(p2m0) | 0x80);
    const f6 = (0xDD00 + p.cam) & 0xFFFF;
    zx.poke(0xFD0A, p.cam & 255); zx.poke(0xFD0B, p.cam >> 8);
    zx.poke(0xFD06, f6 & 255); zx.poke(0xFD07, f6 >> 8);
    zx.poke(0xFD0E, p.flyX & 255); zx.poke(0xFD0F, p.flyX >> 8);
    zx.poke(0xFD0D, p.flyY); zx.poke(0xFD10, p.flyZ);
    zx.poke(0xFD30, p.hover); zx.poke(0xFD0C, inp & 0x1F); zx.poke(0xFD1E, 0);
    runZ80Sub(0xAF11);
    p.cam = zx.mem(0xFD0A) | (zx.mem(0xFD0B) << 8);
    p.flyX = zx.mem(0xFD0E) | (zx.mem(0xFD0F) << 8);
    p.flyY = zx.mem(0xFD0D); p.flyZ = zx.mem(0xFD10); p.hover = zx.mem(0xFD30);
    const p2m1 = neMapAddr(p.flyX, p.flyY);
    zx.poke(p2m1, zx.mem(p2m1) & ~0x80);
    // Возвращаем P1
    zx.poke(0xFD0A, sCam & 255); zx.poke(0xFD0B, sCam >> 8);
    zx.poke(0xFD06, sF6 & 255); zx.poke(0xFD07, sF6 >> 8);
    zx.poke(0xFD0E, sX & 255); zx.poke(0xFD0F, sX >> 8);
    zx.poke(0xFD0D, sY); zx.poke(0xFD10, sZ);
    zx.poke(0xFD30, sH); zx.poke(0xFD0C, sC); zx.poke(0xFD1E, sE);
    zx.poke(p1m, p1mv);
  }
  function neFindRobot(side, x, y, rad = 2) {
    const start = side ? 24 : 0;
    let best = -1, bestD = 99;
    for (let i = 0; i < 24; i++) {
      const iy = 0xDA00 + (start + i) * 16;
      if (!zx.mem(iy + 1)) continue;
      const rx = zx.mem(iy + 2) | (zx.mem(iy + 3) << 8), ry = zx.mem(iy + 4);
      const dx = Math.abs(rx - x), dy = Math.abs(ry - y);
      if (dx <= rad && dy <= rad && dx + dy < bestD) { bestD = dx + dy; best = start + i; }
    }
    return best;
  }
  function neFindBase(side, x, y, radX = 6, radY = 5) {
    const want = side ? 0x20 : 0x40;
    for (let b = 0; b < 4; b++) {
      const a = 0xFD70 + b * 5;
      if ((zx.mem(a + 3) & 0x60) !== want) continue;
      const bx = zx.mem(a) | (zx.mem(a + 1) << 8), by = zx.mem(a + 2);
      if (Math.abs(x - bx) <= radX && Math.abs(y - (by - 4)) <= radY) return b;
    }
    return -1;
  }
  function neCheckLanding(p) {
    // Штатная посадка как в оригинале (A6B0..A6F0): сработала, когда платформа опустилась (Огонь отпущен, hover == 0)
    // ровно на крышу своего робота (flyZ == h + z) или на вертолётную площадку 'H' своей базы (bx, by-4, flyZ == 15).
    if (p.mode !== 'fly' || p.hover > 0 || (p.inp & 16)) { p.msg = ''; return; }
    // 1. Посадка на своего робота
    const start = p.side ? 24 : 0;
    for (let i = 0; i < 24; i++) {
      const iy = 0xDA00 + (start + i) * 16;
      if (!zx.mem(iy + 1)) continue;
      const rx = zx.mem(iy + 2) | (zx.mem(iy + 3) << 8), ry = zx.mem(iy + 4);
      if (rx === p.flyX && ry === p.flyY) {
        const topZ = (zx.mem(iy + 9) + zx.mem(iy + 13)) & 255;
        if (p.flyZ === topZ) {
          p.mode = 'rmenu'; p.robotIdx = start + i; p.rmCur = 4; p.msg = '';
          zx.poke(iy + 10, (p.side ? 0x80 : 0) | 1);
          return;
        }
      }
    }
    // 2. Посадка на площадку 'H' своей базы
    const want = p.side ? 0x20 : 0x40;
    for (let b = 0; b < 4; b++) {
      const a = 0xFD70 + b * 5;
      if ((zx.mem(a + 3) & 0x60) !== want) continue;
      const bx = zx.mem(a) | (zx.mem(a + 1) << 8), by = zx.mem(a + 2);
      if (p.flyX === bx && p.flyY === by - 4 && p.flyZ === 0x0F) {
        if (nePadFree(bx, by) && neCountRobots(p.side) < 24) {
          p.mode = 'build'; p.buildBase = b; p.buildCol = 2; p.buildRow = 0; p.buildMask = 0; p.msg = '';
          return;
        }
        p.msg = neCountRobots(p.side) >= 24 ? 'ЛИМИТ 24 РОБОТА' : 'ВЫХОД БАЗЫ ЗАНЯТ';
        return;
      }
    }
    p.msg = '';
  }
  function neFireWeapon(slot, weap) {
    const iy = 0xDA00 + slot * 16;
    if (weap === 4) {
      if (zx.mem(iy + 7) & 0x40) { runZ80Sub(0xB99F, { iy }); return true; }
      return false;
    }
    const bit = weap === 3 ? 0x20 : weap === 2 ? 0x10 : 0x08;
    if (!(zx.mem(iy + 7) & bit)) return false;
    for (let i = 0; i < 5; i++) {
      const b = 0xD7D3 + i * 9;
      if (zx.mem(b + 1) === 0) { runZ80Sub(0xB6D6, { ix: iy, iy: b, a: weap }); return true; }
    }
    return false;
  }
  function neDirectFire(slot) {
    const iy = 0xDA00 + slot * 16, mask = zx.mem(iy + 7);
    if (mask & 0x20) return neFireWeapon(slot, 3);
    if (mask & 0x10) return neFireWeapon(slot, 2);
    if (mask & 0x08) return neFireWeapon(slot, 1);
    if (mask & 0x40) return neFireWeapon(slot, 4);
    return false;
  }
  function neStepPlayer(p, inp, alt) {
    const edge = inp & ~p.prevInp, altEdge = alt & ~p.prevAlt;
    p.inp = inp; p.alt = alt;
    if (p.fireCool > 0) p.fireCool--;
    if (p.mode === 'fly') {
      // Пробел (alt) в полёте — быстрый вызов подменю, если висите над своим роботом или базой (основной способ — посадка!).
      if (altEdge) {
        const ri = neFindRobot(p.side, p.flyX, p.flyY, 1);
        if (ri >= 0) {
          p.mode = 'rmenu'; p.robotIdx = ri; p.rmCur = 4; p.msg = '';
          zx.poke(0xDA00 + ri * 16 + 10, (p.side ? 0x80 : 0) | 1);
        } else {
          const bi = neFindBase(p.side, p.flyX, p.flyY, 4, 4);
          if (bi >= 0) {
            const a = 0xFD70 + bi * 5, bx = zx.mem(a) | (zx.mem(a + 1) << 8), by = zx.mem(a + 2);
            if (nePadFree(bx, by) && neCountRobots(p.side) < 24) {
              p.mode = 'build'; p.buildBase = bi; p.buildCol = 2; p.buildRow = 0; p.buildMask = 0; p.msg = '';
            } else {
              p.msg = neCountRobots(p.side) >= 24 ? 'ЛИМИТ 24 РОБОТА' : 'ВЫХОД БАЗЫ ЗАНЯТ';
            }
          }
        }
      }
      if (p.mode === 'fly' && p.side === 1) neMoveFlyP2(p, inp);
    } else if (p.mode === 'build') {
      // Оригинальное управление «ЦЕХ РОБОТОВ» (CB00..CB8E): Влево/Вправо — ВЫХОД / ВЫПУСК / детали; Вверх/Вниз — деталь; Огонь — выбор.
      if (altEdge) neExitToFly(p);
      else if (edge & 2) { if (p.buildCol > 0) p.buildCol--; }
      else if (edge & 1) { if (p.buildCol < 2) p.buildCol++; }
      else if ((edge & 8) && p.buildCol === 2) { if (p.buildRow < 7) p.buildRow++; }
      else if ((edge & 4) && p.buildCol === 2) { if (p.buildRow > 0) p.buildRow--; }
      else if (edge & 16) {
        if (p.buildCol === 0) neExitToFly(p);
        else if (p.buildCol === 1) {
          if ((p.buildMask & 7) && (p.buildMask & 0x78) && neSpawnRobot(p.side, p.buildBase, p.buildMask, false)) neExitToFly(p);
        } else {
          const bit = 1 << p.buildRow;
          if (p.buildMask & bit) p.buildMask &= ~bit;
          else {
            const cand = p.buildRow < 3 ? ((p.buildMask & ~7) | bit) : (p.buildMask | bit);
            if (neCheckCost(p.side, cand) !== null) p.buildMask = cand;
          }
        }
      }
    } else if (p.mode === 'rmenu') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (altEdge) { zx.poke(iy + 6, 0); zx.poke(iy + 10, p.side ? 0x80 : 0); neExitToFly(p); }
      else if (edge & 8) { if (p.rmCur > 1) p.rmCur--; }
      else if (edge & 4) { if (p.rmCur < 4) p.rmCur++; }
      else if (edge & 16) {
        if (p.rmCur === 1) { zx.poke(iy + 10, (p.side ? 0x80 : 0) | 2); zx.poke(iy + 5, 0); p.mode = 'direct'; p.directRet = 'rmenu'; p.fireCool = 0; }
        else if (p.rmCur === 2) { p.mode = 'rorder'; p.roCur = 1; }
        else if (p.rmCur === 3) { p.mode = 'rcombat'; p.rcCur = 6; }
        else { zx.poke(iy + 6, 0); zx.poke(iy + 10, p.side ? 0x80 : 0); neExitToFly(p); }
      }
    } else if (p.mode === 'rorder') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (altEdge) { p.mode = 'rmenu'; }
      else if (edge & 8) { if (p.roCur > 1) p.roCur--; }
      else if (edge & 4) { if (p.roCur < 5) p.roCur++; }
      else if (edge & 16) {
        if (p.roCur === 1) { zx.poke(iy + 11, 0); p.mode = 'rmenu'; }
        else if (p.roCur === 2) { p.mode = 'rdist'; p.distDir = 1; p.distVal = 10; }
        else if (p.roCur === 3) { p.mode = 'rdist'; p.distDir = 2; p.distVal = 10; }
        else if (p.roCur === 4) { p.mode = 'rsub'; p.subKind = 0; p.rsCur = 1; }
        else { p.mode = 'rsub'; p.subKind = 1; p.rsCur = 1; }
      }
    } else if (p.mode === 'rdist') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (altEdge) { p.mode = 'rorder'; }
      else if (edge & 8) { if (p.distVal < 50) p.distVal += 5; }
      else if (edge & 4) { if (p.distVal > 0) p.distVal -= 5; }
      else if (edge & 16) {
        if (p.distVal === 0) zx.poke(iy + 11, 0);
        else {
          const code = p.distDir === 1 ? (p.side ? 2 : 1) : (p.side ? 1 : 2);
          zx.poke(iy + 11, code); zx.poke(iy + 14, p.distVal * 2);
        }
        p.mode = 'rmenu';
      }
    } else if (p.mode === 'rsub') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (altEdge) { p.mode = 'rorder'; }
      else if (edge & 8) { if (p.rsCur > 1) p.rsCur--; }
      else if (edge & 4) { if (p.rsCur < 3) p.rsCur++; }
      else if (edge & 16) {
        const ord = (p.subKind === 0 ? 2 : 5) + p.rsCur;
        if ((ord === 4 || ord === 5) && !(zx.mem(iy + 7) & 0x40)) zx.poke(iy + 11, 0);
        else { zx.poke(iy + 11, ord); zx.poke(iy + 14, 0xFF); }
        p.mode = 'rmenu';
      }
    } else if (p.mode === 'rcombat') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (altEdge) { p.mode = 'rmenu'; }
      else if (edge & 8) { if (p.rcCur > 1) p.rcCur--; }
      else if (edge & 4) { if (p.rcCur < 6) p.rcCur++; }
      else if (edge & 16) {
        if (p.rcCur === 6) p.mode = 'rmenu';
        else if (p.rcCur === 5) { zx.poke(iy + 10, (p.side ? 0x80 : 0) | 2); zx.poke(iy + 5, 0); p.mode = 'direct'; p.directRet = 'rcombat'; p.fireCool = 0; }
        else if (p.rcCur === 1) { if (neFireWeapon(p.robotIdx, 4)) neExitToFly(p); }
        else if (p.fireCool === 0) { if (neFireWeapon(p.robotIdx, 5 - p.rcCur)) p.fireCool = 3; }
      }
    } else if (p.mode === 'direct') {
      const iy = 0xDA00 + p.robotIdx * 16;
      if (p.robotIdx < 0 || zx.mem(iy + 1) === 0) { neExitToFly(p); }
      else if (edge & 16) {
        // Огонь в прямом управлении возвращает в меню робота (как в оригинале A963)
        zx.poke(iy + 10, (p.side ? 0x80 : 0) | 1); p.mode = p.directRet || 'rmenu';
      } else if (altEdge && p.fireCool === 0) {
        // Пробел в прямом управлении — быстрый выстрел основным оружием робота
        if (neDirectFire(p.robotIdx)) {
          p.fireCool = 3;
          if (zx.mem(iy + 1) === 0) neExitToFly(p);
        }
      }
    }
    p.prevInp = inp; p.prevAlt = alt;
  }
  function neRenderSideScr(side) {
    // Чистый рендер экрана стороны side (0 = Люди, 1 = Инопланетяне) с ОРИГИНАЛЬНЫМИ интерфейсами
    // («ЦЕХ РОБОТОВ» на базе, «ПРЯМОЕ УПРАВЛ. / ОТДАТЬ ПРИКАЗ / БОЕВОЙ РЕЖИМ» на роботе) и чистым слоем фона bgScr.
    // Вся память, стек и регистры восстанавливаются бит-в-бит → lockstep-подпись на 100 % неизменна!
    const p0 = ne.P[0], p1 = ne.P[1], p = ne.P[side];
    const svScr = new Uint8Array(6912), svBuf = new Uint8Array(3200), svStk = new Uint8Array(96);
    const svFd = new Uint8Array(64), svDa = new Uint8Array(16), svA7 = new Uint8Array(27);
    const spTop = cpu.getState().sp;
    for (let i = 0; i < 6912; i++) svScr[i] = zx.mem(0x4000 + i);
    for (let i = 0; i < 3200; i++) svBuf[i] = zx.mem(0x5B00 + i);
    for (let i = 0; i < 96; i++) svStk[i] = zx.mem((spTop - 96 + i) & 0xFFFF);
    for (let i = 0; i < 64; i++) svFd[i] = zx.mem(0xFD00 + i);
    for (let i = 0; i < 16; i++) svDa[i] = zx.mem(0xDA00 + i);
    for (let i = 0; i < 27; i++) svA7[i] = zx.mem(0xA7B2 + i);
    const svCf = zx.mem(0xCF3F), svCc11 = zx.mem(0xCC11), svD2a4 = zx.mem(0xD2A4), svD2a5 = zx.mem(0xD2A5);
    const svP0 = zx.mem(0xCCD0), svP1 = zx.mem(0xCCD1), svP2 = zx.mem(0xCCD2);
    const m0 = neMapAddr(p0.flyX, p0.flyY), v0 = zx.mem(m0);
    const m1 = neMapAddr(p1.flyX, p1.flyY), v1 = zx.mem(m1);

    let outScr = null, outBg = null, inMap = true;
    if (p.mode === 'build') {
      // Оригинальный полноэкранный «ЦЕХ РОБОТОВ» (C865..C9E7 + CBE0 + CC1F + CBA9)
      inMap = false;
      const rem = neCheckCost(side, p.buildMask);
      const rbase = side ? 0xFD4A : 0xFD22;
      for (let i = 0; i < 7; i++) zx.poke(0xFD29 + i, rem ? rem[i] : zx.mem(rbase + i));
      zx.poke(0xFD21, p.buildMask);
      zx.poke(0xFD1F, p.buildCol); zx.poke(0xFD20, p.buildRow);
      runZ80Sub(0xC865, {}, 220000, 0xC9E7);
      runZ80Sub(0xCBE0);
      runZ80Sub(0xCC1F, { iy: 0xDA00 });
      runZ80Sub(0xCBA9, { c: 0x46 });
      outScr = new Uint8Array(6912);
      for (let i = 0; i < 6912; i++) outScr[i] = zx.mem(0x4000 + i);
    } else {
      // Поле боя 160×160: готовим слой фона bgScr (без платформы) и основной слой scr (с платформой + правой панелью)
      zx.poke(m0, v0 & ~0x80);
      zx.poke(m1, zx.mem(m1) & ~0x80);
      const f6 = (0xDD00 + p.cam) & 0xFFFF;
      zx.poke(0xFD0A, p.cam & 255); zx.poke(0xFD0B, p.cam >> 8);
      zx.poke(0xFD06, f6 & 255); zx.poke(0xFD07, f6 >> 8);
      zx.poke(0xFD0E, p.flyX & 255); zx.poke(0xFD0F, p.flyX >> 8);
      zx.poke(0xFD0D, p.flyY); zx.poke(0xFD10, p.flyZ); zx.poke(0xFD30, p.hover); zx.poke(0xFD39, 0);
      zx.poke(0xFD11, 0); zx.poke(0xFD12, 0);
      // 1. Чистый фон без платформы и тени → outBg
      zx.poke(0xCCD0, 0xC3); zx.poke(0xCCD1, 0xE8); zx.poke(0xCCD2, 0xCC);
      runZ80Sub(0xCCBD);
      outBg = new Uint8Array(6912);
      for (let i = 0; i < 6912; i++) outBg[i] = zx.mem(0x4000 + i);
      zx.poke(0xCCD0, svP0); zx.poke(0xCCD1, svP1); zx.poke(0xCCD2, svP2);
      // 2. Полный экран поля боя с платформой своей стороны
      if (side === 0) {
        for (let i = 0; i < 6912; i++) zx.poke(0x4000 + i, svScr[i]);
      } else {
        zx.poke(m1, zx.mem(m1) | 0x80);
        zx.poke(0xD2A4, 0x4A); zx.poke(0xD2A5, 0xFD);
        runZ80Sub(0xCCBD);
        runZ80Sub(0xD293);
      }
      // 3. Если игрок сел на робота — рисуем ОРИГИНАЛЬНУЮ правую панель (A732 / A971 / AA1C / AAD2 / AB4E / AC00 + AD3C)
      if (p.mode !== 'fly' && p.robotIdx >= 0) {
        const ix = 0xDA00 + p.robotIdx * 16;
        const svOrd = zx.mem(ix + 11);
        if (side === 1 && (svOrd === 1 || svOrd === 2)) zx.poke(ix + 11, svOrd === 1 ? 2 : 1);
        const effMode = p.mode === 'direct' ? (p.directRet || 'rmenu') : p.mode;
        const hiAttr = p.mode === 'direct' ? 0x4F : 0x4E;
        if (effMode === 'rmenu') {
          runZ80Sub(0xA732, { ix }, 140000, 0xA7E7);
          runZ80Sub(0xAD3C, { h: 0x58, l: 0x37, a: p.mode === 'direct' ? 1 : p.rmCur, c: hiAttr });
        } else if (effMode === 'rorder') {
          runZ80Sub(0xA971, { ix }, 140000, 0xA9EF);
          runZ80Sub(0xAD3C, { h: 0x58, l: 0x97, a: p.roCur, c: 0x4E });
        } else if (effMode === 'rdist') {
          runZ80Sub(0xD2F6);
          runZ80Sub(p.distDir === 1 ? 0xAA1C : 0xAA2F, { ix }, 140000, 0xAA6E);
          runZ80Sub(0xAAA4, { d: p.distVal }, 140000, 0xAAB1);
          runZ80Sub(0xA81D, { ix });
        } else if (effMode === 'rsub') {
          runZ80Sub(p.subKind === 0 ? 0xAAD2 : 0xAB4E, { ix }, 140000, p.subKind === 0 ? 0xAB40 : 0xABBC);
          runZ80Sub(0xAD3C, { h: 0x59, l: 0x37, a: p.rsCur, c: 0x4E });
        } else if (effMode === 'rcombat') {
          runZ80Sub(0xAC00, { ix }, 140000, 0xAC7F);
          runZ80Sub(0xAD3C, { h: 0x58, l: 0x37, a: p.mode === 'direct' ? 5 : p.rcCur, c: hiAttr });
        }
        zx.poke(ix + 11, svOrd);
      }
      outScr = new Uint8Array(6912);
      for (let i = 0; i < 6912; i++) outScr[i] = zx.mem(0x4000 + i);
    }

    // Восстанавливаем всю память бит-в-бит!
    for (let i = 0; i < 6912; i++) zx.poke(0x4000 + i, svScr[i]);
    for (let i = 0; i < 3200; i++) zx.poke(0x5B00 + i, svBuf[i]);
    for (let i = 0; i < 96; i++) zx.poke((spTop - 96 + i) & 0xFFFF, svStk[i]);
    for (let i = 0; i < 64; i++) zx.poke(0xFD00 + i, svFd[i]);
    for (let i = 0; i < 16; i++) zx.poke(0xDA00 + i, svDa[i]);
    for (let i = 0; i < 27; i++) zx.poke(0xA7B2 + i, svA7[i]);
    zx.poke(0xCF3F, svCf); zx.poke(0xCC11, svCc11); zx.poke(0xD2A4, svD2a4); zx.poke(0xD2A5, svD2a5);
    zx.poke(0xCCD0, svP0); zx.poke(0xCCD1, svP1); zx.poke(0xCCD2, svP2);
    zx.poke(m1, v1); zx.poke(m0, v0);
    return { scr: outScr, bgScr: outBg, inMap };
  }
  function netherCoopHook(pc) {
    if (pc === co.aiSkip) {
      const s = cpu.getState();
      cpu.setState({ pc: retOf(s.sp), sp: (s.sp + 2) & 0xFFFF }); cpu.t += 10; return true;
    }
    if (pc === co.mainStep) {
      if (!ne) neInitPvp();
      const inp0 = zx.kempston & 0x1F, alt0 = (SPACE_ID >= 0 && isKey(SPACE_ID)) ? 1 : 0;
      neStepPlayer(ne.P[0], inp0, alt0);
      neStepPlayer(ne.P[1], p2keys & 0x1F, p2alt ? 1 : 0);
      // Проверяем смену владельцев баз (ставим площадку 'H') и победу (0 баз у одной из сторон)
      const hb = zx.mem(0xFD3A), ib = zx.mem(0xFD42), bsig = (hb << 4) | ib;
      if (bsig !== ne.baseSig) { ne.baseSig = bsig; neEnsureHelipads(); }
      if (hb === 0 || ib === 0) {
        ne.winner = hb === 0 ? 2 : 1;
        const t = zx.mem(0xFD60);
        if (t < 255) zx.poke(0xFD60, t + 1);
      }
      // Передаём штатному AF11 все 5 бит ввода 1-го игрока (включая Огонь = Полёт вверх!), когда он в режиме полёта
      zx.poke(0xFD0C, ne.P[0].mode === 'fly' ? inp0 : 0);
      cpu.setState({ pc: 0xA69D }); cpu.t += 10; return true;
    }
    if (pc === co.postFly && ne) {
      if (ne.P[0].mode === 'fly') {
        ne.P[0].cam = zx.mem(0xFD0A) | (zx.mem(0xFD0B) << 8);
        ne.P[0].flyX = zx.mem(0xFD0E) | (zx.mem(0xFD0F) << 8);
        ne.P[0].flyY = zx.mem(0xFD0D); ne.P[0].flyZ = zx.mem(0xFD10); ne.P[0].hover = zx.mem(0xFD30);
      }
      // После движения обеих платформ проверяем посадку на своих роботов и на площадки 'H' своих баз!
      neCheckLanding(ne.P[0]);
      neCheckLanding(ne.P[1]);
      return false;
    }
    if (pc === co.skipOrigMenu[0]) {
      cpu.setState({ pc: co.skipOrigMenu[1] }); cpu.t += 10; return true;
    }
    if (pc === co.winHook) {
      const s = cpu.getState();
      cpu.setState({ pc: retOf(s.sp), sp: (s.sp + 2) & 0xFFFF }); cpu.t += 10; return true;
    }
    if (pc === co.dirCheck && ne) {
      const s = cpu.getState(), st = zx.mem(s.iy + 10);
      if ((st & 3) === 2) {
        const side = (st >> 7) & 1;
        cpu.setState({ a: ne.P[side].inp & 0x0F, pc: 0xB455 }); cpu.t += 20; return true;
      }
      return false;
    }
    if (pc === co.dirCam && ne) {
      const s = cpu.getState(), st = zx.mem(s.iy + 10);
      if ((st & 3) === 2) {
        const side = (st >> 7) & 1, p = ne.P[side];
        const rx = zx.mem(s.iy + 2) | (zx.mem(s.iy + 3) << 8), ry = zx.mem(s.iy + 4);
        const rz = (zx.mem(s.iy + 9) + zx.mem(s.iy + 13)) & 255;
        p.flyX = rx; p.flyY = ry; p.flyZ = Math.min(48, rz);
        p.cam = Math.max(0, Math.min(0x1E0, rx - 16));
        if (side === 0) {
          const oldM = neMapAddr(zx.mem(0xFD0E) | (zx.mem(0xFD0F) << 8), zx.mem(0xFD0D));
          zx.poke(oldM, zx.mem(oldM) & ~0x80);
          const f6 = (0xDD00 + p.cam) & 0xFFFF;
          zx.poke(0xFD0A, p.cam & 255); zx.poke(0xFD0B, p.cam >> 8);
          zx.poke(0xFD06, f6 & 255); zx.poke(0xFD07, f6 >> 8);
          zx.poke(0xFD0E, rx & 255); zx.poke(0xFD0F, rx >> 8);
          zx.poke(0xFD0D, ry); zx.poke(0xFD10, p.flyZ);
          const newM = neMapAddr(rx, ry);
          zx.poke(newM, zx.mem(newM) | 0x80);
        }
        cpu.setState({ pc: 0xB4B8 }); cpu.t += 20; return true;
      }
      return false;
    }
    return false;
  }
  // ---------- Чёрный Ворон PvP 1 на 1 (Люди против Кунгов на 1-й карте) ----------
  const RV_BLDS = [
    { name: 'ДОМ',     type0: 0x08, type1: 0x12, sz: 2, g: 150, w: 50 },
    { name: 'КАЗАРМА', type0: 0x01, type1: 0x0B, sz: 3, g: 300, w: 150 },
    { name: 'ЛЕСОПИЛ', type0: 0x02, type1: 0x0C, sz: 3, g: 250, w: 100 },
    { name: 'РАТУША',  type0: 0x00, type1: 0x0A, sz: 3, g: 400, w: 200 }
  ];
  const RV_TRAIN_TH = [
    { name: 'РАБОЧИЙ', u0: 0x00, u1: 0x09, g: 150, w: 0, time: 28 }
  ];
  const RV_TRAIN_BAR = [
    { name: 'ВОИН',    u0: 0x04, u1: 0x0D, g: 200, w: 0,   time: 32 },
    { name: 'ЛУЧНИК',  u0: 0x03, u1: 0x0C, g: 250, w: 50,  time: 36 },
    { name: 'РЫЦАРЬ',  u0: 0x08, u1: 0x11, g: 400, w: 100, time: 46 },
    { name: 'КАТАП.',  u0: 0x07, u1: 0x10, g: 500, w: 200, time: 56 }
  ];
  const RV_UNAME = ['РАБОЧИЙ','РАБ.ЛЕС','РАБ.ЗОЛ','ЛУЧНИК','ВОИН','МАГ','КОЛДУН','КАТАП.','РЫЦАРЬ'];
  const RV_BNAME = ['РАТУША','КАЗАРМА','ЛЕСОПИЛ','КУЗНЯ','КОНЮШНЯ','ХРАМ','БАШНЯ','ЗАМОК','ДОМ'];
  function rvCallSub(addr, regs, maxSteps = 220000) {
    const st = cpu.getState(), p7 = zx.get7ffd();
    const sp0 = (st.sp - 2) & 0xFFFF;
    const stk = new Uint8Array(64);
    for (let i = 0; i < 64; i++) stk[i] = zx.mem((sp0 - 62 + i) & 0xFFFF);
    const SENT = 0x0038;
    zx.poke(sp0, SENT & 255); zx.poke((sp0 + 1) & 0xFFFF, SENT >> 8);
    cpu.setState(Object.assign({}, regs || {}, { sp: sp0, pc: addr, iff1: 0, iff2: 0, halted: 0, t: 0 }));
    for (let i = 0; i < maxSteps; i++) {
      cpu.step();
      const cur = cpu.getState();
      if (cur.pc === SENT && cur.sp === st.sp) break;
    }
    for (let i = 0; i < 64; i++) zx.poke((sp0 - 62 + i) & 0xFFFF, stk[i]);
    zx.bus.outp(0x7FFD, p7);
    cpu.setState(st);
  }
  const rvFogGet = (fog, x, y) => { const idx = (y << 6) | x; return (fog[idx >> 3] >> (idx & 7)) & 1; };
  function rvFogReveal(fog, cx, cy, rad) {
    const y0 = Math.max(0, cy - rad), y1 = Math.min(63, cy + rad);
    const x0 = Math.max(0, cx - rad), x1 = Math.min(63, cx + rad);
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= rad * rad + 2) {
          const idx = (y << 6) | x;
          fog[idx >> 3] &= ~(1 << (idx & 7));
        }
      }
    }
  }
  const rvUnitAddr = u => 0xB800 + u * 16;
  const rvBldAddr = b => 0x7BC0 + b * 8;
  const rvIsPeasant = (side, t) => side === 0 ? (t <= 2) : (t >= 9 && t <= 11);
  function rvFindTH(side) {
    const b0 = side ? 40 : 8, thT = side ? 0x0A : 0x00, cT = side ? 0x11 : 0x07;
    for (let i = 0; i < 32; i++) {
      const a = rvBldAddr(b0 + i), x = zx.mem(a);
      if (x) { const t = zx.mem(a + 2); if (t === thT || t === cT) return { idx: b0 + i, x, y: zx.mem(a + 1) }; }
    }
    for (let i = 0; i < 32; i++) {
      const a = rvBldAddr(b0 + i), x = zx.mem(a);
      if (x) return { idx: b0 + i, x, y: zx.mem(a + 1) };
    }
    return null;
  }
  function rvCountStats(side) {
    let units = 0, blds = 0, farms = 0, ths = 0;
    const u0 = side ? 48 : 0;
    for (let i = 0; i < 48; i++) {
      const a = rvUnitAddr(u0 + i);
      if (zx.mem(a) || zx.mem(a + 1)) units++;
    }
    const b0 = side ? 40 : 8, fT = side ? 0x12 : 0x08, thT = side ? 0x0A : 0x00, cT = side ? 0x11 : 0x07;
    for (let i = 0; i < 32; i++) {
      const a = rvBldAddr(b0 + i);
      if (zx.mem(a)) {
        blds++;
        if (zx.mem(a + 4) < 0x80 || zx.mem(a + 4) === 0xFF) {
          const t = zx.mem(a + 2);
          if (t === fT) farms++;
          if (t === thT || t === cT) ths++;
        }
      }
    }
    return { units, blds, cap: Math.min(48, Math.max(4, ths * 4 + farms * 4)) };
  }
  function rvCanPlace(sz, tx, ty) {
    if (tx < 2 || tx > 61 || ty < 2 || ty > 61) return false;
    const x0 = tx - 1, y0 = ty - 1, x1 = sz === 2 ? tx : tx + 1, y1 = sz === 2 ? ty : ty + 1;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (zx.mem(0x9000 + (y << 6) + x) !== 0) return false;
      }
    }
    return true;
  }
  function rvIsForestTile(t) { return (t >= 0x34 && t <= 0x3F) || (t >= 0x40 && t < 0x4E); }
  function rvClearRect(x0, y0, x1, y1) {
    for (let y = Math.max(1, y0); y <= Math.min(62, y1); y++) {
      for (let x = Math.max(1, x0); x <= Math.min(62, x1); x++) {
        const idx = (y << 6) + x, occ = zx.mem(0x9000 + idx);
        if (occ >= 0x38 && occ < 0x40) continue; // не трогаем золотые шахты
        zx.poke(0x8000 + idx, 0x01);
        zx.poke(0x9000 + idx, 0x00);
      }
    }
  }
  function rvPlaceMine(slotIdx, mx, my, gold) {
    const a = 0x7BC0 + slotIdx * 8;
    const vals = [mx, my, 0xFF, 0xFF, gold, 0x00, 0x7F, 0x00];
    for (let i = 0; i < 8; i++) zx.poke(a + i, vals[i]);
    const tiles = [[0x79, 0x7A, 0x7B], [0x78, 0x4E, 0x7C], [0x7F, 0x7E, 0x7D]];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const idx = ((my + dy) << 6) + (mx + dx);
        zx.poke(0x8000 + idx, tiles[dy + 1][dx + 1]);
        zx.poke(0x9000 + idx, (dx === 0 && dy === 0) ? (0x38 + slotIdx) : 0x02);
      }
    }
  }
  function rvInitPvp() {
    const p7 = zx.get7ffd();
    zx.bus.outp(0x7FFD, 0x18); // банк 0 для C1C3/C10A/5FB3
    // 1. Очищаем всех стартовых юнитов обеих сторон (Люди B800..BAFF и рейдеры Кунгов BB00..BDFF).
    for (let u = 0; u < 96; u++) {
      const a = 0xB800 + u * 16, ux = zx.mem(a), uy = zx.mem(a + 1);
      if (ux && uy && uy < 64) {
        const ma = 0x9000 + (uy << 6) + ux;
        if (zx.mem(ma) === 0x80 + u) zx.poke(ma, 0);
      }
      for (let k = 0; k < 16; k++) zx.poke(a + k, 0);
    }
    // 2. Убираем прежние здания Людей в центре-востоке (B8 42,22 и B9 39,23) и чистим слоты зданий 8..71.
    for (let b = 8; b < 72; b++) {
      const a = 0x7BC0 + b * 8, bx = zx.mem(a), by = zx.mem(a + 1);
      if (bx && by) {
        const t = zx.mem(a + 2), sz = (t === 0x08 || t === 0x12) ? 2 : 3;
        rvClearRect(bx - 1, by - 1, sz === 2 ? bx : bx + 1, sz === 2 ? by : by + 1);
      }
      for (let k = 0; k < 8; k++) zx.poke(a + k, 0);
    }
    // 3. Расчищаем симметричные угловые поляны и широкие проходы в центр карты (64×64):
    //    - Кунги (Синие): верхний левый угол (13, 12) у шахты M0 (12, 6).
    //    - Люди (Красные): нижний правый угол (51, 51) у новой шахты M3 (56, 56).
    rvClearRect(7, 8, 19, 16);   // поляна Кунгов (рядом лес на x=4..6 и y=17..20)
    rvClearRect(18, 10, 25, 15); // широкий выход Кунгов в долину
    rvClearRect(46, 46, 58, 58); // поляна Людей в нижнем правом углу
    rvClearRect(40, 44, 48, 49); // широкий выход Людей на северо-запад
    rvClearRect(47, 40, 52, 47); // выход Людей на север к шахте M1
    rvPlaceMine(3, 56, 56, 100); // шахта M3 прямо у базы Людей в нижнем правом углу
    // Пополняем все 4 золотые шахты (M0..M3) до щедрого запаса (100 = 10000 золота).
    for (let i = 0; i < 8; i++) {
      const a = 0x7BC0 + i * 8;
      if (zx.mem(a)) { zx.poke(a + 4, 100); zx.poke(a + 5, 0); }
    }
    // 4. Строим базу Людей (Красные) в нижнем правом углу: Ратуша (51, 51) + Дом (48, 52).
    rvCallSub(0xC1C3, { a: 0, l: 51, h: 51, c: 0x00 });
    zx.poke(0x7C04, 0xFF);
    rvCallSub(0xC10A, { a: 8, ix: 0x7C00 });
    rvCallSub(0xC1C3, { a: 0, l: 48, h: 52, c: 0x08 });
    zx.poke(0x7C0C, 0xFF);
    rvCallSub(0xC10A, { a: 9, ix: 0x7C08 });
    zx.poke(0x77CA, 0);
    rvCallSub(0x5FB3, { a_: 0x00, a: 0, l: 51, h: 49 }); // рабочий 1
    rvCallSub(0x5FB3, { a_: 0x04, a: 0, l: 48, h: 50 }); // мечник
    rvCallSub(0x5FB3, { a_: 0x00, a: 0, l: 54, h: 50 }); // рабочий 2
    // 5. Строим симметричную базу Кунгов (Синие) в верхнем левом углу: Ратуша (13, 12) + Дом (17, 12).
    rvCallSub(0xC1C3, { a: 1, l: 13, h: 12, c: 0x0A });
    zx.poke(0x7D04, 0xFF);
    rvCallSub(0xC10A, { a: 40, ix: 0x7D00 });
    rvCallSub(0xC1C3, { a: 1, l: 17, h: 12, c: 0x12 });
    zx.poke(0x7D0C, 0xFF);
    rvCallSub(0xC10A, { a: 41, ix: 0x7D08 });
    zx.poke(0x77CA, 1);
    rvCallSub(0x5FB3, { a_: 0x09, a: 1, l: 13, h: 10 }); // рабочий 1
    rvCallSub(0x5FB3, { a_: 0x0D, a: 1, l: 10, h: 11 }); // воин
    rvCallSub(0x5FB3, { a_: 0x09, a: 1, l: 16, h: 10 }); // рабочий 2
    // 6. Убираем 7-й бит тумана из 8000..8FFF для симметричной симуляции; туман ведётся раздельно в rv.fog[0/1].
    for (let i = 0; i < 4096; i++) zx.poke(0x8000 + i, zx.mem(0x8000 + i) & 0x7F);
    zx.poke(0x7784, 2); // гасим курсор 1P в ISR
    zx.poke(0x7A65, 0); zx.poke(0x7A66, 0);
    zx.bus.outp(0x7FFD, p7);
    const fog0 = new Uint8Array(512), fog1 = new Uint8Array(512);
    fog0.fill(0xFF); fog1.fill(0xFF);
    rvFogReveal(fog0, 51, 51, 7); rvFogReveal(fog0, 56, 56, 3); // база Людей (юго-восток) + шахта M3
    rvFogReveal(fog1, 13, 12, 7); rvFogReveal(fog1, 12, 6, 3);  // база Кунгов (северо-запад) + шахта M0
    const mkP = (camX, camY, selU) => ({
      camX, camY, curX: 96, curY: 96, gold: 600, wood: 500,
      sel: [selU], selBld: -1, mode: 'map', menuCur: 0, placeIdx: 0,
      prevInp: 0, prevAlt: 0, prevLmb: 0, prevRmb: 0, scrollHold: 0, msg: '', msgT: 0
    });
    rv = {
      winner: 0, winTimer: 0,
      fog: [fog0, fog1],
      prevU: new Uint8Array(96 * 2), // [type, order] на прошлый такт для учёта сдачи золота/леса
      P: [mkP(46, 46, 0), mkP(7, 5, 48)]
    };
  }
  function rvTrackHarvestAndFog() {
    for (let u = 0; u < 96; u++) {
      const a = rvUnitAddr(u), ux = zx.mem(a), uy = zx.mem(a + 1);
      const t = zx.mem(a + 4), ord = zx.mem(a + 9);
      const prevT = rv.prevU[u * 2], prevO = rv.prevU[u * 2 + 1];
      if (ord === 0x18 && prevO !== 0x18) {
        const side = u >= 48 ? 1 : 0;
        if (prevT === 1 || prevT === 0x0A) rv.P[side].wood = Math.min(9999, rv.P[side].wood + 100);
        else if (prevT === 2 || prevT === 0x0B) rv.P[side].gold = Math.min(9999, rv.P[side].gold + 100);
      }
      rv.prevU[u * 2] = t; rv.prevU[u * 2 + 1] = ord;
      if (ux && uy && uy < 64) rvFogReveal(rv.fog[u >= 48 ? 1 : 0], ux, uy, 4);
    }
    for (let side = 0; side < 2; side++) {
      const b0 = side ? 40 : 8;
      for (let i = 0; i < 32; i++) {
        const a = rvBldAddr(b0 + i), bx = zx.mem(a), by = zx.mem(a + 1);
        if (bx && by) rvFogReveal(rv.fog[side], bx, by, 5);
      }
    }
  }
  function rvFindEntityAt(tx, ty) {
    // Сначала точное попадание по 9000, затем проверка живых юнитов/зданий в радиусе 1 клетки.
    const occ = zx.mem(0x9000 + (ty << 6) + tx);
    if (occ >= 0x80 && occ < 0xE0) return { kind: 'unit', id: occ - 0x80 };
    if (occ >= 0x38 && occ < 0x80) return { kind: 'bld', id: occ - 0x38 };
    // Здания 2×2 / 3×3 занимают соседние клетки значением 02 — находим центр здания.
    for (let b = 0; b < 72; b++) {
      const a = rvBldAddr(b), bx = zx.mem(a), by = zx.mem(a + 1);
      if (!bx) continue;
      const t = zx.mem(a + 2), sz = (b >= 8 && (t === 0x08 || t === 0x12)) ? 2 : 3;
      const x0 = bx - 1, y0 = by - 1, x1 = sz === 2 ? bx : bx + 1, y1 = sz === 2 ? by : by + 1;
      if (tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) return { kind: 'bld', id: b };
    }
    // Поиск юнита в радиусе 1 тайла (удобно кликать по движущимся отрядам).
    for (let u = 0; u < 96; u++) {
      const a = rvUnitAddr(u), ux = zx.mem(a), uy = zx.mem(a + 1);
      if (ux && uy < 64 && Math.abs(ux - tx) <= 1 && Math.abs(uy - ty) <= 1) return { kind: 'unit', id: u };
    }
    return null;
  }
  function rvSnapCam(p, tx, ty) {
    p.camX = Math.max(0, Math.min(52, tx - 6));
    p.camY = Math.max(0, Math.min(52, ty - 6));
  }
  function rvSelectAllCombat(side, p) {
    const u0 = side ? 48 : 0, list = [];
    for (let i = 0; i < 48; i++) {
      const a = rvUnitAddr(u0 + i), ux = zx.mem(a), uy = zx.mem(a + 1);
      if (ux && uy < 64 && !rvIsPeasant(side, zx.mem(a + 4))) { list.push(u0 + i); if (list.length >= 12) break; }
    }
    if (list.length) { p.sel = list; p.selBld = -1; p.msg = 'ВОИНОВ: ' + list.length; p.msgT = 30; }
    else { p.msg = 'НЕТ ВОИНОВ'; p.msgT = 30; }
  }
  function rvMenuItems(side, p) {
    const hasPeas = p.sel.some(u => { const a = rvUnitAddr(u); return zx.mem(a) && rvIsPeasant(side, zx.mem(a + 4)); });
    if (hasPeas) return [
      { id: 'bld0', label: 'ДОМ 150/50' },
      { id: 'bld1', label: 'КАЗ 300/150' },
      { id: 'bld2', label: 'ЛЕС 250/100' },
      { id: 'bld3', label: 'РАТ 400/200' },
      { id: 'army', label: 'ВСЕ ВОИНЫ' },
      { id: 'base', label: 'НА БАЗУ' }
    ];
    return [
      { id: 'army', label: 'ВСЕ ВОИНЫ' },
      { id: 'peas', label: 'РАБОЧИЙ' },
      { id: 'th',   label: 'РАТУША' },
      { id: 'bar',  label: 'КАЗАРМА' },
      { id: 'base', label: 'НА БАЗУ' },
      { id: 'clr',  label: 'СБРОС' }
    ];
  }
  function rvBldItems(side, bldIdx) {
    const a = rvBldAddr(bldIdx), t = zx.mem(a + 2);
    const thT = side ? 0x0A : 0x00, cT = side ? 0x11 : 0x07, barT = side ? 0x0B : 0x01;
    const out = [];
    if (t === thT || t === cT) {
      for (let i = 0; i < RV_TRAIN_TH.length; i++) out.push({ kind: 'train', spec: RV_TRAIN_TH[i] });
    } else if (t === barT) {
      for (let i = 0; i < RV_TRAIN_BAR.length; i++) out.push({ kind: 'train', spec: RV_TRAIN_BAR[i] });
    }
    out.push({ kind: 'exit', label: 'ВЫХОД' });
    return out;
  }
  function rvIssueOrder(side, p, tx, ty, hit) {
    const ownU0 = side ? 48 : 0, ownU1 = ownU0 + 48;
    const ownB0 = side ? 40 : 8, ownB1 = ownB0 + 32;
    if (!p.sel.length) return;
    if (hit && hit.kind === 'unit' && (hit.id < ownU0 || hit.id >= ownU1)) {
      for (const u of p.sel) {
        const a = rvUnitAddr(u); if (!zx.mem(a)) continue;
        zx.poke(a + 8, 0x80); zx.poke(a + 9, 0x04);
        zx.poke(a + 10, tx); zx.poke(a + 11, ty); zx.poke(a + 12, hit.id);
      }
      p.msg = 'В АТАКУ!'; p.msgT = 25; return;
    }
    if (hit && hit.kind === 'bld' && hit.id >= 8 && (hit.id < ownB0 || hit.id >= ownB1)) {
      const ba = rvBldAddr(hit.id), bx = zx.mem(ba), by = zx.mem(ba + 1);
      for (const u of p.sel) {
        const a = rvUnitAddr(u); if (!zx.mem(a)) continue;
        zx.poke(a + 8, 0x80); zx.poke(a + 9, 0x04);
        zx.poke(a + 10, bx); zx.poke(a + 11, by); zx.poke(a + 12, 0x80 + hit.id);
      }
      p.msg = 'ШТУРМ БАЗЫ!'; p.msgT = 25; return;
    }
    if (hit && hit.kind === 'bld' && hit.id < 8) {
      const ba = rvBldAddr(hit.id), mx = zx.mem(ba), my = zx.mem(ba + 1);
      let any = false;
      for (const u of p.sel) {
        const a = rvUnitAddr(u); if (!zx.mem(a)) continue;
        if (rvIsPeasant(side, zx.mem(a + 4))) {
          zx.poke(a + 8, 0x80); zx.poke(a + 9, 0x07);
          zx.poke(a + 10, mx); zx.poke(a + 11, my); zx.poke(a + 14, mx); zx.poke(a + 15, my);
          any = true;
        }
      }
      if (any) { p.msg = 'ДОБЫЧА ЗОЛ.'; p.msgT = 25; return; }
    }
    const tile = zx.mem(0x8000 + (ty << 6) + tx) & 0x7F;
    if (rvIsForestTile(tile)) {
      let any = false;
      for (const u of p.sel) {
        const a = rvUnitAddr(u); if (!zx.mem(a)) continue;
        if (rvIsPeasant(side, zx.mem(a + 4))) {
          zx.poke(a + 8, 0x80); zx.poke(a + 9, 0x06);
          zx.poke(a + 10, tx); zx.poke(a + 11, ty); zx.poke(a + 14, tx); zx.poke(a + 15, ty);
          any = true;
        }
      }
      if (any) { p.msg = 'РУБКА ЛЕСА'; p.msgT = 25; return; }
    }
    for (const u of p.sel) {
      const a = rvUnitAddr(u); if (!zx.mem(a)) continue;
      const isP = rvIsPeasant(side, zx.mem(a + 4));
      zx.poke(a + 8, 0x80); zx.poke(a + 9, isP ? 0x02 : 0x03);
      zx.poke(a + 10, tx); zx.poke(a + 11, ty);
    }
  }
  function rvStepCommander(side, inp, alt, ms) {
    const p = rv.P[side];
    const mOn = !!(ms && ms.on);
    const mLmb = mOn ? (ms.lmb || ms.lmbNow) : 0;
    const mRmb = mOn ? (ms.rmb || ms.rmbNow) : 0;
    const edgeLmb = mLmb && !p.prevLmb;
    const edgeRmb = mRmb && !p.prevRmb;
    p.prevLmb = mLmb ? 1 : 0; p.prevRmb = mRmb ? 1 : 0;
    const edgeFire = (inp & 16) && !(p.prevInp & 16);
    const edgeUp = (inp & 8) && !(p.prevInp & 8);
    const edgeDn = (inp & 4) && !(p.prevInp & 4);
    const edgeAlt = alt && !p.prevAlt;
    p.prevInp = inp; p.prevAlt = alt ? 1 : 0;
    if (p.msgT > 0) p.msgT--;
    p.sel = p.sel.filter(u => { const a = rvUnitAddr(u); return zx.mem(a) !== 0 || zx.mem(a + 1) !== 0; });
    if (p.selBld >= 0 && !zx.mem(rvBldAddr(p.selBld))) { p.selBld = -1; if (p.mode === 'bld') p.mode = 'map'; }

    // Прямое движение курсора обычной мышкой ПК по всему экрану 256×192 + скролл у краёв карты и клик по миникарте.
    if (mOn) {
      if (ms.dx || ms.dy) {
        p.curX = Math.max(0, Math.min(255, p.curX + ms.dx));
        p.curY = Math.max(0, Math.min(191, p.curY + ms.dy));
      }
      // Клик или перетаскивание по миникарте (x=192..255, y=26..89) — мгновенный переход камеры!
      if (mLmb && p.curX >= 192 && p.curY >= 26 && p.curY < 90) {
        p.camX = Math.max(0, Math.min(52, (p.curX - 192) - 6));
        p.camY = Math.max(0, Math.min(52, (p.curY - 26) - 6));
        return;
      }
      // Скролл у краёв карты (только когда курсор над картой x < 192 и в режиме map/place).
      if (p.mode === 'map' || p.mode === 'place') {
        const atEdge = (p.curX <= 2) || (p.curX >= 189 && p.curX < 192) || (p.curX < 192 && (p.curY <= 2 || p.curY >= 189));
        if (atEdge) {
          p.scrollHold = (p.scrollHold + 1) & 1;
          if (p.scrollHold === 1) {
            if (p.curX <= 2 && p.camX > 0) p.camX--;
            else if (p.curX >= 189 && p.curX < 192 && p.camX < 52) p.camX++;
            if (p.curX < 192 && p.curY <= 2 && p.camY > 0) p.camY--;
            else if (p.curX < 192 && p.curY >= 189 && p.camY < 52) p.camY++;
          }
        } else p.scrollHold = 0;
      }
    }

    if (p.mode === 'menu') {
      const items = rvMenuItems(side, p);
      if (p.menuCur >= items.length) p.menuCur = 0;
      if (edgeUp) p.menuCur = (p.menuCur + items.length - 1) % items.length;
      if (edgeDn) p.menuCur = (p.menuCur + 1) % items.length;
      let pickClick = false;
      if (mOn && p.curX >= 192 && p.curY >= 101 && p.curY < 101 + items.length * 11) {
        p.menuCur = Math.floor((p.curY - 101) / 11);
        if (edgeLmb) pickClick = true;
      }
      if (edgeAlt || edgeRmb || (mOn && edgeLmb && p.curX < 192)) { p.mode = 'map'; return; }
      if (edgeFire || pickClick) {
        const it = items[p.menuCur];
        if (it.id.startsWith('bld')) {
          p.placeIdx = +it.id[3]; p.mode = 'place';
        } else if (it.id === 'army') {
          rvSelectAllCombat(side, p); p.mode = 'map';
        } else if (it.id === 'base') {
          const th = rvFindTH(side); if (th) rvSnapCam(p, th.x, th.y);
          p.mode = 'map';
        } else if (it.id === 'peas') {
          const u0 = side ? 48 : 0;
          for (let i = 0; i < 48; i++) {
            const a = rvUnitAddr(u0 + i), ux = zx.mem(a), uy = zx.mem(a + 1);
            if (ux && uy < 64 && rvIsPeasant(side, zx.mem(a + 4))) { p.sel = [u0 + i]; p.selBld = -1; rvSnapCam(p, ux, uy); break; }
          }
          p.mode = 'map';
        } else if (it.id === 'th' || it.id === 'bar') {
          const b0 = side ? 40 : 8, want = it.id === 'th' ? (side ? 0x0A : 0x00) : (side ? 0x0B : 0x01);
          let found = -1;
          for (let i = 0; i < 32; i++) {
            const a = rvBldAddr(b0 + i);
            if (zx.mem(a) && zx.mem(a + 2) === want && (zx.mem(a + 4) === 0xFF || zx.mem(a + 4) < 0x80)) { found = b0 + i; break; }
          }
          if (found >= 0) {
            const a = rvBldAddr(found); rvSnapCam(p, zx.mem(a), zx.mem(a + 1));
            p.selBld = found; p.sel = []; p.menuCur = 0; p.mode = 'bld';
          } else { p.msg = it.id === 'bar' ? 'НЕТ КАЗАРМЫ' : 'НЕТ РАТУШИ'; p.msgT = 30; p.mode = 'map'; }
        } else if (it.id === 'clr') {
          p.sel = []; p.selBld = -1; p.mode = 'map';
        }
      }
      return;
    }

    if (p.mode === 'bld') {
      if (p.selBld < 0) { p.mode = 'map'; return; }
      const items = rvBldItems(side, p.selBld);
      if (p.menuCur >= items.length) p.menuCur = 0;
      if (edgeUp) p.menuCur = (p.menuCur + items.length - 1) % items.length;
      if (edgeDn) p.menuCur = (p.menuCur + 1) % items.length;
      let pickClick = false;
      if (mOn && p.curX >= 192 && p.curY >= 117 && p.curY < 117 + items.length * 11) {
        p.menuCur = Math.floor((p.curY - 117) / 11);
        if (edgeLmb) pickClick = true;
      }
      if (edgeAlt || edgeRmb || (mOn && edgeLmb && p.curX < 192)) { p.mode = 'map'; return; }
      if (edgeFire || pickClick) {
        const it = items[p.menuCur];
        if (it.kind === 'exit') { p.mode = 'map'; return; }
        const ba = rvBldAddr(p.selBld), st4 = zx.mem(ba + 4);
        const st = rvCountStats(side);
        if (st4 !== 0xFF) { p.msg = 'ЗАНЯТО!'; p.msgT = 25; return; }
        if (st.units >= st.cap) { p.msg = 'НУЖЕН ДОМ!'; p.msgT = 30; return; }
        if (p.gold < it.spec.g || p.wood < it.spec.w) { p.msg = 'МАЛО РЕС.'; p.msgT = 25; return; }
        p.gold -= it.spec.g; p.wood -= it.spec.w;
        zx.poke(ba + 4, side ? it.spec.u1 : it.spec.u0);
        zx.poke(ba + 5, it.spec.time);
        p.msg = 'НАЙМ: ' + it.spec.name; p.msgT = 30;
      }
      return;
    }

    // Движение курсора и плавный скролл камеры клавишами/геймпадом (работает вместе с мышью)
    const spd = 7;
    let dx = 0, dy = 0;
    if (inp & 1) dx = 1; else if (inp & 2) dx = -1;
    if (inp & 4) dy = 1; else if (inp & 8) dy = -1;
    if (dx) {
      if (p.curX > 187) p.curX = 187;
      p.curX += dx * spd;
      if (p.curX < 4) { p.curX = 4; if (p.camX > 0) p.camX--; }
      else if (p.curX > 187) { p.curX = 187; if (p.camX < 52) p.camX++; }
    }
    if (dy) {
      p.curY += dy * spd;
      if (p.curY < 4) { p.curY = 4; if (p.camY > 0) p.camY--; }
      else if (p.curY > 187) { p.curY = 187; if (p.camY < 52) p.camY++; }
    }
    const mapCurX = Math.min(191, p.curX);
    const tx = Math.min(62, Math.max(1, p.camX + (mapCurX >> 4)));
    const ty = Math.min(62, Math.max(1, p.camY + (p.curY >> 4)));

    if (p.mode === 'place') {
      if (edgeAlt || edgeRmb) { p.mode = 'map'; return; }
      if (edgeFire || (edgeLmb && p.curX < 192)) {
        const spec = RV_BLDS[p.placeIdx];
        if (!rvCanPlace(spec.sz, tx, ty)) { p.msg = 'ЗАНЯТО!'; p.msgT = 25; return; }
        if (rvCountStats(side).blds >= 32) { p.msg = 'ЛИМИТ ЗДАНИЙ'; p.msgT = 25; p.mode = 'map'; return; }
        if (p.gold < spec.g || p.wood < spec.w) { p.msg = 'МАЛО РЕС.'; p.msgT = 25; p.mode = 'map'; return; }
        const peas = p.sel.find(u => { const a = rvUnitAddr(u); return zx.mem(a) && rvIsPeasant(side, zx.mem(a + 4)); });
        if (peas === undefined) { p.msg = 'НЕТ РАБОЧ.'; p.msgT = 25; p.mode = 'map'; return; }
        p.gold -= spec.g; p.wood -= spec.w;
        const p7 = zx.get7ffd();
        zx.bus.outp(0x7FFD, 0x18);
        rvCallSub(0xC1C3, { a: side, l: tx, h: ty, c: side ? spec.type1 : spec.type0 });
        zx.bus.outp(0x7FFD, p7);
        const pa = rvUnitAddr(peas);
        zx.poke(pa + 8, 0x80); zx.poke(pa + 9, 0x08);
        zx.poke(pa + 10, tx); zx.poke(pa + 11, ty);
        p.msg = 'СТРОЙКА!'; p.msgT = 30;
        p.mode = 'map';
      }
      return;
    }

    // Режим 'map': клик по кнопке [МЕНЮ] на правой панели или Alt → меню команд.
    if (edgeAlt || (mOn && edgeLmb && p.curX >= 192 && p.curY >= 120)) { p.menuCur = 0; p.mode = 'menu'; return; }
    // ПКМ на карте: если выделены юниты — сразу приказ (движение / атака / добыча), иначе — открыть меню команд!
    if (mOn && edgeRmb) {
      if (p.curX < 192 && p.sel.length) { rvIssueOrder(side, p, tx, ty, rvFindEntityAt(tx, ty)); return; }
      p.menuCur = 0; p.mode = 'menu'; return;
    }
    const doClick = edgeFire || (mOn && edgeLmb && p.curX < 192);
    if (!doClick) return;
    const hit = rvFindEntityAt(tx, ty);
    const ownU0 = side ? 48 : 0, ownU1 = ownU0 + 48;
    const ownB0 = side ? 40 : 8, ownB1 = ownB0 + 32;
    if (hit && hit.kind === 'unit' && hit.id >= ownU0 && hit.id < ownU1) {
      p.sel = [hit.id]; p.selBld = -1;
      return;
    }
    if (hit && hit.kind === 'bld' && hit.id >= ownB0 && hit.id < ownB1) {
      const ba = rvBldAddr(hit.id), st4 = zx.mem(ba + 4);
      const peas = p.sel.find(u => { const a = rvUnitAddr(u); return zx.mem(a) && rvIsPeasant(side, zx.mem(a + 4)); });
      if (peas !== undefined && st4 >= 0x80 && st4 < 0xFF) {
        const pa = rvUnitAddr(peas);
        zx.poke(pa + 8, 0x80); zx.poke(pa + 9, 0x08);
        zx.poke(pa + 10, zx.mem(ba)); zx.poke(pa + 11, zx.mem(ba + 1));
        p.msg = 'ДОСТРОЙКА'; p.msgT = 25;
        return;
      }
      p.selBld = hit.id; p.sel = []; p.menuCur = 0; p.mode = 'bld';
      return;
    }
    rvIssueOrder(side, p, tx, ty, hit);
  }
  function rvStep() {
    if (!rv) rvInitPvp();
    rvTrackHarvestAndFog();
    if (!rv.winner) {
      const p1Alt = SPACE_ID >= 0 ? isKey(SPACE_ID) : 0;
      const m0 = { ...rvMouse[0] }, m1 = { ...rvMouse[1] };
      rvMouse[0].dx = 0; rvMouse[0].dy = 0; rvMouse[0].lmb = 0; rvMouse[0].rmb = 0;
      rvMouse[1].dx = 0; rvMouse[1].dy = 0; rvMouse[1].lmb = 0; rvMouse[1].rmb = 0;
      rvStepCommander(0, zx.kempston & 0x1F, p1Alt, m0);
      rvStepCommander(1, p2keys & 0x1F, p2alt, m1);
      const s0 = rvCountStats(0), s1 = rvCountStats(1);
      if (s1.blds === 0) rv.winner = 1;
      else if (s0.blds === 0) rv.winner = 2;
    } else {
      rv.winTimer = Math.min(200, rv.winTimer + 1);
    }
    zx.poke(0x7A65, rv.winTimer);
    zx.poke(0x7A66, rv.winner);
    // Каноническую камеру держим на Хосте (на логику не влияет, но держит 797F/7980 в валидных границах).
    zx.poke(0x797F, rv.P[0].camX); zx.poke(0x7980, rv.P[0].camY);
    zx.poke(0x7784, 2);
  }
  function ravenCoopHook(pc) {
    if (co.aiSkips) {
      for (let i = 0; i < co.aiSkips.length; i++) {
        if (pc === co.aiSkips[i][0]) {
          cpu.setState({ pc: co.aiSkips[i][1] }); cpu.t += 10; return true;
        }
      }
    }
    if (pc === co.mainStep) { rvStep(); return false; }
    return false;
  }
  function rvRenderSideScr(slot) {
    const scr = zx.readScr(new Uint8Array(6912));
    const p = rv.P[slot], fog = rv.fog[slot];
    const p7 = zx.get7ffd(), st = cpu.getState();
    // Сохраняем все временные области рендера для 100% побитовой идентичности Z80 на Хосте и Госте.
    const svCam = new Uint8Array(6); for (let i = 0; i < 6; i++) svCam[i] = zx.mem(0x797F + i);
    const svSp = [zx.mem(0x798F), zx.mem(0x7990)];
    const sv77 = new Uint8Array(128); for (let i = 0; i < 128; i++) sv77[i] = zx.mem(0x7780 + i);
    const svSort = new Uint8Array(512); for (let i = 0; i < 512; i++) svSort[i] = zx.mem(0x7E00 + i);
    const svBuf = new Uint8Array(6144); for (let i = 0; i < 6144; i++) svBuf[i] = zx.mem(0xA000 + i);
    const svFog = new Uint8Array(4096);
    for (let i = 0; i < 4096; i++) {
      const v = zx.mem(0x8000 + i);
      svFog[i] = v;
      const fBit = (fog[i >> 3] >> (i & 7)) & 1;
      zx.poke(0x8000 + i, (v & 0x7F) | (fBit ? 0x80 : 0));
    }
    zx.poke(0x797F, p.camX); zx.poke(0x7980, p.camY); zx.poke(0x77FF, 0);
    // Рендерим 12×12 тайлов + Y-сортированные юниты + туман войны + снаряды в буфер A000..B7FF.
    zx.bus.outp(0x7FFD, 0x19); // банк 1: тайлы, юниты, туман
    rvCallSub(0x6186);
    rvCallSub(0x6ED6);
    rvCallSub(0x61B9);
    zx.bus.outp(0x7FFD, 0x1C); // банк 4: снаряды и эффекты
    rvCallSub(0x6F3F);
    // Копируем левые 24 столбца из A000..B7FF в scr и задаём чистые снежные атрибуты 0x38.
    for (let y = 0; y < 192; y++) {
      const row = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2);
      for (let c = 0; c < 24; c++) scr[row + c] = zx.mem(0xA000 + row + c);
    }
    for (let r = 0; r < 24; r++) for (let c = 0; c < 24; c++) scr[0x1800 + (r << 5) + c] = 0x38;
    // Побитово восстанавливаем всю память и регистры.
    for (let i = 0; i < 4096; i++) zx.poke(0x8000 + i, svFog[i]);
    for (let i = 0; i < 6144; i++) zx.poke(0xA000 + i, svBuf[i]);
    for (let i = 0; i < 512; i++) zx.poke(0x7E00 + i, svSort[i]);
    for (let i = 0; i < 128; i++) zx.poke(0x7780 + i, sv77[i]);
    for (let i = 0; i < 6; i++) zx.poke(0x797F + i, svCam[i]);
    zx.poke(0x798F, svSp[0]); zx.poke(0x7990, svSp[1]);
    zx.bus.outp(0x7FFD, p7);
    cpu.setState(st);
    return scr;
  }
  function rvBuildHud(slot) {
    const p = rv.P[slot], fog = rv.fog[slot], st = rvCountStats(slot);
    // Снимок выделенных юнитов на экране + мини-карта 64×64
    const selRects = [];
    for (const u of p.sel) {
      const a = rvUnitAddr(u), ux = zx.mem(a), uy = zx.mem(a + 1);
      if (!ux || uy >= 64) continue;
      const sx = (ux - p.camX) * 16, sy = (uy - p.camY) * 16;
      if (sx >= 0 && sx < 192 && sy >= 0 && sy < 192) {
        const t = zx.mem(a + 4), hp = zx.mem(a + 5), maxHp = Math.max(1, zx.mem(0x5F7D + t * 2));
        selRects.push({ x: sx, y: sy, w: 16, h: 16, hp, maxHp });
      }
    }
    let selBldInfo = null;
    if (p.selBld >= 0) {
      const ba = rvBldAddr(p.selBld), bx = zx.mem(ba), by = zx.mem(ba + 1);
      if (bx) {
        const t = zx.mem(ba + 2), hp = zx.mem(ba + 3), st4 = zx.mem(ba + 4), tim = zx.mem(ba + 5);
        const sz = (t === 0x08 || t === 0x12) ? 2 : 3;
        const maxHp = Math.max(1, zx.mem(0x6C59 + t));
        const sx = (bx - 1 - p.camX) * 16, sy = (by - 1 - p.camY) * 16;
        selBldInfo = { x: sx, y: sy, w: sz * 16, h: sz * 16, t, hp, maxHp, st4, tim, items: rvBldItems(slot, p.selBld) };
      }
    }
    let selTitle = '', selHp = 0, selMaxHp = 0;
    if (p.sel.length === 1) {
      const a = rvUnitAddr(p.sel[0]), t = zx.mem(a + 4);
      selTitle = RV_UNAME[t >= 9 ? (t - 9) : t] || 'ЮНИТ';
      selHp = zx.mem(a + 5); selMaxHp = Math.max(1, zx.mem(0x5F7D + t * 2));
    } else if (p.sel.length > 1) {
      selTitle = 'ОТРЯД:' + p.sel.length;
    } else if (selBldInfo) {
      const bt = selBldInfo.t >= 10 ? (selBldInfo.t - 10) : selBldInfo.t;
      selTitle = RV_BNAME[bt] || 'ЗДАНИЕ';
      selHp = selBldInfo.hp; selMaxHp = selBldInfo.maxHp;
    }
    // 64×64 миникарта (код цвета 0..6 на тайл)
    const mini = new Uint8Array(4096);
    for (let y = 0; y < 64; y++) {
      const row = y << 6;
      for (let x = 0; x < 64; x++) {
        const i = row | x;
        if ((fog[i >> 3] >> (i & 7)) & 1) { mini[i] = 0; continue; }
        const occ = zx.mem(0x9000 + i), tl = zx.mem(0x8000 + i) & 0x7F;
        if (occ >= 0x38 && occ < 0x40) mini[i] = 4; // золотая шахта
        else if (occ >= 0x40 && occ < 0x60) mini[i] = 5; // здание Людей (красный)
        else if (occ >= 0x60 && occ < 0x80) mini[i] = 6; // здание Кунгов (синий)
        else if (occ >= 0x80 && occ < 0xB0) mini[i] = 5; // юнит Людей (красный)
        else if (occ >= 0xB0 && occ < 0xE0) mini[i] = 6; // юнит Кунгов (синий)
        else if (rvIsForestTile(tl)) mini[i] = 2; // лес
        else if (tl === 0) mini[i] = 0;
        else mini[i] = 1; // снег
      }
    }
    // Подкраска всех видимых зданий и юнитов «через точку»: Люди (side=0) — красным, Кунги (side=1) — синим.
    const tints = [];
    for (let b = 8; b < 72; b++) {
      const a = rvBldAddr(b), bx = zx.mem(a), by = zx.mem(a + 1);
      if (!bx || !by) continue;
      const t = zx.mem(a + 2), sz = (t === 0x08 || t === 0x12) ? 2 : 3, side = b >= 40 ? 1 : 0;
      const x0 = bx - 1, y0 = by - 1, x1 = sz === 2 ? bx : bx + 1, y1 = sz === 2 ? by : by + 1;
      for (let ty2 = y0; ty2 <= y1; ty2++) {
        const sy = (ty2 - p.camY) * 16;
        if (sy < 0 || sy >= 192) continue;
        for (let tx2 = x0; tx2 <= x1; tx2++) {
          const sx = (tx2 - p.camX) * 16;
          if (sx < 0 || sx >= 192 || rvFogGet(fog, tx2, ty2)) continue;
          tints.push({ x: sx, y: sy, w: 16, h: 16, side });
        }
      }
    }
    for (let u = 0; u < 96; u++) {
      const a = rvUnitAddr(u), ux = zx.mem(a), uy = zx.mem(a + 1);
      if (!ux || uy >= 64 || rvFogGet(fog, ux, uy)) continue;
      const sx = (ux - p.camX) * 16, sy = (uy - p.camY) * 16;
      if (sx >= 0 && sx < 192 && sy >= 0 && sy < 192) tints.push({ x: sx, y: sy, w: 16, h: 16, side: u >= 48 ? 1 : 0 });
    }
    // Цвет курсора: красный на враге, зелёный на ресурсе, иначе цвет фракции.
    const mapCurX = Math.min(191, p.curX);
    const tx = Math.min(62, Math.max(1, p.camX + (mapCurX >> 4)));
    const ty = Math.min(62, Math.max(1, p.camY + (p.curY >> 4)));
    let curCol = slot === 0 ? 10 : 13;
    if (p.mode === 'map' && p.curX < 192 && p.sel.length && !rvFogGet(fog, tx, ty)) {
      const hit = rvFindEntityAt(tx, ty);
      const ownU0 = slot ? 48 : 0, ownB0 = slot ? 40 : 8;
      if (hit && ((hit.kind === 'unit' && (hit.id < ownU0 || hit.id >= ownU0 + 48)) ||
                  (hit.kind === 'bld' && hit.id >= 8 && (hit.id < ownB0 || hit.id >= ownB0 + 32)))) curCol = 14;
      else if (hit && hit.kind === 'bld' && hit.id < 8) curCol = 12;
      else if (rvIsForestTile(zx.mem(0x8000 + (ty << 6) + tx) & 0x7F)) curCol = 12;
    }
    return {
      slot, camX: p.camX, camY: p.camY, curX: p.curX, curY: p.curY, curCol,
      gold: p.gold, wood: p.wood, units: st.units, cap: st.cap,
      mode: p.mode, menuCur: p.menuCur, placeIdx: p.placeIdx,
      placeOk: p.mode === 'place' ? rvCanPlace(RV_BLDS[p.placeIdx].sz, tx, ty) : false,
      placeTx: (tx - p.camX) * 16, placeTy: (ty - p.camY) * 16,
      menuItems: p.mode === 'menu' ? rvMenuItems(slot, p) : null,
      selRects, selBldInfo, selTitle, selHp, selMaxHp, tints,
      msg: p.msgT > 0 ? p.msg : '', winner: rv.winner, mini
    };
  }
  // ---------- Lode Runner 128K: плавный рендер 60–240 Гц и кооператив вдвоём ----------
  // Короткий звук гибели игрока в 2P (~0.40 с вместо 2.53 с в 1P): тот же нисходящий бипер 03B5 (H=1..47, 1660→37 Гц), не морозит второго игрока.
  let lrDieSfx = null;
  function lrStartDieSfx() {
    lrDieSfx = { h: 1, ph: 0, halfLeft: 2, lvl: 1 };
  }
  function lrMixDieSfx(L, Rr, nS, rate) {
    const s = lrDieSfx;
    if (!s) return;
    for (let i = 0; i < nS; i++) {
      if (s.ph <= 0) {
        if (s.halfLeft <= 0) {
          s.h += 2;
          if (s.h > 47) { lrDieSfx = null; return; }
          s.halfLeft = 2;
        }
        s.ph += ((4 * (s.h << 8) + 30.125) / 3500000) * rate;
        s.lvl = s.lvl ? 0 : 1;
        s.halfLeft--;
      }
      const v = s.lvl ? 0.36 : 0;
      L[i] += v; Rr[i] += v;
      s.ph -= 1;
    }
  }
  const lrTile = (tx, ty) => (tx >= 0 && tx < 32 && ty >= 0 && ty < 22) ? zx.mem(0xAB32 + (ty << 5) + tx) : 2;
  function lrXorSpriteRam(x, y, sp) {
    const sh = x & 7, col = x >> 3;
    for (let row = 0; row < 8; row++) {
      const py = y + row;
      if (py < 0 || py >= 192) continue;
      const g = zx.mem(0x7800 + ((sp & 255) << 3) + row);
      if (!g) continue;
      const sa = 0x4000 + ((py & 0xC0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + col;
      zx.poke(sa, zx.mem(sa) ^ (g >> sh));
      if (sh && col + 1 < 32) zx.poke(sa + 1, zx.mem(sa + 1) ^ ((g << (8 - sh)) & 255));
    }
  }
  function lrXorTileRam(x, y, tileIdx) {
    const col = x >> 3, py0 = y & 0xF8;
    for (let row = 0; row < 8; row++) {
      const py = py0 + row;
      if (py < 0 || py >= 192) continue;
      const g = zx.mem(0x7800 + ((tileIdx & 255) << 3) + row);
      if (!g) continue;
      const sa = 0x4000 + ((py & 0xC0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + col;
      zx.poke(sa, zx.mem(sa) ^ g);
    }
  }
  function lrCancelDig() {
    const ph = zx.mem(0xA132);
    if (ph === 0xFF) return;
    const dy = zx.mem(0xA133), dx = zx.mem(0xA134);
    if (ph >= 1 && ph <= 4) {
      const t0 = ((ph - 1) * 2 + 0xF0) & 255;
      lrXorTileRam(dx, dy, t0);
      lrXorTileRam(dx, dy + 8, (t0 + 1) & 255);
    }
    const hy = (dy + 8) >> 3, hx = dx >> 3;
    if (hx >= 0 && hx < 32 && hy >= 0 && hy < 22) zx.poke(0xAB32 + (hy << 5) + hx, 0);
    for (let i = 0; i < 20; i++) {
      const ha = 0xA136 + i * 3;
      if (zx.mem(ha) === 0xFF) { zx.poke(ha, 0x28); zx.poke(ha + 1, dy); zx.poke(ha + 2, dx); break; }
    }
    zx.poke(0xA132, 0xFF);
  }
  function lrGuardNear(bx, by, minDist) {
    const n = Math.min(8, zx.mem(0x919A));
    for (let i = 0; i < n; i++) {
      const ga = 0xA183 + i * 17;
      if (Math.abs(zx.mem(ga + 2) - bx) < minDist && Math.abs(zx.mem(ga + 1) - by) < minDist) return true;
    }
    return false;
  }
  function lrTileOk(tx, ty, avoidGuards) {
    if (tx < 0 || tx >= 32 || ty < 0 || ty >= 22) return false;
    const t = lrTile(tx, ty);
    if (t !== 0 && t !== 3 && t !== 4 && t !== 7) return false;
    const below = ty === 21 ? 2 : lrTile(tx, ty + 1);
    if (t !== 3 && t !== 4 && below !== 1 && below !== 2 && below !== 3 && below !== 5) return false;
    if (avoidGuards && lrGuardNear(tx << 3, ty << 3, 18)) return false;
    return true;
  }
  function lrFindSpawn(prefTx, prefTy, avoidGuards, avoidTx = -1, avoidTy = -1) {
    const tryRow = (cx, cy, offs) => {
      for (const dx of offs) {
        const tx = cx + dx;
        if (tx === avoidTx && cy === avoidTy) continue;
        if (lrTileOk(tx, cy, avoidGuards)) return [tx << 3, cy << 3];
      }
      return null;
    };
    const spTx = zx.mem(0x919C), spTy = zx.mem(0x919B);
    let r = tryRow(prefTx, prefTy, [0, 1, -1, 2, -2, 3, -3, 4, -4]);
    if (r) return r;
    r = tryRow(spTx, spTy, [0, 1, -1, 2, -2, 3, -3]);
    if (r) return r;
    for (let ty = 21; ty >= 0; ty--) {
      for (let tx = 0; tx < 32; tx++) {
        if (tx === avoidTx && ty === avoidTy) continue;
        if (lrTileOk(tx, ty, avoidGuards)) return [tx << 3, ty << 3];
      }
    }
    if (avoidGuards) return lrFindSpawn(prefTx, prefTy, false, avoidTx, avoidTy);
    return [spTx << 3, spTy << 3];
  }
  function lrFillBlock(bx, by) {
    const b = new Uint8Array(BA.length);
    const t = lrTile(bx >> 3, by >> 3);
    const set = (addr, val) => { const k = idx(addr); if (k >= 0) b[k] = val & 255; };
    set(0xA174, t === 3 ? 2 : t === 4 ? 3 : 0);
    set(0xA175, by); set(0xA176, bx);
    set(0xA177, 0); set(0xA178, 1);
    set(0xA179, 0x1E);
    set(0xA17A, by); set(0xA17B, bx);
    set(0xA17C, 0); set(0xA17D, 0);
    set(0xA17E, 0x1E); set(0xA17F, 0); set(0xA180, 0);
    set(0xA181, 0); set(0xA182, 0);
    set(0xA132, 0xFF); set(0xA133, 0); set(0xA134, 0); set(0xA135, 1);
    set(0xA172, 0);
    return b;
  }
  function lrInitLevel() {
    const p1x = zx.mem(0xA176), p1y = zx.mem(0xA175);
    const p1Tx = p1x >> 3, p1Ty = p1y >> 3;
    const [bx, by] = lrFindSpawn(p1Tx + 1, p1Ty, true, p1Tx, p1Ty);
    p2 = lrFillBlock(bx, by);
    lrXorSpriteRam(bx, by, 0x1E);
    lr = { init: 1, phase: 0, p1Alive: 1, p2Alive: 1, p1Dead: 0, p2Dead: 0, p1Inv: 0, p2Inv: 0 };
    lrDieSfx = null;
    lrPrevHero = [null, null, null];
    lrGuardVis = [];
  }
  function lrRespawn(who) {
    const spTx = zx.mem(0x919C), spTy = zx.mem(0x919B);
    let prefTx = spTx, prefTy = spTy;
    if (who === 1 && lr.p2Alive && p2) {
      if (!lrTileOk(spTx, spTy, true)) { prefTx = p2[idx(0xA176)] >> 3; prefTy = p2[idx(0xA175)] >> 3; }
    } else if (who === 2 && lr.p1Alive) {
      if (!lrTileOk(spTx, spTy, true)) { prefTx = zx.mem(0xA176) >> 3; prefTy = zx.mem(0xA175) >> 3; }
    }
    const [bx, by] = lrFindSpawn(prefTx, prefTy, true);
    const blk = lrFillBlock(bx, by);
    if (who === 1) {
      writeBlock(blk);
      lr.p1Alive = 1; lr.p1Dead = 0; lr.p1Inv = 60;
      lrPrevHero[1] = null;
    } else {
      p2 = blk;
      lr.p2Alive = 1; lr.p2Dead = 0; lr.p2Inv = 60;
      lrPrevHero[2] = null;
    }
    lrXorSpriteRam(bx, by, 0x1E);
  }
  function lrNearest(gx, gy) {
    const p1x = zx.mem(0xA176), p1y = zx.mem(0xA175);
    const p2x = p2 ? p2[idx(0xA176)] : p1x, p2y = p2 ? p2[idx(0xA175)] : p1y;
    if (!lr || !lr.init) return { x: p1x, y: p1y };
    if (lr.p1Alive && !lr.p2Alive) return { x: p1x, y: p1y };
    if (lr.p2Alive && !lr.p1Alive) return { x: p2x, y: p2y };
    const d1 = Math.abs(p1x - gx) + Math.abs(p1y - gy);
    const d2 = Math.abs(p2x - gx) + Math.abs(p2y - gy);
    return d2 < d1 ? { x: p2x, y: p2y } : { x: p1x, y: p1y };
  }
  function lrCoopHook(pc) {
    if (pc === 0x8FA1 || pc === 0x920C) {
      if (lr && lr.phase === 1 && p2) swapOut();
      lr = null; p2 = null; inP2 = false; lrDieSfx = null;
      lrPrevHero = [null, null, null]; lrGuardVis = []; lrDieSfx = null;
      ticks.length = 0; lastPresB = null; disp = 0;
      return false;
    }
    if (pc === 0x8FD1) {
      if (p2keys & 16) { cpu.setState({ d: 1, pc: 0x8FD4 }); cpu.t += 10; return true; }
      return false;
    }
    if (pc === 0x9260) {
      // CS+A (ручной перезапуск уровня, если застряли): чисто стираем 2-го игрока и перезапускаем уровень.
      if (lr && lr.init && (cpu.getState().f & 0x40)) {
        if (lr.p2Alive && p2) lrXorSpriteRam(p2[idx(0xA176)], p2[idx(0xA175)], p2[idx(0xA179)]);
        lr.init = 0; lr.phase = 0; p2 = null;
      }
      return false;
    }
    if (pc === 0x92A8) {
      if (!lr || !lr.init) lrInitLevel();
      if (lr.phase === 0) {
        if (!lr.p1Alive) {
          if (lr.p1Dead > 0 && --lr.p1Dead === 0) lrRespawn(1);
          cpu.setState({ pc: 0x93B3 }); cpu.t += 10; return true;
        }
        if (lr.p1Inv > 0) {
          lr.p1Inv--;
          cpu.setState({ pc: 0x92E7 }); cpu.t += 10; return true;
        }
      }
      return false;
    }
    if (pc === 0x93B3) {
      if (!lr || !lr.init) return false;
      if (lr.phase === 0) {
        if (!lr.p2Alive) {
          if (lr.p2Dead > 0 && --lr.p2Dead === 0) lrRespawn(2);
          return false;
        }
        swapIn();
        lr.phase = 1;
        if (lr.p2Inv > 0) {
          lr.p2Inv--;
          cpu.setState({ pc: 0x92E7 }); cpu.t += 10; return true;
        }
        cpu.setState({ pc: 0x92A8 }); cpu.t += 10; return true;
      } else {
        if (!(p2keys & 16)) zx.poke(0xA172, 0);
        swapOut();
        lr.phase = 0;
        return false;
      }
    }
    if (pc === 0x9892) {
      if (lr && lr.phase === 1 && p2) swapOut();
      if (lr) { lr.init = 0; lr.phase = 0; }
      return false;
    }
    if (pc === 0x9CD2 || pc === 0x9CD3) {
      if (!lr || !lr.init) return false;
      const st = cpu.getState();
      let sp = st.sp;
      if (pc === 0x9CD2) sp = (sp + 2) & 0xFFFF;
      const who = lr.phase === 1 ? 2 : 1;
      const lives = zx.mem(0x9186);
      const infLives = zx.mem(0x8A62) === 0x00;
      const otherAlive = who === 1 ? (lr.p2Alive || lr.p2Dead > 0) : (lr.p1Alive || lr.p1Dead > 0);
      if (infLives || lives > 1 || otherAlive) {
        lrXorSpriteRam(zx.mem(0xA176), zx.mem(0xA175), zx.mem(0xA179));
        lrCancelDig();
        lrStartDieSfx();
        if (infLives || lives > 1) {
          if (!infLives) {
            zx.poke(0x9186, lives - 1);
            runZ80Sub(0x825A, { c: 0x17, h: 0, l: 0 }, 20000, 0x8293);
          }
          if (who === 1) { lr.p1Alive = 0; lr.p1Dead = 35; }
          else { lr.p2Alive = 0; lr.p2Dead = 35; R.stat.kill2++; }
        } else {
          if (who === 1) { lr.p1Alive = 0; lr.p1Dead = 0; }
          else { lr.p2Alive = 0; lr.p2Dead = 0; R.stat.kill2++; }
        }
        cpu.setState({ sp, pc: 0x93B3 }); cpu.t += 16; return true;
      }
      if (lr.phase === 1 && p2) swapOut();
      lr.init = 0; lr.phase = 0;
      ticks.length = 0; lastPresB = null; disp = 0;
      cpu.setState({ sp, pc: 0x9CD3 });
      return false;
    }
    if (pc === 0x958F && lr && lr.init) {
      const t = lrNearest(zx.mem(0x98DF), zx.mem(0x98DE));
      cpu.setState({ h: t.x, l: t.y, pc: 0x9592 }); cpu.t += 16; return true;
    }
    if (pc === 0x9685 && lr && lr.init) {
      const s = cpu.getState();
      const t = lrNearest(s.b, s.c);
      cpu.setState({ a: t.x, pc: 0x9688 }); cpu.t += 13; return true;
    }
    return false;
  }
  function lrBuildEnts() {
    const ents = [];
    const readGlyph = sp => {
      const a = 0x7800 + ((sp & 255) << 3), g = new Uint8Array(8);
      for (let i = 0; i < 8; i++) g[i] = zx.mem(a + i);
      return g;
    };
    const addHero = (who, x, y, sp, col, blink) => {
      const pr = lrPrevHero[who];
      let x0 = x, y0 = y;
      if (pr && Math.abs(x - pr.x) <= 8 && Math.abs(y - pr.y) <= 8) { x0 = pr.x; y0 = pr.y; }
      lrPrevHero[who] = { x, y };
      ents.push({ kind: who, x, y, x0, y0, x1: x, y1: y, col, blink, bytes: readGlyph(sp) });
    };
    const nG = Math.min(8, zx.mem(0x919A));
    while (lrGuardVis.length > nG) lrGuardVis.pop();
    for (let i = 0; i < nG; i++) {
      const ga = 0xA183 + i * 17;
      const x = zx.mem(ga + 2), y = zx.mem(ga + 1), sp = zx.mem(ga + 5);
      let gv = lrGuardVis[i];
      let x0 = x, y0 = y, x1 = x, y1 = y;
      if (!gv || Math.abs(x - gv.tx) > 8 || Math.abs(y - gv.ty) > 8) {
        gv = { gx: x, gy: y, tx: x, ty: y, step: 0 };
        lrGuardVis[i] = gv;
      } else if (x !== gv.tx || y !== gv.ty) {
        // Стражи двигаются на 2 px раз в 2 такта (12,5 Гц) → плавно делим шаг на 2 такта по 1 px (25 Гц → 60–240 Гц).
        x0 = gv.gx; y0 = gv.gy;
        gv.tx = x; gv.ty = y;
        x1 = (x0 + x) * 0.5; y1 = (y0 + y) * 0.5;
        gv.gx = x1; gv.gy = y1; gv.step = 1;
      } else if (gv.step === 1) {
        x0 = gv.gx; y0 = gv.gy;
        x1 = gv.tx; y1 = gv.ty;
        gv.gx = x1; gv.gy = y1; gv.step = 0;
      }
      ents.push({ kind: 10 + i, x, y, x0, y0, x1, y1, col: 11, blink: false, bytes: readGlyph(sp) });
    }
    if (R.two && lr && lr.init && lr.p2Alive && p2) {
      const p2x = p2[idx(0xA176)], p2y = p2[idx(0xA175)], p2sp = p2[idx(0xA179)];
      addHero(2, p2x, p2y, p2sp, 13, lr.p2Inv > 0 && ((R.passN & 1) === 1));
    } else lrPrevHero[2] = null;
    if (!R.two || !lr || !lr.init || lr.p1Alive) {
      const p1x = zx.mem(0xA176), p1y = zx.mem(0xA175), p1sp = zx.mem(0xA179);
      addHero(1, p1x, p1y, p1sp, 15, !!(R.two && lr && lr.p1Inv > 0 && ((R.passN & 1) === 1)));
    } else lrPrevHero[1] = null;
    return ents;
  }
  function lrXorSpriteBm(x, y, bytes) {
    const sh = x & 7, col = x >> 3;
    for (let row = 0; row < 8; row++) {
      const py = y + row;
      if (py < 0 || py >= 192) continue;
      const g = bytes[row];
      if (!g) continue;
      const sa = ((py & 0xC0) << 5) + ((py & 7) << 8) + ((py & 0x38) << 2) + col;
      bm[sa] ^= (g >> sh);
      if (sh && col + 1 < 32) bm[sa + 1] ^= (g << (8 - sh)) & 255;
    }
  }
  function lrBlitOut(px, py, bytes, ci) {
    for (let row = 0; row < 8; row++) {
      const y = py + row;
      if (y < 0 || y >= 176) continue;
      const g = bytes[row];
      if (!g) continue;
      const base = (y + 24) * 320 + 32;
      for (let k = 0; k < 8; k++) {
        if ((g >> (7 - k)) & 1) {
          const x = px + k;
          if (x >= 0 && x < 256) out[base + x] = ci;
        }
      }
    }
  }
  function coopHook(pc) {
    if (co.mode === 'rtype') return rtypeCoopHook(pc);
    if (co.mode === 'nether') return netherCoopHook(pc);
    if (co.mode === 'raven') return ravenCoopHook(pc);
    if (co.mode === 'lode') return lrCoopHook(pc);
    if (dual && pc === dual.R && cpu.getState().sp === ((dual.sp + 2) & 0xFFFF)) {
      const d = dual;
      if (d.phase === 1) {                              // первый герой отработал — теперь второй
        if (d.X === co.move && zx.mem(co.zone) !== zone0) {
          trigger = 1;
          finish(d); return false;                      // первый уже вышел за край зоны — второго не двигаем, сразу перестройка в 8485
        }
        if (d.X === co.exit && trigger === 1) {         // зона уже перестроена первым героем — второго ставим рядом
          R.stat.exit1++;
          finish(d);
          p2 = cloneFor(readBlock(), co.colour[2], co.offset);
          hero[1] = hero[2] = null; trigger = 0;
          return false;
        }
        if (d.hit && cpu.getState().a) { finish(d); return false; }      // первый задет — второго не проверяем
        swapIn(); d.phase = 2; recall(d); return true;
      }
      if (d.hit && cpu.getState().a) {
        if (!NON_KILL.has(d.R)) killP2 = true;
        R.stat.hit2++;
      }
      if (d.X === co.move && !trigger && zx.mem(co.zone) !== zone0) trigger = 2;
      swapOut(); finish(d);
      if (d.X === co.exit && trigger === 2) {           // второй вышел за край зоны — оба появляются в новой зоне рядом
        R.stat.exit2++;
        const src = p2.slice();
        writeBlock(cloneFor(src, co.colour[1], 0)); syncFlip();
        p2 = cloneFor(src, co.colour[2], co.offset);
        hero[1] = hero[2] = null; trigger = 0;
      }
      return false;
    }
    // Эти три хука работают даже внутри dual (например, создание пули в 8338 и падение в 81A4).
    if (co.bulletSpawn && pc === co.bulletSpawn) {
      const s = cpu.getState(), slot = ((((s.h << 8) | s.l) - co.bulletTab) / 3) | 0;
      if (slot >= 0 && slot < bulletOwner.length) bulletOwner[slot] = inP2 ? 2 : 1;
      return false;
    }
    if (co.bulletRange && pc === co.bulletRange && p2) {
      // Дальность пули считается от её владельца (1-го или 2-го героя), а не всегда от 1-го.
      const s = cpu.getState(), slot = ((((s.h << 8) | s.l) - co.bulletTab - 3) / 3) | 0;
      const owner = (slot >= 0 && slot < bulletOwner.length) ? bulletOwner[slot] : 1;
      const hx = owner === 2 ? p2[idx(co.pos)] : zx.mem(co.pos);
      const kill = (((hx + 0x40) & 255) === s.e) || (((hx - 0x34) & 255) === s.e);
      cpu.setState({ pc: kill ? co.bulletDel : co.bulletKeep });
      cpu.t += 40;
      return true;
    }
    if (co.fallGuard && pc === co.fallGuard) {
      // Страховка: если не в прыжке (82F7==0) Y перестал быть кратен 4 — выравниваем, чтобы пол (Y%8==0) ловился всегда.
      const s = cpu.getState();
      if (s.d & 3) cpu.setState({ d: s.d & 0xFC });
      return false;
    }
    if (dual || !p2) return false;
    if (CLEAR_KILL.has(pc)) { killP2 = false; return false; }
    if (DUAL.has(pc)) {
      const s = cpu.getState(), R0 = retOf(s.sp);
      if (R0 < co.from[0] || R0 >= co.from[1]) return false;
      if (pc === co.move) zone0 = zx.mem(co.zone);
      dual = { X: pc, R: R0, sp: s.sp, regs: regsOf(s), phase: 1 }; tab[R0] |= 4;
      return false;
    }
    if (pc === co.hit && p2[idx(co.dying)] === 0) {
      const s = cpu.getState(), R0 = retOf(s.sp);
      killP2 = false;
      dual = { X: pc, R: R0, sp: s.sp, regs: regsOf(s), phase: 1, hit: true }; tab[R0] |= 4;
      return false;
    }
    if (pc === co.kill && killP2) {                    // гибнет второй: процедура гибели — в его переменных
      killP2 = false; R.stat.kill2++;
      const s = cpu.getState(), R0 = retOf(s.sp);
      swapIn(); dual = { X: pc, R: R0, sp: s.sp, regs: regsOf(s), phase: 2 }; tab[R0] |= 4;
      return false;
    }
    return false;
  }

  function startEv(pc) {
    const s = cpu.getState(), sp = SPR[pc];
    // В Exolon процедура 76DA с HL=B181 — всегда герой (пресс/другие объекты используют B201+);
    // определяем героя напрямую по HL и флагу inP2 — так не теряются ни 9CAF, ни телепорт, ни ящики.
    const who = (co && sp.kind === 'self' && ((s.h << 8) | s.l) === co.img[0]) ? (inP2 ? 2 : 1) : 0;
    evSeq++; if (evSeq >= 0x7FFFFFFF) { wMark.fill(0); eMark.fill(0); evSeq = 1; }
    wIdx.length = 0; eIdx.length = 0;
    ev = { s: sp, self: sp.kind === 'self', d0: sp.draw ? sp.draw[0] : 0, d1: sp.draw ? sp.draw[1] : 0,
           a: s.a, x: s.e * 2, y: s.d, sp: s.sp, ret: zx.mem(s.sp) | (zx.mem((s.sp + 1) & 0xFFFF) << 8), who };
    tab[ev.ret] |= 2;
  }
  function hashW(w) {
    let h = w.length;
    for (let i = 0; i < w.length; i++) h = (Math.imul(h, 31) + w[i]) | 0;
    return h;
  }
  function drainBuf(list, buf) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i], v = buf[o];
      buf[o] = 0;
      if (v) out.push(0x4000 + o, v);
    }
    list.length = 0;
    return out;
  }
  function peekBuf(list, buf) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i], v = buf[o];
      if (v) out.push(0x4000 + o, v);
    }
    return out;
  }
  function endEv() {
    const e = ev; ev = null; tab[e.ret] &= ~2;
    const s = e.s;
    const w = drainBuf(wIdx, wBuf);
    const er = e.self ? drainBuf(eIdx, eBuf) : null;
    if (!w.length) return;
    if (e.who > 0) {
      // Герой (1 или 2): сопоставляем напрямую с прошлым кадром этого героя — без хэш-коллизий и lostErase.
      // Если герой перерисовался дважды за один проход (например, шаг + гибель/телепорт) — обновляем его единственную запись.
      const prev = hero[e.who];
      if (prev) {
        let mi = -1;
        for (let i = 0; i < moves.length; i++) if (moves[i].who === e.who) { mi = i; break; }
        const x0 = mi >= 0 ? moves[mi].x0 : prev.x;
        const y0 = mi >= 0 ? moves[mi].y0 : prev.y;
        const ok = (x0 !== e.x || y0 !== e.y) && Math.abs(x0 - e.x) <= prof.maxMove && Math.abs(y0 - e.y) <= prof.maxMove;
        if (mi >= 0) {
          if (ok) { const m = moves[mi]; m.x1 = e.x; m.y1 = e.y; m.w = w; m.a = e.a; }
          else moves.splice(mi, 1);
        } else if (ok) {
          moves.push({ x0, y0, x1: e.x, y1: e.y, w, r: s.at, a: e.a, who: e.who });
        }
      }
      hero[e.who] = { w, x: e.x, y: e.y };
      prevEv = null; return;
    }
    if (s.kind === 'self') {
      // Прочие объекты процедуры 76DA (прессы и т. п.): узнаём по стёртому кадру.
      const old = er.length ? s.vis.get(hashW(er)) : null;
      if (old) {
        s.vis.delete(hashW(er));
        if ((old.x !== e.x || old.y !== e.y) && Math.abs(old.x - e.x) <= prof.maxMove && Math.abs(old.y - e.y) <= prof.maxMove)
          moves.push({ x0: old.x, y0: old.y, x1: e.x, y1: e.y, w, r: s.at, a: e.a });
      }
      s.vis.set(hashW(w), { x: e.x, y: e.y });
      prevEv = null; return;
    }
    const h = hashW(w);
    const key = e.a + ':' + e.x + ':' + e.y + ':' + h;
    if (s.vis.has(key)) {                         // тот же рисунок на том же месте — это стирание
      s.vis.delete(key); prevEv = { s, x: e.x, y: e.y, a: e.a }; return;
    }
    s.vis.set(key, 1);
    if (prevEv && prevEv.s === s && (prevEv.x !== e.x || prevEv.y !== e.y) &&
        Math.abs(prevEv.x - e.x) <= prof.maxMove && Math.abs(prevEv.y - e.y) <= prof.maxMove)
      moves.push({ x0: prevEv.x, y0: prevEv.y, x1: e.x, y1: e.y, w, r: s.at, a: e.a, a0: prevEv.a });   // стёр там — нарисовал тут: объект сдвинулся
    prevEv = null;
  }
  function startBb(pc) {
    const s = cpu.getState(), ret = retOf(s.sp);
    if (BB_IGN.has(ret)) return;
    const ret2 = retOf((s.sp + 2) & 0xFFFF);
    const cells = [];
    for (let dr = 0; dr < s.d; dr++) {
      const r = (s.b + dr) & 255;
      if (r >= bb.rows) continue;
      for (let dc = 0; dc < s.e; dc++) {
        const c = (s.c + dc) & 255;
        if (c < bb.colMin || c > bb.colMax) continue;
        const mOff = (r << 5) | c;
        if (zx.mem(bb.mapBase + mOff) === 0) cells.push(r, c);
      }
    }
    if (!cells.length) return;
    const sx = s.c < 128 ? s.c : s.c - 256, sy = s.b < 128 ? s.b : s.b - 256;
    let key = null, who = 0;
    if (ret === bb.enemyRet) key = 'E' + zx.mem(bb.idAddr);
    else if (BB_PLR.has(ret2)) { who = inP2 ? 2 : 1; key = 'P' + who; }
    else if (BB_THR.has(ret)) { who = inP2 ? 2 : 1; key = 'T' + who; }
    else if (BB_CHG.has(ret)) { who = inP2 ? 2 : 1; key = 'C' + who; }
    else if (bb.podRet2Range && ret2 >= bb.podRet2Range[0] && ret2 < bb.podRet2Range[1]) key = 'POD';
    else if (bb.beamRet2Range && ret2 >= bb.beamRet2Range[0] && ret2 < bb.beamRet2Range[1]) key = 'B' + (inP2 ? 2 : 1);
    bbEv = { ret, sp: s.sp, x: sx * 8, y: sy * 8, key, group: (ret << 16) | ret2, who, watch: cells };
    tab[ret] |= 8;
  }
  function endBb() {
    const e = bbEv; bbEv = null; tab[e.ret] &= ~8;
    const cells = [];
    for (let i = 0; i < e.watch.length; i += 2) {
      const r = e.watch[i], c = e.watch[i + 1], mOff = (r << 5) | c;
      if (zx.mem(bb.mapBase + mOff) === 0) continue;
      const at = zx.mem(bb.atBase + mOff);
      const y0 = r << 3, rowBase = bb.pxBase + ((y0 & 0xC0) << 5) + ((y0 & 0x38) << 2) + c;
      const b0 = zx.mem(rowBase), b1 = zx.mem(rowBase + 0x100), b2 = zx.mem(rowBase + 0x200), b3 = zx.mem(rowBase + 0x300);
      const b4 = zx.mem(rowBase + 0x400), b5 = zx.mem(rowBase + 0x500), b6 = zx.mem(rowBase + 0x600), b7 = zx.mem(rowBase + 0x700);
      if (b0 | b1 | b2 | b3 | b4 | b5 | b6 | b7) cells.push(r, c, at, b0, b1, b2, b3, b4, b5, b6, b7);
    }
    if (!cells.length) return;
    curBb.push({ key: e.key, group: e.group, x: e.x, y: e.y, who: e.who, cells });
  }
  function matchBb() {
    const outMoves = [], overlays = [];
    const byKey = new Map(), byGrp = new Map();
    for (let i = 0; i < prevBb.length; i++) {
      const p = prevBb[i];
      if (p.key) byKey.set(p.key, p);
      else { let a = byGrp.get(p.group); if (!a) { a = []; byGrp.set(p.group, a); } a.push(p); }
    }
    const maxM = prof.maxMove;
    for (let i = 0; i < curBb.length; i++) {
      const c = curBb[i];
      let old = null;
      if (c.key) {
        old = byKey.get(c.key) || null;
      } else {
        const list = byGrp.get(c.group);
        if (list && list.length) {
          let best = -1, bestD = 1e9;
          for (let j = 0; j < list.length; j++) {
            const p = list[j], dx = Math.abs(p.x - c.x), dy = Math.abs(p.y - c.y);
            if (dx <= maxM && dy <= maxM) {
              const d = dx + dy;
              if (d < bestD) { bestD = d; best = j; }
            }
          }
          if (best >= 0) { old = list[best]; list.splice(best, 1); }
        }
      }
      const tint = (R.two && co && c.who === 2 && co.tint) ? co.tint : 0;
      const inv = R.two && co && co.mode === 'rtype' && ((c.who === 1 && p1Inv > 0) || (c.who === 2 && p2Inv > 0));
      const blink = inv && ((R.passN & 1) === 1);
      if (old && (old.x !== c.x || old.y !== c.y) && Math.abs(old.x - c.x) <= maxM && Math.abs(old.y - c.y) <= maxM) {
        outMoves.push({ x0: old.x, y0: old.y, x1: c.x, y1: c.y, cells: c.cells, who: c.who, tint, blink });
      } else if (tint || blink || (R.two && c.who > 0)) {
        overlays.push({ cells: c.cells, tint, blink });
      }
    }
    prevBb = curBb; curBb = [];
    return { outMoves, overlays };
  }
  function onHook(pc, limit) {
    if (ev && pc === ev.ret && cpu.getState().sp === ((ev.sp + 2) & 0xFFFF)) endEv();
    if (bbEv && pc === bbEv.ret && cpu.getState().sp === ((bbEv.sp + 2) & 0xFFFF)) endBb();
    if (slowSpans) {
      for (let i = 0; i < slowSpans.length; i++) {
        const sp = slowSpans[i];
        if (pc === sp[0] && !zx.beep1x) {
          zx.beep1xBase = cpu.t; zx.beep1xReal = cpu.t / zx.cpuK; zx.beep1x = true; break;
        } else if (pc === sp[1] && zx.beep1x) {
          const dt = cpu.t - zx.beep1xBase; zx.beep1x = false;
          if (zx.cpuK > 1 && dt > 0) cpu.t += dt * (zx.cpuK - 1);
          break;
        }
      }
    }
    if (prof.lodeMode) {
      if (pc === 0x8A55 && (zx.kempston || p2keys)) {
        cpu.setState({ a: 0, pc: 0x8A59 }); cpu.t += 10; return true;
      }
      if (!R.two && (pc === 0x8FA1 || pc === 0x920C || pc === 0x9CD3)) {
        ticks.length = 0; lastPresB = null; disp = 0;
        lrPrevHero = [null, null, null]; lrGuardVis = []; lrDieSfx = null;
      }
    }
    if (R.two && co && coopHook(pc)) return true;
    if (pc === prof.loop && (!prof.loopSig || prof.loopSig.every((v, i) => zx.mem(pc + i) === v))) {
      // В Lode Runner перед HALT (92A6) стоит EI (92A5), выставляющий 1-командную задержку eip=1.
      // Сбрасываем eip=0, чтобы 50 Гц IM2-прерывание AY-музыки (73CA) срабатывало на каждом кадре!
      if (prof.lodeMode) cpu.setState({ eip: 0 });
      const now = zx.rt(), T = prof.tick * F() / R.speed;
      if (!next || now - next > T * 2 || next - now > T * 2) { next = now; if (bb) prevBb = []; prevCam = -1; prevCamY = -1; }
      if (now < next) {                          // проход закончен раньше срока — ждём, как ждал бы медленный процессор
        const tgt = (next - zx.frameBase) * zx.cpuK;
        cpu.t = Math.min(limit, Math.max(cpu.t + 4, tgt));
        return true;
      }
      lastLoop = now;
      if (R.two && co && !p2) {
        if (co.mode === 'rtype') {
          if (zx.mem(0x7AA4) !== 0 && zx.mem(0x83F2) === 0) spawnRtypeP2();
        } else if (!co.mode && zx.mem(co.dying) === 0) {
          p2 = cloneFor(readBlock(), co.colour[2], co.offset);   // первый проход игры — появляется второй
        }
      }
      killP2 = false;
      passTick(next); next += T;
      if (prof.skipWait && prof.skipWait[0] === prof.loop) {
        cpu.setState({ pc: prof.skipWait[1] });
        cpu.t += 10;
        return true;
      }
      if (prof.skipWaits) {
        for (const sw of prof.skipWaits) {
          if (sw[0] === prof.loop) { cpu.setState({ pc: sw[1] }); cpu.t += 4; return true; }
        }
      }
      return false;
    }
    if (prof.skipWait && pc === prof.skipWait[0] && (!prof.skipWaitSig || prof.skipWaitSig.every((v, i) => zx.mem(pc + i) === v))) {
      cpu.setState({ pc: prof.skipWait[1] });
      cpu.t += 10;
      return true;
    }
    if (prof.skipWaits) {
      for (const sw of prof.skipWaits) {
        if (pc === sw[0]) { cpu.setState({ pc: sw[1] }); cpu.t += 4; return true; }
      }
    }
    if (!ev && SPR[pc]) startEv(pc);
    if (bb && !bbEv && BB_PLOT.has(pc)) startBb(pc);
    return false;
  }
  function onWr(a, v) {
    if (a >= 0x5800) return;
    if (ev) {
      const x = v ^ zx.mem(a);
      if (!x) return;
      const o = a - 0x4000;
      if (ev.self && (cpu.ipc < ev.d0 || cpu.ipc >= ev.d1)) {   // self: стирание старого кадра — отдельно
        if (eMark[o] !== evSeq) { eMark[o] = evSeq; eIdx.push(o); }
        eBuf[o] ^= x;
      } else {
        if (wMark[o] !== evSeq) { wMark[o] = evSeq; wIdx.push(o); }
        wBuf[o] ^= x;
      }
    } else loose++;
  }
  function passTick(T) {
    let scr, bgScr = null, inMap = true, camVal = 0, flyX = 0, flyY = 0, flyZ = 0, viewHud = null, rvHud = null;
    if (R.two && co && co.mode === 'nether' && ne) {
      const slot = R.localSlot ? 1 : 0;
      const p = ne.P[slot];
      const rendered = neRenderSideScr(slot);
      scr = rendered.scr; bgScr = rendered.bgScr; inMap = rendered.inMap;
      camVal = p.cam; flyX = p.flyX; flyY = p.flyY; flyZ = p.flyZ;
      if (inMap) neEnsureShipSprites();
      viewHud = {
        slot, mode: p.mode, inMap, winner: ne.winner, msg: p.msg || ''
      };
    } else if (R.two && co && co.mode === 'raven' && rv) {
      const slot = R.localSlot ? 1 : 0;
      scr = rvRenderSideScr(slot);
      rvHud = rvBuildHud(slot);
    } else {
      scr = zx.readScr ? zx.readScr(new Uint8Array(6912)) : (() => { const a = new Uint8Array(6912); for (let i = 0; i < 6912; i++) a[i] = zx.mem(0x4000 + i); return a; })();
      if (iso && iso.smoothCam) {
        camVal = zx.mem(iso.camAddr) | (zx.mem(iso.camAddr + 1) << 8);
        flyX = zx.mem(0xFD0E) | (zx.mem(0xFD0F) << 8);
        flyY = zx.mem(0xFD0D); flyZ = zx.mem(0xFD10);
        neEnsureShipSprites();
        bgScr = neRenderBgScr(camVal, flyX, flyY);
        inMap = true;
      }
    }
    let overlays = null, camDelta = 0, camDeltaY = 0, prevScr = null;
    if (bb) {
      const m = matchBb();
      moves = m.outMoves;
      overlays = m.overlays.length ? m.overlays : null;
    } else if (iso) {
      if (iso.camYAddr !== undefined) {
        const cx = (R.two && co && co.mode === 'raven' && rv) ? rv.P[R.localSlot ? 1 : 0].camX : zx.mem(iso.camXAddr);
        const cy = (R.two && co && co.mode === 'raven' && rv) ? rv.P[R.localSlot ? 1 : 0].camY : zx.mem(iso.camYAddr);
        if (prevCam >= 0 && prevCamY >= 0) {
          const dx = cx - prevCam, dy = cy - prevCamY;
          if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2 && (dx || dy)) {
            camDelta = dx; camDeltaY = dy; prevScr = ticks.length ? ticks[ticks.length - 1].scr : null;
          }
        }
        prevCam = cx; prevCamY = cy;
      } else {
        const cam = (R.two && co && co.mode === 'nether' && ne) ? ne.P[R.localSlot ? 1 : 0].cam : (zx.mem(iso.camAddr) | (zx.mem(iso.camAddr + 1) << 8));
        if (prevCam >= 0 && inMap) {
          const d = cam - prevCam;
          if (Math.abs(d) <= 2) { camDelta = d; prevScr = ticks.length ? ticks[ticks.length - 1].scr : null; }
        }
        prevCam = inMap ? cam : -1;
      }
    } else if (loose > 1500) {                   // новый экран: старые спрайты больше не на месте
      for (const s of prof.sprites) { s.vis.clear(); s.last = null; }
      moves = []; hero[1] = hero[2] = null;
    }
    const lrEnts = prof.lodeMode ? lrBuildEnts() : null;
    ticks.push({ T, scr, bgScr, inMap, cam: camVal, flyX, flyY, flyZ, prevScr, camDelta, camDeltaY, viewHud, rvHud, lrEnts, moves, overlays, border: zx.getBorder(), hero: !bb && !iso && !prof.lodeMode && R.two && p2 ? [null, hero[1], hero[2]] : null });
    R.passN++; if (R.onPass) R.onPass(R.passN);
    const maxTicks = (iso && iso.smoothCam) ? 12 : 8;
    if (ticks.length > maxTicks) ticks.shift();
    moves = []; loose = 0; prevEv = null;
  }

  const baseFrame = zx.frame;
  function frame() {
    const activeLim = Math.max(prof.lodeMode ? 48 : 16, Math.ceil((prof.tick / Math.max(0.25, R.speed)) * 4)) * F();
    R.active = zx.rt() - lastLoop < activeLim;
    zx.setCpu(R.active ? prof.boost : 1);
    if (!R.active) {
      zx.beep1x = false; prevCam = -1; prevCamY = -1;
      if (ev) { tab[ev.ret] &= ~2; ev = null; drainBuf(wIdx, wBuf); drainBuf(eIdx, eBuf); }
      if (prof.lodeMode) { lrPrevHero = [null, null, null]; lrGuardVis = []; }
      if (bb) { if (bbEv) { tab[bbEv.ret] &= ~8; bbEv = null; } curBb.length = 0; prevBb.length = 0; }
    }
    if (!R.active && (p2 || dual || ne || rv || lr)) {
      if (inP2 && p2) { if (p1Cells.length) restoreP1Cells(); swapOut(); }
      if (dual) { tab[dual.R] &= ~4; dual = null; }
      p2 = null; inP2 = false; killP2 = false; trigger = 0; hero[1] = hero[2] = null;
      p1Dead = p2Dead = p1Inv = p2Inv = 0; podOwner = 1; p1Cells.length = 0;
      if (!(R.two && co && co.mode === 'nether')) ne = null;
      if (!(R.two && co && co.mode === 'raven')) { rv = null; rvMouse = [mkRvM(), mkRvM()]; }
      lr = null;
    }
    // Пока Plus сам рисует готовые кадры, построчный рендер zx.fb не нужен — экономим CPU без влияния на Z80.
    // За 1 кадр до выхода present() в fallback снова включаем zx.video, чтобы zx.fb всегда был свежим (без «телепорта» на старый кадр).
    const presLim = Math.max(6, (prof.tick / R.speed) * 3) * F();
    const skipVid = R.active && ticks.length >= 2 && zx.video && (zx.rt() - lastLoop < presLim - F());
    const kb = KB || R.keyIds;
    if (!R.two || !co || !kb) {
      if (skipVid) zx.video = false;
      try { baseFrame(); } finally { if (skipVid) zx.video = true; }
      return;
    }
    // Клавиши второго игрока игра не видит (у Exolon 0+9+8+7 вместе — выход в меню): они идут только второму герою.
    const bits = [8, 4, 2, 1, 16], hold = []; p2keys = 0; p2alt = 0;
    kb.forEach((id, i) => { if (isKey(id)) { p2keys |= bits[i]; hold.push(id); zx.setKey(id, false); } });
    const altId = ALT_ID >= 0 ? ALT_ID : (R.altKeyId !== undefined ? R.altKeyId : -1);
    if (altId >= 0 && isKey(altId)) { p2alt = 1; hold.push(altId); zx.setKey(altId, false); }
    if (skipVid) zx.video = false;
    try { baseFrame(); } finally { if (skipVid) zx.video = true; }
    for (const id of hold) zx.setKey(id, true);
  }
  R.p2 = () => p2;

  // ---------- синхронизация состояния (для сетевой сверки и восстановления) ----------
  R.hash = add => {
    const add32 = v => { v |= 0; add(v); add(v >> 8); add(v >> 16); add(v >> 24); };
    add32(Math.round(next)); add32(Math.round(lastLoop));
    add(R.active ? 1 : 0); add32(R.passN);
    add(inP2 ? 1 : 0); add(killP2 ? 1 : 0); add(trigger); add(zone0); add(savedKemp); add(p2keys);
    if (dual) { add(1); add32(dual.X); add32(dual.R); add32(dual.sp); add(dual.phase); } else add(0);
    if (p2) { add(1); for (let i = 0; i < p2.length; i++) add(p2[i]); } else add(0);
    for (let i = 0; i < bulletOwner.length; i++) add(bulletOwner[i]);
    if (bb) { add(curBb.length); add(prevBb.length); }
    if (co && co.mode === 'rtype') {
      add(p2alt); add(p1Dead); add(p2Dead); add(p1Inv); add(p2Inv); add(podOwner);
      add(p1Cells.length); for (let i = 0; i < p1Cells.length; i++) add(p1Cells[i]);
    }
    if (co && co.mode === 'nether') {
      if (ne) {
        add(1); add(ne.winner); add(ne.baseSig);
        for (const p of ne.P) {
          add32(p.cam); add32(p.flyX); add(p.flyY); add(p.flyZ); add(p.hover);
          add(p.mode.charCodeAt(0)); add(p.mode.charCodeAt(1) || 0);
          add(p.buildBase); add(p.buildCol); add(p.buildRow); add(p.buildMask);
          add(p.robotIdx + 2); add(p.rmCur); add(p.roCur); add(p.distDir); add(p.distVal);
          add(p.subKind); add(p.rsCur); add(p.rcCur); add(p.directRet.charCodeAt(1) || 0);
          add(p.prevInp); add(p.prevAlt); add(p.fireCool);
        }
      } else add(0);
    }
    if (co && co.mode === 'raven') {
      if (rv) {
        add(1); add(rv.winner); add(rv.winTimer);
        for (let s = 0; s < 2; s++) {
          const p = rv.P[s];
          add(p.camX); add(p.camY); add(p.curX); add(p.curY); add32(p.gold); add32(p.wood);
          add(p.sel.length); for (let i = 0; i < p.sel.length; i++) add(p.sel[i]);
          add(p.selBld + 2); add(p.mode.charCodeAt(0)); add(p.menuCur); add(p.placeIdx);
          add(p.prevInp); add(p.prevAlt); add(p.prevLmb | 0); add(p.prevRmb | 0);
          const rm = rvMouse[s]; add(rm.on); add32(rm.dx); add32(rm.dy); add(rm.lmb); add(rm.rmb); add(rm.lmbNow); add(rm.rmbNow);
          const f = rv.fog[s]; for (let i = 0; i < 512; i++) add(f[i]);
        }
      } else add(0);
    }
    if (co && co.mode === 'lode') {
      if (lr) {
        add(1); add(lr.init); add(lr.phase); add(lr.p1Alive); add(lr.p2Alive);
        add(lr.p1Dead); add(lr.p2Dead); add(lr.p1Inv); add(lr.p2Inv);
      } else add(0);
    }
  };
  R.saveState = () => ({
    next, lastLoop, active: R.active, passN: R.passN, speed: R.speed,
    inP2, killP2, trigger, zone0, savedKemp, p2keys, p2alt, loose,
    p1Dead, p2Dead, p1Inv, p2Inv, podOwner, p1Cells: p1Cells.slice(),
    lr: lr ? { ...lr } : null,
    ne: ne ? { winner: ne.winner, baseSig: ne.baseSig, P: ne.P.map(p => ({ ...p })) } : null,
    rv: rv ? {
      winner: rv.winner, winTimer: rv.winTimer,
      fog: [Array.from(rv.fog[0]), Array.from(rv.fog[1])],
      prevU: Array.from(rv.prevU),
      P: rv.P.map(p => ({ ...p, sel: p.sel.slice() }))
    } : null,
    rvMouse: rvMouse.map(m => ({ ...m })),
    p2: p2 ? Array.from(p2) : null,
    p1tmp: Array.from(p1tmp),
    bulletOwner: Array.from(bulletOwner),
    dual: dual ? { X: dual.X, R: dual.R, sp: dual.sp, regs: regsOf(dual.regs), phase: dual.phase, hit: !!dual.hit } : null,
    ev: ev ? { at: ev.s.at, a: ev.a, x: ev.x, y: ev.y, sp: ev.sp, ret: ev.ret, who: ev.who,
               w: peekBuf(wIdx, wBuf), e: ev.self ? peekBuf(eIdx, eBuf) : [] } : null,
    bbEv: bbEv ? { ret: bbEv.ret, sp: bbEv.sp, x: bbEv.x, y: bbEv.y, key: bbEv.key, group: bbEv.group, who: bbEv.who, watch: bbEv.watch.slice() } : null,
    curBb: bb ? curBb.map(q => ({ key: q.key, group: q.group, x: q.x, y: q.y, who: q.who, cells: q.cells.slice() })) : null,
    prevBb: bb ? prevBb.map(q => ({ key: q.key, group: q.group, x: q.x, y: q.y, who: q.who, cells: q.cells.slice() })) : null,
    hero: [null, hero[1] ? { x: hero[1].x, y: hero[1].y, w: hero[1].w.slice() } : null,
                 hero[2] ? { x: hero[2].x, y: hero[2].y, w: hero[2].w.slice() } : null]
  });
  R.loadState = s => {
    if (!s) return;
    tab.fill(0); initTabs();
    for (const sp of prof.sprites) { sp.vis.clear(); sp.last = null; }
    coopTab();
    for (let i = 0; i < wIdx.length; i++) wBuf[wIdx[i]] = 0; wIdx.length = 0;
    for (let i = 0; i < eIdx.length; i++) eBuf[eIdx[i]] = 0; eIdx.length = 0;
    ticks.length = 0; moves = []; prevEv = null; disp = 0; wall = 0; lastPresB = null; lastPresSig = ''; visInit = false; R.subScroll = null;
    next = s.next || 0; lastLoop = s.lastLoop !== undefined ? s.lastLoop : -1e12;
    R.active = !!s.active; R.passN = s.passN | 0;
    if (s.speed > 0) R.speed = s.speed;
    inP2 = !!s.inP2; killP2 = !!s.killP2; trigger = s.trigger | 0; zone0 = s.zone0 | 0;
    savedKemp = s.savedKemp | 0; p2keys = s.p2keys | 0; p2alt = s.p2alt | 0; loose = s.loose | 0;
    p1Dead = s.p1Dead | 0; p2Dead = s.p2Dead | 0; p1Inv = s.p1Inv | 0; p2Inv = s.p2Inv | 0;
    podOwner = s.podOwner || 1; p1Cells = s.p1Cells ? s.p1Cells.slice() : [];
    ne = s.ne ? { winner: s.ne.winner | 0, baseSig: s.ne.baseSig | 0, P: s.ne.P.map(p => ({ ...p })) } : null;
    rv = s.rv ? {
      winner: s.rv.winner | 0, winTimer: s.rv.winTimer | 0,
      fog: [Uint8Array.from(s.rv.fog[0]), Uint8Array.from(s.rv.fog[1])],
      prevU: Uint8Array.from(s.rv.prevU),
      P: s.rv.P.map(p => ({ ...p, sel: p.sel.slice() }))
    } : null;
    rvMouse = s.rvMouse ? s.rvMouse.map(m => ({ ...m })) : [mkRvM(), mkRvM()];
    lr = s.lr ? { ...s.lr } : null;
    lrPrevHero = [null, null, null]; lrGuardVis = []; lrDieSfx = null;
    p2 = s.p2 ? Uint8Array.from(s.p2) : null;
    if (s.p1tmp) p1tmp.set(s.p1tmp);
    bulletOwner.fill(1); if (s.bulletOwner) bulletOwner.set(s.bulletOwner.slice(0, bulletOwner.length));
    dual = s.dual ? { X: s.dual.X, R: s.dual.R, sp: s.dual.sp, regs: regsOf(s.dual.regs), phase: s.dual.phase, hit: !!s.dual.hit } : null;
    if (dual) tab[dual.R] |= 4;
    if (s.ev && SPR[s.ev.at]) {
      const sp = SPR[s.ev.at];
      evSeq++; if (evSeq >= 0x7FFFFFFF) { wMark.fill(0); eMark.fill(0); evSeq = 1; }
      ev = { s: sp, self: sp.kind === 'self', d0: sp.draw ? sp.draw[0] : 0, d1: sp.draw ? sp.draw[1] : 0,
             a: s.ev.a, x: s.ev.x, y: s.ev.y, sp: s.ev.sp, ret: s.ev.ret, who: s.ev.who | 0 };
      tab[ev.ret] |= 2;
      for (let i = 0; i < s.ev.w.length; i += 2) { const o = s.ev.w[i] - 0x4000; wMark[o] = evSeq; wIdx.push(o); wBuf[o] = s.ev.w[i + 1]; }
      for (let i = 0; i < s.ev.e.length; i += 2) { const o = s.ev.e[i] - 0x4000; eMark[o] = evSeq; eIdx.push(o); eBuf[o] = s.ev.e[i + 1]; }
    } else ev = null;
    bbEv = s.bbEv ? { ret: s.bbEv.ret, sp: s.bbEv.sp, x: s.bbEv.x, y: s.bbEv.y, key: s.bbEv.key, group: s.bbEv.group, who: s.bbEv.who, watch: s.bbEv.watch.slice() } : null;
    if (bbEv) tab[bbEv.ret] |= 8;
    curBb = s.curBb ? s.curBb.map(q => ({ key: q.key, group: q.group, x: q.x, y: q.y, who: q.who, cells: q.cells.slice() })) : [];
    prevBb = s.prevBb ? s.prevBb.map(q => ({ key: q.key, group: q.group, x: q.x, y: q.y, who: q.who, cells: q.cells.slice() })) : [];
    hero[1] = s.hero && s.hero[1] ? { x: s.hero[1].x, y: s.hero[1].y, w: s.hero[1].w.slice() } : null;
    hero[2] = s.hero && s.hero[2] ? { x: s.hero[2].x, y: s.hero[2].y, w: s.hero[2].w.slice() } : null;
  };

  R.attach = () => {
    if (R.on) return; R.on = true;
    cpu.hookTab = tab; cpu.onHook = onHook; zx.setWrHook((bb || iso || prof.lodeMode) ? null : onWr); zx.frame = frame;
    if (prof.lodeMode) { zx.muteAy = !!R.noMusic; zx.sfxMix = lrMixDieSfx; }
  };
  R.detach = () => {
    if (!R.on) return; R.on = false;
    zx.beep1x = false;
    if (prof.lodeMode) { zx.muteAy = false; if (zx.sfxMix === lrMixDieSfx) zx.sfxMix = null; lrDieSfx = null; }
    cpu.hookTab = null; cpu.onHook = null; zx.setWrHook(null); zx.frame = baseFrame; zx.setCpu(1);
    R.reset();
  };
  R.reset = () => {
    for (let i = 0; i < wIdx.length; i++) wBuf[wIdx[i]] = 0; wIdx.length = 0;
    for (let i = 0; i < eIdx.length; i++) eBuf[eIdx[i]] = 0; eIdx.length = 0;
    ticks.length = 0; moves = []; ev = null; prevEv = null; loose = 0; next = 0; lastLoop = -1e12; tab.fill(0);
    initTabs(); for (const s of prof.sprites) { s.vis.clear(); s.last = null; }
    coopTab(); p2 = null; dual = null; inP2 = false; killP2 = false; trigger = 0; hero[1] = hero[2] = null;
    p1Dead = p2Dead = p1Inv = p2Inv = p2alt = 0; podOwner = 1; p1Cells.length = 0; ne = null; rv = null; lr = null; lrDieSfx = null; lrPrevHero = [null, null, null]; lrGuardVis = []; rvMouse = [mkRvM(), mkRvM()];
    bbEv = null; curBb.length = 0; prevBb.length = 0; zx.beep1x = false; prevCam = -1; prevCamY = -1;
    visInit = false; R.subScroll = null;
    bulletOwner.fill(1);
    disp = 0; wall = 0; lastPresB = null; lastPresSig = '';
  };

  // ---------- показ ----------
  const out = new Uint32Array(320 * 240), bm = new Uint8Array(6144);
  function xorByte(o, v) { if (v) bm[o] ^= v; }
  function orImg(w, dx, dy) {
    for (let i = 0; i < w.length; i += 2) {
      const o = w[i] - 0x4000, v = w[i + 1];
      const y = (((o >> 8) & 7) | ((o >> 2) & 0x38) | ((o >> 5) & 0xC0)) + dy;
      if (y < 0 || y > 191) continue;
      const row = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2), sx = (o & 31) * 8 + dx, c = sx >> 3, sh = sx & 7;
      if (c >= 0 && c < 32) bm[row + c] |= v >> sh;
      if (sh && c + 1 >= 0 && c + 1 < 32) bm[row + c + 1] |= (v << (8 - sh)) & 255;
    }
  }
  function place(w, dx, dy) {
    for (let i = 0; i < w.length; i += 2) {
      const o = w[i] - 0x4000, v = w[i + 1];
      if (!dx && !dy) { bm[o] ^= v; continue; }
      const y = ((o >> 8) & 7) | ((o >> 2) & 0x38) | ((o >> 5) & 0xC0), ny = y + dy;
      if (ny < 0 || ny > 191) continue;
      const row = ((ny & 0xC0) << 5) | ((ny & 7) << 8) | ((ny & 0x38) << 2);
      const sx = (o & 31) * 8 + dx, c = sx >> 3, sh = sx & 7;
      if (c >= 0 && c < 32) xorByte(row + c, v >> sh);
      if (sh && c + 1 >= 0 && c + 1 < 32) xorByte(row + c + 1, (v << (8 - sh)) & 255);
    }
  }
  // Компактный 3×5/4×5 пиксельный шрифт для неблокирующей HUD-панели Nether Earth PvP (без размытия).
  const PXF = {
    ' ': [0,0,0,0,0], '.': [0,0,0,0,4], ':': [0,4,0,4,0], '-': [0,0,14,0,0], '/': [1,2,4,8,0], '!': [4,4,4,0,4],
    '[': [6,4,4,4,6], ']': [6,2,2,2,6], '>': [8,4,2,4,8], '·': [0,0,4,0,0],
    '0': [6,9,9,9,6], '1': [2,6,2,2,7], '2': [6,9,2,4,15], '3': [14,1,6,1,14], '4': [9,9,15,1,1],
    '5': [15,8,14,1,14], '6': [6,8,14,9,6], '7': [15,1,2,4,4], '8': [6,9,6,9,6], '9': [6,9,7,1,6],
    'А': [6,9,15,9,9], 'Б': [15,8,14,9,14], 'В': [14,9,14,9,14], 'Г': [15,8,8,8,8], 'Д': [7,10,10,15,9],
    'Е': [15,8,14,8,15], 'Ж': [9,15,6,15,9], 'З': [14,1,6,1,14], 'И': [9,11,13,9,9], 'Й': [11,11,13,9,9],
    'К': [9,10,12,10,9], 'Л': [7,9,9,9,9], 'М': [9,15,15,9,9], 'Н': [9,9,15,9,9], 'О': [6,9,9,9,6],
    'П': [15,9,9,9,9], 'Р': [14,9,14,8,8], 'С': [7,8,8,8,7], 'Т': [15,4,4,4,4], 'У': [9,9,7,1,6],
    'Ф': [4,14,14,14,4], 'Х': [9,9,6,9,9], 'Ц': [9,9,9,15,1], 'Ч': [9,9,7,1,1], 'Ш': [9,9,15,15,15],
    'Щ': [9,9,15,15,1], 'Ы': [9,9,13,11,13], 'Ь': [8,8,14,9,14], 'Э': [14,1,7,1,14], 'Ю': [11,13,15,13,11], 'Я': [7,9,7,5,9],
    'X': [9,9,6,9,9], 'T': [15,4,4,4,4], 'A': [6,9,15,9,9], 'B': [14,9,14,9,14], 'P': [14,9,14,8,8], 'V': [9,9,9,6,6]
  };
  function drawRect(x, y, w, h, col) {
    for (let j = 0; j < h; j++) {
      const py = y + j; if (py < 0 || py >= 192) continue;
      let o = (py + 24) * 320 + 32 + x;
      for (let i = 0; i < w; i++) if (x + i >= 0 && x + i < 256) out[o + i] = col;
    }
  }
  function drawPxText(x, y, txt, col) {
    let cx = x;
    for (let i = 0; i < txt.length; i++) {
      const g = PXF[txt[i]] || PXF[' '];
      for (let r = 0; r < 5; r++) {
        const py = y + r; if (py < 0 || py >= 192) continue;
        const row = g[r], base = (py + 24) * 320 + 32 + cx;
        for (let k = 0; k < 4; k++) if ((row >> (3 - k)) & 1) { if (cx + k >= 0 && cx + k < 256) out[base + k] = col; }
      }
      cx += 5;
    }
  }
  function drawNetherHud(h, P) {
    // Верхняя строка фракции и подсказка (только на экране поля боя; в «ЦЕХ РОБОТОВ» экран полностью оригинальный!)
    if (h.inMap) {
      drawRect(8, 0, 160, 7, P[0]);
      const sideTag = h.slot === 0 ? 'ЛЮДИ' : 'ИНОПЛ';
      const label = h.msg
        ? (sideTag + ': ' + h.msg)
        : (h.mode === 'fly'
          ? (sideTag + ' · ОГОНЬ:ПОЛЕТ · СЕСТЬ')
          : h.mode === 'direct'
            ? (sideTag + ' · ОГН:МЕНЮ ПРБ:ВЫСТР')
            : (sideTag + ' · ОГОНЬ:ВЫБОР ПРБ:НАЗАД'));
      drawPxText(10, 1, label, P[h.msg ? 10 : (h.slot === 0 ? 13 : 14)]);
    }
    if (h.winner) {
      drawRect(22, 68, 132, 34, P[0]);
      drawRect(22, 68, 132, 2, P[14]); drawRect(22, 100, 132, 2, P[14]);
      drawPxText(34, 77, h.winner === 1 ? 'ПОБЕДА ЛЮДЕЙ!' : 'ПОБЕДА ИНОПЛ.!', P[h.winner === 1 ? 13 : 14]);
      drawPxText(36, 89, 'ВСЕ БАЗЫ ВЗЯТЫ', P[15]);
    }
  }
  R.ne = () => ne;
  R.rv = () => rv;
  function drawFrameRect(x, y, w, h, col, clipX = 192, clipY = 192) {
    const put = (px, py) => { if (px >= 0 && px < clipX && py >= 0 && py < clipY) out[(py + 24) * 320 + 32 + px] = col; };
    for (let i = 0; i < w; i++) { put(x + i, y); put(x + i, y + h - 1); }
    for (let j = 0; j < h; j++) { put(x, y + j); put(x + w - 1, y + j); }
  }
  function drawRavenHud(h, P) {
    // Цвета фракций (ABGR): Люди — ярко-красный, Кунги — ярко-синий (для подкраски «через точку», миникарты и панели).
    const COL_RED = 0xFF2828FF, COL_BLUE = 0xFFFF6828;
    const fc = h.slot === 0 ? 0xFF4848FF : 0xFFFF9040;
    // 0. Подкраска всех видимых персонажей и зданий «через точку» по чёрным пикселям спрайтов (P[0]).
    if (h.tints) {
      const blk = P[0];
      for (let i = 0; i < h.tints.length; i++) {
        const t = h.tints[i], tc = t.side === 0 ? COL_RED : COL_BLUE;
        const x0 = Math.max(0, t.x), x1 = Math.min(192, t.x + t.w);
        const y0 = Math.max(0, t.y), y1 = Math.min(192, t.y + t.h);
        for (let py = y0; py < y1; py++) {
          const row = (py + 24) * 320 + 32;
          for (let px = x0; px < x1; px++) {
            if (((px + (py >> 1)) & 1) === 0 && out[row + px] === blk) out[row + px] = tc;
          }
        }
      }
    }
    // 1. Выделение юнитов и полоски здоровья на карте (x=0..191, y=0..191)
    for (const r of h.selRects) {
      drawFrameRect(r.x, r.y, r.w, r.h, fc);
      const bw = Math.max(1, Math.min(14, Math.round((r.hp / r.maxHp) * 14)));
      const hc = r.hp * 3 > r.maxHp * 2 ? P[12] : r.hp * 3 > r.maxHp ? P[14] : P[10];
      if (r.y >= 3) {
        drawRect(r.x + 1, r.y - 3, 14, 2, P[0]);
        drawRect(r.x + 1, r.y - 3, bw, 2, hc);
      }
    }
    if (h.selBldInfo) {
      const b = h.selBldInfo;
      drawFrameRect(b.x, b.y, b.w, b.h, fc);
    }
    if (h.mode === 'place') {
      const sp = RV_BLDS[h.placeIdx], sz = sp.sz * 16;
      const px = h.placeTx - 16, py = h.placeTy - 16;
      drawFrameRect(px, py, sz, sz, P[h.placeOk ? 12 : 10]);
      drawFrameRect(px + 1, py + 1, sz - 2, sz - 2, P[h.placeOk ? 12 : 10]);
    }
    // 2. Правая панель PvP (x=192..255, y=0..191)
    drawRect(192, 0, 64, 192, P[0]);
    drawRect(192, 0, 1, 192, fc);
    drawPxText(195, 2, h.slot === 0 ? 'ЛЮДИ' : 'КУНГИ', fc);
    drawPxText(227, 2, String(h.units).padStart(2, ' ') + '/' + String(h.cap).padStart(2, ' '), P[h.units >= h.cap ? 10 : 15]);
    drawPxText(195, 10, 'З:' + String(h.gold).padStart(4, ' '), P[14]);
    drawPxText(195, 18, 'Л:' + String(h.wood).padStart(4, ' '), P[12]);
    // 3. Живая 64×64 миникарта с туманом войны (x=192..255, y=26..89): Люди=красный, Кунги=синий
    const MP = [P[0], P[7], P[4], P[5], P[14], COL_RED, COL_BLUE];
    for (let my = 0; my < 64; my++) {
      const dst = (my + 26 + 24) * 320 + 32 + 192, row = my << 6;
      for (let mx = 0; mx < 64; mx++) out[dst + mx] = MP[h.mini[row | mx]];
    }
    // Белая рамка камеры 12×12 на миникарте
    for (let i = 0; i < 12; i++) {
      const rx = 192 + h.camX + i, ry0 = 26 + h.camY, ry1 = 26 + h.camY + 11;
      if (rx < 256) { out[(ry0 + 24) * 320 + 32 + rx] = P[15]; out[(ry1 + 24) * 320 + 32 + rx] = P[15]; }
      const cx0 = 192 + h.camX, cx1 = 192 + h.camX + 11, ry = 26 + h.camY + i;
      if (ry < 90) { out[(ry + 24) * 320 + 32 + cx0] = P[15]; out[(ry + 24) * 320 + 32 + cx1] = P[15]; }
    }
    drawRect(192, 90, 64, 1, fc);
    // 4. Нижняя командная панель (y=93..190)
    if (h.mode === 'menu' && h.menuItems) {
      drawPxText(195, 93, 'КОМАНДЫ:', P[14]);
      for (let i = 0; i < h.menuItems.length; i++) {
        const y = 103 + i * 11, sel = h.menuCur === i;
        if (sel) drawRect(193, y - 1, 62, 8, P[1]);
        drawPxText(194, y, (sel ? '>' : ' ') + h.menuItems[i].label, P[sel ? 14 : 15]);
      }
      drawPxText(194, 178, 'ЛКМ/ОГН', P[7]);
    } else if (h.mode === 'bld' && h.selBldInfo) {
      const bi = h.selBldInfo;
      drawPxText(195, 93, h.selTitle, fc);
      drawPxText(195, 101, 'ЗД:' + bi.hp + '/' + bi.maxHp, P[12]);
      if (bi.st4 < 0x80) drawPxText(195, 109, 'НАЙМ:' + bi.tim, P[14]);
      else if (bi.st4 < 0xFF) drawPxText(195, 109, 'СТРОЙКА', P[14]);
      for (let i = 0; i < bi.items.length; i++) {
        const it = bi.items[i], y = 119 + i * 11, sel = h.menuCur === i;
        if (sel) drawRect(193, y - 1, 62, 8, P[1]);
        const lbl = it.kind === 'train' ? it.spec.name : it.label;
        const ok = it.kind !== 'train' || (h.gold >= it.spec.g && h.wood >= it.spec.w && h.units < h.cap && bi.st4 === 0xFF);
        drawPxText(194, y, (sel ? '>' : ' ') + lbl, P[sel ? 14 : (ok ? 15 : 10)]);
      }
      if (bi.items[h.menuCur] && bi.items[h.menuCur].kind === 'train') {
        const sp = bi.items[h.menuCur].spec;
        drawPxText(194, 178, sp.g + 'З ' + sp.w + 'Л', P[14]);
      }
    } else if (h.mode === 'place') {
      const sp = RV_BLDS[h.placeIdx];
      drawPxText(195, 95, 'СТРОИТЬ:', P[14]);
      drawPxText(195, 105, sp.name, fc);
      drawPxText(195, 115, sp.g + 'З ' + sp.w + 'Л', P[14]);
      drawPxText(195, 130, h.placeOk ? 'МЕСТО ОК' : 'ЗАНЯТО!', P[h.placeOk ? 12 : 10]);
      drawPxText(195, 150, 'ЛКМ-СТРОЙ', P[15]);
      drawPxText(195, 160, 'ПКМ-ОТМ.', P[7]);
    } else {
      if (h.selTitle) {
        drawPxText(195, 95, h.selTitle, fc);
        if (h.selMaxHp) drawPxText(195, 105, 'ЗД:' + h.selHp + '/' + h.selMaxHp, P[12]);
      } else {
        drawPxText(195, 95, 'НЕТ ВЫБ.', P[7]);
      }
      drawRect(195, 122, 58, 12, P[1]);
      drawFrameRect(195, 122, 58, 12, fc, 256, 192);
      drawPxText(205, 125, 'МЕНЮ', P[14]);
      drawPxText(195, 140, 'ЛКМ-ВЫБОР', P[15]);
      drawPxText(195, 149, 'ПКМ-ПРИК.', P[15]);
      if (h.msg) drawPxText(195, 164, h.msg, P[14]);
    }
    if (h.winner) {
      drawRect(18, 72, 156, 36, P[0]);
      drawRect(18, 72, 156, 2, P[14]); drawRect(18, 106, 156, 2, P[14]);
      drawPxText(34, 82, h.winner === 1 ? 'ПОБЕДА ЛЮДЕЙ!' : 'ПОБЕДА КУНГОВ!', h.winner === 1 ? 0xFF4848FF : 0xFFFF9040);
      drawPxText(32, 94, 'БАЗА ВРАГА ПАЛА', P[15]);
    }
    // 5. Курсор фракции поверх карты и панели (0..255, 0..191)
    const cx = h.curX, cy = h.curY, cc = P[h.curCol];
    const putC = (px, py, col) => { if (px >= 0 && px < 256 && py >= 0 && py < 192) out[(py + 24) * 320 + 32 + px] = col; };
    for (let d = 0; d < 8; d++) {
      for (let k = 0; k <= d; k++) {
        if (k === 0 || k === d || d === 7) putC(cx + k, cy + d, P[0]);
        else putC(cx + k, cy + d, cc);
      }
    }
    putC(cx + 1, cy + 1, cc); putC(cx + 1, cy + 2, cc); putC(cx + 2, cy + 2, cc);
  }
  function eraseBbCells(cells) {
    for (let i = 0; i < cells.length; i += 11) {
      const y0 = cells[i] << 3, c = cells[i + 1];
      const base = ((y0 & 0xC0) << 5) | ((y0 & 0x38) << 2) | c;
      bm[base] = bm[base + 0x100] = bm[base + 0x200] = bm[base + 0x300] = 0;
      bm[base + 0x400] = bm[base + 0x500] = bm[base + 0x600] = bm[base + 0x700] = 0;
    }
  }
  function blitBbCells(cells, dx, dy, tint, P, flash, blink) {
    const xMin = bb.colMin << 3, xMax = (bb.colMax + 1) << 3, yMax = bb.rows << 3;
    const isArr = Array.isArray(tint);
    for (let i = 0; i < cells.length; i += 11) {
      const y0 = (cells[i] << 3) + dy, x0 = (cells[i + 1] << 3) + dx, at = cells[i + 2];
      let ink;
      if (isArr) ink = (at & 7) === 5 ? tint[1] : tint[0];
      else if (tint) ink = tint;
      else {
        ink = (at & 7) | ((at & 0x40) >> 3);
        if ((at & 0x80) && flash) ink = ((at >> 3) & 7) | ((at & 0x40) >> 3);
      }
      if (blink) ink = ink & 7;
      const ci = P[ink];
      for (let py = 0; py < 8; py++) {
        const y = y0 + py;
        if (y < 0 || y >= yMax) continue;
        const bits = cells[i + 3 + py];
        if (!bits) continue;
        const base = (y + 24) * 320 + 32;
        for (let k = 0; k < 8; k++) {
          if ((bits >> (7 - k)) & 1) {
            const x = x0 + k;
            if (x >= xMin && x < xMax) out[base + x] = ci;
          }
        }
      }
    }
  }
  // Кадр между двумя проходами: экран конца прохода b, где каждый сдвинувшийся объект отодвинут назад на (1-f) пути.
  R.compose = (b, f, smooth) => {
    bm.set(b.scr.subarray(0, 6144));
    if (b.lrEnts) {
      for (let i = 0; i < b.lrEnts.length; i++) {
        const e = b.lrEnts[i];
        lrXorSpriteBm(e.x, e.y, e.bytes);
      }
    } else if (bb) {
      if (f < 1) for (const m of b.moves) {
        const dx = Math.round((m.x0 - m.x1) * (1 - f)), dy = Math.round((m.y0 - m.y1) * (1 - f));
        if (dx || dy) eraseBbCells(m.cells);
      }
    } else if (f < 1) {
      for (const m of b.moves) {
        const dx = Math.round((m.x0 - m.x1) * (1 - f)), dy = Math.round((m.y0 - m.y1) * (1 - f));
        if (!dx && !dy) continue;
        place(m.w, 0, 0); place(m.w, dx, dy);
      }
    }
    // Вдвоём: где герои перекрылись, XOR игры выедает пиксели — возвращаем их; второй потом закрашивается своим цветом.
    let h2 = null;
    if (b.hero) {
      for (const who of [1, 2]) {
        const h = b.hero[who]; if (!h) continue;
        const m = f < 1 ? b.moves.find(q => q.who === who) : null;
        const dx = m ? Math.round((m.x0 - m.x1) * (1 - f)) : 0, dy = m ? Math.round((m.y0 - m.y1) * (1 - f)) : 0;
        orImg(h.w, dx, dy);
        if (who === 2) h2 = { w: h.w, dx, dy };
      }
    }
    const P = zx.PAL, flash = (zx.frameNo >> 4) & 1, bc = P[b.border];
    out.fill(bc, 0, 320 * 24); out.fill(bc, 320 * 216);
    for (let y = 0; y < 192; y++) {
      let o = (y + 24) * 320; out.fill(bc, o, o + 32); out.fill(bc, o + 288, o + 320); o += 32;
      let pa = ((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2);
      const aa = 0x1800 + ((y >> 3) << 5);
      for (let c = 0; c < 32; c++) {
        const bits = bm[pa++], at = b.scr[aa + c];
        let ink = (at & 7) | ((at & 0x40) >> 3), pap = ((at >> 3) & 7) | ((at & 0x40) >> 3);
        if ((at & 0x80) && flash) { const t = ink; ink = pap; pap = t; }
        const ci = P[ink], cp = P[pap];
        for (let k = 7; k >= 0; k--) out[o++] = (bits >> k) & 1 ? ci : cp;
      }
    }
    if (iso && iso.smoothCam && b.inMap && b.bgScr && smooth) {
      // Плавная многокадровая интерполяция изометрии Nether Earth:
      // 1) Слой фона (bgScr без летающей платформы) мягко скользит к сглаженной камере visCam (края бесшовно добираются из истории ticks).
      // 2) Летающая платформа и её тень рисуются отдельно в своей точной интерполированной точке — без рывков 8×4 px назад!
      const vc = smooth.visCam, vfx = smooth.visFlyX, vfy = smooth.visFlyY, vfz = smooth.visFlyZ;
      const subX = smooth.subX || 0, subY = smooth.subY || 0;
      const moving = Math.abs(vc - b.cam) > 0.005 || Math.abs(vfx - b.flyX) > 0.005 || Math.abs(vfy - b.flyY) > 0.005 || Math.abs(vfz - b.flyZ) > 0.005;
      if (moving) {
        const x0 = iso.x0, y0 = iso.y0, x1 = x0 + iso.w, y1 = y0 + iso.h;
        // Собираем слои bgScr: сначала самый свежий (b), затем соседние из ticks с другими cam (для бесшовных краёв)
        const layers = [{ bg: b.bgScr, ox: Math.round((vc - b.cam) * iso.dxPerStep), oy: Math.round((vc - b.cam) * iso.dyPerStep) }];
        const usedCam = new Set([b.cam]);
        for (let ti = ticks.length - 1; ti >= 0; ti--) {
          const t = ticks[ti];
          if (!t.inMap || !t.bgScr || usedCam.has(t.cam)) continue;
          if (Math.abs(t.cam - vc) > 3.5) continue;
          usedCam.add(t.cam);
          layers.push({ bg: t.bgScr, ox: Math.round((vc - t.cam) * iso.dxPerStep), oy: Math.round((vc - t.cam) * iso.dyPerStep) });
        }
        const L0 = layers[0], ln = layers.length;
        for (let y = y0; y < y1; y++) {
          let dst = (y + 24) * 320 + 32 + x0;
          const ly0 = y - L0.oy, inY0 = ly0 >= y0 && ly0 < y1;
          const r0 = inY0 ? (((ly0 & 0xC0) << 5) | ((ly0 & 7) << 8) | ((ly0 & 0x38) << 2)) : 0;
          const a0 = inY0 ? (0x1800 + ((ly0 >> 3) << 5)) : 0;
          for (let x = x0; x < x1; x++) {
            let src = null, sxp = 0, sRow = 0, sAt = 0;
            const lx0 = x - L0.ox;
            if (inY0 && lx0 >= x0 && lx0 < x1) { src = L0.bg; sxp = lx0; sRow = r0; sAt = a0; }
            else {
              for (let k = 1; k < ln; k++) {
                const L = layers[k], lx = x - L.ox, ly = y - L.oy;
                if (lx >= x0 && lx < x1 && ly >= y0 && ly < y1) {
                  src = L.bg; sxp = lx;
                  sRow = ((ly & 0xC0) << 5) | ((ly & 7) << 8) | ((ly & 0x38) << 2);
                  sAt = 0x1800 + ((ly >> 3) << 5);
                  break;
                }
              }
            }
            if (src) {
              const col = sxp >> 3, bit = (src[sRow + col] >> (7 - (sxp & 7))) & 1;
              const at = src[sAt + col];
              let ink = (at & 7) | ((at & 0x40) >> 3), pap = ((at >> 3) & 7) | ((at & 0x40) >> 3);
              if ((at & 0x80) && flash) { const t = ink; ink = pap; pap = t; }
              out[dst] = P[bit ? ink : pap];
            }
            dst++;
          }
        }
        // Рисуем тень и непрозрачную летающую платформу в их точных интерполированных координатах
        if (neShadTmpl && neShipTmpl) {
          const dRelX = (vfx - vc) - 16, dY = vfy - 8;
          const shDx = Math.round(dRelX * 8 + dY * 4 - subX);
          const shDy = Math.round(-dRelX * 4 + dY * 8 - subY);
          const spDy = Math.round(-dRelX * 4 + dY * 8 - vfz - subY);
          const cBlk = P[0], cYel = P[14];
          for (let i = 0; i < neShadTmpl.length; i += 3) {
            if (!neShadTmpl[i + 2]) continue;
            const px = neShadTmpl[i] + shDx, py = neShadTmpl[i + 1] + shDy;
            if (px >= x0 && px < x1 && py >= y0 && py < y1) out[(py + 24) * 320 + 32 + px] = cBlk;
          }
          for (let i = 0; i < neShipTmpl.length; i += 3) {
            const px = neShipTmpl[i] + shDx, py = neShipTmpl[i + 1] + spDy;
            if (px >= x0 && px < x1 && py >= y0 && py < y1) out[(py + 24) * 320 + 32 + px] = neShipTmpl[i + 2] ? cBlk : cYel;
          }
        }
      }
    } else if (iso && f < 1 && (b.camDelta || b.camDeltaY) && b.prevScr) {
      // Бесшовный попиксельный сдвиг окна (1D изометрия или 2D тайловый скролл) между prevScr и scr.
      const sx = b.camDelta * iso.dxPerStep;
      const sy = (iso.camYAddr !== undefined ? b.camDeltaY : b.camDelta) * iso.dyPerStep;
      const oxB = Math.round(-sx * (1 - f)), oyB = Math.round(-sy * (1 - f));
      const oxA = oxB + sx, oyA = oyB + sy;
      if (oxB || oyB) {
        const x0 = iso.x0, y0 = iso.y0, x1 = x0 + iso.w, y1 = y0 + iso.h;
        for (let y = y0; y < y1; y++) {
          let dst = (y + 24) * 320 + 32 + x0;
          const by = y - oyB, ay = y - oyA;
          const bInY = by >= y0 && by < y1, aInY = ay >= y0 && ay < y1;
          const bRow = bInY ? (((by & 0xC0) << 5) | ((by & 7) << 8) | ((by & 0x38) << 2)) : 0;
          const bAtRow = bInY ? (0x1800 + ((by >> 3) << 5)) : 0;
          const aRow = aInY ? (((ay & 0xC0) << 5) | ((ay & 7) << 8) | ((ay & 0x38) << 2)) : 0;
          const aAtRow = aInY ? (0x1800 + ((ay >> 3) << 5)) : 0;
          for (let x = x0; x < x1; x++) {
            let src = null, sxp = 0, sRow = 0, sAt = 0;
            const bx = x - oxB;
            if (bInY && bx >= x0 && bx < x1) { src = b.scr; sxp = bx; sRow = bRow; sAt = bAtRow; }
            else {
              const ax = x - oxA;
              if (aInY && ax >= x0 && ax < x1) { src = b.prevScr; sxp = ax; sRow = aRow; sAt = aAtRow; }
            }
            if (src) {
              const col = sxp >> 3, bit = (src[sRow + col] >> (7 - (sxp & 7))) & 1;
              const at = src[sAt + col];
              let ink = (at & 7) | ((at & 0x40) >> 3), pap = ((at >> 3) & 7) | ((at & 0x40) >> 3);
              if ((at & 0x80) && flash) { const t = ink; ink = pap; pap = t; }
              out[dst] = P[bit ? ink : pap];
            }
            dst++;
          }
        }
      }
    }
    if (bb) {
      for (const m of b.moves) {
        const dx = f < 1 ? Math.round((m.x0 - m.x1) * (1 - f)) : 0;
        const dy = f < 1 ? Math.round((m.y0 - m.y1) * (1 - f)) : 0;
        if (dx || dy || m.tint || m.blink || (R.two && m.who > 0)) blitBbCells(m.cells, dx, dy, m.tint, P, flash, m.blink);
      }
      if (b.overlays) for (const ov of b.overlays) blitBbCells(ov.cells, 0, 0, ov.tint, P, flash, ov.blink);
    }
    if (b.lrEnts) {
      for (let i = 0; i < b.lrEnts.length; i++) {
        const e = b.lrEnts[i];
        const px = f < 1 ? Math.round(e.x0 + (e.x1 - e.x0) * f) : Math.round(e.x1);
        const py = f < 1 ? Math.round(e.y0 + (e.y1 - e.y0) * f) : Math.round(e.y1);
        const ci = P[e.blink ? (e.col & 7) : e.col];
        lrBlitOut(px, py, e.bytes, ci);
      }
    }
    if (b.viewHud) drawNetherHud(b.viewHud, P);
    if (b.rvHud) drawRavenHud(b.rvHud, P);
    if (h2) {                                           // второй — своим цветом поверх атрибутов
      const c2 = P[co.tint];
      for (let i = 0; i < h2.w.length; i += 2) {
        const o = h2.w[i] - 0x4000, v = h2.w[i + 1];
        const y = (((o >> 8) & 7) | ((o >> 2) & 0x38) | ((o >> 5) & 0xC0)) + h2.dy;
        if (y < 0 || y > 191) continue;
        const x0 = (o & 31) * 8 + h2.dx, base = (y + 24) * 320 + 32;
        for (let k = 0; k < 8; k++) if ((v >> (7 - k)) & 1) { const x = x0 + k; if (x >= 0 && x < 256) out[base + x] = c2; }
      }
    }
    return out;
  };
  // Показ идёт на один проход позади: так между двумя готовыми экранами всегда есть что показать.
  let disp = 0, wall = 0, lastPresB = null, lastPresSig = '';
  R.present = now => {
    const n = ticks.length;
    if (!R.on || n < 2) { lastPresB = null; visInit = false; R.subScroll = null; return null; }
    const T = prof.tick * F() / R.speed, last = ticks[n - 1], rt = zx.rt();
    if (rt - last.T > Math.max(6, T / F() * 3) * F()) { disp = 0; lastPresB = null; visInit = false; R.subScroll = null; return null; }   // не в игре (меню, заставка) — обычная картинка
    const want = rt - T - 1.5 * F();
    const dt = wall ? Math.min(100, Math.max(0, now - wall)) : 0; wall = now;
    if (!disp || Math.abs(want - disp) > T * 2.5) disp = want;
    else {
      // Подстройка к want не зависит от частоты монитора (60/144/240 Гц) и мягко сглаживает сетевой джиттер.
      const k = 1 - Math.exp(-dt / 180);
      disp += dt * zx.clock / 1000;
      disp += (want - disp) * k;
    }
    let i = n - 1; while (i > 0 && ticks[i - 1].T > disp) i--;
    const b = ticks[Math.max(1, i)], a = ticks[Math.max(1, i) - 1];
    const f = Math.max(0, Math.min(1, (disp - a.T) / Math.max(1, b.T - a.T)));
    // Если целочисленные смещения всех спрайтов те же, что на предыдущем rAF — пропускаем повторную отрисовку холста.
    const fl = (zx.frameNo >> 4) & 1;
    let sig = String(fl);
    let smooth = null;
    if (iso && iso.smoothCam) {
      if (b.inMap && b.bgScr) {
        const rawCam = a.inMap ? (a.cam + (b.cam - a.cam) * f) : b.cam;
        const rawFlyX = a.inMap ? (a.flyX + (b.flyX - a.flyX) * f) : b.flyX;
        const rawFlyY = a.inMap ? (a.flyY + (b.flyY - a.flyY) * f) : b.flyY;
        const rawFlyZ = a.inMap ? (a.flyZ + (b.flyZ - a.flyZ) * f) : b.flyZ;
        if (!visInit || !a.inMap || Math.abs(rawCam - visCam) > 3.5 || Math.abs(rawFlyX - visFlyX) > 4) {
          visCam = rawCam; visFlyX = rawFlyX; visFlyY = rawFlyY; visFlyZ = rawFlyZ; visInit = true;
        } else if (dt > 0) {
          // Мягкое демпфирование камеры (~110 мс ≈ 1.3 такта задержки) убирает рывки старта/остановки,
          // а платформа следует за вводом быстрее (~45 мс), оставаясь привязанной к рельефу.
          const kc = 1 - Math.exp(-dt / 110);
          const ks = 1 - Math.exp(-dt / 45);
          visCam += (rawCam - visCam) * kc;
          visFlyX += (rawFlyX - visFlyX) * ks;
          visFlyY += (rawFlyY - visFlyY) * ks;
          visFlyZ += (rawFlyZ - visFlyZ) * ks;
        }
        // Ограничиваем visCam диапазоном имеющихся в ticks кадров, чтобы края поля всегда были заполнены
        let minC = b.cam, maxC = b.cam;
        for (let k = 0; k < ticks.length; k++) {
          const tk = ticks[k];
          if (tk.inMap && tk.bgScr && Math.abs(tk.cam - b.cam) <= 3) {
            if (tk.cam < minC) minC = tk.cam;
            if (tk.cam > maxC) maxC = tk.cam;
          }
        }
        if (visCam < minC) visCam = minC;
        if (visCam > maxC) visCam = maxC;
        const fx = (visCam - b.cam) * iso.dxPerStep;
        const fy = (visCam - b.cam) * iso.dyPerStep;
        const oxB = Math.round(fx), oyB = Math.round(fy);
        const subX = fx - oxB, subY = fy - oyB;
        const hasSub = Math.abs(subX) > 0.015 || Math.abs(subY) > 0.015;
        R.subScroll = hasSub ? { x0: iso.x0, y0: iso.y0, w: iso.w, h: iso.h, subX, subY } : null;
        smooth = { visCam, visFlyX, visFlyY, visFlyZ, subX: hasSub ? subX : 0, subY: hasSub ? subY : 0 };
        const dRelX = visFlyX - visCam;
        sig += ',S' + oxB + ':' + oyB + ':' + Math.round(subX * 16) + ':' + Math.round(subY * 16) +
               ':' + Math.round(dRelX * 8 + visFlyY * 4) + ':' + Math.round(-dRelX * 4 + visFlyY * 8 - visFlyZ);
      } else {
        visInit = false; R.subScroll = null;
      }
    } else {
      R.subScroll = null;
    }
    if (b.lrEnts && b.lrEnts.length) {
      for (let j = 0; j < b.lrEnts.length; j++) {
        const e = b.lrEnts[j];
        const px = f < 1 ? Math.round(e.x0 + (e.x1 - e.x0) * f) : Math.round(e.x1);
        const py = f < 1 ? Math.round(e.y0 + (e.y1 - e.y0) * f) : Math.round(e.y1);
        sig += ',L' + px + ':' + py;
      }
    }
    if (f < 1 && b.moves.length) {
      const rf = 1 - f;
      for (let j = 0; j < b.moves.length; j++) {
        const m = b.moves[j];
        sig += ',' + Math.round((m.x0 - m.x1) * rf) + ':' + Math.round((m.y0 - m.y1) * rf);
      }
    }
    if (iso && !iso.smoothCam && f < 1 && (b.camDelta || b.camDeltaY)) {
      const rf = 1 - f;
      const sy = (iso.camYAddr !== undefined ? b.camDeltaY : b.camDelta) * iso.dyPerStep;
      sig += ',I' + Math.round(-b.camDelta * iso.dxPerStep * rf) + ':' + Math.round(-sy * rf);
    }
    if (b === lastPresB && sig === lastPresSig) return SAME;
    lastPresB = b; lastPresSig = sig;
    R.frames++;
    return R.compose(b, f, smooth);
  };
  return R;
}
if (typeof module !== 'undefined') module.exports = { PlusRunner, PLUS_PROFILES };
