// The plant, drawn in coloured pencil: every stroke of it.
//
// The world's strokes are worked out from a flat picture (pencil.js); the
// plant is the subject, and is drawn the way somebody would draw it. A flower
// is not a shape filled in: each petal is laid by itself, back ones first, in
// long strokes from where it is joined to where it ends, light ones over the
// whole of it, the middle pencil over those, the deep one up from its base,
// a line of the deepest here and there along an edge, and bare paper left
// where the light is. And a line in a pencil that has nothing to do with it
// (yellow by a red flower, pink by a blue one) runs beside it a little out of
// true, as if the outline had been tried once before in another colour.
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
 * A flower's pencils: the light one, its own, the deep one, the line; the
 * stray line beside it; and the colour of its heart.
 */
export const FLOWERS = [
  { hue: 2, light: '#ff8a63', base: '#ee2e27', deep: '#b3122e', line: '#7c0f2c', stray: '#ffe01f', heart: '#ffd21c', dot: '#54162c' },
  { hue: 20, light: '#ffb347', base: '#fb6f1c', deep: '#d63c1a', line: '#9c2a1c', stray: '#ff86b4', heart: '#7a3118', dot: '#3d1a1c' },
  { hue: 36, light: '#ffd84a', base: '#ffa51c', deep: '#ee6a1c', line: '#b8431c', stray: '#f3588f', heart: '#8c3c1a', dot: '#4a1f1c' },
  { hue: 54, light: '#fff271', base: '#ffdb14', deep: '#f7981d', line: '#d2661b', stray: '#ff8fb8', heart: '#9a4a1c', dot: '#54261c' },
  { hue: 300, light: '#f2a1dc', base: '#cf3fae', deep: '#8c1f86', line: '#5a1a70', stray: '#ffd91f', heart: '#ffcf1f', dot: '#54185c' },
  { hue: 330, light: '#ffa6cb', base: '#f4508f', deep: '#c81f63', line: '#931a55', stray: '#ffe01f', heart: '#ffd21c', dot: '#7a1748' },
  { hue: 345, light: '#ff9aa8', base: '#f23a5e', deep: '#bd1645', line: '#82123c', stray: '#ffd91f', heart: '#ffcb1c', dot: '#5e1236' },
  { hue: 272, light: '#c4adf6', base: '#7f55d6', deep: '#4c2ba2', line: '#31207c', stray: '#ff86bb', heart: '#ffd21c', dot: '#2c1a5e' },
  { hue: 225, light: '#94c4ff', base: '#3d79e8', deep: '#2348b6', line: '#1c2d86', stray: '#ffe01f', heart: '#ffd21c', dot: '#1d2466' },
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

/** A stroke lying in a part, along it: from u0 to u1 at v across (v may drift to v1). */
function lane(h, p, u0, u1, v0, v1, wide, ink, press, lift) {
  h.through(p.at(u0, v0), p.at((u0 + u1) / 2, (v0 + v1) / 2), p.at(u1, v1), wide, ink, press, lift);
}

/** Which side of a part is towards the light (from the upper left): the sign of v. */
const litSide = (p) => { const n = p.out(0.5); return n[0] * -0.6 + n[1] * 0.8 >= 0 ? 1 : -1; };

/** The point of a pencil, in the plant's lengths: the same one the world is drawn with. */
const PEN = 4.6;

/**
 * One petal, start to finish: a few broad strokes from where it is joined to
 * its end, not a shape filled in. `o`: how much deep pencil at its base
 * (0..1), how much of an outline, whether the stray line runs beside it,
 * `tone` -1..1 for a petal further back or nearer.
 */
export function petal(h, p, ink, o = {}) {
  const { deep = 0.5, line = 0.5, stray = true, tone = 0, vein = false, bare = 0.5 } = o;
  const pen = o.pen ?? clamp(p.wide * 0.62, 2.4, PEN);
  const r = h.rng;
  const lit = litSide(p);
  // the stray line first, a little out of true: what the petal does not cover of it shows
  if (stray) {
    const s = r() < 0.5 ? 1 : -1, k = p.wide + 3.4;
    const q = new Part(p.a, p.c, p.b, k, p.p, p.q);
    const from = 0.10 + r() * 0.2, to = 0.9 + r() * 0.1;
    lane(h, q, from, to, s, s, 2.5, ink.stray, 0.88, 0.7);
  }
  // the paper it is drawn on
  h.curve(p.a, p.c, p.b, p.wide * 2 + 1.6, [p.p, p.q, 0], 1, 1, 1);
  const n = Math.max(2, Math.round((p.wide * 2) / (pen * 0.80)));
  const base = tone < 0 ? mixc(ink.base, ink.deep, -tone) : mixc(ink.base, ink.light, tone);
  const slit = r() < bare && n > 3 ? Math.round((n - 1) * (0.5 + lit * 0.22)) : -1;
  for (let i = 0; i < n; i++) {
    const v = (-0.80 + (1.6 * i) / (n - 1)) + (r() - 0.5) * 0.12, sun = v * lit;
    const u0 = 0.05 + 0.10 * Math.abs(v) + r() * 0.05, u1 = 0.99 - 0.10 * Math.abs(v) - r() * 0.10;
    const c = sun > 0.30 ? (r() < 0.65 ? ink.light : base) : sun < -0.45 && r() < 0.55 ? mixc(base, ink.deep, 0.55) : base;
    if (i === slit) { lane(h, p, u0, 0.34 + r() * 0.14, v, v, pen * 0.9, c, 0.95, 0.5); continue; }
    if (r() < 0.5) lane(h, p, u0, u1, v, v, pen, c, 0.84 + r() * 0.18, 0.80);
    else lane(h, p, u1, u0, v, v, pen, c, 0.84 + r() * 0.18, 0.80);
  }
  // the deep one, up from its base and up the side away from the light
  const m = Math.max(1, Math.round(n * (0.25 + deep * 0.6)));
  for (let i = 0; i < m; i++) {
    const v = (i / Math.max(1, m - 1) - 0.5) * 1.3 * (m > 1 ? 1 : 0) + (r() - 0.5) * 0.2 - lit * 0.12;
    const reach = (0.18 + deep * 0.42) * (0.6 + r() * 0.6) * (v * lit < 0 ? 1.4 : 0.8);
    lane(h, p, 0.03 + r() * 0.03, Math.min(0.88, 0.06 + reach), v * 0.8, v, Math.max(2.1, pen * 0.72), ink.deep, 0.98, 0.45);
  }
  if (vein) lane(h, p, 0.05, 0.8, 0, 0, 2.2, ink.deep, 0.9, 0.4);
  // a line of the darkest along an edge, in places
  for (const s of [1, -1]) {
    if (r() > (s === lit ? line * 0.45 : line * 1.2)) continue;
    const from = r() * 0.35;
    lane(h, p, 0.04 + from, Math.min(0.99, 0.62 + from + r() * 0.1), s * 0.98, s * 0.96, 2.2, ink.line, 0.92, 0.55);
  }
}

/** A dab: a short pressed mark. */
export const dab = (h, c, a, len, wide, ink, press = 1) => {
  const d = [Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5];
  h.curve([c[0] - d[0], c[1] - d[1]], c, [c[0] + d[0], c[1] + d[1]], wide, ink, press, 0.85);
};

/** A ball (a berry, a bud, a flower's heart): strokes bent round it, a slit of paper where it shines. */
function ball(h, c, R, ink, o = {}) {
  const { line = 1, stray = false } = o;
  const r = h.rng;
  const p = new Part([c[0] - R * 0.5, c[1] - R * 0.86], c, [c[0] + R * 0.5, c[1] + R * 0.86], R, 1, 0.5);
  const lit = litSide(p);
  if (stray) {
    const q = new Part(add(p.a, unit([-0.5, -0.86]), 3), c, add(p.b, unit([0.5, 0.86]), 3), R + 3.2, 1, 0.5);
    lane(h, q, 0.08, 0.92, r() < 0.5 ? 1 : -1, r() < 0.5 ? 1 : -1, 2.5, ink.stray, 0.88, 0.7);
  }
  h.curve(p.a, p.c, p.b, R * 2 + 1.6, [1, 0.5, 0], 1, 1, 1);
  const pen = clamp(R * 0.5, 2.2, PEN);
  const n = Math.max(3, Math.round((R * 2) / (pen * 0.78)));
  const slit = R > 7 ? Math.round((n - 1) * (0.5 + lit * 0.24)) : -1;
  for (let i = 0; i < n; i++) {
    const v = -0.84 + (1.68 * i) / (n - 1), sun = v * lit;
    const c0 = sun > 0.4 ? ink.light : sun < -0.45 ? mixc(ink.base, ink.deep, 0.6) : ink.base;
    if (i === slit) { lane(h, p, 0.06, 0.40, v, v, pen, c0, 0.95, 0.6); lane(h, p, 0.95, 0.78, v, v, pen * 0.8, ink.light, 0.85, 0.6); }
    else lane(h, p, 0.05 + r() * 0.05, 0.95 - r() * 0.05, v, v, pen, c0, 0.96, 0.85);
  }
  for (let i = 0; i < 2 + R * 0.1; i++) lane(h, p, 0.06, 0.45 + r() * 0.25, -lit * (0.35 + r() * 0.5), -lit * (0.5 + r() * 0.35), Math.max(2, pen * 0.7), ink.deep, 0.95, 0.5);
  if (r() < line * 0.8) lane(h, p, 0.06, 0.8, -lit, -lit, 2.1, ink.line, 0.9, 0.55);
}

/** A stalk: a few strokes from a to b, bending by `bow`, `wide` across. */
function stalk(h, a, b, wide, ink, bow = 0) {
  const t = unit([b[0] - a[0], b[1] - a[1]]), n = [-t[1], t[0]];
  const m = add([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n, bow);
  h.through(a, m, b, wide + 2.6, [1, 1, 1], 1, 1, 2);
  const lit = n[0] * -0.6 + n[1] * 0.8 >= 0 ? 1 : -1;
  for (const [v, c, w] of [[0.28, ink.light, 0.6], [-0.05, ink.base, 0.62], [-0.32, ink.deep, 0.46]]) {
    const o = v * wide * lit;
    h.through(add(a, n, o), add(m, n, o), add(b, n, o * 0.8), Math.max(1.5, wide * w), c, 0.95, 0.85);
  }
}

/** A leaf from a, along d, `len` long; it falls over to one side as it goes. */
function leaf(h, a, d, len, wide, ink, o = {}) {
  const r = h.rng;
  const n = [-d[1], d[0]];
  const droop = o.droop ?? (r() - 0.5) * 0.7;
  const p = new Part(a, add(add(a, d, len * 0.55), n, -len * droop * 0.22), add(add(a, d, len), n, len * droop * 0.5), wide, o.p ?? 0.82, o.q ?? 0.95);
  petal(h, p, ink, { deep: 0.45, line: 0.45, stray: o.stray ?? r() < 0.4, tone: o.tone ?? 0, bare: 0.4 });
  // its rib
  lane(h, p, 0.02, 0.84, 0.05, 0, 2.2, ink.line, 0.92, 0.45);
}

// --------------------------------------------------------------- flowers --

/** The frame a head is drawn in: x across, y the way it grows, in its own sizes. */
function frameOf(n, S) {
  const d = [Math.sin(n.angle ?? 0), Math.cos(n.angle ?? 0)], s = [d[1], -d[0]];
  return { d, s, at: (x, y) => [n.x + (s[0] * x + d[0] * y) * S, n.y + (s[1] * x + d[1] * y) * S], S };
}

/** Petals round a face seen a little from the side. */
function rays(h, F, c, count, len, wide, ink, o = {}) {
  const r = h.rng;
  const { tilt = 0.86, from = 0.16, turn = r() * TAU, p = 1.35, q = 0.6, curl = 0.10, tone = 0, deep = 0.5, line = 0.55, stray = 1 } = o;
  const [cx, cy] = c;
  const idx = [...Array(count).keys()];
  // (each lies over the last, but for a few: nothing is dealt round like cards)
  if (count > 6) idx.sort((a, b) => a - b + (r() - 0.5) * 3);
  for (const i of idx) {
    const a = turn + (i / count) * TAU + (r() - 0.5) * (1.4 / count);
    const L = len * (0.90 + r() * 0.18);
    const pt = (ang, k) => F.at(cx + Math.cos(ang) * k, cy + Math.sin(ang) * k * tilt);
    const bend = (r() - 0.5) * curl * 2;
    const part = new Part(pt(a, from), pt(a + bend, (from + L) * 0.55), pt(a + bend * 0.4, L), wide * F.S * (0.9 + r() * 0.2), p, q);
    petal(h, part, ink, { deep, line, stray: r() < stray, tone: tone + (r() - 0.5) * 0.3 });
  }
}

/** The heart of an open flower: dabs round and round, a dark ring, a light top. */
function heart(h, F, c, R, ink, tilt = 0.86) {
  const r = h.rng;
  const at = (a, k) => F.at(c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k * tilt);
  const mid = F.at(c[0], c[1]);
  const top = mixc(ink.heart, [1, 0.9, 0.3], 0.25);
  ball(h, mid, R * F.S * 0.93, { light: top, base: ink.heart, deep: mixc(ink.heart, ink.dot, 0.45), line: ink.dot, stray: ink.stray }, { line: 0 });
  const n = Math.round(12 + R * F.S * 0.9);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, k = R * (0.55 + 0.5 * Math.sqrt(r()));
    dab(h, at(a, k), a + F.d[0], 3.6 + r() * 2, 2.2, r() < 0.62 ? ink.dot : mixc(ink.heart, ink.dot, 0.5), 0.95);
  }
  for (let i = 0; i < n * 0.4; i++) dab(h, at(r() * TAU, R * 0.5 * r()), r() * 3, 2.6, 1.9, r() < 0.5 ? top : ink.dot, 0.9);
}

/** A flower's own leaf or two, low on its stalk. */
function skirt(h, F, green, y, len, count = 2) {
  const r = h.rng;
  const first = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < count; i++) {
    const s = i ? -first : first;
    const d = unit([F.d[0] * 0.75 + F.s[0] * s * (0.8 + r() * 0.3), F.d[1] * 0.75 + F.s[1] * s * (0.8 + r() * 0.3)]);
    leaf(h, F.at(0, y + i * 0.05), d, len * F.S * (0.85 + r() * 0.3), len * F.S * (0.19 + r() * 0.05), green, { droop: s * (0.5 + r() * 0.5) });
  }
}

