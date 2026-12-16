// The plant of the oil look, painted from life, in Van Gogh's colours.
//
// Every other look draws the plant as the growth's outline of it
// (plant2d.js): right for a print, a stitch or a cut paper, but a picture of
// a plant, not a plant. The oil look is after Van Gogh's flowers, and those
// are real ones: lilies with their tepals curling back and their stamens out,
// tulips in a cup, irises with their falls hanging and their standards up,
// sunflowers; on stems that curve, among leaves like blades. So in oil the
// stems, the leaves and the flower heads are left out of the outline and
// painted here instead, in real colour: his pigments (chrome yellow, cobalt
// and ultramarine, emerald and viridian, vermilion, geranium lake, ochre,
// lead white), each part the colour such a part is. The player's palette
// still has its say: it leans which colour each kind of flower comes in
// (a yellow tulip or a red one, a white lily or a pink).
//
// And each part is painted as he painted it: in strokes laid along it, the
// way it grows. A petal is a few strokes side by side from its base to its
// tip, following its curve and spreading as it spreads, the darker by its
// base and the lighter over them to its tip, those on the side away from the
// light deeper, its shadows going blue rather than grey. A leaf is long
// strokes from where it leaves the stem to its point; a stem, strokes along
// it, their ends staggered; a sunflower's heart, dabs round it. Every stroke
// is a loaded brush: one colour with a streak of another dragged through it,
// the bristles' furrows along it and its ridge catching the light. Being laid
// on the parts, in the plant's own lengths, they go where it goes and grow
// as it grows. What is painted here is marked on a second sheet (the oil's
// own strokes are kept for whatever the outline still draws).

import { clamp01 } from '../rng.js';
import { STEM_DRAWN } from '../gl/scene.js';

/** Which heads are painted here, and as what. Every other kind keeps its outline. */
export const PAINTED = {
  lily: 'lily', spider: 'lily', star: 'lily',
  cup: 'tulip', bell: 'tulip', trumpet: 'tulip', button: 'tulip', drumstick: 'tulip',
  pansy: 'iris', spike: 'iris',
  disc: 'sunflower', pom: 'sunflower',
  leaf: 'blade', heart: 'blade', lobed: 'blade', saw: 'blade', fan: 'blade',
  strap: 'sword', needle: 'sword',
};
export const PAINTED_KINDS = new Set(Object.keys(PAINTED));

// ---------------------------------------------------------------- colour --

/** Van Gogh's pigments, as near as a screen has them (sRGB 0..1). */
export const PIGMENT = {
  white: [0.96, 0.94, 0.86],        // lead and zinc white
  chrome: [0.98, 0.80, 0.14],       // chrome yellow
  chromeDeep: [0.95, 0.56, 0.08],   // chrome yellow, deep / orange
  ochre: [0.78, 0.58, 0.24],
  redLead: [0.93, 0.38, 0.14],
  vermilion: [0.84, 0.17, 0.12],
  geranium: [0.88, 0.27, 0.45],     // geranium lake
  ultramarine: [0.18, 0.2, 0.62],
  cobalt: [0.2, 0.38, 0.78],
  prussian: [0.07, 0.15, 0.3],
  viridian: [0.12, 0.47, 0.38],
  emerald: [0.24, 0.7, 0.44],
  sap: [0.38, 0.52, 0.18],          // a green mixed from viridian and chrome
  violet: [0.4, 0.27, 0.62],        // ultramarine and geranium
  brown: [0.42, 0.26, 0.12],
};
const P = PIGMENT;
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * A colour at a value: 0.55 is the colour itself; below it the colour goes
 * down into a blue shadow (as his shadows do, never grey), above it up
 * towards white.
 */
function at(c, g) {
  if (g < 0.55) {
    const t = (0.55 - g) / 0.55;
    const dark = [c[0] * 0.3 + 0.03, c[1] * 0.3 + 0.05, c[2] * 0.3 + 0.17];
    return mixc(c, dark, Math.min(1, t * 1.05));
  }
  return mixc(c, P.white, Math.min(1, ((g - 0.55) / 0.45) * 0.8));
}
/**
 * The line he would draw round a petal of this colour: a contrasting, darker
 * paint, not a darker shade of it (orange round yellow, vermilion round
 * white, a deep violet-blue round red and pink, Prussian blue round blue,
 * violet and green).
 */
function lineFor(c) {
  const mx = Math.max(...c), mn = Math.min(...c);
  const l = (mx + mn) / 2, sat = mx - mn;
  const h = hueOf(c);
  if (sat < 0.25 && l > 0.6) return [0.78, 0.2, 0.12];
  if (h > 0.06 && h < 0.2) return [0.78, 0.3, 0.06];
  if (h <= 0.06 || h > 0.85) return [0.36, 0.05, 0.2];
  if (h > 0.55) return [0.1, 0.12, 0.42];
  return [0.05, 0.12, 0.29];
}
const css = (c, a = 1) => `rgba(${Math.round(clamp01(c[0]) * 255)},${Math.round(clamp01(c[1]) * 255)},${Math.round(clamp01(c[2]) * 255)},${a})`;
const paint = (c, g, a = 1) => css(at(c, g), a);

/** The hue (0..1) of a colour. */
function hueOf(c) {
  const mx = Math.max(...c), mn = Math.min(...c), d = mx - mn || 1e-6;
  const h = mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
  return h / 6;
}
const hueGap = (a, b) => Math.abs((((a - b) % 1) + 1.5) % 1 - 0.5);

/** The colours each kind of flower comes in. */
const FLOWER_COLOURS = {
  lily: [P.white, P.geranium, mixc(P.white, P.chrome, 0.35)],
  tulip: [P.chrome, P.redLead, P.vermilion, P.geranium],
  iris: [mixc(P.cobalt, P.violet, 0.35), P.violet, P.cobalt],
  sunflower: [P.chrome, mixc(P.chrome, P.chromeDeep, 0.35)],
};

/**
 * Which colour this flower is: mostly the one nearest the player's lean
 * (`lean`, a hue 0..1), now and then another, so a bunch is not one colour.
 */
