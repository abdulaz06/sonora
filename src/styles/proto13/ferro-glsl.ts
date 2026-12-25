/**
 * Ferro (1.3, D132, D142): shaders of the liquid. One body, given as a flat disc (`u`, its middle under the magnet) and where every point
 * of that disc is now: a lake, a dome, or a ball on a neck, all the same skin (`base`). Spikes stand on it along its normal, one to a place,
 * the places laid like a sunflower's seeds, so nothing ever lines up into a grid. Each place has a mesh of its own, finest at its tip.
 *
 * The metal is satin steel: it has no light of its own, and what you see on it is the hall (ferro-hall.ts), softened by its grain into wide
 * glows that run along every spike. The grain itself shows close up. Black, chrome and tinted are the same with a finer or coarser polish.
 */
import { ENV } from './ferro-hall';

/** Places on the disc, the space between them, and the rows of the texture that holds them. */
export const SITES = 2600, GAP = 0.30, SITE_W = 64, SITE_H = Math.ceil(SITES / 64);
/** Radius of the disc the places cover; the map from a point to the places near it. */
export const DISC = 0.525 * GAP * Math.sqrt(SITES), MAP = 1024;
/** Lamps to a ring of the machine, and places in the walls. */
export const LAMPS = 16;
const f = (x: number): string => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : `${s}.0`; };

/** The body: a point of the disc, and where that is. */
const BODY = `
uniform sampler2D u_site; uniform highp usampler2D u_map;
// x: how far the ball has been drawn up (0 to 1); y: its height; z: the mound; w: how thin its neck is (0: none left).
uniform vec4 u_body; uniform vec4 u_ball; uniform vec2 u_time; uniform vec4 u_ring[6];
const float DISC = ${f(DISC)}, GAP = ${f(GAP)};
struct Base { vec3 p; vec3 n; };
/** The profile it is turned from: how far out and how high, r along the skin. */
vec2 profile(float r) {
  float R = u_ball.x, r0 = 2.0 * R, k = u_body.x;
  // Flat, with a mound over the magnet.
  float m = r / u_ball.y; vec2 flat_ = vec2(r, u_body.z * exp(-m * m));
  if (k <= 0.0) return flat_;
  // The ball (the same area as the disc it was), down to where the neck leaves it; then the neck, flaring out into the lake.
  float neck = u_ball.z, edge = 0.965; vec2 up;
  float a = 2.0 * asin(min(r / r0, 1.0) * edge);
  vec2 ball = vec2(R * sin(a), u_body.y + R * cos(a));
  float s = clamp((r - r0) / u_ball.w, 0.0, 1.0); vec2 at = vec2(R * sin(2.0 * asin(edge)), u_body.y + R * cos(2.0 * asin(edge)));
  if (r < r0) up = ball; else {
    // (A curve that leaves the ball going down and comes to the lake lying flat.)
    float o = r0 + u_ball.w, e1 = 2.0 * asin(edge); vec2 p1 = at + vec2(cos(e1), -sin(e1)) * max((at.x - neck) / -cos(e1), 0.1), p2 = vec2(neck, 0.0), p3 = vec2(o, 0.0); float q = 1.0 - s;
    up = r < o ? q * q * q * at + 3.0 * q * q * s * p1 + 3.0 * q * s * s * p2 + s * s * s * p3 : vec2(r, 0.0);
  }
  return mix(flat_, up, k);
}
/** Waves on the skin: slow swell, and rings running out from the hits (a ring: when it began, how strong, how wide, how fast). */
float waves(vec2 u) {
  float r = length(u), h = 0.0;
  for (int i = 0; i < 6; i++) { vec4 g = u_ring[i]; if (g.y <= 0.0) continue; float t = u_time.x - g.x, d = r - g.w * t; h += g.y * exp(-d * d / (g.z * g.z)) * cos(d / g.z * 2.2) * exp(-t * 0.9); }
  return h + 0.012 * u_time.y * (sin(u.x * 1.7 + u_time.x * 0.9) + sin(u.y * 2.1 - u_time.x * 0.7) + 0.6 * sin((u.x + u.y) * 2.9 + u_time.x * 1.3));
}
Base base(vec2 u) {
  float r = length(u); vec2 e = r > 1e-4 ? u / r : vec2(1.0, 0.0), a = profile(max(r - 0.012, 0.0)), b = profile(r + 0.012), p = profile(r), t = normalize(b - a + vec2(1e-6, 0.0));
  if (r < 0.013) t = vec2(1.0, 0.0);
  Base o; o.p = vec3(e.x * p.x, p.y, e.y * p.x); o.n = vec3(-e.x * t.y, t.x, -e.y * t.y); return o;
}
/** How far the skin stands off its base at u: the spikes of the four places nearest, and the waves. tip: how near a tip (0 to 1). */
float off(vec2 u, uvec4 id, out float tip, out float lit) {
  float h = 0.0; tip = 0.0; lit = 0.0;
  for (int i = 0; i < 4; i++) {
    int k = int(id[i]); if (k >= ${SITES}) continue;
    vec4 s = texelFetch(u_site, ivec2(k & 63, k >> 6), 0); float d = length(u - s.xy) / (GAP * 0.99); if (d >= 1.0) continue;
    // A spike as a magnet draws one: hollow flanks, a point the liquid's skin rounds off, a foot that runs out level.
    float q = 1.0 - sqrt(d * d + 0.0016), w = max(q, 0.0), v = w * w * (0.55 * w + 0.45 * w * w * w); h += s.z * v; tip = max(tip, v * smoothstep(0.02, 0.12, s.z)); lit = max(lit, s.w * w);
  }
  return h + waves(u);
}
uvec4 near(vec2 u) { ivec2 t = ivec2((u / DISC * 0.5 + 0.5) * ${f(MAP)}); if (t.x < 0 || t.y < 0 || t.x >= ${MAP} || t.y >= ${MAP}) return uvec4(65535u); return texelFetch(u_map, t, 0); }
vec3 skin(vec2 u, out float tip, out float lit) { Base b = base(u); return b.p + b.n * off(u, near(u), tip, lit); }
`;

