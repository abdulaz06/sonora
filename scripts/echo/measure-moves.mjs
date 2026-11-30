// Measures every Echo clip for floor moves and jumps, from the motion itself (not the names):
//   node scripts/echo/measure-moves.mjs [moves.bin] [--json out.json]
// Per clip: the pelvis height against the performer's standing height (leg length), the share of time below
// STAND_K of it and the longest such run (a deep squat or kneeling), knees / hands / hips near the floor, the
// torso tilted past TILT_DEG (lying, crawling, a bridge), the head below the hips (inverted), and airborne
// spells (both feet off the floor at once: a jump, a leap).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMoves } from './moves-lib.mjs';

// ── Tuning ──────────────────────────────────────────────────────
/** Standing rule: the pelvis stays above this share of its standing height. */
export const STAND_K = 0.7;
/** Torso tilt (deg from vertical) that counts as lying or crawling. */
export const TILT_DEG = 60;
/** Near the floor: knees / hands within this of it (m), hips within HIP_NEAR. */
export const NEAR = 0.15;
export const HIP_NEAR = 0.3;
/** Airborne: both feet at least this far above the floor (m) for at least AIR_MIN_S. */
export const AIR_H = 0.1;
export const AIR_MIN_S = 0.1;
/** A run below STAND_K longer than this (s) is a long deep squat. */
export const SQUAT_S = 1.0;

// Joints (scripts/echo/convert-cmu.py): bone end points.
const J = { root: 0, thorax: 3, head: 6, lHip: 17, lKnee: 18, lAnkle: 19, lFoot: 20, lToe: 21, rHip: 22, rKnee: 23, rAnkle: 24, rFoot: 25, rToe: 26, lHand: 11, rHand: 16 };

/** Per-frame flags for one clip: `low` (pelvis under STAND_K of standing), `ground` (knees / hands / hips at the floor,
 * torso past TILT_DEG, head below the hips) and `air` (both feet off a rolling local floor, in spells of AIR_MIN_S). */
export function frameFlags(clip, nJ) {
  const F = clip.frames, S = nJ * 3, d = clip.data, fps = clip.fps;
  const p = (f, j, a) => d[f * S + j * 3 + a] / 1000;
  const dist = (f, a, b) => Math.hypot(p(f, a, 0) - p(f, b, 0), p(f, a, 1) - p(f, b, 1), p(f, a, 2) - p(f, b, 2));
  // The performer's leg (hip → knee → ankle), median over the clip: their standing pelvis height is about leg + ankle.
  const legs = [];
  for (let f = 0; f < F; f += 5) legs.push((dist(f, J.lHip, J.lKnee) + dist(f, J.lKnee, J.lAnkle) + dist(f, J.rHip, J.rKnee) + dist(f, J.rKnee, J.rAnkle)) / 2);
  legs.sort((a, b) => a - b);
  const leg = legs[legs.length >> 1], stand = leg + 0.08;
  // The floor: the lowest point of either foot, 2nd percentile over the clip (for the pelvis and contact tests) and a
  // rolling 5th percentile over ±1.5 s (for airborne: the capture floor drifts a few centimetres across the room).
  const low = new Float32Array(F), lf = new Float32Array(F), rf = new Float32Array(F);
  for (let f = 0; f < F; f++) {
    lf[f] = Math.min(p(f, J.lToe, 1), p(f, J.lFoot, 1), p(f, J.lAnkle, 1));
    rf[f] = Math.min(p(f, J.rToe, 1), p(f, J.rFoot, 1), p(f, J.rAnkle, 1));
    low[f] = Math.min(lf[f], rf[f]);
  }
  const floor = [...low].sort((a, b) => a - b)[Math.floor(F * 0.02)];
  const W = Math.round(1.5 * fps), local = new Float32Array(F);
  for (let f = 0; f < F; f++) {
    const w = Array.from(low.subarray(Math.max(0, f - W), Math.min(F, f + W + 1))).sort((a, b) => a - b);
    local[f] = w[Math.floor(w.length * 0.05)];
  }
  const flags = { leg, stand, floor, ratio: new Float32Array(F), low: new Uint8Array(F), ground: new Uint8Array(F), air: new Uint8Array(F), airH: new Float32Array(F), why: [] };
  const counts = { knees: 0, hands: 0, hips: 0, tilt: 0, inverted: 0 };
  for (let f = 0; f < F; f++) {
    const ratio = (p(f, J.root, 1) - floor) / stand;
    flags.ratio[f] = ratio;
    if (ratio < STAND_K) flags.low[f] = 1;
    const knees = Math.min(p(f, J.lKnee, 1), p(f, J.rKnee, 1)) - floor < NEAR;
    const hands = Math.min(p(f, J.lHand, 1), p(f, J.rHand, 1)) - floor < NEAR;
    const hips = Math.min(p(f, J.lHip, 1), p(f, J.rHip, 1)) - floor < HIP_NEAR;
    const tx = p(f, J.thorax, 0) - p(f, J.root, 0), ty = p(f, J.thorax, 1) - p(f, J.root, 1), tz = p(f, J.thorax, 2) - p(f, J.root, 2);
    const tilt = (Math.acos(Math.max(-1, Math.min(1, ty / Math.hypot(tx, ty, tz)))) * 180) / Math.PI > TILT_DEG;
    const inverted = p(f, J.head, 1) < p(f, J.root, 1);
    counts.knees += +knees; counts.hands += +hands; counts.hips += +hips; counts.tilt += +tilt; counts.inverted += +inverted;
    if (knees || hands || hips || tilt || inverted) flags.ground[f] = 1;
    flags.airH[f] = Math.min(lf[f], rf[f]) - local[f];
  }
  // Airborne spells: both feet above the local floor by AIR_H for at least AIR_MIN_S.
  const minRun = Math.max(1, Math.round(AIR_MIN_S * fps));
  for (let f = 0; f < F;) {
    if (flags.airH[f] <= AIR_H) { f++; continue; }
    let g = f;
    while (g < F && flags.airH[g] > AIR_H) g++;
    if (g - f >= minRun) for (let k = f; k < g; k++) flags.air[k] = 1;
    f = g;
  }
  flags.counts = counts;
  return flags;
}

