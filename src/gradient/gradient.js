// The soft looks: the whole scene in gradients, five ways.
//
// Each is drawn from the flat picture (the illustrated look's, out of sight,
// without its lines), which says which thing is where in one flat colour a
// thing; the gradients are put back by the shader, from where each pixel sits
// in its piece and in the picture. The five differ only in what they do with
// that:
//
//   grain     clean silhouettes, each filled with a soft two-colour gradient,
//             and a fine print grain over everything
//   aura      no edges at all: the world dissolved into fields of colour, the
//             plant a glowing stroke through them
//   airbrush  a seventies airbrush poster: banded sunset sky, every shape
//             sprayed from light to deep, a chrome glint along its top edge
//   glass     frosted panes: the further a layer, the more it is blurred, and
//             each pane catches a thin line of light along its top
//   light     a long exposure in the dark: the world a dim ghost, the plant a
//             trail of light that blooms
//
// Like the collage, the picture is one board: every layer moves together.

import { unchanged, adapt } from '../gl/still.js';
import { Renderer2D } from '../flat/renderer2d.js';
import { css } from '../flat/ink.js';

const toLin = (c) => c.map((q) => Math.pow(q, 2.2));
const BLUE = toLin([0.55, 0.66, 0.96]);   // a stem, seen through frosted glass
// (and the stems of other sections, so one plant is not one blue all the way up)
const STEMS = [BLUE, toLin([0.70, 0.60, 0.94]), toLin([0.48, 0.72, 0.90]), toLin([0.62, 0.58, 0.86])];
const TEAL = toLin([0.45, 0.66, 0.74]);   // a leaf
const PEACH = toLin([1.0, 0.66, 0.44]);   // what a flower warms towards

/**
 * What part of a plant an ink is, from its colour alone: green is a leaf,
 * brown (or near black) a stem, yellow a flower's eye, anything else a petal.
 * Colours are linear.
 */
export function partOf(c) {
  const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
  const sat = mx > 1e-4 ? (mx - mn) / mx : 0;
  const d = mx - mn || 1;
  let h = mx === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
  h /= 6;
  if (h > 0.17 && h < 0.48) return 'leaf';
  if ((h < 0.13 || h > 0.97) && (sat < 0.72 || mx < 0.25)) return 'stem';
  if (mx < 0.08) return 'stem';
  if (h > 0.09 && h <= 0.17) return 'eye';
  return 'petal';
}

/**
 * The aura palette: a plant seen through frosted glass in the soft light of a
 * window. Stems go periwinkle, leaves a cool teal, flowers keep their hue but
 * warm towards peach and coral. Colours are linear, in and out.
 */
function auraColour(c) {
  const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  const part = partOf(c);
  if (part === 'leaf') return mix(TEAL, BLUE, 0.15);
  if (part === 'stem') {
    // which of the cool blues, from the stem's own colour, so a section keeps its own
    const k = Math.floor((c[0] * 7.1 + c[1] * 13.3 + c[2] * 5.7) * 97) % STEMS.length;
    return STEMS[k];
  }
  // a petal, or a flower's eye: all of a head is one warm wash, its hue kept
  // a little, pulled to peach and coral, so a head is a blob of warm light
  // rather than a drawing of a flower
  if (part === 'eye') return mix(PEACH, toLin([1.0, 0.5, 0.36]), 0.5);
  // (its own hue mostly kept, so one plant's flowers are not another's)
  return mix(c.map((q) => Math.min(1, q * 1.3)), PEACH, 0.3);
}

/** The plant drawn for pixel gothic: stems and leaves green, petals red, eyes both. */
const PART_KEY = { leaf: 'rgb(0,255,0)', stem: 'rgb(0,255,0)', petal: 'rgb(255,0,0)', eye: 'rgb(255,255,0)' };
/**
 * The plant drawn for the looks that colour it from the player's palette
 * (pencil, oil): which part in red (a quarter for each: stem, leaf, petal,
 * eye), how light the ink was in green, and a number of its own in blue, so
 * two sections' petals are not one flat colour.
 */
