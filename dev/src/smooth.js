"use strict";
// Extra frames between the emulated ones.
// The emulator only has the finished picture, so motion is estimated from the picture itself:
// 8x8 blocks are matched against the previous frame (coarse search at half size, then a 1-pixel refine),
// and the in-between picture is the nearer real frame with every block moved part of the way.
// Colours are never mixed in "move" mode, so Spectrum colours stay exact.
function Smoother(W, H) {
  const BS = 8, BX = (W / BS) | 0, BY = (H / BS) | 0, hw = W >> 1, hh = H >> 1;
  const prev = new Uint32Array(W * H), cur = new Uint32Array(W * H), out = new Uint32Array(W * H);
  const fp = new Uint8Array(W * H), fc = new Uint8Array(W * H), lp = new Uint8Array(hw * hh), lc = new Uint8Array(hw * hh);
  const mvx = new Int16Array(BX * BY), mvy = new Int16Array(BX * BY);
  let have = 0, cut = true, needEst = false;
  const S = { mvx, mvy, BX, BY, out, prev, cur, moved: 0 };

  function lumFull(src, d) { for (let i = 0; i < W * H; i++) { const v = src[i]; d[i] = ((v & 255) * 77 + ((v >> 8) & 255) * 150 + ((v >> 16) & 255) * 29) >> 8; } }
  function lumHalf(f, d) { for (let y = 0; y < hh; y++) { const o = y * hw, i0 = 2 * y * W; for (let x = 0; x < hw; x++) { const i = i0 + 2 * x; d[o + x] = (f[i] + f[i + 1] + f[i + W] + f[i + W + 1]) >> 2; } } }

  function estimate() {
    lumFull(prev, fp); lumFull(cur, fc); lumHalf(fp, lp); lumHalf(fc, lc);
    let total = 0, moved = 0;
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
      const hx = bx * 4, hy = by * 4;
      let best = 1 << 30, bdx = 0, bdy = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {   // coarse: +-8 px at full size
        let sad = (Math.abs(dx) + Math.abs(dy)) * 5;
        for (let y = 0; y < 4 && sad < best; y++) {
          const sy = hy + y + dy; if (sy < 0 || sy >= hh) { sad = 1 << 30; break; }
          const a = (hy + y) * hw + hx, b = sy * hw + hx + dx;
          for (let x = 0; x < 4; x++) { const sx = hx + x + dx; sad += Math.abs(lc[a + x] - (sx < 0 || sx >= hw ? 0 : lp[b + x])); }
        }
        if (sad < best) { best = sad; bdx = dx; bdy = dy; }
      }
      const px = bx * BS, py = by * BS;
      let bb = 1 << 30, rx = 0, ry = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {   // refine within 1 px, and test standing still
        const tx = bdx * 2 + dx, ty = bdy * 2 + dy;
        let sad = (Math.abs(tx) + Math.abs(ty)) * 6;
        for (let y = 0; y < BS && sad < bb; y++) {
          const sy = py + y + ty; if (sy < 0 || sy >= H) { sad = 1 << 30; break; }
          const a = (py + y) * W + px, b = sy * W + px + tx;
          for (let x = 0; x < BS; x++) { const sx = px + x + tx; sad += Math.abs(fc[a + x] - (sx < 0 || sx >= W ? 0 : fp[b + x])); }
        }
        if (sad < bb) { bb = sad; rx = tx; ry = ty; }
      }
      let z = 0;
      for (let y = 0; y < BS; y++) { const a = (py + y) * W + px; for (let x = 0; x < BS; x++) z += Math.abs(fc[a + x] - fp[a + x]); }
      if (z <= bb) { rx = 0; ry = 0; bb = z; }                              // a still block stays still
      const i = by * BX + bx; mvx[i] = rx; mvy[i] = ry; total += bb; if (rx || ry) moved++;
    }
    S.moved = moved;
    cut = total > BX * BY * BS * BS * 26;   // whole picture changed (new screen, flash) → show real frames
  }

  const acc = new Uint32Array(W * H); let accOn = false;
  S.push = fb => { prev.set(cur); cur.set(fb); if (have < 2) have++; needEst = true; };
  S.reset = () => { have = 0; cut = true; S.moved = 0; accOn = false; };
  // Mixing: every displayed frame the picture steps a little towards the newest one.
  // Still parts snap to the exact colour, so they stay sharp.
  // strength 10..100 %: how much of the trail is kept. 100 % = longest trail.
  S.trail = strength => {
    if (!have) return null;
    if (!accOn) { acc.set(cur); accOn = true; return acc; }
    const a = Math.max(6, Math.round(256 * Math.pow(0.5, Math.max(5, strength) / 25)));
    for (let i = 0; i < W * H; i++) {
      const c = cur[i], p = acc[i];
      if (c === p) continue;
      const cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255;
      let r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
      const dr = cr - r, dg = cg - g, db = cb - b;
      r += dr > 0 ? ((dr * a + 255) >> 8) : ((dr * a) >> 8);
      g += dg > 0 ? ((dg * a + 255) >> 8) : ((dg * a) >> 8);
      b += db > 0 ? ((db * a + 255) >> 8) : ((db * a) >> 8);
      acc[i] = (cr - r < 3 && r - cr < 3 && cg - g < 3 && g - cg < 3 && cb - b < 3 && b - cb < 3)
        ? c : (0xFF000000 | r | (g << 8) | (b << 16));
    }
    return acc;
  };
  // t: 0 = previous real frame, 1 = current one. Returns the picture to show.
  S.frame = (t, blend) => {
    if (have < 2) return cur;
    if (needEst && !blend) { estimate(); needEst = false; }
    if (blend) {
      if (t <= 0.02) return prev; if (t >= 0.98) return cur;
      const k = Math.round(t * 256), j = 256 - k;
      for (let i = 0; i < W * H; i++) {
        const a = prev[i], b = cur[i];
        out[i] = 0xFF000000 | ((((a & 255) * j + (b & 255) * k) >> 8) & 255)
          | (((((a >> 8) & 255) * j + ((b >> 8) & 255) * k) >> 8) & 255) << 8
          | (((((a >> 16) & 255) * j + ((b >> 16) & 255) * k) >> 8) & 255) << 16;
      }
      return out;
    }
    if (cut || !S.moved) return t < 0.5 ? prev : cur;
    const back = t >= 0.5, src = back ? cur : prev, k = back ? (1 - t) : -t;
    for (let by = 0; by < BY; by++) for (let bx = 0; bx < BX; bx++) {
      const i = by * BX + bx, ox = Math.round(mvx[i] * k), oy = Math.round(mvy[i] * k), px = bx * BS, py = by * BS;
      for (let y = 0; y < BS; y++) {
        let sy = py + y + oy; sy = sy < 0 ? 0 : sy >= H ? H - 1 : sy;
        const d = (py + y) * W + px, s = sy * W;
        for (let x = 0; x < BS; x++) { let sx = px + x + ox; sx = sx < 0 ? 0 : sx >= W ? W - 1 : sx; out[d + x] = src[s + sx]; }
      }
    }
    return out;
  };
  return S;
}
if (typeof module !== 'undefined') module.exports = { Smoother };
