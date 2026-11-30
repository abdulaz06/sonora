// Every Echo transition, tested (D108): shared by scripts/echo/transition-test.ts (prints, writes moves-graph.ts) and
// tests/echo-motion.test.ts (the committed graph must be current). For each ordered pair of moves at 90, 124, 150 and
// 174 BPM, two samples (the planner picks at random among near-equal entries): dance A, ask for B, measure the join:
// pose jump (joint speed and acceleration against both moves' own peaks), foot slide (a held foot travelling more than
// the move's own foot) and ground penetration. A pair is blocked at the tempos where any sample fails.
import { beatsPerClipBeat, Dance, type Moves } from '../../src/styles/echo/motion';

export const SPEED_MAX = 1.6, ACCEL_MAX = 3.2;   // × the moves' own peaks (as tests/echo-motion.test.ts)
const SLIDE_MIN = 0.05;                    // m: a held foot may drift this much beyond the move's own foot (barely perceptible)
const SINK = 0.04;                         // m below the lowest a foot goes in either move
export const MIN_EXITS = 3;
const PLANT = 0.06;                        // m: a foot this low counts as planted
export const TEMPOS = [90, 124, 150, 174];
const FEET = [[19, 20, 21], [24, 25, 26]];


export interface Result { from: string; to: string; bpm: number; speed: number; accel: number; slide: number; sink: number; ok: boolean; why: string[] }