const PART_CODE = { stem: 0.125, leaf: 0.375, petal: 0.625, eye: 0.875 };
function partCode(c) {
  const r = Math.round(PART_CODE[partOf(c)] * 255);
  const g = Math.round(Math.min(1, Math.max(0, Math.pow(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], 1 / 2.2))) * 255);
  const b = Math.round(((c[0] * 3.1 + c[1] * 5.7 + c[2] * 9.3) * 37) % 1 * 255);
  return `rgb(${r},${g},${b})`;
}

const MODES = ['grain', 'aura', 'airbrush', 'glass', 'light'];

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform sampler2D uLayer;   // how fast each pixel's layer moves against the plant (r, g)
uniform vec2 uRes;
uniform float uPx;
uniform int uMode;
uniform float uDrift;   // how far the plant has come: the light's colours turn with it
out vec4 outColour;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999));
}
vec3 world(vec2 p, float lod) { return textureLod(uWorld, uvAt(p), lod).rgb; }
vec4 plant(vec2 p, float lod) { return textureLod(uPlant, uvAt(p), lod); }
float speedAt(vec2 p) {
  vec4 m = texture(uLayer, uvAt(p));
  return (floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5)) / 65535.0 * 4.0;
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
/** Turn a colour's hue by a (radians), keeping its lightness. */
vec3 hueTurn(vec3 c, float a) {
  const mat3 toY = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
  const mat3 fromY = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
  vec3 y = toY * c;
  float cs = cos(a), sn = sin(a);
  y.yz = vec2(cs * y.y - sn * y.z, sn * y.y + cs * y.z);
  return clamp(fromY * y, 0.0, 1.0);
}
vec3 sat(vec3 c, float k) { return mix(vec3(luma(c)), c, k); }

/**
 * Where this pixel sits in its piece, top to bottom (0 at its top edge, 1 at
 * its bottom), and how far the nearest edge above and below are, in CSS px.
 */
/**
 * Where this pixel sits in its piece, from blurred neighbours rather than by
 * searching for edges (a search per column streaks): is the paper above it the
 * same colour, and the paper below? Near a top edge the colour above differs,
 * near a bottom edge the colour below. Returns (t, near the top edge, near the
 * bottom edge): t 0 at a top edge, 1 at a bottom, a half in the middle.
 */
vec3 inPiece(vec2 p) {
  vec3 c0 = world(p, 0.0);
  float su = 1.0 - smoothstep(0.03, 0.22, distance(c0, world(p - vec2(0.0, 16.0), 3.5)));
  float sd = 1.0 - smoothstep(0.03, 0.22, distance(c0, world(p + vec2(0.0, 16.0), 3.5)));
  float tu = 1.0 - smoothstep(0.03, 0.15, distance(c0, world(p - vec2(0.0, 2.5), 0.8)));
  float td = 1.0 - smoothstep(0.03, 0.15, distance(c0, world(p + vec2(0.0, 2.5), 0.8)));
  return vec3(clamp(0.5 + 0.5 * (su - sd), 0.0, 1.0), 1.0 - tu, 1.0 - td);
}

/** A soft two-colour gradient for a colour: lighter and warmer above, deeper and cooler below. */
vec3 softly(vec3 c, float t, float amt) {
  vec3 top = mix(c, vec3(1.0, 0.97, 0.9), 0.30 * amt) * vec3(1.03, 1.0, 0.96);
  vec3 bot = sat(c, 1.0 + 0.35 * amt) * (1.0 - 0.30 * amt) * vec3(0.94, 0.97, 1.06);
  return mix(top, bot, smoothstep(0.0, 1.0, t));
}

vec3 plantColour(vec4 pc) { return pc.rgb / max(pc.a, 1e-3); }

