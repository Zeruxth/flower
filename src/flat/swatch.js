// A look's own colours.
//
// The looks made of a material (crochet, clay, collage) used to be built in
// the place's print inks, so they wore the same greens and blues as
// Illustrated and read as the same picture in another texture. Each now has
// a colour story of its own, and the place's inks are swapped into it: every
// ink a place is printed in is one of a couple of dozen families (the
// anchors below), and a look says what each family becomes. A forest stays a
// forest, with its trees darker than its ground and its sky apart from both,
// but in the look's colours.
//
//   crochet  a 1970s yarn basket: avocado, harvest gold, rust, chocolate,
//            oatmeal, and a petrol teal for water
//   clay     candy plasticine: a lilac meadow, mint trees, a peach sky
//   collage  cut paper, constructivist: newsprint, kraft, black, signal red,
//            ultramarine, ochre
//
// (Coloured pencil keeps its own palette in pencil.js: two pencils, blue and
// red.) The swap is done on a colour, not on a pixel: once for an ink, a
// stem, a head, when it is made.

import { oklab } from '../gl/toon.js';

/** The families every place's inks, and the plant's, fall into. */
const ANCHORS = {
  green: '#35b24f', darkGreen: '#1f8a3e', lime: '#9fd65a', teal: '#2fb3a8',
  sky: '#6cb0f2', blue: '#3b5fe6', deepBlue: '#2446b8', navy: '#1d2356',
  lilac: '#b9a3f0', violet: '#6a52b8', plum: '#2b1d3a',
  pink: '#ff6fa6', blush: '#f59aa6', coral: '#ff8c69',
  red: '#f0452b', rust: '#c9452e', orange: '#ff8a3d', yellow: '#ffd93b',
  sand: '#f7d98c', darkSand: '#e8b85c', brown: '#7a4a32', cream: '#f4ead2',
  // the plant's stems come in muted greens and browns of their own
  olive: '#5e7a3a', bark: '#4a3a2a',
};

export const SWATCHES = {
  crochet: {
    green: '#7d8a2e', darkGreen: '#4b5320', lime: '#b8ae3a', teal: '#2f6f73',
    sky: '#e8c46a', blue: '#2f6f73', deepBlue: '#27525e', navy: '#3a2418',
    lilac: '#c48a7e', violet: '#7a3e3a', plum: '#3a2418',
    pink: '#cf6f5e', blush: '#e8b08f', coral: '#d0632a',
    red: '#a8361a', rust: '#8a2f14', orange: '#d9741e', yellow: '#e09a12',
    sand: '#e6d3a3', darkSand: '#c99a5b', brown: '#5c3a22', cream: '#f0e2c0',
    olive: '#6b6a24', bark: '#4a2e1c',
  },
  clay: {
    green: '#c3a9ec', darkGreen: '#5fbfa5', lime: '#a6e3c4', teal: '#5fc7c0',
    sky: '#f7c6b5', blue: '#5ab8c9', deepBlue: '#4a8fc9', navy: '#2e2a5a',
    lilac: '#f5dc84', violet: '#f08a7a', plum: '#4a2f5e',
    pink: '#ff7fae', blush: '#ffc2c8', coral: '#ffa06a',
    red: '#e8505b', rust: '#c4605a', orange: '#ff9a5a', yellow: '#ffe27a',
    sand: '#ffd9b0', darkSand: '#f5b48a', brown: '#9a6a5a', cream: '#fff3e3',
    olive: '#4fae95', bark: '#8a5a50',
  },
  collage: {
    green: '#c2925a', darkGreen: '#2a3fa0', lime: '#d9a427', teal: '#2a3fa0',
    sky: '#e3d9c3', blue: '#2a3fa0', deepBlue: '#d6c9aa', navy: '#1e1c1a',
    lilac: '#a8a49a', violet: '#59564f', plum: '#1e1c1a',
    pink: '#e0605a', blush: '#e7b8a0', coral: '#d8452a',
    red: '#c8281c', rust: '#8f2a1a', orange: '#d9631e', yellow: '#e0b030',
    sand: '#dccfae', darkSand: '#bf8f55', brown: '#23211f', cream: '#efe8d6',
    olive: '#3a3732', bark: '#2a2724',
  },
};

// ------------------------------------------------------------ colour ------

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const hexSrgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ].map(clamp01);
}

const ANCHOR_LAB = Object.entries(ANCHORS).map(([k, h]) => [k, oklab(hexSrgb(h).map(srgbToLin))]);

/**
 * A look's swap, as a function of a linear colour: the nearest family, put
 * into the look's colour for it, a little lighter or darker as the colour was
 * than its family (so two greens a shade apart are two avocados a shade apart).
 */
export function recolourer(look) {
  const table = SWATCHES[look];
  if (!table) return null;
  const to = Object.fromEntries(Object.entries(table).map(([k, h]) => [k, oklab(hexSrgb(h).map(srgbToLin))]));
  const memo = new Map();
  return (rgb) => {
    const key = rgb.map((q) => Math.round(q * 1000)).join(',');
    let out = memo.get(key);
    if (out) return out;
    const q = oklab(rgb);
    let best = Infinity, pick = ANCHOR_LAB[0];
    for (const an of ANCHOR_LAB) {
      const p = an[1];
      const e = ((q[0] - p[0]) * 0.6) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
      if (e < best) { best = e; pick = an; }
    }
    const t = to[pick[0]];
    out = fromOklab([clamp01(t[0] + (q[0] - pick[1][0]) * 0.6), t[1], t[2]]);
    memo.set(key, out);
    return out;
  };
}

/** The same swap for a colour in sRGB 0..1 (as the clay set and the yarn are made in). */
export function srgbRecolourer(look) {
  const f = recolourer(look);
  if (!f) return null;
  return (rgb) => f(rgb.map(srgbToLin)).map(linToSrgb);
}
