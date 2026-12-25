/**
 * Fibre's shaders. Every fibre is one texel: where it is and how old (RGBA32F), how it moves and how hot it is (RGBA16F).
 *   SIM    the mass: three bodies that spin and melt into each other, a skin with folds in it, a slow churn, and the hits
 *   SPLAT  every fibre into a grid (its slices side by side in one picture), BLUR: into a real 3D texture
 *   SHADE  for each fibre: how much of the key light, the back light and the open sky gets to it, and how much of it gets to the eye
 *   DRAW   each fibre as a fine thread, bent along the way it came, added up; it shines the way hair does, in a band across its length.
 *          What lies behind the mass was dimmed in SHADE, so nothing needs sorting
 */

/** The grid: so many cells a side, its slices in so many columns; half its size in the world. */
export const GRID = 64, COLS = 8, HALF = 2.6;
const f = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));

export const FULL_V = `#version 300 es
out vec2 v_n; void main() { v_n = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(v_n, 0.0, 1.0); }`;

const HASH = `
uvec4 pcg(uvec4 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return v; }
vec4 hash(ivec2 p, uint s) { return vec4(pcg(uvec4(uint(p.x), uint(p.y), s, 77u)) >> 8u) / 16777216.0; }
/** One in nine is loose: it belongs to the veil round the mass, not to the mass. */
bool looseOf(vec4 h) { return h.y > 0.89; }
float lifeOf(vec4 h, bool loose) { return loose ? 2.5 + 4.5 * h.z : 2.5 + 5.0 * h.z; }`;

export const SIM_F = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D u_pos, u_vel, u_bend; uniform sampler3D u_curl, u_ridge;
/** The bodies: middle and radius; spin (as a vector) and how flat; how fast the middle moves. */
uniform vec4 u_c[3], u_w[3]; uniform vec3 u_cv[3];
uniform vec4 u_time;   // time, step, churn, folds
uniform vec4 u_hold;   // grip, filaments, veil's reach, seed
uniform vec4 u_hit;    // where a kick lands, how hard
uniform vec4 u_burst;  // a drop's force, a snare's, a push on the whole skin, first step
uniform vec4 u_wayA, u_wayB; // the camera's way just ahead: from, how wide; to, how much
layout(location = 0) out vec4 o_pos; layout(location = 1) out vec4 o_vel; layout(location = 2) out vec4 o_bend;
${HASH}
vec3 onBall(vec2 h) { float z = h.x * 2.0 - 1.0, a = h.y * 6.2831853, r = sqrt(max(0.0, 1.0 - z * z)); return vec3(cos(a) * r, sin(a) * r, z); }

