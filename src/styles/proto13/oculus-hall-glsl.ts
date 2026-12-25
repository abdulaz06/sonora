/**
 * Oculus (1.3, D129): the shaders of the five rooms that aren't round, seen from as close by as the drum is (oculus-fine-glsl.ts
 * has the frame they share with it). What a hall has of its own:
 *
 *   openings  straight-edged, all in one plane (the roof or the end wall): their light is worked out exactly, soft by as much as the
 *             sun is wide; what stands in the room is in the shadow map. The show slides soft windows of light along each of them
 *   skin      its own concrete, laid as it was cast
 *   lamps     its show lights: lines nobody sees, behind lips, in joints, under steps. Each room has another place for them
 *   glow      what sixteen lit places throw across the room on everything that faces them
 */
import { HEAVEN, meshOf, POCKET, shaftOf, SLIT, waterOf, type MeshParts } from './oculus-fine-glsl';
import { COMMON, MAXP } from './oculus-glsl';
import { ASCENT, NAVE, RINGS, TANK, VALLEY, type Room } from './oculus-rooms';

const f1 = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(+x.toFixed(5)));
const v2 = (a: readonly number[]): string => `vec2(${f1(a[0])}, ${f1(a[1])})`;

export interface Hall {
  /** The openings' plane: the roof (y) or the end wall (z). */ axis: 'y' | 'z';
  /** The scan its walls are made of (src/assets/oculus/<name>-a.jpg, -n.jpg), how much wall it covers (m), and how it is laid: in pieces of `cell` (m), each from one of `grid` places of the scan. */
  skin: { name: string; size: [number, number]; cell: [number, number]; grid: [number, number]; /** Where its pieces start (m). */ from?: [number, number]; /** How light, how rough. */ alb?: number; bump?: number };
  /** Joints drawn on the walls (m apart), and holes the ties left. */ joints?: [number, number]; ties?: boolean;
  /** Where water runs from: the ceiling's height; how high the ripples' light climbs. */ top: number; caus?: number;
  lampFns: string; lamps: string; more?: string; /** What changes the surface itself (its colour, how rough, its relief). */ wet?: string;
}

const openOf = (h: Hall): string => {
  const A = h.axis, F = A === 'y' ? 'xz' : 'xy';
  return `
uniform int u_np; uniform vec4 u_rc[${MAXP}], u_ri[${MAXP}], u_rg[${MAXP}], u_pl; // each opening: its edges outside and inside (in its plane), how far along it a place is; the planes: outer, inner
vec2 onto(vec3 p, float at) { return p.${F} + u_sun.${F} * ((at - p.${A}) / u_sun.${A}); }
float rect(vec2 q, vec4 r, float s) { vec2 a = smoothstep(r.xy - s, r.xy + s, q) * (1.0 - smoothstep(r.zw - s, r.zw + s, q)); return a.x * a.y; }
/** How much of the light is let through here (the light show moves it): soft windows sliding along an opening (x: 0 to 1). */
float gate(float x) { return texture(u_run, vec2(x, 0.5)).a; }
/** How much of the sun is seen from p, through any of the openings (x), and that with the show's windows in them (y). soft: metres more than the sun's own softness. */
vec2 holes(vec3 p, float soft) {
  float t = (u_pl.x - p.${A}) / u_sun.${A}; if (t < 0.02) return vec2(0.0);
  float s = 0.0058 * max(t, 0.4) + soft, o = 1.0, w = 0.0, g = 0.0; vec2 a = onto(p, u_pl.x), b = onto(p, u_pl.y); bool deep = (u_pl.y - p.${A}) / u_sun.${A} > 0.0;
  for (int i = u_zero; i < ${MAXP}; i++) { if (i >= u_np) break; float k = rect(a, u_rc[i], s); if (k > 0.001 && deep) k *= rect(b, u_ri[i], s); if (k > 0.001) { o *= 1.0 - k; w += k; g += k * gate(dot(u_rg[i].xy, a) + u_rg[i].z); } }
  return w > 0.0 ? (1.0 - o) * vec2(1.0, g / w) : vec2(0.0);
}
float hole(vec3 p, float s) { return holes(p, s).x; }
float sunAt(vec3 p, float soft) { return holes(p, soft).y; }
${SLIT}`;
};
/** Under water and in the air there is no other shadow test: what stands in the room counts too. */
const IN = `
float sunIn(vec3 p, float soft) { float s = holes(p, soft).y; return s > 0.002 ? s * sun1(p) : 0.0; }
#define sunAt sunIn
`;
const IN_POOL = (p: string): string => `all(greaterThan(${p}, u_pool.xy)) && all(lessThan(${p}, u_pool.zw))`;

/** What the lit places throw across the room: each is a patch of light somewhere, facing somewhere. */
const GLOW = `
uniform vec4 u_gl[16], u_gn[16]; // where, how much of the palette's colour; which way it faces (0: every way), how much light
vec3 glow(vec3 p, vec3 n) {
  vec3 L = vec3(0.0);
#ifdef GLOWS
  for (int i = u_zero; i < 16; i++) { vec4 c = u_gl[i], f = u_gn[i]; if (f.w < 0.01) continue; vec3 d = c.xyz - p; float q = dot(d, d), l = inversesqrt(q); L += mix(u_lampCol, u_hitCol, c.w) * f.w * max(dot(n, d) * l, 0.0) * max(dot(f.xyz, f.xyz) < 0.1 ? 1.0 : -dot(f.xyz, d) * l, 0.0) / (q + 18.0); }
#endif
  return L;
}
`;

