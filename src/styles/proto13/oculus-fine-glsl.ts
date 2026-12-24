/**
 * Oculus (1.3, D124): the shaders of a room seen from close by, for the rooms the camera flies through.
 *
 *   OPEN    the way the sun comes in, worked out exactly: the round opening, the lid over it and the blades across it. Its
 *           edge is as soft as half a degree of sun makes it that far down, with no shadow map in it (that one only knows
 *           what stands inside the room)
 *   MESH    three concretes at full size, laid panel by panel as they were cast (no two panels alike); stains, worn corners
 *   CAUS    the ripples' light as light: a sheet of it, bent by the waves and folded on to the floor or the wall, brightest
 *           where it folds
 *   WATER   a surface with a floor under it: refracted, lit by the bars and the folded light, dimmer with depth; lines of
 *           light in the floor; rings where rain falls
 *   SHAFT   the beam as sheets between the blades (exact along the ray), with vapour curling in it and nowhere else
 *   SKY     the sky in the opening, behind the blades
 *   RAIN    drops in the beam and the small crowns they throw up
 *   GRADE   as every room's, with a shutter: what the camera's own movement smears in the time a film camera's stays open
 */
import { COMMON, GRADE_F, RUN } from './oculus-glsl';

/** Metres: the pool's radius and depth, and how far apart the lines in its floor start and end from the middle. */
export const POOL = { r: 19.6, deep: 2.3, from: 3.4, to: 18.9 } as const;
const f1 = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));

export const OPEN = `
uniform vec4 u_op, u_lid, u_lv, u_lb; // opening: radius, lower and upper rim, the lid's radius; lid: x, z, under, top; blades: apart, half as wide as they look to the sun, shifted, height; which way they lie apart (x, z), their turn (cos, sin)
// How much of a line across the blades, from its start to x, is open.
float upTo(float x, float h) { float n = floor(x / u_lv.x), m = x - n * u_lv.x, o = 0.5 * u_lv.x; return n * (u_lv.x - 2.0 * h) + (m < o - h ? m : (m < o + h ? o - h : m - 2.0 * h)); }
float between(float a, float b, float h) { float lo = min(a, b), hi = max(a, b); return (upTo(hi, h) - upTo(lo, h)) / max(hi - lo, 1e-4); }
float disc(float d, float s) { return smoothstep(-s, s, d); }
/** How much of the sun is seen from p: through the opening, past the lid, between the blades. soft: metres more than the sun's own softness. */
float hole(vec3 p, float s) {
  vec2 d = u_sun.xz / u_sun.y, b = p.xz + d * (u_op.z - p.y); float r = length(b); if (r > u_op.x + s) return 0.0;
  if (p.y < u_op.y) r = max(r, length(p.xz + d * (u_op.y - p.y)));
  vec2 c0 = p.xz + d * (u_lid.z - p.y) - u_lid.xy, e = d * (u_lid.w - u_lid.z), q = c0 + e * clamp(-dot(c0, e) / dot(e, e), 0.0, 1.0);
  return disc(u_op.x - r, s) * disc(length(q) - u_op.w, s);
}
float across(vec3 p) { return dot(p.xz + u_sun.xz * ((u_lv.w - p.y) / u_sun.y), u_lb.xy) + u_lv.z; }
float sunAt(vec3 p, float soft) {
  float s = 0.0058 * max(u_op.y - p.y, 0.4) / u_sun.y + soft, o = hole(p, s); if (o <= 0.0) return 0.0;
  float x = across(p); return o * between(x - s, x + s, u_lv.y);
}
`;

export const CAUS_V = `#version 300 es
precision highp float; uniform float u_time, u_bend, u_n; out vec2 v_a, v_b;
void main() {
  // One row of the sheet an instance, a little past the tile's edges so what folds in from the next tile is there too.
  vec2 g = vec2(float(gl_VertexID >> 1), float(gl_InstanceID + (gl_VertexID & 1))) / u_n; vec2 a = mix(vec2(-0.22), vec2(1.22), g), p = a * 6.2831853, s = vec2(0.0);
  for (int i = 0; i < 15; i++) {
    float t = float(i) * 2.39996 + 0.4, k = 2.3 * pow(1.155, float(i)); vec2 d = floor(vec2(cos(t), sin(t)) * k + 0.5); float l = max(length(d), 1.0);
    s += d / l * cos(dot(p, d) + float(i) * 1.7 + u_time * 0.5 * sqrt(l) + 0.6 * sin(dot(p, floor(vec2(-d.y, d.x) * 0.35 + 0.5)) + u_time * 0.23)) * pow(l, -0.72);
  }
  vec2 b = a + s * u_bend; v_a = a; v_b = b; gl_Position = vec4(b * 2.0 - 1.0, 0.0, 1.0);
}`;
export const CAUS_F = `#version 300 es
precision highp float; in vec2 v_a, v_b; uniform vec4 u_out; out vec4 frag;
void main() { vec2 ax = dFdx(v_a), ay = dFdy(v_a), bx = dFdx(v_b), by = dFdy(v_b); frag = u_out * min(abs(ax.x * ay.y - ax.y * ay.x) / max(abs(bx.x * by.y - bx.y * by.x), 1e-9), 14.0); }`;