/** A place's mesh (a_p: a point of the unit disc) or the lake beyond the places (gl_InstanceID < 0 never happens: u_lake). */
export const FERRO_V = `#version 300 es
invariant gl_Position;
precision highp float; precision highp int;
layout(location = 0) in vec2 a_p; layout(location = 1) in float a_k;
uniform mat4 u_vp; uniform float u_lake, u_mirror; uniform vec3 u_eye;
out vec2 v_u; out vec3 v_p;
${BODY}
void main() {
  vec2 u; float tip, lit;
  if (u_lake > 0.5) { float r = length(a_p); u = normalize(a_p + vec2(1e-6, 0.0)) * (DISC * 0.985 + 60.0 * r * r * r); vec3 p = vec3(u.x, waves(u) * smoothstep(DISC + 6.0, DISC, length(u)), u.y); v_u = u; v_p = p; }
  else { int k = int(a_k); vec4 s = texelFetch(u_site, ivec2(k & 63, k >> 6), 0); u = s.xy + a_p * GAP * 0.70; v_u = u; v_p = skin(u, tip, lit); }
  vec3 p = v_p; p.y *= u_mirror; gl_Position = u_vp * vec4(p, 1.0);
}`;

/** Only how near it is: the patches overlap, and a pixel's mirroring is worth working out once. */
export const DEPTH_F = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(0.0); }`;

/** Which way the skin faces at u, worked out from its slope there (a tip is rounded off to a pixel, e); X and Y: along it as u.x and u.y grow; n: its base's normal; crest: how high the spikes round it stand. */
const SLOPE = `
vec3 slope(vec2 u, uvec4 id, float e, out vec3 X, out vec3 Y, out vec3 n, out float h, out float tip, out float lit, out float crest) {
  float r = max(length(u), 1e-3); vec2 d = u / r, a = profile(max(r - 0.012, 0.0)), b = profile(r + 0.012), p = profile(r), t = (b - a) / (min(r, 0.012) + 0.012); float mr = length(t); t /= max(mr, 1e-4); if (r < 0.013) t = vec2(1.0, 0.0);
  n = vec3(-d.x * t.y, t.x, -d.y * t.y); h = 0.0; tip = 0.0; lit = 0.0; crest = 0.0; vec2 g = vec2(0.0); float G = GAP * 0.99, round_ = 0.0016 + e * e / (G * G);
  for (int i = 0; i < 4; i++) {
    int k = int(id[i]); if (k >= ${SITES}) continue; vec4 s = texelFetch(u_site, ivec2(k & 63, k >> 6), 0); crest = max(crest, s.z * 0.86); vec2 o = (u - s.xy) / G; float d2 = dot(o, o); if (d2 >= 1.0) continue;
    float l = sqrt(d2 + round_), w = max(1.0 - l, 0.0), w2 = w * w, v = w2 * w * (0.55 + 0.45 * w2); h += s.z * v; g -= s.z * w2 * (1.65 + 2.25 * w2) * o / (l * G); tip = max(tip, v * smoothstep(0.02, 0.12, s.z)); lit = max(lit, s.w * w);
  }
  for (int i = 0; i < 6; i++) { vec4 q = u_ring[i]; if (q.y <= 0.0) continue; float t0 = u_time.x - q.x, x = (r - q.w * t0) / q.z, k = q.y * exp(-x * x - t0 * 0.9), c = cos(2.2 * x), s = sin(2.2 * x); h += k * c; g -= d * k * (2.0 * x * c + 2.2 * s) / q.z; }
  float k1 = 0.012 * u_time.y, c0 = cos((u.x + u.y) * 2.9 + u_time.x * 1.3) * 1.74; g += k1 * vec2(1.7 * cos(u.x * 1.7 + u_time.x * 0.9) + c0, 2.1 * cos(u.y * 2.1 - u_time.x * 0.7) + c0);
  // (On the ball what stands off it is spread wider.)
  float wide = 1.0 + h * u_body.x * step(r, 2.0 * u_ball.x) / u_ball.x; vec3 R = vec3(d.x * t.x, t.y, d.y * t.x) * mr * wide, A = vec3(-d.y, 0.0, d.x) * (r < 0.013 ? mr : p.x / r) * wide;
  X = d.x * R - d.y * A + n * g.x; Y = d.y * R + d.x * A + n * g.y; vec3 N = normalize(cross(Y, X)); X = normalize(X); Y = normalize(Y); return dot(N, n) < 0.0 ? -N : N;
}
`;
/** What the metal is like: how blurred it mirrors (steps of the hall's blurred pictures), how much. */
const METAL = `
uniform vec3 u_metal; uniform float u_f0, u_satin, u_key;
/** What it gives back along R from a point p with the normal N: the hall above, or the hall in the lake below. */
vec3 sees(vec3 p, vec3 R, float lod) {
  // (Soft across the horizon: it mirrors neither only the one nor only the other.)
  float down = smoothstep(0.10, -0.10, R.y); vec3 c = env(p, vec3(R.x, abs(R.y), R.z), lod); return c * mix(1.0, 0.45, down);
}
`;
export const FERRO_F = `#version 300 es
precision highp float; precision highp int;
in vec2 v_u; in vec3 v_p; out vec4 o_col;
uniform vec3 u_eye, u_cool, u_hot; uniform float u_lake, u_px, u_glint, u_mirror; uniform vec2 u_res; uniform sampler2D u_ref, u_grain; uniform float u_refOn; uniform vec4 u_lift;
${BODY}
${SLOPE}
${ENV}
${METAL}
vec4 put(vec3 c) { return vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 1.0); }
vec3 got(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
void main() {
  // (The mirrored picture is of what stands over the lake: its own flat skin would lie in the way of the hall.)
  if (u_mirror < 0.0 && v_p.y < 0.10) discard;
  vec3 V = normalize(v_p - u_eye); float dist = length(v_p - u_eye), px = u_px * dist, tip = 0.0, lit = 0.0, h = 0.0, crest = 0.0; vec3 N, B = vec3(0.0, 1.0, 0.0), X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 0.0, 1.0);
  if (u_lake > 0.5) { float e = max(0.01, px), w = waves(v_u), k = smoothstep(DISC + 6.0, DISC, length(v_u)); N = normalize(vec3(-(waves(v_u + vec2(e, 0.0)) - w) / e * k, 1.0, -(waves(v_u + vec2(0.0, e)) - w) / e * k)); }
  else {
    N = slope(v_u, near(v_u), px, X, Y, B, h, tip, lit, crest);
  }
  float curve = min(length(fwidth(N)), 1.0), flat_ = smoothstep(0.90, 0.985, N.y) * smoothstep(0.4, 0.05, v_p.y);
  // Its grain: fine relief that turns the light by a hair, and patches that are a little more or less polished. It lies on the skin, so it is drawn out along the spikes.
  vec3 gr = texture(u_grain, v_u * 2.3).rgb, g2 = texture(u_grain, v_u.yx * 0.61 + 0.3).rgb; vec2 g = (gr.rg - 0.5) * 0.20 * u_satin; N = normalize(N + (X * g.x + Y * g.y) * (1.0 - 0.7 * flat_)); float rough = (gr.b - 0.5) * 0.5 + (g2.b - 0.5) * 0.9;
  if (dot(N, V) > 0.0) N = normalize(N - 1.02 * dot(N, V) * V);
  // (Right at an outline the mesh is straight where the skin is round: no glare there, or it would show as a row of dots.)
  vec3 R = reflect(V, N); float c = clamp(-dot(N, V), 0.0, 1.0), fr = pow(1.0 - c, 5.0) * (0.3 + 0.7 * smoothstep(0.0, 0.16, c)), F = u_f0 + (1.0 - u_f0) * fr;
  // Curved metal gathers a wide piece of the hall into a pixel.
  float lod = clamp(u_satin * 2.1 + 0.6 + rough * u_satin + log2(1.0 + 24.0 * curve), 0.0, 6.0);
  // What stands round it is in the way low down: there it mirrors its neighbours, and they the hall a second time.
  float room = clamp(crest - h, 0.0, 2.0) / (GAP * 0.62), el = dot(R, B), open = smoothstep(-0.45, 0.35, el - 0.55 * room / sqrt(1.0 + room * room)), deep = 1.0 / (1.0 + 0.9 * room * room);
  #ifdef EASY
  vec3 first = sees(v_p, R, lod * 0.86);
#else
  vec3 first = mix(sees(v_p, R, lod), sees(v_p, R, lod * 0.45), 0.36);
#endif
  vec3 up = normalize(reflect(R, normalize(R - B * el + 1e-4)) + B * 0.35), again = open < 0.98 ? sees(v_p, up, min(lod + 1.6, 6.0)) * (u_f0 * 0.9 + 0.16) * u_metal * deep : vec3(0.0);
  // The ball stands over the lake: whatever looks up into it sees it, dark.
  vec3 C = vec3(0.0, u_lift.x, 0.0) - v_p; float tc = dot(C, R), d2 = dot(C, C) - tc * tc, rr = u_lift.y; if (tc > rr && u_lift.z > 0.01) { float s = u_lift.z * smoothstep(rr * 1.25, rr * 0.70, sqrt(max(d2, 0.0))); first *= 1.0 - 0.94 * s; }
  vec3 L = mix(again, first, open);
  // Where it lies flat it is the lake: the hall upside down in it, drawn out towards you by the grain.
  if (u_refOn > 0.5 && flat_ > 0.01) {
    vec2 uv = gl_FragCoord.xy / u_res + N.xz * vec2(0.05, 0.09) / (1.0 + 0.12 * dist); float top = smoothstep(0.45, 0.85, c), s = u_satin * mix(0.022 + 0.05 * smoothstep(0.0, 0.5, c), 0.017, top); vec3 m = vec3(0.0); float w = 0.0;
    // (Seen flat it is drawn out up and down; from above it is as soft every way.)
    vec2 S = vec2(s * mix(0.10, 0.55, smoothstep(0.3, 0.9, c)), s); for (int i = 0; i < TAPS; i++) { float r = sqrt((float(i) + 0.5) / float(TAPS)), a = float(i) * 2.399963, k = exp(-1.6 * r * r); m += got(textureLod(u_ref, uv + vec2(cos(a), sin(a)) * r * S, REFLOD + mix(1.9, 1.0, top) * u_satin).rgb) * k; w += k; } L = mix(L, m / w, flat_);
  }
  else if (flat_ > 0.01) L = mix(L, 0.55 * (1.0 - 0.9 * smoothstep(0.35, 0.85, c)) * smooth_(onto(normalize(vec3(R.x, R.y * 0.9 + 0.01, R.z))), 1.5), flat_ * 0.8);
  // (From above the ring's lamps are fine lines in it, not a wide smear: it is sharper there, and what is bright in it is held down.)
  float over = flat_ * smoothstep(0.50, 0.88, c); L *= (1.0 + 0.5 * over) / (1.0 + over * 1.3 * max(L.r, max(L.g, L.b)));
  vec3 tint = mix(u_metal, vec3(1.0), fr), col = L * F * tint * mix(u_key, 1.0, flat_);
  // The widest part of its shine: what the whole sky of lamps gives a rough skin.
  col += env(v_p, normalize(N + B * 0.4), 6.0) * tint * (0.05 + 0.10 * tip) * u_satin * deep;
  // A hat sets the tips glinting.
  col += u_cool * u_glint * smoothstep(0.55, 0.95, tip) * pow(max(dot(N, normalize(vec3(0.2, 1.0, 0.1) - V)), 0.0), 40.0) * 1.6;
  // A place that was just struck glows from the lamps' colour in the hollow round it.
  col += u_hot * lit * 0.03 * (1.0 - tip) * open;
  o_col = put(col * exp(-0.006 * dist));
}`;

/** The whole picture. */
export const FULL_V = `#version 300 es
precision highp float; out vec2 v_n; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v_n = p * 2.0 - 1.0; gl_Position = vec4(v_n, 0.0, 1.0); }`;

/** A drop of it, thrown clear: a ball, drawn out along the way it goes. */
export const DROP_V = `#version 300 es
precision highp float; layout(location = 0) in vec3 a_q; layout(location = 1) in vec4 a_at; layout(location = 2) in vec3 a_v;
uniform mat4 u_vp; uniform float u_mirror; out vec3 v_p, v_n;
void main() {
  float s = length(a_v), k = 1.0 + min(s * 0.10, 0.8); vec3 e = s > 1e-3 ? a_v / s : vec3(0.0, 1.0, 0.0), q = a_q; float along = dot(q, e); vec3 side = q - e * along;
  v_p = a_at.xyz + (e * along * k + side / sqrt(k)) * a_at.w; v_n = normalize(e * along / k + side * sqrt(k)); vec3 p = v_p; p.y *= u_mirror; gl_Position = u_vp * vec4(p, 1.0);
}`;
export const DROP_F = `#version 300 es
precision highp float; precision highp int; in vec3 v_p, v_n; out vec4 o_col; uniform vec3 u_eye; uniform float u_mirror;
${ENV}
${METAL}
void main() {
  if (v_p.y < 0.0) discard; vec3 V = normalize(v_p - u_eye), N = normalize(v_n), R = reflect(V, N); float c = clamp(-dot(N, V), 0.0, 1.0), fr = 0.35 * pow(1.0 - c, 5.0), F = u_f0 + (1.0 - u_f0) * fr, lod = u_satin * 3.4 + 0.9 + log2(1.0 + 24.0 * min(length(fwidth(N)), 1.0));
  vec3 L = sees(v_p, R, min(lod, 6.0)) * mix(0.16, 0.62, smoothstep(-0.75, 0.8, N.y)) * F * mix(u_metal, vec3(1.0), fr) * u_key; o_col = vec4(L / (1.0 + max(L.r, max(L.g, L.b))), 1.0);
}`;
