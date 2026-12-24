/**
 * Meadow (1.3; rebuilt after Review 1 and Batch 2, D115 / D119 / D120): a real photograph of a crowded flower meadow
 * where the flowers close into the grass and bloom back as waves run through the field, while the grass stays. Whole
 * patches and bands of the field go bare for a while and flower again, the way the reference reel does; every ring
 * that passes also closes the flowers it crosses for a moment and opens them behind it.
 *
 * How it works: each place is built offline (scripts/build-meadow.py) into the photo, a grass plate (the same photo
 * with its flowers gone), a map of which flower each pixel belongs to, and a table of each flower's centre and
 * radius. Per pixel the shader finds its flower, asks how open that flower is (at the flower's centre, so a flower
 * moves as one), and draws it shrunk about its base over the plate, sinking into the grass. Pixels with no flower
 * (flowers too far off to resolve) blend from the photo to the plate instead.
 *
 * How open a flower is: waves (up to 12) run out over the ground from a point, each one a front with a radius.
 * A wave may carry a flip: a new pattern of bloom and bare (organic patches, or bands round its source); where its
 * front has passed, the newest passed flip decides, and the flowers change as the front reaches them (each one a
 * little early or late). Every front also dips the flowers it crosses. The ground model: depth = 1 / (y - horizon),
 * so rings flatten into the distance; distances are eased (r / (1 + 0.35 r)) so a front crosses even the far field.
 *
 *   kicks       a wave from the centre (or, with Wave sources up, from anywhere in the field); about half carry a
 *               flip, alternating mostly-bare and mostly-flowering; the light lifts in the shade
 *   bass        the breathing: slow rings in the grass from the centre
 *   mids        the wind: gusts sweep across the field;  snares: a sideways gust;  hats: flower heads glint
 *   build       more flips, the wind rises, the light goes golden, the camera pushes in (if it moves)
 *   drop        a great wave from the centre: the whole field bursts into flower, full sun
 *   breakdown   a slow wave leaves the field mostly bare;  calm: still air, clouds drift over
 * Camera: from locked off (a tripod, like the reel) to a slow cinematic drift between two framings of the field,
 * with parallax (the Camera move setting). Places: four photos (credits in ASSETS.md); Auto moves between them.
 */
import { createRng } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import { trackAsset } from '../../engine/assets';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { drawQuad, makeProgram, setUniforms } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive } from './drive';
import butJ from '../../assets/meadow/buttercup.jpg?url';
import butG from '../../assets/meadow/buttercup-g.jpg?url';
import butF from '../../assets/meadow/buttercup-f.png?url';
import butT from '../../assets/meadow/buttercup-f.bin?url';
import butH from '../../assets/meadow/buttercup-h.png?url';
import hillJ from '../../assets/meadow/hillside.jpg?url';
import hillG from '../../assets/meadow/hillside-g.jpg?url';
import hillF from '../../assets/meadow/hillside-f.png?url';
import hillT from '../../assets/meadow/hillside-f.bin?url';
import hillH from '../../assets/meadow/hillside-h.png?url';
import wildJ from '../../assets/meadow/wildflower.jpg?url';
import wildG from '../../assets/meadow/wildflower-g.jpg?url';
import wildF from '../../assets/meadow/wildflower-f.png?url';
import wildT from '../../assets/meadow/wildflower-f.bin?url';
import wildH from '../../assets/meadow/wildflower-h.png?url';
import popJ from '../../assets/meadow/poppy.jpg?url';
import popG from '../../assets/meadow/poppy-g.jpg?url';
import popF from '../../assets/meadow/poppy-f.png?url';
import popT from '../../assets/meadow/poppy-f.bin?url';
import popH from '../../assets/meadow/poppy-h.png?url';

