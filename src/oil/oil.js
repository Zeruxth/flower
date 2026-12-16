// Oil paint, after Van Gogh: the scene painted in thick, separate strokes
// that move.
//
// What is taken from him, and how:
//
//   - The stroke is the unit. Each is a short, curved dash of a loaded brush,
//     blunt where it lands and tapering where it lifts (a comma, not a
//     brick), standing up from the canvas: the bristles leave furrows along
//     it and the paint piles at its end.
//   - Strokes follow form and make rhythm. Along an edge they run with it;
//     where there is nothing to follow they take the place's own movement:
//     the sky rolls in slow, curling swirls, the ground rises in upright,
//     leaning dashes like grass in wind, laid flatter towards the horizon.
//     Neighbouring strokes bend the same way, so they read as currents.
//   - Broken colour. No area is one colour: each stroke is the area's colour
//     turned a little round the wheel and lighter or darker, and a loaded
//     brush carries a streak of a second, lighter colour along its length.
//     Here and there a stroke of the complement is dropped in (orange in a
//     field of blue irises, yellow in green wheat).
//   - The contour. The plant is drawn round with a broken line of dark,
//     contrasting paint, as he outlined irises and vases after the Japanese
//     prints, and its own strokes are straight from the tube.
//   - Between the strokes a dark, warm underpainting shows.

import { SketchPass, program, VS } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';
import { paintPlant, realInk, PAINTED_KINDS } from './flowers.js';

const FLOW_ANGLE = `/**
 * The place's own movement where there is no edge to follow: in the sky the
 * strokes run round the contours of a slow field, so they curl into swirls;
 * on the ground they rise, leaning with a wind, upright near and flatter far.
 */
float flowAngle(vec2 c, bool sky, float near) {
  vec2 b = c - uAnchor;
  if (sky) {
    vec2 q = b * 0.0055;
    float e = 0.35;
    float f0 = vnoise(q) + 0.5 * vnoise(q * 2.1 + 7.0);
    float fx = vnoise(q + vec2(e, 0.0)) + 0.5 * vnoise((q + vec2(e, 0.0)) * 2.1 + 7.0) - f0;
    float fy = vnoise(q + vec2(0.0, e)) + 0.5 * vnoise((q + vec2(0.0, e)) * 2.1 + 7.0) - f0;
    float swirl = atan(fy, fx) + 1.5708;
    // (where the field is flat, a level, rolling stroke)
    float k = smoothstep(0.02, 0.12, abs(fx) + abs(fy));
    float level = 0.15 * sin(b.x * 0.02 + b.y * 0.01);
    vec2 d = mix(vec2(cos(2.0 * level), sin(2.0 * level)), vec2(cos(2.0 * swirl), sin(2.0 * swirl)), k);
    return atan(d.y, d.x) * 0.5;
  }
  float lean = (vnoise(b * 0.008) - 0.5) * 1.4 + (vnoise(b * 0.03 + 3.0) - 0.5) * 0.5;
  float up = 1.5708 + lean;                           // rising
  float far = 0.08 + lean * 0.25;                     // laid level, in rows
  float t = smoothstep(0.25, 0.9, near);
  vec2 d = mix(vec2(cos(2.0 * far), sin(2.0 * far)), vec2(cos(2.0 * up), sin(2.0 * up)), t);
  return atan(d.y, d.x) * 0.5;
}

`;

const HEAD = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform sampler2D uLayer;   // how near each thing in the place is: 0 for the sky
uniform sampler2D uDir;     // which way a painted flower's strokes run (doubled angle in r, g), where a > 0
uniform vec2 uRes;
uniform float uPx;
uniform vec2 uAnchor;
out vec4 outColour;
${PALETTE_GLSL}

vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999));
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float lod(float cssPx) { return log2(max(1.0, cssPx * uPx)); }
vec3 world(vec2 p, float l) { return textureLod(uWorld, uvAt(p), l).rgb; }
vec4 plant(vec2 p, float l) { return textureLod(uPlant, uvAt(p), l); }
float nearness(vec2 p) {
  vec4 m = texture(uLayer, uvAt(p));
  return (floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5)) / 65535.0 * 4.0;
}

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

/** A colour turned round the wheel by dh, its lightness moved by dl and its saturation scaled. */
vec3 turn(vec3 c, float dh, float dl, float ds) {
  vec3 h = rgb2hsl(c);
  return hsl2rgb(vec3(fract(h.x + dh), clamp(h.y * ds, 0.0, 0.95), clamp(h.z + dl, 0.03, 0.97)));
}

`;

/**
 * The flow pass: which way the world's strokes run, worked out once a frame
 * for the whole page at a sixth of its resolution, so that each of the
 * page's many candidate strokes reads it in one look. r, g: the way they run
 * (a doubled angle, as a direction and its opposite are one stroke); b, a:
 * the place's own movement alone, for the dabs that go with the grass.
 */
const FLOW_FS = HEAD + `
uniform vec2 uFlowRes;
${FLOW_ANGLE}
float L(vec2 c, float l) { return luma(world(c, l)); }
/** Along a bar about 2e wide at p, as a doubled angle, as long as the bar is strong. */
vec2 bars(vec2 p, float e) {
  float l = lod(e * 0.9);
  float c0 = L(p, l);
  float a = L(p + vec2(e, 0.0), l) + L(p - vec2(e, 0.0), l) - 2.0 * c0;
  float cc = L(p + vec2(0.0, e), l) + L(p - vec2(0.0, e), l) - 2.0 * c0;
  float bb = (L(p + vec2(e, e) * 0.7071, l) + L(p - vec2(e, e) * 0.7071, l)
    - L(p + vec2(e, -e) * 0.7071, l) - L(p + vec2(-e, e) * 0.7071, l)) * 0.5;
  float hf = (a - cc) * 0.5, root = sqrt(hf * hf + bb * bb), mean = (a + cc) * 0.5;
  float lp = mean + root, lm = mean - root;
  float across2 = atan(2.0 * bb, a - cc) + (abs(lm) > abs(lp) ? 3.14159 : 0.0);
  float bar = abs(abs(lp) - abs(lm));
  return vec2(cos(across2 + 3.14159), sin(across2 + 3.14159)) * bar * bar * 0.12;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uFlowRes.y - gl_FragCoord.y) * (uRes / uFlowRes) / uPx;
  float near = nearness(p);
  bool sky = near < 0.0005;
  float free = flowAngle(p, sky, near);
  vec2 F = vec2(cos(2.0 * free), sin(2.0 * free));

  // edges, near and round about, as doubled angles (a gradient and its
  // opposite add, not cancel); a stroke runs across the gradient
  float l1 = lod(6.0), e1 = 5.0, l2 = lod(14.0), e2 = 12.0;
  float gx = L(p + vec2(e1, 0.0), l1) - L(p - vec2(e1, 0.0), l1);
  float gy = L(p + vec2(0.0, e1), l1) - L(p - vec2(0.0, e1), l1);
  float hx = L(p + vec2(e2, 0.0), l2) - L(p - vec2(e2, 0.0), l2);
  float hy = L(p + vec2(0.0, e2), l2) - L(p - vec2(0.0, e2), l2);
  vec2 D = -(vec2(gx * gx - gy * gy, 2.0 * gx * gy) + 0.8 * vec2(hx * hx - hy * hy, 2.0 * hx * hy));

  // and bars: a trunk, a post, a stalk of grass is a flat colour inside, with
  // no edge to follow, but it bends the light across it and not along it;
  // its strokes run along it (the Hessian's flatter direction), at two
  // sizes of bar
  D += bars(p, 18.0) + bars(p, 38.0);

  float k = smoothstep(0.0008, 0.006, length(D));
  vec2 W = normalize(mix(F, D / max(length(D), 1e-6), k) + 1e-5);
  outColour = vec4(W * 0.5 + 0.5, F * 0.5 + 0.5);
}`;

const FS = HEAD + `
uniform sampler2D uFlow;    // the flow pass: which way the world's strokes run
/**
 * Van Gogh's palette as a wheel of hues: vermilion, red lead, chrome yellow
 * deep and light, a sap green, emerald, viridian, a turquoise of cobalt and
 * emerald, cobalt, ultramarine, a violet, geranium lake (see flowers.js,
 * PIGMENT). A hue between two is the mix of them.
 */
