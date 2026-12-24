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
export interface Portal { c: V3; u: V3; v: V3; disc?: boolean; /** A round lid sliding over a round opening. */ cover?: V3 }
export interface Aperture { moves: V3[]; portals: Portal[]; /** Open share (scales what bounces). */ frac: number }
export interface Cut { c: V3; u: V3; v: V3; /** The way its light travels. */ d: V3 }
export interface ShotDef {
  name: string; label: string;
  /** The eye goes a → b and back in `period` seconds; it looks (level) toward la → lb. */
  a: V3; b: V3; la: V3; lb: V3; period: number; fov: number; shift: number;
  /** For tall frames. */
  tall?: Partial<Pick<ShotDef, 'a' | 'b' | 'la' | 'lb' | 'fov' | 'shift'>>;
  hold?: [number, number]; hero?: boolean; calm?: boolean; thumbAt?: number;
}
export interface Room {
  id: string; label: string; patches: Patch[];
  /** The solid blocks (x0 y0 z0 x1 y1 z1, mover), so the bake knows which bits of a surface are buried in another. */
  blocks: number[][];
  pool: { r: number } | { box: [number, number, number, number] };
  /** How much light the pool's floor gives back. */
  bottom: number;
  path: V3[]; /** Sun irradiance. */ E: number; /** Radiance of the sky in the openings. */ sky: number;
  haze: number; ev: number; caustics: number; /** How hard the film's toe pulls the shadows down (0.045 if not given). */ toe?: number;
  at(open: number, v?: readonly number[]): Aperture;
  /** The way light travels through the room: along an axis (x y z, offset) or out from a point (centre, 1 / reach), and how long it takes (s). None: the drum's niches light up one after another instead. */
  run?: { axis?: [number, number, number, number]; /** Measured where the light lands, not at the openings. */ place?: boolean; out?: [number, number, number, number]; time: number; /** How dark it is between the pulses in a groove (0.42), how long one trails behind itself (0.17 of the way), and how strong it is (1.35). */ dark?: number; tail?: number; k?: number; /** How far before the first opening it starts (0.15 of the way). 0 where that opening is the picture's largest: until the pulse got there, the last one fading made a kick a dip. */ lead?: number };
  /** A straight hall: its waves run as straight fronts (half the hall's width). */
  front?: number;
  /** Water runs down its steps after a drop: the height it comes from. */
  flows?: number;
  cut: Cut;
  shots: ShotDef[];
  /** Pairs of shots with a clear straight line between them: the camera walks it (between the others it changes in the dark). */
  walks: string[];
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
    cut, walks: ['edge-wade', 'edge-round', 'edge-under', 'round-wade', 'under-wade', 'round-under'],
    shots: [
      { name: 'edge', label: 'Water’s edge', a: [3.5, 2.1, 22.4], b: [-2.5, 2.1, 22.4], la: [-1.2, 0, -10], lb: [-2.4, 0, -10], period: 70, fov: 76, shift: 0.6, calm: true, hold: [16, 26],
        tall: { a: [3, 2.1, 22.4], b: [0, 2.1, 22.4], la: [-2.2, 0, -10], lb: [-3, 0, -10], fov: 80, shift: 0.5 } },
      { name: 'wade', label: 'In the pool', a: [6, 1.5, 15], b: [2.5, 1.5, 7], la: [-8, 0, -22], lb: [-10, 0, -20], period: 60, fov: 70, shift: 0.62, hold: [12, 20],
        tall: { a: [6, 1.5, 17], b: [3.5, 1.5, 11], la: [-7, 0, -22], lb: [-8, 0, -20], fov: 90, shift: 0.62 } },
      { name: 'round', label: 'Round the walk', a: [-21.6, 2.15, 6], b: [-17.6, 2.15, 13.6], la: [8, 0, -12], lb: [6, 0, -14], period: 64, fov: 66, shift: 0.5, hold: [12, 20], tall: { fov: 74, shift: 0.55 } },
      { name: 'under', label: 'Under the light', a: [4, 1.6, 17], b: [-3, 1.6, 16.5], la: [0, 0, -14], lb: [-1, 0, -14], period: 52, fov: 90, shift: 0.79, hero: true, hold: [10, 16], tall: { fov: 99, shift: 0.58 } },
    ],
  };
}

