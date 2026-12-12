/**
 * Monolith (1.3, rebuilt after Review 1, D115 / D119): a fast descent down an endless shaft through a kitbashed
 * megastructure. Thousands of slabs, fins, ribs, pipes, beams and window panels on four walls; the sun comes in
 * sideways through openings in the walls and falls across the shaft as hard shafts in the haze.
 *
 * The picture, pass by pass:
 *   shadow     the structure from the sun (an orthographic depth map that follows the camera, snapped to its texels)
 *   main       PBR (GGX) metal and concrete, every box edge bevelled so its rims catch the light, warm windows and
 *              strip lights; three targets: direct light, ambient light (so occlusion only darkens the ambient), normals
 *   half-res   ambient occlusion (hemisphere samples against depth) and the haze, ray marched through the sun's
 *              shadow map (light shafts through the gaps, striped by fins and ribs)
 *   composite  surfaces + haze (depth-aware upsample) + the void beyond the openings
 *   blur       camera motion blur from depth (lit edges stream into streaks), a fixed shutter: the same at any frame rate
 *
 *   kicks       a lunge down the shaft; a wave of light runs down the strip lights and windows; some panels punch out
 *   snares      the sun shafts flare (the haze thickens in the light)
 *   hats        windows flicker
 *   bass        the haze;  mids: the panels breathe in and out
 *   build       faster, more roll;  drop: the walls part into a vast hall and the light blazes;  calm: slow, look up
 * Cameras: the shared director (shared/director.ts) on seven shots, each a scene you can pick.
 */
import { createRng, lookAt, mat4, multiply, perspective, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive } from './drive';

// ── World ───────────────────────────────────────────────────────
/** The shaft's half-width; the camera keeps inside the flight tube (|x|, |z| < TUBE); nothing is built in it. */
const W0 = 9, TUBE = 4.2;
/** One tile of the walls (wrapped round the camera: LO below it, LEN − LO above). */
const LEN = 300, LO = 200;
/** How far the walls part on a drop. */
const OPEN = 6;
const NEAR = 0.08, FAR = 420;
const DEG = Math.PI / 180;
/** Shadow map size, AO samples, haze steps, blur samples, per quality. */
const MQ: Record<QualityParams['level'], { shadow: number; ao: number; vol: number; blur: number }> = {
  low: { shadow: 1024, ao: 0, vol: 20, blur: 8 },
  medium: { shadow: 2048, ao: 8, vol: 36, blur: 12 },
  high: { shadow: 4096, ao: 14, vol: 56, blur: 20 },
};
/** Toward the sun: from +x (a little +z), 40° up: it comes in through the openings of wall 0 (and a few of wall 2). */
const SUN: Vec3 = (() => { const v: Vec3 = [0.74, 0.64, 0.2]; const l = Math.hypot(...v); return v.map((x) => x / l) as Vec3; })();

// Materials
const CONCRETE = 0, DARK = 1, STEEL = 2, WINDOWS = 3, STRIP = 4;

/** The box transform, shared by the shadow and main passes. */
const INST = `
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_n;
layout(location = 2) in vec4 a_i0;   // wall, u (along the wall), y, w (centre's distance in from the wall plane)
layout(location = 3) in vec4 a_i1;   // size along the wall, height, depth, random
layout(location = 4) in vec4 a_i2;   // material, emissive kind, movable, spans (stretches when the walls part)
// Positions are relative to the fall (the camera's height is 0): u_camFrac = its height mod LEN, u_camPass = which
// tile it's in (mod 64), so nothing loses precision however far it falls.
uniform float u_camFrac, u_camPass, u_W, u_dW, u_punch, u_punchN, u_breath, u_time;
const vec3 OUTN[4] = vec3[4](vec3(1.0, 0.0, 0.0), vec3(-1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, -1.0));
const vec3 TANG[4] = vec3[4](vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, -1.0), vec3(-1.0, 0.0, 0.0), vec3(1.0, 0.0, 0.0));
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void boxOf(out vec3 c, out vec3 T, out vec3 O, out vec3 S, out float pass) {
  int k = int(a_i0.x + 0.5);
  float rel = a_i0.z - u_camFrac + ${LO.toFixed(1)};
  float pl = floor(rel / ${LEN.toFixed(1)});
  float y = -${LO.toFixed(1)} + rel - pl * ${LEN.toFixed(1)};
  pass = mod(pl - u_camPass, 64.0);
  float rnd = a_i1.w, w = a_i0.w;
  if (a_i2.z > 0.5) {
    // Movable panels: a little different every pass down the tile, breathing with the mids, punched out on kicks.
    w += (hash2(vec2(rnd * 91.7, pass)) - 0.5) * 0.9;
    w += 0.3 * sin(u_time * 0.45 + rnd * 40.0) * u_breath;
    w += u_punch * step(0.7, hash2(vec2(rnd * 7.3, u_punchN))) * 1.3;
  }
  T = TANG[k]; O = OUTN[k];
  c = O * (u_W - w) + T * a_i0.y + vec3(0.0, y, 0.0);
  S = vec3(a_i1.x + a_i2.w * 2.0 * u_dW, a_i1.y, a_i1.z);
}
vec3 placeOf(vec3 c, vec3 T, vec3 O, vec3 S) { return c + T * (a_pos.x * S.x) + vec3(0.0, a_pos.y * S.y, 0.0) + O * (a_pos.z * S.z); }
`;

const SHADOW_VERT = `#version 300 es
precision highp float;
${INST}
uniform mat4 u_vp;
void main() { vec3 c, T, O, S; float pass; boxOf(c, T, O, S, pass); gl_Position = u_vp * vec4(placeOf(c, T, O, S), 1.0); }`;
const SHADOW_FRAG = `#version 300 es
precision mediump float;
void main() {}`;

const MAIN_VERT = `#version 300 es
precision highp float;
${INST}
uniform mat4 u_vp;
out vec3 v_wp;
out vec3 v_lp;
flat out vec3 v_ln, v_T, v_O, v_S;
flat out vec4 v_m;
void main() {
  vec3 c, T, O, S; float pass; boxOf(c, T, O, S, pass);
  vec3 p = placeOf(c, T, O, S);
  v_wp = p; v_lp = a_pos * S; v_ln = a_n; v_T = T; v_O = O; v_S = S;
  v_m = vec4(a_i2.x, a_i2.y, a_i1.w, hash2(vec2(a_i1.w * 13.1, pass)));
  gl_Position = u_vp * vec4(p, 1.0);
}`;

