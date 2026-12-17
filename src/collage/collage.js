// Collage: the scene cut out of paper and stuck down.
//
// The pieces are cut to the flat picture (the illustrated look's, drawn out of
// sight): every thing in it is its own piece of paper (every tree, every
// stone, a few rows of ground torn as one strip), numbered in the order it is
// stuck down, so the nearer lies on top and throws its shadow on the one
// under it. Within a thing, every run of one ink is one piece. Cut edges are
// snipped, runs of straight cuts at slightly turning angles; every sheet has
// a tooth that catches the lamp. Its lines are not drawn at all: a collage has no
// outlines, only edges where one sheet stops and the next shows.
//
// Most edges are cut with scissors, and some stretches are torn by hand. A cut
// edge has no white: it is a shadow on the sheet under it and a hairline of
// light along its own thickness. A torn one shows the white core of the paper,
// in patches. The upper sheet is the nearer, which in a picture of land is the
// one lower down. The plant is cut from stronger paper and stuck on last, over
// everything, a little off the page so that it throws a shadow. The papers
// come from different places: newspaper as it came, newspaper painted over,
// sugar paper, a magazine photograph.

import { unchanged, adapt } from '../gl/still.js';
import { recolourer, SWATCHES, anchorLinear } from '../flat/swatch.js';

// which papers it is cut from: ?paper=news, noir or kraft (flat/swatch.js)
const PAPER = (() => {
  const asked = 'collage-' + new URLSearchParams(globalThis.location?.search || '').get('paper');
  return SWATCHES[asked] ? asked : 'collage-news';
})();
import { Renderer2D } from '../flat/renderer2d.js';
import { buildFlatPlant } from '../flat/plant2d.js';
import { drawPlantLive, outlineOf } from '../flat/paint.js';
import { FLOWER_KINDS, paperFlower } from './paperflower.js';

/**
 * The plant is folded, not cut flat: origami. Every shape is split into the
 * facets it would be folded into, and each facet is filled with how much
 * light it catches, as a grey, on a sheet of its own; the shader multiplies
 * the paper by that. A stem is a strip folded once down its length, so it
 * has a lit side and a shaded side, and which is which turns at every bend.
 * A petal or a leaf has a crease down its middle. A round thing (a bud, a
 * flower's eye) is a little folded pyramid.
 */
const FOLD_LIGHT = (() => {
  const l = Math.hypot(-0.45, 0.55, 0.7);
  return [-0.45 / l, 0.55 / l, 0.7 / l];
})();
const TILT = 0.75;
function facetGrey(nx, ny) {
  const l = Math.hypot(nx * TILT, ny * TILT, 1);
  const lit = (nx * TILT * FOLD_LIGHT[0] + ny * TILT * FOLD_LIGHT[1] + FOLD_LIGHT[2]) / l;
  const g = Math.round(Math.max(0, Math.min(1, lit)) * 255);
  return `rgb(${g},${g},${g})`;
}
function drawFolds(ctx, shapes, px = 1) {
  for (const s of shapes) {
    if (s.type === 'band') {
      // a stem is a flat strip of paper: folded down its length it read as a
      // different thing from the paper around it
      ctx.fillStyle = facetGrey(0, 0);
      ctx.beginPath();
      const o = outlineOf(s);
      ctx.moveTo(o[0].x, o[0].y);
      for (let j = 1; j < o.length; j++) ctx.lineTo(o[j].x, o[j].y);
      ctx.closePath();
      ctx.fill();
      continue;
    } else if (s.type === 'band-folded') {
      const p = s.pts;
      for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i], b = p[i + 1];
        const tx = b.x - a.x, ty = b.y - a.y;
        const tl = Math.hypot(tx, ty) || 1;
        const px = -ty / tl, py = tx / tl;
        for (const side of [1, -1]) {
          const wa = side > 0 ? a.l : a.r, wb = side > 0 ? b.l : b.r;
          ctx.fillStyle = facetGrey(px * side, py * side);
          ctx.beginPath();
          ctx.moveTo(a.x - tx / tl * 0.3, a.y - ty / tl * 0.3);
          ctx.lineTo(b.x + tx / tl * 0.3, b.y + ty / tl * 0.3);
          ctx.lineTo(b.x + px * side * wb, b.y + py * side * wb);
          ctx.lineTo(a.x + px * side * wa, a.y + py * side * wa);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (s.type === 'disc' && s.r * px < 7) {
      // too small to fold: a dot punched from the sheet, flat
      ctx.fillStyle = facetGrey(0, 0);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.type === 'disc') {
      const n = 8;
      const out = outlineOf(s);
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
        ctx.fillStyle = facetGrey(Math.cos(am), Math.sin(am));
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        const m = out.length;
        for (let j = Math.floor((k / n) * m); j <= Math.ceil(((k + 1) / n) * m); j++) {
          const q = out[j % m];
          ctx.lineTo(q.x, q.y);
        }
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // a crease down the long axis, the two halves folded up towards it
      const pts = outlineOf(s);
      if (!pts || pts.length < 3) continue;
      let cx = 0, cy = 0;
      for (const q of pts) { cx += q.x; cy += q.y; }
      cx /= pts.length; cy /= pts.length;
      let sxx = 0, syy = 0, sxy = 0;
      for (const q of pts) { const dx = q.x - cx, dy = q.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const R = Math.sqrt(Math.max(sxx, syy) / pts.length) * 6 + 10;
      for (const side of [1, -1]) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - ux * R, cy - uy * R);
        ctx.lineTo(cx + ux * R, cy + uy * R);
        ctx.lineTo(cx + ux * R - uy * R * side, cy + uy * R + ux * R * side);
        ctx.lineTo(cx - ux * R - uy * R * side, cy - uy * R + ux * R * side);
        ctx.closePath();
        ctx.clip();
        // each half tilts up towards the crease: its normal leans across, inward
        ctx.fillStyle = facetGrey(uy * side * 0.8, -ux * side * 0.8);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/**
 * How a section arrives. Paper does not grow: a cut-out film is made by laying
 * pieces down one at a time and photographing each. So a new section comes in
 * this many pieces, each laid down whole, held a little off the page until
 * it is pressed down; and a flower or a leaf, which is a symmetrical cut-out,
 * comes folded in half and opens out.
 */
const PIECES = 4;
/**
 * Exposures a second. Everything in the collage is shot this way, not only the
 * plant: the camera's moves, the birds, the waves. Each is moved by hand
 * between exposures, and a camera that glided smoothly over paper that jumped
 * gave the trick away.
 */
const FPS = 8;
/** How much of a section's time its stem takes; the flowers have the rest. */
const STEM_SHARE = 0.6;

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;
uniform sampler2D uNew;    // the piece being laid down now
uniform float uLift;       // how far off the page it still is, 0..1
uniform float uExposure;   // this exposure's light, a hair off the last's
uniform sampler2D uHeads;  // the heads that are opening, drawn flat
uniform sampler2D uFold;   // how much light each facet of the plant catches
uniform sampler2D uHeadFold;
uniform vec4 uHead[3];     // each: the crease's point (xy) and direction (zw), CSS px
uniform vec2 uHeadP[3];    // each: how far turned over (0 flat open, pi folded), and its reach
uniform int uHeadN;
uniform float uHeadLift;    // how far the heads being pasted are still off the page
uniform float uHeadSpin[3]; // how far each is still turned, radians
uniform sampler2D uPlantId; // which piece of the plant, in the order laid (r, g); clear off it
uniform sampler2D uId;     // which piece of paper: its number, in the order stuck down (r, g)
uniform sampler2D uLayer;  // which layer: how fast it moves against the plant (r, g), far range (b)
uniform vec2 uCentre;      // the one point on screen no layer's motion moves, CSS px
uniform vec2 uRes;      // device pixels
uniform float uPx;      // device pixels to a CSS pixel
uniform vec2 uAnchor;   // where the world's origin is on screen at the plant's depth, CSS px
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
float fbm(vec2 p) {
  return vnoise(p) * 0.5 + vnoise(p * 2.03 + 7.1) * 0.25 + vnoise(p * 4.1 + 3.3) * 0.15
    + vnoise(p * 8.3 + 1.7) * 0.1;
}

vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));   // (the sheets go up unflipped, top row first)
}
vec2 hash22(vec2 p) { return vec2(hash21(p), hash21(p + 17.31)); }
/**
 * A displacement that is straight between its points and turns at them: what
 * scissors do. A cut is a run of short straight snips, each at a slightly
 * different angle, never a smooth curve.
 */
vec2 snips(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return mix(mix(hash22(i), hash22(i + vec2(1.0, 0.0)), f.x),
             mix(hash22(i + vec2(0.0, 1.0)), hash22(i + vec2(1.0, 1.0)), f.x), f.y) - 0.5;
}
/** The piece of the plant at p: its number, or -1 off the plant. */
float plantIdAt(vec2 p) {
  vec4 m = texture(uPlantId, uvAt(p));
  if (m.a < 0.5) return -1.0;
  return floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5);
}
/** The piece of paper at p: its number (0 is the sky, the board itself). */
float idAt(vec2 p) {
  vec4 m = texture(uId, uvAt(p));
  return floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5);
}
/**
 * The world's ink at p (CSS px from top left). An edge in the sketch is
 * antialiased, and a pixel half of one ink and half of another is a third
 * piece one pixel wide: so a colour no neighbour shares gives way to one that
 * a neighbour does.
 */