/** Cross: a dark hall whose end wall is four slabs that don't touch; the light between them. */
function cross(): Room {
  const g = new Geo();
  const W = 8, H = 17, Z = -40, B = 10, X1 = W + 3.4, vg = 0.56, hy = 10.4, hh = 0.4;
  // Four slabs, each its own mover, a hand's width to an arm's length apart.
  for (const [s, up, group] of [[-1, 1, 1], [1, 1, 2], [-1, 0, 3], [1, 0, 4]] as const) {
    const x0 = s < 0 ? -X1 : vg, x1 = s < 0 ? -vg : X1;
    g.box(x0, up ? hy + hh : -2, Z - 1.5, x1, up ? H + 2 : hy - hh, Z, MAT.concrete, { group, edges: 15 });
  }
  g.slab('y', H, H + 1.6, -W - 4, Z - 1.6, W + 4, B + 2);
  g.slab('z', B, B + 1.5, -W - 4, -1, W + 4, H + 1);
  // Side walls: deep bays between blade piers.
  for (const s of [-1, 1]) {
    const x0 = s * (W + 2.4), x1 = s * (W + 4);
    g.box(Math.min(x0, x1), -1, Z - 1.6, Math.max(x0, x1), H + 1, B + 1.5);
    for (let z = Z + 5; z < B; z += 7.2) g.box(Math.min(s * W, x0), -1, z, Math.max(s * W, x0), H, z + 1.3);
    // A low ledge the length of the hall, two steps above the water.
    const e0 = s * 5.6;
    g.box(Math.min(e0, x0), -1, Z, Math.max(e0, x0), 0.34, B, MAT.steps);
    g.box(Math.min(e0 - s * 0.45, e0), -1, Z, Math.max(e0 - s * 0.45, e0), 0.17, B, MAT.steps);
  }
  // Ceiling beams, one over each pair of piers.
  for (let z = Z + 5; z < B; z += 7.2) g.box(-W - 2.4, H - 1.3, z, W + 2.4, H, z + 1.3);
  // Broad steps down to the water where you stand.
  for (let i = 0; i < 5; i++) g.box(-5.6, -1, 1.2 + i * 0.75, 5.6, 0.17 * (i + 1), B, MAT.steps);
  const cut: Cut = { c: [W + 2.37, 8.4, -16.4], u: [0, 0, 0.45], v: [0, 5.6, 0], d: nz([-1, -0.34, -0.2]) };
  g.slit(cut);
  return {
    id: 'cross', label: 'Cross', patches: g.p, blocks: g.blocks, pool: { box: [-5.15, -40, 5.15, 1.2] }, bottom: 0.1,
    path: [nz([-0.09, 0.27, -1]), nz([-0.02, 0.31, -1]), nz([0.05, 0.36, -1]), nz([0.1, 0.42, -1])], E: 46, sky: 9, haze: 0.0008, ev: 0.8, caustics: 0.7,
    // (Each arm has its own width: up, down, left, right.)
    run: { out: [0, 10.4, -41.5, 1 / 11], time: 0.7 }, front: 4.6,
    at(o, e = []) {
      const x = 0.5 * (1 - o), y = 0.35 * (1 - o), w = [0, 1, 2, 3].map((i) => (e[i] ?? 0) * (i < 2 ? 0.42 : 0.34) * o), g = [vg - x + w[0], vg - x + w[1], hh - y + w[2], hh - y + w[3]].map((k) => Math.max(0.05, k));
      const [up, down, left, right] = g, t = (H - hy) / 2, a = (W + 2.3) / 2;
      return { moves: [[0, 0, 0], [vg - up, left - hh, 0], [up - vg, right - hh, 0], [vg - down, hh - left, 0], [down - vg, hh - right, 0]], frac: 0.12 + 0.88 * o * ((up / (vg - x + 1e-3) + down / (vg - x + 1e-3) + left / (hh - y + 1e-3) + right / (hh - y + 1e-3)) / 4),
        portals: [{ c: [0, hy + t, Z - 1.5], u: [up, 0, 0], v: [0, t, 0] }, { c: [0, hy / 2, Z - 1.5], u: [down, 0, 0], v: [0, hy / 2, 0] }, { c: [-a, hy, Z - 1.5], u: [a, 0, 0], v: [0, left, 0] }, { c: [a, hy, Z - 1.5], u: [a, 0, 0], v: [0, right, 0] }] };
    },
    cut, walks: ['ledge-steps', 'low-steps', 'behind-steps', 'ledge-low', 'behind-ledge', 'behind-low'],
    shots: [
      { name: 'steps', label: 'On the steps', a: [1.3, 2.35, 5.4], b: [-0.6, 2.35, 4.4], la: [1.0, 0, -30], lb: [-0.3, 0, -30], period: 76, fov: 50, shift: 0.3, calm: true, hold: [18, 28],
        tall: { a: [0.8, 2.35, 5.6], b: [-0.3, 2.35, 4.6], la: [0.3, 0, -30], lb: [0, 0, -30], fov: 60, shift: 0.2 } },
      { name: 'ledge', label: 'Down the ledge', a: [6.7, 1.95, -1], b: [6.7, 1.95, -14], la: [-2.4, 0, -40], lb: [-3, 0, -40], period: 66, fov: 58, shift: 0.32, hold: [12, 20],
        tall: { la: [0.4, 0, -40], lb: [-0.4, 0, -40], fov: 70, shift: 0.28 } },
      { name: 'low', label: 'Low on the water', a: [0.35, 0.9, -5], b: [0.2, 0.9, -15], la: [0, 0, -40], lb: [0, 0, -40], period: 60, fov: 56, shift: 0.3, hero: true, hold: [12, 18], tall: { fov: 66, shift: 0.24 } },
      { name: 'behind', label: 'Between the piers', a: [-7.2, 1.95, -9], b: [-7.2, 1.95, -18], la: [3, 0, -40], lb: [3.6, 0, -40], period: 58, fov: 62, shift: 0.36, hold: [10, 16],
        tall: { la: [0.2, 0, -40], lb: [0.6, 0, -40], fov: 72, shift: 0.3 } },
    ],
  };
}

