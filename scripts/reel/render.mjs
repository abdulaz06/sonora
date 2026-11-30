#!/usr/bin/env node
// Reel / trailer renderer (local tool): a plan → video. Deterministic and
// offline: the engine renders in audio time at a fixed step through the verify
// harness (real GPU). Analysis always runs from the song's start; every shot
// warms up for PREROLL_S (or as much as there is) before its first frame, so
// nothing starts cold. Overlays (title, style line, mark, style labels, the
// app's now-playing toast, the lockup, text cards) are rendered once as
// transparent layers and composited with timed fades.
//
//   npm run reel -- <plan.json> [--draft] [--frames-only] [--encode-only] [--keep-frames]
//   npm run reel -- --queue        (every job in local-media/reels/queue.json)
//
// Outputs (plan.out, default local-media/reels/out/<date>-<slug>/): reel.mp4,
// reel-silent.mp4, cover.jpg, caption.txt, meta.json (+ ig-check/ after --ig-check).
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { analyse, CACHE, ensureWav, ffmpeg, findCover, listSongs, mmss, probeTags, REELS, ROOT, slugify } from './lib.mjs';
import { LABEL_TIMING, paletteName, styleLine, TOAST_TIMING } from './plan-lib.mjs';

// ── Tuning ──────────────────────────────────────────────────────
const PREROLL_S = 8;
const PORT = Number(process.env.REEL_PORT || 5209);
const FRAMES_ROOT = process.env.REEL_FRAMES || 'C:/Users/abdul/sonora-reel-frames';
const { in: LABEL_IN, hold: LABEL_HOLD, out: LABEL_OUT } = LABEL_TIMING;
const { in: TOAST_IN, hold: TOAST_HOLD, out: TOAST_OUT } = TOAST_TIMING;   // the app's NP_SHOW_MS
/** Per-style export tuning against compression (see the sprint log): temporal dither strength. */
const EXPORT = JSON.parse(readFileSync(join(ROOT, 'scripts', 'reel', 'export-tuning.json'), 'utf8'));

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function songFor(plan) {
  if (plan.track) return { slug: plan.track, title: plan.title ?? plan.track, artist: plan.artist ?? '', wavUrl: `/test-audio/${plan.track}.wav`, wav: join(ROOT, 'test-audio', `${plan.track}.wav`) };
  const s = listSongs().find((x) => x.file === plan.song || x.slug === plan.song);
  if (!s) throw new Error(`song not found in local-media/songs: ${plan.song}`);
  const tags = probeTags(s.path);
  const wav = ensureWav(s);
  return { ...s, ...tags, title: plan.title ?? tags.title.replace(/\s*\((clean|explicit)\)/i, ''), artist: plan.artist ?? tags.artist.replace(/\s*\(feat\..*?\)/i, ''), wav, wavUrl: `/local-media/songs/_cache/${s.slug}.wav` };
}

async function startServer() {
  const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: ROOT, shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-reel' } });
  const kill = () => { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } };
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) return kill; } catch { /* wait */ } await wait(400); }
  kill();
  throw new Error('vite did not start');
}

// ── One colour family (trailers): the album palette with its contrasting accent
// and highlight replaced by analogous tones, so every style shows the same shade.
const dec = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const enc = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(0, x) ** (1 / 2.4) - 0.055);
function toLab([r, g, b]) {
  const [R, G, B] = [dec(r), dec(g), dec(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q];
}
function fromLab([L, a, b]) {
  // Reduce chroma until in gamut (keeps lightness and hue).
  for (let k = 1; k > 0; k -= 0.02) {
    const A = a * k, Bb = b * k;
    const l = (L + 0.3963377774 * A + 0.2158037573 * Bb) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * Bb) ** 3, q = (L - 0.0894841775 * A - 1.291485548 * Bb) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * q, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * q, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * q];
    if (rgb.every((v) => v >= -1e-4 && v <= 1.0001)) return rgb.map((v) => enc(Math.min(1, Math.max(0, v))));
  }
  return [L, L, L];
}
/** The album palette as one colour family: accent between primary and secondary (a touch lighter), highlight a light tint of the primary. */
export function monoPalette(r) {
  const P = toLab(r.primary), S = toLab(r.secondary);
  const acc = [Math.min(0.72, (P[0] + S[0]) / 2 + 0.06), (P[1] + S[1]) / 2, (P[2] + S[2]) / 2];
  const hl = [0.86, P[1] * 0.42, P[2] * 0.42];
  const shade = r.primary.map((v) => v * 0.55);
  return { ...r, accent: fromLab(acc), highlight: fromLab(hl), shade };
}

