// The hand-made looks: the scene redrawn in a medium, three ways.
//
//   pencil   a sketchbook spread: white paper, the world in loose waxy crayon
//            hatching that spills past its own black outline, the plant in
//            marker; a short box of colours (black, teal, green, red, pink)
//   iron     cast-iron work painted mint, standing off a pink plaster wall: the
//            outlines of the land and the whole plant are the iron, raised,
//            lit, chipped, and throwing a shadow on the wall
//   oil      oil on canvas: every patch of colour laid as a short stroke of
//            paint with its own direction, bristle marks along it, thick
//            enough to catch the light, and the weave of the canvas under it
//
// Drawn, like the soft looks, from the flat picture without its lines
// (gradient.js's Sketch): it says which thing is where, in one flat colour a
// thing, and the shader puts the medium on.

import { Sketch } from '../gradient/gradient.js';

const MODES = ['pencil', 'iron', 'oil'];

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform sampler2D uLayer;   // which layer: how fast it moves against the plant (r, g)
uniform vec2 uRes;
uniform float uPx;
uniform int uMode;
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
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999));
}
vec3 world(vec2 p, float lod) { return textureLod(uWorld, uvAt(p), lod).rgb; }
vec4 plant(vec2 p, float lod) { return textureLod(uPlant, uvAt(p), lod); }
float layerAt(vec2 p) {
  vec4 m = texture(uLayer, uvAt(p));
  return (floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5)) / 65535.0 * 4.0;
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 sat(vec3 c, float k) { return mix(vec3(luma(c)), c, k); }
vec3 plantColour(vec4 pc) { return pc.rgb / max(pc.a, 1e-3); }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

/** How much the colour changes across this point: 0 inside a shape, toward 1 on its edge. */
float edgeAt(vec2 p, float r, float lod) {
  vec3 c0 = world(p, lod);
  float e = 0.0;
  e = max(e, distance(c0, world(p + vec2(r, 0.0), lod)));
  e = max(e, distance(c0, world(p - vec2(r, 0.0), lod)));
  e = max(e, distance(c0, world(p + vec2(0.0, r), lod)));
  e = max(e, distance(c0, world(p - vec2(0.0, r), lod)));
  return e;
}

// ---- pencil ----
const vec3 PAPER = vec3(0.975, 0.962, 0.930);
const vec3 BLACK = vec3(0.10, 0.10, 0.12);

/** The crayon in the box nearest a colour: black, teal, green, red, pink, or a pale yellow. */
vec3 crayon(vec3 c, out float id) {
  vec3 P[6] = vec3[6](vec3(0.11, 0.56, 0.60), vec3(0.33, 0.66, 0.26), vec3(0.86, 0.20, 0.18),
                      vec3(0.96, 0.52, 0.70), vec3(0.98, 0.84, 0.30), BLACK);
  // judged by hue more than by lightness: a pale sky is still teal
  vec3 cn = sat(c, 1.6);
  float best = 1e9; vec3 pick = P[0]; id = 0.0;
  for (int i = 0; i < 6; i++) {
    float d = distance(cn, sat(P[i], 1.2)) + (i == 5 ? 0.55 - (1.0 - luma(c)) * 0.9 : 0.0);
    if (d < best) { best = d; pick = P[i]; id = float(i); }
  }
  return pick;
}

/** Hatching: lines at angle a, spaced s, their weight from how much colour is wanted. */
float hatch(vec2 p, float a, float s, float amt) {
  vec2 q = rot(p, a);
  float wob = (vnoise(q * vec2(0.02, 0.15)) - 0.5) * 1.2;
  float x = q.y / s + wob;
  float d = abs(fract(x) - 0.5) * 2.0;
  float w = mix(0.08, 0.9, amt);
  float line = 1.0 - smoothstep(w, w + 0.35, d);
  // wax on tooth: the stroke breaks where the paper's grain stands proud
  float tooth = vnoise(p * vec2(1.1, 0.9)) * 0.6 + vnoise(p * 2.7) * 0.4;
  return line * smoothstep(0.15, 0.55, tooth + amt * 0.35);
}