function flowerColour(kind, lean, seed) {
  const list = FLOWER_COLOURS[kind];
  if (hash(seed * 1.7 + 3) < 0.3) return list[Math.floor(hash(seed + 11) * list.length)];
  // (white has no hue: it is the lily's own, taken unless the lean is clearly pink)
  let best = list[0], bestGap = Infinity;
  for (const c of list) {
    const gap = c === P.white ? 0.12 : hueGap(hueOf(c), lean);
    if (gap < bestGap) { bestGap = gap; best = c; }
  }
  return best;
}

/**
 * The real colour of a plant ink, for what the outline still draws (buds,
 * heads not painted here): a stem sap green, a leaf viridian, a flower's
 * eye chrome, a petal the pigment nearest its own hue. `rgb` is linear.
 */
export function realInk(rgb, part) {
  const s = rgb.map((q) => Math.pow(Math.max(0, q), 1 / 2.2));
  const l = 0.299 * s[0] + 0.587 * s[1] + 0.114 * s[2];
  const g = 0.35 + l * 0.4;
  if (part === 'stem') return paint(P.sap, g);
  if (part === 'leaf') return paint(mixc(P.viridian, P.sap, 0.4), g);
  if (part === 'eye') return paint(P.chrome, g);
  const h = hueOf(s);
  let best = P.geranium, bestGap = Infinity;
  for (const k of ['chrome', 'chromeDeep', 'redLead', 'vermilion', 'geranium', 'violet', 'ultramarine', 'cobalt']) {
    const gap = hueGap(hueOf(P[k]), h);
    if (gap < bestGap) { bestGap = gap; best = P[k]; }
  }
  return paint(best, g + 0.1);
}

// ------------------------------------------------------------- geometry --

/** A small, steady hash of a number, 0..1. */
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const rotv = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
// the light comes from the upper left: in the world (y up), towards -x, +y
const LIGHT = unit([-0.6, 0.8]);
const DARK = [0.04, 0.06, 0.2];

/**
 * The sheet of the paint's height, while the plant is being painted (the
 * mask sheet's red: see paintPlant). Every stroke adds its body to it, so
 * where strokes are laid over strokes the paint stands thicker.
 */
let relief = null;

/**
 * One stroke of a loaded brush along `pts` (a line in the world, the way the
 * form runs), `w(t)` either side of it at t (0 where it lands, 1 where it
 * lifts): blunt and full where it lands, tapering where it lifts. One colour,
 * `col`, with a streak of `col2` dragged down it, the bristles' furrows along
 * it, and its ridge catching the light on the side that faces it, its other
 * side in its shadow. (The detail is left off a stroke too small on the
 * page to show it.) A stroke that runs on past the end of the thing it
 * paints (`ends`: [its start, its end]) is cut there, not tapered. `body0`
 * scales how much its paint stands up.
 */
function brush(ctx, pts, w, col, col2, seed, ends = null, body0 = 1) {
  const n = pts.length - 1;
  if (n < 1) return;
  const m = ctx.getTransform();
  const px = Math.hypot(m.a, m.b);
  const nrm = [], hw = [];
  let ax = 0, ay = 0, mean = 0;
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const tg = unit([b[0] - a[0], b[1] - a[1]]);
    nrm.push([-tg[1], tg[0]]);
    ax -= tg[1]; ay += tg[0];
    const t = i / n;
    // (a stroke cut off by the end of what it paints goes on full: `ends`, [at its start, at its end])
    const land = ends?.[0] ? 1 : Math.min(1, 0.62 + t * 5);
    const lift = ends?.[1] ? 1 : 1 - 0.62 * Math.pow(Math.max(0, (t - 0.5) / 0.5), 1.6);
    const h = w(t) * land * lift;
    hw.push(h);
    mean += h / (n + 1);
  }
  const r = (k) => hash(seed * 1.37 + k * 7.31);
  // its two edges ragged, each its own way, as a brush's are
  const rag = (f, i) => 1 + (hash(seed * 2.07 + i * 1.73 + (f > 0 ? 0 : 50)) - 0.5) * 0.32;
  const off = (f, i) => {
    const k = hw[i] * f * (Math.abs(f) > 0.95 ? rag(f, i) : 1);
    return [pts[i][0] + nrm[i][0] * k, pts[i][1] + nrm[i][1] * k];
  };
  const wide = mean * 2 * px;
  // where it lifts, the paint gives out and the bristles show: the body ends
  // short of the stroke's end and its last part is a few dry streaks
  const dry = !ends?.[1] && wide > 4 && n >= 4;
  const cut = dry ? Math.round(n * (0.7 + r(9) * 0.14)) : n;
  const body = new Path2D();
  for (let i = 0; i <= cut; i++) { const q = off(1, i); if (i) body.lineTo(q[0], q[1]); else body.moveTo(q[0], q[1]); }
  for (let i = cut; i >= 0; i--) { const q = off(-1, i); body.lineTo(q[0], q[1]); }
  body.closePath();
  ctx.fillStyle = css(col);
  ctx.fill(body);
  if (wide < 2.5) return;
  if (relief) {
    // its body in the paint's height: a layer of paint, thicker for a
    // loaded brush; the paint pushed up along its two sides; the bristles'
    // ridges down it; and piled where it landed
    const R = relief;
    const load = (0.75 + r(20) * 0.5) * body0;
    const ridge = (f, i0, i1, width, v) => {
      if (i1 <= i0) return;
      R.beginPath();
      for (let i = i0; i <= i1; i++) { const q = off(f, i); if (i > i0) R.lineTo(q[0], q[1]); else R.moveTo(q[0], q[1]); }
      R.lineWidth = Math.max(0.8 / px, width);
      R.strokeStyle = `rgb(${Math.round(v * load)},0,0)`;
      R.stroke();
    };
    R.save();
    R.globalCompositeOperation = 'lighter';
    R.lineCap = 'round';
    R.lineJoin = 'round';
    R.fillStyle = `rgb(${Math.round(34 * load)},0,0)`;
    R.fill(body);
    ridge(0.82, 0, cut, mean * 0.3, 18);
    ridge(-0.82, 0, cut, mean * 0.3, 18);
    for (let k = 0; k < 3; k++) ridge(-0.42 + k * 0.42 + (r(30 + k) - 0.5) * 0.15, 1, cut - 1, mean * 0.14, 10);
    if (!ends?.[0]) ridge(0, 0, Math.min(cut, Math.max(1, Math.round(n * 0.1))), mean * 0.9, 22);
    if (dry) for (let k = 0; k < 3; k++) ridge(-0.6 + k * 0.6, cut - 1, n - Math.floor(r(13 + k) * n * 0.2), mean * 0.3, 22);
    R.restore();
  }
  const line = (f, i0, i1, width, colour) => {
    if (i1 <= i0) return;
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) { const q = off(f, i); if (i > i0) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
    ctx.lineWidth = Math.max(0.7 / px, width);
    ctx.strokeStyle = colour;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dry) {
    for (let k = 0; k < 3; k++) {
      line(-0.6 + k * 0.6 + (r(10 + k) - 0.5) * 0.2, cut - 1, n - Math.floor(r(13 + k) * n * 0.2), mean * 0.34, css(col));
    }
  }
  // the second colour, dragged through it
  line(-0.35 + r(1) * 0.7, Math.floor(n * r(2) * 0.35), n - 1 - Math.floor(n * r(3) * 0.3), mean * 0.42, css(col2, 0.8));
  // the bristles' furrows
  if (wide > 8) {
    for (let k = 0; k < 2; k++) line(-0.45 + k * 0.8 + (r(4 + k) - 0.5) * 0.2, Math.floor(n * 0.1), n - 1, mean * 0.07, css(mixc(col, DARK, 0.3), 0.2));
  }
  // the ridge in the light, and the side in its shadow
  const lit = ax * LIGHT[0] + ay * LIGHT[1] > 0 ? 1 : -1;
  line(0.74 * lit, 0, n - 1, mean * 0.17, css(mixc(col, P.white, 0.42), 0.7));
  line(-0.8 * lit, 1, n, mean * 0.13, css(mixc(col, DARK, 0.4), 0.45));
}