vec3 worldAt(vec2 p) {
  vec3 c = texture(uWorld, uvAt(p)).rgb;
  vec3 a = texture(uWorld, uvAt(p + vec2(1.0, 0.0))).rgb;
  vec3 b = texture(uWorld, uvAt(p + vec2(0.0, 1.0))).rgb;
  vec3 d = texture(uWorld, uvAt(p - vec2(1.0, 0.0))).rgb;
  vec3 e = texture(uWorld, uvAt(p - vec2(0.0, 1.0))).rgb;
  float t = 0.02;
  if (distance(c, a) < t || distance(c, b) < t || distance(c, d) < t || distance(c, e) < t) return c;
  if (distance(a, d) < t) return a;
  if (distance(b, e) < t) return b;
  return distance(c, a) < distance(c, b) ? a : b;
}
vec4 plantAt(vec2 p) {
  vec4 c = texture(uPlant, uvAt(p));
  if (c.a < 0.5) return vec4(0.0);
  return vec4(c.rgb / max(c.a, 1e-3), 1.0);
}
/** How much of this pixel the sheet covers, smoothly: for the plant's edges. */
float coverOf(sampler2D sh, vec2 q) { return smoothstep(0.2, 0.8, texture(sh, uvAt(q)).a); }
/** The sheet's colour at q, from wherever it is solid nearby: so an edge pixel has the piece's own colour. */
vec3 solidColour(sampler2D sh, vec2 q) {
  vec4 c = texture(sh, uvAt(q));
  if (c.a > 0.85) return c.rgb / c.a;
  vec3 acc = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 8; i++) {
    float b = float(i) * 0.7854;
    vec4 n = texture(sh, uvAt(q + vec2(cos(b), sin(b)) * 1.2));
    if (n.a > 0.85) { acc += n.rgb / n.a; w += 1.0; }
  }
  return w > 0.0 ? acc / w : c.rgb / max(c.a, 1e-3);
}

/**
 * Which piece a colour is. Coarse on purpose: the sketch shades a field in
 * five greens a few percent apart, and five strips of near-identical paper
 * torn and laid edge to edge are a scribble, not a meadow.
 */
float keyOf(vec3 c) {
  vec3 q = floor(sqrt(c) * 11.0 + 0.5);
  return q.r + q.g * 12.0 + q.b * 144.0;
}

/**
 * How torn the edges are here. Most of a collage is cut with scissors; a
 * stretch of it here and there is torn by hand. Not per piece: the same piece
 * is cut along one side and torn along another, as real ones are.
 */
float tornness(vec2 a) { return smoothstep(0.50, 0.64, fbm(a * 0.0042 + 50.0)); }

/** How fast the layer at p moves on screen, against the plant's own. */
float speedAt(vec2 p) {
  vec4 m = texture(uLayer, uvAt(p));
  return (floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5)) / 65535.0 * 4.0;
}
/** Where a layer moving at that speed has the world's origin: its paper is pinned there. */
vec2 anchorOf(float k) { return uCentre + k * (uAnchor - uCentre); }

/** Where a point is taken to lie, for deciding which piece it is on. */
vec2 warp(vec2 p, vec2 anc) {
  vec2 a = p - anc;
  // scissors: a slow wander, never a ruled line, and cut in straight snips
  vec2 w = (vec2(vnoise(a * 0.035 + 11.0), vnoise(a * 0.035 + 37.0)) - 0.5) * 2.6
    + snips(a / 13.0) * 4.2;
  // a tear: wanders a long way, and is ragged close to
  float t = tornness(a);
  vec2 big = vec2(fbm(a * 0.03 + 3.0), fbm(a * 0.03 + 17.0)) - 0.5;
  vec2 fine = vec2(vnoise(a * 0.55 + 5.0), vnoise(a * 0.55 + 29.0)) - 0.5;
  return p + w + t * (big * 9.0 + fine * 2.0);
}
vec2 cut(vec2 p) {
  vec2 a = p - uAnchor;
  return p + (vec2(vnoise(a * 0.04 + 11.0), vnoise(a * 0.04 + 37.0)) - 0.5) * 2.2;
}

/**
 * Paper of a colour: dyed, not lit. Less chroma, a warm cast, no true white
 * and no true black, every sheet a little off its neighbour.
 */
vec3 paper(vec3 c, float key, float strong) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, mix(0.86, 0.96, strong));
  c *= vec3(1.0, 0.972, 0.915);
  c = mix(vec3(0.115, 0.10, 0.10), vec3(0.955, 0.93, 0.875), c);
  float lot = hash21(vec2(key, 41.0)) - 0.5;
  return clamp(c * (1.0 + lot * 0.07), 0.0, 1.0);
}

float grain(vec2 a, float key) {
  float fib = fbm(a * vec2(0.9, 0.45) + key * 3.1) - 0.5;
  float fleck = smoothstep(0.86, 0.95, hash21(floor(a * 0.9) + key));
  return 1.0 + fib * 0.07 - fleck * 0.06;
}

vec2 rot(vec2 q, float a) { float s = sin(a), c = cos(a); return vec2(c * q.x - s * q.y, s * q.x + c * q.y); }

/**
 * A newspaper page, as ink coverage 0..1: columns of body type with ragged
 * paragraph ends, a headline now and then, a halftone photograph now and then,
 * and a rule between some of the columns.
 */
