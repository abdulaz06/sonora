#!/usr/bin/env node
// WebKit rendering audit: every art style × look × view rendered through the
// verify harness in Playwright's WebKit (the engine WKWebView uses on macOS)
// and in Chromium (WebView2's engine), side by side.
//
//   node scripts/webkit-audit.mjs [--out verify/webkit-audit] [--only ink,silk] [--size 960x540]
//
// For each combo: page errors / shader errors, the time to configure + first
// frame, and the mean luma / colour of a frame at the drop in both engines.
// Writes report.json, report.md and side-by-side PNGs (webkit | chromium).
//
// What this is and isn't: Playwright's WebKit on Windows is WebKit's own
// WebGL 2 implementation and shader validation on ANGLE's D3D11 back end. On a
// Mac, WKWebView runs ANGLE on Metal with Apple's GPU, so extension support,
// precision and performance can still differ. It catches WebKit-specific API
// and GLSL problems; it is not a substitute for the physical Mac checklist.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'verify/webkit-audit');
const ONLY = arg('only', '')?.split(',').filter(Boolean);
const [W, H] = arg('size', '960x540').split('x').map(Number);
const PORT = Number(process.env.SONORA_HARNESS_PORT || 5199);
const BASE = `http://localhost:${PORT}/web.html?harness=1`;
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-verify' } });
const kill = () => { try { if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); else server.kill(); } catch { /* gone */ } };
process.on('exit', kill);

/** WebGL 2 facts the styles depend on. */
const PROBE = () => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  if (!gl) return { webgl2: false };
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const want = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_float_blend', 'KHR_parallel_shader_compile',
    'WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc',
    'EXT_texture_compression_rgtc', 'EXT_disjoint_timer_query_webgl2', 'OES_texture_half_float_linear', 'WEBGL_multi_draw'];
  const exts = gl.getSupportedExtensions() ?? [];
  return {
    webgl2: true,
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    glsl: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    maxRenderbuffer: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    maxSamples: gl.getParameter(gl.MAX_SAMPLES),
    maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS),
    maxUniformVectorsFs: gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS),
    highpFloatFs: gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision,
    extensions: Object.fromEntries(want.map((e) => [e, exts.includes(e)])),
    broadcastChannel: typeof BroadcastChannel === 'function',
    webCodecs: typeof VideoEncoder === 'function',
  };
};

