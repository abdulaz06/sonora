/**
 * Meadow (1.3, rebuilt after Review 1, D115 / D119): a real photograph of a meadow that breathes. Rings of travelling
 * waves run out through the grass from a point in the field, the way wind and a shock would push it: every blade
 * leans out and springs back as a ring passes, so the field moves like water. The camera stays nearly still (the
 * illusion needs it): a slow drift with a little parallax, a push in through a build.
 *
 * How the photo moves: the field is taken as a ground plane seen from the camera (depth = 1 / (y - horizon)), so a ring
 * on the ground is an ellipse on screen, flattening into the distance, and near grass moves more than far. Each pixel
 * is pushed by the ground displacement under it, projected to the screen, weighted by its height map (flower heads
 * and blade tips move most, the gaps under them less; a blurred level of it, so neighbours never tear apart). The
 * lean shades the grass: blades bent toward the camera show their darker sides. Sky and trees stay put.
 *
 *   kicks       a ring of grass bursts out from the centre; the light lifts in the shade (a gust of sun)
 *   bass        the breathing: slow rings from the centre, deeper with the bass; the flattened ring darkens
 *   mids        the wind: gusts sweep across the field (a travelling sheen)
 *   hats        flower heads glint
 *   snares      a sideways gust
 *   build       the wind rises, the light goes golden, the camera pushes in;  drop: a great ring and full sun
 *   calm        still air and slow, deep breathing; clouds drift over
 * Places: five photos (credits in ASSETS.md); Auto moves between them, or pick one.
 */
