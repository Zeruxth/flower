// Gothic chrome: the plant as a sigil of black liquid metal on a flat ground.
//
// After the references the look was made from: not a gate in a landscape but
// a piece of ornament lying on a sheet of colour. Its lines are thin and run
// into one another like poured metal, swelling and pooling where they meet
// and sharpening to thorns where they end; pairs of thorns rake from its
// joints, and here and there a knot of a diamond (the sigil's own work is
// buildFlatPlant's forge: 'sigil'). Everything with an area to it, a leaf or
// a flower, is drawn as its outline only, so the whole plant is line.
//
// The metal is black chrome: a mirror that shows what is round it, which is a
// studio's light above (a white streak along the top of every line) and the
// coloured ground below (its colour along the underside), and dark between.
// It stands a little off the ground and throws a soft shadow on it.
//
// How it is drawn: the lines are blurred and cut at a level, so two lines
// near each other run together and a joint swells, as liquid does; the same
// blurred field, read as height, gives the metal its round.
//
// The ground is a flat colour from the look's own palettes, the player's
// answers choosing among them, with the place printed into it tone on tone
// (far land lighter than the sheet, near land darker), a print's grain in it
// and a little light across it; the grain stays where the screen is.

import { SketchPass } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied; green for line, red for an area to be outlined
uniform sampler2D uLayer;   // how near each thing in the place is: 0 for the sky
uniform vec2 uRes;
uniform float uPx;
out vec4 outColour;
${PALETTE_GLSL}

vec2 uvAt(vec2 p) {
  vec2 uv = p * uPx / uRes;
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(uv.y, 0.001, 0.999));   // (the sheets go up unflipped, top row first)
}
float lod(float cssPx) { return log2(max(1.0, cssPx * uPx)); }
vec4 plant(vec2 p, float l) { return textureLod(uPlant, uvAt(p), l); }

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}

/** The cut: where the field is over this, there is metal. */
const float CUT = 0.3;

/**
 * The metal's field at p, and its slope, from one true blur.
 *
 * It used to be read from the texture's smaller mip levels, which are box
 * filtered and blocky: the lines came out crinkled and every highlight
 * along them broke into steps. Now it is a gaussian of 49 samples of the
 * full sheet, and its slope is the same samples weighted by the gaussian's
 * own slope, so the light on the metal is as smooth as the metal is.
 *
 * The field is the lines, plus the outline of every area: an outline is
 * where an area's blurred cover passes through a band round a half.
 */
float ringOf(float a) { return smoothstep(0.1, 0.4, a) * smoothstep(0.95, 0.58, a); }
vec3 fieldAndSlope(vec2 p) {
  const float SIG = 2.2;                 // CSS px
  float line = 0.0, area = 0.0;
  vec2 dLine = vec2(0.0), dArea = vec2(0.0);
  float wsum = 0.0;
  for (int j = -3; j <= 3; j++) {
    for (int i = -3; i <= 3; i++) {
      vec2 o = vec2(float(i), float(j)) * SIG * 0.75;
      float w = exp(-dot(o, o) / (2.0 * SIG * SIG));
      vec4 c = plant(p + o, 0.0);
      line += c.g * w; area += c.r * w;
      // (the slope of a blur is the blur by the slope of the kernel)
      vec2 dw = o / (SIG * SIG) * w;
      dLine += c.g * dw; dArea += c.r * dw;
      wsum += w;
    }
  }
  line /= wsum; area /= wsum; dLine /= wsum; dArea /= wsum;
  float e = 0.01;
  float ring = ringOf(area);
  float dRing = (ringOf(area + e) - ringOf(area - e)) / (2.0 * e);
  return vec3(line * 1.15 + ring, dLine * 1.15 + dRing * dArea);
}

/** How near the thing at p is, from the layer map: the nearest of a few taps, so no seam where two meet. */
float nearness1(vec2 p) {
  vec4 m = texture(uLayer, uvAt(p));
  return (floor(m.r * 255.0 + 0.5) * 256.0 + floor(m.g * 255.0 + 0.5)) / 65535.0 * 4.0;
}
float nearness(vec2 p) {
  float k = nearness1(p);
  k = max(k, nearness1(p + vec2(1.5, 0.0)));
  k = max(k, nearness1(p - vec2(1.5, 0.0)));
  k = max(k, nearness1(p + vec2(0.0, 1.5)));
  return max(k, nearness1(p - vec2(0.0, 1.5)));
}

