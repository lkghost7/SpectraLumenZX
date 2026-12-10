"use strict";
// ---------- Каталог игр ----------
// Основной режим (v1): ZIP с картинками, чтение по кускам (HTTP Range).
// Режим «все релизы» (v2): полный архив 16 702 релиза таблицей (без картинок), с кнопками «Запустить» и «Скачать».
(function () {
  const $ = s => document.querySelector(s);
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  const NAMES = { Russian: 'Русские', Demo: 'Демо', Translate: 'Переводы', Remix: 'Ремиксы', '123': '0–9', EN: 'EN', ALL: 'ALL' };
  const ORDER = ['Russian', 'Demo', 'Translate', 'Remix', '123', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const EN_SECS = ['123', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const nice = s => NAMES[s] || s;
  const VIRT = ['EN', 'ALL'];
  const title = g => (g && g.t) || String(g && g.f || g || '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const EXTRA = typeof CAT_EXTRA !== 'undefined' && Array.isArray(CAT_EXTRA) ? CAT_EXTRA : [];
  const extraFor = sec => EXTRA.filter(x => sec === 'ALL' || x.sec === sec || (sec === 'EN' && EN_SECS.includes(x.sec)));
  const ALL_IDX_URL = 'https://raw.githubusercontent.com/lkghost7/SpectraLumenZX/main/updates/catall.json.gz';

  const api = () => (window.pywebview && pywebview.api && pywebview.api.cat) ? pywebview.api : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mb = n => (n / 1048576).toFixed(1).replace('.', ',');
  // Запрос уходит в программу и считается там в фоне; пока он идёт, спрашиваем, сколько скачано.
  async function call(w, a, b, c, d, onPart, tok) {
    const p = api();
    if (!p) return { ok: false, text: 'каталог работает только в самой программе' };
    try {
      const st = await p.cat({ w: w, a: a, b: b, c: c, d: d });
      if (!st || !st.job) return st;
      for (let i = 0; i < 600; i++) {
        await sleep(onPart ? 120 : i < 8 ? 120 : 300);
        if (tok !== undefined && (tok !== loadTok || !isOpen())) return { ok: false, cancelled: true, text: 'отменено' };
        const s = await p.cat({ w: 'poll', a: st.job });
        if (tok !== undefined && (tok !== loadTok || !isOpen())) return { ok: false, cancelled: true, text: 'отменено' };
        if (!s) continue;
        if (s.part && s.part.length && onPart) for (const x of s.part) onPart(x[0], x[1]);
        if (s.done) return s.r;
        if (s.ok === false) return s;
        const g = s.prog;
        if (g && g.n && info && (tok === undefined || (tok === loadTok && isOpen()))) {
          info.textContent = (g.t || 'Загрузка') + ': ' + mb(g.d) + ' из ' + mb(g.n) + ' МБ';
        }
      }
      return { ok: false, text: 'превышено время ожидания' };
    } catch (e) {
      return { ok: false, text: 'не получилось связаться с программой' };
    }
  }

  let box = null, grid = null, info = null, tabs = null, search = null, modeBtn = null, allBtn = null, cacheBtn = null;
  let secs = [], cur = '', games = [], icons = {}, cards = [], busy = false, loadTok = 0, q = '', allRel = false, total = 0;

  // Данные полного архива «все релизы» (v2)
  let allData = null, allSecs = [], allRows = [], allFiltered = [], allShown = 0, allBody = null;
  const ALL_BATCH = 120;

  // четыре вида списка (для основного каталога с картинками)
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
    if (allRel) return;
    cfg().catMode = m;
    try { ZXApp.save(); } catch (e) { }
    applyMode();
  }
  function applyGridMode(fade) {
    if (grid) grid.className = (allRel ? 'catGrid allTable' : ('catGrid ' + mode())) + (fade ? ' catFade' : '');
  }
  function applyControls() {
    const m = mode();
    if (modeBtn) {
      modeBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + MODE_IC[m] + '"/></svg>';
      modeBtn.disabled = allRel;
      modeBtn.classList.toggle('dis', allRel);
      modeBtn.title = allRel
        ? 'В режиме «все релизы» переключение вида списка недоступно'
        : (MODE_TXT[m] + ' · щёлкните, чтобы сменить вид');
    }
    if (cacheBtn) {
      cacheBtn.classList.toggle('dim', allRel);
    }
    cards.forEach(c => c.classList.remove('open'));
    hidePeek();
  }
  function applyMode() {
    applyGridMode();
    applyControls();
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
      if (e.target && e.target.closest && e.target.closest('.catTblBtn')) return;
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
    modeBtn.onclick = () => { if (!allRel) setMode(MODES[(MODES.indexOf(mode()) + 1) % MODES.length]); };
    const h = el('h2', '', 'Каталог игр');
    search = el('input', 'catSearch');
    search.type = 'search'; search.placeholder = 'Поиск по названию';
    search.oninput = () => { q = search.value.trim().toLowerCase(); if (allRel) filterAll(); else filter(); };
    allBtn = el('button', 'catAll' + (allRel ? ' on' : ''), 'все релизы');
    allBtn.title = 'Полный каталог всех релизов (таблица без картинок с кнопками «Запустить» и «Скачать»)';
    allBtn.onclick = toggleAllRel;
    // Кэш картинок: та же галочка, что в Advanced Settings.
    const cacheOn = () => !!(window.ZXApp && ZXApp.cfg.cacheData);
    cacheBtn = el('button', 'catAll' + (cacheOn() ? ' on' : ''), 'кэш картинок');
    cacheBtn.title = 'Сохранять картинки (и скачанные игры) в папку data рядом с программой — каталог будет открываться сразу. Включено — все картинки тихо докачиваются в фоне.';
    cacheBtn.onclick = () => {
      const on = !cacheOn();
      if (window.ZXApp && ZXApp.setCache) ZXApp.setCache(on);
      cacheBtn.className = 'catAll' + (on ? ' on' : '') + (allRel ? ' dim' : '');
      info.textContent = on ? 'Кэш включён: картинки сохраняются рядом с программой и докачиваются в фоне' : 'Кэш выключен: картинки хранятся до выхода из программы';
      if (on) setTimeout(() => { const p = api(); if (p) { try { p.cat({ w: 'prefetch' }); } catch (e) { } } }, 800);
    };
    head.appendChild(h); head.appendChild(search); head.appendChild(cacheBtn); head.appendChild(allBtn); head.appendChild(modeBtn); head.appendChild(back);
    tabs = el('div', 'catTabs');
    grid = el('div', 'catGrid');
    dragScroll(grid);
    grid.addEventListener('scroll', () => {
      if (allRel && allShown < allFiltered.length && grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 700) {
        appendAllBatch();
      }
    });
    info = el('div', 'catInfo');
    const top = el('div', 'catTop'); top.appendChild(head); top.appendChild(tabs);
    box.appendChild(top); box.appendChild(grid); box.appendChild(info);
    $('#main').appendChild(box);
    applyMode();
  }

  function isOpen() { return !!box && box.classList.contains('on'); }
  function close() { if (box) box.classList.remove('on'); if (grid) grid.classList.remove('loading'); clearTimeout(pumpT); hidePeek(); loadTok++; pick2 = null; }

  // ---------- режим «все релизы» (v2: индекс 16 702 игр) ----------
  async function loadAllIndex(tok) {
    if (allData) return allData;
    info.textContent = 'Загружаю индекс всех релизов…';
    // 1) Пробуем прочитать из самой программы (локальный catall.json.gz — мгновенно)
    let j = null;
    if (api()) {
      const r = await call('all_index', undefined, undefined, undefined, undefined, undefined, tok);
      if (r && r.cancelled) return null;
      if (r && r.ok && r.data && r.data.s) j = r.data;
    }
    // 2) Запасной путь (если программа ещё на старом exe или открыта в браузере): качаем компактный индекс (~480 КБ) напрямую
    if (!j) {
      const resp = await fetch(ALL_IDX_URL);
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      if (typeof DecompressionStream !== 'undefined' && resp.body) {
        const ds = resp.body.pipeThrough(new DecompressionStream('gzip'));
        const txt = await new Response(ds).text();
        j = JSON.parse(txt);
      } else {
        throw new Error('браузер не поддерживает распаковку индекса');
      }
    }
    if (!j || !j.s) throw new Error('повреждён индекс');
    allData = j;
    const sMap = j.s;
    const list = [];
    for (const name of ORDER) {
      const n = (sMap[name] || []).length + extraFor(name).length;
      list.push({ name, n });
    }
    const enN = EN_SECS.reduce((acc, k) => acc + (sMap[k] || []).length, 0) + extraFor('EN').length;
    const allN = ORDER.reduce((acc, k) => acc + (sMap[k] || []).length, 0) + EXTRA.length;
    allData._total = allN;
    list.push({ name: 'EN', n: enN });
    list.push({ name: 'ALL', n: allN });
    allSecs = list;
    return allData;
  }

  async function toggleAllRel() {
    if (busy) return;
    allRel = !allRel;
    allBtn.className = 'catAll' + (allRel ? ' on' : '');
    const tok = ++loadTok;
    clearTimeout(pumpT);
    if (io) { io.disconnect(); io = null; }
    applyControls();
    if (allRel) {
      if (!allData && grid) grid.classList.add('loading');
      try {
        busy = true;
        await loadAllIndex(tok);
        busy = false;
      } catch (e) {
        busy = false;
        allRel = false;
        allBtn.className = 'catAll';
        if (grid) grid.classList.remove('loading');
        applyControls();
        if (tok === loadTok && isOpen()) info.textContent = 'Не получилось загрузить индекс всех релизов: ' + (e && e.message || 'нет связи');
        return;
      }
      if (tok !== loadTok || !isOpen() || !allRel || !allData) { if (grid) grid.classList.remove('loading'); return; }
      renderTabs();
      const target = (cur && allSecs.some(s => s.name === cur && s.n > 0)) ? cur : (allSecs.find(s => s.n > 0)?.name || 'Russian');
      pickAll(target);
    } else {
      if (grid) grid.classList.add('loading');
      if (!secs.length) {
        info.textContent = 'Читаю список разделов…';
        busy = true;
        const r = await call('open', undefined, undefined, undefined, undefined, undefined, tok);
        busy = false;
        if (tok !== loadTok || !isOpen() || allRel) { if (grid) grid.classList.remove('loading'); return; }
        if (!r || !r.ok) {
          allRel = true;
          allBtn.className = 'catAll on';
          if (grid) grid.classList.remove('loading');
          applyControls();
          info.textContent = 'Не получилось открыть каталог: ' + ((r && r.text) || 'нет связи');
          return;
        }
        secs = (Array.isArray(r.sections) ? r.sections : []).map(s => ({ ...s, n: s.n + extraFor(s.name).length }));
      }
      if (tok !== loadTok || !isOpen() || allRel) { if (grid) grid.classList.remove('loading'); return; }
      renderTabs();
      const target = (cur && secs.some(s => s.name === cur && s.n > 0)) ? cur : (secs.find(s => s.n > 0)?.name || '');
      if (target) pick(target, true);
      else if (grid) { grid.innerHTML = ''; applyGridMode(); }
    }
  }

  function buildAllSectionRows(secName) {
    const sMap = (allData && allData.s) || {};
    const parts = secName === 'ALL' ? ORDER : secName === 'EN' ? EN_SECS : [secName];
    const out = [];
    for (const p of parts) {
      const arr = sMap[p];
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const r = arr[i]; // [title, firm_year, version, archive, offset, comp_size]
          out.push({
            sec: p,
            t: r[0] || '',
            fy: r[1] || '',
            ver: r[2] || '',
            f: r[3] || '',
            o: r[4] || 0,
            c: r[5] || 0,
            key: ((r[0] || '') + ' ' + (r[1] || '') + ' ' + (r[2] || '') + ' ' + (r[3] || '')).toLowerCase()
          });
        }
      }
      for (const ex of extraFor(p)) {
        out.push({
          sec: ex.sec,
          t: ex.t,
          fy: ex.fy || '',
          ver: ex.ver || '',
          f: ex.f,
          o: 0,
          c: ex.s || 0,
          _extra: ex,
          key: (ex.t + ' ' + (ex.fy || '') + ' ' + (ex.ver || '') + ' ' + ex.f).toLowerCase()
        });
      }
    }
    if (extraFor(secName).length) out.sort((a, b) => a.t.toLowerCase().localeCompare(b.t.toLowerCase()));
    return out;
  }

  function pickAll(name) {
    cur = name;
    renderTabs();
    allRows = buildAllSectionRows(name);
    filterAll();
  }

  function filterAll() {
    if (!allRel) return;
    allFiltered = q ? allRows.filter(r => r.key.includes(q)) : allRows;
    const reuse = !!(allBody && allBody.isConnected && grid.classList.contains('allTable'));
    applyGridMode();
    grid.scrollTop = 0;
    allShown = 0;
    if (!reuse) {
      grid.innerHTML = '';
      const wrap = el('div', 'catTbl');
      const hdr = el('div', 'catTblRow catTblHead');
      hdr.appendChild(el('div', 'catTblTitle', 'Игра'));
      hdr.appendChild(el('div', 'catTblFirm', 'Фирма / Год'));
      hdr.appendChild(el('div', 'catTblVer', 'Версия'));
      hdr.appendChild(el('div', 'catTblSz', 'КБ'));
      hdr.appendChild(el('div', 'catTblActs', ''));
      wrap.appendChild(hdr);
      allBody = el('div', 'catTblBody');
      wrap.appendChild(allBody);
      grid.appendChild(wrap);
    }
    const fr = document.createDocumentFragment();
    if (!allFiltered.length) {
      fr.appendChild(el('div', 'catTblEmpty', 'Ничего не найдено'));
    } else {
      fillAllBatch(fr);
    }
    allBody.replaceChildren(fr);
    allBody.classList.remove('catSwap');
    void allBody.offsetWidth;
    allBody.classList.add('catSwap');
    updateAllStatus();
  }

  function updateAllStatus() {
    if (!info) return;
    if (q) info.textContent = 'Найдено: ' + allFiltered.length + ' из ' + allRows.length + ' · все релизы';
    else info.textContent = allRows.length + ' игр · все релизы (архив ' + (allData && (allData._total || allData.count) ? (allData._total || allData.count) : allRows.length) + ')';
  }

  function fillAllBatch(fr) {
    const end = Math.min(allFiltered.length, allShown + ALL_BATCH);
    for (let i = allShown; i < end; i++) {
      const r = allFiltered[i];
      const row = el('div', 'catTblRow' + (i & 1 ? ' odd' : ''));
      const cTitle = el('div', 'catTblTitle', r.t);
      cTitle.title = r.t + '\n' + r.f;
      const cFirm = el('div', 'catTblFirm', r.fy);
      const cVer = el('div', 'catTblVer', r.ver);
      const kb = Math.max(1, Math.round(r.c / 1024));
      const cSz = el('div', 'catTblSz', String(kb));
      const acts = el('div', 'catTblActs');

      const bPlay = el('button', 'catTblBtn play', 'Запустить');
      bPlay.title = 'Запустить игру сразу в эмуляторе (' + r.f + ')';
      bPlay.onclick = ev => { ev.stopPropagation(); playAll(r, bPlay, row); };

      const bDl = el('button', 'catTblBtn dl', 'Скачать');
      bDl.title = 'Скачать архив игры (' + r.f + ')';
      bDl.onclick = ev => { ev.stopPropagation(); downloadAll(r, bDl, row); };

      acts.appendChild(bPlay);
      acts.appendChild(bDl);
      row.appendChild(cTitle);
      row.appendChild(cFirm);
      row.appendChild(cVer);
      row.appendChild(cSz);
      row.appendChild(acts);
      fr.appendChild(row);
    }
    allShown = end;
  }

  function appendAllBatch() {
    if (!allBody || allShown >= allFiltered.length) return;
    const fr = document.createDocumentFragment();
    fillAllBatch(fr);
    allBody.appendChild(fr);
  }

  async function fetchAllEntry(r) {
    if (r && r._extra && r._extra.d) return { ok: true, name: r._extra.f, data: r._extra.d };
    const res = await call('all_game', r.sec, r.f, r.o, r.c);
    if (res && res.ok) return res;
    if (res && /неизвестный запрос/i.test(String(res.text || ''))) {
      return { ok: false, text: 'для запуска и скачивания из полного архива обновите SpectraLumenZX.exe' };
    }
    return res || { ok: false, text: 'нет связи' };
  }

  async function playAll(r, btn, row) {
    if (busy) return;
    const picker = pick2;
    busy = true; row.classList.add('wait'); btn.disabled = true;
    info.textContent = 'Загружаю ' + r.t + '…';
    let res;
    try { res = await fetchAllEntry(r); }
    finally { busy = false; row.classList.remove('wait'); btn.disabled = false; }
    if (!res || !res.ok) { info.textContent = 'Не загрузилось: ' + ((res && res.text) || 'нет связи'); return; }
    close();
    if (picker) {
      try { picker({ p: r.sec || cur, f: res.name || r.f, t: r.t || title(r), name: res.name || r.f, data: b64(res.data) }); } catch (e) { console.error(e); }
      return;
    }
    try { window.ZXApp.openFile(res.name, b64(res.data)); } catch (e) { console.error(e); }
  }

  async function downloadAll(r, btn, row) {
    if (busy) return;
    busy = true; row.classList.add('wait'); btn.disabled = true;
    try {
      info.textContent = 'Скачиваю ' + r.f + '…';
      const res = await fetchAllEntry(r);
      if (!res || !res.ok) { info.textContent = 'Не скачалось: ' + ((res && res.text) || 'нет связи'); return; }
      const p = api();
      if (p && p.cat_save) {
        const sv = await p.cat_save(res.name, res.data);
        if (sv && sv.ok) {
          info.textContent = 'Сохранено: ' + sv.path;
          try { if (window.ZXNetApi && ZXNetApi.toast) ZXNetApi.toast('Сохранено: ' + res.name); } catch (e) { }
        } else if (sv && sv.cancel) {
          updateAllStatus();
        } else {
          info.textContent = 'Не сохранилось: ' + ((sv && sv.text) || 'ошибка');
        }
        return;
      }
      // Запасной путь через браузерный download
      const bytes = b64(res.data);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      const a = document.createElement('a'); a.href = url; a.download = res.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      info.textContent = 'Скачано: ' + res.name;
    } catch (e) {
      info.textContent = 'Не получилось сохранить файл';
    } finally {
      busy = false; row.classList.remove('wait'); btn.disabled = false;
    }
  }

  // ---------- открытие каталога ----------
  let pick2 = null;
  async function open(opts) {
    pick2 = (opts && opts.pick) || null;
    if (window.ZXApp && ZXApp.closePlus) ZXApp.closePlus();
    if (!box) build();
    box.classList.add('on');
    if (cacheBtn) cacheBtn.className = 'catAll' + (window.ZXApp && ZXApp.cfg.cacheData ? ' on' : '') + (allRel ? ' dim' : '');
    search.value = q;                  // поиск сохраняется между открытиями
    if (allRel) {
      if (allData) { renderTabs(); filterAll(); return; }
      const tok = ++loadTok;
      try {
        await loadAllIndex(tok);
        if (tok !== loadTok || !isOpen() || !allRel || !allData) return;
        renderTabs(); pickAll(cur || 'Russian');
      } catch (e) {
        if (tok === loadTok && isOpen()) info.textContent = 'Ошибка индекса: ' + (e && e.message || '');
      }
      return;
    }
    if (secs.length) filter();
    if (!secs.length) {
      const tok = ++loadTok;
      info.textContent = 'Читаю список разделов…';
      const r = await call('open', undefined, undefined, undefined, undefined, undefined, tok);
      if (tok !== loadTok || !isOpen() || allRel) return;
      if (!r || !r.ok) { info.textContent = 'Не получилось открыть каталог: ' + ((r && r.text) || 'нет связи'); return; }
      secs = (Array.isArray(r.sections) ? r.sections : []).map(s => ({ ...s, n: s.n + extraFor(s.name).length }));
      renderTabs();
      const first = secs.find(s => s.n > 0);
      if (first) pick(first.name); else info.textContent = 'В каталоге пока нет игр.';
    }
  }

  let tabSig = '';
  function renderTabs() {
    const list = allRel ? allSecs : secs;
    const sig = (allRel ? 'A:' : 'V:') + list.map(s => s.name + '=' + s.n).join(',');
    if (sig === tabSig && tabs.childElementCount === list.length) {
      for (let i = 0; i < list.length; i++) tabs.children[i].classList.toggle('on', list[i].name === cur);
      return;
    }
    tabSig = sig;
    tabs.innerHTML = '';
    for (const s of list) {
      const b = el('button', 'catTab' + (s.n ? '' : ' empty') + (s.name === cur ? ' on' : '') + (VIRT.includes(s.name) ? ' big' : ''), nice(s.name));
      b.title = s.n ? (s.n + ' игр') : 'раздел пока пустой';
      if (s.name === 'EN') b.title = s.n ? 'Все латинские разделы: 0–9 и A–Z · ' + s.n + ' игр' : 'раздел пока пустой';
      if (s.name === 'ALL') b.title = s.n ? 'Все игры каталога · ' + s.n : 'раздел пока пустой';
      if (s.n) b.onclick = () => (allRel ? pickAll(s.name) : pick(s.name)); else b.disabled = true;
      tabs.appendChild(b);
    }
  }

  // ---------- основной режим v1 (с картинками) ----------
  async function pick(name, force) {
    if (busy) return;
    cur = name; renderTabs();
    const tok = ++loadTok;
    const dimT = setTimeout(() => { if (tok === loadTok && grid) grid.classList.add('loading'); }, 90);
    seen.clear(); flight = 0; if (io) io.disconnect(); hidePeek();
    info.textContent = 'Читаю список игр…';
    busy = true;
    const r = await call('games', name, false, undefined, undefined, undefined, tok);
    clearTimeout(dimT);
    busy = false;
    if (tok !== loadTok) { if (grid) grid.classList.remove('loading'); return; }
    if (!r || !r.ok) {
      if (grid) grid.classList.remove('loading');
      info.textContent = 'Не получилось: ' + ((r && r.text) || 'нет связи');
      return;
    }
    icons = {};
    const rGames = Array.isArray(r.games) ? r.games : [];
    games = rGames.map((g, pi) => ({ ...g, _pi: pi }));
    const exList = extraFor(name);
    if (exList.length) {
      for (const ex of exList) games.push({ f: ex.f, p: ex.sec, t: ex.t, i: ex.ic ? 1 : 0, s: ex.s || 0, _pi: -1, _extra: ex });
      games.sort((a, b) => title(a).toLowerCase().localeCompare(title(b).toLowerCase()));
    }
    total = (r.total || rGames.length) + exList.length;
    allBody = null;
    applyGridMode();
    grid.classList.remove('loading');
    grid.scrollTop = 0;
    renderCards();
    grid.classList.remove('catFade');
    void grid.offsetWidth;
    grid.classList.add('catFade');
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
    grid.replaceChildren(fr);
    if (q) filter();
  }

  const CH = 12, PAR = 3;
  let state = null, seen = new Set(), io = null, flight = 0, got = 0, byKey = {}, center = 0, pumpErrs = 0, pumpT = 0;

  function setupBlocks(tok) {
    state = new Uint8Array(cards.length);    // 0 — нет, 1 — качается, 2 — готово
    got = 0; flight = 0; seen.clear(); center = 0; pumpErrs = 0; clearTimeout(pumpT);
    for (let i = 0; i < games.length; i++) {
      const ex = games[i]._extra;
      if (!ex) continue;
      state[i] = 2; got++;
      const k = games[i].f.replace(/\.[^.]+$/, '');
      if (ex.ic) {
        icons[k] = ex.ic;
        cards[i]._pic.style.backgroundImage = 'url(data:image/png;base64,' + ex.ic + ')';
        cards[i]._pic.classList.add('has');
      } else cards[i]._pic.classList.add('nopic');
    }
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
    const vis = [...seen].filter(i => !state[i]).sort((a, b) => a - b);
    for (const i of vis) { out.push(i); if (out.length >= CH) return out; }
    if (seen.size) { let m = 0; for (const i of seen) m += i; center = Math.round(m / seen.size); }
    for (let d = 0; d < cards.length && out.length < CH; d++) {
      for (const i of [center + d, center - d - 1]) {
        if (i < 0 || i >= cards.length || state[i] || out.includes(i)) continue;
        if (cards[i].style.display === 'none') continue;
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
    if (tok !== loadTok || !isOpen()) return;
    while (tok === loadTok && flight < PAR) {
      const ch = nextChunk();
      if (!ch.length) break;
      for (const i of ch) { state[i] = 1; cards[i].classList.add('ld'); }
      flight++;
      const pyIdx = ch.map(i => games[i]._pi).filter(pi => pi >= 0);
      call('icons2', cur, pyIdx, null, false, (k, u) => put(tok, k, u), tok).then(r => {
        if (tok !== loadTok) return;
        flight--;
        for (const i of ch) if (state[i] === 1) {
          cards[i].classList.remove('ld');
          if (r && r.ok) { state[i] = 2; got++; cards[i]._pic.classList.add('nopic'); }
          else state[i] = 0;
        }
        status();
        if (r && r.ok) { pumpErrs = 0; pump(tok); }
        else if (!r || !r.cancelled) {
          if (++pumpErrs <= 4) {
            clearTimeout(pumpT);
            pumpT = setTimeout(() => { if (tok === loadTok && isOpen()) pump(tok); }, 2000 * Math.pow(2, pumpErrs - 1));
          }
        }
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

  function countTxt() { return games.length + ' игр' + (total > games.length ? ' · свёрнуто изданий: ' + (total - games.length) : ''); }

  function filter() {
    let n = 0;
    cards.forEach(c => { const ok = !q || c._key.includes(q); c.style.display = ok ? '' : 'none'; if (ok) n++; });
    if (q) info.textContent = 'Найдено: ' + n;
    else status();
  }

  async function play(g, card) {
    if (busy) return;
    if (g && g._extra && g._extra.d) {
      close();
      try { window.ZXApp.openFile(g._extra.f, b64(g._extra.d)); } catch (e) { console.error(e); }
      return;
    }
    busy = true; card.classList.add('wait');
    info.textContent = 'Загружаю ' + title(g) + '…';
    let r;
    try { r = await call('game', g.p || cur, g.f); }
    finally { busy = false; card.classList.remove('wait'); }
    if (!r || !r.ok) { info.textContent = 'Не загрузилось: ' + ((r && r.text) || 'нет связи'); return; }
    close();
    try { window.ZXApp.openFile(r.name, b64(r.data)); } catch (e) { console.error(e); }
  }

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
