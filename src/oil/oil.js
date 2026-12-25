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
//   - The plant is laid part by part (flowers.js), its planes of colour
//     and the way each part grows: a petal from its base to its tip, a leaf
//     from the stem to its point, a stem along its length. It is painted
//     with the field's own brush, laid that way, so the two are one picture. Its parts are
//     drawn round in contrasting paint, as he outlined irises and vases after
//     the Japanese prints. It is not shaded onto the ground behind it: it
//     stands off it by colour and contour alone.
//   - Between the strokes a dark, warm underpainting shows, and under the
//     thin paint the canvas, a plain linen weave.

import { SketchPass, program, VS } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';
import { paintPlant, realInk, PAINTED_KINDS, stillPainting } from './flowers.js';

/**
 * The places as they are, in paint: the illustrated look prints each in
 * inks of its own (a pink sky over yellow dunes, a purple cave), which in oil
 * read as made up. These are the colours of the places themselves, as a
 * painter mixes them: a sky deep overhead and pale at the horizon (sky:
 * overhead, skyLow: at the horizon, each by day, at dusk, at night), the
 * earths and greens of the ground, and the set everything in it is painted
 * from (as many as the illustrated look's, by the same names). The field is
 * left as it is.
 */
const OIL_PLACES = {
  beach: {
    sky: ['#5f8fc9', '#b98a86', '#1e2440'], skyLow: ['#d3dde0', '#efc39a', '#2c3350'],
    ground: '#dcc493', far: '#2f5a8f',
    inks: [['sand', '#dcc493'], ['dark sand', '#b89a62'], ['sea', '#2f5a8f'], ['shallows', '#4f8fa8'],
      ['foam', '#efeadc'], ['lilac', '#a99bb8'], ['rock', '#6f6a72'], ['driftwood', '#7a5a40'],
      ['green', '#5e7a3a'], ['dark green', '#3b5230'], ['pink', '#d08a8a'], ['yellow', '#e0c050']],
  },
  ocean: {
    sky: ['#1f4f86', '#2a4a78', '#0f1a33'], skyLow: ['#5f8db4', '#4f7090', '#16283f'],
    ground: '#b8a888',
    inks: [['deep', '#1c3f66'], ['water', '#2d5f8c'], ['light', '#86a8c4'], ['sand', '#b8a888'],
      ['coral', '#c9706a'], ['red', '#b04a38'], ['yellow', '#d4b04a'], ['orange', '#c97a40'],
      ['green', '#4f7a4a'], ['dark green', '#2f4f3a'], ['lilac', '#8f86a8'], ['cream', '#e6e0cc']],
  },
  cave: {
    sky: ['#1c1612', '#1c1612', '#120e0b'], skyLow: ['#2e241b', '#2e241b', '#1a140f'],
    ground: '#3a2e24', pool: '#e0a850', tint: null,
    inks: [['dark', '#241c16'], ['rock', '#5e5044'], ['pale rock', '#8c7a66'], ['floor', '#3a2e24'],
      ['light', '#e0a850'], ['cream', '#e6dcc4'], ['pink', '#b07a6a'],
      ['green', '#4f6a3a'], ['teal', '#3f7a72']],
  },
  forest: {
    sky: ['#8fa8b8', '#b8988a', '#1a2030'], skyLow: ['#c8d2cc', '#d8b898', '#262c3a'],
    ground: '#3f5a2a',
    inks: [['green', '#4f7a32'], ['dark green', '#2c4a26'], ['lime', '#8fa84a'], ['brown', '#4a3324'],
      ['pink', '#c0786e'], ['yellow', '#d6b84a'], ['orange', '#c27a3a'], ['blue', '#4a6a8a'],
      ['cream', '#e2dac6'], ['red', '#a8432e'], ['lilac', '#8f86a0'], ['navy', '#2a3244']],
  },
  dunes: {
    sky: ['#7fa6cf', '#d9a07a', '#1f2142'], skyLow: ['#e6dcc8', '#f0c08a', '#2e2c4a'],
    ground: '#d4a25e',
    inks: [['sand', '#d4a25e'], ['dark sand', '#b07a40'], ['orange', '#c9773a'], ['red', '#a8502e'],
      ['mesa', '#9a4a2e'], ['green', '#6a7a3e'], ['dark green', '#47562e'], ['brown', '#6e4a30'],
      ['cream', '#eadfc8'], ['pink', '#c98a78'], ['lilac', '#a093a8']],
  },
};