/**
 * A round blur of the plant, about as wide as a mip level of that lod: a ring
 * of taps from a finer level, so a blob comes out round, not boxy.
 */
vec4 softPlant(vec2 p, float lod) {
  float r = exp2(lod) / uPx * 0.85;
  vec4 acc = plant(p, lod - 1.0) * 1.5;
  float w = 1.5;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * 0.6283 + lod;
    vec2 o = vec2(cos(a), sin(a));
    acc += plant(p + o * r, lod - 1.0);
    acc += plant(p + o * r * 0.5, lod - 1.0) * 0.8;
    w += 1.8;
  }
  return acc / w;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 uv = p * uPx / uRes;
  float grain = hash21(floor(p * uPx) + 0.5) - 0.5;
  vec3 col;

  if (uMode == 0) {
    // ---- grain ----
    vec3 pc = inPiece(p);
    vec3 c0 = world(p, 0.0);
    col = softly(c0, pc.x, 1.0);
    col *= 0.97 + 0.06 * (1.0 - uv.y);
    // the plant: its own soft volume, from its blurred self, and a soft shadow
    vec4 pp = plant(p, 0.0);
    float sh = plant(p + vec2(-4.0, -5.0), 3.0).a;
    col *= 1.0 - sh * 0.22 * (1.0 - pp.a);
    if (pp.a > 0.02) {
      float inner = clamp(plant(p, 2.5).a * 1.3 - 0.2, 0.0, 1.0);
      vec3 c = plantColour(pp);
      vec3 pcol = mix(sat(c, 1.25) * 0.72, mix(c, vec3(1.0, 0.96, 0.9), 0.28), inner);
      col = mix(col, pcol, pp.a);
    }
    col += grain * 0.075;
  } else if (uMode == 1) {
    // ---- aura: a plant behind frosted glass ----
    // Cream window light that is never one flat colour; the plant's colours
    // pressed against frosted glass, each shape a gradient of several colours
    // rather than one, richer at its heart and paler and shifted at its edge,
    // and all of it bleeding out past its shape into a soft coloured haze.
    vec3 cream = vec3(1.0, 0.972, 0.925);
    float n1 = vnoise(p * 0.0022 + 5.0), n2 = vnoise(p * 0.0017 + 11.0);
    // The light's own colours turn as the plant climbs: the patches drift
    // through peach and lavender into mint and sky, coral and violet, so the
    // picture is never the same two colours for long.
    float dr = uDrift;
    vec3 bg = cream;
    bg = mix(bg, hueTurn(vec3(1.0, 0.86, 0.78), dr * 1.3), 0.60 * smoothstep(0.3, 0.8, n1));
    bg = mix(bg, hueTurn(vec3(0.86, 0.86, 1.0), dr * 1.3 + 0.6), 0.65 * smoothstep(0.35, 0.85, n2));
    float n3 = vnoise(p * 0.0013 + 23.0);
    bg = mix(bg, hueTurn(vec3(0.84, 0.96, 0.90), dr * 1.3 + 2.1), 0.45 * smoothstep(0.45, 0.9, n3));
    // and the world is there, behind the glass: its own colours as broad
    // soft fields, lightened, the hills and the ground still where they are
    // (less the colour of the whole place: a forest is green from edge to
    // edge, and the glass would be green with it, the plant lost in it)
    vec3 w = world(p, 5.2);
    vec3 whole = world(p, 12.0);
    w = clamp(w + (vec3(0.86) - whole) * 0.55, 0.0, 1.0);
    vec3 wf = mix(hueTurn(sat(w, 1.3), dr * 0.6), cream, 0.42);
    col = mix(bg, wf, 0.42 + 0.18 * uv.y);

    float far = vnoise(p * 0.0045 + 3.0);
    float lb = 3.2 + far * 1.8;
    vec4 a1 = softPlant(p, lb);
    vec4 a2 = softPlant(p, lb + 1.2);
    vec4 a3 = softPlant(p, lb + 2.4);
    vec4 diff = a1 * 0.55 + a2 * 0.35 + a3 * 0.25;
    float cover = clamp(diff.a * 1.45, 0.0, 1.0);
    vec3 tint = diff.rgb / max(diff.a, 1e-3);

    // where in its shape this is, top to bottom, from the coverage above and
    // below: near a top edge there is more of it below than above
    float rr = exp2(lb) / uPx * 1.1;
    float aU = softPlant(p - vec2(0.0, rr), lb + 0.4).a;
    float aD = softPlant(p + vec2(0.0, rr), lb + 0.4).a;
    float top = clamp((aD - aU) * 2.2, -1.0, 1.0);

    // warm or cool, and a gradient of each: a head runs from a sunny peach at
    // its top through coral to a rose that turns to blue where the stem comes
    // in; a stem from lavender above to a deeper blue below
    float warm = smoothstep(-0.05, 0.35, tint.r - tint.b);
    vec3 wTop = hueTurn(vec3(1.0, 0.80, 0.50), dr * 0.5), wBot = hueTurn(vec3(0.96, 0.50, 0.66), dr * 0.5);
    vec3 cTop = vec3(0.76, 0.70, 1.0),  cBot = vec3(0.36, 0.52, 0.97);
    vec3 warmCol = top > 0.0 ? mix(tint, wTop, top * 0.75) : mix(tint, wBot, -top * 0.7);
    vec3 coolCol = top > 0.0 ? mix(tint, cTop, top * 0.7) : mix(tint, cBot, -top * 0.6);
    vec3 body = mix(coolCol, warmCol, warm);
    // where warm and cool meet they mix as dyes do, through rose and violet,
    // not through grey
    float meet = warm * (1.0 - warm) * 4.0;
    body = mix(body, vec3(0.90, 0.58, 0.86), meet * 0.55);
    // richer at the heart, paler at the rim: the glass scatters more of the
    // light the further it has to go
    body = mix(mix(body, vec3(1.0, 0.96, 0.94), 0.35), sat(body, 1.3), smoothstep(0.25, 0.95, cover));

    // the bleed: a wide haze past each shape, in a colour of its own
    vec4 halo = softPlant(p, lb + 3.4);
    vec3 hTint = halo.rgb / max(halo.a, 1e-3);
    float hw = smoothstep(-0.05, 0.35, hTint.r - hTint.b);
    vec3 haze = mix(vec3(0.80, 0.74, 1.0), vec3(1.0, 0.76, 0.80), hw);
    col = mix(col, haze, clamp(halo.a * 1.8, 0.0, 1.0) * 0.55);

    col = mix(col, body, cover * 0.92);
    col = mix(col, cream, 0.08 * (1.0 - uv.y));
    float g2 = hash21(floor(p * uPx) + 17.3) - 0.5;
    col += (grain + g2) * 0.045;
  } else if (uMode == 2) {
    // ---- airbrush ----
    float k = speedAt(p);
    vec3 c0 = world(p, 0.0);
    vec3 pc = inPiece(p);
    if (k < 0.002) {
      // the sky in sprayed bands, deep above and burning towards the horizon
      float y = uv.y;
      float band = floor(y * 11.0) / 11.0;
      float t = mix(band, y, 0.35);
      vec3 hi = sat(c0, 1.25) * 0.72;
      vec3 lo = vec3(1.0, 0.66, 0.48);
      col = mix(hi, lo, smoothstep(0.05, 0.7, t));
    } else {
      col = softly(c0, pc.x, 1.6);
      // the chrome glint: a hairline of light along each shape's top
      col += pc.y * 0.28;
      // sprayed edges: a little of the next colour misted over
      col = mix(col, world(p, 2.0), max(pc.y, pc.z) * 0.35);
    }
    vec4 pp = plant(p, 0.0);
    float sh = plant(p + vec2(-3.0, -4.0), 2.5).a;
    col *= 1.0 - sh * 0.25 * (1.0 - pp.a);
    if (pp.a > 0.02) {
      float inner = clamp(plant(p, 2.0).a * 1.4 - 0.3, 0.0, 1.0);
      vec3 c = plantColour(pp);
      vec3 pcol = mix(sat(c, 1.4) * 0.6, c * 1.12, inner);
      float rim = 1.0 - plant(p + vec2(-1.4, -1.4), 0.0).a;
      pcol += rim * 0.35;
      col = mix(col, pcol, pp.a);
    }
    // the spray's speckle
    col += (hash21(floor(p * uPx * 0.5) + 7.0) - 0.5) * 0.05;
  } else if (uMode == 3) {
    // ---- glass ----
    float k = speedAt(p);
    float lod = clamp((1.0 - k) * 4.5, 0.0, 4.5);
    vec3 pc = inPiece(p);
    col = world(p, lod);
    col = softly(col, pc.x, 0.7);
    // frost, and a thin line of light along each pane's top
    col += (vnoise(p * 0.9) - 0.5) * 0.04 * smoothstep(0.0, 1.0, lod);
    col += pc.y * 0.16;
    col = mix(col, vec3(0.92, 0.95, 1.0), 0.06 * clamp(lod / 4.5, 0.0, 1.0));
    vec4 pp = plant(p, 0.0);
    float sh = plant(p + vec2(-5.0, -6.0), 3.5).a;
    col *= 1.0 - sh * 0.2 * (1.0 - pp.a);
    if (pp.a > 0.02) {
      vec3 c = plantColour(pp);
      float inner = clamp(plant(p, 2.0).a * 1.3 - 0.2, 0.0, 1.0);
      vec3 pcol = mix(c * 0.8, mix(c, vec3(1.0), 0.18), inner);
      float spec = 1.0 - plant(p + vec2(-1.2, -1.2), 0.0).a;
      pcol += spec * 0.4;
      col = mix(col, pcol, pp.a);
    }
  } else {
    // ---- light ----
    vec3 bg = mix(vec3(0.10, 0.05, 0.16), vec3(0.015, 0.02, 0.06), uv.y * 0.6 + 0.2);
    vec3 ghost = world(p, 3.2);
    col = bg + sat(ghost, 0.6) * 0.10;
    vec4 core = plant(p, 0.0);
    vec4 h1 = plant(p, 2.2);
    vec4 h2 = plant(p, 4.2);
    vec4 h3 = plant(p, 6.0);
    vec3 light = sat(core.rgb, 1.5) * 1.7 + vec3(core.a) * 0.55;
    light += sat(h1.rgb, 1.6) * 1.0 + sat(h2.rgb, 1.6) * 0.8 + sat(h3.rgb, 1.6) * 0.7;
    col += light;
    col = 1.0 - exp(-col * 1.25);
    col += grain * 0.03;
  }
  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function program(gl, vs, fs) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('program: ' + gl.getProgramInfoLog(p));
  return p;
}

