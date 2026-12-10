"use strict";
// ZX Spectrum 48K / 128K: memory, ULA picture (per scanline), keyboard, Kempston, beeper, AY-3-8912, tape input.
// Key ids: row*5+bit, rows: 0 CAPS Z X C V | 1 A S D F G | 2 Q W E R T | 3 1 2 3 4 5 | 4 0 9 8 7 6 | 5 P O I U Y | 6 ENTER L K J H | 7 SPACE SYM M N B
const ZX_KEYS = ['CAPS','Z','X','C','V','A','S','D','F','G','Q','W','E','R','T','1','2','3','4','5','0','9','8','7','6','P','O','I','U','Y','ENTER','L','K','J','H','SPACE','SYM','M','N','B'];
const ZX_KEY_ID = {}; ZX_KEYS.forEach((n, i) => ZX_KEY_ID[n] = i);

function AY(rate, clock) {
  const VOL = [0, 0.0137, 0.0205, 0.0291, 0.0423, 0.0618, 0.0847, 0.1369, 0.1691, 0.2647, 0.3527, 0.4499, 0.5704, 0.6873, 0.8482, 1];
  const MASK = [255, 15, 255, 15, 255, 15, 31, 255, 31, 31, 31, 255, 255, 15, 255, 255];
  const ay = { regs: new Uint8Array(16), sel: 0 };
  const cnt = [0, 0, 0], out = [0, 0, 0];
  let ncnt = 0, rng = 1, nout = 1, ecnt = 0, epos = 0, eatt = 0, ehold = 1, evol = 0;
  let tickAcc = 0, hl = 0, hr = 0;
  const ticksPerSample = clock / 8 / rate;
  const wT = [], wR = [], wV = [];
  ay.active = false;
  function apply(rg, v) {
    v &= MASK[rg]; ay.regs[rg] = v;
    if (rg === 13) { epos = 0; ehold = 0; ecnt = 0; eatt = (v & 4) ? 1 : 0; evol = eatt ? 0 : 15; }
  }
  ay.write = (t, v) => { if (ay.sel < 16) { wT.push(t); wR.push(ay.sel); wV.push(v); ay.active = true; } };
  ay.read = () => ay.sel < 16 ? ay.regs[ay.sel] : 0xFF;
  ay.flush = () => { for (let k = 0; k < wT.length; k++) apply(wR[k], wV[k]); wT.length = wR.length = wV.length = 0; };
  ay.setRegs = (regs, sel) => { for (let k = 0; k < 16; k++) apply(k, regs[k]); ay.sel = sel & 15; ay.active = true; };
  ay.reset = () => { ay.flush(); for (let k = 0; k < 16; k++) apply(k, 0); ay.regs[7] = 0xFF; ay.sel = 0; ehold = 1; evol = 0; ay.active = false; };
  // adds n samples to L/R; tps = T-states per sample
  ay.render = (L, Rr, n, tps, gain) => {
    if (!ay.active) { wT.length = wR.length = wV.length = 0; return; }
    const rg = ay.regs; let wi = 0;
    for (let s = 0; s < n; s++) {
      const tEnd = (s + 1) * tps;
      while (wi < wT.length && wT[wi] < tEnd) { apply(wR[wi], wV[wi]); wi++; }
      const pa = Math.max(1, rg[0] | (rg[1] << 8)), pb = Math.max(1, rg[2] | (rg[3] << 8)), pc = Math.max(1, rg[4] | (rg[5] << 8));
      const pn = 2 * Math.max(1, rg[6]), pe = 2 * Math.max(1, rg[11] | (rg[12] << 8));
      const mix = rg[7];
      const ta = (mix & 1) !== 0, tb = (mix & 2) !== 0, tc = (mix & 4) !== 0, na = (mix & 8) !== 0, nb = (mix & 16) !== 0, nc = (mix & 32) !== 0;
      let sa = 0, sb = 0, sc = 0, ticks = 0;
      tickAcc += ticksPerSample;
      while (tickAcc >= 1) {
        tickAcc -= 1; ticks++;
        if (++cnt[0] >= pa) { cnt[0] = 0; out[0] ^= 1; }
        if (++cnt[1] >= pb) { cnt[1] = 0; out[1] ^= 1; }
        if (++cnt[2] >= pc) { cnt[2] = 0; out[2] ^= 1; }
        if (++ncnt >= pn) { ncnt = 0; const b = (rng ^ (rng >> 3)) & 1; rng = (rng >> 1) | (b << 16); nout = rng & 1; }
        if (++ecnt >= pe) {
          ecnt = 0;
          if (!ehold) {
            const sh = rg[13];
            if (++epos > 15) {
              if (!(sh & 8)) { ehold = 1; evol = 0; }
              else if (sh & 1) { ehold = 1; evol = (sh & 4) ? 15 : 0; if (sh & 2) evol ^= 15; }
              else { if (sh & 2) eatt ^= 1; epos = 0; evol = eatt ? 0 : 15; }
            } else evol = eatt ? epos : 15 - epos;
          }
        }
        if ((out[0] || ta) && (nout || na)) sa += VOL[(rg[8] & 16) ? evol : rg[8] & 15];
        if ((out[1] || tb) && (nout || nb)) sb += VOL[(rg[9] & 16) ? evol : rg[9] & 15];
        if ((out[2] || tc) && (nout || nc)) sc += VOL[(rg[10] & 16) ? evol : rg[10] & 15];
      }
      if (ticks) { const k = gain / ticks; sa *= k; sb *= k; sc *= k; hl = sa + sb * 0.7 + sc * 0.3; hr = sa * 0.3 + sb * 0.7 + sc; }
      L[s] += hl; Rr[s] += hr;
    }
    while (wi < wT.length) { apply(wR[wi], wV[wi]); wi++; }
    wT.length = wR.length = wV.length = 0;
  };
  ay.getState = () => ({ regs: Array.from(ay.regs), sel: ay.sel });
  return ay;
}

