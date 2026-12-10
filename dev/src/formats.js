"use strict";
// inflate, zip, snapshots (.z80 .sna .szx .scr), format detection

// wrap: 0 raw deflate, 2 zlib
function inflate(src, wrap) {
  let pos = wrap === 2 ? 2 : 0, bitbuf = 0, bitcnt = 0;
  const MAX_OUT = 64 * 1024 * 1024;
  let out = new Uint8Array(Math.min(MAX_OUT, Math.max(65536, src.length * 4))), op = 0;
  const need = n => {
    if (op + n > MAX_OUT) throw new Error('архив слишком большой');
    if (op + n > out.length) { const o = new Uint8Array(Math.min(MAX_OUT, Math.max(out.length * 2, op + n))); o.set(out.subarray(0, op)); out = o; }
  };
  const bits = n => {
    while (bitcnt < n) { if (pos >= src.length) throw new Error('архив повреждён'); bitbuf |= src[pos++] << bitcnt; bitcnt += 8; }
    const v = bitbuf & ((1 << n) - 1); bitbuf >>>= n; bitcnt -= n; return v;
  };
  const build = (lens, off, n) => {
    const count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16);
    for (let i = 0; i < n; i++) count[lens[off + i]]++;
    count[0] = 0;
    for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    for (let i = 0; i < n; i++) if (lens[off + i]) symbol[offs[lens[off + i]]++] = i;
    return { count, symbol };
  };
  const decode = h => {
    let code = 0, first = 0, index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1); const c = h.count[len];
      if (code - c < first) {
        const idx = index + (code - first);
        if (idx < 0 || idx >= h.symbol.length) throw new Error('архив повреждён');
        return h.symbol[idx];
      }
      index += c; first += c; first <<= 1; code <<= 1;
    }
    throw new Error('архив повреждён');
  };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  let fixL = null, fixD = null;
  for (let last = 0; !last;) {
    last = bits(1); const type = bits(2);
    if (type === 0) {
      bitbuf = 0; bitcnt = 0;
      if (pos + 4 > src.length) throw new Error('архив повреждён');
      const len = src[pos] | (src[pos + 1] << 8), nlen = src[pos + 2] | (src[pos + 3] << 8);
      if ((len ^ nlen) !== 0xFFFF) throw new Error('архив повреждён');
      pos += 4;
      if (pos + len > src.length) throw new Error('архив повреждён');
      need(len); out.set(src.subarray(pos, pos + len), op); op += len; pos += len;
      continue;
    }
    let hl, hd;
    if (type === 1) {
      if (!fixL) {
        const l = new Uint8Array(320);
        l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); l.fill(5, 288, 318);
        fixL = build(l, 0, 288); fixD = build(l, 288, 30);
      }
      hl = fixL; hd = fixD;
    } else if (type === 2) {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4;
      const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
      const cl = new Uint8Array(19);
      for (let i = 0; i < nc; i++) cl[ORD[i]] = bits(3);
      const hc = build(cl, 0, 19), lens = new Uint8Array(nl + nd);
      for (let i = 0; i < nl + nd;) {
        const s = decode(hc);
        if (s < 16) lens[i++] = s;
        else {
          let v = 0, rep;
          if (s === 16) { if (i === 0) throw new Error('архив повреждён'); v = lens[i - 1]; rep = 3 + bits(2); }
          else if (s === 17) rep = 3 + bits(3);
          else if (s === 18) rep = 11 + bits(7);
          else throw new Error('архив повреждён');
          if (i + rep > nl + nd) throw new Error('архив повреждён');
          while (rep--) lens[i++] = v;
        }
      }
      hl = build(lens, 0, nl); hd = build(lens, nl, nd);
    } else throw new Error('архив повреждён');
    for (;;) {
      let s = decode(hl);
      if (s === undefined) throw new Error('архив повреждён');
      if (s < 256) { need(1); out[op++] = s; continue; }
      if (s === 256) break;
      s -= 257;
      if (s < 0 || s >= 29) throw new Error('архив повреждён');
      const len = LB[s] + bits(LE[s]);
      const ds = decode(hd);
      if (ds === undefined || ds >= 30) throw new Error('архив повреждён');
      const dist = DB[ds] + bits(DX[ds]);
      if (dist <= 0 || dist > op) throw new Error('архив повреждён');
      need(len);
      for (let k = 0; k < len; k++) { out[op] = out[op - dist]; op++; }
    }
  }
  return out.subarray(0, op);
}