/** Runs of set flags as [start s, end s, peak]. */
export function spells(flagArr, fps, peakOf = () => 0) {
  const out = [];
  for (let f = 0; f < flagArr.length;) {
    if (!flagArr[f]) { f++; continue; }
    let g = f, peak = 0;
    while (g < flagArr.length && flagArr[g]) { peak = Math.max(peak, peakOf(g)); g++; }
    out.push([+(f / fps).toFixed(2), +(g / fps).toFixed(2), +peak.toFixed(2)]);
    f = g;
  }
  return out;
}

/** Measurements for one clip (positions in metres, Y up). */
export function measureClip(clip, nJ) {
  const F = clip.frames, fps = clip.fps, fl = frameFlags(clip, nJ);
  const lows = spells(fl.low, fps), airs = spells(fl.air, fps, (f) => fl.airH[f]);
  const share = (n) => +(n / F).toFixed(3);
  return {
    name: clip.name, seconds: +(F / fps).toFixed(1), leg: +fl.leg.toFixed(2),
    minPelvis: +Math.min(...fl.ratio).toFixed(2), belowStand: share(fl.low.reduce((a, b) => a + b, 0)),
    longestLowS: +Math.max(0, ...lows.map(([a, b]) => b - a)).toFixed(1),
    kneesNearFloor: share(fl.counts.knees), handsNearFloor: share(fl.counts.hands), hipsNearFloor: share(fl.counts.hips),
    tiltOver60: share(fl.counts.tilt), headBelowHips: share(fl.counts.inverted),
    jumps: airs.length, airborne: share(fl.air.reduce((a, b) => a + b, 0)),
    longestAirS: +Math.max(0, ...airs.map(([a, b]) => b - a)).toFixed(2), highestAirM: +Math.max(0, ...airs.map((x) => x[2])).toFixed(2),
    lowSpells: lows, airSpells: airs, groundSpells: spells(fl.ground, fps),
  };
}

/** Verdict: floor (any ground contact or lying/inverted, or a long deep squat), jump (any airborne spell), or standing. */
export function verdict(m) {
  const why = [];
  if (m.minPelvis < 0.5 || m.belowStand > 0.05) why.push(`pelvis below ${STAND_K * 100}% of standing ${(m.belowStand * 100).toFixed(0)}% of the time (lowest ${(m.minPelvis * 100).toFixed(0)}%)`);
  if (m.longestLowS > SQUAT_S) why.push(`a ${m.longestLowS} s deep squat`);
  if (m.kneesNearFloor > 0.01) why.push(`knees at the floor ${(m.kneesNearFloor * 100).toFixed(0)}%`);
  if (m.handsNearFloor > 0.01) why.push(`hands at the floor ${(m.handsNearFloor * 100).toFixed(0)}%`);
  if (m.hipsNearFloor > 0.01) why.push(`hips near the floor ${(m.hipsNearFloor * 100).toFixed(0)}%`);
  if (m.tiltOver60 > 0.01) why.push(`torso past ${TILT_DEG}° ${(m.tiltOver60 * 100).toFixed(0)}%`);
  if (m.headBelowHips > 0.005) why.push(`head below hips ${(m.headBelowHips * 100).toFixed(1)}%`);
  const floor = why.length > 0;
  const jump = m.jumps > 0;   // any airborne spell (Abdul: "the jumping one, and any jumping ones")
  if (jump) why.push(`${m.jumps} airborne spell${m.jumps === 1 ? '' : 's'} (longest ${m.longestAirS} s, ${Math.round(m.highestAirM * 100)} cm up)`);
  return { kind: floor && jump ? 'floor+jump' : floor ? 'floor' : jump ? 'jump' : 'standing', why };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/echo/measure-moves.mjs')) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--') && !a.endsWith('.json')) ?? 'src/assets/echo/moves.bin';
  const buf = readFileSync(file);
  const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const rows = moves.clips.map((c) => { const m = measureClip(c, moves.joints); return { ...m, ...verdict(m) }; });
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`${pad('clip', 18)}${pad('s', 6)}${pad('minPel', 7)}${pad('<70%', 6)}${pad('lowS', 6)}${pad('knee', 6)}${pad('hand', 6)}${pad('hip', 6)}${pad('tilt', 6)}${pad('inv', 6)}${pad('jumps', 6)}${pad('airS', 6)}${pad('airM', 6)}verdict`);
  for (const r of rows) console.log(`${pad(r.name, 18)}${pad(r.seconds, 6)}${pad(r.minPelvis, 7)}${pad(r.belowStand, 6)}${pad(r.longestLowS, 6)}${pad(r.kneesNearFloor, 6)}${pad(r.handsNearFloor, 6)}${pad(r.hipsNearFloor, 6)}${pad(r.tiltOver60, 6)}${pad(r.headBelowHips, 6)}${pad(r.jumps, 6)}${pad(r.longestAirS, 6)}${pad(r.highestAirM, 6)}${r.kind}${r.why.length ? `: ${r.why.join('; ')}` : ''}`);
  const out = process.argv.find((a) => a.endsWith('.json'));
  if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
}