const HEADS = {
  // a daisy, a gerbera, a sunflower: which, by its seed
  disc(h, F, ink, green, n) {
    const r = h.rng;
    const way = n.seed % 3;
    skirt(h, F, green, 0.10, 0.62, 2);
    stalk(h, F.at(0, 0), F.at(0, 0.82), F.S * 0.075, green, F.S * 0.04 * (r() - 0.5));
    const c = [0, 0.98];
    if (way === 0) {
      rays(h, F, c, 13, 0.80, 0.135, ink, { tone: -0.25, line: 0.4, stray: 0.6 });
      rays(h, F, c, 11, 0.72, 0.125, ink, { tone: 0.12, stray: 0.25 });
      heart(h, F, c, 0.235, ink);
    } else if (way === 1) {
      rays(h, F, c, 8, 0.80, 0.24, ink, { p: 1.5, q: 0.55, deep: 0.62, stray: 0.8 });
      heart(h, F, c, 0.20, ink);
    } else {
      rays(h, F, c, 15, 0.84, 0.115, ink, { p: 0.9, q: 0.85, tone: -0.2, line: 0.5, stray: 0.6 });
      rays(h, F, c, 14, 0.72, 0.105, ink, { p: 0.9, q: 0.85, tone: 0.15, stray: 0.2 });
      heart(h, F, c, 0.30, ink);
    }
  },
  // a buttercup, an anemone: five or six broad petals and a big dark eye
  button(h, F, ink, green) {
    skirt(h, F, green, 0.12, 0.55, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.07, green);
    rays(h, F, [0, 0.95], 6, 0.70, 0.31, ink, { p: 1.4, q: 0.5, deep: 0.7, line: 0.5, stray: 0.9 });
    heart(h, F, [0, 0.95], 0.19, ink);
  },
  // a tulip: three petals behind, three in front, closing over each other
  cup(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, -0.02, 0.98, 2);
    stalk(h, F.at(0, 0), F.at(0, 0.52), F.S * 0.085, green);
    const y0 = 0.44, y1 = 1.52, open = 0.9 + r() * 0.35;
    const P = (x0, xc, yc, x1, yt, w, p = 1.0, q = 0.62) => new Part(F.at(x0, y0), F.at(xc, yc), F.at(x1, yt), w * F.S, p, q);
    petal(h, P(-0.04, -0.24, 1.0, -0.20 * open, y1 + 0.02, 0.21, 1.15), ink, { tone: -0.55, deep: 0.8, line: 0.7 });
    petal(h, P(0.04, 0.24, 1.0, 0.22 * open, y1 - 0.02, 0.21, 1.15), ink, { tone: -0.6, deep: 0.8, line: 0.7 });
    petal(h, P(0, 0.02, 1.0, 0.02, y1 + 0.05, 0.22, 1.15), ink, { tone: -0.4, deep: 0.8, stray: false });
    petal(h, P(-0.03, -0.50 * open, 0.92, -0.34 * open, y1 - 0.06, 0.225), ink, { tone: 0.05, deep: 0.45, line: 0.8 });
    petal(h, P(0.03, 0.50 * open, 0.92, 0.36 * open, y1 - 0.10, 0.225), ink, { tone: -0.12, deep: 0.55, line: 0.8 });
    petal(h, P(0, -0.03, 0.95, 0.01, y1 - 0.13, 0.32, 1.0, 0.6), ink, { tone: 0.12, deep: 0.4, line: 0.85, stray: false, vein: false });
  },
  // a lily: six long tepals curling back, freckled, its stamens out
  lily(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.05, 0.8, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.62), F.S * 0.08, green);
    const c = [0, 0.74];
    const T = [[2.75, 0.96], [0.4, 0.96], [1.57, 1.0], [3.7, 0.86], [5.72, 0.86], [4.71, 0.66]];
    T.forEach(([a0, k], i) => {
      const a = a0 + (r() - 0.5) * 0.14;
      const pt = (ang, q) => F.at(c[0] + Math.cos(ang) * q, c[1] + Math.sin(ang) * q * 0.9);
      const back = Math.cos(a) >= 0 ? -0.34 : 0.34;
      const p = new Part(pt(a, 0.05), pt(a - back * 0.5, k * 0.62), pt(a + back * 0.45, k), 0.165 * F.S, 0.95, 0.85);
      petal(h, p, ink, { tone: i < 3 ? -0.2 : 0.15, deep: 0.5, line: 0.75, vein: true, stray: i % 2 === 0 });
      for (let j = 0; j < 7; j++) { const q = p.at(0.12 + r() * 0.36, (r() - 0.5) * 1.3); dab(h, q, r() * 3, 2, 1.8, ink.line, 0.95); }
    });
    const eye = F.at(...c);
    for (let i = 0; i < 6; i++) {
      const a = 0.5 + i * 0.42 + (r() - 0.5) * 0.2, L = 0.42 + r() * 0.12;
      const tip = F.at(c[0] + Math.cos(a) * L, c[1] + Math.sin(a) * L);
      h.through(eye, F.at(c[0] + Math.cos(a) * L * 0.55, c[1] + Math.sin(a) * L * 0.5 + 0.03), tip, 1.6, GREENS[0].light, 0.95, 0.9);
      dab(h, tip, a + 1.57, 6, 3, mixc(ink.dot, STEMS[3].base, 0.6), 1);
    }
  },
  // a spray of berries
  globe(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.12, 0.66, 2);
    const hub = [0, 0.56];
    stalk(h, F.at(0, 0), F.at(...hub), F.S * 0.07, green);
    const at = [[-0.42, 0.80], [0.42, 0.84], [-0.22, 1.12], [0.24, 1.16], [0, 1.40], [0.02, 0.88]];
    const B = at.map(([x, y], i) => ({ x: x + (r() - 0.5) * 0.08, y: y + (r() - 0.5) * 0.08, R: (i === 5 ? 0.215 : 0.175 + r() * 0.045) }));
    for (const b of B) stalk(h, F.at(...hub), F.at(b.x * 0.92, b.y - b.R * 0.4), F.S * 0.035, green, F.S * 0.05 * Math.sign(b.x || 1));
    for (const b of B) {
      const c = F.at(b.x, b.y);
      ball(h, c, b.R * F.S, ink, { line: 0.9, stray: r() < 0.7 });
      // the dry star at its end
      const e = F.at(b.x * 1.04, b.y + b.R * 0.62);
      for (let k = 0; k < 3; k++) dab(h, e, Math.PI * 0.5 + (k - 1) * 0.9, 4.2, 1.6, ink.line, 0.95);
    }
  },
  pansy(h, F, ink, green) {
    skirt(h, F, green, 0.1, 0.55, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.07, green);
    const c = [0, 0.92];
    const other = nearest(FLOWERS, ink.hue + 150);
    const P = (a, k, w) => new Part(F.at(c[0], c[1]), F.at(c[0] + Math.cos(a) * k * 0.5, c[1] + Math.sin(a) * k * 0.5), F.at(c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k), w * F.S, 1.5, 0.48);
    petal(h, P(2.05, 0.68, 0.33), ink, { tone: -0.35, deep: 0.5 });
    petal(h, P(1.08, 0.68, 0.33), ink, { tone: -0.3, deep: 0.5 });
    const two = { ...other, deep: ink.line, line: ink.line, stray: ink.stray };
    petal(h, P(3.45, 0.62, 0.30), two, { deep: 0.8, tone: 0.1 });
    petal(h, P(-0.3, 0.62, 0.30), two, { deep: 0.8, tone: 0.1 });
    petal(h, P(4.71, 0.60, 0.36), two, { deep: 0.95, tone: 0.15 });
    ball(h, F.at(...c), F.S * 0.06, { light: [1, 0.94, 0.3], base: ink.heart, deep: ink.dot, line: ink.dot }, {});
  },
  star(h, F, ink, green) {
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.07, green);
    rays(h, F, [0, 0.95], 7, 0.86, 0.14, ink, { p: 0.72, q: 1.0, deep: 0.6, line: 0.7, stray: 0.8 });
    heart(h, F, [0, 0.95], 0.10, ink);
  },
  spider(h, F, ink, green) {
    stalk(h, F.at(0, 0), F.at(0, 0.8), F.S * 0.07, green);
    rays(h, F, [0, 0.98], 17, 0.88, 0.06, ink, { p: 1.2, q: 0.6, curl: 0.4, tone: -0.2, line: 0.3, stray: 0.4 });
    rays(h, F, [0, 0.98], 13, 0.58, 0.06, ink, { p: 1.2, q: 0.6, curl: 0.4, tone: 0.2, line: 0.3, stray: 0 });
    heart(h, F, [0, 0.98], 0.08, ink);
  },
  bell(h, F, ink, green) {
    const low = F.s[1] <= 0 ? 1 : -1;
    const d = unit([F.d[0] * 0.2 + F.s[0] * low * 0.6, F.d[1] * 0.2 + F.s[1] * low * 0.6 - 0.75]);
    const n = [-d[1], d[0]];
    const neck = F.at(low * 0.16, 0.62);
    skirt(h, F, green, 0.05, 0.6, 1);
    h.through(F.at(0, 0), F.at(-0.02, 0.44), neck, F.S * 0.07 + 2.4, [1, 1, 1], 1, 1, 2);
    h.through(F.at(0, 0), F.at(-0.02, 0.44), neck, F.S * 0.06, green.base, 0.95, 0.9);
    h.through(F.at(0.01, 0), F.at(0, 0.42), neck, F.S * 0.03, green.deep, 0.9, 0.7);
    const at = (x, y) => add(add(neck, d, y * F.S), n, x * F.S);
    const P = (x, w, y, p = 0.98, q = 0.45) => new Part(at(x * 0.1, 0), at(x * 0.55, y * 0.45), at(x * 1.5, y), w * F.S, p, q);
    petal(h, P(0, 0.30, 0.9), ink, { tone: -0.7, deep: 0.9, stray: false });
    petal(h, P(-0.24, 0.17, 1.0), ink, { tone: 0.05, line: 0.8 });
    petal(h, P(0.24, 0.17, 1.0), ink, { tone: -0.1, line: 0.8 });
    petal(h, P(0, 0.2, 1.04), ink, { tone: 0.15, line: 0.8, stray: false });
    for (const s of [-1, 1]) leaf(h, neck, unit([d[0] + n[0] * s * 1.1, d[1] + n[1] * s * 1.1]), F.S * 0.24, F.S * 0.06, green, { stray: false });
  },
  trumpet(h, F, ink, green) {
    skirt(h, F, green, 0.02, 0.8, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.4), F.S * 0.08, green);
    petal(h, new Part(F.at(0, 0.34), F.at(0, 0.8), F.at(0, 1.24), 0.24 * F.S, 1.9, 0.75), ink, { tone: -0.05, deep: 0.6, line: 0.9 });
    rays(h, F, [0, 1.2], 6, 0.52, 0.2, ink, { tilt: 0.5, from: 0.08, p: 1.2, q: 0.6, turn: 0.4, tone: 0.1, deep: 0.8 });
    for (let i = 0; i < 4; i++) h.through(F.at(0, 1.2), F.at((i - 1.5) * 0.05, 1.3), F.at((i - 1.5) * 0.1, 1.44), 1.7, ink.heart, 0.95, 0.9);
  },
  pod(h, F, ink, green) {
    skirt(h, F, green, 0.02, 0.7, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.44), F.S * 0.08, green);
    const p = new Part(F.at(0, 0.36), F.at(0.05, 0.95), F.at(0, 1.58), 0.36 * F.S, 0.86, 0.8);
    petal(h, p, ink, { deep: 0.7, line: 1, vein: true });
    for (const v of [-0.6, -0.3, 0.3, 0.6]) lane(h, p, 0.05, 0.95, v, v, 1.6, ink.line, 0.85, 0.6);
    for (const s of [-1, 0, 1]) leaf(h, F.at(0, 0.38), unit([F.d[0] + F.s[0] * s * 0.7, F.d[1] + F.s[1] * s * 0.7]), F.S * 0.34, F.S * 0.07, green, { stray: false });
  },
  drumstick(h, F, ink, green) {
    const r = h.rng;
    stalk(h, F.at(0, 0), F.at(0, 1.2), F.S * 0.065, green, F.S * 0.05);
    const c = F.at(0, 1.38), R = 0.27 * F.S;
    ball(h, c, R, ink, { line: 0.5, stray: true });
    for (let i = 0; i < 46; i++) { const a = r() * TAU, k = R * Math.sqrt(r()) * 0.95; dab(h, [c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k], a, 3.4, 2.2, r() < 0.5 ? ink.light : r() < 0.6 ? ink.deep : ink.base, 0.9); }
  },
  allium(h, F, ink, green) {
    const r = h.rng;
    stalk(h, F.at(0, 0), F.at(0, 0.7), F.S * 0.075, green);
    const c = [0, 1.02];
    h.curve(F.at(0, 0.50), F.at(0, 1.02), F.at(0, 1.54), F.S * 1.04, [1, 0.5, 0], 1, 1, 1);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, k = 0.52 * Math.sqrt((i + 0.5) / 26);
      const q = F.at(c[0] + Math.cos(a) * k, c[1] + Math.sin(a) * k);
      h.through(F.at(0, 0.8), F.at(Math.cos(a) * k * 0.5, c[1] + Math.sin(a) * k * 0.45), q, 1.2, ink.deep, 0.7, 0.8);
      const t = r() * 3;
      for (let j = 0; j < 5; j++) dab(h, add(q, [Math.cos(t + j * 1.257), Math.sin(t + j * 1.257)], F.S * 0.055), t + j * 1.257, F.S * 0.09, F.S * 0.052, j % 2 ? ink.base : r() < 0.5 ? ink.light : ink.deep, 0.95);
      dab(h, q, 0, 2, 2.4, ink.heart, 1);
    }
  },
  umbel(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.08, 0.6, 1);
    stalk(h, F.at(0, 0), F.at(0, 0.5), F.S * 0.07, green);
    for (let i = 0; i < 9; i++) {
      const x = (i / 8 - 0.5) * 1.35, y = 1.18 - x * x * 0.55 + (r() - 0.5) * 0.08;
      h.through(F.at(0, 0.5), F.at(x * 0.6, 0.78), F.at(x, y), 1.9, green.base, 0.95, 0.8);
      for (let j = 0; j < 11; j++) {
        const a = r() * TAU, k = 0.105 * Math.sqrt(r());
        dab(h, F.at(x + Math.cos(a) * k, y + Math.sin(a) * k), a, 4.6, 3, r() < 0.4 ? ink.light : r() < 0.5 ? ink.deep : ink.base, 0.95);
      }
    }
  },
  spike(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.0, 0.7, 2);
    stalk(h, F.at(0, 0), F.at(0, 2.2), F.S * 0.06, green, F.S * 0.06);
    for (let i = 0; i < 17; i++) {
      const u = i / 16, y = 0.62 + u * 1.66, k = (1 - u * 0.72) * 0.21;
      for (const s of [-1, 1, 0]) {
        const a = F.at(s * 0.02, y - 0.05), b = F.at(s * k * (0.9 + r() * 0.3), y + 0.05 + r() * 0.03);
        petal(h, new Part(a, F.at(s * k * 0.6, y - 0.01), s ? b : F.at(0, y + 0.09), F.S * 0.05 * (1.2 - u * 0.5), 1.4, 0.6), ink, { stray: s === 1 && i % 3 === 0, line: 0.3, tone: s ? -0.15 : 0.2, deep: 0.5 });
      }
    }
  },
  pom(h, F, ink, green) {
    stalk(h, F.at(0, 0), F.at(0, 0.7), F.S * 0.07, green);
    rays(h, F, [0, 1.0], 20, 0.62, 0.07, ink, { p: 1.4, q: 0.6, tilt: 0.95, tone: -0.25, line: 0.3, stray: 0.4 });
    rays(h, F, [0, 1.0], 16, 0.44, 0.07, ink, { p: 1.4, q: 0.6, tilt: 0.95, tone: 0.05, line: 0.3, stray: 0 });
    rays(h, F, [0, 1.0], 11, 0.26, 0.07, ink, { p: 1.4, q: 0.6, tilt: 0.95, from: 0.03, tone: 0.3, line: 0.3, stray: 0 });
  },
  burr(h, F, ink, green) {
    const r = h.rng;
    skirt(h, F, green, 0.08, 0.7, 2);
    stalk(h, F.at(0, 0), F.at(0, 0.6), F.S * 0.075, green);
    h.curve(F.at(0, 0.8), F.at(0, 1.2), F.at(0, 1.5), F.S * 0.86, [2.2, 0.8, 0], 1, 1, 1);
    for (let i = 0; i < 40; i++) {
      const a = (i / 39 - 0.5) * 1.7 + (r() - 0.5) * 0.1, L = 0.5 + r() * 0.16;
      h.through(F.at(Math.sin(a) * 0.1, 0.92), F.at(Math.sin(a) * L * 0.5, 0.92 + Math.cos(a) * L * 0.6), F.at(Math.sin(a) * L, 0.92 + Math.cos(a) * L), 2.6, r() < 0.4 ? ink.light : r() < 0.6 ? ink.base : ink.deep, 0.95, 0.7);
    }
    const c = F.at(0, 0.78);
    ball(h, c, F.S * 0.21, green, { line: 1, stray: true });
    for (let j = 0; j < 16; j++) { const q = F.at((r() - 0.5) * 0.34, 0.66 + r() * 0.24); dab(h, q, Math.atan2(F.d[1], F.d[0]) + (r() - 0.5), 4.4, 1.5, green.line, 0.9); }
  },
  cactus(h, F, ink, green) {
    const r = h.rng;
    const p = new Part(F.at(0, -0.02), F.at(0, 0.7), F.at(0, 1.42), 0.34 * F.S, 0.95, 0.5);
    petal(h, p, green, { deep: 0.4, line: 1, stray: true });
    for (const v of [-0.7, -0.35, 0, 0.35, 0.7]) lane(h, p, 0.04, 0.96, v, v, 1.8, green.deep, 0.9, 0.8);
    for (let i = 0; i < 26; i++) { const q = p.at(0.08 + r() * 0.86, (Math.floor(r() * 5) - 2) * 0.35); dab(h, q, r() * 3, 3.6, 1.2, green.line, 0.9); }
    rays(h, F, [0, 1.5], 8, 0.36, 0.09, ink, { tilt: 0.62, from: 0.06, stray: 0.5 });
    heart(h, F, [0, 1.5], 0.075, ink, 0.62);
  },
};