/**
 * A colour with a little of one of the pigments either side of it on the
 * wheel in it: his strokes on one petal are not one paint but its
 * neighbours (an orange petal in red lead, chrome deep and vermilion).
 */
const KIN = ['chrome', 'chromeDeep', 'ochre', 'redLead', 'vermilion', 'geranium', 'violet', 'ultramarine', 'cobalt', 'viridian', 'emerald', 'sap'];
const kinOf = new Map();
function kin(c, seed) {
  const mx = Math.max(...c), mn = Math.min(...c);
  if (mx - mn < 0.2) return c;
  const key = c.map((q) => q.toFixed(3)).join();
  let near = kinOf.get(key);
  if (!near) {
    const h = hueOf(c);
    near = KIN.map((k) => [hueGap(hueOf(P[k]), h), P[k]]).filter(([g]) => g > 0.008).sort((a, b) => a[0] - b[0]).slice(0, 2).map((q) => q[1]);
    kinOf.set(key, near);
  }
  return mixc(c, near[hash(seed) < 0.5 ? 0 : 1], 0.2 + hash(seed + 1) * 0.25);
}

/** A colour turned a little this way or that (the paint not quite mixed). */
const vary = (c, seed, k = 0.07) => [0, 1, 2].map((j) => clamp01(c[j] * (1 + (hash(seed + j * 3.3) - 0.5) * k * 2)));

/**
 * One petal or leaf: a centreline from `base` along `dir`, bending to one
 * side by `bend` and curling towards `curlDir` by `curl` (both in lengths),
 * as wide as `width(t)` either side, its colour `col` going from value `g0`
 * at its base to `g1` at its tip. Painted in `lanes` strokes side by side
 * from its base to its tip, each following the petal's curve and spreading
 * as it does, in `rows` (two: the darker by its base, the lighter over them
 * to its tip); the lanes on the side away from the light deeper, and with
 * `fold` (a leaf folded at its midrib) that whole half deeper still. Then its
 * veins, in strokes from its base, and (`edge`) a line of contrasting paint
 * drawn round it. Marks the mask; returns its centreline.
 */
