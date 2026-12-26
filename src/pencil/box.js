// The box of pencils: which one each thing is drawn in.
//
// A drawing in coloured pencil is made with a dozen pencils, not with every
// colour there is, and that is most of why it looks like one. The places'
// inks are a print's (loud, flat, chosen to sit under a black line); here each
// is swapped for the pencil somebody would pick up for it: grass in a leaf
// green and an olive instead of a poster green, bark in a red brown, a sky in
// one good blue. Every pencil has two neighbours in the box, a lighter and a
// darker, and the drawing is made of the three over each other: nothing is
// shaded with grey or black.

import { linear } from '../gl/toon.js';

/** A place's ink to the pencil it is drawn in. */
const PENCIL_FOR = {
  // field
  '#6cb0f2': '#5ba6ee', '#f59aa6': '#f58a9c', '#1d2356': '#2b3a8c', '#35b24f': '#86a832', '#1f8a3e': '#4f7a2c',
  '#9fd65a': '#b9cc3a', '#f4ead2': '#f6ecd4', '#b9a3f0': '#a593e4', '#7a4a32': '#8c4425', '#ff6fa6': '#f4639b',
  '#ffd93b': '#ffdf1f', '#ff8a3d': '#f98a26', '#3b5fe6': '#3463d6', '#fbf7ee': '#faf6ea', '#f0452b': '#ec3626',
  // beach
  '#ff8c69': '#fb9264', '#ff6f91': '#f56f8e', '#231d57': '#33307f', '#f7d98c': '#f3c35c', '#2f5fe6': '#2f69d4',
  '#e8b85c': '#e09a38', '#5aa4f5': '#58b2e6', '#7d63c9': '#7f63c4', '#8a5a3a': '#94512b',
  // ocean
  '#2446b8': '#2f5fc8', '#2a3a9e': '#33479f', '#141a4a': '#26307a', '#f3dfa6': '#f0c878', '#3a6ee8': '#3b7bdc',
  '#6fb3f7': '#6cbbe8', '#fbf2dd': '#f8efd9',
  // cave
  '#1a1226': '#4a3f86', '#140e1e': '#35306b', '#3b2b52': '#40459c', '#ffd36e': '#ffc83e', '#2b1d3a': '#5a2f78',
  '#6a52b8': '#7a52b8', '#9a84e0': '#c3a8ee', '#2fb3a8': '#2ea69a',
  // forest
  '#2a3a8a': '#3f62c2', '#6b3f9e': '#7a53b4', '#141a44': '#28327c', '#5a2e22': '#74351f', '#ff5f9e': '#f2578f',
  '#f7e04a': '#fbdc2c', '#2f5ee8': '#3566d6', '#efe6d8': '#efe3cf', '#1f2a66': '#2c3a88',
  // dunes
  '#ff9fb8': '#fb9db2', '#ff7a6b': '#f7786a', '#2a1d57': '#38307e', '#ffd35a': '#fbc53c', '#f2a73e': '#f09a30',
  '#f0603a': '#ea5a34', '#c9452e': '#c4452b',
  // the sun, and the foam and stars
  '#ffd24a': '#ffd51c',
};
const keyOf = (rgb) => rgb.map((q) => Math.round(q * 2000)).join();
const TABLE = new Map(Object.entries(PENCIL_FOR).map(([a, b]) => [keyOf(linear(a)), linear(b)]));

/** The pencil for a place's ink (linear in, linear out); a colour with no pencil of its own is kept. */
export const pencilFor = (rgb) => TABLE.get(keyOf(rgb)) || rgb;

export { linear };

/**
 * The pencil it is drawn in at night (linear in and out). A drawing of a night
 * is not a grey one: it is made with the deep pencils of the box, everything
 * turned part of the way to blue and nothing let go of its colour.
 */