/** How far p is outside the skin, which way is out, and how the skin moves there. */
void skin(vec3 p, out float d, out vec3 g, out vec3 u) {
  float s = 1e-30; g = vec3(0.0); u = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    vec3 q = p - u_c[k].xyz; float r = u_c[k].w, sp = length(u_w[k].xyz); vec3 a = u_w[k].xyz / max(sp, 1e-4);
    float al = dot(q, a), flat_ = u_w[k].w; vec3 out_ = q - a * al; float ro = length(out_), l = length(vec2(ro, al * flat_));
    // (At the ends of its axis the skin is sucked in: the eye of a whirl.)
    float eye = exp(-ro * ro / (0.055 * r * r)), x = l - r + 0.50 * r * eye, w = exp(-clamp(x * 7.0, -40.0, 60.0));
    // (With the slope of the eye itself: without it they slid down to its middle and lay there in a heap.)
    vec3 n = (out_ + a * al * flat_ * flat_) / max(l, 1e-3) - out_ * eye / (0.055 * r); g += w * n / max(length(n), 1.0);
    // (It turns faster near the axis, so what lies across is drawn out into spirals.)
    u += w * (cross(u_w[k].xyz, q) * (0.60 + 0.95 * exp(-ro * ro / (0.16 * r * r))) + u_cv[k]); s += w;
  }
  d = -log(s) / 7.0; g /= s; u /= s;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(u_pos, at, 0), W = texelFetch(u_vel, at, 0), h = hash(at, 1u);
  bool loose = looseOf(h); float t = u_time.x, dt = u_time.y, grip = u_hold.x; vec3 p = P.xyz, v = W.xyz; float age = P.w + dt, hot = W.w * exp(-dt / 0.45);

  // Born again on the skin when its time is up (the flow gathers them into bands: without this the mass would drain into those), or when it got lost.
  float life = lifeOf(h, loose);
  if (u_burst.w > 0.5 || age > life || dot(p, p) > 60.0) {
    vec4 n = hash(at, uint(u_hold.w) + uint(t * 60.0)); float pick = n.w; int k = pick < 0.58 ? 0 : pick < 0.84 ? 1 : 2; vec3 dir = onBall(n.xy);
    p = u_c[k].xyz + dir * (u_c[k].w * (0.8 + 0.2 * n.z) + (loose ? u_hold.z * pow(h.x, 2.6) : 0.0)); v = cross(u_w[k].xyz, p - u_c[k].xyz) * 0.7; age = u_burst.w > 0.5 ? life * n.z : 0.0; hot = 0.0;
  }

  float d; vec3 g, u; skin(p, d, g, u);
  vec3 c0 = p * 0.17 + vec3(0.011, 0.017, -0.013) * t, c1 = p * 0.41 + vec3(-0.021, 0.013, 0.019) * t;
  vec4 big = texture(u_curl, c0), mid = texture(u_curl, c1); d += u_time.w * (0.70 * big.a + 0.36 * mid.a);
  // Its own place under the skin, or out in the veil.
  float place = loose ? 0.02 + u_hold.z * pow(h.x, 2.6) : -0.26 * pow(h.x, 1.5);
  vec3 to = u * (loose ? 0.62 : 1.0) + g * (loose ? clamp((place - d) * 1.2, -1.1, 0.16) : clamp((place - d) * 3.2, -0.5, 0.5) + clamp(place - d + (d > place ? 0.3 : -0.3), d > place ? -3.2 : 0.0, d > place ? 0.0 : 1.4)) * grip;
  to += (big.rgb * 0.55 + mid.rgb * 0.30) * u_time.z * (loose ? 1.4 : 0.8);
  // Fibres find each other: they slide together into strands.
  vec4 r1 = texture(u_ridge, p * 0.62 + vec3(0.017, -0.011, 0.023) * t), r2 = texture(u_ridge, p.zxy * 1.45 - vec3(0.013, 0.019, 0.011) * t);
  to -= (r1.rgb * r1.a * 0.60 + r2.rgb * r2.a * 0.26) * u_hold.y;
  float tau = (loose ? 0.32 : 0.13) / max(grip, 0.06); v += (to - v) * (1.0 - exp(-dt / tau)); v *= exp(-dt * 1.15 * (1.0 - grip));

  // The hits: each a push, once.
  if (u_hit.w > 0.0) { vec3 q = p - u_hit.xyz; float w = exp(-dot(q, q) / 0.42) * u_hit.w; v += (g * 2.5 + u * 0.7 + big.rgb * 0.8) * w * (0.45 + 0.9 * h.z); hot = max(hot, w); }
  v += g * u_burst.z * (loose ? 1.3 : 0.7) + (mid.rgb * 1.3 + g * 0.22 + u * 0.7) * u_burst.y * (loose ? 0.65 : 0.32) * h.w;
  if (u_burst.x > 0.0) { vec3 q = p + big.rgb * 0.5; v += (normalize(q + 1e-4) * (0.35 + 1.25 * h.z * h.z) + mid.rgb * 0.55 + u * 0.35) * u_burst.x; hot = 1.0; }
  // They make way for the camera: off to the sides, and round.
  if (u_wayB.w > 0.01) {
    vec3 ab = u_wayB.xyz - u_wayA.xyz, q = p - u_wayA.xyz; q -= ab * clamp(dot(q, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0); float l = length(q), r = u_wayA.w * (0.8 + 0.5 * h.w); vec3 n = q / max(l, 1e-3);
    if (l < r * 1.7) { float w = smoothstep(r * 1.7, r * 0.8, l) * u_wayB.w; v += (n * 26.0 + cross(normalize(ab + 1e-5), n) * 7.0) * w * dt; v -= n * min(dot(v, n), 0.0) * w; if (l < r) p += n * (r - l) * (1.0 - exp(-dt * 11.0)) * u_wayB.w; hot = max(hot, 2.2 * w * h.z * h.z * h.z * h.z * h.z); }
  }
  p += v * dt; o_pos = vec4(p, age); o_vel = vec4(v, hot);
  // How its way bends (smoothed: a hit turns it, it doesn't snap).
  vec3 a = (v - W.xyz) / max(dt, 1e-3); a *= min(1.0, 14.0 / max(length(a), 1e-3)); o_bend = age <= dt ? vec4(0.0) : mix(texelFetch(u_bend, at, 0), vec4(a, 0.0), 1.0 - exp(-dt / 0.07));
}`;

/** Every so-many-th fibre as one point in its cell. */
export const SPLAT_V = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_pos; uniform int u_every, u_wide;
void main() {
  int i = gl_VertexID * u_every; vec3 g = (texelFetch(u_pos, ivec2(i % u_wide, i / u_wide), 0).xyz / ${f(HALF)} * 0.5 + 0.5) * ${f(GRID)};
  gl_PointSize = 1.0; if (any(lessThan(g, vec3(1.5))) || any(greaterThan(g, vec3(${f(GRID - 1.5)})))) { gl_Position = vec4(9.0); return; }
  float z = floor(g.z); vec2 q = floor(g.xy) + 0.5 + vec2(mod(z, ${f(COLS)}), floor(z / ${f(COLS)})) * ${f(GRID)};
  gl_Position = vec4(q / ${f(GRID * COLS)} * 2.0 - 1.0, 0.0, 1.0);
}`;
export const SPLAT_F = `#version 300 es
precision mediump float; uniform float u_k; out vec4 o; void main() { o = vec4(u_k); }`;

