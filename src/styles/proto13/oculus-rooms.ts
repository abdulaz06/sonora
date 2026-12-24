/**
 * Oculus (1.3): the six rooms, as plain geometry. Metres, y up, still water at y = 0.
 *
 * Every room is closed: a floor, walls and a roof with thickness, so the only light inside is what comes through its
 * openings. Built from boxes, stairs, turned profiles (drums, domes) and walls with arches cut through them. Used by
 * the style, by the light bake (scripts/oculus/bake.mjs) and by the blockout stills: the bake stores its light maps by
 * patch number, so the order patches are made in is part of the format (a changed room needs a new bake).
 *
 *   patches   the surfaces: strips of quads between two lines (a flat wall is a strip of one)
 *   at(open)  where the moving slabs stand for an aperture (0 almost shut … 1 wide open), and the openings then
 *             (v: up to five slabs' own places round that, -1 to 1 each: the music moves them, 0 = together)
 *   run       how far along the room a point of the openings is, 0 to 1: the way a pulse of light travels
 *   path      the sun's directions (towards it) from one end of its sweep to the other; the bounce light is baked at each
 *   cut       the second light: a tall slit on a wall and the way its light goes (the snare)
 *   shots     the cameras: from a → b and back, standing on the floor (or wading), level, verticals upright
 */
export type V3 = [number, number, number];
export const MAT = { concrete: 0, stone: 1, dark: 2, steps: 3, cut: 4, steel: 5 } as const;

export interface Patch {
  /** The strip's two edges, column by column. */
  a: V3[]; b: V3[];
  mat: number;
  /** 0 = fixed; n = moves with at(open).moves[n]. */
  group: number;
  /** Which edges are free corners (they catch light): 1 u=0, 2 u=1, 4 v=0, 8 v=1. */
  edges: number;
  /** A curved strip: smooth normals, textured along its length. */
  curved: boolean;
  /** Smooth normals, a column each (curved strips). */
  n?: V3[];
  /** Flat patches of a solid block: its outward normal. */
  out?: V3;
}
export interface Portal { c: V3; u: V3; v: V3; /** A hall's: how far along it a place in its plane is, -1 to 1 (a x + b y + c). */ along?: V3; disc?: boolean; /** A round lid sliding over a round opening. */ cover?: V3 }
export interface Aperture { moves: V3[]; portals: Portal[]; /** Open share (scales what bounces). */ frac: number }
export interface Cut { c: V3; u: V3; v: V3; /** The way its light travels. */ d: V3 }
export interface ShotDef {
  name: string; label: string;
  /** The eye goes a → b and back in `period` seconds; it looks (level) toward la → lb. */
  a: V3; b: V3; la: V3; lb: V3; period: number; fov: number; shift: number;
  /** For tall frames. */
  tall?: Partial<Pick<ShotDef, 'a' | 'b' | 'la' | 'lb' | 'fov' | 'shift'>>;
}
export interface Room {
  id: string; label: string; patches: Patch[];
  /** The solid blocks (x0 y0 z0 x1 y1 z1, mover), so the bake knows which bits of a surface are buried in another. */
  blocks: number[][];
  pool: { r: number } | { box: [number, number, number, number] };
  /** How much light the pool's floor gives back. */
  bottom: number;
  path: V3[]; /** Sun irradiance. */ E: number; /** Radiance of the sky in the openings. */ sky: number;
  haze: number; ev: number; caustics: number; /** How hard the film's toe pulls the shadows down (0.045 if not given). */ toe?: number; /** How much of the bounced light is kept (1): less, and the room falls darker between its lights. */ fill?: number;
  at(open: number, v?: readonly number[]): Aperture;
  /** The way light travels through the room: along an axis (x y z, offset) or out from a point (centre, 1 / reach), and how long it takes (s). None: the drum's niches light up one after another instead. */
  run?: { axis?: [number, number, number, number]; /** Measured where the light lands, not at the openings. */ place?: boolean; out?: [number, number, number, number]; time: number; /** How dark it is between the pulses in a groove (0.42), how long one trails behind itself (0.17 of the way), and how strong it is (1.35). */ dark?: number; tail?: number; k?: number; /** How far before the first opening it starts (0.15 of the way). 0 where that opening is the picture's largest: until the pulse got there, the last one fading made a kick a dip. */ lead?: number };
  /** A straight hall: its waves run as straight fronts (half the hall's width). */
  front?: number;
  /** Water runs down its steps after a drop: the height it comes from. */
  flows?: number;
  /** A hall (oculus-hall-glsl.ts): the inner plane of its openings (a height, or how far back), whether slabs lie over them outside, the walls its sixteen lit places are in, and how much those throw across the room. */
  inner?: number; lids?: boolean; side?: { x: number; z0: number; z1: number }; glow?: number;
  cut: Cut;
  shots: ShotDef[];
}

const nz = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
type Hole = [number, number, number, number];
interface Opt { group?: number; edges?: number }