const MAIN_FRAG = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 v_wp;
in vec3 v_lp;
flat in vec3 v_ln, v_T, v_O, v_S;
flat in vec4 v_m;
uniform vec3 u_eye, u_L, u_sun, u_ambHi, u_ambLo, u_win, u_stripC, u_stripW;
uniform float u_wave, u_waveK, u_glow, u_hatN, u_fade, u_shadowTexel;
uniform mat4 u_lightVP;
uniform sampler2DShadow u_shadow;
layout(location = 0) out vec4 o_direct;
layout(location = 1) out vec4 o_amb;
layout(location = 2) out vec4 o_n;
const float PI = 3.14159265;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return 0.5 * vn(p) + 0.3 * vn(p * 2.3 + 7.1) + 0.2 * vn(p * 5.1 + 3.7); }
float shadowAt(vec3 p) {
  vec4 lc = u_lightVP * vec4(p, 1.0);
  vec3 s = lc.xyz * 0.5 + 0.5;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
  float o = u_shadowTexel * 0.75, z = s.z - 0.0015;
  return 0.25 * (texture(u_shadow, vec3(s.xy + vec2(-o, -o), z)) + texture(u_shadow, vec3(s.xy + vec2(o, -o), z))
               + texture(u_shadow, vec3(s.xy + vec2(-o, o), z)) + texture(u_shadow, vec3(s.xy + vec2(o, o), z)));
}
/** The light in the shaft, by direction: dim teal from below and the sides, brighter cream from above and the sun. */
vec3 env(vec3 r, float rough) {
  float up = smoothstep(-0.6, 1.0, r.y);
  vec3 c = mix(u_ambLo, u_ambHi, up * up);
  float s = max(dot(r, u_L), 0.0);
  return c + u_sun * 0.08 * pow(s, mix(24.0, 3.0, rough));
}
void main() {
  float mat = v_m.x, em = v_m.y, rnd = v_m.z, ph = v_m.w;
  // Fragments right at the lens dither away (the camera never flies through a box, but a fin can graze the frame).
  float dEye = length(v_wp - u_eye);
  if (dEye < 0.35 && h2(gl_FragCoord.xy) > (dEye - 0.1) / 0.25) discard;
  // Wall coordinates (continuous across boxes on one plane): along the wall, up, in.
  vec3 q = vec3(dot(v_wp, v_T), v_wp.y, dot(v_wp, v_O));
  vec3 aN = abs(v_ln);
  vec2 uv = aN.x > 0.5 ? q.zy : aN.y > 0.5 ? q.xz : q.xy;
  // Bevels: near an edge the normal leans out, so every rim catches the light. Widened to a pixel at distance and
  // dimmed to match (no shimmer).
  vec3 ln = v_ln;
  vec3 half_ = 0.5 * v_S;
  float rb = min(0.09, 0.22 * min(min(v_S.x, v_S.y), v_S.z));
  float edge = 0.0;
  for (int i = 0; i < 3; i++) {
    if (aN[i] > 0.5) continue;
    float e = half_[i] - abs(v_lp[i]);
    float fw = fwidth(v_lp[i]);
    float rbe = max(rb, 1.3 * fw);
    float b = (1.0 - smoothstep(0.0, rbe, e)) * (rb / rbe);
    ln[i] += sign(v_lp[i]) * b * 1.4;
    edge = max(edge, b);
  }
  ln = normalize(ln);
  vec3 n = normalize(v_T * ln.x + vec3(0.0, ln.y, 0.0) + v_O * ln.z);
  vec3 fn = normalize(v_T * v_ln.x + vec3(0.0, v_ln.y, 0.0) + v_O * v_ln.z);
  // Materials.
  vec3 alb; float rough, metal; vec3 emis = vec3(0.0);
  float stain = fbm(uv * 0.35 + rnd * 17.0);
  float wave = u_waveK * exp(-pow(-v_wp.y - u_wave, 2.0) / 30.0);
  if (mat < 0.5) {            // board-marked concrete
    float board = 0.93 + 0.07 * step(0.9, fract(uv.y * 2.2 + rnd));
    vec2 pc = fract(uv / vec2(2.4, 1.2));
    float joint = max(step(pc.x, 0.012), step(pc.y, 0.02));
    vec2 th = fract(uv / vec2(0.6, 0.6)) - 0.5;
    float tie = 1.0 - 0.6 * smoothstep(0.05, 0.03, length(th));
    alb = vec3(0.3, 0.28, 0.255) * (0.7 + 0.55 * stain) * board * (0.85 + 0.3 * vn(uv * 9.0)) * (1.0 - 0.45 * joint) * tie;
    rough = 0.82; metal = 0.0;
  } else if (mat < 1.5) {     // dark painted metal, panel seams
    vec2 g = abs(fract(uv / vec2(1.2, 0.6) + rnd) - 0.5);
    float seam = smoothstep(0.47, 0.49, max(g.x * 1.0, g.y));
    alb = vec3(0.07, 0.08, 0.085) * (0.8 + 0.4 * stain) * (1.0 - 0.6 * seam);
    rough = 0.38 + 0.25 * stain + 0.3 * seam; metal = 0.85;
  } else if (mat < 2.5) {     // brushed steel, streaked along its length
    float br = vn(vec2(uv.x * 40.0, uv.y * 0.6));
    alb = vec3(0.56, 0.6, 0.62) * (0.8 + 0.25 * br);
    rough = 0.2 + 0.18 * stain + 0.08 * br; metal = 1.0;
  } else if (mat < 3.5) {     // window panels: a grid of rooms, some lit (they flicker with hats)
    alb = vec3(0.05, 0.055, 0.06); rough = 0.5; metal = 0.7;
    if (v_ln.z < -0.5) {
      vec2 cell = uv / vec2(0.6, 0.8);
      vec2 ci = floor(cell), cf = fract(cell);
      float win = step(0.12, cf.x) * step(cf.x, 0.88) * step(0.15, cf.y) * step(cf.y, 0.8);
      float hc = h2(ci + rnd * 31.0 + ph * 7.0);
      float on = step(0.68, hc);
      on *= 1.0 - step(0.93, h2(ci * 1.7 + u_hatN * 0.13)) * step(0.8, hc);
      vec3 tint = mix(u_win, u_win * vec3(1.0, 1.15, 1.35), h2(ci + 3.1));
      emis = tint * win * on * (0.7 + 1.6 * h2(ci + 9.2)) * (1.0 + 1.5 * wave) * u_glow;
      alb = mix(alb, vec3(0.02), win);
    }
  } else {                    // strip lights
    alb = vec3(0.05); rough = 0.4; metal = 0.0;
    emis = (em < 0.5 ? u_stripC : u_stripW) * (2.2 + 0.6 * rnd) * (1.0 + 1.6 * wave) * u_glow;
  }
  // Grime in the crevices (lower faces darker) and an occasional rust streak running down.
  alb *= 0.8 + 0.2 * smoothstep(-1.0, 1.0, fn.y);
  // Light.
  vec3 V = normalize(u_eye - v_wp);
  float NdV = max(dot(n, V), 1e-3);
  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec3 Fv = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NdV, 5.0);
  float NdL = max(dot(n, u_L), 0.0);
  vec3 direct = vec3(0.0);
  if (NdL > 0.0 && dot(fn, u_L) > -0.2) {
    float sh = shadowAt(v_wp + fn * 0.08) * smoothstep(${(LEN - LO - 5).toFixed(1)}, ${(LEN - LO - 45).toFixed(1)}, v_wp.y);
    vec3 H = normalize(u_L + V);
    float a = rough * rough, a2 = a * a;
    float NdH = max(dot(n, H), 0.0);
    float den = NdH * NdH * (a2 - 1.0) + 1.0;
    float D = a2 / (PI * den * den);
    float k = (rough + 1.0) * (rough + 1.0) / 8.0;
    float G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    vec3 spec = D * G * F / (4.0 * NdL * NdV + 1e-4);
    vec3 kd = (1.0 - F) * (1.0 - metal);
    direct = (kd * alb / PI + spec) * u_sun * NdL * sh;
  }
  vec3 kdA = (1.0 - Fv) * (1.0 - metal);
  vec3 amb = kdA * alb * env(n, 1.0) + Fv * env(reflect(-V, n), rough) * (1.0 + 0.6 * edge);
  // Lights roll off softly (a strip right by the lens glows, it doesn't burn a hole in the frame).
  float em_ = max(emis.r, max(emis.g, emis.b));
  emis /= 1.0 + 0.35 * max(em_ - 2.5, 0.0);
  o_direct = vec4((direct + emis) * u_fade, 1.0);
  o_amb = vec4(amb * u_fade, 1.0);
  o_n = vec4(fn * 0.5 + 0.5, rough);
}`;

/** Half resolution: ambient occlusion and the haze (in-scattered light, transmittance). */
const HALF_FRAG = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform sampler2D u_depth, u_norm;
uniform sampler2DShadow u_shadow;
uniform mat4 u_lightVP, u_vp;
uniform vec2 u_res;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_L, u_sun, u_hazeC, u_hazeLo, u_hazeHi;
uniform float u_tan, u_aspect, u_dens, u_shaftK, u_time, u_noiseY, u_W;
uniform int u_steps, u_ao;
layout(location = 0) out vec4 o_vol;
layout(location = 1) out vec4 o_ao;
const float NEAR = ${NEAR}, FAR = ${FAR.toFixed(1)}, MAXD = 170.0, PI = 3.14159265;
float lin(float d) { return NEAR * FAR / (FAR - d * (FAR - NEAR)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
/** Value noise, periodic in y over 14 cells (the haze's y is the fall's height mod 400: it wraps seamlessly). */
float hp(vec3 i) { i.y = mod(i.y, 14.0); return h31(i); }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hp(i), hp(i + vec3(1, 0, 0)), u.x), mix(hp(i + vec3(0, 1, 0)), hp(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(hp(i + vec3(0, 0, 1)), hp(i + vec3(1, 0, 1)), u.x), mix(hp(i + vec3(0, 1, 1)), hp(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float lit(vec3 p) {
  vec4 lc = u_lightVP * vec4(p, 1.0);
  vec3 s = lc.xyz * 0.5 + 0.5;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
  return texture(u_shadow, vec3(s.xy, s.z - 0.002));
}
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy) * 2;
  float d = texelFetch(u_depth, fp, 0).r;
  vec2 ndc = (vec2(fp) + 0.5) / u_res * 2.0 - 1.0;
  vec3 ray = u_fwd + ndc.x * u_right * u_tan * u_aspect + ndc.y * u_up * u_tan;   // forward component 1
  float vz = d >= 1.0 ? FAR : lin(d);
  float dist = vz * length(ray);
  vec3 rd = normalize(ray);
  float j = ign(gl_FragCoord.xy);
  // Ambient occlusion: hemisphere samples round the normal, tested against the depth buffer.
  float ao = 1.0;
  if (u_ao > 0 && d < 1.0) {
    vec3 P = u_eye + ray * vz;
    vec3 N = texelFetch(u_norm, fp, 0).xyz * 2.0 - 1.0;
    vec3 t1 = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), t2 = cross(N, t1);
    float occ = 0.0, R = 0.9;
    for (int i = 0; i < 16; i++) {
      if (i >= u_ao) break;
      float fi = (float(i) + j) / float(u_ao);
      float a = fi * 2.4 * 6.2831853 / 2.4 * 7.0 + j * 6.28;
      float r = sqrt(fi), h = sqrt(1.0 - fi);
      vec3 S = P + (t1 * cos(a) * r + t2 * sin(a) * r + N * h) * R * (0.25 + 0.75 * fi);
      vec4 c = u_vp * vec4(S, 1.0);
      vec2 su = c.xy / c.w * 0.5 + 0.5;
      if (any(lessThan(su, vec2(0.0))) || any(greaterThan(su, vec2(1.0)))) continue;
      float sz = lin(texture(u_depth, su).r);
      float diff = c.w - sz;
      occ += step(0.04, diff) * (1.0 - smoothstep(R * 0.8, R * 2.0, diff));
    }
    ao = 1.0 - occ / float(u_ao);
  }
  // The haze: marched to the surface (or MAXD), sunlight where the shadow map sees the sun.
  float tEnd = min(dist, MAXD);
  float cosT = dot(rd, u_L);
  float g = 0.55;
  float hg = (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * cosT, 1.5));
  float phase = 0.6 * hg + 0.4 / (4.0 * PI);
  vec3 ambH = mix(u_hazeC, u_hazeLo, smoothstep(0.0, -0.9, rd.y)) + u_hazeHi * smoothstep(0.1, 1.0, rd.y);
  vec3 acc = vec3(0.0);
  float T = 1.0;
  float prev = 0.0;
  for (int i = 0; i < 64; i++) {
    if (i >= u_steps) break;
    float f = (float(i) + j) / float(u_steps);
    float t = tEnd * f * f;
    float dt = t - prev; prev = t;
    vec3 p = u_eye + rd * t;
    float den = u_dens * (0.55 + 0.9 * vn3((p + vec3(0.0, u_noiseY, 0.0)) * vec3(0.07, 0.035, 0.07)));
    // The haze is the shaft's own: outside the walls the air is clear.
    den *= 1.0 - smoothstep(u_W + 2.0, u_W + 7.0, max(abs(p.x), abs(p.z)));
    // Past the ends of the tile there is nothing to cast shade: no sun there (it would light the haze above).
    float l = lit(p) * smoothstep(${(LEN - LO - 5).toFixed(1)}, ${(LEN - LO - 45).toFixed(1)}, p.y) * smoothstep(-${LO.toFixed(1)}, -${(LO - 40).toFixed(1)}, p.y);
    acc += T * den * (u_sun * phase * l * u_shaftK + ambH) * dt;
    T *= exp(-den * dt);
  }
  // Beyond MAXD (looking far down the shaft): the rest of the haze, unlit, analytically.
  if (dist > MAXD) { float rest = min(dist, FAR) - MAXD; float dd = u_dens * 1.0; acc += T * ambH * (1.0 - exp(-dd * rest)); T *= exp(-dd * rest); }
  o_vol = vec4(acc, T);
  o_ao = vec4(ao, 0.0, 0.0, 1.0);
}`;

