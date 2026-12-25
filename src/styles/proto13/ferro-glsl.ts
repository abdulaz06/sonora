/**
 * Ferro (1.3, D131): shaders. One liquid body, given as a flat disc (`u`, its middle under the magnet) and where every point of that
 * disc is now: a lake, a dome, or a ball on a neck, all the same skin (`base`). Spikes stand on it along its normal, one to a place, the places
 * laid like a sunflower's seeds, so nothing ever lines up into a grid. Each place has a mesh of its own, finest at its tip.
 *
 * The light: a rig of three rings of sixteen lamps overhead, and thirty-two tall tubes round the dark hall. The metal has no colour of its
 * own; what you see on it is the lamps, mirrored in every spike: the tubes down its flanks, the rings at its tip and in the lake.
 */
/** Places on the disc, the space between them, and the rows of the texture that holds them. */
export const SITES = 2600, GAP = 0.30, SITE_W = 64, SITE_H = Math.ceil(SITES / 64);
/** Radius of the disc the places cover; the map from a point to the places near it. */
export const DISC = 0.525 * GAP * Math.sqrt(SITES), MAP = 1024;
/** The rig: how high it hangs, its rings' radii, half their width. */
export const RIG_Y = 7.2, RIG_R = [2.1, 4.3, 6.9], RIG_W = 0.24, LAMPS = 16;
/** The tubes round the hall: how far out they stand, how tall, half their width; two to each place of the light show. */
export const WALL = 15, TUBE_H = 8.5, TUBE_W = 0.24, TUBES = 32;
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
    float o = r0 + u_ball.w; vec2 p1 = vec2(neck, at.y - 0.42 * at.y), p2 = vec2(neck, 0.0), p3 = vec2(o, 0.0); float q = 1.0 - s;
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

/** The rig and the hall, seen from a point along a way. (put: light as it is written down, brighter than white and still between 0 and 1, so that the edges' samples average well.) */
export const HALL = `
vec4 put(vec3 c) { return vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 1.0); }
vec3 got(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
uniform sampler2D u_rig; uniform vec3 u_cool, u_hot, u_ringC, u_dim, u_top;
const float RY = ${f(RIG_Y)};
/** The lamps' light where a ray meets their plane; wide: how blurred (how far the ray spreads over a metre). */
vec3 rig(vec3 o, vec3 d, float wide) {
  if (abs(d.y) < 1e-4) return vec3(0.0); float t = (RY - o.y) / d.y; if (t <= 0.0) return vec3(0.0);
  vec2 q = o.xz + d.xz * t; float r = length(q), a = atan(q.y, q.x) / 6.2831853 + 0.5, w = ${f(RIG_W)}, s = 0.012 + (wide + 0.004) * t; vec3 c = vec3(0.0);
  const vec3 R = vec3(${RIG_R.map(f).join(', ')});
  for (int i = 0; i < 3; i++) {
    float e = abs(r - R[i]), on = smoothstep(w + s, w - s, e) * min(1.0, w / (w + 0.5 * s)), glow = 0.10 * exp(-e * e / 0.5); if (on + glow < 0.004) continue;
    // Sixteen lamps to a ring, a hand's width between them.
    float x = a * 16.0, k = floor(x), fr = x - k, len = 6.2831853 * R[i] / 16.0, gap = 0.045 / len, sg = s / len; float cut = smoothstep(gap - sg, gap + sg, fr) * smoothstep(gap - sg, gap + sg, 1.0 - fr);
    vec4 l = texelFetch(u_rig, ivec2(int(mod(k, 16.0)), i), 0); vec4 l2 = texture(u_rig, vec2(x / 16.0, (float(i) + 0.5) / 4.0));
    // (A panel glows from its middle: at the rim it is a third as bright.)
    float across = min(e / w, 1.0), along = abs(fr * 2.0 - 1.0); on *= (1.12 - 0.76 * across * across) * (1.06 - 0.45 * along * along * along * along);
    c += mix(u_ringC, u_hot, l.y) * l.x * on * mix(cut, 1.0, clamp(sg * 3.0, 0.0, 1.0)) + mix(u_ringC, u_hot, l2.y) * l2.x * glow;
  }
  // (Far off a ring is only a glow.)
  return c * exp(-0.0016 * t * t) * smoothstep(0.0, 0.05, abs(d.y));
}
/** The tubes round the hall, where a ray meets its wall. */
vec3 tubes(vec3 o, vec3 d, float wide) {
  float a = max(dot(d.xz, d.xz), 1e-5), b = dot(o.xz, d.xz), t = (-b + sqrt(max(b * b - a * (dot(o.xz, o.xz) - ${f(WALL * WALL)}), 0.0))) / a, y = o.y + d.y * t; vec2 q = o.xz + d.xz * t;
  float x = (atan(q.y, q.x) / 6.2831853 + 0.5) * ${f(TUBES)}, k = floor(x), slot = ${f(2 * Math.PI * WALL / TUBES)}, e = abs(x - k - 0.5) * slot, s = 0.015 + (wide + 0.003) * t;
  float up = smoothstep(-s - 0.02, s, y) * smoothstep(${f(TUBE_H)} + s, ${f(TUBE_H)} - s, y), on = smoothstep(${f(TUBE_W)} + s, ${f(TUBE_W)} - s, e) * min(1.0, ${f(TUBE_W)} / (${f(TUBE_W)} + 0.5 * s)), glow = 0.045 * exp(-e * e / 0.7) + 0.012;
  vec4 l = texelFetch(u_rig, ivec2(int(mod(floor(k * 0.5), 16.0)), 3), 0), l2 = texture(u_rig, vec2(x / ${f(TUBES)}, 0.875)); float far = smoothstep(0.06, 0.32, s / slot);
  return (mix(u_cool, u_hot, l.y) * l.x * mix(on, ${f(2 * TUBE_W / (2 * Math.PI * WALL / TUBES))}, far) + mix(u_cool, u_hot, l2.y) * l2.x * glow) * up;
}
/** The hall round it: next to nothing, a breath of light low down where the wall is, and a wide soft light under the roof. */
vec3 hall(vec3 o, vec3 d, float wide) {
  float h = d.y; vec3 c = u_dim * (0.012 + 0.05 * exp(-abs(h - 0.02) * 14.0)) + u_top * smoothstep(0.15, 1.0, h);
  return c + rig(o, d, wide) + tubes(o, d, wide);
}
`;

