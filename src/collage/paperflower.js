// Paper flowers, for the collage.
//
// A flower in a collage is not a drawing of a flower cut out in one piece: it
// is made the way paper flowers are made. Every petal is cut on its own, with
// a few straight snips of the scissors, and they are laid down in rings round
// a centre, the back ring first, each petal over the one before; then the
// centre, a disc or a fringed strip rolled up, goes on top. No two petals are
// quite the same length, angle or shade, because they were cut by hand from
// the same sheet.
//
// What kind of head it is decides the recipe (a daisy is one ring of long
// petals, a rose three rings of round ones, an allium a ball of small stars),
// and the head as the other looks build it decides where it is, how big, and
// its colours: the petals take its largest ink, the centre its eye's.

import { outlineOf } from '../flat/paint.js';
import { makeRng } from '../rng.js';

/** The kinds that are flowers or fruit. Foliage is left as it is built. */
export const FLOWER_KINDS = new Set([
  'disc', 'cup', 'bell', 'globe', 'spike', 'umbel', 'star', 'pod',
  'spider', 'burr', 'button', 'trumpet', 'pom',
  'lily', 'pansy', 'allium', 'drumstick', 'cactus',
]);

/**
 * How each kind is made. A ring is { n petals, L length and W width (of the
 * flower's radius), shape, turn (of a petal's spacing, against the ring
 * before) }. centre is { r, style: 'disc' | 'fringe' } or null. florets is a
 * cluster: { n, spread: 'ball' | 'dome' | 'column' } of small five-petal stars.
 */
const RECIPES = {
  disc: { rings: [{ n: 13, L: 1.0, W: 0.2, shape: 'round' }], centre: { r: 0.3, style: 'fringe' } },
  cup: { rings: [{ n: 6, L: 1.0, W: 0.62, shape: 'round' }, { n: 5, L: 0.72, W: 0.6, shape: 'round', turn: 0.5 }, { n: 4, L: 0.46, W: 0.62, shape: 'round', turn: 0.3 }], centre: { r: 0.15, style: 'disc' } },
  globe: { rings: [{ n: 7, L: 1.0, W: 0.55, shape: 'round' }, { n: 6, L: 0.78, W: 0.55, shape: 'round', turn: 0.5 }, { n: 5, L: 0.56, W: 0.58, shape: 'round', turn: 0.4 }, { n: 4, L: 0.34, W: 0.62, shape: 'round', turn: 0.5 }], centre: null },
  button: { rings: [{ n: 9, L: 1.0, W: 0.42, shape: 'round' }, { n: 8, L: 0.66, W: 0.42, shape: 'round', turn: 0.5 }], centre: { r: 0.3, style: 'disc' } },
  pom: { rings: [{ n: 11, L: 1.0, W: 0.32, shape: 'round' }, { n: 10, L: 0.8, W: 0.32, shape: 'round', turn: 0.5 }, { n: 8, L: 0.6, W: 0.34, shape: 'round', turn: 0.5 }, { n: 6, L: 0.4, W: 0.38, shape: 'round', turn: 0.5 }], centre: null },
  bell: { rings: [{ n: 5, L: 1.0, W: 0.78, shape: 'broad' }], centre: { r: 0.22, style: 'fringe' } },
  trumpet: { rings: [{ n: 5, L: 1.0, W: 0.55, shape: 'point' }, { n: 5, L: 0.55, W: 0.6, shape: 'round', turn: 0.5 }], centre: { r: 0.14, style: 'disc' } },
  lily: { rings: [{ n: 3, L: 1.0, W: 0.38, shape: 'point' }, { n: 3, L: 0.92, W: 0.36, shape: 'point', turn: 0.5 }], centre: { r: 0.2, style: 'fringe' } },
  star: { rings: [{ n: 8, L: 1.0, W: 0.24, shape: 'point' }], centre: { r: 0.22, style: 'disc' } },
  spider: { rings: [{ n: 11, L: 1.0, W: 0.09, shape: 'strip' }], centre: { r: 0.16, style: 'disc' } },
  pansy: { rings: [{ n: 5, L: 0.9, W: 0.86, shape: 'broad' }], centre: { r: 0.3, style: 'blotch' } },
  burr: { rings: [{ n: 16, L: 1.0, W: 0.16, shape: 'point' }], centre: { r: 0.52, style: 'fringe' } },
  drumstick: { rings: [], centre: { r: 0.85, style: 'fringe' } },
  allium: { florets: { n: 10, spread: 'ball' } },
  umbel: { florets: { n: 7, spread: 'dome' } },
  spike: { florets: { n: 6, spread: 'column' } },
  pod: { rings: [{ n: 1, L: 1.0, W: 0.5, shape: 'round', from: -0.5 }], centre: null },
  cactus: { rings: [{ n: 3, L: 0.9, W: 0.7, shape: 'round' }], centre: { r: 0.12, style: 'disc' } },
};

