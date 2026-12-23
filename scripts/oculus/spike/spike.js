/**
 * Oculus plan (1.3): can the rooms run in real time? The planned technique at its real cost, not the style itself:
 *   geometry   plain meshes, rasterised, multisampled edges
 *   bounce     baked by the path tracer into one number a point (the rooms are grey; the light's colour is live)
 *   sun        a shadow map drawn every frame (the sun moves), soft edges
 *   water      the room drawn again from under the floor (a true mirror), Fresnel, caustics thrown back on the walls
 *   shafts     each opening's beam is a prism along the sun: its span on a ray is exact, then a few shadow taps in it
 *   finish     the app's own post chain (ArtPost)
 * window.spike: load(room), draw(cam, w, h, quality, sunTurn), cost(...).
 */
import { ArtPost } from '/src/engine/art-post.ts';
import { ROOMS, bvh } from '../geometry.mjs';
import { BAKE } from '../tracer.mjs';
import pA from '/src/assets/monolith/panels-a.jpg?url';
import pN from '/src/assets/monolith/panels-n.png?url';
import sA from '/src/assets/monolith/weathered-a.jpg?url';
import sN from '/src/assets/monolith/weathered-n.png?url';

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear');
const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
uniform sampler2DShadow u_sm; uniform mat4 u_sunVP; uniform vec3 u_sun, u_sunCol, u_eye; uniform float u_smTexel;
float sun1(vec3 p) { vec4 s = u_sunVP * vec4(p, 1.0); return max(abs(s.x), abs(s.y)) > 0.998 ? 0.0 : texture(u_sm, s.xyz * 0.5 + 0.5); }
float p5(float x) { x = clamp(1.0 - x, 0.0, 1.0); float y = x * x; return y * y * x; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float phase(float c) { float g = 0.45, g2 = g * g; return mix(0.0796, 0.0796 * (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5), 0.65); }
`;
const FULL = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }`;
const MESH_V = `#version 300 es
layout(location = 0) in vec3 a_p; layout(location = 1) in vec3 a_n; layout(location = 2) in vec2 a_m;
uniform mat4 u_vp; uniform float u_flip; invariant gl_Position; centroid out vec3 v_p; out vec3 v_n; centroid out vec2 v_m;
void main() { v_p = a_p; v_n = a_n; v_m = a_m; gl_Position = u_vp * vec4(a_p.x, a_p.y * u_flip, a_p.z, 1.0); }`;
const MESH_F = COMMON + `
centroid in vec3 v_p; in vec3 v_n; centroid in vec2 v_m; uniform float u_flip, u_caus, u_sky; uniform int u_taps; uniform vec4 u_pool; uniform sampler2D u_a0, u_n0, u_a1, u_n1, u_net;
out vec4 frag;
void main() {
  if (u_flip < 0.0 && v_p.y < 0.0) discard;
  vec3 N = normalize(v_n), eye = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), V = normalize(eye - v_p);
  if (dot(N, V) < 0.0) N = -N;
  if (v_m.x > 1.5 && v_m.x < 2.5) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 a = abs(N); int ax = a.y > 0.7 ? 1 : (a.x > a.z ? 0 : 2);
  vec2 uv = (ax == 1 ? v_p.xz : (ax == 0 ? v_p.zy : v_p.xy)) / 4.8;
  bool st = v_m.x > 0.5 && v_m.x < 1.5;
  float v_l; vec3 al = st ? texture(u_a1, uv).rgb : texture(u_a0, uv).rgb; vec3 nr = st ? texture(u_n1, uv).rgb : texture(u_n0, uv).rgb;
  // The scan's own detail at the bake's albedo.
  v_l = texture(u_net, v_p.xz * 0.01 + v_p.y * 0.013).r;   // stands in for the light map's cost
  float am = dot(st ? textureLod(u_a1, uv, 12.0).rgb : textureLod(u_a0, uv, 12.0).rgb, vec3(0.333)), alb = dot(al, vec3(0.333)) / am * (st ? 0.26 : 0.34), rough = clamp(nr.z, 0.3, 0.9);
  vec3 T = ax == 0 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), B = ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 n = normalize(N + (T * (nr.x * 2.0 - 1.0) + B * (nr.y * 2.0 - 1.0)) * 0.7);
  float nl = dot(N, u_sun), L = alb * max(v_m.y + v_l * 1e-6, 0.0);
  if (nl > 0.0) {
    // The sun, its edge as soft as a sun half a degree wide makes it.
    float s = 0.0, r0 = ign(gl_FragCoord.xy) * 6.2832; vec3 U = normalize(cross(u_sun, vec3(0.0, 0.31, 1.0))), W = cross(u_sun, U), o = v_p + N * 0.04;
    for (int i = 0; i < 16; i++) { if (i >= u_taps) break; float an = r0 + float(i) * 2.39996, r = sqrt((float(i) + 0.5) / float(u_taps)) * 0.11; s += sun1(o + U * cos(an) * r + W * sin(an) * r); }
    s /= float(u_taps);
    vec3 H = normalize(u_sun + V); float a2 = rough * rough; a2 *= a2; float nh = max(dot(n, H), 0.0), d = nh * nh * (a2 - 1.0) + 1.0, F = 0.04 + 0.96 * p5(dot(H, V));
    L += s * u_sunCol.x * (max(dot(n, u_sun), 0.0) * alb * 0.31831 + nl * a2 / (3.14159 * d * d) * F * 0.25 / max(0.08, max(dot(n, V), nl)));
  }
  // The water's light, thrown back up.
  vec3 md = vec3(u_sun.x, -u_sun.y, u_sun.z); float nm = dot(n, md);
  if (u_caus > 0.0 && nm > 0.0 && v_p.y > 0.05) {
    float tq = v_p.y / u_sun.y; vec3 q = v_p + md * tq;
    bool in_ = u_pool.z < u_pool.x ? length(q.xz) < u_pool.x : all(greaterThan(q.xz, u_pool.xy)) && all(lessThan(q.xz, u_pool.zw));
    if (in_) L += sun1(q + vec3(0.0, 0.05, 0.0)) * u_sunCol.x * nm * alb * 0.31831 * (0.02 + 0.98 * p5(u_sun.y)) * 2.2 * u_caus * texture(u_net, q.xz / 24.0).r * 5.0;
  }
  frag = vec4(vec3(max(L, 0.0)), 1.0);
}`;
const WATER_F = COMMON + `
centroid in vec3 v_p; in vec3 v_n; centroid in vec2 v_m; uniform sampler2D u_ref; uniform vec2 u_res; uniform float u_bottom;
out vec4 frag;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec3 V = normalize(u_eye - v_p); float d = distance(u_eye, v_p);
  vec2 e = vec2(vn(v_p.xz * 3.1) + 0.6 * vn(v_p.xz * 7.7) - 0.8, vn(v_p.xz * 3.1 + 31.0) + 0.6 * vn(v_p.xz * 7.7 + 9.0) - 0.8);
  vec3 n = normalize(vec3(e.x * 0.0016, 1.0, e.y * 0.0022));
  float F = 0.02 + 0.98 * p5(dot(V, n));
  vec2 uv = gl_FragCoord.xy / u_res + vec2(e.x, e.y * 2.0) * 0.0007;
  vec3 c = texture(u_ref, uv).rgb * F;
  c += (1.0 - F) * u_bottom * 0.31831 * sun1(v_p + vec3(0.0, 0.05, 0.0)) * u_sunCol.x * u_sun.y;
  frag = vec4(c, 1.0);
}`;
// Beams: for every opening, the exact stretch of the ray inside its prism of sunlight, then a few shadow taps in it.
const SHAFT_F = COMMON + `
uniform sampler2D u_depth, u_rdepth; uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_haze, u_water; uniform int u_np, u_n;
uniform vec4 u_pc[16], u_pu[16], u_pv[16]; uniform vec2 u_nf;
out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
float beam(vec3 ro, vec3 rd, float t1, float j) {
  float L = 0.0;
  for (int k = 0; k < 16; k++) {
    if (k >= u_np) break;
    vec3 U = u_pu[k].xyz, W = u_pv[k].xyz, N = cross(U, W); float sn = dot(u_sun, N);
    if (abs(sn) < 1e-4) continue;
    // Slide the ray along the sun on to the opening's plane: a straight line there, clipped to its shape.
    vec3 o = ro - u_pc[k].xyz; o -= u_sun * dot(o, N) / sn; vec3 d = rd - u_sun * dot(rd, N) / sn;
    vec2 a = vec2(dot(o, U) / dot(U, U), dot(o, W) / dot(W, W)), b = vec2(dot(d, U) / dot(U, U), dot(d, W) / dot(W, W));
    float s0, s1;
    if (u_pu[k].w > 0.5) { float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A * C; if (D <= 0.0) continue; D = sqrt(D); s0 = (-B - D) / A; s1 = (-B + D) / A; }
    else { vec2 iv = 1.0 / (b + vec2(lessThan(abs(b), vec2(1e-6))) * 1e-6), m0 = (-1.0 - a) * iv, m1 = (1.0 - a) * iv, mn = min(m0, m1), mx = max(m0, m1); s0 = max(mn.x, mn.y); s1 = min(mx.x, mx.y); }
    s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) continue;
    float v = 0.0; for (int i = 0; i < 16; i++) { if (i >= u_n) break; v += sun1(ro + rd * mix(s0, s1, (float(i) + j) / float(u_n))); }
    L += v / float(u_n) * (s1 - s0);
  }
  return L * phase(dot(rd, u_sun));
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, ndc = uv * 2.0 - 1.0; vec3 r = u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y; float rl = length(r); vec3 rd = r / rl;
  float t = lin(textureLod(u_depth, uv, 0.0).r) * rl, j = ign(gl_FragCoord.xy), L = beam(u_eye, rd, t, j);
  float tw = rd.y < 0.0 ? -u_eye.y / rd.y : 1e9;
  if (u_water > 0.5 && tw < t + 0.05 + 0.01 * t) { float t2 = lin(textureLod(u_rdepth, uv, 0.0).r) * rl - tw; vec3 q = u_eye + rd * tw, m = vec3(rd.x, -rd.y, rd.z); L += beam(q, m, max(t2, 0.0), j) * (0.02 + 0.98 * p5(-rd.y)); }
  frag = vec4(L * u_haze * u_sunCol.x, t, 0.0, 1.0);
}`;
const COMP_F = `#version 300 es
precision highp float; uniform sampler2D u_col, u_sh; uniform vec2 u_res; uniform float u_ev; out vec4 frag;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res, tx = 1.0 / vec2(textureSize(u_sh, 0)); float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(u_sh, uv + vec2(float(x), float(y)) * tx).r;
  vec3 c = (texture(u_col, uv).rgb + s / 9.0) * u_ev;
  // Graded here (the app's own curve expects display-referred light): a toe that keeps black black, a tight shoulder.
  vec3 t = c * c / (c + 0.03), y = t * (1.0 + t / 14.0) / (1.0 + t * 0.95);
  frag = vec4((pow(min(y, 1.0), vec3(1.0 / 2.2)) * 0.985 + max(c - 2.2, 0.0) * 0.06) * vec3(1.0, 0.985, 0.955), 1.0);
}`;
const NET_F = `#version 300 es
precision highp float; out vec4 frag; void main() {
  // A tiling net of light under ripples (the waves' wavelengths divide the tile).
  vec2 p = gl_FragCoord.xy / 1024.0 * 6.2831853; float xx = 0.0, yy = 0.0, xy = 0.0;
  for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996, k = 5.2 * pow(1.17, float(i)); vec2 d = floor(vec2(cos(a), sin(a)) * k + 0.5), u = d / length(d), e = floor(vec2(-d.y, d.x) * 0.4 + 0.5);
    float w = sin(dot(p, d) + float(i) * 1.7 + 0.9 * sin(dot(p, e))) * 0.30; xx += w * u.x * u.x; yy += w * u.y * u.y; xy += w * u.x * u.y; }
  float J = (1.0 + xx) * (1.0 + yy) - xy * xy; frag = vec4(min(0.38 / (abs(J) + 0.045), 5.0) / 5.0); }`;

function prog(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.log('shader', gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.log('link', gl.getProgramInfoLog(p));
  const L = {}; return { p, u: (n) => (n in L ? L[n] : (L[n] = gl.getUniformLocation(p, n))) };
}
const setU = (P, o) => { let unit = 0; for (const [k, v] of Object.entries(o)) { const l = P.u(k); if (!l) continue;
  if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
  else if (typeof v === 'number') gl.uniform1f(l, v); else if (v.int !== undefined) gl.uniform1i(l, v.int); else if (v.v4) gl.uniform4fv(l, v.v4);
  else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform2fv(l, v); } gl.activeTexture(gl.TEXTURE0); };
const tex = (w, h, int, fmt, ty, f, d = null) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, ty, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, f); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t; };
const nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mm = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return o; };