const meshParts = (h: Hall): MeshParts => {
  const s = h.skin, j = h.joints;
  return {
    open: openOf(h), kind: '!step_ && !steel && N.y < -0.5', lampFns: GLOW + h.lampFns,
    lay: `  // Laid as it was cast: every piece another part of the material.
  vec2 m = v_uv${s.from ? ` - (step_ || dome ? vec2(0.0) : ${v2(s.from)})` : ''}, dx = dFdx(m), dy = dFdy(m), size = step_ ? vec2(3.2) : (dome ? vec2(4.2) : ${v2(s.size)}), cell = step_ ? vec2(1.6) : (dome ? vec2(3.6, 1e4) : ${v2(s.cell)}), grid = step_ ? vec2(4.0) : (dome ? vec2(64.0) : ${v2(s.grid)});
  vec2 id = floor(m / cell), rnd = h2(id + (step_ ? 7.0 : 0.0)), uv = (m + floor(rnd * grid) / grid * size) / size; dx /= size; dy /= size;
  vec3 al, nr; float mean;
  if (step_) { al = textureGrad(u_a2, uv, dx, dy).rgb; nr = textureGrad(u_n2, uv, dx, dy).rgb; mean = u_mean3.z; }
  else if (dome) { al = textureGrad(u_a1, uv, dx, dy).rgb; nr = textureGrad(u_n1, uv, dx, dy).rgb; mean = u_mean3.y; }
  else { al = textureGrad(u_a0, uv, dx, dy).rgb; nr = textureGrad(u_n0, uv, dx, dy).rgb; mean = u_mean3.x; }
`,
    joints: `  if (dome) { float w = max(0.008, u_px * dist), j = min(fract(m.x / 3.6), 1.0 - fract(m.x / 3.6)) * 3.6; alb *= 1.0 - 0.4 * min(1.0, 0.009 / w) * (1.0 - smoothstep(0.0, 1.7 * w, j)); }
  if (!step_ && !dome && !steel) { alb *= ${f1(s.alb ?? 1)}; bump *= ${f1(s.bump ?? 1)};
${j ? `    // Where one pour met the next, sharp close by and gone before they can shimmer.
    float w = max(0.007, u_px * dist), k = min(1.0, 0.012 / w), jy = abs(fract(m.y / ${f1(j[1])} + 0.5) - 0.5) * ${f1(j[1])}, jx = abs(fract(m.x / ${f1(j[0])} + 0.5) - 0.5) * ${f1(j[0])};
    alb *= 1.0 - 0.55 * k * max(1.0 - smoothstep(0.0, 1.8 * w, jy), 0.8 * (1.0 - smoothstep(0.0, 1.6 * w, jx))); bump.y += k * 0.5 * sign(fract(m.y / ${f1(j[1])} + 0.5) - 0.5) * (1.0 - smoothstep(0.0, 2.4 * w, jy));
${h.ties ? `    vec2 tie = (abs(fract(m / ${v2(j)}) - 0.5) - vec2(0.25, 0.0)) * ${v2(j)}; float r = length(tie), kt = min(1.0, 0.03 / w);
    alb *= 1.0 - 0.7 * kt * (1.0 - smoothstep(0.024, 0.024 + 1.4 * w, r)); bump += kt * tie / max(r, 1e-3) * 0.9 * smoothstep(0.012, 0.022, r) * smoothstep(0.036, 0.026, r);
` : ''}` : ''}  }
${h.wet ?? ''}`,
    top: `dome ? 1e3 : ${f1(h.top)} - v_p.y`,
    lamps: `  L += alb * glow(v_p, n);
${h.lamps}`,
    more: h.more ?? '', inPool: IN_POOL('q.xz'), shore: 'smoothstep(0.0, 2.0, min(min(q.x - u_pool.x, u_pool.z - q.x), min(q.z - u_pool.y, u_pool.w - q.z)))', causTop: `v_p.y < ${f1(h.caus ?? 14)}`,
  };
};

const WATER = (h: Hall): string => waterOf({
  open: openOf(h) + IN, pool: 'uniform vec4 u_pool;',
  shape: 'float mass = min(min(p.x - u_pool.x, u_pool.z - p.x), min(p.y - u_pool.y, u_pool.w - p.y)); if (mass < -0.7) discard;',
  side: 'vec2 iR = 1.0 / (R.xz + vec2(lessThan(abs(R.xz), vec2(1e-5))) * 1e-5), tt = (mix(u_pool.xy, u_pool.zw, step(vec2(0.0), R.xz)) - p) * iR; bool sx = tt.x < tt.y; float t = max(min(tt.x, tt.y), 0.0)',
  wall: 'vec2 fu = vec2(sx ? f.z : f.x, f.y) / 3.2;', wallN: 'normalize(sx ? vec3(-sign(R.x), ny, 0.0) : vec3(0.0, ny, -sign(R.z)))', inside: IN_POOL('at.xz'), side_: '0.16', port: 'vec2 dd ', span: '    {\n', deep: h.axis === 'y' ? '0.0010' : '0.0004', ends: '      s0 = 0.0; s1 = t;\n', past: '!(' + IN_POOL('e') + ')', shore: 'smoothstep(0.05, 0.0, abs(mass))',
});