/** Baths: great stone blocks standing in still water under a low roof; a blade of light down each. */
function baths(): Room {
  const g = new Geo();
  const X0 = -13, X1 = 13, Z0 = -40, Z1 = 9, H = 7.6, S = MAT.stone;
  // Outer walls.
  g.box(X0 - 1.5, -1, Z0 - 1.5, X0, H + 1, Z1 + 1.5, S); g.box(X1, -1, Z0 - 1.5, X1 + 1.5, H + 1, Z1 + 1.5, S);
  g.box(X0, -1, Z0 - 1.5, X1, H + 1, Z0, S); g.box(X0, -1, Z1, X1, H + 1, Z1 + 1.5, S);
  // The blocks: each as big as a house, standing in the water with channels between them.
  for (const [x0, z0, x1, z1] of [[0.6, -11.5, 7.4, -4], [-10.6, -20, -4.4, -11], [1.2, -31, 8.6, -21.5]]) g.box(x0, -1, z0, x1, H, z1, S);
  // Narrow slits in the roof, one right in front of each block: the low sun comes through as a blade and slashes
  // down across the stone. One more, over the open water between them.
  const D = 0.62, holes: Hole[] = [];
  for (const [x, w, z] of [[0.2, 2.3, -4], [-11.2, 2.1, -11], [1.4, 2.6, -21.5], [-9, 2.6, Z0]]) holes.push([x, z, x + w, z + D]);
  holes.push([-3.4, -8, -2.85, -1]);
  g.slab('y', H, H + 1.3, X0, Z0, X1, Z1, holes, S);
  // Slabs on the roof that slide over the slits.
  holes.forEach((h, i) => (i < 4 ? g.box(h[0] - 0.3, H + 1.32, h[3], h[2] + 0.3, H + 1.7, h[3] + 0.9, S, { group: i + 1, edges: 0 }) : g.box(h[2], H + 1.32, h[1] - 0.3, h[2] + 0.8, H + 1.7, h[3] + 0.3, S, { group: 5, edges: 0 })));
  // A stone ledge along the right wall and steps down into the water where you stand.
  g.box(10.9, -1, Z0, X1, 0.36, Z1, S);
  for (let i = 0; i < 4; i++) g.box(-9, -1, 3.4 + i * 0.6, 2, 0.16 * (i + 1), Z1, S);
  const cut: Cut = { c: [X1 - 0.03, 3.7, -16.6], u: [0, 0, 0.55], v: [0, 3.2, 0], d: nz([-1, -0.2, 0.1]) };
  g.slit(cut);
  return {
    id: 'baths', label: 'Baths', patches: g.p, blocks: g.blocks, pool: { box: [-13, -40, 10.9, 3.4] }, bottom: 0.14,
    path: [nz([-0.98, 1, 0.062]), nz([-0.80, 1, 0.062]), nz([-0.62, 1, 0.062]), nz([-0.42, 1, 0.062])], E: 26, sky: 46, haze: 0.007, ev: 1.75, caustics: 1,
    // (Each blade of light has its own width.)
    run: { axis: [0, 0, -1 / 40, -0.05], time: 0.75, dark: 0.36, k: 0.6 },
    at(o, e = []) {
      const k = holes.map((_, i) => Math.min(0.93, Math.max(0, (1 - o) * 0.86 - (i < 4 ? (e[i] ?? 0) : 0) * 0.42 * Math.sqrt(o)))), z = k.map((q) => -D * q), x = -0.55 * k[4];
      return { moves: [[0, 0, 0], [0, 0, z[0]], [0, 0, z[1]], [0, 0, z[2]], [0, 0, z[3]], [x, 0, 0]], frac: 1 - (k[0] + k[1] + k[2] + k[3]) / 4, portals: holes.map((h, i): Portal => {
        const x1 = i < 4 ? h[2] : h[2] + x, z1 = i < 4 ? h[3] + z[i] : h[3];
        return { c: [(h[0] + x1) / 2, H + 1.3, (h[1] + z1) / 2], u: [(x1 - h[0]) / 2, 0, 0], v: [0, 0, (z1 - h[1]) / 2] };
      }) };
    },
    cut, walks: ['channel-ledge', 'ledge-stone'],
    shots: [
      { name: 'ledge', label: 'Two blades', a: [-6.6, 2.1, 7.4], b: [-5.2, 2.1, 5.6], la: [0.6, 0, -16], lb: [1.0, 0, -16], period: 74, fov: 50, shift: 0.18, calm: true, hold: [16, 26],
        tall: { a: [-5.2, 2.1, 7.6], b: [-4.6, 2.1, 6.0], la: [3.6, 0, -14], lb: [3.9, 0, -14], fov: 62, shift: 0.14 } },
      { name: 'channel', label: 'Down the channel', a: [-1.6, 1.5, 0.5], b: [-1.9, 1.5, -10], la: [-1.4, 0, -30], lb: [-0.6, 0, -34], period: 62, fov: 64, shift: 0.16, hold: [12, 20], tall: { fov: 74, shift: 0.16 } },
      { name: 'stone', label: 'Close on the stone', a: [-2.4, 1.65, 1.6], b: [0.4, 1.65, 1.2], la: [3.4, 0, -6], lb: [3.6, 0, -6], period: 54, fov: 62, shift: 0.3, hold: [10, 16], tall: { fov: 76, shift: 0.32 } },
      { name: 'corner', label: 'Past the corner', a: [9.4, 1.5, 0], b: [9.4, 1.5, -13], la: [2, 0, -26], lb: [0, 0, -27], period: 58, fov: 66, shift: 0.2, hero: true, hold: [10, 16], tall: { a: [9.2, 1.5, 3], b: [9.2, 1.5, -1.5], la: [3.4, 0, -8], lb: [3.8, 0, -10], fov: 76, shift: 0.26 } },
    ],
  };
}

