#!/usr/bin/env node
/**
 * Oculus (1.3): stills from the real style, for looking at (local only).
 *   node scripts/oculus/stills.mjs --rooms oculus,cross --shots all --song silver-bullet-nobody-else --times 20,41
 *     [--size 1280x720] [--quality high] [--palette 0] [--opts '{"palMix":0}'] [--out verify/oculus-build/stills]
 *     [--scene '{"still":true,"instant":true}']
 *     [--strip 6x0.1]  (instead of one frame at each time: n frames, so many seconds apart)  [--warm 6]
 * --shots fly: no fixed camera, the room's own flight; auto: no fixed room either.
 * Writes <room>-<shot>-<time>.jpg and prints each picture's numbers: mean, share under 16/255, share over 250/255.
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const SHOTS = { oculus: ['edge', 'wade', 'round', 'under'], cross: ['steps', 'ledge', 'low', 'behind'], baths: ['ledge', 'channel', 'stone', 'corner'], atrium: ['hall', 'ripples', 'island', 'terrace'], portals: ['axis', 'through', 'side', 'face'], stair: ['foot', 'climb', 'water'] };
const rooms = opt('rooms', Object.keys(SHOTS).join()).split(','), want = opt('shots', 'first'), song = opt('song', 'silver-bullet-nobody-else'), times = opt('times', '20').split(',').map(Number);
const [W, H] = opt('size', '1280x720').split('x').map(Number), OUT = opt('out', 'verify/oculus-build/stills'), PORT = process.env.SONORA_HARNESS_PORT || 5209, warm = Number(opt('warm', 6)), [sn, sd] = opt('strip', '1x0').split('x').map(Number);
const wav = existsSync(`local-media/songs/_cache/${song}.wav`) ? `/local-media/songs/_cache/${song}.wav` : null, extra = opt('query', '');
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 100; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const room of rooms) for (const shot of want === 'all' ? SHOTS[room] : want === 'first' ? [SHOTS[room][0]] : want.split(',')) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 400))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|READ-usage/.test(m.text())) console.log(`  [${m.type()}]`, m.text().slice(0, 500)); });
    await p.goto(`http://localhost:${PORT}/web.html?harness=1${shot === 'auto' ? '' : `&oculusRoom=${room}`}${['fly', 'auto'].includes(shot) ? '' : `&camShot=${shot}`}${extra ? `&${extra}` : ''}`);
    await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate((c) => window.__sonora.configure(c), { style: 'oculus', variant: 'oculus', quality: opt('quality', 'high'), palette: Number(opt('palette', 0)), drift: false, options: JSON.parse(opt('opts', '{}')), ...(opt('scene', '') ? { scene: JSON.parse(opt('scene')) } : {}) });
    if (wav) await p.evaluate((u) => window.__sonora.loadTrackUrl(u), wav); else await p.evaluate((n) => window.__sonora.loadTrack(n), song);
    let at = 0;
    for (const t of times) {
      const w = Math.min(warm, t - at); await p.evaluate((s) => window.__sonora.analyseOnly(s), Math.max(0, t - at - w));
      for (let k = 0; k < w; k += 2) await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [Math.min(2, w - k), 1 / 60]);
      at = t;
      for (let k = 0; k < sn; k++) {
        if (k) { await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [sd, 1 / 60]); at += sd; }
        const { u, n } = await p.evaluate(async () => {
          const u = window.__sonora.snapshot('image/jpeg', 0.93), m = new Image(); m.src = u; await m.decode();
          const c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, m.width, m.height).data; let s = 0, lo = 0, hi = 0;
          for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; if (l < 16) lo++; if (d[i] >= 250 || d[i + 1] >= 250 || d[i + 2] >= 250) hi++; }
          const q = d.length / 4; return { u, n: [s / q / 255, lo / q, hi / q] };
        });
        const name = `${room}-${shot}-${String(t).padStart(3, '0')}${sn > 1 ? `-${k}` : ''}${H > W ? '-tall' : ''}`;
        writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
        console.log(`${name.padEnd(28)} mean ${n[0].toFixed(3)}  dark ${(n[1] * 100).toFixed(0)}%  clipped ${(n[2] * 100).toFixed(1)}%`);
      }
    }
    await p.close();
  }
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