const vec4 WHEEL[13] = vec4[13](
  vec4(0.00, 0.84, 0.17, 0.12), vec4(0.05, 0.93, 0.38, 0.14), vec4(0.09, 0.95, 0.56, 0.08),
  vec4(0.14, 0.98, 0.80, 0.14), vec4(0.22, 0.48, 0.60, 0.16), vec4(0.36, 0.24, 0.70, 0.44),
  vec4(0.45, 0.12, 0.47, 0.38), vec4(0.52, 0.25, 0.62, 0.68), vec4(0.60, 0.20, 0.38, 0.78),
  vec4(0.66, 0.18, 0.20, 0.62), vec4(0.76, 0.40, 0.27, 0.62), vec4(0.92, 0.88, 0.27, 0.45),
  vec4(1.00, 0.84, 0.17, 0.12));
vec3 pigmentAt(float h) {
  for (int i = 0; i < 12; i++) {
    if (h <= WHEEL[i + 1].x) {
      float t = (h - WHEEL[i].x) / (WHEEL[i + 1].x - WHEEL[i].x);
      return mix(WHEEL[i].yzw, WHEEL[i + 1].yzw, t);
    }
  }
  return WHEEL[0].yzw;
}
/**
 * A colour of the place in his palette: the world's own hue taken to the
 * pigment of that hue, at lightness t; a colour with little hue in it (a
 * cloud, a white wall) stays near white or grey, warmed or cooled by it.
 */
vec3 vg(vec3 w, float t) {
  vec3 hw = rgb2hsl(w);
  vec3 hp = rgb2hsl(pigmentAt(hw.x));
  float s = mix(0.12, hp.y * 0.92, smoothstep(0.04, 0.3, hw.y));
  return hsl2rgb(vec3(hp.x, s, clamp(t, 0.06, 0.93)));
}

/** Which way a brush runs here: along the shapes where there are shapes, else with the place's movement (the flow pass). */
float worldAngle(vec2 c) { vec2 d = texture(uFlow, uvAt(c)).rg * 2.0 - 1.0; return atan(d.y, d.x) * 0.5; }
/** The place's own movement alone. */
float freeAngle(vec2 c) { vec2 d = texture(uFlow, uvAt(c)).ba * 2.0 - 1.0; return atan(d.y, d.x) * 0.5; }

float plantAngle(vec2 c) {
  float l = lod(4.0);
  float e = 3.0;
  float gx = plant(c + vec2(e, 0.0), l).a - plant(c - vec2(e, 0.0), l).a;
  float gy = plant(c + vec2(0.0, e), l).a - plant(c - vec2(0.0, e), l).a;
  return atan(gy, gx) + 1.5708;
}

/**
 * The topmost stroke over b (a point on the canvas, p - uAnchor), from a
 * jittered grid of them: its colour, its paint height at b, and its place in
 * the pile (seed, -1 for none). kind 0 is the first coat, laid over
 * everything; 1 the second, broken-colour strokes over it, everywhere in a
 * scatter and wherever there is detail to paint; 2 the plant.
 */
struct Stroke { vec3 col; float h; float seed; };

/**
 * The plant as a form, lit from the upper left: where its edge faces the
 * light it is light, where it turns away it is in shadow, and the shadow is
 * a colour (cooler, deeper), not grey. 0 is shadow, 1 light.
 */
