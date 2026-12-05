"use strict";
// ---------- Каталог игр ----------
// Один ZIP лежит в интернете, программа читает из него куски: оглавление, иконки
// раздела и саму игру. Всё, что скачано, остаётся в кэше на диске.
(function () {
  const $ = s => document.querySelector(s);
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  const NAMES = { Russian: 'Русские', Demo: 'Демо', Translate: 'Переводы', Remix: 'Ремиксы', '123': '0–9', EN: 'EN', ALL: 'ALL' };
  const nice = s => NAMES[s] || s;
  const VIRT = ['EN', 'ALL'];
  const title = g => (g && g.t) || String(g && g.f || g || '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

  const api = () => (window.pywebview && pywebview.api && pywebview.api.cat) ? pywebview.api : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mb = n => (n / 1048576).toFixed(1).replace('.', ',');
  // Запрос уходит в программу и считается там в фоне; пока он идёт, спрашиваем, сколько скачано.
  async function call(w, a, b, c, d, onPart) {
    const p = api();
    if (!p) return { ok: false, text: 'каталог работает только в самой программе' };
    try {
      const st = await p.cat({ w: w, a: a, b: b, c: c, d: d });
      if (!st || !st.job) return st;
      for (let i = 0; ; i++) {
        await sleep(onPart ? 120 : i < 8 ? 120 : 300);
        const s = await p.cat({ w: 'poll', a: st.job });
        if (!s) continue;
        if (s.part && s.part.length && onPart) for (const x of s.part) onPart(x[0], x[1]);
        if (s.done) return s.r;
        if (s.ok === false) return s;
        const g = s.prog;
        if (g && g.n && info) info.textContent = (g.t || 'Загрузка') + ': ' + mb(g.d) + ' из ' + mb(g.n) + ' МБ';
      }
    } catch (e) {
      return { ok: false, text: 'не получилось связаться с программой' };
    }
  }

  let box = null, grid = null, info = null, tabs = null, search = null, modeBtn = null, allBtn = null, cacheBtn = null;
  let secs = [], cur = '', games = [], icons = {}, cards = [], busy = false, loadTok = 0, q = '', allRel = false, total = 0;

  // три вида списка: плитки · строки с маленьким значком · только названия (значок по щелчку)
  const MODES = ['tiles', 'rows', 'blocks', 'names'];
  const MODE_TXT = { tiles: 'Плитки', rows: 'Список со значками', blocks: 'Блоки в четыре столбца', names: 'Список названий' };
  const MODE_IC = {
    tiles: 'M4 5h6v6H4zM14 5h6v6h-6zM4 13h6v6H4zM14 13h6v6h-6z',
    rows: 'M4 5h5v5H4zM4 14h5v5H4zM11 7h9M11 16h9',
    blocks: 'M3 5h8v6H3zM13 5h8v6h-8zM3 13h8v6H3zM13 13h8v6h-8zM5 7h3M15 7h3M5 15h3M15 15h3',
    names: 'M4 7h16M4 12h16M4 17h10'
  };
  const cfg = () => (window.ZXApp && ZXApp.cfg) || {};
  function mode() { const m = cfg().catMode; return MODES.includes(m) ? m : 'tiles'; }
  function setMode(m) {
    cfg().catMode = m;
    try { ZXApp.save(); } catch (e) { }
    applyMode();
  }
  function applyMode() {
    const m = mode();
    if (grid) { grid.className = 'catGrid ' + m; }
    if (modeBtn) {
      modeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + MODE_IC[m] + '"/></svg>';
      modeBtn.title = MODE_TXT[m] + ' · щёлкните, чтобы сменить вид';
    }
    cards.forEach(c => c.classList.remove('open'));
    hidePeek();
  }

  // крупный значок посреди каталога — в режиме «список названий»
  let peek = null, peekFor = null;
  function hidePeek() { if (peek) peek.classList.remove('on'); peekFor = null; }
  function showPeek(g, card) {
    if (!peek) { peek = el('div', 'catPeek'); peek.onclick = hidePeek; box.appendChild(peek); }
    const u = icons[g.f.replace(/\.[^.]+$/, '')];
    peek.innerHTML = '';
    const fr = el('button', 'catPeekBox');
    fr.title = 'Запустить';
    const cap = el('div', 'catPeekName', title(g));
    const im = el('div', 'catPeekPic');
    if (u) im.style.backgroundImage = 'url(data:image/png;base64,' + u + ')'; else im.classList.add('nopic');
    fr.appendChild(cap); fr.appendChild(im);
    fr.onclick = ev => { ev.stopPropagation(); fr.classList.add('hot'); hidePeek(); play(g, card); };
    peek.appendChild(fr);
    peek.classList.add('on');
    peekFor = g.f;
  }

  // список можно таскать мышью: зажали левую кнопку и потянули
  let dragged = false;
  function dragScroll(node) {
    let id = -1, y0 = 0, top0 = 0, live = false;
    node.addEventListener('pointerdown', e => {
      if (e.button) return;
      id = e.pointerId; y0 = e.clientY; top0 = node.scrollTop; live = false; dragged = false;
    });
    node.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const dy = e.clientY - y0;
      if (!live && Math.abs(dy) < 6) return;
      if (!live) { live = true; dragged = true; node.classList.add('drag'); try { node.setPointerCapture(id); } catch (err) { } }
      node.scrollTop = top0 - dy;
    });
    const up = e => {
      if (e.pointerId !== id) return;
      if (live) { node.classList.remove('drag'); try { node.releasePointerCapture(id); } catch (err) { } setTimeout(() => { dragged = false; }, 0); }
      else dragged = false;
      id = -1; live = false;
    };
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }

  function build() {
    box = el('div', 'cat');
    const head = el('div', 'catHead');
    const back = el('button', 'mini');
    back.title = 'Закрыть каталог (Esc)';
    back.innerHTML = '<svg viewBox="0 0 12 12"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>';
    back.onclick = close;
    modeBtn = el('button', 'mini');
    modeBtn.onclick = () => setMode(MODES[(MODES.indexOf(mode()) + 1) % MODES.length]);
    const h = el('h2', '', 'Каталог игр');
    search = el('input', 'catSearch');
    search.type = 'search'; search.placeholder = 'Поиск по названию';
    search.oninput = () => { q = search.value.trim().toLowerCase(); filter(); };
    allBtn = el('button', 'catAll' + (allRel ? ' on' : ''), 'все релизы');
    allBtn.title = 'Показывать все издания игры, а не только первое';
    allBtn.onclick = () => { allRel = !allRel; allBtn.className = 'catAll' + (allRel ? ' on' : ''); if (cur) pick(cur, true); };
    // Кэш картинок: та же галочка, что в Advanced Settings. Включили — картинки и игры остаются в папке data
    // рядом с программой, и сразу начинается тихая докачка всех картинок каталога.
    const cacheOn = () => !!(window.ZXApp && ZXApp.cfg.cacheData);
    cacheBtn = el('button', 'catAll' + (cacheOn() ? ' on' : ''), 'кэш картинок');
    cacheBtn.title = 'Сохранять картинки (и скачанные игры) в папку data рядом с программой — каталог будет открываться сразу. Включено — все картинки тихо докачиваются в фоне.';
    cacheBtn.onclick = () => {
      const on = !cacheOn();
      if (window.ZXApp && ZXApp.setCache) ZXApp.setCache(on);
      cacheBtn.className = 'catAll' + (on ? ' on' : '');
      info.textContent = on ? 'Кэш включён: картинки сохраняются рядом с программой и докачиваются в фоне' : 'Кэш выключен: картинки хранятся до выхода из программы';
      if (on) setTimeout(() => { const p = api(); if (p) { try { p.cat({ w: 'prefetch' }); } catch (e) { } } }, 800);
    };
    head.appendChild(h); head.appendChild(search); head.appendChild(cacheBtn); head.appendChild(allBtn); head.appendChild(modeBtn); head.appendChild(back);
    tabs = el('div', 'catTabs');
    grid = el('div', 'catGrid');
    dragScroll(grid);
    info = el('div', 'catInfo');
    const top = el('div', 'catTop'); top.appendChild(head); top.appendChild(tabs);
    box.appendChild(top); box.appendChild(grid); box.appendChild(info);
    $('#main').appendChild(box);
    applyMode();
  }

  function isOpen() { return !!box && box.classList.contains('on'); }

  function close() { if (box) box.classList.remove('on'); hidePeek(); loadTok++; pick2 = null; }

  let pick2 = null;
  async function open(opts) {
    pick2 = (opts && opts.pick) || null;
    if (!box) build();
    box.classList.add('on');
    if (cacheBtn) cacheBtn.className = 'catAll' + (window.ZXApp && ZXApp.cfg.cacheData ? ' on' : '');   // могли поменять в настройках
    search.value = q;                  // поиск сохраняется между открытиями
    if (secs.length) filter();
    if (!secs.length) {
      info.textContent = 'Читаю список разделов…';
      const r = await call('open');
      if (!r || !r.ok) { info.textContent = 'Не получилось открыть каталог: ' + ((r && r.text) || 'нет связи'); return; }
      secs = r.sections;
      renderTabs();
      const first = secs.find(s => s.n > 0);
      if (first) pick(first.name); else info.textContent = 'В каталоге пока нет игр.';
    }
  }

  function renderTabs() {
    tabs.innerHTML = '';
    for (const s of secs) {
      const b = el('button', 'catTab' + (s.n ? '' : ' empty') + (s.name === cur ? ' on' : '') + (VIRT.includes(s.name) ? ' big' : ''), nice(s.name));
      b.title = s.n ? (s.n + ' игр') : 'раздел пока пустой';
      if (s.name === 'EN') b.title = s.n ? 'Все латинские разделы: 0–9 и A–Z · ' + s.n + ' игр' : 'раздел пока пустой';
      if (s.name === 'ALL') b.title = s.n ? 'Все игры каталога · ' + s.n : 'раздел пока пустой';
      if (s.n) b.onclick = () => pick(s.name); else b.disabled = true;
      tabs.appendChild(b);
    }
  }

  async function pick(name, force) {
    if (busy) return;
    cur = name; renderTabs();
    const tok = ++loadTok;
    grid.innerHTML = ''; cards = []; icons = {}; seen.clear(); flight = 0; if (io) io.disconnect(); hidePeek();
    info.textContent = 'Читаю список игр…';
    busy = true;
    const r = await call('games', name, allRel);
    busy = false;
    if (tok !== loadTok) return;
    if (!r || !r.ok) { info.textContent = 'Не получилось: ' + ((r && r.text) || 'нет связи'); return; }
    games = r.games; total = r.total || games.length;
    renderCards();
    info.textContent = countTxt() + ' · загружаю картинки…';
    setupBlocks(tok);
  }

  function renderCards() {
    const fr = document.createDocumentFragment();
    byKey = {}; cards = [];
    games.forEach(g => {
      const c = el('button', 'catCard');
      c.title = title(g) + '\n' + g.f + ' · ' + Math.round(g.s / 1024) + ' КБ';
      const im = el('div', 'catPic');
      const cap = el('div', 'catName', title(g));
      c.appendChild(im); c.appendChild(cap);
      // в режиме «только названия» первый щелчок показывает крупный значок, второй запускает
      c.onclick = () => {
        if (dragged) return;                       // это была прокрутка, а не выбор
        if (pick2) { const f = pick2; close(); f({ p: g.p || cur, f: g.f, t: title(g) }); return; }
        if (mode() === 'names' && peekFor !== g.f) {
          cards.forEach(o => o.classList.remove('open'));
          c.classList.add('open');
          showPeek(g, c);
          return;
        }
        hidePeek();
        play(g, c);
      };
      c._pic = im; c._key = title(g).toLowerCase() + ' ' + g.f.toLowerCase();
      c._i = cards.length; const k = g.f.replace(/\.[^.]+$/, ''); (byKey[k] || (byKey[k] = [])).push(c._i);
      fr.appendChild(c);
      cards.push(c);
    });
    grid.appendChild(fr);
    if (q) filter();
  }

  // Картинки — маленькими порциями (по CH), несколько запросов параллельно (PAR).
  // Сначала то, что сейчас видно на экране (сверху вниз), потом — ближайшее к нему, расходясь вверх и вниз.
  // Каждая картинка показывается сразу, как пришла (с диска — мгновенно, из сети — по мере скачивания).
  // Прокрутили — следующая порция берётся уже с нового места. Переключили раздел — старые запросы не мешают.
  const CH = 12, PAR = 3;
  let state = null, seen = new Set(), io = null, flight = 0, got = 0, byKey = {}, center = 0;

  function setupBlocks(tok) {
    state = new Uint8Array(cards.length);    // 0 — нет, 1 — качается, 2 — готово
    got = 0; flight = 0; seen.clear(); center = 0;
    if (io) io.disconnect();
    io = new IntersectionObserver(es => {
      for (const e of es) { const i = e.target._i; if (e.isIntersecting) seen.add(i); else seen.delete(i); }
      if (tok === loadTok) pump(tok);
    }, { root: grid, rootMargin: '150px 0px' });
    for (const c of cards) io.observe(c);
    pump(tok);
  }

  function nextChunk() {
    const out = [];
    const vis = [...seen].filter(i => !state[i]).sort((a, b) => a - b);      // видимые — сверху вниз
    for (const i of vis) { out.push(i); if (out.length >= CH) return out; }
    if (seen.size) { let m = 0; for (const i of seen) m += i; center = Math.round(m / seen.size); }
    for (let d = 0; d < cards.length && out.length < CH; d++) {              // дальше — расходимся от экрана
      for (const i of [center + d, center - d - 1]) {
        if (i < 0 || i >= cards.length || state[i] || out.includes(i)) continue;
        if (cards[i].style.display === 'none') continue;                      // скрытые поиском — в последнюю очередь
        out.push(i); if (out.length >= CH) break;
      }
    }
    if (!out.length) for (let i = 0; i < cards.length && out.length < CH; i++) if (!state[i]) out.push(i);
    return out;
  }

  function put(tok, key, u) {
    if (tok !== loadTok) return;
    if (u) icons[key] = u;
    for (const i of byKey[key] || []) {
      if (state[i] === 2) continue;
      state[i] = 2; got++;
      const c = cards[i]; c.classList.remove('ld');
      if (u) { c._pic.style.backgroundImage = 'url(data:image/png;base64,' + u + ')'; c._pic.classList.add('has'); }
      else c._pic.classList.add('nopic');
    }
  }

  function pump(tok) {
    while (tok === loadTok && flight < PAR) {
      const ch = nextChunk();
      if (!ch.length) break;
      for (const i of ch) { state[i] = 1; cards[i].classList.add('ld'); }
      flight++;
      call('icons2', cur, ch, null, allRel, (k, u) => put(tok, k, u)).then(r => {
        if (tok !== loadTok) return;                 // раздел уже другой — его счётчики не трогаем
        flight--;
        for (const i of ch) if (state[i] === 1) {    // ответ пришёл, а картинки нет — значит, её нет; ошибка — попробуем позже
          cards[i].classList.remove('ld');
          if (r && r.ok) { state[i] = 2; got++; cards[i]._pic.classList.add('nopic'); }
          else state[i] = 0;
        }
        status();
        if (r && r.ok) pump(tok); else setTimeout(() => pump(tok), 2000);
      });
    }
    status();
  }

  function status() {
    if (q || !state) return;
    const n = cards.length;
    info.textContent = got < n ? countTxt() + ' · картинки: ' + got + ' из ' + n + (flight ? ' — загружаю…' : '')
                               : countTxt() + ' · щёлкните, чтобы запустить';
  }

  function countTxt() { return games.length + ' игр' + (!allRel && total > games.length ? ' · свёрнуто изданий: ' + (total - games.length) : ''); }

  function filter() {
    let n = 0;
    cards.forEach(c => { const ok = !q || c._key.includes(q); c.style.display = ok ? '' : 'none'; if (ok) n++; });
    if (q) info.textContent = 'Найдено: ' + n;
    else status();
  }

  async function play(g, card) {
    if (busy) return;
    busy = true; card.classList.add('wait');
    info.textContent = 'Загружаю ' + title(g) + '…';
    const r = await call('game', g.p || cur, g.f);
    busy = false; card.classList.remove('wait');
    if (!r || !r.ok) { info.textContent = 'Не загрузилось: ' + ((r && r.text) || 'нет связи'); return; }
    close();
    try { window.ZXApp.openFile(r.name, b64(r.data)); } catch (e) { console.error(e); }
  }

  // Через полминуты после запуска тихо докачиваем остальные картинки,
  // чтобы потом каталог открывался мгновенно. Игры не трогаем — они качаются по щелчку.
  setTimeout(() => { const p = api(); if (p) { try { p.cat({ w: 'prefetch' }); } catch (e) { } } }, 30000);

  async function fetchGame(sec, file) {
    const r = await call('game', sec, file);
    if (!r || !r.ok) throw new Error((r && r.text) || 'не получилось скачать игру');
    return { name: r.name, data: b64(r.data) };
  }
  window.ZXCat = { open, close, isOpen, fetchGame };
  const btn = $('#bCat');
  if (btn) btn.onclick = () => (isOpen() ? close() : open());
})();
