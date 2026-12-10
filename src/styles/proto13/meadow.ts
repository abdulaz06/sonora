/**
 * Meadow (1.3 prototype): a field of grass and flowers at sunset. Instanced blades (a 7-vertex strip each, bent in the
 * vertex shader), two levels of detail: a dense near tile and a sparse far tile of wider blades, both wrapping round
 * the camera as it drifts forward. Flowers are a share of the blades with a head; pollen and fireflies are points.
 * The sky and the light come from the palette (horizon glow, low sun, blades lit through from behind).
 *   mids        the wind: gusts sweep across the field (travelling noise), stronger with the mids
 *   bass        shockwave rings run out through the grass, flattening it outward as they pass
 *   kicks       flower heads pulse open and brighten
 *   hats        pollen glints; in calm parts fireflies blink
 *   build       the wind rises and the sun sinks;  drop: a big ring and a burst of pollen;  breakdown: still air, fireflies
 */
import { createRng } from '../../engine/math';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { drawQuad, makeProgram, setUniforms } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { viewProj } from './mesh';
import { Drive, rgb } from './drive';

// ── Tuning ──────────────────────────────────────────────────────
const NEAR = { size: 14, count: 48000 }, FAR = { size: 60, count: 22000 };
const RINGS = 4;
const MOTES = 1200;

const BLADE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_seed;   // x, z in [0,1), phase, kind (flower if > 0.94)
uniform mat4 u_vp;
uniform vec3 u_cam;
uniform float u_tile, u_width, u_hmul, u_time, u_wind, u_bloom, u_far;
uniform vec2 u_windDir;
uniform vec4 u_ring[${RINGS}];
out vec3 v_col;
out float v_h, v_flower, v_back;
out vec3 v_pos;
uniform vec3 u_base, u_tip, u_flower, u_sun;
uniform vec3 u_sunDir;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  int vid = gl_VertexID;
  float seg = float(vid / 2) / 3.0;
  float side = (vid % 2 == 0 ? -1.0 : 1.0) * (vid == 6 ? 0.0 : 1.0);
  if (vid == 6) seg = 1.0;
  // Wrap the tile round the camera.
  vec2 base = u_cam.xz + (fract(a_seed.xy - u_cam.xz / u_tile) - 0.5) * u_tile;
  float d = length(base - u_cam.xz);
  float flower = step(0.94, a_seed.w) * (1.0 - u_far);
  float h = (0.22 + 0.25 * h21(a_seed.xy * 9.0)) * u_hmul * (1.0 + flower * 0.4);
  float ang = a_seed.z * 6.28318;
  vec2 facing = vec2(cos(ang), sin(ang));
  // Wind: a steady lean plus gusts travelling across the field.
  float gust = vnoise((base - u_windDir * u_time * 2.5) * 0.18) * vnoise((base - u_windDir * u_time * 4.0) * 0.5 + 3.0);
  vec2 bend = u_windDir * (0.15 + u_wind * gust * 1.6) + facing * 0.08 * sin(u_time * 1.7 + a_seed.z * 20.0) * (0.3 + u_wind);
  // Shock rings: outward, as the ring passes.
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = u_ring[i];
    if (r.w <= 0.0) continue;
    vec2 o = base - r.xy;
    float dist = length(o);
    float band = exp(-pow((dist - r.z) / 0.9, 2.0));
    bend += o / max(dist, 0.01) * band * r.w * 1.4;
  }
  float s = seg;
  vec3 p = vec3(base.x, 0.0, base.y);
  vec2 off = bend * s * s * h;
  p.xz += off;
  p.y += h * s * (1.0 - 0.35 * min(length(bend), 1.2) * s);
  vec2 perp = vec2(-facing.y, facing.x);
  float w = u_width * (1.0 - s * 0.85) * (1.0 + flower * 0.5);
  p.xz += perp * side * w;
  if (flower > 0.0 && vid >= 4) {
    // A flower head: the tip widens into a petal fan, opening with the kick.
    float open = 0.8 + 0.6 * u_bloom;
    p.xz += perp * side * 0.07 * open;
    p.y += (vid == 6 ? 0.06 * open : 0.0);
  }
  v_h = s;
  v_flower = flower;
  v_back = max(dot(normalize(vec3(p.x - u_cam.x, 0.0, p.z - u_cam.z)), -u_sunDir), 0.0);
  v_col = mix(u_base, u_tip, s) * (0.8 + 0.4 * h21(a_seed.xy * 3.0));
  v_pos = p;
  gl_Position = u_vp * vec4(p, 1.0);
}`;

const BLADE_FRAG = `#version 300 es
precision highp float;
in vec3 v_col;
in float v_h, v_flower, v_back;
in vec3 v_pos;
uniform vec3 u_flower, u_sun, u_cam, u_fog;
uniform float u_bloom, u_fade;
out vec4 frag;
void main() {
  vec3 col = v_col * (0.35 + 0.65 * v_h);
  // Lit through from behind by the low sun.
  col += u_sun * pow(v_back, 3.0) * v_h * 0.9;
  col = mix(col, u_flower * (1.0 + 0.8 * u_bloom), v_flower * smoothstep(0.82, 0.97, v_h));
  float d = length(v_pos.xz - u_cam.xz);
  col = mix(col, u_fog, 1.0 - exp(-d * 0.045));
  frag = vec4(col * (0.35 + 0.65 * u_fade), 1.0);
}`;

const SKY_FRAG = `#version 300 es
precision highp float;
uniform vec2 u_res;
uniform vec3 u_top, u_horizon, u_sun;
uniform float u_sunY, u_aspect, u_fade, u_horizonY;
uniform vec3 u_ground;
out vec4 frag;
void main() {
  vec2 p = gl_FragCoord.xy / u_res;
  float y = (p.y - u_horizonY) / (1.0 - u_horizonY);
  vec3 c = mix(u_horizon, u_top, smoothstep(0.0, 0.8, y));
  vec2 sp = vec2(0.5, u_sunY);
  float d = length((p - sp) * vec2(u_aspect, 1.0));
  c += u_sun * (smoothstep(0.045, 0.035, d) * 2.0 + exp(-d * 6.0) * 0.6);
  // Below the horizon: the ground between the blades (fog toward the horizon).
  if (p.y < u_horizonY) c = mix(u_ground, u_horizon * 0.6, exp(-(u_horizonY - p.y) * 9.0));
  frag = vec4(c * (0.4 + 0.6 * u_fade), 1.0);
}`;

const MOTE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_seed;
uniform mat4 u_vp;
uniform vec3 u_cam;
uniform float u_time, u_burst, u_px;
out float v_a;
out float v_kind;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 base = u_cam.xz + (fract(a_seed.xy - u_cam.xz / 16.0) - 0.5) * 16.0;
  float y = 0.2 + 1.2 * a_seed.z + 0.15 * sin(u_time * 0.8 + a_seed.w * 30.0) + u_burst * a_seed.z * 1.5;
  vec3 p = vec3(base.x + 0.3 * sin(u_time * 0.5 + a_seed.w * 10.0), y, base.y + 0.3 * cos(u_time * 0.4 + a_seed.z * 10.0));
  gl_Position = u_vp * vec4(p, 1.0);
  gl_PointSize = u_px * (1.0 + a_seed.w) / max(gl_Position.w, 0.5);
  v_kind = a_seed.w;
  v_a = 1.0;
}`;

