/**
 * Ferro (1.3, D132, D142): a lake of liquid steel under a magnet as tall as a house, in a rotunda of blackened ribs.
 *
 * One body of liquid (ferro-glsl.ts): it lies flat, swells, and is drawn up into a ball on a neck that thins until it hangs free. Spikes
 * stand all over it, one at every place of a sunflower's pattern, so it has order and never a grid. Each spike is a small weight on a
 * spring: it shoots up, overshoots, trembles and sinks, the way the real thing does.
 *   kick        a ring of tall spikes runs out from the middle, a wave under it; the machine sags on its cables
 *   bass        the magnet: how high the middle stands
 *   melody      the spikes' spiral arms each follow a voice of the song
 *   snare       the machine's lamps strike in the palette's second colour; the arms jump
 *   hats        the tips glint, and fine spikes shiver at the rim
 *   build       everything is pulled inward: the arms gather, the middle climbs, the pull trembles; the machine comes down to it
 *   drop        the ball is torn out of the lake; a crown of spikes, drops thrown clear, a great wave; the rings swing
 *   breakdown   it sinks back and lies still, a mirror for the hall
 * The lamps, hidden between the ribs and let into the machine's rings, play the light show's patterns (oculus-show.ts), and only while
 * drums play. You see them once in the hall (ferro-hall.ts) and a thousand times in the metal.
 */
