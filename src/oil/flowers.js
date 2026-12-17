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
// it, their ends staggered; a sunflower's heart, dabs round it. These lay
// the planes of colour, with ragged edges; each also writes, to a second
// sheet, the way it runs, and the oil's own brush (the same as the field's,
// so plant and ground are one painting) is laid over them along the part.
// Being laid on the parts, in the plant's own lengths, they go where it goes
// and grow as it grows. (What the outline still draws has no direction
// there: the oil's brush follows its edge instead.)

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
  globe: 'rose', allium: 'lilac', umbel: 'oleander', burr: 'cornflower', pod: 'gladiolus', cactus: 'poppy',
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
  rose: [mixc(P.white, P.geranium, 0.35), mixc(P.white, P.geranium, 0.6), mixc(P.white, P.vermilion, 0.3), mixc(P.white, P.chrome, 0.3)],
  lilac: [mixc(P.violet, P.white, 0.45), mixc(mixc(P.violet, P.geranium, 0.35), P.white, 0.4), mixc(P.white, P.violet, 0.2)],
  oleander: [mixc(P.geranium, P.white, 0.4), mixc(mixc(P.redLead, P.geranium, 0.45), P.white, 0.4), mixc(P.geranium, P.white, 0.15)],
  cornflower: [mixc(P.cobalt, P.ultramarine, 0.3), P.cobalt, mixc(P.cobalt, P.violet, 0.4)],
  gladiolus: [P.vermilion, mixc(P.geranium, P.white, 0.2), mixc(P.redLead, P.white, 0.25)],
  poppy: [P.vermilion, mixc(P.vermilion, P.redLead, 0.4), mixc(P.geranium, P.vermilion, 0.35)],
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

/** A direction in the world (y up) as the direction map keeps it: the doubled angle on the page (y down). */
function dirColour(dx, dy) {
  const a = Math.atan2(-dy, dx);
  return `rgb(${Math.round((0.5 + 0.5 * Math.cos(2 * a)) * 255)},${Math.round((0.5 + 0.5 * Math.sin(2 * a)) * 255)},0)`;
}

/**
 * The direction map, while the plant is being painted (see paintPlant):
 * every stroke writes the way it runs there, so that the oil's own strokes,
 * the same brush as the field's, are laid over it the same way.
 */
let dirs = null;

/**
 * The painting of a flower or a leaf under way, as a painter lays it: its
 * strokes (and planes) in order, each dragged out over a stretch of the
 * painting's time of its own, the stretches overlapping, so that several are
 * under way at once, each at a brush's pace (not laid one after another
 * whole, which ticked them on). `f` is how far on the painting is (0..1),
 * `total` how many strokes it takes (Infinity when counting them), `count`
 * the strokes so far; null when all of it is laid.
 */
let ink = null;
// (each stroke's stretch, as a share of the painting)
const STROKE_SPAN = 0.14;
/** The next stroke: how much of it is laid (0 none yet, 1 all). */
function take(weight = 1) {
  if (!ink) return 1;
  const at = ink.count;
  ink.count += weight;
  if (ink.total === Infinity) return 1;
  const free = 1 - STROKE_SPAN;
  const a = (at / ink.total) * free;
  const b = (ink.count / ink.total) * free + STROKE_SPAN;
  const x = Math.max(0, Math.min(1, (ink.f - a) / (b - a)));
  // (the brush slowing as it lifts)
  return 1 - (1 - x) * (1 - x);
}
/**
 * A plane of colour, laid when its turn comes, fading in as it is laid (a
 * plane takes as long as a few strokes: it is a broad one); false if not yet.
 */
function lay(ctx, draw) {
  const v = take(3);
  if (v <= 0) return false;
  ctx.save();
  ctx.globalAlpha *= v;
  draw();
  ctx.restore();
  return true;
}
/** A context that draws nothing, for counting a head's strokes. */
const NOWHERE = new Proxy({}, {
  get: (_, k) => (k === 'getTransform' ? () => ({ a: 1, b: 0 }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}),
  set: () => true,
});
/** How many strokes painting this takes. */
function strokesOf(paintIt) {
  const keep = dirs;
  dirs = null;
  ink = { f: 1, total: Infinity, count: 0 };
  try { paintIt(NOWHERE, null); return ink.count; } finally { ink = null; dirs = keep; }
}

/**
 * One stroke of a loaded brush along `pts` (a line in the world, the way the
 * form runs), `w(t)` either side of it at t (0 where it lands, 1 where it
 * lifts): blunt where it lands, tapering where it lifts, its edges ragged,
 * the paint giving out into a few dry streaks at its end. One colour, `col`
 * (`col2` and `seed` vary it). This is the plane of colour the stroke lays;
 * the oil's brush paints over it the way it runs (see dirs). A stroke that
 * runs on past the end of the thing it paints (`ends`: [its start, its
 * end]) is cut there, not tapered.
 */
