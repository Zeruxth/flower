// The plant, drawn in coloured pencil: every stroke of it.
//
// The world's strokes are worked out from a flat picture (pencil.js); the
// plant is the subject, and is drawn the way somebody would draw it: quickly,
// with a blunt point, and with as few marks as will do. A petal is two or
// three pressed strokes from the middle out, that stop where they stop. It is
// not a shape: nothing goes round it, nothing is shaded, no light falls on it.
// What there is of colour is one pencil put down and another picked up, so a
// red flower has a crimson petal, two vermilion ones and a pink. No two petals
// are as long, one may be missing, and between them is paper. A flower turns
// its face where it likes, and is seen from there.
//
// A stroke is sixteen numbers (see STROKE_VS in pencil.js): a curve through
// three points, in the plant's own lengths; its width and a seed; its colour
// and how hard it is pressed; when it is drawn, on the section's clock
// (bloom.js), so that a section grows by being drawn, stroke after stroke;
// and whether it is a stroke at all or a piece of bare paper, kept in the
// outline of the part about to be drawn, so that what is behind it does not
// show through.

import { makeRng, clamp, clamp01 } from '../rng.js';
import { stemProfile, roundCorners } from '../materials.js';
import { STEM_DRAWN, stemColour, flowerHueFor, bloomColour, PIGMENT } from '../gl/scene.js';
import { OPEN_SPAN } from '../bloom.js';
import { hex } from './box.js';

export const FLOATS = 16;

// ---------------------------------------------------------------- pencils --

const set = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v]));
/**
 * A flower's pencils: the light one, its own, the deep one, the darkest; `kin`,
 * the one next to it in the box; a stray one that has nothing to do with it;
 * and the colour of its heart.
 */
export const FLOWERS = [
  { hue: 2, kin: '#ff7a1c', light: '#ff8a63', base: '#ee2e27', deep: '#b3122e', line: '#7c0f2c', stray: '#ffe01f', heart: '#ffd21c', dot: '#54162c' },
  { hue: 20, kin: '#ee3a3a', light: '#ffb347', base: '#fb6f1c', deep: '#d63c1a', line: '#9c2a1c', stray: '#ff86b4', heart: '#7a3118', dot: '#3d1a1c' },
  { hue: 36, kin: '#f9743a', light: '#ffd84a', base: '#ffa51c', deep: '#ee6a1c', line: '#b8431c', stray: '#f3588f', heart: '#8c3c1a', dot: '#4a1f1c' },
  { hue: 54, kin: '#ffb01c', light: '#fff271', base: '#ffdb14', deep: '#f7981d', line: '#d2661b', stray: '#ff8fb8', heart: '#9a4a1c', dot: '#54261c' },
  { hue: 300, kin: '#7a4fd0', light: '#f2a1dc', base: '#cf3fae', deep: '#8c1f86', line: '#5a1a70', stray: '#ffd91f', heart: '#ffcf1f', dot: '#54185c' },
  { hue: 330, kin: '#f2413c', light: '#ffa6cb', base: '#f4508f', deep: '#c81f63', line: '#931a55', stray: '#ffe01f', heart: '#ffd21c', dot: '#7a1748' },
  { hue: 345, kin: '#ff6a2c', light: '#ff9aa8', base: '#f23a5e', deep: '#bd1645', line: '#82123c', stray: '#ffd91f', heart: '#ffcb1c', dot: '#5e1236' },
  { hue: 272, kin: '#3f6fe0', light: '#c4adf6', base: '#7f55d6', deep: '#4c2ba2', line: '#31207c', stray: '#ff86bb', heart: '#ffd21c', dot: '#2c1a5e' },
  { hue: 225, kin: '#5a49c8', light: '#94c4ff', base: '#3d79e8', deep: '#2348b6', line: '#1c2d86', stray: '#ffe01f', heart: '#ffd21c', dot: '#1d2466' },
].map(set);
const GREENS = [
  { hue: 95, light: '#c6d63a', base: '#7da12c', deep: '#47691f', line: '#263f1e', stray: '#ffe01f' },
  { hue: 150, light: '#9fd37c', base: '#3f9a50', deep: '#1f6a44', line: '#123f36', stray: '#ffd91f' },
  { hue: 60, light: '#dbd63a', base: '#a29a26', deep: '#686a1e', line: '#3b421c', stray: '#ff9a4a' },
].map(set);
const STEMS = [
  ...GREENS,
  ...[
    { hue: 28, light: '#dd9a54', base: '#a2542a', deep: '#6f2f1f', line: '#40201f', stray: '#ff86b4' },
    { hue: 8, light: '#f08a62', base: '#bb3f2a', deep: '#7d2025', line: '#481726', stray: '#ffd91f' },
    { hue: 205, light: '#94cfe6', base: '#3a86bb', deep: '#22578f', line: '#1b3264', stray: '#ffd91f' },
    { hue: 275, light: '#c0a6ec', base: '#7a56bd', deep: '#4b3488', line: '#2d225a', stray: '#ff9a4a' },
    { hue: 335, light: '#f3a0bd', base: '#c4497d', deep: '#862657', line: '#4e1a42', stray: '#ffd91f' },
  ].map(set),
];
const gap = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
export const nearest = (list, hue) => list.reduce((p, q) => (gap(q.hue, hue) < gap(p.hue, hue) ? q : p));
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------ hand --

/** Collects strokes. Points are [x, y] in the world, y up. */
export class Hand {
  constructor(rng) { this.out = []; this.rng = rng; }
  get count() { return this.out.length / FLOATS; }
  /** One stroke, from a through c's pull to b. */
  curve(a, c, b, wide, ink, press = 0.95, lift = 0.75, kind = 0) {
    const r = this.rng;
    const k = kind ? 1 : 1 + (r() - 0.5) * 0.07;
    this.out.push(a[0], a[1], c[0], c[1], b[0], b[1], wide, r() * 97, ink[0] * k, ink[1] * k, ink[2] * k, press, 0, 0, lift, kind);
  }
  /** A stroke along a line of points: a curve through its ends and its middle. */
  through(a, m, b, ...rest) {
    this.curve(a, [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2], b, ...rest);
  }
  /** Everything since `from` is drawn, one after another, between t0 and t1; `slow` is how long each takes. */
  time(from, t0, t1, slow = 0.16) {
    const n = Math.max(1, this.count - from), d = (t1 - t0) * slow;
    for (let i = 0; i < n; i++) {
      const o = (from + i) * FLOATS;
      const at = t0 + (t1 - t0 - d) * (i / n);
      this.out[o + 12] = at; this.out[o + 13] = at + d;
    }
  }
}

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/**
 * A petal, or a leaf: a curved middle line (from a, pulled by c, to b) and a
 * width either side of it, `wide` at the most, that follows sin(pi u^p)^q.
 */
export class Part {
  constructor(a, c, b, wide, p = 1, q = 0.7) { Object.assign(this, { a, c, b, wide, p, q }); }
  mid(u) {
    const v = 1 - u;
    return [v * v * this.a[0] + 2 * v * u * this.c[0] + u * u * this.b[0], v * v * this.a[1] + 2 * v * u * this.c[1] + u * u * this.b[1]];
  }
  out(u) {
    const t = unit([lerp(this.c[0] - this.a[0], this.b[0] - this.c[0], u), lerp(this.c[1] - this.a[1], this.b[1] - this.c[1], u)]);
    return [-t[1], t[0]];
  }
  half(u) { return this.wide * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp01(u), this.p))), this.q); }
  /** The point at u along it and v (-1..1) across. */
  at(u, v) { return add(this.mid(u), this.out(u), v * this.half(u)); }
  get long() { return (Math.hypot(this.c[0] - this.a[0], this.c[1] - this.a[1]) + Math.hypot(this.b[0] - this.c[0], this.b[1] - this.c[1])); }
}

