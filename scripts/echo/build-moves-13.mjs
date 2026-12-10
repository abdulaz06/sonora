#!/usr/bin/env node
// Echo's 1.3 move set (D110): every source cut into standing, solo, smooth, in-place phrases of whole bars, judged by
// the goofy score, tagged on several dimensions, and written as two files: the open set (CMU + DeepDance, committed,
// in every build) and the private set (Mixamo: never committed, never in the web build; desktop only, D111).
//   node scripts/echo/build-moves-13.mjs <out open.bin> [out private.bin] [report.json]
// Inputs (made by convert-candidates.py, convert-deepdance.py and convert-mixamo.py): verify/echo-1.3/{cmu,deepdance,
// mixamo}.{bin,json}. Mixamo is optional (no file: no private set).
//
// File format: version 2 of the move file (moves-lib.mjs) plus a trailer: u32 byte length, then JSON
// { meta: MoveMeta13[] (one per clip, same order), graph: { tempos, blocked: [from, to, bpms][] } }. Version-1 readers
// ignore the trailer. Mirrors are not stored: the engine builds them (left ↔ right) at load.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseMoves, writeMoves } from './moves-lib.mjs';
import { frameFlags } from './measure-moves.mjs';
import { goofyFeatures, goofyScore, GOOFY_CUT } from './goofy-lib.mjs';

// ── Tuning ──────────────────────────────────────────────────────
const MARGIN_S = 0.5;
const BAR = 4;
/** CMU: a whole clean stretch (1.2.2's rule), MIN_BEATS..MAX_S. DeepDance: phrases of DD_BEATS (improvisation has no
 * repeating phrase, so a fixed length keeps moves comparable). Mixamo: the whole (tiled) clip, at least 1 bar. */
const MIN_BEATS = 8, MIN_S = 4, MAX_S = 40, DD_BEATS = 16, MX_MAX_S = 24;
const DRIFT_M = 0.9, DRIFT_V = 0.35;
/** Hype moves (uprocks) step in and out fast by nature: same distance cap, a faster sway allowed. */
const DRIFT_V_HYPE = 0.7;
/** Standouts may travel (a moonwalk): kept to at most this far from where they start, then the leash brings them back. */
const STANDOUT_TRAVEL = 2.8;
const JERK_X = 20;
const MIN_ENERGY = 0.06, MIN_RANGE = 0.06;
/** DeepDance: how many phrases make the set, at most per dancer, per take. */
const DD_MAX = 26, DD_PER_DANCER = 4, DD_PER_TAKE = 1;
/** Connectors: short calm phrases (8 beats) the planner may pass through when no direct join is clean. */
const CONNECTORS = 4, CONNECTOR_BEATS = 8;
/** A pose is held this many beats (at its own 0.5 s beat), breathing. */
const POSE_BEATS = 8;
/** Floor work (Review 1, D116): a phrase may go down to the floor briefly: each stretch on the floor at most FLOOR_RUN_S,
 * at most FLOOR_SHARE of the phrase, standing for its first and last beat (joins only happen standing). */
const FLOOR_RUN_S = 2.0, FLOOR_SHARE = 0.35, FLOOR_MIN = 0.03;
/** CMU trials and their vibe (1.2.2's table; 141_12, the twist, is still a candidate: the goofy score removes it). */
const CMU_VIBE = {
  '05_02': 'contemporary', '05_03': 'ballet', '05_04': 'contemporary', '05_05': 'ballet', '05_06': 'ballet', '05_07': 'ballet',
  '05_08': 'ballet', '05_09': 'ballet', '05_10': 'ballet', '05_11': 'contemporary', '05_12': 'ballet', '05_13': 'ballet',
  '05_14': 'ballet', '05_15': 'ballet', '05_16': 'ballet', '05_17': 'ballet', '05_18': 'ballet', '05_19': 'ballet', '05_20': 'ballet',
  '49_09': 'ballet', '49_10': 'contemporary', '49_11': 'contemporary', '49_12': 'contemporary', '49_13': 'contemporary',
  '49_14': 'contemporary', '49_15': 'contemporary', '49_16': 'contemporary', '49_17': 'contemporary', '49_22': 'contemporary',
  '55_01': 'contemporary', '55_02': 'latin', '141_12': 'grooves',
};
const CMU_TITLE = { '141_12': 'twist', '55_02': 'lambada' };
const cmuVibe = (t) => CMU_VIBE[t] ?? (/^6[01]_/.test(t) ? 'latin' : null);

