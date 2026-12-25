import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../engine/math';
import type { Cam } from '../shared/director';
import { DIVE, Moves, SWOOP, type MoveMusic } from './fibre-moves';

const base: Cam = { eye: [3.2, 1.4, 3.6], target: [0, 0.1, 0], roll: 0.05, fov: 0.77 }, D = Math.hypot(...base.eye);
const still: MoveMusic = { dt: 1 / 60, drop: false, kick: 0, drums: 1, energy: 0.8, calm: 0, build: false, still: false };
const look = (c: Cam): Vec3 => { const f = [0, 1, 2].map((i) => c.target[i] - c.eye[i]), l = Math.hypot(...f); return [f[0] / l, f[1] / l, f[2] / l]; };
const seeded = (s: number) => (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };

describe('Fibre: the camera’s moves', () => {
  for (const [kind, long, near] of [['dive', DIVE, 0.8], ['swoop', SWOOP, 2.2]] as const) it(`${kind}: no jerk anywhere, close only for a moment, and home on another side`, () => {
    for (let seed = 1; seed < 30; seed++) {
      const m = new Moves(seeded(seed * 77)); let was = m.update(base, still), step = 0, turn = 0, jerk = 0, v: number[] | null = null, close = 0, min = 9; m.start(kind); const yaw = m.yaw;
      for (let i = 0; i < (long + 1) * 60; i++) {
        const c = m.update(base, still), d = [0, 1, 2].map((k) => (c.eye[k] - was.eye[k]) * 60), a = look(c), b = look(was), r = Math.hypot(...c.eye);
        step = Math.max(step, Math.hypot(...d)); turn = Math.max(turn, Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 60); if (v) jerk = Math.max(jerk, Math.hypot(d[0] - v[0], d[1] - v[1], d[2] - v[2])); v = d; was = c; min = Math.min(min, r); if (r < 2.6) close += 1 / 60;
      }
      expect(jerk).toBeLessThan(1.2); expect(step).toBeLessThan(14); expect(turn).toBeLessThan(5.5); expect(min).toBeLessThan(near); expect(close).toBeLessThan(1.7);
      expect(Math.hypot(...was.eye)).toBeCloseTo(D, 5); expect(Math.abs(m.yaw - yaw)).toBeGreaterThan(1.4); expect(m.flying).toBe(null);
    }
  });
  it('dives on a drop, leaves a build alone, and stands still when it is told to', () => {
    const m = new Moves(seeded(5)); for (let i = 0; i < 1200; i++) m.update(base, { ...still, build: true, kick: i % 30 ? 0 : 1 }); expect(m.flying).toBe(null);
    m.update(base, { ...still, drop: true }); expect(m.flying).toBe('dive');
    const n = new Moves(seeded(5)); for (let i = 0; i < 1200; i++) n.update(base, { ...still, still: true, kick: i % 30 ? 0 : 1, drop: i === 600 }); expect(n.flying).toBe(null); expect(n.yaw).toBe(0);
  });
  it('swoops now and then while drums play, and never without them', () => {
    const count = (drums: number): number => { const m = new Moves(seeded(9)); let n = 0, on = false; for (let i = 0; i < 60 * 60; i++) { m.update(base, { ...still, drums, kick: i % 29 ? 0 : 0.8 }); if (m.flying && !on) n++; on = !!m.flying; } return n; };
    expect(count(0)).toBe(0); expect(count(1)).toBeGreaterThanOrEqual(3); expect(count(1)).toBeLessThanOrEqual(6);
  });
});
