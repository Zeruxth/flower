// Coloured pencil: a drawing made of strokes.
//
// What is taken from real pencil drawings, and how:
//
//   - The stroke is a thing, not a texture. Every one on the page has a start,
//     an end, a width and a hand's pressure of its own, and is laid as a piece
//     of geometry over the ones before it. Side by side and overlapping they
//     fill a shape nearly solid; you see them one at a time at its edges.
//   - A shape is filled by strokes that stop where it stops. Each stroke is
//     measured before it is drawn: from where it is begun it runs both ways
//     until the colour under it changes, and lifts there, a little short or
//     now and then a little over. So there are no outlines, and between one
//     shape and the next is a sliver of bare paper.
//   - The paper does the rest (paper.js): wax only on the tooth of the sheet,
//     more of it the harder the pencil bears, so the same pencil goes from a
//     scatter of specks to a solid, and a second one over it lets the first
//     show through its pits.
//   - Few pencils, each layered with its neighbours in the box (box.js). A
//     tree is a leaf green, a yellow one and a bottle green over each other in
//     clumps, not one green shaded.
//   - The plant is drawn part by part (drawn.js), the way each part grows, and
//     so are the grass and the flowers in it (field.js): a blade is a stroke.
//   - A good part of the sheet is left bare: pieces of sky, places in a field.
//   - A night is drawn with the deep pencils of the box, not greyed over.
//   - The drawing stops before the paper does, raggedly.
//
// How it runs. The flat picture of the world (gradient.js's Sketch) goes to
// the graphics card as two sheets: what colour each point is, and how near.
// `LAY` then works out the strokes there, one for each cell of a loose grid,
// and writes them to a buffer (transform feedback: nothing is drawn yet);
// `STROKE` draws them, and the plant's, which come from the processor in the
// same form.
//
// It is one sheet, and the camera moves over it. So when it moves, everything
// does, the paper with the drawing, and nothing slides over anything else:
//
//   - the world is seen from one place, whatever the camera does; near and far
//     go together, as they do on paper;
//   - strokes are laid out once for a piece of the sheet (a board) somewhat
//     bigger than the page, and only drawn after that. When the page gets to
//     the board's edge the next board is laid, and comes out the same strokes;
//   - the drawing begins some way inside the page, and as the page goes up the
//     sheet more is drawn above; what was drawn stays drawn;
//   - past a certain zoom strokes would be too small or too big for a pencil,
//     and are laid afresh: drawn in over the old ones, one at a time (turning).
//
// Where the plant grows over what is there, that is rubbed out first: an eraser
// goes to and fro (rubs in drawn.js, `rub` here) and does not get everything. The
// less sure the answer (firm.js), the less it gets, and what was there shows through.

import { SketchPass } from '../gl/sketchpass.js';
import { unchanged, adapt } from '../gl/still.js';
import { css, overprint } from '../flat/ink.js';
import { makePaper, SHEET } from './paper.js';
import { pencilFor, nightPencil, NEIGHBOURS_GLSL } from './box.js';
import { PlantStrokes, FLOATS } from './drawn.js';
import { Field, flowerSize } from './field.js';
import { clamp, clamp01 } from '../rng.js';

/** The sheet's own colour. */
const PAPER = 'vec3(0.988, 0.984, 0.968)';

const PAPER_GLSL = `
uniform sampler2D uPaper;
/** The sheet at a point of the page: its tooth's rank, its slow unevenness, a fine noise, the light on it. */
vec4 sheet(vec2 page) { return texture(uPaper, page / ${SHEET.toFixed(1)}); }
/** What the light does to the sheet there, bare or drawn on. */
float relief(vec4 s, float k) { return 1.0 + (s.a - 0.5) * k; }
/** Where on the sheet a point of the page is: the sheet's own beginning on the page, and its scale; and the same as it is changing to. */
uniform vec3 uSheet;
uniform vec3 uSheet2;
uniform float uSwap;
vec3 paperColour(vec4 s) {
  return ${PAPER} * (0.962 + 0.014 * s.r + 0.022 * s.g) * relief(s, 0.085);
}
vec3 bare(vec2 page) {
  vec3 a = paperColour(texture(uPaper, (page - uSheet2.xy) * uSheet2.z));
  return uSwap >= 1.0 ? a : mix(paperColour(texture(uPaper, (page - uSheet.xy) * uSheet.z)), a, uSwap);
}
`;

// ------------------------------------------------------------- laying them --

/**
 * The coats, in the order they are laid: the cells of each one's grid, in CSS
 * pixels (a stroke a cell), taller than wide because the strokes are; and how
 * many of a tile's cells are side by side.
 */
const COATS = [
  { cell: [3.9, 24], across: 16 },    // the fill
  { cell: [3.4, 6.5], across: 8 },    // what is too small for it
  { cell: [4.4, 17], across: 16 },    // the second pencil
  { cell: [5.2, 15], across: 16 },    // and the darkest
];
/** Cells to a tile. */
const TILE = 32;
/** How near a thing is, as the layer sheet has it (gradient.js): 1 is the plant's own distance, and up to this much is sky. */
const nearCode = (k) => Math.round(Math.min(0.9999, Math.max(0, k / 4)) * 65535);
const SKY = 6;
const STROKE_BYTES = 48;

const LAY = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uWorld;
uniform highp sampler2D uLayer;
uniform ivec2 uSize;     // the sheets' own pixels
uniform vec2 uView;      // their size at the strokes' own scale
uniform float uPx;
uniform float uPlace;    // and of the places that are left bare, or drawn one way, against the strokes
layout(location = 0) in vec4 aT;     // a tile of cells: where its layer begins on the page, how near that is (as the layer sheet has it), which coat
layout(location = 1) in vec2 aCell;  // its first cell
out vec4 vA;             // start, control
out vec4 vB;             // end, width, seed
out vec4 vC;             // colour, pressure
const vec2 CELLS[4] = vec2[4](${COATS.map((c) => `vec2(${c.cell.map((v) => v.toFixed(2)).join(', ')})`).join(', ')});
const int ACROSS[4] = int[4](${COATS.map((c) => c.across).join(', ')});
int uCoat;
${NEIGHBOURS_GLSL}

uvec4 pcg(uvec4 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return v;
}
vec4 rand(ivec2 c, int k) { return vec4(pcg(uvec4(uint(c.x + 40000), uint(c.y + 40000), uint(k), uint(uCoat * 7 + 1))) >> 8u) / 16777215.0; }
float corner(ivec2 i, int k) { return float(pcg(uvec4(uint(i.x + 40000), uint(i.y + 40000), uint(k), 99u)).x >> 8u) / 16777215.0; }
float vnoise(vec2 p, int k) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(corner(i, k), corner(i + ivec2(1, 0), k), f.x), mix(corner(i + ivec2(0, 1), k), corner(i + ivec2(1, 1), k), f.x), f.y);
}

/** Which patch a point is in, of a page filled a piece at a time, and that patch's own number. */
float patchOf(vec2 p, float size, int k) {
  p = p / size + (vec2(vnoise(p / size * 2.3, k + 1), vnoise(p / size * 2.3 + 40.0, k + 1)) - 0.5) * 0.5;
  ivec2 i = ivec2(floor(p));
  float best = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = i + ivec2(x, y);
    vec2 q = vec2(c) + 0.15 + 0.7 * vec2(corner(c, k), corner(c, k + 7)) - p;
    float d = dot(q, q);
    if (d < best) { best = d; id = corner(c, k + 13); }
  }
  return id;
}

