/**
 * Oculus (1.3): the rooms, as plain geometry. Metres, y up, still water at y = 0.
 *
 * Every room is closed: a floor, walls and a roof with thickness, so the only light inside is what comes through its
 * openings. Built from boxes, stairs, turned profiles (drums, domes) and walls with arches cut through them.
 * Used by the blockout stills (scripts/oculus/blockout.mjs) and meant to be reused by the light bake.
 *
 *   room.tris     Float32Array, 9 numbers a triangle;  room.mats: a material a triangle (MAT)
 *   room.quads    the same surfaces as four-cornered patches [a, b, c, d, mat], for cutting finer
 *   room.sun      { dir: toward the sun, E: irradiance }
 *   room.sky      radiance of the sky seen through the openings
 *   room.portals  the openings, for sampling sky light: { c, u, v, disc } (centre, half axes, round or square)
 *   room.water    false: a wet polished floor instead of standing water
 *   room.pool     where the water is: { r } round, or { box: [x0, z0, x1, z1] }
 *   room.cams     { wide, tall }: eye, target, vertical lens (deg), shift (a view camera's rise: verticals stay vertical)
 */
export const MAT = { concrete: 0, stone: 1, dark: 2, steps: 3 };

class Geo {
  constructor() { this.t = []; this.m = []; this.q = []; }
  tri(a, b, c, mat = 0) { this.t.push(...a, ...b, ...c); this.m.push(mat); }
  quad(a, b, c, d, mat = 0) { this.q.push([a, b, c, d, mat]); this.tri(a, b, c, mat); this.tri(a, c, d, mat); }
  /** An axis-aligned block. */
  box(x0, y0, z0, x1, y1, z1, mat = 0) {
    const p = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    for (const [a, b, c, d] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) this.quad(p(a), p(b), p(c), p(d), mat);
  }
  /** A slab across a rectangle with rectangular holes: axis 'x' | 'y' | 'z' is its thin direction (from t0 to t1). */
  slab(axis, t0, t1, u0, v0, u1, v1, holes = [], mat = 0) {
    // Cut into a grid by every hole's edges; keep the cells outside the holes.
    const us = [...new Set([u0, u1, ...holes.flatMap((h) => [h[0], h[2]])])].filter((x) => x >= u0 && x <= u1).sort((a, b) => a - b);
    const vs = [...new Set([v0, v1, ...holes.flatMap((h) => [h[1], h[3]])])].filter((x) => x >= v0 && x <= v1).sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
      if (holes.some((h) => cu > h[0] && cu < h[2] && cv > h[1] && cv < h[3])) continue;
      if (axis === 'x') this.box(t0, us[i], vs[j], t1, us[i + 1], vs[j + 1], mat);       // u = y, v = z
      else if (axis === 'y') this.box(us[i], t0, vs[j], us[i + 1], t1, vs[j + 1], mat);  // u = x, v = z
      else this.box(us[i], vs[j], t0, us[i + 1], vs[j + 1], t1, mat);                    // u = x, v = y
    }
  }
  /** Turn a profile [(r, y) …] round the y axis between two angles. */
  turn(profile, a0 = 0, a1 = Math.PI * 2, n = 96, mat = 0) {
    for (let i = 0; i < n; i++) {
      const p = a0 + ((a1 - a0) * i) / n, q = a0 + ((a1 - a0) * (i + 1)) / n;
      for (let k = 0; k + 1 < profile.length; k++) {
        const [r0, y0] = profile[k], [r1, y1] = profile[k + 1];
        this.quad([r0 * Math.cos(p), y0, r0 * Math.sin(p)], [r0 * Math.cos(q), y0, r0 * Math.sin(q)], [r1 * Math.cos(q), y1, r1 * Math.sin(q)], [r1 * Math.cos(p), y1, r1 * Math.sin(p)], mat);
      }
    }
  }
  /** A wall across x (thickness z0..z1) with a round arch cut through it: centre cx, springing at ys, radius r. */
  archWall(z0, z1, x0, x1, y0, y1, cx, ys, r, mat = 0, n = 72) {
    const arc = (i) => { const a = Math.PI - (Math.PI * i) / n; return [cx + r * Math.cos(a), ys + r * Math.sin(a)]; };
    this.box(x0, y0, z0, cx - r, y1, z1, mat); this.box(cx + r, y0, z0, x1, y1, z1, mat);
    for (let i = 0; i < n; i++) {
      const [ax, ay] = arc(i), [bx, by] = arc(i + 1);
      for (const z of [z0, z1]) this.quad([ax, ay, z], [bx, by, z], [bx, y1, z], [ax, y1, z], mat);
      this.quad([ax, ay, z0], [ax, ay, z1], [bx, by, z1], [bx, by, z0], mat);
    }
  }
  /** Steps rising along -z from z0: n steps of height h and depth d, solid underneath, x0..x1. */
  stair(x0, x1, y0, z0, n, h, d, mat = MAT.steps) { for (let i = 0; i < n; i++) this.box(x0, y0 - 0.3, z0 - (i + 1) * d, x1, y0 + (i + 1) * h, z0 - i * d, mat); }
  done() { return { tris: new Float32Array(this.t), mats: Uint8Array.from(this.m), quads: this.q }; }
}
const nz = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