function petal(pc, dc, o) {
  const N = 24;
  const { base, dir, len, col } = o;
  const seed = o.seed || 0;
  const side = [-dir[1], dir[0]];
  const curlDir = o.curlDir || side;
  const cl = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let p = add(base, dir, len * t);
    p = add(p, side, (o.bend || 0) * len * t * t);
    p = add(p, curlDir, (o.curl || 0) * len * t * t * t);
    cl.push(p);
  }
  const left = [], right = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = cl[Math.max(0, i - 1)], b = cl[Math.min(N, i + 1)];
    const tg = unit([b[0] - a[0], b[1] - a[1]]);
    const nrm = [-tg[1], tg[0]];
    const ruff = o.ruffle ? 1 + o.ruffle * Math.sin(t * 23 + seed * 7) * Math.sin(t * Math.PI) : 1;
    const w = o.width(t) * ruff;
    left.push(add(cl[i], nrm, w));
    right.push(add(cl[i], nrm, -w * (o.lop || 1)));
  }
  const outline = new Path2D();
  outline.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i <= N; i++) outline.lineTo(left[i][0], left[i][1]);
  for (let i = N; i >= 0; i--) outline.lineTo(right[i][0], right[i][1]);
  outline.closePath();
  // (marked, and its paint begun: what was under it is under it now)
  if (dc) { dc.fillStyle = '#000'; dc.fill(outline); }

  // a point in a lane across it (f: -1 its right edge, 1 its left) at t along it
  const lane = (f, t) => {
    const x = Math.min(N - 1e-6, Math.max(0, t * N)), i = Math.floor(x), u = x - i;
    const P = (j) => {
      const e = f >= 0 ? left[j] : right[j], k = Math.abs(f);
      return [cl[j][0] + (e[0] - cl[j][0]) * k, cl[j][1] + (e[1] - cl[j][1]) * k];
    };
    const a = P(i), b = P(i + 1);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const along = (f, t0, t1, n = 10) => Array.from({ length: n + 1 }, (_, k) => lane(f, t0 + (t1 - t0) * (k / n)));

  // its ground: its own colour, deep, which shows between the strokes; a
  // little inside its outline, so that its edge is its strokes' (ragged,
  // blunt where they land and dry where they lift), not a cut-out's
  const inner = new Path2D();
  inner.moveTo(...lane(0.8, 0));
  for (let i = 1; i <= N; i++) inner.lineTo(...lane(0.8, i / N));
  for (let i = N; i >= 0; i--) inner.lineTo(...lane(-0.8, i / N));
  inner.closePath();
  pc.fillStyle = paint(col, o.g0 - 0.04);
  pc.fill(inner);

  // which side is away from the light (f > 0 is the left)
  const away = side[0] * LIGHT[0] + side[1] * LIGHT[1] < 0 ? 1 : -1;
  const K = o.lanes ?? 3;
  const rows = o.rows ?? 2;
  const spans = rows === 2 ? [[0, 0.56], [0.38, 1]] : [[0, 1]];
  for (let row = 0; row < rows; row++) {
    const [s0, s1] = spans[row];
    const g = rows === 2 ? o.g0 + (o.g1 - o.g0) * (row ? 0.9 : 0.35) : o.g0 + (o.g1 - o.g0) * 0.65;
    // (from the shadow side over to the lit, so the lit strokes lie on top)
    for (let k0 = 0; k0 < K; k0++) {
      const k = away > 0 ? K - 1 - k0 : k0;
      const r = (q) => hash(seed * 3.1 + row * 17 + k * 5.7 + q);
      const f = (-1 + (2 * k + 1) / K) * 0.88 + (r(1) - 0.5) * (0.3 / K);
      const lit = -f * away;
      const deep = o.fold && f * away > 0 ? 0.11 : 0;
      const gv = g + 0.14 * lit - deep + (r(2) - 0.5) * 0.12;
      const t0 = s0 + (row ? (r(3) - 0.5) * 0.28 : r(3) * 0.05);
      const t1 = s1 - (row ? r(4) * 0.04 : (r(4) - 0.5) * 0.14);
      // (some strokes in a neighbouring paint; the lit ones warmer)
      const own = hash(seed * 1.9 + row * 5 + k * 2.3) < 0.45 ? kin(col, seed + row * 3 + k) : col;
      const c = vary(mixc(at(own, gv), [1, 0.93, 0.6], Math.max(0, lit) * 0.12), seed + row * 7 + k, 0.08);
      const c2 = o.streak ? at(o.streak, gv + 0.1) : at(col, gv + 0.16);
      // (a little narrower than its lane: between two strokes the ground shows, as in his)
      brush(pc, along(f, t0, t1), (u) => o.width(t0 + (t1 - t0) * u) * (1.25 / K), c, c2, seed + row * 31 + k);
    }
  }
  // a leaf's midrib, a light line
  if (o.fold) brush(pc, along(0, 0.02, 0.92), () => len * 0.012, at(col, o.g1 + 0.06), at(col, o.g1 + 0.12), seed + 91);
  // its veins, in strokes from its base outwards
  if (o.veins) {
    for (let k = -o.veins; k <= o.veins; k++) {
      const f = (k / (o.veins + 0.5)) * 0.8;
      const reach = o.veinReach * (0.8 + hash(seed + k * 3) * 0.2);
      const vc = at(o.veinCol || col, o.veinG ?? o.g0 - 0.15);
      brush(pc, along(f, 0.02, reach, 8), (u) => o.width(u * reach) * 0.09 + len * 0.006, vc, mixc(vc, P.white, 0.25), seed + k * 13 + 5);
    }
  }
  // its edge: touches of contrasting paint along it, so one petal stands
  // off the next as in his irises; broken, a few strokes with gaps between
  // (a line drawn all round made it a cartoon's), and the paint of the
  // petal in them
  if (o.edge) {
    const lc = mixc(o.line || lineFor(col), col, 0.25);
    const lw = len * (o.lineW ?? 0.045) * 0.42;
    for (const f of [1, -1]) {
      let t = 0.06 + hash(seed + f * 3) * 0.12;
      let q = 0;
      while (t < 0.95) {
        const L = 0.22 + hash(seed + f * 5 + q * 2.7) * 0.3;
        const t1 = Math.min(1, t + L);
        if (hash(seed + f * 7 + q * 1.9) < 0.75) {
          const pts = [];
          for (let k = 0; k <= 8; k++) {
            const tt = t + (t1 - t) * (k / 8);
            pts.push(lane(f * Math.max(0, 1 - lw / Math.max(1e-6, o.width(tt))), tt));
          }
          brush(pc, pts, () => lw, lc, mixc(lc, P.white, 0.15), seed + f * 41 + q);
        }
        t = t1 + 0.04 + hash(seed + f * 9 + q) * 0.1;
        q++;
      }
    }
  }
  return cl;
}

/**
 * A stem: a line of varying width `w(i)` (either side) along pts, painted
 * in strokes along it, as his stems and branches are: three lanes, the side
 * away from the light deep, the middle, the side in the light, each in
 * strokes a few widths long with their ends staggered, over a ground of its
 * shadow colour; and a dark line down its shadow side. `pass` 'ground' or
 * 'strokes' for one of the two alone.
 */
