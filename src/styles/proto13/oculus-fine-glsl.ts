/**
 * Oculus (1.3, D124): the shaders of a room seen from close by, for the rooms the camera flies through.
 *
 *   OPEN    the way the sun comes in, worked out exactly: the round opening, the lid over it and the blades across it. Its
 *           edge is as soft as half a degree of sun makes it that far down, with no shadow map in it (that one only knows
 *           what stands inside the room)
 *   MESH    three concretes at full size, laid panel by panel as they were cast (no two panels alike); stains, worn corners; the
 *           slit is a well three metres deep, looked into: slabs across it, a tube of light at its far end. The pockets in the wall
 *           are lit by lines of light nobody sees, at foot, head and sides, each worked out exactly, and what they throw out through
 *           the opening lies on the walk (which of them burn, and how, is oculus-show.ts's business)
 *   CAUS    the ripples' light as light: a sheet of it, bent by the waves and folded on to the floor or the wall, brightest
 *           where it folds
 *   WATER   a surface with nothing under it but depth: the beam goes on down, dim and soft, the blades' bars in it,
 *           until the water has taken it; rings where rain falls
 *   SHAFT   the beam as sheets between the blades (exact along the ray), with vapour curling in it and nowhere else
 *   SKY     what is past the opening: cloud on the move, the sun burning through it, the blades with their ring and axle, and
 *           the light creeping round the slab that slides over it all
 *   RAIN    drops in the beam and the small crowns they throw up
 *   GRADE   as every room's, with a shutter: what the camera's own movement smears in the time a film camera's stays open
 */
import { COMMON, GRADE_F } from './oculus-glsl';

/** The pool's radius (m). It has no floor. */
export const POOL = { r: 19.6 } as const;
/** The pockets: the wall they are in, their back, their floor, how tall and how wide (half, as an angle) they are; how far in their lights sit (oculus-rooms.ts has the drum). */
export const NICHE = { r: 24, back: 27.6, floor: 0.41, tall: 8.99, half: 0.11781, light: 26.85 } as const;
const f1 = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));