const SHAFT = (h: Hall): string => {
  const F = h.axis === 'y' ? 'xz' : 'xy', A = h.axis;
  return shaftOf({ open: openOf(h), middle: `vec3 o = vec3(0.0, 0.0, abs(p.z - u_port.z));`, beam: `float seg(vec3 ro, vec3 rd, int k, float s0, float s1, float t1, float j) {
  s0 = max(s0, 0.0); s1 = min(s1, t1); if (s1 <= s0) return 0.0;
  float v = 0.0, dt = (s1 - s0) / float(HSTEPS);
  for (int i = u_zero; i < HSTEPS; i++) {
    vec3 p = ro + rd * (s0 + dt * (float(i) + j)); float s = sun1(p); if (s <= 0.0) continue;
    float w = 0.02 + 0.006 * abs(u_pl.y - p.${A}); s *= rect(onto(p, u_pl.y), u_ri[k], w) * gate(dot(u_rg[k].xy, onto(p, u_pl.x)) + u_rg[k].z);
    if (s > 0.0) v += s * runAt(toPort(p)).x * mix(0.8, vapour(p), 0.45) * smoothstep(0.5, 13.0, distance(p, u_eye));
  }
  return v * dt;
}
float beam(vec3 ro, vec3 rd, float t1, float j) {
  // For every opening: slide the ray along the sun on to its plane, a straight line there, clipped to its edges.
  vec2 o = onto(ro, u_pl.x), d = rd.${F} - u_sun.${F} * (rd.${A} / u_sun.${A}); float L = 0.0, s0, s1;
  for (int k = u_zero; k < ${MAXP}; k++) { if (k >= u_np) break; vec2 c = 0.5 * (u_rc[k].xy + u_rc[k].zw), e = max(0.5 * (u_rc[k].zw - u_rc[k].xy), vec2(1e-3)); if (slab((o - c) / e, d / e, s0, s1)) L += seg(ro, rd, k, s0, s1, t1, fract(j + 0.618 * float(k))); }
  return L * phase(dot(rd, u_sun));
}
` });
};

const SKY = (h: Hall): string => COMMON + openOf(h) + `
precision highp sampler3D; uniform highp sampler3D u_fog; uniform vec2 u_res, u_tan; uniform vec3 u_right, u_up, u_fwd; uniform float u_shift, u_flip, u_cap, u_time; out vec4 frag;
${HEAVEN}void main() {
  vec2 ndc = gl_FragCoord.xy / u_res * 2.0 - 1.0; vec3 r = normalize(u_fwd + u_right * ndc.x * u_tan.x + u_up * (ndc.y + u_shift) * u_tan.y); r.y *= u_flip;
  vec3 e = vec3(u_eye.x, u_eye.y * u_flip, u_eye.z), q = e + r * ((u_pl.x - e.${h.axis}) / r.${h.axis}); vec2 a = q.${h.axis === 'y' ? 'xz' : 'xy'};
${h.axis === 'y' ? '  if (r.y < 0.02) { frag = vec4(0.0, 0.0, 0.0, 1.0); return; }\n  vec3 sky = heaven(r);' : `  // (Out over open ground there is haze to the horizon and under it.)
  float low = exp(-max(r.y, 0.0) * 7.0); vec3 sky = heaven(normalize(vec3(r.x, max(r.y, 0.03), r.z)));
  // (The clouds sink into it before they get there: what lies under the horizon has no pattern of its own.)
  float sunk = smoothstep(0.17, 0.035, r.y); if (sunk > 0.0) { float z = sign(r.z); sky = mix(sky, (heaven(normalize(vec3(-0.5, 0.14, z))) + heaven(normalize(vec3(0.1, 0.24, z))) + heaven(normalize(vec3(0.6, 0.34, z)))) / 3.0, sunk); }
  sky += (u_sunCol * (0.006 + 0.030 * pow(max(dot(normalize(r.xz), normalize(u_sun.xz)), 0.0), 6.0)) + u_skyCol * 0.05) * low * u_cap / 2.27;`}
  sky *= mix(1.0, runAt(q).x, 0.6);
  // Where the show has shut it the opening goes dim; where it lets more through it burns.
  float g = 1.0, best = -1e3; for (int i = u_zero; i < ${MAXP}; i++) { if (i >= u_np) break; vec2 k = min(a - u_rc[i].xy, u_rc[i].zw - a); float w = min(k.x, k.y); if (w > best) { best = w; g = gate(dot(u_rg[i].xy, a) + u_rg[i].z); } }
  frag = vec4(min(sky * mix(max(g, 1.0), 0.07, clamp(1.0 - g, 0.0, 1.0)), vec3(u_cap)), 1.0);
}`;