function stemLine(pc, dc, pts, w, col, seed = 0, pass = 'both') {
  const n = pts.length - 1;
  if (n < 1) return;
  // (a few points to a stroke of the canvas, not one: a long stem is
  // hundreds of points, drawn every frame it grows)
  const STEP = 4;
  const run = (ctx, k, style) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = style;
    for (let i = 0; i < n; i += STEP) {
      const j = Math.min(n, i + STEP);
      ctx.lineWidth = w(i) * 2 * k;
      ctx.beginPath();
      for (let q = i; q <= j; q++) (q === i ? ctx.moveTo : ctx.lineTo).call(ctx, pts[q][0], pts[q][1]);
      ctx.stroke();
    }
  };
  // (`pass`: a stem of many segments lays the ground of them all before the
  // strokes of any, or the ground of one covered the end of the last)
  if (pass !== 'strokes') {
    if (dc) run(dc, 1.1, '#000');
    run(pc, 0.8, paint(col, 0.3));
    if (pass === 'ground') return;
  }

  const nrm = [], acc = [0];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const tg = unit([b[0] - a[0], b[1] - a[1]]);
    nrm.push([-tg[1], tg[0]]);
    if (i) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = acc[n];
  let mw = 0;
  for (let i = 0; i <= n; i += Math.max(1, n >> 3)) mw = Math.max(mw, w(i));
  const len = Math.max(mw * 6, 5);
  const idx = (s) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (acc[m] < s) lo = m + 1; else hi = m; } return lo; };
  for (const f of [-0.62, 0, 0.62]) {
    let s = -hash(seed + f * 7 + 1.3) * len * 0.8;
    let q = 0;
    while (s < total) {
      const r = (k) => hash(seed * 1.7 + f * 13 + q * 3.3 + k);
      const L = len * (0.75 + r(1) * 0.5);
      const i0 = idx(Math.max(0, s)), i1 = idx(Math.min(total, s + L));
      const ends = [s <= 0, s + L >= total];
      s += L * 0.82;
      q++;
      if (i1 - i0 < 1) continue;
      const stride = Math.max(1, Math.round((i1 - i0) / 8));
      const ids = [];
      for (let i = i0; i < i1; i += stride) ids.push(i);
      ids.push(i1);
      let lit = 0;
      for (const i of ids) lit += (nrm[i][0] * LIGHT[0] + nrm[i][1] * LIGHT[1]) * Math.sign(f);
      lit = Math.max(-1, Math.min(1, (lit / ids.length) * 2.5));
      const g = 0.44 + 0.2 * lit + (r(2) - 0.5) * 0.16;
      // (the lit side going to yellow, the side away going to blue, as his stems do)
      const sc = lit > 0 ? mixc(col, P.chrome, 0.3 * lit) : mixc(col, P.prussian, -0.3 * lit);
      const line = ids.map((i) => add(pts[i], nrm[i], w(i) * f));
      brush(pc, line, (u) => w(ids[Math.min(ids.length - 1, Math.round(u * (ids.length - 1)))]) * 0.44,
        vary(at(sc, g), seed + q + f, 0.1), at(sc, g + 0.18), seed + q * 7 + f * 3, ends, 0.55);
    }
  }
  // the dark line down its shadow side: strokes with gaps between, not a
  // line drawn all along it
  const dl = len * 2.2;
  for (let s = -hash(seed + 5.5) * dl * 0.5, q = 0; s < total; s += dl * (1.05 + hash(seed + q * 1.3) * 0.4), q++) {
    const i0 = idx(Math.max(0, s)), i1 = idx(Math.min(total, s + dl));
    if (i1 - i0 < 2 || hash(seed + q * 2.9 + 0.7) < 0.3) continue;
    const stride = Math.max(1, Math.round((i1 - i0) / 10));
    const m = (i0 + i1) >> 1;
    const away = nrm[m][0] * LIGHT[0] + nrm[m][1] * LIGHT[1] < 0 ? 1 : -1;
    const seg = [];
    for (let k = i0; k <= i1; k += stride) seg.push(add(pts[k], nrm[k], w(k) * 0.9 * away));
    if (seg.length > 1) brush(pc, seg, () => mw * 0.13, mixc(mixc(P.prussian, P.viridian, 0.3), col, 0.25), P.prussian, seed + q * 3.7, [s <= 0, s + dl >= total]);
  }
}

/** A thin line (a filament, a stalk), one colour. */
function strand(pc, dc, pts, w, colour) {
  for (const [ctx, style, k] of [[dc, 'rgb(60,0,0)', 1.4], [pc, colour, 1]]) {
    if (!ctx) continue;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = style;
    ctx.lineWidth = w * k;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
  }
}

/** A curve of n points from a, setting off along d, bending by `bend` lengths towards `to`. */
function curve(a, d, len, to, bend, n = 6) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(add(add(a, d, len * t), to, bend * len * t * t));
  }
  return out;
}

/**
 * A line as a stem grows it rather than as the growth steps it: resampled
 * every `step`, then averaged over `reach` either side, again and again, so
 * a corner becomes a bend and a long straight run a gentle curve; its ends
 * stay put. Each point is [x, y, ...] and all of it is carried.
 */
function relax(pts, step = 3, reach = 7, passes = 3) {
  if (pts.length < 2) return pts;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
    for (let k = 1; k <= n; k++) out.push(p.map((v, j) => v + (q[j] - v) * (k / n)));
  }
  let a = out;
  for (let pass = 0; pass < passes; pass++) {
    const b = a.map((p, i) => {
      if (i === 0 || i === a.length - 1) return p;
      const r = Math.min(reach, i, a.length - 1 - i);
      const s = p.map(() => 0);
      for (let k = -r; k <= r; k++) a[i + k].forEach((v, j) => { s[j] += v; });
      return s.map((v) => v / (2 * r + 1));
    });
    a = b;
  }
  return a;
}

/** Each stem segment's relaxed line, kept while it has the same points. */
const relaxed = new WeakMap();

/** A line cut corner by corner until it is a curve (Chaikin); its ends stay put. */
function smooth(pts, passes) {
  let a = pts;
  for (let n = 0; n < passes && a.length > 2; n++) {
    const b = [a[0]];
    for (let i = 0; i < a.length - 1; i++) {
      const p = a[i], q = a[i + 1];
      const lerp = (t) => p.map((v, j) => v + (q[j] - v) * t);
      if (i > 0) b.push(lerp(0.25));
      if (i < a.length - 2) b.push(lerp(0.75));
    }
    b.push(a[a.length - 1]);
    a = b;
  }
  return a;
}

function ellipse(ctx, c, rx, ry, ang) {
  ctx.beginPath();
  ctx.ellipse(c[0], c[1], Math.max(0.01, rx), Math.max(0.01, ry), ang, 0, Math.PI * 2);
}

// ------------------------------------------------------------------ heads --

/**
 * A lily, as in the white lilies and the pink: six tepals opening from a
 * green throat and curling back at their tips, spotted inside, with six long
 * stamens and a pistil standing out of the middle.
 */
