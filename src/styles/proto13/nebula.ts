/**
 * Cosmos Nebula (1.3, rebuilt after Review 1, D116): flying into real Webb and Hubble images.
 *
 * Each scene is a real image split offline (scripts/cosmos/build-nebula.py): the gas with the stars taken out, a
 * depth map, and the stars themselves. The gas becomes a 3D surface (a dense mesh displaced by the depth map, with
 * fine relief from its own brightness) with soft glow shells in front and behind; the stars are 3D points spread
 * through and in front of it (real parallax as the camera moves), each drawn with its telescope's diffraction spikes
 * (Webb's six plus two, Hubble's four). Cameras: the shared director, flying in, drifting, craning, skimming.
 *   bass        lights the red emission (the image's red channel);  mids: the green;  hats: the blue, and stars twinkle
 *   kicks       a protostar ignites somewhere in the dust: a flare with long spikes
 *   strong kick shock fronts: a shell expands through the gas from a star, a bright rim that ripples the surface
 *   snares      Herbig-Haro jets: a young star fires twin jets
 *   build       the camera flies faster, the gas brightens;  drop: a light echo sweeps out from the brightest star
 *   breakdown   the gas dims, the dust darkens, calm shots
 * Images: NASA, ESA, CSA, STScI (Webb: Cosmic Cliffs, Tarantula), NASA, ESA, Hubble Heritage Team (Pillars of
 * Creation, 2014), CC BY 4.0 (ASSETS.md).
 */
import type { QualityParams } from '../../engine/quality';
import type { StyleContext, StyleDeps } from '../visual-style';
import { makeProgram, setUniforms } from '../shared/gl';
import { camBasis, Director, type Cam, type Shot } from '../shared/director';
import { trackAsset } from '../../engine/assets';
import { lookAt, mat4, multiply, perspective, type Vec3 } from '../../engine/math';
import { Drive, rgb } from './drive';
import cliffsA from '../../assets/cosmos/neb-cliffs-a.jpg?url';
import cliffsB from '../../assets/cosmos/neb-cliffs-b.jpg?url';
import cliffsD from '../../assets/cosmos/neb-cliffs-depth.png?url';
import cliffsS from '../../assets/cosmos/neb-cliffs-stars.bin?url';
import tarA from '../../assets/cosmos/neb-tarantula-a.jpg?url';
import tarB from '../../assets/cosmos/neb-tarantula-b.jpg?url';
import tarD from '../../assets/cosmos/neb-tarantula-depth.png?url';
import tarS from '../../assets/cosmos/neb-tarantula-stars.bin?url';
import pilA from '../../assets/cosmos/neb-pillars-a.jpg?url';
import pilB from '../../assets/cosmos/neb-pillars-b.jpg?url';
import pilD from '../../assets/cosmos/neb-pillars-depth.png?url';
import pilS from '../../assets/cosmos/neb-pillars-stars.bin?url';

interface SceneDef { id: string; a: string; b: string; depth: string; stars: string; aspect: number; spikes: number[]; minor: number[]; dz: number; exposure?: number }
const SCENES: SceneDef[] = [
  { id: 'cliffs', a: cliffsA, b: cliffsB, depth: cliffsD, stars: cliffsS, aspect: 8192 / 4744, spikes: [90, 30, 150], minor: [0], dz: 0.7 },
  { id: 'tarantula', a: tarA, b: tarB, depth: tarD, stars: tarS, aspect: 8192 / 4744, spikes: [90, 30, 150], minor: [0], dz: 0.6 },
  { id: 'pillars', a: pilA, b: pilB, depth: pilD, stars: pilS, aspect: 6000 / 6258, spikes: [45, 135], minor: [], dz: 0.5, exposure: 0.8 },
];
/** Mesh resolution (columns) per quality; stars drawn. */
const NEB_Q: Record<QualityParams['level'], [number, number]> = { low: [220, 1500], medium: [380, 3000], high: [560, 5000] };
const SHOCKS = 4, EVENTS = 10;
/** How long a scene plays before the next (s), and the dip between them. */
const SCENE_S = 110, DIP_S = 1.4;

