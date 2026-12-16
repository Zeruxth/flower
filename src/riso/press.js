// Riso: the whole scene run through a stencil duplicator.
//
// A risograph does not print a picture, it prints inks: one drum a colour, one
// pass a drum, each pass laid over the last on the same sheet and never quite
// in the same place. So this is not a tint over a picture. The lit, rounded
// scene (the 3D look's, drawn out of sight) is taken apart into three drums,
// blue, fluorescent pink and yellow; each is screened into dots at its own
// angle, slips its own small way off register, takes the ink unevenly, and is
// laid on cream paper where the inks multiply through one another. What makes
// green is yellow under blue, and where the drums disagree you get the bright
// fringe down the edge of everything.
//
// And it grows the way a print is made. A section is not drawn creeping out:
// it arrives as a run of sheets, each one the plant a little further on, and
// each sheet is laid down drum by drum — yellow, then pink, then the blue key —
// every ink taking the page from the top as the paper feeds through, over the
// sheet before. Between growths the press stands still on the last one.

import { Renderer3D } from '../../versions/v1/src/gl/renderer3d.js';
import { OPEN_SPAN } from '../bloom.js';

const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uSceneA;  // the sheet underneath
uniform sampler2D uSceneB;  // the sheet going through
uniform vec2 uRes;
uniform float uPx;      // device pixels to a CSS pixel
uniform float uSheet;   // which run this is: the slip changes with it
uniform vec4 uBox;      // where the new growth is, CSS px: x0, y0, x1, y1
uniform vec3 uFeed;     // how far up the page each drum has printed: yellow, pink, blue (CSS px)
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
/** The scene as the drum's master sees it: p in CSS pixels from the top left. */
vec3 scene(sampler2D t, vec2 p) {
  vec2 uv = p * uPx / uRes;
  uv.y = 1.0 - uv.y;
  vec3 c = texture(t, clamp(uv, 0.001, 0.999)).rgb;
  // a master is cut harder than the picture it is cut from
  c = clamp((c - 0.5) * 1.18 + 0.47, 0.0, 1.0);
  // nothing is printed solid edge to edge: the deepest tone still shows the screen
  c = pow(c, vec3(0.80)) * 0.94 + 0.06;
  return c;
}
/** How much of each ink a colour asks for: blue, pink, yellow. */
vec3 inksFor(vec3 c) {
  float blue = 1.0 - c.r;
  float pink = clamp(((1.0 - c.g) - 0.50 * blue) / 0.74, 0.0, 1.0);
  float yell = clamp((1.0 - c.b) - 0.22 * blue - 0.30 * pink, 0.0, 1.0);
  // the dark of the picture is carried by the blue drum: it is the key
  // (the dark only: a red stays pink and yellow, with no blue to muddy it)
  float k = 1.0 - max(c.r, max(c.g, c.b));
  blue = clamp(max(blue, k * 1.25), 0.0, 1.0);
  // and where the key is heavy the bright drums hold back, or three inks
  // on one spot turn to mud and the sheet never dries
  float hold = 1.0 - 0.85 * smoothstep(0.35, 0.85, k);
  pink *= hold; yell *= hold;
  return vec3(blue, pink, yell);
}
/** A screen of round dots: how much ink lands at p for a tone 0..1. */
float screen(vec2 p, float tone, float angle, float pitch, float seed) {
  float s = sin(angle), c = cos(angle);
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y) / pitch;
  float dots = 0.5 + 0.25 * (cos(q.x * 6.2832) + cos(q.y * 6.2832));
  // the grain of the master: the dots are never clean, and flat tone breaks up
  float g = vnoise(p * 1.35 + seed) * 0.55 + hash21(floor(p * 1.6) + seed) * 0.45;
  float th = mix(dots, g, 0.42);
  float soft = 0.16;
  float a = smoothstep(th - soft, th + soft, tone * 1.16 - 0.05);
  // soy ink on uncoated paper: full solids still let the sheet through in flecks
  float fleck = smoothstep(0.80, 0.97, vnoise(p * 0.9 + seed * 3.0) * 0.6 + hash21(floor(p * 1.1) - seed) * 0.5);
  float uneven = 0.86 + 0.14 * vnoise(p * vec2(0.012, 0.09) + seed);
  return a * uneven * (1.0 - 0.55 * fleck);
}
/** Where the pink and yellow drums land, on a given sheet: a little off, a little askew. */
void slip(float sheet, vec2 p, out vec2 pPink, out vec2 pYell) {
  vec2 mid = uRes / uPx * 0.5;
  float k = hash21(vec2(sheet, 3.0));
  vec2 offPink = vec2(3.4, -2.2) + (vec2(k, fract(k * 7.3)) - 0.5) * 1.6;
  vec2 offYell = vec2(-2.8, 3.0) + (vec2(fract(k * 3.1), fract(k * 5.7)) - 0.5) * 1.6;
  vec2 d = p - mid;
  pPink = mid + d * 1.004 + vec2(-d.y, d.x) * 0.0022 + offPink;
  pYell = mid + d * 0.997 + vec2(d.y, -d.x) * 0.0018 + offYell;
}
/**
 * One drum's pass at p: its own ink and the key under it, from the new sheet
 * behind its edge and the last sheet ahead of it. The edge comes up the page
 * from the bottom; just behind it the ink is fresh — heavier, and dragged up
 * the page in streaks the way a roller leaves it — and it settles as the edge
 * goes on. q is where this drum lands (its slip), k which drum it is.
 */
