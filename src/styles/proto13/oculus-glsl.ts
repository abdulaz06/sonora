/**
 * Oculus (1.3): shaders. The rooms are grey; every light is a colour times one number, so a palette can only ever touch
 * the light.
 *
 *   MESH    concrete and stone: baked bounce light (light maps), the live sun and second light with shadow maps, the
 *           water's light thrown back up on the walls, corners that catch the light
 *   WATER   the room's mirror image, bent by ripples as far as the thing it shows is away; the lit pool floor under it
 *   SHAFT   beams: each opening's beam is a prism along the sun, so its stretch of a ray is exact; haze exists nowhere else
 *   NET     the ripples' lens pattern (caustics), a tile, animated
 *   BRIGHT  what blooms;  GRADE  beams + bloom + film curve (display-referred: the app's own tonemap stays off)
 *   DEPTH / SKY   depth only; the sky in the openings
 */
export const RINGS = 3;
export const MAXP = 6;
export const GROUPS = 6;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2DShadow u_sm, u_csm;
uniform mat4 u_sunVP, u_cutVP;
uniform vec3 u_sun, u_eye, u_sunCol, u_skyCol, u_cutCol, u_cut, u_cutC, u_cutN, u_cutU, u_cutV;
uniform vec4 u_ring[${RINGS}];
uniform int u_zero;
// The sun's shadow map is fitted to the openings: outside it no sun can fall.
float sun1(vec3 p) { vec3 s = (u_sunVP * vec4(p, 1.0)).xyz; return max(abs(s.x), abs(s.y)) > 0.999 ? 0.0 : texture(u_sm, s * 0.5 + 0.5); }
// The second light: a beam from one slit in a wall.
float cut1(vec3 p) {
  float t = dot(u_cutC - p, u_cutN) / dot(u_cut, u_cutN); if (t <= 0.02) return 0.0;
  vec3 q = p + u_cut * t - u_cutC; vec2 k = abs(vec2(dot(q, u_cutU), dot(q, u_cutV))); float b = 0.03 + 0.012 * t;
  if (max(k.x, k.y) > 1.0) return 0.0;
  vec3 s = (u_cutVP * vec4(p, 1.0)).xyz;
  return smoothstep(1.0, 1.0 - b, k.x) * smoothstep(1.0, 1.0 - b * 0.12, k.y) * texture(u_csm, s * 0.5 + 0.5);
}
float p5(float x) { x = clamp(1.0 - x, 0.0, 1.0); float y = x * x; return y * y * x; }
#ifdef TAPS
// How much of the sun's disc is seen, over a disc of the shadow map: eight looks just outside its rim first, and only where they
// disagree (the soft edge) as many more as it takes to make that edge smooth.
float sun1(vec3 p);
float sunDisc(vec3 o, vec3 U, vec3 W, float rad, float a0, int n) {
  float s = 0.0;
#if TAPS > 8
  for (int i = 0; i < 8; i++) { float a = a0 + float(i) * 0.785398, r = rad * 1.15; s += sun1(o + U * cos(a) * r + W * sin(a) * r); }
  if (s < 0.004) return 0.0; if (s > 7.996) return 1.0;
  s = 0.0;
#endif
  for (int i = 0; i < n; i++) { float a = a0 + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / float(n)) * rad; s += sun1(o + U * cos(a) * r + W * sin(a) * r); }
  return s / float(n);
}
#endif
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float phase(float c) { float g = 0.45, g2 = g * g; return mix(0.0796, 0.0796 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5), 0.65); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Rings on the water: (x, z, age, strength). Slope of the surface; w: its curvature (what focuses light).
vec3 rings(vec2 p) {
  vec3 o = vec3(0.0);
  for (int i = u_zero; i < ${RINGS}; i++) {
    vec4 g = u_ring[i]; if (g.w <= 0.0) continue;
    vec2 d = p - g.xy; float r = length(d) + 1e-3, w = 0.42 + 0.16 * g.z, x = (r - 0.2 - 1.75 * g.z) / w; if (abs(x) > 3.0) continue;
    float e = exp(-x * x) * g.w * exp(-g.z / 2.1) * smoothstep(0.0, 0.3, g.z) / sqrt(1.0 + 0.35 * r), k = 9.0 / (1.0 + 0.12 * g.z), a = k * x * w;
    o.xy += d / r * (cos(a) * e); o.z -= sin(a) * e;
  }
  return o;
}
`;
export const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;

/** a_p place, a_n normal (to the room), a_t texture tangent + side, a_uv metres, a_lm light map, a_e distance to each free corner, a_m material and mover. */
export const MESH_V = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_p; layout(location = 1) in vec3 a_n; layout(location = 2) in vec4 a_t; layout(location = 3) in vec2 a_uv;
layout(location = 4) in vec2 a_lm; layout(location = 5) in vec4 a_e; layout(location = 6) in vec2 a_m;
uniform mat4 u_vp; uniform float u_flip; uniform vec3 u_move[${GROUPS}];
invariant gl_Position;
centroid out vec3 v_p; out vec3 v_n; out vec4 v_t; centroid out vec2 v_uv; centroid out vec2 v_lm; centroid out vec4 v_e; flat out float v_m;
void main() {
  vec3 p = a_p + u_move[int(a_m.y + 0.5)];
  v_p = p; v_n = a_n; v_t = a_t; v_uv = a_uv; v_lm = a_lm; v_e = a_e; v_m = a_m.x;
  gl_Position = u_vp * vec4(p.x, p.y * u_flip, p.z, 1.0);
}`;
/** Depth only. u_clip: the second light's own panel, so the wall it sits in doesn't shade it. */
/** Depth only, with nothing to cut away: the GPU can throw hidden pixels out early. */
export const SOLID_F = `#version 300 es
precision highp float;
void main() {}`;