float newsprint(vec2 q, float seed) {
  float colW = 54.0, gut = 6.0;
  float ci = floor(q.x / (colW + gut));
  float cx = q.x - ci * (colW + gut);
  if (cx > colW) return step(abs(cx - colW - gut * 0.5), 0.4) * step(0.55, hash21(vec2(ci, seed))) * 0.7;
  float bh = 84.0;
  float bi = floor((q.y + hash21(vec2(ci, seed + 3.0)) * bh) / bh);
  float by = q.y + hash21(vec2(ci, seed + 3.0)) * bh - bi * bh;
  float h = hash21(vec2(ci * 7.1 + bi, seed));
  if (h < 0.07) {
    // a photograph: a picture of nothing in particular, screened
    float img = smoothstep(0.2, 0.8, fbm(q * 0.05 + vec2(ci, bi) * 5.3 + seed));
    vec2 g = fract(rot(q, 0.785) / 1.6) - 0.5;
    float dotc = smoothstep(0.08, 0.0, length(g) - sqrt(1.0 - img) * 0.5);
    return dotc * 0.55 * step(3.0, by) * step(by, bh - 30.0);
  }
  if (h < 0.15 && by < 20.0) {
    // a headline: two lines of heavy type
    float lh = 8.0;
    float row = floor(by / lh);
    float f = fract(by / lh);
    float inRow = step(0.12, f) * step(f, 0.82);
    float glyph = step(0.18, hash21(floor(vec2(cx / 3.0, row + bi * 9.0)) + seed));
    float word = step(0.22, vnoise(vec2(cx * 0.085, row * 5.0 + bi + seed)));
    float len = step(cx, colW * (0.45 + 0.55 * hash21(vec2(row, bi + seed))));
    return inRow * glyph * word * len * 0.85;
  }
  // body type
  float lh = 2.9;
  float row = floor(q.y / lh);
  float f = fract(q.y / lh);
  float inRow = step(0.22, f) * step(f, 0.74);
  float glyph = step(0.38, hash21(floor(vec2(cx / 1.05, row)) + seed));
  float word = step(0.26, vnoise(vec2(cx * 0.32, row * 3.7 + seed)));
  float pr = mod(row + floor(hash21(vec2(ci, seed)) * 9.0), 11.0);
  float end = 1.0 - step(10.0, pr) * step(colW * (0.2 + 0.7 * hash21(vec2(floor(row / 11.0), ci + seed))), cx);
  float indent = 1.0 - step(pr, 0.5) * step(cx, 4.0);
  return inRow * glyph * word * end * indent * 0.7;
}

const vec3 NEWS = vec3(0.865, 0.85, 0.80);    // newsprint, a day old
const vec3 NEWS_INK = vec3(0.16, 0.155, 0.165);

/** What each paper was before it was cut up. */
vec3 printOn(vec3 base, vec2 a, float key, float bias, float noNews) {
  float t = fract(hash21(vec2(key, 7.0)) + bias);
  // a field or a sky in newsprint is wallpaper: only the pale and neutral
  // pieces are ever the raw page, and the plant is cut from coloured paper
  t = mix(t, 0.24 + t * 0.76, noNews);
  vec2 q = rot(a, (hash21(vec2(key, 13.0)) - 0.5) * 0.5) + hash21(vec2(key, 5.0)) * 900.0;
  vec3 col;
  if (t < 0.24) {
    // a piece of the newspaper itself, as it came, the colour only hinted at
    float ink = newsprint(q, key);
    vec3 page = mix(NEWS, base, 0.16) * grain(q, key);
    col = mix(page, NEWS_INK, ink * 0.62);
  } else if (t < 0.62) {
    // newspaper painted over: a wash of colour, the print showing through it,
    // heavier where the brush went twice
    float ink = newsprint(q, key + 1.0);
    float brush = fbm(rot(q, 0.4) * vec2(0.012, 0.09) + key) - 0.5;
    col = base * (1.0 + brush * 0.16) * (1.0 - ink * 0.13) * grain(q, key);
  } else if (t < 0.84) {
    // sugar paper: no print, only its own coarse fibre and a mottle in the dye
    float m = fbm(q * 0.025 + key) - 0.5;
    float f = fbm(q * vec2(0.35, 0.18) + key) - 0.5;
    col = base * (1.0 + m * 0.10 + f * 0.08) * grain(q, key);
  } else {
    // a magazine photograph: the colour in a fine screen, blotched
    vec2 g = fract(rot(q, 0.26) / 2.5) - 0.5;
    float b = fbm(q * 0.022 + key) - 0.5;
    float dotc = smoothstep(0.36, 0.28, length(g));
    col = mix(base * 1.06, base * 0.72, dotc * 0.35) * (1.0 + b * 0.22);
  }
  return col;
}

/**
 * Origami: the paper times the light its facet catches, and a fine line where
 * two facets meet, which is the crease. A flat facet (facing the viewer)
 * catches FLAT, and is left as it is.
 */
const float FLAT = 0.70;
vec3 folded(vec3 c, sampler2D fs, vec2 q) {
  // (flat now: folded facets read as a thing rendered in 3D, not as paper
  // stuck down; the pieces' own shadows and edges carry it)
  if (true) return c;
  float f = texture(fs, uvAt(q)).r;
  float fx = texture(fs, uvAt(q + vec2(0.8, 0.0))).r;
  float fy = texture(fs, uvAt(q + vec2(0.0, 0.8))).r;
  float shade = clamp(mix(1.0, f / FLAT, 0.9), 0.5, 1.3);
  float crease = smoothstep(0.03, 0.10, max(abs(fx - f), abs(fy - f)));
  return c * shade * (1.0 - crease * 0.14);
}

/**
 * The torn edge of a piece of the plant: near its rim, in stretches, the
 * white core of the sheet shows where it was torn rather than cut, its width
 * wandering and its outer edge loose fibre. 1 on that white, 0 elsewhere.
 */
float tornRim(sampler2D sh, vec2 q, vec2 a) {
  float spots = smoothstep(0.5, 0.68, fbm(a * 0.07 + 41.0));
  float w = (0.5 + 1.1 * fbm(a * 0.16 + 9.0)) * spots;
  if (w < 0.25) return 0.0;
  // only on a piece with body to it: a strip thinner than the tear would be
  // all white, so on a thin stem it stays cut
  float body = 0.0;
  for (int i = 0; i < 4; i++) {
    float b = float(i) * 1.5708 + 0.4;
    body += texture(sh, uvAt(q + vec2(cos(b), sin(b)) * 3.5)).a;
  }
  if (body < 3.5) return 0.0;
  float fib = (vnoise(a * 2.2) - 0.5) * 0.9;
  float nearEdge = 0.0;
  for (int i = 0; i < 8; i++) {
    float b = float(i) * 0.7854;
    if (texture(sh, uvAt(q + vec2(cos(b), sin(b)) * max(0.6, w + fib))).a < 0.5) nearEdge = 1.0;
  }
  return nearEdge;
}