ivec2 texel(vec2 p) { return clamp(ivec2(p * uPx), ivec2(0), uSize - 1); }
vec3 at(vec2 p) { return texelFetch(uWorld, texel(p), 0).rgb; }
int nearAt(vec2 p) {
  ivec2 m = ivec2(floor(texelFetch(uLayer, texel(p), 0).rg * 255.0 + 0.5));
  return m.r * 256 + m.g;
}
/** Is that a place kept for the plant, or a flower (or its edge)? */
bool kept(vec3 c) { return min(c.r, c.b) > 0.62 && c.r + c.b - 2.0 * c.g > 0.95; }
bool other(vec3 a, vec3 b) { vec3 d = abs(a - b); return max(d.x, max(d.y, d.z)) > 0.024; }

/** How far from p a stroke in this colour can run along d, up to far; true if something stopped it. */
bool run(vec2 p, vec2 d, vec3 c, float far, out float got) {
  int n = clamp(int(ceil(far / 2.4)), 3, 22);
  float s = far / float(n);
  float x = 0.0;
  for (int i = 0; i < n; i++) {
    float nx = x + s;
    if (other(at(p + d * nx), c)) {
      for (int k = 0; k < 4; k++) {
        float mid = (x + nx) * 0.5;
        if (other(at(p + d * mid), c)) nx = mid; else x = mid;
      }
      got = x;
      return true;
    }
    x = nx;
  }
  got = far;
  return false;
}

void none() { vA = vec4(0.0); vB = vec4(0.0); vC = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }

void main() {
  none();
  uCoat = int(aT.w);
  vec2 uOff = aT.xy, uCell = CELLS[uCoat];
  int own = int(aT.z);
  ivec2 cell = ivec2(aCell.xy) + ivec2(gl_VertexID % ACROSS[uCoat], gl_VertexID / ACROSS[uCoat]);
  vec4 r = rand(cell, 1), q = rand(cell, 2), w = rand(cell, 3);
  vec2 b = (vec2(cell) + 0.5 + (r.xy - 0.5) * vec2(0.95, 1.0)) * uCell;
  vec2 p = b + uOff;

  if (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, uView))) return;

  vec3 c = at(p);
  if (kept(c)) return;
  int near = nearAt(p);
  bool sky = own <= ${SKY};
  if (sky ? near > ${SKY} : near != own) return;
  // (on an edge, where the sheet has mixed two colours, nothing is begun)
  if (uCoat == 1) {
    // (a thin thing is all edges: it is enough that it is two pixels of one colour)
    vec2 e = vec2(1.0 / uPx, 0.0);
    if (other(at(p + e.xy), c) && other(at(p - e.xy), c)) return;
    if (other(at(p + e.yx), c) && other(at(p - e.yx), c)) return;
  } else if (other(at(p + vec2(1.0, 0.0)), c) || other(at(p - vec2(1.0, 0.0)), c)
    || other(at(p + vec2(0.0, 1.0)), c) || other(at(p - vec2(0.0, 1.0)), c)) return;

  vec3 h = hsl(c);
  float l = luma(c);
  bool pale = l > 0.86 && h.y < 0.75;             // paper, nearly: cloud, snow, foam, stone
  bool shaded = !pale && l > 0.58 && h.y < 0.42;  // and the side of it away from the light
  pale = pale || shaded;
  bool green = h.x > 62.0 && h.x < 165.0 && h.y > 0.2;
  vec3 light, dark;
  neighbours(c, light, dark);

  // ---- what is left bare ----
  // Not everything is filled in. A sky is hatched in pieces with paper between
  // them, and a field has places nobody got to.
  // (all of this belongs to the place, not to the strokes: laid again at another
  // zoom, they leave the same pieces bare and lean the same way)
  vec2 w0 = b * uPlace;
  vec2 w1 = w0 + (vec2(vnoise(w0 / 41.0, 74), vnoise(w0 / 41.0 + 60.0, 74)) - 0.5) * (sky ? 52.0 : 38.0);
  float slow = vnoise(w1 / (sky ? vec2(140.0, 104.0) : vec2(78.0, 56.0)), 71) * 0.70 + vnoise(w1 / (sky ? 48.0 : 26.0), 72) * 0.30;
  float open = slow - (sky ? 0.675 : green ? 0.75 : 0.82);
  // (whole pieces are left, not a stroke here and there: only their edges are ragged)
  float room = 0.07 - open - 0.10 * rand(cell, 4).x;
  if (room <= 0.0) return;

  // ---- which way the hand goes here ----
  // Strokes lean the way a right hand pulls them, steep, in patches: an area
  // is filled a piece at a time, and the wrist turns a little for each.
  float a;                                         // degrees up from level
  float big = vnoise(w0 / 190.0, 11), mid = vnoise(w0 / 62.0, 12);
  if (sky) a = 74.0 + (patchOf(w0, 150.0, 60) - 0.5) * 76.0 + (mid - 0.5) * 12.0;
  else if (green) a = 86.0 + (patchOf(w0, 74.0, 90) - 0.5) * 52.0 + (big - 0.5) * 24.0;
  else a = 72.0 + (patchOf(w0, 120.0, 120) - 0.5) * 50.0 + (mid - 0.5) * 12.0;
  a += (r.z - 0.5) * 11.0;
  if (uCoat == 2) a += sky ? 8.0 : -13.0;
  vec2 d = vec2(cos(radians(a)), -sin(radians(a)));
  vec2 n = vec2(-d.y, d.x);

  float far, wide, press;
  vec3 ink = c;
  bool small = uCoat == 1, thin = false;
  if (uCoat == 0) {
    // the fill: long, broad strokes, side by side
    far = sky ? 24.0 + 30.0 * q.y : green ? 13.0 + 15.0 * q.y : 18.0 + 24.0 * q.y;
    wide = (sky ? 4.6 : 4.0) + 1.6 * r.w;
    press = 0.66 + 0.42 * vnoise(w0 / 84.0, 23) + 0.16 * (q.z - 0.5);
    float patchy = vnoise(w0 / 78.0, 21) + (q.w - 0.5) * 0.22;
    if (green && patchy > 0.54) ink = light;
    else if (!sky && !pale && patchy > 0.66) ink = mix(c, light, 0.45);
    // (a sky is one pencil, bearing harder in some places than others)
    if (sky) press = 0.56 + 0.50 * vnoise(w0 / 130.0, 22) + 0.16 * (q.z - 0.5);
  } else if (small) {
    // what is too small for a broad stroke: short ones, pressed
    far = 13.0; wide = 3.4 + 1.0 * r.w; press = 1.0 + 0.1 * q.z;
  } else if (uCoat == 2) {
    // the second pencil: the darker neighbour, in clumps
    if (pale) return;
    float clump = vnoise(w0 / (green ? 34.0 : 58.0), 31) * 0.65 + vnoise(w0 / 105.0, 32) * 0.35;
    float want = green ? 0.47 : sky ? 0.66 : 0.56;
    if (clump + (q.w - 0.5) * 0.16 < want) return;
    far = green ? 9.0 + 11.0 * q.y : 13.0 + 18.0 * q.y;
    wide = 3.6 + 1.5 * r.w;
    press = sky ? 0.42 + 0.2 * q.z : 0.80 + 0.2 * q.z;
    // (only leaves go all the way: a hillside or a trunk has to stay one thing)
    ink = mix(c, dark, sky ? 0.55 : green ? 1.0 : 0.62);
  } else {
    // and here and there a few in the darkest, pressed hard
    if (pale || sky) return;
    float clump = vnoise(w0 / 26.0, 41) * 0.6 + vnoise(w0 / 88.0, 42) * 0.4;
    if (clump < (green ? 0.62 : 0.72)) return;
    far = 6.0 + 9.0 * q.y; wide = 3.2 + 1.2 * r.w; press = 0.95;
    vec3 l2, d2;
    neighbours(dark, l2, d2);
    ink = mix(dark, d2, 0.8);
  }

  // At the edge of a bare place, and beside whatever stands nearer than this,
  // a stroke is shorter the closer it is, down to nothing.
  float hid = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = float(i) * 2.3999632, k = 4.5 * sqrt((float(i) + 0.5) / 12.0);
    if (nearAt(p + vec2(cos(t), sin(t)) * k) > max(own, ${SKY})) hid += 1.0 / 12.0;
  }
  far *= smoothstep(0.0, 0.05, room) * (1.0 - smoothstep(0.05, 0.46, hid));
  if (far < 0.8) return;

  // ---- how far it can go, and the room it has either side ----
  float up, down;
  const float WIDE = 30.0;                         // room for a broad stroke, and more
  run(p, d, c, max(far, WIDE), up);
  run(p, -d, c, max(far, WIDE), down);
  float space = min(up, WIDE) + min(down, WIDE);   // what there is between one edge and the other
  bool s1 = up < far, s2 = down < far;
  up = min(up, far); down = min(down, far);
  float whole = up + down;
  if (small && !pale && s1 && s2 && whole < 24.0) {
    // A thin thing (a trunk, a stalk, a blade) is drawn along itself, whichever way that is.
    float best = whole, narrow = whole;
    for (int i = 1; i < 6; i++) {
      float t = radians(a + float(i) * 30.0);
      vec2 e = vec2(cos(t), -sin(t));
      float g1, g2;
      bool q1 = run(p, e, c, 22.0, g1), q2 = run(p, -e, c, 22.0, g2);
      narrow = min(narrow, g1 + g2);
      if (g1 + g2 > best * 1.25) { best = g1 + g2; d = e; up = g1; down = g2; s1 = q1; s2 = q2; }
    }
    if (best > 2.4 * narrow && best > 9.0) { n = vec2(-d.y, d.x); whole = best; thin = true; wide = clamp(narrow * 0.95, 2.7, 5.0); }
    else { d = vec2(cos(radians(a)), -sin(radians(a))); s1 = run(p, d, c, far, up); s2 = run(p, -d, c, far, down); }
  }
  // (where there is less and less room, the broad strokes shorten and the short
  // ones come in: at once, they would all change hands as something slid past)
  float part = thin ? 1.0 : small ? 1.0 - smoothstep(19.0, 29.0, space) : smoothstep(14.0, 23.0, space);
  if (part * whole < 2.0) return;
  vec2 mid2 = p + d * (up - down) * 0.5;
  float side = wide * 0.5 + 0.6, e1 = side, e2 = side;
  for (int i = 4; i >= 1; i--) {
    float x = side * float(i) / 4.0;
    if (other(at(mid2 + n * x), c)) e1 = side * float(i - 1) / 4.0;
    if (other(at(mid2 - n * x), c)) e2 = side * float(i - 1) / 4.0;
  }
  if (thin) { e1 = e2 = wide * 0.5; }
  if (e1 + e2 < 1.0) return;
  float fit = min(wide, max(1.6, e1 + e2));
  vec2 shift = n * (e1 - e2) * 0.5;

  // pale things are the paper itself, with a few light strokes on their shade side
  if (pale) {
    float under = up / max(1.0, whole);
    if (uCoat == 0 && (shaded ? q.w > 0.62 : q.w > 0.34 || under < 0.45)) return;
    if (small && q.w > (shaded ? 0.7 : 0.45)) return;
    ink = mix(dark, c, 0.25);
    press = 0.42 + 0.2 * q.z;
  }
  // the fill leaves a stroke out now and then
  if (uCoat == 0 && w.x < (sky ? 0.10 : 0.05)) return;

  // it lifts a little short of the edge, or runs a little over
  float gap1 = s1 ? mix(3.4, -1.8, w.y) + (w.y > 0.93 ? -3.0 : 0.0) : 0.0;
  float gap2 = s2 ? mix(3.4, -1.8, w.z) + (w.z > 0.93 ? -3.0 : 0.0) : 0.0;
  float cap = fit * 0.32;
  float x1 = max((up - gap1) * part - cap, 0.2), x0 = -max((down - gap2) * part - cap, 0.2);
  if (x1 - x0 < 0.3) return;
  vec2 A = p + shift + d * x0, B = p + shift + d * x1;
  float bend = (0.018 + 0.035 * w.w) * (x1 - x0) * (sky ? 1.0 : (r.z > 0.5 ? 1.0 : -0.4));
  vec2 C = (A + B) * 0.5 + n * bend * 2.0;
  // back and forth: every other stroke is made the other way
  if (r.w > 0.5) { vec2 t = A; A = B; B = t; }
  // each stroke is a touch its own: the pencil turns, blunts
  ink *= 1.0 + (q.z - 0.5) * 0.07;
  vA = vec4(A, C);
  vB = vec4(B, fit, r.w * 91.0 + q.x * 7.0);
  vC = vec4(clamp(ink, 0.0, 1.0), press);
}`;

const NOTHING = `#version 300 es
precision mediump float;
out vec4 o;
void main() { o = vec4(0.0); }`;

// ------------------------------------------------------------ drawing them --

const STROKE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA;   // start, control
layout(location = 1) in vec4 aB;   // end, width, seed
layout(location = 2) in vec4 aC;   // colour, pressure
layout(location = 3) in vec4 aD;   // when it is drawn, from and to; how much of the pressure is left at its end; what it is
uniform vec2 uView;
uniform vec2 uOff;
uniform vec2 uScale;
uniform float uWide;
uniform float uClock;
uniform int uSeg;
uniform vec3 uTint;
uniform bool uAsk;                 // is it asked of the picture whether anything stands before it?
uniform sampler2D uWorld;
uniform sampler2D uLayer;
uniform float uPx;
uniform vec3 uSheet;               // where the sheet begins on the page, and its scale; the grain is the sheet's
uniform vec3 uSheet2;              // and for the plant, what that is changing to, a stroke at a time
uniform float uSwap;               // how far along that is
uniform bool uClip;                // does it stop where the drawing does?
uniform vec4 uEdge;                // which is there on the page: left, top, right, bottom
uniform float uMargin;
uniform vec2 uTurn;                // laid afresh: how far the new strokes have come, and the old ones gone
out vec2 vGrain;
out vec2 vAt;                      // along it and across it, in CSS pixels
flat out vec4 vS;                  // length, half width, pressure, what is left of it
flat out vec4 vInk;                // colour, seed
flat out float vKind;
out float vHalf;
flat out float vFrom;              // where along it it begins
out vec2 vPage;
float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
float wander(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
void main() {
  float f = clamp((uClock - aD.x) / max(1e-4, aD.y - aD.x), 0.0, 1.0);
  vKind = aD.w; vInk = vec4(aC.rgb * uTint, aB.w);
  vS = vec4(0.0); vAt = vec2(0.0); vHalf = 0.0; vPage = vec2(0.0); vGrain = vec2(0.0); vFrom = 0.0;
  float mine = fract(aB.w * 0.3719);
  f *= clamp((uTurn.x * 1.35 - mine) / 0.35, 0.0, 1.0);
  float left = 1.0 - clamp((uTurn.y * 1.35 - mine) / 0.35, 0.0, 1.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float wide = aB.z * uWide;
  if (f <= 0.0 || wide <= 0.0 || left <= 0.0) return;
  vec2 A = aA.xy * uScale + uOff, C = aA.zw * uScale + uOff, B = aB.xy * uScale + uOff;
  if (uAsk) {
    ivec2 size = textureSize(uWorld, 0);
    float near = -(aD.x + 1.0);
    ivec2 q = clamp(ivec2((aA.xy * sign(uScale) - vec2(0.0, near > 0.0 ? 2.0 : 0.0)) * uPx), ivec2(0), size - 1);
    if (near > 0.0) {
      vec2 m = floor(texelFetch(uLayer, q, 0).rg * 255.0 + 0.5);
      if ((m.r * 256.0 + m.g) / 65535.0 * 4.0 > near * 1.3 + 0.02) return;
      vec3 c = texelFetch(uWorld, q, 0).rgb;
      if (c.r > 0.99 && c.g < 0.01 && c.b > 0.99) return;
    } else {
      vec3 c = texelFetch(uWorld, q, 0).rgb;
      if (!(c.r > 0.99 && c.g < 0.01 && c.b > 0.99)) return;
    }
  }
  float L = (2.0 * distance(A, B) + distance(A, C) + distance(C, B)) / 3.0;
  float g = 0.0;
  if (uClip) {
    // the drawing stops before the paper does: every stroke its own idea of where
    vec2 w = (A - uSheet.xy) * uSheet.z * 512.0;
    float own = 0.75 * fract(aB.w * 0.6180);
    vec4 e = uEdge + uMargin * vec4(1.0, 1.0, -1.0, -1.0) * (0.45 + own
      + 1.5 * vec4(wander(w.y * 0.012), wander(w.x * 0.012 + 40.0), wander(w.y * 0.012 + 80.0), wander(w.x * 0.012 + 120.0)));
    vec2 d = B - A;
    d = mix(vec2(1e-3), d, step(vec2(1e-3), abs(d)));
    vec2 t1 = (e.xy - A) / d, t2 = (e.zw - A) / d, lo = min(t1, t2), hi = max(t1, t2);
    g = clamp(max(lo.x, lo.y), 0.0, 1.0); f = min(f, clamp(min(hi.x, hi.y), 0.0, 1.0));
    if ((f - g) * L < 0.6) return;
  }
  vFrom = L * g;
  float i = float(gl_VertexID / 2), sd = float(gl_VertexID % 2) * 2.0 - 1.0;
  float u = mix(g, f, i / float(uSeg));
  vec2 at = mix(mix(A, C, u), mix(C, B, u), u);
  vec2 t = mix(C - A, B - C, u);
  t = length(t) > 1e-3 ? normalize(t) : vec2(1.0, 0.0);
  float hw = wide * 0.5;
  if (vKind > 0.5) {
    // bare paper kept for a part: its outline, as wide at each point as it is
    hw = vKind < 1.5 ? wide * 0.5 * pow(max(0.0, sin(3.14159 * pow(u, aC.r))), aC.g) : wide * 0.5;
    if (hw < 0.05 && u > 0.0 && u < 1.0) hw = 0.05;
  } else {
    // (a mark cannot be drawn thinner than a pencil's point on the page)
    hw = max(hw, 0.62);
    if (i == 0.0) at -= t * (hw + 1.0);
    if (i == float(uSeg)) at += t * (hw + 1.0);
  }
  float pad = hw + 1.0;
  float along = u * L;
  if (vKind < 0.5) { if (i == 0.0) along = L * g - (hw + 1.0); if (i == float(uSeg)) along = L * f + hw + 1.0; }
  at += vec2(-t.y, t.x) * sd * pad;
  vAt = vec2(along, sd * pad);
  vHalf = hw;
  vS = vec4(L * f, hw, aC.a * left, aD.z);
  vPage = at;
  vec3 sh = mine < uSwap ? uSheet2 : uSheet;
  vGrain = (at - sh.xy) * sh.z;
  gl_Position = vec4(at.x / uView.x * 2.0 - 1.0, 1.0 - at.y / uView.y * 2.0, 0.0, 1.0);
}`;