const canvasOf = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h)
  : Object.assign(document.createElement('canvas'), { width: w, height: h }));

/** The flat picture without its lines: the world on one sheet, the plant on another, and the layers. */
export class Sketch extends Renderer2D {
  constructor(canvas) {
    super(canvas);
    this.line = 'rgba(0,0,0,0)';
    this.mode = 0;
    // (behind frosted glass a thin stem blurs away to nothing: in aura it is drawn thick)
    this.modeOpts = { 1: { headScale: 1.8, stemScale: 3.0 }, iron: { stemScale: 1.0, headScale: 1.1, tip: 'thorn', forge: 'sigil' }, oil: { stemScale: 1.9, headScale: 1.3 } };
  }

  plantColour(ink, over) {
    // pixel gothic and iron read only which part each ink is: one pure channel for each
    if (this.mode === 'pixel') return PART_KEY[partOf(ink.rgb)];
    // (iron: the lines green, everything with an area to it red, to be drawn as its outline)
    if (this.mode === 'iron') return partOf(ink.rgb) === 'stem' ? 'rgb(0,255,0)' : 'rgb(255,0,0)';
    if (this.mode === 'pencil' || this.mode === 'oil') return partCode(ink.rgb);
    if (this.mode !== 1) return super.plantColour(ink, over);
    return css(auraColour(ink.rgb));
  }

