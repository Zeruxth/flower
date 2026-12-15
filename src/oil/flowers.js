// The flowers of the oil look, painted from life.
//
// Every other look draws a head as the growth's outline of it (plant2d.js):
// right for a print, a stitch or a cut paper, but a picture of a flower, not
// a flower. The oil look is after Van Gogh's flowers, and those are real
// ones: lilies with their tepals curling back and their stamens out, tulips
// in a cup, irises with their falls hanging and their standards up,
// sunflowers. So in oil the flower heads are left out of the outline and
// painted here instead, on the same sheet and in the same code (see
// gradient.js, partCode): which part in red, how light in green, and in blue
// how far round the wheel from the player's petal colour this flower is.
//
// Each petal is modelled as it is painted: dark in its throat, lighter to
// its tip, darker down the side that turns away, with its veins in; a lily
// is spotted and a sunflower's heart is seeded. And each writes, to a second
// sheet, the way it runs, so the oil's strokes go along a petal the way a
// painter's do, not across it.

import { clamp01 } from '../rng.js';

/** Which heads are painted here, and as what. Every other kind keeps its outline. */
export const PAINTED = {
  lily: 'lily', spider: 'lily', star: 'lily',
  cup: 'tulip', bell: 'tulip', trumpet: 'tulip', button: 'tulip', drumstick: 'tulip',
  pansy: 'iris', spike: 'iris',
  disc: 'sunflower', pom: 'sunflower',
};
export const PAINTED_KINDS = new Set(Object.keys(PAINTED));

// gradient.js's PART_CODE, as bytes
const PART = { stem: 32, leaf: 96, petal: 159, eye: 223 };
const code = (part, g, b = 0.5) => `rgb(${PART[part]},${Math.round(clamp01(g) * 255)},${Math.round(clamp01(b) * 255)})`;
const codeA = (part, g, b, a) => `rgba(${PART[part]},${Math.round(clamp01(g) * 255)},${Math.round(clamp01(b) * 255)},${a})`;

/** A direction in the world (y up) as the direction map keeps it: the doubled angle on the page (y down). */
function dirColour(dx, dy) {
  const a = Math.atan2(-dy, dx);
  return `rgb(${Math.round((0.5 + 0.5 * Math.cos(2 * a)) * 255)},${Math.round((0.5 + 0.5 * Math.sin(2 * a)) * 255)},0)`;
}

/** A small, steady hash of a number, 0..1. */
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const rotv = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/**
 * One petal: a centreline from `base` along `dir`, bending to one side by
 * `bend` and curling towards `curlDir` by `curl` (both in lengths), as wide
 * as `width(t)` either side, and filled from `g0` in its throat to `g1` at
 * its tip, darker down one side. `b` is its hue code. Draws to the plant
 * sheet and the direction map.
 */
