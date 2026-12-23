/**
 * Oculus (1.3, D121): you stand inside a vast concrete room, and light comes in.
 *
 * Six closed rooms (oculus-rooms.ts) over still, dark water. All the light comes through their openings: the sky, the
 * sun as one hard beam, and a second light through a slit in a wall. The concrete is grey and stays grey; the palette
 * only colours the light.
 *   real        plain geometry with multisampled edges; the light's bounces baked by a path tracer (one number a
 *               point: colour and brightness stay live); the sun and the slit with shadow maps; the water a second
 *               picture of the room, mirrored; the beams exact prisms of the openings, so haze exists nowhere else
 *   calm        the slabs over the openings nearly shut: darkness that breathes, water like glass
 *   build       the opening narrows, the light turns lower and faster, the camera leans in
 *   drop        the opening slides wide open and the light floods the water; the camera surges and settles
 *   kicks       the light swells (over about 40 ms, never in one frame);  snares: light through the slit
 *   bass        the water's slow swell and the light's breathing
 *   rings       only a strong hit makes one, at most one every second and a half (rarer in busy music), three alive
 * Scenes: the rooms. Auto moves on with the music, through darkness; each room has its own director and shots.
 */
import { createRng, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import { trackAsset } from '../../engine/assets';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { createTarget, deleteTarget, makeProgram, setUniforms, type Program, type Target, type UniformValue } from '../shared/gl';
import { Drive } from './drive';
import { BRIGHT_F, DEPTH_F, SOLID_F, DOWN_F, FULL, GRADE_F, GROUPS, MAXP, MESH_F, MESH_V, NET_F, RINGS, RIP_F, SHAFT_F, SKY_F, SKY_V, UP_F, WATER_F } from './oculus-glsl';
import { buildMesh, readCharts, STRIDE, type Charts } from './oculus-mesh';
import { castRay, ROOM_IDS, ROOM_LABELS, ROOMS, triangles, type Portal, type Room } from './oculus-rooms';
import { shotCam, walk } from './oculus-shots';
import CHARTS from '../../assets/oculus/charts.json';

const FILES = import.meta.glob('../../assets/oculus/*.{jpg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const file = (n: string): string => FILES[`../../assets/oculus/${n}`] ?? '';

/** Real work per quality: the size it is drawn at (a share of the screen's, and at most so many million pixels), edge samples, mirror size, shadow map, soft-shadow taps, beam size (1/n) and steps. */
const Q: Record<QualityParams['level'], { px: number; max: number; ms: number; ref: number; sm: number; taps: number; sh: number; steps: number; levels: number }> = {
  high: { px: 1, max: 99, ms: 4, ref: 1, sm: 3072, taps: 32, sh: 2, steps: 10, levels: 6 },
  medium: { px: 1, max: 2.08, ms: 4, ref: 0.5, sm: 1024, taps: 6, sh: 3, steps: 5, levels: 5 },
  low: { px: 0.75, max: 2, ms: 2, ref: 0.5, sm: 1024, taps: 4, sh: 3, steps: 3, levels: 4 },
};
const NEAR = 0.1, FARZ = 260;
/** Daylight: sun, sky, and the slit's (linear, luminance 1). */
const DAY = { sun: [1.1, 0.99, 0.80], sky: [0.76, 1.03, 1.32], cut: [1.22, 0.97, 0.62] } as const;

const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nz = (a: readonly number[]): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mixV = (a: readonly number[], b: readonly number[], k: number): Vec3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const mul = (a: readonly number[], k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const sat = (x: number): number => Math.min(1, Math.max(0, x));
const ease = (x: number): number => { const t = sat(x); return t * t * (3 - 2 * t); };
const follow = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
/** One step of a critically damped spring (a step for each 1/240 s, so it is the same at any frame rate). */
function spring(s: { x: number; v: number }, to: number, w: number, dt: number): void {
  const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (to - s.x) - 2 * w * s.v) * h; s.x += s.v * h; }
}
/** A palette colour as light: linear, lifted off pure primaries, near the brightness of daylight whatever its hue. */
function lightOf(c: readonly number[]): Vec3 {
  const l: Vec3 = [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2], m = Math.max(l[0], l[1], l[2], 1e-3), n = mul(l, 1 / m), Y = (v: Vec3): number => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  const y = Y(n), k = y < 0.3 ? (0.3 - y) / (1 - y) : 0, o = mixV(n, [1, 1, 1], k);
  return mul(o, 1 / Y(o) ** 0.75);
}

interface RoomGL { r: Room; vao: WebGLVertexArrayObject; buf: WebGLBuffer[]; seen: number; all: number; lA: WebGLTexture; lB: WebGLTexture; ch: Charts; csm: WebGLTexture | null; cutVP: Float32Array; land: Vec3[]; lo: Vec3; hi: Vec3; dir: Director; visits: number }
interface Heavy { water: Program; mesh: Program; shaft: Program }
interface Light { open: number; s: number; sun: number; sky: number; cut: number; swell: number; dim: number; /** How used to the dark the eye is: 1 opens the exposure by 0.42 stops. */ eye: number; rings: Float32Array; time: number }
interface Frame { /** The picture's size, and the size it is drawn at. */ W: number; H: number; w: number; h: number; q: QualityParams['level']; ms: WebGLFramebuffer; rb: WebGLRenderbuffer[]; col: WebGLTexture; dep: WebGLTexture; fb: WebGLFramebuffer; rcol: WebGLTexture; rdep: WebGLTexture; rfb: WebGLFramebuffer; rw: number; rh: number; sh: Target; glow: Target[] }

/** The part of the screen (0 to 1: left, bottom, right, top) the pool can show in, with a margin. */
function onScreen(vp: ArrayLike<number>, pool: Room['pool']): [number, number, number, number] {
  const [x0, z0, x1, z1] = 'r' in pool ? [-pool.r, -pool.r, pool.r, pool.r] : pool.box, near = 0.05, M = 0.07;
  const at = (x: number, z: number): number[] => [0, 1, 3].map((i) => vp[i] * x + vp[8 + i] * z + vp[12 + i]);
  const c = [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)], b: [number, number, number, number] = [1, 1, 0, 0];
  const put = (p: number[]): void => { const u = (p[0] / p[2]) * 0.5 + 0.5, v = (p[1] / p[2]) * 0.5 + 0.5; b[0] = Math.min(b[0], u - M); b[1] = Math.min(b[1], v - M); b[2] = Math.max(b[2], u + M); b[3] = Math.max(b[3], v + M); };
  c.forEach((p, i) => { const q = c[(i + 1) % 4]; if (p[2] > near) put(p); if ((p[2] > near) !== (q[2] > near)) { const k = (near - p[2]) / (q[2] - p[2]); put(p.map((v, j) => v + (q[j] - v) * k)); } });
  return [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(1, Math.max(0, b[2])), Math.min(1, Math.max(0, b[3]))];
}

