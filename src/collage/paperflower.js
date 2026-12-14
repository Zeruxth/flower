// Paper flowers, for the collage.
//
// A flower in a collage is a cut-out: the whole head scissored out of one
// sheet in a single outline, petals and all, in a few straight snips round
// each petal, the way Matisse cut his; and its centre a second, smaller piece
// stuck on top. No two petals are quite the same length, because they were
// cut by hand.
//
// What kind of head it is decides the cut (a daisy is eight long petals with
// gaps between them, a rose five round ones, an allium a scalloped ball), and
// the head as the other looks build it decides where it is, how big, and its
// colours: the head takes its largest ink, the centre its eye's.

import { outlineOf } from '../flat/paint.js';
import { makeRng } from '../rng.js';

/** The kinds that are flowers or fruit. Foliage is left as it is built. */
export const FLOWER_KINDS = new Set([
  'disc', 'cup', 'bell', 'globe', 'spike', 'umbel', 'star', 'pod',
  'spider', 'burr', 'button', 'trumpet', 'pom',
  'lily', 'pansy', 'allium', 'drumstick', 'cactus',
]);

/**
 * How each kind is cut. A head is one piece of paper, cut round in one go the
 * way a cut-out flower is (petals and all, a single outline), and its centre a
 * second piece stuck on it: n petals round it, of a shape, cut back between
 * them to `base` of the radius, each taking `fill` of its share of the turn
 * (less than 1 and there is a gap of bare centre between them). `stretch` is
 * along the way the head faces and across it. centre is { r, style } or none.
 *
 * (It used to be made petal by petal, two rings of them, each a shade off the
 * next and each with its own cut edge and shadow: a flower of a dozen pieces
 * was a busy thing and the eye did not rest on it. A cut-out flower is a
 * silhouette, and reads at a glance.)
 */
const RECIPES = {
  disc: { n: 8, shape: 'oblong', base: 0.3, fill: 0.62, centre: { r: 0.3, style: 'disc' } },
  cup: { n: 5, shape: 'round', base: 0.55, centre: { r: 0.26, style: 'disc' } },
  globe: { n: 5, shape: 'round', base: 0.62, centre: { r: 0.2, style: 'disc' } },
  button: { n: 6, shape: 'round', base: 0.62, centre: { r: 0.38, style: 'disc' } },
  pom: { n: 7, shape: 'round', base: 0.72, centre: null },
  bell: { n: 3, shape: 'round', base: 0.55, stretch: [1.15, 0.9], centre: { r: 0.2, style: 'disc' } },
  trumpet: { n: 5, shape: 'point', base: 0.6, centre: { r: 0.24, style: 'disc' } },
  lily: { n: 6, shape: 'point', base: 0.26, centre: { r: 0.16, style: 'disc' } },
  star: { n: 5, shape: 'point', base: 0.38, centre: { r: 0.2, style: 'disc' } },
  spider: { n: 7, shape: 'point', base: 0.2, fill: 0.5, centre: { r: 0.2, style: 'disc' } },
  pansy: { n: 5, shape: 'round', base: 0.5, centre: { r: 0.3, style: 'disc' } },
  burr: { n: 12, shape: 'point', base: 0.66, centre: null },
  drumstick: { n: 10, shape: 'round', base: 0.86, centre: null },
  allium: { n: 9, shape: 'round', base: 0.8, centre: null },
  umbel: { n: 7, shape: 'round', base: 0.74, stretch: [0.7, 1.15], centre: null },
  spike: { n: 6, shape: 'round', base: 0.72, stretch: [1.5, 0.6], centre: null },
  pod: { n: 10, shape: 'round', base: 0.95, stretch: [1.25, 0.7], centre: null },
  cactus: { n: 3, shape: 'round', base: 0.5, centre: { r: 0.14, style: 'disc' } },
};

/** A petal's reach across it, t from -1 to 1 (its two notches) through 0 (its tip): 0 at the notch, 1 at the tip. */
const PROFILE = {
  round: (t) => Math.sqrt(Math.max(0, 1 - t * t)),
  oblong: (t) => (Math.abs(t) < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((Math.abs(t) - 0.55) / 0.45) ** 2))),
  point: (t) => 1 - Math.abs(t),
};
/** How many straight snips go round one petal: a cut-out is scissored, not drawn. */
const SNIPS = { round: 6, oblong: 6, point: 2 };

/**
 * The head's outline, cut in one go: round the centre, out along each petal
 * and in again at the notch between it and the next, in straight snips.
 */
