// Which shader costs what: one style's frame at the house-124 drop, the time the graphics card spends per program (timer queries).
//   node scripts/gpu-profile.mjs <style> [--q low,medium,high] [--size 1920x1080] [--query a=b&c=d] [--at 50] [--frames 90] [--options '{"stone":2}']
// A program is named by the first lines of its fragment shader that set it apart (its outputs and first uniforms).
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }, style = args[0], [W, H] = opt('--size', '1920x1080').split('x').map(Number), PORT = Number(process.env.SONORA_HARNESS_PORT || 5231);
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 300)); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl-developer-extensions', '--enable-privileged-webgl-extension'] });
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, use = P.useProgram, link = P.linkProgram, src = new WeakMap(), state = { on: false, open: null, done: [] }, name = (gl, prog) => {
      if (!prog) return 'none'; if (src.has(prog)) return src.get(prog); const f = gl.getAttachedShaders(prog)?.map((s) => gl.getShaderSource(s)).find((s) => /out\s+vec4|gl_FragColor/.test(s) && !/gl_Position/.test(s)) ?? ''; const u = [...f.matchAll(/uniform\s+(?:highp |mediump )?\w+\s+([^;]+);/g)].map((m) => m[1].replace(/\s+/g, '')).join(' ').slice(0, 90); src.set(prog, u || f.slice(-90).replace(/\s+/g, ' ')); return src.get(prog); };
    P.linkProgram = function (prog) { link.call(this, prog); name(this, prog); };
    P.useProgram = function (prog) { if (state.on) { const e = state.ext ??= this.getExtension('EXT_disjoint_timer_query_webgl2'); state.gl = this; if (e) { if (state.open) this.endQuery(e.TIME_ELAPSED_EXT); const q = this.createQuery(); this.beginQuery(e.TIME_ELAPSED_EXT, q); state.open = q; state.done.push([name(this, prog), q]); } } use.call(this, prog); };
    // (Waiting for the next frame is nobody's work: the last program's time ends where the frame is read back.)
    for (const k of ['readPixels', 'finish', 'flush', 'fenceSync']) { const was = P[k]; P[k] = function (...a) { if (state.on && state.open) { this.endQuery(state.ext.TIME_ELAPSED_EXT); state.open = null; } return was.apply(this, a); }; }
    window.__gpu = { start() { state.on = true; state.done = []; }, async stop() { const { gl, ext } = state; if (!ext) return null; if (state.open) gl.endQuery(ext.TIME_ELAPSED_EXT); state.open = null; state.on = false; gl.finish(); await new Promise((r) => setTimeout(r, 400)); const o = {}; for (const [n, q] of state.done) { const ok = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); if (ok) o[n] = (o[n] ?? 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; } return o; } };
  });
  await p.goto(`http://localhost:${PORT}/web.html?harness=1&${opt('--query', '')}`); await p.waitForFunction(() => window.__sonora?.ready === true);
  for (const q of opt('--q', 'low,medium,high').split(',')) {
    await p.evaluate((o) => window.__sonora.configure(o), { style, variant: style, depth: false, quality: q, palette: 0, drift: false, options: opt('--options') ? JSON.parse(opt('--options')) : undefined }); await p.evaluate(() => window.__sonora.loadTrack('house-124')); const at = Number(opt('--at', '50'));
    await p.evaluate((s) => window.__sonora.analyseOnly(s), at - 6); await p.evaluate(() => window.__sonora.advance(6, 1 / 60)); await p.evaluate(() => window.__sonora.frameCost(30, 1 / 60)); const n = Number(opt('--frames', '90'));
    await p.evaluate(() => window.__gpu.start()); await p.evaluate((k) => window.__sonora.frameCost(k, 1 / 60), n); const r = await p.evaluate(() => window.__gpu.stop()); if (!r) { console.log('no timer queries here'); break; }
    const all = Object.entries(r).sort((x, y) => y[1] - x[1]); console.log(`GPU ${style} ${q}: ${(all.reduce((s, x) => s + x[1], 0) / n).toFixed(2)} ms`); for (const [k, v] of all.slice(0, 9)) console.log(`  ${(v / n).toFixed(3)}  ${k}`);
  }
  await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