const MOTE_FRAG = `#version 300 es
precision highp float;
in float v_a;
in float v_kind;
uniform vec3 u_pollen, u_fly;
uniform float u_glint, u_flies, u_time;
out vec4 frag;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-dot(c, c) * 3.0);
  bool fly = v_kind > 0.7;
  float blink = fly ? u_flies * max(0.0, sin(u_time * (1.5 + v_kind * 3.0) + v_kind * 50.0)) : 0.25 + u_glint * step(0.6, fract(v_kind * 13.0 + u_time));
  vec3 col = fly ? u_fly * 2.0 : u_pollen;
  frag = vec4(col * a * blink, 0.0);
}`;

export function createMeadowStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0x3ead);
  let quality = deps.quality;
  const drive = new Drive();
  const blade = makeProgram(gl, BLADE_VERT, BLADE_FRAG);
  const sky = makeProgram(gl, fullscreenVert, SKY_FRAG);
  const mote = makeProgram(gl, MOTE_VERT, MOTE_FRAG);
  function instances(n: number): { vao: WebGLVertexArrayObject; buf: WebGLBuffer; n: number } {
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) a[i] = rng();
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
    return { vao, buf, n };
  }
  const near = instances(NEAR.count), far = instances(FAR.count);
  // Motes: one point per instance (not instanced: divisor 0).
  const moteVao = gl.createVertexArray()!;
  gl.bindVertexArray(moteVao);
  const moteBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, moteBuf);
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: MOTES * 4 }, () => rng()), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  let time = 0, camZ = 0, wind = 0.3, bloom = 0, glint = 0, flies = 0, burst = 0, sunY = 0.42;
  const camX = rng() * 50;
  const rings: { x: number; z: number; r: number; s: number }[] = [];
  const windDir: [number, number] = [0.8, 0.6];

  return {
    id: 'meadow',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      camZ -= dt * (0.35 + 0.4 * d.build + 0.3 * d.drop);
      wind += ((0.25 + 0.9 * d.mids + 0.6 * d.build + 0.4 * d.drop) * (1 - 0.75 * d.calm) - wind) * (1 - Math.exp(-dt / 0.8));
      if (d.kicksNow) bloom = Math.max(bloom, d.kick);
      bloom *= Math.exp(-dt / 0.2);
      if (d.hatsNow) glint = Math.max(glint, d.hats);
      glint *= Math.exp(-dt / 0.1);
      flies += (d.calm - flies) * (1 - Math.exp(-dt / 2));
      sunY += ((0.42 - 0.12 * d.build + 0.05 * d.drop - 0.05 * d.calm) - sunY) * (1 - Math.exp(-dt / 3));
      // Bass: rings ahead of the camera.
      const strong = d.kicksNow > 0 && d.bass > 0.55 && d.kick > 0.7;
      if (strong || d.dropNow) {
        if (rings.length >= RINGS) rings.shift();
        rings.push({ x: camX + (rng() - 0.5) * 6, z: camZ - 5 - rng() * 6, r: 0, s: d.dropNow ? 1.4 : 0.7 });
        if (d.dropNow) burst = 1;
      }
      for (const r of rings) { r.r += dt * (5 + 3 * r.s); r.s *= Math.exp(-dt / 1.6); }
      while (rings.length && rings[0].s < 0.03) rings.shift();
      burst *= Math.exp(-dt / 2.5);
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive;
      ctx.bindScene();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(sky.prog);
      const horizon = rgb(p.highlight, 1.0), top = rgb(p.bg, 1.2);
      const eye: [number, number, number] = [camX, 1.5 + 0.1 * Math.sin(time * 0.2), camZ];
      const vp = viewProj(eye, [camX + 0.3 * Math.sin(time * 0.05), 0.35, camZ - 7], 0.8, ctx.width / ctx.height);
      // Horizon on screen: a far point straight ahead at eye height.
      const fx = eye[0], fy = eye[1], fz = eye[2] - 1000;
      const cy = vp[1] * fx + vp[5] * fy + vp[9] * fz + vp[13], cw = vp[3] * fx + vp[7] * fy + vp[11] * fz + vp[15];
      const horizonY = Math.min(0.95, Math.max(0.05, (cy / cw) * 0.5 + 0.5));
      setUniforms(gl, sky, { u_res: [ctx.width, ctx.height], u_top: top, u_horizon: horizon, u_sun: rgb(p.highlight, 1.5), u_sunY: horizonY + sunY * 0.3, u_aspect: ctx.width / ctx.height, u_fade: d.fade, u_horizonY: horizonY, u_ground: rgb(p.shade, 0.25) });
      drawQuad(gl, quadVAO);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      const ring = new Float32Array(RINGS * 4);
      rings.forEach((r, i) => ring.set([r.x, r.z, r.r, r.s], i * 4));
      const fog = [horizon[0] * 0.55 + top[0] * 0.2, horizon[1] * 0.55 + top[1] * 0.2, horizon[2] * 0.55 + top[2] * 0.2];
      const common = {
        u_vp: vp, u_cam: eye, u_time: time, u_wind: wind, u_bloom: bloom, u_windDir: windDir, u_ring: ring,
        u_base: rgb(p.shade, 0.6), u_tip: rgb(p.secondary, 0.9), u_flower: rgb(p.accent, 1.2), u_sun: rgb(p.highlight, 1.1),
        u_sunDir: [0, -0.15, 1], u_fog: fog, u_fade: d.fade,
      };
      gl.useProgram(blade.prog);
      const count = (n: number): number => Math.max(1, Math.round(n * (quality.level === 'low' ? 0.5 : quality.level === 'medium' ? 0.8 : 1)));
      setUniforms(gl, blade, { ...common, u_tile: NEAR.size, u_width: 0.008, u_hmul: 1, u_far: 0 });
      gl.bindVertexArray(near.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, count(near.n));
      setUniforms(gl, blade, { ...common, u_tile: FAR.size, u_width: 0.035, u_hmul: 1.0, u_far: 1 });
      gl.bindVertexArray(far.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, count(far.n));
      gl.bindVertexArray(null);
      // Pollen and fireflies (additive).
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.useProgram(mote.prog);
      setUniforms(gl, mote, { u_vp: vp, u_cam: eye, u_time: time, u_burst: burst, u_px: 6 * ctx.height / 540, u_pollen: rgb(p.highlight, 0.6), u_fly: rgb(p.accent, 1.0), u_glint: glint, u_flies: flies });
      gl.bindVertexArray(moteVao);
      gl.drawArrays(gl.POINTS, 0, MOTES);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      ctx.post.bloom = 0.5; ctx.post.bloomThreshold = 0.85;
    },
    setQuality(q) { quality = q; },
    dispose() {
      for (const x of [near, far]) { gl.deleteVertexArray(x.vao); gl.deleteBuffer(x.buf); }
      gl.deleteVertexArray(moteVao); gl.deleteBuffer(moteBuf);
      for (const x of [blade, sky, mote]) gl.deleteProgram(x.prog);
    },
  };
}