/** A petal's reach: narrow where it is joined, and as wide at its end as anywhere. */
class Fan extends Part {
  constructor(a, c, b, wide, foot = 0.3) { super(a, c, b, wide, 1.5, 0.5); this.foot = foot; }
  half(u) { return this.wide * (this.foot + (1 - this.foot) * Math.sin(Math.min(1, u * 1.25) * Math.PI / 2)); }
}

/** A stroke lying in a part, along it: from u0 to u1 at v across (v may drift to v1). */
function lane(h, p, u0, u1, v0, v1, wide, ink, press, lift) {
  h.through(p.at(u0, v0), p.at((u0 + u1) / 2, (v0 + v1) / 2), p.at(u1, v1), wide, ink, press, lift);
}

/** The point of a pencil worn blunt, in the plant's lengths. */
const PEN = 5.6;
/** And one just sharpened, for what is only a line. */
const FINE = 1.7;

const any = (r, list) => list[Math.floor(r() * list.length)];
const shuffled = (r, n) => { const q = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; };

/** Bare paper kept under a part, a little less than its size: its strokes go over the edge of it. */
const keep = (h, p, k = 0.78) => h.curve(p.a, p.c, p.b, p.wide * 2 * k, [p.p, p.q, 0], 1, 1, 1);

/** Which pencil a petal is drawn in: mostly the flower's own, but one is put down and another picked up. */
const pick = (r, ink) => { const k = r(); return k < 0.52 ? ink.base : k < 0.70 ? ink.deep : k < 0.86 ? ink.light : ink.kin || ink.base; };

/**
 * A petal: strokes side by side from where it is joined to its end, each as
 * long as it happens to be. `end` is how much shorter the outer ones are;
 * `main` the pencil; `over` how likely a second one goes over part of it.
 */
export function petal(h, p, ink, o = {}) {
  const r = h.rng;
  const { end = 0.2, over = 0.45, rough = 1, paper = true } = o;
  const pen = Math.min(o.pen ?? PEN, Math.max(2, p.wide * 1.5));
  const main = o.main || pick(r, ink);
  if (paper) keep(h, p);
  const n = Math.max(p.wide > 3.4 ? 2 : 1, Math.round((p.wide * 2) / (pen * 0.80)));
  const V = (i) => (n === 1 ? (r() - 0.5) * 0.3 : -0.82 + (1.64 * i) / (n - 1) + (r() - 0.5) * (0.9 / n));
  for (const i of shuffled(r, n)) {
    const v = V(i);
    const far = 1.02 - end * v * v - r() * r() * 0.34 * rough, near = r() * 0.14 + (r() < 0.16 ? 0.22 : 0);
    const c = r() < 0.14 ? pick(r, ink) : main;
    const w = pen * (0.86 + r() * 0.34), press = 0.92 + r() * 0.22;
    if (r() < 0.66) lane(h, p, near, far, v * 0.9, v, w, c, press, 0.72);
    else lane(h, p, far, near, v, v * 0.9, w, c, press, 0.66);
  }
  if (r() < over) {
    const c = main === ink.deep ? ink.line : ink.deep, m = 1 + Math.floor(r() * Math.min(3, n)), s = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < m; i++) {
      const v = s * (0.75 - i * 0.42) + (r() - 0.5) * 0.2, u = r() * 0.12;
      lane(h, p, u, u + 0.28 + r() * 0.4, v, v * 0.9, pen * (0.5 + r() * 0.35), c, 0.86, 0.45);
    }
  }
}

/** A dab: a short pressed mark. */
export const dab = (h, c, a, len, wide, ink, press = 1) => {
  const d = [Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5];
  h.curve([c[0] - d[0], c[1] - d[1]], c, [c[0] + d[0], c[1] + d[1]], wide, ink, press, 0.85);
};

/** The way this hand hatches, up from level. */
const WRIST = 1.08;

/**
 * A round thing (a berry, a flower's heart) filled in: back and forth across it,
 * the way the wrist goes, not turning with its outline. `full` < 1 leaves off
 * before it is done.
 */
export function round(h, c, Rx, Ry, ink, o = {}) {
  const r = h.rng;
  const a = (o.turn ?? WRIST) + (r() - 0.5) * 0.35, d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]];
  const pen = Math.min(o.pen ?? PEN, Math.max(1.8, Math.min(Rx, Ry) * 0.75));
  const R = Math.min(Rx, Ry) + Math.abs(Rx - Ry) * 0.5;
  const long = 1 / Math.hypot(d[0] / Rx, d[1] / Ry), wide = 1 / Math.hypot(n[0] / Rx, n[1] / Ry);
  if (o.paper !== false) h.curve(add(c, d, -long * 0.9), c, add(c, d, long * 0.9), wide * 1.7, [1, 0.5, 0], 1, 1, 1);
  const m = Math.max(2, Math.round((wide * 2) / (pen * 0.86))), stop = Math.ceil(m * (o.full ?? 1));
  const side = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < stop; i++) {
    const v = side * (-0.80 + (1.6 * i) / (m - 1)), L = Math.sqrt(Math.max(0.05, 1 - v * v)) * long;
    const s = i % 2 ? 1 : -1, q = add(c, n, v * wide);
    const e0 = add(q, d, -s * L * (0.74 + r() * 0.24)), e1 = add(add(q, d, s * L * (0.74 + r() * 0.24)), n, side * pen * 0.3);
    h.curve(e0, add(q, n, -v * R * 0.10), e1, pen * (0.88 + r() * 0.3), r() < 0.1 && ink.kin ? ink.kin : o.main || ink.base, 0.86 + r() * 0.24, 0.8);
  }
  // the deep one over a side of it
  const over = o.over ?? 2;
  for (let i = 0; i < over; i++) {
    const v = -side * (0.62 - i * 0.34), L = Math.sqrt(Math.max(0.05, 1 - v * v)) * long, q = add(c, n, v * wide);
    h.curve(add(q, d, -L * 0.8), q, add(q, d, L * (0.1 + r() * 0.5)), pen * 0.62, ink.deep, 0.88, 0.5);
  }
}