class Geo {
  p: Patch[] = [];
  blocks: number[][] = [];
  quad(a: V3, b: V3, c: V3, d: V3, mat: number = MAT.concrete, o: Opt = {}, out?: V3): void {
    this.p.push({ a: [a, b], b: [d, c], mat, group: o.group ?? 0, edges: o.edges ?? 0, curved: false, ...(out ? { out } : {}) });
  }
  /** An axis-aligned block; its corners catch light. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: number = MAT.concrete, o: Opt = {}): void {
    const p = (i: number): V3 => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    const e = { edges: 15, ...o };
    this.blocks.push([x0, y0, z0, x1, y1, z1, o.group ?? 0]);
    for (const [a, b, c, d, n] of [[0, 4, 6, 2, 0], [1, 3, 7, 5, 1], [0, 1, 5, 4, 2], [2, 6, 7, 3, 3], [0, 2, 3, 1, 4], [4, 5, 7, 6, 5]]) {
      const out: V3 = [0, 0, 0]; out[n >> 1] = n & 1 ? 1 : -1;
      this.quad(p(a), p(b), p(c), p(d), mat, e, out);
    }
  }
  /** A slab across a rectangle with rectangular holes: axis is its thin direction (from t0 to t1). */
  slab(axis: 'x' | 'y' | 'z', t0: number, t1: number, u0: number, v0: number, u1: number, v1: number, holes: Hole[] = [], mat: number = MAT.concrete): void {
    // Cut into a grid by every hole's edges; keep the cells outside the holes.
    const us = [...new Set([u0, u1, ...holes.flatMap((h) => [h[0], h[2]])])].filter((x) => x >= u0 && x <= u1).sort((a, b) => a - b);
    const vs = [...new Set([v0, v1, ...holes.flatMap((h) => [h[1], h[3]])])].filter((x) => x >= v0 && x <= v1).sort((a, b) => a - b);
    const e = { edges: 0 };
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      if (holes.some((h) => cu > h[0] && cu < h[2] && cv > h[1] && cv < h[3])) continue;
      if (axis === 'x') this.box(t0, us[i], vs[j], t1, us[i + 1], vs[j + 1], mat, e);       // u = y, v = z
      else if (axis === 'y') this.box(us[i], t0, vs[j], us[i + 1], t1, vs[j + 1], mat, e);  // u = x, v = z
      else this.box(us[i], vs[j], t0, us[i + 1], vs[j + 1], t1, mat, e);                    // u = x, v = y
    }
  }
  /** Turn a profile [(r, y) …] round the y axis between two angles: one strip a segment. */
  turn(profile: [number, number][], a0 = 0, a1 = Math.PI * 2, n = 96, mat: number = MAT.concrete, o: Opt = {}): void {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
      const a: V3[] = [], b: V3[] = [], nn: V3[] = [];
      for (let i = 0; i <= n; i++) {
        const t = a0 + ((a1 - a0) * i) / n, c = Math.cos(t), s = Math.sin(t);
        a.push([r0 * c, y0, r0 * s]); b.push([r1 * c, y1, r1 * s]);
        nn.push(nz(cross3([-s, 0, c], [(r1 - r0) * c, y1 - y0, (r1 - r0) * s])));
      }
      this.p.push({ a, b, mat, group: o.group ?? 0, edges: o.edges ?? 12, curved: true, n: nn });
    }
  }
  /** A wall across x (thickness z0..z1) with a round arch cut through it: centre cx, springing at ys, radius r. */
  archWall(z0: number, z1: number, x0: number, x1: number, y0: number, y1: number, cx: number, ys: number, r: number, mat: number = MAT.concrete, n = 72): void {
    this.box(x0, y0, z0, cx - r, y1, z1, mat, { edges: 0 }); this.box(cx + r, y0, z0, x1, y1, z1, mat, { edges: 0 });
    const arc: V3[] = [], top: V3[] = [], nn: V3[] = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI - (Math.PI * i) / n, c = Math.cos(a), s = Math.sin(a); arc.push([cx + r * c, ys + r * s, 0]); top.push([cx + r * c, y1, 0]); nn.push([-c, -s, 0]); }
    const at = (l: V3[], z: number): V3[] => l.map((q) => [q[0], q[1], z]);
    for (const z of [z0, z1]) this.p.push({ a: at(arc, z), b: at(top, z), mat, group: 0, edges: 4, curved: false, out: [0, 0, z === z0 ? -1 : 1] });
    this.p.push({ a: at(arc, z0), b: at(arc, z1), mat, group: 0, edges: 12, curved: true, n: nn });
  }
  /** A round bar between two points. */
  tube(p: V3, q: V3, rad: number, mat: number = MAT.steel, n = 10): void {
    const d = nz([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), u = nz(cross3(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), w = cross3(d, u), a: V3[] = [], b: V3[] = [], nn: V3[] = [];
    for (let i = 0; i <= n; i++) { const t = (Math.PI * 2 * i) / n, o = [0, 1, 2].map((k) => u[k] * Math.cos(t) + w[k] * Math.sin(t)) as V3; nn.push(o); a.push([0, 1, 2].map((k) => p[k] + o[k] * rad) as V3); b.push([0, 1, 2].map((k) => q[k] + o[k] * rad) as V3); }
    this.p.push({ a, b, mat, group: 0, edges: 0, curved: true, n: nn });
  }
  /** Steps rising along -z from z0: n steps of height h and depth d, solid underneath, x0..x1. */
  stair(x0: number, x1: number, y0: number, z0: number, n: number, h: number, d: number, mat: number = MAT.steps): void {
    for (let i = 0; i < n; i++) this.box(x0, y0 + (i ? i * h - 0.05 : -0.3), z0 - (i + 1) * d, x1, y0 + (i + 1) * h, z0 - i * d, mat);
  }
  /** The second light's slit: a panel on a wall that glows when it fires. */
  slit(c: Cut): void {
    const P = (s: number, t: number): V3 => [0, 1, 2].map((k) => c.c[k] + c.u[k] * s + c.v[k] * t) as V3;
    this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), MAT.cut);
  }
}
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The niches of the drum with a passage at their back: the way in, and the way out opposite. */
export const DRUM_DOORS = { in: 4, out: 12 } as const;
/** Oculus: a great drum under a stepped dome with one round opening; the sun's disc on the far wall and the water. */
function oculus(): Room {
  const g = new Geo();
  const R = 24, H = 12, TOP = 23.5, OR = 4.6, N = 16, LR = 5.1;
  // The wall: sixteen deep, tall niches between piers.
  const seg = (Math.PI * 2) / N, nicheHalf = seg * 0.3, back = R + 3.6, nh = 9.4;
  const cutN = 13, ca = cutN * seg, on = back - 0.04;
  const cut: Cut = { c: [on * Math.cos(ca), 4.9, on * Math.sin(ca)], u: [-Math.sin(ca) * 0.75, 0, Math.cos(ca) * 0.75], v: [0, 4.1, 0], d: nz([-16.5, -5.2, 31]) };
  for (let i = 0; i < N; i++) {
    const a = i * seg;   // a niche centred on a
    g.turn([[R, 0], [R, H]], a + nicheHalf, a + seg - nicheHalf, 6, MAT.concrete, { edges: 3 });
    const ns = 6;
    g.turn([[R, nh], [R, H]], a - nicheHalf, a + nicheHalf, ns, MAT.concrete, { edges: 4 });
    if (i === DRUM_DOORS.in || i === DRUM_DOORS.out) {
      const da = Math.asin(0.8 / back); for (const s of [-1, 1]) g.turn([[back, 0.4], [back, nh], [R, nh]], a + Math.min(s * da, s * nicheHalf), a + Math.max(s * da, s * nicheHalf), 3, MAT.concrete, { edges: 0 });
      g.turn([[back, 0.42 + 2.55], [back, nh], [R, nh]], a - da, a + da, 2, MAT.concrete, { edges: 0 });
    } else g.turn([[back, 0.4], [back, nh], [R, nh]], a - nicheHalf, a + nicheHalf, ns, MAT.concrete, { edges: 0 });
    g.turn([[R, 0.4], [back, 0.4]], a - nicheHalf, a + nicheHalf, ns, MAT.concrete, { edges: 0 });
    for (const s of [-1, 1]) {
      const c = Math.cos(a + s * nicheHalf), n = Math.sin(a + s * nicheHalf);
      g.quad([R * c, 0, R * n], [back * c, 0, back * n], [back * c, nh, back * n], [R * c, nh, R * n], MAT.concrete, { edges: 1 });
    }
    // A door at the back of some niches: a person's height in a wall five storeys tall.
    if ([10, 14].includes(i)) {
      const o = back - 0.03, dw = 0.62, dh = 2.35, c = Math.cos(a), n = Math.sin(a);
      const P = (t: number, y: number): V3 => [o * c - t * n, y, o * n + t * c];
      g.quad(P(-dw, 0.4), P(dw, 0.4), P(dw, 0.4 + dh), P(-dw, 0.4 + dh), MAT.dark);
    }
  }
  // Two of those doors are real: a passage in, and one out opposite, dark at the far end. Down the steps before each, a pair of handrails into the water.
  const pw = 0.8, ph = 0.42 + 2.55, far = R + 7.6, da = Math.asin(pw / back);
  for (const i of [DRUM_DOORS.in, DRUM_DOORS.out]) {
    const a = i * seg, c = Math.cos(a), n = Math.sin(a), P = (t: number, y: number, r: number): V3 => [r * c - t * n, y, r * n + t * c], b0 = back * Math.cos(da);
    for (const t of [-pw, pw]) g.quad(P(t, 0.4, b0), P(t, 0.4, far), P(t, ph, far), P(t, ph, b0), MAT.concrete, { edges: 1 });
    g.quad(P(-pw, ph, b0), P(-pw, ph, far), P(pw, ph, far), P(pw, ph, b0), MAT.concrete, { edges: 1 });
    g.quad(P(-pw, 0.42, b0 - 0.2), P(-pw, 0.42, far), P(pw, 0.42, far), P(pw, 0.42, b0 - 0.2), MAT.steps);
    g.quad(P(-pw, 0.4, far), P(pw, 0.4, far), P(pw, ph, far), P(-pw, ph, far), MAT.dark);
    for (const t of [-1.25, 1.25]) { g.tube(P(t, 0.4, 21.55), P(t, 1.34, 21.55), 0.024); g.tube(P(t, 1.33, 21.62), P(t, 0.86, 19.02), 0.024); g.tube(P(t, 0.88, 19.08), P(t, -1.5, 19.08), 0.024); }
  }
  g.slit(cut);
  // The dome steps in, ring by ring, to the opening.
  const prof: [number, number][] = [[R, H], [R - 0.9, H], [R - 0.9, H + 0.7]];
  const K = 7;
  for (let k = 1; k <= K; k++) {
    const f = k / K, r = R - 0.9 - (R - 0.9 - OR - 0.9) * f, y = H + 0.7 + (TOP - H - 0.7) * Math.sin(f * Math.PI * 0.5);
    prof.push([r, prof[prof.length - 1][1]], [r, y]);
  }
  prof.push([OR, TOP], [OR, TOP + 1.8]);
  g.turn(prof, 0, Math.PI * 2, 128);
  g.turn([[OR, TOP + 1.8], [R + 8, TOP + 1.8], [R + 8, -1]], 0, Math.PI * 2, 48, MAT.concrete, { edges: 0 });
  // The floor: a dry walk round the wall, three broad steps down into the pool.
  g.turn([[R + 4, 0.42], [21.2, 0.42], [21.2, 0.28], [20.4, 0.28], [20.4, 0.14], [19.6, 0.14], [19.6, -0.4]], 0, Math.PI * 2, 128, MAT.steps);
  // The lid: a round slab that slides across the opening, like an eclipse.
  g.turn([[0, TOP + 1.86], [LR, TOP + 1.86], [LR, TOP + 2.4], [0, TOP + 2.4]], 0, Math.PI * 2, 64, MAT.concrete, { group: 1, edges: 0 });
  return {
    id: 'oculus', label: 'Oculus', patches: g.p, blocks: g.blocks, pool: { r: 19.6 }, bottom: 0.16,
    path: [nz([0.68, 0.80, 0.56]), nz([0.60, 0.86, 0.60]), nz([0.50, 0.93, 0.50]), nz([0.34, 1, 0.36])], E: 40, sky: 2.6, haze: 0.006, ev: 0.6, caustics: 0.5,
    // (A swell of light falls down the shaft, from the eye to the water; then its niches answer.)
    run: { axis: [0, -1 / TOP, 0, 1], place: true, time: 0.45, dark: 0.46, tail: 0.42, k: 1.25 },
    at(o) { const x = -(0.4 + 9.5 * o); return { moves: [[0, 0, 0], [x, 0, 0]], portals: [{ c: [0, TOP + 1.8, 0], u: [OR, 0, 0], v: [0, 0, OR], disc: true, cover: [x, LR, 0] }], frac: o }; },
    cut,
    shots: [
      { name: 'edge', label: 'Water’s edge', a: [3.5, 2.1, 22.4], b: [-2.5, 2.1, 22.4], la: [-1.2, 0, -10], lb: [-2.4, 0, -10], period: 70, fov: 76, shift: 0.6,
        tall: { a: [3, 2.1, 22.4], b: [0, 2.1, 22.4], la: [-2.2, 0, -10], lb: [-3, 0, -10], fov: 80, shift: 0.5 } },
      { name: 'wade', label: 'In the pool', a: [6, 1.5, 15], b: [2.5, 1.5, 7], la: [-8, 0, -22], lb: [-10, 0, -20], period: 60, fov: 70, shift: 0.62,
        tall: { a: [6, 1.5, 17], b: [3.5, 1.5, 11], la: [-7, 0, -22], lb: [-8, 0, -20], fov: 90, shift: 0.62 } },
      { name: 'round', label: 'Round the walk', a: [-21.6, 2.15, 6], b: [-17.6, 2.15, 13.6], la: [8, 0, -12], lb: [6, 0, -14], period: 64, fov: 66, shift: 0.5, tall: { fov: 74, shift: 0.55 } },
      { name: 'under', label: 'Under the light', a: [4, 1.6, 17], b: [-3, 1.6, 16.5], la: [0, 0, -14], lb: [-1, 0, -14], period: 52, fov: 90, shift: 0.79, tall: { fov: 99, shift: 0.58 } },
    ],
  };
}

