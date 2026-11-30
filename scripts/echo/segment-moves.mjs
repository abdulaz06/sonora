#!/usr/bin/env node
// Echo's 1.2.2 move set (D108): the candidate CMU trials (convert-candidates.py) cut into standing, solo, smooth,
// in-place phrases that retime to whole beats, tagged by vibe and energy.
//   node scripts/echo/segment-moves.mjs <candidates.bin> <candidates.json> <out moves.bin> <out meta.ts> [report.json]
// Per trial, a frame is bad if: the dancer isn't standing or leaves the floor (measure-moves.mjs), a salsa dancer's hand
// is at the partner (the couple was captured together), or a joint's jerk spikes (a capture glitch). Bad frames are
// widened by MARGIN_S; each clean stretch is cut on the trial's own beat grid into phrases of PHRASE beats (or
// MIN_BEATS), each kept only if the dancer stays roughly in place and actually dances (not a held pose).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMoves, writeMoves } from './moves-lib.mjs';
import { frameFlags } from './measure-moves.mjs';

// ── Tuning ──────────────────────────────────────────────────────
const MARGIN_S = 0.5;
/** A move is a whole clean stretch, cut to whole bars of BAR beats: at least MIN_BEATS and MIN_S, at most MAX_S (s). */
const BAR = 4;
const MIN_BEATS = 8;
const MIN_S = 4;
const MAX_S = 40;
/** In place: the root stays within DRIFT_M of its mean, and its smoothed horizontal speed under DRIFT_V (m/s). */
const DRIFT_M = 0.9;
const DRIFT_V = 0.35;
/** A glitch: a joint's jerk above JERK_X times the trial's median peak jerk. */
const JERK_X = 20;
/** Dancing, not a held pose or a dancer waiting for the music: mean joint speed (m/s) at least MIN_ENERGY, and the
 * pose actually changing (joints' RMS distance from their mean root-relative place, m) at least MIN_RANGE. */
const MIN_ENERGY = 0.06;
const MIN_RANGE = 0.06;

/** Vibe of each trial, from CMU's own descriptions (ballet steps / contemporary arms, folds and leans / Latin / grooves). */
const VIBE = {
  '05_02': 'contemporary', '05_03': 'ballet', '05_04': 'contemporary', '05_05': 'ballet', '05_06': 'ballet', '05_07': 'ballet',
  '05_08': 'ballet', '05_09': 'ballet', '05_10': 'ballet', '05_11': 'contemporary', '05_12': 'ballet', '05_13': 'ballet',
  '05_14': 'ballet', '05_15': 'ballet', '05_16': 'ballet', '05_17': 'ballet', '05_18': 'ballet', '05_19': 'ballet', '05_20': 'ballet',
  '49_09': 'ballet', '49_10': 'contemporary', '49_11': 'contemporary', '49_12': 'contemporary', '49_13': 'contemporary',
  '49_14': 'contemporary', '49_15': 'contemporary', '49_16': 'contemporary', '49_17': 'contemporary', '49_22': 'contemporary',
  '55_01': 'contemporary', '55_02': 'latin', '141_12': 'grooves',
};
const vibeOf = (t) => VIBE[t] ?? (/^6[01]_/.test(t) ? 'latin' : null);
/** Moves the transition test left unreachable or stuck (scripts/echo/transition-test.ts: no clean join in, or only
 * one clean join out of 19 moves). */
const DROP = new Set(['ballet-49_09-a', 'latin-61_09-a']);

const [candBin, candJson, outBin, outMeta, report = 'verify/echo-1.2.2/segments.json'] = process.argv.slice(2);
const buf = readFileSync(candBin);
const cands = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const side = JSON.parse(readFileSync(candJson, 'utf8'));
const nJ = cands.joints, S = nJ * 3;

