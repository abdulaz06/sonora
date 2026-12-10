/**
 * Laser (1.3 prototype): a dark, hazy venue lit by lasers. Every beam is analytic in-scattering in the haze: per pixel,
 * the closest approach between the view ray and the beam gives a soft line (no marching), modulated by drifting haze
 * noise; beams that reach the floor leave a spot. Rigs: fans (beams spread from one emitter), sheets (a dense fan read
 * as a plane of light), tunnels (beams on a ring round the camera, converging ahead).
 *   kicks       beams fire: brightness jumps and the fan snaps to a new spread
 *   hats        a fine scan flickers across the sheets
 *   bass        the haze thickens (beams read wider and softer)
 *   mids        the rig sweeps (fan angle travels)
 *   build       scans speed up and beams narrow;  drop: a tunnel round the camera, strobes (through the flash guard)
 *   breakdown   a slow single sheet sweeping through the haze
 */
import { createRng } from '../../engine/math';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive, rgb } from './drive';

// ── Tuning ──────────────────────────────────────────────────────
const BEAMS = 24;
/** Beams are soft glows: drawn at this share of the scene size, then scaled up (Mac budget, D112). */
const BEAM_SCALE = 0.5;
const BLIT = `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_res;
out vec4 frag;
void main() { frag = vec4(texture(u_src, gl_FragCoord.xy / u_res).rgb, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec3 u_eye, u_fwd, u_right, u_up;
uniform float u_fov, u_time, u_haze, u_width, u_strobe, u_fade, u_minW;
uniform vec4 u_o[${BEAMS}];   // origin xyz, strength
uniform vec4 u_d[${BEAMS}];   // direction xyz, colour mix (0 primary .. 1 accent, 2 highlight)
uniform vec3 u_c0, u_c1, u_c2, u_bg;
out vec4 frag;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 ndc = (gl_FragCoord.xy / u_res * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0);
  vec3 rd = normalize(u_fwd + (ndc.x * u_right + ndc.y * u_up) * u_fov);
  // Floor hit (for spots) and the haze field.
  float tf = rd.y < -1e-3 ? -u_eye.y / rd.y : 1e9;
  vec3 fp = u_eye + rd * tf;
  vec3 col = u_bg * 0.06;
  for (int i = 0; i < ${BEAMS}; i++) {
    vec4 o = u_o[i];
    if (o.w <= 0.0) continue;
    vec3 bd = u_d[i].xyz;
    vec3 w0 = u_eye - o.xyz;
    float b = dot(rd, bd), d = dot(rd, w0), e = dot(bd, w0);
    float den = max(1.0 - b * b, 1e-5);
    float tv = (b * e - d) / den, tb = (e - b * d) / den;
    // The beam stops at the floor.
    float tEnd = bd.y < -1e-3 ? -o.y / bd.y : 80.0;
    tb = clamp(tb, 0.0, tEnd);
    vec3 pb = o.xyz + bd * tb;
    tv = max(dot(pb - u_eye, rd), 0.0);
    float dist = length(u_eye + rd * tv - pb);
    float wdt = max(u_width * (1.0 + tb * 0.015) * (1.0 + 1.2 * u_haze), u_minW * tv);
    float haze = 0.45 + 0.55 * vnoise(vec2(tb * 0.35 - u_time * 0.4, dot(pb.xz, vec2(0.3, 0.2)) + u_time * 0.1));
    vec3 c = u_d[i].w < 0.5 ? mix(u_c0, u_c1, u_d[i].w * 2.0) : mix(u_c1, u_c2, u_d[i].w * 2.0 - 2.0 + 1.0);
    float core = exp(-pow(dist / wdt, 2.0)), glow = exp(-dist / (wdt * 6.0)) * 0.12;
    col += c * (core + glow) * o.w * haze * (0.5 + u_haze) * exp(-tb / 45.0);
    // Floor spot.
    if (tf < 1e8 && bd.y < -1e-3) {
      vec3 hit = o.xyz + bd * tEnd;
      col += c * exp(-pow(length(fp - hit) / (0.25 + 0.01 * tEnd), 2.0)) * o.w * 0.6 * exp(-tf / 40.0);
    }
  }
  // Haze glow from the strobe (granted by the flash guard).
  col += mix(u_c2, vec3(1.0), 0.5) * u_strobe * (0.25 + 0.15 * vnoise(ndc * 3.0 + u_time));
  // A faint floor sheen.
  if (tf < 1e8) col += u_bg * 0.05 * exp(-tf / 25.0);
  frag = vec4(col * (0.3 + 0.7 * u_fade), 1.0);
}`;

type Rig = 'fan' | 'sheet' | 'tunnel';