function zipList(d) {
  let e = -1;
  for (let i = d.length - 22; i >= Math.max(0, d.length - 66000); i--) if (d[i] === 0x50 && d[i + 1] === 0x4B && d[i + 2] === 5 && d[i + 3] === 6) { e = i; break; }
  if (e < 0) throw new Error('это не ZIP-архив');
  const W = a => d[a] | (d[a + 1] << 8), D = a => (d[a] | (d[a + 1] << 8) | (d[a + 2] << 16) | (d[a + 3] << 24)) >>> 0;
  const n = W(e + 10); let p = D(e + 16); const out = [];
  for (let k = 0; k < n && p + 46 <= d.length; k++) {
    if (D(p) !== 0x02014B50) break;
    const flags = W(p + 8), method = W(p + 10), csize = D(p + 20), usize = D(p + 24), nl = W(p + 28), xl = W(p + 30), cl = W(p + 32), lo = D(p + 42);
    const nb = d.subarray(p + 46, p + 46 + nl); let name;
    try { name = new TextDecoder((flags & 0x800) ? 'utf-8' : 'ibm866').decode(nb); } catch (x) { name = ''; for (let i = 0; i < nb.length; i++) name += String.fromCharCode(nb[i]); }
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    out.push({ name, size: usize, read: () => {
      if (lo + 30 > d.length || D(lo) !== 0x04034B50) throw new Error('архив повреждён');
      const ds = lo + 30 + W(lo + 26) + W(lo + 28);
      if (ds > d.length || ds + csize > d.length) throw new Error('архив повреждён');
      const c = d.subarray(ds, ds + csize);
      if (method === 0) return c.slice();
      if (method === 8) return inflate(c, 0).slice();
      throw new Error('неподдерживаемый метод сжатия ZIP (' + method + ')');
    } });
  }
  return out;
}