/** One layer of the vapour: smooth noise that repeats every way. r: billows; g: what stirs them. */
export const FOG_F = `#version 300 es
precision highp float; precision highp int; uniform float u_z, u_size; out vec4 frag;
float h(ivec3 p, int n, int s) { p = ((p % n) + n) % n; uint x = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ uint(p.z) * 83492791u ^ uint(s) * 2654435761u; x ^= x >> 15; x *= 0x2c1b3c6du; x ^= x >> 12; x *= 0x297a2d39u; x ^= x >> 15; return float(x >> 8) / 16777216.0; }
float n3(vec3 q, int n, int s) { vec3 p = q * float(n), f = fract(p), w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec3 i = ivec3(floor(p)); float a = 0.0; for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2); vec3 t = mix(1.0 - w, w, vec3(o)); a += h(i + o, n, s) * t.x * t.y * t.z; } return a; }
void main() {
  vec3 q = vec3(gl_FragCoord.xy, u_z + 0.5) / u_size; float a = 0.0, b = 0.0, k = 0.5;
  for (int i = 0; i < 4; i++) { a += k * (1.0 - abs(2.0 * n3(q, 4 << i, i) - 1.0)); b += k * n3(q, 3 << i, i + 9); k *= 0.5; }
  frag = vec4(a, b, 0.0, 1.0);
}`;

