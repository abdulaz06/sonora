#!/usr/bin/env node
// Echo's variety gate (1.3, D110): three minutes of Echo on each test track (looped when shorter), every move danced
// logged (?echoLog), for the 1.2.2 set (?hide13) and the 1.3 set. Per run: distinct moves (and distinct ignoring
// mirrors), the most appearances of any one move, the shortest gap before a move comes back (s).
//   node scripts/echo/variety-gate.mjs [out.json] [--tracks house-124,dense-128] [--private]
// Gate (1.3): at least 20 distinct moves in 3 minutes and no move more than twice, on every test track.
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { metrics } from './variety-metrics.mjs';

const args = process.argv.slice(2);
const out = args.find((a) => a.endsWith('.json')) ?? 'verify/echo-1.3/variety.json';
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const TRACKS = opt('--tracks', 'house-124,dense-128,halftime-140,ambient-pad').split(',');
const SECONDS = Number(opt('--seconds', '180'));
const PORT = process.env.SONORA_HARNESS_PORT || 5203;
export const GATE = { distinct: 20, maxRepeat: 2 };

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify', ...(args.includes('--private') ? { SONORA_PRIVATE: '1' } : {}) } });
const kill = () => { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } };

try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 400)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const results = [];
  for (const mode of ['1.2.2', '1.3']) for (const track of TRACKS) {
    const p = await b.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('  [page exception]', e.message.slice(0, 300)));
    await p.goto(`http://localhost:${PORT}/web.html?harness=1&echoLog${mode === '1.2.2' ? '&hide13' : ''}`);
    await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate(() => window.__sonora.configure({ style: 'echo', variant: 'glow', quality: 'low', palette: 0, drift: false }));
    let t = 0;
    while (t < SECONDS) {
      const { duration } = await p.evaluate((n) => window.__sonora.loadTrack(n), track);
      const run = Math.min(duration - 0.2, SECONDS - t);
      for (let s = 0; s < run; s += 10) await p.evaluate(([d]) => window.__sonora.advance(d, 1 / 30), [Math.min(10, run - s)]);
      t += run;
    }
    const log = await p.evaluate(() => window.__echoMoves ?? []);
    const m = metrics(log, SECONDS);
    results.push({ mode, track, ...m, log });
    console.log(`${mode.padEnd(6)} ${track.padEnd(14)} changes ${m.changes}  distinct ${m.distinct} (${m.distinctBase} ignoring mirrors)  max ${m.maxRepeat}×  shortest gap ${m.shortestGap} s`);
    await p.close();
  }
  await b.close();
  const gate = results.filter((r) => r.mode === '1.3').every((r) => r.distinct >= GATE.distinct && r.maxRepeat <= GATE.maxRepeat);
  writeFileSync(out, JSON.stringify({ seconds: SECONDS, gate: GATE, pass: gate, results }, null, 1));
  console.log(`variety gate (1.3: ≥ ${GATE.distinct} distinct, none > ${GATE.maxRepeat}×): ${gate ? 'PASS' : 'FAIL'}`);
} finally { kill(); }