/** Oculus: a great drum under a stepped dome with one round opening; the sun's disc on the far wall and the water. */
function oculus() {
  const g = new Geo();
  const R = 24, H = 12, TOP = 23.5, OR = 4.6, N = 16;
  // The wall: sixteen deep, tall niches between piers.
  const seg = (Math.PI * 2) / N, nicheHalf = seg * 0.3, back = R + 3.6, nh = 9.4;
  for (let i = 0; i < N; i++) {
    const a = i * seg;   // a niche centred on a
    g.turn([[R, 0], [R, H]], a + nicheHalf, a + seg - nicheHalf, 6);
    const ns = 6;
    g.turn([[R, nh], [R, H]], a - nicheHalf, a + nicheHalf, ns);
    g.turn([[back, 0.4], [back, nh], [R, nh]], a - nicheHalf, a + nicheHalf, ns);
    g.turn([[R, 0.4], [back, 0.4]], a - nicheHalf, a + nicheHalf, ns);
    for (const s of [-1, 1]) {
      const c = Math.cos(a + s * nicheHalf), n = Math.sin(a + s * nicheHalf);
      g.quad([R * c, 0, R * n], [back * c, 0, back * n], [back * c, nh, back * n], [R * c, nh, R * n]);
    }
    // A door at the back of some niches: a person's height in a wall five storeys tall.
    if ([10, 12, 14].includes(i)) {
      const o = back - 0.03, dw = 0.62, dh = 2.35, c = Math.cos(a), n = Math.sin(a);
      const P = (t, y) => [o * c - t * n, y, o * n + t * c];
      g.quad(P(-dw, 0.4), P(dw, 0.4), P(dw, 0.4 + dh), P(-dw, 0.4 + dh), MAT.dark);
    }
  }
  // The dome steps in, ring by ring, to the opening.
  const prof = [[R, H], [R - 0.9, H], [R - 0.9, H + 0.7]];
  const K = 7;
  for (let k = 1; k <= K; k++) {
    const f = k / K, r = R - 0.9 - (R - 0.9 - OR - 0.9) * f, y = H + 0.7 + (TOP - H - 0.7) * Math.sin(f * Math.PI * 0.5);
    prof.push([r, prof[prof.length - 1][1]], [r, y]);
  }
  prof.push([OR, TOP], [OR, TOP + 1.8]);
  g.turn(prof, 0, Math.PI * 2, 128);
  g.turn([[OR, TOP + 1.8], [R + 8, TOP + 1.8], [R + 8, -1]], 0, Math.PI * 2, 48);
  // The floor: a dry walk round the wall, three broad steps down into the pool.
  g.turn([[R + 4, 0.42], [21.2, 0.42], [21.2, 0.28], [20.4, 0.28], [20.4, 0.14], [19.6, 0.14], [19.6, -0.4]], 0, Math.PI * 2, 128, MAT.steps);
  return {
    id: 'oculus', label: 'Oculus', ...g.done(), water: true, pool: { r: 19.6 }, bottom: 0.05,
    sun: { dir: nz([0.60, 0.86, 0.60]), E: 40 }, sky: 2.6, haze: 0.006, ev: 0.6,
    portals: [{ c: [0, TOP + 1.8, 0], u: [OR, 0, 0], v: [0, 0, OR], disc: true }],
    cams: { wide: { eye: [3.5, 2.1, 22.6], target: [-1.2, 2.1, -10], fov: 72, shift: 0.52 }, tall: { eye: [3.0, 2.1, 22.8], target: [-2.2, 2.1, -10], fov: 74, shift: 0.55 } },
  };
}

