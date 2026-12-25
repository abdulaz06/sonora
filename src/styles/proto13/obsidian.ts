/**
 * Obsidian (1.3, D144): a standing stone of volcanic glass with a heart of fire, in a black studio.
 *
 * It is broken into some sixty pieces (obsidian-cut.ts) that fit without a gap. All that light has to get out by is the cracks.
 *   kick        a blow from one side: the pieces there jump apart and fall back, and blades of light stand out of the cracks
 *   bass        how far it stays open
 *   melody      four voices: each pushes its own pieces out, like keys
 *   snare       half the stone turns on the other half, a quarter turn, heavy and quick; a studio flash from a new side
 *   hats        the worn edges glint
 *   build       it solves itself: every turn it has made is undone, faster and faster, the cracks close and the light is shut in
 *   drop        it bursts; the pieces slow down in the air and hang there round the heart, then join in a wheel while the song is at its height
 *   breakdown   whole again, and still: a black stone, the lamps gliding over it, a thread of light in its seams; then it breathes
 * All of it is worked out from the time, not from the frame, so it moves the same on every screen.
 */
import { createRng, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { createTarget, deleteTarget, makeProgram, setUniforms, type Program, type Target } from '../shared/gl';
import { Drive, rgb } from './drive';
import { viewProj } from './mesh';
import { Drums, Melody } from './oculus-music';
import { breakStone, heartStone, mesh, STRIDE } from './obsidian-cut';
import { CHIP_F, CHIP_V, DEPTH_F, FULL_V, HAZE_F, HEART_F, LAMPS, LANTERN_F, PIECE_F, PIECE_V, PIECES, SHOW_F, SOFT_F, STAGE_F } from './obsidian-glsl';

// ── Tuning ──────────────────────────────────────────────────────
/** Real work per quality: edge samples, size, the floor's mirror, the lantern, the haze (its size and looks), whether pieces mirror each other, whether light goes through them, splinters. */
const Q: Record<QualityParams['name'], { ms: number; px: number; max: number; ref: number; lan: number; haze: number; steps: number; trace: boolean; glass: boolean; chips: number }> = {
  ultra: { ms: 4, px: 1, max: 99, ref: 0.75, lan: 512, haze: 0.5, steps: 64, trace: true, glass: true, chips: 900 },
  high: { ms: 4, px: 1, max: 99, ref: 0.5, lan: 384, haze: 0.5, steps: 40, trace: true, glass: true, chips: 700 },
  medium: { ms: 4, px: 0.9, max: 1.7, ref: 0.35, lan: 224, haze: 0.33, steps: 20, trace: true, glass: true, chips: 420 },
  low: { ms: 2, px: 0.75, max: 1.6, ref: 0.25, lan: 144, haze: 0.25, steps: 14, trace: false, glass: false, chips: 220 },
};
/** Where its middle hangs; how long a drop's pieces hang; how wide the wheel is; how long that lasts at most (s). */
const AT = 2.75, HANG = 2.3, WHEEL = [2.15, 3.55] as const, LONG = 15;
/** The glass: how fast it swallows light (per metre), how much its thin layers shine. */
const STONES: { sigma: Vec3; sheen: number; tint?: boolean }[] = [{ sigma: [15, 18, 21], sheen: 0.05 }, { sigma: [15, 18, 21], sheen: 0.34 }, { sigma: [1.9, 2.1, 2.3], sheen: 0.03 }, { sigma: [3.4, 3.4, 3.4], sheen: 0.04, tint: true }];
const QUARTER = Math.PI / 2, NEAR = 0.05, FAR = 60;

const sat = (x: number): number => Math.min(1, Math.max(0, x)), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const step = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const follow = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
interface S1 { x: number; v: number }
const spring = (s: S1, to: number, w: number, dt: number): void => { const d = s.x - to, b = s.v + w * d, e = Math.exp(-w * dt); s.x = to + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; };
type Quat = [number, number, number, number];
const qmul = (a: Quat, b: Quat): Quat => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q: Quat, v: Vec3): Vec3 => { const [x, y, z, w] = q, a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2]; return [v[0] + 2 * (y * c - z * b), v[1] + 2 * (z * a - x * c), v[2] + 2 * (x * b - y * a)]; };
const qaxis = (a: Vec3, t: number): Quat => { const s = Math.sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)]; };
const qnorm = (q: Quat): Quat => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const slerp = (a: Quat, b: Quat, k: number): Quat => { if (k <= 0) return a; let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } if (d > 0.9995) return qnorm([0, 1, 2, 3].map((i) => mix(a[i], b[i] * s, k)) as Quat); const o = Math.acos(d), i = Math.sin(o), x = Math.sin((1 - k) * o) / i, y = (Math.sin(k * o) / i) * s; return [0, 1, 2, 3].map((j) => a[j] * x + b[j] * y) as Quat; };
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The shortest turn that takes a to b. */
const arc = (a: Vec3, b: Vec3): Quat => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (d < -0.9995) return [0, 0, 1, 0]; return qnorm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + d]); };
const V = (x: number, y: number, z: number): Vec3 => [x, y, z], DEG = Math.PI / 180;