function brush(ctx, pts, w, col, col2, seed, ends = null, upto = 1) {
  const n = pts.length - 1;
  if (n < 1) return;
  // (how much of it is laid yet: a stroke being painted is laid from where
  // it lands, along, the rest of it as it will be, not yet there)
  const v = Math.min(upto, take());
  if (v <= 0) return;
  const m = ctx.getTransform();
  const px = Math.hypot(m.a, m.b);
  const nrm = [], hw = [];
  let mean = 0;
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const tg = unit([b[0] - a[0], b[1] - a[1]]);
    nrm.push([-tg[1], tg[0]]);
    const t = i / n;
    const land = ends?.[0] ? 1 : Math.min(1, 0.62 + t * 5);
    const lift = ends?.[1] ? 1 : 1 - 0.62 * Math.pow(Math.max(0, (t - 0.5) / 0.5), 1.6);
    const h = w(t) * land * lift;
    hw.push(h);
    mean += h / (n + 1);
  }
  const r = (k) => hash(seed * 1.37 + k * 7.31);
  const rag = (f, i) => 1 + (hash(seed * 2.07 + i * 1.73 + (f > 0 ? 0 : 50)) - 0.5) * 0.32;
  const off = (f, i) => {
    const k = hw[i] * f * (Math.abs(f) > 0.95 ? rag(f, i) : 1);
    return [pts[i][0] + nrm[i][0] * k, pts[i][1] + nrm[i][1] * k];
  };
  // (a point part way between two: x a fractional index)
  const offAt = (f, x) => {
    const i = Math.min(n - 1, Math.floor(x)), u = x - i;
    const a = off(f, i), b = off(f, i + 1);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  const wide = mean * 2 * px;
  const dry = !ends?.[1] && wide > 4 && n >= 4;
  const cut = dry ? Math.round(n * (0.7 + r(9) * 0.14)) : n;
  const end = v * n;
  const bodyEnd = Math.min(cut, end);
  if (bodyEnd > 0.02) {
    const body = new Path2D();
    const last = Math.floor(bodyEnd);
    for (let i = 0; i <= last; i++) { const q = off(1, i); if (i) body.lineTo(q[0], q[1]); else body.moveTo(q[0], q[1]); }
    if (bodyEnd > last) { const q = offAt(1, bodyEnd); body.lineTo(q[0], q[1]); const q2 = offAt(-1, bodyEnd); body.lineTo(q2[0], q2[1]); }
    for (let i = last; i >= 0; i--) { const q = off(-1, i); body.lineTo(q[0], q[1]); }
    body.closePath();
    ctx.fillStyle = css(mixc(col, col2, r(1) * 0.25));
    ctx.fill(body);
  }
  if (dry && end > cut - 1) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = css(col);
    ctx.lineWidth = Math.max(0.7 / px, mean * 0.34);
    for (let k = 0; k < 3; k++) {
      const f = -0.6 + k * 0.6 + (r(10 + k) - 0.5) * 0.2;
      const stop = Math.min(end, n - Math.floor(r(13 + k) * n * 0.2));
      if (stop <= cut - 1) continue;
      ctx.beginPath();
      for (let i = cut - 1; i <= Math.floor(stop); i++) { const q = off(f, i); if (i > cut - 1) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
      if (stop > Math.floor(stop)) { const q = offAt(f, stop); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }
  }
  if (dirs) {
    dirs.lineCap = 'round';
    for (let i = 0; i < n && i < end; i++) {
      const b = i + 1 <= end ? pts[i + 1] : (() => { const u = end - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]; })();
      dirs.strokeStyle = dirColour(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      dirs.lineWidth = Math.max(hw[i], hw[i + 1]) * 2;
      dirs.beginPath(); dirs.moveTo(pts[i][0], pts[i][1]); dirs.lineTo(b[0], b[1]); dirs.stroke();
    }
  }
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
  // (marked, running from its base to its tip; its strokes say more closely)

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
  // (laid from its base out to its tip, as a broad brush lays it, over
  // as long as a few strokes take, not put down whole)
  const laidTo = take(4);
  if (laidTo > 0) {
    const M = Math.max(2, Math.ceil(laidTo * N));
    const band = (f) => { const p = new Path2D(); p.moveTo(...lane(f, 0)); for (let i = 1; i <= M; i++) p.lineTo(...lane(f, laidTo * i / M)); for (let i = M; i >= 0; i--) p.lineTo(...lane(-f, laidTo * i / M)); p.closePath(); return p; };
    pc.fillStyle = paint(col, o.g0 - 0.04);
    pc.fill(band(0.8));
    if (dc) { dc.fillStyle = dirColour(dir[0], dir[1]); dc.fill(laidTo >= 1 ? outline : band(1)); }
  }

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
function stemLine(pc, dc, pts, w, col, seed = 0, pass = 'both', reach = Infinity, trail = 1) {
  const n = pts.length - 1;
  if (n < 1) return;
  const nrm = [], acc = [0];
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)];
    const tg = unit([b[0] - a[0], b[1] - a[1]]);
    nrm.push([-tg[1], tg[0]]);
    if (i) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = acc[n];
  if (reach <= 0.5) return;
  const idx = (s) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (acc[m] < s) lo = m + 1; else hi = m; } return lo; };
  // (the point at s along it)
  const pointAt = (s) => {
    const i = Math.max(1, idx(Math.min(total, s)));
    const u = (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
  };
  // A stem growing is painted as it grows: its line is the grown stem's,
  // laid as far as it has got (`reach`, a length along it), as a brush drags
  // it; its ground first, its strokes a little behind (by `trail` of their
  // lag, which closes as the growth ends, so they catch up, not snap on).
  const STEP = 4;
  const run = (ctx, style, width, upTo) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < n && acc[i] < upTo; i += STEP) {
      const j = Math.min(n, i + STEP);
      ctx.strokeStyle = typeof style === 'function' ? style(i, j) : style;
      ctx.lineWidth = width(i);
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      for (let q = i + 1; q <= j; q++) {
        if (acc[q] > upTo) { const e = pointAt(upTo); ctx.lineTo(e[0], e[1]); break; }
        ctx.lineTo(pts[q][0], pts[q][1]);
      }
      ctx.stroke();
    }
  };
  if (pass !== 'strokes') {
    // (the way it runs, a few points at a time)
    if (dc) run(dc, (i, j) => dirColour(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]), (i) => w(i) * 2.2, reach);
    run(pc, paint(col, 0.3), (i) => w(i) * 1.6, reach);
    if (pass === 'ground') return;
  }

  let mw = 0;
  for (let i = 0; i <= n; i += Math.max(1, n >> 3)) mw = Math.max(mw, w(i));
  const len = Math.max(mw * 6, 5);
  [-0.62, 0, 0.62].forEach((f, lane) => {
    const upTo = reach - len * (0.3 + lane * 0.2) * trail;
    let s = -hash(seed + f * 7 + 1.3) * len * 0.8;
    let q = 0;
    while (s < total && s < upTo) {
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
      const span = acc[i1] - acc[i0];
      brush(pc, line, (u) => w(ids[Math.min(ids.length - 1, Math.round(u * (ids.length - 1)))]) * 0.44,
        vary(at(sc, g), seed + q + f, 0.1), at(sc, g + 0.18), seed + q * 7 + f * 3, ends,
        span > 0 ? (upTo - acc[i0]) / span : 1);
    }
  });
  // the dark line down its shadow side: strokes with gaps between, not a
  // line drawn all along it
  const dl = len * 2.2;
  const darkTo = reach - len * 0.9 * trail;
  for (let s = -hash(seed + 5.5) * dl * 0.5, q = 0; s < total && s < darkTo; s += dl * (1.05 + hash(seed + q * 1.3) * 0.4), q++) {
    const i0 = idx(Math.max(0, s)), i1 = idx(Math.min(total, s + dl));
    if (i1 - i0 < 2 || hash(seed + q * 2.9 + 0.7) < 0.3) continue;
    const stride = Math.max(1, Math.round((i1 - i0) / 10));
    const m = (i0 + i1) >> 1;
    const away = nrm[m][0] * LIGHT[0] + nrm[m][1] * LIGHT[1] < 0 ? 1 : -1;
    const seg = [];
    for (let k = i0; k <= i1; k += stride) seg.push(add(pts[k], nrm[k], w(k) * 0.9 * away));
    const span = acc[i1] - acc[i0];
    if (seg.length > 1) brush(pc, seg, () => mw * 0.13, mixc(mixc(P.prussian, P.viridian, 0.3), col, 0.25), P.prussian, seed + q * 3.7, [s <= 0, s + dl >= total], span > 0 ? (darkTo - acc[i0]) / span : 1);
  }
}