/** Rain in the beams (u_mode 0), single drips (1: x, z, age, strength), and the little crowns where drops land (2). */
const RAIN = (h: Hall): string => COMMON + openOf(h) + IN + `
uniform mat4 u_vp; uniform vec3 u_right; uniform vec4 u_pool; uniform float u_flip, u_t, u_px, u_span, u_top; uniform int u_mode; uniform vec4 u_drip[4];
centroid out vec2 v_q; flat out vec2 v_k;
uint h1(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float r1(inout uint s) { s = h1(s + 0x9e3779b9u); return float(s >> 8) / 16777216.0; }
/** A place in one of the openings. */
vec3 any1(inout uint s) { vec4 r = u_rc[int(r1(s) * float(u_np))]; vec2 a = mix(r.xy, r.zw, vec2(r1(s), r1(s))); return ${h.axis === 'y' ? 'vec3(a.x, u_pl.x, a.y)' : 'vec3(a, u_pl.x)'}; }
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 P; float len, wide, k = 1.0; uint s = h1(uint(gl_InstanceID) + 77u); v_k = vec2(0.0);
  if (u_mode == 1) { vec4 d = u_drip[gl_InstanceID]; P = vec3(d.x, u_top - 9.0 * d.z, d.y); len = 0.42; wide = 0.016; k = 12.0 * d.w * smoothstep(0.0, 0.05, d.z); }
  else if (u_mode == 2) {
    float ph = r1(s) + u_t * (2.0 + r1(s)), n = floor(ph), a = ph - n; s = h1(s ^ (uint(n) * 2654435761u)); vec3 q = any1(s); q -= u_sun * (q.y / u_sun.y); P = vec3(q.x, 0.0, q.z);
    if (!(${IN_POOL('q.xz')})) k = 0.0;
    float big = 0.5 + 0.5 * r1(s), life = a * 2.6; len = 0.17 * big * 4.0 * life * (1.0 - life); wide = 0.10 * big * (0.35 + life); if (life > 1.0) k = 0.0; k *= 0.55 * big * (1.0 - life); v_k.y = 1.0 + life;
  } else {
    float v = 11.0 + 5.0 * r1(s), ph = r1(s) + u_t * v / u_span, n = floor(ph); s = h1(s ^ (uint(n) * 2654435761u));
    vec3 q = any1(s); P = q - u_sun * (q.y * r1(s) / u_sun.y); P.y += u_span * (0.5 - (ph - n));
    float o = r1(s); len = v * (0.010 + 0.030 * r1(s) * r1(s)); wide = 0.0012 + 0.0022 * o * o; k = 0.10 + 1.5 * o * o * o;
  }
  k *= sunAt(P + vec3(0.0, len * 0.5, 0.0), 0.12);
  vec3 D = P - u_eye * vec3(1.0, u_flip, 1.0); float d = length(D), c0 = max(dot(D / d, u_sun), 0.0), w = max(wide, 1.05 * u_px * d);
  // A drop throws light on, not back: bright against the light, faint with it at your back. The nearest would be sheets: left out.
  c0 *= c0; k *= (0.14 + 0.5 * c0 + 1.2 * c0 * c0 * c0) * min(1.0, wide / w) * smoothstep(1.5, 5.0, d); if (P.y + len < 0.0) k = 0.0;
  vec3 p = P + vec3(0.0, len * c.y, 0.0) + u_right * w * (c.x - 0.5); p.y = max(p.y, 0.0);
  v_q = c; v_k.x = k; gl_Position = k > 0.0015 ? u_vp * vec4(p.x, p.y * u_flip, p.z, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export interface HallSource { mesh: string; water: string; shaft: string; sky: string; rain: string }
export const sourceOf = (h: Hall): HallSource => ({ mesh: meshOf(meshParts(h)), water: WATER(h), shaft: SHAFT(h), sky: SKY(h), rain: RAIN(h) });

// ── The rooms ──
/** Cross: eight tall bays a side between blade piers. Place 0 to 7: the left ones, away from you towards the light; 8 to 15: the right ones, back. */
const cross: Hall = {
  axis: 'z', skin: { name: 'panels', size: [4.8, 4.8], cell: [2.4, 1.2], grid: [2, 4], bump: 0.85 }, joints: [2.4, 1.2], ties: true, top: 19, caus: 14,
  lampFns: `const float NR = ${f1(NAVE.x)}, NB = ${f1(NAVE.back)}, NF = ${f1(NAVE.floor)}, NH = ${f1(NAVE.tall)}, NL = ${f1(NAVE.back - 0.75)}, WL = ${f1((NAVE.period - NAVE.pier) / 2)}, WF = WL, WB = WL, NZ = ${f1(NAVE.z0)}, NP = ${f1(NAVE.period)};
