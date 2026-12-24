import { describe, expect, it } from 'vitest';
import { Director, type Shot } from './director';

const shots: Shot[] = [
  { name: 'a', hold: [4, 6], at: (t) => ({ eye: [Math.cos(t * 0.3) * 10, 2, Math.sin(t * 0.3) * 10], target: [0, 0, 0], roll: 0.1 * Math.sin(t), fov: 0.9 }) },
  { name: 'b', hero: true, hold: [4, 6], rest: 2, at: (t) => ({ eye: [6, 3 + Math.sin(t * 0.5), 9], target: [0, 1, 0], roll: 0, fov: 1.1 }) },
];
const make = (): Director => { let n = 0; return new Director(shots, () => (n = (n + 0.37) % 1), [0, 0, 0], { blend: 5, reactive: true }); };
const DT = 1 / 60, beat = (i: number): number => (i % 30 === 0 ? 1 : 0);
/** Run it with drums, a build and drops; the eye and the fov at every frame. */
function run(d: Director, s: number, from = 0): number[][] {
  const o: number[][] = [];
  for (let i = from; i < from + s * 60; i++) { const c = d.update({ dt: DT, energy: 0.7, kick: beat(i), drop: i % 600 === 599, breakdown: false, calm: 0, build: (i % 600) / 600 }); o.push([...c.eye, ...c.target, c.roll, c.fov * 5]); }
  return o;
}
const gap = (a: number[], b: number[]): number => Math.hypot(...a.map((x, i) => x - b[i]));

describe('still camera', () => {
  it('comes to rest and stays dead still, whatever the music does', () => {
    const d = make(); d.auto = false; run(d, 5); d.still = true; run(d, 12, 300);
    const o = run(d, 15, 1020); for (const c of o) expect(gap(c, o[0])).toBeLessThan(1e-6);
  });
  it('gets there and away again without a jump or a jerk', () => {
    // (No jerkier than the same camera left alone through the same drums, builds and drops.)
    const rough = (o: number[][]): number => { const v = o.slice(1).map((c, i) => gap(c, o[i])); return Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i]))); };
    const free = make(); free.auto = false; const usual = run(free, 23);
    const d = make(); d.auto = false; const a = run(d, 5); d.still = true; const b = run(d, 9, 300); d.still = false; const o = [...a, ...b, ...run(d, 9, 840)];
    expect(rough(o)).toBeLessThan(rough(usual) * 1.02); expect(Math.max(...o.slice(1).map((c, i) => gap(c, o[i])))).toBeLessThan(0.35);
  });
  it('moves on to the next one\'s still view when asked, and a drop does not send it off', () => {
    const d = make(); d.auto = false; d.still = true; d.settle(); run(d, 1); d.go(1); const o = run(d, 12, 60), at = shots[1].at(2, 0.5);
    expect(gap(o[o.length - 1].slice(0, 3), [...at.eye])).toBeLessThan(1e-6);
    const e = make(); e.still = true; e.settle(); e.update({ dt: DT, energy: 1, kick: 0, drop: true, breakdown: false, calm: 0 }); expect(e.shotName).toBe('a');
  });
});
