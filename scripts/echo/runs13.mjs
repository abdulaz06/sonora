#!/usr/bin/env node
// Echo 1.3 review runs: three minutes of Echo Glow on real songs (local only), a frame every 6 s with the move
// being danced, and the move log (variety on real music).
//   node scripts/echo/runs13.mjs <outDir> <song>[:label] ...    (songs under local-media/songs/_cache, no .wav)
// Env: RUN_QUERY (extra page query, e.g. hide13 for the 1.2.2 set), SONORA_PRIVATE=1 (with the private moves).
import { chromium } from 'playwright';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { metrics } from './variety-metrics.mjs';

const [outDir, ...songs] = process.argv.slice(2);
const SECONDS = 180, EVERY = 6;
const PORT = process.env.SONORA_HARNESS_PORT || 5215;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
const kill = () => { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } };
const summary = [];
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 400)); }
  mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const arg of songs) {
    const [song, label = song] = arg.split(':');
    const p = await b.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('  [page exception]', e.message.slice(0, 300)));
    await p.goto(`http://localhost:${PORT}/web.html?harness=1&echoLog${process.env.RUN_QUERY ? `&${process.env.RUN_QUERY}` : ''}`);
    await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate(() => window.__sonora.configure({ style: 'echo', variant: 'glow', quality: 'medium', palette: 0, drift: false }));
    await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${song}.wav`);
    const dir = join(outDir, label);
    mkdirSync(dir, { recursive: true });
    const shots = [];
    for (let t = EVERY; t <= SECONDS; t += EVERY) {
      await p.evaluate(([s]) => window.__sonora.advance(s, 1 / 30), [EVERY]);
      const url = await p.evaluate(() => window.__sonora.snapshot('image/jpeg', 0.9));
      const f = join(dir, `t${String(t).padStart(3, '0')}.jpg`);
      writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
      const log = await p.evaluate(() => window.__echoMoves ?? []);
      shots.push({ t, file: f, move: log.length ? log[log.length - 1].move : '' });
    }
    const log = await p.evaluate(() => window.__echoMoves ?? []);
    const m = metrics(log, SECONDS);
    writeFileSync(join(dir, 'log.json'), JSON.stringify({ song, label, ...m, log, shots }, null, 1));
    summary.push({ song, label, ...m });
    console.log(`${label.padEnd(10)} ${song.padEnd(40)} changes ${m.changes}  distinct ${m.distinct} (${m.distinctBase} ignoring mirrors)  max ${m.maxRepeat}×  shortest gap ${m.shortestGap} s`);
    // Contact sheet: 6 × 5, time and move under each frame.
    spawnSync(process.env.SONORA_PY || 'python', ['-I', '-c', `
import sys, json
from PIL import Image, ImageDraw, ImageFont
d = json.load(open(sys.argv[1]))
f = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 13)
W, H, C = 480, 270, 6
R = (len(d['shots']) + C - 1) // C
S = Image.new('RGB', (W * C, (H + 22) * R), (8, 8, 10))
dr = ImageDraw.Draw(S)
for i, s in enumerate(d['shots']):
    x, y = (i % C) * W, (i // C) * (H + 22)
    S.paste(Image.open(s['file']), (x, y))
    dr.text((x + 6, y + H + 3), f"{s['t']}s  {s['move']}", fill=(236, 231, 223), font=f)
S.save(sys.argv[2], quality=85)`, join(dir, 'log.json'), join(outDir, `${label}-sheet.jpg`)], { stdio: 'inherit' });
    await p.close();
  }
  await b.close();
  writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 1));
} finally { kill(); }
