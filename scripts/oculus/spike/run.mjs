#!/usr/bin/env node
/** Oculus plan (1.3): runs the real-time spike. node scripts/oculus/spike/run.mjs [room …] [--shots] [--cost [--fine]] [--spp n] [--out dir]
 *  Costs are of the lean mesh (light from a map); --fine times the finely cut one the shots use (light at vertices). */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const argv = process.argv.slice(2), out = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'verify/oculus-plan', PORT = process.env.SONORA_HARNESS_PORT || 5231;
const SPP = argv.includes('--spp') ? Number(argv[argv.indexOf('--spp') + 1]) : 1024;
const rooms = argv.filter((a) => ['oculus', 'cross', 'baths', 'atrium', 'portals', 'stair'].includes(a));
mkdirSync(out, { recursive: true });
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 80; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  p.on('console', (m) => console.log('  [page]', m.text().slice(0, 1500))); p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 600)));
  await p.goto(`http://localhost:${PORT}/scripts/oculus/spike/index.html`);
  await p.waitForFunction(() => window.spike, null, { timeout: 60000 });
  const table = {};
  for (const r of rooms.length ? rooms : ['oculus', 'cross', 'baths', 'atrium', 'portals', 'stair']) {
    const i = await p.evaluate((n) => window.spike.load(...n), [r, SPP]);
    console.log(`${r}: ${i.tris} triangles, baked in ${(i.bakeMs / 1000).toFixed(1)} s, shaders ${i.compileMs.toFixed(0)} ms`);
    if (argv.includes('--shots')) for (const [cam, w, h] of [['wide', 1920, 1080]]) writeFileSync(`${out}/${r}-live.jpg`, Buffer.from((await p.evaluate((a) => window.spike.shot(...a), [cam, w, h, 'high', argv.includes('--lean')])).split(',')[1], 'base64'));
    if (argv.includes('--nans')) console.log('  ', await p.evaluate(() => window.spike.nans()));
    if (argv.includes('--cost')) for (const q of ['high', 'medium', 'low']) for (const [w, h] of [[1920, 1080], [2560, 1600]]) {
      const v = []; for (let k = 0; k < 3; k++) v.push(await p.evaluate((a) => window.spike.cost(...a), [w, h, q, !argv.includes('--fine')]));
      v.sort((x, y) => x - y); (table[r] ??= {})[`${q} ${w}x${h}`] = +v[1].toFixed(2);
    }
    if (table[r]) console.log(`  ${JSON.stringify(table[r])}`);
  }
  if (argv.includes('--cost')) writeFileSync(`${out}/cost.json`, JSON.stringify(table, null, 1));
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
