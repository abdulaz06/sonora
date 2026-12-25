/**
 * Oculus (1.3, D121): you stand inside a vast concrete room, and light comes in.
 *
 * Six closed rooms (oculus-rooms.ts) over still, dark water. All the light comes through their openings: the sky, the
 * sun as one hard beam, and a second light through a slit in a wall. The concrete is grey and stays grey; the palette
 * only colours the light.
 *   real        plain geometry with multisampled edges; the light's bounces baked by a path tracer (one number a
 *               point: colour and brightness stay live); the sun and the slit with shadow maps; the water a second
 *               picture of the room, mirrored; the beams exact prisms of the openings, so haze exists nowhere else
 * The camera flies through each room without a cut, paced by the track (oculus-flight.ts), and never bumps on a beat; it
 * leaves by the door, and Auto lets it do so only as a loud part ends (oculus-doors.ts).
 * Each sound has its own job (D123):
 *   kick        the next lights of the show; a strong one shoves the water, and waves come off the walls (between them it is a mirror)
 *   snare       the slit's light, and the blades across the big opening swing
 *   hats        lit places twinkle
 *   bass        the mist in the beams is pushed about
 *   melody      the beam sways and widens with it, and the water's light climbs the walls
 *   soft notes  (where there are no drums) a single drip through the beam, its ring, a slow pulse of light
 *   build       the opening narrows, the light turns low, the show rolls faster, the water trembles more and more
 *   drop        everything opens, the whole pool heaves, and rain in the beams that thins over eight seconds
 * Scenes: the rooms. Still: the camera glides to the room's one picked view and rests there (D128).
 *
 * The shaders (oculus-fine-glsl.ts; what each hall is, oculus-hall-glsl.ts) stand up to a metre's distance (D124, D129):
 *   bars of light   blades across the opening: a groove turns them into the light, hats nudge, snares swing them
 *   mist            in the beam only: pushed by the bass, parted by a drop
 *   the pool        has no floor: the beam goes down into it until the water has taken it
 *   the light show  in the wall's pockets, the slit and the blades (oculus-show.ts, D125, D126)
 */
import { createRng, type Vec3 } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import { trackAsset } from '../../engine/assets';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { camBasis, type Cam } from '../shared/director';
import { createTarget, deleteTarget, makeProgram, makeProgramLater, setUniforms, type Program, type Target, type UniformValue } from '../shared/gl';
import { Drive } from './drive';
import { BRIGHT_F, DEPTH_F, SOLID_F, DOWN_F, FULL, GROUPS, MAXP, MESH_V, RIP_F, RUN, SKY_V, UP_F } from './oculus-glsl';
import { BAYS, BEAM, LIES, Show } from './oculus-show';
import { CAUS_F, CAUS_V, FOG_F, GRADE_FINE_F, MESH_FINE_F, RAIN_FINE_F, RAIN_FINE_V, SHAFT_FINE_F, SKY_FINE_F, WATER_FINE_F } from './oculus-fine-glsl';
import { HALLS, places, sourceOf } from './oculus-hall-glsl';
import { buildMesh, readCharts, STRIDE, type Charts } from './oculus-mesh';
import { Drums, Melody } from './oculus-music';
import { Doors } from './oculus-doors';
import { createWater, type Grain, type Water } from './oculus-water';
import { Flight, FLIGHTS } from './oculus-flight';
import { ASCENT, TANK, castRay, ROOM_IDS, ROOM_LABELS, ROOMS, triangles, type Portal, type Room } from './oculus-rooms';
import { shotCam } from './oculus-shots';
import CHARTS from '../../assets/oculus/charts.json';

const FILES = import.meta.glob('../../assets/oculus/*.{jpg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const file = (n: string): string => FILES[`../../assets/oculus/${n}`] ?? '';

/** Real work per quality: the size it is drawn at (a share of the screen's, and at most so many million pixels), edge samples, mirror size, shadow map, beam size (1/n), how the water is worked out, raindrops. */
const Q: Record<QualityParams['name'], { px: number; max: number; ms: number; ref: number; sm: number; sh: number; levels: number; grain: Grain; rain: number; fine: { steps: number; hall: number; cuts: number; depths: number; /** Looks at the mirrored room along a streak in the water. */ taps: number; net: number; sheet: number; tex: number; crowns: number; smear: number } }> = {
  ultra: { px: 1, max: 99, ms: 4, ref: 1, sm: 4096, sh: 1, levels: 6, grain: { cell: 0.08, reach: 8, skin: 512 }, rain: 7000, fine: { steps: 40, hall: 20, cuts: 14, depths: 20, taps: 13, net: 768, sheet: 300, tex: 2048, crowns: 1000, smear: 16 } },
  high: { px: 1, max: 99, ms: 4, ref: 1, sm: 3072, sh: 2, levels: 6, grain: { cell: 0.1, reach: 8, skin: 256 }, rain: 5200, fine: { steps: 28, hall: 14, cuts: 10, depths: 14, taps: 9, net: 512, sheet: 220, tex: 2048, crowns: 700, smear: 12 } },
  medium: { px: 0.9, max: 1.7, ms: 4, ref: 0.5, sm: 1024, sh: 3, levels: 5, grain: { cell: 0.12, reach: 8, skin: 256 }, rain: 2600, fine: { steps: 7, hall: 5, cuts: 5, depths: 6, taps: 7, net: 256, sheet: 110, tex: 2048, crowns: 300, smear: 5 } },
  low: { px: 0.75, max: 2, ms: 2, ref: 0.5, sm: 1024, sh: 3, levels: 4, grain: { cell: 0.15, reach: 6, skin: 128 }, rain: 1300, fine: { steps: 4, hall: 3, cuts: 3, depths: 4, taps: 5, net: 256, sheet: 80, tex: 1024, crowns: 0, smear: 3 } },
};
const NEAR = 0.1, FARZ = 260;
/** How hard the strongest kick shoves the water (m/s at a wall). */
const SHOVE = 0.55;
/** How dark the rooms are (setting: 0 as they were, 1 all but black but for the openings and the show). */
const DARK = 0.7;
/** Where a drip starts to catch the light (m), and how bright falling water is. */
const DRIP = 5, RAINLIGHT = 15;
/** The blades across a round opening: how far apart, half their width (m), and which way they lie apart (x, z). */
const BLADE = { apart: 1.42, half: 0.66, way: [0.921, -0.390] } as const;
/** How long the shutter is open (s): what the camera's movement smears. */
const SHUTTER = 1 / 120;
/** Daylight: sun, sky, and the slit's (linear, luminance 1). */
/** How far the eye opens in the dark before a drop (stops): dark, but always readable. */
const NIGHT: Record<string, number> = { oculus: 1.75, cross: 1.7, baths: 1, atrium: 1.8, portals: 1.1, stair: 1.35 };
/** The show's white, and each room's own colour for it (setting: Mood). */
const COLD = [0.80, 1.0, 1.22] as const;
const MOOD: Record<string, readonly number[]> = { oculus: [0.55, 0.95, 1.75], cross: [1.7, 0.92, 0.36], baths: [1.95, 0.78, 0.40], atrium: [0.62, 1.15, 0.86], portals: [0.42, 1.02, 1.95], stair: [2.5, 0.60, 0.22] };
/** How many stops less the show's lights throw across a room when it is black. */
const THROWN: Record<string, number> = { cross: 1.8, baths: 0.7, stair: 2.0 };
/** How much of the show's light the whole room gives back. */
const REVEAL: Record<string, number> = { oculus: 0.02, cross: 0.006, baths: 0.012, atrium: 0.02, portals: 0.02, stair: 0.008 };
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

/** The palette's strongest colour: the accent, unless another is far more of a colour than it. */
function strongest(p: StyleContext['palette']): readonly number[] { const c = (x: readonly number[]): number => Math.max(...x) - Math.min(...x); return [p.primary, p.secondary, p.highlight].reduce<readonly number[]>((a, b) => (c(b) > c(a) * 1.35 ? b : a), p.accent); }
/** The palette's colour as a light throws it: as strong as it comes, as bright as white. */
function vivid(c: readonly number[]): Vec3 { const n = lightOf(c), g = 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]; return mul(n.map((x) => Math.max(0.02, g + (x - g) * 1.4)) as Vec3, 1); }

interface RoomGL { r: Room; vao: WebGLVertexArrayObject; buf: WebGLBuffer[]; seen: number; all: number; lA: WebGLTexture; lB: WebGLTexture; ch: Charts; csm: WebGLTexture | null; cutVP: Float32Array; land: Vec3[]; /** Points of the water the sun reaches, for each place on its path. */ lit: [number, number][][]; lo: Vec3; hi: Vec3; /** The camera's way through it. */ fly: Flight }
interface Heavy { water: Program; mesh: Program; shaft: Program; sky: Program; rain: Program; grade: Program }
interface Light { open: number; s: number; sun: number; sky: number; cut: number; dim: number; /** How used to the dark the eye is: 1 opens the exposure by 0.42 stops. */ eye: number; time: number;
  /** The slabs' own places; the light's strength along the openings (RUN texels: as it lands, as it bounces, the niches' lights). */ v: number[]; run: Float32Array; /** How much of the show burns, all in all, and how much of it in colour. */ all: [number, number];
  /** How much of the slit is lit, all in all. */ strokeM: number;
  /** The net of light the ripples throw: its clock, how sharp, how high up the walls. */ net: number; sharp: number; climb: number;
  wat: Pick<Water, 'tex' | 'box' | 'skin' | 'rough' | 'patch'>; flow: Vec3; rain: number; rainT: number; drips: Float32Array; drip: number;
  /** Rooms seen from close by: how far the blades are turned from the sun (rad); rings on the water; the vapour: pushed outward (m), parted (how far out, how much). */ tilt: number; rings: number; push: number; part: [number, number];
  /** The pockets' lights (oculus-show.ts); how far the slit has the palette's colour. */ pockets: Float32Array; slitHue: number;
  /** The camera a moment ago and how long ago (s), for the shutter. */ was: Cam | null; ago: number }
