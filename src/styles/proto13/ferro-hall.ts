/**
 * Ferro's hall (1.3, D142): a rotunda of blackened steel, and the machine that hangs in it. A unit is about four metres: the doors on the
 * gallery are half a unit high, the dome's ribs twenty metres deep in shadow and eighty high.
 *
 * Thirty-two ribs rise from the lake and lean in to a ring under the roof; between them hang riveted sheets. All the light in the walls comes
 * from lamps you don't see: under the girder, on the gallery's floor, behind the ribs' flanges, up into the dome. They graze the steel, so it
 * is its seams, rivets and dents that light up. Two bays to each place of the light show.
 * The machine: three great rings on cables, lamps let into their undersides, round a magnet as tall as a house.
 *
 * What every spike mirrors is this hall too, drawn once a frame as seen from the lake's middle (`ENV_F`) and blurred step by step
 * (`BLUR_F`): one room, one set of lamps, in every reflection.
 */
export const BAYS = 32, LAKE_R = 26.5;
/** The rings: radius, height; half their width, their height. */
export const RINGS: readonly [number, number][] = [[4.7, 8.6], [7.7, 10.6], [10.9, 13.0]];
const RING_W = 0.55, RING_H = 0.95, SLOT = 0.20, SLOT_D = 0.30;
/** The ribs' inner edge: straight up, then over in a quarter of an ellipse; how deep they are. */
const RIB = 23, EAVE = 8.4, TOP: [number, number] = [7.4, 21], DEPTH = 3;
/** The sheets of the wall: how high a row is, from where; the seams a stiffener runs along. */
const ROW = 1.475, ROW0 = 1.1, ROWS = [1, 2, 3].map((i) => ROW0 + i * ROW);
/** Where a cable is made fast. */
const FAST = 20.4;
const f = (x: number): string => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : `${s}.0`; };