/** A stalk: a stroke or two from a to b, bending by `bow`. */
function stalk(h, a, b, wide, ink, bow = 0) {
  const r = h.rng;
  const t = unit([b[0] - a[0], b[1] - a[1]]), n = [-t[1], t[0]];
  const m = add([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n, bow + (r() - 0.5) * 2);
  h.through(a, m, b, wide * 0.8, [1, 1, 1], 1, 1, 2);
  const main = r() < 0.6 ? ink.base : ink.deep;
  h.through(a, m, b, Math.max(2, wide * 0.8), main, 0.98, 0.85);
  const s = r() < 0.5 ? 1 : -1, k = 0.4 + r() * 0.4;
  if (wide > 3) h.through(add(a, n, s * wide * 0.36), add(lerp2(a, m, k), n, s * wide * 0.4), add(lerp2(a, b, k), n, s * wide * 0.34), Math.max(1.6, wide * 0.45), main === ink.base ? ink.deep : ink.light, 0.92, 0.5);
}
const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/**
 * A leaf from a, along d, `len` long; it falls over to one side as it goes.
 * One of two ways, as it comes: pressed down whole in a few strokes, or one half
 * dark along its length and the other filled across it with a lighter pencil.
 * Never a line, nor a line with teeth: a leaf is a filled thing like a petal.
 */
function leaf(h, a, d, len, wide, ink, o = {}) {
  const r = h.rng;
  const n = [-d[1], d[0]];
  const droop = o.droop ?? (r() - 0.5) * 0.7;
  const p = new Part(a, add(add(a, d, len * 0.55), n, -len * droop * 0.22), add(add(a, d, len), n, len * droop * 0.5), wide, o.p ?? 0.82, o.q ?? 0.95);
  const way = o.way ?? (len < 26 ? 0 : r() < 0.58 ? 0 : 1);
  const main = o.main || (r() < 0.5 ? ink.base : r() < 0.6 ? ink.deep : ink.light);
  const pen = Math.min(PEN, Math.max(2.2, wide * 1.1));
  keep(h, p, 0.72);
  if (way === 0) {
    const m = Math.max(2, Math.round((wide * 2) / (pen * 0.95)));
    for (const i of shuffled(r, m)) {
      const v = (m === 1 ? 0 : -0.7 + (1.4 * i) / (m - 1)) + (r() - 0.5) * 0.2;
      lane(h, p, 0.02 + r() * 0.1, 0.99 - r() * r() * 0.4, v, v, pen * (0.85 + r() * 0.3), r() < 0.2 ? any(r, [ink.light, ink.deep]) : main, 0.86 + r() * 0.24, 0.62);
    }
    if (r() < 0.6 && len > 18) lane(h, p, 0.04, 0.4 + r() * 0.35, -0.3 + r() * 0.6, 0, pen * 0.5, main === ink.deep ? ink.line : ink.deep, 0.92, 0.5);
  } else {
    const s = r() < 0.5 ? 1 : -1, dark = main === ink.light ? ink.base : ink.deep;
    const m = Math.max(1, Math.round(wide / (pen * 0.9)));
    for (let i = 0; i < m; i++) lane(h, p, 0.02 + r() * 0.06, 0.98 - r() * 0.12, s * (0.28 + (0.55 * i) / m), s * (0.22 + (0.55 * i) / m), pen * (0.9 + r() * 0.25), dark, 0.95 + r() * 0.12, 0.7);
    const thin = clamp(wide * 0.42, 2.6, 5), k = Math.max(3, Math.round((len * 0.84) / (thin * 1.05)));
    const pale = main === ink.light ? ink.light : ink.base;
    for (const i of shuffled(r, k)) {
      const u = 0.05 + (0.84 * (i + r() * 0.4)) / k;
      h.through(p.at(u, -s * 0.04), p.at(u + 0.05, -s * 0.5), p.at(Math.min(0.99, u + 0.10), -s * (0.84 + r() * 0.16)), thin * (0.85 + r() * 0.3), r() < 0.85 ? pale : ink.light, 0.94 + r() * 0.1, 0.72);
    }
  }
}

// --------------------------------------------------------------- flowers --

/** The frame a head is drawn in: x across, y the way it grows, in its own sizes. */
function frameOf(n, S) {
  const d = [Math.sin(n.angle ?? 0), Math.cos(n.angle ?? 0)], s = [d[1], -d[0]];
  return { d, s, at: (x, y) => [n.x + (s[0] * x + d[0] * y) * S, n.y + (s[1] * x + d[1] * y) * S], S };
}

/** How a flower happens to be turned: how flat its round is seen, and to which side it looks. */
function turned(r, least = 0.5) {
  const tilt = least + (0.96 - least) * r();
  return { tilt, lean: (r() - 0.5) * 1.1 };
}

/**
 * Petals round a face. The face is a round seen from the side: `tilt` high to
 * its width, turned by `lean`; the petals at the far side are drawn first, and
 * the near ones, which point at us, are shorter. The angles are nobody's
 * twelfths of a circle.
 */
function rays(h, F, c, count, len, wide, ink, o = {}) {
  const r = h.rng;
  const { tilt = 0.8, lean = 0, from = 0.14, turn = r() * TAU, foot = 0.35, curl = 0.16, end = 0.2, over = 0.45, uneven = 1, point = false } = o;
  const cl = Math.cos(lean), sl = Math.sin(lean);
  const list = [];
  for (let i = 0; i < count; i++) list.push(turn + ((i + (r() - 0.5) * 0.62 * uneven) / count) * TAU);
  if (o.gap ?? (count > 7 && r() < 0.5)) list.splice(Math.floor(r() * list.length), 1);
  list.sort((a, b) => Math.sin(b) - Math.sin(a) + (r() - 0.5) * 0.9);
  // one pencil for most of it, and another picked up for one side
  const own = o.main || (r() < 0.68 ? ink.base : ink.deep), second = r() < 0.45 ? ink.kin || ink.light : own === ink.deep ? ink.base : r() < 0.7 ? ink.deep : ink.light;
  const side = r() * TAU, much = 0.25 + r() * 0.65;
  list.forEach((a) => {
    const near = Math.sin(a) < 0 ? 1 - (1 - tilt) * 0.45 * -Math.sin(a) : 1;
    const L = len * near * (1 - 0.30 * uneven * r() * r() + 0.10 * r());
    const pt = (ang, k) => { const x = Math.cos(ang) * k, y = Math.sin(ang) * k * tilt; return F.at(c[0] + x * cl - y * sl, c[1] + x * sl + y * cl); };
    const bend = (r() - 0.5) * curl * 2;
    // (a petal across the way we look is seen narrower)
    const flat = lerp(1, tilt, Math.abs(Math.cos(a)) * 0.8);
    const w = wide * F.S * flat * (0.78 + r() * 0.44);
    const A = pt(a, from), C = pt(a + bend, (from + L) * 0.55), B = pt(a + bend * 0.3, L);
    const p = point ? new Part(A, C, B, w, 0.8, 0.85) : new Fan(A, C, B, w, foot);
    petal(h, p, ink, { end, over, pen: o.pen, main: r() < 0.1 ? pick(r, ink) : Math.cos(a - side) > much ? second : own });
  });
}

/** The heart of an open flower: a scribble of one pencil, and dots of a darker to one side. */
function heart(h, F, c, R, ink, o = {}) {
  const r = h.rng;
  const { tilt = 0.8, lean = 0 } = o;
  const mid = F.at(c[0], c[1]), S = R * F.S;
  round(h, mid, S, S * (0.6 + tilt * 0.4), { base: ink.heart, deep: mixc(ink.heart, ink.dot, 0.55), kin: null }, { pen: Math.max(2.4, S * 0.5), over: 0 });
  const n = Math.round(4 + r() * 4 + S * 0.25), a0 = r() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (r() - 0.3) * 3.4, k = S * (0.55 + 0.75 * r());
    dab(h, [mid[0] + Math.cos(a) * k, mid[1] + Math.sin(a) * k * tilt], r() < 0.6 ? a : r() * 3, 1.5 + r() * 3.4, 1.7 + r() * 1.2, ink.dot, 0.98);
  }
}

/** A flower's own leaf or two, low on its stalk. */
function skirt(h, F, green, y, len, count = 2) {
  const r = h.rng;
  const first = r() < 0.5 ? 1 : -1;
  if (count > 1 && r() < 0.35) count = 1;
  for (let i = 0; i < count; i++) {
    const s = i ? -first : first, out = 0.55 + r() * 0.75;
    const d = unit([F.d[0] * 0.75 + F.s[0] * s * out, F.d[1] * 0.75 + F.s[1] * s * out]);
    const L = len * F.S * (0.7 + r() * 0.5);
    leaf(h, F.at(0, y + i * 0.1 + r() * 0.06), d, L, L * (0.15 + r() * 0.09), green, { droop: s * (0.2 + r() * 0.9) });
  }
}