export const DEPTH_F = `#version 300 es
precision highp float;
centroid in vec3 v_p; uniform float u_flip; uniform vec4 u_clip;
void main() { if (u_flip < 0.0 && v_p.y < -0.06) discard; if (dot(v_p, u_clip.xyz) < u_clip.w) discard; }`;

export const MESH_F = COMMON + `
centroid in vec3 v_p; in vec3 v_n; in vec4 v_t; centroid in vec2 v_uv; centroid in vec2 v_lm; centroid in vec4 v_e; flat in float v_m;
uniform float u_flip, u_caus, u_bnc, u_skyF, u_px, u_cutOn, u_cap;
uniform vec3 u_lsA, u_lsB, u_land, u_port, u_portN; uniform vec4 u_wk, u_pool;
uniform sampler2D u_a0, u_n0, u_a1, u_n1, u_net, u_lA, u_lB; uniform vec2 u_mean;
out vec4 frag;
float ggx(vec3 n, vec3 l, vec3 V, float r) { vec3 H = normalize(l + V); float a = r * r, a2 = a * a, nh = max(dot(n, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d) * (0.04 + 0.96 * p5(dot(H, V))) * 0.25 / max(0.08, max(dot(n, V), dot(n, l))); }
void main() {
  if (v_m > 3.5) { frag = vec4(min(u_cutCol * 0.42, vec3(u_cap)), 1.0); return; }
  if (v_m > 1.5 && v_m < 2.5) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 N = normalize(v_n), eye = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), V = eye - v_p; float dist = length(V); V /= dist;
  if (dot(N, V) < 0.0) N = -N;
  vec3 T = normalize(v_t.xyz), B = normalize(cross(N, T)) * v_t.w;
  bool stone = v_m > 0.5 && v_m < 1.5, step_ = v_m > 2.5;
  // The scan: board marks and pores close up, stains at the scale of a storey over it, so it never reads as a tile.
  vec2 uv = v_uv / (stone ? 6.4 : 4.8);
  vec3 al = stone ? texture(u_a1, uv).rgb : texture(u_a0, uv).rgb, nr = stone ? texture(u_n1, uv).rgb : texture(u_n0, uv).rgb;
  float mean = stone ? u_mean.y : u_mean.x;
  vec3 big = texture(u_a1, v_uv.yx / 24.0 + 0.37, 2.5).rgb; float bigK = luma(big) / u_mean.y;
  vec3 alb = mix(vec3(luma(al)), al, 0.4) / mean * (stone ? 0.24 : (step_ ? 0.33 : 0.33)) * mix(1.0, bigK, stone ? 0.25 : 0.5);
  float rough = clamp(nr.z * 1.05, 0.32, 0.92);
  vec2 bump = (nr.xy * 2.0 - 1.0) * (stone ? 0.8 : 0.9);
  if (!stone && !step_) {
    // Pour joints every 2.4 x 1.2 m and the holes the ties left.
    vec2 g = abs(fract(v_uv / vec2(2.4, 1.2)) - 0.5) * vec2(2.4, 1.2), c = abs(fract(v_uv / 1.2 + 0.5) - 0.5) * 1.2;
    float w = max(0.010, u_px * dist), j = min(1.2 - g.x, 0.6 - g.y), k = 0.010 / w, h = length(c - vec2(0.0, 0.6));
    alb *= 1.0 - 0.45 * k * (1.0 - smoothstep(0.0, 1.6 * w, j)); alb *= 1.0 - 0.6 * min(1.0, 0.02 / w) * (1.0 - smoothstep(0.018, 0.018 + 1.5 * w, h));
  }
  // The water's tide mark: darker, glossier.
  float wet = smoothstep(0.34, 0.03, v_p.y + 0.10 * (bigK - 1.0)); alb *= 1.0 - 0.45 * wet; rough = mix(rough, 0.22, wet * 0.8); bump *= 1.0 - 0.6 * wet;
  vec3 n = normalize(N + T * bump.x + B * bump.y);
  // Corners are worn round over a centimetre or two: they catch the light of the next face.
  float bw = max(0.022, 1.2 * u_px * dist); vec4 ek = clamp(1.0 - v_e / bw, 0.0, 1.0) * min(1.0, 0.05 / bw);
  vec3 nb = n + T * (ek.y - ek.x) * 1.3 + B * (ek.w - ek.z) * 1.3; bool edge = max(max(ek.x, ek.y), max(ek.z, ek.w)) > 0.02; if (edge) n = normalize(nb);
  // Bounce light, from the maps: how much comes, not from where; the surface's relief is lit from where most of it does.
  vec3 a = texture(u_lA, v_lm).rgb, b = texture(u_lB, v_lm).rgb; a *= a; a *= a * u_lsA; b *= b; b *= b * u_lsB;
  vec3 dS = normalize(u_port - v_p), dL = normalize(u_land + vec3(0.0, 0.6, 0.0) - v_p);
  // (By the difference, not the ratio: on a wall that faces away the ratio lit up every pore.)
  float rel = edge ? 1.0 : 0.6; vec3 dn = n - N;
  float kS = clamp(1.0 + rel * dot(dn, dS), 0.55, 1.9), kL = clamp(1.0 + rel * dot(dn, dL), 0.55, 1.9);
  vec3 sky = a.x * u_skyF * u_skyCol, bnc = (a.z * u_wk.x + dot(b, u_wk.yzw)) * u_bnc * u_sunCol, amb = sky * kS + bnc * kL + a.y * u_cutCol;
  // (The sheen's roughness is the scan's a storey wide: single pores can't glint in light that comes from everywhere.)
  float soft = clamp((stone ? texture(u_n1, uv, 4.0).z : texture(u_n0, uv, 4.0).z) * 1.05, 0.45, 0.92); soft = mix(soft, 0.22, wet * 0.8);
  float fr = 0.04 + (max(1.0 - soft, 0.04) - 0.04) * p5(max(dot(mix(N, n, edge ? 1.0 : 0.3), V), 0.0));
  // Sheen: the room mirrored in the surface, strongest at a glancing angle and towards the light.
  vec3 R = reflect(-V, normalize(mix(N, n, edge ? 1.0 : 0.3))); float lobe = 0.35 + 2.2 * pow(max(dot(R, dS), 0.0), mix(18.0, 4.0, soft));
  vec3 L = alb * amb + (sky + bnc) * fr * lobe * (1.0 - 0.45 * soft);
  float nl = max(dot(N, u_sun), edge ? dot(n, u_sun) : -1.0);
  vec3 sp = (u_sunVP * vec4(v_p, 1.0)).xyz;
  if (nl > 0.0 && max(abs(sp.x), abs(sp.y)) < 1.03) {
    // The sun; its edge as soft as half a degree of sun makes it that far from the opening.
    float far = clamp(dot(u_port - v_p, u_portN) / dot(u_sun, u_portN), 0.5, 70.0);
    // (Never sharper than the shadow map can draw: under its own texel the edge would show as teeth.)
    float rad = max(0.0052 * far, 2.8 / (float(textureSize(u_sm, 0).x) * min(length(vec3(u_sunVP[0][0], u_sunVP[1][0], u_sunVP[2][0])), length(vec3(u_sunVP[0][1], u_sunVP[1][1], u_sunVP[2][1])))));
    vec3 U = normalize(cross(u_sun, vec3(0.0, 0.31, 1.0))), W = cross(u_sun, U); float s = sunDisc(v_p + N * 0.03, U, W, rad, ign(gl_FragCoord.xy) * 6.2832, TAPS);
    // (Rough concrete shades itself from a sun that only just grazes it, and the shadow map can't draw one that thin.)
    s *= smoothstep(0.02, 0.11, edge ? nl : dot(N, u_sun));
    L += s * u_sunCol * (max(dot(n, u_sun), 0.0) * alb * 0.31831 + max(nl, 0.0) * ggx(n, u_sun, V, rough));
  }
  if (u_cutOn > 0.5) { float cl = dot(n, u_cut); if (cl > 0.0) L += cut1(v_p + N * 0.03) * u_cutCol * (cl * alb * 0.31831 + cl * ggx(n, u_cut, V, rough)); }
  // The water's light, thrown back up: the net its ripples focus, and a ring crossing it.
  vec3 md = vec3(u_sun.x, -u_sun.y, u_sun.z); float nm = dot(n, md);
  if (u_caus > 0.0 && nm > 0.0 && v_p.y > 0.03) {
    vec3 q = v_p + md * (v_p.y / u_sun.y);
    bool in_ = u_pool.z < u_pool.x ? length(q.xz) < u_pool.x : all(greaterThan(q.xz, u_pool.xy)) && all(lessThan(q.xz, u_pool.zw));
    if (in_) {
      float foc = clamp(v_p.y / 6.0, 0.25, 0.9) * (1.0 - 0.6 * smoothstep(5.0, 11.0, v_p.y)), s = 0.0, an = ign(gl_FragCoord.xy) * 6.2832, rr = 0.03 + 0.035 * v_p.y / u_sun.y;
      // Its edge is ragged and soft: every ripple throws its bit of light somewhere else.
      s = sunDisc(q + vec3(0.0, 0.05, 0.0), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), rr, an, max(TAPS, 8));
      s = smoothstep(0.12, 0.95, s);
      if (s > 0.0) L += s * u_sunCol * nm * alb * 0.31831 * (0.02 + 0.98 * p5(u_sun.y)) * 2.2 * u_caus * max(0.0, mix(0.8, texture(u_net, q.xz / 24.0, 2.2 * smoothstep(4.0, 11.0, v_p.y)).r * 5.0, foc) * (1.0 + 9.0 * rings(q.xz).z));
    }
  }
  // No brighter than white needs (u_cap), so a multisampled edge against it stays smooth.
  frag = vec4(clamp(L, 0.0, u_cap), 1.0);
}`;

