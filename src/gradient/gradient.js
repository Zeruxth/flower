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

import { Renderer2D } from '../flat/renderer2d.js';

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
    // ---- aura ----
    float k = speedAt(p);
    float lod = 4.6 + clamp(1.0 - k, 0.0, 1.0) * 1.4;
    vec3 w = world(p, lod);
    w = sat(w, 1.35);
    col = mix(w, world(p, lod + 1.5), 0.4) * 1.04 + 0.02;
    // the plant: a glowing stroke, its colour spread round it like a halo
    vec4 sharp = plant(p, 0.0);
    vec4 core = plant(p, 1.4);
    vec4 halo = plant(p, 3.6);
    vec4 far = plant(p, 5.2);
    // the stroke itself stays a stroke, softened; the glow spreads from it
    vec4 stroke = mix(core, sharp, 0.45);
    col = col * (1.0 - stroke.a * 0.9) + sat(stroke.rgb, 1.35) * 1.1;
    col += sat(halo.rgb, 1.4) * 0.55 + sat(far.rgb, 1.4) * 0.45;
    col = 1.0 - exp(-col * 1.15);
    col += grain * 0.035;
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
class Sketch extends Renderer2D {
  constructor(canvas) {
    super(canvas);
    this.line = 'rgba(0,0,0,0)';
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
    this.ensurePlant(plant, reveal);
    const v = this.view(cam, time);
    const s0 = v.s(0);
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
    this.drawPlant(pc, v);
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