const HEADS = {
  // a daisy, a cosmos, a coneflower, a sunflower: which, by its seed
  disc(h, F, ink, green, n) {
    const r = h.rng;
    const way = n.seed % 4;
    skirt(h, F, green, 0.10, 0.66, 2);
    const top = [(r() - 0.5) * 0.1, 0.96];
    stalk(h, F.at(0, 0), F.at(top[0], 0.86), F.S * 0.085, green, F.S * 0.10 * (r() - 0.5));
    const t = turned(r, 0.55);
    if (way === 0) {
      rays(h, F, top, 11, 0.80, 0.15, ink, { ...t, end: 0.22, over: 0.35, foot: 0.4 });
      heart(h, F, top, 0.19, ink, t);
    } else if (way === 1) {
      rays(h, F, top, 7, 0.80, 0.25, ink, { ...t, foot: 0.3, over: 0.6 });
      heart(h, F, top, 0.13, ink, t);
    } else if (way === 2) {
      // from the side: petals hanging, the cone up
      const c = [top[0], 1.0];
      for (const i of shuffled(r, 8)) {
        const x = (i / 7 - 0.5) * 2 + (r() - 0.5) * 0.12, L = 0.62 * (0.85 + r() * 0.25);
        const A = F.at(c[0] + x * 0.18, c[1] + 0.02), B = F.at(c[0] + x * 0.68, c[1] - L * (0.92 - Math.abs(x) * 0.55)), C = F.at(c[0] + x * 0.56, c[1] - 0.02);
        petal(h, new Fan(A, C, B, 0.095 * F.S, 0.4), ink, { end: 0.12, over: 0.4 });
      }
      round(h, F.at(c[0], c[1] + 0.1), 0.25 * F.S, 0.21 * F.S, { base: ink.heart, deep: ink.dot }, { over: 3, pen: 4.4 });
      for (let i = 0; i < 11; i++) dab(h, F.at(c[0] + (r() - 0.5) * 0.44, c[1] + 0.08 + r() * 0.24), WRIST + r() * 0.8, 3.4, 2, r() < 0.7 ? ink.dot : ink.kin, 0.98);
    } else {
      rays(h, F, top, 15, 0.86, 0.075, ink, { ...t, point: true, over: 0.25, uneven: 1.3 });
      rays(h, F, top, 9, 0.66, 0.075, ink, { ...t, point: true, over: 0.4, uneven: 1.4, main: ink.deep });
      heart(h, F, top, 0.27, { ...ink, heart: ink.dot, dot: ink.heart }, t);
    }
  },
  // a poppy, an anemone: a few broad petals, each hatched across, and a dark eye
  button(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.12, 0.6, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.08, green, F.S * 0.12 * (r() - 0.5));
    const c = [0, 0.95], t = turned(r, 0.62), t0 = r() * TAU, main = r() < 0.6 ? ink.base : ink.deep;
    for (const i of [0, 2, 4, 1, 3]) {
      const a = t0 + (i / 5) * TAU + (r() - 0.5) * 0.5, k = 0.37 + r() * 0.07;
      round(h, F.at(c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k * t.tilt), F.S * (0.32 + r() * 0.07), F.S * (0.32 + r() * 0.06) * (0.5 + t.tilt * 0.5), ink, { turn: a + 0.25, main: r() < 0.3 ? pick(r, ink) : main, over: r() < 0.6 ? 2 : 0 });
    }
    heart(h, F, c, 0.13, { ...ink, heart: ink.dot, dot: ink.line }, t);
  },
  // a tulip: fat upright strokes, and a top that is only where they ended
  cup(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, -0.02, 1.0, 2);
    stalk(h, F.at(0, 0), F.at(0, 0.56), F.S * 0.095, green, F.S * 0.06 * (r() - 0.5));
    const y0 = 0.46, top = 1.42 + r() * 0.1, open = 0.75 + r() * 0.5;
    const P = (x0, xc, x1, yt, w) => new Fan(F.at(x0, y0), F.at(xc * open, y0 + (yt - y0) * 0.45), F.at(x1 * open, yt), w * F.S, 0.45);
    const main = r() < 0.7 ? ink.base : ink.light;
    petal(h, P(0, 0.02, (r() - 0.5) * 0.3, top - 0.02, 0.20), ink, { main: ink.deep, end: 0.3, over: 0 });
    const pair = r() < 0.5 ? [1, -1] : [-1, 1];
    for (const s of pair) petal(h, P(s * 0.05, s * 0.52, s * 0.36, top - r() * 0.16, 0.16), ink, { main: r() < 0.7 ? main : ink.kin, end: 0.35, over: 0.5 });
    petal(h, P(0.02, -0.03, (r() - 0.5) * 0.14, top - 0.12 - r() * 0.12, 0.23), ink, { main: main === ink.base ? (r() < 0.5 ? ink.base : ink.light) : ink.base, end: 0.35, over: 0.5 });
  },
  // a lily: long strokes that swing out and over, its stamens
  lily(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.05, 0.85, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.66), F.S * 0.085, green, F.S * 0.08 * (r() - 0.5));
    const c = [0, 0.74], t = (r() - 0.5) * 0.5;
    const T = [[2.55, 1.0], [0.55, 0.92], [1.5, 0.96], [3.5, 0.84], [5.9, 0.88], [4.6, 0.56]];
    T.forEach(([a0, k0]) => {
      const a = a0 + t + (r() - 0.5) * 0.3, k = k0 * (0.86 + r() * 0.24);
      const pt = (ang, q) => F.at(c[0] + Math.cos(ang) * q, c[1] + Math.sin(ang) * q * 0.9);
      const back = Math.cos(a) >= 0 ? -0.42 : 0.42;
      const p = new Part(pt(a, 0.03), pt(a - back * 0.6, k * 0.62), pt(a + back * 0.5, k), 0.13 * F.S, 0.9, 0.8);
      petal(h, p, ink, { end: 0, over: 0.6, rough: 0.5 });
    });
    const eye = F.at(...c);
    for (let i = 0; i < 5; i++) {
      const a = 0.6 + i * 0.5 + (r() - 0.5) * 0.35, L = 0.30 + r() * 0.24;
      const tip = F.at(c[0] + Math.cos(a) * L, c[1] + Math.sin(a) * L);
      h.through(eye, F.at(c[0] + Math.cos(a) * L * 0.55, c[1] + Math.sin(a) * L * 0.45 + 0.04), tip, FINE, green.deep, 0.95, 0.9);
      dab(h, tip, a + 1.4, 4.5, 2.8, ink.dot, 1);
    }
  },
  // a spray of berries
  globe(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.12, 0.7, 2);
    const hub = [0, 0.5];
    stalk(h, F.at(0, 0), F.at(...hub), F.S * 0.08, green);
    const at = [[-0.46, 0.74], [0.40, 0.90], [-0.20, 1.10], [0.18, 1.26], [-0.04, 1.50], [0.06, 0.82], [-0.52, 1.16]];
    if (r() < 0.6) at.splice(Math.floor(r() * 7), 1);
    const B = at.map(([x, y]) => ({ x: x + (r() - 0.5) * 0.16, y: y + (r() - 0.5) * 0.14, R: 0.12 + r() * 0.085 }));
    for (const b of B) h.through(F.at(...hub), F.at(b.x * 0.55 + (r() - 0.5) * 0.1, lerp(hub[1], b.y, 0.6)), F.at(b.x, b.y), 2.1, r() < 0.6 ? green.base : green.deep, 0.95, 0.9);
    for (const b of B) {
      const c = F.at(b.x, b.y), main = pick(r, ink);
      round(h, c, b.R * F.S, b.R * F.S * (0.9 + r() * 0.2), ink, { main, full: r() < 0.4 ? 0.8 : 1, over: r() < 0.6 ? 1 : 0 });
      if (r() < 0.7) dab(h, F.at(b.x + (r() - 0.5) * 0.08, b.y + b.R * 0.7), r() * 3, 2.6, 2, ink.line, 1);
    }
  },
  pansy(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.1, 0.6, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.08, green, F.S * 0.1 * (r() - 0.5));
    const c = [0, 0.92], other = nearest(FLOWERS, ink.hue + 150);
    const P = (a, k, w) => new Fan(F.at(...c), F.at(c[0] + Math.cos(a) * k * 0.5, c[1] + Math.sin(a) * k * 0.5), F.at(c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k), w * F.S, 0.2);
    const j = () => (r() - 0.5) * 0.3;
    petal(h, P(2.05 + j(), 0.72, 0.28), ink, { end: 0.4, main: ink.deep });
    petal(h, P(1.0 + j(), 0.66, 0.28), ink, { end: 0.4, main: ink.base });
    for (const [a, k, w] of [[3.4, 0.62, 0.24], [-0.28, 0.58, 0.24], [4.71, 0.58, 0.30]]) {
      const p = P(a + j(), k, w);
      petal(h, p, other, { end: 0.4, over: 0, main: r() < 0.75 ? other.base : other.light });
      for (let i = 0; i < 3; i++) { const v = (i - 1) * 0.55; lane(h, p, 0.02, 0.36 + r() * 0.26, v * 0.8, v, 2.6, ink.line, 0.96, 0.4); }
    }
    dab(h, F.at(...c), 0.4, 3, 4.4, ink.heart, 1);
  },
  star(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.1, 0.5, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.85), F.S * 0.08, green, F.S * 0.1 * (r() - 0.5));
    const t = turned(r, 0.6);
    rays(h, F, [0, 0.95], 6, 0.88, 0.11, ink, { ...t, point: true, over: 0.7, gap: false });
    heart(h, F, [0, 0.95], 0.09, ink, t);
  },
  spider(h, F, ink, green) {
    const r = h.rng;
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.08, green);
    for (let i = 0; i < 34; i++) {
      const a = r() * TAU, L = 0.45 + r() * 0.5, b = (r() - 0.5) * 1.2;
      const pt = (q, k) => F.at(Math.cos(q) * k, 0.98 + Math.sin(q) * k * 0.86);
      h.curve(pt(a, 0.06), pt(a, L * 0.7), pt(a + b, L), 2.6 + r() * 1.8, pick(r, ink), 0.95, 0.6);
    }
    round(h, F.at(0, 0.98), F.S * 0.07, F.S * 0.07, { base: ink.heart, deep: ink.dot }, { over: 0, paper: false });
  },
  bell(h, F, ink, green) {
    const r = h.rng;
    const low = F.s[1] <= 0 ? 1 : -1;
    const d = unit([F.d[0] * 0.2 + F.s[0] * low * 0.6, F.d[1] * 0.2 + F.s[1] * low * 0.6 - 0.75]);
    const n = [-d[1], d[0]];
    const neck = F.at(low * 0.18, 0.64);
    skirt(h, F, green, 0.05, 0.7, 1);
    h.through(F.at(0, 0), F.at(-0.03, 0.46), neck, F.S * 0.075, r() < 0.5 ? green.base : green.deep, 0.98, 0.9);
    const at = (x, y) => add(add(neck, d, y * F.S), n, x * F.S);
    const P = (x, w, y) => new Fan(at(x * 0.25, 0), at(x * 1.15, y * 0.5), at(x * 1.5, y), w * F.S, 0.5);
    petal(h, P(0, 0.2, 0.74), ink, { main: ink.line, over: 0, end: 0.1 });
    for (const s of r() < 0.5 ? [1, -1] : [-1, 1]) petal(h, P(s * 0.2, 0.12, 0.84 + r() * 0.12), ink, { end: 0.25 });
    petal(h, P(0.02, 0.13, 0.82 + r() * 0.1), ink, { end: 0.3, main: ink.light });
    for (const s of [-0.8, 0.1, 0.9]) dab(h, add(add(neck, d, F.S * 0.05), n, s * F.S * 0.10), Math.atan2(d[1], d[0]) + s * 0.6, F.S * 0.16, 3, green.deep, 0.98);
  },
  trumpet(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.02, 0.9, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.44), F.S * 0.085, green);
    const t = { tilt: 0.42 + r() * 0.16, lean: (r() - 0.5) * 0.4 };
    petal(h, new Fan(F.at(0, 0.38), F.at(0, 0.8), F.at(0, 1.2), 0.20 * F.S, 0.35), ink, { main: ink.deep, end: 0 });
    rays(h, F, [0, 1.2], 6, 0.56, 0.17, ink, { ...t, from: 0.05, over: 0.4 });
    for (let i = 0; i < 4; i++) h.through(F.at(0, 1.18), F.at((i - 1.5) * 0.05, 1.28), F.at((i - 1.5) * 0.12 + (r() - 0.5) * 0.05, 1.38 + r() * 0.1), FINE + 0.5, ink.heart, 1, 0.9);
  },
  pod(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.02, 0.8, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.44), F.S * 0.085, green);
    const p = new Part(F.at(0, 0.38), F.at(0.08 * (r() - 0.5), 0.95), F.at(0, 1.54), 0.31 * F.S, 0.86, 0.8);
    petal(h, p, ink, { end: 0, over: 1, main: ink.base });
    for (const v of [-0.62, -0.1, 0.45]) lane(h, p, 0.06 + r() * 0.1, 0.92 - r() * 0.2, v, v, FINE + 0.4, ink.line, 0.95, 0.5);
    for (const s of [-1, 0.2, 1]) leaf(h, F.at(0, 0.38), unit([F.d[0] + F.s[0] * s * 0.7, F.d[1] + F.s[1] * s * 0.7]), F.S * 0.36, F.S * 0.05, green, { way: 0 });
  },
  drumstick(h, F, ink, green) {
    const r = h.rng;
    stalk(h, F.at(0, 0), F.at(0, 1.2), F.S * 0.075, green, F.S * 0.12 * (r() - 0.5));
    const c = F.at(0, 1.36), R = 0.27 * F.S;
    round(h, c, R, R, ink, { over: 3 });
    for (let i = 0; i < 20; i++) { const a = r() * TAU, k = R * (0.5 + 0.65 * r()); dab(h, [c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k], a, 5, 2.6, pick(r, ink), 0.95); }
  },
  allium(h, F, ink, green) {
    const r = h.rng;
    stalk(h, F.at(0, 0), F.at(0, 0.72), F.S * 0.085, green, F.S * 0.1 * (r() - 0.5));
    const c = [0, 1.02];
    h.curve(F.at(0, 0.56), F.at(0, 1.02), F.at(0, 1.48), F.S * 0.8, [1, 0.5, 0], 1, 1, 1);
    for (let i = 0; i < 12; i++) { const a = r() * TAU, k = 0.3 + r() * 0.2; h.through(F.at(0, 0.8), F.at(Math.cos(a) * k * 0.5, c[1] + Math.sin(a) * k * 0.4), F.at(Math.cos(a) * k, c[1] + Math.sin(a) * k), FINE, green.base, 0.85, 0.8); }
    for (let i = 0; i < 92; i++) {
      const a = i * 2.39996 + r() * 0.5, k = 0.56 * Math.sqrt((i + 0.5) / 92) * (0.9 + r() * 0.2);
      dab(h, F.at(Math.cos(a) * k, c[1] + Math.sin(a) * k), a + (r() - 0.5) * 1.4, F.S * (0.06 + r() * 0.08), 3.4 + r() * 1.9, pick(r, ink), 0.98);
    }
  },
  umbel(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.08, 0.7, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.5), F.S * 0.08, green);
    for (let i = 0; i < 8; i++) {
      const x = (i / 7 - 0.5) * 1.35 + (r() - 0.5) * 0.1, y = 1.16 - x * x * 0.55 + (r() - 0.5) * 0.18;
      h.through(F.at(0, 0.5), F.at(x * 0.6, 0.76), F.at(x, y), 2, r() < 0.6 ? green.base : green.deep, 0.95, 0.8);
      const m = 7 + Math.floor(r() * 4), c = pick(r, ink);
      for (let j = 0; j < m; j++) { const a = r() * TAU, k = 0.12 * Math.sqrt(r()); dab(h, F.at(x + Math.cos(a) * k * 1.2, y + 0.03 + Math.sin(a) * k), WRIST + (r() - 0.5) * 1.4, 5 + r() * 5, 4.4, r() < 0.7 ? c : pick(r, ink), 0.98); }
    }
  },
  spike(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.0, 0.9, 2);
    stalk(h, F.at(0, 0), F.at(0, 2.2), F.S * 0.065, green, F.S * 0.12 * (r() - 0.5));
    for (let i = 0; i < 58; i++) {
      const u = Math.pow(r(), 0.9), y = 0.62 + u * 1.66, k = (1 - u * 0.76) * 0.30, s = r() * 2 - 1;
      h.curve(F.at(s * 0.03, y - 0.05), F.at(s * k * 0.7, y - 0.02), F.at(s * k, y + 0.05 + r() * 0.05), 3 + (1 - u) * 2.6, pick(r, ink), 0.96, 0.75);
    }
  },
  // a dahlia, a chrysanthemum: dabs from the outside in, turning
  pom(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.1, 0.6, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.7), F.S * 0.08, green, F.S * 0.1 * (r() - 0.5));
    h.curve(F.at(0, 0.5), F.at(0, 1), F.at(0, 1.5), F.S * 0.86, [1, 0.5, 0], 1, 1, 1);
    for (const [n, k, L] of [[24, 0.50, 0.24], [19, 0.37, 0.21], [13, 0.24, 0.17], [7, 0.11, 0.12]]) {
      const t0 = r() * TAU, c = pick(r, ink);
      for (let i = 0; i < n; i++) {
        const a = t0 + ((i + (r() - 0.5) * 0.7) / n) * TAU, q = k * (0.88 + r() * 0.24), l = L * (0.8 + r() * 0.5);
        const pt = (b, m) => F.at(Math.cos(b) * m, 1.0 + Math.sin(b) * m * 0.92);
        h.curve(pt(a - 0.05, q - l * 0.5), pt(a, q), pt(a + (r() - 0.4) * 0.22, q + l * 0.5), PEN * (0.9 + r() * 0.35), r() < 0.6 ? c : pick(r, ink), 0.98, 0.7);
      }
    }
  },
  // a thistle
  burr(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.08, 0.8, 2);
    stalk(h, F.at(0, 0), F.at(0, 0.6), F.S * 0.08, green);
    h.curve(F.at(0, 0.8), F.at(0, 1.15), F.at(0, 1.4), F.S * 0.6, [2.2, 0.8, 0], 1, 1, 1);
    for (let i = 0; i < 22; i++) {
      const a = (i / 21 - 0.5) * 1.6 + (r() - 0.5) * 0.2, L = 0.42 + r() * 0.24;
      h.through(F.at(Math.sin(a) * 0.12, 0.9), F.at(Math.sin(a) * L * 0.5, 0.92 + Math.cos(a) * L * 0.6), F.at(Math.sin(a) * L, 0.92 + Math.cos(a) * L), 3.4 + r() * 1.4, pick(r, ink), 0.96, 0.6);
    }
    round(h, F.at(0, 0.78), F.S * 0.2, F.S * 0.2, green, { over: 2 });
    for (let j = 0; j < 8; j++) dab(h, F.at((r() - 0.5) * 0.36, 0.64 + r() * 0.28), WRIST + 0.9 + (r() - 0.5) * 0.6, 4.6, 1.9, green.line, 0.95);
  },
  cactus(h, F, ink, green) {
    const r = h.rng;
    const p = new Part(F.at(0, -0.02), F.at(0, 0.7), F.at(0, 1.42), 0.32 * F.S, 0.95, 0.5);
    petal(h, p, green, { end: 0, over: 1, main: green.base, rough: 0.5 });
    for (let i = 0; i < 16; i++) dab(h, p.at(0.08 + r() * 0.86, (Math.floor(r() * 4) - 1.5) * 0.45), (r() - 0.5) * 1.2, 4.4, 1.7, green.line, 0.95);
    rays(h, F, [0, 1.48], 7, 0.36, 0.08, ink, { tilt: 0.6, from: 0.05, over: 0.2 });
    dab(h, F.at(0, 1.48), 0.3, 3, 4, ink.heart, 1);
  },
};