/** The camera's moves: each a path that never ends. `wide` (0 to 1): how much room the pieces take now; it keeps clear of them. */
function shots(wide: () => number): Shot[] {
  const orbit = (a: number, d: number, y: number, look: number, fov: number, roll = 0, side = 0): Cam => { const k = d * (1 + 0.42 * wide()); return { eye: V(Math.sin(a) * k, y, Math.cos(a) * k), target: V(Math.cos(a) * side, look, -Math.sin(a) * side), roll, fov: fov * DEG }; };
  return [
    { name: 'round', label: 'Round the stone', thumbAt: 3, hold: [12, 18], weight: 1.3, at: (t) => orbit(0.4 + t * 0.12, 6.6 + 0.6 * Math.sin(t * 0.19), 2.2 + 1.3 * Math.sin(t * 0.15), AT, 42, 0.05 * Math.sin(t * 0.2)) },
    { name: 'low', label: 'From the floor', thumbAt: 6, hold: [11, 16], hero: true, at: (t) => orbit(2.2 - t * 0.11, 5.6 + 0.5 * Math.sin(t * 0.17), 0.42 + 0.2 * Math.sin(t * 0.13), AT + 0.1, 50, 0.08 * Math.sin(t * 0.23)) },
    { name: 'studio', label: 'The whole studio', thumbAt: 5, hold: [12, 20], weight: 1.2, calm: true, at: (t) => orbit(-0.6 + t * 0.05, 10.6 + 0.8 * Math.sin(t * 0.1), 1.5 + 0.5 * Math.sin(t * 0.12), AT - 0.55, 40) },
    { name: 'along', label: 'Along the glass', thumbAt: 4, hold: [9, 13], weight: 0.9, at: (t) => orbit(1.1 + t * 0.10, 3.35 + 0.25 * Math.sin(t * 0.21), AT + 1.05 * Math.sin(t * 0.16), AT + 0.75 * Math.sin(t * 0.16 + 0.35), 40, 0.12 * Math.sin(t * 0.13), 0.35) },
    { name: 'above', label: 'Over the top', thumbAt: 7, hold: [10, 14], weight: 0.8, at: (t) => { const c = orbit(t * 0.09, 3.9 + 0.7 * Math.sin(t * 0.14), 7.2 + 0.8 * Math.sin(t * 0.11), AT - 0.9, 46, 0.10 * Math.sin(t * 0.12)); return c; } },
    { name: 'swoop', label: 'Down and round', thumbAt: 9, hold: [18, 26], weight: 1.1, start: 0, at: (t) => { const k = 0.5 + 0.5 * Math.cos(t * 0.23); return orbit(3 + t * 0.16 - 0.5 * Math.sin(t * 0.23), 4.7 + 4.6 * k, 0.6 + 5.4 * k ** 1.7, AT - 0.5 * k, mix(52, 40, k), 0.13 * Math.sin(t * 0.23)); } },
    { name: 'against', label: 'Against the light', thumbAt: 5, hold: [12, 18], calm: true, at: (t) => orbit(-2 - t * 0.045, 8.0 + 0.5 * Math.sin(t * 0.09), 1.9 + 0.3 * Math.sin(t * 0.11), AT, 34) },
  ];
}

interface Turn { axis: number; side: number; ang: number; t: number; dur: number; ids: number[]; undo: boolean }