  /** One board: the eye stays put and the camera's travel is done to the picture (see collage). */
  lens(cam) {
    const real = super.lens(cam);
    const ref = super.lens({ x: cam.x, y: -1e9, zoom: 1 });
    return {
      F: ref.F * real.zoom, zoom: real.zoom, dist: ref.dist, ex: real.ex, ey: ref.ey,
      lookY: real.lookY, tilt: real.tilt - (real.ey - ref.ey) * real.zoom,
    };
  }

  sheet(name) {
    if (!this[name] || this[name].width !== this.pw || this[name].height !== this.ph) this[name] = canvasOf(this.pw, this.ph);
    return this[name];
  }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    this.ensureWorld();
    const want = this.modeOpts[this.mode];   // (undefined, not null: buildFlatPlant defaults only undefined)
    if (this.plantOpts !== want) { this.plantOpts = want; this.invalidate(); }
    this.ensurePlant(plant, reveal);
    const v = this.view(cam, time);
    const s0 = v.s(0);
    // where the world's origin is on the screen: the board's texture is pinned there
    this.anchor = [v.X(0, s0), v.Y(0, s0)];
    const moving = this.moving.at(time * 0.001, plant, v);
    const ctx = this.ctx;
    this.drawSky(ctx, v);
    const items = this.world.items;
    let m = 0;
    for (const it of items) {
      while (m < moving.length && moving[m].z < it.z) moving[m++].draw(ctx, v);
      if (!it.sky) it.draw(ctx, v);
    }
    while (m < moving.length) moving[m++].draw(ctx, v);