export const BLUR_F = `#version 300 es
precision highp float; precision highp int; uniform sampler2D u_t; uniform int u_z; out vec4 o;
float cell(ivec3 c) { if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, ivec3(${GRID})))) return 0.0; return texelFetch(u_t, c.xy + ivec2(c.z % ${COLS}, c.z / ${COLS}) * ${GRID}, 0).r; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); float s = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += cell(ivec3(p + ivec2(i, j), u_z + k)) * float((2 - abs(i)) * (2 - abs(j)) * (2 - abs(k)));
  o = vec4(s / 64.0);
}`;

export const SHADE_F = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D u_pos; uniform sampler3D u_den; uniform vec3 u_eye, u_key, u_back; uniform float u_thick, u_seed; out vec4 o;
${HASH}
float den(vec3 p, float lod) { return textureLod(u_den, p / ${f(2 * HALF)} + 0.5, lod).r; }
/** How much light gets here from that way: what lies between, in longer and longer steps. */
float clear(vec3 p, vec3 dir, float far, float j) {
  float s = 0.05, sum = 0.0, was = 0.0;
  for (int i = 0; i < STEPS; i++) { float x = min(was + s * (0.5 + 0.6 * j), far); sum += den(p + dir * x, i > 3 ? 1.0 : 0.0) * (min(was + s, far) - was); was += s; s *= GROW; if (was >= far) break; }
  return exp(-sum * u_thick);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 P = texelFetch(u_pos, at, 0); vec3 p = P.xyz, e = u_eye - p; float far = length(e), j = hash(at, 5u).x; e /= far;
  if (any(greaterThan(abs(p), vec3(${f(HALF * 2.4)})))) { o = vec4(1.0, 1.0, 1.0, 1.0); return; }
  const float D = ${f((2 * HALF) / GRID)};
  vec3 n = vec3(den(p + vec3(D, 0, 0), 0.0) - den(p - vec3(D, 0, 0), 0.0), den(p + vec3(0, D, 0), 0.0) - den(p - vec3(0, D, 0), 0.0), den(p + vec3(0, 0, D), 0.0) - den(p - vec3(0, 0, D), 0.0));
  float m = length(n), body = m / (m + 0.35 / u_thick); n = -n / max(m, 1e-6);
  float key = clear(p, u_key, 3.4, j) * mix(1.0, 0.18 + 0.82 * max(0.0, dot(n, u_key) * 0.7 + 0.3), body), back = clear(p, u_back, 3.4, j) * mix(0.8, max(0.0, dot(n, u_back) * 0.85 + 0.15), body);
  float open = exp(-den(p + n * 0.22, 2.0) * u_thick * 0.55);
  o = vec4(key, back, open, clear(p, e, far - 0.05, j));
}`;

export const DRAW_V = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
uniform sampler2D u_pos, u_vel, u_bend, u_light; uniform sampler3D u_curl; uniform int u_wide; uniform mat4 u_vp; uniform vec2 u_res;
uniform vec4 u_line;   // width in the world, shutter (s), length at rest, brightness
uniform vec4 u_lens;   // focal length (pixels), pieces to a thread, how much light the camera carries, time
uniform vec3 u_kc, u_bc, u_ac, u_a, u_b, u_hc, u_sc; uniform vec3 u_eye, u_key;
out vec3 v_c; out vec2 v_q;
${HASH}
void main() {
  int i = gl_InstanceID; ivec2 at = ivec2(i % u_wide, i / u_wide); gl_Position = vec4(9.0, 9.0, 9.0, 1.0); v_c = vec3(0.0); v_q = vec2(0.0);
  vec4 L = texelFetch(u_light, at, 0); if (L.a < 0.012) return;
  vec4 P = texelFetch(u_pos, at, 0), W = texelFetch(u_vel, at, 0), h = hash(at, 1u); bool loose = looseOf(h);
  float sp = max(length(W.xyz), 0.05), rest = u_line.z * (0.45 + 1.1 * h.w), len = rest + sp * u_line.y, back = len / sp, s = float(gl_VertexID >> 1) / u_lens.y, tau = back * s;
  // The way it came, bent.
  vec3 B = texelFetch(u_bend, at, 0).xyz; B *= min(1.0, 0.7 * len / max(length(B) * back * back, 1e-4)); vec3 v = W.xyz / max(length(W.xyz), 1e-3) * sp, x = P.xyz - v * tau + 0.5 * B * tau * tau, T = normalize(v - B * tau);
  vec4 a = u_vp * vec4(x, 1.0), b = u_vp * vec4(x - T * len * 0.2, 1.0), m = u_vp * vec4(P.xyz, 1.0); if (a.w < 0.05 || b.w < 0.05 || m.w < 0.05) return;
  vec2 d = (b.xy / b.w - a.xy / a.w) * u_res; float l = length(d); d = l > 1e-3 ? d / l : vec2(1.0, 0.0);
  // As wide as it is, and never under a pixel: then it is fainter instead. It runs out to a point at both ends.
  float want = u_line.x * (0.6 + 0.8 * h.z) * u_lens.x / a.w, wide = max(want, 1.2), near = smoothstep(0.10, 0.45, a.w), k0 = u_line.w * L.a * near * min(want / wide, 1.0) * pow(u_line.z / len, 0.5);
  // (Each comes up out of the dark and goes back into it.)
  k0 *= (loose ? 0.8 : 1.0) * smoothstep(0.0, 0.6, P.w) * smoothstep(0.0, 1.0, lifeOf(h, loose) - P.w); if (k0 < 0.0006) return;
  float side = (gl_VertexID & 1) == 1 ? 1.0 : -1.0; vec2 off = vec2(-d.y, d.x) * side * wide * 0.5 + d * (s * 2.0 - 1.0) * 0.5;
  gl_Position = vec4(a.xy + off / (0.5 * u_res) * a.w, a.zw); v_q = vec2(side, s * 2.0 - 1.0);
  // Its colour: two colours in wide bands, lit by the key, the back light and what is left of the sky; hot where it was hit.
  float band = smoothstep(-0.35, 0.35, texture(u_curl, P.xyz * 0.13 + u_lens.w * 0.009).a + 0.10 * (h.x - 0.5)); vec3 base = mix(u_a, u_b, band);
  // A thread shines like a hair: round it on every side, but only where it lies across the light and the eye. No two lie quite alike.
  vec3 E = normalize(u_eye - x), H = normalize(u_key + E), Tj = normalize(T + (h.xyz - 0.5) * 0.30); float th = dot(Tj, H), tl = dot(T, u_key), g = max(1.0 - th * th, 0.0), dif = sqrt(max(1.0 - tl * tl, 0.0)), shine = pow(g, 70.0), sheen = pow(g, 14.0);
  float near_ = 1.0 / (1.0 + 2.2 * a.w * a.w), own = u_lens.z * near_ * L.a;
  v_c = (mix(base, vec3(1.0), 0.20 * L.r * L.r) * u_kc * L.r * (0.42 * dif + 0.34 * sheen) + u_sc * shine * L.r + base * u_ac * L.b + u_bc * L.g * (0.55 + 0.45 * dif) + u_hc * W.w * (0.35 + 0.65 * L.b) + (base * 0.7 + 1.5 * mix(base, vec3(1.0), 0.35) * (0.3 + 1.4 * h.x * h.x) * pow(max(1.0 - dot(Tj, E) * dot(Tj, E), 0.0), 9.0)) * own) * k0;
}`;
export const DRAW_F = `#version 300 es
precision highp float; in vec3 v_c; in vec2 v_q; out vec4 o; void main() { float x = 1.0 - v_q.x * v_q.x, y = 1.0 - v_q.y * v_q.y; o = vec4(v_c * (0.45 * x + 0.75 * x * x * x) * smoothstep(0.0, 0.45, y), 1.0); }`;

/** Film: a soft shoulder on the strongest of the three colours, so that none of them can run out before the others: a colour keeps its hue, and only the very brightest goes towards white. */
export const SHOW_F = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec3 u_bg; uniform float u_exp, u_k; in vec2 v_n; out vec4 o;
void main() {
  vec3 c = texture(u_t, v_n * 0.5 + 0.5).rgb * u_exp; c += u_bg * exp(-dot(v_n, v_n) * 1.1);
  float m = max(c.r, max(c.g, c.b)), y = 0.92 * (1.0 - 1.0 / ((1.0 + 0.55 * m) * (1.0 + 0.55 * m))); c *= y / max(m, 1e-5); c = mix(c, vec3(y), 0.42 * smoothstep(0.5, 0.95, y));
  o = vec4(clamp(c, 0.0, 1.0) * u_k, 1.0);
}`;