function lily(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const L = size * 1.05;
  const turn = (hash(seed) - 0.5) * 0.6;
  const order = [];
  for (let i = 0; i < 6; i++) {
    const phi = turn + (i / 6) * Math.PI * 2 + (hash(seed + i) - 0.5) * 0.25;
    // seen three-quarters on: the tepals towards the eye are short, those across long
    const d = unit(add([s[0] * Math.cos(phi), s[1] * Math.cos(phi)], u, Math.sin(phi) * 0.85));
    const depth = Math.sin(phi + 0.7);
    order.push({ phi, d, depth, i });
  }
  order.sort((a, b) => a.depth - b.depth);
  const down = [-u[0], -u[1]];
  for (const t of order) {
    const fore = 0.75 + 0.25 * Math.abs(Math.cos(t.phi));
    const back = t.depth < 0;
    const cl = petal(pc, dc, {
      base: c, dir: t.d, len: L * fore * (0.9 + hash(seed + t.i * 3) * 0.2), seed: seed + t.i, col,
      // a tepal curls back and down at its tip
      bend: (hash(seed + t.i * 5) - 0.5) * 0.4, curl: 0.55, curlDir: down, ruffle: 0.06, edge: true,
      width: (q) => L * 0.19 * Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.03)), 0.7) * (1 - q * 0.3) + L * 0.015,
      g0: back ? 0.36 : 0.5, g1: back ? 0.68 : 0.92, veins: 1, veinReach: 0.7, veinG: back ? 0.42 : 0.55,
    });
    // spots on the inside, the near tepals only
    if (!back) {
      for (let k = 0; k < 4; k++) {
        const q = 0.15 + hash(seed + t.i * 11 + k) * 0.4;
        const p = cl[Math.round(q * 16)];
        const off = (hash(seed + k * 7 + t.i) - 0.5) * L * 0.18;
        pc.fillStyle = paint(col === P.white ? P.vermilion : P.geranium, 0.35);
        ellipse(pc, add(p, [-t.d[1], t.d[0]], off), L * 0.04, L * 0.025, Math.atan2(t.d[1], t.d[0]));
        pc.fill();
      }
    }
  }
  // the green throat
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], L * 0.22);
  gr.addColorStop(0, paint(mixc(P.emerald, P.chrome, 0.4), 0.55));
  gr.addColorStop(1, paint(mixc(P.emerald, P.chrome, 0.4), 0.7, 0));
  pc.fillStyle = gr;
  ellipse(pc, c, L * 0.22, L * 0.18, 0);
  pc.fill();
  // stamens: pale filaments arching out, rust anthers across their tips
  for (let k = 0; k < 6; k++) {
    const phi = turn + 0.5 + (k / 6) * Math.PI * 2;
    const d = unit(add([s[0] * Math.cos(phi) * 0.8, s[1] * Math.cos(phi) * 0.8], u, 0.55 + Math.sin(phi) * 0.4));
    const pts = curve(c, d, L * (0.7 + hash(seed + k * 13) * 0.2), down, 0.18);
    strand(pc, dc, pts, L * 0.035, paint(P.sap, 0.72));
    pc.fillStyle = paint(P.redLead, 0.32);
    ellipse(pc, pts[pts.length - 1], L * 0.08, L * 0.04, Math.atan2(d[0], -d[1]));
    pc.fill();
  }
  // and the pistil, the longest, a little club at its end
  const pis = curve(c, u, L * 0.85, s, 0.12);
  strand(pc, dc, pis, L * 0.045, paint(P.sap, 0.62));
  pc.fillStyle = paint(P.sap, 0.45);
  ellipse(pc, pis[pis.length - 1], L * 0.055, L * 0.055, 0);
  pc.fill();
}

/**
 * A tulip: a cup of petals, three behind and three in front, each an egg
 * shape, dark at its base where the cup closes and light at its rim.
 */
function tulip(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const H = size * 1.15;
  const W = size * 0.34;
  const open = 0.2 + hash(seed) * 0.25;
  const petals = [
    { off: -0.75, ang: -0.32 - open, back: true }, { off: 0.75, ang: 0.32 + open, back: true },
    { off: 0, ang: (hash(seed + 1) - 0.5) * 0.1, back: true },
    { off: -0.42, ang: -0.16 - open * 0.5, back: false }, { off: 0.42, ang: 0.16 + open * 0.5, back: false },
    { off: 0.05, ang: (hash(seed + 2) - 0.5) * 0.12, back: false, front: true },
  ];
  for (const p of petals) {
    const d = rotv(u, -p.ang);
    const base = add(add(c, s, p.off * W * 0.55), u, p.back ? H * 0.02 : -H * 0.04);
    petal(pc, dc, {
      base, dir: d, len: H * (p.front ? 0.92 : 1) * (0.94 + hash(seed + p.off * 9) * 0.1), seed: seed + p.off * 3, col,
      bend: -p.off * 0.06, curl: 0, edge: true,
      // an egg: full above its middle, closing to a soft point
      width: (q) => W * Math.pow(Math.sin(Math.PI * Math.min(1, q * 0.98)), 0.55) * (0.62 + 0.45 * q) * (1 - Math.pow(q, 6) * 0.6) + W * 0.05,
      g0: p.back ? 0.28 : 0.4, g1: p.back ? 0.6 : (p.front ? 0.78 : 0.7),
      lanes: 3, rows: 2, veins: 0, lineW: 0.035,
    });
  }
}

/**
 * An iris, as in the field of them: three standards up, ruffled, cupping in;
 * three falls hanging out and down, dark-veined at the throat, a yellow
 * beard down the middle of each.
 */