${POCKET}`,
  lamps: `  {
    float r = abs(v_p.x), side = v_p.x < 0.0 ? -1.0 : 1.0, t = (v_p.z - NZ) / NP, i = floor(t);
    if (r > 4.4 && t > -0.6 && t < 8.6 && v_p.y > 0.03 && v_p.y < NF + NH + 0.05 && (r > NR - 0.02 || N.y > 0.5)) {
      bool in_ = r > NR - 0.02;
      for (float k = in_ ? 0.0 : -1.0; k < (in_ ? 0.5 : 1.5); k += 1.0) {
        float j = i + k; if (j < 0.0 || j > 7.0) continue; float o = v_p.z - (NZ + (j + 0.5) * NP), at = side < 0.0 ? 7.0 - j : 8.0 + j; vec3 q = vec3(o, max(v_p.y - NF, 0.0), r), ln = normalize(mix(vec3(N.z, N.y, N.x * side), vec3(n.z, n.y, n.x * side), 0.55));
        if (in_ && abs(o) > WF + 0.02) continue; L += alb * 0.74 * pocket(at, q, ln) * (1.0 - 0.45 * max(ln.y, 0.0));
        // The line round its back wall, up one side, over and down the other, and what it throws on the stone beside it.
        vec4 e = u_pk[int(at) * 2 + 1];
        if (in_ && e.z > 0.004) {
          float sd = WF - abs(o), top = NH - q.y, back = NB - r, w = 0.028, aw = max(w, 0.75 * u_px * dist), all = NH + WB, near = back < 0.15 ? 0.0 : back; vec3 lc = mix(u_lampCol, u_hitCol, e.w) * e.z;
          vec2 d = vec2(length(vec2(sd - 0.11, near)), length(vec2(top - 0.11, near))), al2 = vec2(q.y, NH + WB - abs(q.x)), sf = 0.12 + d * 0.9, on = smoothstep(-sf, sf, al2 - e.x * all) * smoothstep(sf, -sf, al2 - e.y * all - 0.1);
          L += alb * lc * dot(on, 0.022 / (0.05 + d) * exp(-d / 1.6)); if (near == 0.0) L += lc * 1.5 * (w / aw) * max(sd > 0.08 && top > 0.11 ? on.x * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, d.x) : 0.0, sd > 0.11 ? on.y * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, d.y) : 0.0);
        }
      }
    }
  }
`,
};

/** Baths: four towers, four gaps in each (place: tower x 4 + gap, 0 the lowest). Lines of light lie out of sight on the lower slab and under the upper one, all the way round; `left` and `right` are the sides that face along x and along z, and light climbing in a pocket runs round a tower here. */
const T = TANK, baths: Hall = {
  axis: 'y', skin: { name: 'strata', size: [3, 3], cell: [3, T.gap + T.slab], grid: [16, 16], from: [0, T.base] }, joints: [3, 1e4], top: T.high, caus: 9,
  lampFns: `const vec4 BL[4] = vec4[4](${T.blocks.map((b) => `vec4(${b.map(f1).join(', ')})`).join(', ')}); const float BY = ${f1(T.base)}, BG = ${f1(T.gap)}, BP = ${f1(T.gap + T.slab)}, BB = ${f1(T.back)}, BI = 0.22;
`,
  lamps: `  {
    float yy = v_p.y - BY, fi = floor((yy + 0.03) / BP), yb = yy - fi * BP;
    if (fi > -0.5 && fi < 3.5 && yb < BG + 0.03) for (int b = u_zero; b < 4; b++) {
      vec2 h = 0.5 * (BL[b].zw - BL[b].xy), p = v_p.xz - BL[b].xy - h; if (any(greaterThan(abs(p), h + 0.03))) continue;
      int k = (b * 4 + int(fi)) * 2; vec4 q = u_pk[k], e = u_pk[k + 1]; vec3 lc = mix(u_lampCol, u_hitCol, e.w); float sum = 0.0;
      for (int s = u_zero; s < 4; s++) {
        float w = s < 2 ? 1.0 : -1.0, fs = float(s); bool z = (s & 1) == 0; vec2 ho = z ? h.yx : h; float d = (z ? p.y : p.x) * w - ho.x + BB; if (d < -0.03) continue;
        float al = z ? p.x * w : -p.y * w, on = z ? q.z : q.w; vec2 n2 = vec2((z ? n.z : n.x) * w, n.y), a = (clamp(e.xy * 4.0 - fs, 0.0, 1.0) * 2.0 - 1.0) * (ho.y - BI) - al, all = vec2(-1.0, 1.0) * (ho.y - BI) - al; float na = (z ? n.x : -n.z) * w;
        vec2 lo = vec2(BB - BI - d, 0.09 - yb), hi = vec2(lo.x, BG - 0.09 - yb);
        sum += q.x * strip(n2, na, lo, all.x, all.y) + q.y * strip(n2, na, hi, all.x, all.y) + 0.8 * on * (strip(n2, na, lo, a.x, a.y) + 0.6 * strip(n2, na, hi, a.x, a.y));
        // A line drawn round the back of the gap.
        if (e.z > 0.004 && d < 0.05) { float o = abs(yb - 0.5 * BG), aw = max(0.026, 0.75 * u_px * dist); L += lc * e.z * smoothstep(a.x - 0.2, a.x + 0.2, 0.0) * smoothstep(a.y + 0.2, a.y - 0.2, 0.0) * (1.5 * (0.026 / aw) * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, o) + 0.02 / (0.05 + o) * dot(alb, vec3(0.33))); }
      }
      L += alb * lc * (0.043 * sum + 0.002 * (q.x + q.y + 0.5 * (q.z + q.w) * (e.y - e.x)));
    }
  }