/** A passage out of a hall, dark at its far end: from (x, z) along `d` (x or z, one way or the other), its floor at y; the hall's wall has a hole for it. */
export const PASS = { half: 0.8, tall: 2.56, long: 6.4 } as const;
function passage(g: Geo, x: number, y: number, z: number, d: '+x' | '-x' | '+z' | '-z', h: number = PASS.tall): void {
  const { half: w, long: l } = PASS, s = d[0] === '+' ? 1 : -1, P = (a: number, b: number, c: number): V3 => (d[1] === 'x' ? [x + s * a, y + b, z + c] : [x + c, y + b, z + s * a]);
  for (const c of [-w, w]) g.quad(P(0, -0.01, c), P(l, -0.01, c), P(l, h, c), P(0, h, c), MAT.concrete, { edges: 1 });
  g.quad(P(0, h, -w), P(l, h, -w), P(l, h, w), P(0, h, w), MAT.concrete, { edges: 1 });
  g.quad(P(-0.02, 0.003, -w), P(l, 0.003, -w), P(l, 0.003, w), P(-0.02, 0.003, w), MAT.steps);
  g.quad(P(l, -0.01, -w), P(l, -0.01, w), P(l, h, w), P(l, h, -w), MAT.dark);
}
/** A door that stays shut: a leaf of steel, a person's height, set deep in a hole of the wall (at x or z = `at`, going in along `s`). */
const DOOR = { half: 0.62, tall: 2.35, deep: 0.42 } as const;
const doorway = (c: number, y: number): Hole => [y, c - DOOR.half, y + DOOR.tall, c + DOOR.half];
function door(g: Geo, axis: 'x' | 'z', at: number, y: number, c: number, s: number): void {
  const { half: w, tall: h, deep: d } = DOOR, P = (a: number, t: number, b: number): V3 => (axis === 'x' ? [at + s * a, y + b, c + t] : [c + t, y + b, at + s * a]);
  for (const t of [-w, w]) g.quad(P(0, t, 0), P(d, t, 0), P(d, t, h), P(0, t, h), MAT.concrete, { edges: 1 });
  g.quad(P(0, -w, h), P(d, -w, h), P(d, w, h), P(0, w, h), MAT.concrete, { edges: 1 }); g.quad(P(-0.01, -w, 0.003), P(d, -w, 0.003), P(d, w, 0.003), P(-0.01, w, 0.003), MAT.steps);
  g.quad(P(d, -w, 0), P(d, w, 0), P(d, w, h), P(d, -w, h), MAT.steel); g.tube(P(d - 0.05, w - 0.16, 0.98), P(d - 0.05, w - 0.16, 1.22), 0.014);
}
/** A handrail down a few steps: from its post at the top to the water's edge. */
function rail(g: Geo, a: V3, b: V3, up = 0.92): void { const r = 0.024; g.tube(a, [a[0], a[1] + up, a[2]], r); g.tube([a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]], r); g.tube([b[0], b[1] + up, b[2]], [b[0], b[1] - 1.4, b[2]], r); }