/** A thin line (a filament, a stalk), one colour. */
function strand(pc, dc, pts, w, colour) {
  const v = take();
  if (v <= 0) return;
  if (v < 1) pts = pts.slice(0, Math.max(2, Math.ceil(v * pts.length)));
  for (const [ctx, style, k] of [[dc, dirColour(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]), 1.4], [pc, colour, 1]]) {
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
        lay(pc, () => {
          pc.fillStyle = paint(col === P.white ? P.vermilion : P.geranium, 0.35);
          ellipse(pc, add(p, [-t.d[1], t.d[0]], off), L * 0.04, L * 0.025, Math.atan2(t.d[1], t.d[0]));
          pc.fill();
        });
      }
    }
  }
  // the green throat
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], L * 0.22);
  gr.addColorStop(0, paint(mixc(P.emerald, P.chrome, 0.4), 0.55));
  gr.addColorStop(1, paint(mixc(P.emerald, P.chrome, 0.4), 0.7, 0));
  lay(pc, () => { pc.fillStyle = gr; ellipse(pc, c, L * 0.22, L * 0.18, 0); pc.fill(); });
  // stamens: pale filaments arching out, rust anthers across their tips
  for (let k = 0; k < 6; k++) {
    const phi = turn + 0.5 + (k / 6) * Math.PI * 2;
    const d = unit(add([s[0] * Math.cos(phi) * 0.8, s[1] * Math.cos(phi) * 0.8], u, 0.55 + Math.sin(phi) * 0.4));
    const pts = curve(c, d, L * (0.7 + hash(seed + k * 13) * 0.2), down, 0.18);
    strand(pc, dc, pts, L * 0.035, paint(P.sap, 0.72));
    lay(pc, () => { pc.fillStyle = paint(P.redLead, 0.32); ellipse(pc, pts[pts.length - 1], L * 0.08, L * 0.04, Math.atan2(d[0], -d[1])); pc.fill(); });
  }
  // and the pistil, the longest, a little club at its end
  const pis = curve(c, u, L * 0.85, s, 0.12);
  strand(pc, dc, pis, L * 0.045, paint(P.sap, 0.62));
  lay(pc, () => { pc.fillStyle = paint(P.sap, 0.45); ellipse(pc, pis[pis.length - 1], L * 0.055, L * 0.055, 0); pc.fill(); });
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
      const a = cl[i], b = cl[i + 1];
      lay(pc, () => {
        pc.fillStyle = paint(mixc(P.chrome, P.white, i === 5 ? 0.5 : 0.15), 0.62);
        ellipse(pc, a, L * 0.04, L * 0.022, Math.atan2(b[1] - a[1], b[0] - a[0]));
        pc.fill();
      });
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
  const R = size * 0.34;
  // his rays are not a star: each its own length and width, twisting and
  // curling, many drooping, in chrome, chrome deep and ochre, with no line
  // round each (drawn round, they were a badge's)
  const paints = [col, mixc(col, P.chromeDeep, 0.45), mixc(col, P.ochre, 0.55), mixc(P.chrome, P.white, 0.25)];
  const ring = (n, off, len, wid, g0, g1) => {
    for (let i = 0; i < n; i++) {
      const q = (k) => hash(seed + i * 3.7 + off * 11 + k * 1.31);
      const phi = ((i + off) / n) * Math.PI * 2 + (q(1) - 0.5) * 0.5;
      const d = unit(add([s[0] * Math.cos(phi), s[1] * Math.cos(phi)], u, Math.sin(phi) * 0.8));
      const L = len * (0.6 + q(2) * 0.65);
      const droop = 0.15 + q(3) * 0.5;
      petal(pc, dc, {
        base: add(c, d, R * 0.75), dir: d, len: L, seed: seed + i + off * 31, col: paints[Math.floor(q(4) * paints.length)],
        bend: (q(5) - 0.5) * 1.0, curl: droop, curlDir: rotv([-u[0], -u[1]], (q(6) - 0.5) * 1.2),
        width: (t) => wid * (0.7 + q(7) * 0.6) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.7) * (1.1 - t * 0.4) + size * 0.006,
        g0: g0 + (q(8) - 0.5) * 0.12, g1: g1 + (q(9) - 0.5) * 0.12, lanes: 2, rows: 1, veins: 0,
      });
    }
  };
  ring(12, 0.5, size * 0.56, size * 0.085, 0.3, 0.52);
  ring(15, 0, size * 0.48, size * 0.075, 0.46, 0.8);

  // the heart
  const ang = Math.atan2(s[1], s[0]);
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
  gr.addColorStop(0, paint(mixc(P.sap, P.chrome, 0.35), 0.5));
  gr.addColorStop(0.5, paint(mixc(P.ochre, P.brown, 0.4), 0.42));
  gr.addColorStop(1, paint(P.brown, 0.26));
  if (lay(pc, () => { pc.fillStyle = gr; ellipse(pc, c, R, R * 0.8, ang); pc.fill(); }) && dc) {
    ellipse(dc, c, R, R * 0.8, ang);
    dc.fillStyle = dirColour(s[0], s[1]);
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
    brush(pc, arc, () => R * 0.075, at(mixc(P.brown, P.redLead, 0.35), 0.24), at(P.redLead, 0.34), seed + k * 17);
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

// The heads painted after the first four, each after one of his (the lilac
// bush, the oleanders, the cornflowers and poppies, the gladioli, the field
// with poppies, the roses), in the same strokes: planes laid along the part.

/** A point on a disc seen three-quarters on: `a` round it, `r` out, its height squashed by `sq`. */
const onFace = (c, s, u, a, r, sq = 0.8) => add(add(c, s, Math.cos(a) * r), u, Math.sin(a) * r * sq);
/** The way round such a disc at `a`. */
const roundAt = (s, u, a, sq = 0.8) => unit(add([-s[0] * Math.sin(a), -s[1] * Math.sin(a)], u, Math.cos(a) * sq));
const across = (d) => [-d[1], d[0]];
/** A short stroke centred on p along d (a comma, with `bend`). */
function dab(pc, p, d, L, w, c1, c2, seed, bend = 0) {
  brush(pc, curve(add(p, d, -L / 2), d, L, across(d), bend, 4), () => w, c1, c2, seed);
}
/** A plane of one colour under the strokes of a head, marked running along `dir`. */
function ground(pc, dc, c, rx, ry, s, colour, dir) {
  const ang = Math.atan2(s[1], s[0]);
  if (!lay(pc, () => { pc.fillStyle = colour; ellipse(pc, c, rx, ry, ang); pc.fill(); })) return;
  if (dc) { dc.fillStyle = dirColour(dir[0], dir[1]); ellipse(dc, c, rx, ry, ang); dc.fill(); }
}
const lightOn = (d) => d[0] * LIGHT[0] + d[1] * LIGHT[1];

/**
 * A rose, as in his pink roses: a cup of short broad petals round a deep
 * heart, the rims of the inner ones curved strokes spiralling in, lit at the
 * upper left.
 */
function rose(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const R = size * 0.55;
  const sq = 0.72;
  const deep = mixc(col, P.geranium, 0.45);
  const outer = Array.from({ length: 7 }, (_, i) => ({ i, a: (i / 7) * Math.PI * 2 + (hash(seed + i * 2.3) - 0.5) * 0.5 }));
  outer.sort((x, y) => Math.sin(y.a) - Math.sin(x.a));
  for (const { a, i } of outer) {
    const q = (k) => hash(seed + i * 2.3 + k * 1.7);
    const behind = Math.sin(a) > 0;
    petal(pc, dc, {
      base: onFace(c, s, u, a, R * 0.18, sq), dir: unit(add([s[0] * Math.cos(a), s[1] * Math.cos(a)], u, Math.sin(a) * sq)),
      len: R * (0.78 + q(2) * 0.25) * (behind ? 1 : 0.88), seed: seed + i * 7, col: q(4) < 0.3 ? kin(col, seed + i) : col,
      bend: (q(3) - 0.5) * 0.35, ruffle: 0.1,
      width: (t) => R * 0.36 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.96)), 0.5) * (0.6 + 0.55 * t) + R * 0.04,
      g0: behind ? 0.42 : 0.5, g1: behind ? 0.7 : 0.86, lanes: 2, rows: 1, veins: 0,
    });
  }
  const cc = add(c, u, R * 0.05);
  ground(pc, dc, cc, R * 0.5, R * 0.5 * sq, s, paint(deep, 0.36), s);
  // the rims, from the outer in, each an arc round a little way, the next
  // starting on past it, so they wind in
  let a = hash(seed + 5) * Math.PI * 2;
  const K = 9;
  for (let k = 0; k < K; k++) {
    const f = 1 - k / K;
    const r = R * (0.1 + 0.42 * f);
    const span = 1.2 + hash(seed + k * 3.1) * 1.3;
    const arc = Array.from({ length: 9 }, (_, i) => onFace(cc, s, u, a + (i / 8) * span, r, sq));
    const m = a + span / 2;
    const lit = lightOn(unit(add([s[0] * Math.cos(m), s[1] * Math.cos(m)], u, Math.sin(m))));
    const g = 0.46 + 0.24 * f + 0.14 * lit + (hash(seed + k) - 0.5) * 0.1;
    const pc2 = mixc(col, deep, (1 - f) * 0.8);
    brush(pc, arc, () => R * (0.045 + 0.05 * f), vary(at(pc2, g), seed + k), at(pc2, g + 0.15), seed + k * 13);
    a += span * 0.7 + 0.7;
  }
  dab(pc, cc, roundAt(s, u, a, sq), R * 0.2, R * 0.035, at(deep, 0.24), at(deep, 0.32), seed + 77, 0.6);
  // the light on the rims, upper left
  for (let k = 0; k < 3; k++) {
    const q = 2.0 + k * 0.45 + (hash(seed + k * 9) - 0.5) * 0.3;
    dab(pc, onFace(cc, s, u, q, R * (0.36 + k * 0.06), sq), roundAt(s, u, q, sq), R * 0.26, R * 0.035,
      at(mixc(col, P.white, 0.6), 0.86), at(P.white, 0.8), seed + k * 31, 0.25);
  }
}