function iris(pc, dc, h) {
  const { c, u, size, seed, col } = h;
  const L = size * 1.0;
  const down = [-u[0], -u[1]];
  const fall = (ang, scale) => {
    const d = rotv(u, ang);
    const cl = petal(pc, dc, {
      base: c, dir: d, len: L * 1.05 * scale, seed: seed + ang, bend: 0, curl: 0.7, curlDir: down, col,
      width: (q) => L * 0.25 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(q, 0.7) * 0.98)), 0.7) * (0.5 + 0.6 * q) + L * 0.03,
      // (his irises are light: cobalt and violet going to white along their veins)
      g0: 0.36, g1: 0.72, lanes: 3, rows: 2, veins: 1, veinReach: 0.42, veinG: 0.82, ruffle: 0.08,
      veinCol: mixc(col, P.white, 0.6), edge: true, lineW: 0.032,
    });
    // the beard: a few small touches of chrome and white at the throat
    for (const i of [3, 4, 5]) {
      pc.fillStyle = paint(mixc(P.chrome, P.white, i === 5 ? 0.5 : 0.15), 0.62);
      const a = cl[i], b = cl[i + 1];
      ellipse(pc, a, L * 0.04, L * 0.022, Math.atan2(b[1] - a[1], b[0] - a[0]));
      pc.fill();
    }
  };
  const standard = (ang, g1) => petal(pc, dc, {
    base: add(c, u, L * 0.05), dir: rotv(u, ang), len: L * 0.95, seed: seed + ang * 5, col,
    bend: -ang * 0.4, curl: 0,
    width: (q) => L * 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, q)), 0.6) * (0.7 + 0.4 * q) + L * 0.02,
    g0: 0.46, g1, veins: 0, ruffle: 0.12, edge: true, lineW: 0.032,
  });
  standard(-0.55, 0.8);
  standard(0.55, 0.82);
  fall(-1.55, 0.95);
  fall(1.55, 0.95);
  fall(Math.PI * 0.96, 0.55);   // the one towards us, seen short
  standard((hash(seed) - 0.5) * 0.15, 0.86);
}

/**
 * A sunflower, as in his: a big heart, a dome of thick dabs, olive and
 * green-yellow in the middle, ochre and red lead going to brown at its rim,
 * ringed dark; round it two rings of chrome rays, those behind longer and in
 * shadow, those in front lit, each drawn round in orange; seen three-quarters on.
 */
function sunflower(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const R = size * 0.3;
  const line = lineFor(P.chrome);
  const ring = (n, off, len, wid, g0, g1) => {
    for (let i = 0; i < n; i++) {
      const phi = ((i + off) / n) * Math.PI * 2 + (hash(seed + i * 3 + off * 7) - 0.5) * 0.25;
      const d = unit(add([s[0] * Math.cos(phi), s[1] * Math.cos(phi)], u, Math.sin(phi) * 0.8));
      petal(pc, dc, {
        base: add(c, d, R * 0.7), dir: d, len: len * (0.85 + hash(seed + i * 5 + off) * 0.3), seed: seed + i + off * 31, col,
        bend: (hash(seed + i * 7 + off) - 0.5) * 0.45, curl: 0.18, curlDir: [-u[0], -u[1]], edge: true, line, lineW: 0.05,
        width: (q) => wid * Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.02)), 0.75) * (1.1 - q * 0.35) + size * 0.006,
        g0, g1, lanes: 2, rows: 1, veins: 0,
      });
    }
  };
  ring(13, 0.5, size * 0.6, size * 0.085, 0.34, 0.55);
  ring(13, 0, size * 0.52, size * 0.08, 0.5, 0.82);

  // the heart
  const ang = Math.atan2(s[1], s[0]);
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
  gr.addColorStop(0, paint(mixc(P.sap, P.chrome, 0.35), 0.5));
  gr.addColorStop(0.5, paint(mixc(P.ochre, P.brown, 0.4), 0.42));
  gr.addColorStop(1, paint(P.brown, 0.26));
  pc.fillStyle = gr;
  ellipse(pc, c, R, R * 0.8, ang);
  pc.fill();
  if (dc) {
    ellipse(dc, c, R, R * 0.8, ang);
    dc.fillStyle = 'rgb(20,0,0)';
    dc.fill();
  }
  // its dabs, laid round it in a spiral, each across the way round
  const golden = Math.PI * (3 - Math.sqrt(5));
  const N = 72;
  for (let k = 0; k < N; k++) {
    const f = Math.sqrt((k + 0.5) / N);
    const rr = f * R * 0.9;
    const a = k * golden;
    const p = add(add(c, s, Math.cos(a) * rr), u, Math.sin(a) * rr * 0.8);
    const r = hash(seed + k * 1.31);
    const pal = f < 0.4 ? [[P.sap, 0.5], [mixc(P.sap, P.chrome, 0.5), 0.62], [P.ochre, 0.55]]
      : f < 0.75 ? [[P.ochre, 0.5], [P.redLead, 0.36], [P.brown, 0.32]]
        : [[P.brown, 0.2], [P.redLead, 0.3], [P.brown, 0.34]];
    const [pcol, g] = pal[Math.floor(r * 3)];
    // (a dab across the way round: a short stroke, not a spot)
    const t = [-Math.sin(a) * 0.8, Math.cos(a)];
    const d = unit(add([s[0] * t[0], s[1] * t[0]], u, t[1] * 0.8));
    const L = R * (0.12 + hash(seed + k * 2.9) * 0.06);
    brush(pc, [add(p, d, -L), p, add(p, d, L)], () => R * 0.07, vary(at(pcol, g), seed + k), at(pcol, g + 0.2), seed + k * 3);
  }
  // the light on the dome, upper left
  for (let k = 0; k < 5; k++) {
    const a = 2.0 + (k - 2) * 0.35;
    const p = add(add(c, s, Math.cos(a) * R * 0.55 * (hash(seed + k) * 0.5 + 0.5)), u, Math.sin(a) * R * 0.45);
    const d = unit(add([s[0] * -Math.sin(a), s[1] * -Math.sin(a)], u, Math.cos(a) * 0.8));
    brush(pc, [add(p, d, -R * 0.11), p, add(p, d, R * 0.11)], () => R * 0.055, at(P.chrome, 0.66), at(P.chrome, 0.8), seed + k * 11);
  }
  // its rim: dark, in strokes round it, and the florets at its edge flicked out
  const rim = (q) => add(add(c, s, Math.cos(q) * R * 0.95), u, Math.sin(q) * R * 0.95 * 0.8);
  for (let k = 0; k < 5; k++) {
    const q0 = (k / 5) * Math.PI * 2 + hash(seed + k * 4) * 0.4;
    const arc = Array.from({ length: 9 }, (_, i) => rim(q0 + (i / 8) * 1.6));
    brush(pc, arc, () => R * 0.075, at(P.brown, 0.18), at(P.redLead, 0.3), seed + k * 17);
  }
  for (let k = 0; k < 34; k++) {
    const q = (k / 34) * Math.PI * 2 + hash(seed + k * 1.9) * 0.15;
    const p = rim(q);
    const d = unit(add([s[0] * Math.cos(q), s[1] * Math.cos(q)], u, Math.sin(q) * 0.8));
    const L = R * (0.14 + hash(seed + k * 2.3) * 0.1);
    const fc = [P.brown, P.redLead, P.ochre][Math.floor(hash(seed + k * 5.1) * 3)];
    brush(pc, [add(p, d, -L * 0.3), add(p, d, L * 0.35), add(p, d, L)], () => R * 0.035, at(fc, 0.34), at(fc, 0.5), seed + k * 23);
  }
}

