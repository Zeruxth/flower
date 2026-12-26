// The paper: its tooth, as a sheet of numbers.
//
// What makes a mark a coloured pencil's is the paper under it. The wax catches
// on the high points of the sheet and misses the low ones, so a light stroke
// is a scatter of specks and a hard one is nearly solid with a few pinholes
// left. All of that is one thing: how high the paper is at each point,
// against how hard the pencil is pressed there. So the sheet is kept as each
// point's *rank*, 0 (the deepest pit) to 1 (the highest grain), spread evenly:
// a pencil pressed at 0.6 then covers just the highest six tenths.

import { clamp01 } from '../rng.js';

/** The sheet's size in CSS pixels; it repeats after that. */
export const SHEET = 512;

/** Smooth noise that repeats every `n` cells, on a size x size sheet. */
function layer(size, nx, ny, seed) {
  const g = new Float32Array(nx * ny);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    g[i] = ((s >>> 8) & 0xffff) / 65535;
  }
  const out = new Float32Array(size * size);
  const xi = new Int32Array(size), xj = new Int32Array(size), xf = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    const u = (x / size) * nx, i = Math.floor(u), f = u - i;
    xi[x] = i % nx; xj[x] = (i + 1) % nx; xf[x] = f * f * (3 - 2 * f);
  }
  for (let y = 0; y < size; y++) {
    const u = (y / size) * ny, i = Math.floor(u), f0 = u - i, f = f0 * f0 * (3 - 2 * f0);
    const a = (i % ny) * nx, b = ((i + 1) % ny) * nx;
    for (let x = 0; x < size; x++) {
      const p = g[a + xi[x]] + (g[a + xj[x]] - g[a + xi[x]]) * xf[x];
      const q = g[b + xi[x]] + (g[b + xj[x]] - g[b + xi[x]]) * xf[x];
      out[y * size + x] = p + (q - p) * f;
    }
  }
  return out;
}

/**
 * Rounded grain: noise with everything finer than `rx` by `ry` smoothed out of
 * it, and nothing of a grid left in it. Spread to about 0..1 round a half.
 */
function grains(size, rx, ry, seed, times) {
  let a = new Float32Array(size * size), b = new Float32Array(size * size);
  let s = seed >>> 0;
  for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; a[i] = ((s >>> 8) & 0xffff) / 65535 - 0.5; }
  // a running mean each way, `times` over: the more, the rounder
  const pass = (from, to, step, line, r) => {
    const w = r * 2 + 1;
    for (let l = 0; l < size; l++) {
      const o = l * line;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += from[o + ((k + size) % size) * step];
      for (let i = 0; i < size; i++) {
        to[o + i * step] = sum / w;
        sum += from[o + ((i + r + 1) % size) * step] - from[o + ((i - r + size) % size) * step];
      }
    }
  };
  for (let k = 0; k < times; k++) {
    if (rx > 0) { pass(a, b, 1, size, rx); [a, b] = [b, a]; }
    if (ry > 0) { pass(a, b, size, 1, ry); [a, b] = [b, a]; }
  }
  let v = 0;
  for (let i = 0; i < a.length; i++) v += a[i] * a[i];
  const k = 0.2 / Math.sqrt(v / a.length);
  for (let i = 0; i < a.length; i++) a[i] = 0.5 + a[i] * k;
  return a;
}

/**
 * The sheet at `px` pixels to a CSS pixel, as RGBA bytes: the tooth's rank,
 * a slow unevenness of the sheet, a fine noise of its own (the pencil's), and
 * how the light falls on it (128 is level), from the upper left.
 *
 * It is a drawing paper with a tooth to it: rounded grains one to three pixels
 * across, no two alike, a little longer upright than across, on the faint ribs
 * of the mould; big enough to be seen as paper, in the bare parts and through
 * the wax.
 */
export function makePaper(px) {
  const size = SHEET * px;
  const n = (cells) => Math.round(SHEET / cells);
  const a = grains(size, px > 1 ? 1 : 0, px > 1 ? 1 : 0, 11, 1), b = grains(size, 1, px > 1 ? 2 : 1, 23, px > 1 ? 2 : 1);
  const c = layer(size, n(8), n(11), 37), d = layer(size, n(64), n(64), 51);
  const e = layer(size, n(px > 1 ? 0.7 : 1), n(px > 1 ? 0.7 : 1), 71);
  const rib = layer(size, n(3.4), n(70), 83);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = clamp01(a[i] * 0.36 + b[i] * 0.38 + c[i] * 0.13 + rib[i] * 0.08 + e[i] * 0.05);
  // to its rank
  const BINS = 4096, count = new Uint32Array(BINS);
  for (let i = 0; i < h.length; i++) count[Math.min(BINS - 1, (h[i] * BINS) | 0)]++;
  const rank = new Float32Array(BINS);
  let sum = 0;
  for (let i = 0; i < BINS; i++) { rank[i] = (sum + count[i] * 0.5) / h.length; sum += count[i]; }
  const out = new Uint8Array(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      out[i * 4] = rank[Math.min(BINS - 1, (h[i] * BINS) | 0)] * 255;
      out[i * 4 + 1] = d[i] * 255;
      out[i * 4 + 2] = e[i] * 255;
      // (its slope, over a pixel and a half of the page either way)
      const slope = (at(x + px, y + px) - at(x - px, y - px)) * 0.7 + (at(x, y + px) - at(x, y - px)) * 0.3;
      out[i * 4 + 3] = Math.max(0, Math.min(255, 128 + slope * 300));
    }
  }
  return { size, data: out };
}