/**
 * Lilac, as in his lilac bush: a cone of small flowers, painted as a mass of
 * short dabs every way, violet and white and a little cobalt, deep on its
 * shadow side and white where the light catches it.
 */
function lilac(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const H = size * 1.7, W = size * 0.5;
  const ax = rotv(u, (hash(seed) - 0.5) * 0.35);
  const bend = (hash(seed + 1) - 0.5) * 0.3;
  const axis = (t) => add(add(c, ax, t * H - H * 0.06), s, bend * t * t * H);
  const half = (t) => W * (t < 0.2 ? 0.7 + 1.5 * t : 1 - ((t - 0.2) / 0.8) * 0.85);
  const shade = mixc(col, P.violet, 0.55);
  // its ground, in lumps
  for (let k = 0; k < 14; k++) {
    const t = hash(seed + k * 1.9) * 0.85;
    const p = add(axis(t), s, (hash(seed + k * 2.7) - 0.5) * half(t));
    ground(pc, dc, p, half(t) * 0.5, half(t) * 0.55, s, paint(mixc(shade, col, 0.4), 0.46), ax);
  }
  const lightSide = lightOn(s) > 0 ? 1 : -1;
  const dabs = [];
  for (let k = 0; k < 150; k++) {
    const r = (q) => hash(seed * 1.3 + k * 3.7 + q * 1.1);
    const t = Math.pow(r(1), 0.85) * 0.96;
    const x = (r(2) * 2 - 1);
    const p = add(axis(t), s, x * half(t) * 0.95);
    const lit = 0.65 * x * lightSide + (t - 0.4) * 0.5 + (r(3) - 0.5) * 0.5;
    const out = unit(add([s[0] * x, s[1] * x], ax, 0.5 + r(4)));
    const d = rotv(out, (r(5) - 0.5) * 1.6);
    const [pcol, g] = lit > 0.45 ? [r(6) < 0.5 ? P.white : mixc(col, P.white, 0.5), 0.8]
      : lit < -0.2 ? [r(6) < 0.6 ? shade : mixc(P.cobalt, P.violet, 0.4), 0.48]
        : [r(6) < 0.25 ? mixc(col, P.cobalt, 0.3) : col, 0.64];
    dabs.push({ p, d, g: g + (r(7) - 0.5) * 0.1, pcol, L: size * (0.14 + r(8) * 0.1) * (1 - t * 0.4), k, bend: (r(9) - 0.5) * 0.8 });
  }
  dabs.sort((a, b) => a.g - b.g);
  for (const q of dabs) dab(pc, q.p, q.d, q.L, size * 0.05 * (q.L / (size * 0.19)), vary(at(q.pcol, q.g), seed + q.k), at(q.pcol, q.g + 0.15), seed + q.k * 7, q.bend);
}

