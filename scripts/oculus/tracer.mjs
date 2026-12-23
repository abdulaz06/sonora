/**
 * Oculus (1.3): the path tracer. BAKE gathers what one light
 * brings to each point of a list, for a surface of albedo 1: one number a point, since the rooms are grey and only the
 * light has colour. For the sky that is all of its light; for the sun and the second light only what has bounced (the
 * style draws their direct light live). bvh() builds the buffers it reads.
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
export const BAKE = HEAD + `uniform sampler2D u_bp, u_bn; uniform int u_light; uniform vec4 u_ch;   // u_light: 0 sky, 1 sun, 2 the cut (a beam from one panel)
const float NEAR = 2.5;
vec3 portal(int k, out float area, out vec3 pn) {
  vec4 pu = u_pu[k]; vec2 r = vec2(rnd(), rnd()) * 2.0 - 1.0; area = 4.0 * length(pu.xyz) * length(u_pv[k].xyz);
  if (pu.w > 0.5) { float a = 3.14159265 * r.x, q = sqrt(abs(r.y)); r = q * vec2(cos(a), sin(a)); area *= 0.785398; }
  pn = normalize(cross(pu.xyz, u_pv[k].xyz)); return u_pc[k].xyz + pu.xyz * r.x + u_pv[k].xyz * r.y;
}
float albOf(float m) { return m > 1.5 && m < 2.5 || m > 3.5 ? 0.02 : (m > 2.5 ? 0.36 : (m > 0.5 ? 0.26 : 0.34)); }
float fres(float c) { return 0.02 + 0.98 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
// Direct light of the beam at a point.
float direct(vec3 p, vec3 n) {
  float nl = dot(n, u_sun); if (nl <= 0.0) return 0.0;
  vec3 o = p + n * 0.004;
  if (u_light == 2) {
    vec3 N = normalize(cross(u_pu[0].xyz, u_pv[0].xyz)); float t = dot(u_pc[0].xyz - o, N) / dot(u_sun, N); if (t <= 0.05) return 0.0;
    vec3 q = o + u_sun * t - u_pc[0].xyz; vec2 k = vec2(dot(q, u_pu[0].xyz) / dot(u_pu[0].xyz, u_pu[0].xyz), dot(q, u_pv[0].xyz) / dot(u_pv[0].xyz, u_pv[0].xyz));
    return max(abs(k.x), abs(k.y)) > 1.0 || blocked(o, u_sun, t - 0.05) ? 0.0 : nl;
  }
  return blocked(o, sunDir(), 300.0) ? 0.0 : nl;
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  st = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(u_seed) * 26699u; rnd(); st ^= uint(px.y) * 7919u; rnd();
  vec3 p = texelFetch(u_bp, px, 0).xyz, n = texelFetch(u_bn, px, 0).xyz;
  if (dot(n, n) < 0.5) { frag = vec4(0.0); return; }
  float L = 0.0, T = 0.31831;
  for (int b = u_zero; b < 5; b++) {
    vec3 o = p + n * 0.004, pn; float ar; int k = min(u_np - 1, int(rnd() * float(u_np)));
    vec3 pp = portal(k, ar, pn); ar *= float(u_np);
    if (u_light == 0) {
      vec3 dl = pp - o; float d2 = dot(dl, dl), dd = sqrt(d2); dl /= dd; float cs = dot(n, dl), cp = abs(dot(pn, dl));
      if (cs > 0.0 && !blocked(o, dl, dd - 0.01)) L += T * cs * cp * ar / max(d2, 0.3);
    } else {
      // Follow the beam from the opening to where it lands; from there it lights this point (beyond NEAR: closer in,
      // the walk below finds it).
      vec3 q0 = pp - u_sun * 0.06, rd = -u_sun, nq; float t, m, W = ar * abs(dot(u_sun, pn)); bool hit = trace(q0, rd, 400.0, false, t, m, nq), direct_ = true;
      float tw = u_water == 1 && rd.y < -1e-5 && q0.y > 0.0 ? -q0.y / rd.y : 1e9; vec3 q = q0 + rd * t; float alb = albOf(m);
      if (tw < t) {
        float F = fres(-rd.y); direct_ = false; q = q0 + rd * tw; hit = true;
        if (rnd() < 0.5) { W *= 2.0 * (1.0 - F); alb = u_bottom; nq = vec3(0.0, 1.0, 0.0); }
        else { W *= 2.0 * F; vec3 q1 = q + vec3(0.0, 0.002, 0.0); rd.y = -rd.y; hit = trace(q1, rd, 400.0, false, t, m, nq); q = q1 + rd * t; alb = albOf(m); }
      }
      if (hit) {
        vec3 dl = q - o; float d2 = dot(dl, dl), dd = sqrt(d2); dl /= max(dd, 1e-4); float cs = dot(n, dl), cq = dot(nq, -dl);
        if (cs > 0.0 && cq > 0.0 && (!direct_ || dd >= NEAR) && !blocked(o, dl, dd - 0.02)) L += T * W * alb * 0.31831 * cs * cq / max(d2, 1.0);
      }
    }
    vec3 rd = cosDir(n); bool ok = false, mir = false; float m = 0.0, t = 0.0;
    // On to the next surface (off the water, if it is there first).
    for (int w = u_zero; w < 2; w++) {
      bool hit = trace(o, rd, 400.0, false, t, m, n);
      float tw = u_water == 1 && rd.y < -1e-5 && o.y > 0.0 ? -o.y / rd.y : 1e9;
      if (tw < t && w == 0) { T *= fres(-rd.y); o += rd * tw + vec3(0.0, 0.002, 0.0); rd.y = -rd.y; mir = true; continue; }
      if (!hit && mir && u_light == 0) L += T * 3.14159265;
      ok = hit; p = o + rd * t; break;
    }
    if (!ok) break;
    T *= albOf(m);
    if (u_light > 0 && (mir || t < NEAR)) L += T * direct(p, n);
    if (T < 0.0006) break;
  }
  frag = u_ch * (L < 1e5 ? L : 0.0);
}`;

/** A bounding volume hierarchy, flattened depth first with skip links (no stack in the shader). order[i]: the triangle stored i-th. */
export function bvh(tris, mats) {
  const n = tris.length / 9;
  const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), ce = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const a = tris[i * 9 + k], b = tris[i * 9 + 3 + k], c = tris[i * 9 + 6 + k];
    lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); ce[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2;
  }
  const idx = [...Array(n).keys()], nodes = [], order = [];
  const area = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; return x * y + y * z + z * x; };
  const bounds = (ids) => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const i of ids) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], lo[i * 3 + k]); b[k] = Math.max(b[k], hi[i * 3 + k]); } return [a, b]; };
  const build = (ids) => {
    const me = nodes.length, [a, b] = bounds(ids);
    nodes.push({ a, b, first: 0, count: 0, skip: 0 });
    let best = null;
    if (ids.length > 3) for (let k = 0; k < 3; k++) {
      // Binned surface-area heuristic.
      const c0 = Math.min(...ids.map((i) => ce[i * 3 + k])), c1 = Math.max(...ids.map((i) => ce[i * 3 + k]));
      if (c1 - c0 < 1e-5) continue;
      for (let s = 1; s < 12; s++) {
        const cut = c0 + ((c1 - c0) * s) / 12;
        const l = ids.filter((i) => ce[i * 3 + k] < cut), r = ids.filter((i) => ce[i * 3 + k] >= cut);
        if (!l.length || !r.length) continue;
        const cost = area(...bounds(l)) * l.length + area(...bounds(r)) * r.length;
        if (!best || cost < best.cost) best = { cost, l, r };
      }
    }
    if (best) { build(best.l); build(best.r); } else { nodes[me].first = order.length; nodes[me].count = ids.length; order.push(...ids); }
    nodes[me].skip = nodes.length;
  };
  build(idx);
  const N = new Float32Array(nodes.length * 8), T = new Float32Array(n * 12);
  nodes.forEach((x, i) => N.set([...x.a, x.skip, ...x.b, x.count ? x.first * 16 + x.count : 0], i * 8));
  order.forEach((i, j) => {
    const v = tris.subarray(i * 9, i * 9 + 9);
    T.set([v[0], v[1], v[2], mats[i], v[3] - v[0], v[4] - v[1], v[5] - v[2], 0, v[6] - v[0], v[7] - v[1], v[8] - v[2], 0], j * 12);
  });
  return { nodes: N, tris: T, count: nodes.length, order };
}
