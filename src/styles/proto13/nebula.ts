/**
 * Cosmos Nebula (1.3, rebuilt after Review 1, then again after Batch 1, D116/D117): flying through real Webb and
 * Hubble nebulae, as a volume of gas, not a picture.
 *
 * Each scene is a real image split offline (scripts/cosmos/build-nebula.py): the gas with the stars taken out, a
 * depth map, and the stars. The gas becomes a volume many times the old scale, in one of two forms (?nebMode=, both
 * on the review page; one ships):
 *   web  ~1.2M points of gas sampled along the image's filaments (more where it's bright and along its ridges, few in
 *        the voids: a web, not a block), spread through a depth that follows the depth map, each streaming along a
 *        slow divergence-free flow and fading back to its place: the gas visibly flows up close.
 *   fog  the same gas ray marched as a glowing fog: its density from the image and depth map, cut into filaments by
 *        flowing ridged noise, warped by a slow flow.
 * Around it: a deep star field and a faint far glow of the nebula (the scale), the image's own stars through the
 * gas, drawn with their telescope's spikes. Cameras: the shared director, flying in, drifting, diving through the
 * gas, orbiting a feature, skimming.
 *   bass / mids / hats  the red / green / blue emission;  hats: stars and sparks twinkle;  mids: the flow quickens
 *   kicks       a protostar flares in view and the gas round it bursts outward, toward the camera, and settles back
 *   snares      a young star fires twin jets, a small burst at its foot
 *   build       the flow quickens, the gas brightens;  drop: bursts across the view and a light echo sweeps out
 *   breakdown   the gas dims and slows, calm shots
 * Images: NASA, ESA, CSA, STScI (Webb: Cosmic Cliffs, Tarantula), NASA, ESA, Hubble Heritage Team (Pillars of
 * Creation, 2014), CC BY 4.0 (ASSETS.md).
 */