interface Shot { c: [number, number]; z: number }
interface Place {
  id: string; label: string;
  /** Photo, grass plate, flower ids, flower table, height + field. */
  src: { img: string; plate: string; fid: string; tab: string; hm: string };
  /** Image aspect (w / h). */
  aspect: number;
  /** The horizon's height in the image (0 top, 1 bottom; negative: above the frame, for a view looking down). */
  hz: number;
  /** Where the rings start (image uv, 0,0 top left). */
  ctr: [number, number];
  /** The wind's direction across the ground (x right, z away). */
  wind: [number, number];
  /** How much the waves move this photo, and how strongly the lean and the flattened ring shade it. */
  amp: number; shade: number;
  /** How big the bloom patches are (pattern frequency on the ground; higher is smaller), and how bare a flip can leave the field. */
  patch: number; bare: number;
  /** The two framings the camera drifts between (image centre, zoom: 1 fills the screen). The first is the locked-off shot. */
  shots: [Shot, Shot];
}
const PLACES: Place[] = [
  { id: 'buttercup', label: 'Buttercups', src: { img: butJ, plate: butG, fid: butF, tab: butT, hm: butH }, aspect: 4096 / 2731, hz: 0.3,
    ctr: [0.5, 0.66], wind: [0.8, 0.6], amp: 1, shade: 0.9, patch: 3.0, bare: 0.1, shots: [{ c: [0.5, 0.57], z: 1.0 }, { c: [0.43, 0.66], z: 1.32 }] },
  { id: 'hillside', label: 'Yellow hillside', src: { img: hillJ, plate: hillG, fid: hillF, tab: hillT, hm: hillH }, aspect: 4032 / 2688, hz: -0.5,
    ctr: [0.45, 0.62], wind: [0.6, 0.8], amp: 0.8, shade: 0.5, patch: 3.2, bare: 0.12, shots: [{ c: [0.5, 0.52], z: 1.0 }, { c: [0.6, 0.6], z: 1.3 }] },
  { id: 'wildflower', label: 'Wildflowers', src: { img: wildJ, plate: wildG, fid: wildF, tab: wildT, hm: wildH }, aspect: 4096 / 2731, hz: -0.6,
    ctr: [0.5, 0.6], wind: [0.9, 0.3], amp: 0.8, shade: 0.35, patch: 3.6, bare: 0.25, shots: [{ c: [0.5, 0.61], z: 1.1 }, { c: [0.4, 0.66], z: 1.35 }] },
  { id: 'poppy', label: 'Poppies', src: { img: popJ, plate: popG, fid: popF, tab: popT, hm: popH }, aspect: 4096 / 2731, hz: -0.65,
    ctr: [0.5, 0.56], wind: [-0.7, 0.7], amp: 0.9, shade: 0.6, patch: 3.4, bare: 0.25, shots: [{ c: [0.5, 0.5], z: 1.0 }, { c: [0.58, 0.56], z: 1.28 }] },
];
/** Waves in flight (each a ring on the ground; most also flip the field's pattern of bloom and bare). */
const NW = 12;
/** A wave's front is retired once it has crossed the whole field (eased distance). */
const R_DONE = 3.3;
/** How long Auto stays in a place, and the cross-fade between two. */
const STAY = 48, XFADE = 2.5;
/** Blur of the height map for the weighting, per quality (its mip level): sharper is more alive, softer never tears. */
const HLOD: Record<QualityParams['level'], number> = { low: 2.5, medium: 2.0, high: 1.6 };
/** Seeds and pollen in the air, per quality. */
const MOTES: Record<QualityParams['level'], number> = { low: 250, medium: 500, high: 900 };
const MOTES_MAX = 900;

