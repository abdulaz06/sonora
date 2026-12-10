// Every Echo 1.3 transition, tested (D110): each move (open and private) into every other move and every mirror, at
// 90, 124, 150 and 174 BPM. The mirror image of a join is the same motion, so one side is run and the other inferred.
// Measured over the join: joint speed and acceleration against both moves' own peaks, the root's step against its own
// peak, foot slide (a held foot travelling more than the move's own foot), ground penetration, and teleports (any
// joint covering more than TELEPORT_M in one 1/60 s frame: a hard fail everywhere). A pair is blocked at the tempos
// where it fails. Per move and tempo: how many clean exits it has, from how many different exit points.
import { beatsPerClipBeat } from '../../src/styles/echo/motion';
import { Dance13, type Moves13 } from '../../src/styles/echo/motion13';

export const SPEED_MAX = 1.6, ACCEL_MAX = 3.2, ROOT_MAX = 1.8;
const SLIDE_MIN = 0.05, SINK = 0.04, PLANT = 0.06;
export const TELEPORT_M = 0.25;
export const MIN_EXITS = 6;
export const TEMPOS = [90, 124, 150, 174];
const FEET = [[19, 20, 21], [24, 25, 26]];

export interface Result13 { from: string; to: string; bpm: number; exitHalf: number; speed: number; accel: number; root: number; slide: number; sink: number; teleport: number; ok: boolean; why: string[] }