/** A petal's half-width along it, 0 at its base and 1 at its tip, as a fraction of its width. */
const PROFILE = {
  // (an ellipse's end: a round petal's tip is round, it does not come to a point)
  round: (t) => Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.55) ** 2)) * Math.min(1, 0.35 + t * 2),
  broad: (t) => Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.62) ** 2)) * Math.min(1, 0.3 + t * 2.2),
  point: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.85),
  strip: (t) => Math.min(1, t * 5) * (1 - Math.pow(t, 8)) * 0.5,
};

/**
 * One petal, as cut: a few straight snips round its outline (the fewer, the
 * plainer the scissors), from `r0` out along angle `a`, `L` long and `W` wide.
 */
function petal(cx, cy, a, r0, L, W, shape, rng) {
  const prof = PROFILE[shape] || PROFILE.round;
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const N = shape === 'strip' ? 4 : shape === 'point' ? 7 : 10;
  const side = (s) => {
    const out = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const h = (W / 2) * prof(t) * (1 + (rng() - 0.5) * 0.14);
      const d = r0 + L * t;
      out.push({ x: cx + ux * d + nx * h * s, y: cy + uy * d + ny * h * s });
    }
    return out;
  };
  const up = side(1), down = side(-1).reverse();
  // (the base is tucked under the centre: one point there, not two)
  return [...up.slice(0, -1), ...down.slice(0, -1)];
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

  if (recipe.florets) {
    // a cluster: small five-petal stars, each its own piece, packed into the head
    const { n, spread } = recipe.florets;
    const fr = R * (spread === 'column' ? 0.36 : 0.42);
    for (let k = 0; k < n; k++) {
      let fx, fy;
      if (spread === 'column') {
        const t = n > 1 ? k / (n - 1) : 0.5;
        const along = (t - 0.5) * R * 1.4;
        fx = cx + Math.cos(facing) * along + (rng() - 0.5) * R * 0.3;
        fy = cy + Math.sin(facing) * along + (rng() - 0.5) * R * 0.3;
      } else {
        const ang = a0 + k * 2.39996;
        const rad = R * 0.62 * Math.sqrt((k + 0.5) / n);
        fx = cx + Math.cos(ang) * rad;
        fy = cy + Math.sin(ang) * rad * (spread === 'dome' ? 0.7 : 1);
      }
      const ink = tone(petalInk, 0.9 + rng() * 0.2, `f${k}`);
      const fa = rng() * Math.PI * 2;
      for (let j = 0; j < 5; j++) {
        pieces.push({ pts: petal(fx, fy, fa + (j / 5) * Math.PI * 2, 0, fr, fr * 0.55, 'point', rng), ink });
      }
      pieces.push({ pts: centre(fx, fy, fr * 0.22, 'disc', rng), ink: eyeInk, centre: true });
    }
    return pieces;
  }

  let turn = 0;
  recipe.rings.forEach((ring, ri) => {
    turn += ring.turn || 0;
    for (let k = 0; k < ring.n; k++) {
      const a = (ring.n === 1 ? facing : a0) + ((k + turn) / ring.n) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const L = R * ring.L * (0.92 + rng() * 0.14);
      const from = (ring.from ?? 0.08) * R;
      // a shade off each other, and each ring further in a shade deeper, as layered petals are
      const ink = tone(petalInk, (1 - ri * 0.06) * (0.95 + rng() * 0.1), `r${ri}p${k}`);
      pieces.push({ pts: petal(cx, cy, a, from, L - from, R * ring.W, ring.shape, rng), ink });
    }
  });
  if (recipe.centre) {
    const c = recipe.centre;
    if (c.style === 'blotch') {
      // a pansy's face: a dark round over the petals, and the eye on it
      pieces.push({ pts: centre(cx, cy, R * c.r, 'disc', rng), ink: tone(petalInk, 0.55, 'blotch'), centre: true });
      pieces.push({ pts: centre(cx, cy, R * c.r * 0.4, 'disc', rng), ink: eyeInk, centre: true });
    } else {
      pieces.push({ pts: centre(cx, cy, R * c.r, c.style, rng), ink: eyeInk, centre: true });
    }
  }
  return pieces;
}