import type { QualityParams } from '../../engine/quality';
import type { SceneControl, StyleContext, StyleDeps } from '../visual-style';
import { bindTarget, createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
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
import rhoA from '../../assets/cosmos/neb-rho-a.jpg?url';
import rhoB from '../../assets/cosmos/neb-rho-b.jpg?url';
import rhoD from '../../assets/cosmos/neb-rho-depth.png?url';
import rhoS from '../../assets/cosmos/neb-rho-stars.bin?url';
import horA from '../../assets/cosmos/neb-horsehead-a.jpg?url';
import horB from '../../assets/cosmos/neb-horsehead-b.jpg?url';
import horD from '../../assets/cosmos/neb-horsehead-depth.png?url';
import horS from '../../assets/cosmos/neb-horsehead-stars.bin?url';
import lagA from '../../assets/cosmos/neb-lagoon-a.jpg?url';
import lagB from '../../assets/cosmos/neb-lagoon-b.jpg?url';
import lagD from '../../assets/cosmos/neb-lagoon-depth.png?url';
import lagS from '../../assets/cosmos/neb-lagoon-stars.bin?url';

interface SceneDef { id: string; label: string; a: string; b: string; depth: string; stars: string; aspect: number; spikes: number[]; minor: number[]; dz: number; exposure?: number;
  /** The still view: where the eye is (in the cloud's half-widths, half-heights, and S from its middle), how far across and up it looks from there, the lens (degrees). */
  rest?: [number, number, number, number, number, number] }
const SCENES: SceneDef[] = [
  { id: 'cliffs', label: 'Cosmic Cliffs', a: cliffsA, b: cliffsB, depth: cliffsD, stars: cliffsS, aspect: 8192 / 4744, spikes: [90, 30, 150], minor: [0], dz: 0.7 },
  { id: 'tarantula', label: 'Tarantula', a: tarA, b: tarB, depth: tarD, stars: tarS, aspect: 8192 / 4744, spikes: [90, 30, 150], minor: [0], dz: 0.6 },
  { id: 'pillars', label: 'Pillars of Creation', a: pilA, b: pilB, depth: pilD, stars: pilS, aspect: 6000 / 6258, spikes: [45, 135], minor: [], dz: 0.5, exposure: 0.8 },
  { id: 'rho', label: 'Rho Ophiuchi', a: rhoA, b: rhoB, depth: rhoD, stars: rhoS, aspect: 12778 / 11968, spikes: [90, 30, 150], minor: [0], dz: 0.65 },
  { id: 'horsehead', label: 'Horsehead', a: horA, b: horB, depth: horD, stars: horS, aspect: 4159 / 2220, spikes: [90, 30, 150], minor: [0], dz: 0.6 },
  { id: 'lagoon', label: 'Lagoon', a: lagA, b: lagB, depth: lagD, stars: lagS, aspect: 4782 / 6028, spikes: [45, 135], minor: [], dz: 0.55, exposure: 0.8 },
];
/** World scale: the image spans 2S high (S× the Review 1 scale), its depth map DEPTH × dz × S deep. */
const S = 3, DEPTH = 1.6;
export type NebMode = 'web' | 'fog';
interface NebQ { parts: number; fogDiv: number; steps: number; stars: number; deep: number; maxPx: number }
const NEB_Q: Record<QualityParams['level'], NebQ> = {
  low: { parts: 350_000, fogDiv: 4, steps: 28, stars: 1200, deep: 6000, maxPx: 16 },
  medium: { parts: 700_000, fogDiv: 2, steps: 40, stars: 2200, deep: 12000, maxPx: 26 },
  high: { parts: 1_200_000, fogDiv: 2, steps: 56, stars: 3000, deep: 20000, maxPx: 36 },
};
const PARTS_MAX = 1_200_000, DEEP_MAX = 30000;
const IMPACTS = 8, EVENTS = 12;
/** How long a scene plays before the next (s), and the dip between them. */
const SCENE_S = 110, DIP_S = 1.4;
const f1 = (x: number): string => x.toFixed(4);

/** Shared GLSL: impacts (a burst of gas outward from a point, toward the camera, settling back), the light echo, and
 * the emission lines. */
const COMMON_GLSL = `
uniform vec4 u_imp[${IMPACTS}];   // xyz, age (s)
uniform vec4 u_impK[${IMPACTS}];  // radius, strength
uniform vec4 u_echo;              // xyz, radius (0: none)
vec3 impacts(vec3 p, vec3 eye, out float heat) {
  vec3 off = vec3(0.0);
  heat = 0.0;
  for (int i = 0; i < ${IMPACTS}; i++) {
    vec4 im = u_imp[i], ik = u_impK[i];
    if (ik.y <= 0.0) continue;
    vec3 d = p - im.xyz;
    float r = length(d), R = ik.x, t = im.w;
    float sh = exp(-r * r / (R * R));
    // A blast front that races out and slows (drag), sweeping the gas inside it into a shell at the front...
    float F = R * 2.0 * (1.0 - exp(-t / 0.32));
    float x = r / max(F, 1e-4);
    float push = x < 1.0 ? F * (pow(x, 0.35) - x) : 0.0;
    // ...then the gas springs back, overshooting a little before it settles.
    float tt = max(t - 0.55, 0.0);
    float back = exp(-tt / 0.95) * cos(2.4 * tt);
    vec3 dir = normalize(d / max(r, 1e-4) + 0.5 * normalize(eye - im.xyz));
    off += dir * push * back * ik.y;
    // Light: a flash at the heart, the swept gas hot while it moves, the front's rim brightest.
    float swept = x < 1.0 ? 0.35 + 0.65 * x : exp(-pow((x - 1.0) / 0.12, 2.0));
    heat += sh * (exp(-t / 0.55) * 1.4 + exp(-t / 0.12) * 4.0) * ik.y;
    heat += swept * smoothstep(0.0, 0.08, t) * exp(-t / 0.75) * ik.y * 1.8;
  }
  if (u_echo.w > 0.0) {
    float d = length(p - u_echo.xyz);
    heat += exp(-pow((d - u_echo.w) / (${f1(0.05 * S)} + 0.04 * u_echo.w), 2.0)) * clamp(2.0 - u_echo.w / ${f1(S * 1.6)}, 0.0, 1.0) * 1.4;
  }
  return off;
}
uniform vec3 u_gain, u_palR, u_palG, u_palB;
uniform float u_palMix;
vec3 emission(vec3 c) {
  vec3 e = c * u_gain;
  vec3 pal = e.r * u_palR + e.g * u_palG + e.b * u_palB;
  return mix(e, pal * (dot(e, vec3(0.33)) / max(dot(pal, vec3(0.33)), 1e-3)), u_palMix);
}`;

const WEB_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec4 a_col;   // colour (max channel 1), intensity / 16
layout(location = 2) in vec4 a_aux;   // phase, life, size, -
uniform mat4 u_vp;
uniform vec3 u_eye, u_heatCol;
uniform float u_T, u_time, u_speed, u_px, u_maxPx, u_k, u_hats;
out vec3 v_col;
${COMMON_GLSL}
// A slow flow (ABC-type: each component depends on the other two coordinates, so it neither gathers nor thins the gas).
vec3 field(vec3 q) {
  return vec3(
    sin(q.y * 2.1 + u_T * 0.21) + 0.6 * sin(q.z * 3.7 + q.y * 1.3 - u_T * 0.17) + 0.35 * sin(q.y * 6.3 + q.z * 4.1 + u_T * 0.4),
    sin(q.z * 1.9 - u_T * 0.19) + 0.6 * sin(q.x * 3.3 + q.z * 1.7 + u_T * 0.23) + 0.35 * sin(q.z * 5.9 + q.x * 4.7 - u_T * 0.37),
    sin(q.x * 2.3 + u_T * 0.15) + 0.6 * sin(q.y * 3.1 + q.x * 1.1 - u_T * 0.21) + 0.35 * sin(q.x * 6.7 + q.y * 5.3 + u_T * 0.33));
}
void main() {
  float ph = a_aux.x, life = 7.0 + 8.0 * a_aux.y;
  float age = fract(u_T / life + ph) * life, f = age / life;
  vec3 q = a_pos / ${f1(S)};
  // The whole cloud swells slowly; each point streams along the flow, fading out at the end of its run.
  vec3 p = a_pos + ${f1(S * 0.03)} * vec3(sin(q.y * 1.3 + u_time * 0.07 + 1.0), sin(q.x * 1.1 - u_time * 0.06 + 2.0), 0.6 * sin((q.x + q.y) * 0.9 + u_time * 0.05));
  float s = age * u_speed;
  vec3 m = p + field(p / ${f1(S)}) * s * 0.5;
  p += field(m / ${f1(S)}) * s;
  float a = smoothstep(0.0, 0.18, f) * smoothstep(1.0, 0.8, f);
  float heat;
  p += impacts(p, u_eye, heat);
  float dist = length(p - u_eye);
  float px = (0.0014 + 0.0024 * a_aux.z) * ${f1(S)} * u_px / max(dist, 1e-3) * (1.0 + 0.5 * min(heat, 2.0));
  float cover = min(1.0, px * px);
  px = clamp(px, 1.0, u_maxPx);
  float near = smoothstep(${f1(S * 0.03)}, ${f1(S * 0.22)}, dist);
  float tw = ph > 0.88 ? 1.0 + 2.5 * u_hats * max(0.0, sin(u_time * (6.0 + 9.0 * a_aux.y) + ph * 80.0)) : 1.0;
  vec3 col = emission(a_col.rgb) * a_col.a * 16.0 * tw + u_heatCol * heat * (0.3 + a_col.a * 8.0);
  float k = a * cover * near * u_k;
  v_col = col * k;
  vec4 c = u_vp * vec4(p, 1.0);
  gl_Position = k * max(col.r, max(col.g, col.b)) < 2e-4 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
  gl_PointSize = px;
}`;
const WEB_FRAG = `#version 300 es
precision highp float;
in vec3 v_col;
out vec4 frag;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  frag = vec4(v_col * exp(-r2 * 5.0), 0.0);
}`;

const FS_VERT = `#version 300 es
layout(location = 0) in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
const FOG_FRAG = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D u_gas, u_aux;
uniform sampler3D u_noise;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_heatCol;
uniform vec2 u_res;
uniform float u_tanH, u_asp, u_aspect, u_dz, u_T, u_steps, u_k, u_zLo, u_zHi, u_lod;
out vec4 frag;
${COMMON_GLSL}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * texture(u_noise, p).a; p = p * 2.03 + vec3(0.31, 0.17, 0.53); a *= 0.5; }
  return s / 0.9375;
}
void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  vec3 rd = normalize(u_fwd + ndc.x * u_tanH * u_asp * u_right + ndc.y * u_tanH * u_up);
  vec3 bmin = vec3(-u_aspect * ${f1(S * 1.1)}, -${f1(S * 1.1)}, u_zLo), bmax = vec3(u_aspect * ${f1(S * 1.1)}, ${f1(S * 1.1)}, u_zHi);
  vec3 inv = 1.0 / rd, t0 = (bmin - u_eye) * inv, t1 = (bmax - u_eye) * inv;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float ta = max(max(tn.x, tn.y), max(tn.z, 0.02)), tb = min(min(tf.x, tf.y), tf.z);
  if (tb <= ta) { frag = vec4(0.0); return; }
  tb = min(tb, ta + ${f1(S * 4.0)});
  float ds = (tb - ta) / u_steps;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 col = vec3(0.0);
  float T = 1.0;
  for (float i = 0.0; i < 96.0; i++) {
    if (i >= u_steps || T < 0.03) break;
    float t = ta + (i + jit) * ds;
    vec3 p = u_eye + rd * t;
    // The flow: the gas warps slowly as a whole.
    vec3 w = p / ${f1(S)};
    vec3 q = p + (texture(u_noise, w * 0.3 + vec3(u_T * 0.006, 0.0, u_T * 0.004)).rgb - 0.5) * ${f1(S * 0.35)};
    float heat;
    q -= impacts(q, u_eye, heat);
    vec2 uv = vec2(q.x / (u_aspect * ${f1(S)}) * 0.5 + 0.5, 0.5 - q.y / ${f1(S)} * 0.5);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
    vec4 ax = texture(u_aux, uv);
    float lb = ax.g * ax.g;
    if (lb < 0.0015 && heat < 0.01) continue;
    float z0 = -ax.r * u_dz * ${f1(DEPTH * S)};
    float th = (0.04 + 0.32 * ax.g) * ${f1(S)};
    float prof = exp(-pow((q.z - z0) / th, 2.0));
    if (prof < 0.01) continue;
    vec3 g = textureLod(u_gas, uv, u_lod).rgb;
    g *= smoothstep(0.01, 0.25, dot(g, vec3(0.2126, 0.7152, 0.0722)));
    // Filaments: flowing ridged noise cuts the gas into strands and voids.
    float n = fbm(q / ${f1(S)} * 3.5 + vec3(0.0, u_T * 0.012, u_T * 0.005));
    float ridge = 1.0 - abs(n * 2.0 - 1.0);
    float web = 4.0 * pow(ridge, 7.0) + 0.02;
    vec3 em = emission(g) * prof * web / (th / ${f1(S)}) + u_heatCol * heat * prof * (0.6 + 8.0 * ax.g);
    col += T * em * ds / ${f1(S)} * u_k;
    T *= exp(-dot(g, vec3(0.33)) * prof * web * ds / ${f1(S)} * 3.0);
  }
  frag = vec4(col, 0.0);
}`;

const COPY_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_res;
out vec4 frag;
// The gas onto the scene through a soft shoulder: a dense bright core or a drop's bursts roll off instead of piling
// up to flat white.
void main() {
  vec3 c = texture(u_tex, gl_FragCoord.xy / u_res).rgb;
  float m = max(c.r, max(c.g, c.b));
  frag = vec4(c / (1.0 + 0.9 * max(m - 0.55, 0.0)), 0.0);
}`;