/** Only how near it is: the patches overlap, and a pixel's mirroring is worth working out once. */
export const DEPTH_F = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(0.0); }`;

export const FERRO_F = `#version 300 es
precision highp float; precision highp int;
in vec2 v_u; in vec3 v_p; out vec4 o_col;
uniform vec3 u_eye, u_metal; uniform float u_lake, u_px, u_f0, u_glint, u_mirror, u_key; uniform vec2 u_res; uniform sampler2D u_ref; uniform float u_refOn; uniform vec4 u_lift;
${BODY}
${HALL}
void main() {
  if (u_mirror < 0.0 && v_p.y < -0.02) discard;
  vec3 V = normalize(v_p - u_eye); float dist = length(v_p - u_eye), px = u_px * dist, tip = 0.0, lit = 0.0, h = 0.0, crest = 0.0; vec3 N, B = vec3(0.0, 1.0, 0.0);
  if (u_lake > 0.5) { float e = max(0.01, px), w = waves(v_u), k = smoothstep(DISC + 6.0, DISC, length(v_u)); N = normalize(vec3(-(waves(v_u + vec2(e, 0.0)) - w) / e * k, 1.0, -(waves(v_u + vec2(0.0, e)) - w) / e * k)); }
  else {
    // The skin's own slope, taken over about a pixel: every reflection hangs on it.
    float e = clamp(px * 0.8, 0.0012, 0.02), t, l; uvec4 id = near(v_u); Base b = base(v_u); h = off(v_u, id, tip, lit); vec3 p = b.p + b.n * h;
    Base bx = base(v_u + vec2(e, 0.0)), by = base(v_u + vec2(0.0, e)); vec3 x = bx.p + bx.n * off(v_u + vec2(e, 0.0), id, t, l), y = by.p + by.n * off(v_u + vec2(0.0, e), id, t, l);
    N = normalize(cross(y - p, x - p)); B = b.n; if (dot(N, B) < 0.0) N = -N;
    for (int i = 0; i < 4; i++) { int k = int(id[i]); if (k < ${SITES}) crest = max(crest, texelFetch(u_site, ivec2(k & 63, k >> 6), 0).z * 0.86); }
  }
  if (dot(N, V) > 0.0) N = normalize(N - 1.02 * dot(N, V) * V);
  // (Right at an outline the mesh is straight where the skin is round: no glare there, or it would show as a row of dots.)
  vec3 R = reflect(V, N); float c = clamp(-dot(N, V), 0.0, 1.0), F = u_f0 + (1.0 - u_f0) * pow(1.0 - c, 5.0) * (0.3 + 0.7 * smoothstep(0.0, 0.16, c));
  // Curved metal gathers a wide piece of the hall into a pixel: the lamps' edges soften by as much.
  // (And the lake between the spikes is never quite still.)
  float curve = min(length(fwidth(N)), 1.0), wide = curve * 1.6 + 0.022 * smoothstep(0.97, 0.998, N.y) * smoothstep(0.25, 0.0, v_p.y);
  // What stands round it is in the way low down: there it mirrors its neighbours, and they mirror the lamps a second time.
  float room = clamp(crest - h, 0.0, 2.0) / (GAP * 0.62), el = dot(R, B), open = smoothstep(-0.35, 0.20, el - 0.55 * room / sqrt(1.0 + room * room));
  vec3 up = normalize(reflect(R, normalize(R - B * el + 1e-4)) + B * 0.35), first = open > 0.02 ? hall(v_p, R, wide) : vec3(0.0), again = open < 0.98 ? hall(v_p, up, wide + 0.10) * (u_f0 * 0.85 + 0.12) * u_metal : vec3(0.0);
  // Looking down past the neighbours it sees the lake, and the lamps in that.
  if (R.y < -0.02 && v_p.y > 0.15) { float t = v_p.y / -R.y; vec3 q = v_p + R * t, r2 = vec3(R.x, -R.y, R.z); first = hall(q, r2, wide + 0.02) * (u_f0 + (1.0 - u_f0) * pow(1.0 + R.y, 5.0)); }
  // The ball stands over the lake: whatever looks up into it sees it, dark, its own lamps on it.
  vec3 C = vec3(0.0, u_lift.x, 0.0) - v_p; float tc = dot(C, R), d2 = dot(C, C) - tc * tc, rr = u_lift.y; if (tc > rr && u_lift.z > 0.01) { float s = u_lift.z * smoothstep(rr * 1.02, rr * 0.90, sqrt(max(d2, 0.0))); first = mix(first, first * 0.03 + u_dim * 0.004, s); }
  vec3 L = mix(again, first, open);
  if (u_refOn > 0.5) { vec2 uv = gl_FragCoord.xy / u_res + N.xz * vec2(0.06, 0.10) / (1.0 + 0.2 * dist); vec4 m = texture(u_ref, vec2(uv.x, uv.y)); float k = smoothstep(0.90, 0.985, N.y) * smoothstep(0.4, 0.05, v_p.y) * m.a; L = mix(L, got(m.rgb), k); }
  vec3 tint = mix(u_metal, vec3(1.0), pow(1.0 - c, 5.0)), col = L * F * tint * mix(u_key, 1.0, smoothstep(0.97, 0.995, N.y) * smoothstep(0.3, 0.0, v_p.y));
  // A hat sets the tips glinting.
  col += u_cool * u_glint * smoothstep(0.55, 0.95, tip) * pow(max(dot(N, normalize(vec3(0.2, 1.0, 0.1) - V)), 0.0), 40.0) * 1.6;
  // A place that was just struck glows from the lamps' colour in the hollow round it.
  col += u_hot * lit * 0.035 * (1.0 - tip) * open;
  float fog = exp(-max(dist - 5.0, 0.0) * 0.055); col = mix(u_dim * 0.012, col, fog); o_col = put(col);
}`;

/** The hall behind it all, the lamps themselves in it. */
export const SKY_V = `#version 300 es
precision highp float; out vec2 v_n; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v_n = p * 2.0 - 1.0; gl_Position = vec4(v_n, 0.999999, 1.0); }`;
export const SKY_F = `#version 300 es
precision highp float; precision highp int; in vec2 v_n; out vec4 o_col; uniform vec3 u_eye, u_fwd, u_right, u_up; uniform vec2 u_tan; uniform float u_px, u_mirror;
${HALL}
void main() {
  vec3 d = normalize(u_fwd + u_right * v_n.x * u_tan.x + u_up * v_n.y * u_tan.y), o = u_eye; o_col = put(hall(o, d, 0.0));
}`;

/** A drop of it, thrown clear: a ball, drawn out along the way it goes. */
export const DROP_V = `#version 300 es
precision highp float; layout(location = 0) in vec3 a_q; layout(location = 1) in vec4 a_at; layout(location = 2) in vec3 a_v;
uniform mat4 u_vp; uniform float u_mirror; out vec3 v_p, v_n;
void main() {
  float s = length(a_v), k = 1.0 + min(s * 0.10, 0.8); vec3 e = s > 1e-3 ? a_v / s : vec3(0.0, 1.0, 0.0), q = a_q; float along = dot(q, e); vec3 side = q - e * along;
  v_p = a_at.xyz + (e * along * k + side / sqrt(k)) * a_at.w; v_n = normalize(e * along / k + side * sqrt(k)); vec3 p = v_p; p.y *= u_mirror; gl_Position = u_vp * vec4(p, 1.0);
}`;
export const DROP_F = `#version 300 es
precision highp float; precision highp int; in vec3 v_p, v_n; out vec4 o_col; uniform vec3 u_eye, u_metal; uniform float u_f0, u_mirror;
${HALL}
void main() {
  if (v_p.y < 0.0) discard; vec3 V = normalize(v_p - u_eye), N = normalize(v_n), R = reflect(V, N); float c = clamp(-dot(N, V), 0.0, 1.0), F = u_f0 + (1.0 - u_f0) * pow(1.0 - c, 5.0), w = min(length(fwidth(N)), 1.0) * 1.6;
  vec3 L = R.y > 0.0 ? hall(v_p, R, w) : hall(v_p + R * (v_p.y / max(-R.y, 1e-3)), vec3(R.x, -R.y, R.z), w + 0.02) * 0.5; o_col = put(L * F * mix(u_metal, vec3(1.0), pow(1.0 - c, 5.0)));
}`;
