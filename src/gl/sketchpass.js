// One full-screen shader over the flat sketch: the frame of a look that is
// the flat picture redrawn another way (pixel gothic, cast iron).
//
// The sketch (gradient.js's Sketch) draws the world and the plant without
// lines onto canvases of their own, out of sight; this uploads them and runs
// the look's fragment shader over the page, which has uWorld (the world,
// straight colour), uPlant (the plant, premultiplied), uRes (device pixels),
// uPx (device pixels to a CSS pixel) and uAnchor (where a texture of the
// paper, the wall or the canvas is pinned: zero, the screen, unless the look
// pins it to the picture), and whatever else `uniforms` sets.

import { unchanged } from './still.js';
import { Sketch } from '../gradient/gradient.js';
import { paletteFor, valuesOf, easePalette, curatedRamp } from '../flat/palette.js';

export const VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

export function program(gl, vs, fs) {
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

export class SketchPass {
  /** `mode` is the sketch's: how it colours and shapes the plant for this look. */
  constructor(canvas, fs, name, mode) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('This browser could not open WebGL 2.');
    this.gl = gl;
    this.gpuName = `WebGL 2 (${name})`;
    this.renderScale = 1;
    const hidden = document.createElement('canvas');
    hidden.className = 'stage';
    hidden.style.visibility = 'hidden';
    hidden.style.pointerEvents = 'none';
    hidden.setAttribute('aria-hidden', 'true');
    (canvas.parentNode || document.body).insertBefore(hidden, canvas);
    this.hidden = hidden;
    try { this.sketch = new Sketch(hidden); } catch (err) { hidden.remove(); throw err; }
    this.sketch.mode = mode;
    this.prog = program(gl, VS, fs);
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
    // the layer map: how near each thing in the world is (see Sketch), read exactly
    this.texLayer = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texLayer);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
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

  /**
   * The player's palette, for a look that sets `paletteLook` (its own taste:
   * see paletteFor). It eases to a new one over a couple of seconds after an
   * answer has moved it, while the plant is growing.
   */
  updatePalette(plant, time) {
    if (!this.paletteLook) return;
    // (the plant's base hue is one of a few greens and ambers; turned round the
    // wheel by a large odd step it lands anywhere, one place per plant)
    const base = (((plant?.baseHue ?? 30) * 137.508) % 360) / 360;
    const want = paletteFor(valuesOf(plant), base, this.paletteLook);
    // (a look with palettes of its own picks from them by the player's lean)
    if (this.paletteLook.curated) want.ramp = curatedRamp(this.paletteLook.curated, want.key[0]);
    const dt = this.paletteAt === undefined ? 1e9 : Math.max(0, time - this.paletteAt);
    this.paletteAt = time;
    this.palette = easePalette(this.palette, want, 1 - Math.exp(-dt / 700));
  }

  /** The look's own uniforms; `U` finds one by name. `fresh`: the sheets were just uploaded. */
  uniforms(gl, U, fresh) {}

  render(plant, cam, time, sections, reveal = null) {
    this.resize();
    if (unchanged(this, plant, cam, reveal)) {
      // (a look that moves by itself draws its last picture again, at a new time)
      if (this.animated && this.drawn) this.redraw(time);
      return;
    }
    this.updatePalette(plant, time);
    this.sketch.render(plant, cam, time, sections, reveal);
    const gl = this.gl;
    gl.viewport(0, 0, this.pw, this.ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const up = (unit, t, src, premul, mip = true) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    };
    up(0, this.texWorld, this.hidden, false);
    up(1, this.texPlant, this.sketch.plantSheet, true);
    if (this.wantsLayer && this.sketch.layerSheet) up(2, this.texLayer, this.sketch.layerSheet, false, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1i(U('uWorld'), 0);
    gl.uniform1i(U('uPlant'), 1);
    gl.uniform1i(U('uLayer'), 2);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.uniform1f(U('uPx'), this.dpr);
    // The paper, the wall, the canvas stay where the screen is: the camera
    // moves over the picture and the texture does not go with it (pinned to
    // the picture, a whole sheet of strokes slid across the page with every
    // move, and the eye followed the texture instead of the plant). A look
    // that wants its texture on the picture sets pinTexture.
    const an = (this.pinTexture && this.sketch.anchor) || [0, 0];
    gl.uniform2f(U('uAnchor'), an[0], an[1]);
    // (where the picture itself is: for what belongs to a thing in it, as the
    // hammer marks on a bar do, and moves with it)
    const pin = this.sketch.anchor || [0, 0];
    gl.uniform2f(U('uPin'), pin[0], pin[1]);
    if (this.palette) {
      gl.uniform3fv(U('uRamp'), new Float32Array(this.palette.ramp.flat()));
      gl.uniform3fv(U('uStem'), this.palette.stem);
      gl.uniform3fv(U('uLeaf'), this.palette.leaf);
      gl.uniform3fv(U('uPetal'), this.palette.petal);
      gl.uniform3fv(U('uEye'), this.palette.eye);
      gl.uniform3fv(U('uKey'), this.palette.key);
    }
    gl.uniform1f(U('uTime'), time * 0.001);
    this.uniforms(gl, U, true);
    this.drawn = true;
    this.quadDraw();
  }

  /** The look's shader again over the sheets as they were last uploaded, at time `time`. */
  redraw(time) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.pw, this.ph);
    gl.useProgram(this.prog);
    const U = (n) => gl.getUniformLocation(this.prog, n);
    gl.uniform1f(U('uTime'), time * 0.001);
    this.uniforms(gl, U, false);
    this.quadDraw();
  }

  quadDraw() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(a);
  }
}