vec3 pencilLook(vec2 p) {
  vec3 col = PAPER * (0.975 + 0.025 * vnoise(p * 0.35)) - (vnoise(p * 1.8) - 0.5) * 0.02;
  // the fill is laid loosely: a little off the outline, and it spills over
  vec2 wob = vec2(vnoise(p * 0.012 + 3.0), vnoise(p * 0.012 + 8.0)) - 0.5;
  vec3 c = world(p + wob * 7.0, 0.6);
  float id;
  vec3 ink = crayon(c, id);
  // how much colour this wants: a pale place a little, a deep one a lot
  float amt = clamp(0.25 + (1.0 - luma(c)) * 0.9 + (length(c - vec3(luma(c))) * 0.8), 0.0, 1.0);
  // each region hatched its own way, as a hand turns the page between them
  float a = 0.6 + id * 0.9 + (vnoise(p * 0.004 + id) - 0.5) * 0.7;
  float h = hatch(p, a, 4.2, amt * 0.75);
  if (amt > 0.62) h = max(h, hatch(p, a + 1.25, 5.0, (amt - 0.62) * 1.6) * 0.85);
  // the sky, left mostly paper: only a few strokes near the land
  float L = layerAt(p);
  if (L < 0.002 && luma(c) > 0.55) h *= 0.35 * smoothstep(0.15, 0.6, p.y * uPx / uRes.y);
  col = mix(col, ink * (0.92 + 0.08 * vnoise(p * 0.5)), h * 0.9);
  // the black outline, drawn on its own pass and so not quite where the colour is
  vec2 wob2 = vec2(vnoise(p * 0.02 + 21.0), vnoise(p * 0.02 + 33.0)) - 0.5;
  float e = smoothstep(0.16, 0.38, edgeAt(p + wob2 * 2.5, 1.3, 0.0));
  float press = 0.55 + 0.45 * vnoise(p * 0.05 + 5.0);
  col = mix(col, BLACK, e * press * smoothstep(0.2, 0.5, vnoise(p * 1.4) + 0.3));

  // the plant: marker, flat and saturated, darker where strokes overlap, and outlined
  vec4 pp = plant(p, 0.0);
  float cov = smoothstep(0.25, 0.7, pp.a);
  if (cov > 0.0) {
    vec3 pc = plantColour(pp);
    float pid;
    vec3 mk = sat(mix(pc, crayon(pc, pid), 0.55), 1.25);
    // marker streaks: bands along the stroke where the nib was dragged
    float streak = vnoise(rot(p, 0.8) * vec2(0.05, 0.9));
    mk *= 0.88 + 0.12 * streak;
    // where the nib stopped and lifted, a little more ink
    float pool = smoothstep(0.55, 0.95, plant(p, 1.6).a);
    mk *= 1.0 - 0.10 * (1.0 - pool);
    col = mix(col, mk * mix(vec3(1.0), col / PAPER, 0.25), cov);
  }
  float pa = plant(p, 0.0).a;
  float pe = 0.0;
  for (int i = 0; i < 6; i++) {
    float b = float(i) * 1.0472;
    pe = max(pe, abs(pa - plant(p + vec2(cos(b), sin(b)) * 1.4, 0.0).a));
  }
  col = mix(col, BLACK, smoothstep(0.35, 0.8, pe) * 0.95);
  return col;
}

// ---- iron ----
const vec3 WALL = vec3(0.92, 0.64, 0.66);
const vec3 MINT = vec3(0.60, 0.86, 0.76);

/** Where the iron is: the outlines of the land, thickened, and the whole plant. 0..1. */
float ironAt(vec2 p) {
  // the land's outlines: where one layer gives way to another, and strong colour edges
  float L0 = layerAt(p);
  float le = 0.0;
  for (int i = 0; i < 6; i++) {
    float b = float(i) * 1.0472;
    le = max(le, step(0.03, abs(L0 - layerAt(p + vec2(cos(b), sin(b)) * 1.8))));
  }
  float ce = smoothstep(0.3, 0.5, edgeAt(p, 1.6, 1.0));
  float land = max(le, ce) * 0.8;
  float pl = smoothstep(0.06, 0.3, plant(p, 2.0).a);
  return max(land, pl);
}

vec3 ironLook(vec2 p) {
  // the wall: pink plaster, mottled, with a fine tooth
  vec3 wall = WALL * (0.93 + 0.10 * fbm(p * 0.008)) + (vnoise(p * 1.3) - 0.5) * 0.035;
  wall *= 1.0 - 0.10 * smoothstep(0.4, 1.0, length((p * uPx / uRes) - 0.5) * 1.4);
  // its shadow on the wall, down and to the right of the light
  float sh = 0.0;
  for (int i = 0; i < 5; i++) {
    float b = float(i) * 1.2566;
    sh += ironAt(p - vec2(7.0, 9.0) + vec2(cos(b), sin(b)) * 3.0);
  }
  wall *= 1.0 - (sh / 5.0) * 0.30;
  float m = ironAt(p);
  if (m < 0.02) return wall;
  // its body: rounded, so the height is how far in from its edge (the blurred mask)
  float hgt = m * 0.6 + smoothstep(0.02, 0.6, plant(p, 2.6).a) * 1.2;
  vec3 n = normalize(vec3(-dFdx(hgt) * 3.0, dFdy(hgt) * 3.0, 1.0));
  vec3 Ld = normalize(vec3(-0.5, 0.6, 0.65));
  float diff = clamp(dot(n, Ld), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-Ld, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);
  vec3 paint = MINT * (0.55 + 0.55 * diff) + spec * 0.35;
  // the paint worn through in places, to dark iron and a little rust
  float chip = smoothstep(0.66, 0.74, fbm(p * 0.09 + 7.0));
  vec3 bare = mix(vec3(0.17, 0.17, 0.19), vec3(0.45, 0.25, 0.15), vnoise(p * 0.3)) * (0.7 + 0.5 * diff);
  paint = mix(paint, bare, chip * 0.85);
  // the plant's flowers keep a blush of their own colour, as if picked out by hand
  vec4 pp = plant(p, 0.0);
  if (pp.a > 0.5) {
    vec3 pc = plantColour(pp);
    float warm = smoothstep(0.08, 0.35, pc.r - pc.g);
    paint = mix(paint, mix(paint, sat(pc, 1.1) * (0.55 + 0.55 * diff) + spec * 0.3, 0.55), warm);
  }
  return mix(wall, paint, smoothstep(0.02, 0.35, m));
}