export const MESH_FINE_F = COMMON + OPEN + `
centroid in vec3 v_p; in vec3 v_n; in vec4 v_t; centroid in vec2 v_uv; centroid in vec2 v_lm; centroid in vec4 v_e; flat in float v_m;
uniform float u_flip, u_caus, u_bnc, u_skyF, u_px, u_cutOn, u_cap, u_strokeM, u_climb, u_glow; uniform vec3 u_lsA, u_lsB, u_land, u_lampCol, u_lineCol, u_mean3; uniform vec4 u_wk, u_pool;
uniform sampler2D u_a0, u_n0, u_a1, u_n1, u_a2, u_n2, u_net, u_lA, u_lB;
out vec4 frag;
float ggx(vec3 n, vec3 l, vec3 V, float r) { vec3 H = normalize(l + V); float a = r * r, a2 = a * a, nh = max(dot(n, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d) * (0.04 + 0.96 * p5(dot(H, V))) * 0.25 / max(0.08, max(dot(n, V), dot(n, l))); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** What stands in the room between p and the opening. */
float inside(vec3 p) {
  vec3 s = (u_sunVP * vec4(p, 1.0)).xyz * 0.5 + 0.5; if (max(abs(s.x - 0.5), abs(s.y - 0.5)) > 0.499) return 1.0;
  vec2 e = 1.3 / vec2(textureSize(u_sm, 0)); return (texture(u_sm, s) * 2.0 + texture(u_sm, s + vec3(e.x, e.y * 0.4, 0.0)) + texture(u_sm, s + vec3(-e.x * 0.4, e.y, 0.0)) + texture(u_sm, s - vec3(e.x, e.y * 0.4, 0.0)) + texture(u_sm, s - vec3(-e.x * 0.4, e.y, 0.0))) / 6.0;
}
void main() {
  if (v_m > 3.5 && v_m < 4.5) {
    // The slit: a deep, narrow window; the light stands in the middle of it, its sides are the wall's own thickness.
    float x = abs(dot(v_p - u_cutC, u_cutU)), y = dot(v_p - u_cutC, u_cutV), lit = stroke(y); frag = vec4(min(u_cutCol * lit * lit * (0.05 + 0.62 * exp(-x * x * 5.0) * smoothstep(1.0, 0.95, abs(y))) * (0.8 + 0.4 * luma(texture(u_a1, vec2(x * 0.1, y * 0.4)).rgb) / u_mean3.y), vec3(u_cap)), 1.0); return;
  }
  if (v_m > 1.5 && v_m < 2.5) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 N = normalize(v_n), eye = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), V = eye - v_p; float dist = length(V); V /= dist;
  if (dot(N, V) < 0.0) N = -N;
  vec3 T = normalize(v_t.xyz), B = normalize(cross(N, T)) * v_t.w;
  bool steel = v_m > 4.5, step_ = v_m > 2.5 && !steel, dome = !step_ && !steel && v_p.y > 11.98;
  // Laid as it was cast: every panel is another piece of the material, and its joints are the material's own.
  vec2 m = v_uv, dx = dFdx(m), dy = dFdy(m), size = step_ ? vec2(3.2) : (dome ? vec2(4.2) : vec2(3.0)), cell = step_ ? vec2(1.6) : (dome ? vec2(3.6, 1e4) : vec2(1.5)), grid = step_ ? vec2(4.0) : (dome ? vec2(64.0) : vec2(16.0, 2.0));
  vec2 id = floor(m / cell), rnd = h2(id + (step_ ? 7.0 : 0.0)), uv = (m + floor(rnd * grid) / grid * size) / size; dx /= size; dy /= size;
  vec3 al, nr; float mean;
  if (step_) { al = textureGrad(u_a2, uv, dx, dy).rgb; nr = textureGrad(u_n2, uv, dx, dy).rgb; mean = u_mean3.z; }
  else if (dome) { al = textureGrad(u_a1, uv, dx, dy).rgb; nr = textureGrad(u_n1, uv, dx, dy).rgb; mean = u_mean3.y; }
  else { al = textureGrad(u_a0, uv, dx, dy).rgb; nr = textureGrad(u_n0, uv, dx, dy).rgb; mean = u_mean3.x; }
  float lum = luma(al) / mean, big = luma(texture(u_a1, v_uv.yx / 23.0 + 0.37).rgb) / u_mean3.y;
  vec3 alb = mix(vec3(luma(al)), al, 0.45) / mean * (step_ ? 0.27 : 0.33) * mix(1.0, big, 0.55) * (0.90 + 0.20 * h2(id + 3.7).x);
  float rough = clamp(nr.z * 1.02, 0.30, 0.95); vec2 bump = (nr.xy * 2.0 - 1.0) * 1.15;
  if (dome) { float w = max(0.008, u_px * dist), j = min(fract(m.x / 3.6), 1.0 - fract(m.x / 3.6)) * 3.6; alb *= 1.0 - 0.4 * min(1.0, 0.009 / w) * (1.0 - smoothstep(0.0, 1.7 * w, j)); }
  if (!step_ && !dome && !steel) {
    // Where one pour met the next, and the holes the ties left, sharp close by and gone before they can shimmer.
    float w = max(0.007, u_px * dist), k = min(1.0, 0.012 / w), jy = abs(fract(m.y / 1.5 + 0.5) - 0.5) * 1.5, jx = abs(fract(m.x / 3.0 + 0.5) - 0.5) * 3.0; vec2 tie = (abs(fract(m / 1.5) - 0.5) - vec2(0.25, 0.0)) * 1.5; float r = length(tie), kt = min(1.0, 0.03 / w);
    alb *= 1.0 - 0.55 * k * max(1.0 - smoothstep(0.0, 1.8 * w, jy), 0.8 * (1.0 - smoothstep(0.0, 1.6 * w, jx))); alb *= 1.0 - 0.7 * kt * (1.0 - smoothstep(0.024, 0.024 + 1.4 * w, r)); bump += kt * tie / max(r, 1e-3) * 0.9 * smoothstep(0.012, 0.022, r) * smoothstep(0.036, 0.026, r); bump.y += k * 0.5 * sign(fract(m.y / 1.5 + 0.5) - 0.5) * (1.0 - smoothstep(0.0, 2.4 * w, jy));
  }
  // Water has run down it for years: from the foot of the dome, from the heads of the niches.
  if (!step_ && !steel && abs(N.y) < 0.5) {
    float a = luma(texture(u_a1, vec2(m.x / 4.7, v_p.y / 37.0 + 0.21)).rgb) / u_mean3.y, top = dome ? 1e3 : 12.0 - v_p.y, s = smoothstep(1.02, 0.80, a) * (dome ? 0.5 : exp(-top / 6.5) + 0.25);
    alb *= 1.0 - 0.38 * min(s, 1.0); rough = mix(rough, 0.42, 0.4 * min(s, 1.0));
  }
  // The water's edge: dark and glossy as high as it splashes, a pale line of lime above.
  float up = v_p.y + 0.13 * (big - 1.0) + 0.05 * (lum - 1.0), wet = steel ? 0.0 : smoothstep(0.30, 0.04, up); if (!steel) alb *= 1.0 + 0.30 * smoothstep(0.24, 0.31, up) * smoothstep(0.46, 0.33, up);
  alb *= 1.0 - 0.55 * wet; rough = mix(rough, 0.13, wet * 0.85); bump *= 1.0 - 0.7 * wet;
  if (steel) { alb = vec3(0.10); rough = 0.30; bump = vec2(0.0); }
  vec3 n = normalize(N + T * bump.x + B * bump.y);
  // Corners: knocked and worn, here a millimetre, there three centimetres.
  float worn = mix(0.010, 0.045, smoothstep(0.75, 1.25, lum * big)), bw = max(worn, 1.2 * u_px * dist); vec4 ek = clamp(1.0 - v_e / bw, 0.0, 1.0) * min(1.0, 2.0 * worn / bw);
  vec3 nb = n + T * (ek.y - ek.x) * 1.3 + B * (ek.w - ek.z) * 1.3; bool edge = max(max(ek.x, ek.y), max(ek.z, ek.w)) > 0.02; if (edge) n = normalize(nb);
  // Bounce light, from the maps.
  vec3 a = texture(u_lA, v_lm).rgb, b = texture(u_lB, v_lm).rgb; a *= a; a *= a * u_lsA; b *= b; b *= b * u_lsB;
  vec3 dS = normalize(u_port - v_p), dL = normalize(u_land + vec3(0.0, 0.6, 0.0) - v_p), dn = n - N;
  float rel = edge ? 1.0 : 0.8, kS = clamp(1.0 + rel * dot(dn, dS), 0.5, 2.0), kL = clamp(1.0 + rel * dot(dn, dL), 0.5, 2.0);
  vec3 sky = a.x * u_skyF * u_skyCol, bnc = (a.z * u_wk.x + dot(b, u_wk.yzw)) * u_bnc * u_sunCol, rn = vec3(runAt(toPort(v_p)), 0.0), amb;
  sky *= mix(1.0, rn.y, 0.45); bnc *= rn.y; amb = sky * kS + bnc * kL + a.y * u_cutCol * u_strokeM;
  // (The sheen's roughness is the material's a step wide: single pores can't glint in light that comes from everywhere.)
  float soft = steel ? 0.3 : mix(clamp((step_ ? textureLod(u_n2, uv, 5.0).z : (dome ? textureLod(u_n1, uv, 5.0).z : textureLod(u_n0, uv, 5.0).z)) * 1.02, 0.45, 0.92), 0.13, wet * 0.85);
  float fr = 0.04 + (max(1.0 - soft, 0.04) - 0.04) * p5(max(dot(mix(N, n, edge ? 1.0 : 0.35), V), 0.0));
  vec3 Rf = reflect(-V, normalize(mix(N, n, edge ? 1.0 : 0.35))); float lobe = 0.35 + 2.2 * pow(max(dot(Rf, dS), 0.0), mix(18.0, 4.0, soft));
  if (steel) fr = 0.5;
  vec3 L = alb * amb + (sky + bnc) * fr * lobe * (1.0 - 0.45 * soft);
  // The lines in the pool's floor glow up what stands round it.
  if (u_glow > 0.002) L += alb * u_lineCol * u_glow * exp(-max(v_p.y, 0.0) * 0.55) * (0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-v_p.x, -4.0, -v_p.z))))) * smoothstep(10.0, 20.0, length(v_p.xz)) * step(length(v_p.xz), 27.8);
  float nl = max(dot(N, u_sun), edge ? dot(n, u_sun) : -1.0);
  if (nl > 0.0) {
    float s = sunAt(v_p, 0.0); if (s > 0.002) s *= inside(v_p + N * 0.025) * smoothstep(0.0, 0.05, edge ? nl : dot(N, u_sun));
    if (s > 0.002) L += s * rn.x * u_sunCol * (max(dot(n, u_sun), 0.0) * alb * 0.31831 + max(nl, 0.0) * ggx(n, u_sun, V, rough) * (steel ? 6.0 : 1.0));
  }
  {
    // A light at the foot of every niche, hidden behind its lip, washing up the back of it.
    float t = atan(v_p.z, v_p.x) / 0.3926991, i = floor(t + 0.5), I = 0.72 * texelFetch(u_run, ivec2(int(mod(i + 16.0, 16.0)), 0), 0).b, r = length(v_p.xz);
    if (I > 0.002 && v_p.y > 0.03 && r > 19.0 && v_p.y < 9.8 && r < 27.9) {
      float x = abs(t - i) * 0.3926991 * r, in_ = smoothstep(24.0, 24.04, r) * step(abs(t - i), 0.31), h = v_p.y - 0.4, D = max(26.6 - r, 0.0) + 0.75, upw = max(N.y, 0.0), face = max(dot(N, vec3(-v_p.x, 0.0, -v_p.z) / r), 0.0);
      float wash = 1.7 / (1.1 + h * h * 0.62) * (0.75 * face + 0.45 * (1.0 - face) * (1.0 - abs(N.y)) + 0.9 * upw) * in_;
      float out_ = upw * (1.0 - step(24.02, r)) * 0.4 * exp((r - 24.0) / 1.7) * (1.0 - smoothstep(2.2, 3.6 + (24.0 - r) * 0.4, x));
      L += alb * u_lampCol * I * (wash + out_) * (1.0 + 0.8 * dot(dn, vec3(0.0, -1.0, 0.0)));
    }
  }
  if (u_cutOn > 0.5) { float cl = dot(n, u_cut); if (cl > 0.0) L += cut1(v_p + N * 0.03) * u_cutCol * (cl * alb * 0.31831 + cl * ggx(n, u_cut, V, rough)); }
  // The water's light, thrown back up: bright lines where its ripples fold it, crossing and drifting, softer the further up.
  vec3 md = vec3(u_sun.x, -u_sun.y, u_sun.z); float nm = dot(n, md), wide = length(fwidth(v_p.xz) + fwidth(v_p.y));
  if (u_caus > 0.0 && nm > 0.0 && v_p.y > 0.03 && v_p.y < 17.0) {
    float far = v_p.y / u_sun.y; vec3 q = v_p + md * far; q.y = 0.0;
    if (length(q.xz) < u_pool.x) {
      // (Light that lands on the steps comes back dull: it fades out over the pool's last two metres.)
      float s = sunAt(q, 0.05 + 0.02 * far) * smoothstep(u_pool.x, u_pool.x - 2.4, length(q.xz));
      if (s > 0.002) {
        vec4 g = textureLod(u_wat, (q.xz - u_wbox.xy) * u_wbox.zw, 1.0); vec2 w = q.xz + g.xy * far * 0.9; float lod = max(0.6 + 0.13 * far, log2(wide * 60.0 + 1e-4));
        float net = mix(texture(u_net, w / 9.5, lod).g, texture(u_net, w.yx / 13.7 + 0.31, lod).g, 0.4);
        net = 0.25 + 1.25 * pow(net, 1.35);
        // A wave crossing the pool gathers it into a line that runs up the wall; the melody sets how high it all reaches.
        L += s * u_sunCol * nm * alb * 0.31831 * (0.02 + 0.98 * p5(u_sun.y)) * 2.9 * u_caus * net * clamp(1.0 + 2.0 * min(far, 9.0) * g.z, 0.15, 3.6)
          * runAt(toPort(q)).x * (0.35 + (0.65 + 0.8 * u_climb) * smoothstep(3.0, -1.0, v_p.y - mix(2.5, 14.0, u_climb)));
      }
    }
  }
  frag = vec4(clamp(L, 0.0, u_cap), 1.0);
}`;