export const SLIT = `/** The slit's light: eight bays, one over the other, with a slab of concrete between each two. v: from its foot (-1) to its head (1); s: how soft, in bays. */
float bay(float i) { return i < 0.0 || i > 7.0 ? 0.0 : texelFetch(u_run, ivec2(16 + int(i), 0), 0).b; }
float bays(float v, float s) {
  float x = v * 4.0 + 4.0, n = floor(x), l = 0.0; for (float k = -1.0; k < 1.5; k += 1.0) l += bay(n + k) * (1.0 - smoothstep(0.45 - s, 0.45 + s, abs(x - n - k - 0.5))); return l;
}
/** How much of the slit's light reaches p. */
float cutF(vec3 p) {
  float t = dot(u_cutC - p, u_cutN) / dot(u_cut, u_cutN); if (t <= 0.02) return 0.0;
  vec3 q = p + u_cut * t - u_cutC; float kv = dot(q, u_cutV); vec2 k = abs(vec2(dot(q, u_cutU), kv)); float b = 0.05 + 0.017 * t; if (max(k.x, k.y) > 1.0) return 0.0;
  vec3 s = (u_cutVP * vec4(p, 1.0)).xyz; return smoothstep(1.0, 1.0 - b, k.x) * smoothstep(1.0, 1.0 - b * 0.12, k.y) * bays(kv, min(0.04 + 0.013 * t, 0.45)) * texture(u_csm, s * 0.5 + 0.5);
}
`;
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
/** How much of the beam is let through here (the light show moves it): soft windows sliding across the opening. x: across the blades (m). */
float gate(float x) { return texture(u_run, vec2(x / (2.1 * u_op.x) + 0.5, 0.5)).a; }
float sunAt(vec3 p, float soft) {
  float s = 0.0058 * max(u_op.y - p.y, 0.4) / u_sun.y + soft, o = hole(p, s); if (o <= 0.0) return 0.0;
  float x = across(p); return o * between(x - s, x + s, u_lv.y) * gate(x);
}
${SLIT}`;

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

/** What one room's surfaces have of their own; the rest is every room's (the drum's parts: DRUM_MESH; the halls': oculus-hall-glsl.ts). */
export interface MeshParts {
  /** hole, gate, sunAt, bay, bays, cutF: how the light comes in. */ open: string;
  /** Which surfaces are smooth-cast (`dome`). */ kind: string;
  /** Functions of its own, and what they need. */ lampFns: string;
  /** How its concrete is laid (al, nr, mean, uv, dx, dy, id, rnd, m), and the joints drawn on it. */ lay: string; joints: string;
  /** How far under the place where water runs from a wall is (m). */ top: string;
  /** Its show lights, added to L, and whatever else glows. */ lamps: string; more: string;
  /** Is q in the pool; how near its shore; how high the ripples' light climbs. */ inPool: string; shore: string; causTop: string;
}
/** The room's surfaces, from its own parts. */
export const meshOf = (o: MeshParts): string => COMMON + o.open + `
centroid in vec3 v_p; in vec3 v_n; in vec4 v_t; centroid in vec2 v_uv; centroid in vec2 v_lm; centroid in vec4 v_e; flat in float v_m;
uniform float u_flip, u_caus, u_bnc, u_skyF, u_px, u_cutOn, u_cap, u_strokeM, u_climb; uniform vec3 u_lsA, u_lsB, u_land, u_lampCol, u_hitCol, u_cutF, u_mean3, u_all; uniform vec4 u_pk[32]; uniform vec4 u_wk, u_pool;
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
/** What a line of light gives a surface (a little less far off than it should: its glass throws it at the wall). v: across the line, to it; np: the surface's normal, that way; nl: its normal along the line; a to b: the line's ends, from the point. */
float strip(vec2 np, float nl, vec2 v, float a, float b) { float d = dot(v, v) + 0.02, A = inversesqrt(d + a * a), B = inversesqrt(d + b * b); return max(dot(np, v) / d * (b * B - a * A) + nl * (A - B), 0.0) / (1.0 + 0.07 * d); }
${o.lampFns}void main() {
  if (v_m > 3.5 && v_m < 4.5) {
    // The slit: a well three metres deep, looked into. Slabs of concrete across it, a tube of light standing at its far end.
    vec3 Un = normalize(u_cutU), Vn = normalize(u_cutV), rd = normalize(v_p - vec3(u_eye.x, u_eye.y * u_flip, u_eye.z)); float W = 1.0 / length(u_cutU), H = 1.0 / length(u_cutV), h = H / 4.0, dn = max(abs(dot(rd, u_cutN)), 0.02), far = length(v_p - vec3(u_eye.x, u_eye.y * u_flip, u_eye.z));
    vec2 o = vec2(dot(v_p - u_cutC, Un), dot(v_p - u_cutC, Vn)), d = vec2(dot(rd, Un), dot(rd, Vn)) / dn; const float Z0 = 0.30, ZB = 2.7;
    float zs = abs(d.x) < 1e-4 ? 1e3 : ((d.x > 0.0 ? W : -W) - o.x) / d.x, y0 = o.y + d.y * Z0, b = (y0 + H) / h, f = (fract(b) - 0.5) * h, hh = 0.5 * h - 0.06, zf = abs(d.y) < 1e-4 ? 1e3 : Z0 + ((d.y > 0.0 ? hh : -hh) - f) / d.y;
    float zz = min(zs, ZB); bool fin = zf < zz; if (fin) zz = max(zf, Z0); vec2 q = o + d * zz; float lev = bay(clamp(floor(b), 0.0, 7.0)) + 0.006; vec3 c;
    if (!fin && zs >= ZB) {
      // The tube, its glass, and the pale wall it stands against.
      float tube = smoothstep(0.075 + u_px * far, 0.055, abs(q.x)); c = u_cutF * lev * (2.4 * tube + 0.24 * exp(-abs(q.x) / 0.11) + 0.060 * (0.6 + 0.4 * luma(texture(u_a1, q / 2.6).rgb) / u_mean3.y));
    } else {
      float tex = luma(textureLod(u_a1, (fin ? vec2(q.x, zz) : vec2(zz, q.y)) / 2.2, log2(1.0 + u_px * far * 500.0)).rgb) / u_mean3.y, r = ZB - zz, to = fin ? length(vec2(q.x, r)) : length(vec2(W, r)), cs = fin ? 0.35 * h / (0.35 * h + r) + 0.05 : W / to;
      c = u_cutF * lev * 0.12 * tex * (0.45 + 0.55 * cs) / (0.25 + to * to * 0.55) * (fin ? 0.8 : 1.0);
    }
    // Mist stands in it too; and the slabs' faces, dark against it all.
    c += u_cutF * lev * 0.010 * zz; vec3 room = 0.05 * (u_sunCol * u_bnc * 0.0045 + u_skyCol * 0.05) * luma(texture(u_a0, o / 3.0).rgb) / u_mean3.x * 4.0; if (zs < Z0) c += room;
    c = mix(room + u_cutF * bays(y0 / H, 0.5) * 0.004, c, zs < Z0 ? 1.0 : smoothstep(hh + max(0.012, 0.8 * u_px * far), hh - max(0.012, 0.8 * u_px * far), abs(f)));
    frag = vec4(min(c, vec3(u_cap)), 1.0); return;
  }
  if (v_m > 1.5 && v_m < 2.5) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 N = normalize(v_n), eye = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), V = eye - v_p; float dist = length(V); V /= dist;
  if (dot(N, V) < 0.0) N = -N;
  vec3 T = normalize(v_t.xyz), B = normalize(cross(N, T)) * v_t.w;
  bool steel = v_m > 4.5, step_ = v_m > 2.5 && !steel, dome = ${o.kind};
${o.lay}  float lum = luma(al) / mean, big = luma(texture(u_a1, v_uv.yx / 23.0 + 0.37).rgb) / u_mean3.y;
  vec3 alb = mix(vec3(luma(al)), al, 0.45) / mean * (step_ ? 0.27 : 0.33) * mix(1.0, big, 0.55) * (0.90 + 0.20 * h2(id + 3.7).x);
  float rough = clamp(nr.z * 1.02, 0.30, 0.95); vec2 bump = (nr.xy * 2.0 - 1.0) * 1.15;
