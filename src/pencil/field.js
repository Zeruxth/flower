// The small things of a place, stroke by stroke: grass, and the flowers in it.
//
// Most of the world is drawn from a flat picture of it (LAY in pencil.js), an
// area at a time. These are not areas. A blade of grass is one stroke, pulled
// up from the ground; a flower in it is a few pressed dabs that make a poppy, a
// daisy, a tulip or a cornflower from where you stand, and close to it a few
// more. So they are drawn here, from the same lists the flat picture draws them from, straight in the page's own pixels (y up).
//
// What stands in front of them is asked of the picture when they are drawn
// (STROKE_VS): a flower's place in it is a colour nothing else has, and is
// gone where something covers it; a blade's root is hidden if what is there is
// much nearer than it is.

import { makeRng, clamp } from '../rng.js';
import { nightPencil, pencilFor, linear } from './box.js';
import { Hand, dab, FLOATS, FLOWERS, nearest } from './drawn.js';

const srgb = (c) => c.map((v) => clamp(v, 0, 1) ** (1 / 2.2));
const hueOf = ([r, g, b]) => {
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (d < 0.02) return 0;
  const h = mx === r ? (g - b) / d : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

/** A white flower is the paper, shaded in lavender. */
const WHITE = { light: '#fffdf6', base: '#fbf6e9', deep: '#c4bfdf', line: '#8f8ab8' };
/** Grass: bottle green to yellow, and where there is no lawn, the dry sort. */
const GRASS = ['#2c4a20', '#3d6424', '#5c8228', '#35551f', '#a9bf34', '#22401f'];
const DRY = ['#6f7a2c', '#8f8a34', '#56652a', '#b89a3c', '#4a5a28'];

/** How big a flower at the edge of the field is drawn (its radius on the page): the nearest are not let grow into the subject. */
export const flowerSize = (R) => (R < 15 ? R : 15 + (R - 15) * 0.34);

/** Which flower each colour is: they come up in kinds, as in a field. */
const kindOf = (rgb, pale) => {
  if (pale) return 'daisy';
  const h = hueOf(srgb(rgb));
  return h < 16 || h > 350 ? 'poppy' : h < 45 ? 'daisy' : h < 80 ? 'cup' : h < 290 ? 'corn' : 'cup';
};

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

  /** Every blade and flower in view `v`, as strokes on the page. */
  strokes(sk, v) {
    const w = sk.world, night = w.night || 0;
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
          const x = v.X(f.x, s), y0 = -v.Y(f.g, s), y = -v.Y(f.top, s), R = flowerSize(f.s * s);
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
          const eye = this.ink('e' + f.eye.rgb.join(), () => ({ c: toHex(e), d: '#8a3a1e', y: '#ffcf1c' }), night);
          const green = this.ink('stem', () => ({ c: GRASS[1] }), night).c;
          const kind = kindOf(p, pale);
          let from = h.count;
          if (y - y0 > R * 0.6) {
            h.curve([x + (r() - 0.5) * 2, y0], [x + (r() - 0.5) * R * 0.9, (y + y0) / 2], [x, y - R * 0.4], clamp(R * 0.14, 1.6, 3.4), green, 1, 0.9);
            mark(h, from, -Math.max(1e-3, sk.nearOf(it.z)));
          }
          from = h.count;
          const one = () => { const k = r(); return pale ? (k < 0.55 ? inks.base : inks.deep) : k < 0.55 ? inks.base : k < 0.80 ? inks.deep : inks.light; };
          const tilt = 0.55 + r() * 0.4, turn = r() * 6.3, up = (r() - 0.5) * 0.7;
          const pt = (a, k) => [x + Math.cos(a) * k * R, y + Math.sin(a) * k * R * tilt];
          const pen = clamp(R * 0.30, 1.7, 8.5);
          if (R < 4.5) {
            for (let k = 0; k < 3; k++) dab(h, pt(turn + k * 2.1, 0.42), 1.1 + (r() - 0.5) * 1.6, R * 0.7, clamp(R * 0.55, 1.5, 2.6), k ? inks.base : one(), 1);
            if (kind === 'daisy' || r() < 0.3) dab(h, [x, y], 0.4, 1, 1.7, eye.c, 1);
          } else if (kind === 'cup') {
            // a tulip: three or four upright strokes
            const n = R > 11 ? 4 : 3, main = r() < 0.7 ? inks.base : inks.deep;
            for (let k = 0; k < n; k++) {
              const v = (k / (n - 1) - 0.5) * 2, l = up * 0.5;
              h.curve([x + v * R * 0.12, y - R * 0.62], [x + v * R * 0.62 + l * R * 0.3, y - R * 0.1], [x + v * R * 0.42 + l * R, y + R * (0.62 + r() * 0.34)], pen * (1.1 + r() * 0.35), r() < 0.7 ? main : one(), 1, 0.75);
            }
            if (R > 8) h.curve([x - R * 0.1, y - R * 0.55], [x - R * 0.2, y - R * 0.1], [x - R * 0.1, y + R * 0.3], pen * 0.6, inks.deep, 0.95, 0.5);
          } else if (kind === 'poppy') {
            // broad dabs that lean on each other, and a dark eye
            const n = R > 16 ? 13 : R > 10 ? 9 : 5, main = r() < 0.6 ? inks.base : inks.deep;
            for (let k = 0; k < n; k++) {
              const a = turn + k * 2.4, q = 0.16 + 0.42 * Math.sqrt((k + 0.5) / n);
              dab(h, pt(a, q), 1.1 + (r() - 0.5) * 1.1, R * (0.55 + r() * 0.4), pen * 1.35, r() < 0.72 ? main : one(), 1);
            }
            if (r() < 0.7) for (let k = 0; k < 3; k++) dab(h, pt(r() * 6.3, 0.13), r() * 3, R * 0.12, clamp(R * 0.13, 1.6, 3), inks.line, 1);
          } else {
            // a daisy's rays or a cornflower's: single strokes out from the middle, some longer, one or two missing
            const n = Math.round((kind === 'daisy' ? 8 : 7) + r() * 2 + (R > 11 ? 3 : 0));
            for (let k = 0; k < n; k++) {
              if (r() < 0.08) continue;
              const a = turn + ((k + (r() - 0.5) * 0.7) / n) * 6.283, L = 0.78 + r() * 0.32;
              h.curve(pt(a, 0.2), pt(a + (r() - 0.5) * 0.3, L * 0.6), pt(a, L), pen * (kind === 'daisy' ? 0.80 : 0.95) * (0.85 + r() * 0.35), one(), 0.98, 0.7);
            }
            if (kind === 'daisy') for (let k = 0; k < 3; k++) dab(h, [x + (r() - 0.5) * R * 0.16, y + (k - 1) * R * 0.09], 1.0, R * 0.2, clamp(R * 0.17, 2, 4), pale ? eye.y : eye.d, 1);
            else for (let k = 0; k < 4; k++) dab(h, pt(r() * 6.3, 0.14), r() * 3, R * 0.14, clamp(R * 0.12, 1.6, 2.8), inks.line, 1);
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
