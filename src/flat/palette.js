// A palette made from the player.
//
// The looks drawn over the flat sketch (pencil, oil, iron) do not keep the
// world's own colours: each lays the picture in a palette of five tones, dark
// to light, and gives the plant four colours of its own. That palette is the
// player's. The plant's base hue (random, one per plant) is where it starts,
// so no two games open in the same colours; then every answer moves it, as
// the six hidden values move:
//
//   - each value leans the palette towards a hue of its own: expansion to a
//     spring green, stability to earth, openness to sky, attachment to rose,
//     intensity to red, order to violet blue; a value at its middle leans
//     nowhere
//   - intensity is how saturated it is, and how far apart its darks and lights
//   - openness is how light and airy
//   - order is how close together its hues: an orderly player's palette is a
//     few neighbouring hues, a disorderly one's runs to the opposite side
//   - stability mutes it
//
// The palette is never shown as such and never changes on its own: only an
// answer moves it, and the look eases from the old one to the new.

import { VALUE_KEYS } from '../values.js';

const LEAN = {
  expansion: 95, stability: 32, openness: 205, attachment: 345, intensity: 8, order: 250,
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smoothstep01 = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** HSL (hue in degrees) to linear-free sRGB 0..1. */
export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

/** The player's values now: the newest section's, or the middle of everything before the first answer. */
export function valuesOf(plant) {
  const secs = plant?.sections || [];
  for (let i = secs.length - 1; i >= 0; i--) if (secs[i].values) return secs[i].values;
  return Object.fromEntries(VALUE_KEYS.map((k) => [k, 0.5]));
}

/**
 * The palette for these values, starting from `baseHue` (0..1, the plant's).
 * `look` shifts it for a look's own taste: { sat, light, contrast, hueShift }.
 * Returns { ramp: [5 x rgb], key: [hue 0..1, spread 0..1, saturation], stem, leaf, petal, eye }.
 */
export function paletteFor(values, baseHue = 0.1, look = {}) {
  const v = (k) => values?.[k] ?? 0.5;
  // the lean: a circular mean of each value's hue, weighted by how far it is from its middle
  let x = Math.cos(baseHue * Math.PI * 2) * 0.35;
  let y = Math.sin(baseHue * Math.PI * 2) * 0.35;
  for (const k of VALUE_KEYS) {
    const w = Math.max(0, v(k) - 0.5) * 2.4;
    const a = (LEAN[k] / 360) * Math.PI * 2;
    x += Math.cos(a) * w;
    y += Math.sin(a) * w;
  }
  const hue = (Math.atan2(y, x) / (Math.PI * 2)) * 360 + (look.hueShift || 0);
  const intensity = v('intensity'), openness = v('openness'), order = v('order'), stability = v('stability');
  const sat = clamp01(mix(0.22, 0.72, intensity) * mix(1.15, 0.7, stability) * (look.sat ?? 1));
  const light = clamp01(mix(0.42, 0.62, openness) + (look.light || 0));
  const contrast = mix(0.55, 0.95, intensity) * (look.contrast ?? 1);
  // how far the hues spread: a few neighbours for order, the other side of the wheel for its want
  const spread = mix(150, 28, order);

  // the ramp: dark in a hue to one side, light in a hue to the other, the middle in the hue itself
  const ramp = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const h = hue + (t - 0.5) * spread * 0.6 + (t < 0.5 ? -18 : 0);
    const l = clamp01(light + (t - 0.5) * contrast);
    const s = sat * (1 - Math.abs(t - 0.5) * 0.6);
    ramp.push(hsl(h, s, l));
  }
  return {
    ramp,
    // (and its key, for a look that turns the world's own hues round to it)
    key: [((hue % 360) + 360) % 360 / 360, spread / 360, sat],
    stem: hsl(hue - spread * 0.5, clamp01(sat * 0.9), clamp01(light - contrast * 0.32)),
    leaf: hsl(hue - spread * 0.35 + 20, clamp01(sat * 1.05), clamp01(light - contrast * 0.12)),
    petal: hsl(hue + spread * 0.5, clamp01(sat * 1.35 + 0.1), clamp01(light + 0.02)),
    eye: hsl(hue + spread * 0.5 + 40, clamp01(sat * 1.2 + 0.15), clamp01(light + 0.15)),
  };
}