/**
 * Oleander, as in his: a cluster of small five-petalled flowers, pink and
 * salmon and white, twisted like pinwheels, among long narrow dark leaves.
 */
function oleander(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const leafCol = mixc(P.viridian, P.prussian, 0.25);
  const base = add(c, u, -size * 0.15);
  const third = hash(seed + 3) < 0.5 ? -1 : 1;
  [-1.75 - hash(seed + 1) * 0.4, 1.75 + hash(seed + 2) * 0.4, third * (0.8 + hash(seed + 4) * 0.4)].forEach((ang, i) => {
    const L = size * (1.1 + hash(seed + i * 5) * 0.35);
    petal(pc, dc, {
      base, dir: rotv(u, ang), len: L, seed: seed + i * 11, col: leafCol,
      bend: (hash(seed + i * 7) - 0.5) * 0.25, curl: 0.12, curlDir: [-u[0], -u[1]],
      width: (t) => L * 0.065 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95)), 0.5) * (1.1 - 0.6 * t) + L * 0.005,
      g0: 0.34, g1: 0.62, fold: true, lanes: 2, rows: 1, edge: true, line: P.prussian, lineW: 0.016,
    });
  });
  const n = 5;
  const heads = Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2 + hash(seed + j * 1.3) * 0.8;
    const r = size * 0.34 * Math.sqrt(0.3 + hash(seed + j * 2.1) * 0.7);
    return { j, a, p: add(add(c, s, Math.cos(a) * r), u, Math.sin(a) * r * 0.7 + size * 0.12) };
  });
  heads.sort((x, y) => Math.sin(y.a) - Math.sin(x.a));
  const twist = hash(seed + 9) < 0.5 ? 1 : -1;
  for (const { j, p } of heads) {
    const f = size * (0.3 + hash(seed + j * 4.4) * 0.08);
    const rot = hash(seed + j * 5.5) * Math.PI * 2;
    const own = hash(seed + j * 6.6) < 0.35 ? kin(col, seed + j) : col;
    for (let k = 0; k < 5; k++) {
      const phi = rot + (k / 5) * Math.PI * 2;
      const d = unit(add([s[0] * Math.cos(phi), s[1] * Math.cos(phi)], u, Math.sin(phi) * 0.85));
      petal(pc, dc, {
        base: add(p, d, f * 0.06), dir: d, len: f * (0.9 + hash(seed + j * 3 + k) * 0.2), seed: seed + j * 13 + k, col: own,
        bend: twist * 0.35,
        width: (t) => f * 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.97)), 0.55) * (0.5 + 0.6 * t) + f * 0.03,
        g0: 0.5, g1: 0.86, lanes: 2, rows: 1, veins: 0,
      });
    }
    // its eye: a few touches of a deeper pink, and one of white
    for (let k = 0; k < 3; k++) {
      const d = rotv(u, rot + k * 2.1);
      dab(pc, add(p, d, f * 0.14), d, f * 0.3, f * 0.045, at(mixc(own, P.geranium, 0.6), 0.36), at(P.geranium, 0.44), seed + j * 17 + k);
    }
    dab(pc, p, s, f * 0.14, f * 0.05, at(P.white, 0.82), at(P.white, 0.9), seed + j * 19);
  }
  // and a bud or two at its edge
  for (let k = 0; k < 2; k++) {
    const a = hash(seed + k * 8.8) * Math.PI;
    const d = unit(add([s[0] * Math.cos(a), s[1] * Math.cos(a)], u, Math.sin(a)));
    dab(pc, add(add(c, d, size * 0.55), u, size * 0.1), d, size * 0.22, size * 0.045, at(col, 0.5), at(col, 0.66), seed + k * 23, 0.2);
  }
}

