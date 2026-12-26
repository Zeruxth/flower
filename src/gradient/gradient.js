// Aura: the whole scene in gradients, a plant seen through frosted glass.
//
// Drawn from the flat picture (the illustrated look's, out of sight, without
// its lines), which says which thing is where in one flat colour a thing: no
// edges at all, the world dissolved into fields of colour, the plant a glowing
// stroke through them. Its colours are dyed by the answers, up its height
// (dyeStops): it can turn from one colour to another partway up, slowly or
// all at once. (There were five soft looks; grain, airbrush, glass and light
// are gone. The flat picture they were drawn from, Sketch, stays: aura,
// pixel gothic and the looks on SketchPass all draw on it.)
//
// Like the collage, the picture is one board: every layer moves together.

import { unchanged, adapt } from '../gl/still.js';
import { Renderer2D } from '../flat/renderer2d.js';
import { css } from '../flat/ink.js';

const toLin = (c) => c.map((q) => Math.pow(q, 2.2));
/** Milliseconds between frames at rest, when only the light is moving. */
const SHADE_MS = 33;
/** How frosted the glass is, 0 to 1. (globalThis.__auraSoft, to compare.) */
const AURA_SOFT = () => Math.min(1, Math.max(0, globalThis.__auraSoft ?? 1));
/** And how far into a dream past that: wider still, lighter, airier. (globalThis.__auraDream) */
const AURA_DREAM = () => Math.min(1.5, Math.max(0, globalThis.__auraDream ?? DREAM));
const DREAM = 0.7;

const VALUE_KEYS = ['expansion', 'stability', 'openness', 'attachment', 'intensity', 'order'];
// which way each value turns the dye (radians a unit): no one value is one colour
const DYE_TURN = { expansion: 1.1, stability: -1.6, openness: 2.2, attachment: 0.9, intensity: 2.6, order: -1.3 };

/**
 * The plant's dye, up its height. Each answer leaves the hue where its values
 * put it, so a run of small answers moves it slowly, and the change is drawn
 * wide, a long blend up the stem. An answer that moves a lot turns it further,
 * past a threshold by a quarter of the wheel at once, and the change is drawn
 * narrow: the plant is one colour below and another above.
 * Returns stops: [y where it starts, hue, width], bottom to top.
 */
export function dyeStops(plant) {
  const out = [];
  let hue = 0, y = -Infinity, prev = null, kick = 0;
  for (const sec of plant?.sections || []) {
    const v = sec.values;
    const p0 = sec.segments?.[0]?.points?.[0];
    if (!v || !p0) continue;
    let target = 0;
    for (const k of VALUE_KEYS) target += (v[k] ?? 0.5) * DYE_TURN[k];
    let shift = 0, signed = 0;
    if (prev) for (const k of VALUE_KEYS) {
      const d = (v[k] ?? 0.5) - (prev[k] ?? 0.5);
      shift += Math.abs(d);
      signed += d * DYE_TURN[k];
    }
    // (a big answer is a jump of its own, kept: the plant does not drift back)
    const sudden = Math.min(1, Math.max(0, (shift - 0.2) / 0.08));
    if (sudden > 0) kick += Math.sign(signed || 1) * sudden * Math.PI * 0.5;
    hue = target + kick;
    y = Math.max(y, p0.y);
    const width = 700 + (40 - 700) * Math.min(1, Math.max(0, (shift - 0.08) / 0.18));
    out.push([y, hue, width]);
    prev = v;
  }
  // the first answer's colour is where it starts: the turns are from there
  const base = out.length ? out[0][1] : 0;
  // and from a turn, a place on the palette: stems and flowers each turned to
  // that place's pair (unwrapped, so one stop to the next goes the short way)
  let pc = 0, pw = 0;
  return out.map((d, i) => {
    const [cool, warm] = paletteTurn(d[1] - base);
    if (i > 0) { pc += wrapPi(cool - pc); pw += wrapPi(warm - pw); } else { pc = cool; pw = warm; }
    return [d[0], pc, pw, d[2]];
  });
}

/**
 * Where a dye can take the plant: pairs of a stem colour and a flower colour,
 * light and clear, in an order where each blends into the next through a
 * colour as clean as either. No olive, no khaki: the yellow-greens are not on
 * it, and a turn walks along it and back (sRGB).
 */
