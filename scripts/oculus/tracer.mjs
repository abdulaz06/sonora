/**
 * Oculus (1.3): the path tracer's shaders. TRACE renders a picture of a room; BAKE gathers the light that reaches each
 * point of a list (sky and bounces, not the sun itself, for a surface of albedo 1): one number a point, since the rooms
 * are grey and only the light has colour. Buffers from geometry.mjs's bvh().
 */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_nodes, u_tris;
uniform ivec2 u_res; uniform int u_seed, u_count, u_zero, u_np, u_water;
uniform vec3 u_eye, u_sun, u_right, u_up, u_fwd; uniform vec2 u_tan; uniform float u_shift, u_E, u_sky, u_haze, u_bottom, u_caus;
uniform vec4 u_pc[16], u_pu[16], u_pv[16];
out vec4 frag;
uint st;
float rnd() { st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; w = (w >> 22u) ^ w; return float(w) * 2.3283064e-10; }
vec4 fN(int i) { return texelFetch(u_nodes, ivec2(i & 1023, i >> 10), 0); }
vec4 fT(int i) { return texelFetch(u_tris, ivec2(i & 1023, i >> 10), 0); }
// Nearest hit: t, material, normal. anyhit: stop at the first.
bool trace(vec3 ro, vec3 rd, float tmax, bool anyhit, out float t, out float mat, out vec3 n) {
  t = tmax; mat = -1.0; n = vec3(0.0, 1.0, 0.0);
  vec3 inv = 1.0 / (rd + vec3(lessThan(abs(rd), vec3(1e-7))) * 1e-7);
  int i = u_zero; bool hit = false;
  for (int g = u_zero; g < 4000; g++) {
    if (i >= u_count) break;
    vec4 a = fN(i * 2), b = fN(i * 2 + 1);
    vec3 t0 = (a.xyz - ro) * inv, t1 = (b.xyz - ro) * inv, mn = min(t0, t1), mx = max(t0, t1);
    float tn = max(max(mn.x, mn.y), max(mn.z, 0.0)), tf = min(min(mx.x, mx.y), min(mx.z, t));
    if (tn > tf) { i = int(a.w); continue; }
    int lf = int(b.w);
    int c = lf & 15, f = lf >> 4;
    for (int k = u_zero; k < c; k++) {
      vec4 v0 = fT((f + k) * 3); vec3 e1 = fT((f + k) * 3 + 1).xyz, e2 = fT((f + k) * 3 + 2).xyz;
      vec3 p = cross(rd, e2); float d = dot(e1, p);
      if (abs(d) < 1e-9) continue;
      vec3 s = ro - v0.xyz; float u = dot(s, p) / d;
      if (u < 0.0 || u > 1.0) continue;
      vec3 q = cross(s, e1); float v = dot(rd, q) / d;
      if (v < 0.0 || u + v > 1.0) continue;
      float tt = dot(e2, q) / d;
      if (tt > 1e-4 && tt < t) { t = tt; mat = v0.w; n = cross(e1, e2); hit = true; }
    }
    if (hit && anyhit) return true;
    i++;
  }
  n = normalize(n); if (dot(n, rd) > 0.0) n = -n;
  return hit;
}
bool blocked(vec3 ro, vec3 rd, float tmax) { float t, m; vec3 n; return trace(ro, rd, tmax, true, t, m, n); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// Light caught by ripples: the surface as a sum of small waves; where their curvature focuses the light (the area a
// patch of light lands on shrinks to a line), it is bright.
float caustic(vec2 p) {
  float xx = 0.0, yy = 0.0, xy = 0.0;
  for (int i = u_zero; i < 14; i++) {
    float a = float(i) * 2.39996, k = 0.9 * pow(1.17, float(i)); vec2 d = vec2(cos(a), sin(a));
    float w = sin(dot(p, d) * k + float(i) * 1.7 + 0.9 * sin(dot(p, d.yx * vec2(1.0, -1.0)) * 0.4 * k)) * 0.30;
    xx += w * d.x * d.x; yy += w * d.y * d.y; xy += w * d.x * d.y;
  }
  float J = (1.0 + xx) * (1.0 + yy) - xy * xy;
  return min(0.38 / (abs(J) + 0.045), 5.0);
}
vec3 cosDir(vec3 n) { float a = 6.2831853 * rnd(), z = rnd() * 2.0 - 1.0; return normalize(n + vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z) * 0.9999); }
vec3 sunDir() { float a = 6.2831853 * rnd(), r = 0.0048 * sqrt(rnd()); vec3 u = normalize(cross(u_sun, vec3(0.0, 0.31, 1.0))), v = cross(u_sun, u); return normalize(u_sun + r * (cos(a) * u + sin(a) * v)); }
float phase(float c) { float g = 0.45, g2 = g * g; return mix(0.0796, 0.0796 * (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5), 0.65); }
float ggx(vec3 n, vec3 l, vec3 v, float r) { vec3 h = normalize(l + v); float a = r * r, a2 = a * a, nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(h, v), 0.0), 5.0); return a2 / (3.14159 * d * d) * f * 0.25 / max(0.08, max(dot(n, v), dot(n, l))); }
// Pour joints and tie holes: thin, dark, on a 2.4 x 1.2 m panel grid.
float joints(vec3 p, vec3 n) {
  vec3 a = abs(n); vec2 q = a.y > 0.7 ? p.xz : (a.x > a.z ? p.zy : p.xy);
  vec2 g = abs(fract(q / vec2(2.4, 1.2)) - 0.5) * vec2(2.4, 1.2);
  float j = min(1.2 - g.x, 0.6 - g.y);
  vec2 c = fract(q / 1.2 + 0.0) * 1.2 - 0.6; c = abs(c) - vec2(0.0);
  return mix(0.62, 1.0, smoothstep(0.006, 0.02, j)) * mix(0.55, 1.0, smoothstep(0.018, 0.03, length(c)));
}
`;
export const TRACE = HEAD + `void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  st = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(u_seed) * 26699u; rnd(); st ^= uint(px.y) * 7919u; rnd();
  vec2 j = vec2(rnd() + rnd(), rnd() + rnd()) - 1.0;
  vec2 ndc = (gl_FragCoord.xy + j * 0.75) / vec2(u_res) * 2.0 - 1.0;
  vec3 ro = u_eye, rd = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y);
  vec3 L = vec3(0.0); float T = 1.0; bool spec = true;
  for (int b = u_zero; b < 6; b++) {
    float t, m; vec3 n;
    bool hit = trace(ro, rd, 400.0, false, t, m, n);
    float tw = u_water == 1 && rd.y < -1e-5 && ro.y > 0.0 ? -ro.y / rd.y : 1e9;
    bool wat = tw < t; if (wat) { t = tw; hit = true; }
    // Dust in the sun's beams only (single scattering of the sun).
    if (spec) {
      float D = min(t, 120.0), s = rnd() * D;
      if (!blocked(ro + rd * s, sunDir(), 300.0)) L += T * u_haze * D * u_E * phase(dot(rd, u_sun));
    }
    if (!hit) { if (spec) L += T * u_sky * (0.8 + 0.6 * max(rd.y, 0.0)); break; }
    vec3 p = ro + rd * t;
    float alb, rough = 0.55;
    if (wat) {
      // Still water: a breath of ripple, finer than the eye follows.
      vec2 e = vec2(vn(p.xz * 3.1) + 0.6 * vn(p.xz * 7.7) - 0.8, vn(p.xz * 3.1 + 31.0) + 0.6 * vn(p.xz * 7.7 + 9.0) - 0.8);
      n = normalize(vec3(e.x * 0.0016 + 0.0009 * (rnd() - 0.5), 1.0, e.y * 0.0022 + 0.0014 * (rnd() - 0.5)));
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
      if (rnd() < max(F, 0.35)) { T *= F / max(F, 0.35); ro = p + vec3(0.0, 0.002, 0.0); rd = reflect(rd, n); rd.y = max(rd.y, 1e-4); spec = true; continue; }
      T *= (1.0 - F) / (1.0 - max(F, 0.35)); alb = u_bottom; n = vec3(0.0, 1.0, 0.0);
    } else {
      if (m > 1.5 && m < 2.5) break;
      alb = m > 2.5 ? 0.36 : (m > 0.5 ? 0.26 : 0.34);
      // Every slab poured a little differently; joints and tie holes.
      alb *= 0.93 + 0.14 * h21(floor(p.xy * vec2(0.41, 0.83) + p.zy * vec2(0.42, 0.0)));
      if (m < 0.5 && spec) alb *= joints(p, n);
      if (m > 0.5 && m < 1.5) alb *= 0.88 + 0.24 * h21(vec2(floor(p.y / 0.12), floor((p.x + p.z) / 1.7 + 0.5 * floor(p.y / 0.12))));
    }
    vec3 o = p + n * 0.002;
    // The sun.
    vec3 sd = sunDir(); float nl = dot(n, sd);
    if (nl > 0.0 && !blocked(o, sd, 300.0)) L += T * u_E * nl * (alb * 0.31831 + (wat ? 0.0 : ggx(n, sd, -rd, rough)));
    // The sun off the water, thrown up on to the walls.
    if (u_water == 1 && !wat && p.y > 0.05) {
      vec3 md = vec3(sd.x, -sd.y, sd.z); float nm = dot(n, md);
      if (nm > 0.0) {
        float tq = p.y / sd.y; vec3 q = p + md * tq;
        float F = 0.02 + 0.98 * pow(1.0 - sd.y, 5.0);
        if (!blocked(o, md, tq - 0.01) && !blocked(q + vec3(0.0, 0.003, 0.0), sd, 300.0)) L += T * u_E * nm * alb * 0.31831 * F * 2.2 * u_caus * caustic(q.xz * 1.5);
      }
    }
    // The sky, through one of the openings.
    int k = min(u_np - 1, int(rnd() * float(u_np)));
    vec4 pu = u_pu[k]; vec2 r2 = vec2(rnd(), rnd()) * 2.0 - 1.0; float ar = 4.0 * length(pu.xyz) * length(u_pv[k].xyz);
    if (pu.w > 0.5) { float a = 6.2831853 * r2.x, r = sqrt(abs(r2.y)); r2 = r * vec2(cos(a), sin(a)); ar *= 0.785398; }
    vec3 tp = u_pc[k].xyz + pu.xyz * r2.x + u_pv[k].xyz * r2.y, dl = tp - o; float d2 = dot(dl, dl), dd = sqrt(d2); dl /= dd;
    vec3 pn = normalize(cross(pu.xyz, u_pv[k].xyz)); float cs = dot(n, dl), cp = abs(dot(pn, dl));
    if (cs > 0.0 && !blocked(o, dl, dd - 0.01)) L += T * alb * 0.31831 * u_sky * cs * cp * ar / max(d2, 0.5) * float(u_np);
    // On.
    T *= alb; ro = o; rd = cosDir(n); spec = false;
    if (T < 0.002) break;
  }
  if (!(L.x < 1e6)) L = vec3(0.0);
  frag = vec4(min(L, 60.0), 1.0);
}`;
export const BAKE = HEAD + `uniform sampler2D u_bp, u_bn;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  st = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(u_seed) * 26699u; rnd(); st ^= uint(px.y) * 7919u; rnd();
  vec3 p = texelFetch(u_bp, px, 0).xyz, n = texelFetch(u_bn, px, 0).xyz;
  if (dot(n, n) < 0.5) { frag = vec4(0.0); return; }
  float L = 0.0, T = 1.0, alb = 1.0;
  for (int b = u_zero; b < 6; b++) {
    vec3 o = p + n * 0.004;
    if (b > 0) {
      vec3 sd = sunDir(); float nl = dot(n, sd);
      if (nl > 0.0 && !blocked(o, sd, 300.0)) L += T * alb * u_E * nl * 0.31831;
    }
    int k = min(u_np - 1, int(rnd() * float(u_np)));
    vec4 pu = u_pu[k]; vec2 r2 = vec2(rnd(), rnd()) * 2.0 - 1.0; float ar = 4.0 * length(pu.xyz) * length(u_pv[k].xyz);
    if (pu.w > 0.5) { float a = 6.2831853 * r2.x, r = sqrt(abs(r2.y)); r2 = r * vec2(cos(a), sin(a)); ar *= 0.785398; }
    vec3 dl = u_pc[k].xyz + pu.xyz * r2.x + u_pv[k].xyz * r2.y - o; float d2 = dot(dl, dl), dd = sqrt(d2); dl /= dd;
    float cs = dot(n, dl), cp = abs(dot(normalize(cross(pu.xyz, u_pv[k].xyz)), dl));
    if (cs > 0.0 && !blocked(o, dl, dd - 0.01)) L += T * alb * 0.31831 * u_sky * cs * cp * ar / max(d2, 0.5) * float(u_np);
    T *= alb;
    vec3 rd = cosDir(n); bool ok = false; float m = 0.0;
    // On to the next surface (off the water, if it is there first).
    for (int w = u_zero; w < 2; w++) {
      float t; bool hit = trace(o, rd, 400.0, false, t, m, n);
      float tw = u_water == 1 && rd.y < -1e-5 && o.y > 0.0 ? -o.y / rd.y : 1e9;
      if (tw < t && w == 0) { T *= 0.02 + 0.98 * pow(1.0 + rd.y, 5.0); o += rd * tw + vec3(0.0, 0.002, 0.0); rd.y = -rd.y; continue; }
      ok = hit && !(m > 1.5 && m < 2.5); p = o + rd * t; break;
    }
    if (!ok || T < 0.003) break;
    alb = m > 2.5 ? 0.36 : (m > 0.5 ? 0.26 : 0.34);
  }
  frag = vec4(L < 1e5 ? L : 0.0, 0.0, 0.0, 1.0);
}`;
