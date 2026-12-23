#!/usr/bin/env node
/**
 * Oculus (1.3): where in a song its calm, build, kick, snare and drop are, for critique.mjs. Writes verify/oculus-build/moments.json.
 *   node scripts/oculus/moments.mjs <song …>   (songs: WAV names under local-media/songs/_cache)
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const PORT = process.env.SONORA_HARNESS_PORT || 5215, OUT = 'verify/oculus-build/moments.json', END = 112;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 100; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  mkdirSync('verify/oculus-build', { recursive: true });
  const all = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
  await Promise.all(process.argv.slice(2).map(async (song) => {
    const p = await b.newPage({ viewport: { width: 160, height: 90 } });
    await p.goto(`http://localhost:${PORT}/web.html?harness=1`); await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate(() => window.__sonora.configure({ style: 'aura', quality: 'low', drift: false }));
    await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${song}.wav`);
    for (let k = 0; k < END; k += 4) await p.evaluate(() => window.__sonora.advance(4, 1 / 60));
    const { hits, events } = await p.evaluate(() => ({ hits: window.__sonora.hitLog(), events: window.__sonora.events.map((e) => ({ type: e.type, t: e.time ?? e.t })) }));
    // Peaks of a band's hits, one per 0.2 s.
    const peaks = (k) => { const o = []; for (const h of hits) { const v = h[k]; if (v < 0.25) continue; const l = o[o.length - 1]; if (l && h.t - l.t < 0.2) { if (v > l.v) { l.t = h.t; l.v = v; } } else o.push({ t: h.t, v }); } return o; };
    const K = peaks('bass'), S = peaks('mid'), drops = events.filter((e) => e.type === 'drop').map((e) => e.t).filter((t) => t > 12), builds = events.filter((e) => e.type === 'build').map((e) => e.t);
    const drop = drops[1] ?? drops[0] ?? null, near = (l, t, d) => l.some((x) => x.t !== t && Math.abs(x.t - t) < d);
    const from = (drop ?? 30) + 5, kick = K.filter((x) => x.t > from && x.t < from + 14 && !near(S, x.t, 0.12)).sort((a, c) => c.v - a.v)[0], snare = S.filter((x) => x.t > from && x.t < from + 14 && !near(K, x.t, 0.12)).sort((a, c) => c.v - a.v)[0];
    let calm = [0, 1e9]; for (let t = 5; t < END - 8; t += 0.5) { const n = [...K, ...S].filter((x) => x.t > t - 3 && x.t < t + 1.5).reduce((a, x) => a + x.v, 0); if (n < calm[1] - 1e-6) calm = [t, n]; }
    all[song] = { calm: calm[0], build: drop ? drop - 0.5 : builds[0] ? builds[0] + 4 : null, kick: kick?.t ?? null, snare: snare?.t ?? null, drop, kicksPerSecond: +(K.length / END).toFixed(2), snaresPerSecond: +(S.length / END).toFixed(2), events: events.filter((e) => e.type !== 'beat').map((e) => `${e.type}@${e.t?.toFixed(1)}`).join(' ') };
    console.log(song, JSON.stringify(all[song]));
  }));
  writeFileSync(OUT, JSON.stringify(all, null, 1));
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