// ---- snapshots → {model, cpu, border, p7ffd, pages[8], ay} ----
function snapZ80(d) {
  if (d.length < 30) throw new Error('повреждённый Z80');
  const W = a => d[a] | (d[a + 1] << 8);
  let f12 = d[12]; if (f12 === 255) f12 = 1;
  const cpu = {
    a: d[0], f: d[1], c: d[2], b: d[3], l: d[4], h: d[5], pc: W(6), sp: W(8), i: d[10], r: (d[11] & 127) | ((f12 & 1) << 7),
    e: d[13], d: d[14], c_: d[15], b_: d[16], e_: d[17], d_: d[18], l_: d[19], h_: d[20], a_: d[21], f_: d[22],
    iy: W(23), ix: W(25), iff1: d[27] ? 1 : 0, iff2: d[28] ? 1 : 0, im: d[29] & 3, halted: 0
  };
  const s = { model: 48, cpu, border: (f12 >> 1) & 7, p7ffd: 0, pages: [] };
  const unrle = (src, a, end, len) => {
    const o = new Uint8Array(len), lim = Math.min(end, src.length); let p = 0;
    while (a < lim && p < len) {
      if (src[a] === 0xED && src[a + 1] === 0xED && a + 3 < lim) { let n = src[a + 2]; const v = src[a + 3]; a += 4; while (n-- && p < len) o[p++] = v; }
      else o[p++] = src[a++];
    }
    return o;
  };
  if (cpu.pc !== 0) {
    let m;
    if (f12 & 0x20) m = unrle(d, 30, d.length, 49152); else { m = new Uint8Array(49152); m.set(d.subarray(30, 30 + 49152)); }
    s.pages[5] = m.subarray(0, 16384); s.pages[2] = m.subarray(16384, 32768); s.pages[0] = m.subarray(32768);
    return s;
  }
  if (d.length < 34) throw new Error('повреждённый Z80');
  const xl = W(30); cpu.pc = W(32);
  const hw = d[34];
  const is128 = xl === 23 ? hw >= 3 : hw >= 4;
  s.model = is128 ? 128 : 48;
  if (is128) s.p7ffd = d[35];
  if (is128 || (d[37] & 4)) s.ay = { sel: d[38], regs: Array.from(d.subarray(39, 55)) };
  let a = 32 + xl;
  while (a + 3 <= d.length) {
    const len = W(a), pg = d[a + 2]; a += 3;
    if (len === 0) {   // end of memory; an SLT file continues with level data
      if (a + 3 <= d.length && d[a] === 0x53 && d[a + 1] === 0x4C && d[a + 2] === 0x54) {
        a += 3; const tab = [];
        for (;;) { if (a + 8 > d.length) break; const ty = W(a), lv = W(a + 2), ln = (d[a + 4] | (d[a + 5] << 8) | (d[a + 6] << 16) | (d[a + 7] << 24)) >>> 0; a += 8; if (ty === 0) break; tab.push([ty, lv, ln]); }
        s.slt = {};
        const MAX_SLT = 1024 * 1024;
        for (const [ty, lv, ln] of tab) {
          const end = Math.min(d.length, a + ln);
          if (ty === 1 && a < end) {
            const o = [];
            for (let q = a; q < end && o.length < MAX_SLT;) {
              if (d[q] === 0xED && d[q + 1] === 0xED && q + 3 < end) {
                let n = d[q + 2]; const v = d[q + 3]; q += 4;
                while (n-- && o.length < MAX_SLT) o.push(v);
              } else o.push(d[q++]);
            }
            s.slt[lv] = Uint8Array.from(o);
          }
          if (a + ln > d.length) break;
          a += ln;
        }
      }
      break;
    }
    let data;
    if (len === 0xFFFF) { data = d.slice(a, a + 16384); a += 16384; } else { data = unrle(d, a, a + len, 16384); a += len; }
    let n = -1;
    if (is128) n = pg - 3; else if (pg === 8) n = 5; else if (pg === 4) n = 2; else if (pg === 5) n = 0;
    if (n >= 0 && n < 8) s.pages[n] = data;
  }
  return s;
}
function snapSNA(d) {
  const W = a => d[a] | (d[a + 1] << 8);
  const is128 = d.length !== 49179;
  const cpu = {
    i: d[0], l_: d[1], h_: d[2], e_: d[3], d_: d[4], c_: d[5], b_: d[6], f_: d[7], a_: d[8],
    l: d[9], h: d[10], e: d[11], d: d[12], c: d[13], b: d[14], iy: W(15), ix: W(17),
    iff1: (d[19] & 4) ? 1 : 0, iff2: (d[19] & 4) ? 1 : 0, r: d[20], f: d[21], a: d[22], sp: W(23), im: d[25] & 3, halted: 0
  };
  const s = { model: is128 ? 128 : 48, cpu, border: d[26] & 7, p7ffd: 0, pages: [] };
  if (!is128) {
    s.pages[5] = d.slice(27, 27 + 16384); s.pages[2] = d.slice(27 + 16384, 27 + 32768); s.pages[0] = d.slice(27 + 32768, 27 + 49152);
    const o = cpu.sp - 0x4000; // PC is on the stack
    if (o >= 0 && o < 49151) { cpu.pc = d[27 + o] | (d[28 + o] << 8); cpu.sp = (cpu.sp + 2) & 0xFFFF; } else cpu.pc = 0;
    return s;
  }
  const at = 27 + 49152; cpu.pc = W(at); s.p7ffd = d[at + 2];
  const paged = s.p7ffd & 7;
  s.pages[5] = d.slice(27, 27 + 16384); s.pages[2] = d.slice(27 + 16384, 27 + 32768); s.pages[paged] = d.slice(27 + 32768, at);
  let p = at + 4;
  for (let b = 0; b < 8; b++) { if (b === 5 || b === 2 || b === paged) continue; if (p + 16384 > d.length) break; s.pages[b] = d.slice(p, p + 16384); p += 16384; }
  return s;
}
function snapSZX(d) {
  if (d.length < 8) throw new Error('повреждённый SZX');
  const W = a => d[a] | (d[a + 1] << 8), D = a => (d[a] | (d[a + 1] << 8) | (d[a + 2] << 16) | (d[a + 3] << 24)) >>> 0;
  const s = { model: d[6] >= 2 ? 128 : 48, cpu: {}, border: 7, p7ffd: 0, pages: [] };
  let a = 8;
  while (a + 8 <= d.length) {
    const id = String.fromCharCode(d[a], d[a + 1], d[a + 2], d[a + 3]), sz = D(a + 4), b = a + 8;
    if (b + sz > d.length) break;
    if (id === 'Z80R' && sz >= 29) {
      s.cpu = {
        f: d[b], a: d[b + 1], c: d[b + 2], b: d[b + 3], e: d[b + 4], d: d[b + 5], l: d[b + 6], h: d[b + 7],
        f_: d[b + 8], a_: d[b + 9], c_: d[b + 10], b_: d[b + 11], e_: d[b + 12], d_: d[b + 13], l_: d[b + 14], h_: d[b + 15],
        ix: W(b + 16), iy: W(b + 18), sp: W(b + 20), pc: W(b + 22), i: d[b + 24], r: d[b + 25], iff1: d[b + 26] ? 1 : 0, iff2: d[b + 27] ? 1 : 0, im: d[b + 28] & 3,
        halted: (sz > 34 && (d[b + 34] & 2)) ? 1 : 0
      };
    } else if (id === 'SPCR' && sz >= 2) { s.border = d[b] & 7; s.p7ffd = d[b + 1]; }
    else if (id === 'RAMP' && sz >= 3) {
      const pg = d[b + 2]; let data = d.subarray(b + 3, b + sz);
      if (W(b) & 1) data = inflate(data, 2);
      if (pg >= 0 && pg < 8) s.pages[pg] = data.slice(0, 16384);
    } else if (id === 'AY\0\0' && sz >= 18) s.ay = { sel: d[b + 1], regs: Array.from(d.subarray(b + 2, b + 18)) };
    a = b + sz;
  }
  return s;
}
function snapSP(d) {
  const W = a => d[a] | (d[a + 1] << 8);
  const len = W(2), start = W(4), st = W(36);
  const cpu = { c: d[6], b: d[7], e: d[8], d: d[9], l: d[10], h: d[11], f: d[12], a: d[13], ix: W(14), iy: W(16),
    c_: d[18], b_: d[19], e_: d[20], d_: d[21], l_: d[22], h_: d[23], f_: d[24], a_: d[25], r: d[26], i: d[27], sp: W(28), pc: W(30),
    iff1: st & 1, iff2: (st & 4) ? 1 : st & 1, im: (st & 8) ? 0 : (st & 2) ? 2 : 1, halted: 0 };
  const m = new Uint8Array(65536); m.set(d.subarray(38, 38 + Math.min(len || 65536, 65536 - start)), start);
  return { model: 48, cpu, border: d[34] & 7, p7ffd: 0, pages: [m.slice(0xC000, 0x10000), , m.slice(0x8000, 0xC000), , , m.slice(0x4000, 0x8000)] };
}
function snapSCR(d) {
  const p5 = new Uint8Array(16384), p2 = new Uint8Array(16384);
  p5.set(d.subarray(0, 6912)); p2[0] = 0xF3; p2[1] = 0x76;
  return { model: 48, cpu: { pc: 0x8000, sp: 0xFFF0, iff1: 0, iff2: 0, im: 1, halted: 0 }, border: 0, p7ffd: 0, pages: [new Uint8Array(16384), , p2, , , p5] };
}

