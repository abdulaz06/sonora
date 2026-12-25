#!/usr/bin/env node
/**
 * Oculus (1.3): does the camera ever stare at a bare wall? Flies the made-up song of fly.mjs through a room from many seeds, looks along 13 x 7 rays
 * of the picture twice a second, and finds the flat faces that fill most of it (water and floor apart). A stare: over half the picture is one face
 * nearer than 40 m, or over 70% is two (a corner), with hardly anything else in it (a wall with slots is no bare wall). Prints how much of the time that is, the longest stretch, and by move where it happens.
 *   node scripts/oculus/stares.mjs [room …] [--seeds 8] [--list]
 */
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, SEEDS = Number(opt('--seeds', 8)), LIST = argv.includes('--list'), rooms = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--seeds');
const ALL = ['oculus', 'cross', 'baths', 'atrium', 'portals', 'stair'];
if (rooms.length !== 1) { // A process a room, side by side.
  await Promise.all((rooms.length ? rooms : ALL).map((r) => new Promise((done) => { const p = spawn(process.execPath, [process.argv[1], r, '--seeds', String(SEEDS), ...(LIST ? ['--list'] : [])], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.on('close', () => { process.stdout.write(s); done(); }); }))); process.exit(0);
}
const v = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { ROOMS, triangles } = await v.ssrLoadModule('/src/styles/proto13/oculus-rooms.ts'), { Flight, FLIGHTS } = await v.ssrLoadModule('/src/styles/proto13/oculus-flight.ts');
const { createRng } = await v.ssrLoadModule('/src/engine/math.ts').then((m) => (m.createRng ? m : v.ssrLoadModule('/src/engine/rng.ts')));
const id = rooms[0], T = triangles(ROOMS[id](), 0.1).tris, N = T.length / 9;
// A tree of boxes over the triangles, or it would take an hour.
const cen = new Float32Array(N * 3), idx = Array.from({ length: N }, (_, i) => i), plane = new Array(N), nodes = [];
for (let i = 0; i < N; i++) { const p = T.subarray(i * 9, i * 9 + 9); for (let k = 0; k < 3; k++) cen[i * 3 + k] = (p[k] + p[k + 3] + p[k + 6]) / 3; const a = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], b = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1, u = n.map((x) => x / l), s = u[0] + u[1] * 1.01 + u[2] * 1.02 < 0 ? -1 : 1; plane[i] = `${u.map((x) => Math.round(x * s * 20)).join(',')}/${Math.round((u[0] * p[0] + u[1] * p[1] + u[2] * p[2]) * s * 2)}`; }
const build = (list) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of list) for (let k = 0; k < 9; k++) { const x = T[i * 9 + k], a = k % 3; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; } const n = { lo, hi, list: null, a: null, b: null }; nodes.push(n); if (list.length <= 6) { n.list = list; return n; } const ax = [0, 1, 2].sort((p, q) => hi[q] - lo[q] - (hi[p] - lo[p]))[0]; list.sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); const m = list.length >> 1; n.a = build(list.slice(0, m)); n.b = build(list.slice(m)); return n; };
const root = build(idx);
const cast = (o, d) => { let t = d[1] < -1e-6 && o[1] > 0 ? -o[1] / d[1] : 1e9, hit = d[1] < -1e-6 ? -1 : -2; const inv = d.map((x) => 1 / (Math.abs(x) < 1e-9 ? 1e-9 : x)), st = [root]; while (st.length) { const n = st.pop(); let a = 0, b = t; for (let k = 0; k < 3; k++) { const p = (n.lo[k] - o[k]) * inv[k], q = (n.hi[k] - o[k]) * inv[k]; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } if (a > b) continue; if (!n.list) { st.push(n.a, n.b); continue; }
  for (const i of n.list) { const j = i * 9, ax = T[j], ay = T[j + 1], az = T[j + 2], e1x = T[j + 3] - ax, e1y = T[j + 4] - ay, e1z = T[j + 5] - az, e2x = T[j + 6] - ax, e2y = T[j + 7] - ay, e2z = T[j + 8] - az, px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue; const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < 0 || u + w > 1) continue; const tt = (e2x * qx + e2y * qy + e2z * qz) / det; if (tt > 1e-3 && tt < t) { t = tt; hit = i; } } } return [t, hit]; };