float formLight(vec2 c) {
  float l = lod(5.0);
  float e = 4.0;
  // (the blurred alpha rises into the plant: at its upper-left edge it rises
  // down and to the right, and that edge faces the light)
  float gx = plant(c + vec2(e, 0.0), l).a - plant(c - vec2(e, 0.0), l).a;
  float gy = plant(c + vec2(0.0, e), l).a - plant(c - vec2(0.0, e), l).a;
  float lit = clamp((gx * 0.75 + gy * 0.65) * 1.8, -1.0, 1.0);
  float thick = plant(c, lod(7.0)).a;
  return clamp(0.5 + 0.5 * lit + 0.2 * (thick - 0.5), 0.0, 1.0);
}
/**
 * The plant's colour at c: the sheet carries its real colour, already
 * modelled (flowers.js); here it is turned as a form to the light, its
 * shadow side a little cooler and deeper.
 */
vec3 plantColourAt(vec2 c, vec4 pc) {
  vec3 col = pc.rgb / max(pc.a, 1e-3);
  float f = formLight(c);
  vec3 shade = mix(col, col * vec3(0.55, 0.6, 0.85), 0.6);
  vec3 light = mix(col, vec3(0.98, 0.96, 0.88), 0.12);
  return mix(shade, light, smoothstep(0.15, 0.85, f));
}
/** Which way a painted flower's strokes run at c, if it has said (else a large number). */
float paintedAngle(vec2 c) {
  vec4 d = textureLod(uDir, uvAt(c), lod(1.0));
  if (d.a < 0.5) return 1e3;
  vec2 q = d.rg / d.a * 2.0 - 1.0;
  return atan(q.y, q.x) * 0.5;
}

/**
 * The topmost stroke over b (a point on the canvas, p - uAnchor), from a
 * jittered grid of them, per to a cell: its colour, its paint height at b,
 * and its place in the pile (seed, -1 for none). kind 0 is the first coat,
 * laid over everything; 1 the second, broken-colour strokes over it,
 * everywhere in a scatter and wherever there is detail to paint; 2 the
 * plant. (A stroke may be up to three cells long: the 3x3 of cells round b
 * is all that is looked at.)
 */
