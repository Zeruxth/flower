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
// studio's lights above and the floor below (its colour along the underside),
// and dark between. It stands a little off the ground and throws a soft
// shadow on it.
//
// How it is drawn: the lines are blurred and cut at a level, so two lines
// near each other run together and a joint swells, as liquid does; the same
// blurred field, read as height, gives the metal its round. The blur is done
// first, in float, in two passes of its own (BLUR), so the metal is smooth.
//
// By default it hangs in a void of light, like a pendant photographed in the
// dark: black above, the player's colour rising from below, heavy grain, no
// floor and so no shadow, a glow round it, and the silver worn rather than a
// mirror. The colours come from the look's own palettes, the player's answers
// choosing among them. Trial grounds: ?bg=0 dark studio sweep, 1 pale paper,
// 2 the player's colour, 3 that with the place in it, 4 velvet, 5 black
// marble, 6 mercury, 7 brushed steel.

import { SketchPass, VS, program } from '../gl/sketchpass.js';
import { PALETTE_GLSL } from '../flat/palette.js';

const FS = `#version 300 es
precision highp float;
uniform sampler2D uWorld;
uniform sampler2D uPlant;   // premultiplied; green for line, red for an area to be outlined
uniform sampler2D uLayer;   // how near each thing in the place is: 0 for the sky
uniform sampler2D uField;   // the plant blurred, in float: line and area fine, line and area wide (see BLUR)
uniform int uBg;
uniform float uTime;      // seconds
uniform vec3 uLight;      // the void's light: one ground's colour
uniform float uAmp;       // how far up it is: 1, or a wave through 0 as it turns to another
uniform float uGrow;      // 0 at the seed, towards 1 as it grows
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
 * The metal's field at p, and its slope. The blur itself is done before this
 * shader, in two passes into a float texture (BLUR below): done here from the
 * 8-bit sheet's mip levels it rippled, and every highlight on the metal
 * rippled with it. The flag picks the wider of the two blurs.
 *
 * The field is the lines, plus the outline of every area: an outline is
 * where an area's blurred cover passes through a band round a half.
 */
float ringOf(float a) { return smoothstep(0.1, 0.4, a) * smoothstep(0.95, 0.58, a); }
vec4 fld(vec2 p, float l) { return textureLod(uField, uvAt(p), l); }
float fieldAt(vec2 p, bool wide) {
  vec4 c = fld(p, 0.0);
  return wide ? c.z * 1.15 + ringOf(c.w) : c.x * 1.15 + ringOf(c.y);
}
vec3 fieldAndSlope(vec2 p, bool wide) {
  const float h = 0.6;
  float f = fieldAt(p, wide);
  float dx = fieldAt(p + vec2(h, 0.0), wide) - fieldAt(p - vec2(h, 0.0), wide);
  float dy = fieldAt(p + vec2(0.0, h), wide) - fieldAt(p - vec2(0.0, h), wide);
  return vec3(f, vec2(dx, dy) / (2.0 * h));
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

const vec2 KEY_ = vec2(-0.6, -0.8);
float fbm(vec2 p) {
  float a = 0.5, t = 0.0;
  for (int i = 0; i < 5; i++) { t += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
  return t;
}
float fbm3(vec2 p) {
  float a = 0.5, t = 0.0;
  for (int i = 0; i < 3; i++) { t += a * vnoise(p); p = p * 2.1 + vec2(17.1, 9.3); a *= 0.45; }
  return t;
}

/** Crushed velvet: deep folds, dark where they face you, a sheen of the lit colour where they turn away. */
float velvetH(vec2 p) { return fbm3(p * 0.0022 + 1.1 * vec2(fbm3(p * 0.0016), fbm3(p * 0.0016 + 5.2))); }
vec3 velvet(vec2 p, float pool) {
  float e = 1.5;
  float h = velvetH(p);
  vec2 g = vec2(velvetH(p + vec2(e, 0.0)) - h, velvetH(p + vec2(0.0, e)) - h) / e;
  vec3 n = normalize(vec3(-g * 650.0, 1.0));
  vec3 L = normalize(vec3(KEY_ * 0.8, 0.6));
  float dif = max(dot(n, L), 0.0);
  // (the pile: fine, uneven, catching the light hair by hair)
  float pile = vnoise(p * 1.3) * 0.6 + hash21(floor(p * 2.0)) * 0.4;
  float sheen = pow(1.0 - n.z, 1.4) * (0.6 + 0.8 * pile);
  vec3 c = mix(uRamp[0] * 0.6, uRamp[1], dif * 0.9) + uRamp[3] * sheen * 0.9;
  return c * mix(0.55, 1.1, pool);
}

/** Polished black stone with veins, the key light a broad soft gleam across it. */
vec3 marble(vec2 p, vec2 uv, float pool) {
  float w = fbm3(p * 0.003) * 5.0;
  float v1 = abs(sin(p.x * 0.0035 + p.y * 0.0021 + w));
  float v2 = abs(sin(p.x * -0.002 + p.y * 0.005 + w * 1.4 + 2.0));
  float vein = pow(1.0 - v1, 140.0) * 0.7 + pow(1.0 - v2, 240.0) * 0.45 + pow(1.0 - v1, 8.0) * 0.06;
  float cloud = fbm(p * 0.006 + w * 0.15);
  vec3 c = vec3(0.022, 0.022, 0.026) + mix(uRamp[0], vec3(0.05), 0.4) * cloud * 0.5;
  c += mix(vec3(0.7, 0.68, 0.64), uRamp[3], 0.3) * vein * smoothstep(0.3, 0.7, fbm(p * 0.004 + 3.0));
  float gleam = smoothstep(0.9, 0.0, length((uv - vec2(0.25, 0.15)) * vec2(0.8, 1.6)));
  return c + vec3(0.22, 0.22, 0.24) * gleam * gleam + vec3(0.05) * pool;
}

/** Mercury: the sigil floats in a pool of liquid metal, slow broad swells mirroring the same studio. */
vec3 env(vec3 r, vec3 floorC);
vec3 mercury(vec2 p, float pool) {
  float e = 2.0;
  float h = fbm3(p * 0.0018 + vec2(fbm3(p * 0.001), 0.0));
  vec2 g = vec2(fbm3((p + vec2(e, 0.0)) * 0.0018 + vec2(fbm3((p + vec2(e, 0.0)) * 0.001), 0.0)) - h,
                fbm3((p + vec2(0.0, e)) * 0.0018 + vec2(fbm3((p + vec2(0.0, e)) * 0.001), 0.0)) - h) / e;
  vec3 n = normalize(vec3(-g * 70.0, 1.0));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  return env(r, uRamp[1]) * 0.7 * mix(0.6, 1.0, pool);
}

/** Brushed steel: fine streaks along it, and the long gleam such metal has. */
vec3 steel(vec2 p, float pool) {
  float brush = vnoise(vec2(p.x * 0.015, p.y * 1.7)) * 0.6 + vnoise(vec2(p.x * 0.05, p.y * 3.1)) * 0.4;
  vec3 c = mix(vec3(0.3, 0.31, 0.33), uRamp[2], 0.12) * (0.82 + 0.3 * brush);
  c += vec3(0.32) * exp(-pow((p.x / 1200.0 - 0.32) / 0.16, 2.0)) * (0.7 + 0.3 * brush);
  return c * mix(0.7, 1.05, pool);
}

/** Where the key light is: a big softbox up and to the left, as the shadows say. */
const vec2 KEY = vec2(-0.6, -0.8);

/**
 * What the chrome shows, looking along r (y down the page, z towards the
 * viewer). Head on it shows the dark room behind the camera, so the metal is
 * dark where it faces you; towards its edges it shows what is round it: the
 * key softbox up to the left, a strip light on the right, a pale ceiling
 * above with a soft horizon under it, and below that the floor it lies on
 * (floorC), which is what ties it to its ground: every line carries the
 * floor's colour along its underside. Nothing in it is sharp: a mirror
 * shows every waver of its surface against a sharp edge.
 */
vec3 env(vec3 r, vec3 floorC) {
  float el = length(r.xy);                       // 0 straight back at you, 1 at a graze
  vec2 d = r.xy / max(el, 1e-4);
  vec3 room = mix(vec3(0.03, 0.03, 0.035), vec3(0.15, 0.15, 0.16), smoothstep(0.3, -0.6, r.y)) + floorC * 0.06;
  vec3 sheet = floorC * mix(0.55, 0.95, smoothstep(0.0, 0.9, d.y));
  vec3 ceil = mix(vec3(0.9, 0.89, 0.87), vec3(0.5), smoothstep(0.1, 0.95, -d.y));
  vec3 world = mix(sheet, ceil, smoothstep(-0.08, 0.16, -d.y));
  world *= 1.0 - 0.55 * exp(-pow((-d.y - 0.03) / 0.11, 2.0));
  float key = smoothstep(0.5, 0.85, dot(d, normalize(KEY))) * smoothstep(0.3, 0.65, el);
  float strip = smoothstep(0.82, 0.97, d.x) * smoothstep(0.5, 0.85, el);
  world += vec3(1.2, 1.18, 1.12) * key + vec3(0.6) * strip;
  vec3 c = mix(room, world, smoothstep(0.04, 0.55, el));
  float box = 1.0 - smoothstep(0.12, 0.32, length((r.xy - vec2(-0.28, -0.34)) * vec2(1.0, 0.8)));
  return c + vec3(0.95, 0.94, 0.92) * box;
}

uvec3 hash3(uvec2 q) {
  uvec3 v = uvec3(q, q.x ^ q.y) * uvec3(1664525u, 1013904223u, 2654435761u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}

/** The last touch: grain, heavy as on a print of a photograph for the void, faint otherwise. */
vec3 finish(vec3 c, vec2 p) {
  if (uBg == 8) {
    // (film grain: about a pixel of the page each, every channel its own, as
    // strong in the black as in the light)
    uvec3 h = hash3(uvec2(gl_FragCoord.xy / max(1.0, uPx * 0.75)) + uvec2(uint(uTime * 24.0) * 7919u, 0u));
    vec3 n = vec3(h & 0xffffu) / 65535.0 - 0.5;
    float lum = (float((h.x >> 16) & 0xffffu) / 65535.0 - 0.5);
    c += n * 0.11 + lum * 0.08;
  }
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  vec2 view = uRes / uPx;
  vec2 uv = p / view;

  // ---- the backdrop: a seamless sweep, lit by the same key as the metal ----
  // (a pool of light up and to the left, falling off to the far corner)
  float pool = smoothstep(1.3, 0.0, length((uv - vec2(0.3, 0.2)) * vec2(1.0, 1.2)));
  float edge = smoothstep(0.45, 1.15, length((uv - 0.5) * vec2(1.4, 1.2)));
  vec3 base, lit, floorC;
  if (uBg == 0) {          // dark studio: graphite, the player's colour only in the light it gives
    base = mix(vec3(0.05, 0.05, 0.055), uRamp[0], 0.45);
    lit = mix(vec3(0.2, 0.2, 0.21), uRamp[1], 0.4);
    floorC = mix(uRamp[2], uRamp[3], 0.3);
  } else if (uBg == 1) {   // pale paper
    base = mix(vec3(0.72, 0.71, 0.69), uRamp[4], 0.2);
    lit = mix(vec3(0.95, 0.94, 0.92), uRamp[4], 0.12);
    floorC = mix(base, uRamp[3], 0.25);
  } else {                 // the player's colour, as a sweep of paper
    base = mix(uRamp[1], uRamp[2], 0.55);
    lit = mix(uRamp[2], uRamp[3], 0.45);
    floorC = uRamp[2];
  }
  vec3 col = mix(base, lit, pool) * (1.0 - 0.35 * edge);
  if (uBg == 3) col = mix(col, landTone(col, softNear(p)), 0.6);
  if (uBg == 4) { col = velvet(p, pool) * (1.0 - 0.3 * edge); floorC = uRamp[2]; }
  if (uBg == 5) { col = marble(p, uv, pool) * (1.0 - 0.3 * edge); floorC = vec3(0.12); }
  if (uBg == 6) { col = mercury(p, pool) * (1.0 - 0.3 * edge); floorC = uRamp[1]; }
  if (uBg == 7) { col = steel(p, pool) * (1.0 - 0.3 * edge); floorC = vec3(0.45); }
  // a void of light: black above, the player's colour rising from below, as
  // under a pendant photographed hanging in the dark
  bool void_ = uBg == 8;
  vec3 glowC = vec3(0.0);
  if (void_) {
    // One light from below, in the colour of the ground the player's answers
    // lean to; it changes only when they cross into another's, by going down
    // into the black and coming up again in the new colour. Its top rises as
    // the plant grows, and breathes a little.
    float amp = uAmp;
    vec3 c = uLight;
    float t = uv.y + 0.22 * uGrow + 0.015 * sin(uTime * 0.35 + uv.x * 2.5);
    col = c * pow(smoothstep(0.3, 1.05, t), 1.5) * amp;
    vec3 light = c;
    floorC = c * (0.35 + 0.65 * amp);
    vec3 bot = light;
    glowC = mix(vec3(0.75, 0.8, 0.95), bot, 0.35);
  }
  // a fine grain, as on paper photographed close
  col *= 0.985 + 0.03 * vnoise(p * 0.35 + 7.0);
  col += (hash21(floor(p * uPx)) - 0.5) * 0.012;
  vec3 shadeCol = col * vec3(0.32, 0.31, 0.33);

  // nothing of the plant near: the backdrop is all there is
  vec4 n1 = fld(p, lod(16.0)), n2 = fld(p - vec2(9.0, 13.0), lod(16.0));
  if (max(n1.z + n1.w, n2.z + n2.w) < 0.0005) { outColour = vec4(finish(col, p), 1.0); return; }

  // ---- what the metal does to the backdrop: occlusion, a soft shadow, a contact shadow ----
  // (the lines, and the outlines of the areas: not the areas, which are open)
  vec4 a8 = fld(p, lod(8.0));
  // (hanging in the void it touches nothing, so it throws no shadow)
  float grounded = void_ ? 0.0 : 1.0;
  col = mix(col, shadeCol, smoothstep(0.0, 0.35, a8.z + a8.w * 0.2) * 0.2 * grounded);
  float soft = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec4 c = fld(p - vec2(9.0, 13.0) + vec2(cos(a), sin(a)) * 3.0, lod(3.0));
    soft += c.z + c.w * 0.2;
  }
  soft = smoothstep(0.0, 0.28, soft / 8.0);
  col = mix(col, shadeCol, soft * 0.7 * grounded);
  float fc = fieldAt(p - vec2(1.6, 2.4), false);
  col = mix(col, shadeCol * 0.6, smoothstep(CUT - 0.12, CUT + 0.1, fc) * 0.6 * grounded);

  // ---- the metal ----
  vec3 fd = fieldAndSlope(p, false);
  // (the heat of the metal still pouring: see Sketch.drawHeat; molten, it swells a little)
  float hot = clamp(textureLod(uPlant, uvAt(p), lod(1.5)).b * 1.2, 0.0, 1.0);
  float f = fd.x + hot * 0.15;
  float aa = max(length(fd.yz), 1e-4) / uPx;
  float cover = clamp((f - CUT) / aa + 0.5, 0.0, 1.0);
  if (cover > 0.001) {
    // a round bar: its round from the wider blur, whose slope runs from
    // nothing on the crest to most at the edge; the sharp field steepens it
    // right at the edge
    vec3 wide = fieldAndSlope(p, true);
    vec2 gh = wide.yz * 15.0;
    const float W = 0.3;
    float q = 1.0 - clamp((f - CUT) / W, 0.0, 1.0);
    gh += fd.yz * q * q * 6.0;
    float gl = length(gh);
    if (gl > 8.0) gh *= 8.0 / gl;
    vec3 n = normalize(vec3(-gh, 1.0));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    float fres = pow(1.0 - n.z, 4.0);
    vec3 metal = env(r, floorC) * mix(0.62, 1.0, fres);
    vec3 L = normalize(vec3(KEY * 0.75, 0.66));
    if (void_) {
      // worn silver, not a mirror: the reflection dulled towards an even grey,
      // smudged, scratched, a little tarnish
      metal = mix(metal, vec3(0.3, 0.31, 0.33) + floorC * 0.15, 0.3);
      float smudge = fbm(p * 0.09 + 11.0);
      metal *= 0.72 + 0.45 * smudge;
      // (a scratch here and there, not a hatching: far apart, short, faint)
      float sc1 = pow(abs(sin(dot(p, vec2(0.83, 0.55)) * 0.13 + vnoise(p * 0.03) * 4.0)), 600.0);
      float sc2 = pow(abs(sin(dot(p, vec2(-0.4, 0.92)) * 0.17 + vnoise(p * 0.03 + 3.0) * 4.0)), 600.0);
      metal += vec3(0.3) * (sc1 * smoothstep(0.7, 0.8, vnoise(p * 0.06)) + sc2 * smoothstep(0.72, 0.82, vnoise(p * 0.05 + 7.0)));
      metal = mix(metal, metal * vec3(0.55, 0.6, 0.55), smoothstep(0.55, 0.8, fbm(p * 0.04 + 2.0)) * 0.5);
      // and its rim catches the light, burning a little
      metal += glowC * pow(1.0 - n.z, 3.0) * 0.25;
    }
    metal += vec3(1.0, 0.98, 0.95) * pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 140.0) * 1.4;
    // molten where it is newest: white at the tip, through orange to a dull
    // red, and back to silver as it cools
    if (hot > 0.01) {
      vec3 heat = mix(mix(vec3(0.45, 0.04, 0.02), vec3(1.0, 0.36, 0.05), smoothstep(0.08, 0.5, hot)),
                      vec3(1.0, 0.93, 0.78), smoothstep(0.55, 1.0, hot));
      metal = mix(metal, heat * (1.05 + 0.35 * n.z) + metal * 0.2, smoothstep(0.02, 0.4, hot));
    }
    col = mix(col, metal, cover);
  }
  outColour = vec4(finish(col, p), 1.0);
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

/**
 * The plant blurred for the metal, one direction at a time, into a float
 * texture: r, g the lines and the areas at the fine blur (the metal's edge),
 * b, a the same at the wide one (its round, and its shadow). From the plant
 * sheet on the first pass, from the first pass's own output on the second.
 */
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uDir;
uniform vec2 uSig;      // the two blurs, in device pixels
uniform vec2 uRes;
uniform int uFirst;
out vec4 o;
void main() {
  vec2 px = gl_FragCoord.xy;
  vec4 acc = vec4(0.0);
  vec2 ws = vec2(0.0);
  int R = int(ceil(uSig.y * 3.0));
  for (int i = -64; i <= 64; i++) {
    if (i < -R || i > R) continue;
    float x = float(i);
    vec2 w = exp(-x * x / (2.0 * uSig * uSig));
    vec4 c = textureLod(uSrc, (px + uDir * x) / uRes, 0.0);
    vec4 v = uFirst == 1 ? c.grgr : c;
    acc += v * w.xxyy;
    ws += w;
  }
  o = acc / ws.xxyy;
}`;