import { createRng } from '../../engine/math';
import type { QualityParams } from '../../engine/quality';
import { trackAsset } from '../../engine/assets';
import type { SceneControl, StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { drawQuad, makeProgram, setUniforms } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import { Drive } from './drive';
import dandelionJ from '../../assets/meadow/dandelion.jpg?url';
import dandelionH from '../../assets/meadow/dandelion-h.png?url';
import sunsetJ from '../../assets/meadow/sunset.jpg?url';
import sunsetH from '../../assets/meadow/sunset-h.png?url';
import poppyJ from '../../assets/meadow/poppy.jpg?url';
import poppyH from '../../assets/meadow/poppy-h.png?url';
import wildJ from '../../assets/meadow/wildflower.jpg?url';
import wildH from '../../assets/meadow/wildflower-h.png?url';
import hillJ from '../../assets/meadow/hillside.jpg?url';
import hillH from '../../assets/meadow/hillside-h.png?url';

interface Place {
  id: string; label: string; img: string; hm: string;
  /** Image aspect (w / h). */
  aspect: number;
  /** The horizon's height in the image (0 top, 1 bottom; negative: above the frame, for a view looking down). */
  hz: number;
  /** Where the rings start (image uv, 0,0 top left). */
  ctr: [number, number];
  /** The wind's direction across the ground (x right, z away). */
  wind: [number, number];
  /** How much the waves move this photo (its scale differs). */
  amp: number;
  /** How strongly the lean and the flattened ring shade it (less for a view looking down, where the ring fills the frame). */
  shade: number;
}
const PLACES: Place[] = [
  { id: 'dandelion', label: 'Dandelions', img: dandelionJ, hm: dandelionH, aspect: 4 / 3, hz: 0.29, ctr: [0.47, 0.63], wind: [0.8, 0.6], amp: 1, shade: 1 },
  { id: 'poppy', label: 'Poppies', img: poppyJ, hm: poppyH, aspect: 4 / 3, hz: 0.06, ctr: [0.5, 0.6], wind: [-0.7, 0.7], amp: 0.9, shade: 0.8 },
  { id: 'sunset', label: 'Evening meadow', img: sunsetJ, hm: sunsetH, aspect: 4608 / 3016, hz: -0.05, ctr: [0.55, 0.6], wind: [-0.9, 0.4], amp: 0.9, shade: 0.75 },
  { id: 'wildflower', label: 'Wildflowers', img: wildJ, hm: wildH, aspect: 4260 / 2940, hz: -0.9, ctr: [0.5, 0.55], wind: [0.9, 0.3], amp: 0.8, shade: 0.35 },
  { id: 'hillside', label: 'Yellow hillside', img: hillJ, hm: hillH, aspect: 4032 / 2688, hz: -0.5, ctr: [0.42, 0.66], wind: [0.6, 0.8], amp: 0.8, shade: 0.5 },
];
const PULSES = 8;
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
  // In focus: a soft dot; out of focus: a disc with a brighter rim (a lens's bokeh).
  float k = smoothstep(4.0, 14.0, v_sz);
  float f = mix(exp(-r * r * 4.0), smoothstep(1.0, 0.55, r) * 0.9, k);
  o = vec4(u_col * v_a * f, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D u_img, u_hm;
uniform vec4 u_crop;            // image centre (x, y), half extent (x, y)
uniform vec2 u_res;
uniform float u_hz, u_aspectI, u_amp, u_hLod, u_time, u_alpha;
uniform vec2 u_ctr, u_windDir, u_windOff, u_cloudOff, u_par;
uniform vec2 u_pulse[${PULSES}];  // radius (in centre depths), strength
uniform float u_breathA, u_breathPh, u_windA, u_cloudA, u_lift, u_glint, u_hatN, u_ringK, u_sun, u_gold;
uniform vec3 u_shadowT, u_lightT;
uniform float u_palMix, u_shadeK;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return 0.55 * vn(p) + 0.3 * vn(p * 2.03 + 7.1) + 0.15 * vn(p * 4.1 + 3.7); }
// The ground under an image point: x across, z away (depth). Above the horizon: far away.
vec2 ground(vec2 iuv) { float z = 1.0 / max(iuv.y - u_hz, 0.025); return vec2((iuv.x - 0.5) * u_aspectI * z, z); }
vec2 toImage(vec2 g) { return vec2(0.5 + g.x / (g.y * u_aspectI), u_hz + 1.0 / g.y); }
// The radial push at distance r from the centre (in centre depths): the slow breathing and the bursts.
float push(float r) {
  float env = exp(-r * 0.55) * smoothstep(0.0, 0.18, r);
  float s = u_breathA * sin(r * 16.0 - u_breathPh) * env;
  for (int i = 0; i < ${PULSES}; i++) {
    vec2 p = u_pulse[i];
    if (p.y <= 0.0) continue;
    float x = (r - p.x) / 0.11;
    s += p.y * (exp(-x * x) - 0.45 * exp(-(x + 1.6) * (x + 1.6))) * exp(-r * 0.35) * smoothstep(0.0, 0.1, r);
  }
  return s;
}
vec3 toSrgb(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
void main() {
  // Screen to image (y down), with a touch of parallax: near ground slides against far.
  vec2 v_uv = gl_FragCoord.xy / u_res;
  vec2 iuv = u_crop.xy + (v_uv - 0.5) * vec2(2.0, -2.0) * u_crop.zw;
  vec2 hm0 = textureLod(u_hm, iuv, u_hLod).rg;
  float field = hm0.g, hgt = hm0.r;
  vec2 g = ground(iuv);
  float inv = max(iuv.y - u_hz, 0.0);
  iuv += u_par * inv * field;
  vec2 gc = ground(u_ctr);
  vec2 d = (g - gc) / gc.y;
  float r = length(d);
  vec2 dir = r > 1e-4 ? d / r : vec2(0.0);
  float s = push(r);
  float slope = (push(r + 0.025) - push(r - 0.025)) / 0.05;
  // Wind: gusts travelling across the ground.
  vec2 wp = g / gc.y * 1.6 - u_windOff;
  float gust = fbm(wp) * fbm(wp * 2.2 + 5.0);
  vec2 D = (dir * s + u_windDir * u_windA * (gust - 0.18)) * gc.y * 0.02 * u_amp;
  vec2 off = toImage(g + D) - toImage(g);
  float ol = length(off);
  off *= min(1.0, 0.018 / max(ol, 1e-5));
  float w = field * mix(0.45, 1.0, smoothstep(0.35, 0.85, hgt));
  vec2 suv = iuv - off * w;
  vec3 c = texture(u_img, suv).rgb;   // an sRGB texture: linear when sampled
  float hs = texture(u_hm, suv).r;
  // The lean shades the grass; the flattened ring is darker and cooler.
  float brk = 0.45 + 1.1 * fbm(g / gc.y * 2.5 + 11.0);
  float lean = clamp(-slope * 0.12 * brk + dot(u_windDir, vec2(0.0, 1.0)) * u_windA * (gust - 0.18) * 0.5, -0.6, 0.6);
  float ring = exp(-pow((r - 0.2) / 0.1, 2.0)) * u_ringK;
  float shade = 1.0 + field * u_shadeK * (lean * 0.42 - 0.2 * ring);
  c *= shade;
  c = mix(c, c * vec3(0.8, 0.92, 1.1), field * u_shadeK * ring * 0.35);
  // Clouds drift over the ground; in full sun the field glows.
  float cl = smoothstep(0.45, 0.8, fbm(g / gc.y * 0.35 + u_cloudOff));
  c *= 1.0 - field * u_cloudA * cl * 0.5;
  c *= u_sun;
  // Glints on the flower heads (with the hats), the lift (kicks) in the shade and the mid tones.
  float petal = smoothstep(0.72, 0.95, hs);
  float tw = h21(floor(suv * vec2(900.0, 700.0)) + u_hatN);
  c *= 1.0 + field * u_glint * petal * step(0.6, tw) * 1.2;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= 1.0 + u_lift * (1.0 - smoothstep(0.25, 0.9, lum));
  // Golden light (a build), and the palette: shadows and lights toned toward it.
  c *= mix(vec3(1.0), vec3(1.12, 1.0, 0.78), u_gold);
  float l2 = clamp(lum * 1.8, 0.0, 1.0);
  vec3 tone = mix(u_shadowT, u_lightT, l2);
  c = mix(c, c * tone, u_palMix);
  // Soft shoulder (display referred; no tonemap after this).
  c = c / (1.0 + 0.25 * max(c - 0.8, 0.0));
  o = vec4(toSrgb(c), u_alpha);
}`;

interface Loaded { img: WebGLTexture; hm: WebGLTexture; w: number; h: number }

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

  const tex = (src: TexImageSource, srgb: boolean): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  function load(i: number): void {
    const pl = PLACES[i];
    if (loaded.has(pl.id) || loading.has(pl.id) || typeof Image === 'undefined') return;
    loading.add(pl.id);
    const img = (u: string): Promise<HTMLImageElement> => { const m = new Image(); m.src = u; return m.decode().then(() => m); };
    void trackAsset(Promise.all([img(pl.img), img(pl.hm)])
      .then(([a, b]) => { loaded.set(pl.id, { img: tex(a, true), hm: tex(b, false), w: a.width, h: a.height }); loading.delete(pl.id); evict(); })
      .catch((e: unknown) => { console.warn('meadow: place failed', e); loading.delete(pl.id); }));
  }
  /** Keep only the place on screen, the one leaving and the one coming (each is ~60 MB on the GPU). */
  function evict(): void {
    for (const [id, x] of loaded) {
      if (id === PLACES[placeIdx].id || (wantIdx >= 0 && id === PLACES[wantIdx].id) || (fromIdx >= 0 && xfade > 0 && id === PLACES[fromIdx].id)) continue;
      gl.deleteTexture(x.img); gl.deleteTexture(x.hm); loaded.delete(id);
    }
  }
  load(placeIdx);

  // Music state (all integrated per frame so it lands the same at any frame rate).
  const pulses: { R: number; A: number }[] = Array.from({ length: PULSES }, () => ({ R: 0, A: 0 }));
  let time = 0, breathPh = 0, breathA = 0.3, windA = 0.3, cloudA = 0.3, lift = 0, glint = 0, hatN = 0, sun = 1, gold = 0;
  let windOff: [number, number] = [0, 0], cloudOff: [number, number] = [0, 0], gustX = 0, zoom = 1.12, palMix = 0.2;
  let started = false;
  // The motes: across the photo (x), how far away (t: 0 far .. 1 near, in 1/depth), height above the grass, a seed.
  const mRng = createRng(deps.seed ^ 0x3ead);
  const mX = new Float32Array(MOTES_MAX), mT = new Float32Array(MOTES_MAX), mH = new Float32Array(MOTES_MAX), mS = new Float32Array(MOTES_MAX);
  for (let i = 0; i < MOTES_MAX; i++) { mX[i] = mRng() * 1.1 - 0.05; mT[i] = Math.pow(mRng(), 0.7); mH[i] = 0.04 + 0.4 * mRng() * mRng(); mS[i] = mRng(); }
  let moteK = 0.5, windS = 0;

  const thumbs = new Map<string, Promise<string | null>>();
  const scenes: SceneControl = {
    list: () => PLACES.map((p) => ({ id: p.id, label: p.label })),
    current: () => PLACES[wantIdx >= 0 ? wantIdx : placeIdx].id,
    auto: () => sceneAuto,
    set(o) {
      if (o.auto !== undefined) sceneAuto = o.auto;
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
        const m = new Image(); m.src = pl.img;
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

  /** The motes' depth range in 1/depth: from the bottom of the photo out to four times the rings' centre. */
  const ivRange = (pl: Place): { ivN: number; ivF: number } => ({ ivN: 1 - pl.hz, ivF: Math.max((pl.ctr[1] - pl.hz) / 2.2, 0.03) });

  /** The camera in a place: a slow drift (and a push in with the build), clamped inside the photo. */
  function crop(pl: Place, aspectS: number, t: number): { c: [number, number]; e: [number, number]; par: [number, number] } {
    const z = zoom;
    let ex = 0.5, ey = 0.5;
    if (aspectS >= pl.aspect) ey = 0.5 * pl.aspect / aspectS; else ex = 0.5 * aspectS / pl.aspect;
    ex /= z; ey /= z;
    // Drift: two slow loops (one per place, so each place moves its own way).
    const k = PLACES.indexOf(pl) * 1.7;
    let cx = 0.5 + 0.35 * (0.5 - ex) * Math.sin(t * 0.031 + k) + 0.15 * (pl.ctr[0] - 0.5);
    let cy = 0.5 + 0.35 * (0.5 - ey) * Math.sin(t * 0.023 + 2 * k) + 0.25 * (pl.ctr[1] - 0.5);
    // Inside the photo, with room for the warp at the edges.
    const m = 0.012;
    cx = Math.min(1 - ex - m, Math.max(ex + m, cx)); cy = Math.min(1 - ey - m, Math.max(ey + m, cy));
    if (ex + m > 0.5) cx = 0.5;
    if (ey + m > 0.5) cy = 0.5;
    const par: [number, number] = [0.006 * Math.sin(t * 0.11 + k), 0.003 * Math.sin(t * 0.083 + k)];
    return { c: [cx, cy], e: [ex, ey], par };
  }

  const norm = (c: readonly number[]): [number, number, number] => { const m = Math.max(c[0], c[1], c[2], 1e-3); return [c[0] / m, c[1] / m, c[2] / m]; };
  const lin = (c: readonly number[]): [number, number, number] => [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];

  function drawPlace(i: number, alpha: number, ctx: StyleContext): boolean {
    const pl = PLACES[i], L = loaded.get(pl.id);
    if (!L) return false;
    const cr = crop(pl, ctx.width / ctx.height, time);
    const p = ctx.palette;
    const pu = new Float32Array(PULSES * 2);
    pulses.forEach((x, k) => { pu[k * 2] = x.R; pu[k * 2 + 1] = x.A; });
    const wl = Math.hypot(pl.wind[0], pl.wind[1]);
    setUniforms(gl, prog, {
      u_img: L.img, u_hm: L.hm, u_crop: [cr.c[0], cr.c[1], cr.e[0], cr.e[1]], u_res: [ctx.width, ctx.height], u_hz: pl.hz, u_aspectI: pl.aspect, u_amp: pl.amp,
      u_hLod: HLOD[quality.level], u_time: time, u_alpha: alpha, u_ctr: pl.ctr, u_windDir: [pl.wind[0] / wl, pl.wind[1] / wl],
      u_windOff: windOff, u_cloudOff: cloudOff, u_par: cr.par, u_pulse: pu, u_breathA: breathA, u_breathPh: breathPh,
      u_windA: windA, u_cloudA: cloudA, u_lift: lift, u_glint: glint, u_hatN: hatN % 97, u_ringK: 0.5 + 0.5 * drive.bass,
      u_sun: sun, u_gold: gold, u_shadowT: lin(norm(p.primary)).map((x) => 0.55 + 0.45 * x), u_lightT: lin(norm(p.highlight)).map((x) => 0.7 + 0.3 * x),
      u_palMix: palMix, u_shadeK: pl.shade,
    });
    drawQuad(gl, quadVAO);
    return true;
  }

  /** The pulse's push at ground distance r (in centre depths): how much a passing ring throws the motes up and out. */
  const throwAt = (r: number): number => {
    let s = 0;
    for (const q of pulses) if (q.A > 0) { const x = (r - q.R) / 0.15; s += q.A * Math.exp(-x * x); }
    return s;
  };
  function drawMotes(ctx: StyleContext): void {
    const pl = PLACES[placeIdx];
    const cr = crop(pl, ctx.width / ctx.height, time);
    const { ivN, ivF } = ivRange(pl), ivc = pl.ctr[1] - pl.hz;
    const zc = 1 / ivc, Xc = (pl.ctr[0] - 0.5) * pl.aspect * zc;
    const pxPerImg = ctx.height / (2 * cr.e[1]);
    const n = MOTES[quality.level];
    let k = 0;
    for (let i = 0; i < n; i++) {
      // Fewer in quiet parts: each mote shows above its own threshold.
      const vis = Math.min(1, Math.max(0, (moteK - mS[i]) * 6));
      if (vis <= 0) continue;
      const iv = ivF + (ivN - ivF) * mT[i], z = 1 / iv;
      const X = (mX[i] - 0.5) * pl.aspect * z;
      const dx = (X - Xc) / zc, dz = (z - zc) / zc, r = Math.hypot(dx, dz);
      const th = throwAt(r);
      const h = mH[i] + 0.025 * Math.sin(time * (0.5 + mS[i]) + mS[i] * 40) + 0.1 * th;
      const push = 0.04 * th * zc / Math.max(r, 0.05);
      const gx = X + dx * push, gz = z + dz * push;
      const ix = 0.5 + gx / (gz * pl.aspect) - cr.par[0] * (1 - h) / gz, iy = pl.hz + (1 - h) / gz - cr.par[1] * (1 - h) / gz;
      const sx = 0.5 + (ix - cr.c[0]) / (2 * cr.e[0]), sy = 0.5 - (iy - cr.c[1]) / (2 * cr.e[1]);
      if (sx < -0.05 || sx > 1.05 || sy < -0.05 || sy > 1.05) continue;
      // Size with nearness; out of focus away from the rings' depth (near most of all).
      const rel = (1 / gz) / ivc;
      const coc = 30 * Math.max(0, rel - 1.5) + 3 * Math.max(0, 1 / rel - 2.5);
      const size = ((2 + 4 * mS[i]) * rel + coc) * pxPerImg / 450;
      const sz = Math.min(72, Math.max(1, size));
      const glint = 1 + 2 * glint0(i);
      // Too small to see far off: fade out rather than speckle.
      const a = vis * (0.4 + 0.5 * mS[i]) * glint * Math.min(1, Math.max(0, (sz - 1.5) / 2)) / (1 + (coc / 5) ** 2);
      moteData.set([sx, sy, sz, a], k * 4); k++;
    }
    if (!k) return;
    gl.useProgram(moteP.prog);
    const p = ctx.palette, sc = norm(p.highlight);
    const base = [1.0, 0.95, 0.84];
    setUniforms(gl, moteP, { u_col: base.map((x, j) => (x + (sc[j] - x) * 0.5 * palMix) * sun * 0.9) });
    gl.bindVertexArray(moteVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, moteBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, moteData, 0, k * 4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, k);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  /** A mote's glint on the hats: a few at a time, a different few each hat. */
  const glint0 = (i: number): number => { const x = Math.sin((i + 1) * 12.9898 + hatN * 78.233) * 43758.5453; return (x - Math.floor(x)) > 0.8 ? glint : 0; };

  return {
    id: 'meadow',
    update(ctx: StyleContext) {
      const dt = ctx.dt, d = drive;
      time += dt;
      d.update(ctx);
      // Kick responses: the old ones die away first, then a new kick starts at its full peak.
      lift *= Math.exp(-dt / 0.2);
      glint *= Math.exp(-dt / 0.12);
      for (const q of pulses) { q.R += dt * (0.55 + 0.25 * d.level); q.A *= Math.exp(-dt / 1.4); if (q.A < 0.01) q.A = 0; }
      const emit = (A: number): void => {
        let k = 0;
        for (let j = 1; j < PULSES; j++) if (pulses[j].A < pulses[k].A) k = j;
        pulses[k].R = 0; pulses[k].A = A;
      };
      if (d.kicksNow) { emit(0.5 + 0.6 * d.kick); lift = Math.max(lift, 0.25 + 0.2 * d.kick); }
      if (d.dropNow) emit(2.2);
      if (d.hatsNow) { glint = Math.max(glint, 0.4 + 0.6 * d.hats); hatN += 1; }
      // The breathing: slow rings out from the centre (its phase advances, so its speed can change smoothly).
      breathPh += dt * (1.1 + 0.9 * d.level - 0.4 * d.calm);
      const ease = (x: number, to: number, tau: number): number => x + (to - x) * (1 - Math.exp(-dt / tau));
      breathA = ease(breathA, 0.22 + 0.55 * d.bass + 0.35 * d.calm, 0.6);
      windA = ease(windA, 0.25 + 0.9 * d.mids + 0.6 * d.build + 0.3 * d.drop, 0.5);
      if (d.snaresNow) gustX = Math.max(gustX, 0.6 * d.snare);
      gustX *= Math.exp(-dt / 0.5);
      const ws = 0.35 + 0.5 * windA + 1.5 * gustX;
      windOff = [(windOff[0] + dt * ws) % 1000, (windOff[1] + dt * ws * 0.3) % 1000];
      cloudOff = [(cloudOff[0] + dt * 0.03) % 1000, (cloudOff[1] + dt * 0.01) % 1000];
      // The motes drift with the wind (across the ground: x across, t toward or away), wrapping round the view.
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
      zoom = ease(zoom, 1.12 + 0.3 * d.build + 0.08 * d.drop - 0.04 * d.calm, 3.0);
      // Places: Auto moves on after a while (on a drop or a breakdown, if one comes); the cross-fade.
      sceneT += dt;
      if (sceneAuto && wantIdx < 0 && sceneT > STAY && (d.dropNow || d.breakdownNow || sceneT > STAY * 1.4)) { wantIdx = (placeIdx + 1) % PLACES.length; load(wantIdx); }
      if (wantIdx >= 0 && loaded.has(PLACES[wantIdx].id) && xfade === 0) { fromIdx = placeIdx; placeIdx = wantIdx; wantIdx = -1; xfade = 1; sceneT = 0; }
      if (xfade > 0) { xfade = Math.max(0, xfade - dt / XFADE); if (xfade === 0) { fromIdx = -1; evict(); } }
      // Preload the next place in Auto once this one has been on a while.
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
      ctx.post.tonemap = 'none'; ctx.post.bloom = 0.18 + 0.15 * drive.drop; ctx.post.bloomThreshold = 0.85;
      ctx.post.vignette = 0.3; ctx.post.grain = 0.035; ctx.post.flash = 0;
    },
    setQuality(q) { quality = q; },
    setOption(key, v) { if (key === 'palMix') palMix = v; },
    scenes: () => scenes,
    dispose() {
      for (const x of loaded.values()) { gl.deleteTexture(x.img); gl.deleteTexture(x.hm); }
      loaded.clear();
      gl.deleteProgram(prog.prog); gl.deleteProgram(moteP.prog);
      gl.deleteVertexArray(moteVAO); gl.deleteBuffer(moteBuf);
    },
  };
}