const PALETTE = [
  [[0.52, 0.90, 0.80], [1.00, 0.62, 0.58]],   // mint, coral
  [[0.50, 0.78, 0.97], [1.00, 0.74, 0.54]],   // sky, peach
  [[0.55, 0.66, 0.96], [1.00, 0.66, 0.58]],   // periwinkle, the coral it starts as
  [[0.76, 0.62, 0.98], [1.00, 0.62, 0.80]],   // lilac, pink
  [[0.94, 0.60, 0.88], [1.00, 0.78, 0.52]],   // orchid, apricot
  [[0.98, 0.62, 0.72], [1.00, 0.88, 0.62]],   // rose, butter
];
const PALETTE_START = 2;
/** The shader's hue: the angle in the colour's chroma plane (YIQ). */
const hueOf = (c) => Math.atan2(0.211 * c[0] - 0.523 * c[1] + 0.312 * c[2], 0.596 * c[0] - 0.274 * c[1] - 0.322 * c[2]);
const wrapPi = (a) => { const t = (a + Math.PI) % (2 * Math.PI); return (t < 0 ? t + 2 * Math.PI : t) - Math.PI; };
/** A turn (radians of the old wheel) as how far to turn the stems and the flowers. */
function paletteTurn(turn) {
  const n = PALETTE.length - 1;
  // a place and a half along the palette a radian, walking to its end and back
  let x = PALETTE_START + turn * 1.6;
  x = ((x % (2 * n)) + 2 * n) % (2 * n);
  if (x > n) x = 2 * n - x;
  const i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const mixc = (a, b) => a.map((q, k) => q + (b[k] - q) * f);
  const stem = mixc(PALETTE[i][0], PALETTE[i + 1][0]), head = mixc(PALETTE[i][1], PALETTE[i + 1][1]);
  const [s0, h0] = PALETTE[PALETTE_START];
  return [wrapPi(hueOf(stem) - hueOf(s0)), wrapPi(hueOf(head) - hueOf(h0))];
}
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
  // a little, pulled to peach and coral
  if (part === 'eye') return mix(PEACH, toLin([1.0, 0.5, 0.36]), 0.5);
  // (its own hue mostly kept, so one plant's flowers are not another's)
  return mix(c.map((q) => Math.min(1, q * 1.3)), PEACH, 0.3);
}

/** The plant drawn for pixel gothic: stems and leaves green, petals red, eyes both. */
const PART_KEY = { leaf: 'rgb(0,255,0)', stem: 'rgb(0,255,0)', petal: 'rgb(255,0,0)', eye: 'rgb(255,255,0)' };
/**
 * The plant drawn for the looks that colour it from the player's palette
 * (oil): which part in red (a quarter for each: stem, leaf, petal,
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

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform vec2 uRes;
uniform float uPx;
uniform float uTexPx;   // the sheets' own pixels to a CSS pixel (fewer than the screen's: see SHEET_DPR)
uniform float uDrift;   // how far the plant has come: the light's colours turn with it
uniform float uTime;    // seconds: the light moves on its own, slowly
uniform vec2 uAnchor;   // where the world's origin is on the screen, so grain and light ride with the picture
uniform float uScale;   // pixels to a world unit in the plant's plane
uniform float uSoft;    // how far behind the glass: 1 is the whole frosted blur
uniform float uDream;   // and past it: the blur wider, the colours lifted into the light
// The plant's dye, up its height: one stop an answer (world y where it
// starts, the hue it turns the plant to, how wide the change is drawn).
uniform vec4 uDye[32];   // (y, the stems' turn, the flowers' turn, width)
uniform int uDyes;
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
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));   // (the sheets go up unflipped, top row first)
}
vec3 world(vec2 p, float lod) { return textureLod(uWorld, uvAt(p), lod).rgb; }
vec4 plant(vec2 p, float lod) { return textureLod(uPlant, uvAt(p), lod); }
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
/** How far a colour is in the olive, khaki, yellow-green band (by its YIQ hue). */
float khaki(vec3 c) {
  float i = dot(c, vec3(0.596, -0.274, -0.322)), q = dot(c, vec3(0.211, -0.523, 0.312));
  float a = degrees(atan(q, i));
  float chroma = length(vec2(i, q));
  return smoothstep(-128.0, -108.0, a) * smoothstep(-28.0, -48.0, a) * smoothstep(0.02, 0.08, chroma);
}


