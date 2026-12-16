// Crochet: the whole picture as one piece of knitting, with the plant worked on
// top of it.
//
// It is flat, because it is a piece of cloth: the world is the picture knitted
// into it, one stitch one colour, the way a jumper carries a picture. What
// makes it yarn and not a drawing of yarn is that every stitch is relief under
// a light. Each is a V of two round legs of plied yarn, with a gap beside it
// that the light does not reach, and the shading is worked out from that
// height, pixel by pixel, rather than painted on.
//
// The plant is in the cloth, not on it: it is worked over the same stitches in
// a heavier yarn, the way a motif is darned into knitting, so it follows the
// rows and columns of the fabric it belongs to. It stands a little prouder than
// the ground and presses a shade into the stitches beside it, and that is all
// that sets it apart. It grows the only way such a thing can: a stitch at a
// time.
//
// The world itself is the flat renderer's (every place, bird and deer), drawn
// small off-screen: all this keeps of it is one colour per stitch.

import { RendererCrafted } from '../flat/crafted.js';
import { stemColour } from '../gl/scene.js';
import { buildFlatHeads } from '../flat/plant2d.js';
import { outlineOf } from '../flat/paint.js';
import { makeRng } from '../rng.js';
import { recolourer, srgbRecolourer, SWATCHES } from '../flat/swatch.js';

// the yarn basket: the place's inks and the plant's swapped for real yarns (flat/swatch.js), exactly
const ASKED = 'crochet-' + new URLSearchParams(globalThis.location?.search || '').get('yarn');
const WAY = SWATCHES[ASKED] ? ASKED : 'crochet-boho';
const YARN_LIN = recolourer(WAY, { exact: true });
const YARN_SRGB = srgbRecolourer(WAY, { exact: true });

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mod = (a, n) => ((a % n) + n) % n;

/** One knitted stitch, in CSS pixels. */
const STITCH = [6.5, 4.75];
/** How long a whole new piece takes to knit up over the old one, bottom to top. */
const KNIT_MS = 900;

