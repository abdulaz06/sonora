#!/usr/bin/env node
// 1.3 prototype review renders (local only: real songs never leave this machine).
//   node scripts/proto13.mjs <id> <style> <look> <song> <start> <secs> [stillAt]
// <song>: a WAV under local-media/songs/_cache (name without .wav) or a test track name.
// Writes verify/review-1.3a/<id>-clip.mp4 (960×540, 30 fps, the song's audio) and <id>-916.jpg (9:16 at stillAt).
// Env: P13_QUERY (extra page query), P13_FILTER (filter=...), P13_OPTS (JSON style options), P13_SIZE (WxH, default
// 960x540), P13_QUALITY (low / medium / high, default medium), P13_OUT (output folder), P13_FPS (frames a second, default 30), P13_WARM (seconds played before the start, default 8).
import { chromium } from 'playwright';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';

const [id, style, look, song, startS, secsS, stillS] = process.argv.slice(2);
const OUT = process.env.P13_OUT || 'verify/review-1.3a';
const [CW, CH] = (process.env.P13_SIZE || '960x540').split('x').map(Number);
const start = Number(startS), secs = Number(secsS), stillAt = Number(stillS ?? start + secs * 0.6);
const PORT = process.env.SONORA_HARNESS_PORT || 5207;
const scratch = join(process.env.TEMP || '/tmp', `sonora-p13-${id}`);
const songWav = existsSync(`local-media/songs/_cache/${song}.wav`) ? `local-media/songs/_cache/${song}.wav` : null;
const audio = songWav ?? `test-audio/${song}.wav`;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify', SONORA_PRIVATE: process.env.SONORA_PRIVATE || '' } });
const kill = () => { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } };
const FPS = Number(process.env.P13_FPS || 30), dt = 1 / 60;
async function page(b, W, H) {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('  [page exception]', e.message.slice(0, 300)));
  await p.goto(`http://localhost:${PORT}/web.html?harness=1${process.env.P13_FILTER ? `&filter=${process.env.P13_FILTER}` : ''}${process.env.P13_QUERY ? `&${process.env.P13_QUERY}` : ''}`);
  await p.waitForFunction(() => window.__sonora?.ready === true);
  await p.evaluate((c) => window.__sonora.configure(c), { style, variant: look, quality: process.env.P13_QUALITY || 'medium', palette: Number(process.env.P13_PALETTE ?? 0), drift: false, options: process.env.P13_OPTS ? JSON.parse(process.env.P13_OPTS) : undefined });
  if (songWav) await p.evaluate((u) => window.__sonora.loadTrackUrl(u), `/${songWav}`); else await p.evaluate((n) => window.__sonora.loadTrack(n), song);
  return p;
}
async function seek(p, t) {
  const warm = Math.min(Number(process.env.P13_WARM || 8), t);
  await p.evaluate((s) => window.__sonora.analyseOnly(s), Math.max(0, t - warm));
  for (let k = 0; k < warm; k += 2) await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [Math.min(2, warm - k), dt]);
}
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 400)); }
  mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  // Clip.
  rmSync(scratch, { recursive: true, force: true }); mkdirSync(scratch, { recursive: true });
  let p = await page(b, CW, CH);
  await seek(p, start);
  const n = Math.round(secs * FPS);
  for (let f = 0; f < n; f++) {
    await p.evaluate(([s, d]) => window.__sonora.advance(s, d), [1 / FPS, dt]);
    const url = await p.evaluate(() => window.__sonora.snapshot('image/jpeg', 0.92));
    writeFileSync(join(scratch, `f${String(f).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await p.close();
  spawnSync(ffmpegPath, ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(scratch, 'f%05d.jpg'), '-ss', String(start), '-t', String(secs), '-i', audio,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', join(OUT, `${id}-clip.mp4`)], { stdio: 'inherit' });
  // 9:16 still.
  p = await page(b, Math.round(CH * 9 / 16) * 2 > 1200 ? 608 : 540, Math.round(CH * 9 / 16) * 2 > 1200 ? 1080 : 960);
  await seek(p, stillAt);
  const url = await p.evaluate(() => window.__sonora.snapshot('image/jpeg', 0.92));
  writeFileSync(join(OUT, `${id}-916.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  // A frame from the clip's middle for the page (and for looking at).
  spawnSync(ffmpegPath, ['-y', '-loglevel', 'error', '-i', join(scratch, `f${String(Math.floor(n * 0.6)).padStart(5, '0')}.jpg`), join(OUT, `${id}-frame.jpg`)]);
  await b.close();
  rmSync(scratch, { recursive: true, force: true });
  console.log(`${id}: ${n} frames, ${audio} from ${start}s → ${OUT}/${id}-clip.mp4, -916.jpg`);
} finally { kill(); }