`,
};

/**
 * Atrium: eight terraces a side (place 0 to 7: the left ones, from the water up; 8 to 15: the right ones, from the top down). Under each
 * lip and at the foot of each wall lies a line of light, down the whole length of the hall and round its near end to the middle, where
 * the two sides meet; `left` is its far half, `right` its near one, and light that climbs in a pocket runs along it here, from the far end.
 */
const V = VALLEY, atrium: Hall = {
  axis: 'y', skin: { name: 'plaster', size: [6, 3], cell: [3, V.up], grid: [16, 8], from: [0, V.y] }, joints: [3, 1e4], top: V.high, caus: 9,
  lampFns: `const float VX = ${f1(V.x)}, VY = ${f1(V.y)}, VR = ${f1(V.up)}, VD = ${f1(V.back)}, VL = ${f1(V.lip)}, VT = ${f1(V.thick)}, VA = ${f1(V.z0)}, VB = ${f1(V.z1)};
/** Place k's line along a side, or (c: how far out its terrace's corner is) round the end, from p's place along it. d, f: across to it, under the lip and at the foot. */
float run1(int k, float c, bool end, vec2 np, float nl, vec2 d, vec2 f, float at) {
  const float F = 1.8; vec4 q = u_pk[k * 2], e = u_pk[k * 2 + 1]; float w = VX + c, S = VB + c - VA, T = S + w, s = end ? S + w - at : at - VA, a = end ? -w - at : -s, b = end ? w - at : S - s;
  // What is lit of it ends softly; in the middle of the near end the other side's goes on.
  float on = mix(q.z, q.w, smoothstep(-F, F, s - 0.5 * T)) * smoothstep(-F, F, s - e.x * (T + F) + F) * smoothstep(F, -F, s - e.y * (T + 2.0 * F) + F);
  return ((q.y + on) * strip(np, nl, d, a, b) + 0.33 * q.x * strip(np, nl, f, a, b)) * (end ? smoothstep(-F, F, at) : 1.0);
}
/** How far along place k's line a point of its edge is lit (the line drawn on the lip). */
float drawn(vec4 e, float s) { return smoothstep(-0.6, 0.6, s - e.x) * smoothstep(0.6, -0.6, s - e.y); }
`,
  lamps: `  {
    float r = abs(v_p.x), side = v_p.x < 0.0 ? -1.0 : 1.0, fk = floor((v_p.y - VY + 0.02) / VR), yb = v_p.y - VY - fk * VR, c = fk * VD; vec2 d = vec2(VX + c - r, VB + c - v_p.z);
    if (fk > -0.5 && fk < 7.5 && min(d.x, d.y) > -0.05 && min(d.x, d.y) < VD + VL + 0.6 && (yb < 0.03 || min(d.x, d.y) < VL + 0.03)) {
      int k = side < 0.0 ? int(fk) : 15 - int(fk); vec4 e = u_pk[k * 2 + 1]; vec3 lc = mix(u_lampCol, u_hitCol, e.w); float hi = VR - VT - 0.09 - yb, lo = 0.06 - yb;
      if (d.x < VD + VL + 0.6) L += alb * lc * 0.044 * run1(k, c, false, vec2(-n.x * side, n.y), n.z, vec2(0.26 - d.x, hi), vec2(0.20 - d.x, lo), v_p.z);
      if (d.y < VD + VL + 0.6) {
        vec2 np = vec2(-n.z, n.y), a = vec2(0.26 - d.y, hi), b = vec2(0.20 - d.y, lo); L += alb * lc * 0.044 * run1(k, c, true, np, n.x * side, a, b, r);
        if (r < 6.0) L += alb * mix(u_lampCol, u_hitCol, u_pk[(15 - k) * 2 + 1].w) * 0.044 * run1(15 - k, c, true, np, -n.x * side, a, b, -r);
      }
      // The edge itself: a line drawn along the lip's face.
      if (e.z > 0.004 && yb > VR - VT - 0.02 && abs(min(d.x, d.y) - VL) < 0.03) { float o = abs(yb - VR + 0.5 * VT), aw = max(0.024, 0.75 * u_px * dist), S = VB + c - VA, T = S + VX + c, s = d.x < d.y ? v_p.z - VA : S + VX + c - r; L += lc * e.z * drawn(vec4(e.xy * T, 0.0, 0.0), s) * 1.5 * (0.024 / aw) * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, o); }
    }
#ifdef GLOWS
    // The other side's lines, from here.
    if (N.y < 0.5 || v_p.y < 1.2) for (int i = u_zero; i < 8; i++) {
      int k = side < 0.0 ? 15 - i : i; vec4 q = u_pk[k * 2], e = u_pk[k * 2 + 1]; float w = 0.5 * (q.x + q.y) + 0.5 * (q.z + q.w) * (e.y - e.x); if (w < 0.02) continue;
      vec2 np = vec2(-n.x * side, n.y), g = vec2(VX + float(i) * VD + r, VY + (float(i) + 0.55) * VR - v_p.y); float T = VB - VA + VX, a = VA + e.x * T - v_p.z, b = min(VA + e.y * T, VB) - v_p.z;
      L += alb * mix(u_lampCol, u_hitCol, e.w) * 0.045 * (0.5 * (q.x + q.y) * strip(np, n.z, g, VA - v_p.z, VB - v_p.z) + 0.5 * (q.z + q.w) * strip(np, n.z, g, a, max(a, b)));
    }
#endif
  }