const FLOW_ANGLE = `/**
 * The place's own movement where there is no edge to follow: in the sky the
 * strokes run round the contours of a slow field, so they curl into swirls;
 * on the ground they rise, leaning with a wind, upright near and flatter far.
 */
float flowAngle(vec2 c, bool sky, float near) {
  vec2 b = flowAt(c, near);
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
uniform sampler2D uDir;     // which way the plant's parts run (a doubled angle in r, g), where flowers.js painted them (a)
uniform vec2 uRes;
uniform float uPx;
uniform vec2 uAnchor;   // where the world's origin is on the page, at the plant's depth
uniform vec2 uCentre;   // the one point on the page no layer's motion moves (see gradient.js)
uniform float uScale;   // how much bigger than when they were laid the strokes are now (the camera's zoom)
// (the canvas being painted over, while the strokes are laid afresh at a new
// zoom: uFade of them are the new canvas's, the rest still the old's)
uniform vec2 uAnchor0;
uniform float uScale0;
uniform float uFade;
uniform float uLaid;    // the zoom each canvas was laid at
uniform float uLaid0;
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
/**
 * The canvas of a layer: its strokes are laid on the thing they paint and go
 * where it goes when the camera moves (a near layer further than a far one,
 * the sky with the horizon), so that nothing is painted afresh by a move.
 * k is the layer's nearness (1 the plant's, 0 the sky's). Where the strokes
 * were laid every layer's canvas is one (uAnchor is set so: see
 * canvasUniforms), so a field of many strips has no seams between them;
 * they part only as far as the camera has since moved them apart.
 */
int canvasNo = 1;      // which canvas: 1 the one laid now, 0 the one being painted over
vec2 anchorOf(float k) { return uCentre + k * ((canvasNo == 1 ? uAnchor : uAnchor0) - uCentre); }
float scaleNow() { return canvasNo == 1 ? uScale : uScale0; }
vec2 canvasAt(vec2 p, float k) { return (p - anchorOf(k)) / scaleNow(); }
vec2 pageAt(vec2 b, float k) { return b * scaleNow() + anchorOf(k); }
/**
 * Where p is on layer k's canvas, in the lengths the place's movement is
 * read in (flowAngle): carried with the canvas, so that a camera move does
 * not slide the swirls over the picture, and laid afresh with it (each
 * canvas its own flow pass). Its lengths change with the zoom it was laid
 * at more gently than the world's do: a swirl of the sky stays about a
 * swirl's size on the page, near or far.
 */
vec2 flowAt(vec2 p, float k) { return canvasAt(p, k) / pow(canvasNo == 1 ? uLaid : uLaid0, 0.2); }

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
 * The canvas under the paint: a plain weave of linen, its threads by turns
 * over and under each other, each thicker and thinner along its length (the
 * slubs of a hand-spun thread), a little dark between them. 0 in the gaps,
 * 1 on top of a thread where it crosses over. q is in a canvas's own
 * lengths, so the weave stays with what is painted on it.
 */
float canvasWeave(vec2 q) {
  q /= 3.0;
  // (its threads not quite straight)
  q += (vec2(vnoise(q * 0.07), vnoise(q * 0.07 + 19.0)) - 0.5) * 0.9;
  vec2 cell = floor(q), f = fract(q);
  // (each thread its own thickness, varying slowly along it)
  float tx = 0.62 + 0.3 * vnoise(vec2(cell.y * 3.7, q.x * 0.22));
  float ty = 0.62 + 0.3 * vnoise(vec2(cell.x * 2.9 + 40.0, q.y * 0.22));
  float ax = abs(f.y - 0.5) * 2.0 / tx, ay = abs(f.x - 0.5) * 2.0 / ty;
  float px = sqrt(max(0.0, 1.0 - ax * ax)), py = sqrt(max(0.0, 1.0 - ay * ay));
  // which thread is on top here, and the other dipping under it
  bool xOver = mod(cell.x + cell.y, 2.0) < 1.0;
  float hx = px * (xOver ? 0.75 + 0.25 * sin(3.14159 * f.x) : 0.45);
  float hy = py * (xOver ? 0.45 : 0.75 + 0.25 * sin(3.14159 * f.y));
  return max(hx, hy);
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
uniform int uCanvasNo;  // which canvas this pass is for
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
  canvasNo = uCanvasNo;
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
uniform sampler2D uFlow0;   // and the old canvas's, while it is painted over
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
  // A green is taken to the greens of a painted field, not a screen's:
  // measured on Monet's (the poppy fields, Springtime, the parasol) and his
  // (the irises, the wheat with cypresses, the crows), their greens run from
  // about 60 to 120 degrees of hue, yellow-green, sap and olive, at middling
  // saturation and value; the place's grass, taken straight, was 148
  // degrees, an emerald, bright and all one.
  float gr = smoothstep(0.17, 0.24, hw.x) * (1.0 - smoothstep(0.5, 0.56, hw.x));
  float hue = mix(hw.x, mix(0.19, 0.29, smoothstep(0.22, 0.5, hw.x)), gr);
  vec3 hp = rgb2hsl(pigmentAt(hue));
  float s = mix(0.12, hp.y * 0.92, smoothstep(0.04, 0.3, hw.y)) * mix(1.0, 0.78, gr);
  return hsl2rgb(vec3(hp.x, s, clamp(t - 0.07 * gr, 0.06, 0.93)));
}

/**
 * How light the paint for a colour of the place is: the darks and lights
 * pulled apart, a painting and not a wash; but a colour that is a colour
 * (a golden sand) keeps near its own lightness, and so does a dark, so
 * each place keeps its look: pulled apart, the sand went to white and the
 * cave to black.
 */
float valueOf(vec3 w) {
  float apart = clamp((luma(w) - 0.5) * 1.3 + 0.48, 0.0, 0.92);
  vec3 hw = rgb2hsl(w);
  // (and a dark is not pushed to black: a cave, a wood's shade, kept as dark as it is)
  float own = max(smoothstep(0.15, 0.6, hw.y), 1.0 - smoothstep(0.15, 0.35, luma(w)));
  return clamp(mix(apart, hw.z, 0.75 * own), 0.06, 0.92);
}

/** Which way a brush runs here: along the shapes where there are shapes, else with the place's movement (the flow pass). */
// (the flow pass of the canvas being painted)
vec4 flowHere(vec2 c) { return canvasNo == 1 ? texture(uFlow, uvAt(c)) : texture(uFlow0, uvAt(c)); }
float worldAngle(vec2 c) { vec2 d = flowHere(c).rg * 2.0 - 1.0; return atan(d.y, d.x) * 0.5; }
/** The place's own movement alone. */
float freeAngle(vec2 c) { vec2 d = flowHere(c).ba * 2.0 - 1.0; return atan(d.y, d.x) * 0.5; }

float plantAngle(vec2 c) {
  float l = lod(4.0);
  float e = 3.0;
  float gx = plant(c + vec2(e, 0.0), l).a - plant(c - vec2(e, 0.0), l).a;
  float gy = plant(c + vec2(0.0, e), l).a - plant(c - vec2(0.0, e), l).a;
  return atan(gy, gx) + 1.5708;
}

/** A stroke as strokeAt finds it: its colour, its paint height, its place in the pile (-1 for none). */
struct Stroke { vec3 col; float h; float seed; float k; };  // k: the nearness of the layer it lies on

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
/** How much of the plant here flowers.js painted itself, stroke by stroke (seen at a size l). */
float painted(vec2 c, float l) { return textureLod(uDir, uvAt(c), l).a; }
/** Which way the part of the plant at c runs, as flowers.js laid it: a petal from its base to its tip, a leaf and a stem along their length. */
float partAngle(vec2 c) {
  vec4 d = textureLod(uDir, uvAt(c), lod(1.0));
  vec2 q = d.rg / max(d.a, 1e-3) * 2.0 - 1.0;
  return atan(q.y, q.x) * 0.5;
}

/**
 * The topmost stroke over b (a point on the canvas, p - uAnchor), from a
 * jittered grid of them, per to a cell: its colour, its paint height at b,
 * and its place in the pile (seed, -1 for none). kind 0 is the first coat,
 * laid over everything; 1 the second, broken-colour strokes over it,
 * everywhere in a scatter and wherever there is detail to paint; 2 what
 * of the plant the outline still draws (the rest is painted in flowers.js).
 * (A stroke may be up to three cells long: the 3x3 of cells round b is all
 * that is looked at.)
 */
vec2 gate = vec2(0.0, 1.0);
Stroke strokeAt(vec2 b, float layer, vec3 own, float cellPx, float len, float wid, int kind, int per) {
  bool isPlant = kind == 2;
  Stroke best = Stroke(vec3(0.0), 0.0, -1.0, layer);
  vec2 page = pageAt(b, layer);    // where this is on the page
  vec2 g = floor(b / cellPx);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) for (int k = 0; k < 2; k++) {
    if (k >= per) break;
    vec2 cell = g + vec2(float(i), float(j));
    vec2 key = cell + float(k) * vec2(57.3, 31.9);
    // (while the canvas is painted over: this canvas's share of the strokes)
    float gz = hash21(key + 5.1 + float(kind));
    if (gz < gate.x || gz >= gate.y) continue;
    vec2 r = hash22(key + float(kind) * 91.0);
    float r3 = hash21(key + float(kind) * 13.0 + 2.9);
    vec2 cb = (cell + r) * cellPx;     // on the canvas
    vec2 c = pageAt(cb, layer);        // on the page
    float ang;
    vec3 col, col2, raw = vec3(0.0);
    bool sky = false;
    float sz = 1.0;    // a stroke's length, as a part of the full one
    vec2 bs = b;       // here, on the stroke's own canvas
    float ks = layer;
    if (isPlant) {
      // (the colour of the area the stroke is in, not of a vein or a spot in it:
      // a stroke is as broad here as in the field behind)
      vec4 pc = plant(c, lod(2.0));
      // (low enough that a stem's strokes land on it too: it is painted, not drawn)
      if (pc.a < 0.3) continue;
      raw = pc.rgb / pc.a;
      // what flowers.js painted is already modelled, plane by plane; the rest
      // (what the outline draws) is turned to the light here
      bool laid = painted(c, lod(2.0)) > 0.5;
      col = laid ? raw : plantColourAt(c, pc);
      // (broken colour, as in the field: each stroke its own turn of the plane's colour)
      // (and now and then one of a neighbouring paint: his are never one mix)
      col = turn(col, (r.x - 0.5) * 0.08 + (r3 < 0.12 ? (r3 < 0.06 ? 0.07 : -0.07) : 0.0), (r.y - 0.5) * 0.16, 1.0);
      col2 = turn(col, 0.02, 0.12, 0.95);
      // along the part, the way it grows; else along its edge
      ang = (laid ? partAngle(c) : plantAngle(c)) + (r.x - 0.5) * 0.35;
    } else {
      float near = nearness(c);
      // (a stroke moves as one with the layer it lies on, where it lies: taken
      // pixel by pixel, the nearness of each, a stroke across a receding
      // field was sheared and torn apart as the camera moved)
      ks = near;
      c = pageAt(cb, ks);
      bs = canvasAt(page, ks);
      // (a stroke of this layer only: one of a nearer thing does not hang over a farther)
      sky = near < 0.0005;
      vec3 w = world(c, lod(kind == 1 ? 1.5 : 4.0));
      if (kind == 1) {
        // a scatter of strokes everywhere, and every one where there is detail
        bool detail = length(w - world(c, lod(5.0))) > 0.2 && near >= 0.0005;
        if (!detail && r3 > (near < 0.0005 ? 0.3 : 0.5)) continue;
      }
      // the darks and lights pulled apart: a painting, not a wash
      float t = valueOf(w);
      col = vg(w, t);
      // (a small thing in the grass is a dab of its colour, kept near the grass's value)
      // (and a short, round dab, as his flowers in a field are: not a sliver of it)
      if (!sky) {
        vec3 a = world(c, lod(kind == 1 ? 5.0 : 16.0));
        vec3 ac = vg(a, valueOf(a));
        // (judged on the paint: a faint speck in the picture is a loud one once painted)
        sz = mix(1.0, 0.4, smoothstep(0.06, 0.22, length(col - ac)));
        col = mix(col, ac, 0.3);
      }
      // broken colour: each stroke its own turn of the area's colour, lighter or darker
      // (quieter in the sky than on the ground: the swirl is in the strokes'
      // run, not in each one being another colour)
      float dh = (r.x - 0.5) * 0.05;
      float dl = (r.y - 0.5) * (sky ? (kind == 1 ? 0.16 : 0.11) : (kind == 1 ? 0.16 : 0.1)) + (sky ? 0.03 : 0.0);
      // (a green field is many greens: the lighter strokes yellower, as in
      // the sun, the darker bluer, as in shade)
      float field = sky ? 0.0 : smoothstep(0.16, 0.22, rgb2hsl(col).x) * (1.0 - smoothstep(0.4, 0.46, rgb2hsl(col).x));
      dh += field * ((0.5 - r.y) * 0.1 + (r.x - 0.5) * 0.04);
      col = turn(col, dh, dl, sky ? 1.15 : 1.05);
      // and warm notes in it, ochre and rose, as Monet's grass has
      if (kind == 1 && field > 0.5 && r3 > 0.02 && r3 < 0.07) col = mix(col, r3 < 0.05 ? vec3(0.8, 0.62, 0.32) : vec3(0.86, 0.55, 0.55), 0.45);
      // the far ground paler and bluer, the air between
      if (!sky) col = mix(col, vec3(0.6, 0.66, 0.78), 0.32 * (1.0 - smoothstep(0.12, 0.6, near)));
      // a stroke of the complement, now and then, on the ground
      if (kind == 1 && !sky && r3 < 0.015) col = mix(col, pigmentAt(fract(rgb2hsl(col).x + 0.5)), 0.7);
      // the sky's paint is cut with white
      if (sky && kind == 1 && r3 > 0.3 && r3 < 0.42 && luma(w) > 0.45) col = mix(col, vec3(0.97, 0.95, 0.88), 0.6);
      col2 = turn(col, -dh * 0.8 + 0.02, sky ? 0.07 : 0.12, 0.95);
      // (the flow pass sees shapes, not specks: a dab on a trunk runs up it,
      // one on a flower in the grass with the grass)
      ang = worldAngle(c) + (r.y - 0.5) * (kind == 1 ? 0.3 : 0.2);
    }
    vec2 d = vec2(cos(ang), sin(ang));
    vec2 q = bs - cb;
    float along = dot(q, d);
    float across = dot(q, vec2(-d.y, d.x));
    float L = len * sz * (0.8 + 0.4 * r.y), W = wid * mix(1.3, 1.0, sz) * (0.8 + 0.4 * r.x);
    // a curved stroke: its middle bends, and neighbours bend alike
    float bend = ((vnoise(cb * 0.012 + float(kind)) - 0.5) * 1.2 + (r.x - 0.5) * 0.4) * (isPlant ? 0.6 : 1.0);
    across -= bend * along * along / L;
    // a comma: blunt and full where it lands, tapering where it lifts
    float u = along / L + 0.5;                       // 0 where it lands, 1 where it lifts
    float halfW = W * 0.5 * mix(1.0, 0.3, smoothstep(0.4, 1.0, u)) * (0.9 + 0.2 * vnoise(vec2(along * 0.2, r.x * 50.0)));
    float inW = smoothstep(halfW, halfW - 1.0, abs(across));
    float inL = smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.93 - 0.1 * vnoise(vec2(across * 0.7, r.y * 40.0)), u);
    float on = inW * inL;
    // a stroke on the plant keeps to the part it is painting (a petal, a
    // stem, a contour): his flowers are planes laid side by side, not a smear
    // (own < 0: past the plant's edge, where a stroke of it may run over the ground)
    if (isPlant && own.x >= 0.0) on *= 1.0 - smoothstep(0.1, 0.22, length(own - raw));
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
    best = Stroke(c2, h * on, z, ks);
  }
  return best;
}

/**
 * The stroke at p on layer k. While the strokes are being laid afresh at a
 * new zoom (uFade < 1) they are painted over one by one, not all at once:
 * uFade of them are the new canvas's, the rest still the old one's.
 */
Stroke strokeAcross(vec2 p, float k, vec3 own, float cellPx, float len, float wid, int kind, int per) {
  canvasNo = 1;
  gate = vec2(0.0, uFade);
  Stroke a = strokeAt(canvasAt(p, k), k, own, cellPx, len, wid, kind, per);
  if (uFade < 1.0) {
    canvasNo = 0;
    gate = vec2(uFade, 1.0);
    Stroke o = strokeAt(canvasAt(p, k), k, own, cellPx, len, wid, kind, per);
    if (o.seed >= 0.0 && (a.seed < 0.0 || o.seed > a.seed)) a = o;
  }
  canvasNo = 1;
  gate = vec2(0.0, 1.0);
  return a;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  float k = nearness(p);
  vec2 bw = canvasAt(p, k);      // the canvas of the thing here: its strokes go where it goes
  vec2 bp = canvasAt(p, 1.0);    // the plant's

  // the ground of it all: the place's own colour, a little deeper, which
  // shows where no stroke lands (not a dark one: it broke the sky into
  // speckle, louder than the flower)
  float weave = canvasWeave(bw);
  float kw = k;     // the layer the paint here lies on
  vec3 wu = world(p, lod(5.0));
  vec3 under = turn(vg(wu, valueOf(wu)), 0.0, -0.06, 1.0);
  vec3 col = under * (0.95 + 0.05 * weave);
  float h = 0.06 * weave;

  // long strokes, two to a cell, then the broken colour over them
  Stroke s = strokeAcross(p, k, vec3(0.0), 22.0, 56.0, 14.0, 0, 2);
  if (s.seed >= 0.0) { col = s.col; h = s.h; kw = s.k; }
  Stroke s2 = strokeAcross(p, k, vec3(0.0), 14.0, 36.0, 8.5, 1, 1);
  if (s2.seed >= 0.0) { col = s2.col; h = s2.h + 0.2; kw = s2.k; }
  // (the field's paint is thinner than the flower's: the thick paint is where the eye should go)
  h *= 0.55;

  // The plant, last. What flowers.js painted (the stems, leaves and flowers)
  // is shown as it was painted, stroke by stroke along each part, its relief
  // from its own strokes: a ridge where a stroke is lighter than round about,
  // a furrow where darker. (No shadow on the ground behind it and no halo
  // round it: his flowers stand off their ground by their colour and their
  // contour, not by a shade behind them.)
  vec4 pl = plant(p, lod(1.0));
  float pa = pl.a;
  // (what flowers.js painted is its colour planes and the way each part runs;
  // the strokes over them are the field's own brush, laid along the part, so
  // the plant and its ground are one painting)
  // Its edge is not cut: some of its strokes run on over the ground, as
  // a painter's do, so where the two meet the paint is a little a mess.
  bool inside = pa > 0.5;
  if (inside || plant(p, lod(5.0)).a > 0.02) {
    if (inside) {
      bool laid = painted(p, lod(2.0)) > 0.5;
      col = laid ? pl.rgb / pa : plantColourAt(p, plant(p, lod(1.5)));
      h = 0.06 * weave;
    }
    Stroke sp = strokeAcross(p, 1.0, inside ? pl.rgb / pa : vec3(-1.0), 10.0, 34.0, 8.5, 2, 2);
    if (sp.seed >= 0.0 && (inside || sp.seed > 0.5)) { col = sp.col; h = sp.h + 0.2; }
    if (inside) h *= 0.7;
  }

  // the canvas, through the paint: plain in the thin of it and between the
  // strokes, the threads catching the light and the paint lying in the
  // gaps between them; under thick paint hardly at all
  // (the canvas goes with the paint on it)
  vec2 cq = inside ? bp : canvasAt(p, kw);
  // (faded out where its threads are too fine for the screen, or they beat)
  float weaveHere = canvasWeave(cq);
  if (uFade < 1.0) { canvasNo = 0; vec2 cq0 = inside ? canvasAt(p, 1.0) : canvasAt(p, kw); weaveHere = mix(canvasWeave(cq0), weaveHere, uFade); canvasNo = 1; }
  float wv = mix(0.6, weaveHere, 1.0 - smoothstep(0.3, 0.5, fwidth(cq.x) / 3.0));
  float thin = 1.0 - 0.75 * smoothstep(0.25, 0.75, h);
  col *= 1.0 - 0.1 * thin * (1.0 - wv);
  h += 0.07 * thin * wv;

  // the contour round what the outline still draws: a line of strong, dark
  // colour, as he drew round irises and vases after the Japanese prints;
  // orange round a yellow thing, vermilion round a white one, Prussian blue
  // round the dark (what flowers.js painted is drawn round there)
  float soft = plant(p, lod(3.0)).a;
  float edge = smoothstep(0.08, 0.3, soft) * (1.0 - smoothstep(0.35, 0.6, pa)) * (1.0 - smoothstep(0.05, 0.3, painted(p, lod(6.0))));
  float broken = smoothstep(0.1, 0.28, vnoise(bp * 0.05));
  float e = edge * broken;
  if (e > 0.4) {
    // (judged by the body of what it goes round, not its own edge, which is darker)
    vec4 near = plant(p, lod(9.0));
    vec3 nb = near.rgb / max(near.a, 1e-3);
    vec3 hs = rgb2hsl(nb);
    bool warm = hs.x < 0.2 || hs.x > 0.88;
    vec3 line = luma(nb) > 0.45
      ? (hs.y > 0.35 && warm ? vec3(0.8, 0.3, 0.05) : vec3(0.78, 0.2, 0.12))
      : (warm ? vec3(0.16, 0.1, 0.38) : vec3(0.05, 0.12, 0.29));
    float kk = smoothstep(0.4, 0.7, e);
    col = mix(col, line, kk * 0.9);
    h = max(h, 0.7 * kk + 0.45);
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
  // (but no darker than paint goes: the deepest dark a painter mixes,
  // ultramarine and burnt sienna, is about a fifth of the way up; the curve
  // alone took a wood's shade and a cave to black, darker than any paint)
  float L1 = max(smoothstep(0.0, 1.08, L0) * 0.97, 0.2 + 0.3 * L0);
  col = clamp(col * (L1 / L0), 0.0, 1.0);
  col = clamp(col + (col - vec3(luma(col))) * 0.18, 0.0, 1.0);
  outColour = vec4(col, 1.0);
}`;

