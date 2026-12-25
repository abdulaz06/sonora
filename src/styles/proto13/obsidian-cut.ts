/**
 * Obsidian (1.3, D144): the stone, and how it is cut.
 *
 * A standing stone (the space inside a dozen and a half planes) is cut in eight by three planes through its middle, square to each other, so
 * that either half can turn on the other like a puzzle's; each eighth is broken into pieces whose seams all run through the middle too. So
 * light from the heart finds a straight way out of every crack that opens, and no piece ever goes through another, however far it is pushed
 * along its own line. A small space is left in the middle for the heart; the longest pieces are broken once more, across.
 *
 * Each piece keeps its planes (the shader looks along rays through them) and gets a mesh with every edge worn a little round: that is where the light catches.
 */
import type { Vec3 } from '../../engine/math';

export interface Face { n: Vec3; d: number; /** Which cut made it: 0 the stone's own skin, 1 one of the three great cuts, 2 a crack, 3 the heart's hollow or a break across. */ kind: number; key: number; v: Vec3[] }
export interface Piece { /** The line it is pushed along (unit). */ way: Vec3; /** Its middle, in the stone. */ mid: Vec3; /** Its farthest corner from there. */ r: number; faces: Face[]; /** Its place in the outer rank (0: reaches the heart, 1: broken off in front of another). */ outer: number; vol: number }

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]), unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const EPS = 1e-6, near = (a: Vec3, b: Vec3): boolean => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-5;

/** What is left of a solid on the inner side of a plane (n·p ≤ d). */
export function cut(faces: Face[], n: Vec3, d: number, kind: number, key: number): Face[] {
  const out: Face[] = [], rim: Vec3[] = []; let any = false;
  for (const f of faces) {
    const v: Vec3[] = [];
    for (let i = 0; i < f.v.length; i++) {
      const a = f.v[i], b = f.v[(i + 1) % f.v.length], da = dot(n, a) - d, db = dot(n, b) - d;
      if (da <= EPS) v.push(a); else any = true;
      if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) { const p = add(a, sub(b, a), da / (da - db)); v.push(p); rim.push(p); } else if (Math.abs(da) <= EPS) rim.push(a);
    }
    const w = v.filter((p, i) => !near(p, v[(i + 1) % v.length])); if (w.length >= 3) out.push({ ...f, v: w });
  }
  if (!any) return faces;
  const ring: Vec3[] = []; for (const p of rim) if (!ring.some((q) => near(p, q))) ring.push(p);
  if (ring.length < 3) return out;
  const c = ring.reduce((a, p) => add(a, p, 1 / ring.length), [0, 0, 0] as Vec3), u = unit(sub(ring[0], c)), w = cross(n, u);
  const at = (p: Vec3): number => { const q = sub(p, c); return Math.atan2(dot(q, w), dot(q, u)); };
  out.push({ n, d, kind, key, v: ring.sort((a, b) => at(a) - at(b)) }); return out;
}
/** A solid's middle and how much there is of it. */
export function measure(faces: Face[]): { mid: Vec3; vol: number } {
  let vol = 0; let m: Vec3 = [0, 0, 0]; const o = faces[0].v[0];
  for (const f of faces) for (let i = 1; i + 1 < f.v.length; i++) { const a = sub(f.v[0], o), b = sub(f.v[i], o), c = sub(f.v[i + 1], o), k = dot(a, cross(b, c)) / 6; vol += k; m = add(m, add(add(a, b), c), k / 4); }
  return { vol, mid: add(o, m, 1 / (vol || 1)) };
}
function box(r: number): Face[] {
  const f: Face[] = [];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const n: Vec3 = [0, 0, 0]; n[a] = s; const u: Vec3 = [0, 0, 0], b = (a + 1) % 3; u[b] = 1; const w = cross(n, u), c: Vec3 = [n[0] * r, n[1] * r, n[2] * r]; f.push({ n, d: r, kind: 0, key: -1 - f.length, v: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(add(c, u, x * r), w, y * r)) }); }
  return f;
}
const dir = (az: number, el: number): Vec3 => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
/** The stone's own planes: taller than wide, leaning in toward a broken top. */
export function skin(rng: () => number): { n: Vec3; d: number }[] {
  const D = Math.PI / 180, j = (a: number): number => (rng() * 2 - 1) * a, p: { n: Vec3; d: number }[] = [];
  for (let k = 0; k < 6; k++) p.push({ n: dir((k * 60 + j(16)) * D, (12 + j(9)) * D), d: 1.08 + j(0.13) });
  for (let k = 0; k < 5; k++) p.push({ n: dir((k * 72 + 36 + j(18)) * D, (-20 + j(9)) * D), d: 1.12 + j(0.12) });
  for (let k = 0; k < 3; k++) p.push({ n: dir((k * 120 + 20 + j(30)) * D, (52 + j(9)) * D), d: 1.42 + j(0.14) });
  for (let k = 0; k < 3; k++) p.push({ n: dir((k * 120 + 70 + j(30)) * D, (-58 + j(9)) * D), d: 1.36 + j(0.12) });
  p.push({ n: dir(0.7, 78 * D), d: 1.62 }, { n: dir(3.6, -80 * D), d: 1.5 }); return p;
}
/** How far from the middle the heart's hollow reaches. */
export const HOLLOW = 0.27;