const vec3 BOARD = vec3(0.90, 0.865, 0.79);   // what it is all stuck down on
const vec3 CORE = vec3(0.965, 0.955, 0.925);  // the inside of a sheet, where it tears
const vec2 LIGHT = vec2(-0.55, -0.835);        // towards the lamp, on the page (y down)

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  // Every layer's paper is pinned to that layer. The edges use a softened
  // version, an average over the neighbourhood, so a tear does not jump where
  // one layer gives way to another.
  float kHere = speedAt(p);
  float kSoft = 0.0;
  for (int i = 0; i < 6; i++) {
    float b = float(i) * 1.0472;
    kSoft += speedAt(p + vec2(cos(b), sin(b)) * 9.0);
  }
  kSoft = (kSoft + kHere * 2.0) / 8.0;
  vec2 ancW = anchorOf(kSoft);
  vec2 a = p - anchorOf(kHere);                 // this piece's own paper
  vec2 aw = p - ancW;                           // its edges
  vec2 ap = p - uAnchor;                        // the plant's

  // ---- the world ----
  // Where this point is taken to lie: the scissors' wander, found once here,
  // and the same shift for everything looked at round it.
  vec2 wq = warp(p, ancW);
  vec2 sh = wq - p;
  vec3 wc = worldAt(wq);
  float wk = keyOf(wc);
  float me = idAt(wq);
  vec3 base = paper(wc, wk + me * 0.37, 0.0);

  // Which pieces may be the raw newspaper: those near its own colour, the
  // greys and beiges. Decided by the colour, so a piece is one paper all over.
  float sat = (max(wc.r, max(wc.g, wc.b)) - min(wc.r, min(wc.g, wc.b))) / max(1e-3, max(wc.r, max(wc.g, wc.b)));
  float big = step(0.32, sat);
  vec3 col = printOn(base, a, wk, 0.0, big);
  // the sky is the board itself: one plain sheet, nothing printed on it
  if (me < 0.5) col = base;
  // The far range is always the newspaper, whatever its colour: one layer of
  // every place cut from the same paper, which is how a collage is planned
  // rather than chanced. A little more of its colour is left in, so its lit
  // and shaded faces still read.
  if (texture(uLayer, uvAt(wq)).b > 0.5) {
    vec2 q = rot(a, (hash21(vec2(wk, 13.0)) - 0.5) * 0.5) + hash21(vec2(wk, 5.0)) * 900.0;
    vec3 page = mix(NEWS, base, 0.34) * grain(q, wk);
    col = mix(page, NEWS_INK, newsprint(q, wk) * 0.6);
  }

  // The paper's tooth, lit from the upper left: a sheet is not flat, its
  // fibres stand up and catch the light on one side. Each piece its own sheet.
  {
    vec2 g = rot(a, hash21(vec2(me, 3.0)) * 3.0) + me * 13.7;
    // (felted, not woven: a cloudy mottle and short fibres every way, no grain)
    vec2 g2 = g - LIGHT * 0.8;
    float h0 = fbm(g * 0.6) * 0.75 + vnoise(rot(g, 1.1) * vec2(0.35, 2.2)) * 0.12 + vnoise(rot(g, -0.6) * vec2(0.35, 2.2)) * 0.13;
    float h1 = fbm(g2 * 0.6) * 0.75 + vnoise(rot(g2, 1.1) * vec2(0.35, 2.2)) * 0.12 + vnoise(rot(g2, -0.6) * vec2(0.35, 2.2)) * 0.13;
    col *= 1.0 + (h1 - h0) * 0.45 + (fbm(g * 0.03) - 0.5) * 0.06;
  }

  // Its shadow: every sheet over this one throws one, down and to the right
  // of it, as long as that sheet stands off the page (which is not the same
  // all along it: glue is not spread evenly).
  float lift = 0.7 + 0.9 * vnoise(p * 0.03 + 5.0);
  float shade = 0.0;
  for (int i = 1; i <= 7; i++) {
    float s = float(i) * 1.25 * lift;
    vec2 j = (hash22(floor(p * 0.5) + float(i)) - 0.5) * s * 0.6;
    vec2 q = wq + LIGHT * s + j;
    float o = idAt(q);
    shade = max(shade, step(me + 0.5, o) * (1.0 - float(i - 1) / 7.0));
  }
  col *= 1.0 - shade * 0.34;
  // and right at the foot of it, where the two sheets touch, darker still
  float touch = 0.0;
  for (int i = 0; i < 8; i++) {
    float b = float(i) * 0.7854;
    if (idAt(wq + vec2(cos(b), sin(b)) * 1.3) > me) touch += 1.0;
  }
  col *= 1.0 - smoothstep(0.0, 4.0, touch) * 0.16;

  // This sheet's own edge, where it lies over another: how near, and which
  // way it faces. Cut, it catches the light along its thickness on the side
  // facing the lamp and is a hairline darker on the far side. Torn, the white
  // core of the sheet shows, in patches, its outer edge loose fibre.
  float edge = 99.0, otherInk = 0.0;
  vec2 edir = vec2(0.0);
  for (int r = 1; r <= 4; r++) {
    float fr = float(r) * 0.95;
    for (int i = 0; i < 8; i++) {
      float b = float(i) * 0.7854;
      vec2 d = vec2(cos(b), sin(b));
      // (and still under a little further on: one pixel of a blended number,
      // where a sheet's edge was smoothed, is not a piece)
      if (idAt(wq + d * fr) < me && idAt(wq + d * (fr + 1.6)) < me && fr < edge) {
        edge = fr; edir = d;
        otherInk = step(0.5, abs(keyOf(texture(uWorld, uvAt(wq + d * (fr + 1.6))).rgb) - wk));
      }
    }
  }
  float rim = 1.0 - smoothstep(0.6, 1.8, edge);
  float facing = dot(edir, LIGHT);
  float tw = tornness(aw);
  col *= 1.0 + rim * (1.0 - tw) * (facing > 0.0 ? 0.10 * facing : 0.07 * facing);
  // cut, a thin line of the paper's white core shows all along the edge, its
  // width wandering with the hand, here and there gone
  // (over a piece of its own colour the white is all there is to tell them
  // apart, and every tree of a wood edged in it was a page of white rings:
  // there it is left to the shadow)
  float rw = (0.35 + 0.5 * vnoise(aw * 0.08 + 13.0)) * smoothstep(0.42, 0.55, vnoise(aw * 0.03 + 2.0)) * otherInk;
  float cutWhite = (1.0 - smoothstep(rw - 0.25, rw + 0.25, edge - 0.5)) * step(edge, 90.0) * step(0.1, rw);
  col = mix(col, mix(CORE, base, 0.1), cutWhite * 0.85);
  // (torn only now and then: with every tree a piece, a white rim on every edge was a page of cracks)
  float spots = smoothstep(0.5, 0.66, fbm(aw * 0.05 + 21.0)) * step(0.62, hash21(vec2(me, 77.0)));
  float w = (0.5 + 2.2 * pow(fbm(aw * 0.09 + 7.0), 1.5)) * spots * tw;
  float fibre = (vnoise(aw * vec2(2.4, 1.1)) - 0.5) * 1.4 + (vnoise(aw * 5.0) - 0.5) * 0.6;
  float core = (1.0 - smoothstep(w - 0.5, w + 0.3, edge - 0.5 + fibre)) * step(edge, 90.0);
  col = mix(col, mix(CORE, base, 0.12) * (0.95 + 0.05 * vnoise(aw * 1.7)), core * step(0.15, w));

  // ---- the plant: cut out and stuck on top ----
  vec2 cp = cut(p);
  vec4 pc = plantAt(cp);
  float held = pc.a;
  // its shadow: it stands off the page on a pad of glue, lit from the upper left
  float ps = 0.0, pt = 0.0, pn = 0.0;
  float lo = 1.0 + uLift * 2.6;
  for (int i = 0; i < 8; i++) {
    float b = float(i) * 0.7854;
    vec2 o = vec2(cos(b), sin(b));
    ps += plantAt(cut(p + vec2(-3.4, -4.4) + o * 3.0)).a;
    pt += plantAt(cut(p + vec2(-1.2, -1.6) + o * 0.9)).a;
    // the piece in the hand: its shadow further off and softer the higher it is
    pn += texture(uNew, uvAt(cut(p + vec2(-3.4, -4.4) * lo + o * 3.0 * lo))).a;
  }
  vec4 nw = texture(uNew, uvAt(cp));
  float newHere = step(0.5, nw.a);
  col *= 1.0 - (ps / 8.0 * 0.34 + pt / 8.0 * 0.16) * (1.0 - held);
  float pcov = coverOf(uPlant, cp);
  if (pcov > 0.01) {
    vec3 under = col;
    vec3 prgb = solidColour(uPlant, cp);
    float pk = keyOf(prgb);
    vec3 pcol = printOn(paper(prgb, pk, 1.0), ap, pk, 0.45, 1.0);
    // One piece over another. The upper one's edge is cut: a thin white line
    // of the paper's core all round it, its width wandering as a hand-cut
    // edge does, now and then nearly gone. The lower one has the upper's
    // shadow, close and soft.
    float mine = plantIdAt(cp);
    float rimW = 0.4 + 0.6 * vnoise(ap * 0.09 + 3.0) - 0.3 * smoothstep(0.6, 0.85, vnoise(ap * 0.04 + 8.0));
    // (a speck, the seeds in a flower's eye, is too small to have been cut round)
    float body = 0.0;
    for (int i = 0; i < 8; i++) {
      float b = float(i) * 0.7854 + 0.39;
      body += step(abs(plantIdAt(cp + vec2(cos(b), sin(b)) * 2.6) - mine), 0.5);
    }
    rimW *= step(2.5, body);
    float rimD = 99.0, beneath = 0.0;
    for (int r = 1; r <= 3; r++) {
      float fr = float(r) * 0.75;
      for (int i = 0; i < 8; i++) {
        float b = float(i) * 0.7854;
        vec2 d = vec2(cos(b), sin(b));
        float o = plantIdAt(cp + d * fr);
        // (a pinhole in the piece is not an edge that was cut)
        if (o < mine && plantIdAt(cp + d * (fr + 2.2)) < mine) rimD = min(rimD, fr);
        if (o > mine) beneath = max(beneath, (1.0 - fr / 3.0) * (dot(d, LIGHT) > -0.2 ? 1.0 : 0.4));
      }
    }
    pcol *= 1.0 - beneath * 0.22;
    float whiteRim = 1.0 - smoothstep(rimW - 0.25, rimW + 0.25, rimD);
    pcol = mix(pcol, CORE * (0.94 + 0.06 * vnoise(ap * 1.3)), whiteRim * 0.95);
    col = folded(pcol, uFold, cp);
    // torn, in places: the white of the sheet along the edge
    col = mix(col, CORE * (0.93 + 0.07 * vnoise(ap * 1.7)), tornRim(uPlant, cp, ap) * 0.92);
    col = mix(under, col, pcov);
  }
  // The piece in hand, opening: over everything, its shadow cast on whatever
  // it is held above, further off and softer the higher it is.
  col *= 1.0 - (pn / 8.0) * 0.34 * (0.35 + 0.65 * uLift) * (1.0 - newHere);
  float ncov = coverOf(uNew, cp);
  if (ncov > 0.01) {
    vec3 under = col;
    vec3 nrgb = solidColour(uNew, cp);
    float nk = keyOf(nrgb);
    col = folded(printOn(paper(nrgb, nk, 1.0), ap, nk, 0.45, 1.0) * (1.0 + uLift * 0.06), uFold, cp);
    col = mix(col, CORE * (0.93 + 0.07 * vnoise(ap * 1.7)), tornRim(uNew, cp, ap) * 0.92);
    col = mix(under, col, ncov);
  }

  // ---- heads being pasted down: over everything, with their own shadow ----
  {
    float hl = uHeadLift;
    float hsd = 0.0;
    float lo2 = 1.0 + hl * 3.0;
    for (int i = 0; i < 8; i++) {
      float b = float(i) * 0.7854;
      vec2 o = vec2(cos(b), sin(b));
      hsd += texture(uHeads, uvAt(p + vec2(-3.4, -4.4) * lo2 + o * 3.0 * lo2)).a;
    }
    float hcov = coverOf(uHeads, cut(p));
    col *= 1.0 - (hsd / 8.0) * (0.28 + 0.14 * hl) * (1.0 - hcov);
    if (hcov > 0.01) {
      vec3 rgb = solidColour(uHeads, cut(p));
      float hk = keyOf(rgb);
      col = mix(col, folded(printOn(paper(rgb, hk, 1.0), ap, hk, 0.45, 1.0), uHeadFold, p) * (1.0 + hl * 0.07), hcov);
    }
  }

  // the whole board photographed: glue cockle, and the window's fall-off
  vec2 uv = p * uPx / uRes;
  col *= 0.985 + 0.03 * (fbm(p * 0.006) - 0.5);
  col *= 1.03 - 0.03 * uv.x - 0.05 * uv.y;
  col *= 1.0 - 0.16 * pow(clamp(length(uv - 0.5) * 1.25, 0.0, 1.0), 2.6);
  outColour = vec4(clamp(col * uExposure, 0.0, 1.0), 1.0);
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