/** How long the strokes take to be laid afresh at a new zoom, painted over one by one (ms). */
const RELAY_MS = 1200;

export class RendererOil extends SketchPass {
  render(plant, cam, time, sections, reveal = null) {
    // (the time, for the flowers painted stroke by stroke as they open)
    this.now = time;
    super.render(plant, cam, time, sections, reveal);
  }
  /** Whether a flower is still being painted, or the canvas painted over: the picture is not still while one is. */
  get busy() { return stillPainting() || !!this.oldAt; }
  uniforms(gl, U) {
    gl.uniform1i(U('uFlow'), 4);
    gl.uniform1i(U('uFlow0'), 5);
    this.canvasUniforms(gl, U);
  }

  /**
   * Where each layer's canvas is (see anchorOf in the shader). The strokes
   * are laid at a scale and grow and shrink with the camera's zoom while it
   * stays within a quarter of that; past it they are laid afresh at the new
   * one, so a stroke is never far from its own size.
   */
  canvasUniforms(gl, U) {
    const sk = this.sketch;
    const s0 = sk.s0 || 1;
    const an = sk.anchor || [0, 0], ce = sk.centre || [0, 0];
    // (how far the plant's depth is from the still point: the parallax a camera move gives each layer)
    const d = [an[0] - ce[0], an[1] - ce[1]];
    const now = this.now ?? 0;
    if (!this.laidAt) { this.laidAt = s0; this.laidD = d; }
    // (not while the last is still being painted over: what was left of the
    // canvas before it went at once; in a quick zoom its strokes stretch a
    // little further meanwhile)
    else if (!this.oldAt && (s0 / this.laidAt > 1.25 || s0 / this.laidAt < 0.8)) {
      // laid afresh, the old canvas painted over stroke by stroke (all at once, the whole picture jumped)
      this.oldAt = this.laidAt; this.oldD = this.laidD; this.fadeFrom = now;
      this.laidAt = s0; this.laidD = d;
    }
    const k = s0 / this.laidAt;
    // the plant's canvas: where it was when laid, carried with it since
    gl.uniform2f(U('uAnchor'), ce[0] + d[0] - this.laidD[0] * k, ce[1] + d[1] - this.laidD[1] * k);
    gl.uniform2f(U('uCentre'), ce[0], ce[1]);
    gl.uniform1f(U('uScale'), k);
    let fade = 1;
    if (this.oldAt) {
      fade = now < this.fadeFrom ? 1 : Math.min(1, (now - this.fadeFrom) / RELAY_MS);
      if (fade >= 1) this.oldAt = null;
    }
    const k0 = this.oldAt ? s0 / this.oldAt : k, d0 = this.oldAt ? this.oldD : this.laidD;
    gl.uniform2f(U('uAnchor0'), ce[0] + d[0] - d0[0] * k0, ce[1] + d[1] - d0[1] * k0);
    gl.uniform1f(U('uScale0'), k0);
    gl.uniform1f(U('uFade'), fade);
    gl.uniform1f(U('uLaid'), this.laidAt);
    gl.uniform1f(U('uLaid0'), this.oldAt || this.laidAt);
  }