// ---- oil ----
vec3 oilLook(vec2 p) {
  // the dabs: each a short stroke with its own direction and length, found as
  // the nearest of a jittered grid of brush-touches
  float S = 17.0;
  vec2 g = p / S;
  vec2 n0 = floor(g);
  float best = 1e9; vec2 cid = vec2(0.0), cpt = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = n0 + vec2(float(x), float(y));
    vec2 o = vec2(hash21(c), hash21(c + 7.7));
    vec2 d = (c + o) - g;
    float dd = dot(d, d);
    if (dd < best) { best = dd; cid = c; cpt = c + o; }
  }
  float hr = hash21(cid + 3.1);
  // painters lay ground and sky across, the rest any way the hand goes
  float ang = mix(0.0, (hr - 0.5) * 3.1416, 0.45) + (vnoise(p * 0.01) - 0.5) * 0.8;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 perp = vec2(-dir.y, dir.x);
  // the colour, dragged along the stroke
  vec3 acc = vec3(0.0);
  for (int i = -4; i <= 4; i++) acc += world(p + dir * float(i) * 3.2, 1.0);
  vec3 col = acc / 9.0;
  // loaded and lifted: a stroke takes a little of its colour from where it started
  col = mix(col, world(cpt * S, 1.5), 0.45);
  col = sat(col, 1.25);
  col = pow(col, vec3(1.08)) * vec3(1.02, 1.0, 0.93);   // a warm varnish
  // bristles: fine lines along each stroke
  float along = dot(p, dir), across = dot(p, perp);
  float bristle = vnoise(vec2(along * 0.035, across * 0.42 + hr * 40.0)) * 0.7 + vnoise(vec2(along * 0.02, across * 0.9 + hr * 9.0)) * 0.3;
  // impasto: the paint stands up where it is thick, and catches the light
  float hgt = bristle * 0.45 + smoothstep(0.0, 0.5, 1.0 - sqrt(best)) * 0.5;

  // the plant, painted on top in narrower, surer strokes
  vec4 pp = vec4(0.0);
  for (int i = -2; i <= 2; i++) pp += plant(p + dir * float(i) * 1.0, 0.4);
  pp /= 5.0;
  float cov = smoothstep(0.3, 0.65, pp.a);
  if (cov > 0.0) {
    vec3 pc = sat(plantColour(pp), 1.3);
    float pb = vnoise(vec2(along * 0.05, across * 0.6 + 11.0));
    col = mix(col, pc * (0.9 + 0.18 * pb), cov);
    hgt = mix(hgt, 0.7 + pb * 0.5, cov);
  }
  vec3 n = normalize(vec3(-dFdx(hgt) * 1.6, dFdy(hgt) * 1.6, 1.0));
  vec3 Ld = normalize(vec3(-0.45, 0.55, 0.7));
  float diff = dot(n, Ld);
  float spec = pow(clamp(dot(reflect(-Ld, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 24.0);
  col *= 0.86 + 0.24 * diff;
  col += spec * 0.18;
  // the canvas weave, showing through the thin places
  float weave = sin(p.x * 1.4) * sin(p.y * 1.4);
  col *= 1.0 - 0.05 * weave * (1.0 - hgt * 0.6);
  return col;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec3 col;
  if (uMode == 0) col = pencilLook(p);
  else if (uMode == 1) col = ironLook(p);
  else col = oilLook(p);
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

export class RendererPaint {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (paint)';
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
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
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
  invalidate() { this.sketch.invalidate(); }
  camYToPlaceAt(...a) { return this.sketch.camYToPlaceAt(...a); }
  camYToCentre(...a) { return this.sketch.camYToCentre?.(...a); }
  camXToCentre(...a) { return this.sketch.camXToCentre?.(...a); }
  project(...a) { return this.sketch.project(...a); }
  setWorld(...a) { this.sketch.setWorld(...a); }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    this.sketch.mode = -1;   // the sketch's own plain plant, none of aura's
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
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
  }
}