const COMP_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_direct, u_amb, u_depth, u_vol, u_aoT;
uniform vec2 u_res;
uniform vec3 u_fwd, u_right, u_up, u_L, u_sun, u_voidLo, u_voidHi;
uniform float u_tan, u_aspect, u_fade, u_kick;
out vec4 frag;
const float NEAR = ${NEAR}, FAR = ${FAR.toFixed(1)};
float lin(float d) { return NEAR * FAR / (FAR - d * (FAR - NEAR)); }
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy);
  float d = texelFetch(u_depth, fp, 0).r;
  float z = d >= 1.0 ? FAR : lin(d);
  // Depth-aware upsample of the half-resolution haze and occlusion: the 4 nearest, weighted by depth likeness.
  vec2 hp = gl_FragCoord.xy * 0.5 - 0.5;
  ivec2 b = ivec2(floor(hp));
  vec2 fr = hp - vec2(b);
  ivec2 hs = textureSize(u_vol, 0) - 1;
  vec4 vol = vec4(0.0); float ao = 0.0, wsum = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    ivec2 c = clamp(b + o, ivec2(0), hs);
    float dz = texelFetch(u_depth, c * 2, 0).r;
    float zz = dz >= 1.0 ? FAR : lin(dz);
    float wb = (o.x == 1 ? fr.x : 1.0 - fr.x) * (o.y == 1 ? fr.y : 1.0 - fr.y);
    float w = (wb + 1e-3) / (1e-3 + abs(zz - z) / max(z, 1.0) * 30.0);
    vol += texelFetch(u_vol, c, 0) * w; ao += texelFetch(u_aoT, c, 0).r * w; wsum += w;
  }
  vol /= wsum; ao /= wsum;
  vec3 surf;
  if (d >= 1.0) {
    // The void past the openings: bright toward the sun, dim elsewhere.
    vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
    vec3 rd = normalize(u_fwd + ndc.x * u_right * u_tan * u_aspect + ndc.y * u_up * u_tan);
    float s = max(dot(rd, u_L), 0.0);
    surf = mix(u_voidLo, u_voidHi, smoothstep(-0.2, 0.8, rd.y)) + u_sun * (0.15 * pow(s, 8.0) + 0.6 * pow(s, 64.0));
    surf *= u_fade;
  } else {
    surf = texelFetch(u_direct, fp, 0).rgb + texelFetch(u_amb, fp, 0).rgb * (0.25 + 0.75 * ao);
  }
  // A soft shoulder on the haze: a beam right by the lens glows, it doesn't white out the frame.
  float m = max(vol.r, max(vol.g, vol.b));
  vol.rgb /= 1.0 + 1.2 * max(m - 0.35, 0.0);
  vec3 c = surf * vol.a + vol.rgb * u_fade;
  // The kick lifts the shadows and mid-tones (the whole frame reads the beat) and leaves the highlights (no clipping).
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= 1.0 + u_kick * (1.0 - smoothstep(0.5, 2.0, lum));
  frag = vec4(c, 1.0);
}`;

/** Camera motion blur: each pixel's own motion (from depth and the last camera) over a fixed shutter. */
const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_col, u_depth;
uniform vec2 u_res;
uniform mat4 u_prevVP;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_prevShift;
uniform float u_tan, u_aspect, u_velK, u_maxPx;
uniform int u_n;
out vec4 frag;
const float NEAR = ${NEAR}, FAR = ${FAR.toFixed(1)};
float lin(float d) { return NEAR * FAR / (FAR - d * (FAR - NEAR)); }
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float d = texelFetch(u_depth, ivec2(gl_FragCoord.xy), 0).r;
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 ray = u_fwd + ndc.x * u_right * u_tan * u_aspect + ndc.y * u_up * u_tan;
  vec3 P = u_eye + ray * (d >= 1.0 ? FAR : lin(d));
  vec4 pc = u_prevVP * vec4(P + u_prevShift, 1.0);
  vec2 v = (ndc - pc.xy / max(pc.w, 1e-3)) * 0.5 * u_res * u_velK;
  float l = length(v);
  if (l > u_maxPx) v *= u_maxPx / l;
  if (u_n <= 1 || l < 0.5) { frag = vec4(texture(u_col, uv).rgb, 1.0); return; }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= u_n) break;
    float t = (float(i) + j) / float(u_n) - 0.5;
    acc += texture(u_col, uv + v * t / u_res).rgb;
  }
  frag = vec4(acc / float(u_n), 1.0);
}`;

