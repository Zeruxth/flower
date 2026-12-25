// Coloured pencil: the scene drawn in a sketchbook, by hand.
//
// What makes coloured pencil look like drawing and not like a texture, and
// what this does about it:
//   - it is made of strokes, each one a pass of the hand: a start that sets
//     down firm, a middle, an end that lifts and thins to a point. Each has
//     its own pressure, a little its own length and a little its own tone,
//     and a pencil's streaks run along it. Strokes come in runs side by side
//     at one angle, the way a hand fills a shape, and the angle follows the
//     shape (along a trunk, across a sky), so no two areas are hatched alike
//   - a stroke is made at one place and one colour: the tone under its
//     middle. So where a shape stops the strokes stop with it, and not all
//     at the same line: a few stop short, a few go over. That is what the
//     edge of a pencilled shape is: the ends of strokes
//   - the paper shows through everywhere. The wax sits on the tops of the
//     paper's tooth only, so a light pass is mostly paper and even a hard
//     one is speckled
//   - colour is built in layers that multiply, as wax over wax does: a first
//     pass, a second across it where it is darker, a third, deepest, in the
//     shadows. Overlap darkens, so the hand shows
//   - the plant is drawn last, hardest, in short strokes along its parts,
//     with a loose line round it in a deeper pencil of its own colour and, a
//     little off register, a yellow one beside it
//   - it is unfinished: the strokes thin out and stop before the edge of the
//     page
//   - two pencils, as a rough is drawn: the world in a light blue pressed
//     to prussian in its shadows, the plant in red, vermilion and a little
//     graphite. Its own colours, and the same in every game: the player's
//     palette is oil's (flat/palette.js), and the two looks wore one
// The paper and the strokes stay where the screen is; the camera moves the
// picture under them.

import { SketchPass } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied; parts coded (see gradient.js PART_CODE)
uniform vec2 uRes;
uniform float uPx;
uniform vec2 uAnchor;
out vec4 outColour;
${PALETTE_GLSL}

const vec3 PAPER = vec3(0.972, 0.962, 0.936);

vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));   // (the sheets go up unflipped, top row first)
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float lod(float cssPx) { return log2(max(1.0, cssPx * uPx)); }
vec3 world(vec2 p, float l) { return textureLod(uWorld, uvAt(p), l).rgb; }
vec4 plant(vec2 p, float l) { return textureLod(uPlant, uvAt(p), l); }

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 hash22(vec2 p) { return vec2(hash21(p), hash21(p + 17.31)); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}

/**
 * The paper's tooth: how high the paper is here, 0..1. Fine, a little long
 * one way, as a pressed sheet's fibres are; a pencil only marks the peaks.
 */
float tooth(vec2 p) {
  vec2 q = vec2(p.x * 0.85 + p.y * 0.3, p.y * 1.25);
  return vnoise(q * 0.9) * 0.34 + vnoise(q * 2.3 + 7.0) * 0.36 + vnoise(p * 5.1 + 3.0) * 0.30;
}

/** Which way a hand hatches here: along the shapes where there are some, loose and slanted where there are none. */
float handAngle(vec2 c, vec2 b) {
  float l = lod(8.0);
  float e = 7.0;
  float gx = luma(world(c + vec2(e, 0.0), l)) - luma(world(c - vec2(e, 0.0), l));
  float gy = luma(world(c + vec2(0.0, e), l)) - luma(world(c - vec2(0.0, e), l));
  float free = 0.9 + (vnoise(b * 0.0028) - 0.5) * 1.0;                 // one slant, wandering slowly over the page
  float follow = atan(gy, gx) + 1.5708;
  float k = smoothstep(0.10, 0.32, abs(gx) + abs(gy));
  vec2 d = normalize(mix(vec2(cos(2.0 * free), sin(2.0 * free)), vec2(cos(2.0 * follow), sin(2.0 * follow)), k) + 1e-5);
  return atan(d.y, d.x) * 0.5;
}
float partAngle(vec2 c) {
  float l = lod(4.0);
  float e = 3.5;
  float gx = plant(c + vec2(e, 0.0), l).a - plant(c - vec2(e, 0.0), l).a;
  float gy = plant(c + vec2(0.0, e), l).a - plant(c - vec2(0.0, e), l).a;
  return atan(gy, gx) + 1.5708;
}