/** Cross: a dark hall whose end wall is four slabs that don't touch; the light between them. */
function cross() {
  const g = new Geo();
  const W = 8, H = 17, Z = -40, B = 10, vg = 0.42, hy0 = 10.1, hy1 = 10.7;
  g.slab('z', Z - 1.5, Z, -W - 2.4, -1, W + 2.4, H + 1, [[-vg, -1, vg, H + 1], [-W - 2.4, hy0, W + 2.4, hy1]]);
  g.slab('y', H, H + 1.6, -W - 4, Z - 1.6, W + 4, B + 2);
  g.slab('z', B, B + 1.5, -W - 4, -1, W + 4, H + 1);
  // Side walls: deep bays between blade piers.
  for (const s of [-1, 1]) {
    const x0 = s * (W + 2.4), x1 = s * (W + 4);
    g.box(Math.min(x0, x1), -1, Z - 1.6, Math.max(x0, x1), H + 1, B + 1.5);
    for (let z = Z + 5; z < B; z += 7.2) g.box(Math.min(s * W, x0), -1, z, Math.max(s * W, x0), H, z + 1.3);
    // A low ledge the length of the hall, two steps above the water, with a bench.
    const e0 = s * 5.6;
    g.box(Math.min(e0, x0), -1, Z, Math.max(e0, x0), 0.34, B, MAT.steps);
    g.box(Math.min(e0 - s * 0.45, e0), -1, Z, Math.max(e0 - s * 0.45, e0), 0.17, B, MAT.steps);
  }
  // Ceiling beams, one over each pair of piers.
  for (let z = Z + 5; z < B; z += 7.2) g.box(-W - 2.4, H - 1.3, z, W + 2.4, H, z + 1.3);
  // Broad steps down to the water where you stand.
  for (let i = 0; i < 5; i++) g.box(-5.6, -1, 1.2 + i * 0.75, 5.6, 0.17 * (i + 1), B, MAT.steps);
  return {
    id: 'cross', label: 'Cross', ...g.done(), water: true, pool: { box: [-5.15, -40, 5.15, 1.2] }, bottom: 0.04,
    sun: { dir: nz([0.014, 0.33, -1]), E: 46 }, sky: 9, haze: 0.0008, ev: 0.8,
    portals: [{ c: [0, H / 2, Z - 1.5], u: [vg, 0, 0], v: [0, H / 2, 0] }, { c: [0, (hy0 + hy1) / 2, Z - 1.5], u: [W + 2.3, 0, 0], v: [0, (hy1 - hy0) / 2, 0] }],
    cams: { wide: { eye: [1.3, 2.35, 5.2], target: [1.0, 2.35, -30], fov: 50, shift: 0.3 }, tall: { eye: [0.8, 2.35, 5.6], target: [0.3, 2.35, -30], fov: 60, shift: 0.2 } },
  };
}

/** Baths: great stone blocks standing in still water under a low roof; a blade of light down each. */
function baths() {
  const g = new Geo();
  const X0 = -13, X1 = 13, Z0 = -40, Z1 = 9, H = 7.6, gp = 0.16;
  // Outer walls.
  g.box(X0 - 1.5, -1, Z0 - 1.5, X0, H + 1, Z1 + 1.5, MAT.stone); g.box(X1, -1, Z0 - 1.5, X1 + 1.5, H + 1, Z1 + 1.5, MAT.stone);
  g.slab('z', Z0 - 1.5, Z0, X0, -1, X1, H + 1, [], MAT.stone);
  g.box(X0, -1, Z0 - 4.5, X1, H, Z0 - 4.2, MAT.dark); g.box(X0, -1, Z1, X1, H + 1, Z1 + 1.5, MAT.stone);
  // The blocks: each as big as a house, standing in the water with channels between them.
  const blocks = [[0.6, -11.5, 7.4, -4], [-10.6, -20, -4.4, -11], [1.2, -31, 8.6, -21.5]];
  for (const [x0, z0, x1, z1] of blocks) g.box(x0, -1, z0, x1, H, z1, MAT.stone);
  // Narrow slits in the roof, one right in front of each block: the low sun comes through as a blade and slashes
  // down across the stone.
  const holes = [];
  for (const [x, w, z] of [[0.2, 2.3, -4], [-11.2, 2.1, -11], [1.4, 2.6, -21.5], [-9, 2.6, Z0]]) holes.push([x, z, x + w, z + 0.55]);
  // One more, over the open water between them.
  holes.push([-3.4, -8, -2.9, -1]);
  g.slab('y', H, H + 1.3, X0, Z0, X1, Z1, holes, MAT.stone);
  // A stone ledge along the right wall and steps down into the water where you stand.
  g.box(10.9, -1, Z0, X1, 0.36, Z1, MAT.stone);
  for (let i = 0; i < 4; i++) g.box(-9, -1, 3.4 + i * 0.6, 2, 0.16 * (i + 1), Z1, MAT.stone);
  return {
    id: 'baths', label: 'Baths', ...g.done(), water: true, pool: { box: [-13, -40, 10.9, 3.4] }, bottom: 0.05,
    sun: { dir: nz([-0.72, 1, 0.062]), E: 26 }, sky: 46, haze: 0.007, ev: 1.75,
    portals: holes.map((h) => ({ c: [(h[0] + h[2]) / 2, H + 1.3, (h[1] + h[3]) / 2], u: [(h[2] - h[0]) / 2, 0, 0], v: [0, 0, (h[3] - h[1]) / 2] })),
    cams: { wide: { eye: [-6.6, 2.1, 7.6], target: [0.6, 2.1, -16], fov: 50, shift: 0.18 }, tall: { eye: [-5.2, 2.1, 7.8], target: [3.6, 2.1, -14], fov: 62, shift: 0.14 } },
  };
}