const [outOpen, outPrivate, report = 'verify/echo-1.3/build.json'] = process.argv.slice(2);
const load = (f) => { const b = readFileSync(f); return parseMoves(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const V = 'verify/echo-1.3/';

function jerk(c, nJ) {
  const S = nJ * 3, F = c.frames, fps = c.fps, out = new Float32Array(F), d = c.data;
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
function energy(c, nJ, f0, f1) {
  const S = nJ * 3;
  let sum = 0, n = 0;
  for (let f = f0 + 1; f < f1; f++) for (let j = 0; j < nJ; j++) {
    const o = f * S + j * 3, q = (f - 1) * S + j * 3;
    sum += (Math.hypot(c.data[o] - c.data[q], c.data[o + 1] - c.data[q + 1], c.data[o + 2] - c.data[q + 2]) / 1000) * c.fps; n++;
  }
  return sum / Math.max(1, n);
}
function range(c, nJ, f0, f1) {
  const S = nJ * 3, n = f1 - f0, mean = new Float64Array(S);
  for (let f = f0; f < f1; f++) for (let j = 0; j < nJ; j++) for (let a = 0; a < 3; a++) mean[j * 3 + a] += (c.data[f * S + j * 3 + a] - c.data[f * S + a]) / 1000 / n;
  let s = 0;
  for (let f = f0; f < f1; f++) for (let j = 1; j < nJ; j++) {
    let d = 0;
    for (let a = 0; a < 3; a++) { const v = (c.data[f * S + j * 3 + a] - c.data[f * S + a]) / 1000 - mean[j * 3 + a]; d += v * v; }
    s += d;
  }
  return Math.sqrt(s / (n * (nJ - 1)));
}
function drift(c, nJ, f0, f1) {
  const S = nJ * 3, n = f1 - f0, W = Math.max(1, Math.round(c.fps / 2)), sx = new Float64Array(n), sz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0, k = 0;
    for (let d = -W; d <= W; d++) { const f = Math.min(f1 - 1, Math.max(f0, f0 + i + d)); x += c.data[f * S]; z += c.data[f * S + 2]; k++; }
    sx[i] = x / k / 1000; sz[i] = z / k / 1000;
  }
  const mx = sx.reduce((a, b) => a + b, 0) / n, mz = sz.reduce((a, b) => a + b, 0) / n;
  let far = 0, path = 0, fromStart = 0;
  for (let i = 0; i < n; i++) {
    far = Math.max(far, Math.hypot(sx[i] - mx, sz[i] - mz));
    fromStart = Math.max(fromStart, Math.hypot(sx[i] - sx[0], sz[i] - sz[0]));
    if (i) path += Math.hypot(sx[i] - sx[i - 1], sz[i] - sz[i - 1]);
  }
  return { far, speed: path / (n / c.fps), fromStart };
}
/** Foot work: mean speed of the ankles relative to the root (m/s); arm work the same for the hands. */
function limbSpeed(c, nJ, f0, f1, joints) {
  const S = nJ * 3, d = c.data;
  let s = 0, n = 0;
  for (let f = f0 + 1; f < f1; f++) for (const j of joints) {
    const v = [0, 1, 2].map((a) => ((d[f * S + j * 3 + a] - d[f * S + a]) - (d[(f - 1) * S + j * 3 + a] - d[(f - 1) * S + a])) / 1000);
    s += Math.hypot(...v) * c.fps; n++;
  }
  return s / Math.max(1, n);
}
/** Worst goofy window (8 s, 4 s apart) of a stretch. */
function goofyOf(c, nJ, f0, f1, name) {
  const win = Math.min(f1 - f0, Math.round(8 * c.fps)), step = Math.round(4 * c.fps);
  let worst = null;
  for (let a = f0; a + win <= f1; a += step) {
    const g = goofyFeatures(c, nJ, a, a + win), s = goofyScore(g, name);
    if (!worst || s > worst.score) worst = { score: s, g };
  }
  return worst;
}

/** Cut one source clip into candidate phrases; returns { phrases, log }. */
function segment(c, nJ, src, info) {
  const F = c.frames, fps = c.fps, fl = frameFlags(c, nJ), jk = jerk(c, nJ);
  const peaks = Array.from(jk).filter((x) => x > 0).sort((a, b) => a - b), med = peaks[peaks.length >> 1] || 1;
  const bad = new Uint8Array(F), counts = { stand: 0, partner: 0, glitch: 0 };
  const isPose = info.kind === 'pose';
  for (let f = 0; f < F; f++) {
    const s = fl.low[f] || fl.ground[f] || fl.air[f], p = info.partner ? info.partner[f] === 1 : false, g = !isPose && jk[f] > JERK_X * med;
    counts.stand += +!!s; counts.partner += +p; counts.glitch += +g;
    if (s || p || g) bad[f] = 1;
  }
  const M = isPose ? 0 : Math.round(MARGIN_S * fps), wide = new Uint8Array(F);
  for (let f = 0; f < F; f++) if (bad[f]) for (let k = Math.max(0, f - M); k <= Math.min(F - 1, f + M); k++) wide[k] = 1;
  const period = c.period, first = c.first, out = [], rejected = {};
  const rej = (k) => { rejected[k] = (rejected[k] ?? 0) + 1; };
  if (isPose) {
    if (wide.some((x) => x)) rej('stand');
    else out.push({ f0: 0, f1: F, beats: POSE_BEATS, first: 0 });
    return { phrases: out, rejected, counts };
  }
  for (let f = 0; f < F;) {
    if (wide[f]) { f++; continue; }
    let g = f;
    while (g < F && !wide[g]) g++;
    const b = Math.ceil((f / fps + period / 2 - first) / period);
    let L = Math.floor((g / fps - period / 2 - (first + b * period)) / period);
    const maxS = src === 'mixamo' ? MX_MAX_S : MAX_S;
    L = Math.min(L, Math.floor(maxS / period));
    const pieces = [];
    if (src === 'deepdance') { for (let k = 0; k + DD_BEATS <= L; k += DD_BEATS) pieces.push([b + k, DD_BEATS]); }
    else {
      L -= L % BAR;
      const minBeats = src === 'mixamo' ? BAR : MIN_BEATS, minS = src === 'mixamo' ? 1.5 : MIN_S;
      if (L >= minBeats && L * period >= minS) pieces.push([b, L]);
    }
    for (const [b0, n] of pieces) {
      const t0 = first + b0 * period - period / 2, t1 = first + (b0 + n) * period + period / 2;
      const f0 = Math.max(0, Math.round(t0 * fps)), f1 = Math.min(F, Math.round(t1 * fps));
      out.push({ f0, f1, beats: n, first: first + b0 * period - f0 / fps });
    }
    f = g;
  }
  // Second pass: stretches broken only by jumps, partners or glitches (the floor allowed), as whole bars, trimmed to
  // stand for a beat at each end; kept when they hold some floor work within the limits.
  const floor = new Uint8Array(F);
  for (let f = 0; f < F; f++) floor[f] = fl.low[f] || fl.ground[f] ? 1 : 0;
  const hard = new Uint8Array(F), hw = new Uint8Array(F);
  for (let f = 0; f < F; f++) hard[f] = fl.air[f] || (info.partner ? info.partner[f] === 1 : 0) || jk[f] > JERK_X * med ? 1 : 0;
  for (let f = 0; f < F; f++) if (hard[f]) for (let k = Math.max(0, f - M); k <= Math.min(F - 1, f + M); k++) hw[k] = 1;
  const beatHasFloor = (b) => { const a = Math.max(0, Math.round((first + (b - 0.5) * period) * fps)), z = Math.min(F, Math.round((first + (b + 0.5) * period) * fps)); for (let f = a; f < z; f++) if (floor[f]) return true; return a >= z; };
  const floorPh = [];
  for (let f = 0; f < F;) {
    if (hw[f]) { f++; continue; }
    let g = f;
    while (g < F && !hw[g]) g++;
    let b = Math.ceil((f / fps + period / 2 - first) / period);
    let e = Math.floor((g / fps - period / 2 - first) / period);
    while (b < e && beatHasFloor(b)) b++;
    while (e > b && beatHasFloor(e - 1)) e--;
    const maxBeats = Math.floor((src === 'mixamo' ? MX_MAX_S : MAX_S) / period);
    let span = src === 'deepdance' ? DD_BEATS : Math.min(e - b, maxBeats) - (Math.min(e - b, maxBeats) % BAR);
    // Whole bars that end standing: shorten bar by bar until the last beat is off the floor.
    if (src !== 'deepdance') while (span >= BAR && beatHasFloor(b + span - 1)) span -= BAR;
    for (let b0 = b; span >= BAR && b0 + span <= e; b0 += span) {
      if (beatHasFloor(b0) || beatHasFloor(b0 + span - 1)) continue;
      const t0 = first + b0 * period - period / 2, t1 = first + (b0 + span) * period + period / 2;
      const f0 = Math.max(0, Math.round(t0 * fps)), f1 = Math.min(F, Math.round(t1 * fps));
      let n = 0, run = 0, longest = 0;
      for (let k = f0; k < f1; k++) { if (floor[k]) { n++; run++; longest = Math.max(longest, run); } else run = 0; }
      const share = n / Math.max(1, f1 - f0);
      if (share < FLOOR_MIN) continue;
      if (longest / fps > FLOOR_RUN_S || share > FLOOR_SHARE) { rej('floor-long'); continue; }
      // Floor half-beats (the planner never leaves or enters a move on one): halves from the phrase's first beat.
      const ph0First = first + b0 * period - f0 / fps, halves = [];
      for (let h = 0; h <= span * 2; h++) {
        const tc = f0 / fps + ph0First + (h / 2) * period, a = Math.max(0, Math.round((tc - period / 2) * fps)), z = Math.min(F, Math.round((tc + period / 2) * fps));
        for (let k = a; k < z; k++) if (floor[k]) { halves.push(h); break; }
      }
      floorPh.push({ f0, f1, beats: span, first: ph0First, floor: { share: +share.toFixed(3), longest: +(longest / fps).toFixed(2), halves } });
      if (src === 'deepdance') continue;
      break;
    }
    f = g;
  }
  // A floor phrase replaces the standing phrases it overlaps (the same material, more of it).
  const kept = out.filter((a) => !floorPh.some((x) => a.f0 < x.f1 && x.f0 < a.f1));
  return { phrases: [...kept, ...floorPh], rejected, counts };
}

/** Measure a phrase and decide; returns a candidate or a reason. */
function judge(c, nJ, src, info, ph, name) {
  const { f0, f1 } = ph, kind = info.kind ?? 'dance';
  const dr = drift(c, nJ, f0, f1), en = energy(c, nJ, f0, f1), rg = range(c, nJ, f0, f1);
  const g = kind === 'pose' ? { score: goofyScore(goofyFeatures(c, nJ, f0, f1), name), g: goofyFeatures(c, nJ, f0, f1) } : goofyOf(c, nJ, f0, f1, name);
  const why = [];
  if (kind === 'standout') { if (dr.fromStart > STANDOUT_TRAVEL) why.push(`travel ${dr.fromStart.toFixed(2)} m`); }
  else if (kind !== 'pose' && (dr.far > DRIFT_M || dr.speed > (kind === 'hype' ? DRIFT_V_HYPE : DRIFT_V))) why.push(`drift ${dr.far.toFixed(2)} m / ${dr.speed.toFixed(2)} m/s`);
  if (kind !== 'pose' && (en < MIN_ENERGY || rg < MIN_RANGE)) why.push('still');
  // Goofy cuts the open datasets only: the Mixamo moves were picked by hand (Review 1), and floor phrases score as
  // "low" by nature (their limits are the floor rules instead).
  if (g.score > GOOFY_CUT && src !== 'mixamo' && !ph.floor) why.push(`goofy ${g.score.toFixed(2)}`);
  const tags = {
    energy: +en.toFixed(3), range: +rg.toFixed(3),
    bounce: +g.g.bobRms.toFixed(4), smooth: +g.g.flow.toFixed(3), sharp: +g.g.jerkRatio.toFixed(2),
    arms: +limbSpeed(c, nJ, f0, f1, [11, 16]).toFixed(3), feet: +limbSpeed(c, nJ, f0, f1, [19, 24]).toFixed(3),
    upright: +g.g.upright.toFixed(3), extension: +g.g.extension.toFixed(3), travel: +dr.fromStart.toFixed(2),
  };
  return { why, goofy: +g.score.toFixed(3), g: g.g, tags };
}

/** For standouts: cut the phrase where it has travelled STANDOUT_TRAVEL (whole bars; a slow showpiece like the moonwalk,
 * one step cycle per clip beat, plays each clip beat over two music beats, so two clip beats are its shortest bar). */
function trimTravel(c, nJ, ph) {
  const S = nJ * 3, d = c.data, x0 = d[ph.f0 * S], z0 = d[ph.f0 * S + 2], beatF = c.period * c.fps;
  let bars = Math.floor(ph.beats / BAR);
  while (bars > 1) {
    const f1 = Math.min(ph.f1, Math.round(ph.f0 + (bars * BAR + 1) * beatF));
    let far = 0;
    for (let f = ph.f0; f < f1; f++) far = Math.max(far, Math.hypot(d[f * S] - x0, d[f * S + 2] - z0) / 1000);
    if (far <= STANDOUT_TRAVEL) return { ...ph, f1, beats: bars * BAR };
    bars--;
  }
  for (const n of [BAR, 2]) {
    const f1 = Math.min(ph.f1, Math.round(ph.f0 + (n + 1) * beatF));
    let far = 0;
    for (let f = ph.f0; f < f1; f++) far = Math.max(far, Math.hypot(d[f * S] - x0, d[f * S + 2] - z0) / 1000);
    if (far <= STANDOUT_TRAVEL || n === 2) return { ...ph, f1, beats: n };
  }
}

/** A held pose: the two-frame file stretched over POSE_BEATS, breathing (chest, neck, head and arms rise and settle a
 * few millimetres on a 4 s cycle; the rest sways a hair). */
function poseClip(c, nJ) {
  const S = nJ * 3, period = 0.5, F = Math.round((POSE_BEATS + 1) * period * c.fps), data = new Int16Array(F * S);
  const base = c.data.subarray(0, S);
  const UPPER = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  for (let f = 0; f < F; f++) {
    const t = f / c.fps, breath = Math.sin((2 * Math.PI * t) / 4), sway = Math.sin((2 * Math.PI * t) / 6.5);
    for (let j = 0; j < nJ; j++) {
      const up = UPPER.has(j) ? 1 : j === 1 ? 0.4 : 0;
      data[f * S + j * 3] = base[j * 3] + Math.round(sway * 3 * up);
      data[f * S + j * 3 + 1] = base[j * 3 + 1] + Math.round(breath * 5 * up);
      data[f * S + j * 3 + 2] = base[j * 3 + 2];
    }
  }
  return { fps: c.fps, frames: F, period, first: period / 2, data };
}

// ── Run ─────────────────────────────────────────────────────────
const all = [], log = [];
function run(src, binFile, jsonFile, infoOf) {
  if (!existsSync(binFile)) { console.log(`(no ${binFile}: ${src} skipped)`); return null; }
  const m = load(binFile), side = JSON.parse(readFileSync(jsonFile, 'utf8'));
  for (const c of m.clips) {
    const info = infoOf(c.name, side[c.name] ?? {});
    if (!info) { log.push({ src, clip: c.name, kept: 0, why: 'not a dance trial' }); continue; }
    const seg = segment(c, m.joints, src, info);
    let kept = 0;
    const why = { ...seg.rejected };
    seg.phrases.forEach((ph0, k) => {
      const ph = info.kind === 'standout' ? trimTravel(c, m.joints, ph0) : ph0;
      const name = `${info.prefix}-${String.fromCharCode(97 + k)}`;
      const j = judge(c, m.joints, src, info, ph, `${name} ${info.title ?? ''}`);
      const cand = { name, src, vibe: info.vibe, kind: info.kind ?? 'dance', trial: c.name, subject: info.subject, take: c.name, t0: +(ph.f0 / c.fps).toFixed(2), t1: +(ph.f1 / c.fps).toFixed(2), beats: ph.beats, period: c.period, goofy: j.goofy, tags: j.tags, g: j.g, ok: !j.why.length, why: j.why, floor: ph.floor,
        clip: info.kind === 'pose' ? { name, ...poseClip(c, m.joints) } : { name, fps: c.fps, frames: ph.f1 - ph.f0, period: c.period, first: ph.first, data: c.data.slice(ph.f0 * m.joints * 3, ph.f1 * m.joints * 3) } };
      all.push(cand);
      if (cand.ok) kept++; else for (const w of j.why) why[w.split(' ')[0]] = (why[w.split(' ')[0]] ?? 0) + 1;
    });
    log.push({ src, clip: c.name, phrases: seg.phrases.length, passed: kept, rejected: why, badShare: Object.fromEntries(Object.entries(seg.counts).map(([k, v]) => [k, +(v / c.frames).toFixed(2)])) });
  }
  return m;
}
const cmu = run('cmu', V + 'cmu.bin', V + 'cmu.json', (t) => { const v = cmuVibe(t); return v && { vibe: v, prefix: `${v}-${t}`, title: CMU_TITLE[t], subject: 'cmu' + t.split('_')[0], kind: 'dance' }; });
// 1.2.1's breakdance (90_28) comes back for its standing-to-floor-and-up phrases (Review 1: brief floor work is fine).
run('cmu', V + 'cmu-removed.bin', V + 'cmu-removed.json', (t) => (t === '90_28' ? { vibe: 'grooves', prefix: 'breakdance-90_28', title: 'breakdance', subject: 'cmu90', kind: 'dance' } : null));
run('deepdance', V + 'deepdance.bin', V + 'deepdance.json', (t, s) => ({ vibe: 'contemporary', prefix: t, subject: s.subject, kind: 'dance' }));
const mx = run('mixamo', V + 'mixamo.bin', V + 'mixamo.json', (t, s) => ({ vibe: s.vibe === 'pose' ? 'contemporary' : s.vibe, prefix: t, title: s.file, subject: 'mixamo', kind: s.kind === 'groove' ? 'groove' : s.kind }));

// ── Selection ───────────────────────────────────────────────────
const pass = all.filter((x) => x.ok);
const cmuSet = pass.filter((x) => x.src === 'cmu' && !/^latin-6[01]_/.test(x.name) || (x.src === 'cmu' && x.name === 'latin-61_10-a'));
// DeepDance: the most elegant phrases (low goofy score, long lines, flowing arms, a full range), varied: at most
// DD_PER_TAKE per take and DD_PER_DANCER per dancer, and not near-duplicates of a phrase already picked.
const quality = (x) => -x.goofy + 0.6 * x.tags.extension + 0.5 * x.g.flow + 1.5 * Math.min(0.25, x.tags.range) + 0.3 * x.g.upright;
const dd = pass.filter((x) => x.src === 'deepdance').sort((a, b) => quality(b) - quality(a));
const ddSet = [], perDancer = {}, perTake = {};
for (const x of dd) {
  if (ddSet.length >= DD_MAX) break;
  if ((perDancer[x.subject] ?? 0) >= DD_PER_DANCER || (perTake[x.take] ?? 0) >= DD_PER_TAKE) continue;
  ddSet.push(x); perDancer[x.subject] = (perDancer[x.subject] ?? 0) + 1; perTake[x.take] = (perTake[x.take] ?? 0) + 1;
}
// Connectors: the calmest upright DeepDance phrases not already picked, cut to CONNECTOR_BEATS.
const conn = dd.filter((x) => !ddSet.includes(x) && x.tags.upright > 0.95 && x.goofy < 0.3)
  .sort((a, b) => a.tags.energy - b.tags.energy).slice(0, CONNECTORS).map((x, i) => {
    const beatF = x.period * x.clip.fps, f1 = Math.min(x.clip.frames, Math.round((CONNECTOR_BEATS + 1) * beatF + x.clip.first * x.clip.fps - beatF / 2));
    const S = x.clip.data.length / x.clip.frames;
    const name = `connector-${String.fromCharCode(97 + i)}`;
    return { ...x, name, kind: 'connector', beats: CONNECTOR_BEATS, clip: { ...x.clip, name, frames: f1, data: x.clip.data.slice(0, f1 * S) } };
  });
const mxSet = pass.filter((x) => x.src === 'mixamo');
const openSet = [...cmuSet, ...ddSet, ...conn];

const metaOf = (x) => ({ name: x.name, src: x.src, vibe: x.vibe, kind: x.kind, source: x.trial, t0: x.t0, t1: x.t1, beats: x.beats, goofy: x.goofy, tags: x.tags, ...(x.floor ? { floor: x.floor.halves, floorShare: x.floor.share } : {}) });
function write(file, set, base) {
  const moves = { version: 2, joints: base.joints, bones: base.bones, clips: set.map((x) => x.clip) };
  const body = writeMoves(moves);
  const json = new TextEncoder().encode(JSON.stringify({ meta: set.map(metaOf), graph: { tempos: [], blocked: [] } }));
  const out = new Uint8Array(body.length + 4 + json.length);
  out.set(body, 0);
  new DataView(out.buffer).setUint32(body.length, json.length, true);
  out.set(json, body.length + 4);
  writeFileSync(file, out);
  return out.length;
}
const openBytes = write(outOpen, openSet, cmu);
const privBytes = outPrivate && mx && mxSet.length ? write(outPrivate, mxSet, mx) : 0;

// ── Report ──────────────────────────────────────────────────────
const tally = (set) => set.reduce((t, x) => { const k = `${x.vibe}/${x.kind}`; t[k] = (t[k] ?? 0) + 1; return t; }, {});
const rejectedMx = all.filter((x) => x.src === 'mixamo' && !x.ok).map((x) => ({ name: x.name, file: x.trial, why: x.why, goofy: x.goofy }));
writeFileSync(report, JSON.stringify({
  open: openSet.map(metaOf), private: mxSet.map(metaOf), rejectedMixamo: rejectedMx, sources: log,
  candidates: all.map((x) => ({ name: x.name, src: x.src, ok: x.ok, floor: x.floor, why: x.why, goofy: x.goofy, quality: x.src === 'deepdance' ? +quality(x).toFixed(3) : undefined, picked: openSet.includes(x) || mxSet.includes(x), t0: x.t0, t1: x.t1, beats: x.beats, kind: x.kind, vibe: x.vibe, tags: x.tags })),
}, null, 1));
console.log(`open: ${openSet.length} moves (${(openBytes / 1048576).toFixed(2)} MB) ${JSON.stringify(tally(openSet))}`);
console.log(`private: ${mxSet.length} moves (${(privBytes / 1048576).toFixed(2)} MB) ${JSON.stringify(tally(mxSet))}`);
console.log(`mixamo rejected: ${rejectedMx.length}: ${rejectedMx.map((x) => `${x.name} (${x.why.join(', ')})`).join('; ')}`);
console.log(`candidates: ${all.length}, passed ${pass.length}; deepdance passed ${dd.length}`);
