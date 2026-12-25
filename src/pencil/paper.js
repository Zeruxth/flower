// The paper: its tooth, as a sheet of numbers.
//
// What makes a mark a coloured pencil's is the paper under it. The wax catches
// on the high points of the sheet and misses the low ones, so a light stroke
// is a scatter of specks and a hard one is nearly solid with a few pinholes
// left. All of that is one thing: how high the paper is at each point,
// against how hard the pencil is pressed there. So the sheet is kept as each
// point's *rank*, 0 (the deepest pit) to 1 (the highest grain), spread evenly:
// a pencil pressed at 0.6 then covers just the highest six tenths.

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
 * The sheet at `px` pixels to a CSS pixel, as RGBA bytes: the tooth's rank,
 * a slow unevenness of the sheet, and a fine noise of its own (the pencil's).
 */
export function makePaper(px) {
  const size = SHEET * px;
  const n = (cells) => Math.round(SHEET / cells);
  // a fine grain, clumped a little by a slower one, with the
  // faint upright rib of a sheet made on a mould
  const f = px > 1 ? 0.62 : 1;
  const a = layer(size, n(f), n(f), 11), b = layer(size, n(1.8 * f), n(2.2 * f), 23);
  const c = layer(size, n(6), n(9), 37), d = layer(size, n(64), n(64), 51);
  const e = layer(size, n(f), n(f), 71);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.42 + b[i] * 0.44 + c[i] * 0.14;
  // to its rank
  const BINS = 4096, count = new Uint32Array(BINS);
  for (let i = 0; i < h.length; i++) count[Math.min(BINS - 1, (h[i] * BINS) | 0)]++;
  const rank = new Float32Array(BINS);
  let sum = 0;
  for (let i = 0; i < BINS; i++) { rank[i] = (sum + count[i] * 0.5) / h.length; sum += count[i]; }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < h.length; i++) {
    out[i * 4] = rank[Math.min(BINS - 1, (h[i] * BINS) | 0)] * 255;
    out[i * 4 + 1] = d[i] * 255;
    out[i * 4 + 2] = e[i] * 255;
    out[i * 4 + 3] = 255;
  }
  return { size, data: out };
}