interface Frame { /** The picture's size, and the size it is drawn at. */ W: number; H: number; w: number; h: number; q: QualityParams['name']; ms: WebGLFramebuffer; rb: WebGLRenderbuffer[]; col: WebGLTexture; dep: WebGLTexture; fb: WebGLFramebuffer; rcol: WebGLTexture; rdep: WebGLTexture; rfb: WebGLFramebuffer; rw: number; rh: number; sh: Target; glow: Target[] }

/** The part of the screen (0 to 1: left, bottom, right, top) the pool can show in, with a margin. */
function onScreen(vp: ArrayLike<number>, pool: Room['pool']): [number, number, number, number] {
  const [x0, z0, x1, z1] = 'r' in pool ? [-pool.r, -pool.r, pool.r, pool.r] : pool.box, near = 0.05, M = 0.15;
  const at = (x: number, z: number): number[] => [0, 1, 3].map((i) => vp[i] * x + vp[8 + i] * z + vp[12 + i]);
  const c = [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)], b: [number, number, number, number] = [1, 1, 0, 0];
  const put = (p: number[]): void => { const u = (p[0] / p[2]) * 0.5 + 0.5, v = (p[1] / p[2]) * 0.5 + 0.5; b[0] = Math.min(b[0], u - M); b[1] = Math.min(b[1], v - M); b[2] = Math.max(b[2], u + M); b[3] = Math.max(b[3], v + M); };
  c.forEach((p, i) => { const q = c[(i + 1) % 4]; if (p[2] > near) put(p); if ((p[2] > near) !== (q[2] > near)) { const k = (near - p[2]) / (q[2] - p[2]); put(p.map((v, j) => v + (q[j] - v) * k)); } });
  return [Math.max(0, b[0]), Math.max(0, b[1]), Math.min(1, Math.max(0, b[2])), Math.min(1, Math.max(0, b[3]))];
}

