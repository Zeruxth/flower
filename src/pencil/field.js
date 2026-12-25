// The small things of a place, stroke by stroke: grass, and the flowers in it.
//
// Most of the world is drawn from a flat picture of it (LAY in pencil.js), an
// area at a time. These are not areas. A blade of grass is one stroke, pulled
// up from the ground; a small flower is five petals of a stroke or two each
// round a dab of another colour. So they are drawn here, from the same lists
// the flat picture draws them from, straight in the page's own pixels (y up).
//
// What stands in front of them is asked of the picture when they are drawn
// (STROKE_VS): a flower's place in it is a colour nothing else has, and is
// gone where something covers it; a blade's root is hidden if what is there is
// much nearer than it is.

import { makeRng, clamp } from '../rng.js';
import { nightPencil, pencilFor, linear } from './box.js';
import { Hand, Part, petal, dab, FLOATS, FLOWERS, nearest } from './drawn.js';

const srgb = (c) => c.map((v) => clamp(v, 0, 1) ** (1 / 2.2));
const hueOf = ([r, g, b]) => {
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (d < 0.02) return 0;
  const h = mx === r ? (g - b) / d : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

/** A white flower is the paper, shaded in lavender. */
const WHITE = { light: '#fdfbf4', base: '#f4eedd', deep: '#bcb8d6', line: '#8f8ab8' };
/** Grass: bottle green to yellow, and where there is no lawn, the dry sort. */
const GRASS = ['#2c4a20', '#3d6424', '#5c8228', '#35551f', '#a9bf34', '#22401f'];
const DRY = ['#6f7a2c', '#8f8a34', '#56652a', '#b89a3c', '#4a5a28'];

export class Field {
  constructor() { this.inks = new Map(); this.night = -1; }

  ink(name, make, night) {
    if (night !== this.night) { this.inks.clear(); this.night = night; }
    let v = this.inks.get(name);
    if (!v) {
      v = Object.fromEntries(Object.entries(make()).map(([k, c]) => [k, srgb(nightPencil(linear(c), night))]));
      this.inks.set(name, v);
    }
    return v;
  }

  /** Every blade and flower in view, as strokes on the page. */
  strokes(sk) {
    const v = sk.viewNow, w = sk.world, night = w.night || 0;
    const h = new Hand(null);
    const toHex = (c) => '#' + srgb(c).map((q) => Math.round(q * 255).toString(16).padStart(2, '0')).join('');
    let at = 0;
    for (const it of w.items) {
      if (it.tufts) {
        const lawn = !w.place.water && w.place.underwater === undefined && !DRY_PLACES.has(w.kind);
        const greens = lawn ? GRASS : DRY;
        it.tufts.forEach((t, i) => {
          const s = v.s(t.z);
          if (!s) return;
          const x = v.X(t.x, s), y = -v.Y(t.y, s), full = t.h * s * 1.35;
          // (the nearest are drawn shorter than they stand, or they are bars across the picture)
          const hp = full < 34 ? full : 34 + (full - 34) * 0.35;
          if (hp < 3 || x < -hp || x > v.W + hp || y > hp || y < -v.H - hp) return;
          const r = h.rng = makeRng(((t.x * 13) | 0) * 7 + ((t.z * 3) | 0));
          const tone = Math.floor(r() * greens.length);
          const from = h.count;
          const n = t.leans.length + (hp > 14 ? 4 : 1);
          for (let b = 0; b < n; b++) {
            const lean = b < t.leans.length ? t.leans[b] : (r() - 0.5) * 1.5;
            const L = hp * (0.7 + r() * 0.5), x0 = x + (r() - 0.5) * hp * 0.22;
            const c = this.ink('g' + ((tone + (r() < 0.35 ? 1 + b : 0)) % greens.length) + lawn, () => ({ c: greens[(tone + (r() < 0.35 ? 1 + b : 0)) % greens.length] }), night).c;
            h.curve([x0, y - 1], [x0 + Math.sin(lean) * L * 0.42, y + Math.cos(lean) * L * 0.58], [x0 + Math.sin(lean) * L * 0.98, y + Math.cos(lean) * L * 0.92],
              clamp(hp * 0.13, 1.7, 5), c, 0.96, 0.6);
          }
          mark(h, from, -Math.max(1e-3, sk.nearOf(it.z)));
        });
      }
      if (it.flowers) {
        for (const f of it.flowers) {
          at++;
          const s = v.s(f.z);
          if (!s) continue;
          const x = v.X(f.x, s), y0 = -v.Y(f.g, s), y = -v.Y(f.top, s), R = f.s * s;
          if (R < 1.4 || x < -R * 2 || x > v.W + R * 2 || y < -v.H - R * 2 || y0 > R * 2) continue;
          const r = h.rng = makeRng(((f.x * 11) | 0) * 5 + ((f.z * 7) | 0));
          const name = f.petal.rgb.join();
          const p = pencilFor(f.petal.rgb), e = pencilFor(f.eye.rgb);
          const pale = Math.min(...srgb(p)) > 0.72;
          const inks = this.ink(name, () => {
            if (pale) return WHITE;
            const q = nearest(FLOWERS, hueOf(srgb(p)));
            const hx = (c) => '#' + c.map((u) => Math.round(u * 255).toString(16).padStart(2, '0')).join('');
            return { light: hx(q.light), base: toHex(p), deep: hx(q.deep), line: hx(q.line) };
          }, night);
          const eye = this.ink('e' + f.eye.rgb.join(), () => ({ c: toHex(e), d: '#8a4a1e' }), night);
          const green = this.ink('stem', () => ({ c: GRASS[1] }), night).c;
          let from = h.count;
          if (y - y0 > R * 0.6) {
            h.curve([x, y0], [x + (r() - 0.5) * R * 0.5, (y + y0) / 2], [x, y - R * 0.5], clamp(R * 0.16, 1.6, 4), green, 1, 0.9);
            mark(h, from, -Math.max(1e-3, sk.nearOf(it.z)));
          }
          from = h.count;
          const turn = 0.31 + (r() - 0.5) * 0.5;
          const pt = (a, k) => [x + Math.cos(a) * k * R, y + Math.sin(a) * k * R * 0.94];
          for (let k = 0; k < 5; k++) {
            const a = turn + (k / 5) * Math.PI * 2 + (r() - 0.5) * 0.12;
            if (R > 13) {
              petal(h, new Part(pt(a, 0.16), pt(a + 0.05, 0.6), pt(a, 1.04), R * 0.33, 1.3, 0.55), inks, { deep: 0.55, line: 0.4, stray: false, bare: 0.6 });
            } else if (R > 5) {
              const c = r() < 0.3 ? inks.light : inks.base;
              for (const o of [-0.17, 0.17]) h.curve(pt(a + o, 0.38), pt(a + o * 1.3, 0.7), pt(a + o * 1.1, 0.96), clamp(R * 0.32, 2, 4.4), o > 0 ? inks.base : c, 1, 0.85);
              h.curve(pt(a, 0.3), pt(a, 0.44), pt(a, 0.6), clamp(R * 0.18, 1.6, 2.6), inks.deep, 0.9, 0.5);
            } else h.curve(pt(a, 0.4), pt(a, 0.6), pt(a, 0.85), clamp(R * 0.6, 1.5, 3), k % 2 ? inks.base : inks.light, 1, 0.9);
          }
          if (R > 13) {
            // its heart: a round of the light one, and dots of the dark about it
            for (let k = 0; k < 6; k++) dab(h, pt(k * 2.4, 0.055 * Math.sqrt(k)), k * 1.3, R * 0.17, clamp(R * 0.15, 2.4, 8), eye.c, 1);
            for (let k = 0; k < 9; k++) dab(h, pt(k * 0.698 + r() * 0.3, 0.17 + r() * 0.05), r() * 3, clamp(R * 0.05, 1, 4), clamp(R * 0.055, 1.5, 3), eye.d, 0.95);
          } else if (R > 3) {
            for (let k = 0; k < 2; k++) dab(h, pt(k * 2.4, 0.05), r() * 3, clamp(R * 0.24, 1.5, 4), clamp(R * 0.24, 2, 4), eye.c, 1);
          }
          mark(h, from, 0);
        }
      }
    }
    return new Float32Array(h.out);
  }
}
const DRY_PLACES = new Set([1, 5]);

/** How each stroke since `from` is to be asked for: a nearness (negative), or by its flower's place in the picture (0). */
function mark(h, from, ask) {
  for (let i = from; i < h.count; i++) { h.out[i * FLOATS + 12] = ask - 1; h.out[i * FLOATS + 13] = ask - 0.5; }
}