const PARTS = [[18, 0.25, 0.9, 0], [32, 0.55, 0.1, 0], [8, 0.6, 0.1, 1], [34, 0.85, 0, 0], [16, 0.2, 0.9, 0], [12, 0.6, 0.2, 1], [30, 0.95, 0, 0], [20, 0.5, 0.2, 0]], LEN = PARTS.reduce((a, p) => a + p[0], 0);
const part = (t) => { let s = 0; for (let i = 0; i < PARTS.length; i++) { if (t < s + PARTS[i][0]) return { i, in: t - s, p: PARTS[i] }; s += PARTS[i][0]; } return { i: PARTS.length - 1, in: 0, p: PARTS.at(-1) }; };
// (Baths: only its outer walls. Its towers' slabs with their lit gaps lie in one plane too, and are the sight of the room.)
const OUTER = { baths: /^(20,0,0\/-?34|0,0,20\/(20|-84))$/ }[id];
let all = 0, stare = 0, longest = [0, '']; const by = {}, spots = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const foot = (t) => { const a = 0.6 + 0.4 * Math.sin(t * 0.05), l = 9 + 5 * Math.sin(t * 0.07); return id === 'oculus' ? [-Math.cos(a) * l, 0, -Math.sin(a) * l] : [0, 0, 0]; }, f = new Flight(FLIGHTS[id], createRng(seed), foot(0)); let last = -1, run = 0, from = null;
  for (let n = 0; n < LEN * 60; n++) {
    const t = n / 60, q = part(t), drop = q.i !== last && last >= 0 && PARTS[last][3] === 1; last = q.i;
    const c = f.update({ dt: 1 / 60, level: q.p[1], calm: q.p[2], build: !!q.p[3], wound: q.p[3] ? Math.min(1, q.in / q.p[0]) : 0, drop, phase: (t * 124 / 60) % 1, sure: 0.8, foot: foot(t), tall: false });
    if (n % 30 || f.move.name === 'arrive') continue; // (The way in is a passage: it is meant to be bare.)
    const F = c.target.map((x, i) => (x - c.eye[i]) / 12), rl = Math.hypot(F[0], F[2]), X = [-F[2] / rl, 0, F[0] / rl], Y = [X[1] * F[2] - X[2] * F[1], X[2] * F[0] - X[0] * F[2], X[0] * F[1] - X[1] * F[0]], ty = Math.tan(c.fov / 2), tx = ty * 16 / 9, share = {};
    for (let a = -6; a <= 6; a++) for (let b = -3; b <= 3; b++) { const d = [0, 1, 2].map((k) => F[k] + X[k] * tx * (a / 6.5) + Y[k] * ty * (b / 3.5)), l = Math.hypot(...d), [dist, hit] = cast(c.eye, d.map((x) => x / l)); if (hit >= 0 && dist < 40 && !plane[hit].startsWith('0,20,0') && (!OUTER || OUTER.test(plane[hit]))) share[plane[hit]] = (share[plane[hit]] ?? 0) + 1 / 91; }
    const faces = Object.entries(share).sort((p, q2) => q2[1] - p[1]), [face, one] = faces[0] ?? ['', 0], two = one + (faces[1]?.[1] ?? 0), top = faces.length > 9 ? 0 : two > 0.7 ? Math.max(two, 0.51) : one, m = (by[f.move.name] ??= [0, 0]); all++; m[0]++;
    if (top > 0.5) { stare++; m[1]++; if (!run) from = { seed, t, move: f.move.name, eye: c.eye.map((x) => +x.toFixed(1)), look: F.map((x) => +x.toFixed(2)), face, top: 0 }; run += 0.5; from.top = Math.max(from.top, top); if (run > longest[0]) longest = [run, `${f.move.name} at ${from.eye}, looking ${from.look}`]; }
    else if (run) { spots.push({ ...from, secs: run }); run = 0; }
  }
  if (run) spots.push({ ...from, secs: run });
}
console.log(`${id.padEnd(8)} a bare wall or corner ${(100 * stare / all).toFixed(1)}% of the time, longest ${longest[0]} s (${longest[1]})\n         by move: ${Object.entries(by).filter(([, m]) => m[1]).sort((a, b) => b[1][1] - a[1][1]).map(([n, m]) => `${n} ${(100 * m[1] / m[0]).toFixed(0)}% (${m[1] / 2} s)`).join(', ')}`);
if (LIST) for (const s of spots.sort((a, b) => b.secs - a.secs).slice(0, 60)) console.log(`   ${s.secs} s  ${s.move.padEnd(10)} seed ${s.seed} at ${s.t} s  eye ${s.eye}  looks ${s.look}  face ${s.face}  ${(100 * s.top).toFixed(0)}%`);
await v.close();
