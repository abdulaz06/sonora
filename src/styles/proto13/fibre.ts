/**
 * Fibre (1.3, D134): one mass of a million fibres that spins, folds into itself and is blown apart by the music.
 *
 * Three bodies melt into each other (fibre-glsl.ts, SIM). Each spins round an axis of its own, so where they meet they shear, and at the
 * ends of an axis there is the eye of a whirl. The fibres ride on the skin and draw the way they move. One in nine is loose: a thin veil that
 * peels off the rim. Every frame the fibres are counted into a small grid; from that each one knows how much light gets to it and how much
 * of it gets to the eye, so the mass has a lit side, dark folds and a front and a back.
 *   kick        a punch: one side of the mass is hit from inside and bulges out, glowing where it was hit
 *   bass        the mass swells
 *   melody      how deep the folds are, and how far the bodies lean out of each other
 *   snare       the skin is whipped: the veil is thrown off the rim
 *   hats        fine glints in the veil
 *   energy      how fast it spins and turns over
 *   build       the bodies sink into one, and that winds up: tighter, faster, hotter
 *   drop        it bursts, and gathers again over a few seconds in a new shape
 *   breakdown   the grip loosens: long slow veils
 * The camera stands well back, on any side, and flies in on the music (fibre-moves.ts): a swoop along the skin on a big hit, right through the
 * middle on a drop, and the fibres part before it.
 */
import { createRng, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { createTarget, deleteTarget, makeProgram, PingPong, setUniforms, type Program, type Target } from '../shared/gl';
import { Drive, rgb } from './drive';
import { viewProj } from './mesh';
import { Moves } from './fibre-moves';
import { Drums, Melody } from './oculus-music';
import { BLUR_F, COLS, DRAW_F, DRAW_V, FULL_V, GRID, HALF, SHADE_F, SHOW_F, SIM_F, SPLAT_F, SPLAT_V } from './fibre-glsl';

// ── Tuning ──────────────────────────────────────────────────────
/** Real work per quality: the fibres (a picture of w by h), every how many-th is counted into the grid, the light's steps, the picture's size (a share of the screen's, at most so many million pixels). */
const Q: Record<QualityParams['name'], { w: number; h: number; every: number; steps: number; grow: number; px: number; max: number }> = {
  ultra: { w: 1536, h: 1408, every: 4, steps: 11, grow: 1.32, px: 1, max: 99 },
  high: { w: 1024, h: 1024, every: 2, steps: 9, grow: 1.42, px: 1, max: 99 },
  medium: { w: 512, h: 448, every: 1, steps: 5, grow: 2, px: 0.9, max: 1.7 },
  low: { w: 384, h: 320, every: 1, steps: 5, grow: 2, px: 0.75, max: 1.6 },
};
const FULL = 1024 * 1024;
/** How thick the mass is to light; how wide a fibre is (at High), how long at rest, and how bright. */
const THICK = 26, WIDE = 0.0016, LONG = 0.075, BRIGHT = 0.30;
/** How long the shutter is open (s): what a fibre's length comes from. */
const SHUTTER = 0.075;
/** Nearer than this to a fibre it is drawn in more pieces, so that it bends. */
const CLOSE = 3.4;
/** The three bodies' sizes. */
const SIZE = [0.92, 0.62, 0.46];

const sat = (x: number): number => Math.min(1, Math.max(0, x)), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const follow = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);
interface S1 { x: number; v: number }
const spring = (s: S1, to: number, w: number, dt: number): void => { const d = s.x - to, b = s.v + w * d, e = Math.exp(-w * dt); s.x = to + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; };
const V = (x: number, y: number, z: number): Vec3 => [x, y, z], DEG = Math.PI / 180;
const unit = (v: readonly number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Two noises that repeat, from a few dozen waves: one a churn without sources or sinks (and a height), one a height and its slope. */
function fields(rng: () => number, n = 32): { curl: Float32Array; ridge: Float32Array } {
  const curl = new Float32Array(n ** 3 * 4), ridge = new Float32Array(n ** 3 * 4), TAU = Math.PI * 2;
  const wave = (lo: number, hi: number): number[] => { for (;;) { const k = [0, 1, 2].map(() => Math.round((rng() * 2 - 1) * hi)), l = Math.hypot(...k); if (l >= lo && l <= hi) return k; } };
  const add = (out: Float32Array, count: number, lo: number, hi: number, put: (i: number, k: number[], l: number, a: number, s: number, c: number, d: number[]) => void): void => {
    for (let m = 0; m < count; m++) {
      const k = wave(lo, hi), l = Math.hypot(...k), a = l ** -1.3, ph = rng() * TAU, d = unit([rng() - 0.5, rng() - 0.5, rng() - 0.5]);
      const cx = Float32Array.from({ length: n }, (_, i) => Math.cos((TAU * k[0] * i) / n + ph)), sx = Float32Array.from({ length: n }, (_, i) => Math.sin((TAU * k[0] * i) / n + ph));
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) { const w = (TAU * (k[1] * y + k[2] * z)) / n, cw = Math.cos(w), sw = Math.sin(w); for (let x = 0; x < n; x++) put((z * n * n + y * n + x) * 4, k, l, a, sx[x] * cw + cx[x] * sw, cx[x] * cw - sx[x] * sw, d); }
    } void out;
  };
  add(curl, 44, 1, 3.7, (i, k, l, a, s, c, d) => { curl[i] += (a * c * (k[1] * d[2] - k[2] * d[1])) / l; curl[i + 1] += (a * c * (k[2] * d[0] - k[0] * d[2])) / l; curl[i + 2] += (a * c * (k[0] * d[1] - k[1] * d[0])) / l; curl[i + 3] += a * s; });
  add(ridge, 40, 1.5, 4.5, (i, k, l, a, s, c) => { for (let q = 0; q < 3; q++) ridge[i + q] += (a * c * k[q]) / l; ridge[i + 3] += a * s; });
  for (const [f, from] of [[curl, 0], [curl, 3], [ridge, 0], [ridge, 3]] as const) { let e = 0; const to = from === 3 ? 4 : 3; for (let i = 0; i < f.length; i += 4) for (let q = from; q < to; q++) e += f[i + q] ** 2; const g = 0.5 / Math.sqrt(e / (f.length / 4)); for (let i = 0; i < f.length; i += 4) for (let q = from; q < to; q++) f[i + q] *= g; }
  return { curl, ridge };
}