Stroke strokeAt(vec2 b, float cellPx, float len, float wid, int kind, int per) {
  bool isPlant = kind == 2;
  Stroke best = Stroke(vec3(0.0), 0.0, -1.0);
  vec2 g = floor(b / cellPx);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) for (int k = 0; k < 2; k++) {
    if (k >= per) break;
    vec2 cell = g + vec2(float(i), float(j));
    vec2 key = cell + float(k) * vec2(57.3, 31.9);
    vec2 r = hash22(key + float(kind) * 91.0);
    float r3 = hash21(key + float(kind) * 13.0 + 2.9);
    vec2 cb = (cell + r) * cellPx;     // on the canvas
    vec2 c = cb + uAnchor;             // on the page
    float ang;
    vec3 col, col2;
    bool sky = false;
    float sz = 1.0;    // a stroke's length, as a part of the full one
    if (isPlant) {
      // (the colour of the area the stroke is in, not of a vein or a spot in it:
      // a stroke is as broad here as in the field behind)
      vec4 pc = plant(c, lod(2.0));
      // (low enough that a stem's strokes land on it too: it is painted, not drawn)
      if (pc.a < 0.3) continue;
      col = plantColourAt(c, pc);
      col = turn(col, (r.x - 0.5) * 0.06, (r.y - 0.5) * 0.2, 1.1);
      col2 = turn(col, 0.03, 0.2, 0.85);
      // a painted flower's strokes run along its petals; else a petal is
      // painted from its heart outwards, a stem and a leaf along their length
      float pa0 = paintedAngle(c);
      ang = pa0 < 100.0 ? pa0 + (r.x - 0.5) * 0.15
        : plantAngle(c) + (r.x - 0.5) * 0.3;
    } else {
      float near = nearness(c);
      sky = near < 0.0005;
      vec3 w = world(c, lod(kind == 1 ? 1.5 : 4.0));
      if (kind == 1) {
        // a scatter of strokes everywhere, and every one where there is detail
        bool detail = length(w - world(c, lod(5.0))) > 0.2;
        if (!detail && r3 > 0.5) continue;
      }
      // the darks and lights pulled apart: a painting, not a wash
      float t = clamp((luma(w) - 0.5) * 1.3 + 0.48, 0.0, 0.92);
      col = vg(w, t);
      // (a small thing in the grass is a dab of its colour, kept near the grass's value)
      // (and a short, round dab, as his flowers in a field are: not a sliver of it)
      if (!sky) {
        vec3 a = world(c, lod(kind == 1 ? 5.0 : 16.0));
        vec3 ac = vg(a, clamp((luma(a) - 0.5) * 1.3 + 0.48, 0.0, 0.92));
        // (judged on the paint: a faint speck in the picture is a loud one once painted)
        sz = mix(1.0, 0.4, smoothstep(0.06, 0.22, length(col - ac)));
        col = mix(col, ac, 0.3);
      }
      // broken colour: each stroke its own turn of the area's colour, lighter or darker
      float dh = (r.x - 0.5) * (sky ? 0.06 : 0.07);
      float dl = (r.y - 0.5) * (kind == 1 ? 0.2 : 0.12) + (sky ? 0.04 : 0.0);
      col = turn(col, dh, dl, 1.15);
      // a stroke of the complement, now and then, on the ground
      if (kind == 1 && !sky && r3 < 0.015) col = mix(col, pigmentAt(fract(rgb2hsl(col).x + 0.5)), 0.7);
      // the sky's paint is cut with white
      if (sky && kind == 1 && r3 > 0.3 && r3 < 0.42 && luma(w) > 0.45) col = mix(col, vec3(0.97, 0.95, 0.88), 0.7);
      col2 = turn(col, -dh * 0.8 + 0.03, 0.14, 0.95);
      // (the flow pass sees shapes, not specks: a dab on a trunk runs up it,
      // one on a flower in the grass with the grass)
      ang = worldAngle(c) + (r.y - 0.5) * (kind == 1 ? 0.3 : 0.2);
    }
    vec2 d = vec2(cos(ang), sin(ang));
    vec2 q = b - cb;
    float along = dot(q, d);
    float across = dot(q, vec2(-d.y, d.x));
    float L = len * sz * (0.8 + 0.4 * r.y), W = wid * mix(1.3, 1.0, sz) * (0.8 + 0.4 * r.x);
    // a curved stroke: its middle bends, and neighbours bend alike
    float bend = ((vnoise(cb * 0.012 + float(kind)) - 0.5) * 1.2 + (r.x - 0.5) * 0.4) * (isPlant ? 0.3 : 1.0);
    across -= bend * along * along / L;
    // a comma: blunt and full where it lands, tapering where it lifts
    float u = along / L + 0.5;                       // 0 where it lands, 1 where it lifts
    float halfW = W * 0.5 * mix(1.0, 0.3, smoothstep(0.4, 1.0, u)) * (0.9 + 0.2 * vnoise(vec2(along * 0.2, r.x * 50.0)));
    float inW = smoothstep(halfW, halfW - 1.0, abs(across));
    float inL = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.93 - 0.1 * vnoise(vec2(across * 0.7, r.y * 40.0)), u);
    float on = inW * inL;
    if (on < 0.5) continue;
    float z = hash21(key + 3.7 + float(kind));
    if (best.seed >= 0.0 && z < best.seed) continue;
    // its height: furrows of the bristles along it, the paint pushed up at
    // its two sides, and piled where it landed
    float side = abs(across) / max(halfW, 0.5);
    float furrow = 0.5 + 0.5 * sin(across * 0.95 + r.x * 20.0 + vnoise(vec2(along * 0.04, across * 0.3)) * 2.5);
    float ridge = smoothstep(0.55, 0.95, side);
    float pile = (1.0 - smoothstep(0.0, 0.25, u)) * (1.0 - side);
    float h = 0.5 + furrow * 0.3 + ridge * 0.3 + pile * 0.45;
    // a loaded brush: a streak of its second colour running its length
    float streak = smoothstep(0.55, 0.75, vnoise(vec2(across * 0.55 + r.y * 30.0, along * 0.03)));
    vec3 c2 = mix(col, col2, streak * 0.85);
    best = Stroke(c2, h * on, z);
  }
  return best;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 b = p - uAnchor;     // on the canvas itself: its weave and strokes move with it

  // the canvas, under a dark, warm underpainting that shows between strokes
  float weave = (sin(b.x * 2.4) * sin(b.y * 2.4)) * 0.5 + 0.5;
  vec3 wu = world(p, lod(9.0));
  vec3 under = turn(vg(wu, luma(wu)), 0.03, -0.12, 1.0);
  vec3 col = under * (0.9 + 0.1 * weave);
  float h = 0.06 * weave;

  // long strokes, two to a cell, then the broken colour over them
  Stroke s = strokeAt(b, 22.0, 56.0, 14.0, 0, 2);
  if (s.seed >= 0.0) { col = s.col; h = s.h; }
  Stroke s2 = strokeAt(b + 5.0, 14.0, 36.0, 8.5, 1, 1);
  if (s2.seed >= 0.0) { col = s2.col; h = s2.h + 0.2; }

  // the plant's shadow on the ground, away from the light: a deeper, cooler colour
  vec4 pl = plant(p, lod(1.0));
  float pa = pl.a;
  float shadowOf = plant(p - vec2(9.0, 12.0), lod(6.0)).a;
  col = mix(col, turn(col, 0.06, -0.24, 1.15), smoothstep(0.05, 0.5, shadowOf) * 0.7 * (1.0 - pa));

  // the plant, last, in the same hand as the rest: on a ground of its own
  // colour, its edge ragged, the bristles' furrows running along it; then
  // strokes as broad as the field's, which run past its edge as a brush does
  float ragged = 0.5 + (vnoise(b * 0.35) - 0.5) * 0.5;
  if (pa > ragged) {
    col = plantColourAt(p, plant(p, lod(2.0)));
    float a0 = paintedAngle(p);
    float an = a0 < 100.0 ? a0 : plantAngle(p);
    vec2 dd = vec2(cos(an), sin(an));
    float acr = dot(b, vec2(-dd.y, dd.x)), alo = dot(b, dd);
    float fur = 0.5 + 0.5 * sin(acr * 1.1 + vnoise(vec2(alo * 0.05, acr * 0.2)) * 3.0);
    col *= 0.9 + 0.14 * fur;
    h = 0.55 + 0.3 * fur;
  }
  // (only near the plant: the rest of the page need not look)
  if (plant(p, lod(12.0)).a > 0.002) {
    Stroke sp = strokeAt(b, 9.0, 22.0, 7.0, 2, 2);
    if (sp.seed >= 0.0) {
      vec3 pc = sp.col;
      col = clamp(pc + (pc - vec3(luma(pc))) * 0.15, 0.0, 1.0);
      h = sp.h + 0.5;
    }
  }

  // the contour: a thin, broken line of strong colour drawn round the
  // plant, as the red round the white lilies and the orange round the tulips
  float soft = plant(p, lod(2.5)).a;
  float edge = smoothstep(0.1, 0.3, soft) * (1.0 - smoothstep(0.3, 0.55, pa));
  float broken = smoothstep(0.3, 0.5, vnoise(b * 0.06));
  if (edge * broken > 0.45) {
    // (vermilion round a light flower, Prussian blue round a dark one)
    vec4 near = plant(p, lod(3.0));
    vec3 lineBy = near.rgb / max(near.a, 1e-3);
    vec3 line = luma(lineBy) > 0.55 ? vec3(0.78, 0.2, 0.12) : vec3(0.08, 0.16, 0.34);
    float k = smoothstep(0.45, 0.75, edge * broken);
    col = mix(col, line, k * 0.8);
    h = max(h, 0.8 * k + 0.4);
  }

  // the light, from the upper left, across the paint's relief
  vec2 gh = vec2(dFdx(h), -dFdy(h)) * uPx;
  vec3 n = normalize(vec3(-gh * 1.8, 1.0));
  vec3 Ld = normalize(vec3(-0.55, 0.65, 0.75));
  float diff = dot(n, Ld);
  col *= 0.8 + 0.3 * diff;
  float spec = pow(clamp(dot(n, normalize(Ld + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 28.0);
  col += spec * 0.12 * smoothstep(0.3, 0.6, h);

  // fresh paint: the darks deep and the lights clear, the colour kept vivid
  // (on lightness alone, so a light stays a colour and does not go to white)
  col = clamp(col, 0.0, 1.0);
  float L0 = max(luma(col), 1e-3);
  float L1 = smoothstep(0.0, 1.08, L0) * 0.97;
  col = clamp(col * (L1 / L0), 0.0, 1.0);
  col = clamp(col + (col - vec3(luma(col))) * 0.18, 0.0, 1.0);
  outColour = vec4(col, 1.0);
}`;

export class RendererOil extends SketchPass {
  uniforms(gl, U) { gl.uniform1i(U('uFlow'), 4); }

  prepass(gl) {
    const fw = Math.max(1, Math.ceil(this.pw / 6)), fh = Math.max(1, Math.ceil(this.ph / 6));
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex);
    if (this.flowW !== fw || this.flowH !== fh) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.flowFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.flowTex, 0);
      this.flowW = fw; this.flowH = fh;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.flowFbo);
    gl.viewport(0, 0, fw, fh);
    gl.useProgram(this.flowProg);
    const U = (n) => gl.getUniformLocation(this.flowProg, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uLayer'), 2);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    gl.uniform2f(U('uFlowRes'), fw, fh);
    const an = (this.pinTexture && this.sketch.anchor) || [0, 0];
    gl.uniform2f(U('uAnchor'), an[0], an[1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.flowProg, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex);
  }

  constructor(canvas) {
    super(canvas, FS, 'oil', 'oil');
    this.wantsLayer = true;
    // the flow pass (FLOW_FS), into a texture of its own at a sixth of the page
    const gl = this.gl;
    this.flowProg = program(gl, VS, FLOW_FS);
    this.flowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.flowFbo = gl.createFramebuffer();
    // the flowers are painted, not outlined (flowers.js): left out of the
    // outline, painted over the rest, each with the way its strokes run
    this.wantsDir = true;
    // (the stems too: painted as curves, not the growth's runs)
    this.sketch.modeOpts.oil = { stems: false, headScale: 1.3, skipKinds: PAINTED_KINDS };
    // what the outline still draws (buds, heads not painted) is in real colour
    this.sketch.inkHook = realInk;
    this.sketch.afterPlant = (pc, v, plant, reveal) => {
      const sheet = (name) => {
        const c = this.sketch.sheet(name).getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, this.sketch.pw, this.sketch.ph);
        return c;
      };
      const dc = sheet('dirSheet');
      const uc = sheet('underSheet');
      paintPlant(pc, dc, uc, plant, v, reveal, 2.0, this.palette?.key?.[0] ?? 0.1);
      // the stems and leaves go under everything else of the plant
      pc.save();
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.globalCompositeOperation = 'destination-over';
      pc.drawImage(uc.canvas, 0, 0);
      pc.restore();
    };
    // The colours are his pigments, not the player's palette; the palette
    // is kept only for its hue, which leans the colour each flower comes in.
    this.paletteLook = {};
  }
}