function petal(pc, dc, o) {
  const N = 16;
  const { base, dir, len } = o;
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
    const ruff = o.ruffle ? 1 + o.ruffle * Math.sin(t * 23 + o.seed * 7) * Math.sin(t * Math.PI) : 1;
    const w = o.width(t) * ruff;
    left.push(add(cl[i], nrm, w));
    right.push(add(cl[i], nrm, -w * (o.lop || 1)));
  }
  const outline = new Path2D();
  outline.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i <= N; i++) outline.lineTo(left[i][0], left[i][1]);
  for (let i = N; i >= 0; i--) outline.lineTo(right[i][0], right[i][1]);
  outline.closePath();

  // the petal, dark in its throat and light to its tip
  const tip = cl[N];
  const gl = pc.createLinearGradient(base[0], base[1], tip[0], tip[1]);
  gl.addColorStop(0, code(o.part || 'petal', o.g0, o.b));
  gl.addColorStop(0.45, code(o.part || 'petal', (o.g0 + o.g1) * 0.5 + 0.08, o.b));
  gl.addColorStop(1, code(o.part || 'petal', o.g1, o.b));
  pc.fillStyle = gl;
  pc.fill(outline);

  pc.save();
  pc.clip(outline);
  pc.globalCompositeOperation = 'source-atop';
  // the side that turns from the light (the light is from the upper left)
  const mid = cl[N >> 1];
  const away = side[0] * -0.6 + side[1] * 0.75 < 0 ? 1 : -1;
  const w0 = o.width(0.5);
  const gs = pc.createLinearGradient(...add(mid, side, w0 * away), ...add(mid, side, -w0 * away));
  gs.addColorStop(0, codeA(o.part || 'petal', o.g0 - 0.1, o.b, 0.55));
  gs.addColorStop(0.55, codeA(o.part || 'petal', o.g0, o.b, 0));
  pc.fillStyle = gs;
  pc.fill(outline);
  // its edge, a darker line inside it, so one petal stands off the next
  if (o.edge) {
    pc.strokeStyle = codeA(o.part || 'petal', o.g0 - 0.12, o.b, 0.85);
    pc.lineWidth = len * 0.035;
    pc.stroke(outline);
  }
  // its veins, from the throat outwards
  if (o.veins) {
    pc.lineCap = 'round';
    for (let k = -o.veins; k <= o.veins; k++) {
      const f = k / (o.veins + 0.5);
      pc.beginPath();
      for (let i = 0; i <= N * o.veinReach; i++) {
        const t = i / N;
        const a = cl[Math.max(0, i - 1)], b = cl[Math.min(N, i + 1)];
        const tg = unit([b[0] - a[0], b[1] - a[1]]);
        const q = add(cl[i], [-tg[1], tg[0]], o.width(t) * f * 0.85);
        if (i === 0) pc.moveTo(q[0], q[1]); else pc.lineTo(q[0], q[1]);
      }
      pc.strokeStyle = codeA(o.part || 'petal', o.veinG ?? o.g0 - 0.15, o.b, 0.7);
      pc.lineWidth = len * 0.018;
      pc.stroke();
    }
  }
  pc.restore();

  // the way it runs, for the strokes
  if (dc) {
    dc.save();
    dc.clip(outline);
    dc.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const a = cl[i], b = cl[i + 1];
      dc.strokeStyle = dirColour(b[0] - a[0], b[1] - a[1]);
      dc.lineWidth = o.width(i / N) * 2.6 + len * 0.05;
      dc.beginPath(); dc.moveTo(a[0], a[1]); dc.lineTo(b[0], b[1]); dc.stroke();
    }
    dc.restore();
  }
  return cl;
}

/** A line of the plant (a stalk, a filament), to both sheets. */
function strand(pc, dc, pts, w, colour) {
  pc.lineCap = 'round';
  pc.lineJoin = 'round';
  pc.strokeStyle = colour;
  pc.lineWidth = w;
  pc.beginPath();
  pts.forEach((p, i) => (i ? pc.lineTo(p[0], p[1]) : pc.moveTo(p[0], p[1])));
  pc.stroke();
  if (!dc) return;
  dc.lineCap = 'round';
  dc.lineWidth = w * 1.4;
  for (let i = 0; i < pts.length - 1; i++) {
    dc.strokeStyle = dirColour(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    dc.beginPath(); dc.moveTo(...pts[i]); dc.lineTo(...pts[i + 1]); dc.stroke();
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
  const { c, u, s, size, seed, hue } = h;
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
      base: c, dir: t.d, len: L * fore * (0.9 + hash(seed + t.i * 3) * 0.2), seed: seed + t.i,
      // a tepal curls back and down at its tip
      bend: (hash(seed + t.i * 5) - 0.5) * 0.4, curl: 0.55, curlDir: down, ruffle: 0.06, edge: true,
      width: (q) => L * 0.19 * Math.pow(Math.sin(Math.PI * Math.min(1, q * 1.03)), 0.7) * (1 - q * 0.3) + L * 0.015,
      g0: back ? 0.4 : 0.6, g1: back ? 0.7 : 0.95, b: hue, veins: 1, veinReach: 0.7, veinG: back ? 0.55 : 0.7,
    });
    // spots on the inside, the near tepals only
    if (!back) {
      for (let k = 0; k < 7; k++) {
        const q = 0.15 + hash(seed + t.i * 11 + k) * 0.4;
        const p = cl[Math.round(q * 16)];
        const off = (hash(seed + k * 7 + t.i) - 0.5) * L * 0.18;
        const at = add(p, [-t.d[1], t.d[0]], off);
        pc.fillStyle = code('petal', 0.28, hue - 0.06);
        ellipse(pc, at, L * 0.018, L * 0.012, Math.atan2(t.d[1], t.d[0]));
        pc.fill();
      }
    }
  }
  // the green throat
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], L * 0.22);
  gr.addColorStop(0, code('leaf', 0.75, 0.5));
  gr.addColorStop(1, codeA('leaf', 0.8, 0.5, 0));
  pc.fillStyle = gr;
  ellipse(pc, c, L * 0.22, L * 0.18, 0);
  pc.fill();
  // stamens: pale filaments arching out, rust-dark anthers across their tips
  for (let k = 0; k < 6; k++) {
    const phi = turn + 0.5 + (k / 6) * Math.PI * 2;
    const d = unit(add([s[0] * Math.cos(phi) * 0.8, s[1] * Math.cos(phi) * 0.8], u, 0.55 + Math.sin(phi) * 0.4));
    const pts = curve(c, d, L * (0.7 + hash(seed + k * 13) * 0.2), down, 0.18);
    strand(pc, dc, pts, L * 0.018, code('leaf', 0.82, 0.5));
    const e = pts[pts.length - 1];
    pc.fillStyle = code('eye', 0.3, 0.35);
    ellipse(pc, e, L * 0.06, L * 0.022, Math.atan2(d[0], -d[1]));
    pc.fill();
  }
  // and the pistil, the longest, a little club at its end
  const pis = curve(c, u, L * 0.85, s, 0.12);
  strand(pc, dc, pis, L * 0.024, code('leaf', 0.7, 0.5));
  pc.fillStyle = code('leaf', 0.55, 0.5);
  ellipse(pc, pis[pis.length - 1], L * 0.035, L * 0.035, 0);
  pc.fill();
}