/** Cross's numbers: half as wide as it is between the piers; how deep its bays are; where the cross is, high and far back; the bays along it. (oculus-hall-glsl.ts lights them.) */
export const NAVE = { x: 8.2, back: 11.6, floor: 0.41, tall: 15.2, pier: 1.5, z: -46, z0: -44.8, period: 6.2, n: 8, end: 13, high: 19, arm: 11.6 } as const;
/** Cross: a dark nave whose end wall is four slabs that don't touch; the light between them. Eight tall bays a side. */
function cross(): Room {
  const g = new Geo(), { x: W, back: BK, floor: F, tall, pier, z: Z, z0, period: T, n: N, end: B, high: H, arm: hy } = NAVE, head = F + tall, z1 = z0 + N * T, vg = 0.56, hh = 0.42, X1 = BK + 0.9;
  // Four slabs, each its own mover, a hand's width to an arm's length apart.
  for (const [s, up, group] of [[-1, 1, 1], [1, 1, 2], [-1, 0, 3], [1, 0, 4]] as const) {
    const x0 = s < 0 ? -X1 : vg, x1 = s < 0 ? -vg : X1;
    g.box(x0, up ? hy + hh : -2, Z - 1.5, x1, up ? H + 2 : hy - hh, Z, MAT.concrete, { group, edges: 15 });
  }
  g.slab('y', H, H + 1.6, -BK - 1.5, Z - 1.6, BK + 1.5, B + 1.5);
  g.slab('z', B, B + 1.5, -BK - 1.5, -1, BK + 1.5, H + 1, [[-PASS.half, F, PASS.half, F + PASS.tall]]); passage(g, 0, F, B + 1.5, '+z');
  g.quad([-PASS.half, F + 0.003, B - 0.02], [PASS.half, F + 0.003, B - 0.02], [PASS.half, F + 0.003, B + 1.5], [-PASS.half, F + 0.003, B + 1.5], MAT.steps);
  // The bays: a back wall, blade piers, a deep head over them all. The first on the left has the way out in it.
  const out = z0 + 0.5 * T, shut = [[1, 6], [-1, 4], [1, 2]];
  for (const s of [-1, 1]) {
    const bx = (a: number, b: number, y0: number, za: number, y1: number, zb: number, mat: number = MAT.concrete, o: Opt = {}): void => g.box(Math.min(s * a, s * b), y0, za, Math.max(s * a, s * b), y1, zb, mat, o);
    g.slab('x', Math.min(s * BK, s * (BK + 1.5)), Math.max(s * BK, s * (BK + 1.5)), -1, Z - 1.6, H + 1, B + 1.5, [...(s < 0 ? [[F, out - PASS.half, F + PASS.tall, out + PASS.half] as Hole] : []), ...shut.filter((q) => q[0] === s).map((q) => doorway(z0 + (q[1] + 0.5) * T, F))]);
    bx(W, BK, head, Z, H, B);
    for (let i = 0; i <= N; i++) bx(W, BK, -1, z0 + i * T - pier / 2, head, z0 + i * T + pier / 2);
    bx(W, BK, -1, z1 + pier / 2, head, B, MAT.concrete, { edges: 0 });
    // The walk before them, two broad steps above the water.
    bx(5.9, BK, -1, Z, F, B, MAT.steps); bx(5.4, 5.9, -1, Z, 0.27, B, MAT.steps); bx(4.9, 5.4, -1, Z, 0.13, B, MAT.steps);
  }
  passage(g, -(BK + 1.5), F, out, '-x'); g.quad([-BK + 0.02, F + 0.003, out - PASS.half], [-BK - 1.5, F + 0.003, out - PASS.half], [-BK - 1.5, F + 0.003, out + PASS.half], [-BK + 0.02, F + 0.003, out + PASS.half], MAT.steps);
  for (const [s, i] of shut) door(g, 'x', s * BK, F, z0 + (i + 0.5) * T, s);
  // Deep beams, one over each pair of piers.
  for (let i = 0; i <= N; i++) g.box(-W, H - 1.5, z0 + i * T - pier / 2, W, H, z0 + i * T + pier / 2);
  // Broad steps down to the water where you come in, and their rails.
  g.box(-5, -1, 5.4, 5, F, B, MAT.steps); g.box(-5, -1, 4.9, 5, 0.27, 5.4, MAT.steps); g.box(-5, -1, 4.4, 5, 0.13, 4.9, MAT.steps);
  for (const x of [-1.3, 1.3]) rail(g, [x, F, 5.6], [x, 0, 4.2]);
  // The second light: a slit in the ceiling the length of the nave, one bay of it over each pair.
  const cut: Cut = { c: [0, H - 0.03, z0 + (N * T) / 2], u: [0.42, 0, 0], v: [0, 0, (N * T) / 2], d: nz([0.05, -1, 0.10]) };
  g.slit(cut);
  return {
    id: 'cross', label: 'Cross', patches: g.p, blocks: g.blocks, pool: { box: [-4.9, Z, 4.9, 4.4] }, bottom: 0.1, inner: Z, side: { x: W, z0, z1 }, glow: 0.36,
    path: [nz([-0.10, 0.25, -1]), nz([-0.03, 0.29, -1]), nz([0.05, 0.335, -1]), nz([0.12, 0.39, -1])], E: 46, sky: 9, haze: 0.0016, ev: 0.8, caustics: 0.5,
    // (Each arm has its own width: up, down, left, right.)
    run: { out: [0, hy, Z - 1.5, 1 / 12], time: 0.7 }, front: 4.6,
    at(o, e = []) {
      const x = 0.5 * (1 - o), y = 0.35 * (1 - o), w = [0, 1, 2, 3].map((i) => (e[i] ?? 0) * (i < 2 ? 0.42 : 0.34) * o), g = [vg - x + w[0], vg - x + w[1], hh - y + w[2], hh - y + w[3]].map((k) => Math.max(0.05, k));
      const [up, down, left, right] = g, t = (H - hy) / 2, a = BK / 2, tall: V3 = [0, 2 / H, -1], long: V3 = [1 / BK, 0, 0];
      return { moves: [[0, 0, 0], [vg - up, left - hh, 0], [up - vg, right - hh, 0], [vg - down, hh - left, 0], [down - vg, hh - right, 0]], frac: 0.12 + 0.88 * o * ((up / (vg - x + 1e-3) + down / (vg - x + 1e-3) + left / (hh - y + 1e-3) + right / (hh - y + 1e-3)) / 4),
        portals: [{ c: [0, hy + t, Z - 1.5], u: [up, 0, 0], v: [0, t, 0], along: tall }, { c: [0, hy / 2, Z - 1.5], u: [down, 0, 0], v: [0, hy / 2, 0], along: tall }, { c: [-a, hy, Z - 1.5], u: [a, 0, 0], v: [0, left, 0], along: long }, { c: [a, hy, Z - 1.5], u: [a, 0, 0], v: [0, right, 0], along: long }] };
    },
    cut,
    shots: [
      { name: 'steps', label: 'On the steps', a: [0.9, 2.2, 8.6], b: [-0.6, 2.2, 7.6], la: [0.5, 0, -30], lb: [-0.2, 0, -30], period: 76, fov: 56, shift: 0.3,
        tall: { a: [0.6, 2.2, 9.4], b: [-0.3, 2.2, 8.4], la: [0.2, 0, -30], lb: [0, 0, -30], fov: 66, shift: 0.24 } },
      { name: 'ledge', label: 'Down the walk', a: [6.6, 2.1, -4], b: [6.6, 2.1, -18], la: [-2.4, 0, -46], lb: [-3, 0, -46], period: 66, fov: 62, shift: 0.32, tall: { la: [0.4, 0, -46], lb: [-0.4, 0, -46], fov: 72, shift: 0.28 } },
      { name: 'low', label: 'Low on the water', a: [0.35, 0.9, -2], b: [0.2, 0.9, -14], la: [0, 0, -46], lb: [0, 0, -46], period: 60, fov: 60, shift: 0.3, tall: { fov: 68, shift: 0.24 } },
      { name: 'back', label: 'From the light', a: [-2.4, 2.1, -38], b: [-1.4, 2.1, -30], la: [1, 0, 4], lb: [0.6, 0, 6], period: 58, fov: 66, shift: 0.3, tall: { fov: 74, shift: 0.3 } },
      { name: 'high', label: 'Under the ceiling', a: [4.4, 13.6, -8], b: [4.4, 13.6, -20], la: [0, 0, -44], lb: [0, 0, -46], period: 58, fov: 66, shift: -0.4, tall: { fov: 74, shift: -0.3 } },
    ],
  };
}

