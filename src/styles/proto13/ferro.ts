/**
 * Ferro (1.3 prototype): a pool of black ferrofluid under a travelling magnet. A displaced grid (rasterised
 * heightfield, no raymarching): where the field is strong the surface breaks into the Rosensweig pattern, spikes on a
 * hexagonal lattice, taller and sharper as the field rises; the liquid mounds under the magnet. Shading: near-black
 * liquid with a clear coat that mirrors a studio of softboxes in the palette's colours (Fresnel, so grazing angles
 * flare); the camera sits low and grazing.
 *   bass        the field: spikes rise with the low end
 *   kicks       spikes jab up and the softboxes pulse
 *   mids        the magnet travels faster; the lattice shimmers
 *   hats        a rim light glints on the spike tips
 *   build       the field climbs, the camera pushes in;  drop: a crown of tall spikes rings the magnet
 *   breakdown   the spikes sink into a calm mirror with slow ripples
 */
import { createRng } from '../../engine/math';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { makeProgram, setUniforms } from '../shared/gl';
import { createGrid, deleteGrid, drawGrid, viewProj, type Grid } from './mesh';
import { Drive, rgb } from './drive';

// ── Tuning ──────────────────────────────────────────────────────
const POOL = 6;
const GRID: Record<string, number> = { low: 220, medium: 300, high: 380 };

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_p;
uniform mat4 u_vp;
uniform vec2 u_mag;
uniform float u_field, u_jab, u_crown, u_time, u_calm, u_shimmer;
out vec3 v_pos;
out vec3 v_n;
out float v_spike;
const float POOL = ${POOL.toFixed(1)};
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Distance to the nearest site of a hexagonal lattice (spacing a), and that site.
vec3 hexd(vec2 p, float a) {
  vec2 s = vec2(1.0, 1.7320508) * a;
  vec2 h = s * 0.5;
  vec2 a1 = mod(p, s) - h, b1 = mod(p - h, s) - h;
  vec2 g = dot(a1, a1) < dot(b1, b1) ? a1 : b1;
  return vec3(length(g), p - g);
}
float height(vec2 x, out float spike) {
  vec2 d = x - u_mag;
  float r2 = dot(d, d);
  float f = u_field * exp(-r2 / 2.2);
  // Calm: slow ripples.
  float rip = (sin(length(x) * 5.0 - u_time * 1.2) * 0.5 + sin(x.x * 3.1 + u_time * 0.7) * 0.3) * 0.006 * (0.3 + u_calm);
  float mound = f * 0.28;
  vec3 hx = hexd(x + vec2(0.0, u_time * 0.01), 0.24);
  float jitter = 0.85 + 0.3 * h21(hx.yz * 7.0) + u_shimmer * 0.2 * sin(u_time * 8.0 + h21(hx.yz) * 30.0);
  float sharp = mix(1.6, 3.2, clamp(f, 0.0, 1.0));
  float cone = pow(max(1.0 - hx.x / 0.13, 0.0), sharp);
  float sf = f * exp(-0.3 / max(f, 0.05));
  spike = cone * sf * jitter * (0.42 + 0.2 * u_jab);
  // Crown: a ring of tall spikes round the magnet (drop).
  float rr = sqrt(r2);
  float ang = atan(d.y, d.x);
  float k = 16.0;
  float cell = abs(fract(ang * k / 6.28318) - 0.5) * 6.28318 / k * rr;
  float crown = u_crown * pow(max(1.0 - length(vec2(cell, rr - 1.0)) / 0.12, 0.0), 2.4) * 0.9;
  spike += crown;
  float edge = smoothstep(POOL, POOL - 0.6, length(x));
  return (mound + spike + rip) * edge;
}
void main() {
  vec2 x = a_p * POOL;
  float s, s1, s2;
  float h = height(x, s);
  float e = 0.012;
  float hx = height(x + vec2(e, 0.0), s1), hz = height(x + vec2(0.0, e), s2);
  v_n = normalize(vec3(h - hx, e, h - hz));
  v_pos = vec3(x.x, h, x.y);
  v_spike = s;
  gl_Position = u_vp * vec4(v_pos, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_n;
in float v_spike;
uniform vec3 u_eye, u_box1, u_box2, u_box3, u_rim, u_bg;
uniform float u_pulse, u_glint, u_fade;
out vec4 frag;
// A softbox: an emissive rectangle on the plane through c with normal n (axes u, v, half sizes hs).
vec3 box(vec3 ro, vec3 rd, vec3 c, vec3 n, vec3 u, vec3 v, vec2 hs, vec3 col) {
  float dn = dot(rd, n);
  if (dn >= -1e-3) return vec3(0.0);
  float t = dot(c - ro, n) / dn;
  if (t <= 0.0) return vec3(0.0);
  vec3 p = ro + rd * t - c;
  vec2 q = abs(vec2(dot(p, u), dot(p, v))) / hs;
  float m = smoothstep(1.0, 0.92, max(q.x, q.y));
  return col * m * (0.85 + 0.15 * (1.0 - q.y));
}
vec3 env(vec3 ro, vec3 rd) {
  vec3 c = u_bg * 0.08 * (0.3 + max(rd.y, 0.0));
  // A dim studio: a soft overhead dome and a glowing horizon band (grazing reflections outline the pool).
  c += u_box1 * 0.22 * smoothstep(0.55, 0.95, rd.y);
  c += mix(u_box2, u_box3, 0.5 + 0.5 * rd.x) * 0.35 * exp(-abs(rd.y - 0.06) * 9.0);
  c += box(ro, rd, vec3(0.0, 6.0, -5.0), normalize(vec3(0.0, -0.7, 0.7)), vec3(1, 0, 0), normalize(vec3(0.0, 0.7, 0.7)), vec2(6.0, 2.0), u_box1);
  c += box(ro, rd, vec3(-7.0, 4.0, 3.0), normalize(vec3(0.8, -0.3, -0.3)), normalize(vec3(0.3, 0, 0.8)), vec3(0, 1, 0), vec2(2.0, 3.0), u_box2);
  c += box(ro, rd, vec3(7.0, 3.0, 2.0), normalize(vec3(-0.8, -0.2, -0.2)), normalize(vec3(-0.2, 0, 0.8)), vec3(0, 1, 0), vec2(1.2, 2.4), u_box3);
  return c;
}
void main() {
  vec3 n = normalize(v_n);
  vec3 vd = normalize(v_pos - u_eye);
  if (dot(n, -vd) < 0.0) n = -n;
  vec3 r = reflect(vd, n);
  float cosT = clamp(dot(n, -vd), 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
  vec3 col = vec3(0.004, 0.004, 0.005) + env(v_pos, r) * F * (1.0 + 0.6 * u_pulse);
  // Rim glints on the tips (hats).
  col += u_rim * pow(max(dot(r, normalize(vec3(0.3, 0.6, 0.7))), 0.0), 60.0) * smoothstep(0.05, 0.25, v_spike) * u_glint * 2.0;
  float fog = exp(-max(length(v_pos - u_eye) - 4.0, 0.0) * 0.12);
  col = mix(u_bg * 0.03, col, fog) * (0.3 + 0.7 * u_fade);
  frag = vec4(col, 1.0);
}`;

export function createFerroStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps;
  const rng = createRng(deps.seed ^ 0xfe7);
  let quality = deps.quality;
  const drive = new Drive();
  const prog = makeProgram(gl, VERT, FRAG);
  let grid: Grid | null = null;
  let time = 0, magT = rng() * 10, field = 0.3, jab = 0, crown = 0, pulse = 0, glint = 0, camA = rng() * 6.28, push = 0;
  const mag: [number, number] = [0, 0];

  function ensureGrid(): Grid {
    const n = GRID[quality.level] ?? 300;
    if (!grid || grid.n !== n) { deleteGrid(gl, grid); grid = createGrid(gl, n); }
    return grid;
  }

  return {
    id: 'ferro',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      magT += dt * (0.08 + 0.25 * d.mids + 0.1 * d.build);
      mag[0] = Math.sin(magT * 1.3) * 1.6; mag[1] = Math.sin(magT * 0.9 + 1.1) * 1.2;
      const fT = (0.25 + 0.9 * d.bass + 0.5 * d.build + 0.4 * d.drop) * (1 - 0.8 * d.calm) * (0.2 + 0.8 * d.fade);
      field += (fT - field) * (1 - Math.exp(-dt / 0.25));
      if (d.kicksNow) { jab = Math.max(jab, d.kick); pulse = Math.max(pulse, d.kick); }
      jab *= Math.exp(-dt / 0.1); pulse *= Math.exp(-dt / 0.15);
      if (d.hatsNow) glint = Math.max(glint, d.hats);
      glint *= Math.exp(-dt / 0.08);
      crown += ((ctx.eventState.section === 'drop' ? 1 : d.drop) - crown) * (1 - Math.exp(-dt / 0.35));
      camA += dt * (0.05 + 0.04 * d.build);
      push += (d.build - push) * (1 - Math.exp(-dt / 2));
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive, g = ensureGrid();
      const dist = 5.2 - 1.6 * push - 0.6 * crown;
      const eye: [number, number, number] = [mag[0] * 0.5 + Math.sin(camA) * dist, 0.75 + 0.35 * crown, mag[1] * 0.5 + Math.cos(camA) * dist];
      const target: [number, number, number] = [mag[0] * 0.7, 0.25, mag[1] * 0.7];
      ctx.bindScene();
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog.prog);
      setUniforms(gl, prog, {
        u_vp: viewProj(eye, target, 0.75, ctx.width / ctx.height), u_mag: mag, u_field: field, u_jab: jab, u_crown: crown, u_time: time,
        u_calm: d.calm, u_shimmer: d.mids, u_eye: eye,
        u_box1: rgb(p.highlight, 2.2 + 1.0 * pulse), u_box2: rgb(p.primary, 2.0 + 0.8 * pulse), u_box3: rgb(p.accent, 2.0), u_rim: rgb(p.highlight, 1.5), u_bg: rgb(p.bg),
        u_pulse: pulse, u_glint: glint, u_fade: d.fade,
      });
      drawGrid(gl, g);
      gl.disable(gl.DEPTH_TEST);
      ctx.post.bloom = 0.6; ctx.post.bloomThreshold = 0.9;
    },
    setQuality(q) { quality = q; },
    dispose() { deleteGrid(gl, grid); gl.deleteProgram(prog.prog); },
  };
}
