/**
 * Oculus (1.3): shaders. The rooms are grey; every light is a colour times one number, so a palette can only ever touch
 * the light.
 *
 *   MESH    concrete and stone: baked bounce light (light maps), the live sun and second light with shadow maps, the
 *           water's light thrown back up on the walls, corners that catch the light
 *   WATER   the room's mirror image, bent by ripples as far as the thing it shows is away; the lit pool floor under it
 *   SHAFT   beams: each opening's beam is a prism along the sun, so its stretch of a ray is exact; haze exists nowhere else
 *   NET     the ripples' lens pattern (caustics), a tile, animated
 *   RAIN    drops falling through the beams, and only there (each asks the sun's shadow map)
 * What the music moves in here: the light's strength along the openings (u_run: a pulse at one place is a pulse of light
 * travelling through the room), the slit's stroke, and the water's surface (u_wat, oculus-water.ts).
 *   BRIGHT  what blooms;  GRADE  beams + bloom + film curve (display-referred: the app's own tonemap stays off)
 *   DEPTH / SKY   depth only; the sky in the openings
 */
/** Places along the openings the light's strength is set at. */
export const RUN = 64;
export const MAXP = 6;
export const GROUPS = 6;

export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2DShadow u_sm, u_csm;
uniform mat4 u_sunVP, u_cutVP;
uniform vec3 u_sun, u_eye, u_sunCol, u_skyCol, u_cutCol, u_cut, u_cutC, u_cutN, u_cutU, u_cutV;
uniform sampler2D u_run, u_wat; uniform vec4 u_runA, u_runC, u_wbox; uniform vec3 u_port, u_portN, u_stroke;
uniform int u_zero;
// The point of the openings the sun's light at p came in by, and how strong it is there now: as it lands (x), as it bounces (y).
// (u_runC.w < 0: by the place itself; on the Stair the sun runs along the flight, so its openings say nothing of which step.)
vec3 toPort(vec3 p) { return u_runC.w < 0.0 ? p : p + u_sun * (dot(u_port - p, u_portN) / dot(u_sun, u_portN)); }
vec2 runAt(vec3 q) { return texture(u_run, vec2(u_runC.w > 0.0 ? length(q - u_runC.xyz) * u_runC.w : dot(q, u_runA.xyz) + u_runA.w, 0.5)).rg; }
// The sun's shadow map is fitted to the openings: outside it no sun can fall.
float sun1(vec3 p) { vec3 s = (u_sunVP * vec4(p, 1.0)).xyz; return max(abs(s.x), abs(s.y)) > 0.999 ? 0.0 : texture(u_sm, s * 0.5 + 0.5); }
// The second light: a beam from one slit in a wall, drawn from one end of the slit to the other (u_stroke: how far it is, which way, how quickly it goes behind).
float stroke(float v) { float d = u_stroke.x - v * u_stroke.y; return smoothstep(0.0, 0.35, d) * exp(-max(d, 0.0) * u_stroke.z); }
float cut1(vec3 p) {
  float t = dot(u_cutC - p, u_cutN) / dot(u_cut, u_cutN); if (t <= 0.02) return 0.0;
  vec3 q = p + u_cut * t - u_cutC; float kv = dot(q, u_cutV); vec2 k = abs(vec2(dot(q, u_cutU), kv)); float b = 0.03 + 0.012 * t;
  if (max(k.x, k.y) > 1.0) return 0.0;
  vec3 s = (u_cutVP * vec4(p, 1.0)).xyz;
  return smoothstep(1.0, 1.0 - b, k.x) * smoothstep(1.0, 1.0 - b * 0.12, k.y) * stroke(kv) * texture(u_csm, s * 0.5 + 0.5);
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
uniform float u_flip, u_caus, u_bnc, u_skyF, u_px, u_cutOn, u_cap, u_strokeM, u_climb, u_lamps; uniform sampler2D u_rip;
uniform vec3 u_lsA, u_lsB, u_land, u_lampCol, u_flow; uniform vec4 u_wk, u_pool;
uniform sampler2D u_a0, u_n0, u_a1, u_n1, u_net, u_lA, u_lB; uniform vec2 u_mean;
out vec4 frag;
float ggx(vec3 n, vec3 l, vec3 V, float r) { vec3 H = normalize(l + V); float a = r * r, a2 = a * a, nh = max(dot(n, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d) * (0.04 + 0.96 * p5(dot(H, V))) * 0.25 / max(0.08, max(dot(n, V), dot(n, l))); }
void main() {
  if (v_m > 3.5) { frag = vec4(min(u_cutCol * 0.42 * stroke(dot(v_p - u_cutC, u_cutV)), vec3(u_cap)), 1.0); return; }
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
  if (step_ && u_flow.y > 0.0) {
    // Water running down the steps: a film, dark and glossy, its ripples on their way down.
    float f = smoothstep(u_flow.x - 0.5, u_flow.x + 0.7, v_p.y) * u_flow.y; vec2 q = vec2(v_p.x, v_p.y * 1.6 + v_p.z * 0.35);
    vec2 w = texture(u_rip, vec2(q.x / 1.9, q.y / 3.4 + u_flow.z)).rg + texture(u_rip, vec2(q.x / 3.1 + 0.4, q.y / 5.2 + u_flow.z * 0.71)).rg - 1.0;
    alb *= 1.0 - 0.4 * f; rough = mix(rough, 0.2, f); bump = mix(bump, w * 0.55, f);
  }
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
  vec3 sky = a.x * u_skyF * u_skyCol, bnc = (a.z * u_wk.x + dot(b, u_wk.yzw)) * u_bnc * u_sunCol, rn = vec3(runAt(toPort(v_p)), 0.0), amb;
  sky *= mix(1.0, rn.y, 0.45); bnc *= rn.y; amb = sky * kS + bnc * kL + a.y * u_cutCol * u_strokeM;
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
    L += s * rn.x * u_sunCol * (max(dot(n, u_sun), 0.0) * alb * 0.31831 + max(nl, 0.0) * ggx(n, u_sun, V, rough));
  }
  if (u_lamps > 0.5) {
    // A light at the foot of every niche of the drum, hidden behind its lip, washing up the back of it.
    float t = atan(v_p.z, v_p.x) / 0.3926991, i = floor(t + 0.5), I = texelFetch(u_run, ivec2(int(mod(i + 16.0, 16.0)), 0), 0).b, r = length(v_p.xz);
    if (I > 0.002 && v_p.y > 0.03 && r > 19.0 && v_p.y < 9.8) {
      float x = abs(t - i) * 0.3926991 * r, in_ = smoothstep(24.0, 24.04, r) * step(abs(t - i), 0.31), h = v_p.y - 0.4, D = max(26.6 - r, 0.0) + 0.75, up = max(N.y, 0.0), face = max(dot(N, vec3(-v_p.x, 0.0, -v_p.z) / r), 0.0);
      float wash = 1.7 / (1.1 + h * h * 0.62) * (0.75 * face + 0.45 * (1.0 - face) * (1.0 - abs(N.y)) + 0.9 * up) * in_;
      float out_ = up * (1.0 - step(24.02, r)) * 0.4 * exp((r - 24.0) / 1.7) * (1.0 - smoothstep(2.2, 3.6 + (24.0 - r) * 0.4, x));
      L += alb * u_lampCol * I * (wash + out_);
    }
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
      if (s > 0.0) L += s * u_sunCol * nm * alb * 0.31831 * (0.02 + 0.98 * p5(u_sun.y)) * 2.2 * u_caus * max(0.0, mix(0.8, texture(u_net, q.xz / 24.0, 2.2 * smoothstep(4.0, 11.0, v_p.y)).r * 5.0, foc)
        // A wave crossing the pool gathers it into a line that runs up the wall; the melody sets how high it all reaches.
        * clamp(1.0 + 2.0 * min(v_p.y / u_sun.y, 9.0) * textureLod(u_wat, (q.xz - u_wbox.xy) * u_wbox.zw, 1.0).z, 0.15, 3.6)
        * runAt(toPort(q)).x * (0.4 + (0.6 + 0.7 * u_climb) * smoothstep(3.0, -1.0, v_p.y - mix(2.5, 14.0, u_climb))));
    }
  }
  // No brighter than white needs (u_cap), so a multisampled edge against it stays smooth.
  frag = vec4(clamp(L, 0.0, u_cap), 1.0);
}`;

export const WATER_F = COMMON + `
centroid in vec3 v_p; uniform sampler2D u_ref, u_rdep, u_rip, u_net; uniform vec2 u_res, u_nf; uniform mat4 u_vp; uniform float u_bottom, u_time, u_swell, u_cutOn, u_blur; uniform vec3 u_fwd;
out vec4 frag;
// The surface map, smoothed (a cubic through its points), so a wave near you has no corners.
vec4 wat(vec2 p) {
  vec2 z = vec2(textureSize(u_wat, 0)), uv = (p - u_wbox.xy) * u_wbox.zw, x = uv * z - 0.5, f = fract(x), i = floor(x), dx = dFdx(uv) * 0.7, dy = dFdy(uv) * 0.7, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, ca = (i - 0.5 + w1 / a) / z, cb = (i + 1.5 + w3 / b) / z;
  return a.y * (a.x * textureGrad(u_wat, ca, dx, dy) + b.x * textureGrad(u_wat, vec2(cb.x, ca.y), dx, dy)) + b.y * (a.x * textureGrad(u_wat, vec2(ca.x, cb.y), dx, dy) + b.x * textureGrad(u_wat, cb, dx, dy));
}
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
void main() {
  vec3 D = v_p - u_eye; float d = length(D); D /= d;
  // The surface's slope: fine ripple (two layers of a tile, sliding), and the pool's own waves.
  vec2 s = (texture(u_rip, v_p.xz / 5.3 + vec2(0.011, 0.017) * u_time).rg + texture(u_rip, v_p.zx / 9.1 - vec2(0.013, 0.007) * u_time).rg - 1.0) * (0.0026 + 0.0030 * u_swell);
  vec4 g = wat(v_p.xz); s += g.xy;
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
  if (sv > 0.0) c += T * sv * runAt(toPort(v_p)).x * u_sunCol * u_sun.y * (0.35 + texture(u_net, v_p.xz / 9.0).r * 3.2) * clamp(1.0 - 1.6 * g.z, 0.25, 3.0);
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
  float v = 0.0; for (int i = u_zero; i < STEPS; i++) { vec3 p = ro + rd * mix(s0, s1, (float(i) + j) / float(STEPS)); v += sun1(p) * runAt(toPort(p)).x; }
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
precision highp float; uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd, u_sun, u_skyCol, u_sunCol, u_eye, u_port, u_portN; uniform vec4 u_runA, u_runC; uniform sampler2D u_run; uniform float u_shift, u_flip, u_cap; out vec4 frag;
void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0; vec3 r = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y); r.y *= u_flip;
  float c = max(dot(r, u_sun), 0.0), g = 0.86 + 0.28 * smoothstep(-0.1, 0.9, r.y); c *= c; c *= c; c *= c;
  // The openings themselves brighten where the light coming in by them does.
  vec3 e = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), q = e + r * (dot(u_port - e, u_portN) / dot(r, u_portN));
  g *= mix(1.0, texture(u_run, vec2(u_runC.w > 0.0 ? length(q - u_runC.xyz) * u_runC.w : dot(q, u_runA.xyz) + u_runA.w, 0.5)).r, 0.6);
  frag = vec4(min(u_skyCol * g + u_sunCol * (0.012 * c + 0.10 * c * c * c * c), vec3(u_cap)), 1.0);
}`;
export const SKY_V = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 1.0, 1.0); }`;

