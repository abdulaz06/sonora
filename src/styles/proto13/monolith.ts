/**
 * Monolith (1.3 prototype): a flight down a brutalist canyon. Instanced concrete blocks (rasterised cubes) stack into
 * two walls and a broken ceiling that wrap round the camera as it flies; light falls through the ceiling gaps as soft
 * shafts (fake volumetrics: analytic beams in the haze, no marching).
 *   kicks       blocks punch out of the walls toward the camera, then ease back
 *   snares/hats light shafts flare (snares the broad ones, hats a flicker of thin ones)
 *   bass        the haze thickens and glows;  mids  the blocks breathe in and out slowly
 *   build       the flight speeds up and the canyon narrows;  drop: the walls part and the ceiling lifts into an atrium
 *   breakdown   slow drift, long shafts
 */
import { createRng } from '../../engine/math';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { drawQuad, makeProgram, setUniforms } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { viewProj } from './mesh';
import { Drive, rgb } from './drive';

// ── Tuning ──────────────────────────────────────────────────────
const ZCELLS = 64, CELL = 2.2, ROWS = 6, CEIL = 5;
const LEN = ZCELLS * CELL;
const SHAFTS = 6;

const BOX_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_n;
layout(location = 2) in vec4 a_inst;   // kind (0 wall L, 1 wall R, 2 ceiling), z cell, row, random
uniform mat4 u_vp;
uniform float u_camZ, u_width, u_open, u_punchT, u_breath, u_time;
uniform float u_punch;
out vec3 v_pos;
out vec3 v_n;
out vec3 v_local;
out float v_rand;
const float LEN = ${LEN.toFixed(1)}, CELL = ${CELL.toFixed(2)};
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float kind = a_inst.x, row = a_inst.z, rnd = a_inst.w;
  // Wrap along z round the camera.
  float z = u_camZ - mod(u_camZ - a_inst.y * CELL, LEN) + 4.0;
  vec3 size, centre;
  float depth = 0.6 + 2.6 * rnd + 0.4 * sin(u_time * 0.3 + rnd * 20.0) * u_breath;
  // Kicks punch some blocks out (each block its own share).
  depth += u_punch * step(0.72, fract(rnd * 7.3 + floor(u_punchT) * 0.37)) * 1.8;
  float w = u_width * (1.0 + 1.3 * u_open);
  if (kind < 1.5) {
    float side = kind < 0.5 ? -1.0 : 1.0;
    float hgt = 1.6 + 1.6 * h21(vec2(rnd, row));
    size = vec3(depth, hgt, CELL * (0.55 + 0.4 * h21(vec2(row, rnd * 3.0))));
    centre = vec3(side * (w + 3.0 - depth * 0.5), row * 2.6 + hgt * 0.5 - 1.0, z);
  } else if (kind > 2.5) {
    // Floor slabs, a little uneven.
    size = vec3(2.0 * w + 6.0, 0.6 + 0.3 * rnd, CELL * 0.99);
    centre = vec3(0.0, -1.3 - 0.15 * rnd, z);
  } else {
    // Ceiling slabs (some missing: the gaps the light falls through); lifted in the atrium.
    float x = (row - 2.0) * 2.4;
    float gap = step(0.68, h21(vec2(a_inst.y, row * 1.7)));
    size = vec3(2.3, 0.9 + depth * 0.4, CELL * 0.98) * (1.0 - gap);
    centre = vec3(x * (1.0 + u_open), 14.5 + u_open * 18.0, z);
  }
  vec3 p = centre + a_pos * size;
  v_pos = p;
  v_n = a_n;
  v_local = a_pos * size;
  v_rand = rnd;
  gl_Position = u_vp * vec4(p, 1.0);
}`;

const BOX_FRAG = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_n;
in vec3 v_local;
in float v_rand;
uniform vec3 u_eye, u_sunDir, u_sun, u_sky, u_fog, u_edge;
uniform float u_fade, u_haze;
out vec4 frag;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 n = normalize(v_n);
  // Board-marked concrete: a little grain and horizontal formwork lines.
  vec2 uv = abs(n.y) > 0.5 ? v_pos.xz : abs(n.x) > 0.5 ? v_pos.zy : v_pos.xy;
  float grain = 0.85 + 0.15 * vnoise(uv * 6.0) + 0.05 * vnoise(uv * 30.0);
  float board = 0.94 + 0.06 * step(0.92, fract(uv.y * 2.5));
  vec3 base = vec3(0.42, 0.41, 0.4) * grain * board * (0.85 + 0.3 * v_rand);
  float diff = max(dot(n, u_sunDir), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  // Height fakes ambient occlusion: deep in the canyon is darker.
  float ao = 0.35 + 0.65 * smoothstep(-1.0, 14.0, v_pos.y);
  vec3 col = base * (u_sun * diff * 0.9 + u_sky * sky * 0.5) * ao;
  // A crisp light edge on the block corners.
  vec3 q = abs(v_local) ;
  float d = length(v_pos - u_eye);
  float fog = 1.0 - exp(-d * (0.01 + 0.012 * u_haze));
  col = mix(col, u_fog, fog);
  frag = vec4(col * (0.3 + 0.7 * u_fade), 1.0);
}`;