export function testTransitions(moves: Moves, lockOff = false, anchorOff = false) {
const nJ = moves.joints, S = nJ * 3, dt = 1 / 60, N = moves.clips.length;
/** A clip's own peaks at a tempo: joint step and acceleration per 1/60 s, planted-foot travel, lowest foot point. */
function natural(ci: number, beatSec: number) {
  const c = moves.clips[ci], d = c.data;
  const k = (c.period / (beatSec * beatsPerClipBeat(c.period, beatSec))) * dt * c.fps;
  let v = 0, a = 0, low = Infinity, slide = 0;
  for (let f = 1; f < c.frames - 1; f++) for (let j = 0; j < nJ; j++) {
    let dv = 0, da = 0;
    for (let x = 0; x < 3; x++) {
      const p0 = d[(f - 1) * S + j * 3 + x], p1 = d[f * S + j * 3 + x], p2 = d[(f + 1) * S + j * 3 + x];
      dv += ((p2 - p1) / 1000) ** 2; da += ((p2 - 2 * p1 + p0) / 1000) ** 2;
    }
    v = Math.max(v, Math.sqrt(dv) * k); a = Math.max(a, Math.sqrt(da) * k * k);
  }
  for (const foot of FEET) {
    let run = 0;
    for (let f = 0; f < c.frames; f++) {
      const y = Math.min(...foot.map((j) => d[f * S + j * 3 + 1] / 1000));
      low = Math.min(low, y);
      if (y < PLANT && f > 0 && Math.min(...foot.map((j) => d[(f - 1) * S + j * 3 + 1] / 1000)) < PLANT) {
        run += Math.hypot(d[f * S + foot[0] * 3] - d[(f - 1) * S + foot[0] * 3], d[f * S + foot[0] * 3 + 2] - d[(f - 1) * S + foot[0] * 3 + 2]) / 1000;
        slide = Math.max(slide, run);
      } else run = 0;
    }
  }
  return { v, a, low, slide };
}

const results: Result[] = [];
for (const bpm of TEMPOS) {
  const beatSec = 60 / bpm;
  const nat = moves.clips.map((_, i) => natural(i, beatSec));
  // Two samples per pair (the planner picks at random among near-equal entries): one as tests/echo-motion.test.ts runs it.
  for (const [seed0, lead, look] of [[3, 150, 8], [11, 180, 4]]) {
  let seed = seed0;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let A = 0; A < N; A++) for (let B = 0; B < N; B++) {
    if (A === B) continue;
    const d = new Dance(moves, rand);
    d.set = [A];
    d.start(A);
    d.footLock = !lockOff;
    d.anchor = !anchorOff;
    const frames: Float32Array[] = [], streams: Float32Array[] = [];
    let at = -1;
    d.onTransition = (t) => { if (t.to === B && at < 0) at = frames.length; };
    let beats = 0;
    const run = (n: number): void => { for (let k = 0; k < n; k++) { beats += dt / beatSec; d.step(dt, { beatSec, beats, confidence: 1 }); frames.push(d.out.slice()); streams.push(d.stream.slice()); } };
    run(lead);
    d.request([B], beatSec, true, look);
    d.set = [B];
    for (let k = 0; k < 900 && (at < 0 || frames.length < at + 90); k++) run(1);
    const why: string[] = [];
    if (at < 0) { results.push({ from: moves.clips[A].name, to: moves.clips[B].name, bpm, speed: 0, accel: 0, slide: 0, sink: 0, ok: false, why: ['no transition'] }); continue; }
    let mv = 0, ma = 0, slide = 0, low = Infinity, mvJ = -1, maJ = -1;
    const runs = [0, 0];
    for (let f = Math.max(2, at - 6); f < Math.min(frames.length, at + 80); f++) {
      for (let j = 0; j < nJ; j++) {
        let dv = 0, da = 0;
        for (let x = 0; x < 3; x++) {
          const p0 = frames[f - 2][j * 3 + x], p1 = frames[f - 1][j * 3 + x], p2 = frames[f][j * 3 + x];
          dv += (p2 - p1) ** 2; da += (p2 - 2 * p1 + p0) ** 2;
        }
        if (Math.sqrt(dv) > mv) { mv = Math.sqrt(dv); mvJ = j; }
        if (Math.sqrt(da) > ma) { ma = Math.sqrt(da); maJ = j; }
      }
      FEET.forEach((foot, s) => {
        const y = Math.min(...foot.map((j) => frames[f][j * 3 + 1])), yp = Math.min(...foot.map((j) => frames[f - 1][j * 3 + 1]));
        low = Math.min(low, y);
        // Slide: while the move itself holds this foot still (low and slow in its own pose), how far the shown foot
        // travels more than the move's own foot does (the drift the blend adds; a locked foot that stays put is fine).
        const a0 = foot[0], st = streams[f], sp = streams[f - 1];
        const sv = Math.hypot(st[a0 * 3] - sp[a0 * 3], st[a0 * 3 + 2] - sp[a0 * 3 + 2]) / dt;
        const held = Math.min(...foot.map((j) => st[j * 3 + 1])) < PLANT && sv < 0.25;
        if (held) {
          const shown = Math.hypot(frames[f][a0 * 3] - frames[f - 1][a0 * 3], frames[f][a0 * 3 + 2] - frames[f - 1][a0 * 3 + 2]);
          const own = Math.hypot(st[a0 * 3] - sp[a0 * 3], st[a0 * 3 + 2] - sp[a0 * 3 + 2]);
          runs[s] += Math.max(0, shown - own); slide = Math.max(slide, runs[s]);
        } else runs[s] = 0;
        void y; void yp;
      });
    }
    const vRef = Math.max(nat[A].v, nat[B].v), aRef = Math.max(nat[A].a, nat[B].a);
    const slideRef = SLIDE_MIN, lowRef = Math.min(nat[A].low, nat[B].low) - SINK;
    const speed = mv / vRef, accel = ma / aRef;
    if (speed > SPEED_MAX) why.push(`speed ${speed.toFixed(2)}× (joint ${mvJ})`);
    if (accel > ACCEL_MAX) why.push(`accel ${accel.toFixed(2)}× (joint ${maJ})`);
    if (slide > slideRef) why.push(`foot slide ${(slide * 100).toFixed(1)} cm`);
    if (low < lowRef) why.push(`foot ${((lowRef + SINK - low) * 100).toFixed(1)} cm into the floor`);
    results.push({ from: moves.clips[A].name, to: moves.clips[B].name, bpm, speed: +speed.toFixed(2), accel: +accel.toFixed(2), slide: +(slide * 100).toFixed(1), sink: +((Math.min(nat[A].low, nat[B].low) - low) * 100).toFixed(1), ok: why.length === 0, why });
  }
  }
}
// A pair is blocked at the tempos where it fails (the engine judges by the nearest tested tempo).
const key = (r: Result): string => `${r.from}>${r.to}`;
const bad = new Map<string, number[]>();
for (const r of results) if (!r.ok) bad.set(key(r), [...(bad.get(key(r)) ?? []), r.bpm]);
const names = moves.clips.map((c) => c.name);
const isBad = (a: string, b: string, bpm: number): boolean => (bad.get(`${a}>${b}`) ?? []).includes(bpm);
// Per move, at its worst tempo: how many clean joins out and in.
const exits = names.map((a) => ({
  move: a,
  good: Math.min(...TEMPOS.map((t) => names.filter((b) => b !== a && !isBad(a, b, t)).length)),
  into: Math.min(...TEMPOS.map((t) => names.filter((b) => b !== a && !isBad(b, a, t)).length)),
}));
return { results, bad, exits, names };
}
