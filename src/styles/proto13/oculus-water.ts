/**
 * Oculus (1.3): the pool as water. A small height field the shape of the room's pool (walls, steps and blocks standing in
 * it included): whatever strikes it (a kick, a drip, rain) runs out as a real wave, crosses the others and comes back off
 * the concrete. Stepped at 120 Hz whatever the frame rate, so it is the same at any.
 *
 * What the room's shaders read is one map a frame: the surface's slope (x, z), its curvature (what gathers light into
 * lines on the walls) and its height, with the slow swells and the bass's standing pattern added in.
 */
import { createTarget, deleteTarget, makeProgram, setUniforms, type Target } from '../shared/gl';
import type { Room } from './oculus-rooms';

const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;
const HITS = 8, STEP = 1 / 120;
/** How fast waves run (m/s) and how long they last (s). */
const SPEED = 4.4, LAST = 1.9;

/** r height, g speed, b 1 = water. */
const SIM_F = `#version 300 es
precision highp float; precision highp int; uniform sampler2D u_s; uniform vec4 u_box, u_hit[${HITS}]; uniform float u_amp[${HITS}], u_cell, u_damp, u_rain; uniform int u_n, u_step; out vec4 frag;
uint h1(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float r1(inout uint s) { s = h1(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(u_s, 0) - 1; vec4 s = texelFetch(u_s, p, 0);
  if (s.b < 0.5) { frag = vec4(0.0); return; }
  // A wall gives back what comes at it: it stands as high as the water beside it.
  float L = 0.0, V = 0.0;
  for (int i = 0; i < 9; i++) { ivec2 o = ivec2(i % 3, i / 3) - 1; if (i == 4) continue; vec4 q = texelFetch(u_s, clamp(p + o, ivec2(0), m), 0); if (q.b < 0.5) continue; float w = o.x == 0 || o.y == 0 ? 4.0 : 1.0; L += w * (q.r - s.r); V += w * (q.g - s.g); }
  float v = s.g + ${STEP.toFixed(8)} * (${(SPEED * SPEED).toFixed(3)} * L / (6.0 * u_cell * u_cell) - 0.9 * s.r) + 0.006 * V;
  vec2 at = u_box.xy + (vec2(p) + 0.5) * u_cell;
  for (int i = 0; i < ${HITS}; i++) { if (i >= u_n) break; vec2 d = (at - u_hit[i].xy) * u_hit[i].zw; v += u_amp[i] * exp(-dot(d, d)); }
  if (u_rain > 0.0) {
    // Rain: here and there a drop, a new place every step.
    ivec2 c = ivec2(floor(at / 0.62)); uint k = h1(uint(c.x + 4096) * 73856093u ^ uint(c.y + 4096) * 19349663u ^ uint(u_step) * 83492791u);
    if (r1(k) < u_rain) { vec2 q = (vec2(c) + 0.3 + 0.4 * vec2(r1(k), r1(k))) * 0.62 - at; v -= (0.25 + 0.5 * r1(k)) * exp(-dot(q, q) / (0.9 * u_cell * u_cell + 0.006)); }
  }
  v *= u_damp; frag = vec4(clamp(s.r + v * ${STEP.toFixed(8)}, -0.4, 0.4), clamp(v, -4.0, 4.0), 1.0, 0.0);
}`;
/** Slope, curvature, height. */
const OUT_F = `#version 300 es
precision highp float; precision highp int; uniform sampler2D u_s; uniform vec4 u_box, u_wave[4]; uniform float u_cell, u_shake, u_beat; uniform int u_zero; out vec4 frag;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(u_s, 0) - 1; vec4 s = texelFetch(u_s, p, 0); if (s.b < 0.5) { frag = vec4(0.0); return; }
  vec4 a = texelFetch(u_s, ivec2(max(p.x - 1, 0), p.y), 0), b = texelFetch(u_s, ivec2(min(p.x + 1, m.x), p.y), 0), c = texelFetch(u_s, ivec2(p.x, max(p.y - 1, 0)), 0), d = texelFetch(u_s, ivec2(p.x, min(p.y + 1, m.y)), 0);
  if (a.b < 0.5) a = s; if (b.b < 0.5) b = s; if (c.b < 0.5) c = s; if (d.b < 0.5) d = s;
  vec2 g = vec2(b.r - a.r, d.r - c.r) / (2.0 * u_cell), at = u_box.xy + (vec2(p) + 0.5) * u_cell; float k = (a.r + b.r + c.r + d.r - 4.0 * s.r) / (u_cell * u_cell);
  for (int i = u_zero; i < 4; i++) { vec4 w = u_wave[i]; g += w.xy * cos(dot(w.xy, at) + w.z) * w.w; }
  if (u_shake > 0.0) {
    // The bass, as it stands on a tray of water: five waves each way at once, a pattern that stays in place and beats.
    for (int i = u_zero; i < 5; i++) { float t = float(i) * 0.62832 + 0.2; vec2 e = vec2(cos(t), sin(t)); float x = dot(e, at) * 5.4 + float(i) * 1.3; g += e * cos(x) * u_shake * u_beat; k -= sin(x) * 5.4 * u_shake * u_beat; }
  }
  frag = vec4(g, k, s.r);
}`;