/** Where the plant's root is: the sigil's mirror and its hinge. */
const rootOf = (plant) => plant?.sections?.[0]?.segments?.[0]?.points?.[0] ?? null;

/** How long the void takes to go down into the black and come up in a new colour. */
const TURN_MS = 3600;

/** A ground's light: between its middle and its light tone. */
function lightOf(g) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const a = rgb(g.ramp[2]), b = rgb(g.ramp[3]);
  return new Float32Array(a.map((q, i) => q + (b[i] - q) * 0.45));
}

export class RendererIron extends SketchPass {
  constructor(canvas) {
    super(canvas, FS, 'iron', 'iron');
    this.wantsLayer = true;
    this.paletteLook = { curated: GROUNDS };
    const gl = this.gl;
    this.float = !!gl.getExtension('EXT_color_buffer_float');
    this.blurProg = program(gl, VS, BLUR);
    this.fbo = gl.createFramebuffer();
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('bg') : null;
    this.bg = q === null ? 8 : Number(q) || 0;
    this.animated = this.bg === 8;
  }

  /** A float target the size of the page (8 bits where float is not to be had). */
  target(name) {
    const gl = this.gl;
    if (this[name] && this[name + 'W'] === this.pw && this[name + 'H'] === this.ph) return this[name];
    if (!this[name]) this[name] = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this[name]);
    if (this.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.pw, this.ph, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.pw, this.ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    // (the field is read at its mip levels too, for the shadow; the pass between is not)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === 'texField' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this[name + 'W'] = this.pw; this[name + 'H'] = this.ph;
    return this[name];
  }

