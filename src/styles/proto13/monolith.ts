/**
 * Monolith (1.3; rebuilt after Batch 2, D120): an endless chase through a concrete megastructure where every opening
 * is another shaft exactly like the one you are in. The world is a lattice of square shafts running in all three
 * directions (a Menger sponge without an outside): every C metres the shaft you fly down crosses two more, and the
 * walls between are pierced by the same shafts at a third the size, and those by shafts a third smaller again. So
 * routes open on every side, all the time, at every scale; the camera never runs out of them.
 *
 *   the chase   the camera runs on rails down the shafts and swerves into a side shaft (up, down or sideways) at a
 *               junction; its speed locks to the beat so every junction flies past on one (two beats a junction,
 *               one in a build or a drop, four when it is calm). Kicks make it want to turn; drops always turn.
 *   light       palette-led: strips of light run along the shafts' edges in your palette's colours, a chase of light
 *               runs down them on each kick; daylight falls down the vertical shafts in pools and through the small
 *               openings; the haze glows at the far end of every shaft.
 *   material    real concrete (scanned, CC0): board-formed panels, ribbed walls and weathering, scaled with each
 *               opening so a smaller shaft is the same structure, only smaller.
 *   kicks       the strips flare and a pulse runs down them, the lens punches wider;  snares: a twitch of roll
 *   build       faster, wider, more turns;  drop: one junction a beat, a forced turn, a burst of light
 *   blur        camera motion blur from depth, a fixed shutter: the same at any frame rate
 * Scenes: four ways to ride (chase, skim, corkscrew, drift); Auto moves between them.
 */
import { createRng } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import { trackAsset } from '../../engine/assets';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive } from './drive';
import panelsA from '../../assets/monolith/panels-a.jpg?url';
import panelsN from '../../assets/monolith/panels-n.png?url';
import weatheredA from '../../assets/monolith/weathered-a.jpg?url';
import weatheredN from '../../assets/monolith/weathered-n.png?url';
import ribbedA from '../../assets/monolith/ribbed-a.jpg?url';
import ribbedN from '../../assets/monolith/ribbed-n.png?url';

type Vec3 = [number, number, number];
/** The lattice: shafts C / 3 wide every C metres (and a third of that, and a ninth, in the walls). */
const C = 30;
/** Half a shaft: the camera's rail is its centre line. */
const HW = C / 6;
/** Corners are cut with this radius (the junction room is 2 HW wide). */
const RT = HW * 0.92;
/** Hashes repeat every WRAP cells, and the camera is moved back by that much when it gets far out (no float drift). */
const WRAP = 27;
const FAR = 16 * C;
const DEG = Math.PI / 180;
const MQ: Record<QualityParams['level'], { lv: number; steps: number; sh: number; blur: number }> = {
  low: { lv: 3, steps: 72, sh: 0, blur: 6 },
  medium: { lv: 3, steps: 100, sh: 10, blur: 10 },
  high: { lv: 4, steps: 130, sh: 16, blur: 14 },
};

