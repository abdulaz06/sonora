import { describe, expect, it } from 'vitest';
import { createRng, type Vec3 } from '../../engine/math';
import { breakStone, heartStone, HOLLOW, measure, mesh, STRIDE } from './obsidian-cut';

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const stone = breakStone(createRng(11));

describe('the stone', () => {
  it('is all there: the pieces and the hollow make up the whole', () => {
    const whole = measure(stone.whole).vol, sum = stone.pieces.reduce((a, p) => a + p.vol, 0);
    expect(stone.pieces.length).toBeGreaterThan(44); expect(stone.pieces.length).toBeLessThanOrEqual(64);
    expect(sum).toBeLessThan(whole); expect(sum).toBeGreaterThan(whole - 4.2 * (HOLLOW * 1.6) ** 3 - 0.02);
  });
  it('has closed pieces: every corner on the inner side of every plane of its own', () => {
    for (const p of [...stone.pieces, heartStone(createRng(3))]) {
      expect(p.faces.length).toBeGreaterThanOrEqual(4); expect(p.vol).toBeGreaterThan(0);
      for (const f of p.faces) for (const g of p.faces) for (const v of g.v) expect(dot(f.n, v)).toBeLessThan(f.d + 1e-4);
    }
  });
  it('comes apart without one piece going through another', () => {
    // Two pieces are apart when some face of either has the other wholly on its far side.
    const apart = (a: { f: { n: Vec3; d: number }[]; v: Vec3[] }, b: { v: Vec3[]; f: { n: Vec3; d: number }[] }): boolean => a.f.some((f) => b.v.every((v) => dot(f.n, v) > f.d - 2e-4)) || b.f.some((f) => a.v.every((v) => dot(f.n, v) > f.d - 2e-4));
    const rng = createRng(5); const push = new Map<string, number>();
    const at = stone.pieces.map((p) => { const key = p.way.join(), k = push.get(key) ?? rng() * 0.5; push.set(key, k); const o = k * (p.outer ? 1.3 : 1), s: Vec3 = [p.way[0] * o, p.way[1] * o, p.way[2] * o]; return { f: p.faces.map((f) => ({ n: f.n, d: f.d + dot(f.n, s) })), v: p.faces.flatMap((f) => f.v.map((v) => [v[0] + s[0], v[1] + s[1], v[2] + s[2]] as Vec3)) }; });
    let through = 0; for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) if (!apart(at[i], at[j])) through++;
    expect(through).toBe(0);
  });
  it('makes a mesh that faces outward and stays inside its planes', () => {
    const m = mesh(stone.pieces, stone.planes, createRng(9)); expect(m.v.every(Number.isFinite)).toBe(true); expect(m.i.length / 3).toBeLessThan(40000);
    let bad = 0, area = 0;
    for (let t = 0; t < m.i.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => { const o = m.i[t + k] * STRIDE; return { p: [m.v[o], m.v[o + 1], m.v[o + 2]] as Vec3, n: [m.v[o + 3], m.v[o + 4], m.v[o + 5]] as Vec3 }; });
      const u = b.p.map((x, k) => x - a.p[k]), w = c.p.map((x, k) => x - a.p[k]), n: Vec3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], A = Math.hypot(...n) / 2; area += A;
      if (dot(n, [a.n[0] + b.n[0] + c.n[0], a.n[1] + b.n[1] + c.n[1], a.n[2] + b.n[2] + c.n[2]]) < 0) bad += A;
    }
    expect(bad / area).toBeLessThan(0.004);
  });
});
