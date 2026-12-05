// Готовые снимки для сетевой игры: игра уже прошла своё меню (два игрока, выбор управления)
// и стоит на первом кадре игры. Сетевая игра стартует прямо с него, без меню.
//
//   node tools_netready.js            — пересобрать src/netready.js по рецептам ниже
//   node tools_netready.js <id> '<ops>' — разовый прогон для опытов, картинки во временной папке
//        ops: [["w",кадров],["k","клавиша",держать=12],["png","имя"]]
//
// Рецепт — что нажать в меню игры. Меню многих игр пропускает нажатия короче ~10 кадров, поэтому держим 12.
// Состояние сохраняется в том же виде, что ZXNetApi.netSave (сетевая программа грузит его через netLoad).
const L = require('./test/lib.js'), fs = require('fs'), path = require('path');
const os = require('os'), vm = require('vm');
const extra = require('./netgames/recipes.json');

const RECIPES = {
  // заставка → 2 (два игрока) → 1 (Sinclair 1 + Sinclair 2) → 0 (старт) → 160 кадров: арена готова, бойцы ещё за краем
  barbarian: [['w', 50], ['k', 'SPACE'], ['w', 150], ['k', '2'], ['w', 80], ['k', '1'], ['w', 80], ['k', '0'], ['w', 160]],
  // 2 (два игрока) → «GET READY FOR COMBAT» → 150 кадров: первый кадр с полем и обоими кораблями
  xecutor: [['w', 60], ['k', '2'], ['w', 150]],
  // заставка → игрок 1: 4 (Kempston), переключение Z → игрок 2: 2 (Interface 2 порт 1 = 6–0), переключение M
  // → 2 (игра вдвоём) → 50 кадров: поле нарисовано, оба солдата внизу
  ikari: [['w', 60], ['k', 'SPACE'], ['w', 80], ['k', '4'], ['w', 80], ['k', 'Z'], ['w', 80], ['k', '2'], ['w', 80], ['k', 'M'], ['w', 80], ['k', '2'], ['w', 50]],
  // SPACE → 3 (управление) → 3 (Kempston) → 2 (Sinclair 2) → 2 (игра вдвоём).
  // Оба бойца уже на экране, таймер ещё 6:00. Управление включается через два кадра.
  targetrenegade: [['w', 40], ['k', 'SPACE'], ['w', 40], ['k', '3'], ['w', 40], ['k', '3'], ['w', 40], ['k', '2'], ['w', 40], ['k', '2'], ['w', 104]]
};

function picture(zx) {
  const preview = L.Spectrum(L.roms, 48000);
  preview.loadState(zx.saveState());
  preview.video = true; preview.sound = false;
  preview.frame();
  return L.png(preview);
}