/** The camera's moves: each a path that never ends. `axis`: the biggest body's spin, `mid`: its middle. */
function shots(axis: () => Vec3, mid: () => Vec3): Shot[] {
  return [
    { name: 'round', label: 'Round the mass', thumbAt: 4, hold: [14, 22], at: (t) => { const a = t * 0.13, d = 5.0 + 0.35 * Math.sin(t * 0.19); return { eye: V(Math.sin(a) * d, 0.9 * Math.sin(t * 0.13), Math.cos(a) * d), target: V(0, 0, 0), roll: 0.06 * Math.sin(t * 0.11), fov: 44 * DEG }; } },
    { name: 'skin', label: 'Off to one side', thumbAt: 7, hold: [12, 18], weight: 0.9, at: (t) => { const a = -t * 0.15, d = 4.0 + 0.3 * Math.sin(t * 0.23), b = a - 1.35, k = 0.55 * Math.cos(t * 0.07); return { eye: V(Math.sin(a) * d, -0.7 + 0.5 * Math.sin(t * 0.21), Math.cos(a) * d), target: V(Math.sin(b) * k, 0.12, Math.cos(b) * k), roll: -0.10, fov: 50 * DEG }; } },
    { name: 'eye', label: 'Into the whirl', thumbAt: 4, hold: [12, 18], at: (t) => { const x = axis(), m = mid(), d = 4.4 + 0.3 * Math.sin(t * 0.2), s = 0.32 * Math.sin(t * 0.17), k = 0.32 * Math.cos(t * 0.23); return { eye: V(m[0] + (x[0] + s) * d, m[1] + (x[1] + k) * d, m[2] + x[2] * d), target: V(m[0] * 0.8, m[1] * 0.8, m[2] * 0.8), roll: t * 0.05, fov: 46 * DEG }; } },
    { name: 'above', label: 'From above', thumbAt: 5, hold: [12, 18], at: (t) => { const a = 0.6 - t * 0.12, e = 0.92 + 0.16 * Math.sin(t * 0.15), d = 5.0; return { eye: V(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d), target: V(0, 0, 0), roll: 0.10 * Math.sin(t * 0.1), fov: 45 * DEG }; } },
    { name: 'under', label: 'From below', thumbAt: 5, hold: [12, 18], hero: true, at: (t) => { const a = 2.2 + t * 0.14, e = -0.68 + 0.12 * Math.sin(t * 0.2), d = 4.6; return { eye: V(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d), target: V(0, 0.08, 0), roll: 0.08, fov: 48 * DEG }; } },
    { name: 'far', label: 'From afar', thumbAt: 3, hold: [12, 20], calm: true, weight: 0.8, at: (t) => { const a = -0.8 + t * 0.06; return { eye: V(Math.sin(a) * 6.6, 1.0, Math.cos(a) * 6.6), target: V(0, 0, 0), roll: 0, fov: 40 * DEG }; } },
  ];
}

