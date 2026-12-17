// Pixel gothic: the scene in big square pixels and three colours, framed.
//
// Three inks and the dark between them: a midnight ground, an olive and a
// pink. A tone between two inks is a checkerboard of them, the way a
// machine with three colours had to, so a sky grades from pink into olive
// into the dark in five flat steps. The plant is drawn as a sprite is:
// flowers pink, stems and leaves olive, and a dark line of one pixel round
// it, so it reads over any ground. Round all of it, an ornamental border,
// pixel by pixel: ruled lines, a run of small marks, and a rosette in each
// corner and halfway down each side, as on a page of an old pattern book.

import { SketchPass } from '../gl/sketchpass.js';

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
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));   // (the sheets go up unflipped, top row first)
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

/**
 * A tone 0..1 in three inks. Only five steps, as pixel art keeps them: each
 * ink flat, and a plain checkerboard halfway between two. A finer dither reads
 * as noise at this size.
 */
vec3 inks(float t, vec2 cell) {
  float k = floor(clamp(t, 0.0, 1.0) * 4.0 + 0.5);      // 0..4
  float checker = mod(cell.x + cell.y, 2.0);
  if (k < 0.5) return INK0;
  if (k < 1.5) return checker < 0.5 ? INK1 : INK0;
  if (k < 2.5) return INK1;
  if (k < 3.5) return checker < 0.5 ? INK2 : INK1;
  return INK2;
}

/**
 * The plant over one cell: the strongest of four samples across it, so a stem
 * thinner than a cell is still a whole cell and not a broken line of dots.
 */
vec4 plantAt(vec2 cell) {
  float lod = log2(max(1.0, uCell * uPx)) - 1.0;
  vec4 best = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i % 2), float(i / 2)) * 0.5 + 0.25;
    vec4 s = textureLod(uPlant, uvAt((cell + o) * uCell), lod);
    if (s.a > best.a) best = s;
  }
  return best;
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
  // the world sits low in the inks, a little pushed apart so it does not go to mud
  float t = smoothstep(0.1, 0.9, luma(w)) * 0.92;
  vec3 col = inks(t, cell);
  vec4 pl = plantAt(cell);
  const float ON = 0.3;
  if (pl.a > ON) {
    // the plant, drawn by part (see Sketch.plantColour): petals pink, stems and
    // leaves olive, a flower's eye the checker between
    vec3 pc = pl.rgb / max(pl.a, 1e-3);
    float petal = step(0.5, pc.r);
    float green = step(0.5, pc.g);
    col = petal > 0.5 && green > 0.5 ? inks(0.75, cell) : petal > 0.5 ? INK2 : INK1;
  } else {
    // a dark line of one cell round the plant, so it stands off any ground
    float near = max(max(plantAt(cell + vec2(1.0, 0.0)).a, plantAt(cell - vec2(1.0, 0.0)).a),
                     max(plantAt(cell + vec2(0.0, 1.0)).a, plantAt(cell - vec2(0.0, 1.0)).a));
    if (near > ON) col = INK0;
  }
  outColour = vec4(col, 1.0);
}`;

export class RendererPixel extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'pixel', 'pixel');
  }

  uniforms(gl, U) {
    gl.uniform1f(U('uCell'), 5);
  }
}