/** A unit cube centred on the origin: 36 vertices (position, normal). */
function cube(): Float32Array {
  const f: number[] = [];
  const faces: [number[], number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  ];
  for (const [n, u, v] of faces) {
    const c = (a: number, b: number): number[] => [0, 1, 2].map((k) => n[k] * 0.5 + u[k] * a * 0.5 + v[k] * b * 0.5);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) f.push(...c(a, b), ...n);
  }
  return new Float32Array(f);
}

/**
 * The structure: one tile (LEN tall) of four walls, kitbashed by recursive splits. Every box is placed in its wall's
 * frame: u along the wall, y up, w in from the wall plane (+ into the shaft; the plane is at W from the axis).
 * Openings in the back of the walls let the sun in (walls 0 and 2 face it) and show sunlit towers beyond (1 and 3).
 */
export function buildMonolith(rand: () => number): Float32Array {
  const out: number[] = [];
  const R = (a: number, b: number): number => a + (b - a) * rand();
  const pick = <T,>(xs: [number, T][]): T => { let r = rand() * xs.reduce((s, x) => s + x[0], 0); for (const [w, v] of xs) { r -= w; if (r <= 0) return v; } return xs[xs.length - 1][1]; };
  /** A box by its extents in the wall frame (w0 < w1; w = 0 is the wall plane). */
  const box = (k: number, u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, mat: number, o: { em?: number; mov?: boolean; span?: boolean } = {}): void => {
    if (u1 - u0 < 0.02 || y1 - y0 < 0.02 || w1 - w0 < 0.02) return;
    out.push(k, (u0 + u1) / 2, (y0 + y1) / 2, (w0 + w1) / 2, u1 - u0, y1 - y0, w1 - w0, rand(), mat, o.em ?? 0, o.mov ? 1 : 0, o.span ? 1 : 0);
  };
  const UW = W0 + 1.6;   // walls run a little past the corners (they overlap the next wall)
  const metal = (): number => pick([[0.45, CONCRETE], [0.35, DARK], [0.2, STEEL]]);
  const lightOf = (): number => (rand() < 0.65 ? 0 : 1);

  /** One leaf of the split: a kitbash module filling [u0, u1] × [y0, y1] of wall k. */
  function leaf(k: number, u0: number, u1: number, y0: number, y1: number, open: boolean): void {
    const g = 0.04 + 0.08 * rand();
    u0 += g; u1 -= g; y0 += g; y1 -= g;
    const du = u1 - u0, dy = y1 - y0, area = du * dy;
    if (open) {
      // Across an opening: only louvres or fins (the light comes through them in stripes), or nothing.
      const t = rand();
      if (t < 0.3) { const s = R(1.2, 2.6), dd = R(0.5, 1.2); for (let y = y0 + s / 2; y < y1; y += s) box(k, u0, u1, y - 0.06, y + 0.06, -2.2, -2.2 + dd, STEEL); }
      else if (t < 0.55) { const s = R(1.0, 2.2), dd = R(0.5, 1.4); for (let u = u0 + s / 2; u < u1; u += s) box(k, u - 0.07, u + 0.07, y0, y1, -2.4, -2.4 + dd, DARK); }
      return;
    }
    const kind = pick([[0.38, 'slab'], [0.06, 'windows'], [0.15, 'fins'], [0.13, 'ribs'], [0.1, 'recess'], [0.09, 'pipes'], [0.09, 'strip']] as [number, string][]);
    const front = R(-1.2, 2.2);
    const mov = area < 9 && rand() < 0.55;
    switch (kind) {
      case 'slab': {
        box(k, u0, u1, y0, y1, -2, front, metal(), { mov });
        // An inset panel standing proud of it, and trim lines across it (more edges to catch the light).
        if (rand() < 0.45 && du > 0.8 && dy > 0.8) {
          const iu = R(0.12, 0.3) * du, iy = R(0.12, 0.3) * dy;
          box(k, u0 + iu, u1 - iu, y0 + iy, y1 - iy, front - 0.05, front + R(0.08, 0.5), metal(), { mov });
        }
        if (rand() < 0.35) { const sp = R(0.25, 0.7); for (let y = y0 + sp; y < y1 - 0.05; y += sp) box(k, u0, u1, y - 0.025, y + 0.025, front - 0.02, front + 0.05, STEEL, { mov }); }
        // Greebles on its face.
        const n = Math.floor(area * 0.7 * rand());
        for (let i = 0; i < n; i++) {
          const s = R(0.1, Math.min(0.7, du * 0.4)), h = R(0.1, Math.min(0.9, dy * 0.4)), uc = R(u0 + s, u1 - s), yc = R(y0 + h, y1 - h);
          box(k, uc - s / 2, uc + s / 2, yc - h / 2, yc + h / 2, front - 0.05, front + R(0.05, 0.4), rand() < 0.5 ? DARK : STEEL, { mov });
        }
        break;
      }
      case 'windows': box(k, u0, u1, y0, y1, -2, R(-0.6, 0.9), WINDOWS); break;
      case 'fins': {
        box(k, u0, u1, y0, y1, -2.4, -0.8, DARK);
        const s = R(0.35, 1.1), t = R(0.06, 0.18), m = rand() < 0.6 ? STEEL : DARK, depth = R(0.4, 2.5);
        if (rand() < 0.65) for (let u = u0 + s / 2; u < u1; u += s) box(k, u - t, u + t, y0, y1, -0.8, depth, m);
        else for (let y = y0 + s / 2; y < y1; y += s) box(k, u0, u1, y - t, y + t, -0.8, depth, m);
        break;
      }
      case 'ribs': {
        box(k, u0, u1, y0, y1, -2.4, -1.0, CONCRETE);
        const s = R(0.5, 1.5), t = R(0.08, 0.22), depth = R(0.2, 1.6);
        for (let y = y0 + s / 2; y < y1; y += s) {
          if (rand() < 0.16) box(k, u0, u1, y - 0.035, y + 0.035, -1.0, depth + 0.02, STRIP, { em: lightOf() });
          else box(k, u0, u1, y - t, y + t, -1.0, depth, rand() < 0.5 ? STEEL : CONCRETE);
        }
        break;
      }
      case 'recess': {
        box(k, u0, u1, y0, y1, -4.2, -3.4, rand() < 0.35 ? WINDOWS : DARK);
        const l = R(0.15, 0.4), f = R(-0.5, 1.4), m = metal();
        box(k, u0, u0 + l, y0, y1, -3.4, f, m); box(k, u1 - l, u1, y0, y1, -3.4, f, m);
        box(k, u0 + l, u1 - l, y1 - l, y1, -3.4, f, m); box(k, u0 + l, u1 - l, y0, y0 + l, -3.4, f, m);
        break;
      }
      case 'pipes': {
        box(k, u0, u1, y0, y1, -2.4, -0.9, DARK);
        let u = u0;
        while (u < u1 - 0.1) { const t = R(0.12, 0.32); box(k, u, Math.min(u1, u + t), y0, y1, -0.9, -0.9 + t * R(1, 2.2), STEEL); u += t + R(0.04, 0.3); }
        break;
      }
      default: {
        box(k, u0, u1, y0, y1, -2, front, metal(), { mov });
        const side = rand() < 0.5, e = lightOf();
        if (side) { const u = rand() < 0.5 ? u0 + 0.06 : u1 - 0.06; box(k, u - 0.05, u + 0.05, y0, y1, front - 0.02, front + 0.06, STRIP, { em: e }); }
        else { const y = rand() < 0.5 ? y0 + 0.06 : y1 - 0.06; box(k, u0, u1, y - 0.04, y + 0.04, front - 0.02, front + 0.06, STRIP, { em: e }); }
      }
    }
  }
  function split(k: number, u0: number, u1: number, y0: number, y1: number, d: number, open: boolean): void {
    const du = u1 - u0, dy = y1 - y0;
    const big = Math.max(du, dy);
    if (big < 0.9 || (d > 3 && rand() < 0.12 + 0.08 * d) || d > 9) { leaf(k, u0, u1, y0, y1, open); return; }
    const t = R(0.28, 0.72);
    if (dy > du * R(0.6, 1.6)) split(k, u0, u1, y0, y0 + dy * t, d + 1, open), split(k, u0, u1, y0 + dy * t, y1, d + 1, open);
    else split(k, u0, u0 + du * t, y0, y1, d + 1, open), split(k, u0 + du * t, u1, y0, y1, d + 1, open);
  }

  for (let k = 0; k < 4; k++) {
    // Corner pillars (each wall carries the one at its +u end), in sections.
    for (let y = 0; y < LEN;) { const h = R(6, 30); box(k, UW - 3.2, UW, y, Math.min(LEN, y + h - 0.1), -2, R(1.4, 3.2), rand() < 0.6 ? CONCRETE : DARK); y += h; }
    // The wall: bands up its height, some with an opening.
    for (let y = 0; y < LEN;) {
      const h = Math.min(LEN - y, R(12, 34));
      const opening = rand() < (k === 0 ? 0.75 : k === 2 ? 0.4 : 0.3) && h > 8;
      if (!opening) {
        box(k, -UW, UW, y, y + h, -4.6, -2, DARK);
        split(k, -UW + 0.1, UW - 3.3, y, y + h, 0, false);
      } else {
        const oh = Math.min(h - 2, R(8, 22)), oy = y + R(1, h - oh - 1);
        const ow = R(6, 16), ou = R(-UW + 1, UW - 4.3 - ow);
        // Back plate round the hole.
        box(k, -UW, UW, y, oy, -4.6, -2, DARK); box(k, -UW, UW, oy + oh, y + h, -4.6, -2, DARK);
        box(k, -UW, ou, oy, oy + oh, -4.6, -2, DARK); box(k, ou + ow, UW, oy, oy + oh, -4.6, -2, DARK);
        split(k, -UW + 0.1, UW - 3.3, y, oy, 1, false); split(k, -UW + 0.1, UW - 3.3, oy + oh, y + h, 1, false);
        split(k, -UW + 0.1, ou, oy, oy + oh, 2, false); split(k, ou + ow, UW - 3.3, oy, oy + oh, 2, false);
        split(k, ou, ou + ow, oy, oy + oh, 3, true);
        // A frame round the hole, and beyond it (the walls away from the sun) sunlit towers.
        const f = R(0.3, 0.8), m = metal();
        box(k, ou - f, ou, oy, oy + oh, -4.6, 0.6, m); box(k, ou + ow, ou + ow + f, oy, oy + oh, -4.6, 0.6, m);
        if (k === 1 || k === 3) {
          for (let i = 0; i < 6; i++) {
            const tw = R(2, 7), td = R(2, 6), tu = R(ou - 6, ou + ow + 6), tdep = R(9, 34);
            box(k, tu - tw / 2, tu + tw / 2, oy - R(5, 40), oy + oh + R(5, 40), -tdep - td, -tdep, CONCRETE);
          }
        }
      }
      y += h;
    }
    // Beams round the flight tube: along the wall, a little in from it (they stretch when the walls part), and
    // cantilevers reaching in toward the tube; a strip light under some.
    for (let y = R(4, 20); y < LEN - 2; y += R(14, 40)) {
      const s = R(0.5, 2.2), dd = R(0.4, 1.6), wc = R(W0 - TUBE - 2.0, W0 - TUBE - 0.9);
      const m = rand() < 0.6 ? CONCRETE : DARK;
      box(k, -UW, UW, y, y + s, wc - dd / 2, wc + dd / 2, m, { span: true });
      if (rand() < 0.5) box(k, -UW, UW, y - 0.05, y, wc - 0.1, wc + 0.1, STRIP, { em: lightOf(), span: true });
      if (rand() < 0.55) {
        const n = 1 + Math.floor(rand() * 3);
        for (let i = 0; i < n; i++) {
          const uc = R(-W0 + 2, W0 - 2), cw = R(0.5, 1.3), reach = W0 - TUBE - 0.4, cy = y + R(-6, 6);
          box(k, uc - cw / 2, uc + cw / 2, cy, cy + R(0.5, 1.4), -2, reach, m);
          box(k, uc - cw / 2 + 0.05, uc + cw / 2 - 0.05, cy - 0.04, cy, reach - 0.6, reach, STRIP, { em: lightOf() });
        }
      }
    }
  }
  return new Float32Array(out);
}