  prepass(gl) {
    const fw = Math.max(1, Math.ceil(this.pw / 6)), fh = Math.max(1, Math.ceil(this.ph / 6));
    const size = this.flowW !== fw || this.flowH !== fh;
    this.flowW = fw; this.flowH = fh;
    gl.useProgram(this.flowProg);
    const U = (n) => gl.getUniformLocation(this.flowProg, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uLayer'), 2);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    gl.uniform2f(U('uFlowRes'), fw, fh);
    this.canvasUniforms(gl, U);
    // the canvas laid now, and while the old one is painted over, its own
    // (on units of their own: bound on whichever was last active, one took the place of the plant's mask)
    const passes = [[4, this.flowTex, this.flowFbo, 1]];
    if (this.oldAt) passes.push([5, this.flowTex0, this.flowFbo0, 0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.flowProg, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const [unit, tex, fbo, no] of passes) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (size || !tex.sized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        tex.sized = true;
        if (size && tex === this.flowTex) this.flowTex0.sized = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, fw, fh);
      gl.uniform1i(U('uCanvasNo'), no);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disableVertexAttribArray(a);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex);
    // (with no old canvas, its unit reads the one flow there is)
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.oldAt ? this.flowTex0 : this.flowTex);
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
    // (and the old canvas's, while it is painted over)
    this.flowTex0 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.flowTex0);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.flowFbo0 = gl.createFramebuffer();
    // the flowers are painted, not outlined (flowers.js): left out of the
    // outline, painted over the rest, each with the way its strokes run
    this.wantsDir = true;
    // (the stems too: painted as curves, not the growth's runs)
    this.sketch.modeOpts.oil = { stems: false, headScale: 1.3, skipKinds: PAINTED_KINDS };
    // what the outline still draws (buds, heads not painted) is in real colour
    this.sketch.inkHook = realInk;
    // (and nothing moves in the field: birds and butterflies in paint were noise round the flower)
    this.sketch.noCreatures = true;
    // each place in the colours it has, not the illustrated look's inks
    this.sketch.toonOf = (id, toon) => (OIL_PLACES[id] ? { ...toon, ...OIL_PLACES[id] } : toon);
    // a picture, flat: the camera moves over it but does not zoom (each zoom
    // past a quarter meant the strokes laid afresh, a repainting)
    this.fixedZoom = true;
    this.sketch.afterPlant = (pc, v, plant, reveal) => {
      const sheet = (name) => {
        const c = this.sketch.sheet(name).getContext('2d');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, this.sketch.pw, this.sketch.ph);
        return c;
      };
      const dc = sheet('dirSheet');
      const uc = sheet('underSheet');
      paintPlant(pc, dc, uc, plant, v, reveal, 2.0, this.palette?.key?.[0] ?? 0.1, this.now ?? 0);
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