export const WATER_FINE_F = COMMON + OPEN + `
centroid in vec3 v_p; uniform sampler2D u_ref, u_rdep, u_rip, u_net, u_a2, u_n2; uniform vec2 u_res, u_nf; uniform mat4 u_vp; uniform float u_bottom, u_time, u_swell, u_cutOn, u_blur, u_px, u_rings, u_skyF, u_bnc; uniform vec3 u_fwd, u_lineCol, u_mean3;
out vec4 frag;
const float DEEP = ${f1(POOL.deep)}, RIM = ${f1(POOL.r - 0.02)};
const vec3 DIM = vec3(0.23, 0.155, 0.135);
vec4 wat(vec2 p) {
  vec2 z = vec2(textureSize(u_wat, 0)), uv = (p - u_wbox.xy) * u_wbox.zw, x = uv * z - 0.5, f = fract(x), i = floor(x), dx = dFdx(uv) * 0.7, dy = dFdy(uv) * 0.7, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, ca = (i - 0.5 + w1 / a) / z, cb = (i + 1.5 + w3 / b) / z;
  return a.y * (a.x * textureGrad(u_wat, ca, dx, dy) + b.x * textureGrad(u_wat, vec2(cb.x, ca.y), dx, dy)) + b.y * (a.x * textureGrad(u_wat, vec2(ca.x, cb.y), dx, dy) + b.x * textureGrad(u_wat, cb, dx, dy));
}
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
vec3 h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Rings where drops land: one a cell at a time, each somewhere else. */
vec2 rings(vec2 p, float on) {
  vec2 s = vec2(0.0);
  for (int k = u_zero; k < 3; k++) {
    vec2 g = (p + vec2(3.1, 7.7) * float(k)) / 0.46, i = floor(g), f = g - i; vec3 r = h3(vec3(i, float(k) * 17.0)); float t = u_time * 1.5 + r.x * 9.0, n = floor(t), a = t - n; r = h3(vec3(i + n * 0.37, n + float(k) * 5.0));
    if (r.z > on) continue; vec2 d = f - (0.3 + 0.4 * r.xy); float l = length(d) + 1e-4, x = (l - a * 0.42) / 0.05; s += d / l * sin(x * 3.0) * exp(-x * x) * (1.0 - a) * (1.0 - a) * smoothstep(0.5, 0.3, l);
  }
  return s;
}
/** The lines of light in the pool's floor: one towards each niche; the bass line runs out along them. */
vec3 lines(vec2 p, float r, float wide) {
  float t = atan(p.y, p.x) / 0.3926991, i = floor(t + 0.5), x = abs(sin((t - i) * 0.3926991)) * r, k = (r - ${f1(POOL.from)}) / ${f1(POOL.to - POOL.from)}, on = smoothstep(-0.02, 0.10, k) * smoothstep(1.0, 0.985, k), late = abs(mod(i + 12.0, 16.0) - 8.0) / 8.0;
  float I = texture(u_run, vec2(clamp(k * 0.72 + 0.28 * late, 0.0, 1.0) * ${((RUN - 1) / RUN).toFixed(5)} + ${(0.5 / RUN).toFixed(5)}, 0.5)).a, w = max(wide, 0.022), core = min(1.0, 0.022 / w) * smoothstep(w * 1.6, w * 0.5, x);
  I = I * I * (3.0 - 2.0 * I) + 0.012;
  return u_lineCol * I * on * (core * 1.7 + 0.07 * exp(-x / 0.13) + 0.02 * exp(-x / 0.6));
}
void main() {
  vec3 D = v_p - u_eye; float d = length(D); D /= d; vec2 p = v_p.xz; float mass = length(p); if (mass > ${f1(POOL.r + 0.6)}) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float near = 1.0 / (1.0 + 0.02 * d * d);
  vec2 s = (texture(u_rip, p / 5.3 + vec2(0.011, 0.017) * u_time).rg + texture(u_rip, p.yx / 9.1 - vec2(0.013, 0.007) * u_time).rg - 1.0) * (0.0036 + 0.0046 * u_swell)
    + (texture(u_rip, p / 1.55 + vec2(-0.05, 0.03) * u_time).rg - 0.5) * (0.0045 + 0.0085 * u_swell) * near;
  vec4 g = wat(p); s += g.xy;
  float in_ = 0.0; if (u_rings > 0.004) { in_ = hole(v_p, 0.7); if (in_ > 0.01) s += rings(p, u_rings * in_) * 0.16 * near; }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), r = reflect(D, n); r.y = max(r.y, 0.004); r = normalize(r);
  float F = 0.02 + 0.98 * p5(max(dot(-D, n), 0.0));
  // The room in it: near things barely move, far ones swim; drawn out towards you, as ripples too small to see do.
  vec2 uv = gl_FragCoord.xy / u_res; float dv = dot(D, u_fwd), away = clamp(lin(textureLod(u_rdep, uv, 0.0).r) / dv - d, 0.05, 60.0);
  vec3 P = v_p + r * away; vec4 h = u_vp * vec4(P.x, -P.y, P.z, 1.0); vec2 q = clamp(h.xy / max(h.w, 0.05) * 0.5 + 0.5, uv - 0.2, uv + 0.2);
  float bl = u_blur * away / (away + d) * (1.0 + 1.5 * u_swell); vec3 c = vec3(0.0); const float W[5] = float[](0.12, 0.23, 0.30, 0.23, 0.12);
  for (int i = u_zero; i < 5; i++) c += texture(u_ref, q + vec2(float((i * 3) % 5 - 2) * 0.22, float(i - 2)) * bl).rgb * W[i];
  c *= F;
  // Under it: down to the floor, or to the side of the pool.
  vec3 R = refract(D, n, 0.7502); float t = DEEP / -R.y; vec3 f = v_p + R * t; bool wall = false;
  if (dot(f.xz, f.xz) > RIM * RIM) { float A = dot(R.xz, R.xz), b2 = dot(p, R.xz), C = mass * mass - RIM * RIM; t = min(t, max(0.0, (-b2 + sqrt(max(b2 * b2 - A * C, 0.0))) / A)); f = v_p + R * t; wall = true; }
  vec3 Ls = refract(-u_sun, vec3(0.0, 1.0, 0.0), 0.7502); float rf = length(f.xz), lz = -f.y / -Ls.y, foot = u_px * d / max(-D.y, 0.12) * 0.7;
  vec2 fu = (wall ? vec2(atan(f.z, f.x) * 19.6, f.y) : f.xz) / 3.2; vec3 al = texture(u_a2, fu).rgb, fn = texture(u_n2, fu).rgb; float big = luma(texture(u_a2, f.zx / 21.0 + 0.2).rgb) / u_mean3.z;
  vec3 alb = mix(vec3(luma(al)), al, 0.5) / u_mean3.z * u_bottom * 1.5 * mix(1.0, big, 0.35), nf = wall ? normalize(vec3(-f.x, 0.6 * (fn.y - 0.5), -f.z)) : normalize(vec3(fn.x * 2.0 - 1.0, 1.2, fn.y * 2.0 - 1.0));
  // The sun on the floor: past the blades, bent by the surface, folded into lines by its ripples, dimmer for all the water it crosses.
  vec3 at = f - Ls * lz; at.y = 0.0; float lit = length(at.xz) < RIM ? sunAt(at, 0.015) : 0.0, rn = 1.0; vec3 sun = vec3(0.0), T = exp(-DIM * t);
  if (lit > 0.002) { rn = runAt(toPort(v_p)).x; vec2 cu = (wall ? vec2(atan(f.z, f.x) * 19.6, f.y * 1.3) : f.xz) + textureLod(u_wat, (at.xz - u_wbox.xy) * u_wbox.zw, 1.0).xy * 1.2; float net = texture(u_net, cu / 3.7).r; net = 0.10 + 0.80 * net * mix(1.0, net, 0.35); sun = u_sunCol * lit * rn * net * max(dot(nf, -Ls), 0.0) * 0.72 * exp(-DIM * lz); }
  // What else reaches it: the sky through the opening and what the lit walls give back.
  vec3 amb = u_skyCol * u_skyF * 0.055 + u_sunCol * u_bnc * 0.0016;
  vec3 un = alb * (sun * 0.31831 + amb * 0.31831 * 2.2) * T;
  if (!wall) un += lines(f.xz, rf, foot) * T;
  // The light standing in the water itself.
  float glow = 0.0; for (int i = u_zero; i < DEPTHS; i++) { vec3 w = v_p + R * t * (float(i) + 0.5) / float(DEPTHS); vec3 o = w - Ls * (-w.y / -Ls.y); o.y = 0.0; glow += sunAt(o, 0.03) * (0.55 + 0.45 * texture(u_net, w.xz / 3.7, 2.0).r); }
  un += u_sunCol * rn * glow / float(DEPTHS) * t * 0.0062 * exp(-DIM * t * 0.6);
  c += un * (1.0 - F);
  if (u_cutOn > 0.5) c += (1.0 - F) * alb * 0.31831 * T * cut1(v_p + vec3(0.0, 0.04, 0.0)) * u_cutCol * max(u_cut.y, 0.12);
  // Glitter: the opening's light off ripples too small to draw, in a path under it.
  { vec3 hv = normalize(u_sun - D); float x = 1.0 - max(dot(hv, n), 0.0), sp = hole(v_p, 0.4); if (sp > 0.01) c += u_sunCol * sp * runAt(toPort(v_p)).x * 0.05 * exp(-x / 0.0016) * (0.3 + 2.2 * smoothstep(0.56, 0.78, texture(u_rip, p / 0.83 + vec2(0.07, -0.05) * u_time).r)); }
  // Where drops break it, it catches the light.
  if (in_ > 0.01) c += u_sunCol * 0.012 * in_ * smoothstep(0.03, 0.10, length(s)) * near;
  // Where it meets the stone: a dark line, and the skin of the water bending up to it.
  c *= 1.0 - 0.5 * smoothstep(0.05, 0.0, RIM - mass);
  frag = vec4(c, 1.0);
}`;