/**
 * A cornflower, as in his vase of cornflowers and poppies: a ragged blue head,
 * its florets funnels flaring out of a scaled green cup, each ending in
 * a few flicks of paint; deep violet in the middle.
 */
function cornflower(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const R = size * 0.55;
  // the cup
  const cb = add(c, u, -R * 0.32);
  ground(pc, dc, cb, R * 0.27, R * 0.36, s, paint(mixc(P.sap, P.ochre, 0.3), 0.42), u);
  for (let k = 0; k < 7; k++) {
    const p = add(add(cb, s, (hash(seed + k * 2.2) - 0.5) * R * 0.4), u, (hash(seed + k * 3.3) - 0.6) * R * 0.5);
    dab(pc, p, rotv(s, (hash(seed + k) - 0.5) * 0.8), R * 0.14, R * 0.028, at(mixc(P.brown, P.sap, 0.4), 0.3), at(P.ochre, 0.5), seed + k * 5, 0.5);
  }
  dab(pc, add(add(cb, s, -lightOn(s) * R * 0.12), u, R * 0.05), u, R * 0.3, R * 0.04, at(mixc(P.sap, P.chrome, 0.3), 0.66), at(P.chrome, 0.66), seed + 51);
  const deep = mixc(col, P.violet, 0.5);
  const floret = (ang, len, k) => {
    const q = (j) => hash(seed + k * 4.7 + j * 1.3);
    const d = rotv(u, ang);
    const b = add(c, d, R * 0.08);
    const L = R * len * (0.8 + q(1) * 0.35);
    const body = curve(b, d, L * 0.72, across(d), (q(2) - 0.5) * 0.3, 5);
    const lit = lightOn(d) * 0.6 + (q(3) - 0.5) * 0.4;
    const own = q(4) < 0.35 ? kin(col, seed + k) : col;
    const g = 0.48 + 0.16 * lit;
    brush(pc, body, (t) => R * (0.04 + 0.07 * t), vary(at(own, g), seed + k), at(own, g + 0.14), seed + k * 3);
    const e = body[body.length - 1];
    const ed = unit([e[0] - body[3][0], e[1] - body[3][1]]);
    for (let j = 0; j < 4; j++) {
      const fd = rotv(ed, (j - 1.5) * 0.42 + (q(5 + j) - 0.5) * 0.2);
      brush(pc, curve(add(e, fd, -R * 0.04), fd, R * (0.2 + q(9 + j) * 0.12), across(fd), (q(13 + j) - 0.5) * 0.5, 3),
        () => R * 0.028, at(own, g + 0.12), at(own, g + 0.25), seed + k * 7 + j);
    }
  };
  const n = 12;
  for (let k = 0; k < n; k++) floret(-1.55 + (k / (n - 1)) * 3.1 + (hash(seed + k * 1.7) - 0.5) * 0.2, 0.85, k);
  for (let k = 0; k < 7; k++) {
    const d = rotv(u, (hash(seed + k * 6.1) - 0.5) * 2.4);
    dab(pc, add(add(c, d, R * 0.15), u, R * 0.05), d, R * 0.2, R * 0.04, at(deep, 0.3), at(deep, 0.4), seed + k * 29, 0.3);
  }
  for (let k = 0; k < 4; k++) floret((hash(seed + k * 9.1) - 0.5) * 1.6, 0.5, n + k);
}

/**
 * A gladiolus, as in his vases of them: a spike of funnel flowers opening up
 * it, by turns to one side and the other, the biggest at its foot, buds at
 * its tip.
 */