/** Atrium: a stepped hall over water; one long cut in the roof, its light thrown back up the wall off the water. */
function atrium(): Room {
  const g = new Geo();
  const W = 21, H = 27, Z0 = -66, Z1 = 12;
  // Left: terraces, each set back and up, right up to the roof. Right: one sheer wall in tall panels, for the water's light.
  const T = 7;
  for (let k = 0; k < T; k++) g.box(-W - 16, -1, Z0, -W + 9.5 - k * 2.6, 0.4 + (k + 1) * 3.4, Z1);
  g.box(W, -1, Z0 - 2, W + 2, H + 1, Z1 + 2);
  for (let z = Z0; z < Z1; z += 9) g.box(W - 0.5, -1, z, W, H, z + 0.55);
  g.slab('z', Z0 - 2, Z0, -W - 16, -1, W, H + 1, [[-1, 6.9, 6, 22]]);
  g.box(-W, -1, Z0 - 12, W, H, Z0 - 11.5); g.box(-2, -1, Z0 - 12, -1, H, Z0 - 2); g.box(6, -1, Z0 - 12, 7, H, Z0 - 2); g.box(-2, -1, Z0 - 12, 7, 6.9, Z0 - 2);
  g.box(-W - 16, -1, Z1, W + 2, H + 1, Z1 + 2);
  const hx0 = -13.5, hx1 = -7.5, hz0 = Z0 + 4, hz1 = Z1 - 14;
  g.slab('y', H, H + 2.2, -W - 16, Z0 - 13, W + 2, Z1 + 2, [[hx0, hz0, hx1, hz1], [-1, Z0 - 11.5, 6, Z0 - 6]]);
  // The slab that slides across the long cut.
  g.box(hx0 - 6.6, H + 2.24, hz0 - 0.5, hx0, H + 3, hz1 + 0.5, MAT.concrete, { group: 1, edges: 0 });
  // Deep beams across the roof.
  for (let z = Z0 + 6; z < Z1; z += 12) g.box(-W - 10, H - 2.4, z, W, H, z + 1.4);
  // An island with steps, and the stair at the end up to a tall doorway.
  g.box(-4, -1, -33, 6, 0.5, -23, MAT.steps); g.box(-4.6, -1, -33.6, 6.6, 0.33, -22.4, MAT.steps); g.box(-5.2, -1, -34.2, 7.2, 0.16, -21.8, MAT.steps);
  g.stair(-11, 16, 0, -44, 40, 0.1725, 0.46);
  g.box(-11, -1, Z0, 16, 6.9, -62.4, MAT.steps);
  // The ledge where you stand.
  for (let i = 0; i < 4; i++) g.box(-W, -1, 5 + i * 0.7, W, 0.16 * (i + 1), Z1, MAT.steps);
  const cut: Cut = { c: [W - 0.03, 15.5, -25.4], u: [0, 0, 0.65], v: [0, 6.5, 0], d: nz([-1, -0.36, 0.16]) };
  g.slit(cut);
  return {
    id: 'atrium', label: 'Atrium', patches: g.p, blocks: g.blocks, pool: { box: [-11.5, -44, 21, 5] }, bottom: 0.12, caustics: 1.6,
    path: [nz([-0.72, 1, 0.24]), nz([-0.79, 1, 0.14]), nz([-0.86, 1, 0.04]), nz([-0.94, 1, -0.08])], E: 44, sky: 1.3, haze: 0.0007, ev: 0.35, toe: 0.085,
    run: { axis: [0, 0, -1 / 60, -2 / 60], time: 0.9 },
    at(o) {
      const k = 5.2 * (1 - o), x0 = hx0 + k;
      return { moves: [[0, 0, 0], [k, 0, 0]], frac: 1 - k / 6, portals: [{ c: [(x0 + hx1) / 2, H + 2.2, (hz0 + hz1) / 2], u: [(hx1 - x0) / 2, 0, 0], v: [0, 0, (hz1 - hz0) / 2] }, { c: [2.5, H + 2.2, Z0 - 8.75], u: [3.5, 0, 0], v: [0, 0, 2.75] }] };
    },
    cut, walks: ['hall-ripples', 'hall-island', 'hall-terrace', 'island-ripples', 'ripples-terrace', 'island-terrace'],
    shots: [
      { name: 'hall', label: 'Across the hall', a: [-9.5, 2.35, 10.4], b: [-6, 2.35, 9.4], la: [7, 0, -30], lb: [7.6, 0, -30], period: 80, fov: 56, shift: 0.45, calm: true, hold: [18, 28],
        tall: { a: [-2, 2.35, 10], b: [0.6, 2.35, 9.4], la: [5.4, 0, -30], lb: [6, 0, -30], fov: 64, shift: 0.42 } },
      { name: 'ripples', label: 'The ripple wall', a: [3, 1.6, 0], b: [4.5, 1.6, -14], la: [21, 0, -24], lb: [21, 0, -36], period: 66, fov: 64, shift: 0.42, hold: [12, 20], tall: { fov: 74, shift: 0.45 } },
      { name: 'island', label: 'From the island', a: [-1.5, 2.2, -23.6], b: [3, 2.2, -31.6], la: [4.4, 0, -60], lb: [3.2, 0, -64], period: 60, fov: 62, shift: 0.46, hero: true, hold: [12, 18], tall: { fov: 74, shift: 0.5 } },
      { name: 'terrace', label: 'Under the terraces', a: [13, 2.3, 9], b: [15.5, 2.3, 7.8], la: [-9, 0, -30], lb: [-7, 0, -32], period: 62, fov: 60, shift: 0.48, hold: [12, 18], tall: { fov: 72, shift: 0.5 } },
    ],
  };
}