const LEAVES = {
  leaf: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.24), F.S * 0.07, g); leaf(h, F.at(0, 0.2), F.d, F.S * 1.6, F.S * 0.32, g); },
  heart: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.3), F.S * 0.07, g); leaf(h, F.at(0, 0.24), F.d, F.S * 1.3, F.S * 0.44, g, { p: 0.6, q: 0.72 }); },
  strap: (h, F, g) => { for (const s of [-0.6, 0.5, 0]) leaf(h, F.at(s * 0.06, 0), unit([F.d[0] + F.s[0] * s * 0.6, F.d[1] + F.s[1] * s * 0.6]), F.S * (2.1 - Math.abs(s)) * (0.8 + h.rng() * 0.3), F.S * 0.10, g, { droop: s * 1.4, p: 0.8, way: 0 }); },
  fan: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.4), F.S * 0.07, g); for (const a of [-1.1, 1.1, -0.55, 0.55, 0]) leaf(h, F.at(0, 0.36), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * (0.85 + h.rng() * 0.3), F.S * 0.16, g, { p: 1.2 }); },
  trefoil: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.5), F.S * 0.06, g); for (const a of [-1.25, 1.25, 0]) leaf(h, F.at(0, 0.46), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * 0.72, F.S * 0.24, g, { p: 1.4, q: 0.6, droop: 0 }); },
  frond: (h, F, g) => {
    stalk(h, F.at(0, 0), F.at(0.05, 1.95), F.S * 0.06, g, F.S * 0.1);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const u = 0.14 + i * 0.105 + h.rng() * 0.03; leaf(h, F.at(0.02, u * 1.95), unit([F.d[0] * 0.7 + F.s[0] * s, F.d[1] * 0.7 + F.s[1] * s]), F.S * (0.66 - u * 0.42) * (0.8 + h.rng() * 0.35), F.S * 0.07, g, { droop: s * 0.4, way: 0 }); }
  },
  needle: (h, F, g) => { const r = h.rng; for (let i = 0; i < 15; i++) { const a = (r() - 0.5) * 1.9, L = F.S * (0.7 + r() * 0.8); const d = unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]); h.through(F.at(0, 0), add(F.at(0, 0), d, L * 0.5), add(F.at(0, 0), d, L), 3.6, any(r, [g.light, g.base, g.deep]), 0.95, 0.5); } },
};
LEAVES.lobed = (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.3), F.S * 0.07, g); for (const [y, a, L] of [[0.4, -1, 0.6], [0.4, 1, 0.6], [0.8, -0.8, 0.55], [0.8, 0.8, 0.55], [0.3, 0, 1.35]]) leaf(h, F.at(0, y), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * L, F.S * 0.15, g, { p: 1.1, q: 0.7, way: 0 }); };
LEAVES.saw = (h, F, g) => { leaf(h, F.at(0, 0.1), F.d, F.S * 1.75, F.S * 0.26, g, { way: 1 }); const r = h.rng; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const y = 0.35 + i * 0.15; const w = 0.24 * Math.sin(Math.PI * (y / 1.85)); h.through(F.at(s * w, y), F.at(s * (w + 0.05), y + 0.05), F.at(s * (w + 0.08), y + 0.12 + r() * 0.05), 2.4, r() < 0.7 ? g.deep : g.base, 0.95, 0.5); } };
LEAVES.arrow = (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.4), F.S * 0.07, g); for (const s of [-1, 1]) leaf(h, F.at(0, 0.42), unit([F.s[0] * s - F.d[0] * 0.5, F.s[1] * s - F.d[1] * 0.5]), F.S * 0.6, F.S * 0.13, g, { droop: 0, way: 0 }); leaf(h, F.at(0, 0.36), F.d, F.S * 1.3, F.S * 0.27, g, { p: 0.7, droop: 0 }); };