const SHAFT_FRAG = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_col;
uniform float u_fov, u_time, u_haze;
uniform vec4 u_shaft[${SHAFTS}];   // x, z (world, at the ceiling), width, strength
uniform vec3 u_dir;
out vec4 frag;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 ndc = (gl_FragCoord.xy / u_res * 2.0 - 1.0) * vec2(u_res.x / u_res.y, 1.0);
  vec3 rd = normalize(u_fwd + (ndc.x * u_right + ndc.y * u_up) * u_fov);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${SHAFTS}; i++) {
    vec4 s = u_shaft[i];
    if (s.w <= 0.0) continue;
    vec3 o = vec3(s.x, 14.0, s.y);
    // Closest approach between the view ray and the shaft's axis (down along u_dir).
    vec3 w0 = u_eye - o;
    float b = dot(rd, u_dir), d = dot(rd, w0), e = dot(u_dir, w0);
    float den = max(1.0 - b * b, 1e-4);
    float tv = (b * e - d) / den, ts = (e - b * d) / den;
    if (tv <= 0.0 || ts <= 0.0) continue;
    float dist = length((u_eye + rd * tv) - (o + u_dir * ts));
    float wdt = s.z * (1.0 + ts * 0.05);
    float haze = 0.6 + 0.4 * vnoise(vec2(ts * 0.6 - u_time * 0.3, float(i) * 3.0));
    acc += u_col * exp(-pow(dist / wdt, 2.0)) * s.w * haze * smoothstep(0.0, 3.0, ts) * exp(-ts / 18.0) / (1.0 + tv * 0.02);
  }
  frag = vec4(acc * (0.6 + 0.6 * u_haze), 0.0);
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