const t0 = performance.now();
const P = { mesh: prog(MESH_V, MESH_F), water: prog(MESH_V, WATER_F), depth: prog(MESH_V, `#version 300 es
precision highp float; void main() {}`), pre: prog(MESH_V, `#version 300 es
precision highp float; centroid in vec3 v_p; uniform float u_flip; void main() { if (u_flip < 0.0 && v_p.y < 0.0) discard; }`), shaft: prog(FULL, SHAFT_F), comp: prog(FULL, COMP_F), net: prog(FULL, NET_F) };
const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
sync(); const compileMs = performance.now() - t0;
const none = gl.createVertexArray();
const quad = (() => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); return v; })();
const img = async (u, srgb) => { const m = new Image(); m.src = u; await m.decode(); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
const M = { a0: await img(pA, true), n0: await img(pN, false), a1: await img(sA, true), n1: await img(sN, false) };
const fbOf = (c, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
const net = tex(1024, 1024, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
{ const f = fbOf(net); gl.viewport(0, 0, 1024, 1024); gl.useProgram(P.net.p); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.deleteFramebuffer(f); gl.bindTexture(gl.TEXTURE_2D, net); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT); }

let R = null, bakeP = null;
async function load(name, spp = 1024) {
  const r = ROOMS[name](), cell = 0.55, V = [], I = [];
  for (const [a, b, c, d, mat] of r.quads) {
    const l = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const nu = Math.min(160, Math.ceil(Math.max(l(a, b), l(d, c)) / cell)), nv = Math.min(160, Math.ceil(Math.max(l(a, d), l(b, c)) / cell));
    const n = nz(X([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]])), base = V.length / 8;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      // Sample just inside the patch's edges, so a corner isn't measured inside the next wall.
      const u = i / nu, v = j / nv, g = (x) => 0.02 / Math.max(x, 0.05), at = (s, t) => a.map((_, k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t);
      V.push(...at(u, v), ...n, mat, 0);
      (r.bp ??= []).push(...at(Math.min(1 - g(l(a, b)), Math.max(g(l(a, b)), u)), Math.min(1 - g(l(a, d)), Math.max(g(l(a, d)), v))), 0);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
  }
  const nV = V.length / 8, verts = new Float32Array(V), t1 = performance.now();
  // Bake: sky and bounces at every vertex, by the path tracer. Which side of a patch faces the room isn't known here, so
  // both are measured and the brighter one kept.
  bakeP ??= prog(FULL, BAKE);
  const b = bvh(r.tris, r.mats), pad = (a) => { const h = Math.ceil(a.length / 4096), o = new Float32Array(h * 4096); o.set(a); return tex(1024, h, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, o); };
  const tn = pad(b.nodes), tt = pad(b.tris), W = 1024, H = Math.ceil((nV * 2) / W), pp = new Float32Array(W * H * 4), pn = new Float32Array(W * H * 4);
  for (let i = 0; i < nV; i++) for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) { pp[(i * 2 + s) * 4 + k] = r.bp[i * 4 + k]; pn[(i * 2 + s) * 4 + k] = V[i * 8 + 3 + k] * (s ? -1 : 1); }
  const tp = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, pp), tq = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, pn), acc = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST), f = fbOf(acc);
  const arr = (k, w) => { const a = new Float32Array(64); r.portals.forEach((p, i) => a.set([...p[k], w(p)], i * 4)); return { v4: a }; };
  const ports = { u_pc: arr('c', () => 0), u_pu: arr('u', (p) => (p.disc ? 1 : 0)), u_pv: arr('v', () => 0), u_np: { int: r.portals.length } };
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(bakeP.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(none);
  setU(bakeP, { u_nodes: tn, u_tris: tt, u_bp: tp, u_bn: tq, u_count: { int: b.count }, u_zero: { int: 0 }, u_water: { int: r.water ? 1 : 0 }, u_sun: r.sun.dir, u_E: r.sun.E, u_sky: r.sky, ...ports });
  for (let s = 0; s < spp; s++) { gl.uniform1i(bakeP.u('u_seed'), s + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); if (s % 4 === 3) { const q = new Float32Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, q); await 0; } }
  const o = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, o); gl.disable(gl.BLEND);
  for (let i = 0; i < nV; i++) verts[i * 8 + 7] = Math.max(o[i * 8] / spp, o[i * 8 + 4] / spp);
  for (const t of [tn, tt, tp, tq, acc]) gl.deleteTexture(t); gl.deleteFramebuffer(f);
  const mk = (data, idx) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, n, of]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, of); }); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; };
  // The lean mesh, as the style will have it: the rooms' own big faces (light comes from a map, not from vertices).
  const lv = [], li = []; for (const [a, b, c, d, mat] of r.quads) { const n = nz(X([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [d[0] - b[0], d[1] - b[1], d[2] - b[2]])), q = lv.length / 8; for (const p of [a, b, c, d]) lv.push(...p, ...n, mat, r.sky * 0.02); li.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  const w = []; for (const [x, z] of [[-90, -90], [90, -90], [90, 90], [-90, -90], [90, 90], [-90, 90]]) w.push(x, 0, z, 0, 1, 0, 0, 0);
  // The room's outermost corners (for the sun's frustum).
  const hull = new Set(); for (let k = 0; k < 400; k++) { const y = 1 - (2 * k + 1) / 400, q = Math.sqrt(1 - y * y), d = [q * Math.cos(k * 2.39996), y, q * Math.sin(k * 2.39996)]; let best = -1e9, at = 0; for (let i = 0; i < r.tris.length; i += 3) { const x = r.tris[i] * d[0] + r.tris[i + 1] * d[1] + r.tris[i + 2] * d[2]; if (x > best) { best = x; at = i; } } hull.add(at); }
  R = { r, hull: [...hull].map((i) => [r.tris[i], r.tris[i + 1], r.tris[i + 2]]), ports, vao: mk(verts, new Uint32Array(I)), n: I.length, lean: mk(new Float32Array(lv), new Uint32Array(li)), ln: li.length, water: mk(new Float32Array(w)), tris: I.length / 3, bakeMs: performance.now() - t1 };
  return { tris: R.tris, bakeMs: R.bakeMs, compileMs };
}

const Q = { high: { scale: 1, ms: 4, ref: 1, sm: 4096, taps: 12, sh: 2, n: 8, bloom: 6 }, medium: { scale: 0.85, ms: 4, ref: 0.5, sm: 2048, taps: 6, sh: 2, n: 5, bloom: 5 }, low: { scale: 0.6, ms: 2, ref: 0.5, sm: 1024, taps: 4, sh: 3, n: 3, bloom: 4 } };
let T = null, post = null;
function targets(w, h, qn) {
  const key = `${w}x${h}${qn}`; if (T?.key === key) return T;
  const q = Q[qn], sw = Math.round(w * q.scale), sh = Math.round(h * q.scale), rw = Math.round(sw * q.ref), rh = Math.round(sh * q.ref), hw = Math.ceil(sw / q.sh), hh = Math.ceil(sh / q.sh);
  canvas.width = w; canvas.height = h;
  const D24 = [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], C = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];
  const t = { key, q, w, h, sw, sh, rw, rh, hw, hh };
  t.col = tex(sw, sh, ...C, gl.LINEAR); t.dep = tex(sw, sh, ...D24, gl.NEAREST); t.fb = fbOf(t.col, t.dep);
  t.rcol = tex(rw, rh, ...C, gl.LINEAR); t.rdep = tex(rw, rh, ...D24, gl.NEAREST); t.rfb = fbOf(t.rcol, t.rdep);
  t.scol = tex(hw, hh, ...C, gl.LINEAR); t.sfb = fbOf(t.scol);
  t.sm = tex(q.sm, q.sm, ...D24, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); t.smfb = fbOf(null, t.sm); gl.drawBuffers([gl.NONE]);
  t.mfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.mfb);
  for (const [a, f] of [[gl.COLOR_ATTACHMENT0, gl.RGBA16F], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, q.ms, f, sw, sh); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); }
  post ??= new ArtPost(gl); post.resize(sw, sh, w, h, q.bloom);
  return (T = t);
}
function draw(cam, w, h, qn, turn = 0, time = 0, lean = false) {
  const vao = lean ? R.lean : R.vao, count = lean ? R.ln : R.n, room = () => { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); };
  const t = targets(w, h, qn), q = t.q, r = R.r, c = r.cams[cam];
  const [sx, sy, sz] = r.sun.dir, ct = Math.cos(turn), st = Math.sin(turn), sun = [sx * ct + sz * st, sy, sz * ct - sx * st];
  const fwd = nz(c.target.map((x, i) => x - c.eye[i])), right = nz(X(fwd, [0, 1, 0])), up = X(right, fwd), ty = Math.tan((c.fov * Math.PI) / 360), tan = [(ty * w) / h, ty], n = 0.1, f = 260;
  const view = (e, u, v, d) => new Float32Array([u[0], v[0], -d[0], 0, u[1], v[1], -d[1], 0, u[2], v[2], -d[2], 0, -D(u, e), -D(v, e), D(d, e), 1]);
  const pr = new Float32Array([1 / tan[0], 0, 0, 0, 0, 1 / tan[1], 0, 0, 0, c.shift ?? 0, -(f + n) / (f - n), -1, 0, 0, (-2 * f * n) / (f - n), 0]), vp = mm(pr, view(c.eye, right, up, fwd));
  // The sun's own picture of the room.
  const sr = nz(X([-sun[0], -sun[1], -sun[2]], [0.01, 0.31, 1])), su = X(sr, sun.map((x) => -x)), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of R.hull) [D(p, sr), D(p, su), D(p, sun)].forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); });
  const S = [2 / (hi[0] - lo[0]), 2 / (hi[1] - lo[1]), -2 / (hi[2] - lo[2] + 4)], svp = new Float32Array([sr[0] * S[0], su[0] * S[1], sun[0] * S[2], 0, sr[1] * S[0], su[1] * S[1], sun[1] * S[2], 0, sr[2] * S[0], su[2] * S[1], sun[2] * S[2], 0, -(hi[0] + lo[0]) / (hi[0] - lo[0]), -(hi[1] + lo[1]) / (hi[1] - lo[1]), (hi[2] + lo[2]) / (hi[2] - lo[2] + 4), 1]);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.smfb); gl.viewport(0, 0, q.sm, q.sm); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
  gl.useProgram(P.depth.p); setU(P.depth, { u_vp: svp, u_flip: 1 }); room(); gl.disable(gl.POLYGON_OFFSET_FILL);
  const L = { u_sm: t.sm, u_sunVP: svp, u_sun: sun, u_sunCol: [r.sun.E, r.sun.E, r.sun.E], u_eye: c.eye }, mesh = { ...L, u_vp: vp, u_a0: M.a0, u_n0: M.n0, u_a1: M.a1, u_n1: M.n1, u_net: net, u_caus: r.caustics ?? 1, u_pool: { v4: r.pool.r ? [r.pool.r, 0, 0, 0] : r.pool.box } };
  const sky = r.sky; gl.clearColor(sky, sky, sky, 1);
  if (r.water) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.rfb); gl.viewport(0, 0, t.rw, t.rh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (lean) { gl.colorMask(false, false, false, false); gl.useProgram(P.pre.p); setU(P.pre, { u_vp: vp, u_flip: -1 }); room(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); gl.depthMask(false); } gl.useProgram(P.mesh.p); setU(P.mesh, { ...mesh, u_flip: -1, u_taps: { int: Math.max(3, q.taps >> 1) } }); room(); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.mfb); gl.viewport(0, 0, t.sw, t.sh); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (lean) { gl.colorMask(false, false, false, false); gl.useProgram(P.pre.p); setU(P.pre, { u_vp: vp, u_flip: 1 }); room(); gl.colorMask(true, true, true, true); gl.depthFunc(gl.EQUAL); gl.depthMask(false); } gl.useProgram(P.mesh.p); setU(P.mesh, { ...mesh, u_flip: 1, u_taps: { int: q.taps } }); room(); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  if (r.water) { gl.useProgram(P.water.p); setU(P.water, { ...L, u_vp: vp, u_flip: 1, u_ref: t.rcol, u_res: [t.sw, t.sh], u_bottom: r.bottom }); gl.bindVertexArray(R.water); gl.drawArrays(gl.TRIANGLES, 0, 6); }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.mfb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fb); gl.blitFramebuffer(0, 0, t.sw, t.sh, 0, 0, t.sw, t.sh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, t.sw, t.sh, 0, 0, t.sw, t.sh, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(none);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.sfb); gl.viewport(0, 0, t.hw, t.hh); gl.useProgram(P.shaft.p);
  setU(P.shaft, { ...L, ...R.ports, u_depth: t.dep, u_rdepth: t.rdep, u_res: [t.hw, t.hh], u_tan: tan, u_right: right, u_up: up, u_fwd: fwd, u_shift: c.shift ?? 0, u_haze: r.haze, u_water: r.water ? 1 : 0, u_n: { int: q.n }, u_nf: [n, f] }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  post.bindScene(); gl.useProgram(P.comp.p); setU(P.comp, { u_col: t.col, u_sh: t.scol, u_res: [t.sw, t.sh], u_ev: 2 ** (r.ev ?? 0) }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  post.apply(quad, { exposure: 1, bloom: 0.35, bloomThreshold: 1.02, grain: 0.03, vignette: 0.2, tonemap: 'none', flash: 0 }, time, 1);
}
window.spike = {
  nans() { const o = {}; for (const [k, fb, w, h] of [['col', T.fb, T.sw, T.sh], ['ref', T.rfb, T.rw, T.rh], ['shaft', T.sfb, T.hw, T.hh], ['post', post.scene.fb, T.sw, T.sh]]) { const a = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); let n = 0, at = null, mx = 0, mn = 1e9; for (let i = 0; i < a.length; i++) { mn = Math.min(mn, a[i]); if (!Number.isFinite(a[i])) { n++; at ??= [(i / 4) % w, Math.floor(i / 4 / w), a[i]]; } else mx = Math.max(mx, a[i]); } o[k] = { n, at, mx, mn, w, h }; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return JSON.stringify(o); },
  load, draw,
  cost(w, h, qn, lean, frames = 120) { for (let i = 0; i < 20; i++) draw('wide', w, h, qn, i * 0.002, i / 60, lean); sync(); const a = performance.now(); for (let i = 0; i < frames; i++) { draw('wide', w, h, qn, i * 0.002, i / 60, lean); sync(); } return (performance.now() - a) / frames; },
  shot(cam, w, h, qn, lean) { draw(cam, w, h, qn, 0, 0, lean); return canvas.toDataURL('image/jpeg', 0.93); },
};
