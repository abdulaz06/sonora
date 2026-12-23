#!/usr/bin/env node
/**
 * Oculus (1.3): bakes the rooms' light maps (scripts/oculus/bake/) into verify/oculus-build/raw/<room>-a.png, -b.png,
 * .bin; scripts/oculus/pack.py then packs them into src/assets/oculus/.
 *   node scripts/oculus/bake.mjs [room …] [--spp 1000] [--rays 500000] [--size 1024] [--out verify/oculus-build/raw]
 * Run it again whenever oculus-rooms.ts changes a room (a test compares the hash each map carries). Wants the GPU to itself.
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const ALL = ['oculus', 'cross', 'baths', 'atrium', 'portals', 'stair'], rooms = argv.filter((a) => ALL.includes(a));
const out = opt('--out', 'verify/oculus-build/raw'), PORT = process.env.SONORA_HARNESS_PORT || 5233;
mkdirSync(out, { recursive: true });
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 80; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 300, height: 200 } });
  p.on('console', (m) => { if (/shader|link|error/i.test(m.text())) console.log('  [page]', m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 600)));
  await p.goto(`http://localhost:${PORT}/scripts/oculus/bake/index.html`);
  await p.waitForFunction(() => window.bakeReady, null, { timeout: 60000 });
  p.setDefaultTimeout(0);
  for (const r of rooms.length ? rooms : ALL) {
    const o = await p.evaluate(([n, c]) => window.bake(n, c), [r, { spp: Number(opt('--spp', 1000)), rays: Number(opt('--rays', 500000)), size: Number(opt('--size', 1024)) }]);
    const w = (f, u) => { const d = Buffer.from(u.split(',').pop(), 'base64'); writeFileSync(`${out}/${r}${f}`, d); return `${(d.length / 1e6).toFixed(2)} MB`; };
    console.log(`${r}: ${w('-a.png', o.a)} + ${w('-b.png', o.b)} + ${w('.bin', o.bin)}  ${JSON.stringify(o.info)}`);
  }
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