/** How much bigger than growth's own size a head is drawn: a flower here is the subject. */
const HEAD = 1.4;

// ----------------------------------------------------------------- stems --

/** How thick a stem is drawn against its flat outline: it has to hold several strokes side by side. */
const THICK = 1.75;

function stem(h, pts, ink, green, rng, steps) {
  const prof = stemProfile(roundCorners(pts, 0.9), 52, 0.18);
  const P = prof.points;
  const arc = [0];
  for (let i = 1; i < P.length; i++) arc.push(arc[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
  const total = arc[arc.length - 1];
  if (total < 1) return;
  const k0 = pts[0].k ?? 0, k1 = pts[pts.length - 1].k ?? steps;
  const clock = (s) => (k0 + (k1 - k0) * clamp01(s / total)) / Math.max(1, steps);
  const spot = (s) => {
    s = clamp(s, 0, total);
    let i = 1;
    while (i < P.length - 1 && arc[i] < s) i++;
    const f = (s - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1]);
    const a = P[i - 1], b = P[i];
    const s0 = Math.max(0, s - 5), s1 = Math.min(total, s + 5);
    return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), r: Math.max(2.9, lerp(a.w, b.w, f) * 0.5 * STEM_DRAWN * THICK), s0, s1 };
  };
  const tangent = (s) => {
    const a = spot(Math.max(0, s - 4)), b = spot(Math.min(total, s + 4));
    return unit([b.x - a.x, b.y - a.y]);
  };
  const at = (s, v) => { const p = spot(s), t = tangent(s); return [p.x - t[1] * v * p.r, p.y + t[0] * v * p.r]; };
  /** a stroke lying along it, from s0 to s1 at v across; timed to when growth is there */
  const lay = (s0, s1, v, w, c, press, lift, kind = 0) => {
    const from = h.count;
    h.through(at(s0, v), at((s0 + s1) / 2, v), at(s1, v), w, c, press, lift, kind);
    const o = from * FLOATS;
    const a = clock(Math.min(s0, s1)), b = clock(Math.max(s0, s1));
    h.out[o + 12] = a; h.out[o + 13] = Math.max(b, a + 0.02);
  };
  const STEP = 26;
  const R = spot(total / 2).r;
  for (let s = 0; s < total; s += STEP) lay(Math.max(0, s - 1), Math.min(total, s + STEP + 1), 0, spot(s + STEP / 2).r * 1.5, [1, 1, 1], 1, 1, 2);
  // Two or three long strokes along it, one pencil and then another: where one
  // runs out the next is begun, a little beside it.
  const pen = clamp(R * 1.05, 2.6, PEN + 0.4);
  const lanes = Math.max(2, Math.round((R * 2) / (pen * 0.95)));
  const own = rng() < 0.7 ? ink.base : ink.deep;
  for (let i = 0; i < lanes; i++) {
    const v = -0.55 + (1.1 * i) / (lanes - 1);
    for (let s = -rng() * 30; s < total;) {
      const L = 38 + rng() * 60, k = rng();
      const c = k < 0.62 ? own : k < 0.80 ? (own === ink.deep ? ink.base : ink.deep) : k < 0.93 ? ink.light : ink.line;
      const s0 = Math.max(0, s), s1 = Math.min(total, s + L);
      if (s1 - s0 > 4) lay(s0, s1, v + (rng() - 0.5) * 0.26, pen * (0.9 + rng() * 0.3), c, 0.92 + rng() * 0.2, 0.74);
      s += L * (rng() < 0.3 ? 1.1 : 0.86);
    }
  }
  // a small leaf at some of its joints
  let which = rng() < 0.5 ? 1 : -1;
  for (const i of prof.nodes) {
    const s = arc[i];
    if (s < 14 || s > total - 10 || rng() > 0.46) continue;
    const from = h.count, t = tangent(s);
    which = -which;
    const d = unit([t[0] * 0.8 - t[1] * which, t[1] * 0.8 + t[0] * which]);
    const L = 24 + rng() * 16;
    leaf(h, at(s, which * 0.5), d, L, L * (0.14 + rng() * 0.08), green, { droop: which * (rng() * 0.9 - 0.1), way: 0 });
    h.time(from, clock(s), clock(s) + 0.16, 0.4);
  }
}

