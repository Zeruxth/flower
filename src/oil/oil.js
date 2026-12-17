// Oil paint: the scene painted, stroke by stroke, on canvas.
//
// Every part of the picture is laid in short strokes of a loaded brush, each
// one colour (the colour of where it was put down, a little off, as mixed
// paint is), turned to follow the shapes it paints: along a hill's crest,
// across the sky. A stroke stands up from the canvas: the bristles leave
// furrows along it and the paint piles where the brush lifted, and the light
// from the upper left catches all of it. Where no stroke reached, the thin
// underpainting and the weave of the canvas show. The plant is painted last,
// in smaller strokes that run along its stems and round its heads, its
// colours straight from the tube.

import { SketchPass } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform vec2 uRes;
uniform float uPx;
uniform vec2 uAnchor;
out vec4 outColour;
${PALETTE_GLSL}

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

/** Which way a brush runs here: along the shapes (across the way colour changes). */
float worldAngle(vec2 c) {
  float l = lod(7.0);
  float e = 6.0;
  float gx = luma(world(c + vec2(e, 0.0), l)) - luma(world(c - vec2(e, 0.0), l));
  float gy = luma(world(c + vec2(0.0, e), l)) - luma(world(c - vec2(0.0, e), l));
  float free = 0.12 + (vnoise((c - uAnchor) * 0.01) - 0.5) * 0.7;       // nothing to follow: a loose, level stroke
  float follow = atan(gy, gx) + 1.5708;
  float k = smoothstep(0.015, 0.06, abs(gx) + abs(gy));
  // (an angle and its opposite are one stroke: blend as directions, not numbers)
  vec2 d = normalize(mix(vec2(cos(2.0 * free), sin(2.0 * free)), vec2(cos(2.0 * follow), sin(2.0 * follow)), k) + 1e-5);
  return atan(d.y, d.x) * 0.5;
}
float plantAngle(vec2 c) {
  float l = lod(5.0);
  float e = 4.0;
  float gx = plant(c + vec2(e, 0.0), l).a - plant(c - vec2(e, 0.0), l).a;
  float gy = plant(c + vec2(0.0, e), l).a - plant(c - vec2(0.0, e), l).a;
  return atan(gy, gx) + 1.5708;
}

/**
 * The topmost stroke over p, from a jittered grid of them: its colour, its
 * paint height at p (0 where there is none) and its place in the pile
 * (seed, -1 for none). len and wid are its size, cellPx the grid's. The
 * grid is on the canvas (b is a point on it, p - uAnchor), so the strokes
 * move with the picture. kind 0 is the first coat, broad and in the colour
 * of the area; 1 the dabs of detail over it, only where there is detail to
 * paint (a flower in a meadow); 2 the plant.
 */
struct Stroke { vec3 col; float h; float seed; };