/** A closed outline as a path. */
function polyPath(pts) {
  const p = new Path2D();
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
  p.closePath();
  return p;
}

const canvasOf = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h)
  : Object.assign(document.createElement('canvas'), { width: w, height: h }));

/**
 * The flat picture, drawn as the pieces are to be cut: the world on one sheet,
 * the plant alone on a clear one, and no lines.
 */
class Sketch extends Renderer2D {
  constructor(canvas) {
    super(canvas);
    // cut from its own papers, not the place's inks (flat/swatch.js)
    this.recolour = recolourer(PAPER);
    this.line = 'rgba(0,0,0,0)';
    // the growing tip is a sprout, two small leaves, and not a bud
    this.plantOpts = { tip: 'sprout' };
    // cut paper is one colour all over: no pattern marked on it, and no
    // shaded half (a second, darker tone inside a piece read as a bevel)
    this.plantMarks = false;
  }

  plantColour(ink, over) { return this.plantId ? this.plantId(over) : super.plantColour(ink, 0); }

  /**
   * The board does not have depth. Everything on it is glued to one sheet, so
   * when the camera climbs or pulls back, all of it has to move together; a
   * far range that slid more slowly than the ground in front of it was the
   * picture coming apart into layers.
   *
   * So the eye never moves. It stays where it was at the start, at the floor
   * and at zoom 1, and the camera's travel is done to the picture instead: a
   * rise is a shift of the whole image (folded into the tilt, which every
   * layer takes the same), and a zoom is a longer lens from the same spot,
   * which scales every layer alike. In the plant's own plane this is exactly
   * the camera it was, so the plant does not move at all.
   */
  lens(cam) {
    const real = super.lens(cam);
    const ref = super.lens({ x: cam.x, y: -1e9, zoom: 1 });
    return {
      F: ref.F * real.zoom,
      zoom: real.zoom,
      dist: ref.dist,
      ex: real.ex,
      ey: ref.ey,
      lookY: real.lookY,
      tilt: real.tilt - (real.ey - ref.ey) * real.zoom,
    };
  }