/** Baths's numbers: its walls, its height; the four blocks (x0 z0 x1 z1); a block's storeys: how high the first gap starts, how tall a gap and a slab are, how far back the gaps go. (oculus-hall-glsl.ts lights them.) */
export const TANK = {
  x: 17, z0: -42, z1: 10, high: 17.5, floor: 0.41, base: 1, gap: 1.3, slab: 1.4, back: 0.95, top: 12, shore: 4.4,
  blocks: [[-11.5, -13, -3.5, -4], [3.5, -17, 11.5, -8], [-11.5, -31, -3.5, -22], [3.5, -35, 11.5, -26]] as [number, number, number, number][],
} as const;
/** Baths: four towers of stone slabs standing in black water, a deep gap between every two slabs; low sun through slits in the roof comes down between them in blades. */
function baths(): Room {
  const g = new Geo(), { x: X, z0: Z0, z1: Z1, high: H, floor: F, base, gap, slab, back, top, shore } = TANK, S = MAT.stone, P = MAT.steps, B2 = 1.3, step = gap + slab;
  // Walls: the way in at one end, the way out at the other, two doors that stay shut.
  g.slab('z', Z1, Z1 + 1.5, -X - 1.5, -1, X + 1.5, H + 1, [[-PASS.half, F, PASS.half, F + PASS.tall]], S); passage(g, 0, F, Z1 + 1.5, '+z');
  g.quad([-PASS.half, F + 0.003, Z1 - 0.02], [PASS.half, F + 0.003, Z1 - 0.02], [PASS.half, F + 0.003, Z1 + 1.5], [-PASS.half, F + 0.003, Z1 + 1.5], P);
  g.slab('z', Z0 - 1.5, Z0, -X - 1.5, -1, X + 1.5, H + 1, [[-PASS.half, F, PASS.half, F + PASS.tall]], S); passage(g, 0, F, Z0 - 1.5, '-z');
  g.quad([-PASS.half, F + 0.003, Z0 + 0.02], [PASS.half, F + 0.003, Z0 + 0.02], [PASS.half, F + 0.003, Z0 - 1.5], [-PASS.half, F + 0.003, Z0 - 1.5], P);
  g.slab('x', -X - 1.5, -X, -1, Z0, H + 1, Z1, [], S);
  const shut = [-6, -30]; g.slab('x', X, X + 1.5, -1, Z0, H + 1, Z1, shut.map((z) => doorway(z, F)), S); for (const z of shut) door(g, 'x', X, F, z, 1);
  // The towers.
  for (const [x0, z0, x1, z1] of TANK.blocks) {
    g.box(x0, -1, z0, x1, base, z1, S);
    for (let k = 0; k < 4; k++) {
      const y = base + k * step; g.box(x0 + back, y - 0.02, z0 + back, x1 - back, y + gap + 0.02, z1 - back, S, { edges: 0 });
      g.box(x0, y + gap, z0, x1, k === 3 ? top : y + step, z1, S);
    }
  }
  // Slits in the roof: one before each tower, the light grazing down it; one at the far wall; one along the right wall.
  const D = 1.4, holes: Hole[] = [...TANK.blocks.map((b, i): Hole => (i % 2 ? [-4, b[3], 6.5, b[3] + D] : [-16, b[3], -5.5, b[3] + D])), [-15, Z0, 9, Z0 + D], [11.1, -35, 13.3, -9]];
  g.slab('y', H, H + B2, -X, Z0, X, Z1, holes, S);
  // Slabs on the roof that slide over them.
  holes.forEach((h, i) => (i < 5 ? g.box(h[0] - 0.3, H + B2 + 0.02, h[3], h[2] + 0.3, H + B2 + 0.4, h[3] + D + 0.4, S, { group: i + 1, edges: 0 }) : g.box(h[2], H + B2 + 0.02, h[1] - 0.3, h[2] + 2.5, H + B2 + 0.4, h[3] + 0.3, S, { group: 6, edges: 0 })));
  // Deep beams from wall to wall.
  for (const z of [6.5, 1.2, -11.4, -16.4, -30.4, -35.4]) g.box(-X, H - 1.5, z - 0.6, X, H, z + 0.6, S);
  // Where you come in: a floor and steps down into the water; the same, small, at the far door; a walk along the right wall with a rail.
  g.box(-X, -1, shore, X, F, Z1, P); g.box(-X, -1, shore - 0.5, X, 0.27, shore, P); g.box(-X, -1, shore - 1, X, 0.13, shore - 0.5, P);
  g.box(-3, -1, Z0, 3, F, Z0 + 2.4, P); g.box(-3, -1, Z0 + 2.4, 3, 0.27, Z0 + 2.9, P); g.box(-3, -1, Z0 + 2.9, 3, 0.13, Z0 + 3.4, P);
  g.box(X - 1.5, -1, Z0, X, F, shore, P);
  for (const y of [0.55, 1]) g.tube([X - 1.38, F + y, shore - 1.2], [X - 1.38, F + y, Z0 + 0.4], 0.022); for (let z = shore - 1.2; z > Z0; z -= 2.6) g.tube([X - 1.38, F - 0.1, z], [X - 1.38, F + 1, z], 0.022);
  for (const x of [-1.3, 1.3]) rail(g, [x, F, shore + 0.2], [x, 0, shore - 1.2]);
  // The second light: a slit low in the left wall, all along it, over the water.
  const cut: Cut = { c: [-X + 0.03, 1.15, -18], u: [0, 0.22, 0], v: [0, 0, -20], d: nz([1, -0.10, 0.05]) };
  g.slit(cut);
  return {
    id: 'baths', label: 'Baths', patches: g.p, blocks: g.blocks, pool: { box: [-X, Z0, X - 1.5, shore - 1] }, bottom: 0.1, inner: H, lids: true, side: { x: X, z0: Z0, z1: Z1 }, glow: 0.11,
    path: [nz([-0.90, 1, 0.1]), nz([-0.74, 1, 0.1]), nz([-0.58, 1, 0.1]), nz([-0.42, 1, 0.1])], E: 36, sky: 40, haze: 0.03, ev: 0.4, toe: 0.06, fill: 0.55, caustics: 1,
    // (Each blade of light has its own width.)
    run: { axis: [0, 0, -1 / 48, 0.1], time: 0.75, dark: 0.5, k: 0.6 },
    at(o, e = []) {
      const k = holes.map((_, i) => Math.min(0.93, Math.max(0, (1 - o) * 0.86 - (i < 4 ? (e[i] ?? 0) : 0) * 0.42 * Math.sqrt(o)))), z = k.map((q) => -D * q), x = -2.2 * k[5];
      return { moves: [[0, 0, 0], ...z.slice(0, 5).map((q): V3 => [0, 0, q]), [x, 0, 0]], frac: 1 - (k[0] + k[1] + k[2] + k[3]) / 4, portals: holes.map((h, i): Portal => {
        const x1 = i < 5 ? h[2] : h[2] + x, z1 = i < 5 ? h[3] + z[i] : h[3];
        return { c: [(h[0] + x1) / 2, H + B2, (h[1] + z1) / 2], u: [(x1 - h[0]) / 2, 0, 0], v: [0, 0, (z1 - h[1]) / 2] };
      }) };
    },
    cut,
    shots: [
      { name: 'ledge', label: 'Between the towers', a: [-0.8, 2.2, 6.4], b: [0.6, 2.2, 5.2], la: [0, 0, -30], lb: [0, 0, -30], period: 74, fov: 62, shift: 0.34, tall: { fov: 72, shift: 0.3 } },
      { name: 'channel', label: 'Down the channel', a: [0, 1.3, 0], b: [0, 1.3, -14], la: [0.6, 0, -40], lb: [-0.6, 0, -40], period: 62, fov: 66, shift: 0.3, tall: { fov: 74, shift: 0.26 } },
      { name: 'corner', label: 'Past the corner', a: [-14.2, 1.5, -1], b: [-14.2, 1.5, -14], la: [-8, 0, -30], lb: [-6, 0, -30], period: 58, fov: 68, shift: 0.3, tall: { fov: 76, shift: 0.26 } },
      { name: 'above', label: 'Over the towers', a: [-1, 14.4, 2], b: [1, 14.4, -8], la: [0, 0, -24], lb: [0, 0, -30], period: 58, fov: 68, shift: -0.7, tall: { fov: 76, shift: -0.6 } },
    ],
  };
}