/**
 * A leaf, as his lilies' and tulips' are: a long blade from the stem,
 * arching, folded at its midrib so one half is in shadow, viridian and
 * emerald going yellow in the light.
 */
function blade(pc, dc, h, wide) {
  const { size, seed, u, node } = h;
  const side = hash(seed + 4) < 0.5 ? 1 : -1;
  const d = rotv(u, side * (0.25 + hash(seed) * 0.35));
  const L = size * (wide ? 2.0 : 2.7) * (0.85 + hash(seed + 2) * 0.3);
  const col = [mixc(P.viridian, P.emerald, 0.5), mixc(P.viridian, P.sap, 0.6), mixc(P.emerald, P.sap, 0.4)][Math.floor(hash(seed + 6) * 3)];
  petal(pc, dc, {
    base: [node.x, node.y], dir: d, len: L, seed, col,
    bend: side * (wide ? 0.12 : 0.3), curl: wide ? 0.08 : 0.2, curlDir: [-u[0] * 0.3, -1],
    width: wide
      ? (q) => L * 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, q)), 0.8) * (1.1 - q * 0.4) + L * 0.008
      : (q) => L * 0.055 * Math.pow(Math.sin(Math.PI * Math.min(1, q * 0.95)), 0.4) * (1.15 - q * 0.6) + L * 0.004,
    g0: 0.42, g1: 0.78, fold: true, lanes: wide ? 4 : 2, rows: wide ? 2 : 1,
    // (drawn round in a deep blue-green, as his iris leaves are)
    edge: true, line: mixc(P.prussian, P.viridian, 0.35), lineW: wide ? 0.022 : 0.016,
  });
}

const PAINTERS = { lily, tulip, iris, sunflower };

/**
 * Paint the plant's stems, leaves and painted heads: the stems and leaves
 * behind whatever the outline still drew (`under`, a sheet of their own,
 * laid under the plant sheet), the flowers over it. `pc` is the plant sheet,
 * `dc` the direction map, `uc` the sheet for underneath; `v` the view (as
 * the sketch draws the plant). Heads open as plant2d's do while their section
 * grows. `scale` is how much bigger than its outline a head is painted;
 * `lean` the player's hue, 0..1.
 */
export function paintPlant(pc, dc, uc, plant, v, reveal, scale = 1.5, lean = 0.1) {
  v.at(pc, 0);
  v.at(dc, 0);
  v.at(uc, 0);
  relief = dc;
  const flowers = [];
  const stems = [];
  const blades = [];
  for (const section of plant.sections || []) {
    const growing = reveal && section.step === reveal.step;
    const kMax = growing ? reveal.progress * section.steps : Infinity;
    if (growing && reveal.progress <= 0) continue;

    // the stems: the growth's straight runs drawn as the curves a stem makes,
    // tapering, sap green, modelled round
    const stemCol = mixc(P.sap, P.viridian, hash(section.step * 1.3) * 0.5);
    for (const seg of section.segments) {
      const raw = growing ? seg.points.filter((p) => p.k <= kMax) : seg.points;
      if (raw.length < 2) continue;
      let pts = relaxed.get(seg);
      if (!pts || pts.n !== raw.length) {
        pts = relax(raw.map((p) => [p.x, p.y, p.w]));
        pts.n = raw.length;
        relaxed.set(seg, pts);
      }
      const isBranch = (seg.depth || 0) > 0;
      // (as wide as the growth has it, flaring where a branch leaves its stem;
      // not tapered segment by segment, which ringed the stem at every joint)
      const wAt = (i) => pts[i][2] * 0.5 * STEM_DRAWN * 2.6 * (isBranch ? 1 + 0.6 * Math.exp(-i * 3 / 13) : 1);
      stems.push([pts.map((p) => [p[0], p[1]]), wAt, stemCol, section.step * 7.7 + (seg.depth || 0) * 3.1 + raw[0].k]);
    }

    for (const n of section.nodes || []) {
      const kind = PAINTED[n.kind];
      if (!kind) continue;
      const OPEN_OVER = 2.2;
      const open = growing ? clamp01((kMax - Math.max(0, n.k - OPEN_OVER)) / OPEN_OVER) : 1;
      if (open <= 0) continue;
      const swell = open * open * (3 - 2 * open);
      const size = n.size * scale * swell;
      const u = [Math.sin(n.angle), Math.cos(n.angle)];
      // (the face turned a little to one side or the other, one way per flower)
      const s = hash(n.seed) < 0.5 ? [-u[1], u[0]] : [u[1], -u[0]];
      const seed = n.seed % 997;
      if (kind === 'blade' || kind === 'sword') {
        blades.push([{ size: n.size * swell * 1.2, seed, u, node: n }, kind === 'blade']);
        continue;
      }
      flowers.push({ n, kind, size, u, s, seed });
    }
  }
  for (const st of stems) stemLine(uc, dc, ...st, 'ground');
  for (const st of stems) stemLine(uc, dc, ...st, 'strokes');
  for (const [h, wide] of blades) blade(uc, dc, h, wide);
  // the flowers, over everything, each on its short stalk
  for (const f of flowers) {
    const stalk = curve([f.n.x, f.n.y], f.u, f.size * 0.45, f.s, 0.15, 4);
    stemLine(pc, dc, stalk, () => Math.max(f.size * 0.035, 0.8), P.sap, f.seed);
    const c = stalk[stalk.length - 1];
    PAINTERS[f.kind](pc, dc, { c, u: f.u, s: f.s, size: f.size, seed: f.seed, col: flowerColour(f.kind, lean, f.seed) });
  }
  relief = null;
}