/** The whole stone, and its pieces. */
export function breakStone(rng: () => number): { whole: Face[]; planes: { n: Vec3; d: number }[]; pieces: Piece[] } {
  const planes = skin(rng); let whole = box(4); planes.forEach((p, i) => { whole = cut(whole, p.n, p.d, 0, i); });
  const pieces: Piece[] = [];
  const keep = (faces: Face[], way: Vec3, outer: number): void => { const { mid, vol } = measure(faces); if (vol < 2e-4) return; pieces.push({ way, mid, vol, outer, faces, r: Math.max(...faces.flatMap((f) => f.v.map((v) => len(sub(v, mid))))) }); };
  for (let o = 0; o < 8; o++) {
    const s: Vec3 = [o & 1 ? 1 : -1, o & 2 ? 1 : -1, o & 4 ? 1 : -1], want = 4 + (rng() < 0.6 ? 1 : 0), seeds: Vec3[] = [];
    // (Some close together, some far apart: big pieces and small ones.)
    for (let tries = 0, gap = 0.62; seeds.length < want && tries < 900; tries++) { if (tries % 60 === 59) gap *= 0.88; const d = unit([s[0] * (0.10 + rng()), s[1] * (0.10 + 1.25 * rng()), s[2] * (0.10 + rng())]); if (seeds.every((q) => len(sub(q, d)) > gap * (0.6 + 0.7 * rng()))) seeds.push(d); }
    seeds.forEach((d, i) => {
      let f = whole; for (let a = 0; a < 3; a++) { const n: Vec3 = [0, 0, 0]; n[a] = -s[a]; f = cut(f, n, 0, 1, 100 + a); }
      seeds.forEach((q, k) => { if (k !== i) f = cut(f, unit(sub(q, d)), 0, 2, 200 + Math.min(i, k) * 16 + Math.max(i, k)); });
      f = cut(f, [-d[0], -d[1], -d[2]], -HOLLOW * (1 + 0.12 * rng()), 3, 300);
      if (f.length < 4) return; const far = Math.max(...f.flatMap((x) => x.v.map((v) => dot(v, d))));
      if (far > 1.02 && rng() < 0.55) { const at = far * (0.50 + 0.16 * rng()), n = unit(add(d, [rng() - 0.5, rng() - 0.5, rng() - 0.5], 0.5)), k = at * dot(n, d); const a = cut(f, n, k, 3, 301), b = cut(f, [-n[0], -n[1], -n[2]], -k, 3, 301); if (a !== f && b !== f && a.length > 3 && b.length > 3) { keep(a, d, 0); keep(b, d, 1); return; } }
      keep(f, d, 0);
    });
  }
  return { whole, planes, pieces };
}
/** The heart: a small cut crystal, in the same shape as the pieces. */
export function heartStone(rng: () => number): Piece {
  let f = box(1); for (let k = 0; k < 17; k++) { const y = 1 - (2 * (k + 0.5)) / 17, a = k * 2.399963, r = Math.sqrt(1 - y * y); f = cut(f, unit([Math.cos(a) * r, y * 0.42, Math.sin(a) * r]), 0.13 + 0.05 * rng(), 2, 400 + k); }
  const { mid, vol } = measure(f); return { way: [0, 1, 0], mid, vol, outer: 0, faces: f, r: Math.max(...f.flatMap((x) => x.v.map((v) => len(sub(v, mid))))) };
}

