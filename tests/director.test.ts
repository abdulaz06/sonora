import { describe, expect, it } from 'vitest';
import { Director, type DirectorMusic, type Shot } from '../src/styles/shared/director';

// Shots whose camera says which shot it is (eye x = index * 10 + t), so a test can read the shot off the camera.
const shot = (i: number, extra: Partial<Shot> = {}): Shot => ({
  name: `s${i}`, hold: [5, 5], start: 0,
  at: (t) => ({ eye: [i * 10 + t, 0, 5], target: [i * 10 + t, 0, 0], roll: 0, fov: 1 }),
  ...extra,
});
const seq = (): (() => number) => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const music = (o: Partial<DirectorMusic> = {}): DirectorMusic => ({ dt: 1 / 60, energy: 0.5, kick: 0, drop: false, breakdown: false, calm: 0, ...o });
const run = (d: Director, secs: number, o: Partial<DirectorMusic> = {}) => {
  let cam = d.update(music(o));
  for (let t = 1 / 60; t < secs; t += 1 / 60) cam = d.update(music(o));
  return cam;
};

describe('director (1.3: scenes, reactive pace)', () => {
  it('Auto off stays on the picked shot; on, it moves on', () => {
    const d = new Director([shot(0), shot(1), shot(2)], seq());
    d.go(1, true);
    d.auto = false;
    run(d, 30);
    expect(d.current).toBe(1);
    d.auto = true;
    run(d, 12);
    expect(d.current).not.toBe(1);
  });

  it('a pick blends from the picture on screen, with no jump', () => {
    const d = new Director([shot(0), shot(1), shot(2)], seq());
    d.go(0, true);
    d.auto = false;
    const before = run(d, 2);
    d.go(2);
    const after = d.update(music());
    expect(Math.abs(after.eye[0] - before.eye[0])).toBeLessThan(0.2);
    run(d, 4);
    expect(d.current).toBe(2);
  });

  it('a story shot (cycle) hands on when its clock runs out', () => {
    const d = new Director([shot(0, { cycle: 3, hold: [99, 99] }), shot(1)], seq());
    d.go(0, true);
    run(d, 3.2);
    expect(d.shotName).toContain('→');
  });

  it('reactive: the clocks speed up with energy and slow when calm, smoothly', () => {
    const fast = new Director([shot(0)], seq(), [0, 0, 0], { reactive: true });
    const slow = new Director([shot(0)], seq(), [0, 0, 0], { reactive: true });
    fast.go(0, true); slow.go(0, true); fast.auto = slow.auto = false;
    let prev = 1, maxStep = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      fast.update(music({ energy: 1, build: 1 }));
      slow.update(music({ energy: 0, calm: 1 }));
      maxStep = Math.max(maxStep, Math.abs(fast.speed - prev)); prev = fast.speed;
    }
    expect(fast.speed).toBeGreaterThan(1.5);
    expect(slow.speed).toBeLessThan(0.7);
    expect(slow.speed).toBeGreaterThanOrEqual(0.5);
    expect(maxStep).toBeLessThan(0.02);
  });

  it('frame rate does not change where the camera ends up', () => {
    const at = (dt: number) => {
      const d = new Director([shot(0), shot(1)], seq(), [0, 0, 0], { reactive: true });
      d.go(0, true); d.auto = false;
      let cam = d.update(music({ dt, energy: 0.8 }));
      for (let t = dt; t < 6; t += dt) cam = d.update(music({ dt, energy: 0.8 }));
      return cam.eye[0];
    };
    expect(Math.abs(at(1 / 30) - at(1 / 144))).toBeLessThan(0.15);
  });
});