// what is this file. Content first, extension only as a hint.
function detectFormat(d, name) {
  const ext = (/\.([a-z0-9$!#]+)$/i.exec(name || '') || [, ''])[1].toLowerCase();
  const sig = String.fromCharCode(d[0], d[1], d[2], d[3]);
  const snaLen = d.length === 49179 || d.length === 131103 || d.length === 147487;
  if (sig === 'PK\x03\x04' || sig === 'PK\x05\x06') return 'zip';
  if (sig === 'ZXTa') return 'tzx';
  if (sig === 'ZXST') return 'szx';
  if (sig === 'Comp' && d[22] === 0x1A) return 'csw';
  if (sig === 'SINC') return 'scl';
  if (sig === 'UDI!') return 'udi';
  if (sig.slice(0, 3) === 'FDI') return 'fdi';
  if (sig === 'MV -' || sig === 'EXTE') return 'dsk';
  if (sig === 'Rar!' || sig === '7z\xBC\xAF') return 'rar';
  if (ext === 'trd' || (d.length >= 0x900 && d.length % 256 === 0 && d[0x8E7] === 0x10 && d.length >= 4096 && ext !== 'tap' && ext !== 'z80' && !snaLen)) return 'trd';
  if (/^[$!]/.test(ext) && isHobeta(d)) return 'hobeta';
  if (ext === 'slt') return 'slt';
  if (ext === 'sp' && sig.slice(0, 2) === 'SP') return 'sp';
  if (ext === 'rom' && (d.length === 16384 || d.length === 32768)) return 'rom';
  if (ext === 'sna' || (snaLen && ext !== 'z80' && ext !== 'tap')) return snaLen ? 'sna' : null;
  if (ext === 'z80') return 'z80';
  if (ext === 'scr' || (d.length === 6912 && ext !== 'tap')) return 'scr';
  if (isTap(d)) return 'tap';
  if (ext === 'tap') return 'tap';
  if (isHobeta(d) && d.length >= 17 + 256) return 'hobeta';
  if (ext === 'td0' || ext === 'mgt' || ext === 'img' || ext === 'opd') return 'otherdisk';
  return null;
}
const DISKS = ['trd', 'scl', 'fdi', 'udi', 'hobeta'];
const PLAYABLE = ['trd', 'scl', 'fdi', 'udi', 'tzx', 'tap', 'csw', 'z80', 'slt', 'szx', 'sna', 'sp', 'hobeta', 'rom', 'scr'];
const PLAY_EXT = /\.(trd|scl|fdi|udi|tzx|tap|csw|z80|slt|szx|sna|sp|rom|scr|[$!][a-z0-9#]?)$/i;
if (typeof module !== 'undefined') module.exports = { inflate, zipList, snapZ80, snapSNA, snapSZX, snapSCR, snapSP, detectFormat, PLAYABLE, DISKS, PLAY_EXT };
