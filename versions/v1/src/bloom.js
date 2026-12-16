// How a flower or a leaf comes out while its section grows.
//
// A head used to be drawn at its own shape, scaled up from nothing over the
// couple of steps it took the stem to reach it: on screen, a finished flower
// zooming in. Nothing grows like that. A flower is a bud first, its petals
// pressed together and pointing the way the stalk does; it fattens, and then
// the petals part and swing out to where they will stay, the eye of it showing
// last. A leaf unrolls: it comes out long and folded, and widens after.
//
// Every look builds its heads its own way, so this works on what they build,
// not on how: given where a head's points ended up, it moves them. That keeps
// one opening for every look, whatever each makes a petal from.

/** The kinds that are leaves: they unroll rather than open. */
export const FOLIAGE = new Set(['leaf', 'heart', 'lobed', 'strap', 'fan', 'frond', 'trefoil']);

/**
 * How long a head takes to come out, in the same units as a section's reveal
 * (the whole stem is 1). The last head, at the stem's very end, opens after
 * the stem has stopped, in the time main.js leaves for it.
 */
export const OPEN_SPAN = 0.5;

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => ease(clamp01((x - a) / (b - a)));

/**
 * How far out a head is, 0 (not started) to 1 (as it stays). It starts when
 * the stem reaches it. `reveal.bloom` runs on past the stem's 1 while the last
 * heads open; a caller without it gets the same span squeezed into the stem's.
 */
export function openOf(section, node, reveal) {
  if (!reveal || section.step !== reveal.step) return 1;
  const clock = reveal.bloom ?? reveal.progress * (1 + OPEN_SPAN);
  const at = Math.min(1, (node.k ?? 0) / Math.max(1, section.steps));
  return clamp01((clock - at) / OPEN_SPAN);
}

/**
 * The move that takes a head as built to the head as it is at `open`.
 *
 * `pts` are where the head's points are, as [x, y]. Returns null when there is
 * nothing to do, or a function of a point giving [x, y, scale, turn]: where it
 * goes, how much anything measured there (a radius, a width) shrinks, and how
 * far it turned (for a normal).
 */
export function bloomWarp(node, open, pts) {
  if (open >= 1) return null;
  const S = Math.max(1, node.size);
  // the head's own frame: u out along the way it grows, v across
  const su = Math.sin(node.angle ?? 0);
  const cu = Math.cos(node.angle ?? 0);
  const local = (x, y) => {
    const dx = x - node.x, dy = y - node.y;
    return [dx * su + dy * cu, dx * cu - dy * su];
  };
  const world = (u, v) => [node.x + u * su + v * cu, node.y + u * cu - v * su];

  // it grows from a speck to full size over the first half
  const g = lerp(0.1, 1, smooth(0, 0.5, open));

  if (FOLIAGE.has(node.kind)) {
    // long first, wide after: a leaf comes out folded along its rib
    const w = lerp(0.12, 1, smooth(0.15, 1, open));
    return (x, y) => {
      const [u, v] = local(x, y);
      const [X, Y] = world(u * g, v * g * w);
      return [X, Y, g * (0.4 + 0.6 * w), 0];
    };
  }

  // The middle of the head: where its parts gather, past the stalk.
  let hu = 0, hv = 0, hn = 0;
  for (const [x, y] of pts) {
    const [u, v] = local(x, y);
    if (u > 0.3 * S) { hu += u; hv += v; hn++; }
  }
  if (hn) { hu /= hn; hv /= hn; } else { hu = 0.6 * S; hv = 0; }

  // closed: every part turned to point the way the stalk does, pulled in to
  // the base of the head, the eye of it inside; then they swing out
  const c = 1 - smooth(0.28, 1, open);
  return (x, y) => {
    const [u, v] = local(x, y);
    // the stalk itself only grows
    if (u < hu * 0.8 && Math.abs(v - hv) < S * 0.09) {
      const [X, Y] = world(u * g, v * g);
      return [X, Y, g, 0];
    }
    const du = u - hu, dv = v - hv;
    const r = Math.hypot(du, dv);
    const th = Math.atan2(dv, du);
    const th2 = th * (1 - 0.86 * c);
    // the middle in tight: petal bases close round the eye, and the eye shrinks
    const pinch = (1 - 0.38 * c) * (1 - 0.72 * c * (1 - smooth(0.1 * S, 0.55 * S, r)));
    const r2 = r * pinch;
    const U = hu + r2 * Math.cos(th2), V = hv + r2 * Math.sin(th2);
    const [X, Y] = world(U * g, V * g);
    // (the frame is mirrored, so a turn in it is the other way in the world)
    return [X, Y, g * pinch, -(th2 - th)];
  };
}

/**
 * The same, on a built mesh: vertices `v0` up to `v1` of a flat array with
 * `F` floats a vertex, position first and normal next. Depth comes in with the
 * scale, and a normal turns with the surface it belongs to.
 */
export function warpVerts(d, v0, v1, F, node, open) {
  if (open >= 1 || v1 <= v0) return;
  const pts = [];
  let zs = 0;
  for (let v = v0; v < v1; v++) { pts.push([d[v * F], d[v * F + 1]]); zs += d[v * F + 2]; }
  const zMid = zs / (v1 - v0);
  const warp = bloomWarp(node, open, pts);
  if (!warp) return;
  for (let v = v0; v < v1; v++) {
    const o = v * F;
    const [x, y, s, turn] = warp(d[o], d[o + 1]);
    d[o] = x; d[o + 1] = y;
    d[o + 2] = zMid + (d[o + 2] - zMid) * s;
    if (turn) {
      const c = Math.cos(turn), sn = Math.sin(turn);
      const nx = d[o + 3], ny = d[o + 4];
      d[o + 3] = nx * c - ny * sn; d[o + 4] = nx * sn + ny * c;
    }
  }
}
