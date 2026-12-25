/**
 * Oculus (1.3): the pool as water (D139). Two height fields, both stepped at 60 Hz whatever the frame rate and drawn in between:
 *
 *   the pool     the shape of the room's own (walls, steps and towers standing in it included). A thump doesn't drop a ring in the
 *                middle: the room is shoved, and the waves start where they would, along the walls and round whatever stands
 *                in the water, cross each other and come back off the concrete
 *   the skin     a small patch of fine ripples, laid over the pool again and again, never twice the same way round: the shiver
 *                that runs over still water, and the small rings of rain
 *
 * Both run as deep water does: long waves faster than short ones, so whatever strikes it spreads into a train of ripples and never
 * into one hard ring. (How fast a wave runs depends on all the water round a point, not on its neighbours alone. That is a
 * convolution; here it is two passes, a row and a column of 17 cells each, two kernels at once, fitted to within a tenth of
 * the real thing from waves of three cells to waves of forty.)
 *
 * What the room's shaders read: a map of the pool (slope along x and z, curvature, height), and one of the skin (slopes of the
 * shiver, slopes of the rain; and, a second one, their squares, so what is too small to draw still blurs what is mirrored).
 */
import { createTarget, deleteTarget, makeProgram, setUniforms, type Target } from '../shared/gl';
import type { Room } from './oculus-rooms';