function gladiolus(pc, dc, h) {
  const { c, u, s, size, seed, col } = h;
  const H = size * 2.3;
  const bend = (hash(seed + 1) - 0.5) * 0.3;
  const axis = (t) => add(add(c, u, t * H), s, bend * t * t * H);
  const line = Array.from({ length: 13 }, (_, i) => axis(i / 12));
  stemLine(pc, dc, line, (i) => size * 0.04 * (1 - (i / 12) * 0.5), P.sap, seed);
  const down = [-u[0], -u[1]];
  const n = 7;
  for (let i = n - 1; i >= 0; i--) {
    const p = axis(0.02 + (i / n) * 0.92);
    const side = i % 2 ? 1 : -1;
    const q = (k) => hash(seed + i * 3.3 + k * 1.1);
    const b = size * 0.62 * (1 - (i / n) * 0.6);
    if (i >= n - 2) {
      const d = unit(add(u, s, side * 0.35));
      petal(pc, dc, {
        base: p, dir: d, len: b * 1.1, seed: seed + i * 7, col: mixc(col, P.sap, i === n - 1 ? 0.6 : 0.3),
        width: (t) => b * 0.16 * Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.7) * (1 - 0.5 * t) + b * 0.02,
        g0: 0.4, g1: 0.7, lanes: 2, rows: 1, veins: 0,
      });
      continue;
    }
    const o = unit(add([s[0] * side, s[1] * side], u, 0.5));
    const own = q(9) < 0.3 ? kin(col, seed + i) : col;
    // two petals behind, up and down it; three in front
    for (const [ang, len, g0, g1, k] of [[-0.95, 1, 0.34, 0.64, 0], [0.95, 1, 0.34, 0.64, 1], [0, 1.05, 0.4, 0.72, 2], [-0.45, 0.88, 0.48, 0.84, 3], [0.45, 0.88, 0.48, 0.84, 4]]) {
      petal(pc, dc, {
        base: add(p, o, b * 0.08), dir: rotv(o, ang), len: b * len * (0.9 + q(k) * 0.2), seed: seed + i * 17 + k, col: own,
        bend: ang * 0.15, curl: 0.12, curlDir: down, ruffle: 0.14,
        width: (t) => b * 0.28 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.97)), 0.6) * (0.45 + 0.65 * t) + b * 0.03,
        g0, g1, lanes: 2, rows: 1, veins: 0, edge: true, lineW: 0.018,
      });
    }
    dab(pc, add(p, o, b * 0.28), o, b * 0.32, b * 0.055, at(mixc(own, P.white, 0.55), 0.8), at(P.white, 0.8), seed + i * 23);
  }
}

/**
 * A poppy, as in his field of them and his vase: four broad crumpled petals
 * in vermilion, a black blotch at the foot of each, a grey-green knob in the
 * middle ringed with dark stamens.
 */
function poppy(pc, dc, h) {
  const { c, u, size, seed, col } = h;
  const L = size * 0.8;
  const blot = mixc(P.prussian, P.brown, 0.4);
  const pet = (ang, len, g0, g1, k) => petal(pc, dc, {
    base: c, dir: rotv(u, ang), len: L * len * (0.92 + hash(seed + k) * 0.16), seed: seed + k * 5,
    col: hash(seed + k * 2) < 0.35 ? kin(col, seed + k) : col,
    bend: (hash(seed + k * 3) - 0.5) * 0.25, ruffle: 0.2,
    width: (t) => L * 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.96)), 0.45) * (0.5 + 0.6 * t) + L * 0.04,
    g0, g1, lanes: 3, rows: 2, veins: 0, edge: true, lineW: 0.018,
  });
  pet(-0.55, 1, 0.3, 0.62, 1);
  pet(0.55, 1, 0.32, 0.64, 2);
  for (let k = 0; k < 6; k++) {
    const d = rotv(u, -1.0 + k * 0.4);
    dab(pc, add(c, d, L * 0.14), d, L * 0.22, L * 0.05, at(blot, 0.36), at(blot, 0.44), seed + k * 3);
  }
  const knob = add(c, u, L * 0.1);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const p = add(add(knob, rotv(u, Math.PI / 2), Math.cos(a) * L * 0.17), u, Math.sin(a) * L * 0.12);
    dab(pc, p, rotv(u, a), L * 0.08, L * 0.025, at(blot, 0.3), at(P.violet, 0.3), seed + k * 7);
  }
  ground(pc, dc, knob, L * 0.11, L * 0.08, rotv(u, -Math.PI / 2), paint(mixc(P.sap, P.white, 0.3), 0.45), u);
  dab(pc, add(knob, u, L * 0.04), rotv(u, -Math.PI / 2), L * 0.16, L * 0.025, at(P.violet, 0.36), at(P.violet, 0.5), seed + 41);
  pet(-1.45, 0.9, 0.4, 0.74, 3);
  pet(1.45, 0.9, 0.42, 0.76, 4);
}

const PAINTERS = { lily, tulip, iris, sunflower, rose, lilac, oleander, cornflower, gladiolus, poppy };

/** How long a head or a leaf takes to paint, from when its stem reaches it (ms). */
export const PAINT_MS = 8000;
// when each head and leaf began to be painted (-1: painted, before it was seen)
const begun = new WeakMap();
// how many strokes each takes
const strokeCount = new WeakMap();
let busy = false;
/** Whether a head or a leaf was still being painted, as last painted. */
export const stillPainting = () => busy;

/**
 * Paint the plant's stems, leaves and painted heads: the stems and leaves
 * behind whatever the outline still drew (`under`, a sheet of their own,
 * laid under the plant sheet), the flowers over it. `pc` is the plant sheet,
 * `dc` the direction map, `uc` the sheet for underneath; `v` the view (as
 * the sketch draws the plant). A section growing (`reveal`) is painted as it
 * grows: its stems laid as far as they have got, as a brush drags them; each
 * head and leaf, once its stem reaches it, painted stroke by stroke over
 * PAINT_MS of `time` (as a painter lays them: the petals behind, then those
 * in front, each its ground and then its strokes), at its full size. `scale`
 * is how much bigger than its outline a head is painted; `lean` the
 * player's hue, 0..1.
 */