export const SHAFT_FINE_F = COMMON + OPEN + `
uniform highp sampler3D u_fog; uniform sampler2D u_depth, u_rdepth; uniform vec2 u_res, u_tan, u_nf; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_cutOn, u_time, u_push; uniform vec2 u_part;
out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
bool ring(vec2 a, vec2 b, out float s0, out float s1) { float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A * C; s0 = 0.0; s1 = 0.0; if (D <= 0.0) return false; D = sqrt(D); s0 = (-B - D) / A; s1 = (-B + D) / A; return true; }
bool slab(vec2 a, vec2 b, out float s0, out float s1) { vec2 iv = 1.0 / (b + vec2(lessThan(abs(b), vec2(1e-6))) * 1e-6), m0 = (-1.0 - a) * iv, m1 = (1.0 - a) * iv, mn = min(m0, m1), mx = max(m0, m1); s0 = max(mn.x, mn.y); s1 = min(mx.x, mx.y); return s1 > s0; }
/** Thin vapour, curling: billows stirred by slower ones, rising; the bass pushes it out from the middle of the beam, a drop parts it. */
float vapour(vec3 p) {
  float h = p.y; vec3 c = vec3(u_port.x, 0.0, u_port.z) - vec3(u_sun.x, 0.0, u_sun.z) * ((u_port.y - h) / u_sun.y), o = vec3(p.x - c.x, 0.0, p.z - c.z); float r = length(o) + 1e-3;
  vec3 q = p - o / r * u_push * (0.35 + 0.65 * smoothstep(0.0, 3.0, r)) + vec3(0.10, -0.22, 0.07) * u_time;
  float w = texture(u_fog, q / 19.0).g; q += (vec3(w, texture(u_fog, q.zxy / 23.0 + 0.4).g, 1.0 - w) - 0.5) * 7.0;
  float d = texture(u_fog, q * vec3(1.0, 0.62, 1.0) / 12.5).r; d = smoothstep(0.38, 0.80, d); d *= d;
  float x = (r - u_part.x) / 1.3; float v = 0.13 + 1.85 * d; return mix(v, v * smoothstep(-0.6, 0.5, x) + 0.9 * exp(-x * x), u_part.y);
}
float seg(vec3 ro, vec3 rd, float s0, float s1, float t1, float j) {
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  // Between the blades: how open they are over each stretch of the ray, exactly.
  float v = 0.0, xa = across(ro), xb = across(ro + rd) - xa, dt = (s1 - s0) / float(STEPS), sf = 0.05;
  for (int i = u_zero; i < STEPS; i++) {
    float a = s0 + dt * float(i), m = a + dt * j; vec3 p = ro + rd * m; float x0 = xa + xb * a, x1 = x0 + xb * dt, w = (x1 < x0 ? -1.0 : 1.0) * sf;
    v += between(x0 - w, x1 + w, u_lv.y) * runAt(toPort(p)).x * vapour(p) * smoothstep(0.5, 13.0, distance(p, u_eye));
  }
  return v * dt;
}
float beam(vec3 ro, vec3 rd, float t1, float j) {
  // Slide the ray along the sun on to the opening's plane: a straight line there, clipped to its round and the lid's.
  vec2 o = ro.xz + u_sun.xz * ((u_op.z - ro.y) / u_sun.y), d = rd.xz - u_sun.xz * (rd.y / u_sun.y); float s0, s1, c0, c1, L;
  if (!ring(o / u_op.x, d / u_op.x, s0, s1)) return 0.0;
  if (ring((o - u_lid.xy) / u_op.w, d / u_op.w, c0, c1) && c1 > s0 && c0 < s1) L = seg(ro, rd, s0, min(s1, c0), t1, j) + seg(ro, rd, max(s0, c1), s1, t1, j); else L = seg(ro, rd, s0, s1, t1, j);
  return L * phase(dot(rd, u_sun));
}
float cutBeam(vec3 ro, vec3 rd, float t1, float j) {
  float sn = dot(u_cut, u_cutN); vec3 o = ro - u_cutC; float t0 = dot(o, u_cutN) / sn, td = dot(rd, u_cutN) / sn; o -= u_cut * t0; vec3 d = rd - u_cut * td;
  float s0, s1; if (!slab(vec2(dot(o, u_cutU), dot(o, u_cutV)), vec2(dot(d, u_cutU), dot(d, u_cutV)), s0, s1)) return 0.0;
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  // (Mist here too, and none of it close by: inside this thin sheet of light it would hang over the whole picture as a flat veil.)
  float v = 0.0; for (int i = u_zero; i < CUTS; i++) { float s = mix(s0, s1, (float(i) + j) / float(CUTS)); vec3 p = ro + rd * s; float c = cut1(p); if (c > 0.0) { float m = smoothstep(0.36, 0.72, textureLod(u_fog, p / 17.0 + vec3(0.013, -0.021, 0.009) * u_time, 0.0).r); v += c * (0.12 + 1.5 * m * m) * smoothstep(2.0, 20.0, distance(p, u_eye)); } }
  return v / float(CUTS) * (s1 - s0) * phase(dot(rd, u_cut));
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, ndc = uv * 2.0 - 1.0; vec3 r = u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y; float rl = length(r); vec3 rd = r / rl;
  float t = lin(textureLod(u_depth, uv, 0.0).r) * rl, j = ign(gl_FragCoord.xy), tw = rd.y < 0.0 ? -u_eye.y / rd.y : 1e9;
  vec4 o = vec4(beam(u_eye, rd, t, j), 0.0, u_cutOn > 0.5 ? cutBeam(u_eye, rd, t, j) : 0.0, t);
  if (tw < t + 0.05 + 0.01 * t) {
    float t2 = max(lin(textureLod(u_rdepth, uv, 0.0).r) * rl - tw, 0.0), F = 0.02 + 0.98 * p5(-rd.y); vec3 q = u_eye + rd * tw, m = vec3(rd.x, -rd.y, rd.z);
    if (F > 0.03) { o.g = beam(q, m, t2, j) * F; if (u_cutOn > 0.5) o.b += cutBeam(q, m, t2, j) * F; }
  }
  frag = o;
}`;