  render(plant, cam, time, sections, reveal = null) {
    // Laid down in pieces. The growth is held at whole steps: everything up to
    // the last step is the plant, and the step's new piece is drawn on a sheet
    // of its own, held off the page until it is pressed down.
    this.lift = 0;
    let now = null;
    let prev = null;
    let u = 1;
    // Shot an exposure at a time, as cut-out animation is: the picture holds
    // for an eighth of a second and then jumps. Smooth motion is what a
    // computer does; paper moved by hand between exposures moves like this.
    this.frameNo = 0;
    if (reveal && reveal.progress < 1) {
      const held = Math.round((this.growMs || 4400) / 1000 * FPS);
      this.frameNo = Math.floor(reveal.progress * held);
      reveal = { ...reveal, progress: this.frameNo / held };
    }
    // The stem is laid in the first part of the time, and the rest is the
    // flowers': a paper flower is put together a petal at a time after the
    // piece of stem it sits on is down, and needs the time for each petal to
    // be seen pressed down.
    const raw = reveal ? reveal.progress : 1;
    const stemP = Math.min(1, raw / STEM_SHARE);
    if (reveal) {
      const f = stemP * PIECES;
      const k = Math.min(PIECES, Math.floor(f) + 1);
      u = stemP >= 1 ? 1 : Math.min(1, (f - (k - 1)) / 0.75);
      now = { ...reveal, progress: k / PIECES };
      prev = { ...reveal, progress: (k - 1) / PIECES };
      this.lift = 1 - u * u * (3 - 2 * u);
    }
    // Heads open on their own clock, as the stem reaches them, and are drawn
    // apart from the rest while they do: everything else is built from a plant
    // that does not have them yet.
    const opening = [];
    if (reveal && reveal.progress < 1) {
      const section = plant.sections.find((sc) => sc.step === reveal.step);
      if (section) {
        const k = stemP * section.steps;
        // how far the stem has really got: the pieces are laid whole, and a
        // head is not put down before the piece of stem it sits on
        const laid = (now ? now.progress : 1) * section.steps;
        const keep = [];
        for (const node of section.nodes) {
          if (node.k > laid + 1e-6) continue;
          let open;
          if (FLOWER_KINDS.has(node.kind)) {
            // from when the piece of stem it sits on is laid, to just before the end
            const piece = Math.max(1, Math.ceil((node.k / section.steps) * PIECES - 1e-6));
            const appear = ((piece - 1) / PIECES) * STEM_SHARE;
            open = Math.min(1, Math.max(0, (raw - appear) / (0.96 - appear)));
          } else {
            // pasted over a step and a half of the growth, and done by its end
            const dur = 1.5;
            const start = Math.min(node.k, section.steps - dur);
            open = Math.min(1, Math.max(0, (k - start) / dur));
          }
          if (open >= 1) keep.push(node);
          else opening.push({ section, node, open });
        }
        plant = { ...plant, sections: plant.sections.map((sc) => (sc === section ? { ...sc, nodes: keep } : sc)) };
      }
    }
    this.resize();
    this.ensureWorld();
    // The growing part is kept between frames by how far it has got, and that
    // is now held at whole steps; but which heads it has changes within a step,
    // as each finishes opening. Kept, a head that had just opened was missing
    // until the next step.
    if (reveal) this.plantKey = null;
    // The flowers are not cut with the plant: each is made of paper petals
    // and stuck on after it (paperflower.js). The plant is built without them.
    const bare = { ...plant, sections: plant.sections.map((sc) => ({ ...sc, nodes: sc.nodes.filter((n) => !FLOWER_KINDS.has(n.kind)) })) };
    const flowers = [];
    for (const sc of plant.sections) for (const n of sc.nodes) if (FLOWER_KINDS.has(n.kind)) flowers.push({ section: sc, node: n });
    this.ensurePlant(bare, now);
    const v = this.view(cam, time);
    const s0 = v.s(0);
    this.anchor = [v.X(0, s0), v.Y(0, s0)];
    this.centre = [v.W / 2, v.H / 2 - v.tilt];
    const moving = this.moving.at(time * 0.001, plant, v);
    const ctx = this.ctx;
    // the world, everything in it, in its order: the plant is not in this sheet
    this.drawSky(ctx, v);
    const items = this.world.items;
    let m = 0;
    for (const it of items) {
      while (m < moving.length && moving[m].z < it.z) moving[m++].draw(ctx, v);
      if (!it.sky) it.draw(ctx, v);
    }
    while (m < moving.length) moving[m++].draw(ctx, v);

    // Which layer each pixel belongs to, as how fast that layer moves on the
    // screen against the plant's own (red and green, sixteen bits), and
    // whether it is the far range (blue). Every layer's paper is pinned to its
    // own layer: the far hills' newsprint moves with the far hills, and the
    // sky's does not move at all.
    const lc = this.sheet('layerSheet').getContext('2d');
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.fillStyle = 'rgb(0,0,0)';
    lc.fillRect(0, 0, this.pw, this.ph);
    const world = this.world;
    const own = world.colour;
    let cur = 'rgb(0,0,0)';
    const enc = (z, far) => {
      const q = Math.round(Math.min(0.9999, Math.max(0, (s0 ? v.s(z) / s0 : 0) / 4)) * 65535);
      return `rgb(${q >> 8},${q & 255},${far ? 255 : 0})`;
    };
    // And which piece of paper each pixel is: every thing in the world its own
    // cut-out, numbered in the order it is stuck down, so the later one lies
    // on top and throws its shadow on the earlier. (Pieces used to be found by
    // colour alone, and forty trees of one green were one blob of paper.) The
    // ground is many rows; a few rows together are one torn strip.
    const ic = this.sheet('idSheet').getContext('2d');
    ic.setTransform(1, 0, 0, 1, 0, 0);
    ic.fillStyle = 'rgb(0,0,0)';
    ic.fillRect(0, 0, this.pw, this.ph);
    let nid = 0, band = 0, rows = 0;
    const idCol = (n) => `rgb(${(n >> 8) & 255},${n & 255},0)`;
    const lay = (thing, layerCol, n) => {
      cur = layerCol; thing.draw(lc, v);
      cur = idCol(n); thing.draw(ic, v);
    };
    world.colour = () => cur;
    try {
      m = 0;
      for (const it of items) {
        while (m < moving.length && moving[m].z < it.z) { const mv = moving[m++]; lay(mv, enc(mv.z, false), ++nid); }
        if (it.sky) continue;
        let n;
        if (it.kind === 'ground') { if (rows++ % 6 === 0) band = ++nid; n = band; } else n = ++nid;
        lay(it, enc(it.z, it.kind === 'range'), n);
      }
      while (m < moving.length) { const mv = moving[m++]; lay(mv, enc(mv.z, false), ++nid); }
    } finally {
      world.colour = own;
    }

    // The plant as it is now, but for the piece in hand. (Drawn as it is now,
    // and not as it was a step ago, because a step ago it had a bud on the old
    // tip, and that bud is not there any more.)
    const pc = this.sheet('plantSheet').getContext('2d');
    pc.setTransform(1, 0, 0, 1, 0, 0);
    pc.clearRect(0, 0, this.pw, this.ph);
    this.drawPlant(pc, v);
    // And which piece of the plant each pixel is, numbered in the order they
    // are laid, so the one on top is known: it is the one with the white cut
    // edge, and the one under it has the shadow. (A shaded half is the same
    // piece as its lit one.)
    const pi = this.sheet('plantIdSheet').getContext('2d');
    pi.setTransform(1, 0, 0, 1, 0, 0);
    pi.clearRect(0, 0, this.pw, this.ph);
    let pn = 0;
    this.plantId = (over) => { if (!over) pn++; return `rgb(${(pn >> 8) & 255},${pn & 255},255)`; };
    try { this.drawPlant(pi, v); } finally { this.plantId = null; }
    // then the flowers, petal by petal, each petal a piece of its own
    v.at(pc, 0);
    v.at(pi, 0);
    // (and of a flower being put together, the petals already pressed down:
    // the one in the hand is drawn with the heads, below)
    const inHand = [];
    const being = opening.filter((o) => FLOWER_KINDS.has(o.node.kind)).map((o) => {
      const pieces = this.flowerPieces(plant, o.section, o.node) || [];
      // laid evenly over the opening, the last a little before it ends
      const f = Math.min(1, o.open * 1.12) * pieces.length;
      const laid = Math.min(pieces.length, Math.floor(f));
      if (laid < pieces.length) inHand.push({ piece: pieces[laid], lift: 1 - (f - laid), seed: o.node.seed + laid });
      return { pieces: pieces.slice(0, laid) };
    });
    for (const f of [...flowers.map((g) => ({ pieces: this.flowerPieces(plant, g.section, g.node) })), ...being]) {
      const pieces = f.pieces;
      if (!pieces) continue;
      for (const pc0 of pieces) {
        const path = polyPath(pc0.pts);
        pc.fillStyle = this.plantColour(pc0.ink, 0);
        pc.fill(path);
        pn++;
        pi.fillStyle = `rgb(${(pn >> 8) & 255},${pn & 255},255)`;
        pi.fill(path);
      }
    }
    const colour = (ink, over) => this.plantColour(ink, over);
    const opts = { heavy: 0, line: 0, lineColour: 'rgba(0,0,0,0)', colour, marks: 0 };
    // The pieces are the stem's only. A head is built at a size that depends on
    // how far the stem has got, so the head now less the head a step ago is a
    // ring, and cutting that ring out of the plant left the head hollow.
    const stems = now ? { ...plant, sections: plant.sections.map((sc) => (sc.step === now.step ? { ...sc, nodes: [] } : sc)) } : null;
    const grownNow = now ? buildFlatPlant(stems, now, 'growing', this.plantOpts) : null;
    const grownBefore = now && prev.progress > 0 ? buildFlatPlant(stems, prev, 'growing', this.plantOpts) : null;
    if (now) {
      // the piece, where it will lie, cut out of the plant's sheet
      const cc = this.sheet('cutSheet').getContext('2d');
      cc.setTransform(1, 0, 0, 1, 0, 0);
      cc.globalCompositeOperation = 'source-over';
      cc.clearRect(0, 0, this.pw, this.ph);
      v.at(cc, 0);
      drawPlantLive(cc, grownNow, opts);
      if (grownBefore) {
        cc.globalCompositeOperation = 'destination-out';
        drawPlantLive(cc, grownBefore, opts);
        cc.globalCompositeOperation = 'source-over';
      }
      pc.setTransform(1, 0, 0, 1, 0, 0);
      pc.globalCompositeOperation = 'destination-out';
      pc.drawImage(this.cutSheet, 0, 0);
      pc.globalCompositeOperation = 'source-over';
    }

    // the piece in hand: this step's growth less the last step's
    const nc = this.sheet('newSheet').getContext('2d');
    nc.setTransform(1, 0, 0, 1, 0, 0);
    nc.globalCompositeOperation = 'source-over';
    nc.clearRect(0, 0, this.pw, this.ph);
    if (now) {
      v.at(nc, 0);
      // held in the hand before it is pressed down: a little off where it lands
      if (this.lift > 0) {
        const j = this.lift * 1.4 / Math.max(1e-3, s0);
        nc.translate(Math.sin(this.frameNo * 12.9898) * j, Math.sin(this.frameNo * 78.233) * j);
      }
      drawPlantLive(nc, grownNow, opts);
      if (grownBefore) {
        nc.globalCompositeOperation = 'destination-out';
        drawPlantLive(nc, grownBefore, opts);
        nc.globalCompositeOperation = 'source-over';
      }
    }

    // The heads being put down, on a sheet of their own. Each is a cut-out
    // brought in by hand: held above the page, a little larger for being
    // nearer the eye and turned, it comes in from the side it was picked up
    // from, settles into place and is pressed flat; its shadow, far off and
    // soft while it is held, closes up under it as it lands.
    const hc = this.sheet('headSheet').getContext('2d');
    hc.setTransform(1, 0, 0, 1, 0, 0);
    hc.clearRect(0, 0, this.pw, this.ph);
    this.heads = [];
    this.headLift = 0;
    // A petal in the hand: held over where it goes, a little nearer the eye
    // (so larger), turned and off to one side, its shadow far off and soft;
    // then pressed down. Shot on twos, it is seen held for a frame and then
    // it is down.
    for (const { piece, lift, seed } of inHand) {
      let px = 0, py = 0;
      for (const q of piece.pts) { px += q.x; py += q.y; }
      px /= piece.pts.length; py /= piece.pts.length;
      const side = (seed & 1) ? 1 : -1;
      const k = lift * lift;
      hc.save();
      v.at(hc, 0);
      hc.translate(px - side * k * 10 / s0, py + k * 9 / s0);
      hc.rotate(side * k * 0.35);
      hc.scale(1 + 0.12 * k, 1 + 0.12 * k);
      hc.translate(-px, -py);
      hc.fillStyle = this.plantColour(piece.ink, 0);
      hc.fill(polyPath(piece.pts));
      hc.restore();
      this.headLift = Math.max(this.headLift, lift);
    }
    for (const { section, node, open } of opening.slice(0, 4)) {
      const flower = FLOWER_KINDS.has(node.kind);
      if (flower) continue;
      const shapes = buildFlatPlant({ ...plant, tips: [], sections: [{ ...section, segments: [], nodes: [node] }] }, null, 'all', this.plantOpts);
      const e = 1 - Math.pow(1 - open, 3);
      const away = 1 - e;
      const side = (node.seed & 1) ? 1 : -1;
      const sd = [Math.sin(node.angle), Math.cos(node.angle)];
      const cx = node.x + sd[0] * node.size * 0.5, cy = node.y + sd[1] * node.size * 0.5;
      const sc = 1 + 0.16 * away;
      const place = (c) => {
        v.at(c, 0);
        c.translate(cx - side * away * away * 34 / s0, cy + away * away * 30 / s0);
        c.rotate(side * away * away * 0.45);
        c.scale(sc, sc);
        c.translate(-cx, -cy);
      };
      place(hc);
      drawPlantLive(hc, shapes, opts);
      this.heads.push({ place, shapes });
      this.headLift = Math.max(this.headLift, away);
    }

    // the folds: how much light each facet of the plant catches
    const fc = this.sheet('foldSheet').getContext('2d');
    fc.setTransform(1, 0, 0, 1, 0, 0);
    fc.clearRect(0, 0, this.pw, this.ph);
    v.at(fc, 0);
    const foldKey = `${plant.sections.length}|${now ? now.step + ':' + now.progress : '-'}|${opening.length}`;
    if (this.foldKey !== foldKey) {
      this.foldKey = foldKey;
      this.foldShapes = buildFlatPlant(plant, now, 'all', this.plantOpts);
    }
    drawFolds(fc, this.foldShapes, s0);
    const hf = this.sheet('headFoldSheet').getContext('2d');
    hf.setTransform(1, 0, 0, 1, 0, 0);
    hf.clearRect(0, 0, this.pw, this.ph);
    for (const h of this.heads) {
      h.place(hf);
      drawFolds(hf, h.shapes, s0);
    }
  }