/**
 * A tulip: a cup of petals, three behind and three in front, each an egg
 * shape, dark at its base where the cup closes and light at its rim.
 */
function tulip(pc, dc, h) {
  const { c, u, s, size, seed, hue } = h;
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
      base, dir: d, len: H * (p.front ? 0.92 : 1) * (0.94 + hash(seed + p.off * 9) * 0.1), seed: seed + p.off * 3,
      bend: -p.off * 0.06, curl: 0,
      // an egg: full above its middle, closing to a soft point
      width: (q) => W * Math.pow(Math.sin(Math.PI * Math.min(1, q * 0.98)), 0.55) * (0.62 + 0.45 * q) * (1 - Math.pow(q, 6) * 0.6) + W * 0.05,
      g0: p.back ? 0.3 : 0.42, g1: p.back ? 0.66 : (p.front ? 0.88 : 0.8), b: hue,
      veins: 2, veinReach: 0.85, veinG: p.back ? 0.38 : 0.5, edge: true,
    });
  }
}

/**
 * An iris, as in the field of them: three standards up, ruffled, cupping in;
 * three falls hanging out and down, dark-veined at the throat, a yellow
 * beard down the middle of each.
 */
function iris(pc, dc, h) {
  const { c, u, s, size, seed, hue } = h;
  const L = size * 1.0;
  const down = [-u[0], -u[1]];
  const fall = (ang, scale) => {
    const d = rotv(u, ang);
    const cl = petal(pc, dc, {
      base: c, dir: d, len: L * 1.05 * scale, seed: seed + ang, bend: 0, curl: 0.7, curlDir: down,
      width: (q) => L * 0.25 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(q, 0.7) * 0.98)), 0.7) * (0.5 + 0.6 * q) + L * 0.03,
      g0: 0.2, g1: 0.6, b: hue, veins: 3, veinReach: 0.45, veinG: 0.12, ruffle: 0.08,
    });
    // the beard
    strand(pc, null, cl.slice(1, 8), L * 0.05, code('eye', 0.78, 0.5));
  };
  const standard = (ang, g1) => petal(pc, dc, {
    base: add(c, u, L * 0.05), dir: rotv(u, ang), len: L * 0.95, seed: seed + ang * 5,
    bend: -ang * 0.4, curl: 0,
    width: (q) => L * 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, q)), 0.6) * (0.7 + 0.4 * q) + L * 0.02,
    g0: 0.35, g1, b: hue, veins: 1, veinReach: 0.6, veinG: 0.3, ruffle: 0.12,
  });
  standard(-0.55, 0.7);
  standard(0.55, 0.72);
  fall(-1.55, 0.95);
  fall(1.55, 0.95);
  fall(Math.PI * 0.96, 0.55);   // the one towards us, seen short
  standard((hash(seed) - 0.5) * 0.15, 0.85);
}