export const SKY_FINE_F = COMMON + OPEN + `
uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_flip, u_cap, u_px, u_blade, u_bnc; out vec4 frag;
void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0; vec3 r = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y); r.y *= u_flip;
  float c = max(dot(r, u_sun), 0.0), g = 0.80 + 0.34 * smoothstep(-0.1, 0.9, r.y); c *= c; c *= c; c *= c;
  vec3 e = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z); float t = (u_lv.w - e.y) / max(r.y, 1e-3); vec3 q = e + r * t;
  g *= mix(1.0, runAt(u_runC.w < 0.0 ? vec3(q.x, u_op.y, q.z) : q).x, 0.6);
  vec3 sky = u_skyCol * g + u_sunCol * (0.012 * c + 0.10 * c * c * c * c);
  // The blades, edge on or turned: each as wide as it looks from here.
  float dp = dot(r.xz, u_lb.xy) / max(r.y, 1e-3), w = u_blade * abs(u_lb.z - u_lb.w * dp) + 0.03, s = max(0.7 * u_px * t / max(r.y, 0.2), 0.004), x = dot(q.xz, u_lb.xy) + u_lv.z, k = between(x - s, x + s, min(w, u_lv.x * 0.499));
  float under = 0.5 + 0.5 * sign(u_lb.z * dp + u_lb.w); vec3 dark = u_sunCol * u_bnc * 0.0035 + u_skyCol * mix(0.02, 0.07, under);
  frag = vec4(min(mix(dark, sky, k), vec3(u_cap)), 1.0);
}`;