const STROKE_FS = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vS;
flat in vec4 vInk;
flat in float vKind;
in float vHalf;
flat in float vFrom;
in vec2 vPage;
in vec2 vGrain;
uniform sampler2D uRub;            // what has been rubbed out: how much, on the page
uniform vec4 uRubAt;               // a point of the page on that: scale, and from where
uniform bool uRubbed;
out vec4 o;
${PAPER_GLSL}
float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
float wander(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
void main() {
  vec4 s = texture(uPaper, vGrain);
  if (vKind > 0.5) {
    float a = clamp(vHalf + 0.5 - abs(vAt.y), 0.0, 1.0) * (1.0 - 2.0 * fract(vKind));
    o = vec4(bare(vPage), 1.0) * a;
    return;
  }
  float L = vS.x, r = vS.y, seed = vInk.a;
  // round ended, its sides wandering a little as the hand does
  float dx = max(max(vFrom - vAt.x, vAt.x - L), 0.0);
  float d = length(vec2(dx, vAt.y)) - r + (wander(vAt.x * 0.11 + seed * 13.0) - 0.5) * min(1.3, r * 0.42);
  if (d > 0.6) discard;
  float u = clamp(vAt.x / max(L, 1.0), 0.0, 1.0);
  // the pressure: set down, borne on, easing off to the lift
  float press = vS.z * mix(1.0, vS.w, smoothstep(0.25, 1.0, u));
  press *= 0.90 + 0.20 * wander(vAt.x * 0.045 + seed * 5.0);
  // less at its sides, where the point is round: that is where the paper breaks it up
  float side = smoothstep(0.6, -min(1.7, r * 0.65), d);
  press *= mix(0.45, 1.0, side);
  // against the tooth, and the point's own unevenness, which runs the way it was drawn
  float line = wander(vAt.y * 1.5 + vAt.x * 0.015 + seed * 31.0);
  float tooth = s.r * 0.88 + 0.06 + (line - 0.5) * 0.24 + (s.b - 0.5) * 0.10;
  float grain = smoothstep(1.0 - press - 0.26, 1.0 - press + 0.24, tooth);
  // Wax goes into the pits too, once the pencil bears on it, only thinly: a
  // pit in a pressed stroke is a paler fleck of its colour, not a hole.
  float film = 0.34 * smoothstep(0.35, 1.05, press) * side;
  float a = mix(film, mix(0.76, 0.96, clamp(press, 0.0, 1.0)), grain) * clamp(0.6 - d, 0.0, 1.0);
  if (uRubbed) {
    // An eraser takes what lies on the high grain, and leaves what is down in
    // the pits, and a thin tint of the rest where it has been spread about.
    float e = texture(uRub, vPage * uRubAt.xy + uRubAt.zw).r;
    e = smoothstep(0.10, 0.86, e + (s.r - 0.5) * 0.30 * smoothstep(0.0, 0.3, e));
    float pit = smoothstep(0.36, 0.08, s.r) * smoothstep(0.3, 1.0, press);
    a *= mix(1.0, 0.10 + 0.24 * pit, e);
  }
  // (and on the high grain a touch deeper; and the sheet's own relief shows through it)
  vec3 ink = vInk.rgb * (1.035 - 0.075 * grain) * relief(s, 0.12);
  o = vec4(ink, 1.0) * clamp(a, 0.0, 1.0);
}`;

// ------------------------------------------------------------ what is alive --

// A butterfly, a fish, a deer: too small, and too quick, for its strokes to be
// measured afresh in every frame, and nothing on the page may part for one as
// it goes by. So each is drawn over the page in one go, from its flat shape:
// paper where it is, and over that a hatching that belongs to it and goes with
// it, whose strokes end where the shape does, each a little short or over.
const LIFE_VS = `#version 300 es
precision highp float;
uniform vec4 uBox;       // where it is on the page, from and to
uniform vec2 uView;      // how big that is
out vec2 vB;
out vec2 vPage;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vB = mix(uBox.xy, uBox.zw, c);
  vPage = vB;
  gl_Position = vec4(vPage.x / uView.x * 2.0 - 1.0, 1.0 - vPage.y / uView.y * 2.0, 0.0, 1.0);
}`;

const LIFE_FS = `#version 300 es
precision highp float;
in vec2 vB;
in vec2 vPage;
uniform sampler2D uLife;
uniform highp sampler2D uLayer;
uniform vec2 uView;
uniform vec3 uAt;        // a point of the page on the layer sheet: from where, and the scale
uniform vec4 uEdge;
uniform vec4 uBox;
uniform float uSize;     // how thick it is
uniform int uOwn;        // how near it is
out vec4 o;
${PAPER_GLSL}
float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
const vec2 ALONG = vec2(-0.42, 0.9075), ACROSS = vec2(0.9075, 0.42);
vec4 life(vec2 b) { return texture(uLife, b / uView); }
void main() {
  ivec2 size = textureSize(uLayer, 0);
  ivec2 m = ivec2(floor(texelFetch(uLayer, clamp(ivec2((vB - uAt.xy) * uAt.z), ivec2(0), size - 1), 0).rg * 255.0 + 0.5));
  int before = m.r * 256 + m.g;
  if (before > uOwn + 40) discard;
  // (it stops where the drawing does)
  float edge = clamp(min(uView.x, uView.y) * 0.044, 9.0, 40.0) * (0.6 + 1.2 * sheet(vPage * 0.21).g);
  if (min(min(vPage.x - uEdge.x, vPage.y - uEdge.y), min(uEdge.z - vPage.x, uEdge.w - vPage.y)) < edge) discard;
  vec2 q = vB - (uBox.xy + uBox.zw) * 0.5;
  vec4 s = sheet(q);
  float wide = clamp(uSize * 0.16, 2.0, 4.0), over = clamp(uSize * 0.16, 0.4, 4.5);
  float u = dot(q, ACROSS) / wide + (sheet(q * 0.35).g - 0.5) * 0.7, i = floor(u), side = min(fract(u), 1.0 - fract(u));
  vec4 c = life(vB);
  vec4 o1 = vec4(bare(vPage), 1.0) * c.a;
  // the pencil it is
  vec4 a = life(vB + ALONG * (hash(i) - 0.5) * 2.0 * over);
  float press = (0.86 + 0.22 * hash(i + 7.0)) * mix(0.62, 1.0, smoothstep(0.0, 0.22, side));
  float grain = smoothstep(1.0 - press - 0.26, 1.0 - press + 0.24, s.r * 0.88 + 0.06 + (s.b - 0.5) * 0.12);
  float on = smoothstep(0.35, 0.65, a.a) * mix(0.32, 0.95, grain);
  vec3 ink = a.rgb / max(a.a, 0.01);
  o1 = mix(o1, vec4(ink * (1.035 - 0.075 * grain) * relief(s, 0.12), 1.0), on);
  // and a deeper one over it here and there, more of it low down
  vec4 b = min(life(vB + ALONG * (2.0 + 9.0 * hash(i + 3.0)) * over / 4.5), life(vB - ALONG * (1.0 + 7.0 * hash(i + 5.0)) * over / 4.5));
  float low = (vB.y - uBox.y) / (uBox.w - uBox.y);
  float deep = step(0.86 - 0.6 * low, hash(i + 11.0)) * smoothstep(0.35, 0.65, b.a) * smoothstep(0.02, 0.2, side);
  o1 = mix(o1, vec4(ink * mix(ink, vec3(1.0), 0.28) * relief(s, 0.12), 1.0), deep * smoothstep(0.34, 0.74, s.r) * 0.85);
  if (o1.a < 0.02) discard;
  o = o1;
}`;

/** A canvas that nothing comes of: a creature is drawn on it to find out where it is. */
const NOWHERE = new Proxy({}, { get: () => () => {}, set: () => true });

const PAGE = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uPx;
out vec4 o;
${PAPER_GLSL}
void main() {
  vec2 page = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  o = vec4(bare(page), 1.0);
}`;