export function createMonolithStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0x307);
  const drive = new Drive();
  const box = makeProgram(gl, BOX_VERT, BOX_FRAG);
  const shaft = makeProgram(gl, fullscreenVert, SHAFT_FRAG);
  const inst: number[] = [];
  for (let z = 0; z < ZCELLS; z++) {
    for (let r = 0; r < ROWS; r++) { inst.push(0, z, r, rng()); inst.push(1, z, r, rng()); }
    for (let r = 0; r < CEIL; r++) inst.push(2, z, r, rng());
    inst.push(3, z, 0, rng());
  }
  const nInst = inst.length / 4;
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const ib = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);

  let time = 0, camZ = 0, speed = 3, punch = 0, punchT = 0, open = 0, width = 3.2, haze = 0.3;
  const shafts: { x: number; z: number; w: number; s: number; v: number }[] = [];

  return {
    id: 'monolith',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      speed += ((2.2 + 9 * d.build + 4 * d.drop + 2.5 * d.level - 1.5 * d.calm) - speed) * (1 - Math.exp(-dt / 1.2));
      camZ -= speed * dt * (0.3 + 0.7 * d.fade);
      if (d.kicksNow) { punch = Math.max(punch, d.kick); punchT += 1; }
      punch *= Math.exp(-dt / 0.22);
      open += ((ctx.eventState.section === 'drop' ? 1 : 0.6 * d.drop) - open) * (1 - Math.exp(-dt / 0.9));
      width += ((3.2 - 1.0 * d.build) - width) * (1 - Math.exp(-dt / 1.5));
      haze += ((0.25 + 0.8 * d.bass) - haze) * (1 - Math.exp(-dt / 0.4));
      // Shafts: broad on snares, thin flickers on hats, long and slow when calm.
      const add = (w: number, s: number, v: number): void => {
        if (shafts.length >= SHAFTS) shafts.shift();
        shafts.push({ x: (rng() - 0.5) * 6, z: camZ - 6 - rng() * 22, w, s, v });
      };
      for (let k = 0; k < d.snaresNow; k++) add(0.9 + rng() * 0.6, 0.6 + 0.6 * d.snare, 0.5);
      for (let k = 0; k < d.hatsNow; k++) if (rng() < 0.5) add(0.2 + rng() * 0.15, 0.5 * d.hats + 0.2, 0.12);
      if (d.calm > 0.5 && rng() < dt * 0.5) add(1.4, 0.5, 4);
      for (const s of shafts) s.s *= Math.exp(-dt / s.v);
      while (shafts.length && shafts[0].s < 0.02) shafts.shift();
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive;
      const eye: [number, number, number] = [Math.sin(time * 0.17) * 0.6, 3.2 + Math.sin(time * 0.11) * 0.5 + open * 2, camZ];
      const target: [number, number, number] = [Math.sin(time * 0.13) * 0.8, 3.6 + open * 4, camZ - 10];
      const fog: [number, number, number] = [p.bg[0] * 0.8 + p.highlight[0] * 0.18 * (0.6 + haze), p.bg[1] * 0.8 + p.highlight[1] * 0.18 * (0.6 + haze), p.bg[2] * 0.8 + p.highlight[2] * 0.18 * (0.6 + haze)];
      ctx.bindScene();
      gl.clearColor(fog[0], fog[1], fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(box.prog);
      setUniforms(gl, box, {
        u_vp: viewProj(eye, target, 0.9, ctx.width / ctx.height, 0.1, 300), u_camZ: camZ, u_width: width, u_open: open, u_punch: punch, u_punchT: punchT,
        u_breath: d.mids, u_time: time, u_eye: eye, u_sunDir: [0.3, 0.85, -0.4], u_sun: rgb(p.highlight, 1.8), u_sky: rgb(p.secondary, 0.45), u_fog: fog, u_fade: d.fade, u_haze: haze,
      });
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, nInst);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      // Shafts (additive over the scene).
      const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
      const fl = Math.hypot(f[0], f[1], f[2]); const fwd = f.map((x) => x / fl);
      const right = [-fwd[2], 0, fwd[0]]; const rl = Math.hypot(right[0], right[2]); right[0] /= rl; right[2] /= rl;
      const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
      const sh = new Float32Array(SHAFTS * 4);
      shafts.forEach((s, i) => sh.set([s.x, s.z, s.w, s.s], i * 4));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(shaft.prog);
      const dl = Math.hypot(0.25, 1, 0.3);
      setUniforms(gl, shaft, { u_res: [ctx.width, ctx.height], u_eye: eye, u_fwd: fwd, u_right: right, u_up: up, u_fov: Math.tan(0.45), u_col: rgb(p.highlight, 0.9), u_time: time, u_haze: haze, u_shaft: sh, u_dir: [-0.25 / dl, -1 / dl, 0.3 / dl] });
      drawQuad(gl, quadVAO);
      gl.disable(gl.BLEND);
      ctx.post.bloom = 0.5; ctx.post.bloomThreshold = 0.85;
    },
    dispose() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); gl.deleteProgram(box.prog); gl.deleteProgram(shaft.prog); },
  };
}
