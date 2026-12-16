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
//   crochet  a basket of real cotton: every colour is a shade of Scheepjes
//            Catona, sampled from its shade card (2026), the yarn most
//            crochet pictures are worked in. Three baskets: boho (sage, teal,
//            rust, sand; the default), dusk (plum, indigo, goldenrod) and
//            tide (eucalyptus, lagoon, coral); ?yarn= picks one
//   clay     candy plasticine: a lilac meadow, mint trees, a peach sky
//   collage  cut paper, three ways (?paper=): news (newsprint, blue-grey,
//            ultramarine, black, one red; the default), noir (black paper,
//            whites and greys, gold and red) and kraft (a brown paper bag,
//            white, black, one green). None of them the yarns' warm earth.
//
// (Coloured pencil keeps its own palette in pencil.js: two pencils, blue and
// red.) The swap is done on a colour, not on a pixel: once for an ink, a
// stem, a head, when it is made.

import { oklab } from '../gl/toon.js';

/** The families every place's inks, and the plant's, fall into. */
export const ANCHORS = {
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
  // Scheepjes Catona, by shade number and name
  'crochet-boho': {
    green: '#7e9e67', // 212 Sage Green
    darkGreen: '#3b6760', // 391 Deep Ocean
    lime: '#8d8347', // 395 Willow
    teal: '#096256', // 094 Vintage Teal
    sky: '#f0d4b9', // 255 Shell
    blue: '#5f8793', // 092 Steel Blue
    deepBlue: '#26435b', // 164 Light Navy
    navy: '#2f4c4a', // 244 Spruce
    lilac: '#c9b1a4', // 257 Antique Mauve
    violet: '#9a4a4c', // 396 Rose Wine
    plum: '#68464b', // 526 Ashes
    pink: '#e6a99e', // 408 Old Rose
    blush: '#dbaaa8', // 083 Ballet Pink
    coral: '#cc5528', // 080 Marigold
    red: '#be3b22', // 081 Clay Red
    rust: '#ab3921', // 388 Rust
    orange: '#cc7511', // 119 Golden Hour
    yellow: '#e49611', // 249 Saffron
    sand: '#d8c293', // 078 Chai Latte
    darkSand: '#cb9550', // 179 Topaz
    brown: '#9a6c50', // 503 Hazelnut
    cream: '#e3dabd', // 505 Linen
    olive: '#5c6645', // 097 Cactus
    bark: '#604c3f', // 507 Chocolate
  },
  // berry and ink: plum ground, a lilac-grey sky, goldenrod for a sun
  'crochet-dusk': {
    green: '#9a6880', // 240 Amethyst
    darkGreen: '#52366d', // 521 Deep Violet
    lime: '#a87715', // 118 Golden Wheat
    teal: '#19677c', // 400 Petrol Blue
    sky: '#c5c6d3', // 399 Lilac Mist
    blue: '#5374a1', // 261 Capri Blue
    deepBlue: '#1f2f57', // 527 Midnight
    navy: '#2f263c', // 085 Fig
    lilac: '#d6b1cf', // 226 Light Orchid
    violet: '#7c284b', // 128 Tyrian Purple
    plum: '#562b3d', // 394 Shadow Purple
    pink: '#c77692', // 398 Colonial Rose
    blush: '#e4cbe0', // 084 Soft Bloom
    coral: '#c84250', // 258 Rosewood
    red: '#871931', // 517 Ruby
    rust: '#a9503c', // 504 Brick red
    orange: '#c2681c', // 383 Ginger Gold
    yellow: '#edcb39', // 077 Goldenrod
    sand: '#c7bea4', // 248 Champagne
    darkSand: '#aa886d', // 506 Caramel
    brown: '#71442f', // 109 Cocoa Pod
    cream: '#efe8d0', // 130 Old Lace
    olive: '#575043', // 387 Dark Olive
    bark: '#3a2f29', // 111 Cacoa Bean
  },
  // the seaside: eucalyptus and lagoon, a pale blue sky, coral and primrose
  'crochet-tide': {
    green: '#59775c', // 102 Eucalyptus
    darkGreen: '#293e31', // 525 Fir
    lime: '#acc7aa', // 402 Silver Green
    teal: '#0ea29d', // 091 Bright Teal
    sky: '#b7dae1', // 173 Bluebell
    blue: '#33737e', // 089 Lagoon
    deepBlue: '#19677c', // 400 Petrol Blue
    navy: '#15202e', // 124 Ultramarine
    lilac: '#c5c6d3', // 399 Lilac Mist
    violet: '#5374a1', // 261 Capri Blue
    plum: '#383c3b', // 075 Storm Cloud
    pink: '#f3a193', // 264 Light Coral
    blush: '#f4d3bc', // 263 Petal Peach
    coral: '#f0885d', // 410 Rich Coral
    red: '#e65752', // 252 Watermelon
    rust: '#a9503c', // 504 Brick red
    orange: '#f59233', // 411 Sweet Orange
    yellow: '#f6de72', // 522 Primrose
    sand: '#e7ce97', // 404 English Tea
    darkSand: '#d89971', // 502 Camel
    brown: '#87735c', // 254 Moon Rock
    cream: '#e9e7e1', // 106 Snow White
    olive: '#626663', // 242 Metal Grey
    bark: '#464c51', // 393 Charcoal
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
  // Collage: three papers to choose from (?paper=), none of them the yarns'
  // warm earth or orange sky, nor the print's greens and blues.
  // news: newsprint and blue-grey card, ultramarine, black, one red
  'collage-news': {
    green: '#9eadb3', darkGreen: '#2a3fa0', lime: '#c9d0cf', teal: '#24508f',
    sky: '#ddd8cb', blue: '#2a3fa0', deepBlue: '#bcc3cc', navy: '#1b1d24',
    lilac: '#aab0c2', violet: '#4a5180', plum: '#1b1d24',
    pink: '#d32f36', blush: '#cdc7d2', coral: '#d7d2c4',
    red: '#c8281c', rust: '#8f2a1a', orange: '#c8281c', yellow: '#2a3fa0',
    sand: '#e2ddcf', darkSand: '#b7b1a2', brown: '#1e1d1c', cream: '#efece3',
    olive: '#3a3d45', bark: '#1e1d1c',
  },
  // noir: black paper, the world cut from whites and greys, flowers gold and red
  'collage-noir': {
    green: '#56534d', darkGreen: '#dcd7ca', lime: '#a29d91', teal: '#7d8b8f',
    sky: '#1c1c1e', blue: '#8e9aa6', deepBlue: '#232527', navy: '#0e0e10',
    lilac: '#bab4a7', violet: '#76726a', plum: '#0e0e10',
    pink: '#d6a838', blush: '#c9a24a', coral: '#262424',
    red: '#cf3a2a', rust: '#9c2f22', orange: '#d6a838', yellow: '#e6c463',
    sand: '#6b665c', darkSand: '#4a4640', brown: '#8a8478', cream: '#efe9dc',
    olive: '#77736a', bark: '#a39d90',
  },
  // kraft: a brown paper bag and white paper, black, and one green
  'collage-kraft': {
    green: '#b98a57', darkGreen: '#7e5631', lime: '#d6b386', teal: '#2f8a57',
    sky: '#f1eee7', blue: '#1f1d1b', deepBlue: '#dcd6ca', navy: '#1f1d1b',
    lilac: '#cfc8bb', violet: '#6e665a', plum: '#1f1d1b',
    pink: '#2f8a57', blush: '#ece2d8', coral: '#ebe5da',
    red: '#2f8a57', rust: '#21663f', orange: '#2f8a57', yellow: '#1f1d1b',
    sand: '#c9a06c', darkSand: '#a8794a', brown: '#1f1d1b', cream: '#f1eee7',
    olive: '#5a4630', bark: '#1f1d1b',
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
export function recolourer(look, { exact = false } = {}) {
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
    // (exact: one of the look's colours and nothing between, as a yarn is a yarn)
    out = fromOklab([exact ? t[0] : clamp01(t[0] + (q[0] - pick[1][0]) * 0.6), t[1], t[2]]);
    memo.set(key, out);
    return out;
  };
}

/** The same swap for a colour in sRGB 0..1 (as the clay set and the yarn are made in). */
/** A family's own colour, linear: an ink that a look will put in that family's colour. */
export const anchorLinear = (name) => hexSrgb(ANCHORS[name]).map(srgbToLin);

export function srgbRecolourer(look, opts) {
  const f = recolourer(look, opts);
  if (!f) return null;
  return (rgb) => f(rgb.map(srgbToLin)).map(linToSrgb);
}