/** Per-frame peak joint jerk (root-relative, m/s³). */
function jerk(c) {
  const F = c.frames, fps = c.fps, out = new Float32Array(F), d = c.data;
  const rel = (f, j, a) => (d[f * S + j * 3 + a] - d[f * S + a]) / 1000;
  for (let f = 2; f < F - 1; f++) {
    let m = 0;
    for (let j = 1; j < nJ; j++) {
      let s = 0;
      for (let a = 0; a < 3; a++) { const v = rel(f + 1, j, a) - 3 * rel(f, j, a) + 3 * rel(f - 1, j, a) - rel(f - 2, j, a); s += v * v; }
      m = Math.max(m, Math.sqrt(s) * fps ** 3);
    }
    out[f] = m;
  }
  return out;
}

function energy(c, f0, f1) {
  let sum = 0, n = 0;
  for (let f = f0 + 1; f < f1; f++) for (let j = 0; j < nJ; j++) {
    const o = f * S + j * 3, q = (f - 1) * S + j * 3;
    sum += (Math.hypot(c.data[o] - c.data[q], c.data[o + 1] - c.data[q + 1], c.data[o + 2] - c.data[q + 2]) / 1000) * c.fps; n++;
  }
  return sum / Math.max(1, n);
}

/** How much the pose changes: the joints' RMS distance from their mean root-relative place (m). */
function range(c, f0, f1) {
  const n = f1 - f0, mean = new Float64Array(S);
  for (let f = f0; f < f1; f++) for (let j = 0; j < nJ; j++) for (let a = 0; a < 3; a++) mean[j * 3 + a] += (c.data[f * S + j * 3 + a] - c.data[f * S + a]) / 1000 / n;
  let s = 0;
  for (let f = f0; f < f1; f++) for (let j = 1; j < nJ; j++) {
    let d = 0;
    for (let a = 0; a < 3; a++) { const v = (c.data[f * S + j * 3 + a] - c.data[f * S + a]) / 1000 - mean[j * 3 + a]; d += v * v; }
    s += d;
  }
  return Math.sqrt(s / (n * (nJ - 1)));
}

/** Travel: how far the root strays from its mean (m) and its speed (m/s) along a 1 s smoothed path (hips swaying in
 * place, as in the twist, is not travel). */
function drift(c, f0, f1) {
  const n = f1 - f0, W = Math.max(1, Math.round(c.fps / 2)), sx = new Float64Array(n), sz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0, k = 0;
    for (let d = -W; d <= W; d++) { const f = Math.min(f1 - 1, Math.max(f0, f0 + i + d)); x += c.data[f * S]; z += c.data[f * S + 2]; k++; }
    sx[i] = x / k / 1000; sz[i] = z / k / 1000;
  }
  const mx = sx.reduce((a, b) => a + b, 0) / n, mz = sz.reduce((a, b) => a + b, 0) / n;
  let far = 0, path = 0;
  for (let i = 0; i < n; i++) {
    far = Math.max(far, Math.hypot(sx[i] - mx, sz[i] - mz));
    if (i) path += Math.hypot(sx[i] - sx[i - 1], sz[i] - sz[i - 1]);
  }
  return { far, speed: path / (n / c.fps) };
}