const MARCH_FRAG = `#version 300 es
precision highp float;
layout(location = 0) out vec4 o_col;
layout(location = 1) out vec4 o_t;
uniform vec2 u_res;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_cell;
uniform float u_tan, u_aspect;
uniform sampler2D u_pA, u_pN, u_wA, u_wN, u_rA, u_rN;
uniform vec3 u_sunDir, u_sunCol, u_stripA, u_stripB, u_fogCol, u_glowCol, u_amb;
uniform float u_fogK, u_strip, u_kick, u_pulse, u_time, u_lift;
// Always 0, but the compiler cannot know: loops starting at ZERO stay loops instead of being unrolled and inlined
// many times over (the D3D shader compiler behind ANGLE gives up on the unrolled march).
uniform int u_zero;
#define ZERO min(u_zero, 0)
const float C = ${C.toFixed(1)}, HW = ${HW.toFixed(3)}, FAR = ${FAR.toFixed(1)}, WRAP = ${WRAP.toFixed(1)};
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// The lattice: solid everywhere but the shafts; each level's shafts a third the size of the last. Returns distance
// (positive in the open) and which level's shaft the nearest wall belongs to.
vec2 mapL(vec3 p) {
  vec3 q = p * (2.0 / C);
  float d = -1e5, lv = 0.0, s = 1.0;
  for (int m = ZERO; m < LV; m++) {
    vec3 a = mod(q * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float c = (min(max(r.x, r.y), min(max(r.y, r.z), max(r.z, r.x))) - 1.0) / s;
    if (c > d) { d = c; lv = float(m); }
  }
  return vec2(d * C * 0.5, lv);
}
float map(vec3 p) { return mapL(p).x; }
vec3 nrm(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++) {
    vec3 k = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    n += k * map(p + k * e);
  }
  return normalize(n);
}
float shadow(vec3 ro, vec3 rd) {
  float res = 1.0, t = 0.4;
  for (int i = ZERO; i < SHN; i++) {
    float h = map(ro + rd * t);
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.5, 8.0);
    if (res < 0.02 || t > 2.5 * C) break;
  }
  return clamp(res, 0.0, 1.0);
}
float ao(vec3 p, vec3 n, float sc) {
  float o = 0.0, w = 1.0;
  for (int i = 1 + ZERO; i <= 4; i++) { float h = sc * float(i) * 0.35; o += w * (h - map(p + n * h)); w *= 0.6; }
  return clamp(1.0 - o / sc * 0.9, 0.0, 1.0);
}
// The cell a point is in (repeating every WRAP cells, in the camera's frame of reference).
vec3 cellOf(vec3 p) { return mod(floor(p / C + 0.5) + u_cell, WRAP); }
// Strip light along the four edges of the big shaft along axis k (if p is in or on it): distance to the nearest edge.
// Each shaft segment (cell) has its strips on or off, colour A or B; a pulse chases down them after each kick.
vec3 strips(vec3 p, out float edgeE) {
  vec3 pc = p - C * floor(p / C + 0.5);
  vec3 cell = cellOf(p);
  vec3 L = vec3(0.0);
  edgeE = 0.0;
  for (int k = ZERO; k < 3; k++) {
    vec2 uv = k == 0 ? pc.yz : (k == 1 ? pc.xz : pc.xy);
    float along = k == 0 ? p.x : (k == 1 ? p.y : p.z);
    if (max(abs(uv.x), abs(uv.y)) > HW + 0.6) continue;
    float e = length(vec2(abs(uv.x) - HW, abs(uv.y) - HW));   // to the nearest inside edge of the shaft
    float hs = h31(cell + float(k) * 7.31);
    float on = step(0.6, hs);
    vec3 col = hs > 0.72 ? u_stripB : u_stripA;
    // Pulses: bright packets running along the shaft, set off by the kicks.
    float run = fract(along / (C * 1.5) - u_time * 0.7 + hs * 3.0);
    float pulse = 0.35 + 0.65 * smoothstep(0.86, 1.0, run) * (1.0 + 1.0 * u_pulse);
    float I = on * u_strip * pulse * (1.0 + 0.6 * u_kick);
    // Light onto the wall round it (soft falloff), and how much we are on the strip itself.
    L += col * I * exp(-e / 1.6) * 0.6;
    edgeE = max(edgeE, on * smoothstep(0.16, 0.03, e) * I);
  }
  return L;
}
vec3 matAt(vec3 p, vec3 N, float lv, out vec3 nT, out float rough) {
  vec3 an = abs(N);
  int ax = an.x > an.y && an.x > an.z ? 0 : (an.y > an.z ? 1 : 2);
  vec2 uv = ax == 0 ? p.zy : (ax == 1 ? p.xz : p.xy);
  float tile = (C / 3.0) / pow(3.0, lv);
  uv /= tile;
  vec3 cell = cellOf(p * pow(3.0, lv));
  float hs = h31(cell + float(ax) * 3.1 + lv * 11.0);
  vec4 A, Nn;
  if (hs < 0.28) { A = texture(u_rA, uv); Nn = texture(u_rN, uv); }
  else { A = texture(u_pA, uv); Nn = texture(u_pN, uv); }
  // Weathering: stains and patches over everything, in drifts.
  float wv = smoothstep(0.45, 0.75, vn(uv * 0.35 + hs * 9.0) * 0.7 + vn(uv * 1.3) * 0.3);
  vec4 Aw = texture(u_wA, uv * 0.7), Nw = texture(u_wN, uv * 0.7);
  A = mix(A, Aw, wv * 0.7);
  Nn = mix(Nn, Nw, wv * 0.5);
  vec2 nn = Nn.xy * 2.0 - 1.0;
  vec3 T = ax == 0 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), B = ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  nT = normalize(N + (T * nn.x + B * nn.y) * 0.9);
  rough = Nn.z;
  // A little variety of pour between faces.
  return A.rgb * mix(0.75, 1.1, h31(cell + 5.0 + float(ax)));
}
void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0;
  vec3 rd = normalize(u_fwd + ndc.x * u_right * u_tan * u_aspect + ndc.y * u_up * u_tan);
  float t = 0.05, d = 0.0;
  bool hit = false;
  for (int i = 0; i < STEPS; i++) {
    d = map(u_eye + rd * t);
    if (d < 0.0015 * t + 0.002) { hit = true; break; }
    t += d * 0.92;
    if (t > FAR) break;
  }
  // The far haze: brightest straight down a shaft (light at the end of every tunnel).
  float axisK = pow(max(abs(rd.x), max(abs(rd.y), abs(rd.z))), 90.0);
  vec3 fog = u_fogCol * (1.0 + 0.6 * u_lift) + u_glowCol * axisK * (0.6 + 0.4 * u_kick);
  vec3 col = fog;
  if (hit) {
    vec3 p = u_eye + rd * t;
    vec2 ml = mapL(p);
    vec3 n = nrm(p, 0.0015 * t + 0.002);
    vec3 an = abs(n);
    vec3 N = an.x > an.y && an.x > an.z ? vec3(sign(n.x), 0.0, 0.0) : (an.y > an.z ? vec3(0.0, sign(n.y), 0.0) : vec3(0.0, 0.0, sign(n.z)));
    vec3 nT; float rough;
    vec3 alb = matAt(p, N, ml.y, nT, rough);
    nT = normalize(mix(nT, n, 0.35));
    float sc = (C / 3.0) / pow(3.0, ml.y);
    float occ = ao(p, n, sc * 0.35);
    // Daylight from above: down the vertical shafts and through the openings.
#if SHN > 0
    float sh = shadow(p + n * 0.05, u_sunDir);
#else
    float sh = clamp(0.5 + 0.5 * u_sunDir.y * n.y, 0.0, 1.0) * occ;
#endif
    float ndl = max(dot(nT, u_sunDir), 0.0);
    vec3 V = -rd, H = normalize(u_sunDir + V);
    float a2 = max(rough * rough, 0.03);
    a2 *= a2;
    float nh = max(dot(nT, H), 0.0), dn = nh * nh * (a2 - 1.0) + 1.0;
    float spec = a2 / (3.14159 * dn * dn) * 0.04 * ndl;
    vec3 lit = u_sunCol * sh * (alb * ndl + spec);
    // The strips: their light on the walls, and themselves.
    float edgeE;
    vec3 sl = strips(p, edgeE);
    lit += alb * sl * occ;
    // Bounce and ambient (open sky far above, the haze all round).
    // Skylight: every opening lets the haze in; floors see more of it than ceilings.
    lit += alb * occ * (u_amb * (0.65 + 0.35 * n.y) + u_sunCol * 0.05 * (0.5 + 0.5 * n.y));
    vec3 sCol = (h31(cellOf(p) + 2.0) > 0.72 ? u_stripB : u_stripA);
    lit += sCol * edgeE * 2.0;
    float fk = 1.0 - exp(-t * u_fogK);
    col = mix(lit * (1.0 + 0.5 * u_lift), fog, fk);
  }
  o_col = vec4(col, 1.0);
  o_t = vec4(hit ? t : FAR, 0.0, 0.0, 1.0);
}`;