export function paintPlant(pc, dc, uc, plant, v, reveal, scale = 1.5, lean = 0.1, time = 0) {
  v.at(pc, 0);
  v.at(dc, 0);
  v.at(uc, 0);
  dirs = dc;
  busy = false;
  const flowers = [];
  const stems = [];
  const blades = [];
  // (how far on the painting of a node is, 0..1)
  const painting = (n, growing) => {
    let t0 = begun.get(n);
    if (t0 === undefined || (t0 >= 0 && time < t0)) { t0 = growing ? time : -1; begun.set(n, t0); }
    if (t0 < 0) return 1;
    const f = Math.min(1, (time - t0) / PAINT_MS);
    if (f >= 1) begun.set(n, -1); else busy = true;
    return f;
  };
  for (const section of plant.sections || []) {
    const growing = reveal && section.step === reveal.step;
    const kMax = growing ? reveal.progress * section.steps : Infinity;
    if (growing && reveal.progress <= 0) continue;

    // the stems: the growth's straight runs drawn as the curves a stem makes
    // (once, the whole of it: while it grows it is laid along the grown
    // line, so it does not wander as it grows)
    const stemCol = mixc(P.sap, P.viridian, hash(section.step * 1.3) * 0.5);
    for (const seg of section.segments) {
      const raw = seg.points;
      if (raw.length < 2 || raw[0].k > kMax) continue;
      let pts = relaxed.get(seg);
      if (!pts || pts.n !== raw.length) {
        pts = relax(raw.map((p) => [p.x, p.y, p.w, p.k]));
        pts.n = raw.length;
        relaxed.set(seg, pts);
      }
      // how far along it the growth has got
      let reach = Infinity;
      if (growing) {
        reach = 0;
        for (let i = 1; i < pts.length; i++) {
          const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          if (pts[i][3] > kMax) { reach += d * clamp01((kMax - pts[i - 1][3]) / Math.max(1e-6, pts[i][3] - pts[i - 1][3])); break; }
          reach += d;
        }
      }
      const isBranch = (seg.depth || 0) > 0;
      // (as wide as the growth has it, flaring where a branch leaves its stem;
      // not tapered segment by segment, which ringed the stem at every joint)
      const wAt = (i) => pts[i][2] * 0.5 * STEM_DRAWN * 2.6 * (isBranch ? 1 + 0.6 * Math.exp(-i * 3 / 13) : 1);
      stems.push([pts.map((p) => [p[0], p[1]]), wAt, stemCol, section.step * 7.7 + (seg.depth || 0) * 3.1 + raw[0].k, reach, growing ? 1 - reveal.progress : 0]);
    }

    for (const n of section.nodes || []) {
      const kind = PAINTED[n.kind];
      if (!kind) continue;
      // (begun when its stem reaches it)
      if (growing && kMax < n.k) continue;
      const f = painting(n, growing);
      const size = n.size * scale;
      const u = [Math.sin(n.angle), Math.cos(n.angle)];
      // (the face turned a little to one side or the other, one way per flower)
      const s = hash(n.seed) < 0.5 ? [-u[1], u[0]] : [u[1], -u[0]];
      const seed = n.seed % 997;
      if (kind === 'blade' || kind === 'sword') {
        blades.push([{ size: n.size * 1.2, seed, u, node: n }, kind === 'blade', f]);
        continue;
      }
      flowers.push({ n, kind, size, u, s, seed, f });
    }
  }
  // (a head or a leaf being painted: as many of its strokes laid as are due)
  const laid = (n, f, paintIt) => {
    if (f >= 1) { paintIt(); return; }
    let count = strokeCount.get(n);
    if (count === undefined) { count = strokesOf((ctx, d) => paintIt(ctx, d)); strokeCount.set(n, count); }
    // (eased: it begins with a few strokes, not a rush of them, and settles)
    ink = { f: f * f * (3 - 2 * f), total: Math.max(1, count), count: 0 };
    try { paintIt(); } finally { ink = null; }
  };
  for (const [pts, w, col, seed, reach, trail] of stems) stemLine(uc, dc, pts, w, col, seed, 'ground', reach, trail);
  for (const [pts, w, col, seed, reach, trail] of stems) stemLine(uc, dc, pts, w, col, seed, 'strokes', reach, trail);
  for (const [h, wide, f] of blades) laid(h.node, f, (ctx = uc, d = dc) => blade(ctx, d, h, wide));
  // the flowers, over everything, each on its short stalk
  for (const fl of flowers) {
    const stalk = curve([fl.n.x, fl.n.y], fl.u, fl.size * 0.45, fl.s, 0.15, 4);
    // (its stalk first, then the head)
    const sf = Math.min(1, fl.f / 0.15);
    stemLine(pc, dc, stalk, () => Math.max(fl.size * 0.035, 0.8), P.sap, fl.seed, 'both', sf >= 1 ? Infinity : sf * fl.size * 0.45, 1 - sf);
    if (fl.f <= 0.15 && fl.f < 1) continue;
    const c = stalk[stalk.length - 1];
    const h = { c, u: fl.u, s: fl.s, size: fl.size, seed: fl.seed, col: flowerColour(fl.kind, lean, fl.seed) };
    laid(fl.n, fl.f >= 1 ? 1 : (fl.f - 0.15) / 0.85, (ctx = pc, d = dc) => PAINTERS[fl.kind](ctx, d, h));
  }
  dirs = null;
}