`,
};

/**
 * Portals: eight arches, two steps out from the narrowest ring on both sides of each (place 0 to 7: their left halves, away from you; 8 to
 * 15: the right ones, back). In the corner of each step lies a line of light, from the water up to the crown: `left` is the outer one,
 * `right` the inner one, `bottom` and `top` the halves of both. A thin line is drawn along the narrowest ring.
 */
const A = RINGS, portals: Hall = {
  axis: 'y', skin: { name: 'ribs', size: [2, 2], cell: [2, 4.2], grid: [1, 16] }, joints: [1e4, 4.2], top: A.high, caus: 9,
  lampFns: `const float PR = ${f1(A.r)}, PS = ${f1(A.step)}, PD = ${f1(A.deep)}, PC = ${f1(A.core)}, PZ = ${f1(A.z)}, PP = ${f1(A.period)};
/** How bright half a ring's line is s metres up it from the water, T to its crown: what is lit of it ends softly, and past the crown the other half goes on. */
float ring(vec4 q, vec4 e, float on, float s, float T) { const float F = 1.4; float m = smoothstep(-F, F, s - 0.5 * T), t = smoothstep(F, -F, s - T); return (mix(q.x, q.y, m) + on * smoothstep(-F, F, s - e.x * T + F * (1.0 - e.x)) * smoothstep(F, -F, s - e.y * T + F * (1.0 - e.y))) * t; }
`,
  lamps: `  {
    float r = length(v_p.xy), i = floor((PZ - v_p.z) / PP + 0.5), o = v_p.z - PZ + i * PP, w = abs(o);
    if (i > -0.5 && i < 7.5 && r < PR + 2.0 * PS + 0.02 && w < PC + 2.0 * PD + 0.02) {
      float side = v_p.x < 0.0 ? -1.0 : 1.0; int k = side < 0.0 ? int(i) : 15 - int(i); vec2 er = v_p.xy / r, np = vec2(dot(n.xy, er), n.z * sign(o)); float nl = dot(n.xy, vec2(-side * er.y, abs(er.x))), ang = atan(max(v_p.y, 0.0), abs(v_p.x));
      bool outer = w > PC + PD - 0.02 && r > PR + PS - 0.02, core = w < PC + 0.01 && r < PR + 0.02; float R = PR + PS * (outer ? 2.0 : 1.0) - 0.10, T = 1.5708 * R, s = ang * R; vec2 d = vec2(R - r, PC + (outer ? PD : 0.0) + 0.10 - w);
      vec4 q = u_pk[k * 2], e = u_pk[k * 2 + 1], q2 = u_pk[(15 - k) * 2], e2 = u_pk[(15 - k) * 2 + 1]; vec3 lc = mix(u_lampCol, u_hitCol, e.w);
      if (!core) {
        L += alb * 0.034 * strip(np, nl, d, -5.0, 5.0) * (lc * ring(q, e, outer ? q.z : q.w, s, T) + (T - s < 1.5 ? mix(u_lampCol, u_hitCol, e2.w) * ring(q2, e2, outer ? q2.z : q2.w, 2.0 * T - s, T) : vec3(0.0)));
      } else {
        float aw = max(0.030, 0.75 * u_px * dist), x = ang / 1.5708, soft = 0.6 * u_px * dist; vec4 on = smoothstep(vec4(-0.05), vec4(0.05), vec4(x - e.x, e.y - x, 2.0 - x - e2.x, e2.y - 2.0 + x));
        L += (lc * e.z * on.x * on.y + mix(u_lampCol, u_hitCol, e2.w) * e2.z * on.z * on.w) * (1.5 * (0.030 / aw) * smoothstep(aw + soft, aw - soft, w) + 0.03 / (0.06 + w) * dot(alb, vec3(0.33)));
      }
    }
  }
`,
};

/**
 * Stair: ninety-six steps, six to a place (0 at the water, 15 at the top), and with each place a tall slot in both walls. `bottom` lights
 * the lines under the steps' edges, `top` the slots' upper halves, `left` and `right` the slot on that side (and its half of the steps);
 * what climbs in a pocket climbs up the slots here. After a drop water runs down the steps.
 */
const S = ASCENT, stair: Hall = {
  axis: 'z', skin: { name: 'planks', size: [3, 3], cell: [3, 1.5], grid: [16, 2] }, joints: [3, 1.5], top: 34, caus: 7,
  lampFns: `uniform sampler2D u_rip; uniform vec3 u_flow; const float SX = ${f1(S.x)}, SH = ${f1(S.h)}, SD = ${f1(S.d)}, ST = ${f1(S.per * S.d)}, SU = ${f1(S.per * S.h)}, SB = ${f1(S.deep)}, SW = ${f1(S.slot)}, SL = ${f1(S.tall)}, SI = ${f1(S.sill)}, SN = ${f1(S.per * S.n)};
`,
  wet: `  if (step_ && u_flow.y > 0.0 && v_p.z < 0.2) {
    // Water running down the steps: a film, dark and glossy, its ripples on their way down.
    float f = smoothstep(u_flow.x - 0.5, u_flow.x + 0.7, v_p.y) * u_flow.y; vec2 q = vec2(v_p.x, v_p.y * 1.6 + v_p.z * 0.35);
    vec2 w = texture(u_rip, vec2(q.x / 1.9, q.y / 3.4 + u_flow.z)).rg + texture(u_rip, vec2(q.x / 3.1 + 0.4, q.y / 5.2 + u_flow.z * 0.71)).rg - 1.0;
    alb *= 1.0 - 0.45 * f; rough = mix(rough, 0.16, f); bump = mix(bump, w * 0.6, f);
  }
