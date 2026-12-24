import { describe, expect, it } from 'vitest';
import { createRng } from '../../engine/math';
import { Flight, FLIGHTS, type FlightMusic, type V3 } from './oculus-flight';
import { castRay, ROOMS, triangles } from './oculus-rooms';

const FOOT: V3 = [-9, 0, -8], BPM = 124;
const quiet = { level: 0.2, calm: 1, build: false, wound: 0 }, groove = { level: 0.6, calm: 0, build: false, wound: 0 };
type Part = { level: number; calm: number; build: boolean; wound: number };
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Fly `secs` seconds at `fps`; `f` sees every frame. */
function fly(p: Flight, secs: number, fps: number, m: Part, t0 = 0, f: (c: ReturnType<Flight['update']>, t: number) => void = () => {}, drop = false): number {
  const n = Math.round(secs * fps);
  for (let i = 0; i < n; i++) { const t = t0 + i / fps, x: FlightMusic = { dt: 1 / fps, ...m, wound: m.build ? i / n : 0, drop: drop && i === 0, phase: (t * BPM / 60) % 1, sure: 0.8, foot: FOOT, tall: false }; f(p.update(x), t); }
  return t0 + secs;
}

describe.each(Object.keys(FLIGHTS))('Oculus: the flight through %s', (id) => {
  const room = FLIGHTS[id]!, make = (seed: number): Flight => new Flight(room, createRng(seed), FOOT);
  it('never cuts, never jerks, and keeps off the walls and the water', () => {
    const T = triangles(ROOMS[id as keyof typeof ROOMS](), 0.1).tris, dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7], [0, -1, 0]];
    for (const seed of [1, 2, 3]) {
      const p = make(seed); let last: V3 | null = null, look: V3 | null = null, n = 0;
      const see = (c: { eye: V3; target: V3; roll: number }): void => {
        const l = c.target.map((x, i) => (x - c.eye[i]) / 12) as V3;
        if (last && look) { expect(dist(c.eye, last)).toBeLessThan(15 / 60); expect(dist(l, look)).toBeLessThan(0.025); } last = c.eye; look = l; expect(Math.abs(c.roll)).toBeLessThan(0.15);
        if (n++ % 40 === 0) { expect(c.eye[1]).toBeGreaterThan(0.45); for (const d of dirs) expect(castRay(T, c.eye, d, 60, false)).toBeGreaterThan(0.45); }
      };
      let t = fly(p, 14, 60, quiet, 0, see); t = fly(p, 26, 60, groove, t, see); t = fly(p, 7, 60, { ...groove, build: true }, t, see); fly(p, 24, 60, { ...groove, level: 0.9 }, t, see, true);
    }
  });
  it('takes the same way at any refresh rate', () => {
    const at = (fps: number): V3 => { const p = make(7); fly(p, 24, fps, groove, fly(p, 12, fps, quiet)); return p.pos; };
    expect(dist(at(60), at(144))).toBeLessThan(0.3);
  });
  it('hangs back through a build, and a drop sends it off, up through the room or right down it', () => {
    const p = make(4); let t = fly(p, 20, 60, groove); const cruise = p.speed.x; t = fly(p, 8, 60, { ...groove, build: true }, t);
    expect(p.speed.x).toBeLessThan(0.35 * cruise); const from: V3 = [...p.pos], y = from[1]; let top = 0, high = y, far = 0;
    fly(p, 9, 60, { ...groove, level: 0.9 }, t, (c) => { top = Math.max(top, p.speed.x); high = Math.max(high, c.eye[1]); far = Math.max(far, dist(c.eye, from)); }, true);
    expect(top).toBeGreaterThan(2 * cruise); // (Through the arches, and up or down the stair, it goes far.)
    if (id === 'portals' || id === 'stair') expect(far).toBeGreaterThan(25); else expect(high - y).toBeGreaterThan(6);
  });
  it('takes no notice of single beats: its speed only ever changes slowly', () => {
    const p = make(2), t = fly(p, 18, 60, groove); let last = p.speed.x, most = 0; fly(p, 8, 60, groove, t, () => { most = Math.max(most, Math.abs(p.speed.x - last) * 60); last = p.speed.x; });
    expect(most).toBeLessThan(0.9);
  });
  it('still: glides to its one view from wherever it is, stops there dead, and sets off again', () => {
    for (const seed of [1, 4, 6, 8]) {
      const p = make(seed); let last: V3 | null = null, look: V3 | null = null, t = 0;
      const see = (c: { eye: V3; target: V3 }): void => { const l = c.target.map((x, i) => (x - c.eye[i]) / 12) as V3; if (last && look) { expect(dist(c.eye, last)).toBeLessThan(15 / 60); expect(dist(l, look)).toBeLessThan(0.025); } last = c.eye; look = l; };
      t = fly(p, 12 + seed * 4, 60, groove, 0, see); p.still = true; t = fly(p, 26, 60, groove, t, see); expect(dist(last!, room.rest.at)).toBeLessThan(0.25);
      const at = last!, l0 = look!; t = fly(p, 10, 60, { ...groove, build: true }, t, see); t = fly(p, 10, 60, { ...groove, level: 1 }, t, see, true); expect(dist(last!, at)).toBeLessThan(0.02); expect(dist(look!, l0)).toBeLessThan(0.004);
      p.still = false; fly(p, 12, 60, groove, t, see); expect(dist(last!, at)).toBeGreaterThan(4);
    }
    const q = make(3); q.still = true; q.settle(FOOT); fly(q, 5, 60, groove, 0, (c) => expect(dist(c.eye, room.rest.at)).toBeLessThan(0.01));
  });
  it('leaves by the door', () => {
    for (const seed of [1, 5, 9]) { const p = make(seed); const t = fly(p, 20 + seed * 3, 60, groove); expect(p.out).toBe(false); p.leave(FOOT); fly(p, 16, 60, groove, t, () => { if (p.out) p.speed.v = 0; }); expect(p.out).toBe(true); }
  });
  it('turns back from the door when it is called, smoothly and clear of the walls, and is through it within 20 s if not', () => {
    const T = triangles(ROOMS[id as keyof typeof ROOMS](), 0.1).tris, dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
    for (const seed of [1, 5, 9]) {
      // How long it takes to be out; then the same way again, called back at a quarter, half and most of that.
      const q = make(seed); let t = fly(q, 20 + seed * 3, 60, groove), out = 0; q.leave(FOOT); fly(q, 20, 60, quiet, t, (_, at) => { if (!out && q.out) out = at - t; }); expect(out).toBeGreaterThan(0);
      for (const k of [0.25, 0.5, 0.75]) {
        const p = make(seed); t = fly(p, 20 + seed * 3, 60, groove); p.leave(FOOT); t = fly(p, out * k, 60, quiet, t); let last: V3 | null = null, look: V3 | null = null, n = 0;
        if (!p.stay(FOOT)) continue;
        fly(p, 14, 60, { ...groove, build: true }, t, (c) => {
          const l = c.target.map((x, i) => (x - c.eye[i]) / 12) as V3; if (last && look) { expect(dist(c.eye, last)).toBeLessThan(15 / 60); expect(dist(l, look)).toBeLessThan(0.03); } last = c.eye; look = l;
          if (n++ % 20 === 0) for (const d of dirs) expect(castRay(T, c.eye, d, 60, false)).toBeGreaterThan(0.4);
        });
        expect(p.leaving).toBe(false); expect(p.out).toBe(false);
      }
    }
  });
});