export const NET_F = `#version 300 es
precision highp float; uniform float u_time, u_amp; uniform int u_zero; out vec4 frag;
void main() {
  // Ripples as a sum of waves whose lengths divide the tile; where their curvature narrows a patch of light, it brightens.
  vec2 p = gl_FragCoord.xy / 512.0 * 6.2831853; float xx = 0.0, yy = 0.0, xy = 0.0;
  for (int i = u_zero; i < 14; i++) {
    float a = float(i) * 2.39996, k = 5.2 * pow(1.17, float(i)); vec2 d = floor(vec2(cos(a), sin(a)) * k + 0.5), u = d / length(d), e = floor(vec2(-d.y, d.x) * 0.4 + 0.5);
    float w = sin(dot(p, d) + float(i) * 1.7 + u_time * 0.42 * sqrt(k) + 0.9 * sin(dot(p, e) + u_time * 0.21)) * u_amp; xx += w * u.x * u.x; yy += w * u.y * u.y; xy += w * u.x * u.y;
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

/** Rain: each drop picks a place on an opening and a depth down its beam, falls through the beam there, then picks another. u_mode 1: single drips (u_drip: x, z, age, strength). */
export const RAIN_V = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform sampler2DShadow u_sm; uniform mat4 u_vp, u_sunVP; uniform vec3 u_sun, u_eye, u_right; uniform float u_flip, u_t, u_px, u_span, u_top; uniform int u_np, u_mode;
uniform vec4 u_pc[${MAXP}], u_pu[${MAXP}], u_pv[${MAXP}], u_drip[4];
centroid out vec2 v_q; flat out float v_k;
uint h1(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float r1(inout uint s) { s = h1(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 P; float len, wide, k = 1.0; uint s = h1(uint(gl_InstanceID) + 77u);
  if (u_mode == 1) { vec4 d = u_drip[gl_InstanceID]; P = vec3(d.x, u_top - 9.0 * d.z, d.y); len = 0.42; wide = 0.016; k = 12.0 * d.w * smoothstep(0.0, 0.05, d.z); }
  else {
    float v = 11.0 + 4.0 * r1(s), ph = r1(s) + u_t * v / u_span, n = floor(ph); s = h1(s ^ (uint(n) * 2654435761u));
    int i = int(r1(s) * float(u_np)); vec2 a = vec2(r1(s), r1(s)) * 2.0 - 1.0; if (u_pu[i].w > 0.5) a = sqrt(abs(a.x)) * vec2(cos(a.y * 3.14159), sin(a.y * 3.14159));
    vec3 q = u_pc[i].xyz + u_pu[i].xyz * a.x + u_pv[i].xyz * a.y; P = q - u_sun * (q.y * r1(s) / u_sun.y); P.y += u_span * (0.5 - (ph - n));
    float o = r1(s); len = v * (0.026 + 0.018 * r1(s)); wide = 0.0016 + 0.0016 * o; k = 0.10 + 0.90 * o * o * o;
  }
  vec3 S = (u_sunVP * vec4(P + vec3(0.0, len * 0.5, 0.0), 1.0)).xyz; k *= max(abs(S.x), abs(S.y)) > 0.999 ? 0.0 : texture(u_sm, S * 0.5 + 0.5);
  vec3 D = P - u_eye * vec3(1.0, u_flip, 1.0); float d = length(D), c0 = max(dot(D / d, u_sun), 0.0), w = max(wide, 1.15 * u_px * d);
  // A drop throws light on, not back: bright against the light, faint with it at your back. The nearest would be sheets: left out.
  c0 *= c0; k *= (0.16 + 0.5 * c0 + 1.1 * c0 * c0 * c0) * min(1.0, wide / w) * smoothstep(2.0, 5.0, d); if (P.y + len < 0.0) k = 0.0;
  vec3 p = P + vec3(0.0, len * c.y, 0.0) + u_right * w * (c.x - 0.5); p.y = max(p.y, 0.0);
  v_q = c; v_k = k; gl_Position = k > 0.002 ? u_vp * vec4(p.x, p.y * u_flip, p.z, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const RAIN_F = `#version 300 es
precision highp float; centroid in vec2 v_q; flat in float v_k; uniform vec3 u_col; out vec4 frag;
void main() { float x = v_q.x * 2.0 - 1.0; frag = vec4(u_col * v_k * max(1.0 - x * x, 0.0) * v_q.y * (1.0 - v_q.y) * 4.0, 0.0); }`;
