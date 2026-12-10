"use strict";
// Beta Disk interface (WD1793) and TR-DOS disk images: TRD, SCL, FDI, UDI, Hobeta ($B, $C ...).
// disk = {cyls, sides, trk[cyl*2+side] = [{c,h,r,n,data}], dirty}

function diskFromTRD(d) {
  const type = d[0x8E3], ss = type === 0x18 || type === 0x19, sides = ss ? 1 : 2;
  const cyls = Math.min(86, Math.max(Math.ceil(d.length / (4096 * sides)), (type === 0x17 || type === 0x19) ? 40 : 80));
  const disk = { cyls, sides: 2, trk: [], dirty: false };
  for (let c = 0; c < cyls; c++) for (let s = 0; s < sides; s++) {
    const secs = [];
    for (let r = 1; r <= 16; r++) {
      const off = ((c * sides + s) * 16 + (r - 1)) * 256, data = new Uint8Array(256);
      if (off < d.length) data.set(d.subarray(off, Math.min(d.length, off + 256)));
      secs.push({ c, h: 0, r, n: 1, data });
    }
    disk.trk[c * 2 + s] = secs;
  }
  return disk;
}
// files: [{head: 13 bytes (name8,type,start2,len2), secs, data}]
function trdBuild(files) {
  const img = new Uint8Array(655360); let pos = 16, n = 0;
  for (const f of files) {
    const secs = Number.isFinite(f.secs) && f.secs >= 0 ? f.secs | 0 : 0;
    if (n >= 128 || pos + secs > 2560) break;
    img.set(f.head.subarray(0, 13), n * 16); img[n * 16 + 13] = secs; img[n * 16 + 14] = pos & 15; img[n * 16 + 15] = pos >> 4;
    img.set(f.data.subarray(0, secs * 256), pos * 256); pos += secs; n++;
  }
  const free = 2560 - pos;
  img[0x8E1] = pos & 15; img[0x8E2] = pos >> 4; img[0x8E3] = 0x16; img[0x8E4] = n; img[0x8E5] = free & 255; img[0x8E6] = free >> 8; img[0x8E7] = 0x10;
  img.fill(0x20, 0x8EA, 0x8F3); img.fill(0x20, 0x8F5, 0x8FD);
  return img;
}
function diskFromSCL(d) {
  if (d.length < 9) throw new Error('повреждённый SCL');
  const n = d[8], files = []; let p = 9 + n * 14;
  if (p > d.length) throw new Error('повреждённый SCL');
  for (let i = 0; i < n; i++) { const h = d.subarray(9 + i * 14, 9 + i * 14 + 14), secs = h[13] || 0; files.push({ head: h, secs, data: d.subarray(p, p + secs * 256) }); p += secs * 256; }
  return diskFromTRD(trdBuild(files));
}
function isHobeta(d) {
  if (d.length < 17) return false;
  let sum = 0; for (let i = 0; i < 15; i++) sum += d[i] * 257 + i;
  return (sum & 0xFFFF) === (d[15] | (d[16] << 8));
}
function diskFromHobeta(d) {
  if (d.length < 17) throw new Error('повреждённый Hobeta');
  const secs = d[14] || Math.ceil((d.length - 17) / 256), data = new Uint8Array(secs * 256); data.set(d.subarray(17, 17 + secs * 256));
  return diskFromTRD(trdBuild([{ head: d.subarray(0, 13), secs, data }]));
}
function diskFromFDI(d) {
  if (d.length < 14) throw new Error('повреждённый FDI');
  const W = a => d[a] | (d[a + 1] << 8), D = a => (d[a] | (d[a + 1] << 8) | (d[a + 2] << 16) | (d[a + 3] << 24)) >>> 0;
  const cyls = W(4), heads = W(6), dataOff = W(10), extra = W(12);
  if (cyls === 0 || cyls > 256 || heads === 0 || heads > 2) throw new Error('повреждённый FDI');
  const disk = { cyls, sides: 2, trk: [], dirty: false }; let p = 14 + extra;
  outer: for (let c = 0; c < cyls; c++) for (let s = 0; s < heads; s++) {
    if (p + 7 > d.length) break outer;
    const toff = dataOff + D(p), ns = d[p + 6], secs = []; p += 7;
    if (p + 7 * ns > d.length) break outer;
    for (let k = 0; k < ns; k++, p += 7) {
      const n = d[p + 3] & 7, len = 128 << n, o = toff + W(p + 5), data = new Uint8Array(len);
      if (o >= 0 && o < d.length) data.set(d.subarray(o, Math.min(d.length, o + len)));
      secs.push({ c: d[p], h: d[p + 1], r: d[p + 2], n, data });
    }
    if (s < 2) disk.trk[c * 2 + s] = secs;
  }
  return disk;
}
function diskFromUDI(d) {
  if (d.length < 16) throw new Error('повреждённый UDI');
  const cyls = d[9] + 1, sides = d[10] + 1, ext = (d[12] | (d[13] << 8) | (d[14] << 16) | (d[15] << 24)) >>> 0;
  const disk = { cyls, sides: 2, trk: [], dirty: false }; let p = 16 + ext;
  outer: for (let c = 0; c < cyls; c++) for (let s = 0; s < sides; s++) {
    if (p + 3 > d.length) break outer;
    const type = d[p], rawLen = d[p + 1] | (d[p + 2] << 8), t = d.subarray(p + 3, Math.min(d.length, p + 3 + rawLen));
    const tlen = t.length, cl = d.subarray(Math.min(d.length, p + 3 + rawLen), Math.min(d.length, p + 3 + rawLen + ((rawLen + 7) >> 3)));
    p += 3 + rawLen + ((rawLen + 7) >> 3);
    const secs = []; let last = null;
    if (type === 0) for (let i = 0; i + 1 < tlen; i++) {
      if (t[i] !== 0xA1 || !((cl[i >> 3] || 0) & (1 << (i & 7))) || t[i + 1] === 0xA1) continue;
      const m = t[i + 1];
      if (m === 0xFE && i + 5 < tlen) { last = { c: t[i + 2], h: t[i + 3], r: t[i + 4], n: t[i + 5] & 7, data: null }; i += 6; }
      else if ((m === 0xFB || m === 0xF8) && last && !last.data) { const len = 128 << last.n; last.data = new Uint8Array(len); last.data.set(t.subarray(i + 2, Math.min(tlen, i + 2 + len))); secs.push(last); i += 1 + len; last = null; }
    }
    if (s < 2) disk.trk[c * 2 + s] = secs;
  }
  return disk;
}
// TR-DOS logical sector (256 bytes) or null
function trdSec(disk, lsn) {
  const t = disk.trk[lsn >> 4]; if (!t) return null;
  const s = t.find(x => x.r === (lsn & 15) + 1 && x.data.length === 256);
  return s ? s.data : null;
}
function trdDir(disk) {
  const out = [];
  for (let i = 0; i < 128; i++) {
    const s = trdSec(disk, i >> 4); if (!s) break;
    const e = s.subarray((i & 15) * 16, (i & 15) * 16 + 16);
    if (e[0] === 0) break;
    if (e[0] === 1) continue;
    out.push({ name: e.slice(0, 8), type: e[8], start: e[9] | (e[10] << 8), len: e[11] | (e[12] << 8), secs: e[13] });
  }
  return out;
}
// A disk without "boot": add a tiny BASIC boot that starts the first program, so the game runs by itself.
function trdAddBoot(disk) {
  const dir = trdDir(disk), s8 = trdSec(disk, 8);
  if (!s8 || !dir.length) return null;
  const nm = e => String.fromCharCode.apply(null, e.name).replace(/\s+$/, '');
  if (dir.some(e => e.type === 0x42 && nm(e).toLowerCase() === 'boot')) return 'boot';
  const tgt = dir.find(e => e.type === 0x42) || dir.find(e => e.type === 0x43);
  if (!tgt) return null;
  const num = v => [...String(v)].map(c => c.charCodeAt(0)).concat([0x0E, 0, 0, v & 255, v >> 8, 0]);
  const line = (no, body) => [no >> 8, no & 255, (body.length + 1) & 255, (body.length + 1) >> 8, ...body, 0x0D];
  const q = [0x22, ...Array.from(tgt.name.subarray(0, nm(tgt).length || 1)), 0x22];
  const prog = tgt.type === 0x42 ? line(10, [0xF9, 0xC0, ...num(15619), 0x3A, 0xEA, 0x3A, 0xF7, ...q])
    : [...line(10, [0xF9, 0xC0, ...num(15619), 0x3A, 0xEA, 0x3A, 0xEF, ...q, 0xAF]), ...line(20, [0xF9, 0xC0, ...num(tgt.start)])];
  const free = s8[0xE5] | (s8[0xE6] << 8), cnt = s8[0xE4], lsn = s8[0xE1] + s8[0xE2] * 16;
  let slot = -1;
  for (let i = 0; i < 128; i++) { const s = trdSec(disk, i >> 4); if (!s) break; if (s[(i & 15) * 16] === 0) { slot = i; break; } }
  const dst = trdSec(disk, lsn);
  if (free < 1 || slot < 0 || !dst) return nm(tgt);
  dst.fill(0); dst.set(prog); dst.set([0x80, 0xAA, 10, 0], prog.length);
  const e = trdSec(disk, slot >> 4), o = (slot & 15) * 16;
  e.set([0x62, 0x6F, 0x6F, 0x74, 0x20, 0x20, 0x20, 0x20, 0x42, prog.length & 255, prog.length >> 8, prog.length & 255, prog.length >> 8, 1, lsn & 15, lsn >> 4], o);
  s8[0xE1] = (lsn + 1) & 15; s8[0xE2] = (lsn + 1) >> 4; s8[0xE4] = cnt + 1; s8[0xE5] = (free - 1) & 255; s8[0xE6] = (free - 1) >> 8;
  return nm(tgt);
}