/**
 * One coat of strokes over what is already on the page: col is multiplied by
 * the wax of the stroke that is here. The page is cut into irregular patches
 * (patchSz), each hatched at one angle, the hand's at the patch's middle; in a
 * patch the strokes lie in rows gap apart, each row a run of strokes of its
 * own lengths, end to end. A stroke is len long and wid wide, made in the
 * tone under its middle, and is there only where that tone is darker than lo
 * (a deeper coat goes only where it is dark; a light place gets fewer strokes
 * too). press is how hard the hand bears on the pencil, shade how many steps
 * down the ramp it reaches, crossed how far this coat turns from the hand's
 * angle, s the coat's own seed. wl is the world's colour right here, for
 * stopping where a shape stops.
 */
vec3 coat(vec3 col, vec2 b, vec3 wl, float tp, vec2 patchSz, float gap, float len, float wid,
          float lo, float press, float shade, float crossed, float s, float page) {
  vec2 warp = (vec2(vnoise(b * 0.0075 + s * 3.0), vnoise(b * 0.0075 + s * 3.0 + 4.0)) - 0.5) * 55.0
            + (vec2(vnoise(b * 0.02 + s * 6.0), vnoise(b * 0.02 + s * 6.0 + 9.0)) - 0.5) * 16.0;
  // (the patches' own grid is turned, so their edges are not the page's)
  float ga = 0.35 + s * 0.45;
  vec2 bt = vec2(cos(ga) * b.x - sin(ga) * b.y, sin(ga) * b.x + cos(ga) * b.y);
  vec2 pid = floor((bt + warp) / patchSz);
  vec2 pr = hash22(pid + s * 7.1);
  vec2 pt = (pid + 0.5) * patchSz - warp;
  vec2 pcb = vec2(cos(ga) * pt.x + sin(ga) * pt.y, -sin(ga) * pt.x + cos(ga) * pt.y);   // the patch's middle, on the canvas
  float ang = handAngle(pcb + uAnchor, pcb) + crossed + (pr.x - 0.5) * 0.3;
  vec2 d = vec2(cos(ang), sin(ang));
  vec2 n = vec2(-d.y, d.x);
  float along0 = dot(b, d);
  float across = dot(b, n);
  // the rows are not ruled: they drift a little and come closer and further
  float ar = across + (vnoise(b * 0.017 + s * 5.0) - 0.5) * gap * 1.1;
  float row = floor(ar / gap);
  float f = (fract(ar / gap) - 0.5) * gap;                      // px from the row's middle
  vec2 hr = hash22(vec2(row, s * 3.3) + pid * 1.37);
  float segLen = len * (0.55 + 0.9 * hr.x);
  float off = hr.y * segLen * 7.0;
  float along = along0 + off;
  float k = floor(along / segLen);
  float u = fract(along / segLen);
  vec2 hs = hash22(vec2(row * 1.31 + k * 0.77, s * 5.0) + pid * 3.1);
  vec2 hs2 = hash22(vec2(row * 0.93 - k * 1.13, s * 9.0) + pid * 5.3);
  // where the stroke's middle is, to read the tone there
  vec2 cb = d * ((k + 0.5) * segLen - off) + n * ((row + 0.5) * gap);
  vec3 wc = world(cb + uAnchor, lod(5.0));
  float t = smoothstep(0.08, 0.95, luma(wc));
  float dark = 1.0 - t + (hs.x - 0.5) * 0.3;
  if (dark < lo) return col;
  if (hs2.x < 0.03 + 0.3 * t * t + shade * 0.5) return col;                   // a stroke not made
  if (hs.y > 0.5) u = 1.0 - u;                                  // back and forth
  float wob = (vnoise(vec2(along0 * 0.05, row * 3.7 + s * 9.0)) - 0.5) * gap * 0.4;
  float W = wid * (0.7 + 0.6 * hs2.y) * (1.0 - 0.8 * smoothstep(0.78, 1.0, u)) * smoothstep(0.0, 0.05, u + 0.03);
  float core = smoothstep(W * 0.5, W * 0.16, abs(f + wob));
  if (core <= 0.0) return col;
  // how hard it bears, along it: sets down firm, eases, lifts
  float pressure = press * (0.5 + 0.95 * hs.x) * mix(1.0, 0.55, smoothstep(0.4, 1.0, u)) * (0.75 + 0.5 * dark);
  pressure *= page * (0.5 + 0.8 * vnoise(b * 0.0075 + s * 2.0)) * (0.85 + 0.3 * vnoise(b * 0.04 + s));
  // a pencil's own streaks run along the stroke
  float streak = vnoise(vec2(along0 * 0.11, across * 0.9 + hs.y * 90.0));
  float reach = min(pressure * (0.6 + 0.8 * streak), 0.9);
  float wax = smoothstep(1.0 - reach, 1.0 - reach + 0.15, tp);
  // it stops where its shape stops (a few go over, a few stop short)
  float same = 1.0 - smoothstep(0.10, 0.32, distance(wl, wc));
  float over = 0.12 + 0.88 * same + 0.3 * step(0.85, hs2.y) * (1.0 - same);
  float cov = core * wax * over;
  // the tone it reaches for: each stroke a little its own pencil
  float tt = clamp(t - shade - 0.16 + (hs2.y - 0.5) * 0.36, 0.0, 1.0);
  vec3 sc = min(inPalette(wc, tt), vec3(0.93));
  return col * mix(vec3(1.0), sc, clamp(cov * 0.94, 0.0, 1.0));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 b = p - uAnchor;
  vec2 view = uRes / uPx;
  float tp = tooth(b);

  // the page is not finished: the drawing thins out before its edges, raggedly
  vec2 m = min(p, view - p) / min(view.x, view.y);
  float page = smoothstep(0.0, 0.1, min(m.x, m.y) + (vnoise(b * 0.018) - 0.5) * 0.09 + (vnoise(b * 0.09) - 0.5) * 0.03);

  // the paper: warm, a little mottled, its tooth just visible
  vec3 col = PAPER * (0.985 + 0.03 * vnoise(b * 0.006) + 0.014 * vnoise(b * 0.03));
  col *= 0.955 + 0.075 * tp;

  vec3 wl = world(p, lod(2.2));

  // ---- the world: three coats, each across the last, deeper where it is dark ----
  col = coat(col, b, wl, tp, vec2(150.0, 110.0), 4.4, 58.0, 6.4, -1.0, 1.25, 0.0, 0.0, 1.0, page);
  col = coat(col, b, wl, tp, vec2(130.0, 100.0), 5.4, 44.0, 5.2, 0.58, 0.95, 0.2, 0.95, 2.0, page);
  col = coat(col, b, wl, tp, vec2(110.0, 90.0), 6.2, 32.0, 4.4, 0.84, 0.62, 0.42, -0.5, 3.0, page);

  // a loose line along the edges of the world's shapes, in a deeper pencil, broken
  float e = 2.0;
  vec2 wob = (vec2(vnoise(b * 0.045), vnoise(b * 0.045 + 5.0)) - 0.5) * 3.2;
  vec3 wx = world(p + wob + vec2(e, 0.0), lod(2.0)) - world(p + wob - vec2(e, 0.0), lod(2.0));
  vec3 wy = world(p + wob + vec2(0.0, e), lod(2.0)) - world(p + wob - vec2(0.0, e), lod(2.0));
  float edge = smoothstep(0.10, 0.34, length(wx) + length(wy));
  float broken = smoothstep(0.30, 0.55, vnoise(b * 0.035 + 11.0));
  float lineHit = smoothstep(0.42, 0.62, tp + 0.16 * edge) * edge * broken * page;
  col *= mix(vec3(1.0), uRamp[1] * 0.9, lineHit * 0.85);

  // ---- the plant: hardest, drawn in strokes along its parts ----
  vec4 pl = plant(p, lod(1.0));
  float inside = smoothstep(0.25, 0.65, pl.a);
  // (a plant is laid on bare paper: a pencil does not draw through the grass)
  vec3 bare = PAPER * (0.985 + 0.03 * vnoise(b * 0.006));
  bare *= 0.955 + 0.075 * tp;
  col = mix(col, bare, inside * 0.94);

  // a yellow pencil a little off register, beside the plant
  vec2 wob2 = (vec2(vnoise(b * 0.05 + 2.0), vnoise(b * 0.05 + 8.0)) - 0.5) * 2.2;
  float aOff = plant(p - vec2(3.2, -2.4) + wob2, lod(1.2)).a;
  float halo = smoothstep(0.25, 0.6, aOff) * (1.0 - smoothstep(0.1, 0.5, pl.a));
  float haloHit = halo * smoothstep(0.38, 0.62, tp + 0.1) * page;
  col *= mix(vec3(1.0), vec3(0.985, 0.90, 0.36), haloHit * 0.9);

  vec3 plantCol = col;
  if (pl.a > 0.02 || plant(p, lod(5.0)).a > 0.02)
  for (int pass = 0; pass < 2; pass++) {
    float cellP = pass == 0 ? 4.6 : 5.6;
    vec2 gp = floor(b / cellP);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 id = gp + vec2(float(i), float(j)) + float(pass) * 23.0;
      vec2 r = hash22(id + 70.0);
      vec2 r2 = hash22(id + 91.0);
      vec2 cb = (id - float(pass) * 23.0 + r) * cellP;
      vec2 c = cb + uAnchor;
      vec4 pc = plant(c, lod(1.5));
      if (pc.a < 0.3) continue;
      float ang = partAngle(c) + (r2.y - 0.5) * (pass == 0 ? 0.35 : 0.8);
      vec2 d = vec2(cos(ang), sin(ang));
      vec2 q = b - cb;
      float along = dot(q, d);
      float across = dot(q, vec2(-d.y, d.x));
      float L = (pass == 0 ? 8.5 : 7.5) * (0.75 + 0.5 * r.y);
      float u = along / L + 0.5;
      if (u < 0.0 || u > 1.0) continue;
      if (r2.x > 0.5) u = 1.0 - u;
      across += (vnoise(vec2(along * 0.07, r.x * 60.0)) - 0.5) * 1.1;
      float W = (pass == 0 ? 4.2 : 3.2) * (0.8 + 0.5 * r2.y) * (1.0 - 0.7 * smoothstep(0.6, 1.0, u));
      float core = smoothstep(W * 0.5, W * 0.15, abs(across));
      float press = (pass == 0 ? 0.98 : 0.8) * (0.7 + 0.5 * r.x) * mix(1.0, 0.55, smoothstep(0.4, 1.0, u));
      float streak = vnoise(vec2(along * 0.12, across * 1.1 + r.y * 90.0));
      float reach = press * (0.7 + 0.6 * streak);
      float g2 = smoothstep(1.0 - reach, 1.0 - reach + 0.15, tp);
      float cov = core * g2 * smoothstep(0.3, 0.7, pc.a);
      vec3 base = partColour(pc.rgb / pc.a);
      vec3 sc = pass == 0 ? base * (0.9 + 0.2 * r.x) : base * 0.66;
      plantCol *= mix(vec3(1.0), clamp(sc, 0.0, 1.0), clamp(cov * 0.95, 0.0, 1.0));
    }
  }
  col = mix(col, plantCol, inside);

  // drawn round, loosely, in a deeper pencil of its own colour, only on the tooth it meets
  vec4 near = plant(p, lod(3.0));
  vec2 wob3 = (vec2(vnoise(b * 0.07 + 4.0), vnoise(b * 0.07 + 9.0)) - 0.5) * 1.9;
  float o = plant(p + wob3, lod(1.3)).a;
  float ring = smoothstep(0.08, 0.3, o) * smoothstep(0.88, 0.5, o);
  if (near.a > 0.01) {
    vec3 rc = partColour(near.rgb / near.a);
    float hit = smoothstep(0.34, 0.6, tp) * smoothstep(0.22, 0.5, vnoise(b * 0.05 + 17.0)) * page;
    col *= mix(vec3(1.0), rc * 0.5, ring * hit * 0.95);
  }

  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/**
 * The two pencils. The world is the blue one, dark to light, with its hues
 * kept only a little (uKey: a blue, a narrow spread, low saturation), so the
 * sky and the grass are still two blues; the plant is the red one.
 */
const PENCILS = {
  ramp: ['#2a3f6e', '#3f68a8', '#6b98cf', '#a3c8e8', '#d6ebf7'].map(rgb),
  key: [0.58, 0.05, 0.32],
  stem: rgb('#9e2230'),
  leaf: rgb('#e86a2c'),
  petal: rgb('#e0303f'),
  eye: rgb('#55504e'),
};

export class RendererPencil extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'pencil', 'pencil');
  }

  updatePalette() { this.palette = PENCILS; }
}