/** What a surface is made of. */
const SHELL = 0, STEEL = 1, RIBS = 2, RING = 3, LAMP = 4, CABLE = 5, CORE = 6;
type P3 = readonly [number, number, number];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Points (x across, y up, r out from the hall's axis), normals, the way the texture runs, where it is, what it is, how open it lies and which ring. Fifteen numbers to a corner. */
export const STRIDE = 15;
class Mesh {
  v: number[] = []; i: number[] = [];
  /** Four corners in order; n: which way it faces; t: which way the texture runs. */
  quad(p: readonly [P3, P3, P3, P3], n: P3, t: P3, mat: number, ao: number | readonly number[] = 1, ring = 0, glow: number | readonly number[] = 0): void {
    const o = this.v.length / STRIDE, b = cross(n, t); p.forEach((q, k) => this.v.push(...q, ...n, ...t, dot(q, t), dot(q, b), mat, typeof ao === 'number' ? ao : ao[k], ring, typeof glow === 'number' ? glow : glow[k])); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(x0: number, x1: number, y0: number, y1: number, r0: number, r1: number, mat: number, ao = 1, ring = 0): void {
    const X: P3 = [1, 0, 0], Z: P3 = [0, 0, 1];
    this.quad([[x0, y0, r0], [x1, y0, r0], [x1, y1, r0], [x0, y1, r0]], [0, 0, -1], X, mat, ao, ring); this.quad([[x0, y0, r1], [x1, y0, r1], [x1, y1, r1], [x0, y1, r1]], [0, 0, 1], X, mat, ao, ring);
    this.quad([[x0, y1, r0], [x1, y1, r0], [x1, y1, r1], [x0, y1, r1]], [0, 1, 0], X, mat, ao, ring); this.quad([[x0, y0, r0], [x1, y0, r0], [x1, y0, r1], [x0, y0, r1]], [0, -1, 0], X, mat, ao, ring);
    this.quad([[x0, y0, r0], [x0, y1, r0], [x0, y1, r1], [x0, y0, r1]], [-1, 0, 0], Z, mat, ao, ring); this.quad([[x1, y0, r0], [x1, y1, r0], [x1, y1, r1], [x1, y0, r1]], [1, 0, 0], Z, mat, ao, ring);
  }
  data(): { v: Float32Array; i: Uint32Array } { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
/** The way a rib goes: r, y, and out from it (towards the shell); how deep it is there. */
function path(): { r: number; y: number; nr: number; ny: number; d: number }[] {
  const o: { r: number; y: number; nr: number; ny: number; d: number }[] = []; for (const y of [-1.4, 1.0, 3.2, 5.4, 7.3, EAVE]) o.push({ r: RIB, y, nr: 1, ny: 0, d: DEPTH });
  const A = RIB - TOP[0], B = TOP[1] - EAVE; for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI / 2, n = unit([Math.cos(a) / A, Math.sin(a) / B, 0]); o.push({ r: TOP[0] + A * Math.cos(a), y: EAVE + B * Math.sin(a), nr: n[0], ny: n[1], d: DEPTH - 1.5 * (i / 14) }); }
  return o;
}
/** One rib, in the middle of its own frame. */
function rib(): Mesh {
  const m = new Mesh(), p = path(), F = 0.52, T = 0.16, W = 0.11, at = (k: number, x: number, d: number): P3 => [x, p[k].y + p[k].ny * d, p[k].r + p[k].nr * d];
  for (let k = 0; k + 1 < p.length; k++) {
    const g = unit(sub(at(k + 1, 0, 0), at(k, 0, 0))), n = unit([0, p[k].ny + p[k + 1].ny, p[k].nr + p[k + 1].nr]), nn: P3 = [0, -n[1], -n[2]], shrink = 1 - 0.35 * (k / p.length), fl = F * shrink, fl1 = F * (1 - 0.35 * ((k + 1) / p.length));
    m.quad([at(k, -fl, 0), at(k, fl, 0), at(k + 1, fl1, 0), at(k + 1, -fl1, 0)], nn, g, RIBS, 1, 0, [fl, fl, fl1, fl1]);
    for (const s of [-1, 1]) {
      m.quad([at(k, s * fl, 0), at(k, s * fl, T), at(k + 1, s * fl1, T), at(k + 1, s * fl1, 0)], [s, 0, 0], g, STEEL);
      m.quad([at(k, s * W, T), at(k, s * fl, T), at(k + 1, s * fl1, T), at(k + 1, s * W, T)], [0, n[1], n[2]], g, STEEL, [0.4, 0.9, 0.9, 0.4]);
      m.quad([at(k, s * W, T), at(k, s * W, p[k].d), at(k + 1, s * W, p[k + 1].d), at(k + 1, s * W, T)], [s, 0, 0], g, STEEL, [0.7, 0.5, 0.5, 0.7]);
      // A plate across, from flange to shell.
      if (k > 0) { const a = 0.04, e = p[k].d, q = (x: number, d: number, u: number): P3 => { const c = at(k, x, d); return [c[0], c[1] + g[1] * u, c[2] + g[2] * u]; };
        for (const u of [-a, a]) m.quad([q(s * W, T, u), q(s * fl * 0.86, T, u), q(s * fl * 0.86, e, u), q(s * W, e, u)], [0, Math.sign(u) * g[1], Math.sign(u) * g[2]], [1, 0, 0], STEEL, 0.8);
        m.quad([q(s * fl * 0.86, T, -a), q(s * fl * 0.86, e, -a), q(s * fl * 0.86, e, a), q(s * fl * 0.86, T, a)], [s, 0, 0], [0, n[1], n[2]], STEEL, 0.8); }
    }
  }
  return m;
}
/** One bay: the shell, the girder with its lip, purlins, the gallery and its rail. */
function bay(): Mesh {
  const m = new Mesh(), p = path(), half = (r: number): number => r * Math.tan(Math.PI / BAYS) + 0.01, at = (k: number, s: number, d: number): P3 => { const r = p[k].r + p[k].nr * d; return [s * half(r), p[k].y + p[k].ny * d, r]; };
  for (let k = 0; k + 1 < p.length; k++) {
    const g = unit(sub(at(k + 1, 0, p[k + 1].d), at(k, 0, p[k].d))), n = unit(cross(g, [1, 0, 0])), nn: P3 = n[2] > 0 || (n[2] === 0 && n[1] > 0) ? [-n[0], -n[1], -n[2]] : n;
    // (In strips across, so the light over it is smooth.)
    m.quad([at(k, -1, p[k].d), at(k, 1, p[k].d), at(k + 1, 1, p[k + 1].d), at(k + 1, -1, p[k + 1].d)], nn, [1, 0, 0], SHELL);
    if (k >= 7 && k % 3 === 1) { const a = (s: number, d: number, u: number): P3 => { const c = at(k, s, d); return [c[0], c[1] + g[1] * u, c[2] + g[2] * u]; }, z: P3 = [0, p[k].ny, p[k].nr];
      for (const [d, s] of [[0.75, -1], [1.3, 1]] as const) m.quad([a(-1, d, -0.16), a(1, d, -0.16), a(1, d, 0.16), a(-1, d, 0.16)], [0, s * z[1], s * z[2]], [1, 0, 0], STEEL);
      for (const u of [-0.16, 0.16]) m.quad([a(-1, 0.75, u), a(1, 0.75, u), a(1, 1.3, u), a(-1, 1.3, u)], [0, Math.sign(u) * g[1], Math.sign(u) * g[2]], [1, 0, 0], STEEL); }
  }
  const w = half(RIB + 1.5); m.box(-w, w, 7.75, 8.35, RIB + 0.55, RIB + 2.95, STEEL); m.box(-w, w, 7.05, 7.8, RIB + 0.55, RIB + 0.67, STEEL);
  // Stiffeners across the sheets.
  { const e = half(RIB + 3); for (const y of ROWS) { m.box(-e, e, y - 0.035, y + 0.035, RIB + 3 - 0.07, RIB + 3.02, STEEL); m.box(-e, e, y - 0.10, y + 0.10, RIB + 3 - 0.09, RIB + 3 - 0.07, STEEL); } }
  // The gallery: its floor, its edge, a kerb, posts and two rails.
  const g0 = 21.3, gw = half(g0), ga = half(RIB + 3); m.quad([[-gw, 1.1, g0], [gw, 1.1, g0], [ga, 1.1, RIB + 3], [-ga, 1.1, RIB + 3]], [0, 1, 0], [1, 0, 0], STEEL); m.quad([[-gw, 0.75, g0], [gw, 0.75, g0], [ga, 0.75, RIB + 3], [-ga, 0.75, RIB + 3]], [0, -1, 0], [1, 0, 0], STEEL, 0.5);
  m.quad([[-gw, 0.75, g0], [gw, 0.75, g0], [gw, 1.16, g0], [-gw, 1.16, g0]], [0, 0, -1], [1, 0, 0], STEEL);
  for (const y of [1.27, 1.40]) m.box(-gw, gw, y - 0.013, y + 0.013, g0 + 0.03, g0 + 0.056, STEEL); for (let i = 0; i < 5; i++) { const x = -gw + ((i + 0.5) / 5) * 2 * gw; m.box(x - 0.013, x + 0.013, 1.1, 1.40, g0 + 0.03, g0 + 0.056, STEEL); }
  return m;
}
/** A sixteenth of a ring (x: the angle, 0 to 1; r: out from its middle line), a lug on top and the plates on its flanks. */
function ringPart(ring: number): Mesh {
  const m = new Mesh(), N = 8, C = 0.10, w = RING_W, h = RING_H, prof: [number, number, number, number, number][] = [
    // (Round its section: out and up; how much of its own lamp falls there; how open it lies.)
    [-SLOT, SLOT_D, 1, 0.7, LAMP], [-SLOT, 0, 0.8, 1, RING], [-w + C, 0, 0.10, 1, RING], [-w, C, 0.03, 1, RING], [-w, h - C, 0, 1, RING], [-w + C, h, 0, 1, RING], [w - C, h, 0, 1, RING], [w, h - C, 0, 1, RING], [w, C, 0.03, 1, RING], [w - C, 0, 0.10, 1, RING], [SLOT, 0, 0.8, 1, RING], [SLOT, SLOT_D, 1, 0.7, RING]];
  const R = RINGS[ring][0], arc = (R * Math.PI * 2) / 16;
  for (let k = 0; k < prof.length; k++) {
    const a = prof[k], b = prof[(k + 1) % prof.length], lamp = k === prof.length - 1, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), n: P3 = [0, dx / l, -dy / l], nn: P3 = lamp ? [0, -1, 0] : [0, -n[1], -n[2]];
    for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N, o = m.v.length / STRIDE; for (const [u, q] of [[u0, a], [u1, a], [u1, b], [u0, b]] as const) m.v.push(u, q[1], q[0], ...(k < prof.length - 1 && !lamp ? [0, -nn[1], -nn[2]] : nn), 1, 0, 0, u * arc, k * 0.37 + (q === b ? l : 0), lamp ? LAMP : RING, q[3], ring, lamp ? 1 : q[2]); m.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  }
  const lug = (u0: number, u1: number, y0: number, y1: number, r0: number, r1: number): void => m.box(u0, u1, y0, y1, r0, r1, RING, 1, ring);
  lug(0.5 - 0.30 / arc, 0.5 + 0.30 / arc, h, h + 0.34, -0.26, 0.26); for (const u of [0, 1 / 3, 2 / 3]) { lug(u, u + 0.09 / arc, 0.06, h - 0.04, w, w + 0.10); lug(u, u + 0.09 / arc, 0.06, h - 0.04, -w - 0.10, -w); }
  return m;
}
/** A cable (y: 0 at the ring, 1 at the roof). */
function cable(ring: number): Mesh { const m = new Mesh(); m.box(-0.045, 0.045, 0, 1, -0.045, 0.045, CABLE, 1, ring); return m; }
/** The magnet, turned from its outline. (x: the angle, 0 to 1.) */
function core(): Mesh {
  const m = new Mesh(), S = 72, o: [number, number][] = [[7.6, 21.2], [7.6, 20.4], [3.2, 20.4], [3.0, 19.2], [1.75, 18.9]]; for (let y = 18.6; y > 12.4; y -= 0.62) o.push([1.62, y], [1.62, y - 0.46], [1.40, y - 0.50], [1.40, y - 0.60]);
  o.push([2.15, 12.1], [2.3, 11.95], [2.3, 11.25], [2.15, 11.1], [1.25, 10.9], [1.25, 10.3], [1.02, 9.9], [0.56, 7.95], [0.46, 7.8], [0.0, 7.78]);
  for (let k = 0; k + 1 < o.length; k++) { const [r0, y0] = o[k], [r1, y1] = o[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, n: P3 = [0, (r1 - r0) / l, (y0 - y1) / l], groove = Math.min(r0, r1) < 1.45 && y1 > 12.2 && y1 < 18.7 ? 0.35 : 1;
    for (let i = 0; i < S; i++) { const q = m.v.length / STRIDE; for (const [u, r, y] of [[i, r0, y0], [i + 1, r0, y0], [i + 1, r1, y1], [i, r1, y1]]) m.v.push(u / S, y, r, ...n, 1, 0, 0, (u / S) * 9, y + r, CORE, groove, 0, 0); m.i.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
  return m;
}
export interface HallPart { v: Float32Array; i: Uint32Array; /** How many of it there are, how far round the first one stands (in shares of a place). */ n: number; turn: number; /** How it is laid out: 0 in its own frame, 1 round the axis. */ round: number }
export const hallParts = (): HallPart[] => [
  { ...rib().data(), n: BAYS, turn: 0.5, round: 0 }, { ...bay().data(), n: BAYS, turn: 0, round: 0 }, ...[0, 1, 2].map((i) => ({ ...ringPart(i).data(), n: 16, turn: 0, round: 1 })),
  ...[0, 1, 2].map((i) => ({ ...cable(i).data(), n: i ? 16 : 8, turn: 0.5, round: 2 })), { ...core().data(), n: 1, turn: 0, round: 3 }];

/** What the lamps do, and what they throw on steel. */
export const LIGHT = `
vec4 put(vec3 c) { return vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 1.0); }
vec3 got(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02); }
// u_rig: the rings' lamps (x how bright, y how much in the second colour), inmost first. u_wall: the places in the walls (foot, head, left, right; from, to, line, colour).
uniform sampler2D u_rig, u_wall; uniform vec3 u_cool, u_hot, u_ringC; uniform vec4 u_hang[3]; uniform float u_rise;
const float BAY = ${f((2 * Math.PI) / BAYS)}, SHELL = ${f(RIB + DEPTH)}, FLANGE = ${f(RIB)}, HALF = ${f((RIB + DEPTH) * Math.tan(Math.PI / BAYS))};
const vec3 RING_R = vec3(${RINGS.map((r) => f(r[0])).join(', ')});
/** Which bay, and where in it: x across, y up, z out; e: the way it faces. */
vec3 inBay(vec3 p, out float k, out vec2 e) { float a = atan(p.x, p.z); k = floor(a / BAY + 0.5); a = k * BAY; e = vec2(sin(a), cos(a)); return vec3(p.x * e.y - p.z * e.x, p.y, dot(p.xz, e)); }
vec4 wallA(float k) { return texelFetch(u_wall, ivec2(int(mod(floor(k * 0.5), 16.0)), 0), 0); }
vec4 wallB(float k) { return texelFetch(u_wall, ivec2(int(mod(floor(k * 0.5), 16.0)), 1), 0); }
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
/** A lamp as a bar: middle c, along the axis t for l each way. What of it a surface sends to the eye (x: spread, y: mirrored). */
vec2 bar(vec3 p, vec3 n, vec3 v, float a, vec3 c, vec3 t, float l) {
  vec3 q = c - p; float s = dot(q, t); vec3 o = q - t * s; float d = max(length(o), 0.30), nl = max(dot(n, o) / d, 0.0), x0 = clamp(-s, -l, l), ends = l / sqrt(l * l + d * d) * exp(-max(abs(s) - l, 0.0) / (0.4 + 0.5 * d));
  // (Where on the bar the mirrored way passes nearest.)
  vec3 r = reflect(v, n); float rt = dot(r, t), xr = clamp((dot(r, q) * rt - s) / max(1.0 - rt * rt, 0.05), -l, l); vec3 L = normalize(q + t * mix(x0, xr, 0.8)), h = normalize(L - v); float nh = max(dot(n, h), 0.0);
  return vec2(nl, ggx(nh, a) * 0.25 * max(dot(n, L), 0.0) / (0.3 + 0.7 * max(dot(n, L), -dot(n, v)))) * ends / d;
}
vec3 lampC(float hue) { return mix(u_cool, u_hot, hue); }
/** Everything in a bay that shines on a point of it (q in the bay, m its normal there, v the eye's way there). x: spread, y: mirrored. */
vec2 bayLight(vec3 q, vec3 m, vec3 v, float a, vec4 A, vec4 B, vec2 shade) {
  float in_ = smoothstep(21.2, 23.3, q.z), low = smoothstep(7.95, 7.6, q.y) * smoothstep(0.7, 1.0, q.y); vec2 o = vec2(0.0); if (in_ <= 0.0) return o; const vec3 X = vec3(1.0, 0.0, 0.0), Y = vec3(0.0, 1.0, 0.0); float w = min(HALF, q.z * ${f(Math.tan(Math.PI / BAYS))});
  if (low > 0.0) {
    if (A.y > 0.004) o += low * shade.y * A.y * 1.25 * bar(q, m, v, a, vec3(0.0, 7.55, SHELL - 0.62), X, HALF - 0.35);
    if (A.x > 0.004) o += low * shade.x * A.x * 1.10 * bar(q, m, v, a, vec3(0.0, 1.22, SHELL - 0.55), X, HALF - 0.35);
    float y0 = 1.2 + 6.2 * B.x, y1 = 1.2 + 6.2 * max(B.y, B.x + 0.03);
    if (A.z > 0.004) o += low * A.z * 0.75 * bar(q, m, v, a, vec3(-w + 0.34, 0.5 * (y0 + y1), FLANGE + 0.45), Y, 0.5 * (y1 - y0));
    if (A.w > 0.004) o += low * A.w * 0.75 * bar(q, m, v, a, vec3(w - 0.34, 0.5 * (y0 + y1), FLANGE + 0.45), Y, 0.5 * (y1 - y0));
  }
  // Up into the dome.
  float up = u_rise * (0.25 + 0.75 * max(A.y, A.x)); if (q.y > 8.3) o += up * 1.6 * bar(q, m, v, a, vec3(0.0, 8.7, SHELL - 0.75), X, HALF - 0.4) * smoothstep(8.3, 8.6, q.y); return o * in_ * 2.5;
}
/** The rings' lamps, as seen from somewhere in the hall: they shine down. */
vec3 ringLight(vec3 p, vec3 n, vec3 v, float a, out vec3 spec) {
  vec3 c = vec3(0.0); spec = vec3(0.0); vec2 e = p.xz / max(length(p.xz), 1e-3); float at = atan(p.z, p.x) / 6.2831853 + 0.5;
  for (int i = 0; i < 3; i++) {
    float R = RING_R[i], y = u_hang[i].x + dot(u_hang[i].yz, e) * R; vec4 l = texture(u_rig, vec2(at, (float(i) + 0.5) / 4.0)); vec3 col = mix(u_ringC, u_hot, l.y) * l.x;
    // (The near side, and the far one a third as strong.)
    for (float s = 1.0; s > FARSIDE; s -= 2.0) { vec3 q = vec3(e.x * R * s, y, e.y * R * s) - p; float d2 = dot(q, q) + 2.5, d = sqrt(d2); q /= d; float down = max(q.y, 0.0), k = R * 4.0 * down * (s > 0.0 ? 1.0 : 0.7) / d2; c += col * k * max(dot(n, q), 0.0); vec3 h = normalize(q - v); spec += col * k * ggx(max(dot(n, h), 0.0), a) * 0.25; }
  }
  return c;
}
`;
/** Where in the mirrored hall a way lies (the upper half of the world on a square). */
export const ENV = `
uniform sampler2D u_env;
vec2 onto(vec3 d) { d.y = max(d.y, 0.0); d /= abs(d.x) + d.y + abs(d.z); return vec2(d.x + d.z, d.x - d.z) * 0.5 + 0.5; }
vec3 smooth_(vec2 uv, float lod) { float l = floor(lod); vec3 c[2]; for (int i = 0; i < 2; i++) { float m = min(l + float(i), 7.0); vec2 z = vec2(textureSize(u_env, int(m))), x = uv * z - 0.5, q = floor(x), t = x - q; t = t * t * t * (t * (t * 6.0 - 15.0) + 10.0) * 0.6 + t * 0.4; c[i] = textureLod(u_env, (q + 0.5 + t) / z, m).rgb; } return mix(c[0], c[1], lod - l); }
/** The hall in a surface at p that mirrors along d. lod: how blurred. (It was drawn from one place: from here it is a little to the side.) */
vec3 env(vec3 p, vec3 d, float lod) {
  d.y = max(d.y, 0.002); const vec3 S = vec3(1.0 / 24.5, 1.0 / 14.0, 1.0 / 24.5); vec3 a = p * S, b = d * S; float A = dot(b, b), B = dot(a, b), t = (-B + sqrt(max(B * B - A * (dot(a, a) - 1.0), 0.0))) / A; return smooth_(onto(normalize(p + d * t - vec3(0.0, 1.6, 0.0))), lod);
}
`;

export const HALL_V = `#version 300 es
invariant gl_Position;
precision highp float; precision highp int;
layout(location = 0) in vec3 a_p; layout(location = 1) in vec3 a_n; layout(location = 2) in vec3 a_t; layout(location = 3) in vec2 a_uv; layout(location = 4) in vec4 a_m;
uniform mat4 u_vp; uniform float u_mirror, u_turn, u_count, u_round; uniform vec4 u_hang[3];
out vec3 v_p, v_n, v_t; out vec2 v_uv; out float v_ao, v_glow; flat out int v_mat, v_id;
vec3 hung(vec3 p, int i) { return p + vec3(0.0, u_hang[i].x + dot(u_hang[i].yz, p.xz), 0.0); }
void main() {
  float id = float(gl_InstanceID); vec3 p; int ring = int(a_m.z + 0.5); vec3 er, et;
  if (u_round < 0.5) { float a = (id + u_turn) * 6.2831853 / u_count; er = vec3(sin(a), 0.0, cos(a)); et = vec3(er.z, 0.0, -er.x); p = et * a_p.x + er * a_p.z; p.y = a_p.y; }
  else if (u_round < 1.5) { const vec3 R = vec3(${RINGS.map((r) => f(r[0])).join(', ')}); float a = (id + a_p.x) * 6.2831853 / 16.0 + 3.14159265; er = vec3(cos(a), 0.0, sin(a)); et = vec3(-er.z, 0.0, er.x); p = er * (R[ring] + a_p.z); p.y = a_p.y; p = hung(p, ring); }
  else if (u_round < 2.5) { const vec3 R = vec3(${RINGS.map((r) => f(r[0])).join(', ')}); float a = (id * (16.0 / u_count) + 0.5) * 6.2831853 / 16.0 + 3.14159265; er = vec3(cos(a), 0.0, sin(a)); et = vec3(-er.z, 0.0, er.x); vec3 lo = hung(er * R[ring] + vec3(0.0, ${f(RING_H + 0.3)}, 0.0), ring); p = mix(lo, er * R[ring] + vec3(0.0, ${f(FAST)}, 0.0), a_p.y) + et * a_p.x + er * a_p.z; }
  else { float a = a_p.x * 6.2831853; er = vec3(cos(a), 0.0, sin(a)); et = vec3(-er.z, 0.0, er.x); p = er * a_p.z; p.y = a_p.y; }
  v_p = p; v_n = et * a_n.x + vec3(0.0, a_n.y, 0.0) + er * a_n.z; v_t = et * a_t.x + vec3(0.0, a_t.y, 0.0) + er * a_t.z; v_uv = a_uv + (u_round < 0.5 ? vec2(id * 1.37, id * 0.71) : vec2(id * 0.4, a_m.z)); v_mat = int(a_m.x + 0.5); v_ao = a_m.y; v_glow = a_m.w; v_id = int(id);
  p.y *= u_mirror; gl_Position = u_vp * vec4(p, 1.0);
}`;

export const HALL_F = `#version 300 es
precision highp float; precision highp int;
in vec3 v_p, v_n, v_t; in vec2 v_uv; in float v_ao, v_glow; flat in int v_mat, v_id; out vec4 o_col;
uniform vec3 u_eye; uniform float u_mirror, u_px; uniform sampler2D u_plate, u_plateA, u_steel;
${LIGHT}
${ENV}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/** One sheet of steel w wide and h high, p from its middle: how its surface leans (xy) at the bevel along its edges and at its rivets, how deep in a seam (z). px: a pixel. */
vec3 sheet(vec2 p, vec2 s, float px) {
  vec2 d = 0.5 * s - abs(p), sg = sign(p); float w = max(0.030, px * 1.2), e = min(d.x, d.y); vec3 o = vec3(0.0);
  float b = smoothstep(w, 0.0, abs(e - 0.5 * w)) * min(1.0, 0.030 / w * 1.4); o.xy += (d.x < d.y ? vec2(sg.x, 0.0) : vec2(0.0, sg.y)) * b * 0.9; o.z = smoothstep(w * 0.45, 0.0, e) * min(1.0, 0.05 / w);
  // Rivets, a row along each edge.
  float r = 0.032, k = smoothstep(r * 1.1, r * 0.35, px); if (k > 0.0) { vec2 n = floor(s / 0.205), c = s / n, g = p / c + 0.5 * n, f = (fract(g) - 0.5) * c, q = d.x < d.y ? vec2((d.x - 0.085) * -sg.x, f.y) : vec2(f.x, (d.y - 0.085) * -sg.y); if (e < 0.14) { float l = length(q) / r; if (l < 1.25) o.xy += q / r * k * 0.9 * smoothstep(1.25, 0.95, l) * smoothstep(0.1, 0.5, l); } }
  return o;
}
void main() {
  if (u_mirror < 0.0 && v_p.y < 0.0) discard;
  vec3 V = v_p - u_eye; float dist = length(V); V /= dist; vec3 N = normalize(v_n), T = normalize(v_t); if (dot(N, V) > 0.0) N = -N; vec3 Bt = cross(N, T); float at = atan(v_p.z, v_p.x) / 6.2831853 + 0.5;
  if (v_mat == ${LAMP}) {
    // The lamp in its slot: a strip in lengths, brightest along its middle.
    vec4 l = texelFetch(u_rig, ivec2(int(mod(floor(at * 16.0), 16.0)), v_id < 0 ? 0 : 0), 0); int ring = length(v_p.xz) < 6.2 ? 0 : length(v_p.xz) < 9.3 ? 1 : 2; l = texelFetch(u_rig, ivec2(int(mod(floor(at * 16.0), 16.0)), ring), 0); float s = fract(at * 16.0), cut = smoothstep(0.0, 0.012, s) * smoothstep(0.0, 0.012, 1.0 - s), e = (length(v_p.xz) - RING_R[ring]) / ${f(SLOT)};
    o_col = put(mix(u_ringC, u_hot, l.y) * l.x * 1.5 * cut * (1.1 - 0.7 * e * e)); return;
  }
  bool shell = v_mat == ${SHELL}; vec2 uv = shell ? v_uv / 3.3 : v_uv / 2.1; vec2 dx = dFdx(uv), dy = dFdy(uv); vec3 t = shell ? textureGrad(u_plate, uv, dx, dy).rgb : textureGrad(u_steel, uv, dx, dy).rgb; vec2 g = (t.rg - 0.5) * (shell ? 0.8 : 0.9); float worn = textureGrad(u_plateA, uv * 1.7, dx * 1.7, dy * 1.7).r, alb = shell ? 0.022 + 0.045 * worn : 0.030 + 0.03 * worn, ro = 0.36 + 0.14 * t.b + 0.10 * (1.0 - worn); vec2 shade = vec2(1.0);
  float k; vec2 e; vec3 q = inBay(v_p, k, e);
  float rise = q.y < ${f(EAVE)} ? q.y : ${f(EAVE)} + 17.0 * atan((q.y - ${f(EAVE)}) * ${f((RIB + DEPTH) / (TOP[1] - EAVE + 1.4))}, q.z);
  if (v_mat == ${RIBS}) {
    // A rib's face: plates end to end, riveted down both sides.
    float row = (rise - ${f(ROW0)}) / 2.95, ac = q.z * ${f(Math.tan(Math.PI / BAYS))} - abs(q.x); vec3 s = sheet(vec2(ac * -sign(q.x), (fract(row) - 0.5) * 2.95), vec2(2.0 * v_glow, 2.95), u_px * dist); g += (e.y * Bt.x - e.x * Bt.z > 0.0 ? vec2(s.y, s.x) : vec2(s.y, -s.x)) * vec2(sign(T.y), 1.0); alb *= 1.0 - 0.85 * s.z;
  }
  if (shell) {
    // The wall is sheets of steel, four to a bay in every row, and no two lie quite alike: each takes the light its own way.
    float w4 = 2.0 * q.z * ${f(Math.tan(Math.PI / BAYS))} / 4.0; vec2 c = vec2(q.x / w4 + 2.0, (rise - ${f(ROW0)}) / ${f(ROW)}), id = floor(c), p = (c - id - 0.5) * vec2(w4, ${f(ROW)});
    vec3 s = sheet(p, vec2(w4, ${f(ROW)}), u_px * dist); id += vec2(k * 7.0, 3.0); vec2 lean = vec2(hash(id), hash(id + 41.0)) - 0.5; g += s.xy * vec2(sign(dot(T, vec3(e.y, 0.0, -e.x))), sign(Bt.y)) + lean * 0.11 + p * (hash(id + 7.0) - 0.3) * 0.10; ro += 0.14 * (hash(id + 11.0) - 0.5); alb *= (0.7 + 0.6 * hash(id + 23.0)) * (1.0 - 0.85 * s.z);
    // What a stiffener keeps from the lamps under and over it.
    for (int i = 0; i < 3; i++) { float y = ${f(ROWS[0])} + float(i) * ${f(ROW)}, hi = 0.09 * (y - 1.22) / 0.46, lo = 0.09 * (7.55 - y) / 0.53; if (q.y > y) shade.x *= smoothstep(0.55 * hi, 1.25 * hi, q.y - y); else shade.y *= smoothstep(0.55 * lo, 1.25 * lo, y - q.y); }
  }
  if (shell && int(mod(k + 64.0, 4.0)) == 1 && q.y > 1.0 && q.y < 2.2) {
    // A door, now and then: it tells how big all this is.
    vec2 d = abs(vec2(q.x, q.y - 1.39)) - vec2(0.17, 0.29); float o = max(d.x, d.y); if (o < 0.0) { g = vec2(0.0); alb *= 0.22; } else if (o < 0.035) { g *= 0.3; alb *= 1.5; }
  }
  vec3 n = normalize(N + T * g.x + Bt * g.y); if (dot(n, V) > -0.02) n = normalize(n - (dot(n, V) + 0.02) * V);
  float a = ro * ro; vec4 A = wallA(k), B = wallB(k); vec3 qn = vec3(n.x * e.y - n.z * e.x, n.y, dot(n.xz, e)), qv = vec3(V.x * e.y - V.z * e.x, V.y, dot(V.xz, e)); vec2 w = bayLight(q, qn, qv, a, A, B, shade); vec3 lc = lampC(B.w), sp, c;
  float fres = 0.50 + 0.50 * pow(1.0 - clamp(-dot(n, V), 0.0, 1.0), 5.0); vec3 rl = ringLight(v_p, n, V, a, sp);
  c = lc * (w.x * alb + w.y * fres * 0.8) * v_ao + (rl * alb + sp * fres) * v_ao;
  // What is all round it: the hall itself, blurred away.
  vec3 R = reflect(V, n); c += (smooth_(onto(vec3(n.x, abs(n.y) * 0.6 + 0.2, n.z)), 6.0) * alb * 0.8 + smooth_(onto(vec3(R.x, abs(R.y), R.z)), 1.2 + 5.0 * ro) * fres * (shell ? 0.30 : 0.13)) * v_ao * v_ao;
  if (v_mat == ${RING} && v_glow > 0.0) { int ring = length(v_p.xz) < 6.2 ? 0 : length(v_p.xz) < 9.3 ? 1 : 2; vec4 l = texture(u_rig, vec2(at, (float(ring) + 0.5) / 4.0)); c += mix(u_ringC, u_hot, l.y) * l.x * v_glow * v_glow * (0.10 + 0.5 * alb); }
  o_col = put(c * exp(-0.006 * dist));
}`;

/** The hall as the metal sees it, from the middle of the lake. */
export const ENV_F = `#version 300 es
precision highp float; precision highp int; in vec2 v_n; out vec4 o_col;
${LIGHT}
void main() {
  vec2 s = vec2(v_n.x + v_n.y, v_n.x - v_n.y) * 0.5; vec3 d = normalize(vec3(s.x, max(1.0 - abs(s.x) - abs(s.y), 0.0) + 1e-3, s.y)), o = vec3(0.0, 1.6, 0.0), c = vec3(0.0);
  // The walls: straight up, then the dome.
  float h = length(d.xz), t = SHELL / max(h, 1e-3), y = o.y + d.y * t; vec3 p = o + d * t; vec3 n = normalize(vec3(-d.x, 0.0, -d.z) + 1e-5);
  if (y > ${f(EAVE)}) { vec2 a = vec2(h / SHELL, d.y / ${f(TOP[1] - EAVE + 1.4)}), b = vec2(0.0, (o.y - ${f(EAVE)}) / ${f(TOP[1] - EAVE + 1.4)}); float A = dot(a, a), B = dot(a, b), C = dot(b, b) - 1.0; t = (-B + sqrt(max(B * B - A * C, 0.0))) / A; p = o + d * t; n = -normalize(vec3(p.x / (SHELL * SHELL), (p.y - ${f(EAVE)}) / ${f((TOP[1] - EAVE + 1.4) ** 2)}, p.z / (SHELL * SHELL))); }
  float k; vec2 e; vec3 q = inBay(p, k, e); vec3 qn = vec3(n.x * e.y - n.z * e.x, n.y, dot(n.xz, e)); vec4 A = wallA(k), B = wallB(k); vec3 bq = vec3(q.x, q.y, max(q.z, 23.4)); if (q.y > 8.3) bq.z = mix(SHELL, q.z, 0.4);
  float half_ = q.z * ${f(Math.tan(Math.PI / BAYS))}, rib = smoothstep(half_ - 0.62, half_ - 0.52, abs(q.x)); vec2 w = bayLight(bq, qn, vec3(0.0, 0.0, 1.0), 0.3, A, B, vec2(1.0));
  c = lampC(B.w) * w.x * 0.30 * (1.0 - 0.92 * rib) * step(1.0, q.y + 0.1);
  // The machine.
  for (int i = 2; i >= 0; i--) { float ty = (u_hang[i].x - o.y) / max(d.y, 1e-3); vec2 z = o.xz + d.xz * ty; float r = length(z), x = abs(r - RING_R[i]), W = ${f(RING_W)}; if (x < W + 0.4) { vec4 l = texture(u_rig, vec2(atan(z.y, z.x) / 6.2831853 + 0.5, (float(i) + 0.5) / 4.0)); vec3 lc = mix(u_ringC, u_hot, l.y) * l.x; c = mix(c, lc * (6.0 * smoothstep(${f(SLOT + 0.06)}, ${f(SLOT - 0.06)}, x) + 0.05), smoothstep(W + 0.1, W, x)); } }
  { float ty = 6.3 / max(d.y, 1e-3), r = length(d.xz) * ty; c *= smoothstep(0.4, 1.3, r); }
  o_col = vec4(c, 1.0);
}`;
/** One step more blurred, half the size. */
export const BLUR_F = `#version 300 es
precision highp float; uniform sampler2D u_t; in vec2 v_n; out vec4 o_col;
void main() {
  // (Only the level it is made from is open to it.)
  vec2 uv = v_n * 0.5 + 0.5, x = 1.0 / vec2(textureSize(u_t, 0)); vec3 c = textureLod(u_t, uv, 0.0).rgb * 4.0;
  for (int i = 0; i < 4; i++) { float s = (i & 1) == 0 ? -1.0 : 1.0; c += textureLod(u_t, uv + vec2(i < 2 ? -1.5 : 1.5, 1.5 * s) * x, 0.0).rgb * 2.0 + textureLod(u_t, uv + (i < 2 ? vec2(3.0 * s, 0.0) : vec2(0.0, 3.0 * s)) * x, 0.0).rgb; }
  o_col = vec4(c / 16.0, 1.0);
}`;