export interface Water {
  /** The map (slope x and z, curvature, height), and the pool's box on it: x0, z0, 1 / width, 1 / depth. */
  readonly tex: WebGLTexture; readonly box: number[];
  /** Something strikes the water at (x, z), over a patch rx by rz metres, for `dur` seconds. */
  hit(x: number, z: number, rx: number, rz: number, amp: number, dur?: number): void;
  still(): void;
  step(dt: number, rain: number): void;
  /** Draw this frame's map: the swells (kx, kz, phase, amplitude each), the bass's pattern and where it is in its beat. */
  map(waves: Float32Array, shake: number, beat: number): void;
  dispose(): void;
}
export interface WaterMaker { flat: { tex: WebGLTexture; box: number[] }; room(r: Room, cell: number): Water; dispose(): void }

export function createWater(gl: WebGL2RenderingContext, tri: () => void): WaterMaker {
  const sim = makeProgram(gl, FULL, SIM_F), out = makeProgram(gl, FULL, OUT_F);
  const flatT = createTarget(gl, 1, 1);
  const state = (): void => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); };
  function room(r: Room, cell: number): Water {
    const [x0, z0, x1, z1] = 'r' in r.pool ? [-r.pool.r, -r.pool.r, r.pool.r, r.pool.r] : r.pool.box;
    const w = Math.max(4, Math.ceil((x1 - x0) / cell)), h = Math.max(4, Math.ceil((z1 - z0) / cell)), box = [x0, z0, x0 + w * cell, z0 + h * cell];
    // Where there is water: inside the pool, and not where a block stands in it.
    const m = new Float32Array(w * h * 4), solid = r.blocks.filter((b) => !b[6] && b[1] < 0 && b[4] > 0.02);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      m[(j * w + i) * 4 + 2] = ('r' in r.pool ? Math.hypot(x, z) < r.pool.r : true) && !solid.some((b) => x > b[0] && x < b[3] && z > b[2] && z < b[5]) ? 1 : 0;
    }
    const o = { filter: gl.NEAREST }; let a: Target = createTarget(gl, w, h, o), b: Target = createTarget(gl, w, h, o); const map = createTarget(gl, w, h);
    const still = (): void => { gl.bindTexture(gl.TEXTURE_2D, a.tex[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, m); };
    still(); gl.bindTexture(gl.TEXTURE_2D, map.tex[0]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
    let hits: { x: number; z: number; rx: number; rz: number; amp: number; dur: number; t: number }[] = [], rest = 0, n = 0;
    const damp = Math.exp(-STEP / LAST);
    return {
      tex: map.tex[0], box: [x0, z0, 1 / (w * cell), 1 / (h * cell)],
      hit(x, z, rx, rz, amp, dur = 0.07) { hits.push({ x, z, rx, rz, amp, dur, t: 0 }); if (hits.length > HITS) hits.shift(); },
      still() { hits = []; still(); },
      step(dt, rain) {
        rest = Math.min(rest + dt, 0.1); if (rest < STEP) return;
        state(); gl.useProgram(sim.prog);
        while (rest >= STEP) {
          rest -= STEP; n++;
          const at = new Float32Array(HITS * 4), amp = new Float32Array(HITS); let k = 0;
          for (const q of hits) { if (q.t >= q.dur) continue; at.set([q.x, q.z, 1 / q.rx, 1 / q.rz], k * 4); amp[k++] = q.amp * Math.sin((Math.PI * (q.t + STEP / 2)) / q.dur) * (STEP / q.dur); q.t += STEP; }
          hits = hits.filter((q) => q.t < q.dur);
          gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, w, h);
          setUniforms(gl, sim, { u_s: a.tex[0], u_box: box, u_hit: at, u_amp: amp, u_n: k, u_cell: cell, u_damp: damp, u_rain: rain * STEP, u_step: n }); tri();
          [a, b] = [b, a];
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      map(waves, shake, beat) {
        state(); gl.useProgram(out.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, map.fb); gl.viewport(0, 0, w, h);
        setUniforms(gl, out, { u_s: a.tex[0], u_box: box, u_cell: cell, u_wave: waves, u_shake: shake, u_beat: beat, u_zero: 0 }); tri();
        gl.bindTexture(gl.TEXTURE_2D, map.tex[0]); gl.generateMipmap(gl.TEXTURE_2D);
      },
      dispose() { for (const t of [a, b, map]) deleteTarget(gl, t); },
    };
  }
  return { flat: { tex: flatT.tex[0], box: [0, 0, 1, 1] }, room, dispose() { gl.deleteProgram(sim.prog); gl.deleteProgram(out.prog); deleteTarget(gl, flatT); } };
}