const MESH_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
uniform mat4 u_vp;
uniform sampler2D u_gas, u_depth;
uniform float u_aspect, u_dz, u_shell;
uniform vec4 u_shock[${SHOCKS}];
out vec2 v_uv;
out float v_rip;
out vec3 v_pos;
vec3 surf(vec2 uv) {
  float d = texture(u_depth, uv).r;
  float l = dot(textureLod(u_gas, uv, 6.0).rgb, vec3(0.2126, 0.7152, 0.0722));
  return vec3((uv.x * 2.0 - 1.0) * u_aspect, 1.0 - uv.y * 2.0, -d * u_dz + l * 0.06);
}
void main() {
  vec3 p = surf(a_uv);
  float rip = 0.0;
  for (int i = 0; i < ${SHOCKS}; i++) {
    vec4 s = u_shock[i];
    if (s.w <= 0.0) continue;
    vec3 c = vec3(s.x, s.y, -0.7);
    vec3 dp = p - c;
    float dist = length(dp), w = 0.05 + 0.08 * s.z;
    float band = exp(-pow((dist - s.z) / w, 2.0)) * s.w;
    rip += band;
    p += dp / max(dist, 1e-3) * band * 0.07;
  }
  p.z += u_shell;
  v_uv = a_uv; v_rip = rip; v_pos = p;
  gl_Position = u_vp * vec4(p, 1.0);
}`;

const MESH_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_rip;
in vec3 v_pos;
uniform sampler2D u_gas;
uniform vec3 u_eye, u_gain, u_palR, u_palG, u_palB, u_shockCol, u_echoCol, u_bg;
uniform float u_palMix, u_calm, u_fade, u_shellK, u_lod, u_bright;
uniform vec4 u_echo;
out vec4 frag;
void main() {
  vec3 c = textureLod(u_gas, v_uv, u_lod).rgb;
  c = u_lod > 0.0 ? c : texture(u_gas, v_uv).rgb;
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Emission lines: each channel lit by its band of the music, then (a little) into the palette.
  vec3 e = c * u_gain;
  vec3 pal = e.r * u_palR + e.g * u_palG + e.b * u_palB;
  vec3 col = mix(e, pal * (dot(e, vec3(0.33)) / max(dot(pal, vec3(0.33)), 1e-3)), u_palMix);
  // Dust darkens in a breakdown.
  col *= 1.0 - u_calm * 0.4 * (1.0 - smoothstep(0.02, 0.25, L));
  // Shock rims and the light echo light the gas they cross (brighter where there's more gas).
  col += u_shockCol * v_rip * (0.15 + 2.5 * L);
  if (u_echo.w > 0.0) {
    float d = length(v_pos - u_echo.xyz);
    float band = exp(-pow((d - u_echo.w) / (0.06 + 0.05 * u_echo.w), 2.0));
    col += u_echoCol * band * (0.1 + 3.0 * L) * clamp(2.5 - u_echo.w * 0.6, 0.0, 1.0);
  }
  col *= u_bright;
  // Edges of the image fade into space; the camera passing through the gas fades it.
  vec2 ed = smoothstep(vec2(0.0), vec2(0.035), v_uv) * smoothstep(vec2(0.0), vec2(0.035), 1.0 - v_uv);
  float near = smoothstep(0.08, 0.45, length(v_pos - u_eye));
  float k = ed.x * ed.y * near * (0.25 + 0.75 * u_fade);
  if (u_shellK > 0.0) { frag = vec4(col * u_shellK * k, 0.0); return; }
  frag = vec4(mix(u_bg, col, k), 1.0);
}`;

