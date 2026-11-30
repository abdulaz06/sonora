#!/usr/bin/env node
// Echo stands (1.2.1, D107): every floor move and jump goes. Each clip's bad frames (pelvis under STAND_K of
// standing, any ground contact, lying or inverted, or both feet off the floor: measure-moves.mjs) are widened by
// MARGIN_S; the clip keeps its longest clean stretch if that lasts MIN_CLEAN_S, else it is dropped. Clips the style
// never uses are dropped too. Writes the move file back and a report.
//   node scripts/echo/clean-moves.mjs [in.bin] [out.bin] [report.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMoves, writeMoves } from './moves-lib.mjs';
import { frameFlags, measureClip, verdict } from './measure-moves.mjs';

// ── Tuning ──────────────────────────────────────────────────────
/** Clear time kept around a floor moment or a jump (s). */
const MARGIN_S = 0.75;
/** A trimmed clip needs this much clean dance to stay: a short cut stretch has too few good entries, so joins into it
 * glide too fast (Modern Jeté's 4.8 s after its hop: 1.68× the moves' own speed at 124 BPM). Whole clips may be shorter. */
const MIN_CLEAN_S = 8;
/** Clips the style never plays (not elegant, D101). */
const UNUSED = new Set(['mickey', 'macarena']);

const [inFile = 'src/assets/echo/moves.bin', outFile = inFile, report = 'verify/echo-1.2.1/clean.json'] = process.argv.slice(2);
const buf = readFileSync(inFile);
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const nJ = moves.joints, S = nJ * 3;

/** Mean joint speed (m/s): how driving a stretch of dance is. */
function energy(c, f0, f1) {
  let sum = 0, n = 0;
  for (let f = f0 + 1; f < f1; f++) for (let j = 0; j < nJ; j++) {
    const o = f * S + j * 3, q = (f - 1) * S + j * 3;
    sum += Math.hypot(c.data[o] - c.data[q], c.data[o + 1] - c.data[q + 1], c.data[o + 2] - c.data[q + 2]) / 1000 * c.fps; n++;
  }
  return sum / Math.max(1, n);
}

const kept = [], log = [];
for (const c of moves.clips) {
  if (UNUSED.has(c.name)) { log.push({ name: c.name, action: 'dropped', why: 'never played (not elegant, D101)' }); continue; }
  const F = c.frames, fl = frameFlags(c, nJ), m = measureClip(c, nJ), v = verdict(m);
  const bad = new Uint8Array(F), M = Math.round(MARGIN_S * c.fps);
  for (let f = 0; f < F; f++) if (fl.low[f] || fl.ground[f] || fl.air[f]) for (let k = Math.max(0, f - M); k <= Math.min(F - 1, f + M); k++) bad[k] = 1;
  // Longest clean stretch.
  let best = [0, 0];
  for (let f = 0; f < F;) {
    if (bad[f]) { f++; continue; }
    let g = f;
    while (g < F && !bad[g]) g++;
    if (g - f > best[1] - best[0]) best = [f, g];
    f = g;
  }
  const [f0, f1] = best, secs = (f1 - f0) / c.fps;
  if (v.kind === 'standing') { kept.push(c); log.push({ name: c.name, action: 'kept', seconds: +(F / c.fps).toFixed(1), energy: +energy(c, 0, F).toFixed(3) }); continue; }
  if (secs < MIN_CLEAN_S) { log.push({ name: c.name, action: 'dropped', why: `${v.kind}: ${v.why.join('; ')}`, longestCleanS: +secs.toFixed(1) }); continue; }
  // Crop to the clean stretch; the first beat moves with it (the beat grid is the clip's own).
  const t0 = f0 / c.fps, first = (((c.first - t0) % c.period) + c.period) % c.period;
  const data = c.data.slice(f0 * S, f1 * S);
  kept.push({ ...c, frames: f1 - f0, first, data });
  log.push({ name: c.name, action: 'trimmed', why: `${v.kind}: ${v.why.join('; ')}`, keptS: [+t0.toFixed(2), +(f1 / c.fps).toFixed(2)], seconds: +secs.toFixed(1), energy: +energy(c, f0, f1).toFixed(3) });
}
const out = { ...moves, clips: kept };
writeFileSync(outFile, writeMoves(out));
writeFileSync(report, JSON.stringify(log, null, 1));
for (const r of log) console.log(`${r.name.padEnd(17)} ${r.action.padEnd(8)} ${r.keptS ? `keeps ${r.keptS[0]}–${r.keptS[1]} s (${r.seconds} s) ` : r.seconds ? `${r.seconds} s ` : ''}${r.energy !== undefined ? `energy ${r.energy} ` : ''}${r.why ? `| ${r.why}` : ''}`);
console.log(`→ ${outFile}: ${kept.length} clips (${(writeMoves(out).length / 1048576).toFixed(2)} MB)`);
