/**
 * Oculus (1.3): a room's patches → vertices, with their place in the room's light maps (scripts/oculus/bake.mjs).
 *
 *   place 3 · normal 3 (into the room) · tangent 3 + side 1 · texture 2 (metres) · light map 2 · free corners 4 · material, mover 2
 *
 * Faces nobody can see from inside (the bake's rays never found them) come last in the index list: they still cast
 * shadows, but are never drawn.
 */
import { flatNormal, MAT, patchSize, roomHash, type Patch, type Room, type V3 } from './oculus-rooms';

export const STRIDE = 20;
export interface Charts { hash: number; size: number; used: number; /** What 1.0 stands for, per light: sky, cut, sun at four places. */ top: number[]; at(i: number): { side: number; x: number; y: number; w: number; h: number; b: [number, number, number, number] } }
export interface RoomMesh { verts: Float32Array; index: Uint32Array; /** How many of the indices can be seen. */ seen: number }

/** The bake's own notes on a room (see bake.js: 40 bytes, then 18 a patch). */
export function readCharts(b64: string): Charts {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const d = new DataView(u.buffer);
  return {
    hash: d.getUint32(0, true), size: d.getUint16(8, true), used: d.getUint16(10, true), top: [0, 1, 2, 3, 4, 5].map((i) => d.getFloat32(16 + i * 4, true)),
    at(i) { const g = (k: number): number => d.getUint16(40 + i * 18 + k * 2, true); return { side: [0, 1, -1][g(0)] ?? 0, x: g(1), y: g(2), w: g(3), h: g(4), b: [g(5) / 65535, g(6) / 65535, g(7) / 65535, g(8) / 65535] }; },
  };
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const nz = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** No free corner: far away. */
const FAR = 1e3;

export function buildMesh(r: Room, ch: Charts): RoomMesh {
  if (ch.hash !== roomHash(r)) console.warn(`oculus: ${r.id}'s light maps are from another version of the room (run scripts/oculus/bake.mjs)`);
  const v: number[] = [], front: number[] = [], back: number[] = [];
  const put = (p: V3, n: V3, t: V3, w: number, uv: [number, number], lm: [number, number], e: number[], m: number, g: number): number => { v.push(...p, ...n, ...t, w, ...uv, ...lm, ...e, m, g); return v.length / STRIDE - 1; };
  r.patches.forEach((p, i) => {
    const c = ch.at(i), glow = p.mat === MAT.cut || p.mat === MAT.dark, list = c.side || glow ? front : back, side = c.side || 1;
    // (u, v) on the patch → the map: a chart's outer texels sit on its patch's edges.
    const lm = (x: number, y: number): [number, number] => (c.side ? [(c.x + 0.5 + ((x - c.b[0]) / Math.max(1e-6, c.b[1] - c.b[0])) * (c.w - 1)) / ch.size, (c.y + 0.5 + ((y - c.b[2]) / Math.max(1e-6, c.b[3] - c.b[2])) * (c.h - 1)) / ch.used] : [0, 0]);
    if (p.curved || p.a.length > 2) strip(p, side, lm, list);
    else flat(p, side, lm, list);
  });

  // A corner another block meets or carries on from isn't one: nothing there is worn, and no sun gets in behind it.
  function free(a: V3, b: V3, out: V3, n: V3, group: number): boolean {
    let ok = 0;
    for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const at = (d: number): V3 => [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k + out[j] * 0.03 + n[j] * d) as V3;
      if (![at(0.012), at(-0.03)].some((q) => r.blocks.some((c) => (!c[6] || c[6] === group) && [0, 1, 2].every((j) => q[j] > c[j] && q[j] < c[j + 3])))) ok++;
    }
    return ok > 2;
  }
  function flat(p: Patch, side: number, lm: (x: number, y: number) => [number, number], list: number[]): void {
    const n0 = flatNormal(p), n: V3 = [n0[0] * side, n0[1] * side, n0[2] * side];
    let q: { p: V3; u: number; v: number }[] = [{ p: p.a[0], u: 0, v: 0 }, { p: p.a[1], u: 1, v: 0 }, { p: p.b[1], u: 1, v: 1 }, { p: p.b[0], u: 0, v: 1 }];
    let e = p.edges;
    // On walls the texture's u runs along the ground, so boards and joints stay level.
    if (Math.abs(nz(sub(q[1].p, q[0].p))[1]) > 0.7) { q = [q[0], q[3], q[2], q[1]]; e = ((e & 3) << 2) | ((e & 12) >> 2); }
    const t = nz(sub(q[1].p, q[0].p)), b = nz(sub(q[3].p, q[0].p)), w = dot(cross(n, t), b) < 0 ? -1 : 1, W = len(sub(q[1].p, q[0].p)), H = len(sub(q[3].p, q[0].p));
    if (e) {
      const no = (d: V3): V3 => [-d[0], -d[1], -d[2]];
      [[1, 0, 3, no(t)], [2, 1, 2, t], [4, 0, 1, no(b)], [8, 3, 2, b]].forEach(([bit, i, j, o]) => { if (e & (bit as number) && !free(q[i as number].p, q[j as number].p, o as V3, n, p.group)) e &= ~(bit as number); });
    }
    // Texture places come from the world, so neighbouring blocks share their joints.
    const ids = q.map((k, i) => {
      const x = i === 1 || i === 2 ? 1 : 0, y = i > 1 ? 1 : 0;
      return put(k.p, n, t, w, [dot(k.p, t), dot(k.p, b)], lm(k.u, k.v), [e & 1 ? x * W : FAR, e & 2 ? (1 - x) * W : FAR, e & 4 ? y * H : FAR, e & 8 ? (1 - y) * H : FAR], p.mat, p.group);
    });
    list.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
  function strip(p: Patch, side: number, lm: (x: number, y: number) => [number, number], list: number[]): void {
    const m = p.a.length - 1, [W] = patchSize(p), n0 = flatNormal(p);
    let arc = 0; const first = v.length / STRIDE, mid = (i: number): V3 => [(p.a[i][0] + p.b[i][0]) / 2, (p.a[i][1] + p.b[i][1]) / 2, (p.a[i][2] + p.b[i][2]) / 2];
    let total = 0; for (let i = 1; i <= m; i++) total += len(sub(mid(i), mid(i - 1)));
    // A closed ring's texture meets itself: a whole number of repeats round it.
    const ring = p.curved && len(sub(p.a[0], p.a[m])) < 1e-4, k = ring ? (Math.max(1, Math.round(total / 24)) * 24) / total : 1;
    const rise = Math.abs(p.b[0][1] - p.a[0][1]) > 0.5 * len(sub(p.b[0], p.a[0]));
    for (let i = 0; i <= m; i++) {
      if (i) arc += len(sub(mid(i), mid(i - 1)));
      const nn = p.n ? p.n[i] : n0, n: V3 = [nn[0] * side, nn[1] * side, nn[2] * side];
      const lo = p.a[Math.max(0, i - 1)], hi = p.a[Math.min(m, i + 1)], lo2 = p.b[Math.max(0, i - 1)], hi2 = p.b[Math.min(m, i + 1)];
      const t = nz(len(sub(hi, lo)) > 1e-5 ? sub(hi, lo) : sub(hi2, lo2)), d = sub(p.b[i], p.a[i]), H = len(d), w = dot(cross(n, t), d) < 0 ? -1 : 1, x = i / m;
      const uv = (q: V3, end: number): [number, number] => (p.curved ? [arc * k, rise ? q[1] : Math.hypot(q[0], q[2]) || end * H] : [q[0], q[1]]);
      const e = p.edges, E = (y: number): number[] => [e & 1 ? arc : FAR, e & 2 ? W - arc : FAR, e & 4 ? y * H : FAR, e & 8 ? (1 - y) * H : FAR];
      put(p.a[i], n, t, w, uv(p.a[i], 0), lm(x, 0), E(0), p.mat, p.group); put(p.b[i], n, t, w, uv(p.b[i], 1), lm(x, 1), E(1), p.mat, p.group);
    }
    for (let i = 0; i < m; i++) { const a = first + i * 2; list.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  }
  return { verts: new Float32Array(v), index: Uint32Array.from([...front, ...back]), seen: front.length };
}