`,
  lamps: `  {
    // (What is close fills the picture: it burns lower, or a hit would light the whole screen at once.)
    float r = abs(v_p.x), s = -v_p.z, side = v_p.x < 0.0 ? -1.0 : 1.0, near = mix(0.42, 1.0, smoothstep(3.0, 17.0, dist));
    if (step_ && r < SX && s > -0.02 && s < SN * SD + 0.01) {
      // Under the edge of every step: on the riser it is on, and on the step below.
      float j = N.z > 0.5 ? floor(s / SD + 0.5) : floor(s / SD) + 1.0;
      if (j < SN) {
        int k = int(j / ${f1(S.per)}); vec4 q = u_pk[k * 2], e = u_pk[k * 2 + 1]; float h = smoothstep(-2.5, 2.5, v_p.x), v = q.x + 0.25 * q.y + mix(q.z, q.w, h) * min(1.0, 2.0 * (e.y - e.x));
        L += alb * mix(u_lampCol, u_hitCol, e.w) * 0.0064 * near * v * strip(vec2(n.z, n.y), n.x, vec2(0.05 - j * SD - v_p.z, (j + 1.0) * SH - 0.035 - v_p.y), -SX - v_p.x, SX - v_p.x);
        if (e.z > 0.004 && N.z > 0.5) { float o = (j + 1.0) * SH - 0.022 - v_p.y, aw = max(0.018, 0.75 * u_px * dist); L += mix(u_lampCol, u_hitCol, e.w) * e.z * 0.8 * (0.018 / aw) * smoothstep(aw + 0.6 * u_px * dist, aw - 0.6 * u_px * dist, abs(o)); }
      }
    } else if (r > SX - 0.02 && s > 0.0 && s < ${f1(S.per * S.d * S.n)}) {
      // The slots: a line of light up each of their back corners.
      float i = floor(s / ST), o = v_p.z + (i + 0.5) * ST, y = v_p.y - (i + 1.0) * SU - SI;
      if (abs(o) < SW + 0.02 && y > -0.03 && y < SL + 0.03) {
        const float F = 1.5; int k = int(i) * 2; vec4 q = u_pk[k], e = u_pk[k + 1]; float m = smoothstep(-F, F, y - 0.5 * SL), d = r - SX;
        float v = 0.45 * q.x * (1.0 - m) + q.y * m + (side < 0.0 ? q.z : q.w) * smoothstep(-F, F, y - e.x * (SL + F) + F) * smoothstep(F, -F, y - e.y * (SL + 2.0 * F) + F); vec2 np = vec2(n.x * side, n.z), a = vec2(SB - 0.09 - d, 0.0);
        L += alb * mix(u_lampCol, u_hitCol, e.w) * 0.0140 * near * v * (strip(np, n.y, a + vec2(0.0, SW - 0.07 - o), -y, SL - y) + strip(np, n.y, a + vec2(0.0, 0.07 - SW - o), -y, SL - y));
        // A line drawn up the middle of its back.
        if (e.z > 0.004 && d > SB - 0.02) { float aw = max(0.026, 0.75 * u_px * dist), sf = 0.6 * u_px * dist; L += mix(u_lampCol, u_hitCol, e.w) * e.z * smoothstep(-0.4, 0.4, y - e.x * SL) * smoothstep(0.4, -0.4, y - e.y * SL) * (1.5 * (0.026 / aw) * smoothstep(aw + sf, aw - sf, abs(o)) + 0.03 / (0.06 + abs(o)) * dot(alb, vec3(0.33))); }
      }
    }
  }
`,
};

export const HALLS: Partial<Record<string, Hall>> = { cross, baths, atrium, portals, stair };
/** Where a hall's sixteen lit places are and which way they face: x y z, nx ny nz each (what they throw across the room). */
export function places(id: Room['id']): Float32Array {
  const o = new Float32Array(96);
  if (id === 'cross') for (let i = 0; i < 16; i++) { const j = i < 8 ? 7 - i : i - 8, s = i < 8 ? -1 : 1; o.set([s * NAVE.x, 5.5, NAVE.z0 + (j + 0.5) * NAVE.period, -s, 0, 0], i * 6); }
  if (id === 'portals') for (let i = 0; i < 16; i++) { const j = i < 8 ? i : 15 - i, s = i < 8 ? -1 : 1, r = (RINGS.r + RINGS.step) * Math.SQRT1_2; o.set([s * r, r, RINGS.z - j * RINGS.period, 0, 0, 0], i * 6); }
  if (id === 'stair') for (let i = 0; i < 16; i++) o.set([0, (i + 0.5) * ASCENT.per * ASCENT.h + 3.2, -(i + 0.5) * ASCENT.per * ASCENT.d, 0, 0, 0], i * 6);
  // (A tower throws its light every way.)
  if (id === 'baths') TANK.blocks.forEach((b, j) => { for (let k = 0; k < 4; k++) o.set([(b[0] + b[2]) / 2, TANK.base + k * (TANK.gap + TANK.slab) + TANK.gap / 2, (b[1] + b[3]) / 2, 0, 0, 0], (j * 4 + k) * 6); });
  return o;
}