/** Rain in the beam (u_mode 0), single drips (1: x, z, age, strength), and the little crowns where drops land (2). */
export const RAIN_FINE_V = COMMON + OPEN + `
uniform mat4 u_vp; uniform vec3 u_right; uniform float u_flip, u_t, u_px, u_span, u_top; uniform int u_mode; uniform vec4 u_drip[4];
centroid out vec2 v_q; flat out vec2 v_k;
uint h1(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float r1(inout uint s) { s = h1(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 P; float len, wide, k = 1.0; uint s = h1(uint(gl_InstanceID) + 77u); v_k = vec2(0.0);
  if (u_mode == 1) { vec4 d = u_drip[gl_InstanceID]; P = vec3(d.x, u_top - 9.0 * d.z, d.y); len = 0.42; wide = 0.016; k = 12.0 * d.w * smoothstep(0.0, 0.05, d.z); }
  else if (u_mode == 2) {
    float ph = r1(s) + u_t * (2.0 + r1(s)), n = floor(ph), a = ph - n; s = h1(s ^ (uint(n) * 2654435761u)); float th = r1(s) * 6.28318, rr = sqrt(r1(s)) * u_op.x * 1.04;
    vec2 q = vec2(cos(th), sin(th)) * rr - u_sun.xz / u_sun.y * u_op.z; P = vec3(q.x, 0.0, q.y); if (length(q) > ${f1(POOL.r - 0.3)}) k = 0.0;
    float big = 0.5 + 0.5 * r1(s), life = a * 2.6; len = 0.17 * big * 4.0 * life * (1.0 - life); wide = 0.10 * big * (0.35 + life); if (life > 1.0) k = 0.0; k *= 0.55 * big * (1.0 - life); v_k.y = 1.0 + life;
  } else {
    float v = 11.0 + 5.0 * r1(s), ph = r1(s) + u_t * v / u_span, n = floor(ph); s = h1(s ^ (uint(n) * 2654435761u)); float th = r1(s) * 6.28318, rr = sqrt(r1(s)) * u_op.x;
    vec3 q = vec3(cos(th) * rr, u_op.z, sin(th) * rr); P = q - u_sun * (q.y * r1(s) / u_sun.y); P.y += u_span * (0.5 - (ph - n));
    float o = r1(s); len = v * (0.010 + 0.030 * r1(s) * r1(s)); wide = 0.0012 + 0.0022 * o * o; k = 0.10 + 1.5 * o * o * o;
  }
  k *= sunAt(P + vec3(0.0, len * 0.5, 0.0), 0.12);
  vec3 D = P - u_eye * vec3(1.0, u_flip, 1.0); float d = length(D), c0 = max(dot(D / d, u_sun), 0.0), w = max(wide, 1.05 * u_px * d);
  // A drop throws light on, not back: bright against the light, faint with it at your back. The nearest would be sheets: left out.
  c0 *= c0; k *= (0.14 + 0.5 * c0 + 1.2 * c0 * c0 * c0) * min(1.0, wide / w) * smoothstep(1.5, 5.0, d); if (P.y + len < 0.0) k = 0.0;
  vec3 p = P + vec3(0.0, len * c.y, 0.0) + u_right * w * (c.x - 0.5); p.y = max(p.y, 0.0);
  v_q = c; v_k.x = k; gl_Position = k > 0.0015 ? u_vp * vec4(p.x, p.y * u_flip, p.z, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const RAIN_FINE_F = `#version 300 es
