/**
 * Cosmos Horizon (1.3, rebuilt after Review 1, D116): a black hole, ray traced through curved space.
 *
 * Every pixel's light ray is bent step by step round the hole (Schwarzschild null geodesics, units of the hole's
 * radius: the ray's path obeys a'' = -1.5 h^2 x / r^5, h = |x x v|), so the views stay right up close: the far side
 * of the disk arches over the top and under the bottom, a thin photon ring rims the shadow, the sky (ESO's Milky Way
 * panorama, CC BY 4.0) is smeared into an Einstein ring. The disk: Keplerian, hot inside (Doppler-beamed and
 * gravitationally redshifted: one side blazes, the other dims), a fine streaky turbulence that shears with the orbits
 * (two phases crossfaded so it never winds up), detail limited by each ray's pixel footprint (no shimmer), a soft
 * glow above and below. Cameras: the shared director (shared/director.ts) on six looping shots.
 *   kicks       the photon ring flares and a brightness wave runs out through the disk
 *   bass        disk heat;  hats: hot clumps fall in, spiralling faster as they go
 *   build       the disk spins faster and brightens;  drop: jets fire from the poles, a hero shot
 *   breakdown   the disk cools, calm shots
 */
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps } from '../visual-style';
import { createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { trackAsset } from '../../engine/assets';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import skyUrl from '../../assets/cosmos/milkyway.jpg?url';
import { Drive, rgb } from './drive';
import type { Vec3 } from '../../engine/math';

const CLUMPS = 8;
/** Ray steps and render scale per quality. */
const HZ_Q: Record<QualityParams['level'], [number, number]> = { low: [150, 0.5], medium: [240, 0.75], high: [360, 1] };

const TRACE = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec3 u_eye, u_fwd, u_right, u_up;
uniform float u_tan, u_time, u_spinT, u_heat, u_ringK, u_wave, u_jet, u_skyK, u_pix, u_fade;
uniform int u_steps;
uniform vec3 u_hot, u_mid, u_cool, u_jetc, u_tint, u_dustc;
uniform float u_pal;
uniform vec4 u_clump[${CLUMPS}];
uniform sampler2D u_sky;
uniform mat3 u_skyRot;
out vec4 frag;
const float RIN = 3.0, ROUT = 26.0, RHALO = 48.0, PI = 3.14159265, TAU = 6.2831853, SY = 26.0, PER = 20.0, CYCLE = 32.0;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Value noise, periodic in x (period per, whole cells). */
float pn(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
  return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), u.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), u.x), u.y);
}
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), u.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), u.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
// The hole's own colours: white-hot, silvery at the edge (the palette mixes in by u_pal, outside in).
const vec3 NHOT = vec3(1.0, 0.98, 0.95), NMID = vec3(0.93, 0.9, 0.87), NCOOL = vec3(0.6, 0.62, 0.7), NJET = vec3(0.75, 0.85, 1.0), NDUST = vec3(0.55, 0.55, 0.6);
vec3 rampC(float t, vec3 cool, vec3 mid, vec3 hot) {
  vec3 c = mix(cool * 0.5, cool, smoothstep(0.0, 0.35, t));
  c = mix(c, mid, smoothstep(0.3, 0.85, t));
  c = mix(c, hot, smoothstep(0.8, 1.35, t));
  return mix(c, hot * 0.5 + vec3(0.85), smoothstep(1.6, 3.2, t));
}
/** How much the palette shows at a radius: none at the hot inner edge, all of u_pal toward the outer disk. */
float palAt(float r) { return u_pal * smoothstep(RIN * 1.6, ROUT * 0.7, r); }
vec3 ramp(float t, float pk) { return mix(rampC(t, NCOOL, NMID, NHOT), rampC(t, u_cool, u_mid, u_hot), pk); }
/** Turbulent streaks sheared by the orbits; detail up to the pixel footprint. */
float diskTex(float r, float phi, float foot) {
  float lr = log(r);
  float om = 7.0 * sqrt(0.5 / (r * r * r));
  float detail = clamp(log2(r / (2.5 * foot * SY)) + 1.0, 1.0, 7.0);
  float tA = mod(u_spinT, CYCLE);
  float wA = pow(sin(PI * tA / CYCLE), 2.0);
  float acc = 0.0;
  for (int ph = 0; ph < 2; ph++) {
    float tt = ph == 0 ? tA : mod(u_spinT + CYCLE * 0.5, CYCLE);
    float x = (phi - om * tt) / TAU;
    x -= floor(x);
    float n = 0.0, amp = 0.5, tot = 0.0;
    for (int o = 0; o < 7; o++) {
      float wo = clamp(detail - float(o), 0.0, 1.0);
      if (wo <= 0.0) break;
      float k = exp2(float(o));
      float v = pn(vec2(x * PER * k + float(ph) * 7.0, lr * SY * k + float(o) * 3.7 + float(ph) * 11.0), PER * k);
      v = o < 2 ? v : 1.0 - abs(2.0 * v - 1.0);
      n += v * amp * wo; tot += amp * wo; amp *= 0.56;
    }
    // Clumps: a rounder turbulence (less stretched), the gas's knots and voids.
    float c = 0.0, ca = 0.5, ct = 0.0;
    for (int o = 0; o < 5; o++) {
      float wo = clamp(detail + 1.0 - float(o), 0.0, 1.0);
      if (wo <= 0.0) break;
      float k = exp2(float(o));
      c += pn(vec2(x * 64.0 * k + float(ph) * 5.0, lr * 10.0 * k + float(o) * 9.1), 64.0 * k) * ca * wo; ct += ca * wo; ca *= 0.5;
    }
    float nn = n / max(tot, 1e-3), cc = c / max(ct, 1e-3);
    acc += (ph == 0 ? wA : 1.0 - wA) * nn * smoothstep(0.25, 0.75, cc) * 1.6;
  }
  return acc;
}
vec4 diskSample(vec3 p, vec3 rd, float foot) {
  float r = length(p.xz);
  if (r < RIN || r > RHALO) return vec4(0.0);
  float phi = atan(p.z, p.x);
  float tex = diskTex(r, phi, foot);
  // The bright disk, and past it a faint dusty halo reaching much further out (the scale).
  float radial = smoothstep(RIN, RIN + 0.35, r) * (smoothstep(ROUT, ROUT * 0.55, r) + 0.07 * smoothstep(RHALO, ROUT * 0.8, r));
  // Dark lanes: a few thin gaps in the disk (where the gas has been swept out), and fine ringlets.
  float lr = log(r);
  // Lanes drift slowly inward, ringlets ripple inward, and two spiral density waves turn through the disk: never still.
  float lanes = smoothstep(0.0, 0.35, abs(sin(lr * 7.1 + 0.6 + 0.15 * tex + u_spinT * 0.06)));
  float rings = 0.72 + 0.28 * sin(lr * 61.0 + 5.0 * tex + u_spinT * 1.4);
  float spiral = 0.7 + 0.3 * sin(2.0 * phi - 9.0 * lr + u_spinT * 0.35) * smoothstep(RIN * 1.3, RIN * 2.5, r);
  float dens = radial * (0.06 + 1.6 * pow(tex, 1.8)) * rings * spiral * mix(0.15, 1.0, lanes);
  float T = pow(RIN / r, 0.75) * pow(max(1.0 - 0.96 * sqrt(RIN / r), 0.0), 0.25) * 2.3;
  float beta = sqrt(0.5 / r);
  vec3 v = normalize(vec3(-p.z, 0.0, p.x)) * beta;
  float D = sqrt(1.0 - beta * beta) / (1.0 + dot(v, rd));
  float g = D * sqrt(max(1.0 - 1.0 / r, 0.02));
  float wv = fract(u_wave);
  float wave = u_wave > 0.0 ? exp(-pow((r - mix(RIN, ROUT, wv)) / (0.8 + 2.0 * wv), 2.0)) * (1.0 - wv) * 1.4 : 0.0;
  float cl = 0.0;
  for (int i = 0; i < ${CLUMPS}; i++) {
    vec4 c = u_clump[i];
    if (c.w <= 0.0) continue;
    float dphi = mod(phi - c.y + PI, TAU) - PI;
    cl += c.w * exp(-pow((r - c.x) / 0.3, 2.0) - pow(dphi * r / (0.6 + 1.6 * c.z), 2.0));
  }
  float temp = (T * (0.75 + 0.55 * u_heat) + wave + cl) * g;
  float I = dens * min(pow(g, 3.0), 2.0) * (0.3 + temp) * 0.6;
  return vec4(ramp(temp, palAt(r)) * I, clamp(dens * 0.9, 0.0, 0.96));
}
void main() {
  vec2 ndc = (gl_FragCoord.xy / u_res * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0);
  vec3 pos = u_eye, vel = normalize(u_fwd + (ndc.x * u_right + ndc.y * u_up) * u_tan);
  vec3 hc = cross(pos, vel);
  float h2 = dot(hc, hc);
  vec3 col = vec3(0.0);
  float trans = 1.0, s = 0.0, esc = 0.0;
  for (int i = 0; i < 480; i++) {
    if (i >= u_steps) break;
    float r = length(pos);
    if (r < 1.0) break;
    if (r > 70.0 && dot(pos, vel) > 0.0) { esc = 1.0; break; }
    float dt = clamp(0.085 * r, 0.025, 3.5);
    float rc = length(pos.xz);
    if (rc < RHALO * 1.05) dt = min(dt, max(0.05, abs(pos.y) * 0.45 + 0.04));
    vec3 prev = pos;
    vel += -1.5 * h2 * pos / pow(r, 5.0) * dt;
    pos += vel * dt;
    s += dt;
    // Soft glow above and below the disk.
    if (rc > RIN * 0.9 && rc < ROUT * 1.25 && abs(pos.y) < 4.0) {
      float hh = 0.12 + 0.05 * rc;
      float dn = exp(-pos.y * pos.y / (hh * hh)) * smoothstep(RIN * 0.9, RIN * 1.4, rc) * smoothstep(ROUT * 1.25, ROUT * 0.3, rc);
      col += trans * ramp(1.3 * pow(RIN / rc, 0.75) * (0.8 + 0.4 * u_heat), palAt(rc)) * dn * dt * (0.085 + 0.1 * u_ringK);
    }
    // Light scattered round the hole: a soft glow hugging the shadow, bent by the lens with everything else (rays that
    // linger near the hole gather more of it, so it rings the shadow and the arcs of the disk).
    // None near the horizon itself: rays falling in would gather it and grey the shadow, which stays black.
    if (r < 9.0) col += trans * mix(NHOT, u_hot, 0.25 * u_pal) * exp(-max(r - 1.5, 0.0) / 1.3) * smoothstep(2.3, 3.8, r) * dt * (0.028 + 0.02 * u_heat);
    // Dust round the hole, lit by the disk, turning slowly with it (inner faster): a 3D layer between the hole and
    // the sky, bent by the lens like everything else, so the sky never reads as a flat picture.
    if (r > 9.0 && r < 75.0) {
      float om = u_spinT * 2.2 / pow(r, 1.5);
      float co = cos(om), so = sin(om);
      vec3 dp = vec3(co * pos.x - so * pos.z, pos.y * 1.6, so * pos.x + co * pos.z) * 0.07;
      float n = vn3(dp) * 0.65 + vn3(dp * 2.7 + 4.1) * 0.35;
      float dd = smoothstep(0.52, 0.85, n) * smoothstep(75.0, 40.0, r) * smoothstep(9.0, 16.0, r) * exp(-abs(pos.y) / (6.0 + 0.25 * r));
      col += trans * mix(NDUST, u_dustc, u_pal) * dd * dt * (0.006 + 0.5 / (r * r)) * (0.8 + 0.4 * u_heat);
      trans *= exp(-dd * dt * 0.012);
    }
    // Jets (drop): soft cones with a sheath, knots spiralling out, the axis precessing slowly; lensed like everything.
    if (u_jet > 0.01 && r > 1.6) {
      vec3 ax = normalize(vec3(0.1 * sin(u_time * 0.13), 1.0, 0.1 * cos(u_time * 0.13)));
      float al = dot(pos, ax), ay = abs(al);
      vec3 pp = pos - ax * al;
      float dj = length(pp), w = 0.3 + 0.15 * ay;
      if (dj < 3.0 * w && ay > 1.0) {
        float core = exp(-dj * dj / (w * w * 0.1)) * 0.6, sheath = exp(-dj * dj / (w * w * 1.1)) * 0.55;
        float kn = 0.45 + 0.55 * pn(vec2(ay * 1.1 - u_time * 8.0 + atan(pp.z, pp.x) * 0.5, sign(al) * 5.0), 4096.0);
        float fall = exp(-ay / 18.0) * smoothstep(1.0, 4.0, ay);
        col += trans * mix(mix(NJET, u_jetc, u_pal), NHOT, 0.4 * core) * (core * kn + sheath) * fall * u_jet * dt * 0.32;
      }
    }
    if (prev.y * pos.y < 0.0) {
      vec3 p = mix(prev, pos, prev.y / (prev.y - pos.y));
      vec4 d = diskSample(p, normalize(vel), max(s, 0.5) * u_pix);
      col += trans * d.rgb;
      trans *= 1.0 - d.a;
      if (trans < 0.02) break;
    }
  }
  // Sky through the lens (mip level from how fast the bent direction changes across pixels).
  vec3 d = u_skyRot * normalize(vel);
  vec2 uv = vec2(atan(d.z, d.x) / TAU + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
  float lod = log2(max(length(fwidth(d)) * 955.0, 1.0));
  vec3 sky = textureLod(u_sky, uv, lod).rgb;
  sky = sky * sky * u_skyK;
  // The stars lean a little (20%) toward the palette.
  sky = mix(sky, u_tint * dot(sky, vec3(0.2126, 0.7152, 0.0722)), 0.2);
  col += trans * esc * sky;
  // Photon ring: rays that skimmed the photon sphere (r = 1.5) glow, flaring on kicks.
  // (Exact: an escaping ray's impact parameter b = h, the critical one 3*sqrt(3)/2.)
  float pr = esc * exp(-max(sqrt(h2) - 2.598, 0.0) / (0.003 + 0.025 * u_ringK));
  col += mix(NHOT, mix(u_mid, u_hot, 0.7), 0.15 * u_pal) * pr * (0.06 + 2.4 * u_ringK);
  // A soft shoulder: highlights roll off instead of clipping to flat white.
  float m = max(col.r, max(col.g, col.b));
  col *= 1.0 / (1.0 + 0.7 * max(m - 0.65, 0.0));
  frag = vec4(col * (0.3 + 0.7 * u_fade), 1.0);
}`;

/** The trace up to the screen; in the plunge (u_warp), everything streams toward the centre and whites out. */
const BLIT = `#version 300 es
precision highp float;
uniform sampler2D u_t;
uniform vec2 u_res;
uniform float u_warp, u_time;
uniform vec3 u_streak;
out vec4 frag;
float hw(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec3 c = texture(u_t, uv).rgb;
  if (u_warp > 0.002) {
    // Streaks toward the centre: each pixel gathers the light from further out along its line to the centre, so the
    // ring and the disk pour in over the shadow; bluer toward the edge (light falling in with you is blueshifted).
    vec2 d = uv - 0.5;
    vec3 acc = c;
    float ws = 1.0;
    for (int i = 1; i < 16; i++) {
      float k = float(i) / 16.0, w = 1.0 - 0.5 * k;
      acc += texture(u_t, 0.5 + d * (1.0 + k * 0.3 * u_warp)).rgb * w; ws += w;
    }
    vec3 st = acc / ws * (1.0 + 0.8 * u_warp);
    st *= mix(vec3(1.0), vec3(0.8, 0.92, 1.25), clamp(length(d) * 2.0 * u_warp, 0.0, 1.0));
    c = mix(c, st, min(1.0, u_warp * 1.4));
    // Warp lines: thin streaks of light rushing in toward the centre, more and faster as the fall deepens.
    vec2 pd = d * vec2(u_res.x / u_res.y, 1.0);
    float rr = length(pd), an = atan(pd.y, pd.x) / 6.2831853 + 0.5;
    float lines = 0.0;
    for (int j = 0; j < 2; j++) {
      float N = j == 0 ? 220.0 : 90.0, cell = floor(an * N), hc = hw(cell + float(j) * 31.0);
      float ac = abs(fract(an * N) - 0.5) / N * 6.2831853 * rr;
      float thin = smoothstep(0.0022, 0.0, ac) * step(1.0 - u_warp * (j == 0 ? 0.75 : 0.5), hc);
      float sp = 0.6 + 1.2 * hc, ph = fract(log(rr + 0.02) * (0.9 + hc) + u_time * sp * (0.6 + 2.0 * u_warp) + hc * 7.0);
      lines += thin * smoothstep(0.0, 0.15, ph) * smoothstep(0.55, 0.15, ph) * smoothstep(0.03, 0.2, rr);
    }
    c += u_streak * lines * u_warp * 1.6;
    c = mix(c, vec3(0.97, 0.98, 1.0), smoothstep(0.82, 1.0, u_warp));
  }
  frag = vec4(c, 1.0);
}`;

const V = (x: number, y: number, z: number): Vec3 => [x, y, z];
/** The palette colour stars lean toward (its primary and highlight, at a luminance of 1). */
function tintOf(p: StyleContext['palette']): [number, number, number] {
  const c = [0, 1, 2].map((i) => 0.5 * rgb(p.primary)[i] + 0.5 * rgb(p.highlight)[i]);
  const L = Math.max(1e-3, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  return [c[0] / L, c[1] / L, c[2] / L];
}
const ORIGIN = V(0, 0, 0);
const DEG = Math.PI / 180;

/** The shots (units of the hole's radius; the disk runs from 3 to 18). */
function horizonShots(seed: number): Shot[] {
  const a0 = seed * Math.PI * 2;
  /** Solve Kepler's equation: an eccentric orbit's position at mean anomaly m. */
  const kepler = (m: number, e: number): number => { let E = m; for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E)); return E; };
  return [
    // The classic: a slow orbit a little above the disk's plane, the far side arched over the hole.
    // (The hole drifts a little off centre as it goes, so the lens visibly sweeps the stars behind it.)
    { name: 'orbit', label: 'Orbit', calm: true, hold: [14, 22], at: (t) => {
      const a = a0 + t * 0.025, el = (7 + 4 * Math.sin(t * 0.05)) * DEG, d = 27, off = 2.6 * Math.sin(t * 0.045);
      return { eye: V(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d), target: V(-Math.sin(a) * off, 0.8 * Math.sin(t * 0.06), Math.cos(a) * off), roll: 0.05 * Math.sin(t * 0.07), fov: 42 * DEG };
    } },
    // Skimming the disk: riding just above it round the orbit, looking ahead along the ring.
    { name: 'ring-skim', label: 'Ring skim', hold: [10, 16], at: (t) => {
      const a = a0 + t * 0.09, R = 9.5, y = 0.55 + 0.25 * Math.sin(t * 0.3);
      const b = a + 0.55;
      return { eye: V(Math.cos(a) * R, y, Math.sin(a) * R), target: V(Math.cos(b) * 6.5, 0.1, Math.sin(b) * 6.5), roll: -0.22 + 0.08 * Math.sin(t * 0.21), fov: 74 * DEG };
    } },
    // The dive: falling in toward the photon ring and pulling back out (a loop of 26 s).
    { name: 'photon-dive', label: 'Photon dive', hero: true, thumbAt: 11, hold: [12, 18], at: (t) => {
      const ph = (t % 26) / 26, k = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
      const d = 26 - 21.2 * k, a = a0 + 0.6 + t * 0.04, el = (14 - 6 * k) * DEG;
      return { eye: V(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d), target: ORIGIN, roll: 0.35 * k * Math.sin(t * 0.15), fov: (40 + 38 * k) * DEG };
    } },
    // From high above (not overhead: the disk still reads in 3D), the spiral turning slowly; rarer and shorter.
    { name: 'top-down', label: 'Above', weight: 0.4, hold: [6, 9], at: (t) => { const a = a0 + t * 0.04, el = (30 + 5 * Math.sin(t * 0.09)) * DEG, d = 27; return { eye: V(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d), target: V(0, -1.5, 0), roll: 0.08 * Math.sin(t * 0.06), fov: 50 * DEG }; } },
    // Edge-on and close: the disk a blade of light across the frame, the far side a huge arc.
    { name: 'edge-close', label: 'Edge on', hero: true, hold: [10, 15], at: (t) => { const a = a0 + 2 + t * 0.03, d = 12.5, y = 0.3 + 0.15 * Math.sin(t * 0.17); return { eye: V(Math.cos(a) * d, y, Math.sin(a) * d), target: V(0, 0.4, 0), roll: 0.04 * Math.sin(t * 0.11), fov: 58 * DEG }; } },
    // Slingshot: an eccentric orbit, slow and far, then whipping past the hole (Kepler's timing).
    { name: 'slingshot', label: 'Slingshot', hero: true, thumbAt: 14, hold: [14, 20], at: (t) => {
      const e = 0.72, aa = 21, E = kepler(a0 + t * 0.2, e);
      const x = aa * (Math.cos(E) - e), z = aa * Math.sqrt(1 - e * e) * Math.sin(E);
      const tilt = 18 * DEG, y = z * Math.sin(tilt), zz = z * Math.cos(tilt);
      const r = Math.hypot(x, y, zz);
      return { eye: V(x, y + 1.2, zz), target: V(0, 0, 0), roll: 0.25 * Math.sin(E), fov: (44 + 30 * Math.max(0, 1 - r / 12)) * DEG };
    } },
    // Drift: the whole hole sails across the frame (the camera pans past it as it circles), its lens sweeping the
    // stars and the dust behind it as it goes.
    { name: 'drift', label: 'Drift', hold: [12, 18], thumbAt: 6, at: (t) => {
      const a = a0 + 1.3 + t * 0.05, el = (8 + 6 * Math.sin(t * 0.07)) * DEG, d = 34, off = 10 * Math.sin(t * 0.11), up = 3 * Math.sin(t * 0.08 + 1);
      return { eye: V(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d), target: V(-Math.sin(a) * off, up, Math.cos(a) * off), roll: 0.06 * Math.sin(t * 0.09), fov: 46 * DEG };
    } },
    // Plunge (a story, 16 s): a long fall toward the hole, spiralling in, everything streaming toward it faster and
    // faster (fx: the warp) until it whites out; then out of the white, far away again.
    { name: 'plunge', label: 'Plunge', weight: 0.5, hold: [99, 99], start: 1.6, cycle: 16, thumbAt: 10, rest: 7, at: (t) => {
      const C = 16, tt = ((t % C) + C) % C;
      const u = Math.min(1, Math.max(0, (tt - 0.6) / (C - 0.6)));
      // Falling in, spiralling faster; the warp (fx) builds from halfway, everything streaming in toward the hole.
      const d = 30 * Math.pow(2.4 / 30, Math.pow(u, 1.25));
      const rush = Math.min(1, Math.max(0, (tt - 11) / 5));
      const a = a0 + 0.3 + tt * 0.06 + 1.8 * rush * rush, el = (12 - 7 * u) * DEG;
      const eye = V(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d);
      const side = 0.8 * rush * rush;
      const fx = tt < 1.6 ? 1 - tt / 1.6 : Math.min(1, Math.max(0, (tt - 8) / 7.8));
      return { eye, target: V(-Math.sin(a) * side, 0.6 * side, Math.cos(a) * side), roll: 1.3 * rush * rush, fov: (44 + 46 * rush * rush) * DEG, fx: fx * fx * (3 - 2 * fx) };
    } },
  ];
}

export interface Horizon {
  update(ctx: StyleContext, d: Drive, time: number): void; render(ctx: StyleContext, d: Drive, time: number): void; setQuality(q: QualityParams): void;
  setOption(key: string, v: number): void; readonly scenes: SceneControl; dispose(): void; readonly shot: string;
}

export function createHorizon(deps: StyleDeps, rng: () => number): Horizon {
  const { gl, quadVAO } = deps;
  const trace = makeProgram(gl, fullscreenVert, TRACE);
  const blit = makeProgram(gl, fullscreenVert, BLIT);
  let quality = deps.quality;
  let target: Target | null = null;
  // The sky: loaded once, mipmapped (a 1×1 dark texel until it arrives).
  const sky = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, sky);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([4, 4, 8, 255]));
  let skyReady = false;
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = skyUrl;
    void trackAsset(img.decode().then(() => {
      gl.bindTexture(gl.TEXTURE_2D, sky);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      skyReady = true;
    }).catch(() => undefined));
  }
  // The galaxy's plane tilted to the disk's (a fixed, pleasing angle).
  const tx = 62 * DEG, ty = 25 * DEG;
  const cx = Math.cos(tx), sx = Math.sin(tx), cy = Math.cos(ty), sy = Math.sin(ty);
  const skyRot = new Float32Array([cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]);

  const director = new Director(horizonShots(rng()), rng, ORIGIN, { blend: 5, heroBlend: 2, reactive: true });
  const pin = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('camShot') : null;
  if (pin) { const i = director.shots.findIndex((s) => s.name === pin); if (i >= 0) director.pinned = i; }
  /** Review strips only: jets on (as in a drop). */
  const forceJet = typeof location !== 'undefined' && new URLSearchParams(location.search).has('hzJet');
  const clumps: { r: number; phi: number; len: number; s: number }[] = [];
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  let spin = 1, spinT = 0, wave = 0, ring = 0, ringHit = 0, jet = 0, palMix = 0.4;
  let lastPal: StyleContext['palette'] | null = null;
  // Scene thumbnails: asked for by the picker, drawn one per frame at the start of render (GL state stays ours).
  const thumbQ: { cam: Cam; w: number; h: number; done: (url: string | null) => void }[] = [];
  let thumbT: Target | null = null, thumbOut: Target | null = null;

  /** Ray trace one view into a target. */
  function trace1(t: Target, c: Cam, p: StyleContext['palette'], time: number, m: { heat: number; ringK: number; wave: number; jet: number; fade: number }): void {
    const [steps] = HZ_Q[quality.level];
    const b = camBasis(c);
    const tan = Math.tan(c.fov / 2);
    const cl = new Float32Array(CLUMPS * 4);
    clumps.forEach((k, i) => cl.set([k.r, k.phi, k.len, k.s], i * 4));
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, t.w, t.h);
    gl.useProgram(trace.prog);
    setUniforms(gl, trace, {
      u_res: [t.w, t.h], u_eye: c.eye, u_fwd: b.fwd, u_right: b.right, u_up: b.up, u_tan: tan, u_time: time, u_spinT: spinT,
      u_heat: m.heat, u_ringK: m.ringK, u_wave: m.wave, u_jet: m.jet,
      u_skyK: skyReady ? 2.6 : 0, u_pix: (2 * tan) / t.h, u_fade: m.fade, u_steps: steps,
      u_hot: rgb(p.highlight, 1.25), u_mid: rgb(p.accent, 1.05), u_cool: rgb(p.primary, 0.9), u_jetc: rgb(p.secondary, 1.2),
      u_tint: tintOf(p), u_dustc: rgb(p.primary, 0.9).map((x, i) => 0.6 * x + 0.4 * rgb(p.accent)[i]), u_pal: palMix,
      u_clump: cl, u_sky: sky, u_skyRot: skyRot,
    });
    drawQuad(gl, quadVAO);
  }
  function drawThumb(q: (typeof thumbQ)[number], time: number): void {
    if (!lastPal || typeof document === 'undefined') { q.done(null); return; }
    if (!thumbT || thumbT.w !== q.w || thumbT.h !== q.h) {
      deleteTarget(gl, thumbT); deleteTarget(gl, thumbOut);
      thumbT = createTarget(gl, q.w, q.h, { internal: gl.RGBA16F });
      thumbOut = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 });
    }
    trace1(thumbT, q.cam, lastPal, time, { heat: 0.3, ringK: 0.15, wave: 0, jet: 0, fade: 1 });
    gl.bindFramebuffer(gl.FRAMEBUFFER, thumbOut!.fb);
    gl.useProgram(blit.prog);
    setUniforms(gl, blit, { u_t: thumbT.tex[0], u_res: [q.w, q.h], u_warp: Math.min(0.6, q.cam.fx ?? 0), u_time: time, u_streak: [0.9, 0.95, 1] });
    drawQuad(gl, quadVAO);
    const px = new Uint8ClampedArray(q.w * q.h * 4);
    gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cv = document.createElement('canvas');
    cv.width = q.w; cv.height = q.h;
    const img = new ImageData(q.w, q.h);
    for (let y = 0; y < q.h; y++) img.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    // A gentle lift (the screen's bloom and exposure aren't in a thumbnail).
    for (let i = 0; i < img.data.length; i += 4) for (let k = 0; k < 3; k++) img.data[i + k] = Math.min(255, Math.pow(img.data[i + k] / 255, 0.85) * 290);
    cv.getContext('2d')!.putImageData(img, 0, 0);
    q.done(cv.toDataURL('image/jpeg', 0.86));
  }
  const scenes: SceneControl = {
    list: () => director.shots.map((x) => ({ id: x.name, label: x.label ?? x.name })),
    current: () => director.shots[director.current].name,
    auto: () => director.auto,
    still: () => director.still,
    set(o) {
      if (o.auto !== undefined) director.auto = o.auto;
      if (o.still !== undefined) { director.still = o.still; if (o.instant) director.settle(); }
      if (o.id !== undefined) { const i = director.shots.findIndex((x) => x.name === o.id); if (i >= 0) director.go(i, o.instant); }
    },
    thumb(id, w, h) {
      const sh = director.shots.find((x) => x.name === id);
      if (!sh) return Promise.resolve(null);
      return new Promise((done) => thumbQ.push({ cam: sh.at(sh.thumbAt ?? 4, 0.5), w, h, done }));
    },
  };

  return {
    get shot() { return director.shotName; },
    scenes,
    setOption(key, v) { if (key === 'palMix') palMix = v; },
    update(ctx, d) {
      const dt = ctx.dt;
      cam = director.update({ dt, energy: d.level, kick: d.kicksNow ? d.kick : 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: d.build });
      spin += ((1 + 1.3 * d.build + 0.7 * d.drop - 0.45 * d.calm) - spin) * (1 - Math.exp(-dt / 1.5));
      spinT += dt * spin;
      // The kick's ring pulse: a 20 ms attack (an instant one jumped the whole picture in one frame in close shots),
      // then a 0.2 s fall.
      if (d.kicksNow) { ringHit = Math.max(ringHit, Math.min(1, d.kick * 1.2)); wave = 0.001; }
      ringHit *= Math.exp(-dt / 0.2);
      ring += (ringHit - ring) * (1 - Math.exp(-dt / 0.02));
      if (wave > 0) { wave += dt * 0.8; if (wave >= 1) wave = 0; }
      for (let k = 0; k < d.hatsNow && clumps.length < CLUMPS; k++) clumps.push({ r: 8 + rng() * 8, phi: rng() * Math.PI * 2, len: 0, s: 0.5 + 0.7 * d.hats });
      for (const c of clumps) {
        c.phi += 7 * Math.sqrt(0.5 / (c.r * c.r * c.r)) * dt * spin;
        c.r -= dt * (0.5 + 5 / c.r); c.len = Math.min(1, c.len + dt * 1.5);
        if (c.r < 3.3) c.s *= Math.exp(-dt / 0.12);
      }
      for (let i = clumps.length - 1; i >= 0; i--) if (clumps[i].r < 2.8 || clumps[i].s < 0.02) clumps.splice(i, 1);
      jet += ((ctx.eventState.section === 'drop' || forceJet ? 1 : d.drop) - jet) * (1 - Math.exp(-dt / 0.4));
    },
    render(ctx, d, time) {
      const p = ctx.palette;
      lastPal = p;
      if (thumbQ.length && skyReady) drawThumb(thumbQ.shift()!, time);
      const scale = HZ_Q[quality.level][1];
      const w = Math.max(64, Math.round(ctx.width * scale)), h = Math.max(64, Math.round(ctx.height * scale));
      if (!target || target.w !== w || target.h !== h) { deleteTarget(gl, target); target = createTarget(gl, w, h, { internal: gl.RGBA16F }); }
      trace1(target, cam, p, time, { heat: d.bass * 0.8 + d.drop * 0.6 + d.build * 0.4 - d.calm * 0.35, ringK: ring + 0.08 * d.bass, wave, jet, fade: d.fade });
      ctx.bindScene();
      gl.useProgram(blit.prog);
      setUniforms(gl, blit, { u_t: target.tex[0], u_res: [ctx.width, ctx.height], u_warp: cam.fx ?? 0, u_time: time, u_streak: [0.85, 0.92, 1.0].map((x, i) => x * (1 - 0.4 * palMix) + 0.4 * palMix * rgb(p.highlight)[i]) });
      drawQuad(gl, quadVAO);
      ctx.post.bloom = 1.15; ctx.post.bloomThreshold = 0.75;
    },
    setQuality(q) { quality = q; },
    dispose() { for (const q of thumbQ) q.done(null); deleteTarget(gl, thumbT); deleteTarget(gl, thumbOut); deleteTarget(gl, target); gl.deleteTexture(sky); gl.deleteProgram(trace.prog); gl.deleteProgram(blit.prog); },
  };
}