const LEAVES = {
  leaf: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.24), F.S * 0.06, g); leaf(h, F.at(0, 0.2), F.d, F.S * 1.6, F.S * 0.36, g); },
  heart: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.3), F.S * 0.06, g); leaf(h, F.at(0, 0.24), F.d, F.S * 1.3, F.S * 0.5, g, { p: 0.6, q: 0.72 }); },
  strap: (h, F, g) => { for (const s of [-0.6, 0.5, 0]) leaf(h, F.at(s * 0.06, 0), unit([F.d[0] + F.s[0] * s * 0.6, F.d[1] + F.s[1] * s * 0.6]), F.S * (2.1 - Math.abs(s)), F.S * 0.11, g, { droop: s * 1.4, p: 0.8 }); },
  fan: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.4), F.S * 0.06, g); for (const a of [-1.1, 1.1, -0.55, 0.55, 0]) leaf(h, F.at(0, 0.36), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * 1.05, F.S * 0.19, g, { p: 1.2 }); },
  trefoil: (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.5), F.S * 0.05, g); for (const a of [-1.25, 1.25, 0]) leaf(h, F.at(0, 0.46), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * 0.72, F.S * 0.27, g, { p: 1.4, q: 0.6, droop: 0 }); },
  frond: (h, F, g) => {
    stalk(h, F.at(0, 0), F.at(0.05, 1.95), F.S * 0.05, g, F.S * 0.1);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const u = 0.14 + i * 0.105; leaf(h, F.at(0.02, u * 1.95), unit([F.d[0] * 0.7 + F.s[0] * s, F.d[1] * 0.7 + F.s[1] * s]), F.S * (0.62 - u * 0.42), F.S * 0.085, g, { droop: s * 0.4 }); }
  },
  needle: (h, F, g) => { const r = h.rng; for (let i = 0; i < 15; i++) { const a = (r() - 0.5) * 1.9, L = F.S * (0.9 + r() * 0.6); const d = unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]); h.through(F.at(0, 0), add(F.at(0, 0), d, L * 0.5), add(F.at(0, 0), d, L), 3, [g.light, g.base, g.deep][i % 3], 0.95, 0.5); } },
};
LEAVES.lobed = (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.3), F.S * 0.06, g); for (const [y, a, L] of [[0.4, -1, 0.6], [0.4, 1, 0.6], [0.8, -0.8, 0.55], [0.8, 0.8, 0.55], [0.3, 0, 1.35]]) leaf(h, F.at(0, y), unit([F.d[0] * Math.cos(a) + F.s[0] * Math.sin(a), F.d[1] * Math.cos(a) + F.s[1] * Math.sin(a)]), F.S * L, F.S * 0.17, g, { p: 1.1, q: 0.7 }); };
LEAVES.saw = (h, F, g) => { leaf(h, F.at(0, 0.1), F.d, F.S * 1.75, F.S * 0.3, g); const r = h.rng; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = 0.35 + i * 0.13; const w = 0.28 * Math.sin(Math.PI * (y / 1.85)); h.through(F.at(s * w, y), F.at(s * (w + 0.05), y + 0.05), F.at(s * (w + 0.07), y + 0.12 + r() * 0.02), 2.2, g.deep, 0.95, 0.5); } };
LEAVES.arrow = (h, F, g) => { stalk(h, F.at(0, 0), F.at(0, 0.4), F.S * 0.06, g); for (const s of [-1, 1]) leaf(h, F.at(0, 0.42), unit([F.s[0] * s - F.d[0] * 0.5, F.s[1] * s - F.d[1] * 0.5]), F.S * 0.6, F.S * 0.15, g, { droop: 0 }); leaf(h, F.at(0, 0.36), F.d, F.S * 1.3, F.S * 0.3, g, { p: 0.7, droop: 0 }); };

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
  // the stray line beside it, in pieces, then the paper it is drawn on
  const side = rng() < 0.5 ? 1 : -1;
  for (let s = rng() * 40; s < total; s += 60 + rng() * 60) {
    const e = Math.min(total, s + 34 + rng() * 40);
    if (e - s > 12) lay(s, e, side * (1 + 3.0 / Math.max(2, spot(s).r)), 2.5, ink.stray, 0.88, 0.7);
  }
  for (let s = 0; s < total; s += STEP) lay(Math.max(0, s - 1), Math.min(total, s + STEP + 1), 0, spot(s + STEP / 2).r * 2 + 1.2, [1, 1, 1], 1, 1, 2);
  // two or three broad strokes side by side, light to dark, each a new one
  // every so often, and in places nothing: that is all a stem is here
  const t0 = tangent(total / 2);
  const lit = -t0[1] * -0.6 + t0[0] * 0.8 >= 0 ? 1 : -1;
  const pen = clamp(R * 0.86, 2.4, PEN + 0.4);
  const lanes = Math.max(2, Math.round((R * 2) / (pen * 0.80)));
  for (let i = 0; i < lanes; i++) {
    const v = lanes === 1 ? 0 : -0.62 + (1.24 * i) / (lanes - 1), sun = v * lit;
    for (let s = -rng() * 24; s < total;) {
      const L = 34 + rng() * 34;
      const k = rng();
      const c = sun > 0.3 ? (k < 0.66 ? ink.light : ink.base) : sun < -0.3 ? (k < 0.62 ? ink.deep : ink.base) : k < 0.2 ? ink.light : k > 0.86 ? ink.deep : ink.base;
      const s0 = Math.max(0, s), s1 = Math.min(total, s + L);
      if (s1 - s0 > 4) lay(s0, s1, v + (rng() - 0.5) * 0.22, pen, c, 0.9 + rng() * 0.14, 0.72);
      s += sun > 0.3 && rng() < 0.3 ? L * 1.25 : L * (0.82 + rng() * 0.12);
    }
  }
  // the darkest up one side, here and there
  for (let s = rng() * 30; s < total; s += 52 + rng() * 60) {
    const e = Math.min(total, s + 20 + rng() * 26);
    if (e - s > 8) lay(s, e, -lit * 0.86, 2.3, ink.line, 0.94, 0.5);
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
    leaf(h, at(s, which * 0.7), d, L, L * 0.2, green, { droop: which * (0.2 + rng() * 0.6), stray: false });
    h.time(from, clock(s), clock(s) + 0.16, 0.4);
  }
}