/** The far glow: the nebula again, blurred, much bigger and far behind (where the gas thins, space still glows). */
const BACK_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_corner;
uniform mat4 u_vp;
uniform vec4 u_rect;
uniform float u_z;
out vec2 v_uv;
void main() {
  v_uv = vec2(a_corner.x * 0.5 + 0.5, 0.5 - a_corner.y * 0.5);
  gl_Position = u_vp * vec4(u_rect.xy + a_corner * u_rect.zw, u_z, 1.0);
}`;
const BACK_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_gas;
uniform float u_k;
uniform vec3 u_gain, u_palR, u_palG, u_palB;
uniform float u_palMix;
out vec4 frag;
vec3 emission(vec3 c) {
  vec3 e = c * u_gain;
  vec3 pal = e.r * u_palR + e.g * u_palG + e.b * u_palB;
  return mix(e, pal * (dot(e, vec3(0.33)) / max(dot(pal, vec3(0.33)), 1e-3)), u_palMix);
}
void main() {
  vec2 e = smoothstep(vec2(0.0), vec2(0.35), v_uv) * smoothstep(vec2(0.0), vec2(0.35), 1.0 - v_uv);
  frag = vec4(emission(textureLod(u_gas, v_uv, 6.0).rgb) * e.x * e.y * u_k, 0.0);
}`;

const STAR_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 a_star;   // x, y, z, flux
layout(location = 2) in vec3 a_col;
uniform mat4 u_vp;
uniform float u_size, u_time, u_twinkle, u_kick, u_idBase;
uniform vec2 u_res;
out vec2 v_q;
out vec3 v_col;
out float v_flux;
float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID) + u_idBase;
  vec4 c = u_vp * vec4(a_star.xyz, 1.0);
  float tw = 1.0 + u_twinkle * (0.5 * sin(u_time * (5.0 + 9.0 * h11(id + 3.0)) + id) + 0.35 * step(0.92, h11(id + floor(u_time * 6.0))));
  float f = a_star.w * tw;
  float px = (2.2 + 30.0 * sqrt(f) + 22.0 * f * u_kick) * u_size;
  v_q = a_corner;
  v_col = a_col; v_flux = f;
  gl_Position = c.w < 0.05 ? vec4(2.0, 2.0, 2.0, 1.0) : c + vec4(a_corner * px * 2.0 / u_res * c.w, 0.0, 0.0);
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

/** A small seeded generator (a scene's build must not depend on the style's rng order). */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface Loaded {
  def: SceneDef;
  gas: WebGLTexture; aux: WebGLTexture;
  parts: WebGLBuffer; partVAO: WebGLVertexArrayObject;
  stars: WebGLBuffer; starVAO: WebGLVertexArrayObject; nStars: number;
  /** Gas points to aim bursts at: x, y, z, brightness. */
  pick: Float32Array;
  /** The brightest star, for the drop's light echo. */
  hero: Vec3;
}

/** Where a place's gas is (from its points): the centre, the spread across, and its depth. The shots roam round this,
 *  so a camera never wanders off over empty sky (the Cliffs' top half) or sits in front of or behind the cloud. */
interface GasFrame { cx: number; cy: number; cz: number; ax: number; ay: number }
function frameOf(def: SceneDef, pick?: Float32Array): GasFrame {
  const A = def.aspect * S, zk = def.dz * DEPTH * S;
  if (!pick) return { cx: 0, cy: 0, cz: -0.5 * zk, ax: A, ay: S };
  let n = 0, mx = 0, my = 0, mz = 0, vx = 0, vy = 0;
  for (let i = 0; i < pick.length; i += 4) { const x = pick[i], y = pick[i + 1]; if (!(Math.abs(x) <= A * 1.01)) continue; n++; mx += x; my += y; mz += pick[i + 2]; vx += x * x; vy += y * y; }
  if (n < 16) return frameOf(def);
  mx /= n; my /= n; mz /= n;
  const sx = Math.sqrt(Math.max(0, vx / n - mx * mx)), sy = Math.sqrt(Math.max(0, vy / n - my * my));
  const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  return { cx: mx, cy: my, cz: clamp(mz, -zk, -0.15 * zk), ax: clamp(1.3 * sx, 0.25 * A, A), ay: clamp(1.3 * sy, 0.25 * S, S) };
}

/** A place's still view: the whole of its cloud, from a little in front of it (as far as a shape of gas like that asks for). */
function restOf(def: SceneDef, f: GasFrame): Cam {
  // (nebRest: the six numbers, to try a view out.)
  const try6 = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('nebRest')?.split(',').map(Number) : undefined;
  const [x, y, z, dx, dy, fov] = try6 ?? def.rest ?? [0, 0, 1.12, 0, 0, 56];
  return { eye: V(f.cx + x * f.ax, f.cy + y * f.ay, f.cz + z * S), target: V(f.cx + (x + dx) * f.ax, f.cy + (y + dy) * f.ay, f.cz - 0.9 * S), roll: 0, fov: fov * DEG };
}

