#!/usr/bin/env node
/**
 * Oculus (1.3): Auto's room changes, without a picture: the real rule (oculus-doors.ts) and the real flights, over what the style heard
 * in whole songs. For every song, first room and seed: when the camera goes through a door, how long after the last drum, and what the
 * music does next. A drop while it is still in the doorway is the thing that must not happen.
 *   node scripts/oculus/doors-sim.mjs      reads verify/oculus-build/doors-*.json: [time, quiet, build, drop, new song, since the last kick], 30 a second
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { Flight, FLIGHTS } = await v.ssrLoadModule('/src/styles/proto13/oculus-flight.ts'), { Doors } = await v.ssrLoadModule('/src/styles/proto13/oculus-doors.ts'), { createRng } = await v.ssrLoadModule('/src/engine/math.ts');
const D = 'verify/oculus-build', IDS = Object.keys(FLIGHTS), SEEDS = 6, all = [];
for (const f of readdirSync(D).filter((x) => /^doors-.*json$/.test(x))) {
  const rows = JSON.parse(readFileSync(`${D}/${f}`, 'utf8')), name = f.slice(6, 20), runs = [];
  for (const first of IDS) for (let seed = 1; seed <= SEEDS; seed++) {
    const rng = createRng(seed * 77 + IDS.indexOf(first)), doors = new Doors(), start = () => new Flight(FLIGHTS[room], rng, [0, 0, 0]); let room = first, fly = start(), back = 0, lv = 0.5; const went = [];
    for (let i = 1; i < rows.length; i++) {
      const [t, quiet, build, drop, change, since] = rows[i], dt = t - rows[i - 1][0]; if (!(dt > 0 && dt < 0.2)) continue; lv += ((quiet ? 0.25 : 0.7) - lv) * Math.min(1, dt / 1.5);
      const go = doors.update({ dt, quiet: !!quiet, build: !!build, drop: !!drop, change: !!change, reach: () => fly.reach([0, 0, 0]) }, fly.leaving); fly.due = doors.due;
      if (go && !fly.leaving) fly.leave([0, 0, 0], doors.secs); else if (!go && fly.leaving && fly.stay([0, 0, 0])) back++;
      fly.update({ dt, level: lv, calm: quiet ? 1 : 0, build: !!build, wound: 0.5, drop: !!drop, phase: (t * 2.1) % 1, sure: 0.8, foot: [0, 0, 0], tall: false });
      if (fly.out) { const next = rows.slice(i), b = next.find((r) => r[2]), d = next.find((r) => r[3]), k = next.find((r) => !r[1]); went.push({ t, since, build: b ? b[0] - t : 99, drop: d ? d[0] - t : 99, drums: k ? k[0] - t : 99 }); const l = IDS.filter((x) => x !== room); room = l[Math.floor(rng() * l.length)]; doors.entered(); fly = start(); }
    }
    runs.push({ went, back });
  }
  const w = runs.flatMap((r) => r.went), bins = {}; for (const x of w) { const k = Math.round(x.t / 5) * 5; (bins[k] ??= []).push(x); } all.push(...w);
  const m = (l, k) => { const s = l.map((x) => x[k]).sort((a, b) => a - b); return `${s[0].toFixed(1)}–${s.at(-1).toFixed(1)}`; };
  console.log(`${name.padEnd(15)} ${(w.length / runs.length).toFixed(1)} changes a play, turned back ${(runs.reduce((a, r) => a + r.back, 0) / runs.length).toFixed(1)}`);
  for (const [k, l] of Object.entries(bins)) console.log(`   ~${k} s in ${Math.round((100 * l.length) / runs.length)}% of plays: ${m(l, 'since')} s after the last drum; then a build in ${m(l, 'build')} s, a drop in ${m(l, 'drop')} s, drums in ${m(l, 'drums')} s`);
}
const bad = all.filter((x) => x.drop < 2.4 || x.drums < 2.4); console.log(`${all.length} changes; in the doorway at a drop or as the drums come back: ${bad.length}`);
await v.close();
