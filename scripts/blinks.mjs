// Single frames that go wrong: a whole track, frame by frame, and every frame where a large part of the picture drops to under half of what it is both just before and just after.
// That is what one broken pixel looks like once the bloom has spread it (a NaN: see D144); it comes once in some hundred frames or thousands, so short windows miss it.
// (Large: 30% of what is lit. A broken pixel took all of it; glass turning fast close to the camera, its lamps on one facet and then the next, reached 21%.)
//   node scripts/blinks.mjs ferro fibre oculus@oculusRoom=baths obsidian:2 …      [--track house-124] [--fps 60] [--secs whole] [--lanes 4] [--quality high]
// A job: style[:palette][@query][#the style's settings, as JSON]. Exits 1 if any frame blinks. Port 5271 (SONORA_HARNESS_PORT).
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, jobs = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const TRACK = opt('--track', 'house-124'), FPS = Number(opt('--fps', 60)), LANES = Number(opt('--lanes', 4)), QUALITY = opt('--quality', 'high'), PORT = process.env.SONORA_HARNESS_PORT || 5271, dt = 1 / FPS;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
let bad = 0;
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const run = async (job) => {
    const [, style, palette = '0', query = '', set] = /^([\w-]+)(?::(\d+))?(?:@([^#]*))?(?:#(.*))?$/.exec(job), p = await b.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => { bad++; console.log(`${job}: ${e.message.slice(0, 200)}`); });
    await p.goto(`http://localhost:${PORT}/web.html?harness=1${query ? `&${query}` : ''}`); await p.waitForFunction(() => window.__sonora?.ready === true, null, { timeout: 60000 });
    await p.evaluate((c) => window.__sonora.configure(c), { style, variant: style, depth: false, drift: false, palette: Number(palette), quality: QUALITY, options: set ? JSON.parse(set) : undefined });
    const secs = Math.min(Number(opt('--secs', 1e9)), await p.evaluate((n) => { const m = window.__sonora.tracks[n]; return m.duration ?? m.secs ?? m.length ?? 96; }, TRACK)), n = Math.floor(secs * FPS) - 2;
    await p.evaluate((t) => window.__sonora.loadTrack(t), TRACK);
    let a = null, c = null, at = -1; const hits = [];
    for (let f = 0; f < n; f += 120) for (const x of await p.evaluate(([k, d]) => Array.from({ length: k }, () => { const t = window.__sonora.exposureTrace(d, d); return t.tiles[0]; }), [Math.min(120, n - f), dt])) {
      at++; if (a) { let lit = 0, out = 0; for (let i = 0; i < x.length; i++) { const lo = Math.min(a[i], x[i]); if (lo > 0.012) { lit++; if (c[i] < 0.5 * lo) out++; } } if (lit > 3 && out > 0.3 * lit) hits.push(`${((at - 1) * dt).toFixed(2)} s (${Math.round((100 * out) / lit)}%)`); }
      a = c; c = x;
    }
    if (hits.length) bad++; console.log(`${hits.length ? 'BLINKS' : 'steady'}  ${job.padEnd(34)} ${TRACK} ${n} frames at ${FPS} fps${hits.length ? `: ${hits.length}, at ${hits.slice(0, 8).join(', ')}` : ''}`); await p.close();
  };
  const q = [...jobs]; await Promise.all(Array.from({ length: LANES }, async () => { while (q.length) { const j = q.shift(); await run(j).catch((e) => { bad++; console.log(`${j}: ${e.message.slice(0, 200)}`); }); } }));
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
process.exit(bad ? 1 : 0);