export function createOculusStyle(deps: StyleDeps): VisualStyle {
  const { gl } = deps;
  const rng = createRng(deps.seed ^ 0x0c17), drive = new Drive();
  let quality = deps.quality, palMix = 0.35, dark = DARK, tall = false, dead = false;
  /** The show lights' colour: 0 white, 1 each room's own, 2 the palette's. And whether the camera rests. */
  let lightColour = 0, still = false;

  // ── Programs (the heavy ones per quality) ──
  const P = {
    depth: makeProgram(gl, MESH_V, DEPTH_F), solid: makeProgram(gl, MESH_V, SOLID_F),
    bright: makeProgram(gl, FULL, BRIGHT_F), down: makeProgram(gl, FULL, DOWN_F), up: makeProgram(gl, FULL, UP_F),
  };
  const perQ = new Map<string, Heavy>();
  /** Those of a room, on their way: they compile in the background, so nothing stops for them. */
  type Later = { [K in keyof Heavy]: ReturnType<typeof makeProgramLater> };
  const coming = new Map<string, Later>();
  const start = (l: QualityParams['name'], id: string): Later => {
    const key = `${l} ${id}`, F = Q[l].fine, h = HALLS[id], s = h ? sourceOf(h) : { mesh: MESH_FINE_F, water: WATER_FINE_F, shaft: SHAFT_FINE_F, sky: SKY_FINE_F, rain: RAIN_FINE_V }; let p = coming.get(key);
    if (!p) { p = { mesh: makeProgramLater(gl, MESH_V, s.mesh, l === 'ultra' || l === 'high' || (l === 'medium' && id === 'portals') ? '#define GLOWS' : ''), water: makeProgramLater(gl, MESH_V, s.water, `#define DEPTHS ${F.depths}\n#define TAPS ${F.taps}`), shaft: makeProgramLater(gl, FULL, s.shaft, `#define STEPS ${F.steps}\n#define HSTEPS ${F.hall}\n#define CUTS ${F.cuts}`), sky: makeProgramLater(gl, SKY_V, s.sky), rain: makeProgramLater(gl, s.rain, RAIN_FINE_F), grade: makeProgramLater(gl, FULL, GRADE_FINE_F, `#define SMEAR ${F.smear}${l === 'high' ? '' : '\n#define DOTS'}`) }; coming.set(key, p); }
    return p;
  };
  /** Is a room's look compiled for this quality? (`now`: wait for it.) */
  const compiled = (l: QualityParams['name'], id: string, now = false): Heavy | null => {
    const key = `${l} ${id}`; let p = perQ.get(key) ?? null; if (p) return p;
    const s = start(l, id), o: Partial<Heavy> = {}; for (const k of Object.keys(s) as (keyof Heavy)[]) { const q = s[k].get(now); if (!q) return null; o[k] = q; }
    p = o as Heavy; perQ.set(key, p); return p;
  };
  /** A room's programs for a quality. While those of a new quality compile, the old ones do. */
  const forQ = (l: QualityParams['name'], id: string): Heavy => compiled(l, id) ?? (['ultra', 'high', 'medium', 'low'] as const).map((x) => perQ.get(`${x} ${id}`)).find(Boolean) ?? compiled(l, id, true)!;
  const none = gl.createVertexArray()!;
  const tri = (): void => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  const waters = createWater(gl, tri);
  let water: Water | null = null, waterOf = '';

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
  /** A scan's mean brightness (linear), read from its last mip once it is in. */
  const meanOf = (t: WebGLTexture, mip = 10): number => {
    const f = gl.createFramebuffer()!, px = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, mip);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    const [r, g, b] = [...px].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4); return px[1] ? 0.2126 * r + 0.7152 * g + 0.0722 * b : 0.14;
  };
  const runT = texOf(gl.RGBA16F, RUN, 1, gl.RGBA, gl.FLOAT, gl.LINEAR);
  // The fine ripple's slopes (drawn once).
  const rip = texOf(gl.RGBA16F, 512, 512, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
  {
    const p = makeProgram(gl, FULL, RIP_F), f = fbOf(rip, null);
    gl.viewport(0, 0, 512, 512); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p.prog); setUniforms(gl, p, { u_zero: 0 }); tri();
    gl.deleteFramebuffer(f); gl.deleteProgram(p.prog); repeat(rip); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // The ripples' light, folded (r: on the pool's floor, g: up on the walls), the vapour, the three concretes.
  let caus: { t: WebGLTexture; fb: WebGLFramebuffer; n: number; p: Program } | null = null, fog: WebGLTexture | null = null;
  const fineT = { a1: grey([97, 93, 89, 255]), n1: grey([128, 128, 178, 255]), a2: grey([80, 76, 66, 255]), n2: grey([128, 128, 175, 255]) };
  const mean3 = [0.083, 0.109, 0.072]; let fineSize = 0;
  const scan = async (n: string, size: number): Promise<[WebGLTexture, WebGLTexture]> => { const [a, b] = await Promise.all([image(file(`${n}-a.jpg`), gl.SRGB8_ALPHA8, true, size), image(file(`${n}-n.jpg`), gl.RGBA8, true, size)]); return [a, b]; };
  /** The two concretes every room has (floors and steps; ceilings). */
  async function loadFine(size: number): Promise<void> {
    if (fineSize === size) return; fineSize = size;
    const m = (await Promise.all(['cast', 'damp'].map((n) => scan(n, size)))).flat();
    if (dead) { m.forEach((t) => gl.deleteTexture(t)); return; }
    (['a1', 'n1', 'a2', 'n2'] as const).forEach((k, i) => { gl.deleteTexture(fineT[k]); fineT[k] = m[i]; });
    [fineT.a1, fineT.a2].forEach((t, i) => { mean3[i + 1] = meanOf(t, Math.log2(size)); });
  }
  /** The walls' own, a room's each: the last few used stay on the card. */
  interface Wall { a: WebGLTexture; n: WebGLTexture; mean: number; size: number; at: number; busy: Promise<void> | null }
  const walls = new Map<string, Wall>(), WALLS = 3; let wallClock = 0;
  const wallName = (id: string): string => HALLS[id]?.skin.name ?? 'boards';
  const wallOf = (id: string): Wall => {
    const n = wallName(id); let w = walls.get(n); if (!w) { w = { a: grey([85, 81, 77, 255]), n: grey([128, 128, 173, 255]), mean: 0.083, size: 0, at: 0, busy: null }; walls.set(n, w); }
    w.at = ++wallClock; return w;
  };
  function loadWall(id: string): Promise<void> {
    const w = wallOf(id), size = Q[quality.name].fine.tex; if (w.size >= size || typeof Image === 'undefined') return Promise.resolve();
    return (w.busy ??= scan(wallName(id), size).then(([a, n]) => {
      if (dead) { gl.deleteTexture(a); gl.deleteTexture(n); return; }
      gl.deleteTexture(w.a); gl.deleteTexture(w.n); w.a = a; w.n = n; w.size = size; w.mean = meanOf(a, Math.log2(size)); w.busy = null; w.at = ++wallClock;
      // (The one longest out of use makes room.)
      const l = [...walls.entries()].filter(([, x]) => x.size).sort((x, y) => x[1].at - y[1].at); while (l.length > WALLS) { const [k, x] = l.shift()!; gl.deleteTexture(x.a); gl.deleteTexture(x.n); walls.delete(k); }
    }));
  }
  function fineStart(): void {
    if (fog) return;
    const n = 64, p = makeProgram(gl, FULL, FOG_F), f = gl.createFramebuffer()!; fog = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, fog); gl.texStorage3D(gl.TEXTURE_3D, 5, gl.RGBA8, n, n, n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p.prog);
    for (let z = 0; z < n; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, fog, 0, z); setUniforms(gl, p, { u_z: z, u_size: n }); tri(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteProgram(p.prog);
    gl.bindTexture(gl.TEXTURE_3D, fog); gl.generateMipmap(gl.TEXTURE_3D); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.bindTexture(gl.TEXTURE_3D, null);
  }
  /** The ripples' light: a sheet of it folded by the waves, seen from above. */
  function fold(level: QualityParams['name'], t: number, sharp: number): WebGLTexture {
    const { net: n, sheet } = Q[level].fine;
    if (!caus || caus.n !== n) { const p = caus?.p ?? makeProgram(gl, CAUS_V, CAUS_F); if (caus) { gl.deleteTexture(caus.t); gl.deleteFramebuffer(caus.fb); } const x = texOf(gl.RGBA16F, n, n, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); repeat(x); caus = { t: x, fb: fbOf(x, null), n, p }; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, caus.fb); gl.viewport(0, 0, n, n); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(caus.p.prog); gl.bindVertexArray(none);
    const k = 0.75 + 0.8 * (sharp - 0.24) / 0.18;
    for (const [bend, o] of [[0.019 * k, [1, 0, 0, 0]], [0.036 * k, [0, 1, 0, 0]]] as const) { setUniforms(gl, caus.p, { u_time: t, u_n: sheet, u_bend: bend, u_out: [...o] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (sheet + 1), sheet); }
    gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, caus.t); gl.generateMipmap(gl.TEXTURE_2D);
    return caus.t;
  }
  const image = async (url: string, internal: number, tile: boolean, max = 0): Promise<WebGLTexture> => {
    const im = new Image(); im.src = url; await im.decode(); let m: HTMLImageElement | HTMLCanvasElement = im;
    if (max && im.width > max) { m = document.createElement('canvas'); m.width = max; m.height = Math.round((im.height * max) / im.width); const x = m.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, m.width, m.height); }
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
  const flight = (r: Room, foot: Vec3): Flight => new Flight(FLIGHTS[r.id], rng, foot);
  /** Still, or not, for a room (at once: it opens at rest). */
  function rest(g: RoomGL, atOnce: boolean): void { g.fly.still = still; if (atOnce) g.fly.settle(g.land[1]); }
  /** Get a room's scan and look ready before it is shown. */
  const ready = (i: number): boolean => { const id = ROOM_IDS[i]; return !!rooms[i] && wallOf(id).size > 0 && !!compiled(quality.name, id); };
  async function prepare(i: number): Promise<void> {
    const id = ROOM_IDS[i]; start(quality.name, id); await Promise.all([loadFine(Q[quality.name].fine.tex), loadWall(id)]);
    while (!dead && !compiled(quality.name, id)) await new Promise((r) => setTimeout(r, 25));
  }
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
    const lit = r.path.map((s) => { const o: [number, number][] = []; for (const p of ports) for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
      const u = (a + 0.5) / 3 - 1, v = (b + 0.5) / 3 - 1; if (p.disc && u * u + v * v > 1) continue;
      const q = [0, 1, 2].map((j) => p.c[j] + p.u[j] * u + p.v[j] * v - s[j] * 0.05) as Vec3, d = mul(s, -1), k = castRay(t, q, d), y = q[1] + d[1] * k; if (Math.abs(y) < 0.03 && k < 300) o.push([q[0] + d[0] * k, q[2] + d[2] * k]);
    } return o; });
    rooms[i] = { r, vao, buf: [vb, ib], seen: m.seen, all: m.index.length, lA, lB, ch, csm: null, cutVP: new Float32Array(16), land, lit, lo, hi, fly: flight(r, land[1]) };
    rest(rooms[i]!, true);
  }
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  // (oculusLog: what the room-change rule hears, for scripts/oculus/doors-sim.mjs.)
  const heard: number[][] | null = params?.has('oculusLog') ? ((window as unknown as { __doors: number[][] }).__doors = []) : null;
  const pinRoom = params?.get('oculusRoom') ?? '', pinShot = params?.get('camShot') ?? '', pinEye = params?.get('oculusEye')?.split(',').map(Number) ?? null; // (oculusEye: x,y,z of the eye, x,y,z it looks at, degrees: to look at one thing)
  let cur = Math.max(0, ROOM_IDS.indexOf(pinRoom)), next = -1, dip = 0, held = 0, asked = -1, auto = !pinRoom;
  const doors = new Doors();
  // The order Auto walks the rooms in: Oculus first, the others shuffled.
  const order = [0, ...(() => { const o = [1, 2, 3, 4, 5]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; })()];
  if (typeof Image !== 'undefined') {
    void trackAsset((async () => {
      await Promise.all([prepare(cur), loadRoom(cur)]);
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
  const moves = (g: RoomGL, open: number, v?: number[]): { m: Float32Array; p: Portal[]; frac: number } => {
    const a = g.r.at(open, v), m = new Float32Array(GROUPS * 3); a.moves.forEach((x, i) => m.set(x, i * 3));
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
  function makeFrame(W: number, H: number, level: QualityParams['name']): Frame {
    const q = Q[level], k = Math.min(q.px, Math.sqrt((q.max * 1e6) / (W * H))), w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k)), C = [gl.RGBA, gl.HALF_FLOAT] as const, rw = Math.max(2, Math.round(w * q.ref)), rh = Math.max(2, Math.round(h * q.ref));
    const col = texOf(gl.RGBA16F, w, h, ...C, gl.LINEAR), dep = depthTex(w, h, false), rcol = texOf(gl.RGBA16F, rw, rh, ...C, gl.LINEAR), rdep = depthTex(rw, rh, false);
    const ms = gl.createFramebuffer()!, rb: WebGLRenderbuffer[] = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    for (const [a, f] of [[gl.COLOR_ATTACHMENT0, gl.RGBA16F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const b = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, q.ms, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); rb.push(b); }
    gl.bindTexture(gl.TEXTURE_2D, rcol); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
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

  /** World to screen. */
  function viewOf(cam: Cam, aspect: number): Float32Array {
    const b = camBasis(cam), ty = Math.tan(cam.fov / 2), e = cam.eye, vp = new Float32Array(16);
    const vw = [b.right[0], b.up[0], -b.fwd[0], 0, b.right[1], b.up[1], -b.fwd[1], 0, b.right[2], b.up[2], -b.fwd[2], 0, -dot(b.right, e), -dot(b.up, e), dot(b.fwd, e), 1];
    const pr = [1 / (ty * aspect), 0, 0, 0, 0, 1 / ty, 0, 0, 0, cam.fx ?? 0, -(FARZ + NEAR) / (FARZ - NEAR), -1, 0, 0, (-2 * FARZ * NEAR) / (FARZ - NEAR), 0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) vp[i * 4 + j] += pr[k * 4 + j] * vw[i * 4 + k];
    return vp;
  }

  /** A hall's openings, as its shaders want them: each one's edges outside and inside, and how far along it a place is. */
  function edges(r: Room, ports: Portal[]): Record<string, UniformValue> {
    const ax = HALLS[r.id]!.axis === 'y' ? 1 : 2, h = ax === 1 ? 2 : 1, rc = new Float32Array(MAXP * 4), ri = new Float32Array(MAXP * 4), rg = new Float32Array(MAXP * 4), box = (p: Portal): number[] => { const a = Math.abs(p.u[0]) + Math.abs(p.v[0]), b = Math.abs(p.u[h]) + Math.abs(p.v[h]); return [p.c[0] - a, p.c[h] - b, p.c[0] + a, p.c[h] + b]; }, full = r.lids ? (fullOf.get(r.id) ?? r.at(1).portals) : ports;
    if (r.lids) fullOf.set(r.id, full);
    ports.forEach((p, i) => {
      const a = box(p), b = box(full[i]); rc.set(a, i * 4); ri.set(b, i * 4);
      // (From one end to the other of its longer side, unless the room says otherwise.)
      const k = p.along ?? (b[2] - b[0] > b[3] - b[1] ? [2 / (b[2] - b[0]), 0, -(b[2] + b[0]) / (b[2] - b[0])] : [0, 2 / (b[3] - b[1]), -(b[3] + b[1]) / (b[3] - b[1])]); rg.set([k[0] / 2.1, k[1] / 2.1, k[2] / 2.1 + 0.5, 0], i * 4);
    });
    return { u_np: ports.length, u_rc: rc, u_ri: ri, u_rg: rg, u_pl: [ports[0].c[ax], r.inner!, 0, 0] };
  }
  const fullOf = new Map<string, Portal[]>(), placeOf = new Map<string, Float32Array>(), gl4 = new Float32Array(64), gn4 = new Float32Array(64);
  /** What the show's lit places throw across a hall. */
  function throwOf(g: RoomGL, k: Float32Array): Record<string, UniformValue> {
    let p = placeOf.get(g.r.id); if (!p) placeOf.set(g.r.id, (p = places(g.r.id)));
    for (let i = 0; i < 16; i++) { const o = i * 8, len = k[o + 5] - k[o + 4]; for (let j = 0; j < 3; j++) { gl4[i * 4 + j] = p[i * 6 + j]; gn4[i * 4 + j] = p[i * 6 + 3 + j]; } gl4[i * 4 + 3] = k[o + 7]; gn4[i * 4 + 3] = (0.5 * (k[o] + k[o + 1]) + 0.5 * (k[o + 2] + k[o + 3]) * len + 0.3 * k[o + 6]) * (g.r.glow ?? 1) * 2 ** (-(THROWN[g.r.id] ?? 0.5) * dark); }
    return { u_gl: gl4, u_gn: gn4 };
  }
  /** How much of the show burns: the mean of its places, and how much of that is in the palette's colour. */
  const allOf = (s: Show): [number, number] => { let v = 0, h = 0; for (let i = 0; i < 16; i++) { const o = i * 8, x = 0.25 * (s.lights[o] + s.lights[o + 1] + s.lights[o + 2] + s.lights[o + 3]); v += x / 16; h += (x * s.lights[o + 7]) / 16; } return [v, v > 1e-4 ? h / v : 0]; };
  /** Which of a hall's sixteen places the camera faces (they go down its left side and come back up its right one). */
  function facing(r: Room, e: Vec3, l: readonly number[]): number {
    // (Towers: the one most nearly ahead, half way up.)
    if (LIES[r.id] === 'blocks') { let b = 0, k = -9; TANK.blocks.forEach((q, i) => { const x = (q[0] + q[2]) / 2 - e[0], z = (q[1] + q[3]) / 2 - e[2], d = Math.hypot(x, z), a = (x * l[0] + z * l[2]) / d - 0.02 * d; if (a > k) { k = a; b = i; } }); return b * 4 + 1.5; }
    if (LIES[r.id] === 'stack') return Math.min(14, Math.max(2, -(e[2] + l[2] * 15) / (ASCENT.per * ASCENT.d)));
    // (A valley: the side it looks at, half way up; along it, both sides from the water up.)
    if (r.id === 'atrium') return l[0] < -0.6 ? 3.5 : l[0] > 0.6 ? 11.5 : 15.5;
    const s = r.side!; if (Math.abs(l[0]) < 1e-3) return l[2] < 0 ? 7.5 : 15.5; const t = ((l[0] < 0 ? -s.x : s.x) - e[0]) / l[0], i = (e[2] + l[2] * Math.max(0, t) - s.z0) / (s.z1 - s.z0) * 8 - 0.5;
    return i < -0.5 ? 7.5 : i > 7.5 ? 15.5 : l[0] < 0 ? 7 - i : 8 + i;
  }

  // ── A picture of a room ──
  function picture(f: Frame, g: RoomGL, cam: Cam, L: Light, pal: StyleContext['palette'], out: () => void): void {
    const q = Q[f.q], r = g.r, hall = !!HALLS[r.id], pq = forQ(f.q, r.id), wall = wallOf(r.id);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST);
    // The ripples' light, moving.
    fineStart(); gl.disable(gl.DEPTH_TEST); fold(f.q, L.net, L.sharp);
    gl.bindTexture(gl.TEXTURE_2D, runT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RUN, 1, gl.RGBA, gl.FLOAT, L.run);

    // Light: where the sun is on its path (and how much each baked place counts), what the slabs leave open.
    const x = sat(L.s) * 3, i0 = Math.min(2, Math.floor(x)), fr = x - i0, sun = nz(mixV(r.path[i0], r.path[i0 + 1], fr)), wk = [0, 1, 2, 3].map((k) => (k === i0 ? 1 - fr : k === i0 + 1 ? fr : 0)), land = mixV(g.land[i0], g.land[i0 + 1], fr);
    const { m, p: ports, frac } = moves(g, L.open, L.v), ev = 2 ** (r.ev + NIGHT[r.id] * L.eye * (1 - 0.6 * dark)), dimmed = 2 ** (-3.4 * dark);
    const sunC = mul(mixV(DAY.sun, lightOf(pal.primary), palMix), r.E * L.sun * 2 ** (-1.0 * dark)), skyC = mul(mixV(DAY.sky, lightOf(pal.secondary), palMix * mix(0.5, 1, palMix)), r.sky * L.sky * 2 ** (-1.2 * dark)), palC = vivid(strongest(pal)),
      // White lights hit in colour; a room's own colour hits in the palette's; the palette's hits in white.
      cold = lightColour === 2 ? palC : lightColour === 1 ? [...MOOD[r.id]] as Vec3 : mixV(COLD, lightOf(pal.primary), 0.35 * palMix), hitC = lightColour === 2 ? mul(COLD, 1.25) : palC, lampC = mul(cold, r.E * 0.42), slitC = mul(mixV(cold, hitC, L.slitHue * (0.4 + 0.6 * palMix)), r.E * 0.8), hit = mul(mixV(cold, hitC, 0.72 + 0.28 * palMix), r.E * 0.5);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearColor(0, 0, 0, 1);
    if (!g.csm) cutShadow(g);
    if (smSize !== q.sm) { gl.deleteTexture(smT); gl.deleteFramebuffer(smFb); smT = depthTex(q.sm, q.sm, true); smFb = fbOf(null, smT); smSize = q.sm; }
    const sunVP = lightVP(sun, ports.flatMap(corners), ports[0], depthOf(g, sun), 8);
    const top = ports[0].c[1], TOPY = top - 1.8;
    // (Seen from close by, the opening's edge is worked out, not drawn: the map holds only what stands under it.)
    castShadows(smFb!, q.sm, sunVP, g, m, hall ? (HALLS[r.id]!.axis === 'y' ? [0, -1, 0, 0.02 - r.inner!] : [0, 0, 1, r.inner! + 0.02]) : [0, -1, 0, 0.3 - TOPY]);
    // The blades: turned by `tilt` from edge on to the sun; one edge of their shadow stays, the other moves.
    const across = (BLADE.way[0] * sun[0] + BLADE.way[1] * sun[2]) / sun[1], phi = Math.atan2(1, across) + L.tilt, half = Math.min(BLADE.apart * 0.492, BLADE.half * Math.abs(Math.sin(L.tilt)) * Math.hypot(1, across) + 0.028), gap = hall ? 1 : 1 - (2 * half) / BLADE.apart, lid = ports[0].cover ?? [0, 1, 0];
    mean3[0] = wall.mean;
    const open: Record<string, UniformValue> = hall ? { ...edges(r, ports), u_mean3: mean3 } : { u_op: [Math.hypot(...ports[0].u), TOPY, top, lid[1]], u_lid: [lid[0], lid[2], TOPY + 1.86, TOPY + 2.4], u_lv: [BLADE.apart, half, half * Math.sign(L.tilt || 1), top], u_lb: [BLADE.way[0], BLADE.way[1], Math.cos(phi), Math.sin(phi)], u_blade: BLADE.half, u_mean3: mean3 };

    // Camera.
    const b = camBasis(cam), ty = Math.tan(cam.fov / 2), tan = [(ty * f.w) / f.h, ty], shift = cam.fx ?? 0, e = cam.eye, vp = viewOf(cam, f.w / f.h);

    const c = r.cut, cN = nz(cross(c.u, c.v)), port = ports.reduce((a, p, i) => mixV(a, p.c, 1 / (i + 1)), [0, 0, 0] as Vec3), pN = nz(cross(ports[0].u, ports[0].v)), pool = 'r' in r.pool ? [r.pool.r, 0, 0, 0] : r.pool.box;
    const common: Record<string, UniformValue> = {
      u_sm: smT!, u_csm: g.csm!, u_sunVP: sunVP, u_cutVP: g.cutVP, u_sun: sun, u_eye: e, u_sunCol: sunC, u_skyCol: skyC, u_cutCol: slitC, u_cut: mul(c.d, -1), u_cutC: c.c, u_cutN: cN,
      u_cutU: mul(c.u, 1 / dot(c.u, c.u)), u_cutV: mul(c.v, 1 / dot(c.v, c.v)), u_zero: 0, u_cutOn: L.cut > 0.002 ? 1 : 0,
      u_run: runT, u_runA: r.run?.axis ?? [0, 0, 0, 0], u_runC: r.run?.out ?? [0, 0, 0, r.run?.place ? -1 : 0], u_port: port, u_portN: pN, u_wat: L.wat.tex, u_wbox: L.wat.box, u_rip: rip, ...open,
    };
    const cap = 3.4 / ev;
    const mesh: Record<string, UniformValue> = {
      ...common, u_vp: vp, u_move: m, u_caus: r.caustics, u_bnc: (r.fill ?? 1) * dimmed * Math.max(0.17, frac * mix(1, gap, 0.7)), u_skyF: (r.fill ?? 1) * dimmed * Math.max(0.17, frac * mix(1, gap, 0.6)), u_all: mul(mixV(lampC, hit, L.all[1]), L.all[0] * (REVEAL[r.id] ?? 0.02)), u_px: (2 * ty) / f.h, u_lsA: g.ch.top.slice(0, 3), u_lsB: g.ch.top.slice(3, 6), u_land: land, u_strokeM: L.strokeM, u_climb: L.climb, u_lampCol: lampC, u_flow: L.flow,
      u_wk: wk, u_pool: pool, u_hitCol: hit, u_cutF: slitC, u_pk: L.pockets, ...(hall ? throwOf(g, L.pockets) : {}), u_a0: wall.a, u_n0: wall.n, u_a1: fineT.a1, u_n1: fineT.n1, u_a2: fineT.a2, u_n2: fineT.n2, u_net: caus!.t, u_lA: g.lA, u_lB: g.lB,
    };
    const view = { u_tan: tan, u_right: b.right, u_up: b.up, u_fwd: b.fwd, u_shift: shift };
    const see = (fb: WebGLFramebuffer, w: number, h: number, flip: number, hot: number): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Depth first, so every pixel is lit once.
      gl.colorMask(false, false, false, false); const p = flip < 0 ? P.depth : P.solid; gl.useProgram(p.prog); setUniforms(gl, p, { u_vp: vp, u_flip: flip, u_move: m, ...(flip < 0 ? { u_clip: [0, 0, 0, -1] } : {}) }); drawRoom(g, false);
      gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); gl.depthMask(false);
      gl.useProgram(pq.mesh.prog); setUniforms(gl, pq.mesh, { ...mesh, u_flip: flip, u_cap: hot }); drawRoom(g, false);
      gl.depthFunc(gl.LEQUAL);
      gl.useProgram(pq.sky.prog); setUniforms(gl, pq.sky, { ...view, ...common, u_fog: fog!, u_a1: fineT.a1, u_time: L.time, u_px: (2 * ty) / h, u_bnc: frac * gap, u_res: [w, h], u_sun: sun, u_skyCol: skyC, u_sunCol: sunC, u_flip: flip, u_cap: hot }); tri();
      gl.depthMask(true);
    };
    const arr = (k: 'c' | 'u' | 'v'): Float32Array => { const a = new Float32Array(MAXP * 4); ports.forEach((p, i) => a.set([...p[k], k === 'u' && p.disc ? 1 : 0], i * 4)); return a; }, cov = ports[0].cover;
    const beams = { u_np: ports.length, u_pc: arr('c'), u_pu: arr('u'), u_pv: arr('v') };
    // Rain, and single drips: light added to the picture, behind whatever stands in front of it.
    const wetAir = (flip: number, h: number): void => {
      if (L.rain < 0.004 && !L.drip) return;
      gl.useProgram(pq.rain.prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(none);
      setUniforms(gl, pq.rain, { ...common, ...beams, u_pool: pool, u_vp: vp, u_flip: flip, u_right: b.right, u_t: L.rainT, u_px: (2 * ty) / h, u_span: 9, u_top: DRIP, u_col: mul(sunC, (0.55 / r.E) * RAINLIGHT), u_drip: L.drips, u_mode: 0 });
      const n = Math.round(q.rain * Math.min(1, L.rain)); if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      const cr = Math.round(q.fine.crowns * Math.min(1, L.rain * 1.3)); if (cr) { setUniforms(gl, pq.rain, { u_mode: 2 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cr); }
      if (L.drip) { setUniforms(gl, pq.rain, { u_mode: 1 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4); }
      gl.depthMask(true); gl.disable(gl.BLEND);
    };
    // The room upside down, for the water: only where on the screen there is water (and a little round it, for the ripples).
    const wet = onScreen(vp, r.pool);
    if (wet[2] > wet[0] && wet[3] > wet[1]) {
      gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(wet[0] * f.rw), Math.floor(wet[1] * f.rh), Math.ceil((wet[2] - wet[0]) * f.rw) + 1, Math.ceil((wet[3] - wet[1]) * f.rh) + 1);
      see(f.rfb, f.rw, f.rh, -1, cap * 4); wetAir(-1, f.rh);
      gl.disable(gl.SCISSOR_TEST); gl.bindTexture(gl.TEXTURE_2D, f.rcol); gl.generateMipmap(gl.TEXTURE_2D);
    }
    see(f.ms, f.w, f.h, 1, cap);
    // The water.
    gl.useProgram(pq.water.prog);
    setUniforms(gl, pq.water, { ...common, u_vp: vp, u_flip: 1, u_move: new Float32Array(GROUPS * 3), u_ref: f.rcol, u_rdep: f.rdep, u_net: caus!.t, u_pool: pool, u_a2: fineT.a2, u_n2: fineT.n2, u_px: (2 * ty) / f.h, u_rings: L.rings, u_skin: L.wat.skin, u_rough: L.wat.rough, u_patch: L.wat.patch, u_skyF: frac * mix(1, gap, 0.6), u_bnc: frac * gap, u_res: [f.w, f.h], u_nf: [NEAR, FARZ], u_bottom: r.bottom, u_time: L.time, u_fwd: b.fwd });
    gl.bindVertexArray(sheet); gl.drawArrays(gl.TRIANGLES, 0, 6);
    wetAir(1, f.h);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, f.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f.fb);
    for (const bit of [gl.COLOR_BUFFER_BIT, gl.DEPTH_BUFFER_BIT]) gl.blitFramebuffer(0, 0, f.w, f.h, 0, 0, f.w, f.h, bit, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);

    // Beams, small.
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.sh.fb); gl.viewport(0, 0, f.sh.w, f.sh.h); gl.useProgram(pq.shaft.prog);
    setUniforms(gl, pq.shaft, { ...common, ...view, u_depth: f.dep, u_rdepth: f.rdep, u_res: [f.sh.w, f.sh.h], u_nf: [NEAR, FARZ], ...beams, u_cover: cov ? [cov[0], 0, cov[2], cov[1]] : [0, 0, 0, 1], u_fog: fog!, u_time: L.time, u_push: L.push, u_part: L.part }); tri();
    // Glow: only what is brighter than white.
    const shaft = { u_sh: f.sh.tex[0], u_shA: mul(sunC, r.haze), u_shC: mul(slitC, r.haze * 0.7 * 2 ** (-1.4 * L.eye)) }, G = f.glow;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G[0].fb); gl.viewport(0, 0, G[0].w, G[0].h); gl.useProgram(P.bright.prog);
    setUniforms(gl, P.bright, { ...shaft, u_col: f.col, u_res: [G[0].w, G[0].h], u_ev: ev, u_thr: 1.1 }); tri();
    gl.useProgram(P.down.prog);
    for (let i = 1; i < G.length; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, G[i].fb); gl.viewport(0, 0, G[i].w, G[i].h); setUniforms(gl, P.down, { u_t: G[i - 1].tex[0], u_res: [G[i].w, G[i].h], u_px: [1 / G[i - 1].w, 1 / G[i - 1].h] }); tri(); }
    gl.useProgram(P.up.prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = G.length - 1; i > 0; i--) { gl.bindFramebuffer(gl.FRAMEBUFFER, G[i - 1].fb); gl.viewport(0, 0, G[i - 1].w, G[i - 1].h); setUniforms(gl, P.up, { u_t: G[i].tex[0], u_res: [G[i - 1].w, G[i - 1].h], u_px: [1 / G[i].w, 1 / G[i].h], u_k: 0.8 }); tri(); }
    gl.disable(gl.BLEND);
    out(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(pq.grade.prog);
    // (The shutter stays open for half of a film-like 1/60 s, whatever the refresh rate.)
    setUniforms(gl, pq.grade, { ...view, u_eye: e, u_zero: 0, u_was: L.was ? viewOf(L.was, f.w / f.h) : vp, u_open: L.was && L.ago > 1e-4 ? SHUTTER / L.ago : 0, ...shaft, u_col: f.col, u_bl: G[0].tex[0], u_depth: f.dep, u_res: [f.W, f.H], u_nf: [NEAR, FARZ], u_ev: ev, u_bloom: 0.045, u_toe: r.toe ?? mix(0.026, 0.014, L.eye), u_dim: L.dim }); tri();
    gl.bindVertexArray(null);
  }

  // ── The music ──
  const ap = { x: 0.3, v: 0 }, sp = { x: 0.5, v: 0 };
  let building = 0, breathHeld = 0, deepest = 0;
  let time = 0, kT = 0, kE = 0, wide = 0, fast = 0, bass = 0, breath = 0, level = 0.4, eye = 0, kTop = 0.6;
  let shutAt = 0, kMean = 0.6, kRate = 0, sTop = 0.6, sGap = 9, sinceKick = 9;
  const mel = new Melody(), drums = new Drums(), vs = [0, 1, 2, 3, 4].map(() => ({ x: 0, v: 0 }));
  /** Pulses of light on their way through the room: where (0 to 1), how strong, how long they take, which way. */
  let pulses: { at: number; k: number; time: number; back: boolean }[] = [];
  const run = new Float32Array(RUN * 4), evenRun = new Float32Array(RUN * 4).map((_, i) => (i % 4 !== 2 ? 1 : 0)), evenPk = Float32Array.from({ length: 128 }, (_, i) => (i % 8 === 0 ? [1.5, 0.3, 0.9, 0.15][(i >> 3) % 4] : i % 8 < 4 ? [0.8, 0.16, 0.5, 0.08][(i >> 3) % 4] : i % 8 === 5 ? 1 : 0)), waves = new Float32Array(16);
  let netT = 0, sharp = 0.3, climb = 0.5, wet = 0, stirred = 9, push0 = 0.7, rainT = 0, flowY = -9, flowOn = 0, notch = 0, notchT = 9, sinceDrop = 99, sinceDrip = 9, hHigh = 0.5, hStrong = 0.4, quiet = 0;
  // The blades' turn; the vapour.
  const tilt = { x: 0.1, v: 0 };
  let flew: Flight | null = null, flick = 0, side = 1, push = 0, partR = 99, partK = 0;
  /** The setting: the whole room may strobe at a drop. */
  let strobe = false, gentle = false;
  /** Every room its own show: its places lie another way. */
  const shows = new Map<string, Show>(), showOf = (id: string): Show => { let s = shows.get(id); if (!s) shows.set(id, (s = new Show(1213, LIES[id]))); s.gentle = gentle; return s; }; let show = showOf(ROOM_IDS[cur]);
  const drips = new Float32Array(16), noDrips = new Float32Array(16);
  let frame: Frame | null = null, thumbF: Frame | null = null, thumbO: Target | null = null, cam: Cam | null = null, was: Cam | null = null, ago = 0, lastPal: StyleContext['palette'] | null = null;

  /** Into another room. (Still: it opens at rest.) */
  function enter(i: number): void {
    const g = rooms[i]; if (!g) return;
    cur = i; held = 0; asked = -1; doors.entered(); show = showOf(g.r.id); g.fly = flight(g.r, g.land[1]); rest(g, still); pulses = []; drips.fill(0);
  }
  const nextRoom = (): number => { const k = order.indexOf(cur); for (let i = 1; i < order.length; i++) { const n = order[(k + i) % order.length]; if (rooms[n]) return n; } return cur; };

  /** Where the middle of the light lands now. */
  const footOf = (g: RoomGL): Vec3 => { const x = sat(sp.x) * 3, i = Math.min(2, Math.floor(x)); return mixV(g.land[i], g.land[i + 1], x - i); };
  /** A place on the water where the light falls, as near as can be to `d` metres ahead of the camera (or just ahead, if the light doesn't reach the water). */
  function foot(g: RoomGL, d: number, spread: number): [number, number] {
    const p = g.r.pool, e = cam?.eye ?? [0, 0, 0], a = Math.atan2((cam?.target[0] ?? 0) - e[0], -((cam?.target[2] ?? -1) - e[2])), t = [e[0] + Math.sin(a) * d + (rng() - 0.5) * spread, e[2] - Math.cos(a) * d + (rng() - 0.5) * spread];
    let best = 1e9, x = t[0], z = t[1]; for (const q of g.lit[Math.round(sat(sp.x) * 3)]) { const k = Math.hypot(q[0] - t[0], q[1] - t[1]); if (k < best && k < 16) { best = k; [x, z] = q; } }
    x += (rng() - 0.5) * spread * 0.3; z += (rng() - 0.5) * spread * 0.3;
    if ('r' in p) { const l = Math.hypot(x, z), m = p.r - 1.2; if (l > m) { x *= m / l; z *= m / l; } }
    else { x = Math.min(p.box[2] - 0.8, Math.max(p.box[0] + 0.8, x)); z = Math.min(p.box[3] - 0.8, Math.max(p.box[1] + 0.8, z)); }
    return [x, z];
  }
  /** Where a drip falls so that it is seen: under an open beam, not far ahead of the camera. */
  function under(g: RoomGL): [number, number] {
    const x = sat(sp.x) * 3, i0 = Math.min(2, Math.floor(x)), sun = nz(mixV(g.r.path[i0], g.r.path[i0 + 1], x - i0)), ports = moves(g, ap.x, vs.map((v) => v.x)).p, lit = g.lit[Math.round(x)], e = cam?.eye ?? [0, 0, 0], t = cam?.target ?? [0, 0, -1], p = g.r.pool;
    let best = 1e9, at = foot(g, 6.5, 4);
    for (let k = 0; k < 28; k++) {
      const o = ports[Math.floor(rng() * ports.length)], a = (rng() * 2 - 1) * 0.8, b = (rng() * 2 - 1) * (o.disc ? Math.sqrt(1 - a * a) : 0.8), q = [0, 1, 2].map((i) => o.c[i] + o.u[i] * a + o.v[i] * b), X = q[0] - (sun[0] * q[1]) / sun[1], Z = q[2] - (sun[2] * q[1]) / sun[1];
      if (o.cover && Math.hypot(q[0] - o.cover[0], q[2] - o.cover[2]) < Math.hypot(...o.u)) continue;
      if ('r' in p ? Math.hypot(X, Z) > p.r - 0.5 : X < p.box[0] + 0.3 || X > p.box[2] - 0.3 || Z < p.box[1] + 0.3 || Z > p.box[3] - 0.3) continue;
      if (!lit.some((l) => Math.abs(l[0] - X) + Math.abs(l[1] - Z) < 2.2)) continue;
      const d = Math.hypot(X - e[0], Z - e[2]), turn = Math.abs(Math.atan2((X - e[0]) * (t[2] - e[2]) - (Z - e[2]) * (t[0] - e[0]), (X - e[0]) * (t[0] - e[0]) + (Z - e[2]) * (t[2] - e[2])));
      const cost = (d < 4.5 ? 3 : 0) + Math.abs(d - 9) / 9 + turn * 3 + rng() * 0.5; if (cost < best) { best = cost; at = [X, Z]; }
    }
    return at;
  }
  /** The room is thumped: it shoves the water, another way every time, and waves set off from its walls. */
  function thump(amp: number): void { if (!water) return; push0 += 2.0 + rng() * 1.4; water.shove(Math.cos(push0), Math.sin(push0), amp, rng() * 9973); water.shiver(1.6 * amp); }
  /** A pulse of light sets off through the room. */
  function send(g: RoomGL, k: number, slow = 1): void {
    const w = g.r.run!; pulses.push({ at: 0, k: k * (w.k ?? 1.35), time: w.time * slow, back: false }); if (pulses.length > 6) pulses.shift();
  }
  /** The light's strength along the openings, from the pulses in it and the slow drift under them. */
  function lay(dt: number, groove: number): void {
    const w = rooms[cur]?.r.run, tail = w?.tail ?? 0.17, soft = 0.41 * tail, lead = w?.lead ?? 0.15;
    for (const p of pulses) p.at += dt / p.time; pulses = pulses.filter((p) => p.at < 2.4 + 2 * tail);
    for (let i = 0; i < RUN; i++) {
      const c = i / (RUN - 1); let x = (1 - (w?.dark ?? 0.42) * groove) * (1 + (0.10 + 0.16 * quiet) * Math.sin(6.283 * (c * 0.9 - time * 0.07)) * (0.5 + 0.5 * hStrong));
      // Steep in front, long behind.
      for (const p of pulses) { const d = p.at * 1.3 - lead - c; x += p.k * (lead ? 1 : Math.min(1, (p.at * p.time) / 0.05)) * (d < 0 ? Math.exp(-((d / soft) ** 2)) : Math.exp(-d / tail)); }
      run[i * 4] = x;
    }
    // What bounces comes from all round: the same, spread out.
    for (let i = 0; i < RUN; i++) { let a = 0, n = 0; for (let j = -16; j <= 16; j += 4) { const k = Math.min(RUN - 1, Math.max(0, i + j)), w = 1 - Math.abs(j) / 20; a += run[k * 4] * w; n += w; } run[i * 4 + 1] = a / n; }
    const on = !!rooms[cur]; for (let i = 0; i < BAYS; i++) run[(16 + i) * 4 + 2] = on ? show.bays[i] : 0; for (let i = 0; i < BEAM; i++) run[i * 4 + 3] = on ? show.beam[i] : 1;
  }

  // ── Scene picker ──
  const thumbQ: { i: number; w: number; h: number; done: (u: string | null) => void }[] = [];
  function drawThumb(q: (typeof thumbQ)[number]): void {
    const g = rooms[q.i];
    if (!g || !lastPal || typeof document === 'undefined') { q.done(null); return; }
    if (!thumbF || thumbF.W !== q.w || thumbF.H !== q.h || thumbF.q !== quality.name) { freeFrame(thumbF); deleteTarget(gl, thumbO); thumbF = makeFrame(q.w, q.h, quality.name); thumbO = createTarget(gl, q.w, q.h, { internal: gl.RGBA8 }); }
    // (From the room's own still view, some of its lights on.)
    const r = FLIGHTS[g.r.id].rest;
    picture(thumbF, g, { eye: [...r.at], target: [...r.look], roll: 0, fov: ((r.fov + (q.h > q.w ? 17 : 0)) * Math.PI) / 180 }, { open: 0.85, s: 0.7, sun: 1, sky: 1, cut: 0, dim: 1, eye: 0, time: 3, v: [], run: evenRun, all: [0.3, 0], strokeM: 1, net: 3, sharp: 0.3, climb: 0.6, wat: waters.flat, flow: [0, 0, 0], rain: 0, rainT: 0, drips: noDrips, drip: 0, tilt: 0.3, rings: 0, push: 0.3, part: [99, 0], pockets: evenPk, slitHue: 1, was: null, ago: 0 }, lastPal, () => { gl.bindFramebuffer(gl.FRAMEBUFFER, thumbO!.fb); gl.viewport(0, 0, q.w, q.h); });
    const px = new Uint8Array(q.w * q.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, thumbO!.fb); gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cv = document.createElement('canvas'); cv.width = q.w; cv.height = q.h;
    const im = new ImageData(q.w, q.h); for (let y = 0; y < q.h; y++) im.data.set(px.subarray((q.h - 1 - y) * q.w * 4, (q.h - y) * q.w * 4), y * q.w * 4);
    cv.getContext('2d')!.putImageData(im, 0, 0); q.done(cv.toDataURL('image/jpeg', 0.88));
  }
  const scenes: SceneControl = {
    list: () => ROOM_IDS.map((id) => ({ id, label: ROOM_LABELS[id] })),
    current: () => ROOM_IDS[next >= 0 ? next : cur],
    auto: () => auto,
    still: () => still,
    set(o) {
      if (o.auto !== undefined) { auto = o.auto; if (!auto) rooms[cur]?.fly.stay(rooms[cur]!.land[1]); }
      if (o.still !== undefined) { still = o.still; rooms.forEach((g) => { if (g) rest(g, !!o.instant); }); }
      if (o.id === undefined) return;
      const i = ROOM_IDS.indexOf(o.id); if (i < 0) return;
      if (i === cur) { next = -1; return; }
      if (o.instant && rooms[i]) { next = -1; dip = 0; enter(i); } else next = i;
      void loadRoomOnce(i).then(() => prepare(i));
    },
    thumb(id, w, h) {
      const i = ROOM_IDS.indexOf(id); if (i < 0) return Promise.resolve(null);
      return loadRoomOnce(i).then(() => prepare(i)).then(() => new Promise((done) => { if (dead) done(null); else thumbQ.push({ i, w, h, done }); }));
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
      const dt = ctx.dt, d = drive; time += dt; d.update(ctx); mel.update(ctx.frame.spectrum_bars, ctx.analysisFrames); drums.update(ctx.frame.spectrum_bars, ctx.analysisFrames, d.kicksNow > 0, d.snaresNow > 0); if (d.dropNow) drums.start();
      tall = ctx.width < ctx.height * 0.8;
      const g = rooms[cur];
      level += (d.level - level) * follow(dt, 0.8);

      // The key light: a weighty swell on each kick, about 40 ms up, a quarter of a second down. Lesser hits between the
      // kicks (a busy bass line) swell it less, so there is dark left for the next kick to rise out of.
      kTop = Math.max(d.kicksNow ? d.kick : 0, kTop * Math.exp(-dt / 6), 0.2);
      if (d.kicksNow) { const k = Math.min(1, d.kick / kTop); kT = Math.max(kT, (0.3 + 0.7 * k * k * (0.55 + 0.45 * d.kick)) * drums.on); kMean += (d.kick - kMean) * 0.08; }
      sinceKick = d.kicksNow && d.kick > 0.5 * kTop && drums.on > 0.5 ? 0 : sinceKick + dt;
      kRate += ((d.kicksNow * drums.on) / Math.max(dt, 1e-3) - kRate) * follow(dt, 4);
      const hit = kT; kE += (kT - kE) * follow(dt, 0.022); kT *= Math.exp(-dt / 0.15);
      // The second light, through its slit: one flash a snare, if the flash guard has room for it.
      sTop = Math.max(d.snaresNow ? d.snare : 0, sTop * Math.exp(-dt / 5), 0.45); sGap += dt;
      const flash = drums.snap && drums.on > 0.5 && d.snare > 0.6 * sTop && sGap > 0.34 && d.calm < 0.6 && ctx.flash.request(); if (flash) { sGap = 0; }

      // The slabs: half shut when it's calm, closing through a build, wide open at a drop.
      // (Most builds are three or four seconds, some sixteen: most of the way in the first two, the rest as it goes. The
      // music often stops building a second or two before the drop: the room holds its breath that long.)
      if (d.build > 0.02) { breathHeld = 2.6; deepest = Math.max(deepest, d.build); } else breathHeld = Math.max(0, breathHeld - dt);
      if (d.dropNow) breathHeld = 0;
      const inBuild = breathHeld > 0; if (!inBuild) deepest = 0;
      building = inBuild ? Math.min(2, building + dt * mix(1, 0.28, quiet)) : d.dropNow ? 0 : Math.max(0, building - dt * 1.5);
      const shut = ease(building / 2) * (0.84 + 0.16 * sat(deepest));
      if (d.dropNow) { wide = 1; fast = 1; shutAt = ap.x; } wide *= Math.exp(-dt / (inBuild ? 0.8 : 9)); fast *= Math.exp(-dt / 1.2);
      // The melody: where it lies turns the light, how much of it there is widens it.
      hHigh += (mel.high - hHigh) * follow(dt, 0.25); hStrong += (mel.strong - hStrong) * follow(dt, 0.3);
      quiet += ((sinceKick > 1.5 || (d.calm > 0.5 && kRate < 0.6) ? 1 : 0) - quiet) * follow(dt, sinceKick > 1.5 ? 0.6 : 0.25); sinceDrop = d.dropNow ? 0 : sinceDrop + dt;
      // A big hit: the slabs slide wider and settle back, heavily.
      notchT += dt; if (g && notchT > 1.7 && !inBuild && drums.on > 0.5 && (ctx.events.some((e) => e.type === 'bigHit') || (d.kicksNow && hit > 0.97 && notchT > 3.4))) { notchT = 0; notch = 1; } notch *= Math.exp(-dt / 0.55);
      const song = 0.2 * (hStrong - 0.45), rest = mix(0.34 + 0.16 * level + song, 0.27 + 0.05 * Math.sin(time * 0.33) + song, d.calm) + 0.05 * (bass - 0.5) + 0.2 * notch * (1 - wide), to = mix(mix(rest, 0.03 + quiet * (0.05 + 0.10 * hStrong), shut), 1, wide);
      spring(ap, to, mix(inBuild ? 4 : mix(1.5, 5, sat(notch * 1.4)), 9, sat(fast * 1.5)), dt); ap.x = sat(ap.x);
      // The sun: drifts when calm, turns low and quicker through a build; a drop brings it round on to the water.
      const drift = 0.5 + 0.2 * Math.sin(time * 0.045 + 0.6) + 0.62 * (hHigh - 0.5) * (0.35 + 0.65 * hStrong);
      spring(sp, mix(mix(drift, 0.45 * quiet * hHigh, shut), 0.94 - 0.3 * (1 - hHigh) * sat(sinceDrop / 3), ease(wide * 1.3)), mix(0.85, 1.9, Math.max(sat(fast), 0.6 * shut)), dt);
      // Eyes get used to the dark, and take a moment to get used to the light again.
      const seen = g?.r.id === 'oculus' ? (to * (1 - Math.min(0.9, 1.1 * Math.abs(Math.sin(tilt.x)))) - 0.04) / 0.62 : (to - 0.1) / 0.45; eye += (1 - ease(sat(seen)) - eye) * follow(dt, 0.7);
      bass += (d.bass - bass) * follow(dt, 0.7); breath = 0.5 + 0.5 * Math.sin(time * 0.52);

      // ── What moves ──
      if (g) {
        const groove = sat(kRate / 1.2) * (1 - d.calm);
        // Kicks: a wave and a pulse of light (lesser hits a lesser one; the smallest none).
        if (d.kicksNow && hit > 0.4) send(g, hit * (inBuild ? 0.6 : 1), inBuild ? 0.7 : 1);
        // The water: a mirror until something strong strikes. The first kick after a rest and the first of a bar move it, the others only make it shiver, and it has settled before the next.
        stirred += dt;
        if (d.kicksNow && hit > 0.55) { const one = ctx.beatConfidence > 0.3 && Math.round(show.beats) % 4 === 0, k = stirred > 1.7 || one ? 1 : 0.3; if (k === 1) stirred = 0; thump(k * hit * hit * (0.35 + 0.65 * level) * (inBuild ? 0.6 : 1) * SHOVE); }
        if (d.dropNow) {
          // A drop heaves all of it.
          for (let j = 0; j < 2; j++) thump(3.4 * SHOVE); for (let j = 0; j < 4; j++) { const [x, z] = foot(g, 5 + 5 * j, 9); water?.hit(x, z, 1.5 + rng(), 1.5 + rng(), (j & 1 ? 1 : -1) * (1.1 + 0.6 * rng()), 0.12); }
          send(g, 1.25, 1.1); wet = 1; flowY = g.r.flows ?? -9;
        }
        // Soft notes, where there are no drums: a drip, and the light stirs.
        sinceDrip += dt;
        if (mel.notes && quiet > 0.4 && sinceDrip > 0.42) { sinceDrip = 0; let o = 0; for (let j = 1; j < 4; j++) if (drips[j * 4 + 3] <= 0 || (drips[o * 4 + 3] > 0 && drips[j * 4 + 2] > drips[o * 4 + 2])) o = j; const [x, z] = under(g); drips.set([x, z, 0, 0.5 + 0.5 * mel.note], o * 4); send(g, (g.r.id === 'oculus' ? 0.42 : 0.63) * mel.note * quiet, 2.6); }
        for (let j = 0; j < 4; j++) if (drips[j * 4 + 3] > 0) { drips[j * 4 + 2] += dt; if (drips[j * 4 + 2] * 9 > DRIP) { water?.hit(drips[j * 4], drips[j * 4 + 1], 0.28, 0.28, -2.4 * drips[j * 4 + 3], 0.05); drips[j * 4 + 3] = 0; } }
        // After a drop: rain, thinning.
        wet *= Math.exp(-dt / 3.1); if (wet < 0.02) wet = 0; rainT += dt;
        // A build makes the water tremble more and more, and the last breath before the drop stills it: glass.
        const still = inBuild && d.build <= 0.02 ? 1 : 0;
        if (inBuild && !still) water?.shiver(0.16 * shut * shut * (0.25 + 0.75 * sat(deepest * 1.6)) * (1 - 0.6 * quiet));
        netT += dt * (0.7 + 0.9 * hStrong + 0.5 * level); sharp += (0.24 + 0.12 * hStrong + 0.06 * wide - sharp) * follow(dt, 0.4); climb += (sat(0.15 + 0.85 * hHigh * (0.45 + 0.55 * hStrong) + 0.4 * wide) - climb) * follow(dt, 0.35);
        flowOn += ((flowY < 90 && wet > 0 ? sat(wet * 2.2) : 0) - flowOn) * follow(dt, 0.5); if (flowY > -5) flowY -= dt * 9;
        for (let i = 0; i < 5; i++) {
          const own = g.r.id === 'portals' ? (sinceDrop < 2.2 ? (mix(shutAt, 0.97, 1 - (1 - sat((sinceDrop - 0.13 * i) / 0.5)) ** 3) - ap.x) * (1 - sat(sinceDrop - 1.2)) : 0) : mel.voices[i] ?? 0;
          if (g.r.id === 'portals') { vs[i].x = own; vs[i].v = 0; } else spring(vs[i], own * (inBuild ? 0.3 : 1) * mix(1, 0.7, d.calm), 9, dt);
        }
        // The blades: edge on to the sun in quiet parts and at a drop; a groove turns them into the light, and every hat nudges them, every
        // snare swings them the other way, so their bars slide over the walls. A build closes them.
        if (d.hatsNow) tilt.v += side * 0.55 * d.hats * groove * (1 - wide); if (drums.snap && drums.on > 0.5 && d.snare > 0.6 * sTop) { side = -side; flick = side * 0.17 * d.snare * (1 - 0.8 * wide); } flick *= Math.exp(-dt / 0.5);
        const lean = mix(0.05 + 0.07 * Math.sin(time * 0.21), 0.36 + 0.12 * Math.sin(time * 0.13), groove * (1 - 0.92 * ease(wide * 1.4))); spring(tilt, mix(lean + flick * groove, 1.05, inBuild ? 0.55 * shut * (0.4 + 0.6 * sat(deepest * 1.3)) : 0), sinceDrop < 1.5 ? 6.5 : 4.2, dt);
        // The vapour: pushed out by the bass, let back in; a drop parts it, and it closes again.
        push += (1.5 * sat(0.5 + 0.6 * mel.voices[0]) * bass + 0.5 * kE - push) * follow(dt, 0.16); if (d.dropNow) { partR = 0; partK = 1; } partR += dt * (0.7 + 6.5 * Math.exp(-sinceDrop / 0.55)); partK *= Math.exp(-dt / 3.4);
        // The light show. (Which pocket the camera faces: where the middle of the picture meets the wall.)
        const e = cam?.eye ?? [0, 2, 0], l = cam ? nz([cam.target[0] - e[0], 0, cam.target[2] - e[2]]) : [0, 0, -1] as Vec3, q = e[0] * l[0] + e[2] * l[2], far = -q + Math.sqrt(Math.max(0, q * q - e[0] ** 2 - e[2] ** 2 + 23.2 ** 2)), fr = Math.atan2(e[2] + l[2] * far, e[0] + l[0] * far) / 0.3926991;
        show.update({ dt, phase: ctx.beatPhase, sure: ctx.beatConfidence, kit: drums.on, roll: drums.roll, sing: hStrong, high: hHigh, kick: d.kicksNow ? hit : 0, snare: flash ? d.snare : 0, hat: d.hatsNow ? d.hats * drums.on : 0, note: mel.notes ? mel.note : 0, bass: sat(mel.voices[0] * 0.8 + 0.4 * bass), voices: mel.voices, level, calm: Math.max(d.calm * (1 - 0.8 * drums.on), quiet), build: inBuild, wound: shut, still: !!still, drop: d.dropNow, front: g.r.id === 'oculus' ? (fr + 16) % 16 : facing(g.r, e, l), strobe });
        if (show.strobing) ctx.flash.asked();
        lay(dt, groove);
        if (waterOf !== `${cur} ${quality.name}`) { water?.dispose(); water = waters.room(g.r, Q[quality.name].grain); waterOf = `${cur} ${quality.name}`; }
        const A = 0.0011; [[0.52, 0.31, 0.55, 1], [-0.33, 0.71, 0.63, 0.8], [0.94, -0.42, 0.9, 0.5], [-0.8, -1.05, 1.15, 0.35]].forEach(([kx, kz, om, a], i) => waves.set([kx, kz, time * om, a * A], i * 4));
        water!.step(dt, 6 * wet * wet, still ? 0.35 : mix(0.9, 2.4, ease(wide * 1.5)));
      }

      // Rooms: on through the door as a loud part ends (oculus-doors.ts); in Still, or when someone picks one, by way of darkness.
      held += dt; const fly = g?.fly;
      if (fly) {
        heard?.push([time, +(quiet > 0.5), +inBuild, +d.dropNow, +ctx.events.some((e) => e.type === 'trackChange'), sinceKick]);
        const n = nextRoom(), go = doors.update({ dt, quiet: quiet > 0.5, build: inBuild, drop: d.dropNow, change: ctx.events.some((e) => e.type === 'trackChange'), reach: () => fly.reach(footOf(g)) }, fly.leaving);
        fly.due = auto && doors.due;
        if (auto && next < 0 && n !== cur) {
          // (The next room's look is got ready well before it is wanted.)
          if (held > 12 && asked !== n) { asked = n; void prepare(n); }
          if (!fly.leaving && go && ready(n)) { if (still) next = n; else fly.leave(footOf(g), doors.secs); }
        }
        if (fly.leaving && !go) fly.stay(footOf(g));
        if (fly.out && next < 0) { dip = 1; enter(n); }
      }
      if (next >= 0) { if (ready(next) || dip < 1) dip = Math.min(1, dip + dt / 0.8); if (dip >= 1 && ready(next)) { enter(next); next = -1; } }
      else dip = Math.max(0, dip - dt / 1.3);

      const h = rooms[cur];
      // (Not across a change of rooms.)
      was = h && flew === h.fly ? cam : null; ago = dt; flew = h?.fly ?? null;
      if (!h) return;
      const eyeAt = pinEye, shot = pinShot ? h.r.shots.find((s) => s.name === pinShot) : undefined;
      if (eyeAt) cam = { eye: eyeAt.slice(0, 3) as Vec3, target: eyeAt.slice(3, 6) as Vec3, roll: 0, fov: (eyeAt[6] * Math.PI) / 180, fx: 0 };
      else if (shot) cam = shotCam(shot, tall, shot.period * 0.02 + held);
      else cam = h.fly.update({ dt, level, calm: d.calm, build: inBuild, wound: shut, drop: d.dropNow, phase: ctx.beatPhase, sure: ctx.beatConfidence, foot: footOf(h), tall });
    },
    render(ctx: StyleContext) {
      const pal = ctx.palette, g = rooms[cur], w = ctx.width, h = ctx.height; lastPal = pal;
      if (thumbQ.length) drawThumb(thumbQ.shift()!);
      Object.assign(ctx.post, { exposure: 1, bloom: 0, vignette: 0.2, grain: 0.03, tonemap: 'none', flash: 0 });
      if (!g || !cam) { ctx.bindScene(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (!frame || frame.W !== w || frame.H !== h || frame.q !== quality.name) { freeFrame(frame); frame = makeFrame(w, h, quality.name); }
      const d = drive, on = ease(1 - dip), fade = 0.6 + 0.4 * d.fade, deep = 1 + 0.16 * (bass - 0.5) + 0.07 * (breath - 0.5) * (1 + d.calm);
      water?.map(waves); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const st = show.room, strokeM = show.bays.reduce((a, b) => a + b, 0) / BAYS;
      picture(frame, g, cam, {
        open: ap.x * on, s: sp.x, dim: on * fade, eye, time, v: vs.map((q) => q.x), run, all: allOf(show), strokeM, net: netT, sharp, climb,
        wat: water ?? waters.flat, flow: [flowY, g.r.flows ? flowOn : 0, time * 0.55], rain: wet, rainT, drips, drip: drips.some((q, i) => i % 4 === 3 && q > 0) ? 1 : 0,
        tilt: tilt.x, rings: sat(1.3 * wet), push, part: [partR, partK], pockets: show.lights, slitHue: show.slitHue, was, ago,
        sun: st * (0.7 + 0.3 * level - 0.12 * d.calm) * (1 + 0.4 * quiet * (hStrong - 0.25)) * deep * (1 + 0.37 * kE) * (1 + 0.45 * wide), sky: st * (0.75 + 0.25 * level) * (1 + 0.3 * quiet * (hStrong - 0.25)) * deep * (1 + 0.24 * kE) * (1 + 0.4 * wide), cut: strokeM,
      }, pal, () => ctx.bindScene());
    },
    setQuality(q) { quality = q; },
    setOption(key, v) { if (key === 'palMix') palMix = v; else if (key === 'dark') dark = v; else if (key === 'strobe') strobe = v > 0.5; else if (key === 'calmLights') { gentle = v > 0.5; show.gentle = gentle; } else if (key === 'lightColour') lightColour = Math.round(v); },
    scenes: () => scenes,
    dispose() {
      dead = true;
      for (const q of thumbQ) q.done(null);
      freeFrame(frame); freeFrame(thumbF); deleteTarget(gl, thumbO);
      for (const g of rooms) if (g) { gl.deleteVertexArray(g.vao); g.buf.forEach((b) => gl.deleteBuffer(b)); for (const t of [g.lA, g.lB, g.csm]) gl.deleteTexture(t); }
      water?.dispose(); waters.dispose();
      for (const t of [...Object.values(fineT), ...[...walls.values()].flatMap((w) => [w.a, w.n]), rip, runT, smT, fog, caus?.t ?? null]) gl.deleteTexture(t); if (caus) { gl.deleteFramebuffer(caus.fb); gl.deleteProgram(caus.p.prog); }
      gl.deleteFramebuffer(smFb); gl.deleteVertexArray(sheet); gl.deleteVertexArray(none); gl.deleteBuffer(sheetB);
      for (const p of Object.values(P)) gl.deleteProgram(p.prog);
      for (const [k, p] of perQ) if (!coming.has(k)) for (const x of Object.values(p)) gl.deleteProgram(x.prog); for (const p of coming.values()) for (const x of Object.values(p)) x.dispose();
    },
  };
}