/** A program that writes its vertices' outputs to a buffer. */
function feedback(gl, vs, fs, names) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('pencil shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  if (names) gl.transformFeedbackVaryings(p, names, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('pencil program: ' + gl.getProgramInfoLog(p));
  const at = new Map();
  p.at = (n) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n); };
  return p;
}

/** A colour nothing is drawn in: where it is in the picture, something is to be drawn stroke by stroke. */
const ROOM = 'rgb(255,0,255)';

export class RendererPencil extends SketchPass {
  constructor(canvas) {
    super(canvas, PAGE, 'coloured pencil', 'pencil');
    this.board = [this.w, this.h];
    const gl = this.gl;
    // a drawing takes its time
    this.growMs = 3600;
    this.lay = feedback(gl, LAY, NOTHING, ['vA', 'vB', 'vC']);
    this.pen = feedback(gl, STROKE_VS, STROKE_FS, null);
    this.life = feedback(gl, LIFE_VS, LIFE_FS, null);
    this.texLife = gl.createTexture();
    this.bare = gl.createVertexArray();
    // the strokes as they are laid out now, and while they are being laid afresh, as they were
    const sheet = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      return t;
    };
    const set = () => ({ buf: gl.createBuffer(), room: 0, total: 0, zoom: 0, key: null, field: gl.createBuffer(), small: 0, world: sheet(), layer: sheet(), root: [0, 0] });
    this.laid = set();
    this.was = set();
    this.texPaper = gl.createTexture();
    this.texRub = gl.createTexture();
    this.tf = gl.createTransformFeedback();
    this.turnMs = 2000;
    this.tileBuf = gl.createBuffer();
    this.tiles = new Float32Array(8 * 4096);
    this.tileVao = gl.createVertexArray();
    gl.bindVertexArray(this.tileVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    }
    this.worldVao = gl.createVertexArray();
    gl.bindVertexArray(this.worldVao);
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.field = new Field();
    this.plant = new PlantStrokes();
    this.plantBuf = gl.createBuffer();
    this.liveBuf = gl.createBuffer();
    this.plantVao = gl.createVertexArray();
    gl.bindVertexArray(this.plantVao);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.dressSketch();
  }

  /** The flat picture in this box's pencils, and without the plant: that is drawn here. */
  dressSketch() {
    const sk = this.sketch;
    sk.recolour = pencilFor;
    sk.ensurePlant = () => {};
    sk.drawPlant = () => {};
    // It is of a board, a piece of the sheet: seen from one place whatever the
    // camera does, at the scale the strokes are laid out at.
    sk.resize = () => {
      const [W, H] = this.board, q = this.fine, w = Math.round(W * q), h = Math.round(H * q);
      sk.w = this.w; sk.h = this.h; sk.dpr = q;
      if (sk.pw === w && sk.ph === h) return;
      sk.pw = sk.canvas.width = w; sk.ph = sk.canvas.height = h;
    };
    const view = sk.view.bind(sk);
    sk.view = (_, time) => this.seen(view, this.laid.zoom, this.laid.root, this.board, this.fine, time);
    this.pageView = (zoom, root, time) => ({ ...this.seen(view, zoom, root, [this.w, this.h], this.dpr, time), slow: true });
    const ensureWorld = sk.ensureWorld.bind(sk);
    sk.ensureWorld = () => {
      ensureWorld();
      const w = sk.world;
      if (w.dressed) return;
      w.dressed = true;
      // (what is alive is drawn over the page: drawLife)
      this.alive = sk.moving;
      sk.moving = { at: () => [] };
      w.colours.clear();
      w.colour = function (ink, over = 0) {
        const key = ink.rgb.join() + '|' + over;
        let c = this.colours.get(key);
        if (!c) {
          // (a shaded face is a plane of its own, a step down, not a wash of grey)
          c = css(nightPencil(overprint(pencilFor(ink.rgb), over * 0.9), this.night));
          this.colours.set(key, c);
        }
        return c;
      };
      // flowers in the grass are drawn one by one (field.js): here only their places are kept
      for (const it of w.items) {
        if (!it.flowers) continue;
        const own = it.draw;
        it.draw = function (ctx, v) {
          if (ctx !== sk.ctx) { own.call(this, ctx, v); return; }
          v.screen(ctx);
          ctx.fillStyle = ROOM;
          this.box = null;
          this.parts = [];
          for (const f of it.flowers) {
            const s = v.s(f.z);
            if (!s) continue;
            const x = v.X(f.x, s), y = v.Y(f.top, s), y0 = v.Y(f.g, s), R = flowerSize(f.s * s);
            if (x < -R * 2 || x > v.W + R * 2 || y < -R * 2 || y0 > v.H + R * 2) continue;
            ctx.beginPath();
            ctx.ellipse(x, y, R * 0.70, R * 0.69, 0, 0, Math.PI * 2);
            ctx.fill();
            const q = [x - R - 4, y - R - 4, x + R + 4, Math.max(y0, y + R) + 2], b = this.box || (this.box = [...q]);
            this.parts.push(q);
            b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]);
          }
        };
      }
    };
  }

  /** The world from where it is always seen from, with its origin at `root`, on a sheet W by H. */
  seen(view, zoom, root, [W, H], q, time) {
    const v = view({ x: 0, y: -1e9, zoom }, time);
    const level = root[1] - v.ey * v.s(0);
    return {
      ...v, W, H, dpr: q, ex: 0, tilt: H / 2 - level, rigid: true,
      X: (x, s) => root[0] + x * s,
      Y: (y, s) => level + (v.ey - y) * s,
      at(ctx, z) {
        const s = this.s(z);
        ctx.setTransform(s * q, 0, 0, -s * q, root[0] * q - this.ox, (level + v.ey * s) * q - this.oy);
        return s;
      },
      screen(ctx) { ctx.setTransform(q, 0, 0, q, -this.ox, -this.oy); },
      sees(it, s) {
        return this.X(it.x1, s) > -4 && this.X(it.x0, s) < W + 4 && this.Y(it.y0, s) > -4 && this.Y(it.y1, s) < H + 4;
      },
    };
  }

  invalidate() { super.invalidate(); this.plant?.clear(); if (this.laid) this.laid.key = null; }

  /** The sheet of paper, made for this screen's pixels. */
  ensurePaper() {
    const px = this.dpr > 1.25 ? 2 : 1;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.texPaper);
    if (this.paperPx === px) return;
    const { size, data } = makePaper(px);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.paperPx = px;
  }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    const turn = this.turning(cam, time, plant);
    if (turn < 1) this.stillKey = null;
    const still = unchanged(this, plant, cam, reveal);
    adapt(this, time, !still);
    if (still) return;
    const sk = this.sketch, gl = this.gl;
    const zoom = Math.max(0.05, cam.zoom);
    // where the plant's root is on the page: all the rest of the sheet goes by it
    // (at whole pixels unless the zoom is changing: the same grain falls on the same pixels)
    const p0 = sk.project(cam, 0, 0), d = this.dpr;
    const at = zoom === (this.lastZoom ?? zoom) ? [Math.round(p0.x * d) / d, Math.round(p0.y * d) / d] : [p0.x, p0.y];
    this.lastZoom = zoom;
    this.ensurePaper();
    this.layBoard(plant, cam, time, sections, at, zoom);
    this.rub(plant, reveal, at, zoom);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    const now = [...at, this.laid.zoom / (zoom * SHEET)], then = turn < 1 ? [...at, this.was.zoom / (zoom * SHEET)] : now;
    const M = clamp(Math.min(this.w, this.h) * 0.044, 9, 40);
    const edge = [0, at[1] + this.drawn.top * zoom, this.w, at[1] + this.drawn.bottom * zoom];
    const paper = (P, a, b, swap) => {
      gl.uniform1i(P('uPaper'), 3);
      gl.uniform3f(P('uSheet'), ...a);
      gl.uniform3f(P('uSheet2'), ...b);
      gl.uniform1f(P('uSwap'), swap);
      gl.uniform4f(P('uEdge'), ...edge);
    };
    // the bare sheet
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    paper(U, then, now, turn);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);

    // the world's strokes, and the grass and the flowers in it
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.pen);
    const P = this.pen.at;
    gl.uniform2f(P('uView'), this.w, this.h);
    gl.uniform1f(P('uPx'), this.fine);
    gl.uniform1f(P('uClock'), 1);
    gl.uniform3f(P('uTint'), 1, 1, 1);
    gl.uniform1i(P('uWorld'), 0);
    gl.uniform1i(P('uLayer'), 2);
    gl.uniform1f(P('uMargin'), M);
    gl.uniform1i(P('uClip'), 1);
    gl.uniform1i(P('uRub'), 4);
    gl.uniform4f(P('uRubAt'), ...this.rubAt);
    gl.uniform1i(P('uRubbed'), 1);
    const drawSet = (set, grain, come, gone, small) => {
      const by = zoom / set.zoom;
      gl.uniform2f(P('uOff'), at[0] - set.root[0] * by, at[1] - set.root[1] * by);
      gl.uniform1f(P('uWide'), by);
      gl.uniform2f(P('uTurn'), come, gone);
      paper(P, grain, grain, 1);
      if (small) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, set.world);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, set.layer);
        gl.uniform2f(P('uScale'), by, -by);
        gl.uniform1i(P('uAsk'), 1);
        gl.uniform1i(P('uSeg'), 6);
        gl.bindVertexArray(this.plantVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, set.field);
        for (let i = 0; i < 4; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, set.small);
        gl.uniform1i(P('uAsk'), 0);
      } else {
        gl.uniform2f(P('uScale'), by, by);
        gl.uniform1i(P('uSeg'), 2);
        gl.bindVertexArray(this.worldVao);
        gl.vertexAttrib4f(3, 0, 0.5, 0.72, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, set.buf);
        for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STROKE_BYTES, i * 16);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 6, set.total);
      }
    };
    // (laid afresh, the new strokes are drawn in over the old, and those then go)
    const come = clamp01(turn * 1.7), gone = clamp01(turn * 1.7 - 0.7);
    for (const small of [false, true]) {
      if (turn < 1) drawSet(this.was, then, 1, gone, small);
      drawSet(this.laid, now, come, 0, small);
    }
    gl.uniform2f(P('uTurn'), 1, 0);
    gl.uniform1i(P('uClip'), 0);
    gl.uniform1i(P('uRubbed'), 0);

    const view = this.pageView(zoom, at, time), life = this.lifeNow(plant, time, view);
    const by = zoom / this.laid.zoom;
    const onLayer = [at[0] - this.laid.root[0] * by, at[1] - this.laid.root[1] * by, this.fine / by];
    const alive = (list) => this.drawLife(list, view, onLayer, (L) => paper(L, then, now, turn));
    alive(life.filter((m) => !m.before));
    gl.useProgram(this.pen);
    paper(P, then, now, turn);
    this.drawThePlant(plant, reveal, at, zoom);
    alive(life.filter((m) => m.before));
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    this.info = { strokes: this.laid.total, field: this.laid.small, plant: this.plant.count };
  }

  /**
   * Strokes are laid out for one zoom and carried some way either side of it,
   * as a drawing gets smaller when you draw back from it; past that they are
   * laid afresh, at a pencil's own size again, and the new ones drawn in over
   * the old a stroke at a time. How far that has come: 1 when it is done.
   *
   * And how far up and down the sheet there is a drawing: as far as the page has
   * been, less a margin. It does not go back: what has been drawn is there.
   */
  turning(cam, time, plant = null) {
    const zoom = Math.max(0.05, cam.zoom), was = this.laid.zoom, by = zoom / was;
    if (!was || by > 1.45 || by < 0.5) {
      // (a zoom goes on the way it was going: laid out for a little further along)
      const far = !was || by > 2.4 || by < 0.42 || !this.turnMs;
      if (!far) [this.was, this.laid] = [this.laid, this.was];
      this.laid.zoom = far ? zoom : zoom * (by < 1 ? 0.9 : 1.1);
      this.laid.key = null;
      this.turnAt = far ? -1e9 : time;
    }
    const y0 = this.sketch.project(cam, 0, 0).y, top = -y0 / zoom, bottom = (this.h - y0) / zoom;
    const of = `${this.w}x${this.h}|${this.sketch.worldKind}`, D = this.drawn;
    if (!D || D.of !== of || D.plant !== plant || top > D.bottom || bottom < D.top) this.drawn = { of, plant, top, bottom };
    else { D.top = Math.min(D.top, top); D.bottom = Math.max(D.bottom, bottom); }
    const t = (time - this.turnAt) / (this.turnMs || 1);
    return t >= 0 && t < 1 ? t : 1;
  }

  /** Lays the strokes for the piece of the sheet the page is on, if they are not already. */
  layBoard(plant, cam, time, sections, at, zoom) {
    const set = this.laid, by = zoom / set.zoom, gl = this.gl, sk = this.sketch;
    const x = Math.max(at[0], this.w - at[0]) / by, y0 = -at[1] / by, y1 = (this.h - at[1]) / by;
    const key = `${sk.worldKind}|${Math.round((sk.nightness ?? 0) * 200)}|${set.zoom}|${this.w}x${this.h}`;
    if (set.key === key && x <= set.half && y0 >= set.y0 && y1 <= set.y1) return;
    // (in steps, so that a board's pixels fall on the last one's)
    const spare = (y1 - y0) * 0.2;
    set.half = Math.ceil((x * 1.12 + 40) / 128) * 128;
    set.y0 = Math.floor((y0 - spare) / 64) * 64;
    set.y1 = Math.ceil((y1 + spare) / 64) * 64;
    set.key = key;
    set.root = [set.half, -set.y0];
    // how finely it is measured: enough for a stalk, whatever the screen
    this.fine = this.w * this.h > 3e6 ? 0.75 : this.w * this.h > 1.3e6 ? 1 : 1.5;
    this.board = [set.half * 2, set.y1 - set.y0];
    sk.render(plant, cam, time, sections, null);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const [unit, t, src] of [[gl.TEXTURE0, set.world, this.hidden], [gl.TEXTURE2, set.layer, sk.layerSheet]]) {
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    }
    set.total = this.layStrokes(set);
    const small = this.field.strokes(sk, sk.viewNow);
    set.small = small.length / FLOATS;
    gl.bindBuffer(gl.ARRAY_BUFFER, set.field);
    gl.bufferData(gl.ARRAY_BUFFER, small, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** What is alive and in view, furthest first: where each is on the page, and how near. */
  lifeNow(plant, time, v) {
    const sk = this.sketch, { W, H } = v;
    const seen = [];
    for (const m of this.alive.at(time * 0.001, plant, v)) {
      const k = sk.nearOf(m.z);
      if (!(k > 0)) continue;
      m.draw(NOWHERE, v);
      const boxes = (m.box ? m.boxes || [m.box] : []).filter(([x0, y0, x1, y1]) => x1 > 0 && y1 > 0 && x0 < W && y0 < H);
      if (boxes.length) seen.push({ m, boxes, near: nearCode(k), before: k > 0.95, girth: (m.girth || 10) * v.s(m.z) });
    }
    return seen;
  }

  /** Each of them flat on a sheet of its own, and from that onto the page; as many at once as do not touch. */
  drawLife(list, view, onLayer, paper) {
    if (!list.length) return;
    const gl = this.gl, L = this.life.at;
    gl.useProgram(this.life);
    paper(L);
    gl.uniform1i(L('uLayer'), 2);
    gl.uniform1i(L('uLife'), 5);
    gl.uniform2f(L('uView'), this.w, this.h);
    gl.uniform3f(L('uAt'), ...onLayer);
    gl.bindVertexArray(this.bare);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.texLife);
    const c = this.lifeSheet || (this.lifeSheet = document.createElement('canvas')), ctx = c.getContext('2d');
    if (c.width !== this.pw || c.height !== this.ph) { c.width = this.pw; c.height = this.ph; }
    const touch = (a, b) => a[0] < b[2] + 16 && b[0] < a[2] + 16 && a[1] < b[3] + 16 && b[1] < a[3] + 16;
    for (let from = 0, to; from < list.length; from = to) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      const taken = [];
      for (to = from; to < list.length; to++) {
        const { m, boxes } = list[to];
        if (boxes.some((b) => taken.some((t) => touch(b, t)))) break;
        taken.push(...boxes);
        m.draw(ctx, view);
      }
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      for (const { boxes, near, girth } of list.slice(from, to)) {
        gl.uniform1i(L('uOwn'), near);
        gl.uniform1f(L('uSize'), girth);
        for (const [x0, y0, x1, y1] of boxes) {
          gl.uniform4f(L('uBox'), x0 - 5, y0 - 5, x1 + 5, y1 + 5);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    }
  }

  /**
   * What the eraser has been over, as far as it has got: a sheet of the page at
   * half its size, brighter where it has pressed or gone twice. Its pixels go
   * with the drawing's, so that the edges of it do not swim.
   */
  rub(plant, reveal, at, zoom) {
    const gl = this.gl, k = 0.5, W = Math.ceil(this.w * k) + 2, H = Math.ceil(this.h * k) + 2;
    const c = this.rubSheet || (this.rubSheet = document.createElement('canvas')), ctx = c.getContext('2d');
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const x0 = Math.round(at[0] * k), y0 = Math.round(at[1] * k), s = zoom * k;
    this.rubAt = [k / W, k / H, (x0 - at[0] * k) / W, (y0 - at[1] * k) / H];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(s, 0, 0, -s, x0, y0);
    ctx.lineCap = ctx.lineJoin = 'round';
    // (never less rubbed for a lighter hand going over it after)
    ctx.globalCompositeOperation = 'lighten';
    const L = -x0 / s, R = (W - x0) / s, T = y0 / s, B = (y0 - H) / s;
    for (const { clock, rubs } of this.plant.rubs(plant, reveal, this.sketch.lens({ x: 0, y: -1e9, zoom: 1 }).ey)) {
      for (const r of rubs) {
        const w = r.wide, f = (clock - r.from) / r.takes;
        if (f <= 0 || r.x1 < L - w || r.x0 > R + w || r.y1 < B - w || r.y0 > T + w) continue;
        const p = r.pts, n = Math.min(1, f) * (p.length - 1), m = Math.floor(n);
        const g = Math.round(r.level * 255);
        ctx.strokeStyle = `rgb(${g},${g},${g})`;
        ctx.beginPath();
        ctx.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i <= m; i++) ctx.lineTo(p[i][0], p[i][1]);
        if (m < p.length - 1) ctx.lineTo(p[m][0] + (p[m + 1][0] - p[m][0]) * (n - m), p[m][1] + (p[m + 1][1] - p[m][1]) * (n - m));
        // (softer at its sides, where it only brushes the paper)
        for (const [by, a] of [[1.3, 0.35], [0.85, 1]]) { ctx.lineWidth = w * by; ctx.globalAlpha = r.press * a; ctx.stroke(); }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texRub);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  }

  /**
   * The cells of the grids that may have a stroke in them, `TILE` at a time
   * into `this.tiles`; how many tiles that is.
   *
   * Everything in the world has a grid of its own, so that a thing's strokes
   * are the same whatever stands beside it. What keeps that from being a
   * hundred pages of cells is leaving out what cannot be seen: most of the land
   * is rows of ground, each hidden below the next one's edge.
   */
  tilesFor() {
    const sk = this.sketch, v = sk.viewNow, z = 1;
    const COL = 16, cols = Math.ceil(v.W / COL);
    const [L, T, R, B] = [0, 0, v.W, v.H];
    // how far down the board can be seen past the land nearer than here, column by column
    const cover = new Float32Array(cols).fill(B), low = new Float32Array(cols);
    const groups = new Map();
    const take = (it) => {
      if (it.sky || it.box === null || it.tufts || it.flowers) return;
      const k = sk.nearOf(it.z), code = nearCode(k);
      if (code <= SKY) return;
      let g = groups.get(code);
      if (!g) {
        const s = v.s(it.z), off = [v.X(0, s), v.Y(0, s)];
        groups.set(code, g = { code, off, boxes: [], cover: cover.slice() });
      }
      const boxes = it.quads || it.partBoxes?.(v) || [it.box || [L, T, R, B]];
      for (const q of boxes) g.boxes.push(q);
      if (it.kind !== 'ground' || !it.tops) return;
      low.fill(-1e9);
      for (let i = 1; i < it.tops.length; i++) {
        const a = it.tops[i - 1], b = it.tops[i], y = Math.max(a[1], b[1]);
        for (let c = Math.max(0, Math.floor(a[0] / COL)), e = Math.min(cols - 1, Math.floor(b[0] / COL)); c <= e; c++) if (y > low[c]) low[c] = y;
      }
      for (let c = 0; c < cols; c++) if (low[c] > -1e9 && low[c] < cover[c]) cover[c] = low[c];
    };
    // the nearest first
    for (let i = sk.world.items.length - 1; i >= 0; i--) take(sk.world.items[i]);
    const level = v.H / 2 - v.tilt;
    groups.set(0, { code: 0, off: [v.X(0, 0), level], boxes: [[L, T, R, B]], cover });
    const far = [...groups.values()].sort((a, b) => a.code - b.code);

    let n = 0;
    COATS.forEach((coat, c) => {
      const tw = coat.cell[0] * coat.across * z, th = coat.cell[1] * (TILE / coat.across) * z;
      // (a stroke begins anywhere in its cell, and a little over)
      const over = 2 * z;
      for (const g of far) {
        const X = (x) => Math.floor((x - g.off[0]) / tw), Y = (y) => Math.floor((y - g.off[1]) / th);
        let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
        const spans = [];
        for (const q of g.boxes) {
          const x0 = Math.max(L, q[0]), y0 = Math.max(T, q[1]), x1 = Math.min(R, q[2]), y1 = Math.min(B, q[3]);
          if (x1 <= x0 || y1 <= y0) continue;
          const t = [X(x0 - over), Y(y0 - over), X(x1 + over), Y(y1 + over)];
          spans.push(t);
          bx0 = Math.min(bx0, t[0]); by0 = Math.min(by0, t[1]); bx1 = Math.max(bx1, t[2]); by1 = Math.max(by1, t[3]);
        }
        if (!spans.length) continue;
        const wide = bx1 - bx0 + 1, size = wide * (by1 - by0 + 1);
        if (!this.marks || this.marks.length < size) this.marks = new Uint8Array(size * 2);
        const marks = this.marks;
        marks.fill(0, 0, size);
        for (const t of spans) for (let y = t[1]; y <= t[3]; y++) marks.fill(1, (y - by0) * wide + t[0] - bx0, (y - by0) * wide + t[2] - bx0 + 1);
        for (let x = bx0; x <= bx1; x++) {
          const px = g.off[0] + x * tw;
          let floor = -1e9;
          for (let k = clamp(Math.floor((px - over) / COL), 0, cols - 1), e = clamp(Math.floor((px + tw + over) / COL), 0, cols - 1); k <= e; k++) floor = Math.max(floor, g.cover[k]);
          for (let y = by0; y <= by1; y++) if (g.off[1] + y * th - over > floor + 2) marks[(y - by0) * wide + x - bx0] = 0;
        }
        for (let i = 0; i < size; i++) {
          if (!marks[i]) continue;
          if ((n + 1) * 8 > this.tiles.length) { const more = new Float32Array(this.tiles.length * 2); more.set(this.tiles); this.tiles = more; }
          const t = this.tiles, o = n++ * 8;
          t[o] = g.off[0]; t[o + 1] = g.off[1]; t[o + 2] = g.code; t[o + 3] = c;
          t[o + 4] = (bx0 + i % wide) * coat.across; t[o + 5] = (by0 + Math.floor(i / wide)) * (TILE / coat.across);
        }
      }
    });
    return n;
  }

  /** Every stroke of the board, worked out on the graphics card into `set`; how many cells that was. */
  layStrokes(set) {
    const gl = this.gl, [W, H] = this.board;
    const tiles = this.tilesFor(), total = tiles * TILE;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.tiles.subarray(0, tiles * 8), gl.STREAM_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, set.buf);
    if (total > set.room) {
      set.room = Math.ceil(total * 1.3);
      gl.bufferData(gl.ARRAY_BUFFER, set.room * STROKE_BYTES, gl.DYNAMIC_COPY);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const p = this.lay, U = p.at;
    gl.useProgram(p);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uLayer'), 2);
    gl.uniform2i(U('uSize'), this.hidden.width, this.hidden.height);
    gl.uniform2f(U('uView'), W, H);
    gl.uniform1f(U('uPx'), this.fine);
    // (a place's size is the world's, but only within reason: far out, sky
    // cut up as fine as that would be noise)
    gl.uniform1f(U('uPlace'), 4 ** Math.floor(Math.log2(set.zoom) / 2 + 0.7) / set.zoom);
    gl.bindVertexArray(this.tileVao);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, set.buf);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArraysInstanced(gl.POINTS, 0, TILE, tiles);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    return total;
  }

  /** Over all that, with its root there on the page. */
  drawThePlant(plant, reveal, [ax, ay], s) {
    const gl = this.gl, sk = this.sketch, P = this.pen.at;
    const { settled, fresh, live, liveClock } = this.plant.of(plant, reveal);
    gl.uniform2f(P('uOff'), ax, ay);
    gl.uniform2f(P('uScale'), s, -s);
    gl.uniform1f(P('uWide'), s);
    gl.uniform1i(P('uSeg'), 9);
    // at night the plant goes over less than the world does
    const n = sk.nightness || 0;
    gl.uniform3f(P('uTint'), 1 - 0.13 * n, 1 - 0.15 * n, 1 - 0.02 * n);
    gl.bindVertexArray(this.plantVao);
    const draw = (buf, data, dirty, clock) => {
      if (!data || !data.length) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (dirty) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (let i = 0; i < 4; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
      gl.uniform1f(P('uClock'), clock);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 20, data.length / FLOATS);
    };
    draw(this.plantBuf, settled, fresh || this.settledIn !== settled, 1e6);
    this.settledIn = settled;
    draw(this.liveBuf, live, this.liveIn !== live, liveClock);
    this.liveIn = live;
  }
}