export const WATER_F = COMMON + `
centroid in vec3 v_p; uniform sampler2D u_ref, u_rdep, u_rip, u_net; uniform vec2 u_res, u_nf; uniform mat4 u_vp; uniform float u_bottom, u_time, u_swell, u_cutOn, u_blur; uniform vec3 u_fwd;
uniform vec4 u_wave[4];
out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
void main() {
  vec3 D = v_p - u_eye; float d = length(D); D /= d;
  // The surface's slope: fine ripple (two layers of a tile, sliding), the bass's slow swell, rings.
  vec2 s = (texture(u_rip, v_p.xz / 5.3 + vec2(0.011, 0.017) * u_time).rg + texture(u_rip, v_p.zx / 9.1 - vec2(0.013, 0.007) * u_time).rg - 1.0) * (0.0026 + 0.0030 * u_swell);
  for (int i = u_zero; i < 4; i++) { vec4 w = u_wave[i]; s += w.xy * cos(dot(w.xy, v_p.xz) + w.z) * w.w; }
  vec3 g = rings(v_p.xz); s += g.xy;
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), r = reflect(D, n); r.y = max(r.y, 0.004); r = normalize(r);
  float F = 0.02 + 0.98 * p5(max(dot(-D, n), 0.0));
  // How far away the mirrored thing is, so near things barely move and far ones swim.
  vec2 uv = gl_FragCoord.xy / u_res; float dv = dot(D, u_fwd), away = clamp(lin(textureLod(u_rdep, uv, 0.0).r) / dv - d, 0.05, 60.0);
  vec3 P = v_p + r * away; vec4 h = u_vp * vec4(P.x, -P.y, P.z, 1.0); vec2 q = clamp(h.xy / max(h.w, 0.05) * 0.5 + 0.5, uv - 0.16, uv + 0.16);
  float bl = u_blur * away / (away + d); vec3 c = vec3(0.0);
  for (int i = u_zero; i < 3; i++) c += texture(u_ref, q + vec2(float(i - 1) * 0.35, float(i - 1)) * bl).rgb;
  c *= F / 3.0;
  // Where the light falls on the water, the pale pool floor under it glows, with the ripples' net moving over it.
  float sv = sunDisc(v_p + vec3(0.0, 0.04, 0.0), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), 0.14, ign(gl_FragCoord.xy) * 6.2832, TAPS);
  float T = (1.0 - F) * u_bottom * 0.31831;
  if (sv > 0.0) c += T * sv * u_sunCol * u_sun.y * max(0.0, (0.35 + texture(u_net, v_p.xz / 9.0).r * 3.2) * (1.0 + 14.0 * g.z));
  if (u_cutOn > 0.5) c += T * cut1(v_p + vec3(0.0, 0.04, 0.0)) * u_cutCol * max(u_cut.y, 0.12);
  frag = vec4(c, 1.0);
}`;