async function open(engine) {
  const b = await (engine === 'webkit' ? webkit.launch({ headless: true }) : chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }));
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(`exception: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' || /shader|webgl|GL_/i.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  await p.goto(BASE);
  await p.waitForFunction(() => window.__sonora?.ready === true, null, { timeout: 60000 });
  await p.evaluate((n) => window.__sonora.loadTrack(n), 'house-124');
  return { b, p, errors };
}

/** Mean luma and mean RGB of a PNG screenshot, measured in the page (no image libraries). */
async function measure(page, png) {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 96; c.height = 54;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 96, 54);
    const d = x.getImageData(0, 0, 96, 54).data;
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; }
    const n = d.length / 4;
    return { luma: +((0.2126 * r + 0.7152 * g + 0.0722 * bl) / n / 255).toFixed(4), rgb: [r / n, g / n, bl / n].map((v) => Math.round(v)) };
  }, png.toString('base64'));
}

try {
  for (let i = 0; i < 120; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* wait */ } await new Promise((r) => setTimeout(r, 400)); }

  const engines = { webkit: await open('webkit'), chromium: await open('chromium') };
  const probe = { webkit: await engines.webkit.p.evaluate(PROBE), chromium: await engines.chromium.p.evaluate(PROBE) };
  const combos = await engines.chromium.p.evaluate(async () => {
    const { STYLES } = await import('/src/styles/registry.ts');
    const out = [];
    for (const s of STYLES) {
      for (const v of s.variants) {
        const views = s.supportsDepth ? [true, false] : [false];
        for (const depth of views) out.push({ style: s.id, category: s.category, variant: v.id, depth });
      }
    }
    return out;
  });
  const list = combos.filter((c) => !ONLY?.length || ONLY.includes(c.style));
  console.log(`webkit:   ${probe.webkit.renderer} · ${probe.webkit.version}`);
  console.log(`chromium: ${probe.chromium.renderer} · ${probe.chromium.version}`);
  console.log(`${list.length} combos`);

  const rows = [];
  for (const c of list) {
    const name = `${c.style}-${c.variant}-${c.depth ? 'depth' : 'flat'}`;
    const row = { ...c, name };
    const shots = {};
    for (const [eng, e] of Object.entries(engines)) {
      e.errors.length = 0;
      const t0 = Date.now();
      let ok = true;
      try {
        await e.p.evaluate((o) => window.__sonora.configure({ style: o.style, variant: o.variant, depth: o.depth, quality: 'medium', palette: 0, drift: false }), c);
        await e.p.evaluate(() => window.__sonora.seek?.(0));
        // Into the track's drop region (house-124 drops at 32 s): warm up, then the frame we measure.
        await e.p.evaluate(() => window.__sonora.advance(34, 1 / 30));
      } catch (err) {
        ok = false;
        e.errors.push(`harness: ${err.message}`);
      }
      const ms = Date.now() - t0;
      const png = await e.p.locator('canvas').first().screenshot();
      shots[eng] = png;
      row[eng] = { ok: ok && e.errors.length === 0, ms, errors: [...e.errors].slice(0, 5), ...(await measure(engines.chromium.p, png)) };
    }
    const dl = Math.abs(row.webkit.luma - row.chromium.luma);
    row.lumaDelta = +dl.toFixed(4);
    row.blank = row.webkit.luma < 0.002 && row.chromium.luma >= 0.01;
    row.flag = !row.webkit.ok || row.blank || dl > 0.08;
    writeFileSync(join(OUT, `${name}-webkit.png`), shots.webkit);
    writeFileSync(join(OUT, `${name}-chromium.png`), shots.chromium);
    rows.push(row);
    console.log(`${row.flag ? 'FLAG' : 'ok  '} ${name.padEnd(34)} webkit ${row.webkit.ok ? 'clean' : 'ERRORS'} luma ${row.webkit.luma} | chromium luma ${row.chromium.luma} (Δ ${row.lumaDelta}) ${row.webkit.errors[0] ?? ''}`);
  }

  const flagged = rows.filter((r) => r.flag);
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ probe, size: `${W}x${H}`, rows }, null, 1));
  const md = [
    '# WebKit rendering audit', '',
    `WebKit (Playwright, ANGLE/D3D11 on Windows): ${probe.webkit.renderer}, ${probe.webkit.version}`,
    `Chromium (Edge): ${probe.chromium.renderer}`, '',
    '## WebGL 2 facts', '', '| | WebKit | Chromium |', '|---|---|---|',
    ...['maxTexture', 'maxRenderbuffer', 'maxSamples', 'maxDrawBuffers', 'highpFloatFs', 'broadcastChannel', 'webCodecs'].map((k) => `| ${k} | ${probe.webkit[k]} | ${probe.chromium[k]} |`),
    ...Object.keys(probe.webkit.extensions ?? {}).map((k) => `| ${k} | ${probe.webkit.extensions[k]} | ${probe.chromium.extensions?.[k]} |`),
    '', `## Combos: ${rows.length}, flagged: ${flagged.length}`, '',
    '| combo | WebKit | luma WK / Cr | Δ | first errors |', '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.flag ? '**' + r.name + '**' : r.name} | ${r.webkit.ok ? 'clean' : 'errors'} | ${r.webkit.luma} / ${r.chromium.luma} | ${r.lumaDelta} | ${(r.webkit.errors[0] ?? '').replace(/\|/g, '/').slice(0, 120)} |`),
  ].join('\n');
  writeFileSync(join(OUT, 'report.md'), md + '\n');
  console.log(`\n${rows.length} combos, ${flagged.length} flagged → ${OUT}/report.md`);
  for (const e of Object.values(engines)) await e.b.close();
  process.exitCode = flagged.length ? 1 : 0;
} finally {
  kill();
}