export function testTransitions13(moves: Moves13, nBase: number, onProgress?: (done: number, total: number) => void, opts: { stride?: number; tempos?: number[]; leash?: boolean } = {}) {
  const stride = opts.stride ?? 1, tempos = opts.tempos ?? TEMPOS;
  let pairIdx = 0;
  const nJ = moves.joints, S = nJ * 3, dt = 1 / 60, N = moves.clips.length;
  function natural(ci: number, beatSec: number) {
    const c = moves.clips[ci], d = c.data;
    const k = (c.period / (beatSec * beatsPerClipBeat(c.period, beatSec))) * dt * c.fps;
    let v = 0, a = 0, low = Infinity, root = 0;
    for (let f = 1; f < c.frames - 1; f++) {
      root = Math.max(root, Math.hypot(d[(f + 1) * S] - d[f * S], d[(f + 1) * S + 2] - d[f * S + 2]) / 1000 * k);
      for (let j = 0; j < nJ; j++) {
        let dv = 0, da = 0;
        for (let x = 0; x < 3; x++) {
          const p0 = d[(f - 1) * S + j * 3 + x], p1 = d[f * S + j * 3 + x], p2 = d[(f + 1) * S + j * 3 + x];
          dv += ((p2 - p1) / 1000) ** 2; da += ((p2 - 2 * p1 + p0) / 1000) ** 2;
        }
        v = Math.max(v, Math.sqrt(dv) * k); a = Math.max(a, Math.sqrt(da) * k * k);
      }
    }
    for (const foot of FEET) for (let f = 0; f < c.frames; f++) low = Math.min(low, Math.min(...foot.map((j) => d[f * S + j * 3 + 1] / 1000)));
    return { v, a, low, root: Math.max(root, 0.004) };
  }
  const results: Result13[] = [];
  const total = TEMPOS.length * nBase * (N - 2);
  let done = 0;
  let seed = 7;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const bpm of tempos) {
    const beatSec = 60 / bpm;
    const nat = moves.clips.map((_, i) => natural(i, beatSec));
    for (let A = 0; A < nBase; A++) for (let B = 0; B < N; B++) {
      if (B === A || B === moves.meta[A].mirrorOf) continue;
      if (pairIdx++ % stride) continue;
      done++;
      if (onProgress && done % 500 === 0) onProgress(done, total);
      const d = new Dance13(moves, rand);
      if (opts.leash === false) d.leash = false;
      d.bridge = false;
      d.set = [A];
      d.start(A);
      const frames: Float32Array[] = [], streams: Float32Array[] = [];
      let at = -1, exitHalf = -1;
      d.onTransition = (t) => { if (t.to === B && at < 0) { at = frames.length; exitHalf = t.exitHalf; } };
      let beats = 0;
      const run = (n: number): void => { for (let k = 0; k < n; k++) { beats += dt / beatSec; d.step(dt, { beatSec, beats, confidence: 1 }); frames.push(d.out.slice()); streams.push(d.stream.slice()); } };
      // A varied lead (so exits fall on different points of the move), then the change.
      run(90 + Math.floor(rand() * 240));
      d.request([B], beatSec, 8);
      d.set = [B];
      for (let k = 0; k < 900 && (at < 0 || frames.length < at + 90); k++) run(1);
      const name = (i: number): string => moves.clips[i].name;
      if (at < 0) { results.push({ from: name(A), to: name(B), bpm, exitHalf: -1, speed: 0, accel: 0, root: 0, slide: 0, sink: 0, teleport: 0, ok: false, why: ['no transition'] }); continue; }
      let mv = 0, ma = 0, mr = 0, slide = 0, low = Infinity, tele = 0;
      const runs = [0, 0];
      for (let f = Math.max(2, at - 6); f < Math.min(frames.length, at + 80); f++) {
        mr = Math.max(mr, Math.hypot(frames[f][0] - frames[f - 1][0], frames[f][2] - frames[f - 1][2]));
        for (let j = 0; j < nJ; j++) {
          let dv = 0, da = 0;
          for (let x = 0; x < 3; x++) {
            const p0 = frames[f - 2][j * 3 + x], p1 = frames[f - 1][j * 3 + x], p2 = frames[f][j * 3 + x];
            dv += (p2 - p1) ** 2; da += (p2 - 2 * p1 + p0) ** 2;
          }
          mv = Math.max(mv, Math.sqrt(dv)); ma = Math.max(ma, Math.sqrt(da));
          if (Math.sqrt(dv) > TELEPORT_M) tele++;
        }
        FEET.forEach((foot, s) => {
          low = Math.min(low, Math.min(...foot.map((j) => frames[f][j * 3 + 1])));
          const a0 = foot[0], st = streams[f], sp = streams[f - 1];
          const sv = Math.hypot(st[a0 * 3] - sp[a0 * 3], st[a0 * 3 + 2] - sp[a0 * 3 + 2]) / dt;
          const held = Math.min(...foot.map((j) => st[j * 3 + 1])) < PLANT && sv < 0.25;
          if (held) {
            const shown = Math.hypot(frames[f][a0 * 3] - frames[f - 1][a0 * 3], frames[f][a0 * 3 + 2] - frames[f - 1][a0 * 3 + 2]);
            const own = Math.hypot(st[a0 * 3] - sp[a0 * 3], st[a0 * 3 + 2] - sp[a0 * 3 + 2]);
            runs[s] += Math.max(0, shown - own); slide = Math.max(slide, runs[s]);
          } else runs[s] = 0;
        });
      }
      const vRef = Math.max(nat[A].v, nat[B].v), aRef = Math.max(nat[A].a, nat[B].a), rRef = Math.max(nat[A].root, nat[B].root);
      const lowRef = Math.min(nat[A].low, nat[B].low) - SINK;
      const speed = mv / vRef, accel = ma / aRef, root = mr / rRef;
      const why: string[] = [];
      if (tele) why.push(`teleport (${tele} joint-frames over ${TELEPORT_M} m)`);
      if (speed > SPEED_MAX) why.push(`speed ${speed.toFixed(2)}×`);
      if (accel > ACCEL_MAX) why.push(`accel ${accel.toFixed(2)}×`);
      if (root > ROOT_MAX && mr > 0.02) why.push(`root step ${root.toFixed(2)}×`);
      if (slide > SLIDE_MIN) why.push(`foot slide ${(slide * 100).toFixed(1)} cm`);
      if (low < lowRef) why.push(`foot ${((lowRef + SINK - low) * 100).toFixed(1)} cm into the floor`);
      results.push({ from: name(A), to: name(B), bpm, exitHalf, speed: +speed.toFixed(2), accel: +accel.toFixed(2), root: +root.toFixed(2), slide: +(slide * 100).toFixed(1), sink: +((Math.min(nat[A].low, nat[B].low) - low) * 100).toFixed(1), teleport: tele, ok: why.length === 0, why });
    }
  }
  // Mirror images of the tested joins (same motion, the other way round).
  const flip = (x: string): string => (x.endsWith('~m') ? x.slice(0, -2) : `${x}~m`);
  const all = [...results, ...results.map((r) => ({ ...r, from: flip(r.from), to: flip(r.to) }))];
  const bad = new Map<string, number[]>();
  for (const r of results) if (!r.ok) bad.set(`${r.from}>${r.to}`, [...(bad.get(`${r.from}>${r.to}`) ?? []), r.bpm]);
  const names = moves.clips.map((c) => c.name);
  // Per move (every clip, mirrors included) and tempo: clean exits, and the different exit points they leave from.
  const exits = names.map((a) => {
    const per = TEMPOS.map((t) => {
      const ok = all.filter((r) => r.from === a && r.bpm === t && r.ok);
      return { bpm: t, clean: new Set(ok.map((r) => r.to)).size, points: new Set(ok.map((r) => r.exitHalf)).size, into: all.filter((r) => r.to === a && r.bpm === t && r.ok).length };
    });
    return { move: a, worstClean: Math.min(...per.map((p) => p.clean)), worstPoints: Math.min(...per.map((p) => p.points)), worstInto: Math.min(...per.map((p) => p.into)), per };
  });
  return { results, bad, exits, names, teleports: results.filter((r) => r.teleport > 0).length };
}