/** The bud on a growing tip. */
function bud(h, e, d, r0, ink, green) {
  const L = Math.max(r0 * 5.4, 20), n = [-d[1], d[0]];
  const a = [e.x - d[0] * 2, e.y - d[1] * 2];
  petal(h, new Part(a, add(a, d, L * 0.6), add(add(a, d, L * 1.3), n, L * 0.06), L * 0.32, 0.9, 0.85), ink, { deep: 0.6, line: 0.8 });
  for (const s of [-1, 1]) {
    const c = add(add(a, d, L * 0.36), n, s * L * 0.30);
    petal(h, new Part(a, c, add(add(a, d, L * 0.86), n, s * L * 0.18), L * 0.13, 0.85, 0.9), green, { deep: 0.5, line: 0.7, stray: false });
  }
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
    const at = Math.min(1, (node.k ?? 0) / Math.max(1, section.steps));
    h.time(from, at, at + OPEN_SPAN);
  }
  return new Float32Array(h.out);
}

/** The pieces of bare paper among some strokes, as paths, each with when it is laid. */
function papers(data) {
  const out = [];
  for (let i = 0; i < data.length; i += FLOATS) {
    const kind = data[i + 15];
    if (!kind) continue;
    const p = new Part([data[i], data[i + 1]], [data[i + 2], data[i + 3]], [data[i + 4], data[i + 5]], data[i + 6] / 2, data[i + 8], data[i + 9]);
    const path = new Path2D(), N = 12;
    const half = kind === 1 ? (u) => p.half(u) : () => p.wide;
    for (let k = 0; k <= N * 2 + 1; k++) {
      const u = k <= N ? k / N : (N * 2 + 1 - k) / N;
      const q = add(p.mid(u), p.out(u), (k <= N ? 1 : -1) * half(u));
      if (k) path.lineTo(q[0], q[1]); else path.moveTo(q[0], q[1]);
    }
    path.closePath();
    out.push([path, data[i + 12]]);
  }
  return out;
}