/** Atrium's numbers: its far end; the first terrace's wall (how far off the middle, and where it turns across the near end; its foot), how much each next one is up and back; the lip over each wall; the water's edge. (oculus-hall-glsl.ts lights them.) */
export const VALLEY = { z0: -66, z1: 8.4, x: 10.4, y: 0.9, up: 2.9, back: 2.5, lip: 0.9, thick: 0.42, n: 8, water: 7.4, far: -58, near: 4.4, high: 24.1, door: 2.3 } as const;
/** Atrium: a valley of terraces, eight a side, over black water; one cut in the roof the whole length of it. */
function atrium(): Room {
  const g = new Geo(), { z0: Z0, z1: Z1, x: X, y: Y, up: R, back: D, lip, thick, n: N, water: W, far, near, high: H, door: dh } = VALLEY, B2 = 2.2, out = X + D * N, end = Z1 + D * N;
  for (const s of [-1, 1]) {
    const bx = (a: number, b: number, y0: number, y1: number, za: number, zb: number, mat: number = MAT.concrete, o: Opt = {}): void => g.box(Math.min(s * a, s * b), y0, za, Math.max(s * a, s * b), y1, zb, mat, o);
    bx(W, X + D, -1, Y, Z0, Z1 + D, MAT.steps); bx(W - 0.45, W, -1, 0.5, far - 0.45, near + 0.45, MAT.steps); bx(W - 0.9, W - 0.45, -1, 0.17, far - 0.9, near + 0.9, MAT.steps);
    for (let k = 0; k < N; k++) {
      const x = X + D * k, y = Y + R * k, xo = k === N - 1 ? out + 1.5 : x + D + 0.2, ze = Z1 + D * k;
      // A wall, the lip over it, and the next terrace's floor.
      bx(x, xo, y - 0.3, y + R - thick, Z0, ze, MAT.concrete, { edges: 0 }); bx(x - lip, xo, y + R - thick, y + R, Z0, ze - lip + 0.2);
      // Doors in it, a person's height, no two terraces the same.
      for (let q = 0; q < 3; q++) { const z = Z0 + 8 + ((k * 17.3 + q * 24.7 + (s > 0 ? 11 : 0)) % 62); g.quad([s * (x - 0.012), y, z - 0.55], [s * (x - 0.012), y, z + 0.55], [s * (x - 0.012), y + 2.12, z + 0.55], [s * (x - 0.012), y + 2.12, z - 0.55], MAT.dark); }
      const at = s * (4 + ((k * 7.7 + (s > 0 ? 5 : 0)) % (X - 6 + D * k))); if (k) g.quad([at - 0.55, y, ze - 0.012], [at + 0.55, y, ze - 0.012], [at + 0.55, y + 2.12, ze - 0.012], [at - 0.55, y + 2.12, ze - 0.012], MAT.dark);
    }
    // Rails along the lower edges.
    for (let k = 0; k < 3; k++) { const x = s * (X + D * k - lip + 0.16), y = Y + R * (k + 1), ze = Z1 + D * k - lip + 0.16; g.tube([x, y + 1, Z0 + 0.3], [x, y + 1, ze], 0.024); for (let z = Z0 + 1.5; z < ze; z += 3) g.tube([x, y, z], [x, y + 1, z], 0.02); g.tube([0, y + 1, ze], [x, y + 1, ze], 0.024); for (let q = 1.5; q < Math.abs(x) - 1; q += 3) g.tube([s * q, y, ze], [s * q, y + 1, ze], 0.02); }
  }
  // Round the near end the same terraces, the way in under them.
  for (let k = 0; k < N; k++) {
    const x = X + D * k, y = Y + R * k, z = Z1 + D * k, zo = k === N - 1 ? end + 1.5 : z + D + 0.2, xo = k === N - 1 ? out + 1.5 : x + D + 0.2;
    if (k) g.box(-xo, y - 0.3, z, xo, y + R - thick, zo, MAT.concrete, { edges: 0 }); else g.slab('z', z, zo, -xo, y - 0.3, xo, y + R - thick, [[-PASS.half, Y, PASS.half, Y + dh]]);
    g.box(-x - 0.2, y + R - thick, z - lip, x + 0.2, y + R, zo);
  }
  const zin = Z1 + D + 0.2; passage(g, 0, Y, zin, '+z', dh); g.quad([-PASS.half, Y + 0.003, Z1 - 0.02], [PASS.half, Y + 0.003, Z1 - 0.02], [PASS.half, Y + 0.003, zin], [-PASS.half, Y + 0.003, zin], MAT.steps);
  // The far end: a great wall with a slit of light down it, the way out at its foot.
  g.slab('z', Z0 - 1.5, Z0, -out - 1.5, -1, out + 1.5, H + 1, [[-PASS.half, Y, PASS.half, Y + PASS.tall]]); passage(g, 0, Y, Z0 - 1.5, '-z');
  g.quad([-PASS.half, Y + 0.003, Z0 + 0.02], [PASS.half, Y + 0.003, Z0 + 0.02], [PASS.half, Y + 0.003, Z0 - 1.5], [-PASS.half, Y + 0.003, Z0 - 1.5], MAT.steps);
  for (const [a, b, c] of [[Z0, far, 1], [near, Z1 + 0.3, -1]]) { g.box(-W, -1, a, W, Y, b, MAT.steps); for (const [k, y] of [[0, 0.5], [1, 0.17]]) { const p = (c > 0 ? b : a) + c * 0.45 * k, q = p + c * 0.45; g.box(-W, -1, Math.min(p, q), W, y, Math.max(p, q), MAT.steps); } }
  // The roof, its long cut, and the slab that slides over it.
  const hx = 2.7, hz0 = Z0 + 3, hz1 = Z1 + 4; g.slab('y', H, H + B2, -out - 1.5, Z0 - 1.5, out + 1.5, end + 1.5, [[-hx, hz0, hx, hz1]]);
  g.box(hx, H + B2 + 0.03, hz0 - 0.5, hx * 3 + 0.6, H + B2 + 0.7, hz1 + 0.5, MAT.concrete, { group: 1, edges: 0 });
  // Deep beams from side to side: the light comes through between them.
  for (let z = Z0 + 6.4; z < end - 3; z += 7.7) g.box(-out, H - 1.7, z - 0.45, out, H, z + 0.45);
  const cut: Cut = { c: [0, 14.2, Z0 + 0.03], u: [0.5, 0, 0], v: [0, 8.6, 0], d: nz([0.02, -0.30, 1]) };
  g.slit(cut);
  return {
    id: 'atrium', label: 'Atrium', patches: g.p, blocks: g.blocks, pool: { box: [-W + 0.9, far + 0.9, W - 0.9, near - 0.9] }, bottom: 0.1, inner: H, lids: true, side: { x: X + 8, z0: Z0, z1: Z1 }, glow: 0,
    path: [nz([0.78, 1, -0.34]), nz([0.62, 1, -0.34]), nz([0.46, 1, -0.34]), nz([0.30, 1, -0.34])], E: 44, sky: 24, haze: 0.014, ev: -0.85, toe: 0.075, fill: 0.55, caustics: 0.8,
    run: { axis: [0, 0, 1 / 74, 0.88], time: 0.9, dark: 0.5 }, front: 7,
    at(o) { const w = 2 * hx * (0.06 + 0.94 * o); return { moves: [[0, 0, 0], [w - 2 * hx, 0, 0]], frac: w / (2 * hx), portals: [{ c: [-hx + w / 2, H + B2, (hz0 + hz1) / 2], u: [w / 2, 0, 0], v: [0, 0, (hz1 - hz0) / 2] }] }; },
    cut,
    shots: [
      { name: 'floor', label: 'At the water', a: [0.8, 2.5, 6.4], b: [-0.6, 2.5, 5], la: [0, 0, -50], lb: [0, 0, -50], period: 76, fov: 62, shift: 0.3, tall: { fov: 72, shift: 0.26 } },
      { name: 'water', label: 'Low on the water', a: [0.3, 1.1, 1], b: [-0.3, 1.1, -14], la: [0, 0, -60], lb: [0, 0, -60], period: 66, fov: 66, shift: 0.34, tall: { fov: 74, shift: 0.3 } },
      { name: 'high', label: 'Along the top', a: [13, 15.5, 4], b: [13, 15.5, -20], la: [-6, 0, -46], lb: [-8, 0, -60], period: 70, fov: 66, shift: -0.4, tall: { fov: 76, shift: -0.3 } },
      { name: 'back', label: 'From the far end', a: [-3, 6, -56], b: [-1, 6, -44], la: [2, 0, 10], lb: [1, 0, 10], period: 62, fov: 68, shift: 0.1, tall: { fov: 76 } },
    ],
  };
}