export function createOculusStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps;
  const rng = createRng(deps.seed ^ 0x0c17), drive = new Drive();
  let quality = deps.quality, palMix = 0.35, tall = false, dead = false;

  // ── Programs (the heavy ones per quality) ──
  const P = {
    depth: makeProgram(gl, MESH_V, DEPTH_F), solid: makeProgram(gl, MESH_V, SOLID_F), sky: makeProgram(gl, SKY_V, SKY_F), net: makeProgram(gl, FULL, NET_F),
    bright: makeProgram(gl, FULL, BRIGHT_F), down: makeProgram(gl, FULL, DOWN_F), up: makeProgram(gl, FULL, UP_F), grade: makeProgram(gl, FULL, GRADE_F),
  };
  const perQ = new Map<string, Heavy>();
  const forQ = (l: QualityParams['level']): Heavy => {
    let p = perQ.get(l);
    if (!p) { p = { water: makeProgram(gl, MESH_V, WATER_F, `#define TAPS ${Q[l].taps}`), mesh: makeProgram(gl, MESH_V, MESH_F, `#define TAPS ${Q[l].taps}`), shaft: makeProgram(gl, FULL, SHAFT_F, `#define STEPS ${Q[l].steps}`) }; perQ.set(l, p); }
    return p;
  };
  const none = gl.createVertexArray()!;
  const tri = (): void => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ── Textures ──
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.getExtension('OES_texture_float_linear');
  function texOf(internal: number, w: number, h: number, format: number, type: number, filter: number, data: ArrayBufferView | null = null): WebGLTexture {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  }
  const depthTex = (w: number, h: number, shadow: boolean): WebGLTexture => {
    const t = texOf(gl.DEPTH_COMPONENT24, w, h, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, shadow ? gl.LINEAR : gl.NEAREST);
    if (shadow) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  };
  const fbOf = (c: WebGLTexture | null, d: WebGLTexture | null): WebGLFramebuffer => {
    const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
    return f;
  };
  const repeat = (t: WebGLTexture): void => { gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
  const grey = (v: number[]): WebGLTexture => { const t = texOf(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, new Uint8Array(v)); repeat(t); return t; };
  const mats = { a0: grey([110, 108, 104, 255]), n0: grey([128, 128, 160, 255]), a1: grey([100, 98, 94, 255]), n1: grey([128, 128, 170, 255]) };
  /** The scans' mean brightness (linear), read from their last mip once they are in. */
  const mean = [0.153, 0.121];
  const meanOf = (t: WebGLTexture): number => {
    const f = gl.createFramebuffer()!, px = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 10);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    const [r, g, b] = [...px].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4); return px[1] ? 0.2126 * r + 0.7152 * g + 0.0722 * b : 0.14;
  };
  // The ripples' lens pattern (redrawn every frame) and the fine ripple's slopes (once).
  const net = texOf(gl.RGBA8, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), netFb = fbOf(net, null), rip = texOf(gl.RGBA16F, 512, 512, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
  {
    const p = makeProgram(gl, FULL, RIP_F), f = fbOf(rip, null);
    gl.viewport(0, 0, 512, 512); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p.prog); setUniforms(gl, p, { u_zero: 0 }); tri();
    gl.deleteFramebuffer(f); gl.deleteProgram(p.prog); repeat(rip); repeat(net); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const image = async (url: string, internal: number, tile: boolean): Promise<WebGLTexture> => {
    const m = new Image(); m.src = url; await m.decode();
    const t = texOf(internal, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, new Uint8Array(4));
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, m);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    if (tile) repeat(t);
    return t;
  };

  // The still water: one big sheet at y = 0 (the floors hide it where there is no pool).
  const sheet = gl.createVertexArray()!, sheetB = gl.createBuffer()!;
  gl.bindVertexArray(sheet); gl.bindBuffer(gl.ARRAY_BUFFER, sheetB);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-90, 0, -90, 90, 0, -90, 90, 0, 90, -90, 0, -90, 90, 0, 90, -90, 0, 90]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);

  // ── Rooms ──
  const rooms: (RoomGL | null)[] = ROOM_IDS.map(() => null);
  const asShots = (r: Room): Shot[] => r.shots.map((s) => ({ name: s.name, label: s.label, at: (t: number) => shotCam(s, tall, t), hold: s.hold, hero: s.hero, calm: s.calm, thumbAt: s.thumbAt ?? s.period * 0.2, start: s.period * 0.02 }));
  async function loadRoom(i: number): Promise<void> {
    const id = ROOM_IDS[i], r = ROOMS[id](), ch = readCharts((CHARTS as Record<string, string>)[id]);
    const ext = FILES[`../../assets/oculus/${id}-a.webp`] ? 'webp' : 'png';
    const [lA, lB] = await Promise.all([image(file(`${id}-a.${ext}`), gl.RGBA8, false), image(file(`${id}-b.${ext}`), gl.RGBA8, false)]);
    if (dead) { gl.deleteTexture(lA); gl.deleteTexture(lB); return; }
    const m = buildMesh(r, ch), vao = gl.createVertexArray()!, vb = gl.createBuffer()!, ib = gl.createBuffer()!;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    let off = 0; [3, 3, 4, 2, 2, 4, 2].forEach((n, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, STRIDE * 4, off); off += n * 4; });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW); gl.bindVertexArray(null);
    const lo: Vec3 = [1e9, 1e9, 1e9], hi: Vec3 = [-1e9, -1e9, -1e9];
    for (let k = 0; k < m.verts.length; k += STRIDE) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], m.verts[k + j]); hi[j] = Math.max(hi[j], m.verts[k + j]); }
    // Where the sun lands, for each place on its path (the mean over the openings).
    const t = triangles(r).tris, ports = r.at(1).portals;
    const land = r.path.map((s): Vec3 => { let o: Vec3 = [0, 0, 0]; for (const p of ports) { const d = mul(s, -1), q: Vec3 = [p.c[0] - s[0] * 0.05, p.c[1] - s[1] * 0.05, p.c[2] - s[2] * 0.05], k = castRay(t, q, d); o = mixV(o, [q[0] + d[0] * k, q[1] + d[1] * k, q[2] + d[2] * k], 1 / (ports.indexOf(p) + 1)); } return o; });
    rooms[i] = { r, vao, buf: [vb, ib], seen: m.seen, all: m.index.length, lA, lB, ch, csm: null, cutVP: new Float32Array(16), land, lo, hi, visits: 0,
      dir: new Director(asShots(r), createRng(deps.seed ^ (0x51d3 * (i + 1))), [0, 0, 0], { blend: 6, reactive: true, mix: (a, b, k, from, to) => {
        // A straight walk if the room is clear that way; if not, the light goes down and comes up on the other shot.
        // (No further than a few steps: running through a room would make it small.)
        const n = from < 0 ? '' : [r.shots[from].name, r.shots[to].name].sort().join('-'), far = Math.hypot(a.eye[0] - b.eye[0], a.eye[2] - b.eye[2]);
        if (!how) how = r.walks.includes(n) && far < 11 ? 'walk' : 'dark';
        if (how === 'walk') return walk(a, b, k);
        blink = ease(Math.abs(2 * k - 1) * 4.6 - 0.12); return k < 0.5 ? a : b;
      } }) };
    rooms[i]!.dir.go(0, true);
    if (pinShot) { const k = r.shots.findIndex((x) => x.name === pinShot); if (k >= 0) rooms[i]!.dir.pinned = k; }
  }
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const pinRoom = params?.get('oculusRoom') ?? '', pinShot = params?.get('camShot') ?? '';
  let cur = Math.max(0, ROOM_IDS.indexOf(pinRoom)), next = -1, dip = 0, held = 0, auto = !pinRoom;
  // The order Auto walks the rooms in: Oculus first, the others shuffled.
  const order = [0, ...(() => { const o = [1, 2, 3, 4, 5]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; })()];
  if (typeof Image !== 'undefined') {
    void trackAsset((async () => {
      await loadRoom(cur);
      const m = await Promise.all([image(file('concrete-a.jpg'), gl.SRGB8_ALPHA8, true), image(file('concrete-n.png'), gl.RGBA8, true), image(file('stone-a.jpg'), gl.SRGB8_ALPHA8, true), image(file('stone-n.png'), gl.RGBA8, true)]);
      if (dead) { m.forEach((t) => gl.deleteTexture(t)); return; }
      (['a0', 'n0', 'a1', 'n1'] as const).forEach((k, i) => { gl.deleteTexture(mats[k]); mats[k] = m[i]; });
      mean[0] = meanOf(mats.a0); mean[1] = meanOf(mats.a1);
      // The others one by one, so a slow connection shows the first room soon.
      if (!pinRoom) for (const i of order) if (i !== cur && !dead) await loadRoom(i);
    })().catch((e: unknown) => console.warn('oculus: a room failed to load', e)));
  }

  // ── Light, shadows ──
  /** A light's picture of the room, looking along -to over a box that covers the points: matrix into [-1, 1]. */
  function lightVP(to: Vec3, pts: readonly Vec3[], edge: { u: Vec3; v: Vec3 }, lo: number, up: number): Float32Array {
    // Measured along the opening's own two edges, followed down the light: a straight edge then runs along the map's grid, and can't show as teeth.
    const eu = nz(edge.u), ev = nz(edge.v), n = nz(cross(eu, ev)), on = dot(to, n), along = (e: Vec3): Vec3 => { const k = dot(to, e) / on; return [e[0] - n[0] * k, e[1] - n[1] * k, e[2] - n[2] * k]; }, r = along(eu), u = along(ev), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (const p of pts) [dot(p, r), dot(p, u), dot(p, to)].forEach((x, k) => { a[k] = Math.min(a[k], x); b[k] = Math.max(b[k], x); });
    a[2] = lo; b[2] += up;
    const g = [0.01 * (b[0] - a[0]) + 0.02, 0.01 * (b[1] - a[1]) + 0.02]; a[0] -= g[0]; b[0] += g[0]; a[1] -= g[1]; b[1] += g[1];
    const S = [2 / (b[0] - a[0]), 2 / (b[1] - a[1]), -2 / (b[2] - a[2])];
    return new Float32Array([r[0] * S[0], u[0] * S[1], to[0] * S[2], 0, r[1] * S[0], u[1] * S[1], to[1] * S[2], 0, r[2] * S[0], u[2] * S[1], to[2] * S[2], 0, -(b[0] + a[0]) / (b[0] - a[0]), -(b[1] + a[1]) / (b[1] - a[1]), (b[2] + a[2]) / (b[2] - a[2]), 1]);
  }
  const corners = (p: { c: Vec3; u: Vec3; v: Vec3 }): Vec3[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map((k) => p.c[k] + p.u[k] * s + p.v[k] * t) as Vec3);
  /** How far down a light has to see: the room's box, at its lowest along the way. */
  const depthOf = (g: RoomGL, to: Vec3): number => [0, 1, 2].reduce((a, k) => a + Math.min(g.lo[k] * to[k], g.hi[k] * to[k]), 0) - 1;
  let smT: WebGLTexture | null = null, smFb: WebGLFramebuffer | null = null, smSize = 0;
  const CSM = 1024;
  const moves = (g: RoomGL, open: number): { m: Float32Array; p: Portal[]; frac: number } => {
    const a = g.r.at(open), m = new Float32Array(GROUPS * 3); a.moves.forEach((x, i) => m.set(x, i * 3));
    return { m, p: a.portals, frac: a.frac };
  };
  function drawRoom(g: RoomGL, all: boolean): void { gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, all ? g.all : g.seen, gl.UNSIGNED_INT, 0); }
  function castShadows(fb: WebGLFramebuffer, size: number, vp: Float32Array, g: RoomGL, m: Float32Array, clip?: number[]): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); const p = clip ? P.depth : P.solid; gl.useProgram(p.prog);
    setUniforms(gl, p, { u_vp: vp, u_flip: 1, u_move: m, ...(clip ? { u_clip: clip } : {}) }); drawRoom(g, true); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  /** The slit's shadows never change: drawn once a room. */
  function cutShadow(g: RoomGL): void {
    const c = g.r.cut, to = mul(c.d, -1), n0 = nz(cross(c.u, c.v)), n = dot(n0, c.d) > 0 ? n0 : mul(n0, -1), t = depthTex(CSM, CSM, true), fb = fbOf(null, t);
    g.cutVP = lightVP(to, corners(c), c, depthOf(g, to), 0.5);
    castShadows(fb, CSM, g.cutVP, g, moves(g, 1).m, [...n, dot(n, c.c) + 0.01]);
    gl.deleteFramebuffer(fb); g.csm = t;
  }

  // ── Render targets ──
  function makeFrame(W: number, H: number, level: QualityParams['level']): Frame {
    const q = Q[level], k = Math.min(q.px, Math.sqrt((q.max * 1e6) / (W * H))), w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k)), C = [gl.RGBA, gl.HALF_FLOAT] as const, rw = Math.max(2, Math.round(w * q.ref)), rh = Math.max(2, Math.round(h * q.ref));
    const col = texOf(gl.RGBA16F, w, h, ...C, gl.LINEAR), dep = depthTex(w, h, false), rcol = texOf(gl.RGBA16F, rw, rh, ...C, gl.LINEAR), rdep = depthTex(rw, rh, false);
    const ms = gl.createFramebuffer()!, rb: WebGLRenderbuffer[] = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    for (const [a, f] of [[gl.COLOR_ATTACHMENT0, gl.RGBA16F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const b = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, q.ms, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); rb.push(b); }
    const glow: Target[] = []; let gw = Math.ceil(w / 4), gh = Math.ceil(h / 4);
    for (let i = 0; i < q.levels && Math.min(gw, gh) >= 4; i++) { glow.push(createTarget(gl, gw, gh)); gw = Math.ceil(gw / 2); gh = Math.ceil(gh / 2); }
    return { W, H, w, h, q: level, ms, rb, col, dep, fb: fbOf(col, dep), rcol, rdep, rfb: fbOf(rcol, rdep), rw, rh, sh: createTarget(gl, Math.ceil(w / q.sh), Math.ceil(h / q.sh)), glow };
  }
  function freeFrame(f: Frame | null): void {
    if (!f) return;
    for (const x of [f.ms, f.fb, f.rfb]) gl.deleteFramebuffer(x);
    f.rb.forEach((x) => gl.deleteRenderbuffer(x));
    for (const x of [f.col, f.dep, f.rcol, f.rdep]) gl.deleteTexture(x);
    deleteTarget(gl, f.sh); f.glow.forEach((t) => deleteTarget(gl, t));
  }

  // ── A picture of a room ──
  function picture(f: Frame, g: RoomGL, cam: Cam, L: Light, pal: StyleContext['palette'], out: () => void): void {
    const q = Q[f.q], pq = forQ(f.q), r = g.r;
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST);
    // The ripples' net, moving.
    gl.bindFramebuffer(gl.FRAMEBUFFER, netFb); gl.viewport(0, 0, 512, 512); gl.useProgram(P.net.prog); setUniforms(gl, P.net, { u_time: L.time, u_zero: 0 }); tri();
    gl.bindTexture(gl.TEXTURE_2D, net); gl.generateMipmap(gl.TEXTURE_2D);

    // Light: where the sun is on its path (and how much each baked place counts), what the slabs leave open.
    const x = sat(L.s) * 3, i0 = Math.min(2, Math.floor(x)), fr = x - i0, sun = nz(mixV(r.path[i0], r.path[i0 + 1], fr)), wk = [0, 1, 2, 3].map((k) => (k === i0 ? 1 - fr : k === i0 + 1 ? fr : 0)), land = mixV(g.land[i0], g.land[i0 + 1], fr);
    const { m, p: ports, frac } = moves(g, L.open), ev = 2 ** (r.ev + 0.42 * L.eye);
    const sunC = mul(mixV(DAY.sun, lightOf(pal.primary), palMix), r.E * L.sun), skyC = mul(mixV(DAY.sky, lightOf(pal.secondary), palMix * mix(0.5, 1, palMix)), r.sky * L.sky), cutC = mul(mixV(DAY.cut, lightOf(pal.accent), palMix), r.E * 0.8 * L.cut);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearColor(0, 0, 0, 1);
    if (!g.csm) cutShadow(g);
    if (smSize !== q.sm) { gl.deleteTexture(smT); gl.deleteFramebuffer(smFb); smT = depthTex(q.sm, q.sm, true); smFb = fbOf(null, smT); smSize = q.sm; }
    const sunVP = lightVP(sun, ports.flatMap(corners), ports[0], depthOf(g, sun), 8);
    castShadows(smFb!, q.sm, sunVP, g, m);

    // Camera.
    const b = camBasis(cam), ty = Math.tan(cam.fov / 2), tan = [(ty * f.w) / f.h, ty], shift = cam.fx ?? 0, e = cam.eye;
    const vw = [b.right[0], b.up[0], -b.fwd[0], 0, b.right[1], b.up[1], -b.fwd[1], 0, b.right[2], b.up[2], -b.fwd[2], 0, -dot(b.right, e), -dot(b.up, e), dot(b.fwd, e), 1];
    const pr = [1 / tan[0], 0, 0, 0, 0, 1 / tan[1], 0, 0, 0, shift, -(FARZ + NEAR) / (FARZ - NEAR), -1, 0, 0, (-2 * FARZ * NEAR) / (FARZ - NEAR), 0], vp = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) vp[i * 4 + j] += pr[k * 4 + j] * vw[i * 4 + k];

    const c = r.cut, cN = nz(cross(c.u, c.v)), port = ports.reduce((a, p, i) => mixV(a, p.c, 1 / (i + 1)), [0, 0, 0] as Vec3), pN = nz(cross(ports[0].u, ports[0].v)), pool = 'r' in r.pool ? [r.pool.r, 0, 0, 0] : r.pool.box;
    const common: Record<string, UniformValue> = {
      u_sm: smT!, u_csm: g.csm!, u_sunVP: sunVP, u_cutVP: g.cutVP, u_sun: sun, u_eye: e, u_sunCol: sunC, u_skyCol: skyC, u_cutCol: cutC, u_cut: mul(c.d, -1), u_cutC: c.c, u_cutN: cN,
      u_cutU: mul(c.u, 1 / dot(c.u, c.u)), u_cutV: mul(c.v, 1 / dot(c.v, c.v)), u_ring: L.rings, u_zero: 0, u_cutOn: L.cut > 0.002 ? 1 : 0,
    };
    const cap = 3.4 / ev;
    const mesh: Record<string, UniformValue> = {
      ...common, u_vp: vp, u_move: m, u_caus: r.caustics, u_bnc: frac, u_skyF: frac, u_px: (2 * ty) / f.h, u_lsA: g.ch.top.slice(0, 3), u_lsB: g.ch.top.slice(3, 6), u_land: land, u_port: port, u_portN: pN,
      u_wk: wk, u_pool: pool, u_mean: mean, u_a0: mats.a0, u_n0: mats.n0, u_a1: mats.a1, u_n1: mats.n1, u_net: net, u_lA: g.lA, u_lB: g.lB,
    };
    const view = { u_tan: tan, u_right: b.right, u_up: b.up, u_fwd: b.fwd, u_shift: shift };
    const see = (fb: WebGLFramebuffer, w: number, h: number, flip: number, hot: number): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so every pixel is lit once.
      gl.colorMask(false, false, false, false); const p = flip < 0 ? P.depth : P.solid; gl.useProgram(p.prog); setUniforms(gl, p, { u_vp: vp, u_flip: flip, u_move: m, ...(flip < 0 ? { u_clip: [0, 0, 0, -1] } : {}) }); drawRoom(g, false);
      gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); gl.depthMask(false);
      gl.useProgram(pq.mesh.prog); setUniforms(gl, pq.mesh, { ...mesh, u_flip: flip, u_cap: hot }); drawRoom(g, false);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(P.sky.prog); setUniforms(gl, P.sky, { ...view, u_res: [w, h], u_sun: sun, u_skyCol: skyC, u_sunCol: sunC, u_flip: flip, u_cap: hot }); tri();
      gl.depthMask(true);
    };
    // The room upside down, for the water: only where on the screen there is water (and a little round it, for the ripples).
    const wet = onScreen(vp, r.pool);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(wet[0] * f.rw), Math.floor(wet[1] * f.rh), Math.ceil((wet[2] - wet[0]) * f.rw) + 1, Math.ceil((wet[3] - wet[1]) * f.rh) + 1);
    see(f.rfb, f.rw, f.rh, -1, cap * 4);
    gl.disable(gl.SCISSOR_TEST);
    see(f.ms, f.w, f.h, 1, cap);
    // The water: long swells, slow and low; the bass lifts them.
    const T = L.time, A = 0.0011 + 0.0042 * L.swell, wave = new Float32Array([[0.52, 0.31, 0.55, 1], [-0.33, 0.71, 0.63, 0.8], [0.94, -0.42, 0.9, 0.5], [-0.8, -1.05, 1.15, 0.35]].flatMap(([kx, kz, om, a]) => [kx, kz, T * om, a * A]));
    gl.useProgram(pq.water.prog);
    setUniforms(gl, pq.water, { ...common, u_vp: vp, u_flip: 1, u_move: new Float32Array(GROUPS * 3), u_ref: f.rcol, u_rdep: f.rdep, u_rip: rip, u_net: net, u_res: [f.w, f.h], u_nf: [NEAR, FARZ], u_bottom: r.bottom, u_time: T, u_swell: L.swell, u_blur: 0.0022, u_fwd: b.fwd, u_wave: wave });
    gl.bindVertexArray(sheet); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.fb);
    for (const bit of [gl.COLOR_BUFFER_BIT, gl.DEPTH_BUFFER_BIT]) gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, bit, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);

    // Beams, small.
    const arr = (k: 'c' | 'u' | 'v'): Float32Array => { const a = new Float32Array(MAXP * 4); ports.forEach((p, i) => a.set([...p[k], k === 'u' && p.disc ? 1 : 0], i * 4)); return a; }, cov = ports[0].cover;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.sh.fb); gl.viewport(0, 0, f.sh.w, f.sh.h); gl.useProgram(pq.shaft.prog);
    setUniforms(gl, pq.shaft, { ...common, ...view, u_depth: f.dep, u_rdepth: f.rdep, u_res: [f.sh.w, f.sh.h], u_nf: [NEAR, FARZ], u_np: ports.length, u_pc: arr('c'), u_pu: arr('u'), u_pv: arr('v'), u_cover: cov ? [cov[0], 0, cov[2], cov[1]] : [0, 0, 0, 1] }); tri();
    // Glow: only what is brighter than white.
    const shaft = { u_sh: f.sh.tex[0], u_shA: mul(sunC, r.haze), u_shC: mul(cutC, r.haze * 0.7) }, G = f.glow;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G[0].fb); gl.viewport(0, 0, G[0].w, G[0].h); gl.useProgram(P.bright.prog);
    setUniforms(gl, P.bright, { ...shaft, u_col: f.col, u_res: [G[0].w, G[0].h], u_ev: ev, u_thr: 1.1 }); tri();
    gl.useProgram(P.down.prog);
    for (let i = 1; i < G.length; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, G[i].fb); gl.viewport(0, 0, G[i].w, G[i].h); setUniforms(gl, P.down, { u_t: G[i - 1].tex[0], u_res: [G[i].w, G[i].h], u_px: [1 / G[i - 1].w, 1 / G[i - 1].h] }); tri(); }
    gl.useProgram(P.up.prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = G.length - 1; i > 0; i--) { gl.bindFramebuffer(gl.FRAMEBUFFER, G[i - 1].fb); gl.viewport(0, 0, G[i - 1].w, G[i - 1].h); setUniforms(gl, P.up, { u_t: G[i].tex[0], u_res: [G[i - 1].w, G[i - 1].h], u_px: [1 / G[i].w, 1 / G[i].h], u_k: 0.8 }); tri(); }
    gl.disable(gl.BLEND);
    out(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.grade.prog);
    setUniforms(gl, P.grade, { ...shaft, u_col: f.col, u_bl: G[0].tex[0], u_depth: f.dep, u_res: [f.W, f.H], u_nf: [NEAR, FARZ], u_ev: ev, u_bloom: 0.045, u_toe: r.toe ?? 0.045, u_dim: L.dim }); tri();
    gl.bindVertexArray(null);
  }

  // ── The music ──
  const ap = { x: 0.3, v: 0 }, sp = { x: 0.5, v: 0 };
  /** 1 = lit; 0 at the moment the camera changes places in the dark. */
  let building = 0, breathHeld = 0, deepest = 0, blink = 1, how: '' | 'walk' | 'dark' = '';
  let time = 0, kT = 0, kE = 0, cT = 0, cE = 0, wide = 0, fast = 0, bass = 0, breath = 0, level = 0.4, wasBuild = 0, eye = 0, kTop = 0.6;
  const rings = new Float32Array(RINGS * 4); let sinceRing = 9, kMean = 0.6, kRate = 0;
  const emptyRings = new Float32Array(RINGS * 4);
  let frame: Frame | null = null, thumbF: Frame | null = null, thumbO: Target | null = null, cam: Cam | null = null, lastPal: StyleContext['palette'] | null = null;

  /** Into another room. */
  function enter(i: number, shot: number): void {
    const g = rooms[i]; if (!g) return;
    cur = i; held = 0; g.visits++; g.dir.go(shot, true); rings.fill(0);
  }
  const nextRoom = (): number => { const k = order.indexOf(cur); for (let i = 1; i < order.length; i++) { const n = order[(k + i) % order.length]; if (rooms[n]) return n; } return cur; };
  const opening = (g: RoomGL): number => (g.visits === 0 ? 0 : Math.floor(rng() * g.r.shots.length));

  /** A ring on the water, at the foot of the light. */
  function ring(g: RoomGL, k: number): void {
    const i = Math.min(2, Math.floor(sat(sp.x) * 3)), l = g.land[i], a = rng() * 6.283, q = 0.5 + 2.5 * rng(), p = g.r.pool; let x = l[0] + Math.cos(a) * q, z = l[2] + Math.sin(a) * q;
    if ('r' in p) { const d = Math.hypot(x, z), m = p.r - 1.5; if (d > m) { x *= m / d; z *= m / d; } }
    else { x = Math.min(p.box[2] - 1, Math.max(p.box[0] + 1, x)); z = Math.min(p.box[3] - 1, Math.max(p.box[1] + 1, z)); }
    let o = 0; for (let j = 1; j < RINGS; j++) if (rings[j * 4 + 3] <= 0 || (rings[o * 4 + 3] > 0 && rings[j * 4 + 2] > rings[o * 4 + 2])) o = j;
    rings.set([x, z, 0, k], o * 4); sinceRing = 0;
  }

  // ── Scene picker ──
  const thumbQ: { i: number; w: number; h: number; done: (u: string | null) => void }[] = [];
  function drawThumb(q: (typeof thumbQ)[number]): void {
    const g = rooms[q.i];
    if (!g || !lastPal || typeof document === 'undefined') { q.done(null); return; }
    if (!thumbF || thumbF.W !== q.w || thumbF.H !== q.h || thumbF.q !== quality.level) { freeFrame(thumbF); deleteTarget(gl, thumbO); thumbF = makeFrame(q.w, q.h, quality.level); thumbO = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); }
    const s = g.r.shots[0];
    picture(thumbF, g, shotCam(s, q.h > q.w, s.period * 0.2), { open: 0.85, s: 0.7, sun: 1, sky: 1, cut: 0, swell: 0.2, dim: 1, eye: 0, rings: emptyRings, time: 3 }, lastPal, () => { gl.bindFramebuffer(gl.FRAMEBUFFER, thumbO!.fb); gl.viewport(0, 0, q.w, q.h); });
    const px = new Uint8Array(q.w * q.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, thumbO!.fb); gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cv = document.createElement('canvas'); cv.width = q.w; cv.height = q.h;
    const im = new ImageData(q.w, q.h); for (let y = 0; y < q.h; y++) im.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    cv.getContext('2d')!.putImageData(im, 0, 0); q.done(cv.toDataURL('image/jpeg', 0.88));
  }
  const scenes: SceneControl = {
    list: () => ROOM_IDS.map((id) => ({ id, label: ROOM_LABELS[id] })),
    current: () => ROOM_IDS[next >= 0 ? next : cur],
    auto: () => auto,
    set(o) {
      if (o.auto !== undefined) { auto = o.auto; held = 0; }
      if (o.id === undefined) return;
      const i = ROOM_IDS.indexOf(o.id); if (i < 0) return;
      if (i === cur) { next = -1; return; }
      if (o.instant && rooms[i]) { next = -1; dip = 0; enter(i, 0); } else next = i;
      if (!rooms[i]) void loadRoomOnce(i);
    },
    thumb(id, w, h) {
      const i = ROOM_IDS.indexOf(id); if (i < 0) return Promise.resolve(null);
      return loadRoomOnce(i).then(() => new Promise((done) => { if (dead) done(null); else thumbQ.push({ i, w, h, done }); }));
    },
  };
  /** Rooms arrive in turn; this waits for one (loading it now if nothing else will: a pinned room). */
  const waiting = new Map<number, Promise<void>>();
  function loadRoomOnce(i: number): Promise<void> {
    if (rooms[i]) return Promise.resolve();
    let p = waiting.get(i);
    if (!p) {
      p = pinRoom ? trackAsset(loadRoom(i)) : (async () => { while (!rooms[i] && !dead) await new Promise((r) => setTimeout(r, 120)); })();
      waiting.set(i, p);
    }
    return p;
  }

  return {
    id: 'oculus',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive; time += dt; d.update(ctx);
      tall = ctx.width < ctx.height * 0.8;
      const g = rooms[cur];
      level += (d.level - level) * follow(dt, 0.8);

      // The key light: a weighty swell on each kick, about 40 ms up, a quarter of a second down. Lesser hits between the
      // kicks (a busy bass line) swell it less, so there is dark left for the next kick to rise out of.
      kTop = Math.max(d.kicksNow ? d.kick : 0, kTop * Math.exp(-dt / 6), 0.2);
      if (d.kicksNow) { const k = Math.min(1, d.kick / kTop); kT = Math.max(kT, 0.3 + 0.7 * k * k * (0.55 + 0.45 * d.kick)); kMean += (d.kick - kMean) * 0.08; }
      kRate += (d.kicksNow / Math.max(dt, 1e-3) - kRate) * follow(dt, 4);
      kE += (kT - kE) * follow(dt, 0.022); kT *= Math.exp(-dt / 0.15);
      // The second light, through its slit: one flash a snare, if the flash guard has room for it.
      if (d.snaresNow && d.calm < 0.6 && ctx.flash.request()) cT = Math.max(cT, 0.55 + 0.45 * d.snare);
      cE += (cT - cE) * follow(dt, 0.028); cT *= Math.exp(-dt / 0.17);

      // The slabs: half shut when it's calm, closing through a build, wide open at a drop.
      // (Most builds are three or four seconds, some sixteen: most of the way in the first two, the rest as it goes. The
      // music often stops building a second or two before the drop: the room holds its breath that long.)
      if (d.build > 0.02) { breathHeld = 2.6; deepest = Math.max(deepest, d.build); } else breathHeld = Math.max(0, breathHeld - dt);
      if (d.dropNow) breathHeld = 0;
      const inBuild = breathHeld > 0; if (!inBuild) deepest = 0;
      building = inBuild ? Math.min(2, building + dt) : d.dropNow ? 0 : Math.max(0, building - dt * 1.5);
      const shut = ease(building / 2) * (0.84 + 0.16 * sat(deepest));
      if (d.dropNow) { wide = 1; fast = 1; } wide *= Math.exp(-dt / (inBuild ? 0.8 : 9)); fast *= Math.exp(-dt / 1.2);
      const rest = mix(0.34 + 0.16 * level, 0.26 + 0.05 * Math.sin(time * 0.33), d.calm), to = mix(mix(rest, 0.03, shut), 1, wide);
      spring(ap, to, mix(inBuild ? 4 : 1.1, 9, sat(fast * 1.5)), dt); ap.x = sat(ap.x);
      // The sun: drifts when calm, turns low and quicker through a build; a drop brings it round on to the water.
      const drift = 0.5 + 0.34 * Math.sin(time * 0.045 + 0.6);
      spring(sp, mix(mix(drift, 0, shut), 0.94, ease(wide * 1.3)), mix(0.4, 1.9, Math.max(sat(fast), 0.6 * shut)), dt);
      // Eyes get used to the dark, and take a moment to get used to the light again.
      eye += (1 - ease(sat((to - 0.1) / 0.45)) - eye) * follow(dt, 0.7);
      bass += (d.bass - bass) * follow(dt, 0.7); breath = 0.5 + 0.5 * Math.sin(time * 0.52);

      // Rings: strong hits only, well apart (further apart the busier the song), and one at a drop.
      sinceRing += dt; for (let i = 0; i < RINGS; i++) { rings[i * 4 + 2] += dt; if (rings[i * 4 + 2] > 7) rings[i * 4 + 3] = 0; }
      if (g) {
        const gap = 1.6 + 1.5 * sat((kRate - 1) / 1.2) + 1.5 * (1 - level);
        if (d.dropNow) ring(g, 0.05); else if (d.kicksNow && sinceRing > gap && d.kick > Math.max(0.6, kMean * 1.04) && d.build < 0.3) ring(g, 0.017 + 0.012 * d.kick);
      }

      // Rooms: on with a drop (straight from the dark a build ends in), else with a breakdown or after a while, by
      // way of darkness.
      held += dt; wasBuild = Math.max(d.build, wasBuild * Math.exp(-dt / 0.8));
      if (auto && next < 0 && dip <= 0) {
        if (d.dropNow && held > 18 && wasBuild > 0.5 && nextRoom() !== cur) { const n = nextRoom(); enter(n, rooms[n]!.r.shots.findIndex((s) => s.hero)); }
        else if ((d.breakdownNow && held > 20) || (held > 42 && d.build < 0.05)) next = nextRoom();
        if (next === cur) { next = -1; held = 0; }
      }
      if (next >= 0) { if (rooms[next] || dip < 1) dip = Math.min(1, dip + dt / 0.8); if (dip >= 1 && rooms[next]) { const n = rooms[next]!; enter(next, opening(n)); next = -1; } }
      else dip = Math.max(0, dip - dt / 1.3);

      const h = rooms[cur];
      blink = 1; if (h && !h.dir.shotName.includes('→')) how = '';
      // A drop after a build comes out of the dark, so the camera can be somewhere else at once: the room's big shot.
      if (h && d.dropNow && wasBuild > 0.5 && held > 6 && h.dir.pinned === null) h.dir.go(h.r.shots.findIndex((s) => s.hero), true);
      if (h) h.dir.auto = !d.dropNow && next < 0;
      if (h) cam = h.dir.update({ dt, energy: level, kick: d.kicksNow ? d.kick : 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: d.build });
    },
    render(ctx: StyleContext) {
      const pal = ctx.palette, g = rooms[cur], w = ctx.width, h = ctx.height; lastPal = pal;
      if (thumbQ.length) drawThumb(thumbQ.shift()!);
      Object.assign(ctx.post, { exposure: 1, bloom: 0, vignette: 0.2, grain: 0.03, tonemap: 'none', flash: 0 });
      if (!g || !cam) { ctx.bindScene(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (!frame || frame.W !== w || frame.H !== h || frame.q !== quality.level) { freeFrame(frame); frame = makeFrame(w, h, quality.level); }
      const d = drive, on = ease(1 - dip) * blink, fade = 0.6 + 0.4 * d.fade, deep = 1 + 0.16 * (bass - 0.5) + 0.07 * (breath - 0.5) * (1 + d.calm);
      picture(frame, g, cam, {
        open: ap.x * on, s: sp.x, swell: 0.12 + 0.88 * bass * (1 - 0.6 * d.calm), dim: on * fade, eye, rings, time,
        sun: (0.7 + 0.3 * level - 0.12 * d.calm) * deep * (1 + 1.1 * kE) * (1 + 0.45 * wide), sky: (0.75 + 0.25 * level) * deep * (1 + 0.7 * kE) * (1 + 0.4 * wide), cut: 1.6 * cE,
      }, pal, () => ctx.bindScene());
    },
    setQuality(q) { quality = q; },
    setOption(key, v) { if (key === 'palMix') palMix = v; },
    scenes: () => scenes,
    dispose() {
      dead = true;
      for (const q of thumbQ) q.done(null);
      freeFrame(frame); freeFrame(thumbF); deleteTarget(gl, thumbO);
      for (const g of rooms) if (g) { gl.deleteVertexArray(g.vao); g.buf.forEach((b) => gl.deleteBuffer(b)); for (const t of [g.lA, g.lB, g.csm]) gl.deleteTexture(t); }
      for (const t of [...Object.values(mats), net, rip, smT]) gl.deleteTexture(t);
      gl.deleteFramebuffer(netFb); gl.deleteFramebuffer(smFb); gl.deleteVertexArray(sheet); gl.deleteVertexArray(none); gl.deleteBuffer(sheetB);
      for (const p of Object.values(P)) gl.deleteProgram(p.prog);
      for (const p of perQ.values()) for (const x of Object.values(p)) gl.deleteProgram(x.prog);
    },
  };
}
