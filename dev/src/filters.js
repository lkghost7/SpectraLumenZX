"use strict";
// Pixel-art scalers on 32-bit buffers (ABGR). src w*h → new Uint32Array.
function fScale2x(s, w, h, d) {
  d = d || new Uint32Array(w * h * 4); const W = w * 2;
  for (let y = 0; y < h; y++) {
    const yu = y > 0 ? y - 1 : y, yd = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const P = s[y * w + x], A = s[yu * w + x], D = s[yd * w + x], C = s[y * w + (x > 0 ? x - 1 : x)], B = s[y * w + (x < w - 1 ? x + 1 : x)];
      const o = y * 2 * W + x * 2;
      if (A !== D && C !== B) { d[o] = C === A ? A : P; d[o + 1] = A === B ? B : P; d[o + W] = D === C ? C : P; d[o + W + 1] = B === D ? D : P; }
      else d[o] = d[o + 1] = d[o + W] = d[o + W + 1] = P;
    }
  }
  return d;
}
function fScale3x(s, w, h, d) {
  d = d || new Uint32Array(w * h * 9); const W = w * 3;
  for (let y = 0; y < h; y++) {
    const yu = (y > 0 ? y - 1 : y) * w, ym = y * w, yd = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const xl = x > 0 ? x - 1 : x, xr = x < w - 1 ? x + 1 : x;
      const A = s[yu + xl], B = s[yu + x], C = s[yu + xr], D = s[ym + xl], E = s[ym + x], F = s[ym + xr], G = s[yd + xl], H = s[yd + x], I = s[yd + xr];
      const o = y * 3 * W + x * 3;
      if (B !== H && D !== F) {
        d[o] = D === B ? D : E; d[o + 1] = (D === B && E !== C) || (B === F && E !== A) ? B : E; d[o + 2] = B === F ? F : E;
        d[o + W] = (D === B && E !== G) || (D === H && E !== A) ? D : E; d[o + W + 1] = E; d[o + W + 2] = (B === F && E !== I) || (H === F && E !== C) ? F : E;
        d[o + 2 * W] = D === H ? D : E; d[o + 2 * W + 1] = (D === H && E !== I) || (H === F && E !== G) ? H : E; d[o + 2 * W + 2] = H === F ? F : E;
      } else { d[o] = d[o + 1] = d[o + 2] = d[o + W] = d[o + W + 1] = d[o + W + 2] = d[o + 2 * W] = d[o + 2 * W + 1] = d[o + 2 * W + 2] = E; }
    }
  }
  return d;
}
// xBR-style 2x (edge direction detection on a 21-pixel neighbourhood, 50% blends along detected diagonals)
function fXbr2x(s, w, h, d) {
  d = d || new Uint32Array(w * h * 4); const W = w * 2;
  const dist = (a, b) => {
    if (a === b) return 0;
    const r = (a & 255) - (b & 255), g = ((a >> 8) & 255) - ((b >> 8) & 255), bl = ((a >> 16) & 255) - ((b >> 16) & 255);
    const Y = 0.299 * r + 0.587 * g + 0.114 * bl, U = -0.169 * r - 0.331 * g + 0.5 * bl, V = 0.5 * r - 0.419 * g - 0.081 * bl;
    return Math.abs(Y) * 48 + Math.abs(U) * 7 + Math.abs(V) * 6;
  };
  const mix = (a, b) => (((a >>> 1) & 0x7F7F7F7F) + ((b >>> 1) & 0x7F7F7F7F) + (a & b & 0x01010101)) >>> 0;
  const px = (x, y) => s[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const E = s[y * w + x], o = y * 2 * W + x * 2;
    const B = px(x, y - 1), D = px(x - 1, y), F = px(x + 1, y), H = px(x, y + 1);
    if (B === E && D === E && F === E && H === E) { d[o] = d[o + 1] = d[o + W] = d[o + W + 1] = E; continue; }
    const A = px(x - 1, y - 1), C = px(x + 1, y - 1), G = px(x - 1, y + 1), I = px(x + 1, y + 1);
    const B1 = px(x, y - 2), D0 = px(x - 2, y), F4 = px(x + 2, y), H5 = px(x, y + 2);
    const A1 = px(x - 1, y - 2), C1 = px(x + 1, y - 2), A0 = px(x - 2, y - 1), G0 = px(x - 2, y + 1), C4 = px(x + 2, y - 1), I4 = px(x + 2, y + 1), G5 = px(x - 1, y + 2), I5 = px(x + 1, y + 2);
    const corner = (n1, n2, dg, a, b, e1, e2, c1, k1, k2, c2) => {
      if (E === n1 || E === n2) return E;
      const e = dist(E, a) + dist(E, b) + dist(dg, e1) + dist(dg, e2) + 4 * dist(n1, n2);
      const i = dist(n1, c1) + dist(n1, k1) + dist(n2, k2) + dist(n2, c2) + 4 * dist(E, dg);
      return e < i ? mix(E, dist(E, n2) <= dist(E, n1) ? n2 : n1) : E;
    };
    d[o + W + 1] = corner(H, F, I, C, G, H5, F4, D, I5, I4, B);
    d[o + 1] = corner(F, B, C, A, I, F4, B1, H, C4, C1, D);
    d[o] = corner(B, D, A, G, C, B1, D0, F, A1, A0, H);
    d[o + W] = corner(D, H, G, I, A, D0, H5, B, G0, G5, F);
  }
  return d;
}
const FILTERS = {
  // порядок = порядок в меню: «Без фильтра», затем все Lumen, затем остальные
  none: { n: 'Без фильтра', plan: () => ({ soft: 0 }) },
  // Билинейный на 100% и «линза» поверх готовой картинки: 50 — ровно как билинейный 100%,
  // 0 — экран на 40% темнее, 100 — на 40% светлее. Цвета эмулятора не трогаются: это CSS-фильтр яркости на экране.
  lumenvision: { n: 'Lumen Vision', par: 'lv', def: 50, min: 0, max: 100, step: 1, unit: '%',
    plan: v => ({ soft: 1, lens: 1 + 0.4 * (v - 50) / 50 }) },
  // на нуле эффекта нет совсем — ровно как без фильтра, дальше он плавно проявляется
  lumenclear: { n: 'Lumen Clear', par: 'lc', def: 40, min: 0, max: 100, step: 1, unit: '%',
    plan: v => v ? { f: [fScale2x, fScale2x], blend: v / 100, soft: v / 100 * 0.6, hv: true } : { soft: 0 } },
  lumenmix: { n: 'Lumen Mix', par: 'lx', def: 50, min: 0, max: 100, step: 1, unit: '%',
    plan: v => v ? { f: [fXbr2x, fScale2x], blend: v / 100, soft: v / 100 * 0.65, hv: true } : { soft: 0 } },
  bilinear: { n: 'Билинейный', par: 'bil', def: 50, min: 0, max: 100, step: 1, unit: '%', plan: v => ({ soft: v / 100 }) },
  scale: { n: 'Scale', par: 'sc', def: 2, min: 2, max: 4, step: 1, unit: '×',
    plan: v => ({ f: v === 3 ? [fScale3x] : v === 4 ? [fScale2x, fScale2x] : [fScale2x], soft: 0, hv: v >= 3 }) },
  xbr: { n: 'XBR', par: 'xb', def: 2, min: 2, max: 4, step: 2, unit: '×',
    plan: v => ({ f: v >= 4 ? [fXbr2x, fScale2x] : [fXbr2x], soft: 0, hv: true }) }
};
if (typeof module !== 'undefined') module.exports = { fScale2x, fScale3x, fXbr2x, FILTERS };