// Beams: for every opening, the exact stretch of the ray inside its prism of light, then a few shadow taps in it.
export const SHAFT_F = COMMON + `
uniform sampler2D u_depth, u_rdepth; uniform vec2 u_res, u_tan, u_nf; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_cutOn; uniform int u_np;
uniform vec4 u_pc[${MAXP}], u_pu[${MAXP}], u_pv[${MAXP}], u_cover;
out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
bool disc(vec2 a, vec2 b, out float s0, out float s1) { float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A * C; s0 = 0.0; s1 = 0.0; if (D <= 0.0) return false; D = sqrt(D); s0 = (-B - D) / A; s1 = (-B + D) / A; return true; }
bool slab(vec2 a, vec2 b, out float s0, out float s1) { vec2 iv = 1.0 / (b + vec2(lessThan(abs(b), vec2(1e-6))) * 1e-6), m0 = (-1.0 - a) * iv, m1 = (1.0 - a) * iv, mn = min(m0, m1), mx = max(m0, m1); s0 = max(mn.x, mn.y); s1 = min(mx.x, mx.y); return s1 > s0; }
float seg(vec3 ro, vec3 rd, float s0, float s1, float t1, float j) {
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  float v = 0.0; for (int i = u_zero; i < STEPS; i++) v += sun1(ro + rd * mix(s0, s1, (float(i) + j) / float(STEPS)));
  return v / float(STEPS) * (s1 - s0);
}
float beam(vec3 ro, vec3 rd, float t1, float j) {
  float L = 0.0;
  for (int k = u_zero; k < ${MAXP}; k++) {
    if (k >= u_np) break;
    vec3 U = u_pu[k].xyz, W = u_pv[k].xyz, N = cross(U, W); float sn = dot(u_sun, N), uu = dot(U, U), ww = dot(W, W);
    if (abs(sn) < 1e-6 || uu < 1e-6 || ww < 1e-6) continue;
    // Slide the ray along the sun on to the opening's plane: a straight line there, clipped to its shape.
    vec3 o = ro - u_pc[k].xyz; o -= u_sun * dot(o, N) / sn; vec3 d = rd - u_sun * dot(rd, N) / sn;
    vec2 a = vec2(dot(o, U) / uu, dot(o, W) / ww), b = vec2(dot(d, U) / uu, dot(d, W) / ww);
    float s0, s1, c0, c1;
    if (u_pu[k].w > 0.5) {
      if (!disc(a, b, s0, s1)) continue;
      // The lid takes a round bite out of it.
      float R = sqrt(uu); vec2 cc = vec2(u_cover.x / R, u_cover.z / R), ac = (a - cc) * (R / u_cover.w), bc = b * (R / u_cover.w);
      if (disc(ac, bc, c0, c1) && c1 > s0 && c0 < s1) { L += seg(ro, rd, s0, min(s1, c0), t1, j) + seg(ro, rd, max(s0, c1), s1, t1, j); continue; }
    } else if (!slab(a, b, s0, s1)) continue;
    L += seg(ro, rd, s0, s1, t1, j);
  }
  return L * phase(dot(rd, u_sun));
}
float cutBeam(vec3 ro, vec3 rd, float t1, float j) {
  float sn = dot(u_cut, u_cutN); vec3 o = ro - u_cutC; float t0 = dot(o, u_cutN) / sn, td = dot(rd, u_cutN) / sn; o -= u_cut * t0; vec3 d = rd - u_cut * td;
  float s0, s1; if (!slab(vec2(dot(o, u_cutU), dot(o, u_cutV)), vec2(dot(d, u_cutU), dot(d, u_cutV)), s0, s1)) return 0.0;
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  float v = 0.0; for (int i = u_zero; i < STEPS; i++) v += cut1(ro + rd * mix(s0, s1, (float(i) + j) / float(STEPS)));
  return v / float(STEPS) * (s1 - s0) * phase(dot(rd, u_cut));
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, ndc = uv * 2.0 - 1.0; vec3 r = u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y; float rl = length(r); vec3 rd = r / rl;
  float t = lin(textureLod(u_depth, uv, 0.0).r) * rl, j = ign(gl_FragCoord.xy), tw = rd.y < 0.0 ? -u_eye.y / rd.y : 1e9;
  vec4 o = vec4(beam(u_eye, rd, t, j), 0.0, u_cutOn > 0.5 ? cutBeam(u_eye, rd, t, j) : 0.0, t);
  if (tw < t + 0.05 + 0.01 * t) {
    float t2 = max(lin(textureLod(u_rdepth, uv, 0.0).r) * rl - tw, 0.0), F = 0.02 + 0.98 * p5(-rd.y); vec3 q = u_eye + rd * tw, m = vec3(rd.x, -rd.y, rd.z);
    o.g = beam(q, m, t2, j) * F; if (u_cutOn > 0.5) o.b += cutBeam(q, m, t2, j) * F;
  }
  frag = o;
}`;

