#!/usr/bin/env node
// Calibrates the goofy score (goofy-lib.mjs) on moves already judged: the removed ones (the screenshot move, the
// floor and squat-kick clips, Mickey, Macarena, Thriller) against the best contemporary and ballet, and finds the
// screenshot's move in the shipped set by pose matching.
//   node scripts/echo/goofy-calibrate.mjs <out.json> name=file.bin ...
// Every clip is cut into 8 s windows (4 s apart); a clip's score is its worst window (one goofy bar is enough).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMoves } from './moves-lib.mjs';
import { goofyFeatures, goofyScore, frameFeatures, screenshotPose, GOOFY_CUT } from './goofy-lib.mjs';

const [out, ...srcs] = process.argv.slice(2);
const load = (f) => { const b = readFileSync(f); return parseMoves(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const rows = [];
// Source titles for the clips named by trial number (CMU's own descriptions).
const TITLE = { '141_12': 'twist', '143_35': 'macarena', '120_05': 'mickey', '90_28': 'breakdance', '90_30': 'russian', '90_31': 'russian' };
const src = (n) => n + ' ' + (TITLE[n] ?? TITLE[n.replace(/^[a-z]+-|-[a-z]$/g, '')] ?? '');
for (const s of srcs) {
  const [set, file] = s.split('=');
  const m = load(file);
  for (const c of m.clips) {
    const win = Math.min(c.frames, Math.round(8 * c.fps)), step = Math.round(4 * c.fps);
    let worst = null;
    for (let f0 = 0; f0 + win <= c.frames; f0 += step) {
      const g = goofyFeatures(c, m.joints, f0, f0 + win), sc = goofyScore(g, src(c.name));
      if (!worst || sc > worst.score) worst = { score: sc, f0, g };
    }
    const whole = goofyFeatures(c, m.joints);
    let pose = 0, best = { v: -1, f: 0 };
    for (let f = 0; f < c.frames; f++) {
      const v = screenshotPose(frameFeatures(c, m.joints, f));
      pose += v;
      if (v > best.v) best = { v, f };
    }
    rows.push({ set, name: c.name, seconds: +(c.frames / c.fps).toFixed(1), score: +worst.score.toFixed(3), wholeScore: +goofyScore(whole, src(c.name)).toFixed(3), worstAt: +(worst.f0 / c.fps).toFixed(1), pose: +(pose / c.frames).toFixed(3), bestPoseAt: +(best.f / c.fps).toFixed(2), g: Object.fromEntries(Object.entries(worst.g).map(([k, v]) => [k, +v.toFixed(3)])) });
  }
}
rows.sort((a, b) => b.score - a.score);
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('set', 10) + pad('clip', 34) + 'score  whole  pose   knB   chick  zomb  touch crW   thr   low   upr   ext   flow');
for (const r of rows) console.log(pad(r.set, 10) + pad(r.name, 34) + [r.score, r.wholeScore, r.pose, r.g.kneeBounce, r.g.chicken, r.g.zombie, r.g.selfTouch, r.g.crouchWalk, r.g.thrust, r.g.low, r.g.upright, r.g.extension, r.g.flow].map((v) => pad(v.toFixed(2), 6)).join(' ') + (r.score > GOOFY_CUT ? ' GOOFY' : ''));
writeFileSync(out, JSON.stringify(rows, null, 1));