/** What a black mirror shows, looking along r (y down the page): light above, the ground below. */
vec3 studio(vec3 r, vec3 ground) {
  float up = -r.y;
  vec3 c = mix(ground * 0.5, vec3(0.025, 0.025, 0.03), smoothstep(-0.25, 0.15, up));
  // the softbox overhead: a hard-edged white streak
  c += vec3(1.0, 0.98, 0.95) * smoothstep(0.42, 0.5, up) * smoothstep(0.98, 0.86, up) * 1.15;
  // and a narrower light to the left
  c += vec3(0.85) * smoothstep(0.7, 0.78, -r.x) * smoothstep(0.2, -0.2, r.y) * 0.6;
  return c;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 view = uRes / uPx;
  vec2 uv = p / view;

  // ---- the ground: a sheet of colour, a little light across it ----
  vec3 ground = uRamp[2];
  vec3 col = mix(ground, uRamp[3], smoothstep(0.9, 0.0, length(uv - vec2(0.2, 0.15))) * 0.45);
  col = mix(col, uRamp[1], smoothstep(0.6, 1.3, length(uv - vec2(0.2, 0.15))) * 0.5);
  // and the place printed into it, tone on tone, as a second screen of the
  // same ink: the far land a little lighter than the sheet, the near darker
  float k = nearness(p);
  if (k > 0.001) {
    float near = smoothstep(0.08, 1.1, k);
    vec3 land = mix(mix(ground, uRamp[3], 0.85), uRamp[1], near);
    col = mix(col, land, 0.85);
  }
  // a print's grain
  col *= 0.975 + 0.05 * vnoise(p * 0.9) * vnoise(p * 0.23 + 4.0);
  col += (hash21(floor(p * uPx)) - 0.5) * 0.025;

  // nothing of the plant near: the ground is all there is
  if (plant(p, lod(10.0)).a < 0.002) { outColour = vec4(clamp(col, 0.0, 1.0), 1.0); return; }

  // the metal's shadow on it: down and to the right, soft
  vec3 fs = fieldAndSlope(p - vec2(4.0, 6.0));
  float sh = smoothstep(CUT - 0.18, CUT + 0.25, fs.x);
  col *= 1.0 - sh * 0.36;

  // ---- the metal ----
  vec3 fd = fieldAndSlope(p);
  float f = fd.x;
  // (cut with an edge exactly a pixel wide, whatever the slope)
  float aa = max(length(fd.yz), 1e-4) / uPx;
  float cover = clamp((f - CUT) / aa + 0.5, 0.0, 1.0);
  if (cover > 0.001) {
    vec2 g = fd.yz;
    vec3 n = normalize(vec3(-g * 3.2, 1.0));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    vec3 metal = studio(r, ground);
    vec3 L = normalize(vec3(-0.45, -0.65, 0.6));
    metal += vec3(1.0) * pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 90.0) * 0.9;
    col = mix(col, metal, cover);
  }
  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** Grounds to lay it on, by the player's lean: deep, shade, the ground itself, its light, a pale. */
const GROUNDS = [
  { hue: 5,   ramp: ['#3a0b08', '#8a1d12', '#d63f2a', '#ec6b4c', '#f6b39a'] },   // vermilion
  { hue: 345, ramp: ['#1e0508', '#4a0d16', '#7d1a26', '#a8323c', '#d98c8c'] },   // oxblood
  { hue: 225, ramp: ['#050b2a', '#0f2373', '#2348c4', '#4f74e0', '#a9bcf4'] },   // cobalt
  { hue: 80,  ramp: ['#141a03', '#3d5208', '#9ac40f', '#bde03c', '#e6f5a4'] },   // acid
  { hue: 45,  ramp: ['#2a241c', '#b8ab95', '#e8dfcf', '#f2ece0', '#fbf8f1'] },   // bone
  { hue: 280, ramp: ['#12051f', '#33105a', '#6a2cb0', '#9258d6', '#cfb0f2'] },   // violet
  { hue: 190, ramp: ['#050607', '#0d1012', '#1d2328', '#2e363d', '#59636b'] },   // black
  { hue: 25,  ramp: ['#3a1404', '#8c330a', '#e8651c', '#f2894a', '#f9c39c'] },   // orange
];

export class RendererIron extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'iron', 'iron');
    this.wantsLayer = true;
    this.paletteLook = { curated: GROUNDS };
  }

  // The sigil is mirrored about the plant's root, so the camera keeps the root
  // in the middle of the page rather than the middle of the latest growth.
  camXToCentre(x) { return this.sketch.camXToCentre(this.rootX ?? x); }

  render(plant, cam, time, sections, reveal = null) {
    this.rootX = plant?.sections?.[0]?.segments?.[0]?.points?.[0]?.x;
    super.render(plant, cam, time, sections, reveal);
  }
}