/** The motes: points on screen (placed on the CPU, in the photo's ground-plane space), near ones out of focus. */
const MOTE_VERT = `#version 300 es
layout(location = 0) in vec4 a_m;   // screen x, y (0..1), size (px), alpha
out float v_a, v_sz;
void main() { gl_Position = vec4(a_m.xy * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = a_m.z; v_a = a_m.w; v_sz = a_m.z; }`;
const MOTE_FRAG = `#version 300 es
precision highp float;
in float v_a, v_sz;
uniform vec3 u_col;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  float k = smoothstep(4.0, 14.0, v_sz);
  float f = mix(exp(-r * r * 4.0), smoothstep(1.0, 0.55, r) * 0.9, k);
  o = vec4(u_col * v_a * f, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp usampler2D;
out vec4 o;
uniform sampler2D u_img, u_plate, u_fid, u_hm;
uniform usampler2D u_ftab;
uniform vec4 u_crop;            // image centre (x, y), half extent (x, y)
uniform vec2 u_res;
uniform float u_hz, u_aspectI, u_amp, u_hLod, u_alpha, u_patchK, u_dipK;
uniform vec2 u_ctr, u_windDir, u_windOff, u_cloudOff, u_par;
uniform vec4 u_wa[${NW}];         // centre (ground, in centre depths), front radius (eased), push strength
uniform vec4 u_wb[${NW}];         // flip seed, coverage (< 0: no flip), order (< 0: empty), kind (0 patches, 1 bands)
uniform vec4 u_base;            // the field before every wave in flight: seed, coverage, kind; centre in u_baseC
uniform vec2 u_baseC;
uniform float u_breathA, u_breathPh, u_windA, u_cloudA, u_lift, u_glint, u_hatN, u_ringK, u_sun, u_gold;
uniform vec3 u_shadowT, u_lightT;
uniform float u_palMix, u_shadeK;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return 0.55 * vn(p) + 0.3 * vn(p * 2.03 + 7.1) + 0.15 * vn(p * 4.1 + 3.7); }
float fbm2(vec2 p) { return 0.65 * vn(p) + 0.35 * vn(p * 2.17 + 3.3); }
// The ground under an image point: x across, z away (depth). Above the horizon: far away.
vec2 ground(vec2 iuv) { float z = 1.0 / max(iuv.y - u_hz, 0.025); return vec2((iuv.x - 0.5) * u_aspectI * z, z); }
vec2 toImage(vec2 g) { return vec2(0.5 + g.x / (g.y * u_aspectI), u_hz + 1.0 / g.y); }
float reff(float r) { return r / (1.0 + 0.35 * r); }
// A wave's push at x (eased distance from its front, in widths; positive: outside): a crest, a trough behind it.
float crest(float x) { return exp(-x * x) - 0.45 * exp(-(x + 1.6) * (x + 1.6)); }
float crestD(float x) { return -2.0 * x * exp(-x * x) + 0.9 * (x + 1.6) * exp(-(x + 1.6) * (x + 1.6)); }
// Bloom (1) or bare (0) under a flip: organic patches, or bands round the wave's source.
float onAt(vec2 gn, vec2 cen, float seed, float cov, float kind) {
  if (cov >= 0.999) return 1.0;
  if (cov <= 0.001) return 0.0;
  if (kind < 0.5) return step(fbm2(gn * u_patchK + seed * 17.31), mix(0.22, 0.78, cov));
  float r = reff(length(gn - cen));
  float n = fract(r * 2.6 + 0.35 * fbm2(gn * u_patchK * 0.6 + seed * 5.13) + seed);
  return step(abs(n * 2.0 - 1.0), cov);
}
// How open a flower at ground point gn is (gn in centre depths), jit: its own little lead or lag.
float openAt(vec2 gn, float jit) {
  float bestO = -1.0, secO = -1.0, bestB = 0.0, dip = 0.0;
  int bi = -1, si = -1;
  for (int i = 0; i < ${NW}; i++) {
    vec4 a = u_wa[i], b = u_wb[i];
    if (b.z < 0.0) continue;
    float bh = a.z - reff(length(gn - a.xy)) - jit;
    dip += a.w * smoothstep(-0.05, 0.0, bh) * (1.0 - smoothstep(0.03, 0.28, bh));
    if (b.y >= 0.0 && bh > 0.0) {
      if (b.z > bestO) { secO = bestO; si = bi; bestO = b.z; bi = i; bestB = bh; }
      else if (b.z > secO) { secO = b.z; si = i; }
    }
  }
  float st = onAt(gn, u_baseC, u_base.x, u_base.y, u_base.z);
  if (bi >= 0) {
    float sp = si >= 0 ? onAt(gn, u_wa[si].xy, u_wb[si].x, u_wb[si].y, u_wb[si].w) : st;
    float sn = onAt(gn, u_wa[bi].xy, u_wb[bi].x, u_wb[bi].y, u_wb[bi].w);
    st = mix(sp, sn, smoothstep(0.0, 0.1, bestB));
  }
  return st * (1.0 - clamp(dip * u_dipK, 0.0, 0.94));
}
uint idAt(ivec2 p, ivec2 sz) { vec2 v = texelFetch(u_fid, clamp(p, ivec2(0), sz - 1), 0).rg; return uint(v.r * 255.0 + 0.5) * 256u + uint(v.g * 255.0 + 0.5); }
// How much of texel-space point q (bilinear) belongs to flower id.
float cover(vec2 q, uint id, ivec2 sz) {
  vec2 qq = q - 0.5, f = fract(qq);
  ivec2 b = ivec2(floor(qq));
  float a00 = float(idAt(b, sz) == id), a10 = float(idAt(b + ivec2(1, 0), sz) == id);
  float a01 = float(idAt(b + ivec2(0, 1), sz) == id), a11 = float(idAt(b + ivec2(1, 1), sz) == id);
  return mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
}
vec3 toSrgb(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
void main() {
  vec2 v_uv = gl_FragCoord.xy / u_res;
  vec2 iuv = u_crop.xy + (v_uv - 0.5) * vec2(2.0, -2.0) * u_crop.zw;
  vec2 hm0 = textureLod(u_hm, iuv, u_hLod).rg;
  float field = hm0.g, hgt = hm0.r;
  vec2 gc = ground(u_ctr);
  // Parallax (a moving camera): near ground slides against far.
  iuv += u_par * max(iuv.y - u_hz, 0.0) * field;
  vec2 g = ground(iuv);
  vec2 gn = g / gc.y;
  // The push: the breathing round the centre, and every wave's crest; the slope of it all leans the grass.
  vec2 d0 = gn - vec2((u_ctr.x - 0.5) * u_aspectI, 1.0);
  float r0 = length(d0);
  vec2 D = vec2(0.0);
  float slope = 0.0;
  {
    float env = exp(-r0 * 0.55) * smoothstep(0.0, 0.18, r0);
    float sb = u_breathA * sin(r0 * 16.0 - u_breathPh) * env;
    vec2 dir = r0 > 1e-4 ? d0 / r0 : vec2(0.0);
    D += dir * sb;
    slope += u_breathA * 16.0 * cos(r0 * 16.0 - u_breathPh) * env;
  }
  for (int i = 0; i < ${NW}; i++) {
    vec4 a = u_wa[i];
    if (u_wb[i].z < 0.0 || a.w <= 0.001) continue;
    vec2 dv = gn - a.xy;
    float r = length(dv), re = reff(r);
    float x = (re - a.z) / 0.09;
    float k = a.w * exp(-re * 0.5) * smoothstep(0.0, 0.08, re);
    D += (r > 1e-4 ? dv / r : vec2(0.0)) * k * crest(x);
    slope += k * crestD(x) / 0.09;
  }
  vec2 wp = gn * 1.6 - u_windOff;
  float gust = fbm(wp) * fbm(wp * 2.2 + 5.0);
  vec2 Dg = (D + u_windDir * u_windA * (gust - 0.18)) * gc.y * 0.02 * u_amp;
  vec2 off = toImage(g + Dg) - toImage(g);
  float ol = length(off);
  off *= min(1.0, 0.018 / max(ol, 1e-5));
  float w = field * mix(0.45, 1.0, smoothstep(0.35, 0.85, hgt));
  vec2 suv = iuv - off * w;
  // The flowers: find this pixel's flower, how open it is, and draw it shrunk about its base over the grass.
  ivec2 tsz = textureSize(u_fid, 0);
  vec2 ts = vec2(tsz);
  vec2 tp = suv * ts;
  vec2 dx = dFdx(suv), dy = dFdy(suv);
  vec3 photo = textureGrad(u_img, suv, dx, dy).rgb;   // sRGB textures: linear when sampled
  vec3 plate = textureGrad(u_plate, suv, dx, dy).rgb;
  uint id = idAt(ivec2(floor(tp)), tsz);
  vec2 cen = tp;
  float R = 0.0, rnd = h21(floor(tp) * 0.37);
  if (id > 0u) {
    uint k = id - 1u;
    uvec4 t = texelFetch(u_ftab, ivec2(int(k % 256u), int(k / 256u)), 0);
    cen = vec2(t.xy) / 8.0; R = float(t.z) / 64.0; rnd = float(t.w) / 65535.0;
  }
  float s = openAt(ground(cen / ts) / gc.y, (rnd - 0.5) * 0.07) * field + (1.0 - field);
  vec3 c;
  if (id > 0u) {
    float sc = max(s, 0.03);
    vec2 q = cen + (tp - cen - vec2(0.0, (1.0 - s) * R * 0.55)) / sc;
    float al = s < 0.03 ? 0.0 : cover(q, id, tsz);
    vec3 fl = textureGrad(u_img, q / ts, dx / sc, dy / sc).rgb;
    c = mix(plate, fl, al);
    c = mix(c, photo, smoothstep(0.97, 1.0, s));
    // A flower coming into bloom catches the light for a moment.
    c *= 1.0 + 0.25 * al * smoothstep(0.5, 0.9, s) * (1.0 - smoothstep(0.9, 1.0, s));
  } else c = mix(plate, photo, s);
  float hs = texture(u_hm, suv).r;
  // The lean shades the grass; the flattened ring is darker and cooler.
  float brk = 0.45 + 1.1 * fbm(gn * 2.5 + 11.0);
  float lean = clamp(-slope * 0.12 * brk + dot(u_windDir, vec2(0.0, 1.0)) * u_windA * (gust - 0.18) * 0.5, -0.6, 0.6);
  float ring = exp(-pow((r0 - 0.2) / 0.1, 2.0)) * u_ringK;
  float shade = 1.0 + field * u_shadeK * (lean * 0.42 - 0.2 * ring);
  c *= shade;
  c = mix(c, c * vec3(0.8, 0.92, 1.1), field * u_shadeK * ring * 0.35);
  float cl = smoothstep(0.45, 0.8, fbm(gn * 0.35 + u_cloudOff));
  c *= 1.0 - field * u_cloudA * cl * 0.5;
  c *= u_sun;
  float petal = smoothstep(0.72, 0.95, hs) * s;
  float tw = h21(floor(suv * vec2(900.0, 700.0)) + u_hatN);
  c *= 1.0 + field * u_glint * petal * step(0.6, tw) * 1.2;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= 1.0 + u_lift * (1.0 - smoothstep(0.25, 0.9, lum));
  c *= mix(vec3(1.0), vec3(1.12, 1.0, 0.78), u_gold);
  float l2 = clamp(lum * 1.8, 0.0, 1.0);
  vec3 tone = mix(u_shadowT, u_lightT, l2);
  c = mix(c, c * tone, u_palMix);
  c = c / (1.0 + 0.25 * max(c - 0.8, 0.0));
  o = vec4(toSrgb(c), u_alpha);
}`;

