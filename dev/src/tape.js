"use strict";
// Tape: TAP/TZX as a real signal (every pulse), plus instant loading of standard blocks through the ROM routine.
// Pulse word: length in T-states | flag << 28. Flags: 0 edge at start, 1 set low, 2 set high, 3 keep level.
const TF_LOW = 1 << 28, TF_HIGH = 2 << 28, TF_KEEP = 3 << 28, T_MS = 3500;

function tapEntries(d) {
  const out = []; let i = 0;
  while (i + 2 <= d.length) {
    const len = d[i] | (d[i + 1] << 8); i += 2;
    if (len === 0) continue;
    if (i + len > d.length) break;
    out.push(stdData(d.subarray(i, i + len)));
    out.push({ k: 'pause', ms: 1000 });
    i += len;
  }
  return out;
}
function stdData(data) {
  return { k: 'data', std: true, pilot: 2168, pilotN: data[0] < 128 ? 8063 : 3223, s1: 667, s2: 735, zero: 855, one: 1710, used: 8, data };
}
function isTap(d) {
  let i = 0, n = 0;
  while (i + 2 <= d.length) { const len = d[i] | (d[i + 1] << 8); i += 2 + len; n++; }
  return n > 0 && i === d.length;
}
function tzxEntries(t, inflate) {
  if (t.length < 10 || String.fromCharCode(t[0], t[1], t[2], t[3], t[4], t[5], t[6]) !== 'ZXTape!') throw new Error('это не TZX');
  const out = []; let i = 10;
  const W = a => t[a] | (t[a + 1] << 8), T3 = a => t[a] | (t[a + 1] << 8) | (t[a + 2] << 16), D = a => (t[a] | (t[a + 1] << 8) | (t[a + 2] << 16) | (t[a + 3] << 24)) >>> 0;
  const pause = ms => { if (ms > 0) out.push({ k: 'pause', ms }); };
  const near = (v, x) => Math.abs(v - x) <= x * 0.06;
  while (i < t.length) {
    const id = t[i++];
    switch (id) {
      case 0x10: { const len = W(i + 2); out.push(stdData(t.subarray(i + 4, i + 4 + len))); pause(W(i)); i += 4 + len; break; }
      case 0x11: {
        const len = T3(i + 15);
        const e = { k: 'data', pilot: W(i), s1: W(i + 2), s2: W(i + 4), zero: W(i + 6), one: W(i + 8), pilotN: W(i + 10), used: t[i + 12] || 8, data: t.subarray(i + 18, i + 18 + len) };
        e.std = near(e.pilot, 2168) && near(e.zero, 855) && near(e.one, 1710) && e.used === 8 && e.pilotN > 500;
        out.push(e); pause(W(i + 13)); i += 18 + len; break;
      }
      case 0x12: out.push({ k: 'tone', len: W(i), n: W(i + 2) }); i += 4; break;
      case 0x13: { const n = t[i]; const p = new Uint32Array(n); for (let k = 0; k < n; k++) p[k] = W(i + 1 + 2 * k); out.push({ k: 'raw', p }); i += 1 + 2 * n; break; }
      case 0x14: {
        const len = T3(i + 7);
        out.push({ k: 'data', std: false, pilot: 0, pilotN: 0, s1: 0, s2: 0, zero: W(i), one: W(i + 2), used: t[i + 4] || 8, data: t.subarray(i + 10, i + 10 + len) });
        pause(W(i + 5)); i += 10 + len; break;
      }
      case 0x15: {
        const rawLen = T3(i + 5), len = Math.min(rawLen, Math.max(0, t.length - (i + 8))), tps = W(i), used = t[i + 4] || 8, data = t.subarray(i + 8, i + 8 + len);
        const p = []; let cur = -1, run = 0; const bits = len > 0 ? (len - 1) * 8 + Math.min(8, used) : 0;
        for (let b = 0; b < bits && p.length < 4000000; b++) {
          const lv = (data[b >> 3] >> (7 - (b & 7))) & 1;
          if (lv === cur && run + tps < 0x0FFFFFFF) run += tps;
          else { if (run) p.push(run | (cur ? TF_HIGH : TF_LOW)); cur = lv; run = tps; }
        }
        if (run) p.push(run | (cur ? TF_HIGH : TF_LOW));
        out.push({ k: 'raw', p: Uint32Array.from(p) }); pause(W(i + 3)); i += 8 + rawLen; break;
      }
      case 0x18: {
        const blen = D(i), ps = W(i + 4), rate = T3(i + 6), ctype = t[i + 9];
        let data = t.subarray(i + 14, Math.min(t.length, i + 4 + blen));
        try {
          if (ctype === 2) data = inflate(data, 2);
          const p = []; const k = 3500000 / (rate || 44100);
          for (let a = 0; a < data.length;) {
            let n = data[a++];
            if (n === 0) { if (a + 4 > data.length) break; n = (data[a] | (data[a + 1] << 8) | (data[a + 2] << 16) | (data[a + 3] << 24)) >>> 0; a += 4; }
            p.push(Math.min(0x0FFFFFFF, Math.round(n * k)));
          }
          out.push({ k: 'raw', p: Uint32Array.from(p) });
        } catch (e) { }
        pause(ps); i += 4 + blen; break;
      }
      case 0x19: {
        const blen = D(i), end = Math.min(t.length, i + 4 + blen);
        if (i + 18 > end) { i += 4 + blen; break; }
        const ps = W(i + 4), totp = D(i + 6), npp = t[i + 10], asp = t[i + 11] || 256, totd = D(i + 12), npd = t[i + 16], asd = t[i + 17] || 256;
        let a = i + 18; const p = [], MAX_P = 4000000;
        const readSyms = (cnt, np) => {
          const s = [];
          for (let k = 0; k < cnt && a < end; k++) {
            const fl = t[a++]; const pl = [];
            for (let q = 0; q < np && a + 2 <= end; q++) { const v = W(a); a += 2; if (v) pl.push(v); }
            s.push({ fl, pl });
          }
          return s;
        };
        const emit = s => {
          for (let q = 0; q < s.pl.length && p.length < MAX_P; q++) p.push(s.pl[q] | (q === 0 ? [0, TF_KEEP, TF_LOW, TF_HIGH][s.fl & 3] : 0));
        };
        if (totp > 0) {
          const syms = readSyms(asp, npp);
          for (let k = 0; k < totp && a + 3 <= end && p.length < MAX_P; k++) {
            const s = syms[t[a]], rep = W(a + 1); a += 3;
            if (s) for (let q = 0; q < rep && p.length < MAX_P; q++) emit(s);
          }
        }
        if (totd > 0 && a < end && p.length < MAX_P) {
          const syms = readSyms(asd, npd);
          let nb = 0; while ((1 << nb) < asd) nb++;
          let bitpos = 0;
          const availBits = (end - a) * 8;
          for (let k = 0; k < totd && bitpos + nb <= availBits && p.length < MAX_P; k++) {
            let v = 0;
            for (let q = 0; q < nb; q++) { v = (v << 1) | ((t[a + (bitpos >> 3)] >> (7 - (bitpos & 7))) & 1); bitpos++; }
            if (syms[v]) emit(syms[v]);
          }
        }
        out.push({ k: 'raw', p: Uint32Array.from(p) }); pause(ps); i += 4 + blen; break;
      }
      case 0x20: { const ms = W(i); if (ms === 0) out.push({ k: 'stop' }); else pause(ms); i += 2; break; }
      case 0x21: i += 1 + t[i]; break;
      case 0x22: break;
      case 0x23: i += 2; break;
      case 0x24: out.push({ k: 'loopStart', n: W(i) }); i += 2; break;
      case 0x25: out.push({ k: 'loopEnd' }); break;
      case 0x26: i += 2 + 2 * W(i); break;
      case 0x27: break;
      case 0x28: i += 2 + W(i); break;
      case 0x2A: out.push({ k: 'stop48' }); i += 4; break;
      case 0x2B: out.push({ k: 'level', v: t[i + 4] & 1 }); i += 5; break;
      case 0x30: i += 1 + t[i]; break;
      case 0x31: i += 2 + t[i + 1]; break;
      case 0x32: i += 2 + W(i); break;
      case 0x33: i += 1 + 3 * t[i]; break;
      case 0x35: i += 20 + D(i + 16); break;
      case 0x5A: i += 9; break;
      default: i += 4 + D(i);
    }
  }
  return out;
}