function shots(seed: number, f: GasFrame): Shot[] {
  const a0 = seed * 100, { cx, cy, ax, ay } = f, Zs = f.cz;
  return [
    // Flying in: a slow dolly from out in front (the cloud, stars round it) to inside the gas, easing back (40 s).
    { name: 'fly-in', hold: [14, 22], start: 9, at: (t) => { const k = 0.5 - 0.5 * Math.cos((t / 40) * Math.PI * 2); const dx = Math.sin(a0 + t * 0.04) * 0.4 * ax, dy = 0.25 * ay * Math.sin(a0 * 0.7 + t * 0.03); return { eye: V(cx + dx, cy + dy, Zs + S * (1.15 - 0.95 * k)), target: V(cx + dx * 0.7, cy + dy * 0.7, Zs - 1.2 * S), roll: 0.05 * Math.sin(t * 0.07), fov: 55 * DEG }; } },
    // Drift: across the face inside the near gas, near strands sliding past the far.
    { name: 'drift', calm: true, hold: [14, 22], at: (t) => { const dx = Math.sin(a0 + t * 0.03) * 0.5 * ax, dy = 0.3 * ay * Math.sin(t * 0.025 + a0); return { eye: V(cx + dx, cy + dy, Zs + 0.6 * S), target: V(cx + dx * 0.85 + 0.2 * S * Math.cos(t * 0.05), cy + dy * 0.8, Zs - 0.6 * S), roll: 0.03 * Math.sin(t * 0.05), fov: 55 * DEG }; } },
    // Dive (hero): down into the gas, through its middle (never out the back into empty space), then back (a 26 s loop), wide lens.
    { name: 'dive', hero: true, hold: [10, 15], at: (t) => { const k = Math.cos((t / 26) * Math.PI * 2); const x = cx + Math.sin(a0 * 0.6 + t * 0.05) * 0.35 * ax, y = cy + Math.sin(a0 * 1.1 + t * 0.04) * 0.35 * ay, z = Zs + S * (0.3 + 0.55 * k); return { eye: V(x, y, z), target: V(x + 0.3 * S * Math.sin(t * 0.1), y + 0.15 * S * Math.cos(t * 0.08), z - 1.3 * S), roll: 0.12 * Math.sin(t * 0.09), fov: 62 * DEG }; } },
    // Orbit (hero): swinging round a feature to show its depth.
    { name: 'orbit', hero: true, hold: [12, 18], at: (t) => { const a = Math.sin(t * 0.07) * 0.7, fx = cx + Math.sin(a0 * 0.9) * 0.4 * ax, fy = cy + 0.35 * ay * Math.cos(a0 * 1.3); return { eye: V(fx + Math.sin(a) * 0.9 * S, fy + 0.12 * S * Math.sin(t * 0.05), Zs + Math.cos(a) * 0.9 * S), target: V(fx, fy, Zs), roll: 0, fov: 52 * DEG }; } },
    // Skim: low across the gas looking up along it.
    { name: 'skim', hold: [10, 15], at: (t) => { const x = cx + Math.sin(a0 * 0.7 + t * 0.1) * 0.5 * ax, y = cy - 0.8 * ay + 0.3 * ay * Math.sin(t * 0.07); return { eye: V(x, y, Zs + 0.55 * S), target: V(x + 0.4 * S * Math.cos(t * 0.1), y + 0.35 * S, Zs - 0.5 * S), roll: 0.14 * Math.sin(t * 0.1), fov: 64 * DEG }; } },
  ];
}

export interface Nebula { readonly scenes: SceneControl; setMode(m: NebMode): void; update(ctx: StyleContext, d: Drive, time: number): void; render(ctx: StyleContext, d: Drive, time: number): void; setQuality(q: QualityParams): void; dispose(): void; readonly shot: string }

