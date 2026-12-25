/**
 * Obsidian's shaders (1.3, D144): volcanic glass, a studio of lamps, and the light that gets out of the cracks.
 *
 * Glass is only what it mirrors, so the studio is the picture: long soft lamps, worked out exactly where a mirrored look meets them (no
 * picture of them is stored, so they stay sharp however close you come). Broken glass is never flat: each face is a run of shallow bowls
 * (the scars of flakes struck off it) or, inside, one shell with ripples running out from where it was struck, and that bends the lamps
 * into the curves that say "obsidian". Where a mirrored look meets another piece first, it sees that piece (High and Ultra).
 *
 * The heart's light: from the heart, a picture of how far each way is open (the lantern) says for any place whether it is lit. The faces,
 * the floor, the drapes round the studio and the haze between them all ask it, so a crack throws one and the same blade of light through all of them.
 */
export const LAMPS = 6, PIECES = 80;

const SPACE = `
uniform highp sampler2D u_sh, u_face;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 back(vec4 q, vec3 v) { return turn(vec4(-q.xyz, q.w), v); }
/** The nearest piece a look meets; thick: how far the look goes through it (nothing at its outline). */
bool seek(vec3 o, vec3 d, int self, float far, out float T, out vec3 N, out int id, out float thick) {
  thick = 0.0; T = far; id = -1; N = vec3(0.0);
  for (int i = 0; i < COUNT; i++) {
    vec4 a = texelFetch(u_sh, ivec2(i, 0), 0); vec3 c = o - a.xyz; float b = dot(c, d), h = dot(c, c) - b * b; if (i == self || h > a.w * a.w || b > a.w || -b - a.w > T) continue;
    vec4 q = texelFetch(u_sh, ivec2(i, 1), 0), m = texelFetch(u_sh, ivec2(i, 2), 0); vec3 p = back(q, c), r = back(q, d), n = vec3(0.0); float t0 = -1e9, t1 = 1e9; int first = int(m.x), last = first + int(m.y);
    for (int k = first; k < last; k++) { vec4 f = texelFetch(u_face, ivec2(k, 0), 0); float dn = dot(f.xyz, r), e = f.w - dot(f.xyz, p); if (abs(dn) < 1e-5) { if (e < 0.0) t1 = -1e9; } else { float t = e / dn; if (dn < 0.0) { if (t > t0) { t0 = t; n = f.xyz; } } else t1 = min(t1, t); } if (t0 > t1) break; }
    if (t0 <= t1 && t0 > 2e-3 && t0 < T) { T = t0; N = turn(q, n); id = i; thick = t1 - t0; }
  }
  return id >= 0;
}`;
const OCT = `
vec2 oct(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 p = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }
vec3 unoct(vec2 u) { u = u * 2.0 - 1.0; vec3 d = vec3(u.x, 1.0 - abs(u.x) - abs(u.y), u.y); if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return normalize(d); }`;
const NOISE = `
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
/** The lamps, the heart, and what can be seen of the heart from a place. */
const RIG = `
uniform vec4 u_lc[${LAMPS}], u_lu[${LAMPS}], u_lv[${LAMPS}]; uniform vec3 u_white, u_tone, u_glow, u_far, u_wall; uniform float u_sky; uniform vec4 u_heart; uniform highp sampler2D u_lan;
/** The fire's colour a way off: white-hot close to, then its own, then what is left of it far out. */
vec3 ember(float D) { float m = max(u_glow.r, max(u_glow.g, u_glow.b)); return mix(mix(mix(u_glow, vec3(m), 0.72), u_glow, smoothstep(0.15, 1.1, D)), u_far, smoothstep(1.2, 6.5, D)); }
/** What the lamps send along a look r from p; c: how wide the look is (radians). */
vec3 studio(vec3 p, vec3 r, float c) {
  vec3 s = mix(vec3(0.010), u_wall * 0.06, 0.5) * (0.35 + 0.65 * smoothstep(-0.3, 0.9, r.y)) + (0.75 * u_white + 0.25 * u_tone) * u_sky * (0.9 * smoothstep(0.15, 1.0, r.y) + 0.12 * smoothstep(-0.25, 0.25, r.y));
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 U = u_lu[i].xyz, V = u_lv[i].xyz, N = cross(U, V), w = u_lc[i].xyz - p; float dn = dot(r, N), t = dot(w, N) / (abs(dn) < 1e-4 ? 1e-4 : dn); if (t <= 0.0) continue;
    vec3 q = r * t - w; vec2 l2 = vec2(dot(U, U), dot(V, V)), a = abs(vec2(dot(q, U), dot(q, V)) / l2), e = c * t / sqrt(l2) + u_lv[i].w;
    // (A lamp seen by a wide look: the same light, spread. Right in front of one, as the far floor can be, there is none: it would end in a hard line where the floor passes behind it.)
    vec2 m = clamp((1.0 + e - a) / (2.0 * e), 0.0, 1.0); m = m * m * (3.0 - 2.0 * m) * min(vec2(1.0), 1.0 / e); vec2 k = 1.0 - 0.42 * min(a * a, vec2(1.0));
    s += mix(u_white, u_tone, u_lu[i].w) * u_lc[i].w * m.x * m.y * k.x * k.y * smoothstep(0.4, 3.0, t);
  }
  return s;
}
vec3 fires(vec3 p, vec3 r, float c) { vec3 w = u_heart.xyz - p; float b = dot(w, r); if (b <= 0.0) return vec3(0.0); float d = length(w - r * b), e = b * c + 0.03; return mix(u_glow, vec3(max(u_glow.r, max(u_glow.g, u_glow.b))), 0.5) * 2.6 * smoothstep(u_heart.w + e, max(u_heart.w - e, 0.0), d) * min(1.0, u_heart.w / e); }
/** Whether the heart is in sight from p (0 to 1). */
float lit(vec3 p, float bias) {
  vec3 d = p - u_heart.xyz; float L = length(d) - bias; vec2 s = vec2(textureSize(u_lan, 0)), u = oct(d / max(L + bias, 1e-4)) * s - 0.5, f = fract(u); ivec2 i = ivec2(floor(u)), z = ivec2(s) - 1;
  vec4 a = vec4(texelFetch(u_lan, clamp(i, ivec2(0), z), 0).r, texelFetch(u_lan, clamp(i + ivec2(1, 0), ivec2(0), z), 0).r, texelFetch(u_lan, clamp(i + ivec2(0, 1), ivec2(0), z), 0).r, texelFetch(u_lan, clamp(i + ivec2(1, 1), ivec2(0), z), 0).r); a = step(vec4(L), a);
  return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
}
/** The same on a face (G: which way it looks): stood a little off it and looked for five times over, or a face the light only grazes shows the lantern's own steps. */
float shone(vec3 p, vec3 G, float open) {
  vec3 d = p - u_heart.xyz; float D = max(length(d), 1e-3), t = 3.6 / float(textureSize(u_lan, 0).x) * D; vec3 a = cross(d, abs(d.y) < 0.8 * D ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)); a *= t / max(length(a), 1e-4); vec3 b = cross(d / D, a), o = p + G * min(1.6 * t, 0.35 * open);
  return 0.28 * lit(o, 0.03) + 0.18 * (lit(o + a * 1.1 + b * 0.4, 0.03) + lit(o - a * 0.4 + b * 1.1, 0.03) + lit(o - a * 1.1 - b * 0.4, 0.03) + lit(o + a * 0.4 - b * 1.1, 0.03));
}
/** The same for a place outside all of them, softer: lod says how much. */
float way(vec3 d, float lod) { d = normalize(d); vec3 a = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), b = cross(d, a); float s = 1.6 * exp2(lod) / float(textureSize(u_lan, 0).x), w = 0.0; for (int i = 0; i < 8; i++) { float t = float(i) * 0.7854 + 0.3, r = (i & 1) == 0 ? s : 2.1 * s; w += textureLod(u_lan, oct(d + (a * cos(t) + b * sin(t)) * r), lod).g; } return w * 0.125; }`;

export const FULL_V = `#version 300 es
precision highp float; out vec2 v_n;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v_n = p * 2.0 - 1.0; gl_Position = vec4(v_n, 1.0, 1.0); }`;

/** The lantern: how far it is from the heart to the first piece, every way (r); and whether the way is clear (g). */
export const LANTERN_F = `#version 300 es
precision highp float; precision highp int; in vec2 v_n; out vec4 o_col; uniform vec4 u_heart;
${SPACE}${OCT}
void main() { float T, w; vec3 N; int id; bool hit = seek(u_heart.xyz, unoct(v_n * 0.5 + 0.5), -1, 60.0, T, N, id, w); o_col = vec4(T, hit ? 0.0 : 1.0, 0.0, 1.0); }`;

export const PIECE_V = `#version 300 es
invariant gl_Position; precision highp float; precision highp int;
layout(location = 0) in vec3 a_p; layout(location = 1) in vec3 a_n; layout(location = 2) in vec4 a_k;
uniform mat4 u_vp; uniform float u_mirror; uniform vec3 u_grow;
out vec3 v_p, v_n, v_o; out vec2 v_e; flat out ivec2 v_k;
${SPACE.split('/** The nearest')[0]}
void main() {
  int k = int(a_k.x); vec4 a = texelFetch(u_sh, ivec2(k, 0), 0), q = texelFetch(u_sh, ivec2(k, 1), 0);
  v_p = a.xyz + turn(q, a_p * u_grow); v_n = a_n; v_o = a_p; v_e = a_k.zw; v_k = ivec2(k, int(a_k.y)); vec3 p = v_p; p.y *= u_mirror; gl_Position = u_vp * vec4(p, 1.0);
}`;
export const DEPTH_F = `#version 300 es
precision highp float; void main() {}`;

export const PIECE_F = `#version 300 es
precision highp float; precision highp int; in vec3 v_p, v_n, v_o; in vec2 v_e; flat in ivec2 v_k; out vec4 o_col;
uniform vec3 u_eye, u_sigma, u_pal[4]; uniform float u_px, u_mirror, u_sheen, u_glint;
${SPACE}${OCT}${NOISE}${RIG}
/** How glass breaks: the slope of the face at p (in the piece's own space), n its plane; s: where it was struck, m: its make-up. */
vec3 struck(vec3 p, vec3 n, vec4 s, vec4 m, float px, out float ridge) {
  vec3 t = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), b = cross(n, t); vec2 u = vec2(dot(p, t), dot(p, b)), S = vec2(dot(s.xyz, t), dot(s.xyz, b)), g = vec2(0.0); ridge = 0.0; float R = m.w, seed = m.z;
  vec2 from = S; float big = 1.0;
  if (s.w < 0.5) {
    // The stone's skin: flakes have been struck off it, each leaving a shallow bowl; where two meet there is a ridge.
    float a1 = 1e9, a2 = 1e9; vec2 g1 = vec2(0.0), g2 = vec2(0.0);
    for (int i = 0; i < 7; i++) { float q = seed + float(i) * 7.31; vec2 c = (vec2(h1(q), h1(q + 1.7)) * 2.0 - 1.0) * R * 0.60, d = u - c; float k = 0.13 + 0.24 * h1(q + 3.1), h = k * dot(d, d) - 0.035 * h1(q + 5.3); if (h < a1) { a2 = a1; g2 = g1; a1 = h; g1 = 2.0 * k * d; from = c + normalize(vec2(h1(q + 8.9), h1(q + 9.7)) - 0.5) * 0.42; } else if (h < a2) { a2 = h; g2 = 2.0 * k * d; } }
    float w = (a2 - a1) / max(length(g1 - g2), 1e-3); g = mix(g1, g2, 0.5 * smoothstep(1.6 * px + 0.004, 0.0, w)); ridge = smoothstep(2.0 * px + 0.006, 0.0, w); big = 0.34;
  }
  // Ripples, running out from the blow, wider apart as they go, a few together and then none, as the crack slowed and sped up (all over a face they look like a zebra); and a swelling just under it.
  vec2 d = u - from; float r = length(d) + 1e-4; vec2 e = d / r; float q = r + 0.030 * noise(p * 6.0 + seed) + 0.010 * noise(p * 21.0), ph = 62.0 * m.y * pow(q, 0.80), f = 62.0 * m.y * 0.8 * pow(q, -0.20), keep = smoothstep(1.4, 0.35, f * px), few = s.w < 0.5 ? 1.0 : 0.10 + 0.72 * smoothstep(0.46, 0.80, noise(vec3(r * 5.0 + seed, e * 1.1))), am = 0.058 * m.x * big * few * keep * smoothstep(0.02, 0.22, r) * (0.25 + 0.75 * noise(p * 2.7 + seed * 1.3));
  g += e * (am * (sin(ph) + 0.35 * sin(ph * 2.3 + 1.0)) + 0.30 * m.x * (smoothstep(0.0, 0.16, r) * exp(-r * 5.0) * 1.6 + (s.w < 0.5 ? 0.0 : 0.55 * (r / R - 0.45))));
  // Hackles: fine lines along the way the crack ran, toward its end.
  float an = atan(d.y, d.x), hk = noise(vec3(an * 46.0, r * 1.5, seed)) - noise(vec3(an * 46.0 + 0.6, r * 1.5, seed)); g += vec2(-e.y, e.x) * hk * 0.16 * smoothstep(0.35, 1.0, r / R) * smoothstep(0.012, 0.003, px) * (s.w < 0.5 ? 0.35 : 1.0);
  return t * g.x + b * g.y;
}
vec3 palette(float t) { t = fract(t) * 4.0; int i = int(t); float f = smoothstep(0.15, 0.85, t - float(i)); return mix(u_pal[i], u_pal[(i + 1) & 3], f); }
/** The heart's light on a face: straight on it, and handed on between the walls of a crack. */
vec3 warmth(vec3 p, vec3 N, float deep, float open, float l) { vec3 L = u_heart.xyz - p; float D2 = dot(L, L), D = sqrt(D2); return ember(D) * (0.0065 * l * pow(max(dot(N, L / D), 0.0), 1.5) / (D2 + 0.10) + smoothstep(0.0, 0.05, deep) * 0.17 * exp(-D / (0.10 + 0.9 * open)) * smoothstep(0.0, 0.05, open) * exp(-open * 3.5)); }
void main() {
  vec4 q = texelFetch(u_sh, ivec2(v_k.x, 1), 0), m2 = texelFetch(u_sh, ivec2(v_k.x, 2), 0), md = texelFetch(u_sh, ivec2(v_k.x, 3), 0), fp = texelFetch(u_face, ivec2(v_k.y, 0), 0), fs = texelFetch(u_face, ivec2(v_k.y, 1), 0), fm = texelFetch(u_face, ivec2(v_k.y, 2), 0);
  vec3 V = u_eye - v_p; float dist = length(V); V /= dist; float px = dist * u_px, ridge = 0.0, edge = v_e.y; vec3 n;
  if (edge < 0.5) n = normalize(fp.xyz - struck(v_o, fp.xyz, fs, fm, px, ridge));
  else { n = normalize(v_n); vec3 c = v_o * 46.0; n = normalize(n + (vec3(noise(c), noise(c + 9.1), noise(c + 17.3)) - 0.5) * 0.45 * smoothstep(0.0045, 0.0015, px)); }
  vec3 N = turn(q, n), G = turn(q, edge < 0.5 ? fp.xyz : normalize(v_n)); float nv = dot(N, V); if (nv < 0.02) { N = normalize(N + V * (0.02 - nv)); nv = 0.02; }
  float bend = min(length(fwidth(n)), 0.8), rough = 0.006 + 0.030 * noise(v_o * 3.1 + 4.0) * noise(v_o * 13.0) + 0.10 * edge + 0.05 * ridge + (fs.w < 0.5 ? 0.0 : 0.030), c = rough + 0.8 * bend, F = 0.045 + 0.955 * pow(max(1.0 - nv, 0.0), 5.0);
  // (deep: on a sliver of a face, seen edge on, a value may be read from outside it and lie far below nothing; exp() of that is infinite, and the bloom spreads one such pixel over the whole picture: scripts/blinks.mjs.)
  vec3 R = reflect(-V, N); float rg = dot(R, G); if (rg < 0.0) R = normalize(R - G * rg * 1.02); float open = m2.z, deep = max(v_e.x, 0.0), li = shone(v_p, G, open); vec3 see;
#ifdef TRACE
  float T, thick; vec3 hn; int id; see = studio(v_p, R, c) + fires(v_p, R, c);
  if (deep > 0.004 || open > 0.2) { if (seek(v_p + G * 2e-3, R, v_k.x, 12.0, T, hn, id, thick)) { vec3 hp = v_p + R * T, hr = reflect(R, hn); float hf = 0.06 + 0.94 * pow(max(1.0 - max(dot(-R, hn), 0.0), 0.0), 5.0), ho = texelFetch(u_sh, ivec2(id, 2), 0).z; see = mix(see, studio(hp, hr, 0.10) * hf * (ho > 0.12 ? 1.0 : 0.35) + warmth(hp, hn, 0.1, ho, lit(hp, 0.03)) * 1.6, clamp(thick / (0.012 + 5.0 * T * c), 0.0, 1.0)); } }
#else
  // (Down in a crack little of the studio is left to see.)
  float shut = exp(-deep / (0.03 + 1.3 * open)); see = studio(v_p, R, c) * shut + fires(v_p, R, c) * li;
#endif
  float airy = exp(-deep / (0.05 + 1.6 * open)); vec3 wide = studio(v_p, R, 0.50) * airy, col = see * F + wide * 0.045;
  // The glass's own colour: thin layers, laid down as it flowed, that shine where the light is wide.
  vec3 st = v_o + md.xyz; float band = st.y * 1.15 + st.x * 0.55 + 0.55 * noise(st * 1.6 + 3.0) + 0.18 * noise(st * 5.0), wave = 0.5 + 0.5 * sin(band * 23.0), ln = wave * wave * 0.8 + 0.2; col += palette(band * 0.9 + 0.25 * nv) * wide * ln * u_sheen * (0.35 + 0.65 * nv);
  col += warmth(v_p, N, deep, open, li) * (1.0 + 5.0 * edge) + fires(v_p, R, 0.42) * li * (0.10 + F) + u_glow * 0.05 * m2.w * smoothstep(0.0, 0.08, deep);
#ifdef GLASS
  // (What comes through it. In clear glass the lamps behind would burn it out: there they are held back.)
  { vec3 r = refract(-V, N, 0.667), o = back(q, v_p - texelFetch(u_sh, ivec2(v_k.x, 0), 0).xyz), d = back(q, r), xn = -d; float t = 9.0; int first = int(m2.x), last = first + int(m2.y);
    for (int k = first; k < last; k++) { vec4 f = texelFetch(u_face, ivec2(k, 0), 0); float dn = dot(f.xyz, d); if (dn > 1e-4) { float x = max((f.w - dot(f.xyz, o)) / dn, 0.0); if (x < t) { t = x; xn = f.xyz; } } }
    vec3 T3 = exp(-u_sigma * t); if (max(T3.x, max(T3.y, T3.z)) > 0.004) { vec3 wn = turn(q, xn), x = v_p + r * t, y = refract(r, -wn, 1.5); if (dot(y, y) < 0.1) y = reflect(r, -wn); vec3 L = u_heart.xyz - x; float D2 = dot(L, L), lx = shone(x, wn, open); float a2 = exp(-max(deep, 0.0) / (0.05 + 1.6 * open)); col += (1.0 - F) * T3 * (studio(x, y, 0.06 + 0.10 * t) * mix(1.0, a2, 0.6) * (0.8 - 0.66 * exp(-0.30 * min(u_sigma.r, min(u_sigma.g, u_sigma.b)))) + fires(x, y, 0.08) * lx + ember(sqrt(D2)) * 0.16 * lx * (0.3 + 0.7 * max(dot(wn, L) / sqrt(D2), 0.0)) / (D2 + 0.10)); } }
#endif
  // (A worn edge thinner than a dot of the screen would come out as a dotted line: it fades instead.)
  if (edge > 0.5) col *= 0.12 + 0.88 * smoothstep(1.1, 0.30, length(fwidth(v_n)));
  col *= 1.0 + u_glint * edge * 3.0; float mx = max(col.r, max(col.g, col.b)); o_col = vec4(u_mirror < 0.0 ? min(col, vec3(40.0)) : col / (1.0 + mx), 1.0);
}`;

export const HEART_F = `#version 300 es
precision highp float; precision highp int; in vec3 v_p, v_n, v_o; in vec2 v_e; flat in ivec2 v_k; out vec4 o_col; uniform vec3 u_eye, u_glow; uniform float u_mirror, u_time;
${SPACE.split('/** The nearest')[0]}${NOISE}
// Glass on the point of melting: brightest where you look straight into it, a cooler skin with the heat showing through its cracks.
void main() {
  vec4 q = texelFetch(u_sh, ivec2(v_k.x, 1), 0); vec3 V = normalize(u_eye - v_p), N = turn(q, normalize(v_n)); float nv = max(dot(N, V), 0.0), c = noise(v_o * 15.0 + u_time * 0.10) * 0.65 + noise(v_o * 37.0 - u_time * 0.07) * 0.35, crust = smoothstep(0.40, 0.62, c), seam = smoothstep(0.10, 0.0, abs(c - 0.47));
  float h = mix(1.0, 0.10, crust) * (0.12 + 1.3 * nv * nv * nv) + 0.7 * seam * (0.3 + 0.7 * nv) + 0.9 * v_e.y; vec3 g = u_glow * h * 1.5; float l = dot(g, vec3(0.3, 0.5, 0.2)); g = mix(g, vec3(l), smoothstep(1.2, 7.0, l) * 0.6);
  float mx = max(g.r, max(g.g, g.b)); o_col = vec4(u_mirror < 0.0 ? g : g / (1.0 + mx), 1.0);
}`;

/** Splinters: thrown by a blow, they slow down in the air and hang there, turning. */
export const CHIP_V = `#version 300 es
precision highp float; precision highp int; layout(location = 0) in vec3 a_p; layout(location = 1) in vec4 a_i; layout(location = 2) in vec4 a_j;
uniform mat4 u_vp; uniform float u_mirror, u_time; uniform vec4 u_blow[6], u_blowDir[6], u_heart; out vec3 v_p; flat out float v_s;
void main() {
  int k = int(a_i.w); vec4 b = u_blow[k], w = u_blowDir[k]; float t = u_time - b.x, life = 3.6 + 2.0 * a_j.w; v_s = a_j.w; if (t < 0.0 || t > life || a_j.w * 0.999 > b.z) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); v_p = vec3(0.0); return; }
  vec3 d = normalize(a_i.xyz + w.xyz * w.w); float sp = b.y * (0.35 + 1.1 * a_j.x), size = (0.010 + 0.040 * a_j.y * a_j.y * a_j.y) * smoothstep(life, life - 1.0, t) * smoothstep(0.0, 0.05, t);
  vec3 c = u_heart.xyz + d * (0.75 + 0.35 * a_j.z + sp * (1.0 - exp(-t * 3.2)) / 3.2 * 3.0 + 0.05 * t); c.y -= 0.045 * t * t; c.y = max(c.y, 0.02);
  float a = t * (0.6 + 3.0 * a_j.x) * exp(-t * 0.25) + a_j.z * 40.0; vec3 x = normalize(vec3(a_j.x, a_j.z, a_j.y) - 0.45); vec3 p = a_p * size * vec3(1.0, 1.0, 2.0 + 2.0 * a_j.z); p = p * cos(a) + cross(x, p) * sin(a) + x * dot(x, p) * (1.0 - cos(a));
  v_p = c + p; vec3 y = v_p; y.y *= u_mirror; gl_Position = u_vp * vec4(y, 1.0);
}`;
export const CHIP_F = `#version 300 es
precision highp float; precision highp int; in vec3 v_p; flat in float v_s; out vec4 o_col; uniform vec3 u_eye; uniform float u_mirror, u_glint;
${OCT}${RIG}
void main() {
  vec3 V = normalize(u_eye - v_p), N = cross(dFdx(v_p), dFdy(v_p)); N /= max(length(N), 1e-12); if (dot(N, V) < 0.0) N = -N; float F = 0.05 + 0.95 * pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 5.0); vec3 R = reflect(-V, N), L = u_heart.xyz - v_p; float D2 = dot(L, L);
  vec3 c = (studio(v_p, R, 0.10) + fires(v_p, R, 0.06)) * F * (1.6 + 4.0 * u_glint) + ember(sqrt(D2)) * 0.10 * lit(v_p, 0.02) * (0.35 + 0.65 * abs(dot(N, L)) / sqrt(D2)) / (D2 + 0.2); float mx = max(c.r, max(c.g, c.b)); o_col = vec4(u_mirror < 0.0 ? c : c / (1.0 + mx), 1.0);
}`;

/** The floor (black glass, polished, not quite flat) and the drapes far round it. */
export const STAGE_F = `#version 300 es
precision highp float; precision highp int; in vec2 v_n; out vec4 o_col;
uniform vec3 u_eye, u_fwd, u_right, u_up; uniform vec2 u_tan, u_res; uniform sampler2D u_ref; uniform float u_px, u_refOn, u_levels;
${OCT}${NOISE}${RIG}
const float WALL = 17.0;
/** Black velvet in folds, all round: the heart's light lands on it. */
vec3 drapes(vec3 o, vec3 d) {
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - WALL * WALL, t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-4); vec3 p = o + d * t; if (p.y > 16.0 || a < 1e-4) return vec3(0.0);
  float az = atan(p.z, p.x), f = az * 62.0 + 0.9 * sin(az * 17.0) + 0.5 * sin(az * 5.0 + p.y * 0.15), fold = 0.5 + 0.5 * sin(f), sl = cos(f); vec3 L = u_heart.xyz - p; float D2 = dot(L, L);
  vec3 n = normalize(vec3(-p.x, 0.0, -p.z)); vec3 tn = vec3(-n.z, 0.0, n.x); n = normalize(n + tn * sl * 0.9); float l = way(-L, 1.0) * max(dot(n, L) / sqrt(D2), 0.0);
  vec3 s = u_far * l * 3.2 / D2 * (0.35 + 0.65 * fold); 
  // (And a little light from below, close to the cloth.)
  s += u_wall * (0.012 + 0.10 * exp(-p.y * 0.55)) * (0.25 + 0.75 * fold) * (0.6 + 0.4 * max(dot(n, normalize(vec3(-p.x, 0.0, -p.z))), 0.0)); return s * smoothstep(16.0, 6.0, p.y);
}
void main() {
  vec3 d = normalize(u_fwd + u_right * v_n.x * u_tan.x + u_up * v_n.y * u_tan.y), col; float t = d.y < -1e-4 ? -u_eye.y / d.y : 1e9; vec3 p = u_eye + d * t;
  if (t > 1e8 || dot(p.xz, p.xz) > WALL * WALL) col = drapes(u_eye, d);
  else {
    float px = t * u_px / max(-d.y, 0.05); vec3 N = normalize(vec3((noise(vec3(p.xz * 0.7, 1.0)) - 0.5) * 0.010, 1.0, (noise(vec3(p.xz * 0.7, 7.0)) - 0.5) * 0.010)), R = reflect(d, N); float nv = max(-d.y, 0.02), F = 0.05 + 0.95 * pow(max(1.0 - nv, 0.0), 5.0), sm = noise(vec3(p.xz * 1.9, 3.0)) * noise(vec3(p.xz * 0.5, 5.0));
    vec4 r = u_refOn > 0.5 ? textureLod(u_ref, gl_FragCoord.xy / u_res + N.xz * 0.6, u_levels + 1.4 * sm) : vec4(0.0); vec3 bg = drapes(p, R) + studio(p, R, 0.55) * 0.12 * smoothstep(7.0, 2.5, length(p.xz)); col = (r.rgb + bg * (1.0 - min(r.a, 1.0))) * F * 1.15;
    vec3 L = u_heart.xyz - p; float D2 = dot(L, L); col += ember(sqrt(D2)) * way(-L, 0.5 + 0.12 * sqrt(D2)) * 0.26 * (L.y / sqrt(D2)) / (D2 + 0.3) * (0.8 + 0.4 * noise(vec3(p.xz * 23.0, 2.0)) * mix(1.0, 0.0, smoothstep(0.02, 0.08, px)));
  }
  float mx = max(col.r, max(col.g, col.b)); o_col = vec4(col / (1.0 + mx), 1.0);
}`;

/** The haze: where the heart's light gets through it, seen along each look as far as the picture goes. */
export const HAZE_F = `#version 300 es
precision highp float; precision highp int; in vec2 v_n; out vec4 o_col;
uniform vec3 u_eye, u_fwd, u_right, u_up; uniform vec2 u_tan; uniform highp sampler2D u_depth; uniform vec2 u_clip; uniform float u_time;
${OCT}${NOISE}${RIG}
const float REACH = 9.0;
vec3 march(vec3 o, vec3 d, float far, int n, float j) {
  vec3 w = o - u_heart.xyz; float b = dot(w, d), c = dot(w, w) - REACH * REACH, h = b * b - c; if (h <= 0.0) return vec3(0.0); h = sqrt(h); float a = max(-b - h, 0.0), z = min(-b + h, far); if (z <= a) return vec3(0.0);
  // (More looks near the heart, where the light is.)
  float m = clamp(-b, a, z), D = max(sqrt(max(dot(w, w) - b * b, 0.0)), 0.12), t0 = atan((a - m) / D), t1 = atan((z - m) / D), dt = (t1 - t0) / float(n); vec3 s = vec3(0.0);
  for (int i = 0; i < n; i++) { float u = t0 + (float(i) + j) * dt, t = m + D * tan(u), k = cos(u); vec3 x = o + d * t, e = x - u_heart.xyz; float r2 = dot(e, e), l = lit(x, 0.0); if (l <= 0.0) continue; float v = 0.45 + 1.1 * noise(x * 1.1 + vec3(u_time * 0.05, -u_time * 0.03, 0.0)) * noise(x * 2.9 - vec3(0.0, u_time * 0.06, 0.0)) * 1.6; s += ember(sqrt(r2)) * l * v * D / (k * k) * dt / (r2 + 0.16) * smoothstep(REACH, REACH * 0.4, sqrt(r2)); }
  return s;
}
void main() {
  vec3 q = u_fwd + u_right * v_n.x * u_tan.x + u_up * v_n.y * u_tan.y, d = normalize(q); float z = texture(u_depth, v_n * 0.5 + 0.5).r * 2.0 - 1.0, far = 2.0 * u_clip.x * u_clip.y / (u_clip.y + u_clip.x - z * (u_clip.y - u_clip.x)) * length(q), fl = d.y < -1e-4 ? -u_eye.y / d.y : 1e9;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), jj = j; vec3 s = march(u_eye, d, min(far, fl), STEPS, j);