precision highp float; centroid in vec2 v_q; flat in vec2 v_k; uniform vec3 u_col; out vec4 frag;
void main() {
  float x = v_q.x * 2.0 - 1.0, y = v_q.y;
  if (v_k.y > 0.5) { // A crown: a thin wall of water leaning out, in points.
    float r = abs(x) - 0.35 - 0.5 * y, w = exp(-r * r * 60.0) + 0.5 * exp(-x * x * 30.0) * y; frag = vec4(u_col * v_k.x * w * (1.0 - y) * (0.6 + 0.4 * sin(x * 23.0)), 0.0); return;
  }
  frag = vec4(u_col * v_k.x * max(1.0 - x * x, 0.0) * smoothstep(0.0, 0.25, y) * (1.0 - y) * 1.9, 0.0);
}`;

export const GRADE_FINE_F = GRADE_F.replace('void main() {', `uniform mat4 u_was; uniform vec2 u_tan; uniform vec3 u_right, u_up, u_fwd, u_eye; uniform float u_shift, u_open; uniform int u_zero;
/** Where this pixel's point was on the screen a shutter's time ago. */
vec2 smear(vec2 uv, float z) {
  vec2 n = uv * 2.0 - 1.0; vec3 p = u_eye + (u_fwd + u_right * n.x * u_tan.x + u_up * (n.y + u_shift) * u_tan.y) * min(z, 60.0); vec4 h = u_was * vec4(p, 1.0);
  vec2 v = (uv - (h.xy / max(h.w, 0.1) * 0.5 + 0.5)) * u_open; float l = length(v * u_res); return v * min(1.0, 0.022 * u_res.x / max(l, 1e-3));
}
vec3 seen(vec2 uv, float z) {
  vec2 v = smear(uv, z); float l = length(v * u_res); if (l < 0.75) return texture(u_col, uv).rgb;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 s = vec3(0.0); float w = 0.0;
  for (int i = u_zero; i < SMEAR; i++) { float t = (float(i) + j) / float(SMEAR) - 0.5; vec2 q = clamp(uv + v * t, vec2(0.0), vec2(1.0)); float d = lin(textureLod(u_depth, q, 0.0).r), k = d < z * 0.9 ? min(1.0, length(smear(q, d) * u_res) / l + 0.15) : 1.0; vec3 c = texture(u_col, q).rgb; k /= 1.0 + 0.4 * max(c.r, max(c.g, c.b)); s += c * k; w += k; }
  return s / w;
}
void main() {`).replace('texture(u_col, uv).rgb + (s.r', 'seen(uv, z) + (s.r');