${o.joints}  // Water has run down it for years: from the foot of the dome, from the heads of the niches.
  if (!step_ && !steel && abs(N.y) < 0.5) {
    float a = luma(texture(u_a1, vec2(m.x / 4.7, v_p.y / 37.0 + 0.21)).rgb) / u_mean3.y, top = ${o.top}, s = smoothstep(1.02, 0.80, a) * (dome ? 0.5 : exp(-top / 6.5) + 0.25);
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
  // What the show's lights throw all round comes back off the walls as the daylight does: every hit shows the room for a moment.
  amb += (0.35 * a.x + a.z * u_wk.x + dot(b, u_wk.yzw)) * u_all * kL;
  // (The sheen's roughness is the material's a step wide: single pores can't glint in light that comes from everywhere.)
  float soft = steel ? 0.3 : mix(clamp((step_ ? textureLod(u_n2, uv, 5.0).z : (dome ? textureLod(u_n1, uv, 5.0).z : textureLod(u_n0, uv, 5.0).z)) * 1.02, 0.45, 0.92), 0.13, wet * 0.85);
  float fr = 0.04 + (max(1.0 - soft, 0.04) - 0.04) * p5(max(dot(mix(N, n, edge ? 1.0 : 0.35), V), 0.0));
  vec3 Rf = reflect(-V, normalize(mix(N, n, edge ? 1.0 : 0.35))); float lobe = 0.35 + 2.2 * pow(max(dot(Rf, dS), 0.0), mix(18.0, 4.0, soft));
  if (steel) fr = 0.5;
  vec3 L = alb * amb + (sky + bnc) * fr * lobe * (1.0 - 0.45 * soft);
  float nl = max(dot(N, u_sun), edge ? dot(n, u_sun) : -1.0);
  if (nl > 0.0) {
    float s = sunAt(v_p, 0.0); if (s > 0.002) s *= inside(v_p + N * 0.025) * smoothstep(0.0, 0.05, edge ? nl : dot(N, u_sun));
    if (s > 0.002) L += s * rn.x * u_sunCol * (max(dot(n, u_sun), 0.0) * alb * 0.31831 + max(nl, 0.0) * ggx(n, u_sun, V, rough) * (steel ? 6.0 : 1.0));
  }
${o.lamps}${o.more}  if (u_cutOn > 0.5) { float cl = dot(n, u_cut); if (cl > 0.0) L += cutF(v_p + N * 0.03) * u_cutCol * (cl * alb * 0.31831 + cl * ggx(n, u_cut, V, rough)); }
  // The water's light, thrown back up: bright lines where its ripples fold it, crossing and drifting, softer the further up.
  vec3 md = vec3(u_sun.x, -u_sun.y, u_sun.z); float nm = dot(n, md), wide = length(fwidth(v_p.xz) + fwidth(v_p.y));
  if (u_caus > 0.0 && nm > 0.0 && v_p.y > 0.03 && ${o.causTop}) {
    float far = v_p.y / u_sun.y; vec3 q = v_p + md * far; q.y = 0.0;
    if (${o.inPool}) {
      // (Light that lands on the steps comes back dull: it fades out over the pool's last two metres.)
      float s = sunAt(q, 0.05 + 0.02 * far) * ${o.shore};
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
  // As bright as it may get: eased in, not cut off, so stone in the full sun of a drop is still stone.
  L = max(L, 0.0); float top = max(L.r, max(L.g, L.b)) / u_cap; if (top > 0.6) L *= min(0.6 + 0.4 * log(1.0 + (top - 0.6) / 0.4) / 2.97, 1.0) / top;
  frag = vec4(L, 1.0);
}`;
/** A pocket's light. (NR, NB, NL: how far out its opening, its back and its lights are; NF: its floor; NH: how tall; WF, WB, WL: half its width at each.) */
export const POCKET = `/** Pocket i's light at p (x: across, y: above its floor, z: out from the drum's middle), n the normal in the same axes. */
vec3 pocket(float i, vec3 p, vec3 n) {
  int k = int(mod(i + 32.0, 16.0)) * 2; vec4 q = u_pk[k], e = u_pk[k + 1]; if (q.x + q.y + q.z + q.w < 0.003) return vec3(0.0);
  float dz = NL - p.z, y0 = e.x * NH - p.y, y1 = e.y * NH - p.y, all = 0.5 * (q.x + q.y) + 0.5 * (q.z + q.w) * (e.y - e.x), s = max(NR - p.z, 0.0);
  vec4 l = vec4(strip(n.yz, n.x, vec2(0.28 - p.y, dz), -WL - p.x, WL - p.x), strip(n.yz, n.x, vec2(NH - 0.28 - p.y, dz), -WL - p.x, WL - p.x), strip(n.xz, n.y, vec2(-WL - p.x, dz), y0, y1), strip(n.xz, n.y, vec2(WL - p.x, dz), y0, y1));
  // The floor takes it from the wall as much as from the lights: the nearer the opening, the more so.
  float fl = max(n.y, 0.0) * smoothstep(NL, NR, p.z); l *= mix(vec4(1.0), vec4(2.4, 22.0, 8.0, 8.0), fl); all *= 1.0 + 3.0 * fl;
  if (s > 0.0) {
    // Out on the walk: only what comes through the opening. From one side it falls out slanting, the pocket's shape drawn long.
    float t = (NL - NR) / dz, w = 0.07 + 0.11 * s, off = exp(-0.38 * s); vec2 x = abs(vec2(-WL, WL) + (p.x - vec2(-WL, WL)) * t);
    l *= off * vec4(vec2(smoothstep(WF + 0.2 + 0.9 * s, WF - 0.1 - 0.5 * s, abs(p.x))), smoothstep(WF + w, WF - w, x)); all *= off * smoothstep(WF + 0.3 + s, WF - 0.6, abs(p.x));
  }
  return mix(u_lampCol, u_hitCol, e.w) * (dot(l, q) * 0.125 + 0.004 * all);
}
`;
const DRUM_MESH: MeshParts = {
  open: OPEN,
  kind: `!step_ && !steel && v_p.y > 11.98`,
  lampFns: `const float NR = ${f1(NICHE.r)}, NB = ${f1(NICHE.back)}, NF = ${f1(NICHE.floor)}, NH = ${f1(NICHE.tall)}, NA = ${f1(NICHE.half)}, NL = ${f1(NICHE.light)}; const float WL = NL * NA, WF = NR * NA, WB = NB * NA;
${POCKET}`,
  lay: `  // Laid as it was cast: every panel is another piece of the material, and its joints are the material's own.
  vec2 m = v_uv, dx = dFdx(m), dy = dFdy(m), size = step_ ? vec2(3.2) : (dome ? vec2(4.2) : vec2(3.0)), cell = step_ ? vec2(1.6) : (dome ? vec2(3.6, 1e4) : vec2(1.5)), grid = step_ ? vec2(4.0) : (dome ? vec2(64.0) : vec2(16.0, 2.0));
  vec2 id = floor(m / cell), rnd = h2(id + (step_ ? 7.0 : 0.0)), uv = (m + floor(rnd * grid) / grid * size) / size; dx /= size; dy /= size;
  vec3 al, nr; float mean;
  if (step_) { al = textureGrad(u_a2, uv, dx, dy).rgb; nr = textureGrad(u_n2, uv, dx, dy).rgb; mean = u_mean3.z; }
  else if (dome) { al = textureGrad(u_a1, uv, dx, dy).rgb; nr = textureGrad(u_n1, uv, dx, dy).rgb; mean = u_mean3.y; }
  else { al = textureGrad(u_a0, uv, dx, dy).rgb; nr = textureGrad(u_n0, uv, dx, dy).rgb; mean = u_mean3.x; }
`,
  joints: `  if (dome) { float w = max(0.008, u_px * dist), j = min(fract(m.x / 3.6), 1.0 - fract(m.x / 3.6)) * 3.6; alb *= 1.0 - 0.4 * min(1.0, 0.009 / w) * (1.0 - smoothstep(0.0, 1.7 * w, j)); }
  if (!step_ && !dome && !steel) {
    // Where one pour met the next, and the holes the ties left, sharp close by and gone before they can shimmer.
    float w = max(0.007, u_px * dist), k = min(1.0, 0.012 / w), jy = abs(fract(m.y / 1.5 + 0.5) - 0.5) * 1.5, jx = abs(fract(m.x / 3.0 + 0.5) - 0.5) * 3.0; vec2 tie = (abs(fract(m / 1.5) - 0.5) - vec2(0.25, 0.0)) * 1.5; float r = length(tie), kt = min(1.0, 0.03 / w);
    alb *= 1.0 - 0.55 * k * max(1.0 - smoothstep(0.0, 1.8 * w, jy), 0.8 * (1.0 - smoothstep(0.0, 1.6 * w, jx))); alb *= 1.0 - 0.7 * kt * (1.0 - smoothstep(0.024, 0.024 + 1.4 * w, r)); bump += kt * tie / max(r, 1e-3) * 0.9 * smoothstep(0.012, 0.022, r) * smoothstep(0.036, 0.026, r); bump.y += k * 0.5 * sign(fract(m.y / 1.5 + 0.5) - 0.5) * (1.0 - smoothstep(0.0, 2.4 * w, jy));
  }
`,
  top: `dome ? 1e3 : 12.0 - v_p.y`,
  lamps: `  {
    // The pockets.
    float t = atan(v_p.z, v_p.x) / 0.3926991, i = floor(t + 0.5), r = length(v_p.xz);
    if (r > 19.0 && r < 27.75 && v_p.y > 0.03 && v_p.y < 9.43 && (r > NR - 0.02 || N.y > 0.5)) {
      bool in_ = r > NR - 0.02;
      for (float k = in_ ? 0.0 : -1.0; k < (in_ ? 0.5 : 1.5); k += 1.0) {
        float j = i + k, a = j * 0.3926991, o = (t - j) * 0.3926991; vec3 er = vec3(cos(a), 0.0, sin(a)), et = vec3(-er.z, 0.0, er.x), q = vec3(sin(o) * r, max(v_p.y - NF, 0.0), cos(o) * r), ln = vec3(dot(n, et), n.y, dot(n, er));
        if (in_ && abs(o) > NA + 0.004) continue; L += alb * pocket(j, q, ln);
        // The line round its back wall, up one side, over and down the other, and what it throws on the stone beside it.
        vec4 e = u_pk[int(mod(j + 32.0, 16.0)) * 2 + 1];
        if (in_ && e.z > 0.004) {
          float side = (NA - abs(o)) * r, top = NH - q.y, back = NB - r, w = 0.028, aw = max(w, 0.75 * u_px * dist), all = NH + WB, near = back < 0.15 ? 0.0 : back; vec3 lc = mix(u_lampCol, u_hitCol, e.w) * e.z;
          // (Up the sides, then in along the head: how far along it burns, softer the further off it is seen.)
          vec2 d = vec2(length(vec2(side - 0.11, near)), length(vec2(top - 0.11, near))), at = vec2(q.y, NH + WB - abs(q.x)), sf = 0.12 + d * 0.9, on = smoothstep(-sf, sf, at - e.x * all) * smoothstep(sf, -sf, at - e.y * all - 0.1);
          L += alb * lc * dot(on, 0.022 / (0.05 + d) * exp(-d / 1.6)); if (near == 0.0) L += lc * 1.5 * (w / aw) * max(side > 0.08 && top > 0.11 ? on.x * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, d.x) : 0.0, side > 0.11 ? on.y * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, d.y) : 0.0);
        }
      }
    }
  }
