#!/usr/bin/env node
/**
 * Oculus (1.3): the camera's flight, without a picture. Plays made-up songs (quiet, groove, build, drop, a room change)
 * through it from many seeds and measures how near it comes to a wall, how hard it speeds up and turns, and whether it
 * flies the same way at 60 and at 144 pictures a second. --out <json> saves one song's route for a plot.
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { ROOMS, triangles, castRay } = await v.ssrLoadModule('/src/styles/proto13/oculus-rooms.ts');
const { Flight, FLIGHTS } = await v.ssrLoadModule('/src/styles/proto13/oculus-flight.ts');
const { createRng } = await v.ssrLoadModule('/src/engine/math.ts').then((m) => (m.createRng ? m : v.ssrLoadModule('/src/engine/rng.ts')));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; };
/** A song: [seconds, level, calm, build] parts at a tempo. */
const PARTS = [[18, 0.25, 0.9, 0], [32, 0.55, 0.1, 0], [8, 0.6, 0.1, 1], [34, 0.85, 0, 0], [16, 0.2, 0.9, 0], [12, 0.6, 0.2, 1], [30, 0.95, 0, 0], [20, 0.5, 0.2, 0]];
const LEN = PARTS.reduce((a, p) => a + p[0], 0), BPM = 124;
const at = (t) => { let s = 0; for (let i = 0; i < PARTS.length; i++) { if (t < s + PARTS[i][0]) return { i, in: t - s, p: PARTS[i] }; s += PARTS[i][0]; } return { i: PARTS.length - 1, in: 0, p: PARTS.at(-1) }; };
function play(id, seed, fps, leaveAt = 1e9, tall = false) {
  const foot = (t) => { const a = 0.6 + 0.4 * Math.sin(t * 0.05), l = 9 + 5 * Math.sin(t * 0.07); return id === 'oculus' ? [-Math.cos(a) * l, 0, -Math.sin(a) * l] : [0, 0, 0]; };
  const f = new Flight(FLIGHTS[id], createRng(seed), foot(0)), out = []; let last = -1;
  for (let n = 0; n < LEN * fps; n++) {
    const t = n / fps, q = at(t), drop = q.i !== last && last >= 0 && PARTS[last][3] === 1; last = q.i;
    if (t > leaveAt && !f.leaving) f.leave(foot(t));
    const c = f.update({ dt: 1 / fps, level: q.p[1], calm: q.p[2], build: !!q.p[3], wound: q.p[3] ? Math.min(1, q.in / q.p[0]) : 0, drop, phase: (t * BPM / 60) % 1, sure: 0.8, foot: foot(t), tall });
    out.push({ t, ...c, move: f.move.name, speed: f.speed.x, foot: foot(t) }); if (f.out) break;
  }
  return out;
}
const dirs = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); dirs.push([x / l, y / l, z / l]); }
let bad = 0; const sub = (a, b) => a.map((x, i) => x - b[i]), len = (a) => Math.hypot(...a), pc = (l, k) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * k))]; };
for (const id of Object.keys(FLIGHTS)) {
  const T = triangles(ROOMS[id](), 0.1).tris, SEEDS = Number(arg('--seeds') || 10); const seen = {}; let near = 9, where = '', acc = [], turn = [], turnA = [], roll = 0, sp = [], hs = [], rs = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const r = play(id, seed, 60, seed > 7 ? 40 + seed * 9 : 1e9); if (seed > 7 && !(Math.hypot(r.at(-1).eye[0], r.at(-1).eye[2]) > 20)) { bad++; console.log('never got out', seed); }
    let pv = null, pw = null, px = null;
    for (let i = 1; i < r.length; i++) {
      if (id === 'oculus' && i % 6 === 0) {
        // Is any of the beam in the picture (16:9)?
        const c = r[i], F = sub(c.target, c.eye).map((x) => x / 12), Rt = [-F[2], 0, F[0]], rl = len(Rt), X = Rt.map((x) => x / rl), Y = [X[1] * F[2] - X[2] * F[1], X[2] * F[0] - X[0] * F[2], X[0] * F[1] - X[1] * F[0]], ty = Math.tan(c.fov / 2), dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        let on = 0; for (let k = 0; k <= 20; k++) { const p = [c.foot[0] * (1 - k / 20), (23.5 * k) / 20, c.foot[2] * (1 - k / 20)], d = sub(p, c.eye), z = dt(d, F); if (z > 0.5 && Math.abs(dt(d, X) / z) < ty * 1.7 && Math.abs(dt(d, Y) / z) < ty * 0.95) on++; }
        const q = (seen[c.move] ??= [0, 0]); q[0]++; if (on >= 2) q[1]++;
      }
      const a = r[i - 1], b = r[i], vel = sub(b.eye, a.eye).map((x) => x * 60), l = sub(b.target, b.eye).map((x) => x / 12), l0 = sub(a.target, a.eye).map((x) => x / 12), w = [l0[1] * l[2] - l0[2] * l[1], l0[2] * l[0] - l0[0] * l[2], l0[0] * l[1] - l0[1] * l[0]].map((x) => x * 60 * 57.3);
      sp.push(len(vel)); hs.push(b.eye[1]); rs.push(Math.hypot(b.eye[0], b.eye[2])); turn.push(len(w)); roll = Math.max(roll, Math.abs(b.roll) * 57.3); if (pv) acc.push(len(sub(vel, pv)) * 60); if (pw) turnA.push(len(sub(w, pw)) * 60); pv = vel; pw = w;
      if (i % 12 === 0) { let m = b.eye[1]; for (const d of dirs) m = Math.min(m, castRay(T, b.eye, d, 60, false)); if (m < near) { near = m; where = `${b.move} at ${b.eye.map((x) => x.toFixed(1))}`; } }
    }
  }
  if (id === 'oculus') { const l = Object.entries(seen), a = l.reduce((x, [, q]) => [x[0] + q[0], x[1] + q[1]], [0, 0]); console.log(`  the beam is in the picture ${(100 * a[1] / a[0]).toFixed(0)}% of the time: ${l.map(([n, q]) => `${n} ${(100 * q[1] / q[0]).toFixed(0)}%`).join(', ')}`); }
  const A = play(id, 5, 60), B = play(id, 5, 144), off = Math.max(...A.filter((_, i) => i % 5 === 0).map((a) => len(sub(a.eye, B[Math.min(B.length - 1, Math.round(a.t * 144))].eye))));
  const ok = near >= 0.45; if (!ok) bad++;
  console.log(`${id}: nearest wall ${near.toFixed(2)} m (${where})${ok ? '' : ' TOO CLOSE'}\n  speed median ${pc(sp, 0.5).toFixed(1)}, fast ${pc(sp, 0.99).toFixed(1)}, top ${pc(sp, 1).toFixed(1)} m/s; acceleration 99% ${pc(acc, 0.99).toFixed(1)}, top ${pc(acc, 1).toFixed(1)} m/s2\n  turning median ${pc(turn, 0.5).toFixed(0)}, 99% ${pc(turn, 0.99).toFixed(0)}, top ${pc(turn, 1).toFixed(0)} deg/s; its change 99% ${pc(turnA, 0.99).toFixed(0)}, top ${pc(turnA, 1).toFixed(0)} deg/s2; lean at most ${roll.toFixed(1)} deg\n  height ${pc(hs, 0.02).toFixed(1)} to ${pc(hs, 0.98).toFixed(1)} m, from the middle ${pc(rs, 0.02).toFixed(1)} to ${pc(rs, 0.98).toFixed(1)} m; 60 and 144 fps apart by at most ${off.toFixed(2)} m`);
}
if (arg('--out')) writeFileSync(arg('--out'), JSON.stringify(play(arg('--room') || 'oculus', +(arg('--seed') || 3), 60, +(arg('--leave') || 1e9)).filter((_, i) => i % 6 === 0)));
await v.close(); process.exit(bad ? 1 : 0);