const STAR_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec3 a_star;   // u, v, flux
layout(location = 2) in vec3 a_col;
uniform mat4 u_vp;
uniform sampler2D u_depth;
uniform float u_aspect, u_dz, u_size, u_time, u_twinkle, u_kick;
uniform vec2 u_res;
out vec2 v_q;
out vec3 v_col;
out float v_flux;
float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID);
  float d = texture(u_depth, a_star.xy).r;
  // Bright stars sit in front of the gas, faint ones in and behind it.
  float z = -d * u_dz + mix(-0.15, 0.9, h11(id)) * (0.25 + 0.75 * sqrt(a_star.z));
  vec4 c = u_vp * vec4((a_star.x * 2.0 - 1.0) * u_aspect, 1.0 - a_star.y * 2.0, z, 1.0);
  float tw = 1.0 + u_twinkle * (0.5 * sin(u_time * (5.0 + 9.0 * h11(id + 3.0)) + id) + 0.35 * step(0.92, h11(id + floor(u_time * 6.0))));
  float f = a_star.z * tw;
  // Size in pixels: a core that grows with the flux, spikes reaching much further on bright stars.
  float px = (2.2 + 30.0 * sqrt(f) + 22.0 * f * u_kick) * u_size;
  v_q = a_corner;
  v_col = a_col; v_flux = f;
  gl_Position = c + vec4(a_corner * px * 2.0 / u_res * c.w, 0.0, 0.0);
}`;

const STAR_FRAG = `#version 300 es
precision highp float;
in vec2 v_q;
in vec3 v_col;
in float v_flux;
uniform vec2 u_spk[4];
uniform vec2 u_minor[2];
uniform int u_nspk, u_nminor;
uniform vec3 u_tint;
uniform float u_palMix, u_bright;
out vec4 frag;
void main() {
  float r = length(v_q);
  if (r > 1.0) discard;
  float core = exp(-r * r * 260.0) * 2.5 + exp(-r * 28.0) * 0.5 + exp(-r * 8.0) * 0.06;
  float sp = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= u_nspk) break;
    vec2 a = u_spk[i];
    float along = abs(dot(v_q, a)), across = abs(v_q.x * a.y - v_q.y * a.x);
    sp += exp(-across * across * 9000.0) * pow(1.0 - along, 3.0);
  }
  for (int i = 0; i < 2; i++) {
    if (i >= u_nminor) break;
    vec2 a = u_minor[i];
    float along = abs(dot(v_q, a)), across = abs(v_q.x * a.y - v_q.y * a.x);
    sp += exp(-across * across * 14000.0) * pow(1.0 - along, 5.0) * 0.4;
  }
  vec3 col = mix(v_col, u_tint * dot(v_col, vec3(0.33)) * 1.6, u_palMix) + 0.25;
  float k = core + sp * smoothstep(0.02, 0.15, v_flux) * 0.9;
  frag = vec4(col * k * (0.4 + 1.6 * v_flux) * u_bright, 0.0);
}`;

const V = (x: number, y: number, z: number): Vec3 => [x, y, z];
const DEG = Math.PI / 180;

interface Loaded { def: SceneDef; gas: WebGLTexture; depth: WebGLTexture; stars: WebGLBuffer; n: number; hero: [number, number]; bright: Float32Array }

function shots(seed: number, aspect: number): Shot[] {
  const a0 = seed * 100, sx = Math.max(0, aspect - 1.25);
  return [
    // Flying in: a slow dolly from the whole view to deep in the gas, easing back out (a 40 s loop).
    { name: 'fly-in', hold: [14, 22], at: (t) => { const k = 0.5 - 0.5 * Math.cos((t / 40) * Math.PI * 2); const x = Math.sin(a0 + t * 0.04) * (0.25 + 0.5 * k) * (sx + 0.3); return { eye: V(x, 0.12 * Math.sin(t * 0.05) * k, 0.95 - 0.7 * k), target: V(x * 0.8, 0, -1.2), roll: 0.05 * Math.sin(t * 0.07), fov: 50 * DEG }; } },
    // Drift: across the face, the near gas sliding past the far (parallax).
    { name: 'drift', calm: true, hold: [14, 22], at: (t) => { const x = Math.sin(a0 + t * 0.035) * (sx + 0.45); return { eye: V(x, 0.25 * Math.sin(t * 0.03), 0.5), target: V(x * 0.85 + 0.15 * Math.cos(t * 0.05), 0.05 * Math.sin(t * 0.04), -0.9), roll: 0.03 * Math.sin(t * 0.05), fov: 50 * DEG }; } },
    // Crane: low, looking up the gas as it rises.
    { name: 'crane', hold: [12, 18], at: (t) => { const k = Math.sin(a0 * 0.3 + t * 0.06); return { eye: V((sx + 0.4) * Math.sin(t * 0.03), -0.45 + 0.2 * k, 0.4), target: V((sx + 0.3) * Math.sin(t * 0.03 + 0.5), 0.15 + 0.2 * k, -0.9), roll: -0.04, fov: 55 * DEG }; } },
    // Skim (hero): fast and close over the gas, wide lens.
    { name: 'skim', hero: true, hold: [10, 15], at: (t) => { const x = Math.sin(a0 * 0.7 + t * 0.12) * (sx + 0.6), y = Math.sin(t * 0.09) * 0.55; return { eye: V(x, y, 0.3), target: V(x + 0.18 * Math.cos(t * 0.12), y + 0.06, -0.9), roll: 0.16 * Math.sin(t * 0.1), fov: 64 * DEG }; } },
    // Orbit a feature: swinging a little round a point in the gas to show its depth.
    { name: 'orbit', hero: true, hold: [12, 18], at: (t) => { const a = Math.sin(t * 0.08) * 0.32, cx = Math.sin(a0 * 0.9) * (sx + 0.4), cy = 0.3 * Math.cos(a0 * 1.3); return { eye: V(cx + Math.sin(a) * 0.9, cy + 0.08 * Math.sin(t * 0.05), -0.35 + Math.cos(a) * 0.9), target: V(cx, cy, -0.4), roll: 0, fov: 52 * DEG }; } },
  ];
}

/** Keep the view inside the image (measured on its far plane, where the view is widest): no black edges. Moves the
 * camera sideways first, then in along its view if the view is wider than the image. */
function frameInside(c: Cam, aspect: number, screen: number, dz: number): Cam {
  const zf = -dz;
  for (let it = 0; it < 3; it++) {
    const f = [c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]];
    const fl = Math.hypot(f[0], f[1], f[2]) || 1;
    const fz = Math.min(-0.25, f[2] / fl);
    const t = (zf - c.eye[2]) / fz;
    const cx = c.eye[0] + (f[0] / fl) * t, cy = c.eye[1] + (f[1] / fl) * t;
    // Half extents on that plane (a tilted view reaches further on its far side: a margin for it).
    const tilt = 1 / Math.max(0.5, -fz);
    const h = t * Math.tan(c.fov / 2) * tilt * 1.06, w = h * screen;
    if (w > aspect * 0.99 || h > 0.99) {
      const k = Math.min((aspect * 0.97) / w, 0.97 / h), mv = t * (1 - k);
      c = { ...c, eye: [c.eye[0] + (f[0] / fl) * mv, c.eye[1] + (f[1] / fl) * mv, c.eye[2] + (f[2] / fl) * mv], target: [c.target[0] + (f[0] / fl) * mv, c.target[1] + (f[1] / fl) * mv, c.target[2] + (f[2] / fl) * mv] };
      continue;
    }
    const mx = aspect - w, my = 1 - h;
    const dx = Math.max(-mx, Math.min(mx, cx)) - cx, dy = Math.max(-my, Math.min(my, cy)) - cy;
    return { ...c, eye: [c.eye[0] + dx, c.eye[1] + dy, c.eye[2]], target: [c.target[0] + dx, c.target[1] + dy, c.target[2]] };
  }
  return c;
}

export interface Nebula { update(ctx: StyleContext, d: Drive, time: number): void; render(ctx: StyleContext, d: Drive, time: number): void; setQuality(q: QualityParams): void; dispose(): void; readonly shot: string }

export function createNebula(deps: StyleDeps, rng: () => number): Nebula {
  const { gl } = deps;
  const mesh = makeProgram(gl, MESH_VERT, MESH_FRAG);
  const star = makeProgram(gl, STAR_VERT, STAR_FRAG);
  let quality = deps.quality;
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const pinScene = params?.get('nebScene');
  let sceneIdx = Math.max(0, SCENES.findIndex((s) => s.id === pinScene));
  if (!pinScene) sceneIdx = Math.floor(rng() * SCENES.length);
  const loaded = new Map<string, Loaded>();
  const loading = new Set<string>();

  // ── Geometry: a grid (rebuilt per quality and aspect), a star quad. ──
  let grid: { vao: WebGLVertexArrayObject; buf: WebGLBuffer; ibuf: WebGLBuffer; count: number; key: string } | null = null;
  function ensureGrid(aspect: number): NonNullable<typeof grid> {
    const nx = NEB_Q[quality.level][0], ny = Math.max(32, Math.round(nx / aspect));
    const key = `${nx}x${ny}`;
    if (grid && grid.key === key) return grid;
    if (grid) { gl.deleteVertexArray(grid.vao); gl.deleteBuffer(grid.buf); gl.deleteBuffer(grid.ibuf); }
    const v = new Float32Array((nx + 1) * (ny + 1) * 2);
    for (let j = 0, o = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { v[o++] = i / nx; v[o++] = j / ny; }
    const idx = new Uint32Array(nx * ny * 6);
    for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.set([a, c, b, b, c, d], o); o += 6;
    }
    const vao = gl.createVertexArray()!, buf = gl.createBuffer()!, ibuf = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    grid = { vao, buf, ibuf, count: idx.length, key };
    return grid;
  }
  const quad = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const starVAO = new Map<string, WebGLVertexArrayObject>();
  function vaoFor(s: Loaded): WebGLVertexArrayObject {
    let v = starVAO.get(s.def.id);
    if (v) return v;
    v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.stars);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 12); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    starVAO.set(s.def.id, v);
    return v;
  }
  // Event sprites: one instance each, from a small dynamic buffer.
  const evBuf = gl.createBuffer()!;
  const evVAO = gl.createVertexArray()!;
  gl.bindVertexArray(evVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, evBuf);
  gl.bufferData(gl.ARRAY_BUFFER, 24, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 12); gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);

  function load(i: number): void {
    const def = SCENES[i];
    if (loaded.has(def.id) || loading.has(def.id) || typeof Image === 'undefined') return;
    loading.add(def.id);
    const img = (u: string): Promise<HTMLImageElement> => { const m = new Image(); m.src = u; return m.decode().then(() => m); };
    void trackAsset(Promise.all([img(def.a), img(def.b), img(def.depth), fetch(def.stars).then((r) => r.arrayBuffer())]).then(([a, b, dm, sb]) => {
      const gas = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, gas);
      const W = a.width + b.width, H = a.height;
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, gl.SRGB8_ALPHA8, W, H);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, a);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, a.width, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 16);
      const depth = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, dm);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const data = new Float32Array(sb);
      const stars = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, stars);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const n = data.length / 6;
      // Bright stars (for shocks, births, the drop's echo): the first 60.
      loaded.set(def.id, { def, gas, depth, stars, n, hero: [data[0], data[1]], bright: data.slice(0, Math.min(n, 60) * 6) });
      loading.delete(def.id);
    }).catch(() => { loading.delete(def.id); }));
  }
  load(sceneIdx);

  const s0 = SCENES[sceneIdx];
  let director = new Director(shots(rng(), s0.aspect), rng, V(0, 0, -0.7), { blend: 5, heroBlend: 2.2 });
  const pinShot = params?.get('camShot');
  const pin = (): void => { if (pinShot) { const i = director.shots.findIndex((s) => s.name === pinShot); if (i >= 0) director.pinned = i; } };
  pin();
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  let sceneT = 0, dip = 1, swapping = false;
  const gain: [number, number, number] = [1, 1, 1];
  let bright = 1;
  const shocks: { x: number; y: number; r: number; s: number }[] = [];
  let echo: { x: number; y: number; z: number; r: number } | null = null;
  const events: { u: number; v: number; type: number; age: number; life: number; ang: number; s: number; col: [number, number, number] }[] = [];

  function scenePoint(s: Loaded, k: number): [number, number] {
    const i = Math.min(Math.floor(k * (s.bright.length / 6)), s.bright.length / 6 - 1);
    return [s.bright[i * 6], s.bright[i * 6 + 1]];
  }
  const toWorld = (s: Loaded, u: number, v: number): [number, number] => [(u * 2 - 1) * s.def.aspect, 1 - v * 2];

  return {
    get shot() { return `${SCENES[sceneIdx].id}: ${director.shotName}`; },
    update(ctx, d) {
      const dt = ctx.dt;
      const cur = loaded.get(SCENES[sceneIdx].id);
      // Scenes: after a while (or on a breakdown past the halfway mark), dip and fly into the next.
      sceneT += dt;
      const nextIdx = (sceneIdx + 1) % SCENES.length;
      if (!pinScene && sceneT > SCENE_S * 0.6) load(nextIdx);
      if (!pinScene && !swapping && loaded.has(SCENES[nextIdx].id) && (sceneT > SCENE_S || (d.breakdownNow && sceneT > SCENE_S * 0.5))) swapping = true;
      if (swapping) {
        dip -= dt / DIP_S;
        if (dip <= 0) {
          dip = 0; swapping = false; sceneIdx = nextIdx; sceneT = 0;
          director = new Director(shots(rng(), SCENES[sceneIdx].aspect), rng, V(0, 0, -0.7), { blend: 5, heroBlend: 2.2 }); pin();
          shocks.length = 0; events.length = 0; echo = null;
        }
      } else dip = Math.min(1, dip + dt / DIP_S);
      cam = director.update({ dt: dt * (1 + 0.8 * d.build + 0.3 * d.drop), energy: d.level, kick: d.kicksNow ? d.kick : 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm });
      // Emission: each channel follows its band (fast attack on hits), the whole gas rises with a build.
      const k = 1 - Math.exp(-dt / 0.12);
      const tg = [0.8 + 0.7 * d.bass + 0.6 * d.kick, 0.8 + 0.7 * d.mids + 0.5 * d.snare, 0.8 + 0.5 * d.level + 0.8 * d.hats];
      for (let i = 0; i < 3; i++) gain[i] += (tg[i] - gain[i]) * k;
      bright += ((1 + 0.35 * d.build + 0.3 * d.drop - 0.3 * d.calm) - bright) * (1 - Math.exp(-dt / 0.6));
      if (cur) {
        // Strong kicks: a shock front from a bright star; every kick: a protostar flare somewhere.
        const strong = d.kicksNow > 0 && d.kick > 0.7 && d.bass > 0.45;
        if (strong || d.dropNow) {
          const [u, v] = scenePoint(cur, rng());
          const [x, y] = toWorld(cur, u, v);
          if (shocks.length >= SHOCKS) shocks.shift();
          shocks.push({ x, y, r: 0.02, s: d.dropNow ? 1.3 : 0.75 });
        }
        for (let n = 0; n < d.kicksNow; n++) {
          if (events.length >= EVENTS) events.shift();
          events.push({ u: 0.08 + 0.84 * rng(), v: 0.15 + 0.75 * rng(), type: 0, age: 0, life: 1.6, ang: 0, s: 0.5 + 0.6 * d.kick, col: [1, 0.9, 0.8] });
        }
        for (let n = 0; n < d.snaresNow; n++) {
          if (events.length >= EVENTS) events.shift();
          events.push({ u: 0.1 + 0.8 * rng(), v: 0.2 + 0.7 * rng(), type: 1, age: 0, life: 1.4, ang: rng() * Math.PI, s: 0.6 + 0.5 * d.snare, col: [0.6, 0.85, 1] });
        }
        if (d.dropNow) { const [x, y] = toWorld(cur, cur.hero[0], cur.hero[1]); echo = { x, y, z: -0.4, r: 0.02 }; }
      }
      for (const s of shocks) { s.r += dt * (0.55 + 0.3 * s.s); s.s *= Math.exp(-dt / 1.4); }
      while (shocks.length && shocks[0].s < 0.03) shocks.shift();
      for (const e of events) e.age += dt;
      for (let i = events.length - 1; i >= 0; i--) if (events[i].age > events[i].life) events.splice(i, 1);
      if (echo) { echo.r += dt * 1.1; if (echo.r > 4.5) echo = null; }
    },
    render(ctx, d, time) {
      const p = ctx.palette;
      const s = loaded.get(SCENES[sceneIdx].id);
      ctx.bindScene();
      const bg = rgb(p.bg, 0.06);
      gl.clearColor(bg[0], bg[1], bg[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      ctx.post.bloom = 0.85; ctx.post.bloomThreshold = 0.75;
      if (!s) return;
      const def = s.def;
      const fc = frameInside(cam, def.aspect, ctx.width / ctx.height, def.dz);
      const b = camBasis(fc);
      const view = lookAt(mat4(), fc.eye, fc.target, b.up);
      const proj = perspective(mat4(), fc.fov, ctx.width / ctx.height, 0.02, 20);
      const vp = multiply(mat4(), proj, view);
      const g = ensureGrid(def.aspect);
      const sh = new Float32Array(SHOCKS * 4);
      shocks.forEach((x, i) => sh.set([x.x, x.y, x.r, x.s], i * 4));
      const fade = d.fade * dip;
      const palMix = 0.12;
      const common = {
        u_vp: vp, u_gas: s.gas, u_depth: s.depth, u_aspect: def.aspect, u_dz: def.dz, u_shock: sh, u_eye: fc.eye,
        u_gain: gain, u_palR: rgb(p.primary), u_palG: rgb(p.secondary), u_palB: rgb(p.highlight), u_palMix: palMix,
        u_shockCol: rgb(p.highlight, 1.4), u_echoCol: rgb(p.accent, 1.6), u_bg: bg, u_calm: d.calm, u_fade: fade, u_bright: bright * (def.exposure ?? 1),
        u_echo: echo ? [echo.x, echo.y, echo.z, echo.r] : [0, 0, 0, 0],
      };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.useProgram(mesh.prog);
      setUniforms(gl, mesh, { ...common, u_shell: 0, u_shellK: 0, u_lod: 0 });
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
      // Glow shells: the gas again, blurred, just in front and behind (a soft volume round the surface).
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.depthFunc(gl.ALWAYS);
      for (const [off, kk, lod] of [[0.025, 0.07, 4.0]] as const) {
        setUniforms(gl, mesh, { ...common, u_shell: off, u_shellK: kk * (1 + 0.6 * d.kick), u_lod: lod });
        gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
      // Stars: additive, hidden behind nearer gas.
      gl.depthFunc(gl.LEQUAL);
      const spk = new Float32Array(8), mnr = new Float32Array(4);
      def.spikes.forEach((a, i) => { spk[i * 2] = Math.cos(a * DEG); spk[i * 2 + 1] = Math.sin(a * DEG); });
      def.minor.forEach((a, i) => { mnr[i * 2] = Math.cos(a * DEG); mnr[i * 2 + 1] = Math.sin(a * DEG); });
      const sizeK = ctx.height / 1080;
      gl.useProgram(star.prog);
      setUniforms(gl, star, {
        u_vp: vp, u_depth: s.depth, u_aspect: def.aspect, u_dz: def.dz, u_size: sizeK, u_time: time, u_twinkle: Math.min(1, d.hats * 1.5 + 0.1),
        u_kick: d.kick * 0.3, u_res: [ctx.width, ctx.height], u_spk: spk, u_minor: mnr, u_nspk: def.spikes.length, u_nminor: def.minor.length,
        u_tint: rgb(p.highlight), u_palMix: palMix * 0.5, u_bright: fade * (0.8 + 0.3 * bright),
      });
      gl.bindVertexArray(vaoFor(s));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(s.n, NEB_Q[quality.level][1]));
      // Events as star sprites (the star shader): a protostar flare is one star swelling, spikes and all; a jet is two
      // knots shooting out in opposite directions from a young star, with fainter knots trailing.
      if (events.length) {
        const inst: number[] = [];
        const hc = rgb(p.highlight, 1);
        for (const e of events) {
          const t = e.age / e.life;
          if (e.type === 0) {
            const env = Math.min(1, e.age / 0.08) * Math.pow(1 - t, 2);
            inst.push(e.u, e.v, Math.min(1, e.s * env * 1.3), 0.5 * hc[0] + 0.5 * e.col[0], 0.5 * hc[1] + 0.5 * e.col[1], 0.5 * hc[2] + 0.5 * e.col[2]);
          } else {
            const env = Math.min(1, e.age / 0.1) * (1 - t);
            const dx = Math.cos(e.ang) * 0.03 / def.aspect, dy = Math.sin(e.ang) * 0.03;
            for (const side of [1, -1]) for (let k = 0; k < 4; k++) {
              const r = e.age * (1 - k * 0.2);
              if (r <= 0) continue;
              inst.push(e.u + side * dx * r, e.v + side * dy * r, e.s * env * (k === 0 ? 0.45 : 0.22 / k), e.col[0], e.col[1], e.col[2]);
            }
            inst.push(e.u, e.v, e.s * env * 0.35, e.col[0], e.col[1], e.col[2]);
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, evBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.DYNAMIC_DRAW);
        gl.disable(gl.DEPTH_TEST);
        setUniforms(gl, star, { u_twinkle: 0, u_kick: 0, u_palMix: 0, u_bright: fade * 1.2 });
        gl.bindVertexArray(evVAO);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, inst.length / 6);
      }
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    },
    setQuality(q) { quality = q; },
    dispose() {
      for (const s of loaded.values()) { gl.deleteTexture(s.gas); gl.deleteTexture(s.depth); gl.deleteBuffer(s.stars); }
      for (const v of starVAO.values()) gl.deleteVertexArray(v);
      if (grid) { gl.deleteVertexArray(grid.vao); gl.deleteBuffer(grid.buf); gl.deleteBuffer(grid.ibuf); }
      gl.deleteBuffer(quad); gl.deleteBuffer(evBuf); gl.deleteVertexArray(evVAO);
      for (const pr of [mesh, star]) gl.deleteProgram(pr.prog);
    },
  };
}