import { createRng, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { createTarget, deleteTarget, makeProgram, setUniforms, type Program, type Target } from '../shared/gl';
import { Drive, rgb } from './drive';
import { viewProj } from './mesh';
import { trackAsset } from '../../engine/assets';
import { Drums, Melody } from './oculus-music';
import { EACH, Show } from './oculus-show';
import { DEPTH_F, DISC, DROP_F, DROP_V, FERRO_F, FERRO_V, FULL_V, GAP, LAMPS, MAP, SITE_H, SITE_W, SITES } from './ferro-glsl';
import { BLUR_F, ENV_F, HALL_F, HALL_V, hallParts, RINGS, STRIDE } from './ferro-hall';

const FILES = import.meta.glob('../../assets/ferro/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

// ── Tuning ──────────────────────────────────────────────────────
/** Real work per quality: edge samples, size (a share of the screen's, at most so many million pixels), the meshes' rings and sides near, middling and far, the mirror's size. */
const Q: Record<QualityParams['name'], { ms: number; px: number; max: number; lod: [number, number][]; ref: number }> = {
  ultra: { ms: 4, px: 1, max: 99, lod: [[24, 60], [15, 36], [8, 18]], ref: 1 },
  high: { ms: 4, px: 1, max: 99, lod: [[16, 40], [10, 24], [5, 12]], ref: 0.5 },
  medium: { ms: 2, px: 0.9, max: 1.7, lod: [[9, 21], [6, 13], [3, 8]], ref: 0.3 },
  low: { ms: 2, px: 0.75, max: 1.6, lod: [[8, 18], [5, 12], [3, 8]], ref: 0 },
};
/** The ball: its radius, how high its middle hangs, how far out the lake its neck starts. */
const BALL = 1.42, HANG = 2.6, FLARE = 1.5;
/** The hall as the metal sees it: its size, and how many times it is halved and blurred. */
const ENV_N = 256, ENV_L = 8;
/** The finishes: how much it mirrors, how blurred (0 polished, 1 satin), how bright. */
const FINISH: { f0: number; satin: number; key: number }[] = [{ f0: 0.44, satin: 1, key: 1.7 }, { f0: 0.30, satin: 0.10, key: 2.4 }, { f0: 0.82, satin: 0.22, key: 1.3 }, { f0: 0.62, satin: 0.6, key: 1.8 }];
/** How fast a hit runs out over the lake (m/s), and how long its ring of spikes is (s). */
const RUN = 3.4, RING = 0.10;
/** A spike's spring: how quick, how soon it comes to rest (1: at once). */
const QUICK = 21, REST = 0.34, STEP = 1 / 240;
const DROPS = 90, GOLDEN = 2.399963229728653;

const sat = (x: number): number => Math.min(1, Math.max(0, x)), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const step = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const follow = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
interface S1 { x: number; v: number }
const spring = (s: S1, to: number, w: number, dt: number): void => { const d = s.x - to, b = s.v + w * d, e = Math.exp(-w * dt); s.x = to + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; };

/** Where every place is on the disc, once and for all. */
const SITE = ((): { x: Float32Array; y: Float32Array; r: Float32Array; arm: Uint8Array; own: Float32Array } => {
  const x = new Float32Array(SITES), y = new Float32Array(SITES), r = new Float32Array(SITES), arm = new Uint8Array(SITES), own = new Float32Array(SITES), rng = createRng(77);
  for (let i = 0; i < SITES; i++) { r[i] = 0.525 * GAP * Math.sqrt(i + 0.3); const a = i * GOLDEN; x[i] = Math.cos(a) * r[i]; y[i] = Math.sin(a) * r[i]; arm[i] = i % 13; own[i] = rng(); }
  return { x, y, r, arm, own };
})();
/** For every small square of the disc, the four places nearest. */
function siteMap(): Uint16Array {
  const n = MAP, cell = GAP, w = Math.ceil((2 * DISC) / cell) + 2, bins: number[][] = Array.from({ length: w * w }, () => []), out = new Uint16Array(n * n * 4).fill(65535);
  const bin = (v: number): number => Math.min(w - 1, Math.max(0, Math.floor((v + DISC) / cell) + 1));
  for (let i = 0; i < SITES; i++) bins[bin(SITE.y[i]) * w + bin(SITE.x[i])].push(i);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = ((i + 0.5) / n * 2 - 1) * DISC, py = ((j + 0.5) / n * 2 - 1) * DISC; if (px * px + py * py > (DISC + 0.4) ** 2) continue;
    const bx = bin(px), by = bin(py), id = [65535, 65535, 65535, 65535], ds = [9, 9, 9, 9];
    for (let v = Math.max(0, by - 1); v <= Math.min(w - 1, by + 1); v++) for (let u = Math.max(0, bx - 1); u <= Math.min(w - 1, bx + 1); u++) for (const s of bins[v * w + u]) {
      const d = (SITE.x[s] - px) ** 2 + (SITE.y[s] - py) ** 2; if (d >= ds[3]) continue;
      let k = 3; while (k > 0 && ds[k - 1] > d) { ds[k] = ds[k - 1]; id[k] = id[k - 1]; k--; } ds[k] = d; id[k] = s;
    }
    out.set(id, (j * n + i) * 4);
  }
  return out;
}

const V = (x: number, y: number, z: number): Vec3 => [x, y, z], DEG = Math.PI / 180;
/** The camera's moves: each a path that never ends. `lift` (0 to 1) is how far the ball is up: what it looks at follows. `still`: how far it has settled for its still view, clear of every spike. */
function shots(lift: () => number, still: () => number): Shot[] {
  const mid = (): number => mix(0.35, HANG, lift());
  return [
    { name: 'crown', label: 'Round the crown', thumbAt: 5, hold: [12, 18], weight: 1.2, at: (t) => { const a = t * 0.13, d = 7.0 + 1.1 * Math.sin(t * 0.21); return { eye: V(Math.sin(a) * d, 1.5 + 1.0 * lift() + 0.8 * Math.sin(t * 0.17), Math.cos(a) * d), target: V(0, mid() * 0.9 + 0.5, 0), roll: 0.05 * Math.sin(t * 0.2), fov: 44 * DEG }; } },
    { name: 'hall', label: 'The whole hall', thumbAt: 8, hold: [12, 20], weight: 1.3, at: (t) => { const a = 1 - t * 0.06, d = 16.5 + 1.8 * Math.sin(t * 0.1); return { eye: V(Math.sin(a) * d, 2.3 + 0.8 * Math.sin(t * 0.13), Math.cos(a) * d), target: V(0, 4.3 + 0.4 * lift(), 0), roll: 0.03 * Math.sin(t * 0.15), fov: 50 * DEG }; } },
    { name: 'swoop', label: 'Down and round', thumbAt: 11, hold: [18, 26], weight: 1.3, start: 0, at: (t) => { const k = 0.5 + 0.5 * Math.cos(t * 0.24), a = 2.4 + t * 0.15 - 0.5 * Math.sin(t * 0.24), d = 5.4 + 8.6 * k; return { eye: V(Math.sin(a) * d, 1.0 + 0.5 * still() + 6.2 * k ** 1.6, Math.cos(a) * d), target: V(0, mid() * 0.9 + 0.3 + 0.6 * k, 0), roll: 0.12 * Math.sin(t * 0.24), fov: mix(58, 44, k) * DEG }; } },
    { name: 'between', label: 'Low over the spikes', thumbAt: 9, hold: [9, 13], weight: 0.7, at: (t) => { const a = -t * 0.16, d = 4.9 + 0.9 * Math.sin(t * 0.11), b = a - 0.5; return { eye: V(Math.sin(a) * d, 0.85 + 0.6 * still(), Math.cos(a) * d), target: V(Math.sin(b) * 0.9, 0.9 + 1.0 * lift(), Math.cos(b) * 0.9), roll: -0.07, fov: 60 * DEG }; } },
    { name: 'above', label: 'Through the machine', thumbAt: 6, hold: [10, 14], weight: 0.55, at: (t) => { const a = t * 0.10, d = 3.15 + 0.2 * Math.sin(t * 0.2); return { eye: V(Math.sin(a) * d, 11.4 + 1.7 * Math.sin(t * 0.13 + 1), Math.cos(a) * d), target: V(Math.sin(a + 0.6) * 0.9, 0.6, Math.cos(a + 0.6) * 0.9), roll: 0.1 * Math.sin(t * 0.09), fov: 56 * DEG }; } },
    { name: 'under', label: 'Under the ball', thumbAt: 4, hold: [11, 16], hero: true, at: (t) => { const a = 2 + t * 0.18, d = 5.2 - 0.6 * Math.sin(t * 0.19); return { eye: V(Math.sin(a) * d, 0.75 + 0.6 * still(), Math.cos(a) * d), target: V(0, mix(1.8, HANG + 0.9, lift()), 0), roll: 0.10 * Math.sin(t * 0.25), fov: 66 * DEG }; } },
    { name: 'shore', label: 'From the gallery', thumbAt: 5, hold: [12, 20], calm: true, at: (t) => { const a = -1 + t * 0.035, d = 20.4; return { eye: V(Math.sin(a) * d, 2.1 + 0.3 * Math.sin(t * 0.1), Math.cos(a) * d), target: V(0, mid() * 0.6 + 1.9, 0), roll: 0, fov: 34 * DEG }; } },
  ];
}
interface Drop { at: Vec3; v: Vec3; r: number; on: boolean }

export function createFerroStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps, rng = createRng(deps.seed ^ 0xfe7), drive = new Drive(), mel = new Melody(), drums = new Drums();
  let quality = deps.quality, time = 0;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
  /** The two dear ones, plainer on Low and Medium: one look at the hall instead of two, fewer looks along the lake, only the near side of each ring. */
  const perQ = new Map<string, { body: Program; hall: Program }>();
  const programs = (n: QualityParams['name']): { body: Program; hall: Program } => {
    const easy = n === 'low' || n === 'medium', k = easy ? 'easy' : n; let p = perQ.get(k); if (!p) { const d = `#define TAPS ${easy ? 7 : n === 'ultra' ? 16 : 12}\n#define REFLOD ${n === 'ultra' ? '1.2' : easy ? '0.6' : '0.4'}\n#define FARSIDE ${easy ? '0.0' : '-2.0'}${easy ? '\n#define EASY' : ''}`; p = { body: makeProgram(gl, FERRO_V, FERRO_F, d), hall: makeProgram(gl, HALL_V, HALL_F, d) }; perQ.set(k, p); } return p;
  };
  const near = makeProgram(gl, FERRO_V, DEPTH_F), drops = makeProgram(gl, DROP_V, DROP_F), envP = makeProgram(gl, FULL_V, ENV_F, '#define FARSIDE 0.0'), blur = makeProgram(gl, FULL_V, BLUR_F);
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

  // ── The places: where they are, how high each spike stands and how fast it moves ──
  const amp = new Float32Array(SITES), vel = new Float32Array(SITES), lit = new Float32Array(SITES), want = new Float32Array(SITES), data = new Float32Array(SITE_W * SITE_H * 4);
  const tex = (internal: number, w: number, h: number, format: number, type: number, px: ArrayBufferView | null, filter: number): WebGLTexture => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, px);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
  };
  for (let i = 0; i < SITES; i++) { data[i * 4] = SITE.x[i]; data[i * 4 + 1] = SITE.y[i]; }
  const siteT = tex(gl.RGBA32F, SITE_W, SITE_H, gl.RGBA, gl.FLOAT, data, gl.NEAREST), mapT = tex(gl.RGBA16UI, MAP, MAP, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, siteMap(), gl.NEAREST);
  const rig = new Float32Array(LAMPS * 4 * 4), rose = new Float32Array(LAMPS * 4), wall = new Float32Array(LAMPS * 2 * 4), rigT = tex(gl.RGBA16F, LAMPS, 4, gl.RGBA, gl.FLOAT, rig, gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, rigT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const wallT = tex(gl.RGBA16F, LAMPS, 2, gl.RGBA, gl.FLOAT, wall, gl.NEAREST);

  // ── The hall: its steel, its meshes, and the picture of it that the metal mirrors ──
  let dead = false; const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const grey = (v: number[]): WebGLTexture => tex(gl.RGBA8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(v), gl.NEAREST);
  const steel: Record<'plates-n' | 'plates-a' | 'steel-n' | 'grain-n', WebGLTexture> = { 'plates-n': grey([128, 128, 128, 255]), 'plates-a': grey([128, 128, 128, 255]), 'steel-n': grey([128, 128, 128, 255]), 'grain-n': grey([128, 128, 128, 255]) };
  for (const k of Object.keys(steel) as (keyof typeof steel)[]) void trackAsset((async () => {
    const url = FILES[`../../assets/ferro/${k}.jpg`]; if (!url || typeof createImageBitmap === 'undefined') return;
    const im = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }); if (dead) { im.close(); return; }
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close();
    for (const [q, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteTexture(steel[k]); steel[k] = t;
  })().catch(() => { /* It stays plain steel. */ }));
  const parts = hallParts().map((q) => {
    const vao = gl.createVertexArray()!, a = gl.createBuffer()!, e = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, q.v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.i, gl.STATIC_DRAW);
    [[3, 0], [3, 3], [3, 6], [2, 9], [4, 11]].forEach(([n, o], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, STRIDE * 4, o * 4); }); gl.bindVertexArray(null);
    return { vao, bufs: [a, e], count: q.i.length, n: q.n, turn: q.turn, round: q.round };
  });
  const envT = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, envT); gl.texStorage2D(gl.TEXTURE_2D, ENV_L, gl.RGBA16F, ENV_N, ENV_N);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const envFb = Array.from({ length: ENV_L }, (_, l) => { const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, envT, l); return fb; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  /** The rings' heights and how they hang (x: height, y and z: how far they lean). */
  const hang = new Float32Array(12);

  // ── Meshes: a round patch for each place, in three finenesses; the lake; a ball for the drops ──
  interface Patch { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[]; ids: WebGLBuffer }
  const buf = (target: number, d: ArrayBufferView | number, use: number = gl.STATIC_DRAW): WebGLBuffer => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); if (typeof d === 'number') gl.bufferData(target, d, use); else gl.bufferData(target, d, use); return b; };
  /** A disc of rings and sides, closer together in the middle; ids: one to an instance. */
  function patch(rings: number, sides: number, power: number, instances: number): Patch {
    const v: number[] = [0, 0], ix: number[] = [];
    for (let i = 1; i <= rings; i++) for (let j = 0; j < sides; j++) { const r = (i / rings) ** power, a = ((j + (i & 1) * 0.5) / sides) * Math.PI * 2; v.push(Math.cos(a) * r, Math.sin(a) * r); }
    const at = (i: number, j: number): number => (i === 0 ? 0 : 1 + (i - 1) * sides + (j % sides));
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { if (i === 0) ix.push(0, at(1, j), at(1, j + 1)); else ix.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)); }
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); const a = buf(gl.ARRAY_BUFFER, new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ids = buf(gl.ARRAY_BUFFER, instances * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    const e = buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix)); gl.bindVertexArray(null); return { vao, n: ix.length, bufs: [a, e, ids], ids };
  }
  let patches: Patch[] = []; const lake = patch(26, 96, 1, 1);
  const lists = [0, 1, 2].map(() => ({ d: new Float32Array(SITES), n: 0 }));
  const freePatches = (): void => { for (const p of patches) { gl.deleteVertexArray(p.vao); p.bufs.forEach((b) => gl.deleteBuffer(b)); } patches = []; };
  const ball = ((): { vao: WebGLVertexArrayObject; n: number; at: WebGLBuffer; bufs: WebGLBuffer[] } => {
    const v: number[] = [], ix: number[] = [], A = 14, B = 20; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const a = (i / A) * Math.PI, b = (j / B) * Math.PI * 2; v.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const p = i * (B + 1) + j, q = p + B + 1; ix.push(p, q, p + 1, p + 1, q, q + 1); }
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); const a = buf(gl.ARRAY_BUFFER, new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const at = buf(gl.ARRAY_BUFFER, DROPS * 28, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(1, 1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(2, 1);
    const e = buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix)); gl.bindVertexArray(null); return { vao, n: ix.length, at, bufs: [a, at, e] };
  })();
  const dropData = new Float32Array(DROPS * 7), fly: Drop[] = Array.from({ length: DROPS }, () => ({ at: [0, 0, 0], v: [0, 0, 0], r: 0, on: false }));

  // ── Pictures ──
  interface Frame { w: number; h: number; ms: number; fb: WebGLFramebuffer; rb: WebGLRenderbuffer[]; out: Target; ref: Target | null; refD: WebGLRenderbuffer | null }
  let frame: Frame | null = null, small: Frame | null = null;
  function freeFrame(f: Frame | null): void { if (!f) return; gl.deleteFramebuffer(f.fb); f.rb.forEach((r) => gl.deleteRenderbuffer(r)); deleteTarget(gl, f.out); deleteTarget(gl, f.ref); if (f.refD) gl.deleteRenderbuffer(f.refD); }
  function makeFrame(w: number, h: number, ms: number, ref: number): Frame {
    const fb = gl.createFramebuffer()!, rb = [gl.createRenderbuffer()!, gl.createRenderbuffer()!]; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const n = Math.min(ms, gl.getParameter(gl.MAX_SAMPLES) as number);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[0]);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb[1]);
    const out = createTarget(gl, w, h, { internal: gl.RGBA16F }); let r: Target | null = null, refD: WebGLRenderbuffer | null = null;
    if (ref > 0) { const a = Math.max(16, Math.round(w * ref)), b = Math.max(16, Math.round(h * ref)); r = createTarget(gl, a, b, { internal: gl.RGBA16F }); gl.bindTexture(gl.TEXTURE_2D, r.tex[0]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); refD = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, refD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, refD); }
    return { w, h, ms, fb, rb, out, ref: r, refD };
  }
  const blit = makeProgram(gl, FULL_V, `#version 300 es
precision highp float; uniform sampler2D u_t; in vec2 v_n; out vec4 o_col;
// (The samples were averaged as they will look, not as they are: a lamp's edge stays smooth.)
void main() { vec3 c = texture(u_t, v_n * 0.5 + 0.5).rgb; o_col = vec4(c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02), 1.0); }`);
  const empty = gl.createVertexArray()!;

  // ── What moves ──
  const lift: S1 = { x: 0, v: 0 }, mound: S1 = { x: 0.1, v: 0 }, neck: S1 = { x: 0.5, v: 0 }, high: S1 = { x: 0, v: 0 }, look: S1 = { x: 0, v: 0 }, rest: S1 = { x: 0, v: 0 }, sag: S1 = { x: 0, v: 0 }, swing: S1[] = [0, 1, 2].map(() => ({ x: 0, v: 0 }));
  const director = new Director(shots(() => look.x, () => rest.x), rng, [0, 1.6, 0], { blend: 5, heroBlend: 2.2, reactive: true, punch: 0, surge: 0.8, dropRoll: 0.5 });
  const pin = params?.get('camShot'); if (pin) { const i = director.shots.findIndex((s) => s.name === pin); if (i >= 0) director.pinned = i; }
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  // (No flicker here, so no notice either: every lamp comes up gently and rests before it comes on again.)
  const show = new Show(deps.seed ^ 0x51, 'ring'); show.gentle = true; const hits: { t: number; k: number }[] = [], rings = new Float32Array(24); let ringAt = 0;
  let level = 0.4, bass = 0.4, wound = 0, crown = 0, crownT = 9, snare = 0, glint = 0, pull = 0, calm = 0, up = 0, carry = 0, sinceKick = 9, finish = 0, strong = 0.4, tall = 0.5, eye = 1;
  let last: { p: StyleContext['palette']; fade: number } | null = null;
  const thumbs: { cam: Cam; w: number; h: number; done: (u: string | null) => void }[] = [];

  function ringOut(k: number, wide: number, fast: number): void { rings.set([time, k, wide, fast], ringAt * 4); ringAt = (ringAt + 1) % 6; }
  function throwDrops(n: number, force: number): void {
    for (const d of fly) { if (n <= 0) break; if (d.on) continue; n--; const a = rng() * 6.283, e = 0.5 + rng() * 0.9, s = force * (0.6 + rng() * 0.7), r0 = 0.6 + rng() * 1.3; d.on = true; d.r = 0.025 + 0.075 * rng() ** 2.2; d.at = [Math.cos(a) * r0, 0.5 + HANG * 0.6 * rng(), Math.sin(a) * r0]; d.v = [Math.cos(a) * s * Math.cos(e), s * Math.sin(e), Math.sin(a) * s * Math.cos(e)]; }
  }
  /** How high every spike should stand now. */
  function aim(d: Drive): void {
    const k0 = sat(lift.x), r0 = 2 * BALL, vo = mel.voices, breath = 0.5 + 0.5 * Math.sin(time * 0.7);
    for (let i = 0; i < SITES; i++) {
      const r = SITE.r[i], a = SITE.arm[i], own = SITE.own[i];
      // The magnet: high in the middle, less and less further out; wound up, it all draws in.
      const reach = mix(2.5, 1.7, wound), f = Math.exp(-(r * r) / (reach * reach)); let h = (0.10 + 0.52 * bass * (0.6 + 0.4 * level) + 0.35 * wound) * f * (1 - 0.86 * calm);
      // The hits, on their way out.
      for (const q of hits) { const dt = time - q.t - r / RUN; if (dt > -0.03 && dt < 0.7) h += q.k * (dt < 0 ? 1 + dt / 0.03 : Math.exp(-dt / RING)) * 0.62 * Math.exp(-r / 4.6) * (0.75 + 0.5 * own); }
      // The arms: each listens to one voice.
      const v = vo[a & 3]; h += Math.max(0, v) * 0.30 * step(0.5, 1.6, r) * Math.exp(-r / 4.2) * (1 - 0.7 * calm) * (0.5 + 0.5 * level) + snare * 0.26 * (a % 3 === 0 ? 1 : 0) * Math.exp(-r / 4);
      // The rim shivers with the hats.
      if (own > 0.72) h += glint * 0.14 * step(2.4, 4.5, r) * step(7.6, 6, r) * own;
      if (crown > 0.01) { const c = 1.2 + 1.1 * crownT; h += crown * 0.95 * Math.exp(-((r - c) ** 2) / 0.22) * Math.exp(-crownT * 0.55); }
      if (wound > 0.02) h *= 1 + 0.35 * wound * Math.sin(time * 37 + own * 40) * wound;
      h += 0.03 * calm * breath * f;
      // Up on the ball they stand out all round it, shorter; on its neck there are none.
      if (k0 > 0.01) { const b = r < r0 ? mix(1, 0.62 + 0.5 * bass * (0.5 + 0.5 * own), k0) * (1 - k0 * step(0.86 * r0, 0.99 * r0, r)) : 1 - k0 * step(r0 + FLARE + 0.5, r0, r); h *= b; if (r < r0 * 0.9) h += k0 * (0.10 + 0.22 * bass) * (1 - 0.6 * calm) * (0.7 + 0.6 * own); }
      want[i] = Math.min(h, 0.95) * d.fade + 0.17 * (1 - d.fade) * Math.exp(-(r * r) / 9) * (1 + 0.55 * Math.sin(time * 0.5 - r * 1.1));
    }
  }

  const hot = (p: StyleContext['palette']): number[] => rgb(p.accent).map((v) => (0.12 + 0.95 * v) * eye);
  const cool = (p: StyleContext['palette']): number[] => rgb(p.highlight).map((v) => (0.72 + 0.28 * v) * eye), ringC = (p: StyleContext['palette']): number[] => rgb(p.secondary, 1.25).map((v, i) => (0.55 * v + 0.45 * rgb(p.highlight)[i]) * eye);
  /** The hall as the metal sees it, and the same more and more blurred. */
  function mirrorHall(p: StyleContext['palette']): void {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(empty);
    gl.bindFramebuffer(gl.FRAMEBUFFER, envFb[0]); gl.viewport(0, 0, ENV_N, ENV_N); gl.useProgram(envP.prog); setUniforms(gl, envP, { u_rig: rigT, u_wall: wallT, u_hang: hang, u_cool: cool(p), u_hot: hot(p), u_ringC: ringC(p), u_rise: 0.22 + 0.5 * bass * level }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(blur.prog); setUniforms(gl, blur, { u_t: envT }); gl.bindTexture(gl.TEXTURE_2D, envT);
    for (let l = 1; l < ENV_L; l++) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, l - 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, l - 1); gl.bindFramebuffer(gl.FRAMEBUFFER, envFb[l]); gl.viewport(0, 0, ENV_N >> l, ENV_N >> l); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, ENV_L - 1); gl.bindVertexArray(null);
  }
  function draw(f: Frame, c: Cam, p: StyleContext['palette'], fade: number, thumb: boolean): void {
    const b = camBasis(c), ty = Math.tan(c.fov / 2), tx = ty * (f.w / f.h), vp = viewProj(c.eye as Vec3, c.target as Vec3, c.fov, f.w / f.h, 0.03, 120);
    // (viewProj knows no roll: turn its picture.)
    if (Math.abs(c.roll) > 1e-4) { const s = Math.sin(c.roll), k = Math.cos(c.roll), A = f.w / f.h; for (let j = 0; j < 4; j++) { const x = vp[j * 4] * A, y = vp[j * 4 + 1]; vp[j * 4] = (x * k + y * s) / A; vp[j * 4 + 1] = y * k - x * s; } }
    // Which places are in the picture, and how near.
    const lod = quality.name === 'ultra' ? [3.2, 7] : quality.name === 'high' ? [2.4, 5] : quality.name === 'medium' ? [1.8, 4] : [1.4, 3]; for (const l of lists) l.n = 0;
    const k0 = sat(lift.x), r0 = 2 * BALL;
    for (let i = 0; i < SITES; i++) {
      const r = SITE.r[i]; let x = SITE.x[i], y = 0.2, z = SITE.y[i];
      if (k0 > 0.02 && r < r0) { const a = 2 * Math.asin(Math.min(1, r / r0) * 0.965), q = mix(r, BALL * Math.sin(a), k0) / Math.max(r, 1e-3); x *= q; z *= q; y = mix(0.2, HANG + BALL * Math.cos(a), k0); }
      const dx = x - c.eye[0], dy = y - c.eye[1], dz = z - c.eye[2], along = dx * b.fwd[0] + dy * b.fwd[1] + dz * b.fwd[2]; if (along < -0.7) continue;
      const dd = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dd > 2 && along < dd * 0.42) continue;
      const l = lists[dd < lod[0] ? 0 : dd < lod[1] ? 1 : 2]; l.d[l.n++] = i;
    }
    patches.forEach((q, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, q.ids); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lists[i].d, 0, lists[i].n); });
    const fin = FINISH[finish], metal = finish === 3 ? rgb(p.primary, 1).map((v, i) => 0.35 + 0.75 * mix(v, rgb(p.highlight)[i], 0.35)) : finish === 2 ? [0.96, 0.97, 1] : [0.86, 0.92, 1];
    const common = {
      u_site: siteT, u_map: mapT, u_body: [k0, HANG + 0.10 * high.x, mound.x, 0], u_ball: [BALL, 1.5, Math.max(0.0, neck.x), FLARE], u_time: [time, mix(1, 0.6, calm)], u_ring: rings, u_rig: rigT, u_wall: wallT, u_hang: hang, u_env: envT, u_grain: steel['grain-n'], u_plate: steel['plates-n'], u_plateA: steel['plates-a'], u_steel: steel['steel-n'],
      u_cool: cool(p), u_hot: hot(p), u_ringC: ringC(p), u_rise: 0.22 + 0.5 * bass * level, u_metal: metal, u_f0: fin.f0, u_satin: fin.satin, u_key: fin.key, u_px: (2 * ty) / f.h, u_glint: glint, u_lift: [HANG, BALL, k0, 0],
    };
    const pass = (mirror: boolean, w: number, h: number): void => {
      const eye = mirror ? [c.eye[0], -c.eye[1], c.eye[2]] : c.eye, up_ = b.up, m = { ...common, u_vp: vp, u_eye: eye, u_mirror: mirror ? -1 : 1, u_res: [w, h], u_lake: 0, u_refOn: !mirror && f.ref ? 1 : 0, u_fwd: b.fwd, u_right: b.right, u_up: up_, u_tan: [tx, ty] };
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      const ref = { u_ref: !mirror && f.ref ? f.ref.tex[0] : rigT };
      const spikes = (): void => patches.forEach((q, i) => { const n = lists[i].n; if (!n) return; gl.bindVertexArray(q.vao); gl.drawElementsInstanced(gl.TRIANGLES, q.n, gl.UNSIGNED_INT, 0, n); });
      if (!mirror) { gl.useProgram(near.prog); setUniforms(gl, near, m); gl.colorMask(false, false, false, false); spikes(); gl.colorMask(true, true, true, true); }
      const { body, hall } = programs(quality.name); gl.useProgram(body.prog); setUniforms(gl, body, { ...m, ...ref }); spikes();
      if (!mirror) { gl.uniform1f(body.u.u_lake, 1); gl.bindVertexArray(lake.vao); gl.drawElementsInstanced(gl.TRIANGLES, lake.n, gl.UNSIGNED_INT, 0, 1); }
      let n = 0; for (const q of fly) if (q.on) dropData.set([...q.at, q.r, ...q.v], n++ * 7);
      if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, ball.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dropData, 0, n * 7); gl.useProgram(drops.prog); setUniforms(gl, drops, m); gl.bindVertexArray(ball.vao); gl.drawElementsInstanced(gl.TRIANGLES, ball.n, gl.UNSIGNED_SHORT, 0, n); }
      gl.useProgram(hall.prog); setUniforms(gl, hall, m); for (const q of parts) { gl.uniform1f(hall.u.u_turn, q.turn); gl.uniform1f(hall.u.u_count, q.n); gl.uniform1f(hall.u.u_round, q.round); gl.bindVertexArray(q.vao); gl.drawElementsInstanced(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, 0, q.n); }
      gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
    };
    void fade; void thumb; mirrorHall(p);
    if (f.ref) { gl.bindFramebuffer(gl.FRAMEBUFFER, f.ref.fb); pass(true, f.ref.w, f.ref.h); gl.bindTexture(gl.TEXTURE_2D, f.ref.tex[0]); gl.generateMipmap(gl.TEXTURE_2D); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); pass(false, f.w, f.h);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.out.fb); gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  const show2 = (t: Target, k = 1): void => { gl.useProgram(blit.prog); setUniforms(gl, blit, { u_t: t.tex[0], u_k: k }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); };
  /** A picture of a scene for the picker. */
  function drawThumb(q: (typeof thumbs)[number]): void {
    if (!last || typeof document === 'undefined') { q.done(null); return; }
    if (!small || small.w !== q.w || small.h !== q.h) { freeFrame(small); small = makeFrame(q.w, q.h, 4, 0); }
    draw(small, q.cam, last.p, 1, true); const out = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, q.w, q.h); show2(small.out);
    const px = new Uint8ClampedArray(q.w * q.h * 4); gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px); deleteTarget(gl, out);
    const cv = document.createElement('canvas'); cv.width = q.w; cv.height = q.h; const im = new ImageData(q.w, q.h); for (let y = 0; y < q.h; y++) im.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, (im.data[i + k] / 255) ** 0.8 * 290);
    cv.getContext('2d')!.putImageData(im, 0, 0); q.done(cv.toDataURL('image/jpeg', 0.86));
  }
  const scenes: SceneControl = {
    list: () => director.shots.map((x) => ({ id: x.name, label: x.label ?? x.name })), current: () => director.shots[director.current].name, auto: () => director.auto, still: () => director.still,
    set(o) { if (o.auto !== undefined) director.auto = o.auto; if (o.still !== undefined) { director.still = o.still; if (o.instant) { director.settle(); rest.x = o.still ? 1 : 0; if (o.still) look.x = 0.62; } } if (o.id !== undefined) { const i = director.shots.findIndex((x) => x.name === o.id); if (i >= 0) director.go(i, o.instant); } },
    thumb(id, w, h) { const s = director.shots.find((x) => x.name === id); return s ? new Promise((done) => thumbs.push({ cam: s.at(s.thumbAt ?? 4, 0.5), w, h, done })) : Promise.resolve(null); },
  };

  return {
    id: 'ferro',
    scenes: () => scenes,
    setOption(key, v) { if (key === 'finish') finish = Math.round(sat(v / 3) * 3); },
    update(ctx: StyleContext) {
      const dt = Math.min(ctx.dt, 0.1), d = drive; time += dt; d.update(ctx); mel.update(ctx.frame.spectrum_bars, ctx.analysisFrames); drums.update(ctx.frame.spectrum_bars, ctx.analysisFrames, d.kicksNow > 0, d.snaresNow > 0); if (d.dropNow) drums.start(); strong += (mel.strong - strong) * follow(dt, 0.3); tall += (mel.high - tall) * follow(dt, 0.25);
      level += (d.level - level) * follow(dt, 0.8); bass += (sat(d.bass) - bass) * follow(dt, d.bass > bass ? 0.05 : 0.22); calm += (d.calm - calm) * follow(dt, 1.2);
      const build = d.build > 0.01; wound += ((build ? 0.25 + 0.75 * d.build : 0) - wound) * follow(dt, build ? 1.1 : 0.25); sinceKick += dt;
      if (d.kicksNow) { hits.push({ t: time, k: 0.35 + 0.65 * d.kick }); if (hits.length > 7) hits.shift(); ringOut(0.05 + 0.06 * d.kick, 0.34, RUN); sinceKick = 0; }
      while (hits.length && time - hits[0].t > 3.4) hits.shift();
      if (d.snaresNow) snare = Math.max(snare, d.snare); snare *= Math.exp(-dt / 0.13); if (d.hatsNow) glint = Math.max(glint, d.hats); glint *= Math.exp(-dt / 0.09);
      if (d.dropNow) { crown = 1; crownT = 0; ringOut(0.32, 0.8, 4.4); throwDrops(DROPS, 5.2); up = 1; }
      crownT += dt; if (crownT > 6) crown = 0;
      // The ball: torn out by a drop, held up as long as the song is at its height, let down again; a build lets it sink and winds it up half way, so that the drop has something to tear out.
      up = d.dropNow ? 1 : Math.max(0, up - dt * (build ? 0.45 : calm > 0.5 ? 0.35 : level > 0.55 ? 0.022 : 0.06)); const to = Math.max(step(0.05, 0.4, up), build ? 0.34 * wound : 0);
      spring(lift, to, d.dropNow || up > 0.9 ? 3.4 : build ? 1.7 : 0.9, dt); spring(neck, lift.x > 0.8 ? 0.02 + 0.10 * (1 - up) : 0.55, 1.6, dt); spring(mound, (0.10 + 0.42 * bass * level + 0.8 * wound) * (1 - 0.8 * calm), 5, dt); spring(high, bass, 6, dt);
      if (d.kicksNow && up > 0.2 && d.kick > 0.6) throwDrops(3, 2.6);

      // The springs, in steps of their own, so it moves the same at any frame rate.
      aim(d); carry += dt; const w2 = QUICK * QUICK, dm = 2 * REST * QUICK;
      while (carry >= STEP) { carry -= STEP; for (let i = 0; i < SITES; i++) { vel[i] += (w2 * (want[i] - amp[i]) - dm * vel[i]) * STEP; amp[i] = Math.max(-0.03, amp[i] + vel[i] * STEP); } }
      for (let i = 0; i < SITES; i++) { lit[i] += (sat(vel[i] * 0.35) - lit[i]) * follow(dt, 0.05); data[i * 4 + 2] = amp[i]; data[i * 4 + 3] = lit[i]; }
      gl.bindTexture(gl.TEXTURE_2D, siteT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SITE_W, SITE_H, gl.RGBA, gl.FLOAT, data);
      for (const q of fly) { if (!q.on) continue; q.v[1] -= 7.5 * dt; for (let j = 0; j < 3; j++) q.at[j] += q.v[j] * dt; if (q.at[1] < -q.r) { q.on = false; if (q.r > 0.05) ringOut(0.02 + q.r * 0.3, 0.16, 1.2); } }

      // The lamps: the outer ring plays the show, the middle one answers it from the other side, the inner one goes with the snare and the bass.
      show.update({ dt, phase: ctx.beatPhase, sure: ctx.beatConfidence, kit: drums.on, roll: drums.roll, sing: strong, high: tall, kick: d.kicksNow && drums.on > 0.5 ? d.kick : 0, snare: drums.snap && drums.on > 0.5 ? d.snare : 0, hat: d.hatsNow ? d.hats * drums.on : 0, note: mel.notes ? mel.note : 0, bass, voices: mel.voices, level, calm: d.calm, build, wound, still: false, drop: d.dropNow, front: 0, strobe: false });
      // With nothing playing the lamps don't go out: a slow, low light goes round them. (And they come up over two or three frames, not in one: a lamp warms, it doesn't switch.)
      const f = d.fade, warm = follow(dt, 0.015), idle = (n: number): number => 0.16 + 0.34 * Math.max(0, Math.sin(time * 0.35 - n * 0.19)) ** 3, up_ = (a: Float32Array, i: number, v: number): void => { a[i] = v > a[i] ? a[i] + (v - a[i]) * warm : v; };
      for (let i = 0; i < LAMPS; i++) {
        const s = show.pockets[i], o = show.pockets[(i + 8) % 16], L = show.lights, e = i * EACH, hue = L[e + 7], under = 0.12 + 0.10 * bass, q = (i + 0.5) / LAMPS;
        const to = [[1.1 * bass + 2.4 * snare + 0.9 * s + 0.25, 0.15 + 0.85 * sat(snare)], [2.4 * o + under, mix(0.55, 1, hue)], [2.7 * s + under, mix(0.0, 1, hue)]];
        to.forEach(([v, h], r) => { const k = (r * LAMPS + i) * 4, w = v * (0.5 + 0.5 * f) + idle(i + 16 * r) * (1 - f); rig[k + 1] = h; up_(rose, r * LAMPS + i, w); rig[k] = rose[r * LAMPS + i]; }); void q;
        for (let k = 0; k < 4; k++) up_(wall, e / EACH * 4 + k, (k < 4 ? 1.15 * L[e + k] ** 1.5 : 0) * (0.5 + 0.5 * f) + (k < 2 ? (k ? 0.07 : 0.15) + (k ? 0.10 : 0.22) * (0.5 + 0.5 * Math.sin(time * 0.4 - i * Math.PI / 8)) ** 2 + 0.4 * idle(i) * (1 - f) : 0)); wall.set([L[e + 4], L[e + 5], L[e + 6], 0.8 * hue], (LAMPS + i) * 4);
      }
      // The machine on its cables: it sags with every kick, comes down as it builds, swings after a drop.
      if (d.kicksNow) sag.v -= 0.5 * d.kick * drums.on; spring(sag, -1.3 * wound, 3.1, dt);
      swing.forEach((s, i) => { if (d.dropNow) s.v += (i & 1 ? -1 : 1) * 0.16; const w = 1.5 - 0.25 * i; s.v += (-w * w * s.x - 0.35 * s.v) * dt; s.x += s.v * dt; const a = time * (0.10 + 0.03 * i) + i * 2.1, k = (0.010 + 0.016 * level) * (1 - 0.5 * calm), c = 0.7 + i * 1.3; hang.set([RINGS[i][1] + sag.x * (1 - 0.22 * i) + 0.10 * Math.sin(time * 0.31 + i * 1.7), Math.cos(a) * k + Math.cos(c) * s.x, Math.sin(a) * k + Math.sin(c) * s.x, 0], i * 4); });
      // An eye gets used to the dark: when little light is left for a while, what there is counts for more.
      { let s = 0; for (let i = 0; i < LAMPS; i++) s += wall[i * 4] + wall[i * 4 + 1] + 0.6 * (wall[i * 4 + 2] + wall[i * 4 + 3]) + 0.25 * (rig[i * 4] + rig[(LAMPS + i) * 4]); const to = Math.min(2.6, Math.max(0.85, (1.5 / Math.max(s / LAMPS, 0.05)) ** 0.75)); eye += (to - eye) * follow(dt, to < eye ? 0.10 : 2.2); }
      gl.bindTexture(gl.TEXTURE_2D, wallT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LAMPS, 2, gl.RGBA, gl.FLOAT, wall);
      gl.bindTexture(gl.TEXTURE_2D, rigT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LAMPS, 4, gl.RGBA, gl.FLOAT, rig);

      // (In Still it looks at one place and stays there, whatever the ball does.)
      spring(look, director.still ? 0.62 : sat(lift.x), director.still ? 1 : 2.4, dt); spring(rest, director.still ? 1 : 0, 1, dt);
      cam = director.update({ dt, energy: level, kick: 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: wound });
      // Never inside a spike: over the tallest near it.
      let top = 0; for (let i = 0; i < SITES; i++) { const x = SITE.x[i] - cam.eye[0], z = SITE.y[i] - cam.eye[2], q = x * x + z * z; if (q < 0.36) top = Math.max(top, amp[i] * (1 - q / 0.36)); }
      pull += (Math.max(0, top * 0.9 + 0.22 - cam.eye[1]) * (1 - sat(rest.x)) - pull) * follow(dt, 0.12); cam = { ...cam, eye: [cam.eye[0], cam.eye[1] + pull, cam.eye[2]] };
      // Nor through the machine: round its rings.
      for (let i = 0; i < 3; i++) { const e = cam.eye, r = Math.hypot(e[0], e[2]), dr = r - RINGS[i][0], dy = e[1] - hang[i * 4] - 0.45, q = Math.hypot(dr, dy), k = Math.max(0, 1.5 - q) ** 2 / 3; if (k > 0 && r > 0.1) { const a = 1 + (dr / Math.max(q, 0.05)) * k / r; cam.eye = [e[0] * a, e[1] + (dy / Math.max(q, 0.05)) * k, e[2] * a]; } }
      if (ctx.width < ctx.height) cam.fov = Math.min(1.75, cam.fov * 1.45);
    },
    render(ctx: StyleContext) {
      last = { p: ctx.palette, fade: drive.fade }; const q = Q[quality.name];
      if (!patches.length) patches = q.lod.map(([r, s]) => patch(r, s, 1.35, SITES));
      if (thumbs.length) drawThumb(thumbs.shift()!);
      const k = Math.min(q.px, Math.sqrt((q.max * 1e6) / (ctx.width * ctx.height))), w = Math.max(64, Math.round(ctx.width * k)), h = Math.max(64, Math.round(ctx.height * k));
      if (!frame || frame.w !== w || frame.h !== h || frame.ms !== q.ms) { freeFrame(frame); frame = makeFrame(w, h, q.ms, q.ref); }
      draw(frame, cam, ctx.palette, drive.fade, false);
      ctx.bindScene(); gl.disable(gl.BLEND); show2(frame.out);
      ctx.post.bloom = 0.72; ctx.post.bloomThreshold = 0.95;
    },
    setQuality(q) { if (q.name !== quality.name) { freePatches(); freeFrame(frame); frame = null; } quality = q; },
    dispose() { dead = true; for (const t of thumbs) t.done(null); freePatches(); freeFrame(frame); freeFrame(small); for (const p of [lake, ball]) { gl.deleteVertexArray(p.vao); p.bufs.forEach((b) => gl.deleteBuffer(b)); } gl.deleteVertexArray(empty); for (const q of parts) { gl.deleteVertexArray(q.vao); q.bufs.forEach((b) => gl.deleteBuffer(b)); } envFb.forEach((b) => gl.deleteFramebuffer(b)); [siteT, mapT, rigT, wallT, envT, ...Object.values(steel)].forEach((t) => gl.deleteTexture(t)); [near, drops, envP, blur, blit, ...[...perQ.values()].flatMap((x) => [x.body, x.hall])].forEach((p) => gl.deleteProgram(p.prog)); },
  };
}