/** The bud on a growing tip: three strokes of the flower's, two of green. */
function bud(h, e, d, r0, ink, green) {
  const r = h.rng;
  const L = Math.max(r0 * 5.2, 20), n = [-d[1], d[0]];
  const a = [e.x - d[0] * 2, e.y - d[1] * 2];
  petal(h, new Part(a, add(a, d, L * 0.6), add(add(a, d, L * (1.1 + r() * 0.25)), n, L * 0.08 * (r() - 0.5)), L * 0.26, 0.9, 0.85), ink, { end: 0.1, over: 0.6, main: ink.base });
  for (const s of [-1, 1]) h.curve(a, add(add(a, d, L * 0.3), n, s * L * 0.32), add(add(a, d, L * (0.6 + r() * 0.3)), n, s * L * 0.2), 3.2, s > 0 ? green.deep : green.base, 0.98, 0.6);
}

// ------------------------------------------------------------- a section --

/** Every stroke of one section of the plant, in the order they are drawn. */
export function drawSection(plant, section, tips) {
  const rng = makeRng(4241 + section.step * 7919);
  const h = new Hand(rng);
  const col = stemColour(section, makeRng(1013 + section.step * 7919));
  const pig = PIGMENT[section.materialId] || PIGMENT.botanical;
  const flowerHue = flowerHueFor(plant);
  const ink = nearest(STEMS, col.h);
  const green = nearest(GREENS, col.h);
  for (const seg of section.segments) {
    if (seg.points.length < 2) continue;
    stem(h, seg.points, ink, green, rng, section.steps);
    const tip = tips.get(seg.tipId);
    const end = seg.points[seg.points.length - 1], q = seg.points[seg.points.length - 2];
    if (tip && Math.hypot(end.x - tip.x, end.y - tip.y) < 0.5) {
      const from = h.count;
      const B = bloomColour(col, { seed: seg.id * 7919, kind: 'bud' }, flowerHue, pig);
      bud(h, end, unit([end.x - q.x, end.y - q.y]), end.w * 0.5 * STEM_DRAWN * THICK, nearest(FLOWERS, B.h), green);
      h.time(from, 1, 1 + OPEN_SPAN * 0.7);
    }
  }
  for (const node of section.nodes) {
    const from = h.count;
    const own = new Hand(makeRng(node.seed * 31 + 7));
    own.out = h.out;
    // (the seedling's first leaf is a speck: a pencil cannot draw it that small)
    const F = frameOf(node, Math.max(15, node.size * HEAD));
    const B = bloomColour(col, node, flowerHue, pig);
    const inks = nearest(FLOWERS, B.h);
    if (LEAVES[node.kind]) LEAVES[node.kind](own, F, green);
    else (HEADS[node.kind] || HEADS.disc)(own, F, inks, green, node);
    // Where little was rubbed out for it, what was there shows through: the paper
    // kept under its parts is only partly there (the fraction of its kind).
    const through = 0.42 * clamp01((0.48 - firmOf(section)) / 0.40);
    for (let i = from; i < own.count; i++) if (own.out[i * FLOATS + 15]) own.out[i * FLOATS + 15] += through;
    const at = Math.min(1, (node.k ?? 0) / Math.max(1, section.steps));
    h.time(from, at, at + OPEN_SPAN);
  }
  return new Float32Array(h.out);
}

