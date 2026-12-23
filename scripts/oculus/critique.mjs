#!/usr/bin/env node
/**
 * Oculus (1.3): the pictures and numbers the critique is made from (local only: real songs). For each room, song and
 * moment (calm, build, kick, snare, drop; from moments.mjs) a one-second strip of six frames, with its numbers:
 * mean, share under 16/255 (dark), share at 250/255 or over (clipped), and key to shadow (the light of the brightest
 * twentieth of the frame over that of the darkest quarter).
 *   node scripts/oculus/critique.mjs --song <name> [--rooms a,b] [--size 960x540 | 540x960] [--out dir] [--palette 0]
 */
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const FIRST = { oculus: 'edge', cross: 'steps', baths: 'ledge', atrium: 'hall', portals: 'axis', stair: 'foot' };
const rooms = opt('rooms', Object.keys(FIRST).join()).split(','), song = opt('song', 'silver-bullet-nobody-else'), [W, H] = opt('size', '960x540').split('x').map(Number), OUT = opt('out', 'verify/oculus-build/critique'), PORT = process.env.SONORA_HARNESS_PORT || 5209;
const M = JSON.parse(readFileSync('verify/oculus-build/moments.json', 'utf8'))[song], tag = song.split('-')[0], tall = H > W;
// Frames, in seconds round the moment: closer together where things are fast.
const AT = { calm: [0, 0.2, 0.4, 0.6, 0.8, 1], build: [-0.6, -0.4, -0.2, 0, 0.2, 0.4], kick: [-0.05, 0, 0.05, 0.12, 0.3, 0.6], snare: [-0.05, 0, 0.05, 0.12, 0.3, 0.6], drop: [-0.1, 0.05, 0.2, 0.4, 0.7, 1.1] };
const steps = Object.keys(AT).filter((k) => M[k] !== null).sort((a, b) => M[a] - M[b]);
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 100; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${tag}${tall ? '-tall' : ''}.json`, res = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const room of rooms) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 400)));
    await p.goto(`http://localhost:${PORT}/web.html?harness=1&oculusRoom=${room}&camShot=${FIRST[room]}`); await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate((c) => window.__sonora.configure(c), { style: 'oculus', variant: 'oculus', quality: 'high', palette: Number(opt('palette', 0)), drift: false, options: JSON.parse(opt('opts', '{}')) });
    await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${song}.wav`);
    let at = 0;
    // The song is played from the start (at Low until a second before a picture): builds and drops need what came before.
    const q = (l) => p.evaluate((c) => window.__sonora.configure(c), { quality: l }), play = async (s) => { for (let k = 0; k < s - 1e-6; k += 2) await p.evaluate(([x, d]) => window.__sonora.advance(x, d), [Math.min(2, s - k), 1 / 60]); };
    const go = async (t) => { if (t - at > 1.5) { await q('low'); await play(t - at - 1); await q('high'); at = t - 1; } await play(t - at); at = t; };
    for (const s of steps) {
      await p.evaluate(([w, h, n]) => { const c = document.createElement('canvas'); c.width = w * n; c.height = h; window.__strip = { c, x: c.getContext('2d'), n: 0, m: [] }; }, [W, H, AT[s].length]);
      for (const [i, o] of AT[s].entries()) {
        await go(M[s] + o);
        await p.evaluate(async ([w, h]) => {
          const S = window.__strip, m = new Image(); m.src = window.__sonora.snapshot('image/jpeg', 0.95); await m.decode(); S.x.drawImage(m, S.n * w, 0, w, h);
          const d = S.x.getImageData(S.n * w, 0, w, h).data, q = d.length / 4, L = new Float32Array(q); let mean = 0, lo = 0, hi = 0; S.n++;
          for (let i = 0; i < q; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; mean += l; if (l < 16) lo++; if (r >= 250 || g >= 250 || b >= 250) hi++; L[i] = (l / 255) ** 2.2; }
          L.sort(); const avg = (a, z) => { let s = 0; for (let i = a; i < z; i++) s += L[i]; return s / (z - a); };
          S.m.push([mean / q / 255, lo / q, hi / q, avg(Math.floor(q * 0.95), q) / Math.max(1e-5, avg(0, Math.floor(q * 0.25)))]);
        }, [W, H]);
      }
      const { u, m } = await p.evaluate(() => ({ u: window.__strip.c.toDataURL('image/jpeg', 0.9), m: window.__strip.m }));
      const f = `${room}-${tag}-${s}${tall ? '-tall' : ''}`; writeFileSync(`${OUT}/${f}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      const g = (k, fn) => fn(...m.map((x) => x[k])); (res[room] ??= {})[s] = { mean: [g(0, Math.min), g(0, Math.max)], dark: m.reduce((a, x) => a + x[1], 0) / m.length, clip: g(2, Math.max), key: m.map((x) => x[3]).sort((a, c) => a - c)[3] };
      const r = res[room][s]; console.log(`${f.padEnd(30)} mean ${r.mean.map((x) => x.toFixed(3)).join('–')}  dark ${(r.dark * 100).toFixed(0)}%  clipped ${(r.clip * 100).toFixed(1)}%  key:shadow ${r.key > 9999 ? '>9999' : r.key.toFixed(0)}`);
    }
    await p.close();
  }
  // (Another run may have written its rooms meanwhile.)
  const now = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}; for (const r of rooms) now[r] = res[r]; writeFileSync(file, JSON.stringify(now, null, 1));
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
