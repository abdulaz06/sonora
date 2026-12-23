import { describe, expect, it } from 'vitest';
import CHARTS from '../../assets/oculus/charts.json';
import { buildMesh, readCharts, STRIDE } from './oculus-mesh';
import { castRay, ROOM_IDS, ROOMS, roomHash, triangles, type V3 } from './oculus-rooms';
import { shotCam } from './oculus-shots';

describe.each(ROOM_IDS)('Oculus: %s', (id) => {
  const room = ROOMS[id]();
  const charts = readCharts((CHARTS as Record<string, string>)[id]);

  it('its light maps belong to this version of the room (else run scripts/oculus/bake.mjs, then pack.py)', () => {
    expect(charts.hash).toBe(roomHash(room));
    expect(charts.used).toBeLessThanOrEqual(charts.size);
    for (const t of charts.top) expect(t).toBeGreaterThan(0);
  });

  it('its mesh is whole: finite numbers, and the seen part of every face has its place on the light map', () => {
    const m = buildMesh(room, charts);
    expect(m.verts.every(Number.isFinite)).toBe(true);
    expect(m.verts.length % STRIDE).toBe(0);
    expect(m.index.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(m.verts.length / STRIDE);
    room.patches.forEach((_, i) => {
      const c = charts.at(i); if (!c.side) return;
      expect(c.x + c.w, `patch ${i}`).toBeLessThanOrEqual(charts.size); expect(c.y + c.h, `patch ${i}`).toBeLessThanOrEqual(charts.used);
      expect(c.b[1], `patch ${i}`).toBeGreaterThan(c.b[0]); expect(c.b[3], `patch ${i}`).toBeGreaterThan(c.b[2]);
    });
    expect(m.seen).toBeGreaterThan(0);
  });

  // The walks between shots are checked by scripts/oculus/clear.mjs (slower).
  it('every camera stands in the room, above the water and clear of the walls', () => {
    const { tris } = triangles(room, 0.1), dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
    for (const s of room.shots) for (const tall of [false, true]) for (const t of [0, 0.25, 0.5]) {
      const { eye } = shotCam(s, tall, t * s.period);
      expect(eye[1], `${s.name} height`).toBeGreaterThan(0.45);
      for (const d of dirs) expect(castRay(tris, eye, d, 60, false), `${s.name} toward ${d}`).toBeGreaterThan(0.45);
    }
  });
});