/** Camera motion blur: each pixel's own motion (from its distance and the last camera) over a fixed shutter. */
const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_col, u_t;
uniform vec2 u_res;
uniform mat4 u_prevVP;
uniform vec3 u_eye, u_fwd, u_right, u_up, u_prevShift;
uniform float u_tan, u_aspect, u_velK, u_maxPx;
uniform int u_n;
out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float t = texelFetch(u_t, ivec2(gl_FragCoord.xy), 0).r;
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 rd = normalize(u_fwd + ndc.x * u_right * u_tan * u_aspect + ndc.y * u_up * u_tan);
  vec3 P = u_eye + rd * t;
  vec4 pc = u_prevVP * vec4(P + u_prevShift, 1.0);
  vec2 v = (ndc - pc.xy / max(pc.w, 1e-3)) * 0.5 * u_res * u_velK;
  float l = length(v);
  if (l > u_maxPx) v *= u_maxPx / l;
  if (u_n <= 1 || l < 0.5) { frag = vec4(texture(u_col, uv).rgb, 1.0); return; }
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= u_n) break;
    float s = (float(i) + j) / float(u_n) - 0.5;
    acc += texture(u_col, uv + v * s / u_res).rgb;
  }
  frag = vec4(acc / float(u_n), 1.0);
}`;

// ── Vectors ──
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const nz = (a: Vec3): Vec3 => mul(a, 1 / Math.max(len(a), 1e-9));
/** Rotate v about unit axis k by angle a (Rodrigues). */
const rot = (v: Vec3, k: Vec3, a: number): Vec3 => {
  const c = Math.cos(a), s = Math.sin(a);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
};
const AXES: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** The rails: straight runs down shaft centre lines, and quarter circles cutting the corners at junctions. */
type Piece = { kind: 'line'; a: Vec3; b: Vec3; L: number; s0: number } | { kind: 'arc'; o: Vec3; u: Vec3; v: Vec3; L: number; s0: number };
class Rails {
  pieces: Piece[] = [];
  /** Path length at each junction passed or planned (for the beat lock). */
  junctions: number[] = [];
  private end = 0;
  private lineStart: Vec3;
  /** The next junction where a decision is due, and the heading into it. */
  J: Vec3; D: Vec3;
  constructor(start: Vec3, dir: Vec3) { this.lineStart = start; this.J = add(start, mul(dir, C)); this.D = dir; }
  get planned(): number { return this.end + len(sub(this.J, this.lineStart)); }
  /** Path length built so far (pieces exist up to here). */
  get built(): number { return this.end; }
  /** Plan the corner at J: carry on, or turn into d2. */
  step(d2: Vec3): void {
    if (dot(d2, this.D) > 0.5) {
      this.push({ kind: 'line', a: this.lineStart, b: this.J, L: len(sub(this.J, this.lineStart)), s0: this.end });
      this.junctions.push(this.end);
      this.lineStart = this.J;
    } else {
      const e = sub(this.J, mul(this.D, RT));
      this.push({ kind: 'line', a: this.lineStart, b: e, L: len(sub(e, this.lineStart)), s0: this.end });
      const o = add(e, mul(d2, RT));
      const L = Math.PI * 0.5 * RT;
      this.push({ kind: 'arc', o, u: mul(d2, -RT), v: mul(this.D, RT), L, s0: this.end });
      this.junctions.push(this.end - L * 0.5);
      this.lineStart = add(this.J, mul(d2, RT));
      this.D = d2;
    }
    this.J = add(this.J, mul(this.D, C));
  }
  private push(p: Piece): void { p.s0 = this.end; this.end += p.L; this.pieces.push(p); }
  at(s: number): Vec3 {
    let p = this.pieces[this.pieces.length - 1];
    for (const q of this.pieces) if (s < q.s0 + q.L) { p = q; break; }
    const k = Math.max(0, Math.min(1, (s - p.s0) / p.L));
    if (p.kind === 'line') return add(p.a, mul(sub(p.b, p.a), k));
    const a = k * Math.PI * 0.5;
    return add(p.o, add(mul(p.u, Math.cos(a)), mul(p.v, Math.sin(a))));
  }
  /** Forget pieces behind s (keeping a little), and move everything by -shift. */
  trim(s: number): void { while (this.pieces.length > 2 && this.pieces[1].s0 + this.pieces[1].L < s - 40) this.pieces.shift(); while (this.junctions.length > 4 && this.junctions[1] < s - 60) this.junctions.shift(); }
  move(shift: Vec3): void {
    for (const p of this.pieces) { if (p.kind === 'line') { p.a = sub(p.a, shift); p.b = sub(p.b, shift); } else p.o = sub(p.o, shift); }
    this.lineStart = sub(this.lineStart, shift); this.J = sub(this.J, shift);
  }
}

/** Ways to ride: where in the shaft, how it rolls, the lens, how far ahead it looks, how fast. */
interface Ride { id: string; label: string; off: [number, number]; roll: number; spin: number; fov: number; look: number; up: number; pace: number }
const RIDES: Ride[] = [
  { id: 'chase', label: 'Chase', off: [0, 0], roll: 8, spin: 0, fov: 74, look: 9, up: 0, pace: 1 },
  { id: 'skim', label: 'Skim', off: [0.55, -0.62], roll: 0, spin: 0, fov: 86, look: 7, up: 0, pace: 1.1 },
  { id: 'corkscrew', label: 'Corkscrew', off: [0.25, 0], roll: 0, spin: 38, fov: 80, look: 9, up: 0, pace: 1 },
  { id: 'drift', label: 'Drift', off: [0, 0.2], roll: 4, spin: 0, fov: 66, look: 14, up: 0.32, pace: 0.6 },
];

interface View { eye: Vec3; fwd: Vec3; right: Vec3; up: Vec3; tan: number; aspect: number; vp: Float32Array }
interface Frame { w: number; h: number; mt: Target; blurOut: Target | null }

export function createMonolithStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  // One march program per quality (its loop bounds are constants: the D3D compiler behind ANGLE gives up on loops
  // bounded by uniforms inside the march).
  const marchPs = new Map<QualityParams['level'], ReturnType<typeof makeProgram>>();
  const marchOf = (lv: QualityParams['level']): ReturnType<typeof makeProgram> => {
    let pr = marchPs.get(lv);
    if (!pr) { const q = MQ[lv]; pr = makeProgram(gl, fullscreenVert, MARCH_FRAG, `#define LV ${q.lv}\n#define STEPS ${q.steps}\n#define SHN ${q.sh}`); marchPs.set(lv, pr); }
    return pr;
  };
  const blurP = makeProgram(gl, fullscreenVert, BLUR_FRAG);
  const drive = new Drive();
  // Two streams: the route (drawn at fixed path lengths) and the effects (drawn on events), so the route doesn't
  // depend on how the frames fall between the events: the same ride at any frame rate.
  const rng = createRng(deps.seed ^ 0x40a0), pathRng = createRng(deps.seed ^ 0x7a11);
  let quality = deps.quality;
  let palMix = 0.75;

  // Materials (a grey placeholder until they load).
  const grey = (v: number[]): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(v));
    return t;
  };
  const mats = { pA: grey([110, 108, 104, 255]), pN: grey([128, 128, 160, 255]), wA: grey([100, 98, 94, 255]), wN: grey([128, 128, 170, 255]), rA: grey([110, 108, 104, 255]), rN: grey([128, 128, 150, 255]) };
  const loadTex = (url: string, srgb: boolean): Promise<WebGLTexture> => {
    if (typeof Image === 'undefined') return Promise.reject(new Error('no images'));
    const m = new Image(); m.src = url;
    return m.decode().then(() => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      return t;
    });
  };
  const srcs: [keyof typeof mats, string, boolean][] = [['pA', panelsA, true], ['pN', panelsN, false], ['wA', weatheredA, true], ['wN', weatheredN, false], ['rA', ribbedA, true], ['rN', ribbedN, false]];
  void trackAsset(Promise.all(srcs.map(([k, u, s]) => loadTex(u, s).then((t) => { gl.deleteTexture(mats[k]); mats[k] = t; })))
    .catch((e: unknown) => console.warn('monolith: materials failed', e)));

  // The ride.
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const pin = params?.get('camShot');
  let rideI = Math.max(0, RIDES.findIndex((r) => r.id === pin)), rideAuto = !pin, rideT = 0, rideK = 1, rideFrom = rideI;
  let rails = new Rails([0, 0, 0], [0, 0, -1]);
  let s = 0, speed = 24, cellOff: Vec3 = [0, 0, 0];
  let fwd: Vec3 = [0, 0, -1], upV: Vec3 = [0, 1, 0], roll = 0, spinA = 0, rollKick = 0;
  let turnWant = 0, lockK = 0;
  let beatP = 0.5, lastPhase = 0, sinceWrap = 0;
  let time = 0, kickP = 0, pulse = 0, fovK = 0, lift = 0, prevVP: Float32Array | null = null, prevEye: Vec3 = [0, 0, 0], shiftAcc: Vec3 = [0, 0, 0];

  function plan(d: Drive): void {
    // Build well ahead of the look-ahead (the camera looks up to 14 m on), so the rails never run out under it.
    while (rails.built < s + C * 2.5) {
      const D = rails.D;
      // Turn here? Never straight back.
      // Only smooth things set the odds (build, calm): a kick landing a frame either side of a decision would
      // change the route between frame rates. Turns still come on the beat: the junctions do. A drop forces one.
      const p = Math.min(0.95, 0.4 + turnWant + 0.3 * d.build - 0.2 * d.calm);
      let d2 = D;
      if (pathRng() < p) {
        const opts = AXES.filter((a) => Math.abs(dot(a, D)) < 0.5);
        d2 = opts[Math.floor(pathRng() * opts.length)];
        turnWant = 0;
      }
      rails.step(d2);
    }
  }

  /** The camera at path length ss for a ride (and a blend toward another). */
  function camAt(ss: number, r: Ride): { eye: Vec3; target: Vec3 } {
    const p = rails.at(ss), ahead = rails.at(ss + r.look);
    const f = nz(sub(ahead, p));
    const right = nz(cross(f, upV));
    const up = cross(right, f);
    const eye = add(p, add(mul(right, r.off[0] * HW), mul(up, r.off[1] * HW)));
    const target = add(ahead, add(mul(right, r.off[0] * HW * 0.6), mul(up, (r.off[1] * 0.6 + r.up) * HW)));
    return { eye, target };
  }

  function viewOf(eye: Vec3, f: Vec3, up0: Vec3, rollA: number, fov: number, aspect: number): View {
    let right = nz(cross(f, up0));
    let up = cross(right, f);
    right = rot(right, f, rollA); up = rot(up, f, rollA);
    const tan = Math.tan(fov * DEG * 0.5);
    // View-projection for the blur's reprojection.
    const n = 0.1, fa = FAR;
    const view = new Float32Array([right[0], up[0], -f[0], 0, right[1], up[1], -f[1], 0, right[2], up[2], -f[2], 0, -dot(right, eye), -dot(up, eye), dot(f, eye), 1]);
    const pr = new Float32Array([1 / (tan * aspect), 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, -(fa + n) / (fa - n), -1, 0, 0, -2 * fa * n / (fa - n), 0]);
    const vp = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let x = 0; for (let k = 0; k < 4; k++) x += pr[k * 4 + j] * view[i * 4 + k]; vp[i * 4 + j] = x; }
    return { eye, fwd: f, right, up, tan, aspect, vp };
  }

  let frame: Frame | null = null;
  const makeFrame = (w: number, h: number): Frame => ({ w, h, mt: createTarget(gl, w, h, { internal: gl.RGBA16F, attachments: 2, filter: gl.NEAREST }), blurOut: null });
  const freeFrame = (f: Frame | null): void => { if (f) { deleteTarget(gl, f.mt); deleteTarget(gl, f.blurOut); } };
  const lin = (c: readonly number[]): Vec3 => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];
  const norm = (c: readonly number[]): Vec3 => { const m = Math.max(c[0], c[1], c[2], 1e-3); return [c[0] / m, c[1] / m, c[2] / m]; };
  const mixV = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

  function march(f: Frame, v: View, pal: StyleContext['palette'], m: { kick: number; pulse: number; lift: number; strip: number }): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.mt.fb);
    gl.viewport(0, 0, f.w, f.h);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const marchP = marchOf(quality.level);
    gl.useProgram(marchP.prog);
    // Palette-led light: the strips in the primary and highlight, the haze and the far glow in the secondary and
    // accent; Palette strength down gives cool white strips, cream daylight and grey haze.
    const sA = mixV([0.75, 0.88, 1.0], lin(norm(pal.primary)), palMix), sB = mixV([1.0, 0.78, 0.5], lin(norm(pal.highlight)), palMix);
    const fogC = mixV([0.5, 0.55, 0.6], lin(norm(pal.secondary)), palMix * 0.8);
    const glowC = mixV([1.0, 0.95, 0.88], lin(norm(pal.accent)), palMix * 0.7);
    const sunC = mixV([1.0, 0.92, 0.78], lin(norm(pal.highlight)), palMix * 0.45);
    setUniforms(gl, marchP, {
      u_res: [f.w, f.h], u_eye: v.eye, u_fwd: v.fwd, u_right: v.right, u_up: v.up, u_tan: v.tan, u_aspect: v.aspect, u_cell: cellOff,
      u_pA: mats.pA, u_pN: mats.pN, u_wA: mats.wA, u_wN: mats.wN, u_rA: mats.rA, u_rN: mats.rN,
      u_sunDir: nz([0.16, 1, 0.1]), u_sunCol: mul(sunC, 4.0), u_stripA: mul(sA, 1.8), u_stripB: mul(sB, 1.8),
      u_fogCol: mul(fogC, 0.55), u_glowCol: mul(glowC, 1.1), u_amb: mul(mixV([0.6, 0.62, 0.66], fogC, 0.5), 1.8),
      u_fogK: 0.0045, u_strip: m.strip, u_kick: m.kick, u_pulse: m.pulse, u_time: time, u_lift: m.lift,
    });
    drawQuad(gl, quadVAO);
  }

  // Thumbnails: one ride each, rendered small at a fixed spot of the rails.
  const thumbQ: { r: Ride; w: number; h: number; done: (u: string | null) => void }[] = [];
  let thumbF: Frame | null = null, lastPal: StyleContext['palette'] | null = null;
  function drawThumb(q: (typeof thumbQ)[number]): void {
    if (!lastPal || typeof document === 'undefined') { q.done(null); return; }
    if (!thumbF || thumbF.w !== q.w || thumbF.h !== q.h) { freeFrame(thumbF); thumbF = makeFrame(q.w, q.h); }
    const c = camAt(s + 2, q.r);
    march(thumbF, viewOf(c.eye, nz(sub(c.target, c.eye)), upV, q.r.roll * DEG, q.r.fov, q.w / q.h), lastPal, { kick: 0, pulse: 0, lift: 0, strip: 1 });
    gl.bindFramebuffer(gl.FRAMEBUFFER, thumbF.mt.fb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    const raw = new Float32Array(q.w * q.h * 4);
    gl.readPixels(0, 0, q.w, q.h, gl.RGBA, gl.FLOAT, raw);
    const cv = document.createElement('canvas');
    cv.width = q.w; cv.height = q.h;
    const img = new ImageData(q.w, q.h);
    for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
      const si = ((q.h - 1 - y) * q.w + x) * 4, di = (y * q.w + x) * 4;
      for (let k = 0; k < 3; k++) { const v = raw[si + k] * 1.4; img.data[di + k] = Math.min(255, 255 * Math.pow(v / (1 + v), 1 / 2.2)); }
      img.data[di + 3] = 255;
    }
    cv.getContext('2d')!.putImageData(img, 0, 0);
    q.done(cv.toDataURL('image/jpeg', 0.86));
  }

  const scenes: SceneControl = {
    list: () => RIDES.map((r) => ({ id: r.id, label: r.label })),
    current: () => RIDES[rideI].id,
    auto: () => rideAuto,
    set(o) {
      if (o.auto !== undefined) rideAuto = o.auto;
      if (o.id === undefined) return;
      const i = RIDES.findIndex((r) => r.id === o.id);
      if (i < 0 || i === rideI) return;
      rideFrom = rideI; rideI = i; rideK = o.instant ? 1 : 0; rideT = 0;
    },
    thumb(id, w, h) {
      const r = RIDES.find((x) => x.id === id);
      if (!r) return Promise.resolve(null);
      return new Promise((done) => thumbQ.push({ r, w, h, done }));
    },
  };

  plan(drive);

  return {
    id: 'monolith',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      // The beat's period, from its phase wrapping round (when the tracker is sure of it).
      sinceWrap += dt;
      if (ctx.beatPhase < lastPhase - 0.5) {
        if (ctx.beatConfidence > 0.3 && sinceWrap > 0.25 && sinceWrap < 1.2) beatP += (sinceWrap - beatP) * 0.25;
        sinceWrap = 0;
      }
      lastPhase = ctx.beatPhase;
      kickP *= Math.exp(-dt / 0.18);
      pulse *= Math.exp(-dt / 0.6);
      lift *= Math.exp(-dt / 0.35);
      rollKick *= Math.exp(-dt / 0.25);
      if (d.kicksNow) { kickP = Math.max(kickP, 0.5 + 0.5 * d.kick); pulse = 1; fovK = Math.max(fovK, 0.6 * d.kick); }
      if (d.snaresNow) rollKick += (rng() < 0.5 ? -1 : 1) * 4 * d.snare;
      if (d.dropNow) { turnWant = 2; lift = 1; fovK = 1; }
      fovK *= Math.exp(-dt / 0.3);
      // Speed: a junction every n beats, locked so the next junction comes on a beat.
      const r = RIDES[rideI];
      const n = d.calm > 0.5 ? 4 : (d.build > 0.6 || d.drop > 0.5 ? 1 : 2);
      // How sure of the beat, eased (a hard switch on the tracker's confidence jumps the speed).
      lockK += ((ctx.beatConfidence > 0.3 ? 1 : 0) - lockK) * (1 - Math.exp(-dt / 0.8));
      const free = 14 + 14 * d.level + 14 * d.build + 12 * d.drop - 6 * d.calm;
      // Locked: a segment (junction to junction) every n beats, steered by the phase error so junctions land on
      // beats (continuous in the error: no rounding to whole beats).
      const ji = rails.junctions.findIndex((j) => j > s);
      let locked = C / (n * beatP);
      if (ji >= 0) {
        const j1 = rails.junctions[ji], j0 = ji > 0 ? rails.junctions[ji - 1] : j1 - C;
        const seg = Math.max(j1 - j0, 1), u = (s - j0) / seg;
        let e = u * n - ctx.beatPhase;
        e -= Math.round(e);
        locked = (seg / (n * beatP)) * (1 - 0.5 * e);
      }
      const vT = (free + (locked - free) * lockK) * r.pace * (0.3 + 0.7 * d.fade);
      speed += (vT - speed) * (1 - Math.exp(-dt / 0.35));
      s += speed * dt;
      plan(d);
      rails.trim(s);
      // Rides: Auto changes every 16-24 s (on a drop or a breakdown when one comes).
      rideT += dt;
      rideK = Math.min(1, rideK + dt / 2.5);
      if (rideAuto && rideT > 16 && (d.dropNow || d.breakdownNow || rideT > 24)) { rideFrom = rideI; rideI = (rideI + 1) % RIDES.length; rideK = 0; rideT = 0; }
      spinA += dt * r.spin * DEG * (0.5 + 0.5 * d.level + d.build);
      // Far from the origin, move the world back by whole repeats (the hashes repeat too, so nothing changes).
      const p0 = rails.at(s);
      const big = WRAP * C;
      const shift: Vec3 = [0, 1, 2].map((k) => (Math.abs(p0[k]) > big ? Math.sign(p0[k]) * big : 0)) as Vec3;
      if (shift[0] || shift[1] || shift[2]) {
        rails.move(shift);
        cellOff = cellOff.map((x, k) => ((x + shift[k] / C) % WRAP + WRAP) % WRAP) as Vec3;
        shiftAcc = add(shiftAcc, shift);
      }
    },
    render(ctx: StyleContext) {
      const p = ctx.palette, d = drive;
      lastPal = p;
      if (thumbQ.length) drawThumb(thumbQ.shift()!);
      const w = ctx.width, h = ctx.height;
      if (!frame || frame.w !== w || frame.h !== h) { freeFrame(frame); frame = makeFrame(w, h); prevVP = null; }
      // The camera: this ride (blending in from the last), looking ahead down the rails; up carried along the path.
      const r = RIDES[rideI], r0 = RIDES[rideFrom], k = rideK * rideK * (3 - 2 * rideK);
      const ca = camAt(s, r), cb = camAt(s, r0);
      const eye = mixV(cb.eye, ca.eye, k), target = mixV(cb.target, ca.target, k);
      const f = nz(sub(target, eye));
      // Parallel-transport up: turn it by the rotation that took the last forward to this one.
      const ax = cross(fwd, f), sa = len(ax);
      // Roll: banking into the turn (the rails' bend just ahead, not the frame-to-frame change: the same at any frame
      // rate), the ride's spin, snares.
      const t0 = nz(sub(rails.at(s + 1), rails.at(s))), t1 = nz(sub(rails.at(s + 7), rails.at(s + 6)));
      const bank = Math.max(-0.5, Math.min(0.5, -dot(cross(t0, t1), upV) * 0.6));
      if (sa > 1e-6) upV = nz(rot(upV, mul(ax, 1 / sa), Math.asin(Math.min(1, sa))));
      upV = nz(sub(upV, mul(f, dot(upV, f))));
      fwd = f;
      roll += (bank - roll) * (1 - Math.exp(-ctx.dt / 0.16));
      const rollA = (r0.roll + (r.roll - r0.roll) * k) * DEG * Math.sin(time * 0.37) + spinA * (r.spin > 0 ? 1 : 0) + roll + rollKick * DEG;
      const fov = (r0.fov + (r.fov - r0.fov) * k) + 10 * d.build + 8 * fovK + 6 * d.drop;
      const v = viewOf(eye, f, upV, rollA, fov, w / h);
      march(frame, v, p, { kick: kickP, pulse, lift: lift + 0.3 * d.drop + 0.15 * kickP, strip: (0.5 + 0.5 * d.fade) * (0.9 + 0.3 * d.level) });
      // A jump (a resize, a wrap) leaves no blur.
      if (len(sub(v.eye, prevEye)) > C) prevVP = null;
      ctx.bindScene();
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(blurP.prog);
      const shutter = 0.3 / 60;
      setUniforms(gl, blurP, {
        u_col: frame.mt.tex[0], u_t: frame.mt.tex[1], u_res: [w, h], u_prevVP: prevVP ?? v.vp, u_prevShift: shiftAcc,
        u_eye: v.eye, u_fwd: v.fwd, u_right: v.right, u_up: v.up, u_tan: v.tan, u_aspect: v.aspect,
        u_velK: ctx.dt > 1e-4 ? Math.min(3, shutter / ctx.dt) : 0, u_maxPx: 0.035 * w, u_n: MQ[quality.level].blur,
      });
      drawQuad(gl, quadVAO);
      prevVP = v.vp; prevEye = v.eye; shiftAcc = [0, 0, 0];
      ctx.post.bloom = 0.6 + 0.3 * d.drop; ctx.post.bloomThreshold = 1.1; ctx.post.vignette = 0.38; ctx.post.grain = 0.045;
    },
    setQuality(q) { quality = q; },
    setOption(key, v) { if (key === 'palMix') palMix = v; },
    scenes: () => scenes,
    dispose() {
      for (const q of thumbQ) q.done(null);
      freeFrame(frame); freeFrame(thumbF);
      for (const t of Object.values(mats)) gl.deleteTexture(t);
      for (const pr of marchPs.values()) gl.deleteProgram(pr.prog);
      gl.deleteProgram(blurP.prog);
    },
  };
}