/** Portals's numbers: how far off the middle its walls are; an arch: how wide its narrowest ring is, how much wider and nearer each of the two steps out from there, half the narrowest one's depth; the arches along it; its ends and its roof. (oculus-hall-glsl.ts lights them.) */
export const RINGS = { x: 15, r: 8.8, step: 0.9, deep: 0.7, core: 0.45, z: -3, period: 9, n: 8, z0: -78, z1: 14, high: 16.8, floor: 0.41, shore: [10.2, -74.6] } as const;
/** Portals: eight walls, one behind the other, a great arch through each; still water makes each a full circle. */
function portals(): Room {
  const g = new Geo(), { x: W, r: R0, step, deep, core, z: Z, period: T, n: N, z0: Z0, z1: Z1, high: H, floor: F, shore } = RINGS, D = 2.4, B2 = 1.7, P = MAT.steps, m = 96;
  const arc = (r: number, z: number): V3[] => Array.from({ length: m + 1 }, (_, i) => { const a = Math.PI - (Math.PI * i) / m; return [r * Math.cos(a), r * Math.sin(a), z]; });
  const inwards: V3[] = arc(1, 0).map(([x, y]) => [-x, -y, 0]), half = core + 2 * deep, r2 = R0 + 2 * step;
  for (let i = 0; i < N; i++) {
    const z = Z - i * T; g.box(-W, -1, z - half, -r2, H, z + half, MAT.concrete, { edges: 0 }); g.box(r2, -1, z - half, W, H, z + half, MAT.concrete, { edges: 0 });
    // The narrowest ring; then, on each side of it, two steps out: the ring that faces you, and the way out from it.
    g.p.push({ a: arc(R0, z - core), b: arc(R0, z + core), mat: MAT.concrete, group: 0, edges: 12, curved: true, n: inwards });
    for (const s of [-1, 1]) {
      const out: V3 = [0, 0, s], top: V3[] = arc(r2, z + s * half).map(([x, , q]) => [x, H, q]); g.p.push({ a: arc(r2, z + s * half), b: top, mat: MAT.concrete, group: 0, edges: 4, curved: false, out });
      for (let k = 0; k < 2; k++) { const r = R0 + k * step, q = z + s * (core + k * deep); g.p.push({ a: arc(r, q), b: arc(r + step, q), mat: MAT.concrete, group: 0, edges: 4, curved: false, out }, { a: arc(r + step, q), b: arc(r + step, q + s * deep), mat: MAT.concrete, group: 0, edges: 8, curved: true, n: inwards }); }
      // A way through it for people, down each side.
      for (const x of [-13.7, 13.7]) g.quad([x - 0.6, F, z + s * (half + 0.012)], [x + 0.6, F, z + s * (half + 0.012)], [x + 0.6, F + 2.2, z + s * (half + 0.012)], [x - 0.6, F + 2.2, z + s * (half + 0.012)], MAT.dark);
    }
  }
  // Walls, and the walks along them with a rail.
  for (const s of [-1, 1]) {
    g.box(Math.min(s * W, s * (W + 1.5)), -1, Z0, Math.max(s * W, s * (W + 1.5)), H, Z1); g.box(Math.min(s * 12.7, s * W), -1, Z0, Math.max(s * 12.7, s * W), F, Z1, P);
    for (let i = 0; i <= N; i++) { const a = i ? Z - (i - 1) * T - half - 0.1 : shore[0] - 0.3, b = i < N ? Z - i * T + half + 0.1 : shore[1] + 0.3, x = s * 12.82; g.tube([x, F + 1, a], [x, F + 1, b], 0.022); for (let k = 0; k <= 3; k++) { const z = a + ((b - a) * k) / 3; g.tube([x, F, z], [x, F + 1, z], 0.02); } }
  }
  // The ends: the way in; the wall all of it leads to, the way out at its foot.
  for (const [z, s] of [[Z1, 1], [Z0, -1]]) {
    g.slab('z', Math.min(z, z + s * 1.5), Math.max(z, z + s * 1.5), -W - 1.5, -1, W + 1.5, H + 1, [[-PASS.half, F, PASS.half, F + PASS.tall]]); passage(g, 0, F, z + s * 1.5, s > 0 ? '+z' : '-z');
    g.quad([-PASS.half, F + 0.003, z - s * 0.02], [PASS.half, F + 0.003, z - s * 0.02], [PASS.half, F + 0.003, z + s * 1.5], [-PASS.half, F + 0.003, z + s * 1.5], P);
    const e = s > 0 ? shore[0] : shore[1]; g.box(-W, -1, Math.min(z, e + s), W, F, Math.max(z, e + s), P); for (const [k, y] of [[0, 0.13], [0.5, 0.27]]) g.box(-12.7, -1, Math.min(e + s * k, e + s * (k + 0.5)), 12.7, y, Math.max(e + s * k, e + s * (k + 0.5)), P);
    for (const x of [-1.3, 1.3]) rail(g, [x, F, e + s * 1.2], [x, 0, e - s * 0.2]);
  }
  // Cuts in the roof, close before every other wall: the sun washes down its face. The first stays dark, a frame; the end wall has the widest, so the last circle is a disc of light; one more over the way in.
  const holes: Hole[] = [1, 3, 5, 7].map((i): Hole => { const z = Z - i * T + half; return [-10, z, 13, z + D]; }); holes.push([-11, Z0, 14, Z0 + 3.2], [-9, Z1 - 3.4, 13, Z1 - 0.6]);
  g.slab('y', H, H + B2, -W - 1.5, Z0 - 1.5, W + 1.5, Z1 + 1.5, holes);
  holes.forEach((h, i) => g.box(h[0] - 0.4, H + B2 + 0.03, h[3], h[2] + 0.4, H + B2 + 0.6, h[3] + 3.6, MAT.concrete, { group: i + 1, edges: 0 }));
  // The second light: a slit in the right wall, across the way between two arches.
  const cut: Cut = { c: [W - 0.03, 7.4, Z - 2.5 * T], u: [0, 0, 0.45], v: [0, 6.2, 0], d: nz([-1, -0.24, -0.05]) };
  g.slit(cut);
  return {
    id: 'portals', label: 'Portals', patches: g.p, blocks: g.blocks, pool: { box: [-12.7, shore[1], 12.7, shore[0]] }, bottom: 0.1, inner: H, lids: true, side: { x: R0 + step, z0: Z - (N - 0.5) * T, z1: Z + 0.5 * T }, glow: 0.24,
    path: [nz([0.58, 1, 0.175]), nz([0.46, 1, 0.175]), nz([0.32, 1, 0.175]), nz([0.16, 1, 0.175])], E: 34, sky: 18, haze: 0.012, ev: 0.55, caustics: 0.8,
    run: { axis: [0, 0, -1 / 76, 0], time: 0.8, dark: 0.5 }, front: 8,
    // (Each cut has its own width.)
    at(o, e = []) {
      const q = holes.map((h, i) => (1 - Math.min(1, Math.max(0, o + (e[i] ?? 0) * 0.4 * Math.sqrt(o)))) * 0.9 * (h[3] - h[1]));
      return { moves: [[0, 0, 0], ...q.map((k): V3 => [0, 0, -k])], frac: 1 - q.reduce((a, k, i) => a + k / (holes[i][3] - holes[i][1]), 0) / holes.length, portals: holes.map((h, i): Portal => ({ c: [(h[0] + h[2]) / 2, H + B2, (h[1] + h[3] - q[i]) / 2], u: [(h[2] - h[0]) / 2, 0, 0], v: [0, 0, (h[3] - q[i] - h[1]) / 2] })) };
    },
    cut,
    shots: [
      { name: 'axis', label: 'On the axis', a: [0.3, 1.5, 9.4], b: [-0.3, 1.5, 7.6], la: [0, 0, -60], lb: [0, 0, -60], period: 84, fov: 70, shift: 0.16, tall: { fov: 82, shift: 0.14 } },
      { name: 'through', label: 'Through the arches', a: [0.8, 1.2, -2], b: [-0.8, 1.2, -30], la: [0, 0, -78], lb: [0, 0, -78], period: 96, fov: 70, shift: 0.2, tall: { fov: 80, shift: 0.2 } },
      { name: 'side', label: 'From the side', a: [6.2, 2.2, -8], b: [5.4, 2.6, -16], la: [-3, 0, -60], lb: [-3, 0, -60], period: 56, fov: 72, shift: 0.24, tall: { fov: 80, shift: 0.24 } },
      { name: 'back', label: 'Back through them', a: [-2, 4.2, -72], b: [-1, 3.2, -62], la: [0, 0, 14], lb: [0, 0, 14], period: 60, fov: 70, shift: 0.1, tall: { fov: 80, shift: 0.1 } },
    ],
  };
}

