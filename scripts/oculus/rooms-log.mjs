#!/usr/bin/env node
/**
 * Oculus (1.3): when does Auto change rooms? Plays whole songs (small, low quality) and writes down every change of room next to
 * what the music did round it: the kicks before and after, builds and drops.
 * What the rule heard goes to verify/oculus-build/doors-<song>.json, for doors-sim.mjs.
 *   node scripts/oculus/rooms-log.mjs <song …>   (songs: WAV names under local-media/songs/_cache)
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const PORT = process.env.SONORA_HARNESS_PORT || 5217;
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: `node_modules/.vite-verify${PORT}` } });
try {
  for (let i = 0; i < 100; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  await Promise.all(process.argv.slice(2).map(async (song) => {
    const p = await b.newPage({ viewport: { width: 160, height: 90 } }); p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 300)));
    await p.goto(`http://localhost:${PORT}/web.html?harness=1&oculusLog=1`); await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate(() => window.__sonora.configure({ style: 'oculus', variant: 'oculus', quality: 'low', palette: 0, drift: false }));
    const { duration } = await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${song}.wav`), log = []; let last = '';
    // (A pause for the page every two seconds: the next room is got ready in the background.)
    for (let t = 0; t < duration; t += 2) { for (const [at, s] of await p.evaluate((t) => { const o = []; for (let k = 0; k < 8; k++) { window.__sonora.advance(0.25, 1 / 30); o.push([t + (k + 1) * 0.25, window.__sonora.scene()]); } return o; }, t)) { if (s !== last) { log.push([at, s]); last = s; } } await p.waitForTimeout(12); }
    mkdirSync('verify/oculus-build', { recursive: true }); writeFileSync(`verify/oculus-build/doors-${song}.json`, JSON.stringify(await p.evaluate(() => window.__doors.map((x) => x.map((v) => Math.round(v * 100) / 100)))));
    const { hits, ev } = await p.evaluate(() => ({ hits: window.__sonora.hitLog(), ev: window.__sonora.events.map((e) => ({ type: e.type, t: e.time ?? e.t })) }));
    const kicks = []; for (const h of hits) if (h.bass > 0.45 && (!kicks.length || h.t - kicks.at(-1) > 0.2)) kicks.push(h.t);
    const rate = (a, z) => (kicks.filter((k) => k >= a && k < z).length / (z - a)).toFixed(1), bar = Array.from({ length: Math.ceil(duration / 4) }, (_, i) => { const r = +rate(i * 4, i * 4 + 4); return r > 1.2 ? '#' : r > 0.4 ? '+' : '.'; }).join('');
    console.log(`${song} (${duration.toFixed(0)} s)\n  kicks, 4 s a sign  ${bar}\n  ${ev.filter((e) => ['build', 'drop', 'breakdown', 'trackChange'].includes(e.type)).map((e) => `${e.type}@${e.t?.toFixed(0)}`).join(' ')}\n${log.slice(1).map(([t, s]) => `  ${t.toFixed(1)} s: ${s} (kicks a second: ${rate(t - 25, t - 12)} well before, ${rate(t - 9, t)} on the way out, ${rate(t, t + 8)} after)`).join('\n') || '  no change'}`);
    await p.close();
  }));
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