Stroke strokeAt(vec2 b, float cellPx, float len, float wid, int kind) {
  bool isPlant = kind == 2;
  Stroke best = Stroke(vec3(0.0), 0.0, -1.0);
  vec2 g = floor(b / cellPx);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = g + vec2(float(i), float(j));
    vec2 r = hash22(cell + float(kind) * 91.0);
    vec2 cb = (cell + r) * cellPx;     // on the canvas
    vec2 c = cb + uAnchor;             // on the page
    float ang;
    vec3 col;
    if (isPlant) {
      vec4 pc = plant(c, lod(2.0));
      if (pc.a < 0.35) continue;
      col = partColour(pc.rgb / pc.a);
      ang = plantAngle(c) + (r.x - 0.5) * 0.3;
    } else if (kind == 1) {
      col = world(c, lod(1.5));
      if (length(col - world(c, lod(5.0))) < 0.14) continue;
      col = inPalette(col, luma(col));
      ang = worldAngle(c) + (r.y - 0.5) * 1.2;
    } else {
      col = world(c, lod(4.5));
      col = inPalette(col, luma(col));
      ang = worldAngle(c) + (r.y - 0.5) * 0.35;
    }
    vec2 d = vec2(cos(ang), sin(ang));
    vec2 q = b - cb;
    float along = dot(q, d);
    float across = dot(q, vec2(-d.y, d.x));
    float L = len * (0.75 + 0.5 * r.y), W = wid * (0.8 + 0.4 * r.x);
    // the stroke's shape: full along its middle, rounded at the start, ragged where it lifts
    float u = along / L + 0.5;                       // 0 at the start, 1 at the end
    float halfW = W * 0.5 * (1.0 - 0.35 * u) * (0.9 + 0.2 * vnoise(vec2(along * 0.4, r.x * 50.0)));
    float inW = smoothstep(halfW, halfW - 1.2, abs(across));
    float inL = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.9 - 0.15 * vnoise(vec2(across, r.y * 40.0)), u);
    float on = inW * inL;
    if (on < 0.5) continue;
    float z = hash21(cell + 3.7);
    if (best.seed >= 0.0 && z < best.seed) continue;
    // its height: a few broad furrows of the bristles along it, the paint
    // pushed up at its two sides, and piled where the brush lifted
    float side = abs(across) / max(halfW, 0.5);
    float furrow = 0.5 + 0.5 * sin(across * 1.7 + r.x * 20.0 + vnoise(vec2(along * 0.08, across * 0.5)) * 2.5);
    float ridge = smoothstep(0.55, 0.9, side);
    float pile = smoothstep(0.6, 0.95, u) * (1.0 - side);
    float h = 0.5 + furrow * 0.22 + ridge * 0.3 + pile * 0.6;
    // mixed paint is never quite the colour it was mixed for, and is dragged
    // a little into what is beside it, wet into wet
    vec3 off = (hash22(cell + 5.1).xyx - 0.5) * vec3(0.12, 0.09, 0.11);
    off += (hash21(cell + 8.3) - 0.5) * 0.12;
    vec3 here = col;
    if (!isPlant) { vec3 wh = world(b + uAnchor, lod(kind == 1 ? 1.5 : 4.0)); here = inPalette(wh, luma(wh)); }
    vec3 c2 = mix(col, here, 0.25 * u) + off * (isPlant ? 0.4 : 1.0);
    best = Stroke(c2, h * on, z);
  }
  return best;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 b = p - uAnchor;     // on the canvas itself: its weave and strokes move with it

  // the canvas, and a thin underpainting on it
  float weave = (sin(b.x * 2.4) * sin(b.y * 2.4)) * 0.5 + 0.5;
  vec3 wu = world(p, lod(9.0));
  vec3 under = inPalette(wu, luma(wu)) * 0.86 + vec3(0.05, 0.03, 0.0);
  vec3 col = under * (0.92 + 0.08 * weave);
  float h = 0.08 * weave;

  Stroke s = strokeAt(b, 15.0, 46.0, 15.0, 0);
  if (s.seed >= 0.0) { col = s.col; h = s.h; }
  // then the detail, in short dabs of its own colour: a flower is a dab or
  // two, not a streak of its colour dragged across the grass
  Stroke s2 = strokeAt(b + 3.0, 6.0, 11.0, 7.0, 1);
  if (s2.seed >= 0.0) { col = s2.col; h = s2.h + 0.15; }

  // the plant, last, in its own strokes, on a flat ground of its own colour
  // so no canvas shows through it
  vec4 pl = plant(p, lod(1.0));
  if (pl.a > 0.5) { col = mix(col, partColour(pl.rgb / pl.a), 0.85); h = 0.6; }
  Stroke sp = strokeAt(b, 6.0, 16.0, 6.0, 2);
  if (sp.seed >= 0.0) {
    vec3 pc = sp.col;
    col = clamp(pc + (pc - vec3(luma(pc))) * 0.25, 0.0, 1.0);
    h = sp.h + 0.4;
  }

  // the light, from the upper left, across the paint's relief
  vec2 gh = vec2(dFdx(h), -dFdy(h)) * uPx;
  vec3 n = normalize(vec3(-gh * 1.6, 1.0));
  vec3 L = normalize(vec3(-0.55, 0.65, 0.75));
  float diff = dot(n, L);
  col *= 0.80 + 0.32 * diff;
  float spec = pow(clamp(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 30.0);
  col += spec * 0.10 * smoothstep(0.3, 0.6, h);

  // an old varnish: a little warm, a little deeper
  col = pow(clamp(col, 0.0, 1.0), vec3(1.06)) * vec3(1.02, 1.0, 0.95);
  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class RendererOil extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'oil', 'oil');
    // oils: deep and rich
    this.paletteLook = { sat: 1.25, light: -0.02, contrast: 0.95 };
  }
}