/**
 * A ramp from a look's own hand-picked palettes instead of a made one: the
 * two whose hue (degrees) is nearest the player's lean, blended by how near.
 * A made palette can land on any colours at all; a chosen one is always one
 * somebody looked at. Each entry is { hue, ramp: [5 x '#rrggbb'] }.
 */
export function curatedRamp(list, hue01) {
  const h = hue01 * 360;
  const dist = (a) => Math.abs(((a - h) % 360 + 540) % 360 - 180);
  const byNear = [...list].sort((a, b) => dist(a.hue) - dist(b.hue));
  const [a, b] = byNear;
  const da = dist(a.hue), db = dist(b.hue);
  const t = da + db > 0 ? da / (da + db) : 0;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  // (blended only when the lean falls nearly between two: two grounds mixed
  // half and half is a mud neither of them is)
  const k = smoothstep01((t - 0.4) / 0.2) * 0.5;
  return a.ramp.map((c, i) => rgb(c).map((q, j) => q + (rgb(b.ramp[i])[j] - q) * k));
}

/** Ease a palette towards another, a fraction `k` of the way: the look's palette is never cut. */
export function easePalette(from, to, k) {
  if (!from) return to;
  const e = (a, b) => a.map((q, i) => q + (b[i] - q) * k);
  return {
    ramp: from.ramp.map((c, i) => e(c, to.ramp[i])),
    // (the hue the short way round)
    key: [from.key[0] + ((((to.key[0] - from.key[0]) % 1) + 1.5) % 1 - 0.5) * k, ...e(from.key.slice(1), to.key.slice(1))],
    stem: e(from.stem, to.stem), leaf: e(from.leaf, to.leaf), petal: e(from.petal, to.petal), eye: e(from.eye, to.eye),
  };
}

/**
 * The palette on the GPU, for a look's fragment shader to take in: the
 * uniforms SketchPass sets (uRamp, uKey, uStem, uLeaf, uPetal, uEye) and
 *   ramp(t)          the five tones, by lightness 0..1
 *   inPalette(w, t)  a world colour w, at lightness t, in the palette
 *   partColour(code) the plant's colour for a part coded by the sketch
 *                    (gradient.js PART_CODE)
 */
export const PALETTE_GLSL = `
uniform vec3 uRamp[5];
uniform vec3 uKey;          // the palette's hue, how far its hues spread, its saturation
uniform vec3 uStem, uLeaf, uPetal, uEye;

/** The five tones of the palette, by lightness 0..1. */
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 4.0;
  float i = floor(min(t, 3.999));
  float f = t - i;
  vec3 a = uRamp[0], b = uRamp[1];
  if (i == 1.0) { a = uRamp[1]; b = uRamp[2]; }
  else if (i == 2.0) { a = uRamp[2]; b = uRamp[3]; }
  else if (i == 3.0) { a = uRamp[3]; b = uRamp[4]; }
  return mix(a, b, smoothstep(0.0, 1.0, f));
}

vec3 rgb2hsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) * 0.5, d = mx - mn;
  if (d < 1e-4) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
  float h = mx == c.r ? (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}
vec3 hsl2rgb(vec3 h) {
  vec3 k = clamp(abs(mod(h.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return h.z + h.y * (k - 0.5) * (1.0 - abs(2.0 * h.z - 1.0));
}

/**
 * The world's colour in the player's palette: its lightness onto the ramp,
 * and its hue turned round to the palette's and squeezed into its spread, so
 * the sky and the grass are still two colours, but two of the player's.
 */
vec3 inPalette(vec3 w, float t) {
  vec3 hw = rgb2hsl(w);
  float rel = fract(hw.x - 0.33 + 0.5) - 0.5;          // the world's hue, from its grass
  float h = uKey.x + rel * (uKey.y * 2.2 + 0.08);
  vec3 r = ramp(t);
  vec3 turned = hsl2rgb(vec3(fract(h), clamp(uKey.z * (0.4 + hw.y), 0.0, 0.85), rgb2hsl(r).z));
  return mix(r, turned, 0.55 * smoothstep(0.05, 0.3, hw.y));
}

/** The plant's colour for a coded part: stem, leaf, petal or eye, each section's a little its own. */
vec3 partColour(vec3 code) {
  vec3 c = code.r < 0.25 ? uStem : code.r < 0.5 ? uLeaf : code.r < 0.75 ? uPetal : uEye;
  return c * (0.86 + 0.28 * code.b);
}
`;