/** Atrium: a stepped hall over water; one long cut in the roof, its light thrown back up the wall off the water. */
function atrium() {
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
  g.slab('y', H, H + 2.2, -W - 16, Z0 - 13, W + 2, Z1 + 2, [[-13.5, Z0 + 4, -7.5, Z1 - 14], [-1, Z0 - 11.5, 6, Z0 - 6]]);
  // Deep beams across the roof.
  for (let z = Z0 + 6; z < Z1; z += 12) g.box(-W - 10, H - 2.4, z, W, H, z + 1.4);
  // An island with steps, and the stair at the end up to a tall doorway.
  g.box(-4, -1, -33, 6, 0.5, -23, MAT.steps); g.box(-4.6, -1, -33.6, 6.6, 0.33, -22.4, MAT.steps); g.box(-5.2, -1, -34.2, 7.2, 0.16, -21.8, MAT.steps);
  g.stair(-11, 16, 0, -44, 40, 0.1725, 0.46);
  g.box(-11, -1, Z0, 16, 6.9, -62.4, MAT.steps);
  // The ledge where you stand.
  for (let i = 0; i < 4; i++) g.box(-W, -1, 5 + i * 0.7, W, 0.16 * (i + 1), Z1, MAT.steps);
  return {
    id: 'atrium', label: 'Atrium', ...g.done(), water: true, pool: { box: [-11.5, -44, 21, 5] }, bottom: 0.05, caustics: 1.6,
    sun: { dir: nz([-0.82, 1, 0.1]), E: 44 }, sky: 1.3, haze: 0.0017, ev: 0.45,
    portals: [{ c: [-10.5, H + 2.2, (Z0 + 4 + Z1 - 14) / 2], u: [3, 0, 0], v: [0, 0, (Z1 - 14 - Z0 - 4) / 2] }, { c: [2.5, H + 2.2, Z0 - 8.75], u: [3.5, 0, 0], v: [0, 0, 2.75] }],
    cams: { wide: { eye: [-9.5, 2.35, 10.6], target: [7, 2.35, -30], fov: 56, shift: 0.45 }, tall: { eye: [-2, 2.35, 10], target: [5.4, 2.35, -30], fov: 64, shift: 0.42 } },
  };
}