  /** The two blur passes; the plant sheet is on unit 1 by now. */
  blur(gl) {
    const tmp = this.target('texTmp');
    const field = this.target('texField');
    const P = this.blurProg;
    const U = (n) => gl.getUniformLocation(P, n);
    gl.useProgram(P);
    gl.uniform2f(U('uSig'), 2.2 * this.dpr, 3.6 * this.dpr);
    gl.uniform2f(U('uRes'), this.pw, this.ph);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.pw, this.ph);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(P, 'aPos');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const pass = (src, unit, dst, dir, first) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, dst, 0);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(U('uSrc'), unit);
      gl.uniform2f(U('uDir'), dir[0], dir[1]);
      gl.uniform1i(U('uFirst'), first ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(this.texPlant, 1, tmp, [1, 0], true);
    pass(tmp, 4, field, [0, 1], false);
    gl.disableVertexAttribArray(a);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  uniforms(gl, U, fresh) {
    if (fresh) {
      this.blur(gl);
      gl.useProgram(this.prog);
      gl.viewport(0, 0, this.pw, this.ph);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.texField);
    }
    gl.uniform1i(U('uField'), 3);
    gl.uniform1i(U('uBg'), this.bg);
    // The void's light: one ground's colour, held until the player's lean
    // crosses into another ground's (with a margin, so a lean on the line
    // does not flicker), and then a single wave down into the black and up
    // again in the new colour.
    const key = this.palette?.key;
    if (key) {
      const now = performance.now();
      const h = (((key[0] % 1) + 1) % 1) * 360;
      const dist = (g) => Math.abs((((g.hue - h) % 360) + 540) % 360 - 180);
      let near = 0;
      GROUNDS.forEach((g, i) => { if (dist(g) < dist(GROUNDS[near])) near = i; });
      if (this.ground === undefined) this.ground = near;
      if (this.next === undefined && near !== this.ground && dist(GROUNDS[near]) + 12 < dist(GROUNDS[this.ground])) {
        this.next = near;
        this.turnAt = now;
      }
      let amp = 1;
      if (this.next !== undefined) {
        const t = Math.min(1, (now - this.turnAt) / TURN_MS);
        amp = 0.5 + 0.5 * Math.cos(Math.PI * 2 * t);
        if (t >= 0.5) this.ground = this.next;
        if (t >= 1) this.next = undefined;
      }
      gl.uniform3fv(U('uLight'), lightOf(GROUNDS[this.ground]));
      gl.uniform1f(U('uAmp'), amp);
    }
    gl.uniform1f(U('uGrow'), this.grow ?? 0);
  }

  // The sigil is mirrored about the plant's root, so the camera keeps the root
  // in the middle of the page rather than the middle of the latest growth.
  // (from the plant itself when it is given: before the first frame is drawn
  // the renderer has not seen it, and the first framing went to the plant's
  // middle and stayed there)
  camXToCentre(x, plant) { return this.sketch.camXToCentre(rootOf(plant)?.x ?? this.rootX ?? x); }

  /** How far the sigil reaches either side of its root: both halves, opened as far as they are. */
  halfWidth(plant) {
    const r = rootOf(plant);
    const b = plant?.bounds;
    if (!r || !b) return 0;
    const dx = Math.max(Math.abs(b.maxX - r.x), Math.abs(b.minX - r.x));
    const dy = Math.max(Math.abs(b.maxY - r.y), Math.abs(b.minY - r.y));
    const a = ((this.sketch.openDeg ?? 0) * Math.PI) / 180;
    return dx * Math.cos(a) + dy * Math.sin(a) + 40;
  }

  render(plant, cam, time, sections, reveal = null) {
    this.rootX = plant?.sections?.[0]?.segments?.[0]?.points?.[0]?.x;
    // how far it has grown, for the void's light to rise with it (eased: a new section is not a jump)
    const n = (plant?.sections?.length ?? 0) + (reveal ? reveal.progress : 0);
    this.grow = 1 - Math.exp(-n / 30);
    super.render(plant, cam, time, sections, reveal);
  }
}
