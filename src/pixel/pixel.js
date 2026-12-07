// Pixel gothic: the scene in big square pixels and three colours, framed.
//
// Three inks and the dark between them: a midnight ground, an olive and a
// pink. Every tone between is made by dithering two neighbouring inks in a
// fixed ordered pattern, the way a machine with three colours had to, so a
// sky is a checkerboard grading from pink into olive into the dark. The
// plant is the brightest thing in the picture: pink, with olive for its
// shade. Round all of it, an ornamental border, pixel by pixel: ruled lines,
// a run of small marks, and a rosette in each corner and halfway down each
// side, as on a page of an old pattern book.

import { unchanged } from '../gl/still.js';
import { Sketch } from '../gradient/gradient.js';

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied
uniform vec2 uRes;
uniform float uPx;
uniform float uCell;        // one pixel of the picture, in CSS px
out vec4 outColour;

const vec3 INK0 = vec3(0.125, 0.118, 0.200);   // midnight
const vec3 INK1 = vec3(0.345, 0.325, 0.200);   // olive
const vec3 INK2 = vec3(0.835, 0.455, 0.720);   // pink

vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999));
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

/** The 4x4 ordered-dither threshold of a cell, 0..1. */
float bayer(vec2 c) {
  ivec2 i = ivec2(mod(c, 4.0));
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i.y * 4 + i.x]) + 0.5) / 16.0;
}

/** A tone 0..1 in three inks, dithered between each pair. */
vec3 inks(float t, vec2 cell) {
  t = clamp(t, 0.0, 1.0) * 2.0;
  float th = bayer(cell);
  if (t < 1.0) return t > th ? INK1 : INK0;
  return t - 1.0 > th ? INK2 : INK1;
}

/** A rosette: a symmetric little figure in a square of n cells, from a hash. */
float rosette(vec2 q, float n, float seed) {
  // fold into one eighth: the pattern is the same under every turn and mirror
  vec2 a = abs(q - (n - 1.0) * 0.5);
  if (a.y > a.x) a = a.yx;
  a = floor(a + 0.5);
  float r = max(a.x, a.y);
  if (r > (n - 1.0) * 0.5) return 0.0;
  if (r == floor((n - 1.0) * 0.5)) return 1.0;                 // its own border
  float h = fract(sin(dot(a, vec2(12.9898, 78.233)) + seed) * 43758.5453);
  return step(0.48, h);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 view = uRes / uPx;
  vec2 cell = floor(p / uCell);
  vec2 cells = floor(view / uCell);

  // ---- the frame ----
  float F = 11.0;                        // its width, in cells
  float bx = min(cell.x, cells.x - 1.0 - cell.x);
  float by = min(cell.y, cells.y - 1.0 - cell.y);
  float b = min(bx, by);
  if (b < F) {
    vec3 col = INK0;
    // ruled lines: a double one outside, a single pink one at the picture
    if (b == 1.0 || b == 3.0) col = INK1;
    if (b == F - 1.0) col = INK2;
    if (b == F - 3.0) col = INK1;
    // a run of small marks along the middle of the band
    float along = bx < by ? cell.y : cell.x;
    if (b == 6.0 && mod(along, 4.0) == 0.0) col = INK1;
    if (b == 5.0 && mod(along + 2.0, 4.0) == 0.0) col = INK1;
    // a rosette at each corner, and halfway along each side
    float R = F + 2.0;
    vec2 c0 = vec2(bx < cells.x * 0.5 && cell.x < cells.x * 0.5 ? cell.x : cells.x - 1.0 - cell.x,
                   cell.y < cells.y * 0.5 ? cell.y : cells.y - 1.0 - cell.y);
    bool corner = c0.x < R && c0.y < R;
    vec2 mid = vec2(abs(cell.x - floor(cells.x * 0.5)), abs(cell.y - floor(cells.y * 0.5)));
    bool sideMid = (bx < R && mid.y < R * 0.5) || (by < R && mid.x < R * 0.5);
    if (corner) {
      float on = rosette(c0, R, 3.0);
      col = on > 0.5 ? INK2 : INK1;
    } else if (sideMid) {
      vec2 q = bx < by ? vec2(bx, mid.y + R * 0.5) : vec2(mid.x + R * 0.5, by);
      float on = rosette(q - vec2(0.0, 0.0), R, 7.0);
      if (q.x < R && q.y < R) col = on > 0.5 ? INK2 : INK0;
    }
    outColour = vec4(col, 1.0);
    return;
  }

  // ---- the picture, one ink-dithered cell at a time ----
  vec2 c = (cell + 0.5) * uCell;
  float lod = log2(max(1.0, uCell * uPx));
  vec3 w = textureLod(uWorld, uvAt(c), lod).rgb;
  vec4 pl = textureLod(uPlant, uvAt(c), lod - 0.5);
  // the world sits low in the inks, a little pushed apart so it does not go to mud
  float t = smoothstep(0.08, 0.92, luma(w)) * 0.9;
  vec3 col = inks(t, cell);
  if (pl.a > 0.35) {
    // the plant: pink, and olive where it is darker
    vec3 pc = pl.rgb / max(pl.a, 1e-3);
    float pt = 0.62 + 0.38 * smoothstep(0.15, 0.7, luma(pc));
    col = inks(pt, cell);
  }
  outColour = vec4(col, 1.0);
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

export class RendererPixel {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (pixel)';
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
    const tex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.texWorld = tex();
    this.texPlant = tex();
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
    this.resize();
    if (unchanged(this, plant, cam, reveal)) return;
    this.sketch.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const up = (unit, t, src, premul) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    up(0, this.texWorld, this.hidden, false);
    up(1, this.texPlant, this.sketch.plantSheet, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uPlant'), 1);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    gl.uniform1f(U('uCell'), 5);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
  }
}