export const SKY_F = `#version 300 es
precision highp float; uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd, u_sun, u_skyCol, u_sunCol; uniform float u_shift, u_flip, u_cap; out vec4 frag;
void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0; vec3 r = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y); r.y *= u_flip;
  float c = max(dot(r, u_sun), 0.0), g = 0.86 + 0.28 * smoothstep(-0.1, 0.9, r.y); c *= c; c *= c; c *= c;
  frag = vec4(min(u_skyCol * g + u_sunCol * (0.012 * c + 0.10 * c * c * c * c), vec3(u_cap)), 1.0);
}`;
export const SKY_V = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 1.0, 1.0); }`;

export const NET_F = `#version 300 es
precision highp float; uniform float u_time; uniform int u_zero; out vec4 frag;
void main() {
  // Ripples as a sum of waves whose lengths divide the tile; where their curvature narrows a patch of light, it brightens.
  vec2 p = gl_FragCoord.xy / 512.0 * 6.2831853; float xx = 0.0, yy = 0.0, xy = 0.0;
  for (int i = u_zero; i < 14; i++) {
    float a = float(i) * 2.39996, k = 5.2 * pow(1.17, float(i)); vec2 d = floor(vec2(cos(a), sin(a)) * k + 0.5), u = d / length(d), e = floor(vec2(-d.y, d.x) * 0.4 + 0.5);
    float w = sin(dot(p, d) + float(i) * 1.7 + u_time * 0.42 * sqrt(k) + 0.9 * sin(dot(p, e) + u_time * 0.21)) * 0.30; xx += w * u.x * u.x; yy += w * u.y * u.y; xy += w * u.x * u.y;
  }
  float J = (1.0 + xx) * (1.0 + yy) - xy * xy; frag = vec4(min(0.38 / (abs(J) + 0.045), 5.0) / 5.0);
}`;
/** Fine ripples: a tile of surface slopes (0.5 = flat). */
export const RIP_F = `#version 300 es
precision highp float; uniform int u_zero; out vec4 frag;
void main() {
  vec2 p = gl_FragCoord.xy / 512.0 * 6.2831853, s = vec2(0.0); float n = 0.0;
  for (int i = u_zero; i < 26; i++) { float a = float(i) * 2.39996 + 0.7, k = 3.0 * pow(1.115, float(i)); vec2 d = floor(vec2(cos(a), sin(a)) * k + 0.5); float w = pow(k, -0.55); s += d / max(length(d), 1.0) * cos(dot(p, d) + float(i) * 2.1 + 1.1 * sin(dot(p, floor(d.yx * 0.35 + 0.5)))) * w; n += w * w; }
  frag = vec4(s / sqrt(n) * 0.28 + 0.5, 0.0, 1.0);
}`;

export const BRIGHT_F = `#version 300 es
precision highp float; uniform sampler2D u_col, u_sh; uniform vec2 u_res; uniform vec3 u_shA, u_shC; uniform float u_ev, u_thr; out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, e = 0.5 / u_res; vec3 s = vec3(0.0); float w = 0.0; vec4 sh = texture(u_sh, uv); vec3 b = (sh.r + sh.g) * u_shA + sh.b * u_shC;
  for (int i = 0; i < 4; i++) { vec3 c = (texture(u_col, uv + e * vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0)).rgb + b) * u_ev; float m = max(c.r, max(c.g, c.b)), k = 1.0 / (1.0 + m); s += c * max(0.0, 1.0 - u_thr / max(m, 1e-4)) * k; w += k; }
  s /= w; float m = max(s.r, max(s.g, s.b)); frag = vec4(s * min(1.0, 7.0 / max(m, 1e-4)), 1.0);
}`;
/** The glow's pyramid, down and back up (dual filter). */
export const DOWN_F = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec2 u_res, u_px; out vec4 frag;
void main() { vec2 uv = gl_FragCoord.xy / u_res; frag = texture(u_t, uv) * 0.5 + 0.125 * (texture(u_t, uv + u_px) + texture(u_t, uv - u_px) + texture(u_t, uv + vec2(u_px.x, -u_px.y)) + texture(u_t, uv - vec2(u_px.x, -u_px.y))); }`;
export const UP_F = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec2 u_res, u_px; uniform float u_k; out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, a = u_px * 0.5; vec4 s = texture(u_t, uv + vec2(-2.0 * a.x, 0.0)) + texture(u_t, uv + vec2(2.0 * a.x, 0.0)) + texture(u_t, uv + vec2(0.0, 2.0 * a.y)) + texture(u_t, uv - vec2(0.0, 2.0 * a.y));
  s += 2.0 * (texture(u_t, uv + a) + texture(u_t, uv - a) + texture(u_t, uv + vec2(a.x, -a.y)) + texture(u_t, uv - vec2(a.x, -a.y))); frag = s / 12.0 * u_k;
}`;
export const GRADE_F = `#version 300 es
precision highp float; uniform sampler2D u_col, u_sh, u_bl, u_depth; uniform vec2 u_res, u_nf; uniform vec3 u_shA, u_shC; uniform float u_ev, u_bloom, u_toe, u_dim; out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
void main() {
  // Beams were drawn small: blend nine of their texels, but never across an edge of the room.
  vec2 uv = gl_FragCoord.xy / u_res, tx = 1.0 / vec2(textureSize(u_sh, 0)); float z = lin(textureLod(u_depth, uv, 0.0).r), w = 0.0; vec3 s = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec4 v = texture(u_sh, uv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * 1.6 * tx); float k = 1.0 / (0.03 + abs(v.a / z - 1.0)); s += v.rgb * k; w += k; }
  s /= w;
  vec3 c = ((texture(u_col, uv).rgb + (s.r + s.g) * u_shA + s.b * u_shC) * u_ev + texture(u_bl, uv).rgb * u_bloom) * u_dim;
  // Film: colours cross a little as they brighten, a toe that keeps black black, a tight shoulder that never reaches white.
  c = mix(c, vec3(dot(c, vec3(0.3333))), 0.08 + 0.25 * smoothstep(0.8, 5.0, max(c.r, max(c.g, c.b))));
  vec3 t = c * c / (c + u_toe), y = t * (1.0 + t / 14.0) / (1.0 + t * 0.95);
  y = y / (1.0 + max(y - 0.62, 0.0) * 0.55);
  frag = vec4(pow(min(y, vec3(1.0)), vec3(1.0 / 2.2)) * 0.962, 1.0);
}`;
