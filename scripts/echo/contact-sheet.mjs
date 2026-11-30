#!/usr/bin/env node
// A contact sheet of Echo's clips: per clip, stick figures (facing-aligned front view and side view) at even times,
// and a trace of the pelvis height (share of standing) and the lower foot's height over the whole clip, so floor
// moves and jumps can be seen as well as measured.
//   node scripts/echo/contact-sheet.mjs [moves.bin] [out-dir]   → <out>/contact.html and contact.png
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parseMoves } from './moves-lib.mjs';
import { measureClip, verdict, STAND_K } from './measure-moves.mjs';

const file = process.argv[2] ?? 'src/assets/echo/moves.bin';
const out = process.argv[3] ?? 'verify/echo-1.2.1';
mkdirSync(out, { recursive: true });
const buf = readFileSync(file);
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const nJ = moves.joints, S = nJ * 3;
const FIGS = 12, FW = 70, FH = 110;

function figure(c, f, side) {
  const d = c.data, p = (j, a) => d[f * S + j * 3 + a] / 1000;
  // Facing from the hips; rotate so the dancer faces the viewer (front) or looks left (side).
  const hx = p(22, 0) - p(17, 0), hz = p(22, 2) - p(17, 2);
  const a = Math.atan2(hz, -hx) + (side ? Math.PI / 2 : 0);
  const ca = Math.cos(-a), sa = Math.sin(-a), rx = p(0, 0), rz = p(0, 2);
  const pt = (j) => { const x = p(j, 0) - rx, z = p(j, 2) - rz; return [FW / 2 + (x * ca + z * sa) * 48, FH - 6 - p(j, 1) * 48]; };
  const lines = moves.bones.map(([i, k]) => { const [x1, y1] = pt(i), [x2, y2] = pt(k); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; }).join('');
  const [hx2, hy2] = pt(6);
  return `<svg width="${FW}" height="${FH}" class="${side ? 'side' : ''}"><line class="fl" x1="0" y1="${FH - 6}" x2="${FW}" y2="${FH - 6}"/>${lines}<circle cx="${hx2.toFixed(1)}" cy="${hy2.toFixed(1)}" r="4"/></svg>`;
}

function trace(c, m) {
  const d = c.data, F = c.frames, W = 560, H = 60;
  const lows = [];
  for (let f = 0; f < F; f++) lows.push(Math.min(d[f * S + 21 * 3 + 1], d[f * S + 26 * 3 + 1], d[f * S + 20 * 3 + 1], d[f * S + 25 * 3 + 1]) / 1000);
  const floor = [...lows].sort((a, b) => a - b)[Math.floor(F * 0.02)];
  const stand = m.leg + 0.08;
  const pel = [], foot = [];
  for (let f = 0; f < F; f += 2) {
    const x = (f / (F - 1)) * W;
    pel.push(`${x.toFixed(1)},${(H - ((d[f * S + 1] / 1000 - floor) / stand) * (H / 1.3)).toFixed(1)}`);
    const lf = Math.min(d[f * S + 21 * 3 + 1], d[f * S + 20 * 3 + 1], d[f * S + 19 * 3 + 1]) / 1000 - floor;
    const rf = Math.min(d[f * S + 26 * 3 + 1], d[f * S + 25 * 3 + 1], d[f * S + 24 * 3 + 1]) / 1000 - floor;
    foot.push(`${x.toFixed(1)},${(H - Math.min(lf, rf) * (H / 1.3) * 2).toFixed(1)}`);
  }
  const yK = H - STAND_K * (H / 1.3), yAir = H - 0.1 * (H / 1.3) * 2;
  return `<svg width="${W}" height="${H}" class="tr"><line class="k" x1="0" x2="${W}" y1="${yK}" y2="${yK}"/><line class="a" x1="0" x2="${W}" y1="${yAir}" y2="${yAir}"/><polyline class="pel" points="${pel.join(' ')}"/><polyline class="ft" points="${foot.join(' ')}"/></svg>`;
}

const rows = moves.clips.map((c) => {
  const m = measureClip(c, nJ), v = verdict(m);
  const figs = Array.from({ length: FIGS }, (_, i) => Math.round(((i + 0.5) / FIGS) * (c.frames - 1)));
  return `<div class="row ${v.kind}"><div class="meta"><b>${c.name}</b><span class="k">${v.kind}</span><span>${m.seconds} s</span><span class="why">${v.why.join('<br>')}</span></div>
<div class="figs">${figs.map((f) => figure(c, f, false)).join('')}</div><div class="figs">${figs.map((f) => figure(c, f, true)).join('')}</div>${trace(c, m)}</div>`;
}).join('\n');

const html = `<!doctype html><meta charset="utf-8"><title>Echo clips</title><style>
body{background:#08080a;color:#ece7df;font:12px/1.35 Inter,system-ui,sans-serif;margin:16px;width:2200px}
.row{display:grid;grid-template-columns:260px 840px 840px 560px;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid #222}
.meta{display:flex;flex-direction:column;gap:2px}.meta b{font-size:14px}.k{font:600 11px monospace;text-transform:uppercase}
.standing .k{color:#8c8}.floor .k,.floor\\+jump .k{color:#f66}.jump .k{color:#fb5}.why{color:#aaa;font-size:11px}
svg line{stroke:#ece7df;stroke-width:1.6}svg circle{fill:#ece7df}svg .fl{stroke:#444}.side line{stroke:#9bc}.side circle{fill:#9bc}
.tr{background:#111}.tr polyline{fill:none;stroke-width:1.3}.tr .pel{stroke:#ece7df}.tr .ft{stroke:#f93}.tr .k{stroke:#f66;stroke-dasharray:3 3}.tr .a{stroke:#fb5;stroke-dasharray:2 4}
h1{font-size:18px}p{color:#aaa;max-width:1200px}</style>
<h1>Echo: every clip (moves.bin)</h1><p>Each row: front view, side view (12 even times), and the trace (white: pelvis height as a share of standing, red dashes at ${STAND_K * 100}%; orange: the lower foot's height ×2, orange dashes at 10 cm: both feet above it = airborne).</p>
${rows}`;
const htmlPath = join(out, 'contact.html');
writeFileSync(htmlPath, html);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 2240, height: 800 } });
await page.goto(`file:///${join(process.cwd(), htmlPath).replace(/\\/g, '/')}`);
await page.screenshot({ path: join(out, 'contact.png'), fullPage: true });
await browser.close();
console.log(join(out, 'contact.png'));