export function nightPencil(c, n) {
  if (n <= 0) return c;
  const [r, g, b] = c.map((v) => Math.min(1, Math.max(0, v)) ** (1 / 2.2));
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let l = (mx + mn) / 2;
  let s = d < 1e-4 ? 0 : l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = d < 1e-4 ? 230 : (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  // (white paper, and what is nearly that, goes to a pale lavender blue)
  const pale = Math.min(1, Math.max(0, (0.32 - s * (1 - l) * 2.2) / 0.32)) * (l > 0.7 ? 1 : 0);
  const to = ((228 - h + 540) % 360) - 180;
  h = (h + to * n * (pale ? 1 : h > 62 && h < 260 ? 0.34 : 0.10) + 360) % 360;
  s = s + (pale ? 0.42 - s : Math.min(0.62, s) - s) * n * 0.8;
  l = l * (1 - n * (pale ? 0.22 : 0.36));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const ch = (t) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return [ch(h / 360 + 1 / 3), ch(h / 360), ch(h / 360 - 1 / 3)].map((v) => v ** 2.2);
}

/** '#rrggbb' to sRGB 0..1. */
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/**
 * Each pencil's neighbours, round the wheel: at this hue (degrees), the
 * lighter one and the darker one. A yellow goes down into orange, a green into
 * a bottle green and up into a yellow one, a pink into a crimson: the way the
 * box is laid out, not lighter and darker shades of one paint.
 */
export const NEIGHBOURS = [
  [0, '#ff8468', '#a5182f'],
  [18, '#ffab62', '#b03f1e'],
  [32, '#ffc85a', '#cf5f1f'],
  [48, '#fff06a', '#ea9a22'],
  [72, '#dfe04a', '#5f7424'],
  [100, '#c4d23c', '#37541f'],
  [140, '#93cf7e', '#1f5a3a'],
  [180, '#92dccb', '#17636a'],
  [208, '#9dd2fa', '#2f74cf'],
  [230, '#86aef4', '#22399c'],
  [255, '#c3b3f4', '#4b3aa0'],
  [285, '#dda9ee', '#63308f'],
  [330, '#ffb0cd', '#bd2766'],
];

/** The table above as GLSL: `lighter(c)` and `darker(c)`, for a pencil c. */
export const NEIGHBOURS_GLSL = (() => {
  const v = (h) => `vec3(${hex(h).map((q) => q.toFixed(4)).join(',')})`;
  const n = NEIGHBOURS.length;
  return `
const float N_HUE[${n + 1}] = float[${n + 1}](${[...NEIGHBOURS.map((r) => r[0]), 360].map((q) => q.toFixed(1)).join(',')});
const vec3 N_LIGHT[${n + 1}] = vec3[${n + 1}](${[...NEIGHBOURS, NEIGHBOURS[0]].map((r) => v(r[1])).join(',')});
const vec3 N_DARK[${n + 1}] = vec3[${n + 1}](${[...NEIGHBOURS, NEIGHBOURS[0]].map((r) => v(r[2])).join(',')});
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
/** hue in degrees, saturation, lightness */
vec3 hsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) * 0.5, d = mx - mn;
  if (d < 1e-4) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
  float h = mx == c.r ? (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return vec3(h * 60.0, s, l);
}
void neighbours(vec3 c, out vec3 light, out vec3 dark) {
  vec3 q = hsl(c);
  light = N_LIGHT[${n}]; dark = N_DARK[${n}];
  for (int i = 0; i < ${n}; i++) {
    if (q.x >= N_HUE[i] && q.x < N_HUE[i + 1]) {
      float f = (q.x - N_HUE[i]) / (N_HUE[i + 1] - N_HUE[i]);
      light = mix(N_LIGHT[i], N_LIGHT[i + 1], f);
      dark = mix(N_DARK[i], N_DARK[i + 1], f);
    }
  }
  float l = luma(c);
  // (always lighter and darker than the pencil itself, which may be a dark one already)
  dark *= min(1.0, l * 0.74 / max(luma(dark), 1e-3));
  if (luma(light) < l) light = mix(c, vec3(1.0), 0.35);
  // (a dark pencil's lighter neighbour is not the box's lightest)
  light = mix(c, light, smoothstep(0.12, 0.5, l));
  // (a pale, near-white one has no hue to speak of: it goes down into a lavender grey)
  float pale = max(smoothstep(0.80, 0.90, l), (1.0 - smoothstep(0.36, 0.46, q.y)) * smoothstep(0.52, 0.60, l));
  dark = mix(dark, vec3(0.70, 0.69, 0.82), pale);
}
`;
})();