/** Stair's numbers: half as wide as it is; a step's height and depth, the steps between two slots, the slots up a side; the landing's length; how deep a slot is, half as wide, how tall, how far over its highest step it starts; the way in, the water's edge; the door of light: half as wide, how tall; the ceiling over the water. (oculus-hall-glsl.ts lights them.) */
export const ASCENT = { x: 8, h: 0.17, d: 0.46, per: 6, n: 16, land: 7, deep: 0.9, slot: 0.5, tall: 9.6, sill: 0.25, z1: 17, shore: 12, floor: 0.41, half: 1.9, door: 11, roof: 13.5, out: -48.2 } as const;
/** Stair: ninety-six steps out of black water, up between two walls to one tall door of light. */
function stair(): Room {
  const g = new Geo(), { x: W, h, d, per, n: N, land, deep, slot, tall, sill, z1: Z1, shore, floor: F, half: hw, door: DH, roof, out } = ASCENT, all = per * N, top = all * h, zt = -all * d, Z0 = zt - land, T = per * d, X1 = W + deep, X2 = X1 + 1.5, SKY_ = 35, P = MAT.steps;
  g.stair(-W, W, 0, 0, all, h, d); g.box(-W, 0, Z0, W, top, zt, P);
  // The walls: tall slots, one for every six steps, climbing with them; the way out from the landing on the left.
  const way: Hole = [top, out - PASS.half, top + PASS.tall, out + PASS.half];
  for (const s of [-1, 1]) {
    const bx = (y0: number, za: number, y1: number, zb: number): void => g.box(Math.min(s * W, s * X1), y0, za, Math.max(s * W, s * X1), y1, zb);
    g.slab('x', Math.min(s * X1, s * X2), Math.max(s * X1, s * X2), -1, Z0 - 1.6, SKY_, Z1 + 1.5, s < 0 ? [way] : []); g.slab('x', Math.min(s * W, s * X1), Math.max(s * W, s * X1), -1, Z0, SKY_, -(N - 0.5) * T - slot, s < 0 ? [way] : []);
    bx(-1, -0.5 * T + slot, SKY_, Z1);
    for (let k = 0; k < N; k++) {
      const z = -(k + 0.5) * T, y = (k + 1) * per * h + sill; bx(-1, z - slot, y, z + slot); bx(y + tall, z - slot, SKY_, z + slot);
      if (k < N - 1) bx(-1, z - T + slot, SKY_, z - slot);
    }
    // Two handrails up the whole flight.
    g.tube([s * 3.6, h + 0.95, -0.2], [s * 3.6, top + 0.95, zt - 0.1], 0.026); for (let k = 0; k <= N; k++) { const y = k * per * h, z = -k * T; g.tube([s * 3.6, y + (k < N ? h : 0) - 0.02, z - 0.23], [s * 3.6, y + h + 0.93, z - 0.23], 0.022); }
  }
  passage(g, -X2, top, out, '-x'); g.quad([-W + 0.02, top + 0.003, out - PASS.half], [-X2, top + 0.003, out - PASS.half], [-X2, top + 0.003, out + PASS.half], [-W + 0.02, top + 0.003, out + PASS.half], P);
  // The ceiling steps up with the flight.
  g.box(-X2, roof, 0, X2, SKY_, Z1 + 1.5); for (let i = 0; i <= N / 2; i++) g.box(-X2, roof + i * 2 * per * h, i < N / 2 ? -(i + 1) * 2 * T : Z0 - 1.6, X2, SKY_, -i * 2 * T);
  // The way in, a floor and steps down to the water.
  g.slab('z', Z1, Z1 + 1.5, -W, -1, W, roof, [[-PASS.half, F, PASS.half, F + PASS.tall]]); passage(g, 0, F, Z1 + 1.5, '+z');
  g.quad([-PASS.half, F + 0.003, Z1 - 0.02], [PASS.half, F + 0.003, Z1 - 0.02], [PASS.half, F + 0.003, Z1 + 1.5], [-PASS.half, F + 0.003, Z1 + 1.5], P);
  g.box(-W, -1, shore + 1, W, F, Z1, P); g.box(-W, -1, shore + 0.5, W, 0.27, shore + 1, P); g.box(-W, -1, shore, W, 0.13, shore + 0.5, P); for (const x of [-1.3, 1.3]) rail(g, [x, F, shore + 1.2], [x, 0, shore - 0.2]);
  // The end wall: one tall door of light, with two leaves that slide shut behind it.
  g.slab('z', Z0 - 1.6, Z0, -W, top - 0.02, W, SKY_, [[-hw, top - 0.02, hw, top + DH]]);
  g.box(-hw - 2.6, top - 0.5, Z0 - 2.1, -hw, top + DH + 0.5, Z0 - 1.63, MAT.concrete, { group: 1, edges: 0 }); g.box(hw, top - 0.5, Z0 - 2.1, hw + 2.6, top + DH + 0.5, Z0 - 1.63, MAT.concrete, { group: 2, edges: 0 });
  // The second light: a slit in the ceiling from wall to wall, a curtain of light before the first step.
  const cut: Cut = { c: [0, roof - 0.03, 2.2], u: [0, 0, 0.4], v: [W - 0.5, 0, 0], d: nz([0.02, -1, -0.17]) };
  g.slit(cut);
  return {
    id: 'stair', label: 'Stair', patches: g.p, blocks: g.blocks, pool: { box: [-W, 0, W, shore] }, bottom: 0.1, caustics: 0.5, inner: Z0, glow: 0.06,
    path: [nz([-0.05, 0.47, -1]), nz([-0.02, 0.50, -1]), nz([0.015, 0.535, -1]), nz([0.045, 0.57, -1])], E: 46, sky: 13, haze: 0.0014, ev: 0.6, toe: 0.04, fill: 0.75,
    run: { axis: [0, 0, 1 / 60, 52 / 60], place: true, time: 0.8 }, front: W, flows: top,
    // (Each leaf stands where it likes.)
    at(o, e = []) { const k = [0, 1].map((i) => Math.min(hw - 0.1, Math.max(0, 1.66 * (1 - o) - (e[i] ?? 0) * 0.5 * Math.sqrt(o)))), a = -hw + k[0], b = hw - k[1]; return { moves: [[0, 0, 0], [k[0], 0, 0], [-k[1], 0, 0]], frac: (b - a) / (2 * hw), portals: [{ c: [(a + b) / 2, top + DH / 2, Z0 - 1.6], u: [(b - a) / 2, 0, 0], v: [0, DH / 2, 0] }] }; },
    cut,
    shots: [
      { name: 'foot', label: 'At the foot', a: [0.4, 1.5, 9.8], b: [-0.4, 1.5, 8.6], la: [0, 0, -40], lb: [0, 0, -40], period: 76, fov: 62, shift: 0.52, tall: { fov: 72, shift: 0.42 } },
      { name: 'climb', label: 'Climbing', a: [1.2, 5.9, -11], b: [0.8, 10.4, -23], la: [0.2, 0, -50], lb: [0, 0, -50], period: 72, fov: 62, shift: 0.44, tall: { fov: 70, shift: 0.4 } },
      { name: 'water', label: 'Low by the water', a: [-4.6, 0.95, 6.6], b: [-4.2, 0.95, 4.4], la: [1.6, 0, -24], lb: [1.4, 0, -24], period: 60, fov: 70, shift: 0.56, tall: { la: [0, 0, -24], lb: [0, 0, -24], fov: 78, shift: 0.5 } },
      { name: 'top', label: 'From the top', a: [-1.4, 20.4, -47.6], b: [-0.6, 20.0, -45], la: [0.4, 0, 0], lb: [0, 0, 0], period: 66, fov: 66, shift: -0.5, tall: { fov: 74, shift: -0.46 } },
    ],
  };
}

export const ROOMS: Record<string, () => Room> = { oculus, cross, baths, atrium, portals, stair };
export const ROOM_IDS = Object.keys(ROOMS);
export const ROOM_LABELS: Record<string, string> = { oculus: 'Oculus', cross: 'Cross', baths: 'Baths', atrium: 'Atrium', portals: 'Portals', stair: 'Stair' };

// ── Patches ──
/** A strip's width and height in metres. */
export function patchSize(p: Patch): [number, number] {
  let wa = 0, wb = 0, h = 0;
  for (let i = 0; i < p.a.length; i++) {
    if (i) { wa += Math.hypot(...sub(p.a[i], p.a[i - 1])); wb += Math.hypot(...sub(p.b[i], p.b[i - 1])); }
    h = Math.max(h, Math.hypot(...sub(p.b[i], p.a[i])));
  }
  return [Math.max(wa, wb), h];
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The point (u, v) of a strip, and its normal (one side; the bake finds which faces the room). */
export function patchAt(p: Patch, u: number, v: number): { p: V3; n: V3 } {
  const m = p.a.length - 1, x = Math.min(m - 1e-6, Math.max(0, u * m)), i = Math.floor(x), f = x - i;
  const mix = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  return { p: mix(mix(p.a[i], p.a[i + 1], f), mix(p.b[i], p.b[i + 1], f), v), n: p.n ? nz(mix(p.n[i], p.n[i + 1], f)) : flatNormal(p) };
}
export function flatNormal(p: Patch): V3 {
  if (p.out) return p.out;
  const m = p.a.length - 1;
  return nz(cross3(sub(p.b[m], p.a[0]), sub(p.b[0], p.a[m])));
}
/** Every triangle (9 numbers each), its material and its patch, with the moving slabs where at(open) puts them. */
export function triangles(r: Room, open = 1): { tris: Float32Array; mats: Uint8Array; patch: Uint16Array } {
  const mv = r.at(open).moves, t: number[] = [], m: number[] = [], q: number[] = [];
  r.patches.forEach((p, k) => {
    const o = mv[p.group], at = (x: V3): V3 => [x[0] + o[0], x[1] + o[1], x[2] + o[2]];
    for (let i = 0; i + 1 < p.a.length; i++) {
      const a = at(p.a[i]), b = at(p.a[i + 1]), c = at(p.b[i + 1]), d = at(p.b[i]);
      t.push(...a, ...b, ...c, ...a, ...c, ...d); m.push(p.mat, p.mat); q.push(k, k);
    }
  });
  return { tris: new Float32Array(t), mats: Uint8Array.from(m), patch: Uint16Array.from(q) };
}
/** A number that changes when a room's surfaces do (the light maps carry the one they were baked from). */
export function roomHash(r: Room): number {
  let h = 2166136261;
  const add = (x: number): void => { h ^= Math.round(x * 1000) | 0; h = Math.imul(h, 16777619); };
  for (const p of r.patches) { add(p.a.length); add(p.group); for (const l of [p.a, p.b]) for (const v of l) v.forEach(add); }
  return h >>> 0;
}
/** Where a ray first meets the room (brute force: for a few rays, not for pictures). Water counts as a floor at y = 0. */
export function castRay(tris: Float32Array, o: V3, d: V3, tmax = 400, water = true): number {
  let t = water && d[1] < -1e-6 && o[1] > 0 ? Math.min(tmax, -o[1] / d[1]) : tmax;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
    const e1x = tris[i + 3] - ax, e1y = tris[i + 4] - ay, e1z = tris[i + 5] - az, e2x = tris[i + 6] - ax, e2y = tris[i + 7] - ay, e2z = tris[i + 8] - az;
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) continue;
    const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const tt = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (tt > 1e-4 && tt < t) t = tt;
  }
  return t;
}