interface Loaded { img: WebGLTexture; plate: WebGLTexture; fid: WebGLTexture; tab: WebGLTexture; hm: WebGLTexture }
interface Wave { x: number; z: number; R: number; A: number; seed: number; cov: number; order: number; kind: number; on: boolean }

export function createMeadowStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const prog = makeProgram(gl, fullscreenVert, FRAG);
  const moteP = makeProgram(gl, MOTE_VERT, MOTE_FRAG);
  const moteVAO = gl.createVertexArray()!, moteBuf = gl.createBuffer()!;
  const moteData = new Float32Array(MOTES_MAX * 4);
  gl.bindVertexArray(moteVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, moteBuf);
  gl.bufferData(gl.ARRAY_BUFFER, moteData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
  gl.bindVertexArray(null);
  const drive = new Drive();
  let quality = deps.quality;
  const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const startId = params?.get('meadowPlace');
  let placeIdx = Math.max(0, PLACES.findIndex((p) => p.id === startId));
  let wantIdx = -1, sceneAuto = true, sceneT = 0, xfade = 0, fromIdx = -1;
  const loaded = new Map<string, Loaded>();
  const loading = new Set<string>();
  const rng = createRng(deps.seed ^ 0x6100);

  const tex = (src: TexImageSource, kind: 'srgb' | 'data' | 'ids'): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, kind === 'srgb' ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    if (kind === 'ids') {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  /** The flower table: 256 flowers a row, four uint16 each (centre x, y, radius, random). */
  const tabTex = (buf: ArrayBuffer): WebGLTexture => {
    const src = new Uint16Array(buf);
    const n = src.length / 4, rows = Math.max(1, Math.ceil(n / 256));
    const data = new Uint16Array(256 * rows * 4);
    data.set(src);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16UI, 256, rows, 0, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  function load(i: number): void {
    const pl = PLACES[i];
    if (loaded.has(pl.id) || loading.has(pl.id) || typeof Image === 'undefined') return;
    loading.add(pl.id);
    const img = (u: string): Promise<HTMLImageElement> => { const m = new Image(); m.src = u; return m.decode().then(() => m); };
    void trackAsset(Promise.all([img(pl.src.img), img(pl.src.plate), img(pl.src.fid), fetch(pl.src.tab).then((r) => r.arrayBuffer()), img(pl.src.hm)])
      .then(([a, p, f, t, h]) => {
        loaded.set(pl.id, { img: tex(a, 'srgb'), plate: tex(p, 'srgb'), fid: tex(f, 'ids'), tab: tabTex(t), hm: tex(h, 'data') });
        loading.delete(pl.id); evict();
      })
      .catch((e: unknown) => { console.warn('meadow: place failed', e); loading.delete(pl.id); }));
  }
  const free = (x: Loaded): void => { for (const t of [x.img, x.plate, x.fid, x.tab, x.hm]) gl.deleteTexture(t); };
  /** Keep only the place on screen, the one leaving and the one coming (each is ~180 MB on the GPU). */
  function evict(): void {
    for (const [id, x] of loaded) {
      if (id === PLACES[placeIdx].id || (wantIdx >= 0 && id === PLACES[wantIdx].id) || (fromIdx >= 0 && xfade > 0 && id === PLACES[fromIdx].id)) continue;
      free(x); loaded.delete(id);
    }
  }
  load(placeIdx);

  // Music state (all integrated per frame so it lands the same at any frame rate).
  const waves: Wave[] = Array.from({ length: NW }, () => ({ x: 0, z: 1, R: 0, A: 0, seed: 0, cov: -1, order: -1, kind: 0, on: false }));
  let order = 0, lastCov = 1, holdT = 0;
  const base = { seed: 0, cov: 1, kind: 0, x: 0, z: 1, order: -1 };
  let time = 0, breathPh = 0, breathA = 0.3, windA = 0.3, cloudA = 0.3, lift = 0, glint = 0, hatN = 0, sun = 1, gold = 0;
  let windOff: [number, number] = [0, 0], cloudOff: [number, number] = [0, 0], gustX = 0, palMix = 0.2, camMove = 0.5, spread = 0.35;
  let push = 0, camT = 0;
  /** Still: the drift dies down to the place's first framing (1 as it was, 0 at rest), over this long (s). */
  let still = false, restK = 0, going = 1;
  const REST_S = 6;
  let started = false;
  const mRng = createRng(deps.seed ^ 0x3ead);
  const mX = new Float32Array(MOTES_MAX), mT = new Float32Array(MOTES_MAX), mH = new Float32Array(MOTES_MAX), mS = new Float32Array(MOTES_MAX);
  for (let i = 0; i < MOTES_MAX; i++) { mX[i] = mRng() * 1.1 - 0.05; mT[i] = Math.pow(mRng(), 0.7); mH[i] = 0.04 + 0.4 * mRng() * mRng(); mS[i] = mRng(); }
  let moteK = 0.5, windS = 0;

  const thumbs = new Map<string, Promise<string | null>>();
  const scenes: SceneControl = {
    list: () => PLACES.map((p) => ({ id: p.id, label: p.label })),
    current: () => PLACES[wantIdx >= 0 ? wantIdx : placeIdx].id,
    auto: () => sceneAuto,
    still: () => still,
    set(o) {
      if (o.auto !== undefined) sceneAuto = o.auto;
      if (o.still !== undefined) { still = o.still; if (o.instant) restK = still ? 1 : 0; }
      if (o.id === undefined) return;
      const i = PLACES.findIndex((p) => p.id === o.id);
      if (i < 0) return;
      if (i === placeIdx && wantIdx < 0) { sceneT = 0; return; }
      if (o.instant || !started) { placeIdx = i; wantIdx = -1; xfade = 0; sceneT = 0; load(i); evict(); return; }
      wantIdx = i; load(i);
    },
    thumb(id, w, h) {
      const pl = PLACES.find((p) => p.id === id);
      if (!pl || typeof document === 'undefined') return Promise.resolve(null);
      const key = `${id}:${w}x${h}`;
      if (!thumbs.has(key)) {
        const m = new Image(); m.src = pl.src.img;
        thumbs.set(key, m.decode().then(() => {
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          const c = cv.getContext('2d')!, k = Math.max(w / m.width, h / m.height);
          c.drawImage(m, (w - m.width * k) / 2, (h - m.height * k) / 2, m.width * k, m.height * k);
          return cv.toDataURL('image/jpeg', 0.86);
        }).catch(() => null));
      }
      return thumbs.get(key)!;
    },
  };

  const ivRange = (pl: Place): { ivN: number; ivF: number } => ({ ivN: 1 - pl.hz, ivF: Math.max((pl.ctr[1] - pl.hz) / 2.2, 0.03) });

  /** The camera in a place: locked on the first framing, or (Camera move up) a slow drift between the two with parallax. */
  function frame(pl: Place, aspectS: number, t: number): { c: [number, number]; e: [number, number] } {
    const [a, b] = pl.shots;
    const k = PLACES.indexOf(pl) * 1.7;
    const go = camMove * going, u = go * (0.5 - 0.5 * Math.cos(t * (2 * Math.PI / 44) + k));
    const z = (a.z + (b.z - a.z) * u) * (1 + 0.12 * push * go);
    let ex = 0.5, ey = 0.5;
    if (aspectS >= pl.aspect) ey = 0.5 * pl.aspect / aspectS; else ex = 0.5 * aspectS / pl.aspect;
    ex /= z; ey /= z;
    let cx = a.c[0] + (b.c[0] - a.c[0]) * u, cy = a.c[1] + (b.c[1] - a.c[1]) * u;
    const m = 0.012;
    cx = Math.min(1 - ex - m, Math.max(ex + m, cx)); cy = Math.min(1 - ey - m, Math.max(ey + m, cy));
    if (ex + m > 0.5) cx = 0.5;
    if (ey + m > 0.5) cy = 0.5;
    return { c: [cx, cy], e: [ex, ey] };
  }
  function crop(pl: Place, aspectS: number, t: number): { c: [number, number]; e: [number, number]; par: [number, number] } {
    const f = frame(pl, aspectS, t), f2 = frame(pl, aspectS, t + 0.5);
    // Parallax from the drift's speed (near ground moves with the camera more than far), capped.
    const vx = (f2.c[0] - f.c[0]) * 2, vy = (f2.c[1] - f.c[1]) * 2;
    const cap = (x: number): number => Math.max(-0.012, Math.min(0.012, x));
    return { c: f.c, e: f.e, par: [cap(vx * 2.2), cap(vy * 1.2)] };
  }

  const norm = (c: readonly number[]): [number, number, number] => { const m = Math.max(c[0], c[1], c[2], 1e-3); return [c[0] / m, c[1] / m, c[2] / m]; };
  const lin = (c: readonly number[]): [number, number, number] => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];

  /** A point of the image as ground in centre depths (the shader's gn). */
  const gnOf = (pl: Place, ix: number, iy: number): [number, number] => {
    const z = 1 / Math.max(iy - pl.hz, 0.025), zc = 1 / Math.max(pl.ctr[1] - pl.hz, 0.025);
    return [(ix - 0.5) * pl.aspect * z / zc, z / zc];
  };

  function drawPlace(i: number, alpha: number, ctx: StyleContext): boolean {
    const pl = PLACES[i], L = loaded.get(pl.id);
    if (!L) return false;
    const cr = crop(pl, ctx.width / ctx.height, camT);
    const p = ctx.palette;
    const wa = new Float32Array(NW * 4), wb = new Float32Array(NW * 4);
    waves.forEach((w, k) => {
      wa.set([w.x, w.z, w.R, w.A], k * 4);
      wb.set([w.seed, w.cov, w.on ? w.order : -1, w.kind], k * 4);
    });
    const wl = Math.hypot(pl.wind[0], pl.wind[1]);
    setUniforms(gl, prog, {
      u_img: L.img, u_plate: L.plate, u_fid: L.fid, u_ftab: L.tab, u_hm: L.hm,
      u_crop: [cr.c[0], cr.c[1], cr.e[0], cr.e[1]], u_res: [ctx.width, ctx.height], u_hz: pl.hz, u_aspectI: pl.aspect, u_amp: pl.amp,
      u_hLod: HLOD[quality.level], u_alpha: alpha, u_ctr: pl.ctr, u_windDir: [pl.wind[0] / wl, pl.wind[1] / wl],
      u_windOff: windOff, u_cloudOff: cloudOff, u_par: cr.par, u_wa: wa, u_wb: wb,
      u_base: [base.seed, base.cov, base.kind, 0], u_baseC: [base.x, base.z], u_patchK: pl.patch, u_dipK: 0.85,
      u_breathA: breathA, u_breathPh: breathPh,
      u_windA: windA, u_cloudA: cloudA, u_lift: lift, u_glint: glint, u_hatN: hatN % 97, u_ringK: 0.5 + 0.5 * drive.bass,
      u_sun: sun, u_gold: gold, u_shadowT: lin(norm(p.primary)).map((x) => 0.55 + 0.45 * x), u_lightT: lin(norm(p.highlight)).map((x) => 0.7 + 0.3 * x),
      u_palMix: palMix, u_shadeK: pl.shade,
    });
    drawQuad(gl, quadVAO);
    return true;
  }

  /** Waves' push at a ground point (centre depths): how much a passing front throws the motes up and out. */
  const throwAt = (gx: number, gz: number): number => {
    let s = 0;
    for (const w of waves) if (w.on && w.A > 0) {
      const r = Math.hypot(gx - w.x, gz - w.z), re = r / (1 + 0.35 * r);
      const x = (re - w.R) / 0.13; s += w.A * Math.exp(-x * x);
    }
    return s;
  };
  function drawMotes(ctx: StyleContext): void {
    const pl = PLACES[placeIdx];
    const cr = crop(pl, ctx.width / ctx.height, camT);
    const { ivN, ivF } = ivRange(pl), ivc = pl.ctr[1] - pl.hz;
    const zc = 1 / ivc, Xc = (pl.ctr[0] - 0.5) * pl.aspect * zc;
    const pxPerImg = ctx.height / (2 * cr.e[1]);
    const n = MOTES[quality.level];
    let k = 0;
    for (let i = 0; i < n; i++) {
      const vis = Math.min(1, Math.max(0, (moteK - mS[i]) * 6));
      if (vis <= 0) continue;
      const iv = ivF + (ivN - ivF) * mT[i], z = 1 / iv;
      const X = (mX[i] - 0.5) * pl.aspect * z;
      const dx = (X - Xc) / zc, dz = (z - zc) / zc, r = Math.hypot(dx, dz);
      const th = throwAt(X / zc, z / zc);
      const h = mH[i] + 0.025 * Math.sin(time * (0.5 + mS[i]) + mS[i] * 40) + 0.1 * th;
      const pu = 0.04 * th * zc / Math.max(r, 0.05);
      const gx = X + dx * pu, gz = z + dz * pu;
      const ix = 0.5 + gx / (gz * pl.aspect) - cr.par[0] * (1 - h) / gz, iy = pl.hz + (1 - h) / gz - cr.par[1] * (1 - h) / gz;
      const sx = 0.5 + (ix - cr.c[0]) / (2 * cr.e[0]), sy = 0.5 - (iy - cr.c[1]) / (2 * cr.e[1]);
      if (sx < -0.05 || sx > 1.05 || sy < -0.05 || sy > 1.05) continue;
      const rel = (1 / gz) / ivc;
      const coc = 30 * Math.max(0, rel - 1.5) + 3 * Math.max(0, 1 / rel - 2.5);
      const size = ((2 + 4 * mS[i]) * rel + coc) * pxPerImg / 450;
      const sz = Math.min(72, Math.max(1, size));
      const gl0 = 1 + 2 * glint0(i);
      const a = vis * (0.4 + 0.5 * mS[i]) * gl0 * Math.min(1, Math.max(0, (sz - 1.5) / 2)) / (1 + (coc / 5) ** 2);
      moteData.set([sx, sy, sz, a], k * 4); k++;
    }
    if (!k) return;
    gl.useProgram(moteP.prog);
    const p = ctx.palette, sc = norm(p.highlight);
    const bc = [1.0, 0.95, 0.84];
    setUniforms(gl, moteP, { u_col: bc.map((x, j) => (x + (sc[j] - x) * 0.5 * palMix) * sun * 0.9) });
    gl.bindVertexArray(moteVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, moteBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, moteData, 0, k * 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, k);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  const glint0 = (i: number): number => { const x = Math.sin((i + 1) * 12.9898 + hatN * 78.233) * 43758.5453; return (x - Math.floor(x)) > 0.8 ? glint : 0; };

  /** Retire a wave: once its front has crossed the field its flip is everywhere, so it becomes the base. */
  const retire = (w: Wave): void => {
    if (w.cov >= 0 && w.order > base.order) Object.assign(base, { seed: w.seed, cov: w.cov, kind: w.kind, x: w.x, z: w.z, order: w.order });
    w.on = false; w.A = 0; w.cov = -1;
  };
  /** Start a wave: from the rings' centre, or (Wave sources) from a random spot of the field in view. */
  function emit(A: number, flip: { cov: number; kind?: number } | null, fromCentre: boolean, ctx: StyleContext): void {
    let w = waves.find((x) => !x.on);
    if (!w) { w = waves.reduce((m, x) => (x.order < m.order ? x : m)); retire(w); }
    const pl = PLACES[placeIdx];
    let gx = (pl.ctr[0] - 0.5) * pl.aspect, gz = 1;
    if (!fromCentre && rng() < spread) {
      const cr = crop(pl, ctx.width / ctx.height, camT);
      const ix = cr.c[0] + (rng() * 1.6 - 0.8) * cr.e[0];
      const iy = cr.c[1] + (rng() * 1.3 - 0.4) * cr.e[1];
      [gx, gz] = gnOf(pl, ix, Math.max(iy, pl.hz + 0.05));
    }
    Object.assign(w, { x: gx, z: gz, R: 0, A, on: true, order: order++, seed: flip ? rng() * 50 : 0, cov: flip ? flip.cov : -1, kind: flip ? (flip.kind ?? (rng() < 0.35 ? 1 : 0)) : 0 });
    if (flip) lastCov = flip.cov;
  }

  return {
    id: 'meadow',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt; camT += dt;
      restK = Math.min(1, Math.max(0, restK + (still ? dt : -dt) / REST_S)); going = 1 - restK * restK * restK * (restK * (restK * 6 - 15) + 10);
      d.update(ctx);
      lift *= Math.exp(-dt / 0.2);
      glint *= Math.exp(-dt / 0.12);
      for (const w of waves) {
        if (!w.on) continue;
        w.R += dt * (0.5 + 0.3 * d.level + 0.25 * d.drop);
        w.A *= Math.exp(-dt / 1.6);
        if (w.R > R_DONE) retire(w);
      }
      if (d.kicksNow) {
        // About half the kicks flip the field (more in a build): sparser after flowering, and back. Biased to bloom: the
        // photo full of flowers is the picture, the bare patches the change.
        const pf = Math.min(0.9, 0.45 + 0.35 * d.build + 0.15 * d.level - 0.25 * d.calm);
        const lo = Math.max(PLACES[placeIdx].bare, 0.25);
        const cov = lastCov > 0.62 ? lo + (0.55 - lo) * rng() : 0.72 + 0.28 * rng();
        // For a while after a drop the kicks still send waves through the bloom, but don't empty it.
        emit(0.5 + 0.6 * d.kick, holdT <= 0 && rng() < pf ? { cov } : null, false, ctx);
        lift = Math.max(lift, 0.25 + 0.2 * d.kick);
      }
      holdT -= dt;
      if (d.dropNow) { emit(2.2, { cov: 1, kind: 0 }, true, ctx); holdT = 4; }
      if (d.breakdownNow) emit(0.6, { cov: PLACES[placeIdx].bare, kind: 0 }, true, ctx);
      if (d.hatsNow) { glint = Math.max(glint, 0.4 + 0.6 * d.hats); hatN += 1; }
      breathPh += dt * (1.1 + 0.9 * d.level - 0.4 * d.calm);
      const ease = (x: number, to: number, tau: number): number => x + (to - x) * (1 - Math.exp(-dt / tau));
      breathA = ease(breathA, 0.22 + 0.55 * d.bass + 0.35 * d.calm, 0.6);
      windA = ease(windA, 0.25 + 0.9 * d.mids + 0.6 * d.build + 0.3 * d.drop, 0.5);
      if (d.snaresNow) gustX = Math.max(gustX, 0.6 * d.snare);
      gustX *= Math.exp(-dt / 0.5);
      const ws = 0.35 + 0.5 * windA + 1.5 * gustX;
      windOff = [(windOff[0] + dt * ws) % 1000, (windOff[1] + dt * ws * 0.3) % 1000];
      cloudOff = [(cloudOff[0] + dt * 0.03) % 1000, (cloudOff[1] + dt * 0.01) % 1000];
      windS = 0.04 + 0.08 * windA + 0.25 * gustX;
      {
        const pl = PLACES[placeIdx], wl = Math.hypot(pl.wind[0], pl.wind[1]);
        const { ivN, ivF } = ivRange(pl), ivc = pl.ctr[1] - pl.hz;
        for (let i = 0; i < MOTES_MAX; i++) {
          const iv = ivF + (ivN - ivF) * mT[i], zc = 1 / ivc, sp = windS * (0.6 + 0.8 * mS[i]) * zc * dt;
          mX[i] += (pl.wind[0] / wl) * sp * iv / pl.aspect;
          mT[i] -= ((pl.wind[1] / wl) * sp * iv * iv) / (ivN - ivF);
          mX[i] = ((mX[i] + 0.05) % 1.1 + 1.1) % 1.1 - 0.05;
          mT[i] = ((mT[i] % 1) + 1) % 1;
        }
      }
      moteK = ease(moteK, 0.25 + 0.2 * d.level + 0.5 * d.drop + 0.1 * d.calm, 0.8);
      cloudA = ease(cloudA, 0.25 + 0.6 * d.calm - 0.25 * d.drop, 2.0);
      sun = ease(sun, (0.85 + 0.15 * d.level + 0.12 * d.drop) * (0.3 + 0.7 * d.fade), 0.6);
      gold = ease(gold, 0.15 + 0.55 * d.build + 0.2 * d.drop, 1.5);
      push = ease(push, d.build + 0.4 * d.drop - 0.3 * d.calm, 3.0);
      sceneT += dt;
      if (sceneAuto && wantIdx < 0 && sceneT > STAY && (d.dropNow || d.breakdownNow || sceneT > STAY * 1.4)) { wantIdx = (placeIdx + 1) % PLACES.length; load(wantIdx); }
      if (wantIdx >= 0 && loaded.has(PLACES[wantIdx].id) && xfade === 0) { fromIdx = placeIdx; placeIdx = wantIdx; wantIdx = -1; xfade = 1; sceneT = 0; }
      if (xfade > 0) { xfade = Math.max(0, xfade - dt / XFADE); if (xfade === 0) { fromIdx = -1; evict(); } }
      if (sceneAuto && sceneT > STAY * 0.6) load((placeIdx + 1) % PLACES.length);
    },
    render(ctx: StyleContext) {
      ctx.bindScene();
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog.prog);
      gl.disable(gl.BLEND);
      if (xfade > 0 && fromIdx >= 0 && loaded.has(PLACES[fromIdx].id)) {
        drawPlace(fromIdx, 1, ctx);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        const k = 1 - xfade;
        drawPlace(placeIdx, k * k * (3 - 2 * k), ctx);
        gl.disable(gl.BLEND);
      } else if (drawPlace(placeIdx, 1, ctx)) started = true;
      if (started) drawMotes(ctx);
      ctx.post.tonemap = 'none'; ctx.post.bloom = 0.18 + 0.15 * drive.drop; ctx.post.bloomThreshold = 0.92;
      ctx.post.vignette = 0.3; ctx.post.grain = 0.035; ctx.post.flash = 0;
    },
    setQuality(q) { quality = q; },
    setOption(key, v) {
      if (key === 'palMix') palMix = v;
      else if (key === 'camMove') camMove = v;
      else if (key === 'spread') spread = v;
    },
    scenes: () => scenes,
    dispose() {
      for (const x of loaded.values()) free(x);
      loaded.clear();
      gl.deleteProgram(prog.prog); gl.deleteProgram(moteP.prog);
      gl.deleteVertexArray(moteVAO); gl.deleteBuffer(moteBuf);
    },
  };
}