function silhouette(cx, cy, R, recipe, facing, a0, rng) {
  const { n, shape, base, fill = 1, stretch = [1, 1] } = recipe;
  const prof = PROFILE[shape] || PROFILE.round;
  const snips = SNIPS[shape] || 6;
  const share = (Math.PI * 2) / n;
  const ux = Math.cos(facing), uy = Math.sin(facing);
  const at = (a, r) => {
    // in the head's own frame (along it and across it), stretched, then back
    const al = Math.cos(a - facing) * r * stretch[0], ac = Math.sin(a - facing) * r * stretch[1];
    return { x: cx + ux * al - uy * ac, y: cy + uy * al + ux * ac };
  };
  const pts = [];
  for (let k = 0; k < n; k++) {
    const mid = a0 + k * share + (rng() - 0.5) * share * 0.08;
    const reach = 0.92 + rng() * 0.12;
    const half = (share / 2) * fill;
    // the gap before this petal, at the base
    if (fill < 1) pts.push(at(mid - share / 2, R * base));
    for (let i = 0; i <= snips; i++) {
      const t = -1 + (2 * i) / snips;
      const r = R * (base + (reach - base) * prof(t)) * (1 + (rng() - 0.5) * 0.03);
      pts.push(at(mid + t * half, r));
    }
  }
  return pts;
}

/** A centre: a disc cut in a dozen snips, or a strip fringed and rolled, its edge in teeth. */
function centre(cx, cy, r, style, rng) {
  const fringe = style === 'fringe';
  const n = fringe ? 22 : 12;
  const pts = [];
  const a0 = rng() * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * Math.PI * 2;
    const rr = r * (fringe && k % 2 ? 0.74 : 1) * (1 + (rng() - 0.5) * 0.08);
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  return pts;
}

/** A colour a little off another: petals cut from one sheet are never quite one shade. */
const tone = (ink, f, tag) => ({ rgb: ink.rgb.map((q) => Math.min(1, q * f)), hex: `${ink.hex || ink.rgb.join(',')}~${tag}` });

/** Which part of a head a shape is, from its depth (plant2d.js ROLE_Z): 1 stalk, 2 part, 3 cup, 4 eye. */
const roleOf = (s) => Math.round((((s.z % 1) + 1) % 1) * 1000) % 10;

/**
 * The paper flower for a head, from the shapes the head is built of: where it
 * is and how big (their extent), and its inks. Returns its pieces in the order
 * they are laid, each { pts, ink }, the stalk first; or null if the head has
 * nothing to it.
 */
export function paperFlower(node, shapes) {
  if (!shapes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const area = new Map();
  let eyeInk = null, eyeArea = 0, stalkInk = null;
  for (const s of shapes) {
    const o = outlineOf(s);
    let a = 0;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
      a += (o[j].x * o[i].y - o[i].x * o[j].y) / 2;
      const q = o[i];
      if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x;
      if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y;
    }
    a = Math.abs(a);
    const role = roleOf(s);
    if (role === 1 && s.type === 'band') { stalkInk = stalkInk || s.ink; continue; }
    if (role === 4) { if (a > eyeArea) { eyeArea = a; eyeInk = s.ink; } continue; }
    area.set(s.ink, (area.get(s.ink) || 0) + a);
  }
  let petalInk = null, best = -1;
  for (const [ink, a] of area) if (a > best) { best = a; petalInk = ink; }
  petalInk = petalInk || eyeInk || shapes[0].ink;
  eyeInk = eyeInk && eyeInk !== petalInk ? eyeInk : tone(petalInk, 0.55, 'eye');
  stalkInk = stalkInk || tone(petalInk, 0.5, 'stalk');

  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const R = Math.max(x1 - x0, y1 - y0) / 2;
  const rng = makeRng(node.seed * 7 + 13);
  const recipe = RECIPES[node.kind] || RECIPES.disc;
  const pieces = [];
  // the stalk: a strip from the stem to where the flower is stuck down
  const sw = Math.max(node.size * 0.045, R * 0.06);
  const dx = cx - node.x, dy = cy - node.y, dl = Math.hypot(dx, dy);
  if (dl > R * 0.3) {
    const nx = -dy / dl * sw, ny = dx / dl * sw;
    pieces.push({ pts: [
      { x: node.x + nx, y: node.y + ny }, { x: cx + nx * 0.8, y: cy + ny * 0.8 },
      { x: cx - nx * 0.8, y: cy - ny * 0.8 }, { x: node.x - nx, y: node.y - ny },
    ], ink: stalkInk, stalk: true });
  }
  const facing = Math.atan2(dy, dx);
  const a0 = rng() * Math.PI * 2;
  // the flower, one piece; then its centre, another, stuck on it
  pieces.push({ pts: silhouette(cx, cy, R, recipe, facing, a0, rng), ink: petalInk });
  if (recipe.centre) pieces.push({ pts: centre(cx, cy, R * recipe.centre.r, recipe.centre.style, rng), ink: eyeInk, centre: true });
  return pieces;
}