/** The whole plant's strokes, kept between frames: what has settled in one run, the section being drawn in another. */
export class PlantStrokes {
  constructor() { this.clear(); }
  clear() { this.kept = new Map(); this.key = null; this.settled = null; this.count = 0; }
  section(plant, sec, tips) {
    const key = `${sec.nodes.length}:${sec.segments.length}:${sec.segments.map((s) => (tips.has(s.tipId) ? s.points.length : 0)).join()}`;
    const had = this.kept.get(sec.step);
    if (had && had.key === key && had.sec === sec) return had.data;
    const data = drawSection(plant, sec, tips);
    this.kept.set(sec.step, { key, sec, data });
    return data;
  }
  /**
   * The paper the plant takes up, as paths in its own lengths: what has settled
   * in one, the section being drawn in parts, each from when it is begun.
   */
  room(plant, reveal) {
    const { live, settled, liveClock } = this.of(plant, reveal);
    if (this.roomFor !== settled) {
      this.roomFor = settled;
      this.roomSettled = new Path2D();
      for (const [path] of papers(settled)) this.roomSettled.addPath(path);
    }
    if (this.roomLiveFor !== live) {
      this.roomLiveFor = live;
      this.roomLive = live ? papers(live).map(([path, at]) => ({ path, at })) : [];
    }
    return { settled: this.roomSettled, live: this.roomLive, clock: liveClock };
  }

  of(plant, reveal) {
    const secs = plant?.sections || [];
    const key = `${secs.length}:${reveal ? reveal.step : '-'}`;
    let fresh = false;
    if (key !== this.key || plant !== this.plantIn) {
      if (plant !== this.plantIn) this.kept.clear();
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