function cswEntries(d, inflate) {
  if (d.length < 0x20) throw new Error('повреждённый CSW');
  const v2 = d[0x17] >= 2;
  if (v2 && d.length < 0x34) throw new Error('повреждённый CSW');
  const rate = v2 ? (d[0x19] | (d[0x1A] << 8) | (d[0x1B] << 16) | (d[0x1C] << 24)) >>> 0 : d[0x19] | (d[0x1A] << 8);
  const ctype = v2 ? d[0x21] : d[0x1B], flags = v2 ? d[0x22] : d[0x1C];
  const off = v2 ? 0x34 + (d[0x23] || 0) : 0x20;
  if (off > d.length) throw new Error('повреждённый CSW');
  let data = d.subarray(off);
  if (ctype === 2) data = inflate(data, 2);
  const p = [], k = 3500000 / (rate || 44100);
  for (let a = 0; a < data.length;) {
    let n = data[a++];
    if (n === 0) { if (a + 4 > data.length) break; n = (data[a] | (data[a + 1] << 8) | (data[a + 2] << 16) | (data[a + 3] << 24)) >>> 0; a += 4; }
    p.push(Math.min(0x0FFFFFFF, Math.max(1, Math.round(n * k))));
  }
  return [{ k: 'level', v: flags & 1 }, { k: 'raw', p: Uint32Array.from(p) }];
}
function Tape(zx) {
  const tp = { entries: [], idx: 0, level: 0, playing: false, ended: true, turbo: false, auto: true, edgeT: 0, sound: false };
  let pulses = null, pi = 0, loops = [], remain = 0, quiet = 0;

  function gen(e) {
    switch (e.k) {
      case 'data': {
        const d = e.data, nb = d.length ? (d.length - 1) * 8 + e.used : 0;
        const p = new Uint32Array(e.pilotN + (e.s1 ? 2 : 0) + nb * 2); let o = 0;
        for (let k = 0; k < e.pilotN; k++) p[o++] = e.pilot;
        if (e.s1) { p[o++] = e.s1; p[o++] = e.s2; }
        for (let b = 0; b < nb; b++) { const v = (d[b >> 3] >> (7 - (b & 7))) & 1 ? e.one : e.zero; p[o++] = v; p[o++] = v; }
        return p;
      }
      case 'tone': { const p = new Uint32Array(e.n); p.fill(e.len); return p; }
      case 'pause': return e.ms > 1 ? Uint32Array.of(T_MS, ((e.ms - 1) * T_MS) | TF_LOW) : Uint32Array.of(T_MS);
      default: return e.p;
    }
  }
  function nextEntry() {
    if (pulses !== null) { tp.idx++; pulses = null; }
    let steps = 0;
    for (;;) {
      if (++steps > 65536 || tp.idx >= tp.entries.length) { tp.playing = false; tp.ended = true; return false; }
      const e = tp.entries[tp.idx];
      switch (e.k) {
        case 'loopStart': if (loops.length < 16) loops.push({ i: tp.idx, n: e.n }); tp.idx++; continue;
        case 'loopEnd': { const top = loops[loops.length - 1]; if (top && --top.n > 0) tp.idx = top.i + 1; else { loops.pop(); tp.idx++; } continue; }
        case 'stop': tp.idx++; tp.playing = false; if (tp.idx >= tp.entries.length) tp.ended = true; return false;
        case 'stop48': tp.idx++; if (zx.model === 48) { tp.playing = false; if (tp.idx >= tp.entries.length) tp.ended = true; return false; } continue;
        case 'level': tp.level = e.v ? 0 : 1; tp.idx++; continue;
        default:
          pulses = gen(e); pi = 0;
          if (!pulses || !pulses.length) { pulses = null; tp.idx++; continue; }
          return true;
      }
    }
  }
  function startPulse() {
    const p = pulses[pi], fl = p >>> 28;
    if (fl === 0) tp.level ^= 1; else if (fl === 1) tp.level = 0; else if (fl === 2) tp.level = 1;
    if (tp.sound) zx.tapeEdge(tp.edgeT, tp.level);
    tp.edgeT += p & 0x0FFFFFFF;
  }
  tp.sync = function (now) {
    while (tp.playing && now >= tp.edgeT) {
      pi++;
      if (pulses === null || pi >= pulses.length) { if (!nextEntry()) return; }
      startPulse();
    }
  };
  tp.play = function () {
    if (tp.ended || tp.playing) return;
    const now = zx.rt();
    tp.playing = true; quiet = 0;
    if (pulses === null) { tp.edgeT = now; if (nextEntry()) startPulse(); }
    else tp.edgeT = now + remain;
  };
  tp.stop = function () {
    if (!tp.playing) return;
    remain = Math.max(0, tp.edgeT - zx.rt()); tp.playing = false;
  };
  // stop because nobody listens: next time start from a block boundary
  function autoStop() {
    tp.playing = false;
    if (pulses !== null) { if (tp.entries[tp.idx].k === 'pause') tp.idx++; pulses = null; }
    tp.level = 0;
    if (tp.idx >= tp.entries.length) tp.ended = true;
  }
  tp.load = function (entries) {
    tp.entries = entries; tp.idx = 0; pulses = null; pi = 0; loops = []; tp.level = 0; tp.playing = false; tp.turbo = false;
    tp.ended = entries.length === 0; quiet = 0;
  };
  tp.rewind = () => tp.load(tp.entries);
  tp.eject = () => tp.load([]);
  // called once a frame
  tp.frameEnd = function () {
    const ld = zx.ldCount; zx.ldCount = 0;
    if (!tp.playing) zx.tapeQuiet();
    if (!tp.entries.length) { tp.turbo = false; return; }
    if (ld >= 40) { quiet = 0; if (tp.auto && !tp.playing && !tp.ended) tp.play(); }
    else { quiet++; if (tp.auto && tp.playing && quiet > 60) autoStop(); }
    if (tp.playing) tp.sync(zx.rt());
    tp.turbo = tp.playing && quiet < 8;
  };
  // ROM LD-BYTES trap: standard block is copied at once
  tp.trap = function (forceLoad = false) {
    if (tp.ended || !zx.romIs48()) return false;
    let j = tp.idx;
    if (pulses !== null) { const k = tp.entries[j].k; if (k === 'pause') j++; else if (k !== 'data') return false; }
    while (j < tp.entries.length && (tp.entries[j].k === 'pause' || tp.entries[j].k === 'stop' || tp.entries[j].k === 'level')) j++;
    const e = tp.entries[j];
    if (!e || e.k !== 'data' || !e.std || e.data.length < 2) return false;
    const c = zx.cpu, s = c.getState(), b = e.data;
    const load = forceLoad || (s.f & 1) !== 0, want = (s.d << 8) | s.e, have = b.length - 2;
    let ix = s.ix, ok = b[0] === s.a, n = 0;
    if (ok) {
      n = Math.min(want, have);
      let par = b[0];
      for (let k = 0; k < n; k++) { const v = b[1 + k]; par ^= v; if (load) zx.poke((ix + k) & 0xFFFF, v); else if (zx.mem((ix + k) & 0xFFFF) !== v) { ok = false; break; } }
      ix = (ix + n) & 0xFFFF;
      if (ok) ok = want === have && (par ^ b[1 + n]) === 0;
    }
    const rest = want - n;
    const sp = s.sp, pc = zx.mem(sp) | (zx.mem((sp + 1) & 0xFFFF) << 8);
    c.setState({ ix, d: rest >> 8, e: rest & 255, a: 0, h: 0, b: 0xB0, f: ok ? 0x93 : 0x92,
      iff1: forceLoad ? s.iff1 : 1, iff2: forceLoad ? s.iff2 : 1, pc, sp: (sp + 2) & 0xFFFF });
    zx.setBorder((zx.mem(0x5C48) & 0x38) >> 3);
    tp.idx = j + 1; pulses = null; tp.playing = false; tp.level = 0;
    if (tp.entries[tp.idx] && tp.entries[tp.idx].k === 'pause') tp.idx++;
    if (tp.idx >= tp.entries.length) tp.ended = true;
    quiet = 0;
    return true;
  };
  tp.getState = () => ({ idx: tp.idx, playing: false, ended: tp.ended });
  tp.setState = s => { tp.idx = s.idx; pulses = null; loops = []; tp.playing = false; tp.level = 0; tp.ended = s.ended || tp.idx >= tp.entries.length; };
  tp.progress = () => tp.entries.length ? Math.min(1, tp.idx / tp.entries.length) : 0;
  return tp;
}
if (typeof module !== 'undefined') module.exports = { Tape, tapEntries, tzxEntries, isTap };