/** The shots: positions in the descent's own frame (y = 0 is where the fall has got to; the pivot is below). */
function monolithShots(seed: number): Shot[] {
  const V = (x: number, y: number, z: number): Vec3 => [x, y, z];
  const a0 = seed * Math.PI * 2;
  const q = Math.floor(seed * 4);   // which wall the wall shots favour
  const rot = (x: number, z: number): [number, number] => { const c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; return [x * c - z * s, x * s + z * c]; };
  return [
    // Plummet: straight down the middle, the view turning slowly, ultra-wide.
    { name: 'plummet', label: 'Plummet', hero: true, hold: [10, 16], at: (t) => {
      const x = 0.8 * Math.sin(t * 0.13 + a0), z = 0.8 * Math.sin(t * 0.11 + 1), a = a0 + t * 0.11;
      return { eye: V(x, 0, z), target: V(x + 2.8 * Math.cos(a), -12, z + 2.8 * Math.sin(a)), roll: 0.25 * Math.sin(t * 0.07), fov: 100 * DEG };
    } },
    // Skim: close along one wall, its fins and ribs whipping past.
    { name: 'skim', label: 'Wall skim', hold: [8, 13], at: (t) => {
      const [ex, ez] = rot(3.1, 2.4 * Math.sin(t * 0.09)), [tx, tz] = rot(7.4, 2.4 * Math.sin(t * 0.09) + 2.2 * Math.sin(t * 0.13));
      return { eye: V(ex, 0.4 * Math.sin(t * 0.2), ez), target: V(tx, -8.5, tz), roll: -0.32 + 0.08 * Math.sin(t * 0.17), fov: 90 * DEG };
    } },
    // Corkscrew: spiralling round the axis, looking down and in.
    { name: 'corkscrew', label: 'Corkscrew', hero: true, hold: [9, 14], at: (t) => {
      const a = a0 + t * 0.34;
      return { eye: V(3.2 * Math.cos(a), 0, 3.2 * Math.sin(a)), target: V(1.4 * Math.cos(a + 1.5), -10, 1.4 * Math.sin(a + 1.5)), roll: 0.45 * Math.sin(t * 0.11), fov: 96 * DEG };
    } },
    // Look up: falling backwards, watching the light come in from above.
    { name: 'look-up', label: 'Look up', calm: true, hold: [9, 14], at: (t) => {
      const a = a0 + t * 0.05;
      return { eye: V(1.4 * Math.cos(a), 0, 1.4 * Math.sin(a)), target: V(2.4 * Math.cos(a + 2), 12, 2.4 * Math.sin(a + 2)), roll: 0.2 * Math.sin(t * 0.05), fov: 84 * DEG };
    } },
    // Corner: from one corner of the tube across and down into the opposite one.
    { name: 'corner', label: 'Corner', hold: [8, 12], at: (t) => {
      const [ex, ez] = rot(-2.9 + 0.4 * Math.sin(t * 0.2), -2.9), [tx, tz] = rot(4, 4 + Math.sin(t * 0.1));
      return { eye: V(ex, 0, ez), target: V(tx, -10, tz), roll: 0.3 * Math.sin(t * 0.06), fov: 90 * DEG };
    } },
    // Weave: swinging across the tube, banking into each turn.
    { name: 'weave', label: 'Weave', hero: true, hold: [9, 14], at: (t) => {
      const x = 3.1 * Math.sin(t * 0.45 + a0), z = 2.3 * Math.sin(t * 0.29 + 1);
      const vx = 3.1 * 0.45 * Math.cos(t * 0.45 + a0), vz = 2.3 * 0.29 * Math.cos(t * 0.29 + 1);
      return { eye: V(x, 0, z), target: V(x + vx * 2.2, -10, z + vz * 2.2), roll: -0.33 * vx, fov: 98 * DEG };
    } },
    // Gaze: slowly round, looking out and down across the walls (calm; the drop's hall shows best here).
    { name: 'gaze', label: 'Gaze', calm: true, hold: [10, 15], at: (t) => {
      const a = a0 + t * 0.035;
      return { eye: V(0.6 * Math.cos(a * 2), 0, 0.6 * Math.sin(a * 2)), target: V(7 * Math.cos(a), -5.5, 7 * Math.sin(a)), roll: 0.08 * Math.sin(t * 0.05), fov: 82 * DEG };
    } },
  ];
}