  /** A head's paper flower, made once (from the head as built at its full size) and kept. */
  flowerPieces(plant, section, node) {
    if (!this.flowerCache) this.flowerCache = new Map();
    const key = `${section.step}|${node.seed}|${node.kind}|${node.size.toFixed(2)}|${node.x.toFixed(1)}|${node.y.toFixed(1)}`;
    let f = this.flowerCache.get(key);
    if (f === undefined) {
      const shapes = buildFlatPlant({ ...plant, tips: [], sections: [{ ...section, segments: [], nodes: [node] }] }, null, 'all', this.plantOpts);
      f = paperFlower(node, shapes);
      if (f) this.contrastCentre(f);
      if (this.flowerCache.size > 400) this.flowerCache.clear();
      this.flowerCache.set(key, f);
    }
    return f;
  }

  /**
   * A centre cut from the same paper as its flower is not there: in these
   * papers a red flower's eye and its petals can both come out red. Then the
   * centre is cut from whichever of the stack's darkest, palest and other
   * papers stands furthest from the flower.
   */
  contrastCentre(pieces) {
    const head = pieces.find((p) => !p.centre && !p.stalk);
    if (!head) return;
    const rgb = (ink) => (this.recolour ? this.recolour(ink.rgb) : ink.rgb);
    const far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const hc = rgb(head.ink);
    for (const p of pieces) {
      if (!p.centre || far(rgb(p.ink), hc) > 0.45) continue;
      let best = null, bd = -1;
      for (const name of ['navy', 'cream', 'yellow', 'blue']) {
        const ink = { rgb: anchorLinear(name), hex: `paper-${name}` };
        const d = far(rgb(ink), hc);
        if (d > bd) { bd = d; best = ink; }
      }
      p.ink = best;
    }
  }