function Beta(zx) {
  const wd = { disk: null, diskB: null };
  let cmd = 0, status = 0, track = 0, sector = 1, data = 0, cyl = 0, side = 0, drive = 0, intrq = 0, drq = 0, dir = 1;
  let mode = 0, buf = null, pos = 0, len = 0, multi = false, type1 = true, intrqAt = 0, idc = 0;
  let wt = null, lastIO = -1e9;
  const now = () => zx.rt ? zx.rt() : (zx.frameBase + zx.cpu.t);
  const dsk = () => drive === 0 ? wd.disk : drive === 1 ? wd.diskB : null;
  const done = () => { mode = 0; drq = 0; intrq = 1; };
  const tick = () => { if (intrqAt && now() >= intrqAt) { intrqAt = 0; intrq = 1; } };
  function find() {
    const d = dsk(); if (!d) return null;
    const t = d.trk[cyl * 2 + side]; if (!t) return null;
    for (const s of t) if (s.c === track && s.r === sector && (!(cmd & 2) || ((cmd >> 3) & 1) === s.h)) return s;
    return null;
  }
  function startRW(write) {
    const s = find();
    if (!s) { status |= dsk() ? 0x10 : 0x80; done(); return; }
    buf = s.data; pos = 0; len = buf.length; mode = write ? 2 : 1; drq = 1;
  }
  function crc16(bytes) { let c = 0xCDB4; for (const v of bytes) { c ^= v << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c; }
  function wtByte(v) {
    wt.n++;
    if (wt.left > 0) { if (wt.id) { wt.id.push(v); if (--wt.left === 0) { wt.cur = { c: wt.id[0], h: wt.id[1], r: wt.id[2], n: wt.id[3] & 7, data: null }; wt.id = null; } } else { wt.cur.data[wt.cur.data.length - wt.left] = v; if (--wt.left === 0) { wt.secs.push(wt.cur); wt.cur = null; } } }
    else if (v === 0xFE) { wt.id = []; wt.left = 4; }
    else if (v === 0xFB && wt.cur && !wt.cur.data) { wt.cur.data = new Uint8Array(128 << wt.cur.n); wt.left = wt.cur.data.length; }
    if (wt.n >= 6250) { const d = dsk(); if (d && wt.secs.length) { d.trk[cyl * 2 + side] = wt.secs; d.dirty = true; if (cyl >= d.cyls) d.cyls = cyl + 1; } wt = null; done(); }
  }
  wd.inp = function (reg) {
    tick(); lastIO = now();
    switch (reg) {
      case 0: {
        intrq = 0;
        if (type1) { let s = status; const d = dsk(); if (!d) s |= 0x80; else { s |= 0x20; if (cyl === 0) s |= 4; if (now() % 700000 < 14000) s |= 2; } if (intrqAt) s |= 1; return s; }
        return status | (mode ? 1 : 0) | (drq ? 2 : 0);
      }
      case 1: return track;
      case 2: return sector;
      case 3:
        if (mode === 1 && drq) {
          data = buf[pos++];
          if (pos >= len) { if (multi) { sector = (sector + 1) & 255; startRW(false); } else done(); }
        }
        return data;
      default: return (intrq ? 0x80 : 0) | (drq ? 0x40 : 0) | 0x3F;
    }
  };
  wd.outp = function (reg, v) {
    tick(); lastIO = now();
    switch (reg) {
      case 0:
        if ((v & 0xF0) === 0xD0) { mode = 0; drq = 0; intrqAt = 0; type1 = true; status = 0; intrq = (v & 0x0F) ? 1 : 0; wt = null; return; }
        cmd = v; status = 0; intrq = 0; drq = 0; mode = 0; intrqAt = 0; wt = null;
        if (!(v & 0x80)) {
          type1 = true;
          if (v < 0x10) { cyl = 0; track = 0; }
          else if (v < 0x20) { cyl = Math.max(0, Math.min(85, cyl + data - track)); dir = data >= track ? 1 : -1; track = data; }
          else { if (v >= 0x40) dir = (v & 0x20) ? -1 : 1; cyl = Math.max(0, Math.min(85, cyl + dir)); if (v & 0x10) track = (track + dir) & 255; }
          const d = dsk();
          if ((v & 4) && (!d || cyl >= d.cyls || !(d.trk[cyl * 2 + side] || []).length)) status |= 0x10;
          intrqAt = now() + 3000;
          return;
        }
        type1 = false;
        if (!dsk()) { status |= 0x80; done(); return; }
        switch (v & 0xF0) {
          case 0x80: case 0x90: multi = !!(v & 0x10); startRW(false); return;
          case 0xA0: case 0xB0: multi = !!(v & 0x10); startRW(true); return;
          case 0xC0: {
            const t = dsk().trk[cyl * 2 + side];
            if (!t || !t.length) { status |= 0x10; done(); return; }
            const s = t[idc++ % t.length], id = [s.c, s.h, s.r, s.n], c = crc16([0xFE, ...id]);
            buf = Uint8Array.from([...id, c >> 8, c & 255]); pos = 0; len = 6; mode = 1; drq = 1; multi = false; sector = s.c; return;
          }
          case 0xF0: mode = 3; drq = 1; wt = { n: 0, left: 0, id: null, cur: null, secs: [] }; return;
          default: status |= 0x10; done(); return;
        }
      case 1: track = v; return;
      case 2: sector = v; return;
      case 3:
        data = v;
        if (mode === 2 && drq) { buf[pos++] = v; const d = dsk(); if (d) d.dirty = true; if (pos >= len) { if (multi) { sector = (sector + 1) & 255; startRW(true); } else done(); } }
        else if (mode === 3 && wt) wtByte(v);
        return;
      default:
        drive = v & 3; side = (v & 0x10) ? 0 : 1;
        if (!(v & 4)) { mode = 0; drq = 0; intrq = 0; intrqAt = 0; status = 0; type1 = true; wt = null; }
    }
  };
  wd.reset = () => { cmd = 0; status = 0; track = 0; sector = 1; data = 0; cyl = 0; side = 0; drive = 0; intrq = 0; drq = 0; dir = 1; mode = 0; buf = null; pos = 0; len = 0; multi = false; type1 = true; intrqAt = 0; idc = 0; lastIO = -1e9; wt = null; };
  wd.getState = () => ({
    cmd, status, track, sector, data, cyl, side, drive, intrq, drq, dir,
    mode: mode === 3 ? 0 : mode,
    buf: (mode === 1 || mode === 2) && buf ? buf.slice() : null,
    pos, len, multi, type1, intrqAt, idc, lastIO
  });
  wd.setState = s => {
    if (!s) { wd.reset(); return; }
    cmd = s.cmd | 0; status = s.status | 0; track = s.track | 0; sector = s.sector | 0; data = s.data | 0;
    cyl = s.cyl | 0; side = s.side | 0; drive = s.drive | 0; intrq = s.intrq | 0; drq = s.drq | 0;
    dir = s.dir === -1 ? -1 : 1;
    mode = s.mode | 0; multi = !!s.multi; type1 = s.type1 !== false;
    intrqAt = s.intrqAt || 0; idc = s.idc | 0; lastIO = s.lastIO !== undefined ? s.lastIO : -1e9;
    wt = null;
    if (mode === 1 || mode === 2) {
      const sec = mode === 2 ? find() : null;
      buf = sec ? sec.data : (s.buf ? s.buf.slice() : null);
      pos = s.pos | 0; len = buf ? Math.min(s.len | 0, buf.length) : 0;
      if (!buf || pos >= len) { mode = 0; drq = 0; buf = null; pos = 0; len = 0; }
    } else {
      mode = 0; buf = null; pos = 0; len = 0;
    }
  };
  wd.busy = () => now() - lastIO < 150000;   // the program talked to the drive within the last two frames
  return wd;
}
if (typeof module !== 'undefined') module.exports = { Beta };