export function createObsidianStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps, rng = createRng(deps.seed ^ 0x0b51d), drive = new Drive(), mel = new Melody(), drums = new Drums();
  let quality = deps.quality, time = 0;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

  // ── The stone (always the same one: it was picked) ──
  const cutRng = createRng(11), stone = breakStone(cutRng), pieces = stone.pieces, N = pieces.length, heart = heartStone(cutRng), M = mesh([...pieces, heart], stone.planes, cutRng);
  if (N + 1 > PIECES) throw new Error('too many pieces');
  const own = pieces.map(() => rng()), tumbleAxis = pieces.map(() => unit([rng() - 0.5, rng() - 0.5, rng() - 0.5]));
  /** Each piece's place in the wheels: the small ones in an inner ring, the big ones in an outer; round it in the order they lie. It still points at the heart. */
  const inner = new Set(pieces.map((p, i) => ({ i, r: p.r })).sort((a, b) => a.r - b.r).slice(0, Math.round(N * 0.42)).map((x) => x.i));
  const wheel = ((): Quat[] => {
    const q: Quat[] = new Array(N);
    for (const ring of [true, false]) { const order = pieces.map((p, i) => ({ i, a: Math.atan2(p.way[2], p.way[0]) })).filter((x) => inner.has(x.i) === ring).sort((a, b) => a.a - b.a); order.forEach(({ i }, k) => { const a = (k / order.length) * Math.PI * 2 - Math.PI, el = (own[i] - 0.5) * 0.07; q[i] = arc(pieces[i].way, [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]); }); } return q;
  })();

  const programs = new Map<string, { piece: Program; lantern: Program; haze: Program }>();
  const forQ = (n: QualityParams['name']): { piece: Program; lantern: Program; haze: Program } => {
    const q = Q[n], k = n; let p = programs.get(k); if (!p) { const d = `#define COUNT ${N}${q.trace ? '\n#define TRACE' : ''}${q.glass ? '\n#define GLASS' : ''}\n#define STEPS ${q.steps}${q.trace ? '\n#define MIRROR' : ''}`; p = { piece: makeProgram(gl, PIECE_V, PIECE_F, d), lantern: makeProgram(gl, FULL_V, LANTERN_F, d), haze: makeProgram(gl, FULL_V, HAZE_F, d) }; programs.set(k, p); } return p;
  };
  const cd = `#define COUNT ${N}`, plain = makeProgram(gl, PIECE_V, PIECE_F, cd), depthP = makeProgram(gl, PIECE_V, DEPTH_F, cd), heartP = makeProgram(gl, PIECE_V, HEART_F, cd), chipP = makeProgram(gl, CHIP_V, CHIP_F), stage = makeProgram(gl, FULL_V, STAGE_F), soft = makeProgram(gl, FULL_V, SOFT_F), showP = makeProgram(gl, FULL_V, SHOW_F);

  // ── Meshes and textures ──
  const buf = (target: number, d: ArrayBufferView): WebGLBuffer => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); gl.bufferData(target, d, gl.STATIC_DRAW); return b; };
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); const vb = buf(gl.ARRAY_BUFFER, M.v), ib = buf(gl.ELEMENT_ARRAY_BUFFER, M.i); [[3, 0], [3, 3], [4, 6]].forEach(([n, o], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, STRIDE * 4, o * 4); });
  const chipVao = gl.createVertexArray()!; gl.bindVertexArray(chipVao);
  const chipMesh = ((): Float32Array => { const p: Vec3[] = [[1, 0, 0], [-0.4, 0.5, 0.1], [-0.6, -0.5, -0.1], [0, 0.05, 1], [0.1, 0, -1]], f = [[0, 1, 3], [1, 2, 3], [2, 0, 3], [1, 0, 4], [2, 1, 4], [0, 2, 4]]; return new Float32Array(f.flatMap((t) => t.flatMap((i) => p[i]))); })();
  const chipB = buf(gl.ARRAY_BUFFER, chipMesh); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const CHIPS = 900, chipI = ((): Float32Array => { const d = new Float32Array(CHIPS * 8); for (let i = 0; i < CHIPS; i++) { const w = unit([rng() * 2 - 1, (rng() * 2 - 1) * 1.1, rng() * 2 - 1]); d.set([...w, i % 6, rng(), rng(), rng(), rng()], i * 8); } return d; })(), chipIB = buf(gl.ARRAY_BUFFER, chipI);
  [1, 2].forEach((k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, (k - 1) * 16); gl.vertexAttribDivisor(k, 1); });
  const empty = gl.createVertexArray()!; gl.bindVertexArray(null);
  const tex = (w: number, h: number, d: Float32Array): WebGLTexture => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const data = new Float32Array(PIECES * 4 * 4), shT = tex(PIECES, 4, data), faceT = tex(M.count, 3, M.faces);
  [...pieces, heart].forEach((p, i) => { data.set([0, 0, 0, p.r], i * 4); data.set([0, 0, 0, 1], (PIECES + i) * 4); data.set([M.first[i], M.first[i + 1] - M.first[i], 0, 0], (2 * PIECES + i) * 4); data.set([...p.mid, 0], (3 * PIECES + i) * 4); });
  let lantern: Target | null = null;
  function lanternFor(n: number): Target {
    if (lantern && lantern.w === n) return lantern; deleteTarget(gl, lantern); lantern = createTarget(gl, n, n, { internal: gl.RG16F, format: gl.RG }); gl.bindTexture(gl.TEXTURE_2D, lantern.tex[0]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); return lantern;
  }

  // ── Pictures ──
  interface Frame { w: number; h: number; key: string; fb: WebGLFramebuffer; rb: WebGLRenderbuffer[]; out: Target; ref: Target; refD: WebGLRenderbuffer; haze: Target[]; hz: WebGLFramebuffer; hzD: WebGLTexture }
  let frame: Frame | null = null, small: Frame | null = null;
  function freeFrame(f: Frame | null): void { if (!f) return; gl.deleteFramebuffer(f.fb); gl.deleteFramebuffer(f.hz); f.rb.forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteRenderbuffer(f.refD); gl.deleteTexture(f.hzD); [f.out, f.ref, ...f.haze].forEach((t) => deleteTarget(gl, t)); }
  function makeFrame(w: number, h: number, q: (typeof Q)['high'], key: string): Frame {
    const fb = gl.createFramebuffer()!, rb = [gl.createRenderbuffer()!, gl.createRenderbuffer()!], n = Math.min(q.ms, gl.getParameter(gl.MAX_SAMPLES) as number); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]);
    const a = Math.max(16, Math.round(w * q.ref)), b = Math.max(16, Math.round(h * q.ref)), ref = createTarget(gl, a, b, { internal: gl.RGBA16F }); gl.bindTexture(gl.TEXTURE_2D, ref.tex[0]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
    const refD = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, refD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, ref.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, refD);
    const c = Math.max(16, Math.round(w * q.haze)), d = Math.max(16, Math.round(h * q.haze)), hzD = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, hzD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, c, d, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const hz = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, hz); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, hzD, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { w, h, key, fb, rb, out: createTarget(gl, w, h, { internal: gl.RGBA16F }), ref, refD, haze: [createTarget(gl, c, d, { internal: gl.RGBA16F }), createTarget(gl, c, d, { internal: gl.RGBA16F })], hz, hzD };
  }

  // ── What moves ──
  const wide: S1 = { x: 0, v: 0 }, director = new Director(shots(() => wide.x), rng, [0, AT, 0], { blend: 5, heroBlend: 2.0, reactive: true, punch: 0, surge: 0.7, dropRoll: 0.6 });
  const pin = params?.get('camShot'); if (pin) { const i = director.shots.findIndex((s) => s.name === pin); if (i >= 0) director.pinned = i; }
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  /** How each piece has been turned by the puzzle's moves; what those were, so it can undo them. */
  const G: Quat[] = pieces.map(() => [0, 0, 0, 1]), done: { axis: number; side: number; ang: number }[] = []; let turning: Turn | null = null, sinceTurn = 9, snares = 0;
  const push: S1[] = pieces.map(() => ({ x: 0, v: 0 })), join: S1[] = pieces.map(() => ({ x: 0, v: 0 })), tumble: S1[] = pieces.map(() => ({ x: 0, v: 0 })), spun = pieces.map(() => 0), keys = pieces.map(() => 0);
  let form: 'whole' | 'burst' | 'wheel' = 'whole', formT = 99, wheelAt = 0;
  const hits: { t: number; k: number; d: Vec3; a: number }[] = [], blow = new Float32Array(24), blowDir = new Float32Array(24); for (let i = 0; i < 6; i++) blow[i * 4] = -99; let blowAt = 0;
  let level = 0.4, bass = 0.4, calm = 0, wound = 0, strong = 0.4, fire = 0, heat = 0.3, flashT = 0, flash = 0, glint = 0, yaw = 0.6, rate = 0.1, lampAz = 0, lampOff = 0, flashAz = 1, kicks = 0, kind = 0, palMix = 0.8, fadeIn = 0;
  const bob: S1 = { x: 0, v: 0 }, leanX: S1 = { x: 0, v: 0 }, leanZ: S1 = { x: 0, v: 0 }, lc = new Float32Array(LAMPS * 4), lu = new Float32Array(LAMPS * 4), lv = new Float32Array(LAMPS * 4), lamps = new Float32Array(LAMPS);
  let last: { p: StyleContext['palette']; fade: number } | null = null, order: number[] = pieces.map((_, i) => i); const stir: Vec3 = [0, AT, 0];
  const thumbs: { cam: Cam; w: number; h: number; done: (u: string | null) => void }[] = [];

  function throwChips(from: Vec3, k: number, share: number, all = false): void { for (let n = all ? 6 : 1; n > 0; n--) { blow.set([time, k, share, 0], blowAt * 4); blowDir.set([...from, all ? 0 : 1.1], blowAt * 4); blowAt = (blowAt + 1) % 6; } }
  /** Half the stone turns on the other half. */
  function startTurn(axis: number, side: number, ang: number, dur: number, undo: boolean): void {
    const ids: number[] = []; pieces.forEach((p, i) => { if (qrot(G[i], p.way)[axis] * side > 0) ids.push(i); }); turning = { axis, side, ang, t: 0, dur, ids, undo };
  }
  function endTurn(): void { if (!turning) return; const q = qaxis([turning.axis === 0 ? 1 : 0, turning.axis === 1 ? 1 : 0, turning.axis === 2 ? 1 : 0], turning.ang); for (const i of turning.ids) G[i] = qnorm(qmul(q, G[i])); if (!turning.undo) done.push({ axis: turning.axis, side: turning.side, ang: turning.ang }); turning = null; sinceTurn = 0; }
  /** Undo the last turn. */
  function solve(dur: number): void { const m = done.pop(); if (m) startTurn(m.axis, m.side, -m.ang, dur, true); }

  function place(dt: number): void {
    // The stone as a whole: a slow turn, a lean, and it gives a little under a blow.
    const S = qmul(qaxis([0, 1, 0], yaw), qmul(qaxis([1, 0, 0], 0.10 * Math.sin(time * 0.21) + leanX.x), qaxis([0, 0, 1], 0.12 + 0.07 * Math.sin(time * 0.17 + 1) + leanZ.x))), c: Vec3 = [stir[0], AT + bob.x + 0.05 * Math.sin(time * 0.5), stir[2]];
    let q: Quat | null = null; if (turning) { const k = sat(turning.t / turning.dur), e = k < 1 ? 1 - Math.pow(1 - k, 3) * (1 + 3 * k * (1 - 0.25 * k)) : 1; q = qaxis([turning.axis === 0 ? 1 : 0, turning.axis === 1 ? 1 : 0, turning.axis === 2 ? 1 : 0], turning.ang * e); }
    const turned = new Set(turning?.ids ?? []), W = [qmul(qaxis([0.8, 0, 0.6], 0.42), qaxis([0, 1, 0], wheelAt)), qmul(qaxis([-0.5, 0, 0.86], 0.62 + 0.1 * Math.sin(time * 0.2)), qaxis([0, 1, 0], -1.6 * wheelAt))], b = camBasis(cam);
    pieces.forEach((p, i) => {
      const g = q && turned.has(i) ? qmul(q, G[i]) : G[i], k = step(0, 1, join[i].x), Qf = slerp(g, qmul(W[inner.has(i) ? 1 : 0], wheel[i]), k); let h = 0;
      const dirNow = qrot(g, p.way);
      for (const x of hits) { const t = time - x.t - 0.030 * (1 - (dirNow[0] * x.d[0] + dirNow[1] * x.d[1] + dirNow[2] * x.d[2])); if (t > 0 && t < 1.6) h += x.k * (0.22 + 0.78 * sat(0.15 + 0.85 * (dirNow[0] * x.d[0] + dirNow[1] * x.d[1] + dirNow[2] * x.d[2]))) * (1 - Math.exp(-t / 0.024)) * Math.exp(-t / 0.17); }
      // In the wheels a blow runs round: out from where it fell, both ways, in half a second.
      if (k > 0.3) { const a = Math.atan2(dirNow[2], dirNow[0]); let r = 0; for (const x of hits) { const t = time - x.t - Math.abs(Math.atan2(Math.sin(a - x.a), Math.cos(a - x.a))) * 0.15; if (t > 0 && t < 1.6) r += x.k * (1 - Math.exp(-t / 0.018)) * Math.exp(-t / 0.15); } h = mix(h, r * 1.7, k); }
      const out = Math.max(0, push[i].x) + (h * (0.36 + 0.24 * own[i]) + keys[i]) * (p.outer ? 1.3 : 1) * (form === 'whole' ? 1 : 0.8), at = qrot(Qf, [p.mid[0] + p.way[0] * out, p.mid[1] + p.way[1] * out, p.mid[2] + p.way[2] * out]), w = qrot(S, at), pos: Vec3 = [c[0] + w[0], c[1] + w[1], c[2] + w[2]];
      // Never into the floor, never into the lens: it goes round.
      const low = 0.06 + 0.55 * p.r; if (pos[1] < low + 0.3) pos[1] = low + 0.3 * Math.exp((pos[1] - low - 0.3) / 0.3);
      const e: Vec3 = [pos[0] - cam.eye[0], pos[1] - cam.eye[1], pos[2] - cam.eye[2]], a = e[0] * b.fwd[0] + e[1] * b.fwd[1] + e[2] * b.fwd[2], s: Vec3 = [e[0] - b.fwd[0] * a, e[1] - b.fwd[1] * a, e[2] - b.fwd[2] * a], r = Math.hypot(...s) || 1e-3, room = (0.5 + p.r) * step(2.4, 1.2, a) * step(-1.5, -0.3, a); if (r < room && form !== 'whole') { const f = (room - r) / r; for (let j = 0; j < 3; j++) pos[j] += s[j] * f; }
      const Qw = qmul(S, qmul(Qf, qaxis(tumbleAxis[i], tumble[i].x)));
      data[i * 4] = pos[0]; data[i * 4 + 1] = pos[1]; data[i * 4 + 2] = pos[2]; data.set(Qw, (PIECES + i) * 4); data[(2 * PIECES + i) * 4 + 2] = out; data[(2 * PIECES + i) * 4 + 3] = keys[i] * 6;
    });
    data[N * 4] = c[0]; data[N * 4 + 1] = c[1]; data[N * 4 + 2] = c[2]; data.set(qmul(S, qaxis(unit([0.3, 1, 0.2]), time * 0.3)), (PIECES + N) * 4); void dt;
    gl.bindTexture(gl.TEXTURE_2D, shT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PIECES, 4, gl.RGBA, gl.FLOAT, data);
  }
  /** The lamps stand where a photographer would put them: round what the camera looks at, a little ahead of it, always moving slowly. */
  function light(c: Cam): void {
    const cy = Math.cos(lampAz), sy = Math.sin(lampAz), put = (i: number, az: number, d: number, y: number, wd: number, hg: number, tip: number, lev: number, hue: number, sf: number): void => {
      const a = az, C: Vec3 = [Math.sin(a) * d, y, Math.cos(a) * d], f = unit([-C[0], (AT - y) * tip, -C[2]]), r = unit([f[2], 0, -f[0]]), u: Vec3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; lc.set([...C, lev], i * 4); lu.set([r[0] * wd, r[1] * wd, r[2] * wd, hue], i * 4); lv.set([u[0] * hg, u[1] * hg, u[2] * hg, sf], i * 4);
    };
    void cy; void sy; void c; const t = time, A = lampAz + lampOff;
    // Two long bars overhead, a tall one either side, a broad soft one behind for the outline; the flash.
    const bar = (i: number, off: number, lev: number, hue: number, wd: number): void => { const a = A + 0.5 + 0.22 * Math.sin(t * 0.11), x = unit([Math.cos(a), 0, -Math.sin(a)]), z: Vec3 = [Math.sin(a), 0, Math.cos(a)]; lc.set([z[0] * off, 8.6, z[2] * off, lev], i * 4); lu.set([x[0] * 5.2, 0, x[2] * 5.2, hue], i * 4); lv.set([z[0] * wd, 0, z[2] * wd, 0.10], i * 4); };
    bar(0, 2.1 + 1.4 * Math.sin(t * 0.13), lamps[0], 0.1, 1.0); bar(1, -1.3 + 1.6 * Math.sin(t * 0.09 + 2), lamps[1], 0.35, 0.34);
    put(2, A + 1.15 + 0.35 * Math.sin(t * 0.10), 7.5, 3.4, 0.95, 3.6, 0.4, lamps[2], 0.0, 0.10); put(3, A - 1.45 + 0.35 * Math.sin(t * 0.083 + 1), 8.2, 3.0, 0.50, 3.4, 0.4, lamps[3], 0.75, 0.10);
    put(4, A + Math.PI + 0.55 * Math.sin(t * 0.07), 9.5, 4.2, 2.6, 2.0, 1, lamps[4], 0.45, 0.30); put(5, A + flashAz, 6.5, 3.2, 0.7, 2.6, 0.6, lamps[5], 0.0, 0.12);
  }

  const white = (c: number[], k: number): number[] => c.map((v) => mix(1, v / Math.max(...c, 0.05), k));
  function draw(f: Frame, c: Cam, p: StyleContext['palette'], q: (typeof Q)['high'], prog: { piece: Program; lantern: Program; haze: Program }): void {
    const b = camBasis(c), ty = Math.tan(c.fov / 2), tx = ty * (f.w / f.h), vp = viewProj(c.eye as Vec3, c.target as Vec3, c.fov, f.w / f.h, NEAR, FAR);
    if (Math.abs(c.roll) > 1e-4) { const s = Math.sin(c.roll), k = Math.cos(c.roll), A = f.w / f.h; for (let j = 0; j < 4; j++) { const x = vp[j * 4] * A, y = vp[j * 4 + 1]; vp[j * 4] = (x * k + y * s) / A; vp[j * 4 + 1] = y * k - x * s; } }
    const acc = white(rgb(p.accent), 0.35 + 0.65 * palMix), hi = white(rgb(p.highlight), 0.45 * palMix), sec = white(rgb(p.secondary), 0.9 * palMix), prim = white(rgb(p.primary), palMix), stoneK = STONES[kind], hp: number[] = [data[N * 4], data[N * 4 + 1], data[N * 4 + 2], 0.20];
    // (Close to the heart the eye closes a little: its light would fill the picture.)
    const near = sat((Math.hypot(c.eye[0] - hp[0], c.eye[1] - hp[1], c.eye[2] - hp[2]) - 1.2) / 4.2), seen = heat * mix(0.5, 1, near);
    const sigma = stoneK.tint ? prim.map((v, i) => stoneK.sigma[i] * (1.18 - 1.06 * v ** 0.7)) : stoneK.sigma, lan = lanternFor(q.lan);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    // What the heart sees.
    gl.bindVertexArray(empty); gl.bindFramebuffer(gl.FRAMEBUFFER, lan.fb); gl.viewport(0, 0, lan.w, lan.h); gl.useProgram(prog.lantern.prog); setUniforms(gl, prog.lantern, { u_sh: shT, u_face: faceT, u_heart: hp }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, lan.tex[0]); gl.generateMipmap(gl.TEXTURE_2D);
    const common = { u_vp: vp, u_sh: shT, u_face: faceT, u_lan: lan.tex[0], u_heart: hp, u_lc: lc, u_lu: lu, u_lv: lv, u_white: hi, u_tone: sec, u_glow: acc.map((v) => v * seen), u_far: acc.map((v, i) => mix(v, sec[i], 0.65) * seen), u_wall: prim.map((v) => v * (0.5 + 0.5 * level + 0.9 * flash)), u_px: (2 * ty) / f.h, u_time: time, u_glint: glint, u_sky: 1.5 * (1 - 0.8 * wound * wound), u_sigma: sigma, u_sheen: stoneK.sheen, u_pal: [...prim, ...acc, ...sec, ...hi], u_blow: blow, u_blowDir: blowDir };
    const chips = Math.min(CHIPS, q.chips), all = M.from[N], big = 0.9 + 0.75 * sat(wide.x), grow = [big, big * (1 + 0.55 * sat(wide.x)), big];
    const things = (mirror: boolean): void => {
      const eye = mirror ? [c.eye[0], -c.eye[1], c.eye[2]] : c.eye, m = { ...common, u_mirror: mirror ? -1 : 1, u_eye: eye }, pr = mirror ? plain : prog.piece; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(mirror ? gl.CW : gl.CCW);
      gl.bindVertexArray(vao); gl.useProgram(pr.prog); setUniforms(gl, pr, { ...m, u_grow: [1, 1, 1] }); if (mirror) gl.drawElements(gl.TRIANGLES, all, gl.UNSIGNED_INT, 0); else for (const i of order) gl.drawElements(gl.TRIANGLES, M.from[i + 1] - M.from[i], gl.UNSIGNED_INT, M.from[i] * 4);
      gl.useProgram(heartP.prog); setUniforms(gl, heartP, { ...m, u_grow: grow }); gl.drawElements(gl.TRIANGLES, M.from[N + 1] - all, gl.UNSIGNED_INT, all * 4); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(chipVao); gl.useProgram(chipP.prog); setUniforms(gl, chipP, m); gl.drawArraysInstanced(gl.TRIANGLES, 0, chipMesh.length / 3, chips); gl.frontFace(gl.CCW);
    };
    // The floor's mirror; then the picture.
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.ref.fb); gl.viewport(0, 0, f.ref.w, f.ref.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(true); gl.bindTexture(gl.TEXTURE_2D, f.ref.tex[0]); gl.generateMipmap(gl.TEXTURE_2D);
    order = pieces.map((_, i) => i).sort((x, y) => { const d = (i: number): number => (data[i * 4] - c.eye[0]) ** 2 + (data[i * 4 + 1] - c.eye[1]) ** 2 + (data[i * 4 + 2] - c.eye[2]) ** 2; return d(x) - d(y); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.viewport(0, 0, f.w, f.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); things(false);
    const view = { u_eye: c.eye, u_fwd: b.fwd, u_right: b.right, u_up: b.up, u_tan: [tx, ty] };
    gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.useProgram(stage.prog); setUniforms(gl, stage, { ...common, ...view, u_res: [f.w, f.h], u_ref: f.ref.tex[0], u_refOn: 1, u_levels: Math.max(0, Math.log2(f.ref.h / 400)) + 0.3 }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.out.fb); gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // The haze.
    const [h0, h1] = f.haze; gl.bindFramebuffer(gl.FRAMEBUFFER, f.hz); gl.viewport(0, 0, h0.w, h0.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); gl.useProgram(depthP.prog); setUniforms(gl, depthP, { u_vp: vp, u_sh: shT, u_mirror: 1, u_grow: [1, 1, 1] }); gl.drawElements(gl.TRIANGLES, all, gl.UNSIGNED_INT, 0);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty); gl.bindFramebuffer(gl.FRAMEBUFFER, h0.fb); gl.useProgram(prog.haze.prog); setUniforms(gl, prog.haze, { ...common, ...view, u_depth: f.hzD, u_clip: [NEAR, FAR] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(soft.prog); for (const [from, to, d] of [[h0, h1, [1 / h0.w, 0]], [h1, h0, [0, 1 / h0.h]]] as [Target, Target, number[]][]) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); setUniforms(gl, soft, { u_t: from.tex[0], u_d: d }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindVertexArray(null);
  }
  const develop = (f: Frame): void => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(showP.prog); setUniforms(gl, showP, { u_t: f.out.tex[0], u_haze: f.haze[0].tex[0], u_k: mix(0.075, 0.030, sat(wide.x)) }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); };
  /** A picture of a scene for the picker. */
  function drawThumb(q: (typeof thumbs)[number]): void {
    if (!last || typeof document === 'undefined') { q.done(null); return; }
    if (!small || small.w !== q.w || small.h !== q.h) { freeFrame(small); small = makeFrame(q.w, q.h, Q.medium, 'thumb'); }
    draw(small, q.cam, last.p, Q[quality.name], forQ(quality.name)); const out = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, q.w, q.h); develop(small); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
    const px = new Uint8ClampedArray(q.w * q.h * 4); gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px); deleteTarget(gl, out);
    const cv = document.createElement('canvas'); cv.width = q.w; cv.height = q.h; const im = new ImageData(q.w, q.h); for (let y = 0; y < q.h; y++) im.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, (im.data[i + k] / 255) ** 0.8 * 290);
    cv.getContext('2d')!.putImageData(im, 0, 0); q.done(cv.toDataURL('image/jpeg', 0.86));
  }
  const scenes: SceneControl = {
    list: () => director.shots.map((x) => ({ id: x.name, label: x.label ?? x.name })), current: () => director.shots[director.current].name, auto: () => director.auto, still: () => director.still,
    set(o) { if (o.auto !== undefined) director.auto = o.auto; if (o.still !== undefined) { director.still = o.still; if (o.instant) director.settle(); } if (o.id !== undefined) { const i = director.shots.findIndex((x) => x.name === o.id); if (i >= 0) director.go(i, o.instant); } },
    thumb(id, w, h) { const s = director.shots.find((x) => x.name === id); return s ? new Promise((ok) => thumbs.push({ cam: s.at(s.thumbAt ?? 4, 0.5), w, h, done: ok })) : Promise.resolve(null); },
  };

  return {
    id: 'obsidian',
    scenes: () => scenes,
    setOption(key, v) { if (key === 'stone') kind = Math.round(sat(v / 3) * 3); if (key === 'palMix') palMix = sat(v); },
    update(ctx: StyleContext) {
      const dt = Math.min(ctx.dt, 0.1), d = drive; time += dt; d.update(ctx); mel.update(ctx.frame.spectrum_bars, ctx.analysisFrames); drums.update(ctx.frame.spectrum_bars, ctx.analysisFrames, d.kicksNow > 0, d.snaresNow > 0); if (d.dropNow) drums.start();
      level += (d.level - level) * follow(dt, 0.8); bass += (sat(d.bass) - bass) * follow(dt, d.bass > bass ? 0.06 : 0.25); calm += (d.calm - calm) * follow(dt, 1.2); strong += (mel.strong - strong) * follow(dt, 0.3); fadeIn = d.fade;
      const build = d.build > 0.01, beat = drums.on > 0.4; wound += ((build ? 0.25 + 0.75 * d.build : 0) - wound) * follow(dt, build ? 0.9 : 0.12); formT += dt; sinceTurn += dt;

      // A blow, from a side that shows.
      if (d.kicksNow) {
        kicks++; const b = camBasis(cam), a = kicks * 2.399963, s = (0.35 + 0.65 * d.kick) * mix(0.35, 1, drums.on), w = unit([0, 1, 2].map((j) => b.right[j] * Math.cos(a) * 0.9 + b.up[j] * Math.sin(a) * 0.8 - b.fwd[j] * 0.55) as Vec3), S = qmul(qaxis([0, 1, 0], yaw), qaxis([0, 0, 1], 0.12)), inv: Quat = [-S[0], -S[1], -S[2], S[3]];
        hits.push({ t: time, k: s * (build ? 1 - 0.75 * wound : 1), d: qrot(inv, w), a: rng() * 6.283 }); if (hits.length > 6) hits.shift(); fire = Math.max(fire, s); bob.v += 0.32 * s; leanX.v += w[2] * 0.22 * s; leanZ.v -= w[0] * 0.22 * s; if (s > 0.6 && form === 'whole' && !build) throwChips(w, 0.55 * s, 0.35);
      }
      while (hits.length && time - hits[0].t > 1.7) hits.shift();
      if (d.snaresNow) { snares++; flashT = Math.max(flashT, d.snare * mix(0.3, 1, drums.on)); flashAz = -1.9 + ((snares * 0.618034) % 1) * 3.8; }
      if (d.hatsNow) glint = Math.max(glint, d.hats); glint *= Math.exp(-dt / 0.07); fire *= Math.exp(-dt / 0.20); flashT *= Math.exp(-dt / 0.13); flash += (flashT - flash) * follow(dt, flashT > flash ? 0.014 : 0.004);

      // The puzzle: a turn on a snare; in a build it undoes them all, quicker and quicker, so that it is whole when the drop comes.
      if (turning) { turning.t += dt; if (turning.t >= turning.dur) endTurn(); }
      if (!turning && form !== 'burst') {
        if (build) { if (done.length) solve(Math.max(0.24, 0.85 - 0.65 * d.build)); else if (sinceTurn > mix(1.1, 0.32, d.build) && d.build < 0.93) startTurn(Math.floor(rng() * 3), rng() < 0.5 ? -1 : 1, (rng() < 0.5 ? -1 : 1) * QUARTER, Math.max(0.22, 0.6 - 0.4 * d.build), false); }
        else if (calm > 0.45 || !beat) { if (done.length && sinceTurn > 0.8) solve(2.6); }
        else if (d.snaresNow && beat && sinceTurn > 0.35 && form === 'whole') { if (done.length >= 5) solve(0.42); else { const a = Math.floor(rng() * 3), l = done[done.length - 1]; startTurn(l && l.axis === a ? (a + 1) % 3 : a, rng() < 0.5 ? -1 : 1, (rng() < 0.5 ? -1 : 1) * QUARTER, 0.42, false); } }
      }

      // What it is now: whole, burst, or a wheel.
      if (d.dropNow) { form = 'burst'; formT = 0; fire = 1.9; throwChips([0, 1, 0], 1.5, 1, true); pieces.forEach((_, i) => { spun[i] = (rng() < 0.5 ? -1 : 1) * (0.5 + 2.2 * rng()); }); bob.v += 0.6; }
      else if (form === 'burst' && formT > HANG) { form = level > 0.42 && calm < 0.4 && !build ? 'wheel' : 'whole'; formT = 0; }
      else if (form === 'wheel' && (formT > LONG || calm > 0.45 || build || level < 0.25)) { form = 'whole'; formT = 0; }
      if (form !== 'burst') for (let i = 0; i < N; i++) spun[i] = 0;
      wheelAt += dt * (0.18 + 0.42 * level); const hum = 0.018 * bass * level * (1 - wound) + 0.05 * (turning ? 1 : 0) + 0.004, breathe = calm * (1 - wound) * step(3, 9, formT) * (1 - 0.6 * (1 - fadeIn));
      pieces.forEach((p, i) => {
        const o = own[i], late = 0.55 * o, away = Math.hypot(...p.mid); let to: number, w: number, j = 0, wj = 2.4;
        if (form === 'burst') { to = (0.75 + 1.55 * o + 0.25 * p.outer) * (1 + 0.07 * formT); w = 8.5; j = 0; }
        else if (form === 'wheel') { to = formT > late ? WHEEL[inner.has(i) ? 0 : 1] - away + 0.10 * Math.sin(time * 0.9 + i) : push[i].x; w = 2.6; j = formT > late * 0.6 ? 1 : 0; wj = 2.1; }
        else { const back_ = formT > 0.7 + late || formT > 50; to = back_ ? hum * (0.5 + o) + breathe * (0.10 + 0.13 * (0.5 + 0.5 * Math.sin(time * 0.45 + o * 5))) + 0.012 * wound * wound * Math.sin(time * 41 + o * 60) : Math.max(push[i].x, 0.5); w = push[i].x > 0.35 ? 3.0 : 9; }
        spring(push[i], to, w, dt); spring(join[i], j, wj, dt); spring(tumble[i], spun[i], form === 'burst' ? 1.1 : 2.2, dt);
        const voice = mel.voices[i & 3], k = (i % 7 < 3 ? 1 : 0) * Math.max(0, voice) * 0.13 * (0.4 + 0.6 * strong) * (1 - wound); keys[i] += (k - keys[i]) * follow(dt, k > keys[i] ? 0.05 : 0.22);
      });
      spring(wide, form === 'whole' ? 0 : 1, form === 'burst' ? 3 : 1.4, dt);

      // The fire, and the lamps.
      // (A burst's flash swells over a tenth of a second instead of jumping: the whole picture lights up with it.)
      const f = d.fade, swell = form === 'burst' ? mix(0.12, 1, sat(formT / 0.10)) : 1, idle = 0.30 + 0.16 * Math.sin(time * 0.6), glow = (0.13 + 0.30 * bass * level + 2.9 * fire * swell * (0.4 + 0.6 * f) + 1.7 * wound * wound) * (1 - 0.45 * calm) * f + idle * (1 - f); const out = 1 - 0.55 * sat(wide.x); heat += (glow * 5.2 * out - heat) * follow(dt, glow * 5.2 * out > heat ? (form === 'burst' && formT < 0.4 ? 0.060 : 0.030) : 0.06);
      rate += (0.05 + 0.20 * level * (1 - 0.6 * calm) + 0.5 * wound * wound - rate) * follow(dt, 0.8); yaw += dt * rate; spring(bob, 0, 5, dt); spring(leanX, 0, 3.4, dt); spring(leanZ, 0, 3.4, dt);
      cam = director.update({ dt, energy: level, kick: 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: wound }); if (ctx.width < ctx.height) cam = { ...cam, fov: Math.min(1.75, cam.fov * 1.45) };
      { const az = Math.atan2(cam.eye[0], cam.eye[2]), e = Math.atan2(Math.sin(az - lampAz), Math.cos(az - lampAz)); lampAz += e * follow(dt, 1.8); lampOff = 0.5 * Math.sin(time * 0.05); }
      const vo = mel.voices, want = [11 + 5 * strong, 18 + 9 * Math.max(0, vo[2]), 14 + 7 * Math.max(0, vo[0]), 14 + 12 * Math.max(0, vo[1]), 6 + 4 * level + 8 * flash, 0]; for (let i = 0; i < LAMPS; i++) { const to = want[i] * (1 - 0.72 * wound * wound) * mix(0.8, 1, f); lamps[i] += (to - lamps[i]) * follow(dt, 0.25); } lamps[5] = 30 * flash;
      place(dt); light(cam);
    },
    render(ctx: StyleContext) {
      last = { p: ctx.palette, fade: drive.fade }; const q = Q[quality.name]; if (thumbs.length) drawThumb(thumbs.shift()!);
      const k = Math.min(q.px, Math.sqrt((q.max * 1e6) / (ctx.width * ctx.height))), w = Math.max(64, Math.round(ctx.width * k)), h = Math.max(64, Math.round(ctx.height * k));
      if (!frame || frame.w !== w || frame.h !== h || frame.key !== quality.name) { freeFrame(frame); frame = makeFrame(w, h, q, quality.name); }
      draw(frame, cam, ctx.palette, q, forQ(quality.name)); ctx.bindScene(); develop(frame);
      ctx.post.bloom = 0.8; ctx.post.bloomThreshold = 0.95;
    },
    setQuality(q) { if (q.name !== quality.name) { freeFrame(frame); frame = null; } quality = q; },
    dispose() {
      for (const t of thumbs) t.done(null); freeFrame(frame); freeFrame(small); deleteTarget(gl, lantern); [vao, chipVao, empty].forEach((v) => gl.deleteVertexArray(v)); [vb, ib, chipB, chipIB].forEach((b) => gl.deleteBuffer(b)); [shT, faceT].forEach((t) => gl.deleteTexture(t));
      [plain, depthP, heartP, chipP, stage, soft, showP, ...[...programs.values()].flatMap((x) => [x.piece, x.lantern, x.haze])].forEach((p) => gl.deleteProgram(p.prog));
    },
  };
}
