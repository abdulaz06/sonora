/**
 * Cosmos (1.3 prototype): two looks.
 *
 * Nebula: Ink's stable-fluids solver (ink/fluid.ts) run as glowing gas. Dye channels are emission lines, mapped
 * through the palette: r = H-alpha gas (primary), g = OIII gas (secondary), overlap glows violet (accent), b = hot
 * filaments (highlight), a = dust (absorbs gas and stars: dark lanes). Three parallax star layers behind.
 *   mids        inflow: slow orbiting emitters feed gas along the flow, more with the mids
 *   kicks       ignite filaments: hot, detailed splats along the gas, with an outward push
 *   bass        shock shells: rings that sweep out from a source, brightening the gas they cross (and push it)
 *   hats        stars twinkle
 *   build       inflow and stirring rise;  drop: a star flashes at the centre (through the flash guard) and a big shell
 *   breakdown   the gas calms and dims; dust thickens
 *
 * Horizon: a black hole, screen-space lensing (no raymarching). Pass 1 draws everything behind the hole's plane (the
 * stars and the far half of a thin Keplerian accretion disk: temperature falls with radius, Doppler-brightened on the
 * approaching side, streaks rotating at Keplerian speed) into a texture; pass 2 lenses it through a point-mass thin
 * lens (each pixel samples the source at beta - thetaE^2 / beta: the far disk arches over the top and a secondary
 * image rings the shadow), draws the shadow and photon ring, then the near half of the disk unlensed on top.
 *   kicks       the photon ring pulses and a brightness wave runs out through the disk
 *   hats        hot clumps fall in, spiralling faster as they near the hole (streaks)
 *   bass        disk heat and the glow of the ring
 *   drop        jets fire from the poles; the camera swings closer
 *   build       the disk spins faster;  breakdown: the disk cools, the camera drifts top-down
 *   camera      orbits slowly between edge-on and top-down
 */
import { createRng } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import { FluidSim, type FluidParams } from '../ink/fluid';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive, rgb } from './drive';

// ── Tuning ──────────────────────────────────────────────────────
/** Nebula sim size per quality (velocity cells, dye texels): kept small for the Mac budget (D112). */
const NEB_RES: Record<QualityParams['level'], [number, number, number]> = { low: [96, 512, 10], medium: [160, 768, 14], high: [224, 1024, 18] };
const SHELLS = 4;
/** Horizon: far-layer resolution (share of the scene). */
const HZ_SCALE = 0.6;
const CLUMPS = 8;