function run(id, ops, out, config) {
  const ext = config?.ext || 'z80';
  const data = fs.readFileSync(path.join(__dirname, 'netgames', id + '.' + ext));
  let zx, tp;
  if (ext === 'tap' || ext === 'tzx') {
    const entries = ext === 'tap' ? L.tapEntries(data) : L.tzxEntries(data, L.inflate);
    ({ zx, tp } = L.bootTape(entries, config?.model ?? 128));
    if (config?.tapeAuto === false) tp.auto = false;
  } else if (ext === 'trd') {
    zx = L.bootTRD(data);
  } else {
    zx = L.Spectrum(L.roms, 48000);
    zx.applySnapshot(L.snapZ80(data));
  }
  zx.video = !config; zx.sound = false;
  // Программы, сравнивающие клавиатурный порт с 255, ожидают высокий EAR вне загрузки.
  zx.idleEarHigh = config?.idleEarHigh === true;
  if ([config?.controls?.a, config?.controls?.b].includes('kempstonMouse')) zx.kempMouse = {x: 0, y: 0, buttons: 255};
  const K = L.ZX_KEY_ID; let f = 0, icon;
  const step = (keys, frames, joy = 0) => {
    zx.keys.fill(0); zx.kempston = joy;
    for (const k of keys) zx.setKey(K[k], true);
    L.run(zx, tp, frames); f += frames;
  };
  for (const op of ops) {
    switch (op[0]) {
      case 'w': step([], op[1]); break;
      case 'k': step(op[1].split('+'), op[2] ?? 12); break;
      case 'j': step([], op[2] ?? 12, op[1]); break;
      case 'mouseButton':
        zx.kempMouse = {x: 0, y: 0, buttons: op[1]};
        step([], op[2]);
        break;
      case 'playTape': tp.play(); break;
      case 'cassette':
        tp.setState({ idx: op[1], ended: false }); tp.auto = false;
        zx.cpu.trapPC = config.loader;
        zx.onTrap = config.loader === 0x0556 ? tp.trap : () => tp.trap(true);
        break;
      case 'cover': icon = picture(zx); break;
      case 'png': fs.writeFileSync(path.join(out, id + '_' + op[1] + '.png'), picture(zx)); break;
      default: throw new Error(`Неизвестная операция ${op[0]} (${id})`);
    }
  }
  if (ext === 'trd' && (zx.cpu.dos || zx.beta.busy() || zx.beta.disk.dirty)) {
    throw new Error(`TRD is in use or changed at the start of ${id}`);
  }
  const s = zx.saveState(), b64 = u => Buffer.from(u).toString('base64');
  const media = config?.loader === undefined ? undefined : { ...tp.getState(), loader: config.loader };
  const json = JSON.stringify({ m: s.model, pent: s.pent, cpu: s.cpu, border: s.border, p7ffd: s.p7ffd, lastFE: s.lastFE,
    ramMask: s.ramMask, ay: s.ay, dos: s.dos, ayActive: s.ayActive, frameNo: 0, pg: s.pages.map(p => p ? b64(p) : null), media,
    idleEarHigh: s.idleEarHigh || undefined, kempMouse: s.kempMouse || undefined });
  const game = config && { id, t: config.title, ext, roomVersion: config.roomVersion ?? 11,
    ic: b64(icon || picture(zx)), d: b64(data), controls: config.controls, endScreens: config.endScreens,
    ...(config.players ? { players: config.players, controls3: config.controls3 } : {}) };
  return { f, json, game };
}

const [id, opsJ] = process.argv.slice(2);
if (id) {
  const r = run(id, opsJ ? JSON.parse(opsJ) : (extra[id]?.steps || RECIPES[id] || []), os.tmpdir(), extra[id]);
  console.log(id, 'кадр', r.f, 'размер', r.json.length);
}
else {
  const out = {};
  const listPath = path.join(__dirname, 'src', 'netgames.js');
  const list = vm.runInNewContext(fs.readFileSync(listPath, 'utf8') + '\n;NETGAMES').filter(g => !Object.hasOwn(extra, g.id));
  for (const k of [...Object.keys(RECIPES), ...Object.keys(extra)]) {
    const r = run(k, RECIPES[k] || extra[k].steps, os.tmpdir(), extra[k]);
    out[k] = r.json;
    if (r.game) list.push(r.game);
    // игра на троих: второй снимок — в меню все три водителя люди
    if (extra[k]?.steps3) out[k + '_3p'] = run(k, extra[k].steps3, os.tmpdir(), extra[k]).json;
    console.log(k, 'кадр', r.f, 'размер', r.json.length);
  }
  fs.writeFileSync(listPath, 'const NETGAMES = [\n' + list.map(g => '  ' + JSON.stringify(g)).join(',\n') + '\n];\n');
  fs.writeFileSync(path.join(__dirname, 'src', 'netready.js'),
    '// Сделано tools_netready.js — не править руками. Игра уже прошла меню и стоит на первом кадре игры.\n' +
    'const NETREADY = ' + JSON.stringify(out) + ';\n');
  console.log('записано src/netready.js');
}