const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;
const HITS = 8, SHOVES = 4, STEP = 1 / 60, G = 9.81;
/** Half the kernels: a cell's own weight, then those of its neighbours. First one counts against, second one for. */
const KERNELS: Record<number, [number[], number[]]> = {
  8: [[-0.0440586, -0.3116763, -0.1007388, 0.0197100, -0.0391615, -0.0027356, -0.0278345, 0.0360526, -0.0923162], [-1.4096090, 0.1843100, 0.0057398, 0.0253032, -0.0303480, 0.0201895, -0.0223593, 0.0056999, -0.0298497]],
  6: [[0.0483265, 0.3043715, 0.1030724, -0.0398779, 0.0764205, -0.0609712, 0.1258085], [1.4159969, -0.1944458, 0.0048981, -0.0410649, 0.0441466, -0.0231697, 0.0412240]],
};
const f = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));
const HEAD = (P: number): string => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const int P = ${P}; const vec2 W[${P + 1}] = vec2[](${KERNELS[P][0].map((a, i) => `vec2(${f(a)}, ${f(KERNELS[P][1][i])})`).join(', ')});
uint h1(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float r1(inout uint s) { s = h1(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
float at2(ivec2 c, uint s) { return float(h1(uint(c.x + 4096) * 73856093u ^ uint(c.y + 4096) * 19349663u ^ s * 83492791u) >> 8) / 16777216.0; }
float lump(vec2 q, uint s) { ivec2 i = ivec2(floor(q)); vec2 t = fract(q); t *= t * (3.0 - 2.0 * t); return mix(mix(at2(i, s), at2(i + ivec2(1, 0), s), t.x), mix(at2(i + ivec2(0, 1), s), at2(i + ivec2(1), s), t.x), t.y); }
`;
/** A row of cells through both kernels. The skin has two waters in it (xy: the shiver; zw: the rain) and repeats. */
const ROW_F = (P: number, skin: boolean): string => `${HEAD(P)}uniform sampler2D u_s; out vec4 frag;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), z = textureSize(u_s, 0); vec4 o = vec4(0.0);
  for (int i = -P; i <= P; i++) { vec4 s = texelFetch(u_s, ${skin ? 'ivec2((p.x + i + z.x) % z.x, p.y)' : 'ivec2(clamp(p.x + i, 0, z.x - 1), p.y)'}, 0); o += vec4(W[abs(i)] * s.r, W[abs(i)] * s.b); }
  frag = o;
}`;
/** The column, and a step on. State: height, speed, and whether there is water; where there is none the water beside the wall is mirrored, so waves come back off it standing twice as high, as they do. */
const POOL_F = (P: number): string => `${HEAD(P)}uniform sampler2D u_s, u_row, u_lie; uniform vec4 u_box, u_hit[${HITS}], u_shove[${SHOVES}]; uniform float u_amp[${HITS}], u_cell, u_damp, u_thick, u_rain; uniform int u_n, u_m, u_step; out vec4 frag;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(u_s, 0) - 1; vec4 k = texelFetch(u_lie, p, 0);
  if (k.r < 0.5) { frag = k.g < 0.0 ? vec4(0.0) : vec4(texelFetch(u_s, ivec2(k.gb + 0.5), 0).rg, 0.0, 0.0); return; }
  vec4 s = texelFetch(u_s, p, 0); vec2 c = vec2(0.0); for (int i = -P; i <= P; i++) c += W[abs(i)] * texelFetch(u_row, ivec2(p.x, clamp(p.y + i, 0, m.y)), 0).rg;
  float lap = texelFetch(u_s, ivec2(max(p.x - 1, 0), p.y), 0).g + texelFetch(u_s, ivec2(min(p.x + 1, m.x), p.y), 0).g + texelFetch(u_s, ivec2(p.x, max(p.y - 1, 0)), 0).g + texelFetch(u_s, ivec2(p.x, min(p.y + 1, m.y)), 0).g - 4.0 * s.g;
  float v = s.g - ${(G * STEP).toFixed(8)} / u_cell * (c.g - c.r) + u_thick * lap; vec2 at = u_box.xy + (vec2(p) + 0.5) * u_cell;
  for (int i = 0; i < ${HITS}; i++) { if (i >= u_n) break; vec2 d = (at - u_hit[i].xy) * u_hit[i].zw; v += u_amp[i] * exp(-dot(d, d)); }
  // Shoved: every wall pushes at the water it holds, here more and there less.
  for (int i = 0; i < ${SHOVES}; i++) { if (i >= u_m) break; vec4 q = u_shove[i]; uint e = uint(q.w); v += q.z * dot(k.gb, q.xy) * (0.15 + 1.7 * lump(at * 0.55, e)) + q.z * k.a * (lump(at * 1.3, e + 7u) - 0.5); }
  if (u_rain > 0.0) { ivec2 q = ivec2(floor(at / 0.9)); uint e = h1(uint(q.x + 4096) * 73856093u ^ uint(q.y + 4096) * 19349663u ^ uint(u_step) * 83492791u); if (r1(e) < u_rain) { vec2 d = (vec2(q) + 0.25 + 0.5 * vec2(r1(e), r1(e))) * 0.9 - at; v -= (0.2 + 0.4 * r1(e)) * exp(-dot(d, d) / (1.6 * u_cell * u_cell)); } }
  v *= u_damp; frag = vec4(clamp(s.r + v * ${STEP.toFixed(8)}, -0.6, 0.6), clamp(v, -5.0, 5.0), 1.0, 0.0);
}`;
/** The pool's map, somewhere between the last two steps: slope, curvature, height. */
const MAP_F = `#version 300 es
precision highp float; precision highp int; uniform sampler2D u_s, u_was; uniform vec4 u_box, u_wave[4]; uniform float u_cell, u_k; uniform int u_zero; out vec4 frag;
float at(ivec2 p) { p = clamp(p, ivec2(0), textureSize(u_s, 0) - 1); return mix(texelFetch(u_was, p, 0).r, texelFetch(u_s, p, 0).r, u_k); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); float a = at(p - ivec2(1, 0)), b = at(p + ivec2(1, 0)), c = at(p - ivec2(0, 1)), d = at(p + ivec2(0, 1)), s = at(p);
  vec2 g = vec2(b - a, d - c) / (2.0 * u_cell), x = u_box.xy + (vec2(p) + 0.5) * u_cell; float k = (a + b + c + d - 4.0 * s) / (u_cell * u_cell);
  for (int i = u_zero; i < 4; i++) { vec4 w = u_wave[i]; g += w.xy * cos(dot(w.xy, x) + w.z) * w.w; }
  frag = vec4(g, k, s);
}`;
const SKIN_F = (P: number): string => `${HEAD(P)}uniform sampler2D u_s, u_row; uniform float u_cell, u_shiver, u_rain; uniform vec2 u_damp; uniform int u_step; out vec4 frag;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), z = textureSize(u_s, 0); vec4 s = texelFetch(u_s, p, 0), c = vec4(0.0), lap = -4.0 * s; for (int i = -P; i <= P; i++) c += W[abs(i)].xyxy * texelFetch(u_row, ivec2(p.x, (p.y + i + z.y) % z.y), 0);
  for (int i = 0; i < 4; i++) { ivec2 o = i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5); lap += texelFetch(u_s, (p + o + z) % z, 0); }
  vec2 v = s.ga - ${(G * STEP).toFixed(8)} / u_cell * vec2(c.g - c.r, c.a - c.b) + 0.05 * lap.ga;
  if (u_shiver > 0.0) { // Struck all over at once, no two places alike.
    float n = float(z.x), q = 0.0; for (int i = 0; i < 3; i++) { float m = float(9 << i); vec2 g = (vec2(p) + 0.5) / n * m; ivec2 a = ivec2(floor(g)); vec2 t = fract(g); t *= t * (3.0 - 2.0 * t); int w = int(m); uint e = uint(u_step * 3 + i);
      q += (mix(mix(at2(a % w, e), at2((a + ivec2(1, 0)) % w, e), t.x), mix(at2((a + ivec2(0, 1)) % w, e), at2((a + 1) % w, e), t.x), t.y) - 0.5) / float(1 << i); }
    v.x += u_shiver * q;
  }
  if (u_rain > 0.0) { int w = z.x / 32; ivec2 q = p / w; uint e = h1(uint(q.x) * 73856093u ^ uint(q.y) * 19349663u ^ uint(u_step) * 83492791u); if (r1(e) < u_rain) { vec2 d = (vec2(q) + 0.3 + 0.4 * vec2(r1(e), r1(e))) * float(w) - vec2(p) - 0.5; v.y -= (0.12 + 0.22 * r1(e)) * exp(-dot(d, d) / 3.0); } }
  v *= u_damp; vec2 h = clamp(s.rb + v * ${STEP.toFixed(8)}, -0.1, 0.1); frag = vec4(h.x, v.x, h.y, v.y);
}`;
const SKINMAP_F = `#version 300 es
precision highp float; precision highp int; uniform sampler2D u_s, u_was; uniform float u_cell, u_k; layout(location = 0) out vec4 o_a; layout(location = 1) out vec4 o_b;
vec2 at(ivec2 p) { ivec2 z = textureSize(u_s, 0); p = (p + z) % z; return mix(texelFetch(u_was, p, 0).rb, texelFetch(u_s, p, 0).rb, u_k); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec2 x = (at(p + ivec2(1, 0)) - at(p - ivec2(1, 0))) / (2.0 * u_cell), y = (at(p + ivec2(0, 1)) - at(p - ivec2(0, 1))) / (2.0 * u_cell); o_a = vec4(x.x, y.x, x.y, y.y); o_b = vec4(x.x * x.x + y.x * y.x, x.y * x.y + y.y * y.y, 0.0, 1.0); }`;

/** How a room's water is worked out: its cell (m), how far the kernels reach, and the skin's cells a side. */
export interface Grain { cell: number; reach: 6 | 8; skin: number }
export interface Water {
  /** The map (slope x and z, curvature, height), and the pool's box on it: x0, z0, 1 / width, 1 / depth. */
  readonly tex: WebGLTexture; readonly box: number[];
  /** The skin's slopes, their squares, and how wide a patch of it is (m). */
  readonly skin: WebGLTexture; readonly rough: WebGLTexture; readonly patch: number;
  /** Something strikes the water at (x, z), over a patch rx by rz metres, for `dur` seconds. */
  hit(x: number, z: number, rx: number, rz: number, amp: number, dur?: number): void;
  /** The room is shoved towards (dx, dz): waves set off from its walls. (`seed`: where they are stronger.) */
  shove(dx: number, dz: number, amp: number, seed: number): void;
  /** The skin shivers. */
  shiver(amp: number): void;
  still(): void;
  /** `last`: how long its waves last (s, to a third as high). */
  step(dt: number, rain: number, last: number): void;
  /** Draw this frame's maps, with the slow swells (kx, kz, phase, amplitude each). */
  map(waves: Float32Array): void;
  dispose(): void;
}
export interface WaterMaker { flat: Pick<Water, 'tex' | 'box' | 'skin' | 'rough' | 'patch'>; room(r: Room, g: Grain): Water; dispose(): void }

/** How a room's water lies, cell by cell: r 1 where there is water; there, g b: which way its walls push, a: how near one is; elsewhere g b: the cell whose water it mirrors (-1: none). */
export function lieOf(r: Room, cell: number, margin: number): { w: number; h: number; x0: number; z0: number; map: Float32Array } {
  const [X0, Z0, X1, Z1] = 'r' in r.pool ? [-r.pool.r, -r.pool.r, r.pool.r, r.pool.r] : r.pool.box, R = 'r' in r.pool ? r.pool.r : 0;
  const w = Math.max(4, Math.ceil((X1 - X0) / cell)) + 2 * margin, h = Math.max(4, Math.ceil((Z1 - Z0) / cell)) + 2 * margin, x0 = X0 - margin * cell, z0 = Z0 - margin * cell, map = new Float32Array(w * h * 4);
  const solid = r.blocks.filter((b) => !b[6] && b[1] < 0 && b[4] > 0.02).map((b) => [b[0], b[2], b[3], b[5]]).filter((b) => b[2] > X0 && b[0] < X1 && b[3] > Z0 && b[1] < Z1);
  const wet = (x: number, z: number): boolean => (R ? Math.hypot(x, z) < R : x > X0 && x < X1 && z > Z0 && z < Z1) && !solid.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3]), near = 0.45;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, o = (j * w + i) * 4;
    if (wet(x, z)) {
      let gx = 0, gz = 0; const add = (d: number, nx: number, nz: number): void => { if (d < 4 * near) { const k = Math.exp(-((d / near) ** 2)); gx += nx * k; gz += nz * k; } };
      if (R) { const l = Math.hypot(x, z) || 1; add(R - l, -x / l, -z / l); } else { add(x - X0, 1, 0); add(X1 - x, -1, 0); add(z - Z0, 0, 1); add(Z1 - z, 0, -1); }
      for (const b of solid) { const dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]), d = Math.hypot(dx, dz); if (d < 4 * near && d > 0) add(d, ((x < b[0] ? -1 : 1) * dx) / d, ((z < b[1] ? -1 : 1) * dz) / d); }
      map.set([1, gx, gz, Math.min(1, Math.hypot(gx, gz))], o); continue;
    }
    // Mirrored across the nearest face.
    let mx = x, mz = z; const b = solid.find((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
    if (b) { const d = [x - b[0], b[2] - x, z - b[1], b[3] - z], k = d.indexOf(Math.min(...d)); if (k < 2) mx = 2 * b[k * 2] - x; else mz = 2 * b[k === 2 ? 1 : 3] - z; }
    else if (R) { const l = Math.hypot(x, z), m = (2 * R - l) / l; mx = x * m; mz = z * m; }
    else { mx = x < X0 ? 2 * X0 - x : x > X1 ? 2 * X1 - x : x; mz = z < Z0 ? 2 * Z0 - z : z > Z1 ? 2 * Z1 - z : z; }
    const p = Math.floor((mx - x0) / cell), q = Math.floor((mz - z0) / cell), far = Math.hypot(mx - x, mz - z) > 2 * (margin + 1) * cell; map.set(!far && wet(mx, mz) ? [0, p, q, 0] : [0, -1, -1, 0], o);
  }
  return { w, h, x0, z0, map };
}

export function createWater(gl: WebGL2RenderingContext, tri: () => void): WaterMaker {
  const made = new Map<number, Record<'row' | 'pool' | 'skinRow' | 'skin', ReturnType<typeof makeProgram>>>(), out = makeProgram(gl, FULL, MAP_F), skinOut = makeProgram(gl, FULL, SKINMAP_F);
  const progs = (P: number) => { let p = made.get(P); if (!p) made.set(P, (p = { row: makeProgram(gl, FULL, ROW_F(P, false)), pool: makeProgram(gl, FULL, POOL_F(P)), skinRow: makeProgram(gl, FULL, ROW_F(P, true)), skin: makeProgram(gl, FULL, SKIN_F(P)) })); return p; };
  const flatT = createTarget(gl, 1, 1), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const state = (): void => { gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); };
  const mips = (t: WebGLTexture, first: boolean): void => { gl.bindTexture(gl.TEXTURE_2D, t); if (first) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); } gl.generateMipmap(gl.TEXTURE_2D); };
  function room(r: Room, { cell, reach, skin: S }: Grain): Water {
    const { w, h, x0, z0, map: lie } = lieOf(r, cell, reach + 1), box = [x0, z0, x0 + w * cell, z0 + h * cell], p = progs(reach), near = { filter: gl.NEAREST }, tile = { filter: gl.LINEAR, wrap: gl.REPEAT }, patch = 3.6, sc = patch / S;
    let a: Target = createTarget(gl, w, h, near), b: Target = createTarget(gl, w, h, near), sa: Target = createTarget(gl, S, S, near), sb: Target = createTarget(gl, S, S, near);
    const row = createTarget(gl, w, h, near), srow = createTarget(gl, S, S, near), map = createTarget(gl, w, h), smap = createTarget(gl, S, S, { ...tile, attachments: 2 }), lieT = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, lieT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, lie); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    [map.tex[0], ...smap.tex].forEach((t) => mips(t, true));
    let hits: { x: number; z: number; rx: number; rz: number; amp: number; dur: number; t: number }[] = [], shoves: { x: number; z: number; amp: number; seed: number; t: number }[] = [], shiver = 0, rest = 0, n = 0;
    const PUSH = 0.1; // How long a shove lasts (s).
    return {
      tex: map.tex[0], box: [x0, z0, 1 / (w * cell), 1 / (h * cell)], skin: smap.tex[0], rough: smap.tex[1], patch,
      hit(x, z, rx, rz, amp, dur = 0.07) { hits.push({ x, z, rx, rz, amp, dur, t: 0 }); if (hits.length > HITS) hits.shift(); },
      shove(x, z, amp, seed) { shoves.push({ x, z, amp, seed: Math.floor(seed) % 9973, t: 0 }); if (shoves.length > SHOVES) shoves.shift(); },
      shiver(amp) { shiver = Math.max(shiver, amp); },
      still() { hits = []; shoves = []; shiver = 0; gl.clearColor(0, 0, 0, 0); for (const t of [a, b, sa, sb]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clear(gl.COLOR_BUFFER_BIT); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); },
      step(dt, rain, last) {
        rest = Math.min(rest + dt, 0.1); if (rest < STEP - 1e-6) return;
        state();
        while (rest >= STEP - 1e-6) {
          rest = Math.max(0, rest - STEP); n++;
          const at = new Float32Array(HITS * 4), amp = new Float32Array(HITS), sh = new Float32Array(SHOVES * 4); let k = 0, m = 0;
          for (const q of hits) { if (q.t >= q.dur) continue; at.set([q.x, q.z, 1 / q.rx, 1 / q.rz], k * 4); amp[k++] = q.amp * (Math.cos((Math.PI * q.t) / q.dur) - Math.cos((Math.PI * Math.min(q.dur, q.t + STEP)) / q.dur)) / 2; q.t += STEP; }
          for (const q of shoves) { if (q.t >= PUSH) continue; sh.set([q.x, q.z, (q.amp * (Math.cos((Math.PI * q.t) / PUSH) - Math.cos((Math.PI * Math.min(PUSH, q.t + STEP)) / PUSH))) / 2, q.seed], m++ * 4); q.t += STEP; }
          hits = hits.filter((q) => q.t < q.dur); shoves = shoves.filter((q) => q.t < PUSH);
          gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, row.fb); gl.useProgram(p.row.prog); setUniforms(gl, p.row, { u_s: a.tex[0] }); tri();
          gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.useProgram(p.pool.prog);
          setUniforms(gl, p.pool, { u_s: a.tex[0], u_row: row.tex[0], u_lie: lieT, u_box: box, u_hit: at, u_amp: amp, u_shove: sh, u_n: k, u_m: m, u_cell: cell, u_damp: Math.exp((-2 * STEP) / last), u_thick: 0.05, u_rain: rain * STEP * 0.5, u_step: n }); tri();
          [a, b] = [b, a];
          gl.viewport(0, 0, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, srow.fb); gl.useProgram(p.skinRow.prog); setUniforms(gl, p.skinRow, { u_s: sa.tex[0] }); tri();
          gl.bindFramebuffer(gl.FRAMEBUFFER, sb.fb); gl.useProgram(p.skin.prog);
          setUniforms(gl, p.skin, { u_s: sa.tex[0], u_row: srow.tex[0], u_cell: sc, u_shiver: shiver, u_rain: rain * STEP * 0.16, u_damp: [Math.exp((-4 * STEP) / last), Math.exp(-STEP / 0.5)], u_step: n }); tri();
          [sa, sb] = [sb, sa]; shiver = 0;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      map(waves) {
        state(); const k = Math.min(1, rest / STEP);
        gl.useProgram(out.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, map.fb); gl.viewport(0, 0, w, h); setUniforms(gl, out, { u_s: a.tex[0], u_was: b.tex[0], u_k: k, u_box: box, u_cell: cell, u_wave: waves, u_zero: 0 }); tri(); mips(map.tex[0], false);
        gl.useProgram(skinOut.prog); gl.bindFramebuffer(gl.FRAMEBUFFER, smap.fb); gl.viewport(0, 0, S, S); setUniforms(gl, skinOut, { u_s: sa.tex[0], u_was: sb.tex[0], u_k: k, u_cell: sc }); tri(); smap.tex.forEach((t) => mips(t, false));
      },
      dispose() { for (const t of [a, b, sa, sb, row, srow, map, smap]) deleteTarget(gl, t); gl.deleteTexture(lieT); },
    };
  }
  return { flat: { tex: flatT.tex[0], box: [0, 0, 1, 1], skin: flatT.tex[0], rough: flatT.tex[0], patch: 1 }, room, dispose() { for (const p of made.values()) for (const x of Object.values(p)) gl.deleteProgram(x.prog); gl.deleteProgram(out.prog); gl.deleteProgram(skinOut.prog); deleteTarget(gl, flatT); } };
}