const NEB_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_dye;
uniform vec2 u_res;
uniform float u_aspect, u_time, u_twinkle, u_flash, u_fade, u_level, u_calm;
uniform vec2 u_drift;
uniform vec4 u_shell[${SHELLS}];
uniform vec3 u_ha, u_o3, u_vi, u_hot, u_bg;
out vec4 frag;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n)); }
float stars(vec2 p, float scale, float seed) {
  vec2 g = p * scale, c = floor(g), f = fract(g);
  float s = 0.0;
  vec2 o = h22(c + seed) * 0.8 + 0.1;
  float r = h21(c + seed * 3.1);
  if (r > 0.82) {
    float d = length(f - o);
    float tw = 0.65 + 0.35 * sin(u_time * (2.0 + 5.0 * r) + r * 40.0) * u_twinkle + 0.6 * u_twinkle * step(0.93, fract(r * 17.0 + u_time * 0.5));
    s = smoothstep(0.09, 0.0, d) * (r - 0.82) * 6.0 * tw;
  }
  return s;
}
void main() {
  vec2 p = gl_FragCoord.xy / u_res;
  vec2 q = (p - 0.5) * vec2(u_aspect, 1.0) / max(u_aspect, 1.0);
  vec2 d = fract(q * 0.92 + 0.5 + u_drift * 0.25);
  vec4 g = max(texture(u_dye, d), 0.0);
  float ha = g.r, o3 = g.g, hot = g.b, dust = g.a;
  // Shock shells: rings brighten the gas they cross.
  float shellB = 0.0, shellG = 0.0;
  for (int i = 0; i < ${SHELLS}; i++) {
    vec4 s = u_shell[i];
    if (s.w <= 0.0) continue;
    float r = length((q - s.xy) * vec2(1.0, 1.0));
    float w = 0.012 + 0.05 * s.z;
    float band = exp(-pow((r - s.z) / w, 2.0));
    shellB += band * s.w;
    shellG += band * s.w * 0.25;
  }
  // Emission saturates softly (gas glows, never a flat white sheet); voids stay dark.
  ha = 1.0 - exp(-ha * 0.9); o3 = 1.0 - exp(-o3 * 0.9); hot = 1.0 - exp(-hot * 1.2);
  vec3 e = u_ha * ha * 0.8 + u_o3 * o3 * 0.7 + u_vi * min(ha, o3) * 0.9 + u_hot * hot * 1.2;
  e *= smoothstep(0.02, 0.35, ha + o3 + hot);
  e *= 1.0 + 2.5 * shellB;
  e += mix(u_o3, u_hot, 0.5) * shellG * (0.3 + ha + o3);
  float absorb = exp(-dust * 3.2);
  // Parallax stars (three depths), dimmed by dust.
  vec3 st = vec3(0.0);
  st += vec3(0.8, 0.85, 1.0) * stars(q + u_drift * 0.2, 90.0, 1.0) * 0.6;
  st += vec3(1.0, 0.95, 0.9) * stars(q + u_drift * 0.45, 45.0, 7.0) * 0.9;
  st += vec3(0.9, 0.95, 1.0) * stars(q + u_drift * 0.8, 20.0, 13.0) * 1.3;
  vec3 col = u_bg * 0.25 + st * absorb + e * absorb * (0.35 + 0.65 * u_fade) * (1.0 - 0.35 * u_calm);
  // Dust lanes read as dark silhouettes against the glow.
  col *= mix(1.0, 0.25, smoothstep(0.1, 0.9, dust) * 0.6);
  // Drop: a new star flashes at the centre, with spikes.
  if (u_flash > 0.0) {
    vec2 c = q;
    float rr = length(c);
    float core = exp(-rr * rr / 0.0004) * 3.0 + exp(-rr * 30.0) * 0.6;
    float spikes = (exp(-abs(c.x) * 400.0) + exp(-abs(c.y) * 400.0)) * exp(-rr * 6.0) * 0.8;
    col += (u_hot + vec3(0.6)) * (core + spikes) * u_flash;
  }
  frag = vec4(col, 1.0);
}`;

const HZ_COMMON = `
uniform vec2 u_res;
uniform vec3 u_cam, u_fwd, u_right, u_up;
uniform float u_fov, u_time, u_spin, u_heat, u_wave, u_twinkle;
uniform vec3 u_hot, u_mid, u_cool, u_bg;
uniform vec4 u_clump[${CLUMPS}];
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
vec3 rayDir(vec2 ndc) { return normalize(u_fwd + (ndc.x * u_right + ndc.y * u_up) * u_fov); }
const float RIN = 3.0, ROUT = 15.0;
/** Disk emission and opacity where a ray meets the plane y = 0 (rgb, alpha); t along the ray. */
vec4 disk(vec3 ro, vec3 rd, out float t) {
  t = -ro.y / rd.y;
  if (t <= 0.0) return vec4(0.0);
  vec3 p = ro + rd * t;
  float r = length(p.xz);
  if (r < RIN || r > ROUT) return vec4(0.0);
  float phi = atan(p.z, p.x);
  float omega = 2.2 * pow(r / RIN, -1.5) * u_spin;
  float rot = phi - omega * u_time;
  float T = pow(r / RIN, -0.75) * pow(max(1.0 - sqrt(RIN / r), 0.0), 0.25) * 1.6;
  float streak = vnoise(vec2(log(r) * 9.0, rot * 4.0)) * 0.6 + vnoise(vec2(log(r) * 25.0, rot * 10.0)) * 0.4;
  float dens = smoothstep(RIN, RIN + 0.6, r) * smoothstep(ROUT, ROUT - 4.0, r) * (0.55 + 0.9 * streak);
  // Keplerian velocity (counter-clockwise seen from +y) and Doppler beaming.
  vec3 v = normalize(vec3(-p.z, 0.0, p.x)) * 0.55 * sqrt(RIN / r);
  float b = length(v), gam = inversesqrt(1.0 - b * b);
  float D = 1.0 / (gam * (1.0 - dot(v, -rd)));
  float wave = exp(-pow((r - mix(RIN, ROUT, fract(u_wave))) / 1.2, 2.0)) * (1.0 - fract(u_wave)) * step(0.001, u_wave);
  // Hot clumps falling in.
  float cl = 0.0;
  for (int i = 0; i < ${CLUMPS}; i++) {
    vec4 c = u_clump[i];
    if (c.w <= 0.0) continue;
    float dphi = mod(phi - c.y + 3.14159, 6.28318) - 3.14159;
    cl += c.w * exp(-pow((r - c.x) / 0.35, 2.0) - pow(dphi * r / (1.2 + 0.8 * c.z), 2.0));
  }
  float temp = T * (0.75 + 0.6 * u_heat) + 0.8 * wave + cl;
  vec3 col = temp > 1.0 ? mix(u_mid, u_hot, clamp(temp - 1.0, 0.0, 1.0)) : mix(u_cool, u_mid, clamp(temp, 0.0, 1.0));
  col = mix(col, u_hot, clamp((D - 1.0) * 0.8, 0.0, 0.5));
  float I = dens * temp * pow(D, 3.0);
  return vec4(col * I * 1.4, clamp(dens * 0.9, 0.0, 0.95));
}
vec3 sky(vec3 d) {
  vec2 uv = vec2(atan(d.z, d.x) / 6.28318, asin(clamp(d.y, -1.0, 1.0)) / 3.14159);
  vec3 c = u_bg * 0.15;
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 160.0 : 60.0;
    vec2 g = uv * vec2(sc * 2.0, sc), id = floor(g), f = fract(g);
    float r = h21(id + float(k) * 9.0);
    if (r > 0.9) {
      vec2 o = vec2(h21(id + 3.0), h21(id + 7.0)) * 0.7 + 0.15;
      float tw = 1.0 + u_twinkle * 0.8 * sin(u_time * 9.0 + r * 50.0);
      c += vec3(0.9, 0.93, 1.0) * smoothstep(0.12, 0.0, length(f - o)) * (r - 0.9) * 12.0 * tw * (k == 0 ? 0.6 : 1.0);
    }
  }
  // A faint band of the galaxy.
  c += mix(u_cool, u_mid, 0.4) * 0.05 * exp(-pow(d.y * 3.0 + 0.3 * sin(atan(d.z, d.x) * 2.0), 2.0));
  return c;
}`;

const HZ_FAR = `#version 300 es
precision highp float;
${HZ_COMMON}
uniform vec2 u_farRes;
out vec4 frag;
void main() {
  // The far layer covers a wider view than the screen (the lens pulls from outside it).
  vec2 ndc = (gl_FragCoord.xy / u_farRes * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0) * 1.35;
  vec3 rd = rayDir(ndc);
  vec3 col = sky(rd);
  float t;
  vec4 dk = disk(u_cam, rd, t);
  float tHole = dot(-u_cam, rd);
  if (dk.a > 0.0 && t > tHole) col = col * (1.0 - dk.a) + dk.rgb;
  frag = vec4(col, 1.0);
}`;

const HZ_LENS = `#version 300 es
precision highp float;
${HZ_COMMON}
uniform sampler2D u_far;
uniform float u_thetaE, u_shadow, u_ring, u_jet;
out vec4 frag;
void main() {
  vec2 asp = vec2(u_res.x / u_res.y, 1.0);
  vec2 ndc = (gl_FragCoord.xy / u_res * 2.0 - 1.0) * asp;
  // The hole's screen position (camera looks at it, so the centre).
  vec2 beta = ndc;
  float bl = max(length(beta), 1e-4);
  vec2 src = beta - u_thetaE * u_thetaE * beta / (bl * bl);
  vec2 fuv = (src / (asp * 1.35)) * 0.5 + 0.5;
  vec3 col = texture(u_far, fuv).rgb;
  // Magnification brightens the images near the Einstein ring a little.
  float mu = 1.0 / abs(1.0 - pow(u_thetaE / bl, 4.0));
  col *= clamp(mu, 0.7, 2.2);
  // Shadow and photon ring.
  float sh = smoothstep(u_shadow, u_shadow * 0.96, bl);
  col *= 1.0 - sh;
  float ring = exp(-pow((bl - u_shadow * 1.02) / (0.006 + 0.01 * u_ring), 2.0));
  col += mix(u_mid, u_hot, 0.6) * ring * (0.8 + 2.5 * u_ring);
  // Near half of the disk, unlensed, in front.
  vec3 rd = rayDir(ndc);
  float t;
  vec4 dk = disk(u_cam, rd, t);
  float tHole = dot(-u_cam, rd);
  if (dk.a > 0.0 && t <= tHole) col = col * (1.0 - dk.a) + dk.rgb;
  // Jets along the poles (drop).
  if (u_jet > 0.0) {
    for (int s = 0; s < 2; s++) {
      vec3 axis = vec3(0.0, s == 0 ? 1.0 : -1.0, 0.0);
      // Closest approach between the view ray and the jet axis.
      vec3 w0 = u_cam;
      float b = dot(rd, axis), d = dot(rd, w0), e = dot(axis, w0);
      float den = 1.0 - b * b;
      float tr = (b * e - d) / max(den, 1e-4), ta = (e - b * d) / max(den, 1e-4);
      if (ta > 0.0 && tr > 0.0) {
        vec3 pr = u_cam + rd * tr, pa = axis * ta;
        float dist = length(pr - pa), width = 0.25 + ta * 0.08;
        float knots = 0.6 + 0.4 * vnoise(vec2(ta * 1.5 - u_time * 6.0, float(s) * 7.0));
        float behind = tr > tHole ? 1.0 - sh : 1.0;
        col += mix(u_hot, u_cool, 0.3) * exp(-pow(dist / width, 2.0)) * exp(-ta / 22.0) * knots * u_jet * 1.6 * behind;
      }
    }
  }
  frag = vec4(col, 1.0);
}`;

export function createCosmosStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0xc05);
  let look: 'nebula' | 'horizon' = 'nebula';
  let quality = deps.quality;
  const drive = new Drive();
  const neb = makeProgram(gl, fullscreenVert, NEB_FRAG);
  const far = makeProgram(gl, fullscreenVert, HZ_FAR);
  const lens = makeProgram(gl, fullscreenVert, HZ_LENS);
  let sim: FluidSim | null = null;
  let farT: Target | null = null;
  let time = 0;

  // ── Nebula state ──
  const shells: { x: number; y: number; r: number; s: number; v: number }[] = [];
  const emitters = Array.from({ length: 3 }, (_, i) => ({ a: (i / 3) * Math.PI * 2 + rng(), r: 0.18 + rng() * 0.12, w: (rng() < 0.5 ? -1 : 1) * (0.05 + rng() * 0.05), ch: i % 2 }));
  let drift: [number, number] = [0, 0];
  let flash = 0;
  const params: FluidParams = {
    curlStrength: 14, damping: 0.5, velocityDissipation: 0.15, noiseAmp: 40, noisePeriod: 3, noiseZ: rng() * 10,
    noiseDetail: 0.5, dyeDissipation: [0.12, 0.12, 0.9, 0.04], dyeFloorDecay: [0.004, 0.004, 0.01, 0.002], drizzle: [0, 0, 1],
  };
  function ensureSim(): FluidSim {
    const [s, d, it] = NEB_RES[quality.level];
    if (!sim) sim = new FluidSim(gl, quadVAO, s, d, it);
    else if (sim.simRes !== s || sim.dyeRes !== d) sim.configure(s, d, it);
    return sim;
  }

  // ── Horizon state ──
  const clumps: { r: number; phi: number; len: number; s: number }[] = [];
  let camAz = rng() * Math.PI * 2, camEl = 0.3, camDist = 30, wave = 0, ring = 0, jet = 0, spin = 1;

  function updateNebula(ctx: StyleContext): void {
    const s = ensureSim(), dt = ctx.dt, d = drive;
    params.noiseZ += dt * (0.05 + 0.15 * d.build);
    params.noiseAmp = 30 + 60 * d.level + 90 * d.build + 80 * d.drop;
    params.dyeDissipation[0] = params.dyeDissipation[1] = 0.12 + 0.1 * d.calm;
    params.dyeDissipation[3] = 0.04 - 0.02 * d.calm;
    const tps = (v: number): number => v * s.simRes;
    // Mids: inflow from slow orbiting emitters, along their orbit.
    for (const e of emitters) {
      e.a += e.w * dt * (1 + 2 * d.build);
      const x = 0.5 + Math.cos(e.a) * e.r, y = 0.5 + Math.sin(e.a) * e.r;
      const amt = (0.08 + 0.5 * d.mids + 0.2 * d.build) * d.fade * dt * 6;
      const t = [-Math.sin(e.a) * Math.sign(e.w), Math.cos(e.a) * Math.sign(e.w)];
      s.splat({ x, y, radius: 0.035, dye: [e.ch === 0 ? amt : amt * 0.25, e.ch === 1 ? amt : amt * 0.3, 0, 0], vx: tps(t[0] * 0.08), vy: tps(t[1] * 0.08), radial: 0, swirl: tps(0.02), detail: 0.6, seed: rng() * 100 });
    }
    // Dust: dark lanes, fed slowly (thicker when calm).
    if (rng() < dt * (0.6 + 1.5 * d.calm)) {
      const a = rng() * Math.PI * 2, r = 0.25 + rng() * 0.2;
      s.splat({ x: 0.5 + Math.cos(a) * r, y: 0.5 + Math.sin(a) * r, radius: 0.05, dye: [0, 0, 0, 0.5], vx: 0, vy: 0, radial: 0, swirl: tps(0.03), detail: 1, seed: rng() * 100 });
    }
    // Kicks ignite filaments near an emitter, with an outward push.
    for (let k = 0; k < d.kicksNow; k++) {
      const e = emitters[Math.floor(rng() * emitters.length)];
      const x = 0.5 + Math.cos(e.a) * e.r + (rng() - 0.5) * 0.15, y = 0.5 + Math.sin(e.a) * e.r + (rng() - 0.5) * 0.15;
      s.splat({ x, y, radius: 0.025 + 0.02 * d.level, dye: [0.05, 0.03, 0.35 + 0.4 * d.kick, 0], vx: 0, vy: 0, radial: tps(0.1 + 0.15 * d.level), swirl: 0, detail: 1, seed: rng() * 100 });
    }
    // Bass: shock shells (a strong kick, or the drop's big one).
    const strong = d.kicksNow > 0 && d.kick > 0.75 && d.bass > 0.5 && shells.length < SHELLS;
    if (strong || d.dropNow) {
      const e = emitters[Math.floor(rng() * emitters.length)];
      const x = d.dropNow ? 0 : Math.cos(e.a) * e.r * 0.9, y = d.dropNow ? 0 : Math.sin(e.a) * e.r * 0.9;
      if (shells.length >= SHELLS) shells.shift();
      shells.push({ x, y, r: 0.01, s: d.dropNow ? 1.2 : 0.6, v: d.dropNow ? 0.35 : 0.22 });
      s.kick(x * 0.92 / 1 + 0.5, y * 0.92 + 0.5, d.dropNow ? 0.25 : 0.12, d.dropNow ? 0.5 : 0.25);
    }
    for (const sh of shells) { sh.r += sh.v * dt; sh.s *= Math.exp(-dt / 1.2); }
    while (shells.length && shells[0].s < 0.02) shells.shift();
    if (d.dropNow && ctx.flash.request()) flash = 1;
    flash *= Math.exp(-dt / 0.35);
    drift = [drift[0] + dt * 0.004 * (1 + d.build), drift[1] + dt * 0.0015];
    s.step(dt, params);
  }

  function updateHorizon(ctx: StyleContext): void {
    const dt = ctx.dt, d = drive;
    spin += ((1 + 1.2 * d.build + 0.6 * d.drop - 0.4 * d.calm) - spin) * (1 - Math.exp(-dt / 1.5));
    // Camera: orbit, between edge-on and top-down (top-down in a breakdown); closer in a drop.
    camAz += dt * (0.03 + 0.05 * d.build);
    const elT = 0.08 + 0.55 * (0.5 - 0.5 * Math.cos(time * 0.045)) + 0.45 * d.calm;
    camEl += (Math.min(1.25, elT) - camEl) * (1 - Math.exp(-dt / 3));
    camDist += ((30 - 6 * d.drop - 3 * d.build) - camDist) * (1 - Math.exp(-dt / 1.5));
    if (d.kicksNow) { ring = Math.max(ring, d.kick); wave = 0.001; }
    ring *= Math.exp(-dt / 0.18);
    if (wave > 0) { wave += dt * 0.9; if (wave >= 1) wave = 0; }
    for (let k = 0; k < d.hatsNow && clumps.length < CLUMPS; k++) clumps.push({ r: 9 + rng() * 5, phi: rng() * Math.PI * 2, len: 0, s: 0.6 + 0.6 * d.hats });
    for (const c of clumps) {
      const om = 2.2 * Math.pow(c.r / 3, -1.5) * spin;
      c.phi += om * dt; c.r -= dt * (0.8 + 4 / c.r); c.len = Math.min(1, c.len + dt * 2);
      if (c.r < 3.2) c.s *= Math.exp(-dt / 0.1);
    }
    for (let i = clumps.length - 1; i >= 0; i--) if (clumps[i].r < 2.6 || clumps[i].s < 0.02) clumps.splice(i, 1);
    jet += ((ctx.eventState.section === 'drop' ? 1 : d.drop) - jet) * (1 - Math.exp(-dt / 0.4));
  }

  function renderNebula(ctx: StyleContext): void {
    const p = ctx.palette, s = ensureSim();
    gl.disable(gl.BLEND);
    ctx.bindScene();
    gl.useProgram(neb.prog);
    const sh = new Float32Array(SHELLS * 4);
    shells.forEach((x, i) => sh.set([x.x, x.y, x.r, x.s], i * 4));
    setUniforms(gl, neb, {
      u_dye: s.dyeTexture, u_res: [ctx.width, ctx.height], u_aspect: ctx.width / ctx.height, u_time: time,
      u_twinkle: Math.min(1, drive.hats * 2 + 0.2), u_flash: flash, u_fade: drive.fade, u_level: drive.level, u_calm: drive.calm,
      u_drift: drift, u_shell: sh, u_ha: rgb(p.primary, 1.1), u_o3: rgb(p.secondary, 1.0), u_vi: rgb(p.accent, 0.8), u_hot: rgb(p.highlight, 1.2), u_bg: rgb(p.bg),
    });
    drawQuad(gl, quadVAO);
    ctx.post.bloom = 0.9; ctx.post.bloomThreshold = 0.7;
  }

  function renderHorizon(ctx: StyleContext): void {
    const p = ctx.palette, d = drive;
    const fw = Math.max(64, Math.round(ctx.width * HZ_SCALE)), fh = Math.max(64, Math.round(ctx.height * HZ_SCALE));
    if (!farT || farT.w !== fw || farT.h !== fh) { deleteTarget(gl, farT); farT = createTarget(gl, fw, fh, { internal: gl.RGBA16F }); }
    const ce = Math.cos(camEl), cam = [Math.sin(camAz) * ce * camDist, Math.sin(camEl) * camDist, Math.cos(camAz) * ce * camDist];
    const len = Math.hypot(cam[0], cam[1], cam[2]);
    const fwd = [-cam[0] / len, -cam[1] / len, -cam[2] / len];
    let right = [fwd[2], 0, -fwd[0]];
    const rl = Math.hypot(right[0], right[2]) || 1; right = [right[0] / rl, 0, right[2] / rl];
    // right here is the camera's left (fwd × up flipped), so up = fwd × right.
    const up = [-(right[1] * fwd[2] - right[2] * fwd[1]), -(right[2] * fwd[0] - right[0] * fwd[2]), -(right[0] * fwd[1] - right[1] * fwd[0])];
    const cl = new Float32Array(CLUMPS * 4);
    clumps.forEach((c, i) => cl.set([c.r, c.phi, c.len, c.s], i * 4));
    const common = {
      u_res: [ctx.width, ctx.height], u_cam: cam, u_fwd: fwd, u_right: [-right[0], 0, -right[2]], u_up: up, u_fov: 0.42, u_time: time, u_spin: spin,
      u_heat: d.bass * 0.8 + d.drop * 0.5 - d.calm * 0.3, u_wave: wave, u_twinkle: Math.min(1, d.hats * 2),
      u_hot: rgb(p.highlight, 1.3), u_mid: rgb(p.accent, 1.1), u_cool: rgb(p.primary, 0.9), u_bg: rgb(p.bg), u_clump: cl,
    };
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, farT.fb);
    gl.viewport(0, 0, fw, fh);
    gl.useProgram(far.prog);
    setUniforms(gl, far, { ...common, u_farRes: [fw, fh] });
    drawQuad(gl, quadVAO);
    ctx.bindScene();
    gl.useProgram(lens.prog);
    const thetaE = 0.3 * 30 / camDist;
    setUniforms(gl, lens, { ...common, u_far: farT.tex[0], u_thetaE: thetaE, u_shadow: thetaE * 0.62, u_ring: ring + 0.3 * d.bass, u_jet: jet });
    drawQuad(gl, quadVAO);
    ctx.post.bloom = 1.0; ctx.post.bloomThreshold = 0.8;
  }

  return {
    id: 'cosmos',
    update(ctx) {
      time += ctx.dt;
      drive.update(ctx);
      if (look === 'nebula') updateNebula(ctx); else updateHorizon(ctx);
    },
    render(ctx) { if (look === 'nebula') renderNebula(ctx); else renderHorizon(ctx); },
    setVariant(id) { look = id === 'horizon' ? 'horizon' : 'nebula'; },
    getVariant: () => look,
    setQuality(q) { quality = q; },
    dispose() {
      sim?.dispose(); deleteTarget(gl, farT);
      for (const p of [neb, far, lens]) gl.deleteProgram(p.prog);
    },
  };
}