`,
  more: `  // The slab over the opening: light creeps round its rim.
  if (v_p.y > u_lid.z - 0.03 && N.y < -0.5 && v_p.y < u_lid.w) { float e = u_op.w - length(v_p.xz - u_lid.xy); L += u_sunCol * (0.035 * exp(-e / 0.05) + 0.0035 * exp(-e / 0.55)) * (0.7 + 0.3 * lum); }
`,
  inPool: `length(q.xz) < u_pool.x`,
  shore: `smoothstep(u_pool.x, u_pool.x - 2.4, length(q.xz))`,
  causTop: `v_p.y < 17.0`,
};
export const MESH_FINE_F = meshOf(DRUM_MESH);

/** What the water has to know of its pool: its shape (`pool`: constants; `shape`: mass, how far out p is, and where there is none), how far a ray under it goes till it meets the side (`side`: t), the side's texture and normal, and where along it the beam runs. */
export interface WaterParts { open: string; pool: string; shape: string; side: string; wall: string; wallN: string; inside: string; /** How much of the room's own light reaches the pool's sides, under water. */ side_: string; deep: string; port: string; span: string; ends: string; past: string; shore: string }
/** The water, from the parts that know the pool's shape. */
export const waterOf = (o: WaterParts): string => COMMON + o.open + `
centroid in vec3 v_p; uniform sampler2D u_ref, u_rdep, u_rip, u_skin, u_rough, u_net, u_a2, u_n2; uniform vec2 u_res, u_nf; uniform mat4 u_vp; uniform float u_bottom, u_time, u_patch, u_cutOn, u_px, u_rings, u_skyF, u_bnc; uniform vec3 u_fwd, u_mean3;
out vec4 frag;
${o.pool}
const vec3 DIM = vec3(0.225, 0.150, 0.128); const vec3 DEEP = vec3(0.30, 0.25, 0.235);
vec4 wat(vec2 p) {
  vec2 z = vec2(textureSize(u_wat, 0)), uv = (p - u_wbox.xy) * u_wbox.zw, x = uv * z - 0.5, f = fract(x), i = floor(x), dx = dFdx(uv) * 0.7, dy = dFdy(uv) * 0.7, f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, ca = (i - 0.5 + w1 / a) / z, cb = (i + 1.5 + w3 / b) / z;
  return a.y * (a.x * textureGrad(u_wat, ca, dx, dy) + b.x * textureGrad(u_wat, vec2(cb.x, ca.y), dx, dy)) + b.y * (a.x * textureGrad(u_wat, vec2(ca.x, cb.y), dx, dy) + b.x * textureGrad(u_wat, cb, dx, dy));
}
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
vec3 refl(vec3 D, vec2 s) { vec3 r = reflect(D, normalize(vec3(-s.x, 1.0, -s.y))); r.y = max(r.y, 0.004); return normalize(r); }
/** Where on the screen the mirrored room is that a slope s shows from here, that many metres on. */
vec2 seen(vec3 D, vec2 s, float away) { vec3 P = v_p + refl(D, s) * away; vec4 h = u_vp * vec4(P.x, -P.y, P.z, 1.0); return h.xy / max(h.w, 0.05) * 0.5 + 0.5; }
void main() {
  vec3 D = v_p - u_eye; float d = length(D); D /= d; vec2 p = v_p.xz; ${o.shape}
  // The surface: the pool's own waves, and its skin of fine ripples laid over it twice, neither the same way round. At rest there is all but nothing.
  const mat2 RA = mat2(0.921, 0.389, -0.389, 0.921), RB = mat2(-0.503, 0.864, -0.864, -0.503); vec2 a1 = RA * p / u_patch, a2 = RB * p / (1.43 * u_patch) + 0.37;
  vec4 k1 = texture(u_skin, a1), k2 = texture(u_skin, a2); vec2 v1 = max(texture(u_rough, a1).rg - vec2(dot(k1.xy, k1.xy), dot(k1.zw, k1.zw)), 0.0), v2 = max(texture(u_rough, a2).rg - vec2(dot(k2.xy, k2.xy), dot(k2.zw, k2.zw)), 0.0);
  float in_ = 0.0, some = 0.35 + 1.3 * smoothstep(0.36, 0.64, texture(u_rip, p / 37.0 + 0.013 * u_time, 3.0).r); if (u_rings > 0.004) in_ = u_rings * hole(v_p, 0.9);
  vec4 g = wat(p); vec2 s = g.xy + (texture(u_rip, p / 5.3 + vec2(0.011, 0.017) * u_time).rg + texture(u_rip, p.yx / 9.1 - vec2(0.013, 0.007) * u_time).rg - 1.0) * 0.0011
    + some * (k1.xy * RA + 0.8 * (k2.xy * RB)), fall = in_ * (k1.zw * RA + 0.8 * (k2.zw * RB)); s += fall;
  // (What is too small to draw from here blurs what is mirrored.)
  float var = some * some * (v1.x + 0.64 * v2.x) + in_ * in_ * (v1.y + 0.64 * v2.y) + 0.000006 + 0.012 * dot(s, s); s *= min(1.0, 0.5 / max(length(s), 1e-4));
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float sd = sqrt(0.5 * var), cn = clamp(1.0 - max(dot(-D, n), 0.0), 0.0, 1.0), F = 0.02 + 0.98 * pow(cn, 5.0 * exp(-2.69 * sd)) / (1.0 + 22.7 * sd * sqrt(sd));
  // The room in it: near things barely move, far ones swim. How far off is what it shows there? Look, go there, look again.
  vec2 uv = gl_FragCoord.xy / u_res, ev = normalize(D.xz + 1e-5), lo = max(uv - 0.24, vec2(0.0)), hi = min(uv + 0.24, vec2(1.0)); float dv = dot(D, u_fwd), away = clamp(lin(textureLod(u_rdep, uv, 0.0).r) / dv - d, 0.05, 90.0);
  vec2 q = seen(D, s, away), qc = clamp(q, lo, hi); { vec3 r = refl(D, s); float there = lin(textureLod(u_rdep, qc, 0.0).r); away = clamp(mix(away, (there - dot(v_p - u_eye, u_fwd)) / max(dot(vec3(r.x, -r.y, r.z), u_fwd), 0.08), 0.75), 0.05, 90.0); q = seen(D, s, away); }
  // Drawn out towards you, as ripples do: as many looks along that line as it takes, each as wide as the gap to the next.
  vec2 al = seen(D, s + ev * sd * 1.5, away) - q, ac = seen(D, s + vec2(-ev.y, ev.x) * sd, away) - q; al *= min(1.0, 0.17 / max(length(al), 1e-5)); vec2 rz = vec2(textureSize(u_ref, 0));
  float lod = max(0.0, log2(max(length(al * rz) * 2.0 / float(TAPS), length(ac * rz)) + 1e-3)); lod = max(lod, log2(1.0 + length(fwidth(s)) * 1.6 * away / ((d + away) * u_px) * rz.y / u_res.y) - 0.35); vec3 c = vec3(0.0);
  for (int i = u_zero; i < TAPS; i++) { float x = (float(i) + 0.5) / float(TAPS) * 2.0 - 1.0; x *= 0.62 + 0.38 * x * x; c += textureLod(u_ref, clamp(q + al * x + ac * (float((i * 3) % TAPS) / float(TAPS - 1) - 0.5), lo, hi), lod).rgb; }
  c *= F / float(TAPS);
  // Under it: no floor. The side goes down into black, and the light that falls in goes down with it until the water has taken it all.
  vec3 R = refract(D, n, 0.7502), Ls = refract(-u_sun, vec3(0.0, 1.0, 0.0), 0.7502), un = vec3(0.0); ${o.side}, rn = runAt(toPort(v_p)).x;
  if (t < 16.0) {
    vec3 f = v_p + R * t, at = f - Ls * (f.y / Ls.y); ${o.wall} vec3 al = texture(u_a2, fu).rgb; float ny = 0.6 * (texture(u_n2, fu).g - 0.5);
    vec3 alb = mix(vec3(luma(al)), al, 0.5) / u_mean3.z * u_bottom * 1.5, nf = ${o.wallN}, l = (u_skyCol * u_skyF * 0.055 + u_sunCol * u_bnc * 0.0016) * ${o.side_} * exp(0.55 * f.y);
    at.y = 0.0; float lit = ${o.inside} ? sunAt(at, 0.06 - 0.05 * f.y) : 0.0;
    if (lit > 0.002) l += u_sunCol * lit * rn * max(dot(nf, -Ls), 0.0) * 0.030 * exp(-DEEP * (f.y / Ls.y)); // (No ripple light down here: it would say swimming pool.)
    if (u_cutOn > 0.5) l += cutF(v_p + vec3(0.0, 0.04, 0.0)) * u_cutCol * 0.03;
    un += alb * l * exp(-DIM * t);
  }
  // The beam in the water: a dim shaft going down, softer and fainter the deeper, with the blades' bars in it and slow clouds. No threads, no glare: it is the dark that says how deep it is.
  {
    ${o.port}= R.xz - Ls.xz * (R.y / Ls.y); float s0, s1;
${o.span}${o.ends}      // (What the water leaves of it halves every few metres: past that there is nothing to look for.)
      s1 = min(s1, s0 + 16.0);
      if (s1 > s0) {
        float j = ign(gl_FragCoord.xy), ds = (s1 - s0) / float(DEPTHS); vec3 v = vec3(0.0);
        for (int i = u_zero; i < DEPTHS; i++) {
          float s = s0 + ds * (float(i) + j), y = R.y * s; vec2 e = p + dd * s; if (${o.past}) continue;
          float th = texture(u_net, e / 19.0 + vec2(0.0, 0.006) * u_time, 5.0).r; v += sunAt(vec3(e.x, 0.0, e.y), 0.10 - 0.05 * y) * (0.55 + 0.9 * th) * exp(-DEEP * (s + y / Ls.y));
        }
        un += u_sunCol * rn * v * ds * ${o.deep} * (0.55 + 0.9 * p5(0.5 + 0.5 * dot(R, Ls)));
      }
    }
  }
  c += un * (1.0 - F);
  // Glitter: the opening's light off ripples too small to draw, in a path under it.
  { vec3 hv = normalize(u_sun - D); float x = 1.0 - max(dot(hv, n), 0.0), sp = hole(v_p, 0.4), w = 0.0007 + 1.1 * var; if (sp > 0.01) c += u_sunCol * sp * runAt(toPort(v_p)).x * 0.05 * exp(-x / w) * min(1.0, 0.0016 / w); }
  // Where drops break it, it catches the light.
  if (in_ > 0.01) c += u_sunCol * 0.012 * smoothstep(0.03, 0.12, length(fall)) / (1.0 + 0.02 * d * d);
  // Where it meets the stone: a dark line, and the skin of the water bending up to it.
  c *= 1.0 - 0.5 * ${o.shore};
  frag = vec4(c, 1.0);
}`;
const DRUM_WATER: WaterParts = {
  open: OPEN,
  pool: `const float RIM = ${f1(POOL.r - 0.02)};`,
  shape: `float mass = length(p); if (mass > ${f1(POOL.r + 0.6)}) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }`,
  side: `float A = dot(R.xz, R.xz), b2 = dot(p, R.xz), C = mass * mass - RIM * RIM, t = max(0.0, (-b2 + sqrt(max(b2 * b2 - A * C, 0.0))) / max(A, 1e-5))`,
  wall: `vec2 fu = vec2(atan(f.z, f.x) * 19.6, f.y) / 3.2;`,
  wallN: `normalize(vec3(-f.x / RIM, ny, -f.z / RIM))`,
  inside: `length(at.xz) < RIM`,
  side_: `1.6`, deep: `0.0034`,
  port: `vec2 o = p + u_sun.xz * (u_op.z / u_sun.y), dd `,
  span: `    vec2 qa = o / u_op.x, qb = dd / u_op.x; float QA = dot(qb, qb), QB = dot(qa, qb), QC = dot(qa, qa) - 1.0, QD = QB * QB - QA * QC;
    if (QD > 0.0) {
`,
  ends: `      QD = sqrt(QD); s0 = max((-QB - QD) / QA, 0.0); s1 = min((-QB + QD) / QA, t);
`,
  past: `dot(e, e) > RIM * RIM`,
  shore: `smoothstep(0.05, 0.0, RIM - mass)`,
};
export const WATER_FINE_F = waterOf(DRUM_WATER);

/** The light in the air; `beam`: the great one, as the room's openings make it. */
export const shaftOf = (o: { open: string; middle: string; beam: string }): string => COMMON + o.open + `
uniform highp sampler3D u_fog; uniform sampler2D u_depth, u_rdepth; uniform vec2 u_res, u_tan, u_nf; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_cutOn, u_time, u_push; uniform vec2 u_part;
out vec4 frag;
float lin(float z) { float x = z * 2.0 - 1.0; return 2.0 * u_nf.x * u_nf.y / (u_nf.y + u_nf.x - x * (u_nf.y - u_nf.x)); }
bool ring(vec2 a, vec2 b, out float s0, out float s1) { float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1.0, D = B * B - A * C; s0 = 0.0; s1 = 0.0; if (D <= 0.0) return false; D = sqrt(D); s0 = (-B - D) / A; s1 = (-B + D) / A; return true; }
bool slab(vec2 a, vec2 b, out float s0, out float s1) { vec2 iv = 1.0 / (b + vec2(lessThan(abs(b), vec2(1e-6))) * 1e-6), m0 = (-1.0 - a) * iv, m1 = (1.0 - a) * iv, mn = min(m0, m1), mx = max(m0, m1); s0 = max(mn.x, mn.y); s1 = min(mx.x, mx.y); return s1 > s0; }
/** Thin vapour, curling: billows stirred by slower ones, rising; the bass pushes it out from the middle of the beam, a drop parts it. */
float vapour(vec3 p) {
  float h = p.y; ${o.middle} float r = length(o) + 1e-3;
  vec3 q = p - o / r * u_push * (0.35 + 0.65 * smoothstep(0.0, 3.0, r)) + vec3(0.10, -0.22, 0.07) * u_time;
  float w = texture(u_fog, q / 19.0).g; q += (vec3(w, texture(u_fog, q.zxy / 23.0 + 0.4).g, 1.0 - w) - 0.5) * 7.0;
  float d = texture(u_fog, q * vec3(1.0, 0.62, 1.0) / 12.5).r; d = smoothstep(0.38, 0.80, d); d *= d;
  float x = (r - u_part.x) / 1.3; float v = 0.13 + 1.85 * d; return mix(v, v * smoothstep(-0.6, 0.5, x) + 0.9 * exp(-x * x), u_part.y);
}
${o.beam}float cutBeam(vec3 ro, vec3 rd, float t1, float j) {
  float sn = dot(u_cut, u_cutN); vec3 o = ro - u_cutC; float t0 = dot(o, u_cutN) / sn, td = dot(rd, u_cutN) / sn; o -= u_cut * t0; vec3 d = rd - u_cut * td;
  float s0, s1; if (!slab(vec2(dot(o, u_cutU), dot(o, u_cutV)), vec2(dot(d, u_cutU), dot(d, u_cutV)), s0, s1)) return 0.0;
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  // (Mist here too, and none of it close by: inside this thin sheet of light it would hang over the whole picture as a flat veil.)
  float v = 0.0; for (int i = u_zero; i < CUTS; i++) { float s = mix(s0, s1, (float(i) + j) / float(CUTS)); vec3 p = ro + rd * s; float c = cutF(p); if (c > 0.0) { float m = smoothstep(0.36, 0.72, textureLod(u_fog, p / 17.0 + vec3(0.013, -0.021, 0.009) * u_time, 0.0).r); v += c * (0.12 + 1.5 * m * m) * smoothstep(2.0, 20.0, distance(p, u_eye)); } }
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
export const SHAFT_FINE_F = shaftOf({ open: OPEN, middle: `vec3 c = vec3(u_port.x, 0.0, u_port.z) - vec3(u_sun.x, 0.0, u_sun.z) * ((u_port.y - h) / u_sun.y), o = vec3(p.x - c.x, 0.0, p.z - c.z);`, beam: `float seg(vec3 ro, vec3 rd, float s0, float s1, float t1, float j) {
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  // Between the blades: how open they are over each stretch of the ray, exactly.
  float v = 0.0, xa = across(ro), xb = across(ro + rd) - xa, dt = (s1 - s0) / float(STEPS);
  for (int i = u_zero; i < STEPS; i++) {
    float a = s0 + dt * float(i), m = a + dt * j; vec3 p = ro + rd * m; float x0 = xa + xb * a, x1 = x0 + xb * dt, w = (x1 < x0 ? -1.0 : 1.0) * (0.04 + 0.011 * max(u_lv.w - p.y, 0.0)); // (Crisp under the blades, softer the further it has come: light, not slabs.)
    v += between(x0 - w, x1 + w, u_lv.y) * gate(0.5 * (x0 + x1)) * runAt(toPort(p)).x * vapour(p) * smoothstep(0.5, 13.0, distance(p, u_eye));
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
` });

export const HEAVEN = `float thick(vec3 q) { return texture(u_fog, q).g * 0.52 + texture(u_fog, q * 2.07 + 0.37).g * 0.29 + texture(u_fog, q * 4.4 + 0.71).r * 0.19; }
/** The sky past the opening: a dark day, cloud on the move, the sun burning through it. */
vec3 heaven(vec3 r) {
  vec2 p = r.xz / (r.y + 0.22), to = u_sun.xz / (u_sun.y + 0.22) - p; vec3 q = vec3(p * 0.62 + vec2(0.0125, 0.0070) * u_time, 0.2 + 0.0038 * u_time); q.xy += (vec2(texture(u_fog, q * 0.7 + 0.3).g, texture(u_fog, q.yxz * 0.7 + 0.6).g) - 0.5) * 0.26;
  float d = thick(q), cov = smoothstep(0.44, 0.54, d), c = max(dot(r, u_sun), 0.0), c2 = c * c, c8 = c2 * c2 * c2 * c2, near = 0.10 * c2 + 0.55 * c8 + 2.6 * pow(c, 60.0) + 16.0 * smoothstep(0.9985, 0.9994, c) * (1.0 - 0.7 * cov);
  // How much cloud lies between here and the sun: its edges towards it burn, its far sides stay dark.
  float s = max(thick(q + vec3(normalize(to + 1e-4) * min(length(to), 1.0) * 0.050, 0.012)) - 0.42, 0.0) + max(d - 0.45, 0.0) * 0.9, lit = exp(-13.0 * s);
  vec3 blue = u_skyCol * (0.05 + 0.06 * r.y) + u_sunCol * near * 0.045, cl = u_skyCol * 0.055 + u_sunCol * (0.0016 + (0.088 + 0.24 * near) * pow(lit, 1.35));
  return mix(blue, cl, cov) * u_cap / 2.27;
}
`;
export const SKY_FINE_F = COMMON + OPEN + `
precision highp sampler3D; uniform highp sampler3D u_fog; uniform sampler2D u_a1; uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd, u_mean3; uniform float u_shift, u_flip, u_cap, u_px, u_blade, u_bnc, u_time; out vec4 frag;
${HEAVEN}void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0; vec3 r = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y); r.y *= u_flip; if (r.y < 0.02) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 e = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z); float t = (u_lv.w - e.y) / max(r.y, 1e-3); vec3 q = e + r * t; float px = u_px * t;
  vec3 sky = heaven(r) * mix(1.0, runAt(u_runC.w < 0.0 ? vec3(q.x, u_op.y, q.z) : q).x, 0.6);
  // The slab eats the light like a moon: what is left of it burns round its rim.
  { vec2 l = (e + r * ((u_lid.z - e.y) / r.y)).xz - u_lid.xy; float d = max(length(l) - u_op.w, 0.0); sky += u_sunCol * (0.030 * exp(-d / 0.10) + 0.009 * exp(-d / 0.65)); }
  // The blades: slabs of steel on edge or turned, lit along the edge the sun meets, by each other's backs, and a little by the room.
  float dp = dot(r.xz, u_lb.xy) / max(r.y, 1e-3), pr = u_lb.z - u_lb.w * dp, x = dot(q.xz, u_lb.xy) + u_lv.z, n = floor(x / u_lv.x), m = x - (n + 0.5) * u_lv.x, w = min(u_blade * abs(pr) + 0.035, u_lv.x * 0.499), sf = max(0.7 * px / max(r.y, 0.2), 0.004), k = between(x - sf, x + sf, w);
  float at = clamp(m / max(abs(pr) * u_blade, 0.02) * sign(pr), -1.0, 1.0), sunny = sign(dot(u_sun.xz, u_lb.xy)), al = dot(q.xz, vec2(-u_lb.y, u_lb.x)), tex = luma(textureLod(u_a1, vec2(al / 5.0, at * 0.13 + n * 0.37), log2(1.0 + px * 300.0)).rgb) / u_mean3.y;
  vec3 back = (u_sunCol * (u_bnc * 0.0026 + 0.0060 * exp(-(1.0 - at * sunny) * 2.2)) + u_skyCol * 0.030 * (1.0 + at * sunny)) * tex + u_sunCol * 0.075 * smoothstep(0.90, 1.0, at * sunny) * min(1.0, 0.05 / max(px, 0.01));
  // Shut by the show: the gap goes dark, a line of light left down its middle.
  float g = gate(x), shut = clamp(1.0 - g, 0.0, 1.0); sky *= mix(max(g, 1.0), 0.10, shut);
  vec3 c = mix(back, sky, k);
  // What carries them: a ring let into the stone, and an axle across.
  float rr = length(q.xz), axle = abs(al), ring = smoothstep(u_op.x - 0.20 - sf, u_op.x - 0.20 + sf, rr); vec3 steel = back * 0.6 + u_sunCol * 0.02 * smoothstep(0.03, 0.0, abs(rr - u_op.x + 0.19)); c = mix(c, steel, max(ring, (1.0 - smoothstep(0.045 - sf, 0.045 + sf, axle)) * min(1.0, 0.09 / max(sf, 0.01))));
  frag = vec4(min(c, vec3(u_cap)), 1.0);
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
