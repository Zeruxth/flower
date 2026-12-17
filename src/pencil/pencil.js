// Coloured pencil: the scene drawn in a sketchbook.
//
// What makes coloured pencil look like itself, and what this does:
//   - the paper shows through everywhere. The wax sits only on the tops of
//     the paper's grain, so even a hard-pressed area is speckled with white,
//     and a light one is mostly paper
//   - colour is built in layers, each a run of short strokes laid side by
//     side, back and forth, at one angle; a second layer at another angle in
//     a deeper colour where it is darker, a third, deeper still, in the
//     shadows. The layers multiply, as wax over wax does
//   - there are no grey outlines. An edge is where one colour stops and
//     another starts, pressed a little harder along it in its own colour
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

const vec3 PAPER = vec3(0.968, 0.958, 0.932);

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
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}

/**
 * The paper's grain: how high the paper is here, 0..1. Fine and a little
 * long in one direction, as a pressed sheet's fibres are.
 */
float grain(vec2 p) {
  vec2 q = vec2(p.x * 0.9 + p.y * 0.25, p.y * 1.3);
  return vnoise(q * 0.95) * 0.5 + vnoise(q * 2.1 + 7.0) * 0.32 + vnoise(p * 4.4 + 3.0) * 0.18;
}

/**
 * One layer of strokes at angle a: 1 on a stroke, 0 between. Strokes are
 * short (len px), laid side by side gap px apart, each starting a little
 * further along than the last, thinning to a point at both ends, as a hand
 * going back and forth leaves them.
 */
float layer(vec2 p, float a, float gap, float len, float seed) {
  vec2 d = vec2(cos(a), sin(a));
  vec2 n = vec2(-d.y, d.x);
  float across = dot(p, n);
  float row = floor(across / gap);
  float off = hash21(vec2(row, seed)) * len;
  float along = dot(p, d) + off;
  float k = floor(along / len);
  float u = fract(along / len);                       // 0..1 along this stroke
  // each stroke bows a little, and is a little shorter than its slot
  float bow = (u - 0.5) * (u - 0.5) * 4.0 * (hash21(vec2(row, k + seed)) - 0.5) * 1.6;
  float f = fract((across + bow) / gap);
  float w = 0.30 * sin(clamp((u - 0.06) / 0.86, 0.0, 1.0) * 3.14159);
  float on = smoothstep(w, w * 0.4, abs(f - 0.5));
  // now and then a stroke is not there at all
  return on * step(0.12, hash21(vec2(row * 1.7, k + seed * 3.0)));
}

/**
 * Wax laid with a hand pressing this hard (0..1): it reaches only the grain
 * high enough to meet the pencil, the more of it the harder the press.
 */
float wax(float press, float strokes, float g) {
  float reach = smoothstep(1.0 - press, 1.0 - press + 0.18, g);
  return strokes * reach;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 b = p - uAnchor;
  vec2 view = uRes / uPx;
  float g = grain(b);

  // the page is not finished: the drawing thins out before its edges
  vec2 m = min(p, view - p) / min(view.x, view.y);
  float page = smoothstep(0.0, 0.11, min(m.x, m.y) + (vnoise(b * 0.02) - 0.5) * 0.06);

  // ---- the world, in the palette, in layers ----
  vec3 w = world(p, lod(3.0));
  float t = smoothstep(0.08, 0.95, luma(w));
  vec3 c1 = inPalette(w, t);
  float dark = 1.0 - t;

  // patches: each a small area hatched at one angle
  vec2 warp = (vec2(vnoise(b * 0.011), vnoise(b * 0.011 + 4.0)) - 0.5) * 60.0;
  vec2 pid = floor((b + warp) / vec2(90.0, 64.0));
  float a1 = 0.75 + (hash21(pid) - 0.5) * 0.7;
  float a2 = a1 + 1.25 + (hash21(pid + 3.1) - 0.5) * 0.4;

  // edges of the world's shapes: pressed harder along them, in their own colour
  float e = 2.0;
  vec3 wx = world(p + vec2(e, 0.0), lod(2.0)) - world(p - vec2(e, 0.0), lod(2.0));
  vec3 wy = world(p + vec2(0.0, e), lod(2.0)) - world(p - vec2(0.0, e), lod(2.0));
  float edge = smoothstep(0.08, 0.3, length(wx) + length(wy));

  vec3 col = PAPER * (0.985 + 0.03 * vnoise(b * 0.008));
  float press1 = (0.55 + 0.35 * dark + 0.25 * edge) * page * (0.8 + 0.4 * vnoise(b * 0.006 + 9.0));
  float l1 = wax(press1, layer(b, a1, 2.4, 34.0, 1.0), g);
  // (wax is never as pale as the paper: the lightest tone is still laid)
  col *= mix(vec3(1.0), min(c1, vec3(0.9)), l1 * 0.95);
  float press2 = smoothstep(0.35, 0.8, dark) * 0.75 * page;
  float l2 = wax(press2, layer(b + 1.3, a2, 2.7, 26.0, 2.0), g * 0.9 + 0.08);
  col *= mix(vec3(1.0), inPalette(w, t - 0.3), l2 * 0.7);
  float press3 = smoothstep(0.62, 0.95, dark) * 0.7 * page;
  float l3 = wax(press3, layer(b + 0.7, a1 - 0.5, 3.0, 20.0, 3.0), g * 0.85 + 0.12);
  col *= mix(vec3(1.0), uRamp[0], l3 * 0.6);

  // ---- the plant: its own colours from the palette, pressed hardest ----
  vec4 pl = plant(p, lod(1.0));
  if (pl.a > 0.02) {
    vec3 pc = partColour(pl.rgb / pl.a);
    float inside = smoothstep(0.2, 0.7, pl.a);
    float pa = layer(b, 0.45, 2.0, 22.0, 7.0);
    float pb = layer(b + 0.9, -0.9, 2.3, 18.0, 8.0);
    float d1 = wax(0.92, max(pa, 0.35), g);
    float d2 = wax(0.6, pb, g);
    vec3 pcol = PAPER * mix(vec3(1.0), pc, d1);
    pcol *= mix(vec3(1.0), pc * 0.72, d2 * 0.7);
    col = mix(col, pcol, inside);
  }
  // drawn round in a deeper pencil of its own colour, only on the grain it meets
  vec4 near = plant(p, lod(3.0));
  float o = plant(p + (vec2(vnoise(b * 0.06), vnoise(b * 0.06 + 5.0)) - 0.5) * 1.6, lod(1.0)).a;
  float ring = smoothstep(0.06, 0.25, o) * smoothstep(0.85, 0.5, o);
  if (near.a > 0.01) {
    vec3 rc = partColour(near.rgb / near.a);
    col = mix(col, rc * 0.55, ring * smoothstep(0.3, 0.55, g) * 0.9);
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
  eye: rgb('#3a3634'),
};

export class RendererPencil extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'pencil', 'pencil');
  }

  updatePalette() { this.palette = PENCILS; }
}