  /** A canvas of the screen's size, kept by name. */
  sheet(name) {
    if (!this[name] || this[name].width !== this.pw || this[name].height !== this.ph) {
      this[name] = canvasOf(this.pw, this.ph);
    }
    return this[name];
  }

}

export class RendererCollage {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (collage)';
    // how long a section takes to arrive: slower than the other looks, so a
    // piece can be seen to be laid and a head to open
    this.growMs = 4400;
    this.renderScale = 1;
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
    // NEAREST: an ink is an exact colour, and a blend of two is a third piece
    const tex = (smooth = false) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      const f = smooth ? gl.LINEAR : gl.NEAREST;
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    this.texWorld = tex();
    this.texPlant = tex(true);   // the plant's sheets are read smoothly: its edges are drawn, not keyed
    this.texLayer = tex();
    this.texId = tex();
    this.texPlantId = tex();
    this.texNew = tex(true);   // the plant's sheets are read smoothly: its edges are drawn, not keyed
    this.texHeads = tex(true);   // the plant's sheets are read smoothly: its edges are drawn, not keyed
    this.texFold = tex(true);   // the plant's sheets are read smoothly: its edges are drawn, not keyed
    this.texHeadFold = tex(true);   // the plant's sheets are read smoothly: its edges are drawn, not keyed
    this.resize();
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
  setLook() {}
  camYToPlaceAt(...a) { return this.sketch.camYToPlaceAt(...a); }
  camYToCentre(...a) { return this.sketch.camYToCentre?.(...a); }
  camXToCentre(...a) { return this.sketch.camXToCentre?.(...a); }
  project(...a) { return this.sketch.project(...a); }
  setWorld(...a) { this.sketch.setWorld(...a); }

  render(plant, cam, time, sections, reveal = null) {
    const was = this.canvas.width + 'x' + this.canvas.height;
    this.resize();
    if (was !== this.canvas.width + 'x' + this.canvas.height) this.stillKey = null;
    // Between exposures nothing moves: the last one stays on the screen. (A
    // frame that must be drawn, a capture or a resize, clears stillKey.)
    const shot = Math.floor(time * FPS / 1000);
    if (this.stillKey != null && shot === this.shot) { adapt(this, time, false); return; }
    // (and drawn again within one, it is the same exposure: the camera where it
    // was when it was taken, and the clock at its start)
    if (shot !== this.shot || !this.heldCam) this.heldCam = { ...cam };
    this.shot = shot;
    cam = this.heldCam;
    time = (shot * 1000) / FPS;
    const still = unchanged(this, plant, cam, reveal);
    adapt(this, time, !still);
    if (still) return;
    // and the light is never quite the same twice: each exposure a touch
    // brighter or darker than the last, as a lamp over an animation table is
    this.exposure = 1 + (Math.sin(shot * 12.9898) * 43758.5453 % 1) * 0.025;
    this.sketch.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    // Unflipped: the shaders read the sheets top row first instead. Turning a
    // canvas over on its way to the graphics card is a slow path (in Firefox,
    // through the processor), and it was most of what a frame here cost.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texWorld);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.hidden);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texPlant);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.plantSheet);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texLayer);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.layerSheet);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.texNew);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.newSheet);
    gl.useProgram(this.prog);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uLayer'), 2);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uNew'), 3);
    gl.uniform1f(gl.getUniformLocation(this.prog, 'uLift'), this.sketch.lift || 0);
    gl.uniform1f(gl.getUniformLocation(this.prog, 'uExposure'), this.exposure || 1);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texHeads);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.headSheet);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uHeads'), 4);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.texFold);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.foldSheet);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uFold'), 5);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.texHeadFold);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.headFoldSheet);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uHeadFold'), 6);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, this.texId);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.idSheet);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uId'), 7);
    gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, this.texPlantId);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sketch.plantIdSheet);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uPlantId'), 8);
    const hs = this.sketch.heads || [];
    const hv = new Float32Array(12), hp = new Float32Array(6);

    gl.uniform4fv(gl.getUniformLocation(this.prog, 'uHead'), hv);
    gl.uniform2fv(gl.getUniformLocation(this.prog, 'uHeadP'), hp);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uHeadN'), 0);
    gl.uniform1f(gl.getUniformLocation(this.prog, 'uHeadLift'), this.sketch.headLift || 0);
    const hsp = new Float32Array(3);
    gl.uniform1fv(gl.getUniformLocation(this.prog, 'uHeadSpin'), hsp);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uWorld'), 0);
    gl.uniform1i(gl.getUniformLocation(this.prog, 'uPlant'), 1);
    gl.uniform2f(gl.getUniformLocation(this.prog, 'uRes'), this.pw, this.ph);
    gl.uniform1f(gl.getUniformLocation(this.prog, 'uPx'), this.dpr);
    const an = this.sketch.anchor || [0, 0];
    gl.uniform2f(gl.getUniformLocation(this.prog, 'uAnchor'), an[0], an[1]);
    const ce = this.sketch.centre || [0, 0];
    gl.uniform2f(gl.getUniformLocation(this.prog, 'uCentre'), ce[0], ce[1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
  }
}
