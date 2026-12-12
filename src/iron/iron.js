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
  return vec2(clamp(uv.x, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999));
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
vec3 fieldAndSlope(vec2 p, float SIG, float L) {
  float line = 0.0, area = 0.0;
  vec2 dLine = vec2(0.0), dArea = vec2(0.0);
  float wsum = 0.0;
  for (int j = -3; j <= 3; j++) {
    for (int i = -3; i <= 3; i++) {
      vec2 o = vec2(float(i), float(j)) * SIG * 0.75;
      float w = exp(-dot(o, o) / (2.0 * SIG * SIG));
      // (from a level down: taps this far apart on the full sheet ripple along every edge)
      vec4 c = plant(p + o, L);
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

/**
 * The land under the metal, out of focus: the layer map's nearness averaged
 * over a disc, wider for what is further off, so the place is soft shapes of
 * tone behind a sharp object, as in a photograph taken close.
 */
float softNear(vec2 p) {
  float k0 = nearness1(p);
  float far = 1.0 - smoothstep(0.1, 1.2, k0);
  float R = mix(5.0, 16.0, far);
  float acc = k0 * 2.0, w = 2.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236;
    vec2 o = vec2(cos(a), sin(a));
    acc += nearness1(p + o * R) + nearness1(p + o * R * 0.5);
    w += 2.0;
  }
  return acc / w;
}

/** The sheet's tone where the land is this near (0: the bare sheet). */
vec3 landTone(vec3 ground, float k) {
  float near = smoothstep(0.08, 1.1, k);
  vec3 land = mix(mix(ground, uRamp[3], 0.75), uRamp[1], near);
  return mix(ground, land, 0.8 * smoothstep(0.0, 0.12, k));
}

/** Where the key light is: a big softbox up and to the left, as the shadows say. */
const vec2 KEY = vec2(-0.6, -0.8);

/**
 * What the chrome shows, looking along r (y down the page, z towards the
 * viewer). Head on it shows the dark room behind the camera, so the metal is
 * black where it faces you; towards its edges it shows what is round it: the
 * key softbox up to the left, a strip light on the right, a pale ceiling
 * above with a dark horizon under it, and below that the coloured sheet it
 * lies on, its land and all. That last is what ties it to its ground: every
 * line carries the sheet's colour along its underside.
 */
vec3 env(vec3 r, vec2 p, vec3 ground) {
  float el = length(r.xy);                       // 0 straight back at you, 1 at a graze
  vec2 d = r.xy / max(el, 1e-4);
  // (the studio behind the camera: dark, but a room, lighter towards its ceiling)
  vec3 room = mix(vec3(0.03, 0.03, 0.035), vec3(0.16, 0.16, 0.17), smoothstep(0.3, -0.6, r.y)) + ground * 0.05;
  // below the horizon: the sheet, seen at a slant, with the land on it
  vec3 sheet = landTone(ground, nearness1(p + d * 46.0)) * 0.78;
  // above: a pale ceiling, brightest just over the horizon
  vec3 ceil = mix(vec3(0.92, 0.91, 0.89), mix(vec3(0.55), uRamp[4], 0.35), smoothstep(0.15, 0.9, -d.y));
  float up = smoothstep(-0.02, 0.1, -d.y);
  vec3 world = mix(sheet, ceil, up);
  // the horizon: a thin dark band where the sheet meets the ceiling
  world *= 1.0 - 0.85 * exp(-pow((-d.y - 0.04) / 0.06, 2.0));
  // the lights
  float key = smoothstep(0.55, 0.85, dot(d, normalize(KEY))) * smoothstep(0.35, 0.6, el);
  float strip = smoothstep(0.9, 0.97, d.x) * smoothstep(0.55, 0.8, el);
  world += vec3(1.25, 1.22, 1.16) * key + vec3(0.7) * strip;
  // the room shows head on, the world towards the edges
  vec3 c = mix(room, world, smoothstep(0.04, 0.5, el));
  // and the big softbox beside the camera, up and to the left: the long soft
  // highlight every bar carries just off its crest
  float box = 1.0 - smoothstep(0.14, 0.3, length((r.xy - vec2(-0.28, -0.34)) * vec2(1.0, 0.8)));
  return c + vec3(0.95, 0.94, 0.92) * box;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 view = uRes / uPx;
  vec2 uv = p / view;

  // ---- the ground: a sheet of colour, lit by the same key as the metal ----
  vec3 ground = uRamp[2];
  float pool = smoothstep(1.25, 0.05, length((uv - vec2(0.28, 0.18)) * vec2(1.0, 1.15)));
  vec3 col = mix(mix(uRamp[1], ground, 0.55), mix(ground, uRamp[3], 0.3), pool);
  // and the place on it, soft, out of focus behind the metal
  col = mix(col, landTone(col, softNear(p)) * (0.92 + 0.12 * pool), 0.6);
  // the light falls off toward the far corner: one lit surface, not a backdrop
  col *= mix(0.62, 1.08, pool) * (1.0 - 0.25 * smoothstep(0.5, 1.2, length(uv - 0.5) * 1.6));
  // a print's grain
  col *= 0.975 + 0.05 * vnoise(p * 0.9) * vnoise(p * 0.23 + 4.0);
  col += (hash21(floor(p * uPx)) - 0.5) * 0.02;

  // nothing of the plant near: the ground is all there is
  if (plant(p, lod(14.0)).a < 0.002) { outColour = vec4(clamp(col, 0.0, 1.0), 1.0); return; }

  // ---- what the metal does to the ground: occlusion, a soft shadow, a contact shadow ----
  vec3 shadeCol = uRamp[0] * 0.9;
  // (the lines, and the outlines of the areas: not the areas, which are open)
  vec4 a10 = plant(p, lod(10.0));
  float ao = a10.g + a10.r * 0.2;
  col = mix(col, shadeCol, smoothstep(0.0, 0.35, ao) * 0.18);
  float soft = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec4 c = plant(p - vec2(9.0, 13.0) + vec2(cos(a), sin(a)) * 3.0, lod(4.0));
    soft += c.g + c.r * 0.2;
  }
  soft = smoothstep(0.0, 0.28, soft / 8.0);
  col = mix(col, shadeCol, soft * 0.6);
  vec3 fc = fieldAndSlope(p - vec2(1.6, 2.4), 2.2, 1.0);
  col = mix(col, shadeCol * 0.6, smoothstep(CUT - 0.12, CUT + 0.1, fc.x) * 0.55);

  // ---- the metal ----
  vec3 fd = fieldAndSlope(p, 2.2, 1.0);
  float f = fd.x;
  float aa = max(length(fd.yz), 1e-4) / uPx;
  float cover = clamp((f - CUT) / aa + 0.5, 0.0, 1.0);
  if (cover > 0.001) {
    // the field read as a round bar: rising steeply from its edge, flat over
    // its crest, a quarter circle in section
    // Its round comes from a wider blur of the same lines, whose slope runs
    // from nothing on the crest to most at the edge, as a bar's does all the
    // way across; the sharp field only steepens it right at the edge.
    vec3 wide = fieldAndSlope(p, 3.6, 2.0);
    vec2 gh = wide.yz * 15.0;
    const float W = 0.3;
    float q = 1.0 - clamp((f - CUT) / W, 0.0, 1.0);
    gh += fd.yz * q * q * 6.0;
    float gl = length(gh);
    if (gl > 8.0) gh *= 8.0 / gl;
    vec3 n = normalize(vec3(-gh, 1.0));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    // black chrome: a dark mirror, a full one at a graze
    float fres = pow(1.0 - n.z, 4.0);
    vec3 metal = env(r, p, ground) * mix(0.62, 1.0, fres);
    // the key's own sparkle where a crest faces it
    vec3 L = normalize(vec3(KEY * 0.75, 0.66));
    metal += vec3(1.0, 0.98, 0.95) * pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 140.0) * 1.4;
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