const dataUrl = (file) => `data:${/\.png$/i.test(file) ? 'image/png' : 'image/jpeg'};base64,${readFileSync(file).toString('base64')}`;

// ── Frames ──────────────────────────────────────────────────────
// A shot can be a panel: its looks stacked in a centred 9:16 column (`panel: [{ variant }, …]`), each rendered as its
// own 16:9 view (same seed: they move in sync) and composited; `filter` puts a filter over a shot ('glyph',
// 'reeded:radial', …); plan.events ([{ at, type: 'drop' | 'build' | 'breakdown' }]) marks events at song times.
async function renderRange(browser, plan, song, s, W, H, dir, k0, k1, ctx) {
  const fps = plan.fps ?? 60;
  const { start: W0 } = plan.window;
  const portrait = H > W ? 1 : 0;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('  [page]', e.message));
  // `params`: extra URL parameters for the page (review renders, e.g. echoVibe=ballet).
  await page.goto(`http://localhost:${PORT}/web.html?harness=1${s.filter ? `&filter=${s.filter}` : ''}${s.params ?? plan.params ? `&${s.params ?? plan.params}` : ''}`);
  await page.waitForFunction(() => window.__sonora?.ready === true, null, { timeout: 60000 });
  await page.evaluate((c) => window.__sonora.configure(c), { style: s.style, variant: s.variant, depth: !!s.depth, light: s.light ?? 'auto', quality: plan.quality ?? 'high', drift: false, camera: s.camera, responsiveness: plan.responsiveness, debug: { portrait } });
  const pal = s.palette ?? 0;
  if (pal === 'album' || pal?.album) {
    if (!ctx.album) {
      const cover = plan.cover ?? song.cover;
      if (!cover) throw new Error('album colours: no cover (local-media/covers or embedded art)');
      const ex = await page.evaluate((u) => window.__sonora.albumExtract(u), dataUrl(cover));
      if (!ex.resolved) throw new Error(`album colours: the cover gives no colours (${ex.kind})`);
      ctx.album = ex.resolved;
    }
    await page.evaluate((r) => window.__sonora.setPalette({ resolved: r }), pal?.mono ? monoPalette(ctx.album) : ctx.album);
  } else if (typeof pal === 'number') await page.evaluate((i) => window.__sonora.setPalette({ index: i }), pal);
  else if (typeof pal.hue === 'number') await page.evaluate((hue) => window.__sonora.setPalette({ hue }), pal.hue);
  else if (pal.drift) await page.evaluate((i) => window.__sonora.setPalette({ index: i, driftDeg: 0, holdDrift: false }), pal.index ?? 0);
  await page.evaluate((u) => window.__sonora.loadTrackUrl(u), song.wavUrl);
  // Analysis from the song's start; the shot's own warm-up is rendered and discarded.
  const tStart = W0 + k0 / fps;
  const warm = plan.preroll === 'full' ? tStart : Math.min(plan.preroll ?? PREROLL_S, tStart);
  await page.evaluate((x) => window.__sonora.analyseOnly(x), tStart - warm);
  // Marked events (plan.events) fire at their song time, in the warm-up too.
  const events = (plan.events ?? []).filter((e) => e.at > tStart - warm).sort((a, b) => a.at - b.at);
  let now = tStart - warm;
  const fire = async (t) => { while (events.length && events[0].at <= t) { const e = events.shift(); await page.evaluate((x) => window.__sonora.forceEvent(x), e.type); } };
  const warmSteps = Math.round(warm * fps);
  for (let k = 0; k < warmSteps;) {
    const nextEv = events.length ? Math.max(1, Math.round((events[0].at - now) * fps)) : Infinity;
    const m = Math.min(120, warmSteps - k, nextEv);
    await page.evaluate(([n, d]) => window.__sonora.advance(n * d, d), [m, 1 / fps]);
    k += m; now += m / fps;
    await fire(now);
  }
  const changes = (plan.changes ?? []).filter((c) => c.at > tStart && c.at < W0 + k1 / fps).sort((a, b) => a.at - b.at);
  for (let k = k0; k < k1; k++) {
    const t = W0 + (k + 1) / fps;
    await fire(t);
    while (changes.length && changes[0].at <= t) {
      const c = changes.shift();
      if (typeof c.palette === 'number') await page.evaluate((i) => window.__sonora.setPalette({ index: i }), c.palette);
      else if (c.palette === 'album' && ctx.album) await page.evaluate((r) => window.__sonora.setPalette({ resolved: r }), ctx.album);
      if (c.variant || c.depth !== undefined) await page.evaluate((x) => window.__sonora.configure(x), { variant: c.variant, depth: c.depth });
    }
    const url = await page.evaluate((d) => { window.__sonora.advance(d, d); return window.__sonora.snapshot('image/jpeg', 0.94); }, 1 / fps);
    writeFileSync(join(dir, `f${String(k).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
}

/** A stacked panel's layout in a W×H frame: a centred 9:16 column of n 16:9 views with even gaps. */
function panelGeometry(W, H, n) {
  const PW = Math.round((H * 9) / 16 / 2) * 2, CH = Math.round((PW * 9) / 16 / 2) * 2;
  const gap = Math.max(2, Math.floor((H - n * CH) / (n + 1)));
  return { PW, CH, gap, y0: (H - (n * CH + (n - 1) * gap)) / 2 };
}

/**
 * The 9:16 stack layout (plan.layout 'stack', trailers): full-width 16:9 screens. A single shot is the middle screen,
 * centred, Night above and below; a panel's outer screens slide out from behind it, above and below, a hairline apart.
 */
export function stackGeometry(W, H) {
  const SH = Math.round((W * 9) / 16 / 2) * 2;
  const gap = Math.max(2, Math.round((W * 16) / 2160 / 2) * 2);
  const mid = Math.round((H - SH) / 2);
  return { SW: W, SH, gap, mid, top: mid - SH - gap, bot: mid + SH + gap };
}
/** How far a panel's outer screens are out at t (s from the shot's start): out over `reveal` (ease-out), back in over the last `retract` (ease in-out). */
const stackOpen = (reveal, retract, dur) => {
  const open = `(1-pow(1-clip(t/${reveal},0,1),3))`;
  if (!retract) return open;
  const p = `clip((t-${(dur - retract).toFixed(4)})/${retract},0,1)`;
  return `${open}*(1-${p}*${p}*(3-2*${p}))`;
};
function composeStack(subs, s, G, RW, RH, fps, k0, k1, dirFrames, draft) {
  const ins = subs.flatMap((d) => ['-framerate', String(fps), '-start_number', String(k0), '-i', join(d, 'f%05d.jpg')]);
  const bg = `color=c=0x08080A:s=${RW}x${RH}:r=${fps}[bg]`;
  let f;
  if (subs.length === 1) f = `${bg};[bg][0:v]overlay=x=0:y=${G.mid}:shortest=1[out]`;
  else {
    const e = stackOpen(s.reveal ?? 0.8, s.retract ?? 0.6, (k1 - k0) / fps);
    f = `${bg};[bg][0:v]overlay=x=0:y='${G.mid}+(${G.top - G.mid})*${e}':shortest=1[a];[a][2:v]overlay=x=0:y='${G.mid}+(${G.bot - G.mid})*${e}'[b];[b][1:v]overlay=x=0:y=${G.mid}[out]`;
  }
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...ins, '-filter_complex', f, '-map', '[out]', '-frames:v', String(k1 - k0), '-qmin', '1', '-q:v', draft ? '3' : '1', '-start_number', String(k0), join(dirFrames, 'f%05d.jpg')]);
}

async function renderFrames(browser, plan, song, dirFrames, draft) {
  const [OW, OH] = plan.size;
  const ss = plan.supersample ?? 1.333;
  const RW = Math.round((OW * ss) / 2) * 2, RH = Math.round((OH * ss) / 2) * 2;
  const fps = plan.fps ?? 60;
  const { start: W0, end: W1 } = plan.window;
  const total = Math.round((W1 - W0) * fps);
  mkdirSync(dirFrames, { recursive: true });
  const ctx = { album: null };
  const shots = plan.shots.map((s, i) => ({ ...s, end: plan.shots[i + 1]?.at ?? W1 }));
  const G = plan.layout === 'stack' ? stackGeometry(RW, RH) : null;
  for (const [n, s] of shots.entries()) {
    const k0 = Math.max(0, Math.round((s.at - W0) * fps)), k1 = Math.min(total, Math.round((s.end - W0) * fps));
    if (k1 <= k0) continue;
    if (existsSync(join(dirFrames, `f${String(k1 - 1).padStart(5, '0')}.jpg`))) { console.log(`  shot ${n}: done`); continue; }
    const t0 = Date.now();
    if (G) {
      // Stack layout: each screen rendered full width (a panel's looks: top, middle, bottom), then composited.
      const subs = [];
      for (const [i, m] of (s.panel ?? [{}]).entries()) {
        const sub = join(dirFrames, `screen-${n}-${i}`);
        mkdirSync(sub, { recursive: true });
        await renderRange(browser, plan, song, { ...s, ...m, panel: undefined }, G.SW, G.SH, sub, k0, k1, ctx);
        subs.push(sub);
      }
      composeStack(subs, s, G, RW, RH, fps, k0, k1, dirFrames, draft);
      for (const d of subs) rmSync(d, { recursive: true, force: true });
    } else if (s.panel) {
      // A centred 9:16 column of 16:9 views, a hairline gap between them, the frame's sides dark.
      const { PW, CH, gap } = panelGeometry(RW, RH, s.panel.length);
      const subs = [];
      for (const [i, m] of s.panel.entries()) {
        const sub = join(dirFrames, `panel-${n}-${i}`);
        mkdirSync(sub, { recursive: true });
        await renderRange(browser, plan, song, { ...s, ...m, panel: undefined }, PW, CH, sub, k0, k1, ctx);
        subs.push(sub);
      }
      const ins = subs.flatMap((d) => ['-start_number', String(k0), '-i', join(d, 'f%05d.jpg')]);
      const pads = subs.map((_, i) => `[${i}]pad=iw:ih+${i < subs.length - 1 ? gap : 0}:0:0:color=0x08080A[p${i}]`).join(';');
      const stack = `${subs.map((_, i) => `[p${i}]`).join('')}vstack=inputs=${subs.length},pad=${RW}:${RH}:(ow-iw)/2:(oh-ih)/2:color=0x08080A`;
      execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...ins, '-filter_complex', `${pads};${stack}`, '-q:v', '2', '-start_number', String(k0), join(dirFrames, 'f%05d.jpg')]);
      for (const d of subs) rmSync(d, { recursive: true, force: true });
    } else await renderRange(browser, plan, song, s, RW, RH, dirFrames, k0, k1, ctx);
    console.log(`  shot ${n}: ${s.label ?? styleLine(s)} · frames ${k0}–${k1 - 1} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  return { fps, total, RW, RH };
}

// ── Overlay layers ──────────────────────────────────────────────
async function renderLayers(browser, plan, song, dir) {
  const [OW, OH] = plan.size;
  const page = await browser.newPage({ viewport: { width: OW, height: OH }, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${PORT}/reel-overlay.html`);
  await page.waitForFunction(() => !!window.__overlay, null, { timeout: 30000 });
  const layers = [];
  // Each layer is screenshotted only where it draws, and composited there (small inputs: a fast encode at 4K).
  const shot = async (name, layer, t0, t1, fadeIn = 0, fadeOut = 0, extra = {}) => {
    const file = join(dir, `${name}.png`);
    const box = await page.evaluate((l) => window.__overlay.render(l), layer);
    if (!box) return;
    await page.screenshot({ path: file, omitBackground: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
    layers.push({ file, t0, t1, fadeIn, fadeOut, x: box.x, y: box.y, ...extra });
  };
  const { start: W0, end: W1 } = plan.window;
  const D = W1 - W0;
  const text = plan.text ?? 'full';
  const lower = (s) => s.toLowerCase();
  if (text !== 'none' && plan.format !== 'trailer') {
    const tEnd = text === 'intro' ? 3.5 : D;
    await shot('title', { kind: 'title', text: lower(`${song.title} — ${song.artist}`.replace(/ — $/, '')) }, 0, tEnd, 0, text === 'intro' ? 0.4 : 0);
    // The style line follows the shots (beat switch, tour) and palette changes (showcase).
    const marks = [...plan.shots.map((s) => ({ at: s.at, shot: s })), ...(plan.changes ?? []).filter((c) => c.palette !== undefined).map((c) => ({ at: c.at, palette: c.palette }))].sort((x, y) => x.at - y.at);
    let cur = null;
    const segs = [];
    for (const m of marks) { cur = m.shot ? { ...m.shot } : { ...cur, palette: m.palette }; segs.push({ at: m.at, s: cur }); }
    for (const [i, g] of segs.entries()) {
      const a = Math.max(0, g.at - W0), b = Math.min(text === 'intro' ? tEnd : D, (segs[i + 1]?.at ?? W1) - W0);
      if (b > a) await shot(`styleline-${i}`, { kind: 'styleline', text: styleLine(g.s) }, a, b, 0, 0);
    }
  }
  if (plan.mark !== false && plan.format !== 'trailer') await shot('mark', { kind: 'mark' }, 0, D);
  // Style labels at each style change (never over the toast or the lockup).
  if (plan.labels) {
    for (const [i, s] of plan.shots.entries()) {
      const a = Math.max(0, s.at - W0) + (s.labelDelay ?? (i === 0 ? 0.6 : 0.15));
      const b = a + LABEL_IN + LABEL_HOLD + LABEL_OUT;
      if (s.noLabel || (plan.card && W0 + b > plan.card.at)) continue;
      const prev = plan.shots[i - 1];
      if (prev && (prev.label ?? styleLine(prev, false)) === (s.label ?? styleLine(s, false))) continue;   // a palette-only change keeps the label
      await shot(`label-${i}`, { kind: 'label', text: s.label ?? styleLine(s, plan.labelPalette ?? false) }, a, b, LABEL_IN, LABEL_OUT);
    }
  }
  if (plan.nowPlaying && plan.layout !== 'stack') {
    const art = plan.cover ?? song.cover;
    for (const [i, at] of (Array.isArray(plan.nowPlaying) ? plan.nowPlaying : [plan.nowPlaying]).entries()) {
      const a = at - W0, b = a + TOAST_IN + TOAST_HOLD + TOAST_OUT;
      await shot(`toast-${i}`, { kind: 'toast', title: song.title, artist: song.artist, album: song.album ?? '', art: art ? dataUrl(art) : '' }, a, Math.min(D, b), TOAST_IN, TOAST_OUT);
    }
  }
  // Text cards: centred lines, or a slide (big line, a sub line, the lockup) when the card has a `sub`.
  for (const [i, c] of (plan.textCards ?? []).entries()) await shot(`text-${i}`, c.sub !== undefined ? { kind: 'slide', text: c.text, sub: c.sub } : { kind: 'text', text: c.text }, c.at - W0, c.end - W0, c.fadeIn ?? 0.25, c.fadeOut ?? 0.25);
  if (plan.layout === 'stack') await stackLayers(plan, song, OW, OH, shot);
  // A panel's looks named beside each view (the column's right, centred on its view).
  for (const [i, s] of plan.shots.entries()) {
    if (plan.layout === 'stack' || !s.panel || s.tags === false) continue;
    const g = panelGeometry(OW, OH, s.panel.length);
    const items = s.panel.map((m, j) => ({ text: m.tag ?? m.variant ?? m.filter ?? '', x: (OW + g.PW) / 2 / OW + 0.012, y: (g.y0 + j * (g.CH + g.gap) + g.CH / 2) / OH }));
    const a = Math.max(0, s.at - W0) + 0.3, b = Math.min(D, (plan.shots[i + 1]?.at ?? W1) - W0) - 0.1;
    if (b > a) await shot(`tags-${i}`, { kind: 'tags', items }, a, b, 0.35, 0.25);
  }
  if (plan.card) await shot('card', { kind: 'card', line: plan.card.line ?? 'see your music.' }, plan.card.at - W0 + 0.25, D, 0.9, 0);
  await page.close();
  return layers;
}

/**
 * The stack layout's overlays: band cards above the picture (the opening, then one per mode: kicker, name and line
 * rising in turn on the cut, fading after a few seconds), each panel screen's name on a chip once it is out, the
 * now-playing toast and then the mark in the band below the picture (never over a panel's screens or the lockup).
 */
async function stackLayers(plan, song, OW, OH, shot) {
  const { start: W0, end: W1 } = plan.window;
  const G = stackGeometry(OW, OH);
  const s = OW / 1080;
  const rise = { rise: Math.round(30 * s), riseDur: 0.7 };
  for (const [i, c] of (plan.bandCards ?? []).entries()) {
    const base = { kind: 'bandcard', kicker: c.kicker, num: c.num, lockup: c.lockup, title: c.title, dim: c.dim, line: c.line, bottom: G.mid - Math.round(60 * s) };
    const parts = ['kicker', 'title', ...(c.line ? ['line'] : [])];
    for (const [j, part] of parts.entries()) await shot(`band-${i}-${part}`, { ...base, part }, c.at - W0 + j * 0.08, c.end - W0, c.fadeIn ?? 0.45, c.fadeOut ?? 0.5, rise);
  }
  // Panels: each screen named on a chip at its top left (below Instagram's top band), once the screens are out.
  const safeTop = Math.round(OH * 0.14 + 20 * s), inset = Math.round(40 * s);
  const holes = [];
  for (const [i, sh] of plan.shots.entries()) {
    if (!sh.panel) continue;
    const a = sh.at - W0, b = (plan.shots[i + 1]?.at ?? W1) - W0;
    holes.push([a, b]);
    const R = sh.reveal ?? 0.8, Q = sh.retract ?? 0.6;
    for (const [j, m] of sh.panel.entries()) {
      const y = Math.max([G.top, G.mid, G.bot][j] + inset, j === 0 ? safeTop : 0);
      await shot(`chip-${i}-${j}`, { kind: 'chip', text: m.tag ?? m.variant ?? m.filter ?? '', x: inset, y }, a + R * 0.75 + j * 0.1, b - Q - 0.05, 0.35, 0.25);
    }
  }
  // The band below the picture: the toast at the start, then the mark.
  const lowY = Math.round((G.mid + G.SH + OH * (1 - 0.24)) / 2);
  let from = 0;
  if (plan.nowPlaying) {
    const art = plan.cover ?? song.cover;
    for (const [i, at] of (Array.isArray(plan.nowPlaying) ? plan.nowPlaying : [plan.nowPlaying]).entries()) {
      const a = at - W0, b = a + TOAST_IN + TOAST_HOLD + TOAST_OUT;
      await shot(`toast-${i}`, { kind: 'toast', title: song.title, artist: song.artist, album: song.album ?? '', art: art ? dataUrl(art) : '', yc: lowY }, a, b, TOAST_IN, TOAST_OUT);
      from = Math.max(from, b + 0.2);
    }
  }
  if (plan.bandMark) {
    const stop = (plan.card ? plan.card.at : W1) - W0 - 0.1;
    let a = from;
    for (const [ha, hb] of [...holes, [stop, Infinity]]) {
      if (ha - a > 1) await shot(`mark-${a.toFixed(1)}`, { kind: 'bandmark', yc: lowY }, a, ha, 0.5, 0.3);
      a = Math.max(a, hb + 0.2);
    }
  }
}

// ── Encode ──────────────────────────────────────────────────────
function encode(plan, song, dirFrames, layersIn, info, outDir, draft) {
  const [OW, OH] = plan.size;
  const { start: W0, end: W1 } = plan.window;
  const D = W1 - W0;
  const layers = layersIn.filter((l) => l.t1 > 0 && l.t0 < D);   // only what falls inside the window (a test cut of a longer plan)
  const fps = info.fps;
  const styles = [...new Set(plan.shots.map((s) => s.style))];
  const dither = draft ? 0 : plan.export?.dither ?? Math.max(...styles.map((s) => EXPORT.dither[s] ?? EXPORT.dither.default));
  const inputs = ['-framerate', String(fps), '-i', join(dirFrames, 'f%05d.jpg'), '-ss', W0.toFixed(4), '-t', D.toFixed(4), '-i', song.wav];
  for (const l of layers) inputs.push('-loop', '1', '-framerate', String(fps), '-t', D.toFixed(4), '-i', l.file);
  const f = [];
  // Supersampled frames → output size (Lanczos); a little temporal dither keeps smooth gradients from banding after compression.
  // Trailer format: a short fade in, and the picture fades to Night under the lockup (reels: neither).
  const fadeIn = plan.fadeIn ? `,fade=t=in:st=0:d=${plan.fadeIn}` : '';
  const toCard = plan.card ? `,fade=t=out:st=${(plan.card.at - W0 + 0.15).toFixed(3)}:d=1.6:color=0x08080A` : '';
  f.push(`[0:v]scale=${OW}:${OH}:flags=lanczos,format=yuv444p${dither > 0 ? `,noise=c0s=${dither}:c0f=t` : ''}${fadeIn}${toCard}[b0]`);
  let cur = 'b0';
  layers.forEach((l, i) => {
    const src = `${i + 2}:v`;
    const fades = [l.fadeIn > 0 && l.t0 >= 0 ? `fade=t=in:st=${l.t0.toFixed(3)}:d=${l.fadeIn}:alpha=1` : '', l.fadeOut > 0 ? `fade=t=out:st=${Math.max(0, l.t1 - l.fadeOut).toFixed(3)}:d=${l.fadeOut}:alpha=1` : ''].filter(Boolean).join(',');
    f.push(`[${src}]format=rgba${fades ? `,${fades}` : ''}[l${i}]`);
    // A rising layer comes up `rise` px into place as it fades in (ease-out).
    const y = l.rise ? `'${l.y}+${l.rise}*pow(1-clip((t-${l.t0.toFixed(3)})/${l.riseDur ?? 0.6},0,1),3)'` : (l.y ?? 0);
    f.push(`[${cur}][l${i}]overlay=x=${l.x ?? 0}:y=${y}:enable='between(t,${l.t0.toFixed(3)},${l.t1.toFixed(3)})'[b${i + 1}]`);
    cur = `b${i + 1}`;
  });
  f.push(`[${cur}]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`);
  const aOut = plan.card ? 0.6 : 0.25;
  f.push(`[1:a]afade=t=in:st=0:d=${plan.fadeIn ? 0.25 : 0.05},afade=t=out:st=${(D - aOut).toFixed(3)}:d=${aOut}[a]`);
  const reel = join(outDir, 'reel.mp4');
  // Reels: ~18 Mbps (Instagram's upload sweet spot). Masters (plan.encode): constant quality.
  const vq = draft ? ['-preset', 'veryfast', '-crf', '24']
    : plan.encode ? ['-preset', 'slow', '-crf', String(plan.encode.crf ?? 16), '-maxrate', plan.encode.maxrate ?? '40M', '-bufsize', plan.encode.bufsize ?? '80M']
    : ['-preset', 'slow', '-b:v', '18M', '-maxrate', '20M', '-bufsize', '36M'];
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-profile:v', 'high', ...vq, '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-r', String(fps), '-c:a', 'aac', '-b:a', draft ? '192k' : '320k', '-movflags', '+faststart', reel], { stdio: 'inherit' });
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', reel, '-c:v', 'copy', '-an', '-movflags', '+faststart', join(outDir, 'reel-silent.mp4')]);
  return reel;
}

/** cover.jpg: the strongest moment (the first drop, else the most intense second), with the title layers. */
function makeCover(plan, analysis, reel, outDir) {
  const { start: W0, end: W1 } = plan.window;
  const drop = analysis?.events.find((e) => e.type === 'drop' && e.t > W0 + 1 && e.t < W1 - 1);
  let t = drop ? drop.t - W0 + 0.6 : (W1 - W0) / 2;
  if (!drop && analysis) {
    let best = -1;
    for (let x = W0 + 1; x < W1 - 1; x += 0.5) { const v = analysis.curve.intensity[Math.round(x * 60)] ?? 0; if (v > best) { best = v; t = x - W0; } }
  }
  if (plan.coverAt !== undefined) t = plan.coverAt - W0;
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-ss', t.toFixed(3), '-i', reel, '-frames:v', '1', '-q:v', '2', join(outDir, 'cover.jpg')]);
  return t;
}

const tag = (s) => `#${s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')}`;
function caption(plan, song) {
  const s0 = plan.shots[0];
  const styles = [...new Set(plan.shots.map((s) => styleLine(s, false)))];
  const pals = [...new Set(plan.shots.map((s) => paletteName(s.palette)))];
  return [
    `${song.title} by ${song.artist}, visualized live with sonora.`,
    `every kick, hat and drop drives the visual. style: ${styles.length > 2 ? `${styles.length} styles` : styles.join(' + ')}, palette: ${pals.length > 2 ? `${pals.length} palettes` : pals.join(' + ')}.`,
    'send this to the friend who plays it at full volume.',
    'free for windows · link in bio',
    `#musicvisualizer ${song.artist ? tag(song.artist.split(/,|&| x | and /i)[0]) : ''} ${tag(plan.genre ?? 'electronic')} #visualizer #sonora`.replace(/\s+/g, ' '),
    '',
  ].join('\n');
  void s0;
}

export async function renderPlan(planIn, opts = {}) {
  const draft = !!opts.draft;
  // Drafts: half size, 30 fps, Medium quality, encoded at that size (small files to look through).
  const plan = draft ? { ...planIn, size: planIn.draftSize ?? [Math.round(planIn.size[0] / 4) * 2, Math.round(planIn.size[1] / 4) * 2], supersample: 1, fps: 30, quality: 'medium' } : planIn;
  const song = songFor(plan);
  song.cover = plan.cover ?? (plan.track ? null : findCover(listSongs().find((x) => x.slug === song.slug)));
  const analysis = plan.track ? null : analyse(listSongs().find((x) => x.slug === song.slug));
  const date = new Date().toISOString().slice(0, 10);
  const name = plan.name ?? `${date}-${slugify(song.title)}${plan.format ? `-${plan.format}` : ''}`;
  const outDir = plan.out ? join(ROOT, plan.out) : join(REELS, 'out', name);
  const dirFrames = join(FRAMES_ROOT, `${name}${draft ? '-draft' : ''}`);
  mkdirSync(outDir, { recursive: true });
  const kill = await startServer();
  let info;
  try {
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
    if (!opts.encodeOnly) info = await renderFrames(browser, plan, song, dirFrames, draft);
    else info = { fps: plan.fps ?? 60 };
    const layerDir = join(dirFrames, 'layers');
    mkdirSync(layerDir, { recursive: true });
    const layers = opts.framesOnly ? [] : await renderLayers(browser, plan, song, layerDir);
    await browser.close();
    if (opts.framesOnly) return { outDir };
    const reel = encode(plan, song, dirFrames, layers, info, outDir, draft);
    // Every frame rendered and encoded once: count them in the master (no drops, no doubles by construction; proven here).
    const expected = Math.round((plan.window.end - plan.window.start) * info.fps);
    const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', reel, '-map', '0:v:0', '-f', 'null', '-'], { encoding: 'utf8' }).stderr ?? '';
    const counted = Number([...probe.matchAll(/frame=\s*(\d+)/g)].pop()?.[1] ?? NaN);
    const frameCheck = { expected, counted, ok: Math.abs(counted - expected) <= 1 };
    console.log(`  frames: ${counted} of ${expected} expected at ${info.fps} fps ${frameCheck.ok ? 'OK' : 'MISMATCH'}`);
    const coverT = makeCover(plan, analysis, reel, outDir);
    writeFileSync(join(outDir, 'caption.txt'), caption(plan, song));
    const meta = {
      song: { title: song.title, artist: song.artist, album: song.album ?? '', file: plan.song ?? plan.track },
      start: mmss(plan.window.start), startSeconds: plan.window.start, end: mmss(plan.window.end), duration: +(plan.window.end - plan.window.start).toFixed(2),
      instagramMusicStart: mmss(plan.window.start),
      format: plan.format ?? 'song', aspect: `${plan.size[0]}x${plan.size[1]}`, fps: info.fps, draft,
      shots: plan.shots.map((s) => ({ at: s.at, line: styleLine(s) })), coverAt: +coverT.toFixed(2),
      bpm: analysis?.bpm, frameCheck, rendered: new Date().toISOString(), plan,
    };
    writeFileSync(join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
    if (!opts.keepFrames && !draft) rmSync(dirFrames, { recursive: true, force: true });
    console.log(`→ ${outDir} (reel.mp4 ${(statSync(reel).size / 1048576).toFixed(1)} MB)`);
    return { outDir, reel, meta };
  } finally { kill(); }
}

// ── CLI ─────────────────────────────────────────────────────────
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/reel/render.mjs')) {
  const opts = { draft: flag('draft'), framesOnly: flag('frames-only'), encodeOnly: flag('encode-only'), keepFrames: flag('keep-frames') };
  if (flag('queue')) {
    const qf = join(REELS, 'queue.json');
    const queue = existsSync(qf) ? JSON.parse(readFileSync(qf, 'utf8')) : [];
    console.log(`queue: ${queue.filter((j) => !j.done).length} job(s)`);
    for (const job of queue) {
      if (job.done) continue;
      try { const r = await renderPlan(job.plan, opts); job.done = new Date().toISOString(); job.out = r.outDir; } catch (e) { job.error = String(e); console.error(e); }
      writeFileSync(qf, JSON.stringify(queue, null, 1));
    }
  } else {
    const file = argv.find((a) => !a.startsWith('--'));
    if (!file) { console.error('usage: npm run reel -- <plan.json> [--draft] | --queue'); process.exit(2); }
    await renderPlan(JSON.parse(readFileSync(file, 'utf8')), opts);
  }
}
void CACHE; void readdirSync;