/** Floats per vertex: place (from the piece's middle), which way it faces, its piece, its face, how deep under the stone's skin it lay, whether it is a worn edge. */
export const STRIDE = 10;
/** The pieces as one mesh; where each one's triangles start; and for the shader every face's plane, struck point and make-up. */
export function mesh(pieces: Piece[], planes: { n: Vec3; d: number }[], rng: () => number): { v: Float32Array; i: Uint32Array; from: number[]; faces: Float32Array; first: number[]; count: number } {
  const v: number[] = [], ix: number[] = [], from: number[] = [], first: number[] = [], F: number[][] = [];
  const deep = (p: Vec3): number => planes.length ? Math.max(0, Math.min(...planes.map((q) => q.d - dot(q.n, p)))) : 0;
  pieces.forEach((q, pi) => {
    from.push(ix.length); first.push(F.length); const fs = q.faces, base = F.length;
    const inr = fs.map((f) => { const c = f.v.reduce((a, p) => add(a, p, 1 / f.v.length), [0, 0, 0] as Vec3); return Math.min(...f.v.map((a, i) => { const e = unit(sub(f.v[(i + 1) % f.v.length], a)); return dot(sub(c, a), cross(f.n, e)); })); });
    // Which face lies across each edge, and how far the edge is worn.
    const wear = new Map<string, number>(), other = fs.map((f, fi) => f.v.map((a, i) => { const m = add(a, sub(f.v[(i + 1) % f.v.length], a), 0.5); let b = -1, best = 1e-3; fs.forEach((g, gi) => { if (gi === fi) return; const e = Math.abs(dot(g.n, m) - g.d); if (e < best) { best = e; b = gi; } }); return b; }));
    const width = (a: number, b: number): number => { if (b < 0) return 0.002; const k = `${Math.min(a, b)} ${Math.max(a, b)}`; let w = wear.get(k); if (w === undefined) { const skin_ = (fs[a].kind === 0 ? 1 : 0) + (fs[b].kind === 0 ? 1 : 0); w = Math.min((skin_ === 2 ? 0.020 : skin_ ? 0.011 : 0.008) * (0.45 + 1.5 * rng() ** 2), 0.28 * Math.max(0.004, Math.min(inr[a], inr[b]))); wear.set(k, w); } return w; };
    const put = (p: Vec3, n: Vec3, f: number, edge: number): number => { v.push(p[0] - q.mid[0], p[1] - q.mid[1], p[2] - q.mid[2], n[0], n[1], n[2], pi, base + f, deep(p), edge); return v.length / STRIDE - 1; };
    // Every corner of every face, drawn in from its two edges.
    const inset = fs.map((f, fi) => f.v.map((p, i) => {
      const n = f.v.length, t1 = unit(sub(p, f.v[(i + n - 1) % n])), t2 = unit(sub(f.v[(i + 1) % n], p)), m1 = cross(f.n, t1), m2 = cross(f.n, t2), s = dot(t2, m1); const w1 = width(fi, other[fi][(i + n - 1) % n]), w2 = width(fi, other[fi][i]);
      return Math.abs(s) < 0.05 ? add(p, m1, w1) : add(add(p, t2, w1 / s), t1, w2 / dot(t1, m2));
    }));
    fs.forEach((f, fi) => {
      const id = inset[fi].map((p) => put(p, f.n, fi, 0)); for (let k = 1; k + 1 < id.length; k++) ix.push(id[0], id[k], id[k + 1]);
      f.v.forEach((a, i) => { const g = other[fi][i], j = (i + 1) % f.v.length; if (g < fi) return; const find = (p: Vec3): number => { let b = 0, best = 9; fs[g].v.forEach((r, k) => { const e = len(sub(r, p)); if (e < best) { best = e; b = k; } }); return b; }; const ga = find(a), gb = find(f.v[j]); const k = [put(inset[fi][i], f.n, fi, 1), put(inset[fi][j], f.n, fi, 1), put(inset[g][gb], fs[g].n, fi, 1), put(inset[g][ga], fs[g].n, fi, 1)]; ix.push(k[1], k[0], k[2], k[2], k[0], k[3]); });
    });
    // The corners themselves.
    const seen: Vec3[] = []; fs.forEach((f) => f.v.forEach((p) => {
      if (seen.some((x) => near(x, p))) return; seen.push(p); const c: { p: Vec3; n: Vec3; f: number }[] = []; fs.forEach((g, gi) => g.v.forEach((r, k) => { if (near(r, p)) c.push({ p: inset[gi][k], n: g.n, f: gi }); })); if (c.length < 3) return;
      const n = unit(c.reduce((a, x) => add(a, x.n), [0, 0, 0] as Vec3)), u = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(n, u); c.sort((a, b) => Math.atan2(dot(sub(a.p, p), w), dot(sub(a.p, p), u)) - Math.atan2(dot(sub(b.p, p), w), dot(sub(b.p, p), u)));
      const id = c.map((x) => put(x.p, x.n, x.f, 1)); for (let k = 1; k + 1 < id.length; k++) ix.push(id[0], id[k], id[k + 1]);
    }));
    // Where each face was struck: on its rim, or a little past it (the ripples run out from there).
    for (const f of fs) { const k = Math.floor(rng() * f.v.length), a = f.v[k], b = f.v[(k + 1) % f.v.length], c = f.v.reduce((s, p) => add(s, p, 1 / f.v.length), [0, 0, 0] as Vec3), e = add(a, sub(b, a), 0.2 + 0.6 * rng()), s = add(e, sub(e, c), 0.05 + 0.35 * rng()), R = Math.max(...f.v.map((p) => len(sub(p, s)))); F.push([...f.n, f.d - dot(f.n, q.mid), s[0] - q.mid[0], s[1] - q.mid[1], s[2] - q.mid[2], f.kind, 0.6 + 0.8 * rng(), 0.7 + 0.7 * rng(), rng() * 97, R]); }
  });
  from.push(ix.length); first.push(F.length);
  const faces = new Float32Array(F.length * 12); F.forEach((f, i) => { for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) faces[(r * F.length + i) * 4 + k] = f[r * 4 + k]; });
  return { v: new Float32Array(v), i: new Uint32Array(ix), from, faces, first, count: F.length };
}