interface Frame { w: number; h: number; fb: WebGLFramebuffer; tex: WebGLTexture[]; depth: WebGLTexture; half: Target; comp: Target }

export function createMonolithStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0x307);
  const drive = new Drive();
  const shadowP = makeProgram(gl, SHADOW_VERT, SHADOW_FRAG);
  const mainP = makeProgram(gl, MAIN_VERT, MAIN_FRAG);
  const halfP = makeProgram(gl, fullscreenVert, HALF_FRAG);
  const compP = makeProgram(gl, fullscreenVert, COMP_FRAG);
  const blurP = makeProgram(gl, fullscreenVert, BLUR_FRAG);
  let quality = deps.quality;

  // The structure (built once per seed).
  const inst = buildMonolith(createRng(deps.seed ^ 0x3011));
  const nInst = inst.length / 12;
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const ib = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
  gl.bindVertexArray(null);

  // Shadow map (depth, compared in the shader).
  let shadowTex: WebGLTexture | null = null, shadowFb: WebGLFramebuffer | null = null, shadowSize = 0;
  function ensureShadow(n: number): void {
    if (shadowSize === n) return;
    if (shadowTex) gl.deleteTexture(shadowTex);
    if (shadowFb) gl.deleteFramebuffer(shadowFb);
    shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    shadowFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    shadowSize = n;
  }
  // The sun's view: fixed orientation, the window slides with the camera (snapped to texels: no shimmer).
  const lightView = lookAt(mat4(), SUN, [0, 0, 0], [0, 1, 0]);
  const lx = (p: Vec3, r: number): number => lightView[r] * p[0] + lightView[4 + r] * p[1] + lightView[8 + r] * p[2];
  function lightVP(W: number): { vp: Float32Array; texel: number } {
    const hx = W + 5, y0 = -125, y1 = 45;
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
    for (const x of [-hx, hx]) for (const y of [y0, y1]) for (const z of [-hx, hx]) {
      const p: Vec3 = [x, y, z]; const a = lx(p, 0), b = lx(p, 1);
      mnx = Math.min(mnx, a); mxx = Math.max(mxx, a); mny = Math.min(mny, b); mxy = Math.max(mxy, b);
    }
    const ext = Math.max(mxx - mnx, mxy - mny), tx = ext / shadowSize;
    // Snapped to texels in the world (the fall's height in light space), then back to the fall's frame.
    const ox = lx([0, camY % 4800, 0], 0), oy = lx([0, camY % 4800, 0], 1);
    const cx = Math.round(((mnx + mxx) / 2 + ox) / tx) * tx - ox, cy = Math.round(((mny + mxy) / 2 + oy) / tx) * tx - oy;
    const o = new Float32Array(16);
    const l = cx - ext / 2, r = cx + ext / 2, b = cy - ext / 2, t = cy + ext / 2, n = -400, f = 400;
    o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
    return { vp: multiply(new Float32Array(16), o, lightView), texel: 1 / shadowSize };
  }

  function makeFrame(w: number, h: number): Frame {
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const tex: WebGLTexture[] = [];
    const fmts: [number, number, number][] = [[gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]];
    fmts.forEach(([i], k) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, i, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0);
      tex.push(t);
    });
    const depth = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    const half = createTarget(gl, Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2)), { internal: gl.RGBA16F, attachments: 2, filter: gl.NEAREST });
    const comp = createTarget(gl, w, h, { internal: gl.RGBA16F });
    return { w, h, fb, tex, depth, half, comp };
  }
  function freeFrame(f: Frame | null): void {
    if (!f) return;
    gl.deleteFramebuffer(f.fb); for (const t of f.tex) gl.deleteTexture(t); gl.deleteTexture(f.depth); deleteTarget(gl, f.half); deleteTarget(gl, f.comp);
  }
  let frame: Frame | null = null;

  // Music state.
  const director = new Director(monolithShots(rng()), rng, [0, -12, 0], { blend: 4, heroBlend: 1.8, reactive: true });
  const pin = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('camShot') : null;
  if (pin) { const i = director.shots.findIndex((s) => s.name === pin); if (i >= 0) director.pinned = i; }
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  let time = 0, camY = 0, speed = 9, lunge = 0, punch = 0, punchN = 0, open = 0, dens = 0.02, shaftK = 3, flare = 0;
  let wave = 1e3, waveK = 0, kickP = 0, hatN = 0, palMix = 0.35;
  let prevVP: Float32Array | null = null, prevCamY = 0, prevEye: Vec3 = [0, 0, 0];
  let lastPal: StyleContext['palette'] | null = null;
  const thumbQ: { cam: Cam; w: number; h: number; done: (url: string | null) => void }[] = [];
  let thumbF: Frame | null = null, thumbOut: Target | null = null;

  const mixC = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const norm = (c: readonly number[]): number[] => { const m = Math.max(c[0], c[1], c[2], 1e-3); return [c[0] / m, c[1] / m, c[2] / m]; };

  interface View { eye: Vec3; b: ReturnType<typeof camBasis>; tan: number; aspect: number; vp: Float32Array }
  function viewOf(c: Cam, aspect: number): View {
    const eye: Vec3 = [c.eye[0], c.eye[1], c.eye[2]];
    const b = camBasis(c);
    const v = new Float32Array(16);
    const { right: r, up: u, fwd: f } = b;
    v[0] = r[0]; v[4] = r[1]; v[8] = r[2]; v[12] = -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]);
    v[1] = u[0]; v[5] = u[1]; v[9] = u[2]; v[13] = -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
    v[2] = -f[0]; v[6] = -f[1]; v[10] = -f[2]; v[14] = f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2];
    v[15] = 1;
    const p = perspective(mat4(), c.fov, aspect, NEAR, FAR);
    return { eye, b, tan: Math.tan(c.fov / 2), aspect, vp: multiply(new Float32Array(16), p, v) };
  }

  /** Everything up to the composite, for one view into one frame's targets. */
  function draw(f: Frame, v: View, p: StyleContext['palette'], m: { fade: number; glow: number; kick: number }): void {
    const Q = MQ[quality.level];
    const W = W0 + OPEN * open, dW = OPEN * open;
    ensureShadow(Q.shadow);
    const L = lightVP(W);
    const camFrac = ((camY % LEN) + LEN) % LEN, camPass = ((Math.floor(camY / LEN) % 64) + 64) % 64;
    const instU = { u_camFrac: camFrac, u_camPass: camPass, u_W: W, u_dW: dW, u_punch: punch, u_punchN: punchN, u_breath: drive.mids, u_time: time };
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    // Shadow.
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2.0);
    gl.useProgram(shadowP.prog);
    setUniforms(gl, shadowP, { ...instU, u_vp: L.vp });
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, nInst);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // Main.
    const sunNat = [1.0, 0.9, 0.76], winNat = [1.0, 0.62, 0.34], cool = [0.45, 0.82, 1.0], warm = [1.0, 0.72, 0.42];
    const sunC = mixC(sunNat, norm(p.highlight), 0.55 * palMix);
    const sunI = 6.5 + 2.5 * flare + 2 * open;
    const sun = sunC.map((x) => x * sunI) as Vec3;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb);
    gl.viewport(0, 0, f.w, f.h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 2, [0.5, 1, 0.5, 1]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(mainP.prog);
    setUniforms(gl, mainP, {
      ...instU, u_vp: v.vp, u_eye: v.eye, u_L: SUN, u_sun: sun,
      u_ambHi: mixC([0.75, 0.72, 0.68], norm(p.highlight).map((x) => x * 0.72), 0.3 * palMix), u_ambLo: [0.012, 0.016, 0.02],
      u_win: mixC(winNat, norm(p.accent), palMix), u_stripC: mixC(cool, norm(p.secondary), palMix), u_stripW: mixC(warm, norm(p.highlight), palMix),
      u_wave: wave, u_waveK: waveK, u_glow: m.glow, u_hatN: hatN, u_fade: m.fade, u_shadowTexel: L.texel, u_lightVP: L.vp, u_shadow: shadowTex!,
    });
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, nInst);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    // Half: occlusion and haze.
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.half.fb);
    gl.viewport(0, 0, f.half.w, f.half.h);
    gl.useProgram(halfP.prog);
    const hazeC = mixC([0.02, 0.028, 0.032], norm(p.primary).map((x) => x * 0.03), 0.4 * palMix);
    setUniforms(gl, halfP, {
      u_depth: f.depth, u_norm: f.tex[2], u_shadow: shadowTex!, u_lightVP: L.vp, u_vp: v.vp, u_res: [f.w, f.h],
      u_eye: v.eye, u_fwd: v.b.fwd, u_right: v.b.right, u_up: v.b.up, u_L: SUN, u_sun: sun, u_hazeC: hazeC, u_hazeLo: [0.05, 0.035, 0.022], u_hazeHi: [0.06, 0.06, 0.065],
      u_tan: v.tan, u_aspect: v.aspect, u_dens: dens, u_shaftK: shaftK, u_time: time, u_noiseY: ((camY % 400) + 400) % 400, u_W: W, u_steps: Q.vol, u_ao: Q.ao,
    });
    drawQuad(gl, quadVAO);
    // Composite.
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.comp.fb);
    gl.viewport(0, 0, f.w, f.h);
    gl.useProgram(compP.prog);
    setUniforms(gl, compP, {
      u_direct: f.tex[0], u_amb: f.tex[1], u_depth: f.depth, u_vol: f.half.tex[0], u_aoT: f.half.tex[1], u_res: [f.w, f.h],
      u_fwd: v.b.fwd, u_right: v.b.right, u_up: v.b.up, u_L: SUN, u_sun: sun, u_voidLo: [0.006, 0.008, 0.01], u_voidHi: sunC.map((x) => x * 0.05),
      u_tan: v.tan, u_aspect: v.aspect, u_fade: m.fade, u_kick: m.kick,
    });
    drawQuad(gl, quadVAO);
  }

  function drawThumb(q: (typeof thumbQ)[number]): void {
    if (!lastPal || typeof document === 'undefined') { q.done(null); return; }
    if (!thumbF || thumbF.w !== q.w || thumbF.h !== q.h) { freeFrame(thumbF); deleteTarget(gl, thumbOut); thumbF = makeFrame(q.w, q.h); thumbOut = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); }
    draw(thumbF, viewOf(q.cam, q.w / q.h), lastPal, { fade: 1, glow: 1, kick: 0 });
    // A plain tone curve into 8 bits (the screen's tonemap and bloom aren't in a thumbnail).
    gl.bindFramebuffer(gl.FRAMEBUFFER, thumbF.comp.fb);
    const raw = new Float32Array(q.w * q.h * 4);
    gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.FLOAT, raw);
    const cv = document.createElement('canvas');
    cv.width = q.w; cv.height = q.h;
    const img = new ImageData(q.w, q.h);
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      const s = ((q.h - 1 - y) * q.w + x) * 4, d = (y * q.w + x) * 4;
      for (let k = 0; k < 3; k++) { const c = raw[s + k] * 1.6; img.data[d + k] = Math.min(255, 255 * Math.pow(c / (1 + c), 1 / 1.6)); }
      img.data[d + 3] = 255;
    }
    cv.getContext('2d')!.putImageData(img, 0, 0);
    q.done(cv.toDataURL('image/jpeg', 0.86));
  }

  const scenes: SceneControl = {
    list: () => director.shots.map((x) => ({ id: x.name, label: x.label ?? x.name })),
    current: () => director.shots[director.current].name,
    auto: () => director.auto,
    set(o) {
      if (o.auto !== undefined) director.auto = o.auto;
      if (o.id !== undefined) { const i = director.shots.findIndex((x) => x.name === o.id); if (i >= 0) director.go(i, o.instant); }
    },
    thumb(id, w, h) {
      const sh = director.shots.find((x) => x.name === id);
      if (!sh) return Promise.resolve(null);
      return new Promise((done) => thumbQ.push({ cam: sh.at(sh.thumbAt ?? 4, 0.5), w, h, done }));
    },
  };

  return {
    id: 'monolith',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      cam = director.update({ dt, energy: d.level, kick: d.kicksNow ? d.kick : 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: d.build });
      // Kick responses: last frame's die away first, then a new kick starts at its full peak (the same at any frame rate).
      punch *= Math.exp(-dt / 0.25);
      kickP *= Math.exp(-dt / 0.18);
      wave += dt * 70; waveK *= Math.exp(-dt / 0.8);
      if (d.kicksNow) {
        lunge = Math.max(lunge, 6 * d.kick);
        punch = Math.max(punch, d.kick); punchN += 1;
        wave = 0; waveK = 0.6 + 0.6 * d.kick;
        kickP = Math.max(kickP, 0.5 + 0.5 * d.kick);
      }
      // The fall: a cruising speed with the music and a lunge on each kick, integrated exactly over the frame (the
      // speed easing to its target, the lunge dying away), so the camera is in the same place at any frame rate.
      const target = 10 + 7 * d.level + 12 * d.build + 12 * d.drop - 5 * d.calm;
      const eS = Math.exp(-dt / 1.2), eL = Math.exp(-dt / 0.3);
      const fall = target * dt + (speed - target) * 1.2 * (1 - eS) + lunge * 0.3 * (1 - eL);
      speed = target + (speed - target) * eS;
      lunge *= eL;
      camY -= fall * (0.35 + 0.65 * d.fade);
      hatN += d.hatsNow;
      if (d.snaresNow) flare = Math.max(flare, 0.5 + 0.6 * d.snare);
      flare *= Math.exp(-dt / 0.3);
      open += ((ctx.eventState.section === 'drop' ? 1 : 0.6 * d.drop) - open) * (1 - Math.exp(-dt / 0.9));
      dens += ((0.016 + 0.014 * d.bass + 0.006 * d.build - 0.004 * open) - dens) * (1 - Math.exp(-dt / 0.5));
      shaftK = 3 + 2.5 * flare + 1 * open;
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive;
      lastPal = p;
      if (thumbQ.length) drawThumb(thumbQ.shift()!);
      const w = ctx.width, h = ctx.height;
      if (!frame || frame.w !== w || frame.h !== h) { freeFrame(frame); frame = makeFrame(w, h); prevVP = null; }
      const v = viewOf(cam, w / h);
      // A cut (a picked scene, a resize) leaves no blur.
      if (Math.hypot(v.eye[0] - prevEye[0], v.eye[1] - prevEye[1], v.eye[2] - prevEye[2]) > 2) prevVP = null;
      draw(frame, v, p, { fade: 0.2 + 0.8 * d.fade, glow: 1 + 0.2 * kickP, kick: 0.2 * kickP });
      // Motion blur into the scene.
      ctx.bindScene();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(blurP.prog);
      const shutter = 0.9 / 60;
      setUniforms(gl, blurP, {
        u_col: frame.comp.tex[0], u_depth: frame.depth, u_res: [w, h], u_prevVP: prevVP ?? v.vp, u_prevShift: [0, prevVP ? camY - prevCamY : 0, 0],
        u_eye: v.eye, u_fwd: v.b.fwd, u_right: v.b.right, u_up: v.b.up, u_tan: v.tan, u_aspect: v.aspect,
        u_velK: ctx.dt > 1e-4 ? Math.min(3, shutter / ctx.dt) : 0, u_maxPx: 0.07 * w, u_n: MQ[quality.level].blur,
      });
      drawQuad(gl, quadVAO);
      prevVP = v.vp; prevCamY = camY; prevEye = v.eye;
      ctx.post.bloom = 0.75; ctx.post.bloomThreshold = 1.15; ctx.post.vignette = 0.4; ctx.post.grain = 0.05;
    },
    setQuality(q) { quality = q; },
    setOption(key, v) { if (key === 'palMix') palMix = v; },
    scenes: () => scenes,
    dispose() {
      for (const q of thumbQ) q.done(null);
      freeFrame(frame); freeFrame(thumbF); deleteTarget(gl, thumbOut);
      if (shadowTex) gl.deleteTexture(shadowTex);
      if (shadowFb) gl.deleteFramebuffer(shadowFb);
      gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib);
      for (const pr of [shadowP, mainP, halfP, compP, blurP]) gl.deleteProgram(pr.prog);
    },
  };
}