export function createFibreStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps, rng = createRng(deps.seed ^ 0xf1b), drive = new Drive(), mel = new Melody(), drums = new Drums(), moves = new Moves(createRng(deps.seed ^ 0x3d1));
  let quality = deps.quality, time = 0;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
  const sim = makeProgram(gl, FULL_V, SIM_F), splat = makeProgram(gl, SPLAT_V, SPLAT_F), blur = makeProgram(gl, FULL_V, BLUR_F), draw = makeProgram(gl, DRAW_V, DRAW_F), film = makeProgram(gl, FULL_V, SHOW_F);
  const shades = new Map<string, Program>();
  const shadeOf = (l: QualityParams['name']): Program => { let p = shades.get(l); if (!p) shades.set(l, (p = makeProgram(gl, FULL_V, SHADE_F, `#define STEPS ${Q[l].steps}\n#define GROW ${Q[l].grow.toFixed(3)}`))); return p; };
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null, empty = gl.createVertexArray()!;

  const tex3 = (n: number, internal: number, format: number, type: number, px: Float32Array | null, wrap: number, mips: boolean): WebGLTexture => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, t); if (mips) gl.texStorage3D(gl.TEXTURE_3D, 4, internal, n, n, n); else gl.texImage3D(gl.TEXTURE_3D, 0, internal, n, n, n, 0, format, type, px);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_WRAP_R, wrap]]) gl.texParameteri(gl.TEXTURE_3D, k, v); return t;
  };
  const F = fields(rng), curlT = tex3(32, gl.RGBA16F, gl.RGBA, gl.FLOAT, F.curl, gl.REPEAT, false), ridgeT = tex3(32, gl.RGBA16F, gl.RGBA, gl.FLOAT, F.ridge, gl.REPEAT, false);
  const denT = tex3(GRID, gl.R16F, gl.RED, gl.FLOAT, null, gl.CLAMP_TO_EDGE, true), denF = gl.createFramebuffer()!, cells = createTarget(gl, GRID * COLS, GRID * (GRID / COLS), { internal: gl.R16F, format: gl.RED, filter: gl.NEAREST });

  // ── The fibres ──
  interface Fibres { w: number; h: number; at: PingPong; light: Target; fresh: boolean }
  let fib: Fibres | null = null;
  /** Three pictures written together: place (32 bits: they are small steps), motion, and how that bends. */
  function makeFibres(): Fibres {
    const { w, h } = Q[quality.name], o = { internal: gl.RGBA32F, type: gl.FLOAT, filter: gl.NEAREST, attachments: 3 };
    return { w, h, at: new PingPong(gl, w, h, o), light: createTarget(gl, w, h, { internal: gl.RGBA16F, filter: gl.NEAREST }), fresh: true };
  }
  const freeFibres = (): void => { if (!fib) return; fib.at.dispose(); deleteTarget(gl, fib.light); fib = null; };
  let frame: Target | null = null, small: Target | null = null;

  // ── What moves ──
  const swell: S1 = { x: 0, v: 0 }, apart: S1 = { x: 0.8, v: 0 }, fold: S1 = { x: 0.5, v: 0 }, knot: S1 = { x: 0, v: 0 }, away: S1 = { x: 0, v: 0 }, whip = { x: 0 }, back = { x: 0 };
  let level = 0.4, bass = 0.4, calm = 0, wound = 0, grip = 1, rate = 0.8, turn = rng() * 6, turnAim = turn, lean = 0, glint = 0, heat = 0, flash = 0, blaze = 0, fire = 0, palMix = 0.8, length = 0.5;
  const mids: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], was: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], axes: Vec3[] = [[0, 0, 1], [0, 1, 0], [1, 0, 0]], uC = new Float32Array(12), uW = new Float32Array(12), uV = new Float32Array(9);
  const seen = { axis: [0, 0, 1] as Vec3, mid: [0, 0, 0] as Vec3 };
  const director = new Director(shots(() => seen.axis, () => seen.mid), rng, [0, 0, 0], { blend: 5, heroBlend: 2, reactive: true, punch: 0, surge: 0, dropRoll: 0.5 });
  const pin = params?.get('camShot'); if (pin) { const i = director.shots.findIndex((s) => s.name === pin); if (i >= 0) director.pinned = i; }
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 }), last: { p: StyleContext['palette']; fade: number } | null = null;
  const thumbs: { cam: Cam; w: number; h: number; done: (u: string | null) => void }[] = [];
  let hit: [number, number, number, number] = [0, 0, 0, 0], burst = 0, push = 0, kickN = 0, stepDt = 0;

  /** The bodies turn round each other and precess: everything slow, everything by its own clock. */
  function pose(dt: number, first: boolean): void {
    const s = apart.x, a = turn, big = 1 + 0.13 * swell.x - 0.20 * knot.x, q = 1 - 0.55 * knot.x;
    const at: Vec3[] = [
      [0.26 * s * Math.cos(a), 0.18 * s * Math.sin(a * 0.7), 0.26 * s * Math.sin(a)],
      [-0.92 * s * Math.cos(a + 0.5 * Math.sin(a * 0.31)), 0.52 * s * Math.sin(a * 0.83 + 1), -0.92 * s * Math.sin(a + 0.5 * Math.sin(a * 0.31))],
      [1.02 * s * Math.cos(a * 0.62 + 2.1) * Math.cos(lean), 1.02 * s * Math.sin(a * 0.62 + 2.1), 0.8 * s * Math.sin(lean + a * 0.4)],
    ];
    const ax: Vec3[] = [unit([Math.sin(time * 0.053 + lean), 0.55 + 0.4 * Math.sin(time * 0.071), Math.cos(time * 0.053 + lean)]), unit([Math.cos(time * 0.067 + 1), Math.sin(time * 0.059), 0.5]), unit([0.4, Math.cos(time * 0.083), Math.sin(time * 0.083 + 2)])];
    for (let k = 0; k < 3; k++) {
      // (Smoothed, so that a new shape after a drop is flown to, not jumped to.)
      const e = first ? 1 : follow(dt, 0.5); for (let j = 0; j < 3; j++) { was[k][j] = mids[k][j]; mids[k][j] += (at[k][j] - mids[k][j]) * e; axes[k][j] += (ax[k][j] - axes[k][j]) * e; }
      const x = unit(axes[k]), spin = rate * [1, -1.35, 1.7][k] * mix(1, k === 0 ? 1 : 0.6, knot.x), r = SIZE[k] * big * (k === 0 ? mix(q, 1, 0.35) : q);
      uC.set([...mids[k], r], k * 4); uW.set([x[0] * spin, x[1] * spin, x[2] * spin, [1.12, 0.92, 1.05][k]], k * 4);
      for (let j = 0; j < 3; j++) uV[k * 3 + j] = first || dt <= 0 ? 0 : (mids[k][j] - was[k][j]) / dt;
    }
    const e = first ? 1 : follow(dt, 1.2), x = unit(axes[0]); for (let j = 0; j < 3; j++) { seen.axis[j] += (x[j] - seen.axis[j]) * e; seen.mid[j] += (mids[0][j] - seen.mid[j]) * e; } if (first) seen.axis = [...x];
  }

  /** The fibres one step on, and counted into the grid. */
  function move(dt: number): void {
    if (!fib) fib = makeFibres(); const { w, h, at } = fib, q = Q[quality.name]; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);
    gl.bindFramebuffer(gl.FRAMEBUFFER, at.write.fb); gl.viewport(0, 0, w, h); gl.useProgram(sim.prog);
    setUniforms(gl, sim, {
      u_pos: at.read.tex[0], u_vel: at.read.tex[1], u_bend: at.read.tex[2], u_curl: curlT, u_ridge: ridgeT, u_wayA: [...moves.path.a, moves.path.r], u_wayB: [...moves.path.b, moves.path.k], u_c: uC, u_w: uW, u_cv: uV, u_time: [time, dt, (0.35 + 0.55 * level + 0.9 * calm) * (1 - 0.7 * knot.x), (0.25 + 0.75 * fold.x) * (1 - 0.6 * knot.x)],
      u_hold: [grip, (0.6 + 0.6 * calm) * (1 - 0.4 * knot.x), mix(0.45, 1.15, calm) * (1 - 0.6 * knot.x), kickN], u_hit: hit, u_burst: [burst, whip.x, push, fib.fresh ? 1 : 0],
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3); at.swap(); fib.fresh = false; hit[3] = 0; burst = 0; push = 0; whip.x = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cells.fb); gl.viewport(0, 0, cells.w, cells.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(splat.prog); setUniforms(gl, splat, { u_pos: at.read.tex[0], u_every: q.every, u_wide: w, u_k: 1 }); gl.drawArrays(gl.POINTS, 0, Math.floor((w * h) / q.every)); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, denF); gl.viewport(0, 0, GRID, GRID); gl.useProgram(blur.prog); setUniforms(gl, blur, { u_t: cells.tex[0] });
    for (let z = 0; z < GRID; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, denT, 0, z); gl.uniform1i(blur.u.u_z, z); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindTexture(gl.TEXTURE_3D, denT); gl.generateMipmap(gl.TEXTURE_3D); gl.bindVertexArray(null);
  }

  function picture(t: Target, c: Cam, p: StyleContext['palette']): void {
    const { w, h, at, light } = fib!, q = Q[quality.name], b = camBasis(c), vp = viewProj(c.eye, c.target, c.fov, t.w / t.h, 0.03, 60), A = t.w / t.h;
    if (Math.abs(c.roll) > 1e-4) { const s = Math.sin(c.roll), k = Math.cos(c.roll); for (let j = 0; j < 4; j++) { const x = vp[j * 4] * A, y = vp[j * 4 + 1]; vp[j * 4] = (x * k + y * s) / A; vp[j * 4 + 1] = y * k - x * s; } }
    // The key light stands beside the camera and wanders a little; the back light opposite, behind the mass.
    const sw = 0.75 * Math.sin(time * 0.083), up = 0.55 + 0.25 * Math.sin(time * 0.061), dir = (r: number, u: number, f: number): Vec3 => unit([0, 1, 2].map((j) => b.right[j] * r + b.up[j] * u + b.fwd[j] * f));
    const key = dir(Math.cos(sw), up, -0.42 + 0.5 * Math.sin(sw)), back = dir(-Math.cos(sw) * 0.8, 0.15 - up * 0.4, 0.75), cell = (2 * HALF) / GRID, thick = THICK / ((w * h) / q.every) / cell ** 3;
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty);
    const sh = shadeOf(quality.name); gl.bindFramebuffer(gl.FRAMEBUFFER, light.fb); gl.viewport(0, 0, w, h); gl.useProgram(sh.prog); setUniforms(gl, sh, { u_pos: at.read.tex[0], u_den: denT, u_eye: c.eye, u_key: key, u_back: back, u_thick: thick }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const m = palMix, white = (v: readonly number[], k: number): number[] => v.map((x) => mix(1, x, k)), scale = Math.sqrt(FULL / (w * h)), few = scale, seg = Math.hypot(...c.eye) < CLOSE ? 4 : 2;
    const prim = rgb(p.primary), sec = rgb(p.secondary), hi = rgb(p.highlight), acc = rgb(p.accent), glow = 1 + 0.30 * flash + 0.6 * knot.x + 0.2 * bass;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(draw.prog);
    setUniforms(gl, draw, {
      u_pos: at.read.tex[0], u_vel: at.read.tex[1], u_bend: at.read.tex[2], u_light: light.tex[0], u_key: key, u_curl: curlT, u_wide: w, u_vp: vp, u_res: [t.w, t.h], u_line: [WIDE * scale, SHUTTER * mix(0.35, 1.8, length), LONG * mix(0.5, 1.5, length), BRIGHT * few * (length < 0.5 ? mix(1.9, 1, length * 2) : mix(1, 0.78, length * 2 - 1))], u_lens: [t.h / 2 / Math.tan(c.fov / 2), seg, 6.5 * moves.rush, time], u_sc: white(hi, m * 0.45).map((x) => x * 4.6 * glow),
      u_kc: white(hi, m * 0.25).map((x) => x * 5.6 * glow), u_bc: white(acc, m).map((x) => x * (1.5 + 1.8 * flash)), u_ac: white(prim, m).map((x, i) => mix(x, sec[i], 0.3 * m) * 0.62), u_a: white(prim, m * 0.85), u_b: white(sec, m * 0.85), u_hc: white(acc, m * 0.8).map((x) => x * (1.0 + 0.35 * heat)), u_eye: c.eye,
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (seg + 1), w * h); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  function develop(t: Target, p: StyleContext['palette'], k: number): void { gl.disable(gl.BLEND); gl.useProgram(film.prog); setUniforms(gl, film, { u_t: t.tex[0], u_bg: rgb(p.primary, 0.010 + 0.012 * level).map((x, i) => x * mix(1, 1, i)), u_exp: 1, u_k: k }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
  function drawThumb(q: (typeof thumbs)[number]): void {
    if (!last || !fib || typeof document === 'undefined') { q.done(null); return; }
    if (!small || small.w !== q.w || small.h !== q.h) { deleteTarget(gl, small); small = createTarget(gl, q.w, q.h, { internal: gl.RGBA16F }); }
    picture(small, q.cam, last.p); const out = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, q.w, q.h); develop(small, last.p, 1);
    const px = new Uint8ClampedArray(q.w * q.h * 4); gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px); deleteTarget(gl, out);
    const cv = document.createElement('canvas'); cv.width = q.w; cv.height = q.h; const im = new ImageData(q.w, q.h); for (let y = 0; y < q.h; y++) im.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; cv.getContext('2d')!.putImageData(im, 0, 0); q.done(cv.toDataURL('image/jpeg', 0.86));
  }
  const scenes: SceneControl = {
    list: () => director.shots.map((x) => ({ id: x.name, label: x.label ?? x.name })), current: () => director.shots[director.current].name, auto: () => director.auto, still: () => director.still,
    set(o) { if (o.auto !== undefined) director.auto = o.auto; if (o.still !== undefined) { director.still = o.still; if (o.instant) director.settle(); } if (o.id !== undefined) { const i = director.shots.findIndex((x) => x.name === o.id); if (i >= 0) director.go(i, o.instant); } },
    thumb(id, w, h) { const s = director.shots.find((x) => x.name === id); return s ? new Promise((done) => thumbs.push({ cam: s.at(s.thumbAt ?? 4, 0.5), w, h, done })) : Promise.resolve(null); },
  };
  pose(0, true);

  return {
    id: 'fibre',
    scenes: () => scenes,
    setOption(key, v) { if (key === 'palMix') palMix = sat(v); else if (key === 'length') length = sat(v); },
    update(ctx: StyleContext) {
      const dt = Math.min(ctx.dt, 0.05), d = drive; time += dt; d.update(ctx); mel.update(ctx.frame.spectrum_bars, ctx.analysisFrames); drums.update(ctx.frame.spectrum_bars, ctx.analysisFrames, d.kicksNow > 0, d.snaresNow > 0); if (d.dropNow) drums.start();
      level += (d.level - level) * follow(dt, 0.8); bass += (sat(d.bass) - bass) * follow(dt, d.bass > bass ? 0.06 : 0.25); calm += (d.calm - calm) * follow(dt, 1.5);
      const build = d.build > 0.01; wound += ((build ? 0.3 + 0.7 * d.build : 0) - wound) * follow(dt, build ? 0.35 : 0.2);
      if (d.kicksNow) {
        // Each kick somewhere else, but always on a side that shows: towards the camera and to one side of it.
        kickN++; const b = camBasis(cam), a = kickN * 2.399963, s = 0.35 + 0.65 * d.kick, k = unit([0, 1, 2].map((j) => b.right[j] * Math.cos(a) * 0.95 + b.up[j] * Math.sin(a) * 0.95 - b.fwd[j] * 0.55)), body = kickN % 3 === 2 ? 1 : 0, r = uC[body * 4 + 3];
        hit = [mids[body][0] + k[0] * r * 0.85, mids[body][1] + k[1] * r * 0.85, mids[body][2] + k[2] * r * 0.85, s]; push = 0.05 * s; swell.v += 1.5 * s; blaze = Math.max(blaze, s);
      }
      blaze *= Math.exp(-dt / 0.16); flash += (blaze - flash) * follow(dt, blaze > flash ? 0.016 : 0.004); if (d.snaresNow) whip.x = Math.max(whip.x, 1.5 * d.snare); if (d.hatsNow) glint = Math.max(glint, d.hats); glint *= Math.exp(-dt / 0.08);
      if (d.dropNow) { burst = 2.1; grip = 0; if (director.still) away.v += 1.2; fire = 1; knot.v = 0; turnAim += 1.7 + 2.2 * rng(); lean = (rng() - 0.5) * 2.4; }
      fire *= Math.exp(-dt / 0.9); heat += (fire - heat) * follow(dt, 0.03); grip += (mix(1, 0.42, calm) - grip) * follow(dt, grip < 0.4 ? 1.0 : 0.9);
      const strong = sat(mel.strong);
      spring(swell, 0.9 * bass * level, 9, dt); spring(knot, wound, 6, dt); spring(fold, mix(0.35, 1, 0.5 * strong + 0.5 * level), 1.6, dt); spring(apart, mix(0.72 + 0.35 * strong, 1.15, calm) * (1 - 0.88 * wound), 1.4 + 3 * wound, dt);
      rate += ((0.9 + 1.7 * level) * (1 - 0.45 * calm) + 5.2 * wound * wound + 0.5 * flash - rate) * follow(dt, 0.25);
      turnAim += dt * (0.16 + 0.34 * level) * (1 - 0.4 * calm); turn += (turnAim - turn) * follow(dt, 0.6); pose(dt, false);
      // (The wide shots carry on under a move. Where it was seen from a side, a move leaves it on another: so the hero shot isn't cut to on a drop.)
      const wide = director.update({ dt, energy: level, kick: 0, drop: false, breakdown: d.breakdownNow, calm: d.calm, build: 0 });
      cam = moves.update(wide, { dt, drop: d.dropNow, kick: d.kicksNow ? d.kick : 0, drums: drums.on, energy: level, calm, build, still: director.still || director.pinned !== null });
      // A build pulls the mass together, and the camera slowly in after it; the drop lets both go.
      back.x += ((moves.flying ? 0 : wound) - back.x) * follow(dt, moves.flying ? 0.35 : 1.2); { const k = 1 - 0.20 * back.x; cam = { ...cam, eye: V(cam.eye[0] * k, cam.eye[1] * k, cam.eye[2] * k) }; }
      spring(away, 0, 1.7, dt); { const k = 1 + 0.42 * away.x; cam = { ...cam, eye: V(cam.eye[0] * k, cam.eye[1] * k, cam.eye[2] * k) }; }
      if (ctx.width < ctx.height) cam = { ...cam, eye: V(cam.eye[0] * 1.18, cam.eye[1] * 1.18, cam.eye[2] * 1.18), fov: Math.min(1.75, cam.fov * 1.4) };
      stepDt += dt;
    },
    render(ctx: StyleContext) {
      last = { p: ctx.palette, fade: drive.fade }; const q = Q[quality.name]; if (stepDt > 0 || !fib) { move(Math.min(stepDt, 0.05)); stepDt = 0; }
      if (thumbs.length) drawThumb(thumbs.shift()!);
      const k = Math.min(q.px, Math.sqrt((q.max * 1e6) / (ctx.width * ctx.height))), w = Math.max(64, Math.round(ctx.width * k)), h = Math.max(64, Math.round(ctx.height * k));
      if (!frame || frame.w !== w || frame.h !== h) { deleteTarget(gl, frame); frame = createTarget(gl, w, h, { internal: gl.RGBA16F }); }
      picture(frame, cam, ctx.palette); ctx.bindScene(); develop(frame, ctx.palette, 0.55 + 0.45 * drive.fade);
      Object.assign(ctx.post, { exposure: 1, bloom: 0.28, bloomThreshold: 0.72, vignette: 0.25, grain: 0.03, tonemap: 'none', flash: 0 });
    },
    setQuality(q) { if (q.name !== quality.name) freeFibres(); quality = q; },
    dispose() {
      for (const t of thumbs) t.done(null); freeFibres(); deleteTarget(gl, frame); deleteTarget(gl, small); deleteTarget(gl, cells); gl.deleteFramebuffer(denF); gl.deleteVertexArray(empty);
      [curlT, ridgeT, denT].forEach((t) => gl.deleteTexture(t)); [sim, splat, blur, draw, film, ...shades.values()].forEach((p) => gl.deleteProgram(p.prog));
    },
  };
}