    const lc = this.sheet('layerSheet').getContext('2d');
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.fillStyle = 'rgb(0,0,0)';
    lc.fillRect(0, 0, this.pw, this.ph);
    const world = this.world;
    const own = world.colour;
    let cur = 'rgb(0,0,0)';
    const enc = (z) => {
      const q = Math.round(Math.min(0.9999, Math.max(0, (s0 ? v.s(z) / s0 : 0) / 4)) * 65535);
      return `rgb(${q >> 8},${q & 255},0)`;
    };
    world.colour = () => cur;
    try {
      m = 0;
      for (const it of items) {
        while (m < moving.length && moving[m].z < it.z) { cur = enc(moving[m].z); moving[m++].draw(lc, v); }
        if (it.sky) continue;
        cur = enc(it.z);
        it.draw(lc, v);
      }
      while (m < moving.length) { cur = enc(moving[m].z); moving[m++].draw(lc, v); }
    } finally {
      world.colour = own;
    }

    const pc = this.sheet('plantSheet').getContext('2d');
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, this.pw, this.ph);
    if (this.mode === 1) {
      // Pressed against frosted glass a thing is broad and soft: a stem is a
      // column of colour, a head a blob. So the plant is spread before the
      // glass blurs it: drawn again round a ring, thicker than it is.
      const r = 9 * this.dpr;
      const n = 10;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        const dx = k === n ? 0 : Math.cos(a) * r, dy = k === n ? 0 : Math.sin(a) * r;
        this.drawPlant(pc, { ...v, ox: -dx, oy: -dy });
      }
    } else {
      this.drawPlant(pc, v);
      // iron is a sigil: the plant again, mirrored about its root
      if (this.mode === 'iron' && plant?.sections?.length) {
        const rootX = plant.sections[0].segments?.[0]?.points?.[0]?.x ?? 0;
        const s0m = v.s(0);
        const X0 = v.X(rootX, s0m);
        const { W, H, dpr, ex, ey, tilt } = v;
        const vm = {
          ...v,
          X: (x, s) => 2 * X0 - v.X(x, s),
          at(ctx, z) {
            const s = this.s(z);
            ctx.setTransform(-s * dpr, 0, 0, -s * dpr,
              (2 * X0 - (W / 2 - ex * s)) * dpr - this.ox, (H / 2 + ey * s - tilt) * dpr - this.oy);
            return s;
          },
        };
        this.drawPlant(pc, vm);
      }
    }
  }
}