vec3 plantColour(vec4 pc) { return pc.rgb / max(pc.a, 1e-3); }

/** The turn of the plant's colours at a height: what the answers have dyed it. */
vec2 dyeAt(float y, float soft) {
  if (uDyes == 0) return vec2(0.0);
  vec2 h = uDye[0].yz;
  for (int i = 1; i < 32; i++) {
    if (i >= uDyes) break;
    vec4 d = uDye[i];
    // (never sharper than the blur it is seen through: a sudden change is a
    // change within one breath of colour, not a line ruled across the glass)
    float wd = max(d.w, soft);
    h += (d.yz - uDye[i - 1].yz) * smoothstep(d.x - wd * 0.5, d.x + wd * 0.5, y);
  }
  return h;
}

/**
 * A round blur of the plant, about as wide as a mip level of that lod: a ring
 * of taps from a finer level, so a blob comes out round, not boxy.
 */
vec4 softPlant(vec2 p, float lod) {
  float r = exp2(lod) / uTexPx * 0.85;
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
  // (the picture's own place, not the screen's: grain and light move with it)
  vec2 q = p - uAnchor;
  float grain = hash21(floor(q * uPx) + 0.5) - 0.5;
  float t = uTime;
  vec3 col;

  // ---- aura: a plant behind frosted glass ----
  // Cream window light that is never one flat colour; the plant's colours
  // pressed against frosted glass, each shape a gradient of several colours
  // rather than one, richer at its heart and paler and shifted at its edge,
  // and all of it bleeding out past its shape into a soft coloured haze.
  vec3 cream = vec3(1.0, 0.972, 0.925);
  float n1 = vnoise(q * 0.0022 + vec2(5.0 + t * 0.020, t * 0.013));
  float n2 = vnoise(q * 0.0017 + vec2(11.0 - t * 0.015, t * 0.011));
  // The light's own colours turn as the plant climbs: the patches drift
  // through peach and lavender into mint and sky, coral and violet, so the
  // picture is never the same two colours for long.
  float dr = uDrift;
  vec3 bg = cream;
  bg = mix(bg, hueTurn(vec3(1.0, 0.86, 0.78), dr * 1.3), 0.60 * smoothstep(0.3, 0.8, n1));
  bg = mix(bg, hueTurn(vec3(0.86, 0.86, 1.0), dr * 1.3 + 0.6), 0.65 * smoothstep(0.35, 0.85, n2));
  float n3 = vnoise(q * 0.0013 + vec2(23.0, 23.0 - t * 0.012));
  bg = mix(bg, hueTurn(vec3(0.84, 0.96, 0.90), dr * 1.3 + 2.1), 0.45 * smoothstep(0.45, 0.9, n3));
  // and the world is there, behind the glass: its own colours as broad
  // soft fields, lightened, the hills and the ground still where they are
  // (less the colour of the whole place: a forest is green from edge to
  // edge, and the glass would be green with it, the plant lost in it)
  vec3 w = world(p, 5.2 + uDream * 1.6 + log2(uTexPx));
  vec3 whole = world(p, 12.0);
  w = clamp(w + (vec3(0.86) - whole) * 0.55, 0.0, 1.0);
  vec3 wf = mix(hueTurn(sat(w, 1.3), dr * 0.6), cream, 0.42);
  col = mix(bg, wf, 0.42 + 0.18 * uv.y);
  // (a green place behind cream glass comes out khaki: it goes to the light instead)
  col = mix(col, cream * (0.9 + 0.1 * luma(col)), khaki(col) * 0.8);

  // Pressed against frosted glass: every shape soft, its colour spread
  // past it. (uSoft at 0 is the glass wiped clear, the plant's edges kept.)
  float far = vnoise(q * 0.0045 + 3.0);
  // (in levels of the sheet, which has uTexPx pixels to a CSS pixel: the blur
  // is as wide on a retina screen as on any other, not half as wide)
  float lb = mix(1.4 + far * 0.6, 3.2 + far * 1.8, uSoft) + uDream * 1.3 + log2(uTexPx);
  vec4 a1 = softPlant(p, lb);
  vec4 a2 = softPlant(p, lb + 1.2);
  vec4 a3 = softPlant(p, lb + 2.4);
  float dr1 = min(uDream, 1.0);
  // a flower is kept a little clearer than the stem it is on, so it is still
  // a flower: its own colour taken mostly from the finer levels
  vec3 t2 = a2.rgb / max(a2.a, 1e-3);
  float head = smoothstep(-0.05, 0.35, t2.r - t2.b);
  vec4 stemD = a1 * mix(mix(0.80, 0.55, uSoft), 0.25, dr1) + a2 * mix(0.30, 0.45, uSoft) + a3 * mix(0.25 * uSoft, 0.55, dr1);
  vec4 headD = a1 * mix(0.80, 0.22, uSoft) + a2 * mix(0.35, 0.45, uSoft) + a3 * 0.52 * uSoft;
  vec4 diff = mix(stemD, headD, head);
  float cover = clamp(diff.a * mix(1.25, 1.45, uSoft) * (1.0 + 0.35 * uDream), 0.0, 1.0);
  vec3 tint = diff.rgb / max(diff.a, 1e-3);

  // where in its shape this is, top to bottom, from the coverage above and
  // below: near a top edge there is more of it below than above
  float lg = mix(lb + 2.2, lb + 0.4, uSoft);
  float rr = exp2(lg) / uTexPx * 1.1;
  float aU = softPlant(p - vec2(0.0, rr), lg).a;
  float aD = softPlant(p + vec2(0.0, rr), lg).a;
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
  // and the dye the answers have put into it, at this height: the plant can
  // go from one colour to another partway up, slowly or all at once
  float wy = (uAnchor.y - p.y) / max(uScale, 1e-4);
  vec2 dye = dyeAt(wy, exp2(lb + 1.5) / uTexPx / max(uScale, 1e-4));
  // (all of a flower takes the flowers' turn, its cooler heart too: the
  // stems' turn on it made a green heart in an orange flower;
  // and where the stems' turn would come out khaki, the flowers' turn instead)
  vec3 bodyC = hueTurn(body, dye.x), bodyW = hueTurn(body, dye.y);
  body = mix(bodyC, bodyW, max(max(warm, head), khaki(bodyC)));
  body = mix(body, bodyW, khaki(body) * (1.0 - khaki(bodyW)));
  // Air: no colour is let go dark. Lifted towards the light the way a pastel
  // is, its hue kept, so an olive or a brown comes out a soft sage or a peach.
  // Only the dark ones: a light colour keeps all of its colour.
  float dark = smoothstep(0.78, 0.40, luma(body)) * uDream;
  body = mix(body, sat(vec3(1.0) - (vec3(1.0) - body) * 0.45, 1.15), dark);

  // the glow: a soft haze just past each shape, in a colour of its own,
  // breathing slowly (a glow, not a second, bigger copy of the plant)
  vec4 halo = softPlant(p, lb + mix(3.0, 3.4, uSoft) - uDream * 0.6);
  vec3 hTint = halo.rgb / max(halo.a, 1e-3);
  float hw = smoothstep(-0.05, 0.35, hTint.r - hTint.b);
  vec2 hd = dyeAt(wy, exp2(lb + 4.0) / uTexPx / max(uScale, 1e-4));
  vec3 haze = mix(hueTurn(vec3(0.80, 0.74, 1.0), hd.x), hueTurn(vec3(1.0, 0.76, 0.80), hd.y), hw);
  haze = mix(haze, vec3(1.0) - (vec3(1.0) - haze) * 0.6, smoothstep(0.8, 0.45, luma(haze)) * uDream);
  float breath = 0.85 + 0.15 * sin(t * 0.9 + q.y * 0.004);
  col = mix(col, haze, clamp(halo.a * mix(1.6, 1.8, uSoft), 0.0, 1.0) * mix(0.38, 0.55, uSoft) * breath);

  // (and the plant is not quite solid: the light comes through it)
  col = mix(col, body, cover * mix(0.92, 0.86, uDream));
  col = mix(col, cream, 0.08 * (1.0 - uv.y));
  // (the grain is the one sharp thing, and is laid on at full size: see GRAIN_FS)
  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/**
 * The finished picture at the screen's own size: the soft one, drawn at half
 * size, filtered up, and the grain laid over it a pixel at a time.
 *
 * Everything in aura is behind frosted glass, eight pixels of blur and more,
 * so working it out for every pixel was four times the work for nothing the
 * eye could find — some hundred and twenty texture reads a pixel. The grain is
 * the only detail finer than that, and it is cheap.
 */
const GRAIN_FS = `#version 300 es
precision highp float;
uniform sampler2D uHalf;
uniform vec2 uRes;
uniform float uPx;
uniform vec2 uAnchor;
out vec4 outColour;
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec3 col = texture(uHalf, gl_FragCoord.xy / uRes).rgb;
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 q = floor((p - uAnchor) * uPx);
  float grain = (hash21(q + 0.5) - 0.5) + (hash21(q + 17.3) - 0.5);
  outColour = vec4(clamp(col + grain * 0.045, 0.0, 1.0), 1.0);
}`;

/**
 * How many of its own pixels the sheets aura reads are drawn with, to a CSS
 * pixel. Read through eight pixels of blur and more, a sheet at the screen's
 * full size was drawn eleven times a frame (the plant round a ring) and sent
 * to the graphics card whole, for detail the glass then took away.
 */
const SHEET_DPR = 0.5;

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
    // (behind the glass a thin stem blurs away to nothing: drawn thicker the softer the glass)
    // (and every stem one ink: its own colour could be read as a petal's)
    this.modeOpts = { 1: { headScale: 1.15 + 0.65 * AURA_SOFT(), stemScale: 1.6 + 1.4 * AURA_SOFT() + 0.6 * AURA_DREAM(), stemRgb: [0.34, 0.2, 0.1] }, iron: { stemScale: 1.0, headScale: 1.1, tip: 'thorn', forge: 'sigil' }, oil: { stemScale: 1.9, headScale: 1.3 } };
  }

  plantColour(ink, over) {
    // pixel gothic and iron read only which part each ink is: one pure channel for each
    if (this.mode === 'pixel') return PART_KEY[partOf(ink.rgb)];
    // (iron: the lines green, everything with an area to it red, to be drawn as its outline)
    if (this.mode === 'iron') return partOf(ink.rgb) === 'stem' ? 'rgb(0,255,0)' : 'rgb(255,0,0)';
    if (this.mode === 'oil') return partCode(ink.rgb);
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
    this.scale0 = s0;
    // (and for a look whose strokes stay on the things they draw, near and far:
    // the one point on the page no layer's motion moves, how near a depth is,
    // and what is moving)
    this.centre = [v.W / 2, v.H / 2 - v.tilt];
    this.s0 = s0;
    this.nearOf = (z) => Math.min(3.9996, Math.max(0, s0 ? v.s(z) / s0 : 0));
    const moving = this.moving.at(time * 0.001, plant, v);
    this.movingNow = moving;
    this.viewNow = v;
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
      // Pressed against frosted glass a thing is broad and soft. So the plant
      // is spread before the glass blurs it: drawn again round a ring.
      const r = (1.5 + 7.5 * AURA_SOFT() + 4 * AURA_DREAM()) * this.dpr;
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
    // Growth here is slow and has no corners: a section unfolds over four and
    // a half seconds, easing in and out, and the camera glides with it.
    this.growMs = 4500;
    this.growEase = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
    // (the Sketch's mode for aura: 1, a number from when there were five soft looks)
    this.mode = 1;
    const hidden = document.createElement('canvas');
    hidden.className = 'stage';
    hidden.style.visibility = 'hidden';
    hidden.style.pointerEvents = 'none';
    hidden.setAttribute('aria-hidden', 'true');
    (canvas.parentNode || document.body).insertBefore(hidden, canvas);
    this.hidden = hidden;
    try { this.sketch = new Sketch(hidden); } catch (err) { hidden.remove(); throw err; }
    this.sketch.opts = { ...this.sketch.opts, dpr: SHEET_DPR };
    this.sketch.resize();
    this.prog = program(gl, VS, FS);
    this.grainProg = program(gl, VS, GRAIN_FS);
    this.halfTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.halfTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.halfFbo = gl.createFramebuffer();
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
    this.resize();
  }

  setLook() {}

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
    const hw = Math.max(1, Math.ceil(this.pw / 2)), hh = Math.max(1, Math.ceil(this.ph / 2));
    if (hw !== this.hw || hh !== this.hh) {
      this.hw = hw; this.hh = hh;
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.halfTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.halfFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.halfTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
    // At rest the sheets are not drawn again, but the light still moves: the
    // shader alone runs, at about thirty frames a second.
    const now = performance.now();
    const shade = !still || this.shadedAt === undefined || now - this.shadedAt > SHADE_MS;
    adapt(this, time, shade);
    if (!shade) return;
    this.shadedAt = now;
    this.time = time;
    if (still && this.uploaded) { this.shade(); return; }
    this.sketch.mode = this.mode;
    this.sketch.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    // Unflipped: the shaders read the sheets top row first instead. Turning a
    // canvas over on its way to the graphics card is a slow path (in Firefox,
    // through the processor), and it was most of what a frame here cost.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const up = (unit, t, src, premul, mip) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    };
    up(0, this.texWorld, this.hidden, false, true);
    up(1, this.texPlant, this.sketch.plantSheet, true, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.uploaded = true;
    // how far it has come: by height, and by how many answers
    const drift = (plant?.bounds ? Math.max(0, plant.bounds.maxY) / 2600 : 0) + (plant?.sections?.length || 0) * 0.05;
    this.drift = this.drift === undefined ? drift : this.drift + (drift - this.drift) * 0.04;
    const n = plant?.sections?.length ?? 0;
    if (this.dyeFor !== plant || this.dyeN !== n) {
      this.dyeFor = plant; this.dyeN = n;
      this.dyeAll = dyeStops(plant).slice(-32);
    }
    // the colour a new answer brings comes in as the section grows, not
    // before it: the newest stop goes from the last one's colour to its own
    const stops = this.dyeAll || [];
    this.dyes = new Float32Array(128);
    stops.forEach((d, i) => this.dyes.set(d, i * 4));
    if (reveal && stops.length > 1 && plant.sections[plant.sections.length - 1]?.step === reveal.step) {
      const i = stops.length - 1, f = reveal.progress;
      this.dyes[i * 4 + 1] = stops[i - 1][1] + (stops[i][1] - stops[i - 1][1]) * f;
      this.dyes[i * 4 + 2] = stops[i - 1][2] + (stops[i][2] - stops[i - 1][2]) * f;
    }
    this.dyeCount = stops.length;
    this.shade();
  }

  /** The shader pass alone, over the sheets as last uploaded. */
  shade() {
    const gl = this.gl;
    // the soft picture, at half size
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.halfFbo);
    gl.viewport(0, 0, this.hw, this.hh);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texWorld);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texPlant);
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uPlant'), 1);
    gl.uniform2f(U('uRes'), this.hw, this.hh);
    gl.uniform1f(U('uPx'), this.dpr * this.hw / this.pw);
    gl.uniform1f(U('uTexPx'), this.sketch.dpr || 1);
    gl.uniform1f(U('uDrift'), this.drift ?? 0);
    gl.uniform1f(U('uTime'), (this.time ?? 0) * 0.001);
    const an = this.sketch.anchor || [0, 0];
    gl.uniform2f(U('uAnchor'), an[0], an[1]);
    gl.uniform1f(U('uScale'), this.sketch.scale0 || 1);
    gl.uniform1f(U('uSoft'), AURA_SOFT());
    gl.uniform1f(U('uDream'), AURA_DREAM());
    gl.uniform4fv(U('uDye'), this.dyes || new Float32Array(128));
    gl.uniform1i(U('uDyes'), this.dyeCount || 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // then up to the screen's size, with the grain
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.pw, this.ph);
    gl.useProgram(this.grainProg);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.halfTex);
    const G = (n) => gl.getUniformLocation(this.grainProg, n);
    gl.uniform1i(G('uHalf'), 2);
    gl.uniform2f(G('uRes'), this.pw, this.ph);
    gl.uniform1f(G('uPx'), this.dpr);
    gl.uniform2f(G('uAnchor'), an[0], an[1]);
    const ag = gl.getAttribLocation(this.grainProg, 'aPos');
    gl.vertexAttribPointer(ag, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(ag);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(ag);
    gl.disableVertexAttribArray(a);
  }
}