#ifdef MIRROR
  if (fl < far) { float nv = -d.y; s += march(u_eye + d * fl, vec3(d.x, -d.y, d.z), 12.0, STEPS / 2, j) * (0.05 + 0.95 * pow(max(1.0 - nv, 0.0), 5.0)); }
#endif
  o_col = vec4(s, 1.0);
}`;
export const SOFT_F = `#version 300 es
precision highp float; in vec2 v_n; out vec4 o_col; uniform sampler2D u_t; uniform vec2 u_d;
void main() { vec2 u = v_n * 0.5 + 0.5; vec3 c = texture(u_t, u).rgb * 0.30; c += (texture(u_t, u + u_d * 1.35).rgb + texture(u_t, u - u_d * 1.35).rgb) * 0.25; c += (texture(u_t, u + u_d * 3.2).rgb + texture(u_t, u - u_d * 3.2).rgb) * 0.10; o_col = vec4(c, 1.0); }`;
export const SHOW_F = `#version 300 es
precision highp float; uniform sampler2D u_t, u_haze; uniform float u_k; in vec2 v_n; out vec4 o_col;
// (The samples were averaged as they will look, not as they are: a lamp's edge stays smooth. The haze has a ceiling: however hot the heart, the dark between the pieces stays.)
void main() { vec2 u = v_n * 0.5 + 0.5; vec3 c = texture(u_t, u).rgb; c = c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02) ; vec3 h = texture(u_haze, u).rgb * u_k; c += h / (1.0 + 1.7 * max(h.r, max(h.g, h.b))); o_col = vec4(c, 1.0); }`;
