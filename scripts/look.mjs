#!/usr/bin/env node
/**
 * Any style, looked at: stills, strips and one contact sheet (local only).
 *   node scripts/look.mjs --style ferro --song silver-bullet-nobody-else --times 20,41.5 [--strip 8x0.1] [--sheet name]
 *     [--size 1280x720] [--quality high] [--palette 0] [--opts '{}'] [--query 'camShot=eye'] [--scene '{}'] [--warm 6] [--out verify/look] [--cols 4] [--thumb 640]
 * Several jobs at once: --job 'song=…;times=…;query=…' (repeat it; each may override any option). Prints each picture's mean, share under 16/255, share clipped.
 */
import { chromium } from 'playwright';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import ffmpeg from 'ffmpeg-static';
const argv = process.argv.slice(2), base = {}, jobs = [];
for (let i = 0; i < argv.length; i += 2) { const k = argv[i].slice(2); if (k === 'job') jobs.push(Object.fromEntries(argv[i + 1].split(';').filter(Boolean).map((x) => [x.slice(0, x.indexOf('=')).trim(), x.slice(x.indexOf('=') + 1)]))); else base[k] = argv[i + 1]; }
const all = (jobs.length ? jobs : [{}]).map((j) => ({ style: 'oculus', song: 'silver-bullet-nobody-else', times: '20', size: '1280x720', quality: 'high', palette: '0', opts: '{}', query: '', scene: '', warm: '6', strip: '1x0', name: '', ...base, ...j }));
const OUT = base.out ?? 'verify/look', PORT = process.env.SONORA_HARNESS_PORT || 5211, made = [];
if (await fetch(`http://localhost:${PORT}/`).then(() => true, () => false)) throw new Error(`port ${PORT} is taken`);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: process.env.LOOK_CACHE || 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 100; i++) { if (await fetch(`http://localhost:${PORT}/web.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 300)); }
  mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const one = async (o, n) => {
    const [W, H] = o.size.split('x').map(Number), [sn, sd] = o.strip.split('x').map(Number), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), wav = existsSync(`local-media/songs/_cache/${o.song}.wav`);
    p.on('pageerror', (e) => console.log('  [error]', e.message.slice(0, 600))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ReadPixels|READ-usage|too many active/i.test(m.text())) console.log(`  [${m.type()}]`, m.text().slice(0, 900)); });
    await p.goto(`http://localhost:${PORT}/web.html?harness=1${o.query ? `&${o.query}` : ''}`); await p.waitForFunction(() => window.__sonora?.ready === true);
    await p.evaluate((c) => window.__sonora.configure(c), { style: o.style, variant: o.variant ?? o.style, quality: o.quality, palette: Number(o.palette), drift: false, options: JSON.parse(o.opts), ...(o.scene ? { scene: JSON.parse(o.scene) } : {}) });
    if (wav) await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/local-media/songs/_cache/${o.song}.wav`); else await p.evaluate((s) => window.__sonora.loadTrack(s), o.song);
    let at = 0;
    for (const t of o.times.split(',').map(Number)) {
      const w = Math.min(Number(o.warm), t - at); await p.evaluate((s) => window.__sonora.analyseOnly(s), Math.max(0, t - at - w));
      for (let k = 0; k < w; k += 2) await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [Math.min(2, w - k), 1 / 60]);
      at = t;
      for (let k = 0; k < sn; k++) {
        if (k) { await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [sd, 1 / 60]); at += sd; }
        const { u, m } = await p.evaluate(async () => { const u = window.__sonora.snapshot('image/jpeg', 0.93), m = new Image(); m.src = u; await m.decode(); const c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d'); x.drawImage(m, 0, 0); const d = x.getImageData(0, 0, m.width, m.height).data; let s = 0, lo = 0, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; if (l < 16) lo++; if (Math.max(d[i], d[i + 1], d[i + 2]) >= 250) hi++; } const q = d.length / 4; return { u, m: [s / q / 255, lo / q, hi / q] }; });
        const name = `${o.name || `${o.style}-${n}`}-${String(t).padStart(3, '0')}${sn > 1 ? `-${String(k).padStart(2, '0')}` : ''}`, f = `${OUT}/${name}.jpg`;
        writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); made.push([n, t, k, f]); console.log(`${name.padEnd(30)} mean ${m[0].toFixed(3)}  dark ${(m[1] * 100).toFixed(0)}%  clipped ${(m[2] * 100).toFixed(1)}%`);
      }
    }
    await p.close();
  };
  // Three at a time.
  const q = all.map((o, n) => () => one(o, n).catch((e) => console.log(`  job ${n}: ${e.message.slice(0, 300)}`))); await Promise.all([0, 1, 2].map(async () => { while (q.length) await q.shift()(); }));
  await b.close();
  if (base.sheet) { made.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]); const c = Number(base.cols ?? 4), w = Number(base.thumb ?? 640), r = Math.ceil(made.length / c), L = `${OUT}/${base.sheet}.txt`; writeFileSync(L, made.map((m) => `file '${m[3].split('/').pop()}'\nduration 1`).join('\n')); spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', L, '-vf', `scale=${w}:-2,tile=${c}x${r}:padding=4`, '-frames:v', '1', '-q:v', '2', `${OUT}/${base.sheet}.jpg`], { stdio: 'inherit' }); }
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