function Spectrum(roms, rate) {
  const zx = { model: 48, frameNo: 0, video: true, sound: true, muteAy: false, sfxMix: null, tape: null, beep1x: false, beep1xBase: 0, beep1xReal: 0 };
  const ram = []; for (let k = 0; k < 32; k++) ram.push(new Uint8Array(16384));   // 32 pages = up to 512K (Pentagon)
  let ramMask = 7, cpuK = 1;
  let rom48 = roms.r48, rom0 = roms.r128.subarray(0, 16384), rom1 = roms.r128.subarray(16384, 32768);
  const romDos = roms.trdos; let beta = null; zx.pent = false; zx.slt = null;
  const dummy = new Uint8Array(16384);
  const rdp = [rom48, ram[5], ram[2], ram[0]], wrp = [dummy, ram[5], ram[2], ram[0]];
  let p7ffd = 0, scr = ram[5];
  let FRAME = 69888, TL = 224, LINES = 312, FIRST = 64, CLOCK = 3500000;
  let border = 7, lastFE = 0, flash = 0;
  const keys = new Uint8Array(8);
  zx.keys = keys; zx.kempston = 0; zx.ram = ram;
  zx.fb = new Uint32Array(320 * 240);
  const PAL = new Uint32Array(16);
  for (let k = 0; k < 16; k++) {
    const v = k & 8 ? 0xFF : 0xD0;
    PAL[k] = 0xFF000000 | ((k & 1) ? v << 16 : 0) | ((k & 2) ? v : 0) | ((k & 4) ? v << 8 : 0);
  }
  // loader detection
  let ldT = 0, ldB = 0; zx.ldCount = 0; zx.frameBase = 0;
  // which keyboard rows / joystick port the program reads (for automatic controls)
  zx.rowReads = new Uint32Array(8); zx.kempReads = 0; zx.multiReads = 0;

  function page() {
    if (zx.model === 48) { rdp[0] = rom48; rdp[3] = wrp[3] = ram[0]; scr = ram[5]; }
    else { rdp[0] = (p7ffd & 16) ? rom1 : rom0; rdp[3] = wrp[3] = ram[((p7ffd & 7) | ((p7ffd >> 3) & 0x18)) & ramMask]; scr = ram[(p7ffd & 8) ? 7 : 5]; }
    if (cpu.dos) rdp[0] = romDos;
  }
  const ay = AY(rate, 1773400); zx.ay = ay;

  // ---- sound ----
  let nS = 0, tps = 1, sCarry = 0, beepLv = 0, beepT = 0, spkLv = 0, tapeLv = 0;
  const SBUF = Math.ceil(rate / 49) + 64;   // one frame of samples at any sound-card rate (was fixed 2048: silence above ~100 kHz)
  const acc = new Float32Array(SBUF);
  zx.audioL = new Float32Array(SBUF); zx.audioR = new Float32Array(SBUF); zx.audioN = 0;
  let dcxL = 0, dcyL = 0, dcxR = 0, dcyR = 0;
  const DCK = 1 - 72 / rate;
  function beepUpdate(t) {
    if (t > FRAME) t = FRAME;
    if (t <= beepT) return;
    if (beepLv !== 0) {
      const a = beepT / tps, b = t / tps; let i = a | 0, j = b | 0;
      if (j >= nS) j = nS - 1;
      if (i >= j) acc[j] += beepLv * (b - a);
      else { acc[i] += beepLv * (i + 1 - a); for (let k = i + 1; k < j; k++) acc[k] += beepLv; acc[j] += beepLv * (b - j); }
    }
    beepT = t;
  }
  function frameSoundStart() {
    const spf = rate * FRAME / CLOCK + sCarry;
    nS = Math.min(spf | 0, SBUF - 2); sCarry = spf - (spf | 0); tps = FRAME / nS; beepT = 0;
    acc.fill(0, 0, nS + 1);
  }
  function frameSoundEnd() {
    beepUpdate(FRAME);
    const L = zx.audioL, R = zx.audioR;
    for (let s = 0; s < nS; s++) { const v = acc[s] * 0.42; L[s] = v; R[s] = v; }
    if (!zx.muteAy) ay.render(L, R, nS, tps, 0.26); else ay.flush();
    if (zx.sfxMix) zx.sfxMix(L, R, nS, rate);
    for (let s = 0; s < nS; s++) {
      let x = L[s]; dcyL = x - dcxL + DCK * dcyL; dcxL = x; L[s] = dcyL;
      x = R[s]; dcyR = x - dcxR + DCK * dcyR; dcxR = x; R[s] = dcyR;
    }
    if (dcyL !== dcyL || dcyR !== dcyR) { dcxL = dcyL = dcxR = dcyR = 0; L.fill(0, 0, nS); R.fill(0, 0, nS); }   // never let a bad sample poison the filter
    zx.audioN = nS;
  }

  // ---- bus ----
  let wrHook = null;   // Plus-профили: запись в экран (адрес, новое значение; старое ещё в памяти)
  zx.setWrHook = f => { wrHook = f || null; };
  const bus = {
    rd: a => rdp[a >> 14][a & 0x3FFF],
    wr: (a, v) => { if (wrHook !== null && a >= 0x4000 && a < 0x5B00) wrHook(a, v); wrp[a >> 14][a & 0x3FFF] = v; },
    inp: port => {
      if (cpu.dos && beta && (port & 3) === 3) { const p = port & 0xFF; return beta.inp((p & 0x80) ? 4 : (p >> 5) & 3); }
      if ((port & 0x00FF) === 0xDF) {
        zx.mouseReads++; zx.mouseFrame = zx.frameNo;
        const km = zx.kempMouse;
        if (!(port & 0x0100)) return km ? km.buttons : 0xFF;
        if ((port & 0x0500) === 0x0100) return km ? km.x : 128;
        if ((port & 0x0500) === 0x0500) return km ? km.y : 96;
      }
      if (!(port & 1)) {
        let v = 0x1F; const hi = port >> 8, sel = ~hi & 255;
        for (let row = 0; row < 8; row++) if (!(hi & (1 << row))) v &= ~keys[row];
        if (sel && !(sel & (sel - 1))) zx.rowReads[31 - Math.clz32(sel)]++; else zx.multiReads++;
        const now = rt(), b = cpu.getB(), d = (b - ldB) & 255;
        if (now - ldT < 1500 && (d === 1 || d === 255)) zx.ldCount++;
        ldT = now; ldB = b;
        let ear;
        const tp = zx.tape;
        if (tp && tp.playing) { tp.sync(now); ear = tp.level; } else ear = zx.idleEarHigh || (lastFE & 0x10) ? 1 : 0;
        return v | 0xA0 | (ear << 6);
      }
      if ((port & 0xE0) === 0) { zx.kempReads++; return zx.kempston; }
      if ((port & 0xC002) === 0xC000) return ay.read();
      // floating bus: attribute byte while the ULA draws the paper
      const rtt = cpu.t / cpuK, line = ((rtt / TL) | 0) - FIRST, col = rtt % TL;
      if (line >= 0 && line < 192 && col < 128) return scr[0x1800 + ((line >> 3) << 5) + (col >> 2)];
      return 0xFF;
    },
    outp: (port, v) => {
      if (cpu.dos && beta && (port & 3) === 3) { const p = port & 0xFF; beta.outp((p & 0x80) ? 4 : (p >> 5) & 3, v); return; }
      if (!(port & 1)) {
        border = v & 7;
        const lv = ((v & 0x10) ? 1 : 0) + ((v & 8) ? 0 : 0.08);
        if (lv !== spkLv) { if (zx.sound) beepUpdate(zx.beep1x ? zx.beep1xReal + (cpu.t - zx.beep1xBase) : cpu.t / cpuK); spkLv = lv; beepLv = spkLv + tapeLv; }
        lastFE = v;
      }
      if (zx.model === 128 && (port & 0x8002) === 0 && !(p7ffd & 0x20)) { p7ffd = v; page(); }
      if ((port & 0xC002) === 0xC000) ay.sel = v & 0x1F;
      else if ((port & 0xC002) === 0x8000) ay.write(cpu.t / cpuK, v);
    },
    trap: () => zx.onTrap ? zx.onTrap() : false,
    dos: on => { if (on && !zx.romIs48()) return; cpu.dos = on; page(); },
    // SLT snapshots: ED FB loads level A to address HL
    slt: (lvl, addr) => { const d = zx.slt && zx.slt[lvl]; if (d) for (let k = 0; k < d.length; k++) wrp[((addr + k) & 0xFFFF) >> 14][(addr + k) & 0x3FFF] = d[k]; }
  };
  const cpu = Z80(bus); zx.cpu = cpu; zx.bus = bus;
  const rt = () => zx.frameBase + cpu.t / cpuK;   // real 3.5 MHz T-states (tape, disk, loader detection)
  zx.rt = rt;
  // tape signal is heard through the speaker (absT = moment of the edge)
  zx.tapeEdge = (absT, level) => { if (zx.sound) beepUpdate(Math.max(0, absT - zx.frameBase)); tapeLv = level ? 0.22 : 0; beepLv = spkLv + tapeLv; };
  zx.tapeQuiet = () => { if (tapeLv) { tapeLv = 0; beepLv = spkLv; } };

  // ---- picture ----
  function renderLine(L) {
    const y = L - (FIRST - 24);
    if (y < 0 || y >= 240) return;
    const fb = zx.fb; let o = y * 320; const bc = PAL[border];
    const py = y - 24;
    if (py < 0 || py >= 192) { fb.fill(bc, o, o + 320); return; }
    fb.fill(bc, o, o + 32); fb.fill(bc, o + 288, o + 320); o += 32;
    let pa = ((py & 0xC0) << 5) | ((py & 7) << 8) | ((py & 0x38) << 2), aa = 0x1800 + ((py >> 3) << 5);
    for (let c = 0; c < 32; c++) {
      let bits = scr[pa++]; const at = scr[aa++];
      let ink = (at & 7) | ((at & 0x40) >> 3), pap = ((at >> 3) & 7) | ((at & 0x40) >> 3);
      if ((at & 0x80) && flash) { const x = ink; ink = pap; pap = x; }
      const ci = PAL[ink], cp = PAL[pap];
      fb[o] = bits & 0x80 ? ci : cp; fb[o + 1] = bits & 0x40 ? ci : cp; fb[o + 2] = bits & 0x20 ? ci : cp; fb[o + 3] = bits & 0x10 ? ci : cp;
      fb[o + 4] = bits & 8 ? ci : cp; fb[o + 5] = bits & 4 ? ci : cp; fb[o + 6] = bits & 2 ? ci : cp; fb[o + 7] = bits & 1 ? ci : cp;
      o += 8;
    }
  }

  zx.frame = function () {
    flash = (zx.frameNo >> 4) & 1;
    if (zx.sound) frameSoundStart();
    cpu.intLine = 1; cpu.run(32 * cpuK); cpu.intLine = 0;
    const tp = zx.tape, ts = zx.sound && tp && tp.sound;
    if (!cpu.stuck) {
      if (zx.video || ts) { for (let L = 0; L < LINES; L++) { cpu.run((L + 1) * TL * cpuK); if (cpu.stuck) break; if (ts && tp.playing) tp.sync(rt()); if (zx.video) renderLine(L); } }
      else cpu.run(FRAME * cpuK);
    }
    if (zx.sound) frameSoundEnd(); else ay.flush();
    const stuck = cpu.stuck;
    if (stuck) { cpu.stuck = false; zx.stuck = true; }
    cpu.t = stuck ? 0 : Math.max(0, cpu.t - FRAME * cpuK); zx.frameBase += FRAME; zx.frameNo++;
  };

  zx.setModel = function (m, pent) {
    zx.model = m; zx.pent = !!pent && m === 128;
    if (m === 48) { FRAME = 69888; TL = 224; LINES = 312; FIRST = 64; CLOCK = 3500000; }
    else if (zx.pent) { FRAME = 71680; TL = 224; LINES = 320; FIRST = 80; CLOCK = 3500000; }
    else { FRAME = 70908; TL = 228; LINES = 311; FIRST = 63; CLOCK = 3546900; }
    zx.fps = CLOCK / FRAME; zx.clock = CLOCK;
  };
  // usr0: 128K machine started straight in 48 BASIC with paging still open
  zx.reset = function (model, usr0, pent) {
    zx.setModel(model, pent); cpu.dos = false; cpu.beta = false; zx.slt = null; if (beta) { beta.reset(); beta.disk = null; beta.diskB = null; }
    zx.idleEarHigh = false; zx.stuck = false; zx.muteAy = false; zx.sfxMix = null; zx.beep1x = false; zx.beep1xBase = 0; zx.beep1xReal = 0;
    zx.frameBase = 0; zx.frameNo = 0; ldT = 0; ldB = 0; zx.ldCount = 0;
    zx.rowReads.fill(0); zx.kempReads = 0; zx.multiReads = 0; zx.mouseReads = 0; zx.mouseFrame = -9999; sCarry = 0; beepT = 0;
    rom48 = roms.r48; rom0 = roms.r128.subarray(0, 16384); rom1 = roms.r128.subarray(16384, 32768);
    for (const p of ram) p.fill(0);
    zx.setCpu(zx.wantCpu || 1); ramMask = (zx.wantRam >= 512 && model === 128) ? 31 : (zx.wantRam >= 256 && model === 128) ? 15 : 7; zx.ramKb = (ramMask + 1) * 16;
    p7ffd = (model === 128 && usr0) ? 0x10 : 0; page();
    cpu.reset(); ay.reset(); keys.fill(0); zx.kempston = 0; zx.kempMouse = null;
    border = 7; lastFE = 0; beepLv = 0; spkLv = 0; tapeLv = 0;
  };
  zx.setCpu = k => { cpuK = Math.max(1, Math.min(16, k || 1)); zx.cpuK = cpuK; };
  zx.setRam = kb => { ramMask = kb >= 512 ? 31 : kb >= 256 ? 15 : 7; zx.ramKb = (ramMask + 1) * 16; page(); };
  zx.insertDisk = (disk, drv) => { if (!beta) beta = Beta(zx); if (drv === 1) beta.diskB = disk; else beta.disk = disk; cpu.beta = true; zx.beta = beta; };
  zx.hasDisk = () => !!(beta && beta.disk);
  // .rom file: 16K replaces the 48K ROM, 32K replaces both 128K ROMs
  zx.setRom = d => { if (d.length >= 32768) { rom0 = d.subarray(0, 16384); rom1 = d.subarray(16384, 32768); } else { const r = new Uint8Array(16384); r.set(d.subarray(0, 16384)); rom48 = r; } page(); };
  zx.getBorder = () => border; zx.PAL = PAL;
  zx.get7ffd = () => p7ffd;
  zx.romIs48 = () => zx.model === 48 || (p7ffd & 16) !== 0;
  zx.setBorder = v => { border = v & 7; };
  zx.mem = a => rdp[a >> 14][a & 0x3FFF];
  zx.poke = (a, v) => { wrp[a >> 14][a & 0x3FFF] = v; };
  zx.readScr = dst => { dst.set(scr.subarray(0, 6912)); return dst; };
  // snapshot: {model, cpu, border, p7ffd, pages:[8 x Uint8Array|undefined], ay:{regs,sel}}
  zx.applySnapshot = function (s) {
    zx.reset(s.model, false, s.pent);
    if (s.ramMask !== undefined) { ramMask = s.ramMask; zx.ramKb = (ramMask + 1) * 16; }
    for (let k = 0; k < s.pages.length && k < ram.length; k++) if (s.pages[k]) ram[k].set(s.pages[k].subarray(0, 16384));
    if (s.model === 128) { p7ffd = s.p7ffd | 0; page(); }
    cpu.setState(s.cpu); cpu.t = 0;
    border = s.border & 7;
    if (s.ay) ay.setRegs(s.ay.regs, s.ay.sel);
    if (s.slt) zx.slt = s.slt;
  };
  zx.saveState = () => ({
    model: zx.model, pent: zx.pent, cpu: cpu.getState(), border, p7ffd, lastFE, ramMask, pages: ram.map((p, k) => k > ramMask || (zx.model === 48 && k !== 0 && k !== 2 && k !== 5) ? undefined : p.slice()), ay: ay.getState(), slt: zx.slt,
    dos: cpu.dos, disk: beta ? beta.disk : null, diskB: beta ? beta.diskB : null, betaSt: beta && beta.getState ? beta.getState() : null, rom: [rom48, rom0, rom1],
    ayActive: ay.active, muteAy: zx.muteAy, sfxMix: zx.sfxMix, frameNo: zx.frameNo, frameBase: zx.frameBase, cpuK: zx.cpuK, idleEarHigh: zx.idleEarHigh,
    beep1x: zx.beep1x, beep1xBase: zx.beep1xBase, beep1xReal: zx.beep1xReal,
    kempMouse: zx.kempMouse && {...zx.kempMouse}
  });
  zx.loadState = s => {
    zx.applySnapshot(s); cpu.t = s.cpu.t || 0; lastFE = s.lastFE | 0; ay.active = !!s.ayActive;
    if (s.frameBase !== undefined) zx.frameBase = s.frameBase;
    if (s.frameNo !== undefined) zx.frameNo = s.frameNo;
    if (s.cpuK !== undefined) zx.setCpu(s.cpuK);
    zx.idleEarHigh = s.idleEarHigh === true;
    zx.muteAy = !!s.muteAy; zx.sfxMix = s.sfxMix || null;
    zx.beep1x = !!s.beep1x; zx.beep1xBase = s.beep1xBase || 0; zx.beep1xReal = s.beep1xReal || 0;
    zx.kempMouse = s.kempMouse ? {...s.kempMouse} : null;
    if (s.rom) { rom48 = s.rom[0]; rom0 = s.rom[1]; rom1 = s.rom[2]; }
    if (s.disk) zx.insertDisk(s.disk, 0);
    if (s.diskB) zx.insertDisk(s.diskB, 1);
    if (beta && s.betaSt && beta.setState) beta.setState(s.betaSt);
    cpu.dos = !!(s.dos && beta); page();
  };
  zx.setKey = (id, on) => { if (id === undefined || id === null || id < 0 || id >= 40) return; const row = (id / 5) | 0, m = 1 << (id % 5); if (on) keys[row] |= m; else keys[row] &= ~m; };
  zx.reset(48, false);
  return zx;
}
if (typeof module !== 'undefined') module.exports = { Spectrum, AY, ZX_KEYS, ZX_KEY_ID };
