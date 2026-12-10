// Events (build, drop, breakdown) the app hears in each local song: picks review clip windows.
//   node scripts/song-events.mjs [song ...]   (names under local-media/songs/_cache, without .wav)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
const songs = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('local-media/songs/_cache').filter((f) => f.endsWith('.wav')).map((f) => f.slice(0, -4));
const PORT = process.env.SONORA_HARNESS_PORT || 5213;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
const kill = () => { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } };
const out = {};
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 400)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const s of songs) {
    const p = await b.newPage({ viewport: { width: 320, height: 180 } });
    await p.goto(`http://localhost:${PORT}/web.html?harness=1`);
    await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate(() => window.__sonora.configure({ style: 'halo', quality: 'low' }));
    const { duration } = await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${s}.wav`);
    const ev = [];
    for (let t = 0; t < duration - 0.5; t += 5) {
      const n = await p.evaluate(() => window.__sonora.events.length);
      await p.evaluate((d) => window.__sonora.advance(d, 1 / 20), Math.min(5, duration - 0.5 - t));
      const e = await p.evaluate((k) => window.__sonora.events.slice(k).map((x) => x.type), n);
      for (const x of e) if (x !== 'bigHit') ev.push(`${x}@${Math.round(t)}`);
    }
    out[s] = { duration: Math.round(duration), events: ev };
    console.log(s, Math.round(duration), ev.join(' '));
    await p.close();
  }
  await b.close();
  writeFileSync('verify/review-1.3a/song-events.json', JSON.stringify(out, null, 1));
} finally { kill(); }