/** Portals: one great half-round arch behind another, standing in water that makes each of them a full circle. */
function portals() {
  const g = new Geo();
  const W = 17, H = 16.5, R = 10.6, th = 3.2, step = 11.5, n = 5, Zend = -(n * step) - 4;
  const holes = [], ports = [];
  for (let i = 0; i < n; i++) {
    const z1 = -4 - i * step, z0 = z1 - th;
    g.archWall(z0, z1, -W, W, -1, H, -1.2, 0, R);
    // In the roof, a cut right in front of each wall: the sun washes down its face.
    if (i) holes.push([-9, z1, 13, z1 + 2.6]);   // the first wall stays dark: a frame
  }
  g.slab('y', H, H + 2, -W - 2, Zend - 14, W + 2, 14, holes);
  g.box(-W - 2, -1, Zend - 14, -W, H, 14); g.box(W, -1, Zend - 14, W + 2, H, 14); g.box(-W, -1, 12, W, H, 14);
  g.box(-W, -1, Zend - 14, W, H, Zend - 12);
  // Ledges down both sides with a door through every wall (a black recess on its face).
  g.box(-W, -1, Zend - 12, -13.4, 0.34, 12, MAT.steps); g.box(12, -1, Zend - 12, W, 0.34, 12, MAT.steps);
  for (let i = 0; i < n; i++) { const z1 = -4 - i * step; for (const x of [13.6, -15.8]) g.quad([x, 0.34, z1 + 0.02], [x + 1.25, 0.34, z1 + 0.02], [x + 1.25, 2.7, z1 + 0.02], [x, 2.7, z1 + 0.02], MAT.dark); }
  for (let i = 0; i < 4; i++) g.box(-W, -1, 6 + i * 0.7, W, 0.16 * (i + 1), 12, MAT.steps);
  for (const h of holes) ports.push({ c: [(h[0] + h[2]) / 2, H + 2, (h[1] + h[3]) / 2], u: [(h[2] - h[0]) / 2, 0, 0], v: [0, 0, (h[3] - h[1]) / 2] });
  return {
    id: 'portals', label: 'Portals', ...g.done(), water: true, pool: { box: [-13.4, -73.5, 12, 6] }, bottom: 0.04,
    sun: { dir: nz([0.42, 1, 0.17]), E: 26 }, sky: 0.9, haze: 0.004, ev: 0.5, portals: ports,
    cams: { wide: { eye: [0.2, 2.2, 9.6], target: [-0.9, 2.2, -30], fov: 56, shift: 0.24 }, tall: { eye: [-0.8, 2.2, 8.8], target: [-1.2, 2.2, -30], fov: 70, shift: 0.24 } },
  };
}

/** Stair: a flight between two enormous walls, up to one tall door of light. */
function stair() {
  const g = new Geo();
  const W = 5.6, n = 88, h = 0.17, d = 0.4, Z = -6, top = n * h, zt = Z - n * d;
  g.stair(-W, W, 0, Z, n, h, d);
  g.box(-W, 0, zt - 7, W, top, zt, MAT.steps);
  // Sheer walls; higher up they step in, in time with the flight.
  for (const s of [-1, 1]) {
    const bx = (a, b, ...r) => g.box(Math.min(s * a, s * b), r[0], r[1], Math.max(s * a, s * b), r[2], r[3]);
    bx(W, W + 2.5, -1, zt - 9, 44, 12);
    for (let i = 0; i < 6; i++) bx(W - 0.4, W, i * 6 * (h / d) + 7.5, zt - 9, 44, Z + 5 - i * 6);
  }
  // The roof steps up with the flight.
  for (let i = 0; i < 8; i++) { const z1 = 12 - i * 6.4, y = 10.5 + i * 2.35; g.box(-W - 2.5, y, z1 - 6.4, W + 2.5, y + 4.2, z1 + 0.01); }
  g.box(-W - 2.5, 27, zt - 9, W + 2.5, 32, zt + 6);
  // The end wall: one tall door of light.
  g.slab('z', zt - 8.6, zt - 7, -W - 2.5, 0, W + 2.5, 44, [[-1.7, top, 1.7, top + 9.4]]);
  g.box(-W - 2.5, -1, 11, W + 2.5, 14, 12.5);
  for (let i = 0; i < 3; i++) g.box(-W, -1, 4.6 + i * 0.7, W, 0.16 * (i + 1), 12, MAT.steps);
  return {
    id: 'stair', label: 'Stair', ...g.done(), water: true, pool: { box: [-5.6, -6, 5.6, 4.6] }, bottom: 0.04,
    sun: { dir: nz([-0.012, 0.475, -1]), E: 46 }, sky: 15, haze: 0.0016, caustics: 0, ev: 0.8,
    portals: [{ c: [0, top + 4.7, zt - 8.6], u: [1.7, 0, 0], v: [0, 4.7, 0] }],
    cams: { wide: { eye: [1.1, 2.1, 3.2], target: [0.3, 2.1, -30], fov: 58, shift: 0.7 }, tall: { eye: [0.5, 2.1, 9], target: [0.1, 2.1, -30], fov: 66, shift: 0.5 } },
  };
}

export const ROOMS = { oculus, cross, baths, atrium, portals, stair };

/** A bounding volume hierarchy, flattened depth first with skip links (no stack in the shader). */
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
  return { nodes: N, tris: T, count: nodes.length };
}