vec2 pass(vec2 p, vec2 q, float edge, float k, int which) {
  float dist = p.y - edge;
  bool inX = p.x > uBox.x && p.x < uBox.z;
  bool running = abs(edge) < 1e5;
  // ahead of the edge, inside the run: the sheet underneath
  if (inX && dist <= 0.0) {
    vec3 v = inksFor(scene(uSceneA, q));
    return vec2(which == 0 ? v.z : which == 1 ? v.y : v.x, v.x);
  }
  float wet = 0.0;
  if (running && inX) {
    float feather = smoothstep(uBox.x, uBox.x + 70.0, p.x) * smoothstep(uBox.z, uBox.z - 70.0, p.x);
    wet = exp(-dist / 48.0) * feather;
  }
  // dragged: the ink here was carried up from a little below
  float drag = wet * 26.0 * (0.35 + 0.65 * vnoise(vec2(p.x * 0.32, k * 5.0)));
  vec3 v = inksFor(scene(uSceneB, q + vec2(0.0, drag)));
  float tone = which == 0 ? v.z : which == 1 ? v.y : v.x;
  // and too much of it, in streaks up the page, with a lip where it meets the sheet
  // (by how much each ink shows on cream: the yellow hardly, the blue key at once)
  float heavy = which == 0 ? 1.0 : which == 1 ? 0.7 : 0.32;
  float streak = smoothstep(0.5, 0.95, vnoise(vec2(p.x * 0.55, p.y * 0.012 + k * 7.0)));
  float lip = running && inX ? exp(-max(dist, 0.0) / 2.5) * smoothstep(0.3, 0.7, vnoise(vec2(p.x * 0.4, k))) : 0.0;
  tone = clamp(tone * (1.0 + 1.4 * heavy * wet) + wet * 0.5 * heavy * streak
    + lip * 0.5 * heavy * (wet > 0.0 ? 1.0 : 0.0), 0.0, 1.0);
  return vec2(tone, v.x);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 pPink, pYell;
  slip(uSheet, p, pPink, pYell);
  // Where the plant has grown, the new sheet is printed in front of you: each
  // drum comes up the page over the last sheet in turn, yellow, pink, and the
  // blue key last. Everywhere else the page is the same on both sheets.
  vec2 dY = pass(p, pYell, uFeed.x, 0.0, 0);
  vec2 dP = pass(p, pPink, uFeed.y, 1.0, 1);
  vec2 dB = pass(p, p, uFeed.z, 2.0, 2);
  float blue = dB.x;
  float pink = dP.x;
  float yell = dY.x;
  // the fringe: each bright drum also carries a ghost of the key
  float kB = smoothstep(0.75, 0.2, blue);   // (only where this spot is itself light: the fringe is an edge)
  pink = max(pink, dP.y * 0.30 * kB);
  yell = max(yell, dY.y * 0.22 * kB);

  float aB = screen(p, blue, 1.309, 4.6, 11.0);
  float aP = screen(pPink, pink, 0.262, 4.6, 47.0);
  float aY = screen(pYell, yell, 0.0, 5.0, 83.0);

  // cream stock, with its fibre
  vec3 paper = vec3(0.953, 0.925, 0.868);
  paper *= 0.975 + 0.05 * vnoise(p * 0.55) - 0.035 * smoothstep(0.72, 0.95, vnoise(p * vec2(0.25, 2.2) + 9.0));
  vec3 inkB = vec3(0.07, 0.25, 0.72);
  vec3 inkP = vec3(1.0, 0.30, 0.62);
  vec3 inkY = vec3(1.0, 0.89, 0.12);
  vec3 col = paper;
  col *= mix(vec3(1.0), inkY, aY * 0.94);
  col *= mix(vec3(1.0), inkP, aP * 0.90);
  col *= mix(vec3(1.0), inkB, aB * 0.95);
  outColour = vec4(col, 1.0);
}`;

/** How a growth is printed: this many sheets, each the plant a step further on. */
const SHEETS = 3;
/**
 * When in a sheet each drum runs across the new growth, top to bottom: yellow,
 * pink, blue. One at a time, and slow enough that each colour is seen alone
 * on the page before the next goes over it.
 */
const DRUMS = [[0.08, 0.34], [0.38, 0.64], [0.68, 0.94]];
/** Longer than the other looks: three sheets, three drums each. */
const GROW_MS = 2400;
const OPEN_MS = 1800;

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

export class RendererRiso {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = 'WebGL 2 (riso)';
    this.renderScale = 1;
    // the scene itself, lit and round, drawn where nobody sees it
    const hidden = document.createElement('canvas');
    hidden.className = 'stage';
    hidden.style.visibility = 'hidden';
    hidden.style.pointerEvents = 'none';
    hidden.setAttribute('aria-hidden', 'true');
    (canvas.parentNode || document.body).insertBefore(hidden, canvas);
    this.hidden = hidden;
    try { this.scene = new Renderer3D(hidden); } catch (err) { hidden.remove(); throw err; }
    // v1 ignored a framing below its eye, so a fresh plant opened on a horizon
    // at mid-screen over a wall of empty ground. Keep the eye level and low,
    // and slide the picture so the seedling sits where the framing asked.
    this.scene.lookFloorAt = -300;
    // flowers in the drums' own colours, or a pastel petal prints as bare paper
    this.scene.loud = true;
    this.prog = program(gl, VS, FS);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const texture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    // two plates' worth: the sheet underneath (a) and the sheet going through (b)
    this.tex = [texture(), texture()];
    this.a = this.b = 0;
    this.sheets = 0;
    this.run = null;
    // A print is not watched being made from one place to another: the press
    // runs where it stands. So the camera cuts to its framing before a growth,
    // and the sheets of the growth all come off at that framing.
    this.cameraCuts = true;
    this.growMs = GROW_MS;
    this.openMs = OPEN_MS;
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
    this.scene.resize();
  }

  set fixedScale(v) { this.scene.fixedScale = v; }
  get fixedScale() { return this.scene.fixedScale; }
  invalidate() { this.scene.invalidate(); }
  setLook() {}
  camYToPlaceAt(...a) { return this.scene.camYToPlaceAt(...a); }
  camYToCentre(...a) { return this.scene.camYToCentre?.(...a); }
  camXToCentre(...a) { return this.scene.camXToCentre?.(...a); }
  project(...a) { return this.scene.project(...a); }
  setWorld(...a) { this.scene.setWorld(...a); }

  /** Draw the scene out of sight and take it onto texture `t`. */
  take(t, plant, cam, time, sections, reveal) {
    this.scene.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.hidden);
  }

  /**
   * The plant as it stands at `tau` of the way through a growth, as main.js
   * would hand it over then: the stem on its eased clock, the heads after it.
   */
  stateAt(step, tau) {
    const total = this.growMs + this.openMs;
    const ms = tau * total;
    const progress = 1 - Math.pow(1 - Math.min(1, ms / this.growMs), 2.2);
    const bloom = ms < this.growMs ? progress : 1 + OPEN_SPAN * Math.min(1, (ms - this.growMs) / this.openMs);
    return { step, progress, bloom };
  }

  /** How far through a growth `reveal` is, in time: main.js's clocks run backwards. */
  tauOf(reveal) {
    const total = this.growMs + this.openMs;
    const b = reveal.bloom ?? reveal.progress;
    const ms = b < 1
      ? (1 - Math.pow(1 - Math.max(0, b), 1 / 2.2)) * this.growMs
      : this.growMs + Math.min(1, (b - 1) / OPEN_SPAN) * this.openMs;
    return Math.min(1, ms / total);
  }

  /** Where on the screen a section is, padded for its heads and the drums' slip. */
  boxOf(section, cam) {
    const b = section?.bounds;
    if (!b) return [0, 0, this.w, this.h];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of [[b.minX, b.minY], [b.maxX, b.minY], [b.minX, b.maxY], [b.maxX, b.maxY]]) {
      const q = this.scene.project(cam, x, y);
      if (!q) return [0, 0, this.w, this.h];
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
    const pad = 110 * Math.max(0.3, cam.zoom);
    return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
  }

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    const W = this.w, H = this.h;
    let feed = [-1e6, -1e6, -1e6];
    let box = [0, 0, 0, 0];
    if (!reveal) {
      // standing: the last sheet, live (the water still moves under the ink)
      this.run = null;
      this.take(this.tex[this.b], plant, cam, time, sections, null);
      this.a = this.b;
    } else {
      const tau = this.tauOf(reveal);
      const i = Math.min(SHEETS - 1, Math.floor(tau * SHEETS));
      const u = tau * SHEETS - i;
      const where = [cam.x, cam.y, cam.zoom, W, H].map((q) => q.toFixed(2)).join(',');
      const fresh = !this.run || this.run.step !== reveal.step || this.run.where !== where;
      if (fresh || this.run.i !== i) {
        if (fresh) {
          // a new run slips its own way, from the start, while the camera cuts
          if (!this.run || this.run.step !== reveal.step) this.sheets++;
          // the sheet before this one, taken again at this framing
          this.a = 1 - this.b;
          this.take(this.tex[this.a], plant, cam, time, sections, this.stateAt(reveal.step, i / SHEETS));
        } else {
          // the last sheet off is the one underneath now
          this.a = this.b;
          this.b = 1 - this.b;
        }
        this.take(this.tex[this.b], plant, cam, time, sections, this.stateAt(reveal.step, (i + 1) / SHEETS));
        const section = plant.sections.find((q) => q.step === reveal.step);
        this.run = { step: reveal.step, where, i, box: this.boxOf(section, cam) };
      }
      box = this.run.box;
      // yellow first, then pink, then the blue key, each up the page from below
      // the growth to above it (not started: the edge is below everything)
      feed = DRUMS.map(([from, to]) => {
        const f = Math.max(0, Math.min(1, (u - from) / (to - from)));
        return f <= 0 ? 1e6 : f >= 1 ? -1e6 : box[3] - f * (box[3] - box[1]);
      });
    }

    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.a]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.b]);
    const at = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1i(at('uSceneA'), 0);
    gl.uniform1i(at('uSceneB'), 1);
    gl.uniform2f(at('uRes'), this.pw, this.ph);
    gl.uniform1f(at('uPx'), this.dpr);
    gl.uniform1f(at('uSheet'), this.sheets);
    gl.uniform4f(at('uBox'), box[0], box[1], box[2], box[3]);
    gl.uniform3f(at('uFeed'), feed[0], feed[1], feed[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
    gl.activeTexture(gl.TEXTURE0);
  }
}