/**
 * A sunflower: a ring of rays round a big seeded heart, seen three-quarters
 * on, the rays at the back darker than those in front.
 */
function sunflower(pc, dc, h) {
  const { c, u, s, size, seed, hue } = h;
  const R = size * 0.42;
  const n = 18;
  const rays = [];
  for (let i = 0; i < n; i++) {
    const phi = (i / n) * Math.PI * 2 + hash(seed + i) * 0.2;
    rays.push({ phi, depth: Math.sin(phi), i });
  }
  rays.sort((a, b) => a.depth - b.depth);
  for (const r of rays) {
    const d = unit(add([s[0] * Math.cos(r.phi), s[1] * Math.cos(r.phi)], u, Math.sin(r.phi) * 0.72));
    const back = r.depth > 0.2;
    petal(pc, dc, {
      base: add(c, d, R * 0.6), dir: d, len: size * 0.62 * (0.85 + hash(seed + r.i * 3) * 0.3), seed: seed + r.i,
      bend: (hash(seed + r.i * 7) - 0.5) * 0.5, curl: 0.12, curlDir: [-u[0], -u[1]],
      width: (q) => size * 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, q)), 0.6) + size * 0.01,
      g0: back ? 0.42 : 0.55, g1: back ? 0.68 : 0.88, b: hue, veins: 0,
    });
  }
  // the heart: dark, seeded in a spiral, lighter at its rim
  const ang = Math.atan2(s[1], s[0]);
  const gr = pc.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
  gr.addColorStop(0, code('eye', 0.08, 0.5));
  gr.addColorStop(0.7, code('eye', 0.18, 0.5));
  gr.addColorStop(1, code('eye', 0.4, 0.5));
  pc.fillStyle = gr;
  ellipse(pc, c, R, R * 0.75, ang);
  pc.fill();
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < 70; k++) {
    const rr = Math.sqrt(k / 70) * R * 0.92;
    const a = k * golden;
    const p = add(add(c, s, Math.cos(a) * rr), u, Math.sin(a) * rr * 0.75);
    pc.fillStyle = code('eye', k % 3 ? 0.04 : 0.5, 0.5);
    ellipse(pc, p, R * 0.05, R * 0.04, a);
    pc.fill();
  }
}

const PAINTERS = { lily, tulip, iris, sunflower };

/**
 * Paint every painted head of the plant onto the plant sheet `pc` and the
 * direction map `dc`, in the view `v` (as the sketch draws the plant). A
 * head opens as plant2d's do while its section grows. `scale` is how much
 * bigger than its outline a head is painted.
 */
export function paintFlowers(pc, dc, plant, v, reveal, scale = 1.5) {
  v.at(pc, 0);
  if (dc) v.at(dc, 0);
  for (const section of plant.sections || []) {
    const growing = reveal && section.step === reveal.step;
    const kMax = growing ? reveal.progress * section.steps : Infinity;
    if (growing && reveal.progress <= 0) continue;
    // (each section's flowers a little their own colour, as plant2d's are)
    const secHue = 0.5 + (hash(section.step * 3.1) - 0.5) * 0.12;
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
      const stalk = curve([n.x, n.y], u, size * 0.45, s, 0.15, 4);
      strand(pc, dc, stalk, Math.max(size * 0.06, 1), code('stem', 0.45, 0.5));
      const c = stalk[stalk.length - 1];
      // the iris is a blue, the rest the player's petal colour, turned by flower
      const hue = clamp01(secHue + (kind === 'iris' ? 0.2 : 0) + (hash(n.seed + 9) - 0.5) * 0.08);
      PAINTERS[kind](pc, dc, { c, u, s, size, seed: n.seed % 997, hue });
    }
  }
  pc.globalCompositeOperation = 'source-over';
}