export function createLaserStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0x1a5);
  const drive = new Drive();
  const prog = makeProgram(gl, fullscreenVert, FRAG);
  const blit = makeProgram(gl, fullscreenVert, BLIT);
  let beamT: Target | null = null;
  let time = 0, fireT = 0, strobeT = 0, rigGain = 1, fire = 0, spread = 0.6, spreadT = 0.6, sweep = 0, scan = 0, haze = 0.3, strobe = 0, tunnel = 0, camA = 0;
  let rig: Rig = 'fan';
  const O = new Float32Array(BEAMS * 4), D = new Float32Array(BEAMS * 4);
  const set = (i: number, o: number[], d: number[], s: number, c: number): void => {
    const l = Math.hypot(d[0], d[1], d[2]);
    O.set([o[0], o[1], o[2], s], i * 4); D.set([d[0] / l, d[1] / l, d[2] / l, c], i * 4);
  };

  return {
    id: 'laser',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      // Kicks fire the beams with a short attack (no one-frame jump: the flicker gate's step rule).
      if (d.kicksNow) { fireT = Math.max(fireT, d.kick); spreadT = 0.35 + rng() * 0.6; }
      fire += (fireT - fire) * (1 - Math.exp(-dt / 0.05));
      fireT *= Math.exp(-dt / 0.12);
      spread += (spreadT - spread) * (1 - Math.exp(-dt / 0.08));
      sweep += dt * (0.25 + 0.8 * d.mids + 2.2 * d.build);
      scan += dt * (2 + 10 * d.build);
      haze += ((0.25 + 0.9 * d.bass) - haze) * (1 - Math.exp(-dt / 0.5));
      tunnel += ((ctx.eventState.section === 'drop' ? 1 : d.drop) - tunnel) * (1 - Math.exp(-dt / 0.3));
      // A rig change fades the beams out and back in (~0.25 s) instead of cutting.
      const rigWant = tunnel > 0.5 ? 'tunnel' : d.calm > 0.5 ? 'sheet' : 'fan';
      if (rigWant !== rig) { rigGain *= Math.exp(-dt / 0.05); if (rigGain < 0.04) rig = rigWant; }
      else rigGain += (1 - rigGain) * (1 - Math.exp(-dt / 0.08));
      // Strobes on the drop's kicks, only when the guard allows.
      if (tunnel > 0.5 && d.kicksNow && ctx.flash.request()) strobeT = 0.35;
      strobe += (strobeT - strobe) * (1 - Math.exp(-dt / 0.045));
      strobeT *= Math.exp(-dt / 0.06);
      camA += dt * 0.04;
      O.fill(0); D.fill(0);
      const base = (0.35 + 0.65 * d.level) * rigGain, k = 1 + 1.2 * fire;
      if (rig === 'tunnel') {
        // Beams on a ring round the camera, converging far ahead; the ring turns.
        for (let i = 0; i < BEAMS; i++) {
          const a = (i / BEAMS) * Math.PI * 2 + time * (0.6 + 1.5 * d.build);
          const r = 7;
          set(i, [Math.cos(a) * r, 3.5 + Math.sin(a) * r * 0.6, 2], [-Math.cos(a) * r * 0.1, -Math.sin(a) * r * 0.06, -1], base * k * tunnel * 0.3, (i % 3) / 2);
        }
      } else if (rig === 'sheet') {
        // A dense fan from the back wall read as a plane, sweeping slowly; hats flicker a scan across it.
        for (let i = 0; i < BEAMS; i++) {
          const u = i / (BEAMS - 1) - 0.5;
          const tilt = Math.sin(sweep * 0.5) * 0.25 - 0.12;
          const flick = 1 + 1.5 * d.hats * Math.max(0, Math.sin(scan + u * 20));
          set(i, [0, 5.5, -30], [u * 1.6, tilt, 1], base * 0.35 * flick * k, 0.5);
        }
      } else {
        // Three emitters, each a fan; the fans sweep with the mids and snap on kicks.
        const em = [[-9, 6, -28], [0, 7, -32], [9, 6, -28]];
        const per = Math.floor(BEAMS / 3);
        for (let e = 0; e < 3; e++) for (let j = 0; j < per; j++) {
          const u = j / (per - 1) - 0.5;
          const yaw = u * spread * 1.6 + Math.sin(sweep + e * 2.1) * 0.35;
          const pitch = -0.12 + Math.sin(sweep * 0.7 + e) * 0.12 + Math.sin(scan + u * 8) * 0.04 * d.build;
          set(e * per + j, em[e], [Math.sin(yaw), pitch, Math.cos(yaw)], base * k * 0.8, e / 2);
        }
      }
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive;
      const eye = [Math.sin(camA) * 2.5, 1.7, 8 + Math.cos(camA) * 1.5];
      const target = [0, 3.5 + 1.5 * tunnel, -20];
      const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
      const fl = Math.hypot(f[0], f[1], f[2]); const fwd = f.map((x) => x / fl);
      const right = [-fwd[2], 0, fwd[0]]; const rl = Math.hypot(right[0], right[2]); right[0] /= rl; right[2] /= rl;
      const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const bw = Math.max(64, Math.round(ctx.width * BEAM_SCALE)), bh = Math.max(64, Math.round(ctx.height * BEAM_SCALE));
      if (!beamT || beamT.w !== bw || beamT.h !== bh) { deleteTarget(gl, beamT); beamT = createTarget(gl, bw, bh, { internal: gl.RGBA16F }); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, beamT.fb);
      gl.viewport(0, 0, bw, bh);
      gl.disable(gl.BLEND);
      gl.useProgram(prog.prog);
      setUniforms(gl, prog, {
        u_minW: 1.2 * 2 * Math.tan(0.55) / bh,
        u_res: [bw, bh], u_eye: eye, u_fwd: fwd, u_right: right, u_up: up, u_fov: Math.tan(0.55), u_time: time, u_haze: haze,
        u_width: 0.035 * (1 - 0.4 * d.build), u_strobe: strobe, u_fade: d.fade, u_o: O, u_d: D,
        u_c0: rgb(p.primary, 2.0), u_c1: rgb(p.accent, 2.0), u_c2: rgb(p.highlight, 2.0), u_bg: rgb(p.bg),
      });
      drawQuad(gl, quadVAO);
      ctx.bindScene();
      gl.useProgram(blit.prog);
      setUniforms(gl, blit, { u_src: beamT.tex[0], u_res: [ctx.width, ctx.height] });
      drawQuad(gl, quadVAO);
      ctx.post.bloom = 0.9; ctx.post.bloomThreshold = 0.75;
    },
    dispose() { gl.deleteProgram(prog.prog); gl.deleteProgram(blit.prog); deleteTarget(gl, beamT); },
  };
}