/** How firmly the section's answer was given (firm.js); in between, where nobody knows. */
const firmOf = (sec) => sec.firm ?? 0.55;

/**
 * To and fro with an eraser over a patch about c, R across: one zigzag, never
 * lifted, that begins at one side and works its way over to the other. No two
 * of its strokes are of a length, so the patch is as ragged as a rubbed one is.
 */
function scrub(out, r, c, R, lean, wide, press, level, from, takes) {
  const d = [Math.cos(lean), Math.sin(lean)], n = [-d[1], d[0]];
  const rows = Math.max(3, Math.ceil((R * 1.9) / (wide * 0.60)));
  const at = (v, u) => [c[0] + d[0] * u + n[0] * v, c[1] + d[1] * u + n[1] * v];
  let last = null;
  for (let i = 0; i <= rows; i++) {
    const v = -1 + (2 * i) / rows + (r() - 0.5) * 0.16, half = (0.42 + 0.58 * Math.sqrt(Math.max(0, 1 - v * v))) * R;
    const way = i % 2 ? 1 : -1, end = at(v * R * 0.95, way * half * (0.84 + r() * 0.34));
    if (last) {
      const bow = R * (0.03 + r() * 0.09) * way, pts = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5, b = Math.sin(Math.PI * u) * bow;
        pts.push([last[0] + (end[0] - last[0]) * u + n[0] * b, last[1] + (end[1] - last[1]) * u + n[1] * b]);
      }
      rubbing(out, pts, wide * (0.80 + r() * 0.34), press * (0.80 + r() * 0.30), level, from + (takes * (i - 1)) / rows, takes / rows);
    }
    last = end;
  }
}
function rubbing(out, pts, wide, press, level, from, takes) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  out.push({ pts, wide, press: Math.min(1, press), level, from, takes, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
}

/**
 * The eraser's strokes for one section: along where the stem will go, then a
 * patch where each flower will be. A firm answer rubs wide and clean; one that
 * could have gone either way hardly touches what was there.
 */
function rubSection(sec, level) {
  const r = makeRng(9091 + sec.step * 7919), out = [], firm = firmOf(sec);
  const when = (k) => (k ?? 0) / Math.max(1, sec.steps);
  for (const seg of sec.segments) {
    const P = seg.points;
    let since = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], wide = ((a.w + b.w) / 2) * STEM_DRAWN * THICK;
      const from = Math.max(0, when(b.k) - 0.10);
      for (const side of [-1, 1]) rubbing(out, [[a.x + side * (1 + r()), a.y], [b.x + side * (1 + r()), b.y]], wide + 4 + r() * 5, 0.85, 0.76 + 0.2 * firm, from, 0.05);
      since += Math.hypot(b.x - a.x, b.y - a.y);
      // (over the land, across it as well)
      if (since > 15 && b.y < level + 70) {
        since = 0;
        const L = 24 + r() * 17, t = 0.95 + (r() - 0.5) * 0.35, dx = Math.cos(t) * L, dy = Math.sin(t) * L;
        rubbing(out, [[b.x - dx, b.y - dy], [b.x + 3, b.y - 2], [b.x + dx, b.y + dy]], 15 + r() * 6, 0.80, 0.60 + 0.34 * firm, from, 0.07);
      }
    }
  }
  for (const n of sec.nodes) {
    const S = Math.max(15, n.size * HEAD), leafy = !!LEAVES[n.kind], q = makeRng(n.seed * 17 + 5);
    const c = [n.x + Math.sin(n.angle ?? 0) * S * 0.8, n.y + Math.cos(n.angle ?? 0) * S * 0.8];
    const R = S * (leafy ? 0.80 : 1.0) * (0.80 + 0.50 * firm) * (0.88 + q() * 0.24), wide = clamp(R * 0.36, 8, 24);
    const lean = 0.95 + (q() - 0.5) * 1.5, clean = 0.46 + 0.52 * firm, from = Math.max(0, when(n.k) - 0.26);
    scrub(out, q, c, R * 1.05, lean, wide, 0.82, clean * 0.90, from, 0.26);
    // (and, meaning it, over the middle of it again at another slant)
    if (firm > 0.4) scrub(out, q, [c[0] + (q() - 0.5) * R * 0.3, c[1] + (q() - 0.5) * R * 0.3], R * 0.78, lean + 0.45 + q() * 0.5, wide * 1.05, 0.72, clean, from + 0.22, 0.16);
  }
  return out;
}

/** The whole plant's strokes, kept between frames: what has settled in one run, the section being drawn in another. */
export class PlantStrokes {
  constructor() { this.clear(); }
  clear() { this.kept = new Map(); this.rubbed = new Map(); this.key = null; this.settled = null; this.count = 0; }
  section(plant, sec, tips) {
    const key = `${sec.nodes.length}:${sec.segments.length}:${sec.segments.map((s) => (tips.has(s.tipId) ? s.points.length : 0)).join()}`;
    const had = this.kept.get(sec.step);
    if (had && had.key === key && had.sec === sec) return had.data;
    const data = drawSection(plant, sec, tips);
    this.kept.set(sec.step, { key, sec, data });
    return data;
  }
  /**
   * What is rubbed out to make room for it, a section at a time: how far that
   * section's growing has come, and the eraser's strokes, each from when. The
   * land is below `level`: there the stem needs more room, being green on green.
   */
  rubs(plant, reveal, level) {
    return (plant?.sections || []).map((sec) => {
      let had = this.rubbed.get(sec.step);
      const key = `${sec.nodes.length}:${sec.segments.map((g) => g.points.length).join()}`;
      if (!had || had.sec !== sec || had.key !== key) this.rubbed.set(sec.step, had = { sec, key, rubs: rubSection(sec, level) });
      const live = reveal && sec.step === reveal.step;
      return { clock: live ? reveal.bloom ?? reveal.progress * (1 + OPEN_SPAN) : 1e6, rubs: had.rubs };
    });
  }

  of(plant, reveal) {
    const secs = plant?.sections || [];
    const key = `${secs.length}:${reveal ? reveal.step : '-'}`;
    let fresh = false;
    if (key !== this.key || plant !== this.plantIn) {
      if (plant !== this.plantIn) { this.kept.clear(); this.rubbed.clear(); }
      this.plantIn = plant;
      this.key = key;
      fresh = true;
      const tips = new Map((plant.tips || []).filter((t) => t.alive !== false).map((t) => [t.id, t]));
      const parts = [];
      this.live = null;
      for (const s of secs) {
        const d = this.section(plant, s, tips);
        if (reveal && s.step === reveal.step) this.live = d; else parts.push(d);
      }
      const n = parts.reduce((a, d) => a + d.length, 0);
      this.settled = new Float32Array(n);
      let o = 0;
      for (const d of parts) { this.settled.set(d, o); o += d.length; }
      this.count = (n + (this.live?.length || 0)) / FLOATS;
    }
    const clock = reveal ? (reveal.bloom ?? reveal.progress * (1 + OPEN_SPAN)) : 0;
    return { settled: this.settled, fresh, live: this.live, liveClock: clock };
  }
}