export class RendererGradient {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (gradient)';
    this.renderScale = 1;
    this.mode = Math.max(0, MODES.indexOf(opts.mode));
    const hidden = document.createElement('canvas');
    hidden.className = 'stage';
    hidden.style.visibility = 'hidden';
    hidden.style.pointerEvents = 'none';
    hidden.setAttribute('aria-hidden', 'true');
    (canvas.parentNode || document.body).insertBefore(hidden, canvas);
    this.hidden = hidden;
    try { this.sketch = new Sketch(hidden); } catch (err) { hidden.remove(); throw err; }
    this.prog = program(gl, VS, FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    // mipmapped, so a blur of any size is one lookup
    const tex = (mip) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.texWorld = tex(true);
    this.texPlant = tex(true);
    this.texLayer = tex(false);
    this.resize();
  }

  setLook(look) {
    const i = MODES.indexOf(look?.id);
    if (i >= 0) this.mode = i;
  }

  resize() {
    const cw = this.canvas.clientWidth || 800;
    const ch = this.canvas.clientHeight || 600;
    // (fewer pixels than the display has, when the machine cannot keep up: see adapt)
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1) * (this.renderScale ?? 1);
    this.w = cw; this.h = ch; this.dpr = dpr;
    this.pw = Math.max(1, Math.round(cw * dpr));
    this.ph = Math.max(1, Math.round(ch * dpr));
    if (this.canvas.width !== this.pw || this.canvas.height !== this.ph) {
      this.canvas.width = this.pw;
      this.canvas.height = this.ph;
    }
    this.sketch.resize();
  }

  set fixedScale(v) { this.sketch.fixedScale = v; }
  get fixedScale() { return this.sketch.fixedScale; }
  invalidate() { this.stillKey = null; this.sketch.invalidate(); }
  camYToPlaceAt(...a) { return this.sketch.camYToPlaceAt(...a); }
  camYToCentre(...a) { return this.sketch.camYToCentre?.(...a); }
  camXToCentre(...a) { return this.sketch.camXToCentre?.(...a); }
  project(...a) { return this.sketch.project(...a); }
  setWorld(...a) { this.sketch.setWorld(...a); }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    const still = unchanged(this, plant, cam, reveal);
    adapt(this, time, !still);
    if (still) return;
    this.sketch.mode = this.mode;
    this.sketch.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const up = (unit, t, src, premul, mip) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    };
    up(0, this.texWorld, this.hidden, false, true);
    up(1, this.texPlant, this.sketch.plantSheet, true, true);
    up(2, this.texLayer, this.sketch.layerSheet, false, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uPlant'), 1);
    gl.uniform1i(U('uLayer'), 2);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    gl.uniform1i(U('uMode'), this.mode);
    // how far it has come: by height, and by how many answers
    const drift = (plant?.bounds ? Math.max(0, plant.bounds.maxY) / 2600 : 0) + (plant?.sections?.length || 0) * 0.05;
    this.drift = this.drift === undefined ? drift : this.drift + (drift - this.drift) * 0.04;
    gl.uniform1f(U('uDrift'), this.drift);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
  }
}
