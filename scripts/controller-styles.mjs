#!/usr/bin/env node
// Every 1.3 style, all of it from the controller: pick the style and each look, every scene (and its picture), Auto and Stay, Moving and Still,
// every setting to its other end and back, Ultra. Each click is made in the controller window; what counts is what the output then has saved.
//   node scripts/controller-styles.mjs [style …]     → verify/controller/styles/<style>-<look>.png (the controller) and …-out.png (the output)
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.CONTROLLER_PORT || 5206), OUT = 'verify/controller/styles', wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
// (The styles and their settings are read from the app's own source: a new one is tested without touching this file, and none can be left out.)
const src = readFileSync('src/styles/visual-style.ts', 'utf8'), protos = /const PROTOTYPES: StyleId\[\] = \[([^\]]*)\]/.exec(readFileSync('src/styles/registry.ts', 'utf8'))[1].match(/[a-z]+/g);
const args = process.argv.slice(2), ids = args.length ? args : protos;
const optionsOf = (id) => { const block = new RegExp(`\\n  ${id}: \\[\\n([\\s\\S]*?)\\n  \\],`).exec(src.slice(src.indexOf('STYLE_OPTIONS')))?.[1] ?? ''; return [...block.matchAll(/key: '(\w+)', label: '([^']+)'/g)].map((m) => ({ key: m[1], label: m[2] })); };
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore', env: { ...process.env, SONORA_VITE_CACHE: 'node_modules/.vite-controller' } });
let fails = 0, passes = 0;
const check = (ok, what, detail = '') => { if (ok) passes++; else fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? `  (${detail})` : ''}`); };
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/web.html`)).ok) break; } catch { /* wait */ } await wait(300); }
  const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), ctx = await b.newContext({ deviceScaleFactor: 1 }), out = await ctx.newPage(), errors = [];
  await out.setViewportSize({ width: 960, height: 540 }); out.on('pageerror', (e) => errors.push(`output: ${e.message.slice(0, 200)}`));
  await out.goto(`http://localhost:${PORT}/web.html?onboarded=1&nolaunch=1&demo=1&fresh=1&screen=visual&track=house-124&t=48`); await out.waitForFunction(() => !!window.__sonoraDev, null, { timeout: 60000 }); await wait(1200);
  const ctl = await ctx.newPage(); ctl.on('pageerror', (e) => errors.push(`controller: ${e.message.slice(0, 200)}`)); await ctl.setViewportSize({ width: 1440, height: 900 }); await ctl.goto(`http://localhost:${PORT}/controller.html`);
  await out.bringToFront(); await ctl.waitForFunction(() => document.querySelector('.ctl-main:not(.is-waiting)'), null, { timeout: 20000 });
  const saved = () => out.evaluate(() => JSON.parse(localStorage.getItem('sonora.web.settings') || '{}'));
  /** Wait until the output has it (null when it never does). */
  const until = async (f, ms = 6000) => { const t = Date.now(); let v; do { v = f(await saved()); if (v) return v; await wait(120); } while (Date.now() - t < ms); return null; };
  const click = (sel, text) => ctl.evaluate(([s, t]) => { const el = [...document.querySelectorAll(s)].find((x) => !t || (x.querySelector('.s-thumb-title') ?? x).textContent.trim() === t); if (!el) return false; el.click(); return true; }, [sel, text]);
  const titles = (sel) => ctl.evaluate((s) => [...document.querySelectorAll(`${s} .s-thumb-title`)].map((x) => x.textContent.trim()), sel);
  // A style that asks something first asks here: leave the safer answer.
  const answer = async () => { await wait(300); return ctl.evaluate(() => { const bs = [...document.querySelectorAll('.s-sheet button, [role="dialog"] button')].filter((x) => x.offsetParent && x.textContent.trim() && !x.getAttribute('aria-label')); if (bs.length) bs[bs.length - 1].click(); return bs.map((x) => x.textContent.trim()); }); };
  for (const id of ids) {
    const name = id[0].toUpperCase() + id.slice(1), at = `${name}:`;
    check(await click('.ctl-styles .s-thumb', name) && !!(await until((s) => s.mode === id)), `${at} picked`); const asked = await answer(); if (asked.length) console.log(`      it asked first: ${asked.join(' / ')}`);
    const looks = await titles('.ctl-looks');
    for (const look of looks.length > 1 ? looks : ['']) {
      if (look) check(await click('.ctl-looks .s-thumb', look), `${at} look ${look}`); await wait(900); await answer(); const tag = look ? `${name}, ${look}:` : at;
      const list = await titles('.ctl-cams');
      // The pictures come one by one from the output.
      let pics = 0; for (let i = 0; i < 60 && pics < list.length; i++) { pics = await ctl.evaluate(() => [...document.querySelectorAll('.ctl-cams .s-thumb')].filter((t) => { const m = t.querySelector('img'); return m && m.naturalWidth > 0; }).length); if (pics < list.length) await wait(250); }
      check(list.length > 1 && pics === list.length, `${tag} every scene has a picture`, `${pics} of ${list.length}`);
      const pick = (s) => { const v = Object.values(s.styles?.[id]?.scenes ?? {}); return v; };
      // (From the second one round to the first, so every click is a change; the output saves a moment after it moves.)
      let shown = 0, kept = 0; for (const t of [...list.slice(1), list[0]]) {
        const was = JSON.stringify(pick(await saved())); if (!(await click('.ctl-cams .s-thumb', t))) continue;
        if (await ctl.waitForFunction((x) => document.querySelector('.ctl-cams .s-thumb[aria-pressed="true"] .s-thumb-title')?.textContent.trim() === x, t, { timeout: 8000 }).then(() => true).catch(() => false)) shown++;
        if (await until((x) => JSON.stringify(pick(x)) !== was)) kept++;
      }
      check(shown === list.length && kept === list.length, `${tag} every scene can be picked`, `${shown} of ${list.length} shown, ${kept} saved`);
      const seg = async (group, text, f, what) => check(await click(`.s-seg[aria-label="${group}"] button`, text) && !!(await until((s) => pick(s).some(f))), `${tag} ${what}`);
      await seg('Scene', 'Stay on this one', (v) => v.auto === false, 'stay on one scene'); await seg('Camera', 'Still', (v) => v.still === true, 'still camera'); await wait(500); await ctl.screenshot({ path: join(OUT, `${id}${look ? `-${look.toLowerCase()}` : ''}.png`) });
      await seg('Camera', 'Moving', (v) => !v.still, 'moving camera'); await seg('Scene', 'Auto', (v) => v.auto === true, 'auto scenes');
    }
    for (const o of optionsOf(id)) {
      const get = (s) => s.styles?.[id]?.options?.[o.key], kind = await ctl.evaluate((l) => document.querySelector(`.ctl-feel input[type=range][aria-label="${l}"]`) ? 'slider' : document.querySelector(`.ctl-feel .s-seg[aria-label="${l}"]`) ? 'choice' : document.querySelector(`.ctl-feel input[aria-label="${l}"]`) ? 'switch' : '', o.label);
      if (!kind) { check(false, `${at} ${o.label}`, 'not on the controller'); continue; }
      const got = [];
      if (kind === 'slider') for (const end of ['min', 'max']) { const want = await ctl.evaluate(([l, e]) => { const i = document.querySelector(`.ctl-feel input[type=range][aria-label="${l}"]`); i.value = i[e]; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return Number(i[e]) / (Number(i.max) > 1.5 && Number(i.max) >= 100 ? 100 : 1); }, [o.label, end]); if (await until((s) => get(s) !== undefined && Math.abs(get(s) - want) < 0.011)) got.push(want); }
      if (kind === 'choice') { const names = await ctl.evaluate((l) => [...document.querySelectorAll(`.ctl-feel .s-seg[aria-label="${l}"] button`)].map((x) => x.textContent.trim()), o.label); for (const i of [...names.keys()].reverse()) { await click(`.ctl-feel .s-seg[aria-label="${o.label}"] button`, names[i]); if (await until((s) => (get(s) ?? 0) === i)) got.push(names[i]); } if (got.length < names.length) got.length = 0; }
      if (kind === 'switch') { const flip = () => ctl.evaluate((l) => document.querySelector(`.ctl-feel input[aria-label="${l}"]`).click(), o.label), was = get(await saved()) ?? 0; await flip(); await wait(400);
        // (One that warns first opens a sheet; its last button is the yes.)
        const w = await answer(); if (await until((s) => (get(s) ?? 0) !== was)) got.push(w.length ? `asked first: ${w.join(' / ')}` : 'on'); await flip(); await wait(300); await answer(); if (await until((s) => (get(s) ?? 0) === was)) got.push('back'); }
      check(got.length >= 2 || (kind === 'choice' && got.length > 0), `${at} ${o.label}`, `${kind}: ${got.join(', ')}`);
    }
    await out.screenshot({ path: join(OUT, `${id}-out.png`) });
  }
  // Ultra, in the settings sheet the controller shares with the app.
  await ctl.bringToFront(); await ctl.click('text=All settings'); await wait(900); const there = await click('.s-seg[aria-label="Quality"] button', 'ultra'); await out.bringToFront(); check(there && !!(await until((s) => s.quality === 'ultra')), 'Ultra from the controller');
  check(errors.length === 0, 'no errors in either window', errors.slice(0, 3).join(' | ')); console.log(`${fails ? 'CONTROLLER FAIL' : 'controller PASS'}: ${passes} passed, ${fails} failed`); await b.close();
} finally { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
process.exit(fails ? 1 : 0);
