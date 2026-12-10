"use strict";
// Z80 CPU. bus: {rd(a), wr(a,v), inp(port), outp(port,v), trap()}.
function Z80(bus) {
  const rd = bus.rd, wr = bus.wr;
  const R = new Uint8Array(8);   // B C D E H L - A
  const R2 = new Uint8Array(8);  // alternate set
  let f = 0xFF, f2 = 0xFF, ix = 0xFFFF, iy = 0xFFFF, sp = 0xFFFF, pc = 0;
  let ir = 0, r = 0, r7 = 0, iff1 = 0, iff2 = 0, im = 0, halted = 0, eip = 0, mode = 0;
  R[7] = 0xFF;
  const cpu = { t: 0, intLine: 0, trapPC: -1, beta: false, dos: false, hookTab: null, onHook: null };

  const SZ = new Uint8Array(256), SZP = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    let p = 0; for (let b = 0; b < 8; b++) p ^= (v >> b) & 1;
    SZ[v] = (v & 0xA8) | (v ? 0 : 0x40);
    SZP[v] = SZ[v] | (p ? 0 : 4);
  }
  const CYC = new Uint8Array([
    4,10,7,6,4,4,7,4, 4,11,7,6,4,4,7,4,
    8,10,7,6,4,4,7,4, 12,11,7,6,4,4,7,4,
    7,10,16,6,4,4,7,4, 7,11,16,6,4,4,7,4,
    7,10,13,6,11,11,10,4, 7,11,13,6,4,4,7,4,
    4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4,
    4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 7,7,7,7,7,7,4,7, 4,4,4,4,4,4,7,4,
    4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4,
    4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4, 4,4,4,4,4,4,7,4,
    5,10,10,10,10,11,7,11, 5,10,10,0,10,17,7,11,
    5,10,10,11,10,11,7,11, 5,4,10,11,10,4,7,11,
    5,10,10,19,10,11,7,11, 5,4,10,4,10,0,7,11,
    5,10,10,4,10,11,7,11, 5,6,10,4,10,4,7,11]);

  const fetch = () => { const v = rd(pc); pc = (pc + 1) & 0xFFFF; return v; };
  const fetch16 = () => { const v = rd(pc) | (rd((pc + 1) & 0xFFFF) << 8); pc = (pc + 2) & 0xFFFF; return v; };
  const rd16 = a => rd(a) | (rd((a + 1) & 0xFFFF) << 8);
  const wr16 = (a, v) => { wr(a, v & 255); wr((a + 1) & 0xFFFF, v >> 8); };
  const push = v => { sp = (sp - 1) & 0xFFFF; wr(sp, v >> 8); sp = (sp - 1) & 0xFFFF; wr(sp, v & 255); };
  const pop = () => { const v = rd(sp) | (rd((sp + 1) & 0xFFFF) << 8); sp = (sp + 2) & 0xFFFF; return v; };
  const HL = () => (R[4] << 8) | R[5];
  const BC = () => (R[0] << 8) | R[1];
  const DE = () => (R[2] << 8) | R[3];
  const getHX = () => mode === 0 ? (R[4] << 8) | R[5] : mode === 1 ? ix : iy;
  const setHX = v => { if (mode === 0) { R[4] = v >> 8; R[5] = v & 255; } else if (mode === 1) ix = v; else iy = v; };
  const addrHL = () => {
    if (mode === 0) return (R[4] << 8) | R[5];
    let d = fetch(); if (d > 127) d -= 256; cpu.t += 8;
    return ((mode === 1 ? ix : iy) + d) & 0xFFFF;
  };
  const getR = n => {
    if (mode !== 0) { if (n === 4) return (mode === 1 ? ix : iy) >> 8; if (n === 5) return (mode === 1 ? ix : iy) & 255; }
    return R[n];
  };
  const setR = (n, v) => {
    if (mode !== 0) {
      if (n === 4) { if (mode === 1) ix = (ix & 255) | (v << 8); else iy = (iy & 255) | (v << 8); return; }
      if (n === 5) { if (mode === 1) ix = (ix & 0xFF00) | v; else iy = (iy & 0xFF00) | v; return; }
    }
    R[n] = v;
  };
  const getRP = p => p === 0 ? (R[0] << 8) | R[1] : p === 1 ? (R[2] << 8) | R[3] : p === 2 ? getHX() : sp;
  const setRP = (p, v) => {
    if (p === 0) { R[0] = v >> 8; R[1] = v & 255; } else if (p === 1) { R[2] = v >> 8; R[3] = v & 255; }
    else if (p === 2) setHX(v); else sp = v;
  };
  const cond = y => {
    switch (y) {
      case 0: return !(f & 0x40); case 1: return (f & 0x40) !== 0;
      case 2: return !(f & 1); case 3: return (f & 1) !== 0;
      case 4: return !(f & 4); case 5: return (f & 4) !== 0;
      case 6: return !(f & 0x80); default: return (f & 0x80) !== 0;
    }
  };
  const alu = (y, v) => {
    const a = R[7]; let res;
    switch (y) {
      case 0: case 1: {
        res = a + v + (y === 1 ? f & 1 : 0);
        f = SZ[res & 255] | (res >> 8) | ((a ^ v ^ res) & 0x10) | (((a ^ res) & (v ^ res) & 0x80) >> 5);
        R[7] = res & 255; return;
      }
      case 2: case 3: {
        res = a - v - (y === 3 ? f & 1 : 0);
        f = SZ[res & 255] | ((res >> 8) & 1) | 2 | ((a ^ v ^ res) & 0x10) | (((a ^ v) & (a ^ res) & 0x80) >> 5);
        R[7] = res & 255; return;
      }
      case 4: R[7] = a & v; f = SZP[R[7]] | 0x10; return;
      case 5: R[7] = a ^ v; f = SZP[R[7]]; return;
      case 6: R[7] = a | v; f = SZP[R[7]]; return;
      default:
        res = a - v;
        f = (SZ[res & 255] & 0xD7) | (v & 0x28) | ((res >> 8) & 1) | 2 | ((a ^ v ^ res) & 0x10) | (((a ^ v) & (a ^ res) & 0x80) >> 5);
    }
  };
  const inc8 = v => { const x = (v + 1) & 255; f = (f & 1) | SZ[x] | ((x & 15) === 0 ? 0x10 : 0) | (x === 0x80 ? 4 : 0); return x; };
  const dec8 = v => { const x = (v - 1) & 255; f = (f & 1) | 2 | SZ[x] | ((x & 15) === 15 ? 0x10 : 0) | (x === 0x7F ? 4 : 0); return x; };
  const rot = (y, v) => {
    let c, x;
    switch (y) {
      case 0: c = v >> 7; x = ((v << 1) | c) & 255; break;
      case 1: c = v & 1; x = (v >> 1) | (c << 7); break;
      case 2: c = v >> 7; x = ((v << 1) | (f & 1)) & 255; break;
      case 3: c = v & 1; x = (v >> 1) | ((f & 1) << 7); break;
      case 4: c = v >> 7; x = (v << 1) & 255; break;
      case 5: c = v & 1; x = (v >> 1) | (v & 0x80); break;
      case 6: c = v >> 7; x = ((v << 1) | 1) & 255; break;
      default: c = v & 1; x = v >> 1;
    }
    f = SZP[x] | c; return x;
  };
  const bit = (n, v) => {
    const m = v & (1 << n);
    f = (f & 1) | 0x10 | (v & 0x28) | (m ? (n === 7 ? 0x80 : 0) : 0x44);
  };

  function execCB() {
    if (mode !== 0) {
      let d = fetch(); if (d > 127) d -= 256;
      const a = ((mode === 1 ? ix : iy) + d) & 0xFFFF;
      const op = fetch(), x = op >> 6, y = (op >> 3) & 7, z = op & 7;
      let v = rd(a);
      if (x === 1) { bit(y, v); f = (f & 0xD7) | ((a >> 8) & 0x28); cpu.t += 16; return; }
      cpu.t += 19;
      v = x === 0 ? rot(y, v) : x === 2 ? v & ~(1 << y) : v | (1 << y);
      wr(a, v); if (z !== 6) R[z] = v;
      return;
    }
    const op = fetch(), x = op >> 6, y = (op >> 3) & 7, z = op & 7;
    r = (r + 1) & 127;
    if (z === 6) {
      const a = (R[4] << 8) | R[5]; const v = rd(a);
      if (x === 1) { bit(y, v); cpu.t += 12; return; }
      cpu.t += 15;
      wr(a, x === 0 ? rot(y, v) : x === 2 ? v & ~(1 << y) : v | (1 << y));
      return;
    }
    cpu.t += 8;
    const v = R[z];
    if (x === 1) { bit(y, v); return; }
    R[z] = x === 0 ? rot(y, v) : x === 2 ? v & ~(1 << y) : v | (1 << y);
  }

  const IMT = [0, 0, 1, 2, 0, 0, 1, 2];
  function execED() {
    mode = 0;
    const op = fetch(), x = op >> 6, y = (op >> 3) & 7, z = op & 7;
    r = (r + 1) & 127;
    if (x === 1) {
      switch (z) {
        case 0: { const v = bus.inp((R[0] << 8) | R[1]); if (y !== 6) R[y] = v; f = (f & 1) | SZP[v]; cpu.t += 12; return; }
        case 1: bus.outp((R[0] << 8) | R[1], y === 6 ? 0 : R[y]); cpu.t += 12; return;
        case 2: {
          const hl = HL(), v = getRP(y >> 1), c = f & 1; let res;
          if (y & 1) {
            res = hl + v + c;
            f = ((res >> 16) & 1) | ((res >> 8) & 0xA8) | ((res & 0xFFFF) ? 0 : 0x40) | (((hl ^ v ^ res) >> 8) & 0x10) | (((hl ^ res) & (v ^ res) & 0x8000) >> 13);
          } else {
            res = hl - v - c;
            f = ((res >> 16) & 1) | 2 | ((res >> 8) & 0xA8) | ((res & 0xFFFF) ? 0 : 0x40) | (((hl ^ v ^ res) >> 8) & 0x10) | (((hl ^ v) & (hl ^ res) & 0x8000) >> 13);
          }
          R[4] = (res >> 8) & 255; R[5] = res & 255; cpu.t += 15; return;
        }
        case 3: { const a = fetch16(); if (y & 1) setRP(y >> 1, rd16(a)); else wr16(a, getRP(y >> 1)); cpu.t += 20; return; }
        case 4: { const v = R[7]; R[7] = 0; alu(2, v); cpu.t += 8; return; }
        case 5: pc = pop(); iff1 = iff2; cpu.t += 14; return;
        case 6: im = IMT[y]; cpu.t += 8; return;
        default:
          switch (y) {
            case 0: ir = R[7]; cpu.t += 9; return;
            case 1: r = R[7] & 127; r7 = R[7] & 128; cpu.t += 9; return;
            case 2: R[7] = ir; f = (f & 1) | SZ[R[7]] | (iff2 ? 4 : 0); cpu.t += 9; return;
            case 3: R[7] = (r & 127) | r7; f = (f & 1) | SZ[R[7]] | (iff2 ? 4 : 0); cpu.t += 9; return;
            case 4: { const a = HL(), v = rd(a); wr(a, ((R[7] << 4) | (v >> 4)) & 255); R[7] = (R[7] & 0xF0) | (v & 15); f = (f & 1) | SZP[R[7]]; cpu.t += 18; return; }
            case 5: { const a = HL(), v = rd(a); wr(a, ((v << 4) | (R[7] & 15)) & 255); R[7] = (R[7] & 0xF0) | (v >> 4); f = (f & 1) | SZP[R[7]]; cpu.t += 18; return; }
            default: cpu.t += 8; return;
          }
      }
    }
    if (op === 0xFB && bus.slt) { bus.slt(R[7], HL()); cpu.t += 8; return; }
    if (x === 2 && z <= 3 && y >= 4) {
      const dir = (y & 1) ? -1 : 1, rep = y >= 6;
      let hl = HL(), bc = BC();
      cpu.t += 16;
      switch (z) {
        case 0: {
          const v = rd(hl), de = DE(); wr(de, v);
          const de2 = (de + dir) & 0xFFFF; R[2] = de2 >> 8; R[3] = de2 & 255;
          hl = (hl + dir) & 0xFFFF; bc = (bc - 1) & 0xFFFF;
          const n = v + R[7];
          f = (f & 0xC1) | (bc ? 4 : 0) | (n & 8) | ((n & 2) ? 0x20 : 0);
          if (rep && bc) { pc = (pc - 2) & 0xFFFF; cpu.t += 5; }
          break;
        }
        case 1: {
          const v = rd(hl), a = R[7], res = (a - v) & 255, hf = (a ^ v ^ res) & 0x10;
          hl = (hl + dir) & 0xFFFF; bc = (bc - 1) & 0xFFFF;
          const n = res - (hf ? 1 : 0);
          f = (f & 1) | 2 | hf | (bc ? 4 : 0) | (res & 0x80) | (res ? 0 : 0x40) | (n & 8) | ((n & 2) ? 0x20 : 0);
          if (rep && bc && res) { pc = (pc - 2) & 0xFFFF; cpu.t += 5; }
          break;
        }
        case 2: {
          const v = bus.inp(bc); wr(hl, v);
          const b = (R[0] - 1) & 255; hl = (hl + dir) & 0xFFFF; bc = (b << 8) | R[1];
          const k = v + ((R[1] + dir) & 255);
          f = SZ[b] | ((v & 0x80) >> 6) | (k > 255 ? 0x11 : 0) | (SZP[(k & 7) ^ b] & 4);
          if (rep && b) { pc = (pc - 2) & 0xFFFF; cpu.t += 5; }
          break;
        }
        default: {
          const v = rd(hl), b = (R[0] - 1) & 255; bc = (b << 8) | R[1];
          bus.outp(bc, v); hl = (hl + dir) & 0xFFFF;
          const k = v + (hl & 255);
          f = SZ[b] | ((v & 0x80) >> 6) | (k > 255 ? 0x11 : 0) | (SZP[(k & 7) ^ b] & 4);
          if (rep && b) { pc = (pc - 2) & 0xFFFF; cpu.t += 5; }
        }
      }
      R[4] = hl >> 8; R[5] = hl & 255; R[0] = bc >> 8; R[1] = bc & 255;
      return;
    }
    cpu.t += 8;
  }

  function exec(op) {
    cpu.t += CYC[op];
    const x = op >> 6, y = (op >> 3) & 7, z = op & 7;
    if (x === 1) {
      if (op === 0x76) { halted = 1; return; }
      if (z === 6) { R[y] = rd(addrHL()); return; }
      if (y === 6) { wr(addrHL(), R[z]); return; }
      setR(y, getR(z)); return;
    }
    if (x === 2) { alu(y, z === 6 ? rd(addrHL()) : getR(z)); return; }
    if (x === 0) {
      switch (z) {
        case 0:
          switch (y) {
            case 0: return;
            case 1: { const a = R[7]; R[7] = R2[7]; R2[7] = a; const g = f; f = f2; f2 = g; return; }
            case 2: { const d = fetch(); R[0] = (R[0] - 1) & 255; if (R[0]) { pc = (pc + (d > 127 ? d - 256 : d)) & 0xFFFF; cpu.t += 5; } return; }
            case 3: { const d = fetch(); pc = (pc + (d > 127 ? d - 256 : d)) & 0xFFFF; return; }
            default: { const d = fetch(); if (cond(y - 4)) { pc = (pc + (d > 127 ? d - 256 : d)) & 0xFFFF; cpu.t += 5; } return; }
          }
        case 1:
          if (y & 1) {
            const hl = getHX(), v = getRP(y >> 1), res = hl + v;
            f = (f & 0xC4) | ((res >> 16) & 1) | ((res >> 8) & 0x28) | (((hl ^ v ^ res) >> 8) & 0x10);
            setHX(res & 0xFFFF);
          } else setRP(y >> 1, fetch16());
          return;
        case 2:
          switch (y) {
            case 0: wr(BC(), R[7]); return;
            case 1: R[7] = rd(BC()); return;
            case 2: wr(DE(), R[7]); return;
            case 3: R[7] = rd(DE()); return;
            case 4: wr16(fetch16(), getHX()); return;
            case 5: setHX(rd16(fetch16())); return;
            case 6: wr(fetch16(), R[7]); return;
            default: R[7] = rd(fetch16()); return;
          }
        case 3: { const p = y >> 1; setRP(p, (getRP(p) + ((y & 1) ? -1 : 1)) & 0xFFFF); return; }
        case 4: if (y === 6) { const a = addrHL(); wr(a, inc8(rd(a))); } else setR(y, inc8(getR(y))); return;
        case 5: if (y === 6) { const a = addrHL(); wr(a, dec8(rd(a))); } else setR(y, dec8(getR(y))); return;
        case 6:
          if (y === 6) {
            if (mode === 0) wr(HL(), fetch());
            else { let d = fetch(); if (d > 127) d -= 256; cpu.t += 5; wr(((mode === 1 ? ix : iy) + d) & 0xFFFF, fetch()); }
          } else setR(y, fetch());
          return;
        default: {
          let a = R[7], c;
          switch (y) {
            case 0: a = ((a << 1) | (a >> 7)) & 255; f = (f & 0xC4) | (a & 0x29); break;
            case 1: c = a & 1; a = (a >> 1) | (c << 7); f = (f & 0xC4) | c | (a & 0x28); break;
            case 2: c = a >> 7; a = ((a << 1) | (f & 1)) & 255; f = (f & 0xC4) | c | (a & 0x28); break;
            case 3: c = a & 1; a = (a >> 1) | ((f & 1) << 7); f = (f & 0xC4) | c | (a & 0x28); break;
            case 4: {
              let add = 0; c = f & 1; let h;
              if ((f & 0x10) || (a & 15) > 9) add = 6;
              if (c || a > 0x99) add |= 0x60;
              if (a > 0x99) c = 1;
              if (f & 2) { h = (f & 0x10) && (a & 15) < 6; a = (a - add) & 255; }
              else { h = (a & 15) > 9; a = (a + add) & 255; }
              f = (f & 2) | c | SZP[a] | (h ? 0x10 : 0); break;
            }
            case 5: a ^= 255; f = (f & 0xC5) | 0x12 | (a & 0x28); break;
            case 6: f = (f & 0xC4) | 1 | (a & 0x28); break;
            default: f = (f & 0xC4) | ((f & 1) ? 0x10 : 1) | (a & 0x28);
          }
          R[7] = a; return;
        }
      }
    }
    switch (z) {
      case 0: if (cond(y)) { pc = pop(); cpu.t += 6; } return;
      case 1:
        if (!(y & 1)) { const v = pop(); if (y === 6) { R[7] = v >> 8; f = v & 255; } else setRP(y >> 1, v); return; }
        switch (y >> 1) {
          case 0: pc = pop(); return;
          case 1: for (let k = 0; k < 6; k++) { const v = R[k]; R[k] = R2[k]; R2[k] = v; } return;
          case 2: pc = getHX(); return;
          default: sp = getHX(); return;
        }
      case 2: { const a = fetch16(); if (cond(y)) pc = a; return; }
      case 3:
        switch (y) {
          case 0: pc = fetch16(); return;
          case 1: execCB(); return;
          case 2: bus.outp((R[7] << 8) | fetch(), R[7]); return;
          case 3: R[7] = bus.inp((R[7] << 8) | fetch()); return;
          case 4: { const v = rd16(sp); wr16(sp, getHX()); setHX(v); return; }
          case 5: { let v = R[2]; R[2] = R[4]; R[4] = v; v = R[3]; R[3] = R[5]; R[5] = v; return; }
          case 6: iff1 = iff2 = 0; return;
          default: iff1 = iff2 = 1; eip = 1; return;
        }
      case 4: { const a = fetch16(); if (cond(y)) { push(pc); pc = a; cpu.t += 7; } return; }
      case 5:
        if (!(y & 1)) { push(y === 6 ? (R[7] << 8) | f : getRP(y >> 1)); return; }
        if (y === 1) { const a = fetch16(); push(pc); pc = a; return; }
        if (y === 5) execED();
        return;
      case 6: alu(y, fetch()); return;
      default: push(pc); pc = y * 8;
    }
  }

  function step() {
    const e = eip;
    let op = fetch(); r = (r + 1) & 127; mode = 0;
    let pfx = 0;
    while ((op === 0xDD || op === 0xFD) && ++pfx < 64) { mode = op === 0xDD ? 1 : 2; cpu.t += 4; op = fetch(); r = (r + 1) & 127; }
    exec(op);
    if (e) eip = 0;
  }
  function irq() {
    halted = 0; iff1 = iff2 = 0; r = (r + 1) & 127;
    push(pc);
    if (im === 2) { pc = rd16((ir << 8) | 0xFF); cpu.t += 19; } else { pc = 0x38; cpu.t += 13; }
  }
  cpu.run = function (limit) {
    // Сторож: за один кадр нельзя сделать больше шагов, чем влезает тактов.
    // Если игра попала в петлю, из которой нет выхода, кадр прерывается,
    // а окно остаётся живым — вместо зависания программы.
    let budget = ((limit - cpu.t) >> 1) + 4096;
    while (cpu.t < limit) {
      if (--budget < 0) { cpu.stuck = true; return; }
      if (cpu.intLine && iff1 && !eip) irq();
      if (halted) {
        const n = cpu.intLine && iff1 ? 1 : ((limit - cpu.t + 3) >> 2);
        cpu.t += n * 4; r = (r + n) & 127; continue;
      }
      if (cpu.beta) { if (cpu.dos) { if (pc >= 0x4000) bus.dos(false); } else if ((pc & 0xFF00) === 0x3D00) bus.dos(true); }
      if (pc === cpu.trapPC && bus.trap()) continue;
      if (cpu.hookTab !== null) { cpu.ipc = pc; if (cpu.hookTab[pc] && cpu.onHook(pc, limit)) continue; }   // Plus-профили: такт игры и вызовы рисования
      step();
    }
  };
  cpu.step = step;
  cpu.getB = () => R[0];
  cpu.getState = () => ({
    a: R[7], f, b: R[0], c: R[1], d: R[2], e: R[3], h: R[4], l: R[5],
    a_: R2[7], f_: f2, b_: R2[0], c_: R2[1], d_: R2[2], e_: R2[3], h_: R2[4], l_: R2[5],
    ix, iy, sp, pc, i: ir, r: (r & 127) | r7, iff1, iff2, im, halted, eip, t: cpu.t
  });
  cpu.setState = s => {
    const g = (k, d) => s[k] === undefined ? d : s[k];
    R[7] = g('a', R[7]); f = g('f', f); R[0] = g('b', R[0]); R[1] = g('c', R[1]); R[2] = g('d', R[2]); R[3] = g('e', R[3]); R[4] = g('h', R[4]); R[5] = g('l', R[5]);
    R2[7] = g('a_', R2[7]); f2 = g('f_', f2); R2[0] = g('b_', R2[0]); R2[1] = g('c_', R2[1]); R2[2] = g('d_', R2[2]); R2[3] = g('e_', R2[3]); R2[4] = g('h_', R2[4]); R2[5] = g('l_', R2[5]);
    ix = g('ix', ix); iy = g('iy', iy); sp = g('sp', sp); pc = g('pc', pc); ir = g('i', ir);
    if (s.r !== undefined) { r = s.r & 127; r7 = s.r & 128; }
    iff1 = g('iff1', iff1) ? 1 : 0; iff2 = g('iff2', iff2) ? 1 : 0; im = g('im', im); halted = g('halted', halted) ? 1 : 0;
    eip = g('eip', 0); if (s.t !== undefined) cpu.t = s.t;
  };
  cpu.reset = () => {
    pc = 0; ir = 0; r = 0; r7 = 0; iff1 = iff2 = 0; im = 0; halted = 0; eip = 0; sp = 0xFFFF; R[7] = 0xFF; f = 0xFF; cpu.t = 0;
  };
  return cpu;
}
if (typeof module !== 'undefined') module.exports = { Z80 };