/** HSL (degrees, percent, percent) to sRGB 0..1. */
function rgbOf(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const COMMON = `#version 300 es
precision highp float;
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
/**
 * Stocking stitch. Knitting is not a grid of marks: it is loops pulled through
 * loops. What shows of each loop on the right side is a V, two legs of yarn
 * that rise out between the legs of the stitch below, lean apart, and go under
 * the foot of the stitch above. So the rows have no edge to them at all, and
 * what the eye follows is the columns, braided.
 *
 * m is in stitch widths both ways (a row is uRow of one high), y up the work.
 * Returns the height of the yarn there, 0..1; who is the stitch it belongs to
 * (column, row), and uv where on the leg it is (across -1..1, along).
 */
uniform float uRow;
float knit(vec2 m, out vec2 who, out vec2 uv) {
  vec2 cell = vec2(floor(m.x), floor(m.y / uRow));
  float best = 0.0, top = 0.0;
  who = cell; uv = vec2(0.0);
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 id = cell + vec2(float(dx), float(dy));
      // no two stitches are pulled alike
      vec2 j = vec2(hash21(id + 1.7), hash21(id + 9.1)) - 0.5;
      vec2 base = vec2(id.x + 0.5 + j.x * 0.09, (id.y + j.y * 0.10) * uRow);
      float fat = 1.0 + (hash21(id + 4.3) - 0.5) * 0.14;
      for (int sd = -1; sd <= 1; sd += 2) {
        float side = float(sd);
        vec2 A = base + vec2(side * 0.115, -0.30 * uRow);
        vec2 B = base + vec2(side * 0.375, 1.12 * uRow);
        vec2 ab = B - A;
        float t = clamp(dot(m - A, ab) / dot(ab, ab), 0.0, 1.0);
        // a leg bows out a little on its way up
        vec2 c = A + ab * t + vec2(side * 0.03 * sin(t * 3.1416), 0.0);
        // loose fibre: the edge of a leg is never a clean line
        c += (vec2(vnoise(m * 14.0 + id), vnoise(m * 14.0 - id)) - 0.5) * 0.035;
        vec2 dv = m - c;
        float r = 0.225 * fat * (0.86 + 0.20 * sin(t * 3.1416));
        float d = length(dv);
        if (d > r) continue;
        float u = dot(dv, normalize(vec2(ab.y, -ab.x))) / r;
        float along = t * length(ab) / 0.205;
        float prof = sqrt(1.0 - (d / r) * (d / r));
        // two plies twisted together: the slanting ridges down each leg
        float ply = cos((along * 0.50 - side * u * 0.36) * 6.2832);
        // high where it comes out over the stitch below, low where it goes under the one above
        float z = prof * (1.0 - 0.50 * t) + 0.02 * float(dy + 1);
        if (z > best) { best = z; top = prof * (1.0 - 0.22 * t) * (0.84 + 0.16 * ply); who = id; uv = vec2(u, along); }
      }
    }
  }
  return top;
}
float yarnH(vec2 m, out vec2 who, out vec2 uv) {
  float fuzz = vnoise(m * 9.0) * 0.6 + vnoise(m * 23.0) * 0.4;
  return max(knit(m, who, uv), 0.16) * 0.90 + fuzz * 0.10;
}
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
/**
 * Wool under a raking light. n is the surface normal (z towards the eye, y
 * down the screen), h its height, p where on the yarn we are.
 */
vec3 wool(vec3 dye, vec3 n, float h, vec2 uv) {
  vec3 L = normalize(vec3(-0.50, -0.58, 0.64));
  float ndl = dot(n, L);
  // wool wraps light round itself: no hard terminator
  float diff = clamp(ndl * 0.66 + 0.34, 0.0, 1.0);
  // down between the legs very little arrives, and what does is the yarn's own colour
  float cav = mix(0.30, 1.0, smoothstep(0.10, 0.62, h));
  vec3 c = dye;
  // the fibres lie along the yarn: fine streaks down each leg, some paler
  float fib = vnoise(vec2(uv.x * 5.0, uv.y * 0.8) + 3.0) * vnoise(vec2(uv.x * 11.0, uv.y * 1.7) + 7.0);
  c *= 0.84 + 0.60 * fib;
  vec3 lit = c * (0.32 + 0.86 * diff) * cav;
  // and the halo of loose fibre catches light at a grazing angle
  lit += c * pow(1.0 - clamp(n.z, 0.0, 1.0), 1.6) * 0.34 * (0.4 + diff);
  return lit;
}`;

const QUAD_VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const CLOTH_FS = `${COMMON}
uniform sampler2D uCells;
uniform sampler2D uPlant;   // the plant, a stitch a texel; clear where it is not
uniform vec2 uOrigin;   // where cell (0,0) starts, in device pixels from the top left
uniform sampler2D uCellsOld;   // the piece being knitted over, and where it lay
uniform sampler2D uPlantOld;
uniform vec2 uOriginOld;
uniform float uKnit;    // how many rows of the new piece are done, from the bottom; < 0 all of them
uniform vec2 uCell;     // a stitch, in device pixels
uniform vec2 uRes;
out vec4 outColour;
ivec2 texel(vec2 who, ivec2 size) {
  return clamp(ivec2(int(who.x), -int(who.y) - 1), ivec2(0), size - 1);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = (px - uOrigin) / uCell;
  vec2 m = vec2(q.x, -q.y * uRow);                  // y up the work, in stitch widths
  // Knitted cloth never lies true: the columns wander and the rows sag a little.
  m += vec2(vnoise(m * 0.11 + 3.0) - 0.5, vnoise(m * 0.09 + 17.0) - 0.5) * 0.55;
  m += vec2(vnoise(m * 0.9 + 31.0) - 0.5, vnoise(m * 0.8 + 5.0) - 0.5) * 0.06;

  vec2 who, uv, w2, u2;
  float e = 0.045;
  float h0 = yarnH(m, who, uv);
  float gx = (yarnH(m + vec2(e, 0.0), w2, u2) - h0) / e;
  float gy = (yarnH(m + vec2(0.0, e), w2, u2) - h0) / e;

  // A stitch is one yarn, and the stitch is its V, not a square: so where two
  // colours meet, they meet along the legs.
  ivec2 size = textureSize(uCells, 0);
  ivec2 ci = texel(who, size);
  vec3 dye = toLinear(texelFetch(uCells, ci, 0).rgb);
  vec4 pl = texelFetch(uPlant, ci, 0);
  // A new view is a new picture knitted into the same cloth, worked up from
  // the bottom a row at a time, each row along and the next back: the stitches
  // above the row on the needles still carry the picture before. (They are the
  // same stitches: it is only the colour that is not yet changed.)
  bool before = false;
  float row = float(size.y - 1 - ci.y);
  float along = float(ci.x) / float(size.x);
  if (mod(row, 2.0) > 0.5) along = 1.0 - along;
  if (uKnit >= 0.0 && row + along >= uKnit) {
    before = true;
    ivec2 so = textureSize(uCellsOld, 0);
    vec2 at = uOrigin + (vec2(ci) + 0.5) * uCell;
    ivec2 co = clamp(ivec2(floor((at - uOriginOld) / uCell)), ivec2(0), so - 1);
    dye = toLinear(texelFetch(uCellsOld, co, 0).rgb);
    pl = texelFetch(uPlantOld, co, 0);
    ci = co;
  }
  // (the yarns are the shade card's, as photographed: they are not dulled again)
  float bulk = step(0.5, pl.a);
  if (bulk > 0.5) {
    dye = toLinear(pl.rgb);
    // the stitch on the needle: just made, not yet pulled down into the row
    if (pl.a < 0.95) dye *= 1.22;
  }
  // the dye does not take evenly: it drifts along the yarn, which runs with the row
  dye *= 0.94 + 0.12 * vnoise(vec2(who.x * 0.35 + who.y * 13.7, who.y * 0.5));
  dye *= 0.97 + 0.06 * hash21(who + 3.0);

  // (m has y up; the screen, and the light, have it down)
  vec3 n = normalize(vec3(-gx * 0.50, gy * 0.50, 1.0));
  vec3 c = wool(dye, n, h0, uv);
  // The plant is the same cloth in another yarn. It sits a hair fuller than
  // the ground, enough to lay a little shade on the stitches down-light of it.
  if (bulk < 0.5) {
    ivec2 ps = before ? textureSize(uPlantOld, 0) : size;
    float a = before ? texelFetch(uPlantOld, clamp(ci + ivec2(-1, -1), ivec2(0), ps - 1), 0).a
                     : texelFetch(uPlant, clamp(ci + ivec2(-1, -1), ivec2(0), ps - 1), 0).a;
    float b = before ? texelFetch(uPlantOld, clamp(ci + ivec2(-1, 0), ivec2(0), ps - 1), 0).a
                     : texelFetch(uPlant, clamp(ci + ivec2(-1, 0), ivec2(0), ps - 1), 0).a;
    float d2 = before ? texelFetch(uPlantOld, clamp(ci + ivec2(0, -1), ivec2(0), ps - 1), 0).a
                      : texelFetch(uPlant, clamp(ci + ivec2(0, -1), ivec2(0), ps - 1), 0).a;
    c *= 1.0 - 0.16 * max(a, max(b, d2));
  }
  // cloth never lies quite flat
  c *= 0.88 + 0.24 * vnoise(m * 0.05 + 11.0);
  vec2 sc = px / uRes - 0.5;
  c *= 1.0 - smoothstep(0.35, 0.95, length(sc * vec2(1.0, 1.15))) * 0.30;
  outColour = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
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

export class RendererYarn {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (yarn)';
    this.renderScale = 1;
    // the flat renderer, off-screen: it knows every place and how to frame it
    const off = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : document.createElement('canvas');
    this.flat = new RendererCrafted(off, { width: 800, height: 600, dpr: 1 });
    this.flat.recolour = YARN_LIN;
    // A cloth has no depth: when the view rises, everything knitted into it
    // rises together (far hills and near ground alike), so that letting it
    // down a row moves every stitch of it a row and changes none. The eye
    // stays where it was at the floor, and the camera's travel is done to the
    // picture, as the collage's is.
    const lensOf = this.flat.lens.bind(this.flat);
    this.flat.lens = (c) => {
      const real = lensOf(c);
      const ref = lensOf({ x: c.x, y: -1e9, zoom: 1 });
      return { F: ref.F * real.zoom, zoom: real.zoom, dist: ref.dist, ex: real.ex, ey: ref.ey, lookY: real.lookY, tilt: real.tilt - (real.ey - ref.ey) * real.zoom };
    };
    this.cloth = program(gl, QUAD_VS, CLOTH_FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const texture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    this.tex = texture();
    this.plantTex = texture();
    // the piece before, kept while a new one is knitted up over it
    this.texOld = texture();
    this.plantTexOld = texture();
    // Knitting does not glide. When the view has to move, the camera cuts to
    // where it is going (main.js) and the new view is knitted up over the old,
    // row by row; and the growth is knitted in after it, stitch by stitch, so
    // it takes longer than the other looks'.
    this.cameraCuts = true;
    this.growMs = 4200;
    this.plantCells = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : document.createElement('canvas');
    this.resize();
  }

  resize() {
    const cw = this.canvas.clientWidth || 800;
    const ch = this.canvas.clientHeight || 600;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    this.w = cw; this.h = ch; this.dpr = dpr;
    this.pw = Math.max(1, Math.round(cw * dpr));
    this.ph = Math.max(1, Math.round(ch * dpr));
    if (this.canvas.width !== this.pw || this.canvas.height !== this.ph) {
      this.canvas.width = this.pw;
      this.canvas.height = this.ph;
    }
    Object.assign(this.flat.opts, { width: cw, height: ch, dpr });
    this.flat.resize();
  }

  invalidate() { this.flat.invalidate(); }
  setLook() {}
  camYToPlaceAt(y, frac, zoom) { return this.flat.camYToPlaceAt(y, frac, zoom); }
  camYToCentre(y) { return this.flat.camYToCentre(y); }
  camXToCentre(x) { return this.flat.camXToCentre(x); }
  project(cam, x, y) { return this.flat.project(cam, x, y); }
  setWorld(kind, nightness) { this.flat.setWorld(kind, nightness); }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    const flat = this.flat;
    flat.ensureWorld();
    const d = this.dpr;
    const gl = this.gl;
    const cw = Math.max(3, Math.round(STITCH[0] * d));
    const ch = Math.max(3, Math.round(STITCH[1] * d));
    const size = `${this.pw}x${this.ph}`;

    // Where the picture is. Knitting does not glide or zoom: when the view has
    // to rise or move over, the cloth is let down off the needles a whole row
    // at a time (or along a whole column), as a scarf comes off them, so the
    // plant keeps its very stitches and only moves; and when it must take in
    // more (a new zoom), a new picture is knitted up over the old. Under the
    // player's own hand it goes where it is put.
    const z = Math.max(0.05, cam.zoom);
    let shown = { x: cam.x, y: cam.y, zoom: cam.zoom };
    let fresh = false;
    if (cam.free || !this.shown || size !== this.sizeKey) {
      this.scroll = null;
      this.knitFrom = null;
    } else if (Math.abs(cam.zoom - this.shown.zoom) > 1e-4) {
      this.scroll = null;
      fresh = true;
    } else {
      const sc = this.scroll;
      if (!sc || sc.tx !== cam.x || sc.ty !== cam.y) {
        const from = this.shown;
        // a row and a column, in the camera's units
        const row = ch / (z * d);
        const l0 = flat.lens({ x: 0, y: from.y, zoom: z }), l1 = flat.lens({ x: 1000, y: from.y, zoom: z });
        const col = cw / (z * d * Math.max(1e-6, (l1.ex - l0.ex) / 1000));
        const R = Math.round((cam.y - from.y) / row), C = Math.round((cam.x - from.x) / col);
        const dur = Math.min(1100, Math.max(300, Math.max(Math.abs(R), Math.abs(C)) * 22));
        this.scroll = { tx: cam.x, ty: cam.y, from, R, C, row, col, t0: time, dur };
        if (R || C) this.knitEnd = time + dur;
      }
      const s = this.scroll;
      const k = Math.min(1, (time - s.t0) / s.dur);
      shown = { x: s.from.x + Math.round(k * s.C) * s.col, y: s.from.y + Math.round(k * s.R) * s.row, zoom: s.from.zoom };
    }
    this.shown = shown;
    const v = flat.view(shown, time);

    // The cloth is fixed to the picture: let down by whole rows, the stitches
    // go with it. (Only under the player's hand is it laid out again.)
    let gx = Math.round(mod((v.W / 2 - v.ex * v.zoom) * d, cw));
    let gy = Math.round(mod((v.H / 2 + v.lookY * v.zoom) * d, ch));
    if (cam.free || !this.weave || this.weave[2] !== cw || this.weave[3] !== ch) this.weave = [gx, gy, cw, ch];
    else [gx, gy] = this.weave;
    const grid = { cw, ch, gx, gy, cols: Math.ceil(this.pw / cw) + 2, rows: Math.ceil(this.ph / ch) + 2, x0: gx - cw, y0: gy - ch };

    // A new zoom: the piece on the needles is a new one, and the one there now
    // is kept to be knitted over.
    if (fresh && this.lastGrid) {
      [this.tex, this.texOld] = [this.texOld, this.tex];
      [this.plantTex, this.plantTexOld] = [this.plantTexOld, this.plantTex];
      this.originOld = [this.lastGrid.x0, this.lastGrid.y0];
      this.knitFrom = time;
      this.knitEnd = time + KNIT_MS;
    }
    this.sizeKey = size;
    this.lastGrid = grid;
    let knit = -1;
    if (this.knitFrom != null) {
      knit = ((time - this.knitFrom) / KNIT_MS) * (grid.rows + 1);
      if (knit >= grid.rows + 1) { knit = -1; this.knitFrom = null; }
    }

    // How much of the growth is knitted in: evenly, a stitch at a time (the
    // progress is eased for the other looks; knitting keeps its pace), and
    // only once the view it is knitted into is done.
    let q = 1;
    if (reveal) {
      const raw = 1 - Math.pow(1 - Math.min(1, Math.max(0, reveal.progress)), 1 / 2.2);
      const start = time - raw * this.growMs;
      const from = this.knitEnd && this.knitEnd > start ? this.knitEnd : start;
      q = Math.min(1, Math.max(0, (time - from) / (start + this.growMs - from)));
    }

    flat.drawCells(v, time, plant, grid);
    this.drawPlantCells(plant, reveal, v, grid, q);

    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.plantTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.plantCells);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flat.cells);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texOld);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.plantTexOld);
    gl.useProgram(this.cloth);
    const u = (n) => gl.getUniformLocation(this.cloth, n);
    gl.uniform1i(u('uCells'), 0);
    gl.uniform1i(u('uPlant'), 1);
    gl.uniform1i(u('uCellsOld'), 2);
    gl.uniform1i(u('uPlantOld'), 3);
    gl.uniform2f(u('uOrigin'), grid.x0, grid.y0);
    const oo = this.originOld || [grid.x0, grid.y0];
    gl.uniform2f(u('uOriginOld'), oo[0], oo[1]);
    gl.uniform1f(u('uKnit'), knit);
    gl.uniform2f(u('uCell'), cw, ch);
    gl.uniform2f(u('uRes'), this.pw, this.ph);
    gl.uniform1f(u('uRow'), ch / cw);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const qa = gl.getAttribLocation(this.cloth, 'aPos');
    gl.enableVertexAttribArray(qa);
    gl.vertexAttribPointer(qa, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(qa);
  }

  /**
   * The plant's stitches, with the growth knitted in `q` of the way: the
   * stitches it changes, taken in the order they are knitted (up the rows from
   * the bottom, each row along and the next back), and the first q of them
   * done. The one just made is marked, to be drawn still on the needle.
   */
  drawPlantCells(plant, reveal, v, g, q = 1) {
    if (!reveal || q >= 1) { this.paintPlantCells(plant, reveal, v, g); return; }
    const out = this.plantCells;
    const oc = out.getContext('2d', { willReadFrequently: true });
    const key = [plant.sections.length, reveal.step, g.x0, g.y0, g.cols, g.rows, v.zoom.toFixed(4), v.ex.toFixed(2), v.lookY.toFixed(2)].join('|');
    if (this.knitKey !== key) {
      this.knitKey = key;
      this.paintPlantCells(plant, { ...reveal, progress: 1 }, v, g);
      const full = oc.getImageData(0, 0, out.width, out.height);
      this.paintPlantCells(plant, { ...reveal, progress: 0 }, v, g);
      const base = oc.getImageData(0, 0, out.width, out.height);
      const order = [];
      const W = out.width, H = out.height;
      // Only the new section is knitted in. The rest of the plant changes too
      // as it grows (an old stem thickens a stitch), and that is simply so.
      const sec = plant.sections.find((sc) => sc.step === reveal.step);
      const b = sec && sec.bounds;
      const d = this.dpr;
      const X = (x) => ((v.W / 2 + (x - v.ex) * v.zoom) * d - g.x0) / g.cw;
      const Y = (y) => ((v.H / 2 - (y - v.lookY) * v.zoom) * d - g.y0) / g.ch;
      const box = b ? [Math.floor(X(b.minX)), Math.ceil(X(b.maxX)), Math.floor(Y(b.maxY)), Math.ceil(Y(b.minY))] : null;
      for (let i = 0; i < W * H; i++) {
        const o = i * 4;
        if (full.data[o + 3] !== base.data[o + 3] || full.data[o] !== base.data[o]
          || full.data[o + 1] !== base.data[o + 1] || full.data[o + 2] !== base.data[o + 2]) {
          const x = i % W, y = Math.floor(i / W), row = H - 1 - y;
          if (box && (x < box[0] || x > box[1] || y < box[2] || y > box[3])) {
            for (let c = 0; c < 4; c++) base.data[o + c] = full.data[o + c];
            continue;
          }
          order.push([row * W + (row % 2 ? W - 1 - x : x), i]);
        }
      }
      order.sort((a, b) => a[0] - b[0]);
      this.knitting = { full, base, order: order.map((o) => o[1]), frame: new ImageData(W, H) };
    }
    const { full, base, order, frame } = this.knitting;
    frame.data.set(base.data);
    const n = Math.floor(order.length * q);
    for (let j = 0; j < n; j++) {
      const o = order[j] * 4;
      frame.data[o] = full.data[o]; frame.data[o + 1] = full.data[o + 1];
      frame.data[o + 2] = full.data[o + 2]; frame.data[o + 3] = full.data[o + 3];
    }
    if (n > 0 && frame.data[order[n - 1] * 4 + 3] > 200) frame.data[order[n - 1] * 4 + 3] = 235;
    oc.putImageData(frame, 0, 0);
  }

  /**
   * The plant as stitches: drawn at one texel a stitch, so whatever it covers
   * is whole stitches of the cloth and nothing between. A stem is a few
   * stitches wide, a flower a handful of rounds of them.
   */
  paintPlantCells(plant, reveal, v, g) {
    // Drawn three times the size and then one sample taken per stitch: a
    // stitch is one yarn or another, never a blend of the two beside it.
    const S = 3;
    const out = this.plantCells;
    if (out.width !== g.cols || out.height !== g.rows) { out.width = g.cols; out.height = g.rows; }
    if (!this.plantHi) this.plantHi = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : document.createElement('canvas');
    const c = this.plantHi;
    if (c.width !== g.cols * S || c.height !== g.rows * S) { c.width = g.cols * S; c.height = g.rows * S; }
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    const d = this.dpr;
    // device pixels to stitches
    const X = (x) => ((v.W / 2 + (x - v.ex) * v.zoom) * d - g.x0) / g.cw;
    const Y = (y) => ((v.H / 2 - (y - v.lookY) * v.zoom) * d - g.y0) / g.ch;
    const css = (rgb) => `rgb(${rgb.map((q) => Math.round(q * 255)).join(',')})`;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const blob = (x, y, rx, ry, rot, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x, y, Math.max(0.8, rx), Math.max(0.8, ry), rot, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const section of plant.sections) {
      const growing = reveal && section.step === reveal.step;
      const kMax = growing ? reveal.progress * section.steps : Infinity;
      if (growing && reveal.progress <= 0) continue;
      const own = stemColour(section, makeRng(1013 + section.step * 7919));
      // one of the basket's yarns, as it is on the shade card
      const yarn = YARN_SRGB(rgbOf(own.h, own.s, own.l));
      ctx.strokeStyle = css(yarn);
      for (const seg of section.segments) {
        const pts = growing ? seg.points.filter((p) => p.k <= kMax) : seg.points;
        if (pts.length < 2) continue;
        // never thinner than two stitches: one alone is a line of dots
        const lw = clamp((pts[0].w * v.zoom * d * 3.2) / g.cw, 3.2, 6.5) * (seg.depth > 0 ? 0.8 : 1);
        const run = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); ctx.stroke(); };
        // a stem in three yarns: a dark edge, its own colour, and a pale stitch up the lit side
        const sy = yarn;
        ctx.lineWidth = lw; ctx.strokeStyle = css(sy.map((q) => q * 0.62)); run();
        ctx.lineWidth = lw - 1.7; ctx.strokeStyle = css(sy); run();
        ctx.save(); ctx.translate(-lw * 0.16, -lw * 0.10);
        ctx.lineWidth = Math.max(1, lw * 0.22); ctx.strokeStyle = css(sy.map((q) => Math.min(1, q * 1.28 + 0.05))); run();
        ctx.restore();
      }
    }
    // The heads: every kind as the other looks build it (a bell is a bell, a
    // spike a spike), worked in yarn. Worked as appliqué is: the whole head cut
    // from a darker yarn a stitch bigger all round, then each part laid on it in
    // its own colour, neighbouring parts a shade apart so they stay parts, and
    // a paler stitch where a round part catches the light. No part thinner
    // than two stitches, and no head smaller than a few stitches across: a
    // thinner one is a row of dots, and a smaller one a speck of one colour.
    const perStitch = (v.zoom * d) / g.cw;
    const least = 5.2 / perStitch;
    const key = plant.sections.length + '|' + (reveal ? reveal.step + ':' + reveal.progress.toFixed(3) + ':' + (reveal.bloom ?? 0).toFixed(3) : '-') + '|' + least.toFixed(2);
    if (this.headsKey !== key) {
      this.headsKey = key;
      this.heads = buildFlatHeads(plant, reveal, (n) => Math.max(n.size, n.kind === 'leaf' ? least * 0.6 : least));
    }
    const kx = g.cw / g.ch;
    const trace = (sh) => {
      ctx.beginPath();
      outlineOf(sh).forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
      ctx.closePath();
    };
    // a pale petal stays pale: a head's yarns keep their lightness, where a stem's are held darker
    const toSrgb = (q) => (q <= 0.0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - 0.055);
    const parts = this.heads.filter((sh) => outlineOf(sh).length >= 3).map((sh, i) => ({ sh, col: YARN_LIN(sh.ink.rgb).map(toSrgb), i }));
    for (const { sh, col } of parts) {
      trace(sh);
      ctx.fillStyle = ctx.strokeStyle = css(col.map((q) => q * 0.5));
      ctx.lineWidth = 2.6;
      ctx.fill(); ctx.stroke();
    }
    for (const { sh, col, i } of parts) {
      const c = css(col.map((q) => Math.min(1, q * (i % 2 ? 0.92 : 1.05))));
      trace(sh);
      ctx.fillStyle = ctx.strokeStyle = c;
      ctx.lineWidth = 1.1;
      ctx.fill(); ctx.stroke();
      if (sh.type === 'disc') {
        const r = sh.r * perStitch;
        if (r > 1.4) blob(X(sh.x) - r * 0.3, Y(sh.y) - r * 0.3 * kx, r * 0.4, r * 0.4 * kx, 0, css(col.map((q) => Math.min(1, q * 1.3 + 0.07))));
      }
    }
    const oc = out.getContext('2d');
    oc.setTransform(1, 0, 0, 1, 0, 0);
    oc.clearRect(0, 0, out.width, out.height);
    oc.imageSmoothingEnabled = false;
    oc.drawImage(c, 0, 0, out.width, out.height);
  }
}
