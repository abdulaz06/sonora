#!/usr/bin/env node
/**
 * Oculus (1.3): do the cameras ever come too close to a wall, or see through one? Plays every fixed shot of every room (wide
 * and tall) and measures the room round the eye in 26 directions (scripts/oculus/fly.mjs does the same for the flights). Fails under 0.45 m, or if the eye is outside or under the water.
 */
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { ROOMS, triangles, castRay } = await v.ssrLoadModule('/src/styles/proto13/oculus-rooms.ts');
const { shotCam } = await v.ssrLoadModule('/src/styles/proto13/oculus-shots.ts');
const dirs = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); dirs.push([x / l, y / l, z / l]); }
let bad = 0;
for (const [id, make] of Object.entries(ROOMS)) {
  const r = make(), T = triangles(r, 0.1).tris, res = [];
  const near = (e) => { let m = e[1]; for (const d of dirs) m = Math.min(m, castRay(T, e, d, 60, false)); return m; };
  for (const tall of [false, true]) {
    r.shots.forEach((s) => { let m = 9, at = 0; for (let k = 0; k <= 10; k++) { const q = near(shotCam(s, tall, (k / 20) * s.period).eye); if (q < m) { m = q; at = k / 10; } } res.push([`${s.name}${tall ? ' (tall)' : ''}`, m, at]); });
  }
  const low = res.filter((x) => x[1] < 0.45); bad += low.length;
  console.log(`${id.padEnd(8)} closest ${Math.min(...res.map((x) => x[1])).toFixed(2)} m over ${res.length} moves${low.length ? `; TOO CLOSE: ${low.map((x) => `${x[0]} ${x[1].toFixed(2)} at ${x[2].toFixed(2)}`).join(', ')}` : ''}`);
}
await v.close(); process.exit(bad ? 1 : 0);