/** Portals: one great half-round arch behind another, standing in water that makes each of them a full circle. */
function portals(): Room {
  const g = new Geo();
  const W = 17, H = 16.5, R = 10.6, th = 3.2, step = 11.5, n = 5, Zend = -(n * step) - 4, D = 2.9;
  const holes: Hole[] = [];
  for (let i = 0; i < n; i++) {
    const z1 = -4 - i * step, z0 = z1 - th;
    g.archWall(z0, z1, -W, W, -1, H, -1.2, 0, R);
    // In the roof, a cut right in front of each wall: the sun washes down its face. The first wall stays dark: a frame.
    if (i) holes.push([-9, z1, 13, z1 + D]);
  }
  // And one before the end wall, so the last circle is a disc of light.
  holes.push([-9, Zend - 12, 13, Zend - 12 + D + 0.7]);
  g.slab('y', H, H + 2, -W - 2, Zend - 14, W + 2, 14, holes);
  holes.forEach((h, i) => g.box(h[0] - 0.4, H + 2.03, h[3], h[2] + 0.4, H + 2.6, h[3] + 3.2, MAT.concrete, { group: i + 1, edges: 0 }));
  g.box(-W - 2, -1, Zend - 14, -W, H, 14); g.box(W, -1, Zend - 14, W + 2, H, 14); g.box(-W, -1, 12, W, H, 14);
  g.box(-W, -1, Zend - 14, W, H, Zend - 12);
  // Ledges down both sides with a door through every wall (a black recess on its face).
  g.box(-W, -1, Zend - 12, -13.4, 0.34, 12, MAT.steps); g.box(12, -1, Zend - 12, W, 0.34, 12, MAT.steps);
  for (let i = 0; i < n; i++) { const z1 = -4 - i * step; for (const x of [13.6, -15.8]) g.quad([x, 0.34, z1 + 0.02], [x + 1.25, 0.34, z1 + 0.02], [x + 1.25, 2.7, z1 + 0.02], [x, 2.7, z1 + 0.02], MAT.dark); }
  for (let i = 0; i < 4; i++) g.box(-W, -1, 6 + i * 0.7, W, 0.16 * (i + 1), 12, MAT.steps);
  const cut: Cut = { c: [W - 0.03, 7, -10.6], u: [0, 0, 0.45], v: [0, 5.8, 0], d: nz([-1, -0.22, -0.16]) };
  g.slit(cut);
  return {
    id: 'portals', label: 'Portals', patches: g.p, blocks: g.blocks, pool: { box: [-13.4, -73.5, 12, 6] }, bottom: 0.1,
    path: [nz([0.58, 1, 0.175]), nz([0.46, 1, 0.175]), nz([0.32, 1, 0.175]), nz([0.16, 1, 0.175])], E: 19, sky: 0.9, haze: 0.004, ev: 0.5, caustics: 1.2,
    run: { axis: [0, 0, -1 / 62, -12.6 / 62], time: 0.75, dark: 0.52, tail: 0.14, k: 0.85, lead: 0 },
    at(o, e = []) { const q = holes.map((_, i) => (1 - Math.min(1, Math.max(0, o + (e[i] ?? 0)))) * 0.8 * D); return { moves: [[0, 0, 0], ...q.map((k): V3 => [0, 0, -k])], frac: 1 - q.reduce((a, k) => a + k, 0) / 5 / D, portals: holes.map((h, i): Portal => ({ c: [(h[0] + h[2]) / 2, H + 2, (h[1] + h[3] - q[i]) / 2], u: [(h[2] - h[0]) / 2, 0, 0], v: [0, 0, (h[3] - q[i] - h[1]) / 2] })) }; },
    cut, walks: ['axis-through', 'axis-side', 'axis-face', 'side-through', 'face-through', 'face-side'],
    shots: [
      { name: 'axis', label: 'On the axis', a: [0.2, 2.2, 9.6], b: [-1.2, 2.2, 5.6], la: [-0.9, 0, -30], lb: [-1.2, 0, -30], period: 84, fov: 56, shift: 0.24, calm: true, hold: [18, 28],
        tall: { a: [-0.8, 2.2, 9.2], b: [-1.2, 2.2, 6], la: [-1.2, 0, -30], lb: [-1.2, 0, -30], fov: 70, shift: 0.24 } },
      { name: 'through', label: 'Through the arches', a: [-3.4, 1.6, 1], b: [-2.2, 1.6, -24], la: [-0.6, 0, -40], lb: [-1, 0, -52], period: 96, fov: 64, shift: 0.24, hold: [14, 24], tall: { fov: 76, shift: 0.26 } },
      { name: 'side', label: 'From the side', a: [8.4, 1.6, -10.4], b: [7.4, 1.6, -12.6], la: [-6, 0, -30], lb: [-5, 0, -30], period: 56, fov: 68, shift: 0.3, hold: [10, 16], tall: { la: [-2, 0, -30], lb: [-1.6, 0, -30], fov: 78, shift: 0.34 } },
      { name: 'face', label: 'Under the wash', a: [-6.5, 1.5, -20.4], b: [-3.2, 1.5, -20.6], la: [0.5, 0, -44], lb: [-0.4, 0, -44], period: 54, fov: 78, shift: 0.52, hero: true, hold: [10, 16], tall: { fov: 82, shift: 0.52 } },
    ],
  };
}