const segs = [], log = [];
for (const c of cands.clips) {
  const t = c.name, vibe = vibeOf(t), info = side[t] ?? {};
  if (!vibe) { log.push({ trial: t, kept: 0, why: 'no vibe (not a dance trial)' }); continue; }
  const F = c.frames, fps = c.fps, fl = frameFlags(c, nJ), jk = jerk(c);
  const peaks = Array.from(jk).filter((x) => x > 0).sort((a, b) => a - b), med = peaks[peaks.length >> 1] || 1;
  const bad = new Uint8Array(F), counts = { stand: 0, partner: 0, glitch: 0 };
  for (let f = 0; f < F; f++) {
    const s = fl.low[f] || fl.ground[f] || fl.air[f], p = info.partner ? info.partner[f] === 1 : false, g = jk[f] > JERK_X * med;
    counts.stand += +!!s; counts.partner += +p; counts.glitch += +g;
    if (s || p || g) bad[f] = 1;
  }
  const M = Math.round(MARGIN_S * fps), wide = new Uint8Array(F);
  for (let f = 0; f < F; f++) if (bad[f]) for (let k = Math.max(0, f - M); k <= Math.min(F - 1, f + M); k++) wide[k] = 1;
  const period = c.period, first = c.first, rejected = { drift: 0, still: 0 };
  let kept = 0;
  for (let f = 0; f < F;) {
    if (wide[f]) { f++; continue; }
    let g = f;
    while (g < F && !wide[g]) g++;
    // The stretch on the trial's beat grid: from half a beat before its first whole beat, a whole number of bars
    // (BAR beats, at least MIN_BEATS and MIN_S, at most MAX_S), ending half a beat after its last.
    const b = Math.ceil((f / fps + period / 2 - first) / period);
    let L = Math.floor((g / fps - period / 2 - (first + b * period)) / period);
    L = Math.min(L, Math.floor(MAX_S / period));
    L -= L % BAR;
    const t0 = first + b * period - period / 2, t1 = first + (b + L) * period + period / 2;
    if (L >= MIN_BEATS && t1 - t0 >= MIN_S) {
      const f0 = Math.max(0, Math.round(t0 * fps)), f1 = Math.min(F, Math.round(t1 * fps));
      const dr = drift(c, f0, f1), en = energy(c, f0, f1), rg = range(c, f0, f1);
      if (DROP.has(`${vibe}-${t}-${String.fromCharCode(97 + kept)}`)) { rejected.joins = (rejected.joins ?? 0) + 1; kept++; }
      else if (dr.far > DRIFT_M || dr.speed > DRIFT_V) rejected.drift++;
      else if (en < MIN_ENERGY || rg < MIN_RANGE) rejected.still++;
      else {
        segs.push({ name: `${vibe}-${t}-${String.fromCharCode(97 + kept)}`, vibe, trial: t, t0: +t0.toFixed(2), t1: +t1.toFixed(2), beats: L, period, energy: en, range: rg,
          clip: { name: '', fps, frames: f1 - f0, period, first: first + b * period - f0 / fps, data: c.data.slice(f0 * S, f1 * S) } });
        kept++;
      }
    }
    f = g;
  }
  log.push({ trial: t, vibe, seconds: +(F / fps).toFixed(1), kept, badShare: { stand: +(counts.stand / F).toFixed(2), partner: +(counts.partner / F).toFixed(2), glitch: +(counts.glitch / F).toFixed(3) }, rejected });
}
// Energy as a 0..1 rank across the whole set (calm ↔ driving).
const byE = [...segs].sort((a, b) => a.energy - b.energy);
byE.forEach((s, i) => { s.level = +(i / Math.max(1, byE.length - 1)).toFixed(3); });
for (const s of segs) s.clip.name = s.name;
writeFileSync(outBin, writeMoves({ ...cands, clips: segs.map((s) => s.clip) }));
const meta = segs.map(({ name, vibe, trial, t0, t1, beats, energy: e, range: r, level }) => ({ name, vibe, trial, t0, t1, beats, energy: +e.toFixed(3), range: +r.toFixed(3), level }));
writeFileSync(outMeta, `/** Echo's moves (scripts/echo/segment-moves.mjs, D108): vibe, energy (mean joint speed, m/s) and its 0..1 rank, source. */
export type Vibe = 'contemporary' | 'ballet' | 'grooves' | 'latin';
export interface MoveMeta { name: string; vibe: Vibe; trial: string; t0: number; t1: number; beats: number; energy: number; range: number; level: number }
export const MOVE_META: MoveMeta[] = ${JSON.stringify(meta, null, 1)};
`);
writeFileSync(report, JSON.stringify({ trials: log, moves: meta }, null, 1));
const tally = {};
for (const s of segs) tally[s.vibe] = (tally[s.vibe] ?? 0) + 1;
for (const r of log) console.log(`${r.trial.padEnd(7)} ${String(r.vibe ?? '').padEnd(13)} ${String(r.seconds ?? '').padStart(5)} s  kept ${r.kept}  bad ${JSON.stringify(r.badShare ?? r.why)}  rejected ${JSON.stringify(r.rejected ?? {})}`);
console.log(`→ ${segs.length} moves ${JSON.stringify(tally)}, ${(writeMoves({ ...cands, clips: segs.map((s) => s.clip) }).length / 1048576).toFixed(2)} MB`);