export function createNebula(deps: StyleDeps, rng: () => number): Nebula {
  const { gl, quadVAO } = deps;
  const webP = makeProgram(gl, WEB_VERT, WEB_FRAG);
  const fogP = makeProgram(gl, FS_VERT, FOG_FRAG);
  const copyP = makeProgram(gl, FS_VERT, COPY_FRAG);
  const backP = makeProgram(gl, BACK_VERT, BACK_FRAG);
  const star = makeProgram(gl, STAR_VERT, STAR_FRAG);
  let quality = deps.quality;
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  // The look (Nebula Web / Nebula Fog) sets the mode; ?nebMode= pins it (gates, review renders).
  const pinMode = params?.get('nebMode');
  let mode: NebMode = pinMode === 'fog' ? 'fog' : 'web';
  const pinScene = params?.get('nebScene');
  let sceneIdx = Math.max(0, SCENES.findIndex((s) => s.id === pinScene));
  if (!pinScene) sceneIdx = Math.floor(rng() * SCENES.length);
  const loaded = new Map<string, Loaded>();
  const loading = new Set<string>();

  const quad = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const backVAO = gl.createVertexArray()!;
  gl.bindVertexArray(backVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  /** A star-sprite VAO over a buffer of (x, y, z, flux, r, g, b). */
  function starVAOFor(buf: WebGLBuffer): WebGLVertexArrayObject {
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    return v;
  }

  // ── The deep field: stars far behind and round the nebula (and a few, faint, in front), in random order so any
  //    count drawn is an even spread. ──
  const deep = (() => {
    const r = mulberry(deps.seed ^ 0x5eed), out = new Float32Array(DEEP_MAX * 7);
    const temps: [number, number, number][] = [[0.75, 0.85, 1], [1, 1, 1], [1, 0.92, 0.78], [1, 0.8, 0.6], [0.85, 0.9, 1]];
    for (let i = 0; i < DEEP_MAX; i++) {
      const nearStar = r() < 0.06;
      const x = (r() * 2 - 1) * (nearStar ? 2.2 : 9) * S, y = (r() * 2 - 1) * (nearStar ? 1.5 : 6) * S;
      const z = nearStar ? (-2.5 + 4 * r()) * S : (-2.8 - 11 * r()) * S;
      const f = nearStar ? 0.004 + 0.03 * r() : 0.004 + 0.35 * Math.pow(r(), 18);
      const c = temps[Math.floor(r() * temps.length)];
      out.set([x, y, z, f, c[0], c[1], c[2]], i * 7);
    }
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
    return { buf, vao: starVAOFor(buf) };
  })();

  // ── Flow noise for the fog: a tiling 64³ RGBA lattice (trilinear: value noise). ──
  let noise: WebGLTexture | null = null;
  function noiseTex(): WebGLTexture {
    if (noise) return noise;
    const N = 64, r = mulberry(0x1f0c), data = new Uint8Array(N * N * N * 4);
    for (let i = 0; i < data.length; i++) data[i] = Math.floor(r() * 256);
    noise = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, noise);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
    return noise;
  }
  let fogT: Target | null = null, webT: Target | null = null;

  // Event sprites (flares, jet knots): one instance each, from a small dynamic buffer.
  const evBuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, evBuf);
  gl.bufferData(gl.ARRAY_BUFFER, 28, gl.DYNAMIC_DRAW);
  const evVAO = starVAOFor(evBuf);

  /** Builds a scene: the gas texture, an aux map (depth, blurred brightness), the gas points, the stars in 3D. */
  async function build(def: SceneDef, a: HTMLImageElement, b: HTMLImageElement, dm: HTMLImageElement, sb: ArrayBuffer): Promise<Loaded> {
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

    // Read the gas small enough to sample from (and blurred, for each point's depth spread), and the depth map.
    const GW = 1400, GH = Math.round(GW / def.aspect);
    const cv = new OffscreenCanvas(GW, GH), c2 = cv.getContext('2d', { willReadFrequently: true })!;
    c2.imageSmoothingQuality = 'high';
    c2.drawImage(a, 0, 0, (GW * a.width) / W, GH);
    c2.drawImage(b, (GW * a.width) / W, 0, (GW * b.width) / W, GH);
    const img = c2.getImageData(0, 0, GW, GH).data;
    const SW = 110, SH = Math.max(8, Math.round(SW / def.aspect));
    const sm = new OffscreenCanvas(SW, SH), s2 = sm.getContext('2d')!;
    s2.imageSmoothingQuality = 'high';
    s2.drawImage(cv, 0, 0, SW, SH);
    c2.drawImage(sm, 0, 0, GW, GH);
    const blur = c2.getImageData(0, 0, GW, GH).data;
    c2.drawImage(dm, 0, 0, GW, GH);
    const dep = c2.getImageData(0, 0, GW, GH).data;
    const lin = new Float32Array(256).map((_, i) => Math.pow(i / 255, 2.2));
    const n = GW * GH, cdf = new Float64Array(n), auxD = new Uint8Array(n * 4);
    let tot = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const L = 0.2126 * lin[img[o]] + 0.7152 * lin[img[o + 1]] + 0.0722 * lin[img[o + 2]];
      const Lb = 0.2126 * lin[blur[o]] + 0.7152 * lin[blur[o + 1]] + 0.0722 * lin[blur[o + 2]];
      const x = (i % GW) / GW, y = Math.floor(i / GW) / GH;
      const edge = Math.min(1, x / 0.05, (1 - x) / 0.05, y / 0.05, (1 - y) / 0.05);
      // More points where the gas is bright and along its ridges (brighter than its surroundings): strands.
      const ridge = 0.15 + 8 * Math.max(0, L - Lb);
      tot += Math.pow(L, 1.7) * ridge * ridge * Math.max(0, edge);
      cdf[i] = tot;
      auxD[o] = dep[o]; auxD[o + 1] = Math.min(255, Math.round(Math.sqrt(Lb) * 255)); auxD[o + 3] = 255;
    }
    const aux = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, aux);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, auxD);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const r = mulberry(def.id.length * 7919 + def.id.charCodeAt(0));
    const u8 = new Uint8Array(PARTS_MAX * 20), f32 = new Float32Array(u8.buffer);
    const PICK = 4096, pick = new Float32Array(PICK * 4), every = Math.floor(PARTS_MAX / PICK);
    const zk = def.dz * DEPTH * S;
    for (let k = 0; k < PARTS_MAX; k++) {
      if ((k & 0x1ffff) === 0 && k) await new Promise((res) => setTimeout(res, 0));
      const t = r() * tot;
      let lo = 0, hi = n - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; }
      const o = lo * 4, u = ((lo % GW) + r()) / GW, v = (Math.floor(lo / GW) + r()) / GH;
      const cr = lin[img[o]], cg = lin[img[o + 1]], cb = lin[img[o + 2]];
      const L = Math.max(0.004, 0.2126 * cr + 0.7152 * cg + 0.0722 * cb);
      const Lb = 0.2126 * lin[blur[o]] + 0.7152 * lin[blur[o + 1]] + 0.0722 * lin[blur[o + 2]];
      const ridge = 0.15 + 8 * Math.max(0, L - Lb);
      // Depth: the depth map, spread through a thickness that grows with the cloud's brightness (some haze wider).
      const th = (0.025 + 0.3 * Math.sqrt(Lb)) * S * (r() < 0.06 ? 3 : 1);
      const gz = (r() + r() + r() + r() - 2) * 1.73;
      const x = (u * 2 - 1) * def.aspect * S, y = (1 - v * 2) * S, z = -(dep[o] / 255) * zk + gz * th;
      f32[k * 5] = x; f32[k * 5 + 1] = y; f32[k * 5 + 2] = z;
      // Colour at full strength, and an intensity that keeps the image's brightness (its strands a little brighter).
      const mx = Math.max(cr, cg, cb, 1e-4);
      const inten = Math.min(16, ((mx / L) * Math.pow(L, 0.1) / Math.pow(ridge, 0.8)) * 0.6);
      const b0 = k * 20 + 12;
      u8[b0] = Math.round((cr / mx) * 255); u8[b0 + 1] = Math.round((cg / mx) * 255); u8[b0 + 2] = Math.round((cb / mx) * 255);
      u8[b0 + 3] = Math.round((inten / 16) * 255);
      u8[b0 + 4] = Math.floor(r() * 256); u8[b0 + 5] = Math.floor(r() * 256); u8[b0 + 6] = Math.floor(Math.pow(r(), 3) * 256);
      if (k % every === 0 && k / every < PICK) pick.set([x, y, z, L], (k / every) * 4);
    }
    const parts = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, parts);
    gl.bufferData(gl.ARRAY_BUFFER, u8, gl.STATIC_DRAW);
    const partVAO = gl.createVertexArray()!;
    gl.bindVertexArray(partVAO);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.bindVertexArray(null);

    // The image's stars, placed in 3D: bright ones in front of the gas, faint ones in and behind it.
    const sd = new Float32Array(sb), ns = sd.length / 6, st = new Float32Array(ns * 7);
    for (let i = 0; i < ns; i++) {
      const u = sd[i * 6], v = sd[i * 6 + 1], fl = sd[i * 6 + 2];
      const px = Math.min(GW - 1, Math.max(0, Math.floor(u * GW))), py = Math.min(GH - 1, Math.max(0, Math.floor(v * GH)));
      const d = dep[(py * GW + px) * 4] / 255;
      const z = -d * zk + (-0.2 + 1.3 * r()) * (0.25 + 0.75 * Math.sqrt(fl)) * S * 0.6;
      st.set([(u * 2 - 1) * def.aspect * S, (1 - v * 2) * S, z, fl, sd[i * 6 + 3], sd[i * 6 + 4], sd[i * 6 + 5]], i * 7);
    }
    const stars = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, stars);
    gl.bufferData(gl.ARRAY_BUFFER, st, gl.STATIC_DRAW);
    return { def, gas, aux, parts, partVAO, stars, starVAO: starVAOFor(stars), nStars: ns, pick, hero: [st[0], st[1], st[2]] };
  }

  function load(i: number): void {
    const def = SCENES[i];
    if (loaded.has(def.id) || loading.has(def.id) || typeof Image === 'undefined') return;
    loading.add(def.id);
    const img = (u: string): Promise<HTMLImageElement> => { const m = new Image(); m.src = u; return m.decode().then(() => m); };
    void trackAsset(Promise.all([img(def.a), img(def.b), img(def.depth), fetch(def.stars).then((r) => r.arrayBuffer())])
      .then(([a, b, dm, sb]) => build(def, a, b, dm, sb))
      .then((s) => {
        loaded.set(def.id, s); loading.delete(def.id); evict();
        // The first place has arrived: its cameras now know where its gas is (nothing was on screen before it).
        if (i === sceneIdx && !swapping && !started) { director = directorFor(def); pin(); }
      })
      .catch((e: unknown) => { console.warn('nebula: scene failed', e); loading.delete(def.id); }));
  }
  load(sceneIdx);

  /** Still: the camera rests on each place's one picked view. */
  let still = false;
  const directorFor = (def: SceneDef): Director => {
    const f = frameOf(def, loaded.get(def.id)?.pick);
    const d = new Director(shots(rng(), f), rng, V(f.cx, f.cy, f.cz), { blend: 5, heroBlend: 2.2, reactive: true, restCam: restOf(def, f) });
    d.still = still; d.settle(); return d;
  };
  let director = directorFor(SCENES[sceneIdx]);
  const pinShot = params?.get('camShot');
  const pin = (): void => { if (pinShot) { const i = director.shots.findIndex((s) => s.name === pinShot); if (i >= 0) director.pinned = i; } };
  pin();
  let cam: Cam = director.update({ dt: 0, energy: 0, kick: 0, drop: false, breakdown: false, calm: 0 });
  let vpLast: Float32Array | null = null;
  let sceneT = 0, dip = 1, swapping = false, flowT = 0, started = false;
  /** Places: Auto moves on to the next after a while; a pick (or Auto's choice) is where the next swap goes. */
  let sceneAuto = true, wantIdx = -1, picked = false;
  const scenesPicked = (): boolean => picked;
  /** Keep only the place on screen and the one coming (each holds tens of MB on the GPU). */
  function evict(): void {
    for (const [id, x] of loaded) {
      if (id === SCENES[sceneIdx].id || (wantIdx >= 0 && id === SCENES[wantIdx].id)) continue;
      gl.deleteTexture(x.gas); gl.deleteTexture(x.aux); gl.deleteBuffer(x.parts); gl.deleteBuffer(x.stars);
      gl.deleteVertexArray(x.partVAO); gl.deleteVertexArray(x.starVAO);
      loaded.delete(id);
    }
  }
  const thumbs = new Map<string, Promise<string | null>>();
  const scenes: SceneControl = {
    list: () => SCENES.map((x) => ({ id: x.id, label: x.label })),
    current: () => SCENES[wantIdx >= 0 && swapping ? wantIdx : sceneIdx].id,
    auto: () => sceneAuto,
    still: () => still,
    set(o) {
      if (o.auto !== undefined) sceneAuto = o.auto;
      if (o.still !== undefined) { still = director.still = o.still; if (o.instant) director.settle(); }
      if (o.id === undefined) return;
      const i = SCENES.findIndex((x) => x.id === o.id);
      if (i < 0) return;
      if (i === sceneIdx && !swapping) { wantIdx = -1; sceneT = 0; return; }
      wantIdx = i; picked = true; load(i); evict();
      if (o.instant) {
        // Straight there; before the first place has even arrived, simply start in this one instead.
        if (!loaded.has(SCENES[sceneIdx].id) && !swapping) { sceneIdx = i; wantIdx = -1; picked = false; director = directorFor(SCENES[i]); pin(); return; }
        dip = Math.min(dip, 0.02);
      }
    },
    // The place's own picture (its gas, the stars taken out), cropped to the tile.
    thumb(id, w, h) {
      const def = SCENES.find((x) => x.id === id);
      if (!def || typeof document === 'undefined') return Promise.resolve(null);
      const key = `${id}:${w}x${h}`;
      if (!thumbs.has(key)) {
        const m = new Image(); m.src = def.a;
        thumbs.set(key, m.decode().then(() => {
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          const c = cv.getContext('2d')!, k = Math.max(w / m.width, h / m.height);
          c.filter = 'brightness(1.25) saturate(1.1)';
          c.drawImage(m, (w - m.width * k) / 2, (h - m.height * k) / 2, m.width * k, m.height * k);
          return cv.toDataURL('image/jpeg', 0.86);
        }).catch(() => null));
      }
      return thumbs.get(key)!;
    },
  };
  const gain: [number, number, number] = [1, 1, 1];
  let bright = 1, kickP = 0;
  const impacts: { x: number; y: number; z: number; age: number; R: number; A: number }[] = [];
  let echo: { x: number; y: number; z: number; r: number } | null = null;
  const events: { p: Vec3; type: number; age: number; life: number; dir: Vec3; s: number; col: [number, number, number] }[] = [];

  /** Its own random stream (it must not shift the director's), and each pick its own sub-stream: how many draws a pick
   *  takes depends on the view, which differs a hair between frame rates, so one pick must never shift the next. */
  const prng = mulberry(deps.seed ^ 0xb0057);
  let pickN = 0;
  /** A bright bit of gas in view, not too near or far (a burst there reads on screen); null if none. */
  function pickInView(s: Loaded, minD: number, loose = false, rnd?: () => number): Vec3 | null {
    const m = vpLast;
    const rr = rnd ?? mulberry(((deps.seed ^ 0x5eed) + Math.imul(++pickN, 0x9e3779b1)) >>> 0);
    if (!m) return null;
    let best: Vec3 | null = null, bestScore = 0;
    const np = s.pick.length / 4;
    const ex = loose ? 0.95 : 0.75, ey = loose ? 0.92 : 0.7, far = (loose ? 5 : 2.6) * S;
    for (let k = 0; k < (loose ? 96 : 48); k++) {
      const i = Math.floor(rr() * np), j = rr(), x = s.pick[i * 4], y = s.pick[i * 4 + 1], z = s.pick[i * 4 + 2];
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w < minD || w > far) continue;
      const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
      if (Math.abs(nx) > ex || Math.abs(ny) > ey) continue;
      const sc = s.pick[i * 4 + 3] * (1.2 - 0.5 * Math.hypot(nx, ny)) * (0.5 + j);
      if (sc > bestScore) { bestScore = sc; best = [x, y, z]; }
    }
    // Nothing bright framed well (a wide or empty view): look again more loosely, so every hit lands somewhere.
    return best ?? (loose ? null : pickInView(s, minD * 0.5, true, rr));
  }
  function burst(p: Vec3, R: number, A: number): void {
    if (impacts.length >= IMPACTS) impacts.shift();
    impacts.push({ x: p[0], y: p[1], z: p[2], age: 0, R, A });
  }
  function viewProj(asp: number): Float32Array {
    const b = camBasis(cam);
    return multiply(mat4(), perspective(mat4(), cam.fov, asp, 0.03, 120), lookAt(mat4(), cam.eye, cam.target, b.up));
  }
  const camDist = (p: Vec3): number => Math.hypot(p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]);

  return {
    get shot() { return `${SCENES[sceneIdx].id} (${mode}): ${director.shotName}`; },
    scenes,
    setMode(m) { if (!pinMode) mode = m; },
    update(ctx, d) {
      const dt = ctx.dt;
      const cur = loaded.get(SCENES[sceneIdx].id);
      // Places: with Auto on, after a while (or on a breakdown past the halfway mark) fly into the next; a pick goes
      // there as soon as it's loaded. Off, the place stays (its cameras keep roaming it).
      sceneT += dt;
      if (!pinScene && sceneAuto && wantIdx < 0 && sceneT > SCENE_S * 0.6) { wantIdx = (sceneIdx + 1) % SCENES.length; load(wantIdx); }
      const due = wantIdx >= 0 && (!sceneAuto || sceneT > SCENE_S || (d.breakdownNow && sceneT > SCENE_S * 0.5) || scenesPicked());
      if (!swapping && due && loaded.has(SCENES[wantIdx].id)) swapping = true;
      if (swapping) {
        dip -= dt / DIP_S;
        if (dip <= 0) {
          dip = 0; swapping = false; sceneIdx = wantIdx; wantIdx = -1; sceneT = 0; picked = false;
          director = directorFor(SCENES[sceneIdx]); pin();
          impacts.length = 0; events.length = 0; echo = null; vpLast = null;
          evict();
        }
      } else dip = Math.min(1, dip + dt / DIP_S);
      cam = director.update({ dt, energy: d.level, kick: d.kicksNow ? d.kick : 0, drop: d.dropNow, breakdown: d.breakdownNow, calm: d.calm, build: d.build });
      // Flying out of a place: the camera rushes forward into the gas as the picture dips.
      if (swapping || dip < 1) {
        const k = (1 - dip) * (1 - dip) * (swapping ? 1 : 0.4);
        cam = { ...cam, eye: [0, 1, 2].map((i) => cam.eye[i] + (cam.target[i] - cam.eye[i]) * 0.55 * k) as Vec3, fov: cam.fov * (1 + 0.35 * k) };
      }
      vpLast = viewProj(ctx.width / Math.max(1, ctx.height));
      // The flow quickens with the mids and a build, slows in a breakdown.
      flowT += dt * Math.max(0.15, 0.55 + 0.9 * d.mids + 0.7 * d.build + 0.5 * d.drop - 0.35 * d.calm);
      const k = 1 - Math.exp(-dt / 0.12);
      const tg = [0.8 + 0.7 * d.bass + 0.6 * d.kick, 0.8 + 0.7 * d.mids + 0.5 * d.snare, 0.8 + 0.5 * d.level + 0.8 * d.hats];
      for (let i = 0; i < 3; i++) gain[i] += (tg[i] - gain[i]) * k;
      bright += ((1 + 0.35 * d.build + 0.3 * d.drop - 0.3 * d.calm) - bright) * (1 - Math.exp(-dt / 0.6));
      // Each kick also lifts the whole cloud a little (the bursts are local; this makes the beat read across the frame).
      if (d.kicksNow) kickP = Math.max(kickP, 0.5 + 0.5 * d.kick);
      kickP *= Math.exp(-dt / 0.18);
      if (cur) {
        // Every kick: a protostar flares in view and the gas round it bursts out.
        for (let n = 0; n < d.kicksNow; n++) {
          const p = pickInView(cur, 0.35 * S);
          if (!p) break;
          // The harder the hit, the bigger and stronger the blast.
          burst(p, camDist(p) * (0.025 + 0.07 * Math.pow(d.kick, 1.5) + 0.025 * d.bass), 0.35 + 0.9 * d.kick);
          if (events.length >= EVENTS) events.shift();
          events.push({ p, type: 0, age: 0, life: 1.6, dir: [0, 0, 0], s: 0.5 + 0.6 * d.kick, col: [1, 0.9, 0.8] });
        }
        // Snares: twin jets from a young star, a small burst at its foot.
        for (let n = 0; n < d.snaresNow; n++) {
          const a = prng() * Math.PI, p = pickInView(cur, 0.3 * S);
          if (!p) continue;
          const b = camBasis(cam), ca = Math.cos(a), sa = Math.sin(a);
          const dir: Vec3 = [b.right[0] * ca + b.up[0] * sa, b.right[1] * ca + b.up[1] * sa, b.right[2] * ca + b.up[2] * sa];
          burst(p, camDist(p) * (0.025 + 0.03 * d.snare), 0.3 + 0.4 * d.snare);
          if (events.length >= EVENTS) events.shift();
          events.push({ p, type: 1, age: 0, life: 1.4, dir, s: 0.6 + 0.5 * d.snare, col: [0.6, 0.85, 1] });
        }
        // A drop: bursts across the view, and a light echo sweeping out from the brightest star.
        if (d.dropNow) {
          for (let n = 0; n < 4; n++) { const p = pickInView(cur, 0.4 * S); if (p) burst(p, camDist(p) * 0.09, 1.3); }
          echo = { x: cur.hero[0], y: cur.hero[1], z: cur.hero[2], r: 0.05 };
        }
      }
      for (const im of impacts) im.age += dt;
      while (impacts.length && impacts[0].age > 4.5) impacts.shift();
      for (const e of events) e.age += dt;
      for (let i = events.length - 1; i >= 0; i--) if (events[i].age > events[i].life) events.splice(i, 1);
      if (echo) { echo.r += dt * 1.1 * S; if (echo.r > 4.5 * S) echo = null; }
    },
    render(ctx, d, time) {
      const p = ctx.palette;
      const s = loaded.get(SCENES[sceneIdx].id);
      ctx.bindScene();
      const bg = rgb(p.bg, 0.06);
      gl.clearColor(bg[0], bg[1], bg[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      ctx.post.bloom = 0.8; ctx.post.bloomThreshold = 0.75;
      if (!s) return;
      started = true;
      const def = s.def, q = NEB_Q[quality.level];
      const asp = ctx.width / ctx.height;
      const b = camBasis(cam);
      const vp = viewProj(asp);
      // Quiet passages dim the gas, never away: a place still reads on its own between the loud parts.
      const fade = (0.45 + 0.55 * d.fade) * dip;
      const palMix = 0.12;
      const imp = new Float32Array(IMPACTS * 4), impK = new Float32Array(IMPACTS * 4);
      impacts.forEach((x, i) => { imp.set([x.x, x.y, x.z, x.age], i * 4); impK.set([x.R, x.A, 0, 0], i * 4); });
      const exposure = bright * (def.exposure ?? 1) * fade * (1 + 0.16 * kickP);
      const pal = { u_gain: gain, u_palR: rgb(p.primary), u_palG: rgb(p.secondary), u_palB: rgb(p.highlight), u_palMix: palMix };
      const common = {
        ...pal, u_imp: imp, u_impK: impK, u_echo: echo ? [echo.x, echo.y, echo.z, echo.r] : [0, 0, 0, 0],
        u_eye: cam.eye, u_heatCol: rgb(p.highlight, 1.2), u_T: flowT,
      };
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      // The far glow.
      gl.useProgram(backP.prog);
      setUniforms(gl, backP, { ...pal, u_vp: vp, u_gas: s.gas, u_rect: [0, 0, def.aspect * S * 2.4, S * 2.4], u_z: -(def.dz * DEPTH + 3.5) * S, u_k: 0.16 * exposure });
      gl.bindVertexArray(backVAO);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // The deep field (additive, so order doesn't matter).
      const spk = new Float32Array(8), mnr = new Float32Array(4);
      def.spikes.forEach((a, i) => { spk[i * 2] = Math.cos(a * DEG); spk[i * 2 + 1] = Math.sin(a * DEG); });
      def.minor.forEach((a, i) => { mnr[i * 2] = Math.cos(a * DEG); mnr[i * 2 + 1] = Math.sin(a * DEG); });
      const sizeK = ctx.height / 1080;
      gl.useProgram(star.prog);
      const starU = {
        u_vp: vp, u_size: sizeK, u_time: time, u_twinkle: Math.min(1, d.hats * 1.5 + 0.1), u_kick: d.kick * 0.3, u_res: [ctx.width, ctx.height],
        u_spk: spk, u_minor: mnr, u_nspk: def.spikes.length, u_nminor: def.minor.length, u_tint: rgb(p.highlight), u_palMix: palMix * 0.5,
      };
      setUniforms(gl, star, { ...starU, u_idBase: 7000, u_bright: fade * (0.35 + 0.15 * bright) });
      gl.bindVertexArray(deep.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.deep);
      // The gas.
      if (mode === 'web') {
        if (!webT || webT.w !== ctx.width || webT.h !== ctx.height) { deleteTarget(gl, webT); webT = createTarget(gl, ctx.width, ctx.height, { internal: gl.RGBA16F }); }
        bindTarget(gl, webT);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(webP.prog);
        setUniforms(gl, webP, {
          ...common, u_vp: vp, u_time: time, u_speed: 0.0045 * S, u_px: ctx.height / (2 * Math.tan(cam.fov / 2)), u_maxPx: q.maxPx * sizeK,
          u_k: 0.7 * exposure * (PARTS_MAX / q.parts), u_hats: d.hats,
        });
        gl.bindVertexArray(s.partVAO);
        gl.drawArrays(gl.POINTS, 0, q.parts);
        ctx.bindScene();
        gl.useProgram(copyP.prog);
        setUniforms(gl, copyP, { u_tex: webT.tex[0], u_res: [ctx.width, ctx.height] });
        drawQuad(gl, quadVAO);
      } else {
        const fw = Math.max(1, Math.round(ctx.width / q.fogDiv)), fh = Math.max(1, Math.round(ctx.height / q.fogDiv));
        if (!fogT || fogT.w !== fw || fogT.h !== fh) { deleteTarget(gl, fogT); fogT = createTarget(gl, fw, fh, { internal: gl.RGBA16F }); }
        bindTarget(gl, fogT);
        gl.disable(gl.BLEND);
        gl.useProgram(fogP.prog);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_3D, noiseTex());
        gl.uniform1i(gl.getUniformLocation(fogP.prog, 'u_noise'), 2);
        setUniforms(gl, fogP, {
          ...common, u_gas: s.gas, u_aux: s.aux, u_fwd: b.fwd, u_right: b.right, u_up: b.up, u_res: [fw, fh], u_tanH: Math.tan(cam.fov / 2), u_asp: asp,
          u_aspect: def.aspect, u_dz: def.dz, u_steps: q.steps, u_k: 0.45 * exposure, u_zLo: -(def.dz * DEPTH + 1.0) * S, u_zHi: 0.9 * S, u_lod: 2.0,
        });
        drawQuad(gl, quadVAO);
        ctx.bindScene();
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(copyP.prog);
        setUniforms(gl, copyP, { u_tex: fogT.tex[0], u_res: [ctx.width, ctx.height] });
        drawQuad(gl, quadVAO);
      }
      // The image's stars through the gas.
      gl.useProgram(star.prog);
      setUniforms(gl, star, { ...starU, u_idBase: 0, u_bright: fade * (0.8 + 0.3 * bright) });
      gl.bindVertexArray(s.starVAO);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(s.nStars, q.stars));
      // Events as star sprites: a protostar flare is one star swelling, spikes and all; a jet is two knots shooting
      // out in opposite directions from a young star, fainter knots trailing.
      if (events.length) {
        const inst: number[] = [];
        const hc = rgb(p.highlight, 1);
        for (const e of events) {
          const t = e.age / e.life;
          if (e.type === 0) {
            const env = Math.min(1, e.age / 0.08) * Math.pow(1 - t, 2);
            inst.push(e.p[0], e.p[1], e.p[2], Math.min(1, e.s * env * 1.3), 0.5 * hc[0] + 0.5 * e.col[0], 0.5 * hc[1] + 0.5 * e.col[1], 0.5 * hc[2] + 0.5 * e.col[2]);
          } else {
            const env = Math.min(1, e.age / 0.1) * (1 - t), reach = camDist(e.p) * 0.12;
            for (const side of [1, -1]) for (let k = 0; k < 4; k++) {
              const r = e.age * (1 - k * 0.2) * reach * side;
              if (r === 0) continue;
              inst.push(e.p[0] + e.dir[0] * r, e.p[1] + e.dir[1] * r, e.p[2] + e.dir[2] * r, e.s * env * (k === 0 ? 0.45 : 0.22 / k), e.col[0], e.col[1], e.col[2]);
            }
            inst.push(e.p[0], e.p[1], e.p[2], e.s * env * 0.35, e.col[0], e.col[1], e.col[2]);
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, evBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.DYNAMIC_DRAW);
        setUniforms(gl, star, { u_twinkle: 0, u_kick: 0, u_palMix: 0, u_bright: fade * 1.2 });
        gl.bindVertexArray(evVAO);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, inst.length / 7);
      }
      gl.bindVertexArray(null);
      gl.depthMask(true); gl.disable(gl.BLEND);
    },
    setQuality(qq) { quality = qq; },
    dispose() {
      for (const s of loaded.values()) {
        gl.deleteTexture(s.gas); gl.deleteTexture(s.aux); gl.deleteBuffer(s.parts); gl.deleteBuffer(s.stars);
        gl.deleteVertexArray(s.partVAO); gl.deleteVertexArray(s.starVAO);
      }
      gl.deleteBuffer(deep.buf); gl.deleteVertexArray(deep.vao);
      gl.deleteBuffer(quad); gl.deleteBuffer(evBuf); gl.deleteVertexArray(evVAO); gl.deleteVertexArray(backVAO);
      if (noise) gl.deleteTexture(noise);
      deleteTarget(gl, fogT); deleteTarget(gl, webT);
      for (const pr of [webP, fogP, copyP, backP, star]) gl.deleteProgram(pr.prog);
    },
  };
}