/** Stair: a flight between two enormous walls, up to one tall door of light. */
function stair(): Room {
  const g = new Geo();
  const W = 5.6, n = 88, h = 0.17, d = 0.4, Z = -6, top = n * h, zt = Z - n * d, hw = 1.7, DH = 9.4;
  g.stair(-W, W, 0, Z, n, h, d);
  g.box(-W, 0, zt - 7, W, top, zt, MAT.steps);
  // Sheer walls; higher up they step in, in time with the flight.
  for (const s of [-1, 1]) {
    const bx = (a: number, b: number, y0: number, z0: number, y1: number, z1: number): void => g.box(Math.min(s * a, s * b), y0, z0, Math.max(s * a, s * b), y1, z1);
    bx(W, W + 2.5, -1, zt - 9, 44, 12);
    for (let i = 0; i < 6; i++) bx(W - 0.4, W, i * 6 * (h / d) + 7.5, zt - 9, 44, Z + 5 - i * 6);
  }
  // The roof steps up with the flight.
  for (let i = 0; i < 8; i++) { const z1 = 12 - i * 6.4, y = 10.5 + i * 2.35; g.box(-W - 2.5, y, z1 - 6.4, W + 2.5, y + 4.2, z1 + 0.01); }
  g.box(-W - 2.5, 27, zt - 9, W + 2.5, 32, zt + 6);
  // The end wall: one tall door of light, with two leaves that slide shut behind it.
  g.slab('z', zt - 8.6, zt - 7, -W - 2.5, 0, W + 2.5, 44, [[-hw, top, hw, top + DH]]);
  g.box(-hw - 2.6, top - 0.5, zt - 9.1, -hw, top + DH + 0.5, zt - 8.63, MAT.concrete, { group: 1, edges: 0 });
  g.box(hw, top - 0.5, zt - 9.1, hw + 2.6, top + DH + 0.5, zt - 8.63, MAT.concrete, { group: 2, edges: 0 });
  g.box(-W - 2.5, -1, 11, W + 2.5, 14, 12.5);
  for (let i = 0; i < 3; i++) g.box(-W, -1, 4.6 + i * 0.7, W, 0.16 * (i + 1), 12, MAT.steps);
  const cut: Cut = { c: [W - 0.42, 13.4, -20.6], u: [0, 0, 0.42], v: [0, 4.6, 0], d: nz([-1, -0.62, -0.5]) };
  g.slit(cut);
  return {
    id: 'stair', label: 'Stair', patches: g.p, blocks: g.blocks, pool: { box: [-5.6, -6, 5.6, 4.6] }, bottom: 0.1, caustics: 0,
    path: [nz([-0.06, 0.41, -1]), nz([-0.03, 0.45, -1]), nz([0, 0.49, -1]), nz([0.04, 0.54, -1])], E: 46, sky: 13, haze: 0.0010, ev: 0.8,
    run: { axis: [0, 0, -1 / 36, -5 / 36], place: true, time: 0.8 }, front: 4.6, flows: top,
    at(o) { const k = 1.52 * (1 - o); return { moves: [[0, 0, 0], [k, 0, 0], [-k, 0, 0]], frac: 1 - k / hw, portals: [{ c: [0, top + DH / 2, zt - 8.6], u: [hw - k, 0, 0], v: [0, DH / 2, 0] }] }; },
    cut, walks: ['climb-foot', 'foot-water', 'climb-water'],
    shots: [
      { name: 'foot', label: 'At the foot', a: [1.1, 2.1, 3.4], b: [-0.9, 2.1, 2.2], la: [0.3, 0, -30], lb: [-0.2, 0, -30], period: 76, fov: 58, shift: 0.7, calm: true, hold: [18, 28],
        tall: { a: [0.5, 2.1, 8.6], b: [-0.3, 2.1, 7.4], la: [0.1, 0, -30], lb: [0, 0, -30], fov: 66, shift: 0.5 } },
      { name: 'climb', label: 'Climbing', a: [1.2, 4.05, -10.8], b: [0.7, 9.15, -22.8], la: [0.1, 0, -50], lb: [0, 0, -50], period: 72, fov: 58, shift: 0.52, hold: [14, 22], tall: { fov: 68, shift: 0.5 } },
      { name: 'water', label: 'Low by the water', a: [-3.6, 0.95, 3.6], b: [-3.2, 0.95, 0.4], la: [1.6, 0, -24], lb: [1.4, 0, -24], period: 60, fov: 70, shift: 0.62, hero: true, hold: [12, 18], tall: { la: [0, 0, -24], lb: [0, 0, -24], fov: 78, shift: 0.55 } },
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
