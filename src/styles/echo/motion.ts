/**
 * Echo's dance: motion-capture clips joined into one continuous dance (D101).
 *
 * A clip is a run of world-space joint positions (scripts/echo/convert-cmu.py).
 * Every change of move, and every loop of a clip near its end, is a transition:
 *   1. it is planned a few beats ahead: of the next clip beats the dancer could
 *      leave on, and every beat of the moves it may go into, the pair whose
 *      poses and motion match best (root-relative, facing-aligned, velocities
 *      too) is chosen, so steps stay on the music's beats and no move restarts
 *      from its first frame;
 *   2. the next clip is placed so its root and facing continue from where the
 *      dancer is (never a snap back to the clip's start position or direction);
 *   3. what's left of the difference (position and velocity) is an offset that
 *      decays like a critically damped spring (inertialization: no jump, and
 *      the limbs keep their momentum for a moment), slower for a bigger
 *      difference so it glides (most of a second for a big one, never a
 *      teleport); it turns with the dancer if the new move spins.
 *   4. variety (1.2.1): never the same move twice in a row, and a move comes
 *      back only after REPEAT_GAP others; of the equally good matches, the
 *      least recently danced move wins.
 * Every clip is standing dance: no floor moves, no jumps (D107).
 * Frames are sampled with a Catmull-Rom curve (the 30 fps capture plays at
 * 60 fps and above without a stair-step in its acceleration).
 * A gentle leash keeps the dancer near the centre over minutes.
 *
 * Retiming: each clip's own beat period is mapped onto 0.5, 1, 2 or 4 music
 * beats (whichever keeps its speed closest to natural: 0.71–1.41×) and nudged
 * into phase with the beat clock.
 *
 * Pure (no GL): the style and the tests share it.
 */

export interface Clip { name: string; fps: number; frames: number; period: number; first: number; data: Int16Array }
export interface Moves { joints: number; bones: [number, number][]; clips: Clip[] }

/** Read the move file (format: convert-cmu.py). */
export function parseMoves(buf: ArrayBuffer): Moves {
  const v = new DataView(buf);
  let o = 4;
  const u32 = (): number => { const x = v.getUint32(o, true); o += 4; return x; };
  const f32 = (): number => { const x = v.getFloat32(o, true); o += 4; return x; };
  u32();
  const nClips = u32(), nJ = u32(), nB = u32();
  const bones: [number, number][] = [];
  for (let i = 0; i < nB; i++) { bones.push([v.getUint8(o), v.getUint8(o + 1)]); o += 2; }
  const clips: Clip[] = [];
  for (let c = 0; c < nClips; c++) {
    const len = v.getUint8(o); o += 1;
    const name = new TextDecoder().decode(new Uint8Array(buf, o, len)); o += len;
    const fps = f32(), frames = u32(), period = f32(), first = f32();
    const data = new Int16Array(buf.slice(o, o + frames * nJ * 3 * 2)); o += frames * nJ * 3 * 2;
    clips.push({ name, fps, frames, period, first, data });
  }
  return { joints: nJ, bones, clips };
}

import { MOVE_META, type Vibe } from './moves-meta';
import { BLOCKED_PAIRS, TESTED_BPM } from './moves-graph';

/**
 * The music decides the vibe (1.2.2, D108): calm or slow music leans contemporary and ballet, groovy mid-tempo music
 * grooves, upbeat music Latin; a drop wants the biggest standing moves. Weights bias the choice (they add to a
 * transition's cost), so a well-matched move of another vibe can still win: no snapping for the sake of a label.
 * Every move is standing, solo dance (D107, D108; scripts/echo/segment-moves.mjs).
 */
export interface Mood { weights: Record<Vibe, number>; level: number }
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
export function moodOf(bpm: number, intensity: number, section: string): Mood {
  if (section === 'drop') return { weights: { contemporary: 1, ballet: 1, grooves: 1, latin: 1 }, level: 1 };
  if (section === 'breakdown' || section === 'intro' || section === 'silence' || intensity < 0.3) {
    return { weights: { contemporary: 1, ballet: 0.9, grooves: 0.15, latin: 0.15 }, level: 0.1 + 0.3 * clamp01(intensity) };
  }
  const level = 0.3 + 0.55 * clamp01(intensity);
  if (bpm < 100) return { weights: { contemporary: 1, ballet: 0.8, grooves: 0.35, latin: 0.3 }, level };
  if (bpm < 124) return { weights: { grooves: 1, latin: 0.6, contemporary: 0.45, ballet: 0.25 }, level };
  return { weights: { latin: 1, grooves: 0.7, contemporary: 0.35, ballet: 0.25 }, level };
}
/** Cost added for a move's vibe (× 1 - its weight) and its distance from the wanted energy level (0..1). */
const VIBE_COST = 0.9;
const LEVEL_COST = 0.35;
/** An exit off a bar line of the music costs this much more (× the match cost): moves change on phrase boundaries. */
const OFF_BAR = 0.35;

// ── Tuning ──────────────────────────────────────────────────────
/** Joints compared when matching poses, with weights (head, chest, elbows, wrists, hands, knees, ankles). */
const MATCH: [number, number][] = [[6, 1], [3, 1], [8, 0.7], [9, 1], [11, 0.6], [13, 0.7], [14, 1], [16, 0.6], [18, 0.8], [19, 1], [23, 0.8], [24, 1]];
/** Velocity term weight ((m/s)² against m²). */
const VEL_W = 0.006;
/** Spring time constant (s): BLEND_TAU plus BLEND_PER_M per metre of the largest joint offset, at most BLEND_TAU_MAX; the offset is dropped after BLEND_SPAN time constants.
 * A big difference glides over most of a second (it read as a teleport when closed in a quarter, review 3). */
const BLEND_TAU = 0.14;
const BLEND_PER_M = 0.55;
const BLEND_TAU_MAX = 0.6;
/** The old move's momentum is carried out over this time constant (s), short: a long glide must not fling the limbs on. */
const BLEND_TAU_V = 0.12;
const BLEND_SPAN = 9;
/** An entry needs at least this many clip beats before the clip's end. */
const RUNWAY_BEATS = 4;
/** A requested change may wait up to this many clip beats for a good exit; a loop is planned this many beats before the clip's end. */
const LOOKAHEAD_BEATS = 4;
/** A timed change to a new move (D102) may wait this many clip beats for a good exit (a better match: a smaller glide). */
export const CHANGE_LOOKAHEAD_BEATS = 8;
/** Cost added per beat of waiting (so equal matches leave sooner). */
const WAIT_COST = 0.01;
/** Entries within this share of the best match are equally good (of those, the least recently danced move is picked). */
const MATCH_SLACK = 0.15;
/** Anti-repeat (1.2.1): a move comes back only after this many other moves (fewer if the set is smaller), never twice in a row.
 * Pose matching alone ping-ponged between two near-identical moves (the Russian squat-kicks matched only each other). */
export const REPEAT_GAP = 3;
/** Leash: past LEASH_R (m) from the centre, the dancer's placement drifts back at up to LEASH_V (m/s). */
const LEASH_R = 0.35;
const LEASH_V = 0.12;
/** Phase correction: share of the beat error corrected per beat, and the most the rate may change. */
const PHASE_GAIN = 0.6;
const PHASE_MAX = 0.25;
/** Hip joints (heading). */
const LHIP = 17, RHIP = 22;
/** Legs: hip, knee, ankle, ball, toe (scripts/echo/convert-cmu.py). */
const LEGS = [[17, 18, 19, 20, 21], [22, 23, 24, 25, 26]] as const;
/** Foot locking during a blend: a foot under PLANT_H (m) moving slower than PLANT_V (m/s) in the move being blended
 * into stays where it was planted (the knee re-solved), until it lifts in the new move; released over RELEASE_TAU (s). */
const PLANT_H = 0.07;
const PLANT_V = 0.25;
/** A held foot's correction may grow to this (m) before it lets go; a released correction shrinks at CORR_V (m/s). */
const LOCK_MAX = 0.2;
const CORR_V = 0.6;

interface Prep {
  /** Facing per frame (rad, unwrapped, lightly smoothed). */
  heading: Float32Array;
  /** Root-relative, facing-aligned poses (frames × joints × 3, metres). */
  canon: Float32Array;
  /** Last frame the clip may play to; last clip beat a transition may leave on. */
  lastFrame: number;
  lastBeat: number;
}

const wrapPi = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Facing of a pose from its hips (rad; 0 = +z). */
function hipsHeading(p: ArrayLike<number>): number {
  const hx = p[RHIP * 3] - p[LHIP * 3], hz = p[RHIP * 3 + 2] - p[LHIP * 3 + 2];
  return Math.atan2(hz, -hx);
}

function prepare(c: Clip, nJ: number): Prep {
  const F = c.frames, S = nJ * 3;
  const raw = new Float32Array(F);
  let prev = 0;
  for (let f = 0; f < F; f++) {
    const o = f * S;
    const hx = (c.data[o + RHIP * 3] - c.data[o + LHIP * 3]) / 1000, hz = (c.data[o + RHIP * 3 + 2] - c.data[o + LHIP * 3 + 2]) / 1000;
    let a = Math.atan2(hz, -hx);
    if (f > 0) a = prev + wrapPi(a - prev);
    raw[f] = a; prev = a;
  }
  const heading = new Float32Array(F);
  const K = 3;
  for (let f = 0; f < F; f++) {
    let s = 0, n = 0;
    for (let k = -K; k <= K; k++) { const g = Math.min(F - 1, Math.max(0, f + k)); s += raw[g]; n++; }
    heading[f] = s / n;
  }
  const canon = new Float32Array(F * S);
  for (let f = 0; f < F; f++) {
    const o = f * S, ca = Math.cos(-heading[f]), sa = Math.sin(-heading[f]);
    const rx = c.data[o] / 1000, rz = c.data[o + 2] / 1000;
    for (let j = 0; j < nJ; j++) {
      const x = c.data[o + j * 3] / 1000 - rx, z = c.data[o + j * 3 + 2] / 1000 - rz;
      canon[o + j * 3] = x * ca + z * sa;
      canon[o + j * 3 + 1] = c.data[o + j * 3 + 1] / 1000;
      canon[o + j * 3 + 2] = -x * sa + z * ca;
    }
  }
  const lastFrame = F - 3;
  return { heading, canon, lastFrame, lastBeat: Math.floor((lastFrame / c.fps - c.first) / c.period) };
}

/** Music beats per clip beat (0.5, 1, 2 or 4) closest to the clip's natural speed. */
export function beatsPerClipBeat(period: number, beatSec: number): number {
  const ratio = period / beatSec;
  let best = 1;
  for (const m of [0.5, 1, 2, 4]) if (Math.abs(Math.log(ratio / m)) < Math.abs(Math.log(ratio / best))) best = m;
  return best;
}

export interface Tempo {
  /** Seconds per music beat. */
  beatSec: number;
  /** Music beats elapsed (fractional, continuous). */
  beats: number;
  /** 0..1: how much to trust the beat clock for phase correction. */
  confidence: number;
}

export interface Transition { from: number; to: number; at: number; entry: number; cost: number }
/** A planned transition: leave the current clip on clip beat `exit`, enter clip `ci` at beat `entry`. */
interface Plan { exit: number; ci: number; entry: number; cost: number }

export class Dance {
  readonly moves: Moves;
  private readonly prep: Prep[];
  private readonly nJ: number;
  private readonly rand: () => number;
  /** Current clip and its time (s). */
  clip = -1;
  u = 0;
  /** Placement of the clip in the world: turn about y, then move. */
  private phi = 0;
  private tx = 0;
  private tz = 0;
  /** Decaying offset after a transition (world, per joint), its velocity, and the world facing they were taken at. */
  private readonly offset: Float32Array;
  private readonly offVel: Float32Array;
  private offHeading = 0;
  private blendT = 99;
  private blendTau = BLEND_TAU;
  /** The dancer (world positions) and the previous frame. */
  readonly out: Float32Array;
  private readonly prevOut: Float32Array;
  private lastDt = 1 / 60;
  private plan: Plan | null = null;
  private beatSec = 0.5;
  /** Called on every transition (tests, debugging). */
  onTransition: ((t: Transition) => void) | null = null;
  /** Clips the next loop may continue into (the current section's set). */
  set: number[] = [];
  /** Moves danced, most recent last (the anti-repeat rule). */
  readonly recent: number[] = [];
  /** Per-clip cost bias from the music's mood (setMood). */
  private readonly bias: Float32Array;
  /** Ordered pairs that failed the transition test, with the tempos they failed at (scripts/echo/transition-test.ts). */
  private readonly blocked: Map<string, number[]>;
  /** The music's beat count at the last step and the clip beat it fell on (bar alignment of exits). */
  private musicBeat = 0;
  private clipBeatAt = 0;
  /** Stream pose (no offset), the previous one, and the foot locks (world positions of ankle, ball, toe; weight). */
  /** The move's own pose (no blend offset): what the dancer would do without the transition (tests read it). */
  readonly stream: Float32Array;
  private readonly prevStream: Float32Array;
  private readonly lockPos = [new Float32Array(3), new Float32Array(3)];
  private readonly locked = [false, false];
  private readonly corr = [new Float32Array(2), new Float32Array(2)];
  /** Foot locking on (tests compare it off). */
  footLock = true;
  /** Anchor transitions on the planted foot (tests compare it off). */
  anchor = true;

  constructor(moves: Moves, rand: () => number) {
    this.moves = moves;
    this.nJ = moves.joints;
    this.rand = rand;
    this.prep = moves.clips.map((c) => prepare(c, moves.joints));
    this.offset = new Float32Array(this.nJ * 3);
    this.offVel = new Float32Array(this.nJ * 3);
    this.out = new Float32Array(this.nJ * 3);
    this.prevOut = new Float32Array(this.nJ * 3);
    this.stream = new Float32Array(this.nJ * 3);
    this.prevStream = new Float32Array(this.nJ * 3);
    this.bias = new Float32Array(moves.clips.length);
    const idx = new Map(moves.clips.map((c, i) => [c.name, i]));
    this.blocked = new Map(BLOCKED_PAIRS.map(([a, b, t]) => [`${idx.get(a)}>${idx.get(b)}`, t]));
  }

  index(name: string): number { return this.moves.clips.findIndex((c) => c.name === name); }

  /** Clips by how well they suit the mood now (best first). */
  moodFit(): number[] { return this.moves.clips.map((_, i) => i).sort((a, b) => this.bias[a] - this.bias[b]); }

  /** Lean the next choices toward the music's mood (vibe weights, energy level). Clips without metadata: no bias. */
  setMood(m: Mood): void {
    const meta = new Map(MOVE_META.map((x) => [x.name, x]));
    this.moves.clips.forEach((c, i) => {
      const x = meta.get(c.name);
      this.bias[i] = x ? VIBE_COST * (1 - m.weights[x.vibe]) + LEVEL_COST * Math.abs(m.level - x.level) : 0;
    });
  }

  /** Playback rate of a clip at this tempo (before phase correction). */
  rateOf(ci: number, beatSec: number): number {
    const c = this.moves.clips[ci];
    return c.period / (beatSec * beatsPerClipBeat(c.period, beatSec));
  }

  /** Start dancing a clip at its first beat, facing `heading`, at the centre (no blend). */
  start(ci: number, heading = 0): void {
    const c = this.moves.clips[ci];
    this.clip = ci;
    this.u = c.first;
    const f = c.first * c.fps;
    this.phi = heading - this.headingAt(ci, f);
    const [rx, rz] = this.rootAt(ci, f);
    this.tx = -(rx * Math.cos(this.phi) + rz * Math.sin(this.phi));
    this.tz = -(-rx * Math.sin(this.phi) + rz * Math.cos(this.phi));
    this.blendT = 99;
    this.plan = null;
    this.recent.length = 0;
    this.recent.push(ci);
    this.streamPose(this.out);
    this.prevOut.set(this.out);
    this.stream.set(this.out);
    this.prevStream.set(this.out);
    this.locked[0] = this.locked[1] = false;
    this.corr[0].fill(0); this.corr[1].fill(0);
  }

  /** The clips a change may go into: not this move, nor the last REPEAT_GAP danced (fewer when the set is small). */
  private freshPool(clips: number[]): number[] {
    const distinct = [...new Set(clips)];
    if (distinct.length <= 1) return distinct;
    const gap = Math.min(REPEAT_GAP, distinct.length - 1);
    const blocked = new Set([this.clip, ...this.recent.slice(-gap)]);
    const ok = distinct.filter((c) => !blocked.has(c));
    return ok.length ? ok : distinct.filter((c) => c !== this.clip);
  }

  /** Moves danced since clip ci last was (Infinity: never). */
  private ageOf(ci: number): number {
    const i = this.recent.lastIndexOf(ci);
    return i < 0 ? Infinity : this.recent.length - 1 - i;
  }

  /** Change move: into whichever of `clips` pairs best, on one of the next `lookahead` beats; `fresh`: a move other than this one. */
  request(clips: number[], beatSec: number, fresh = false, lookahead = LOOKAHEAD_BEATS): void {
    if (this.clip < 0) { this.start(clips[Math.floor(this.rand() * clips.length)] ?? 0); return; }
    this.beatSec = beatSec;
    const now = this.beatNow();
    void fresh;   // every change is fresh now (the anti-repeat rule in makePlan)
    this.plan = this.makePlan(clips, now + 1, Math.min(now + lookahead, this.prep[this.clip].lastBeat), false);
  }

  /** A change is planned and hasn't happened yet. */
  get pending(): boolean { return this.plan !== null; }

  /** Advance by dt seconds of real time. */
  step(dt: number, tempo: Tempo, slow = 1): void {
    if (this.clip < 0) return;
    this.beatSec = tempo.beatSec;
    this.musicBeat = tempo.beats;
    this.clipBeatAt = (this.u - this.moves.clips[this.clip].first) / this.moves.clips[this.clip].period;
    const P = this.prep[this.clip];
    // Near the clip's end with nothing planned: plan the loop (into the section's moves) over its last beats.
    if (!this.plan && this.beatNow() >= P.lastBeat - LOOKAHEAD_BEATS) {
      this.plan = this.makePlan(this.set.length ? this.set : [this.clip], this.beatNow() + 1, P.lastBeat, true);
    }
    let rate = this.phasedRate(tempo) * slow;
    const c = this.moves.clips[this.clip];
    // Leave on the planned beat (the pose shown now is the exit; the entry keeps the beat phase).
    if (this.plan && this.u + dt * rate >= c.first + this.plan.exit * c.period) {
      const pl = this.plan;
      this.plan = null;
      const lead = (this.u - c.first) / c.period - pl.exit;   // ≤ 0: a fraction of a frame before the beat
      this.apply(pl.ci, (this.moves.clips[pl.ci].first + (pl.entry + lead) * this.moves.clips[pl.ci].period) * this.moves.clips[pl.ci].fps, pl.cost);
      rate = this.phasedRate(tempo) * slow;
    }
    this.u += dt * rate;
    // Safety: never play past the end (a plan that couldn't be made).
    const cc = this.moves.clips[this.clip];
    if (this.u * cc.fps > this.prep[this.clip].lastFrame) this.u = this.prep[this.clip].lastFrame / cc.fps;
    this.prevOut.set(this.out);
    this.lastDt = Math.max(1e-3, dt);
    this.compose();
  }

  // ── Internals ──

  private beatNow(): number {
    const c = this.moves.clips[this.clip];
    return Math.floor((this.u - c.first) / c.period + 1e-6);
  }

  /** The current clip's rate at this tempo, nudged toward the beat clock's phase. */
  private phasedRate(tempo: Tempo): number {
    const c = this.moves.clips[this.clip];
    const m = beatsPerClipBeat(c.period, tempo.beatSec);
    let rate = c.period / (tempo.beatSec * m);
    if (tempo.confidence > 0.3) {
      const motionBeat = (this.u - c.first) / c.period;
      const err = wrapHalf(motionBeat * m - tempo.beats);
      rate *= 1 - Math.max(-PHASE_MAX, Math.min(PHASE_MAX, err * PHASE_GAIN));
    }
    return rate;
  }

  private headingAt(ci: number, f: number): number {
    const h = this.prep[ci].heading, i = Math.max(0, Math.min(h.length - 2, Math.floor(f))), a = f - i;
    return h[i] + (h[i + 1] - h[i]) * a;
  }
  private rootAt(ci: number, f: number): [number, number] {
    const c = this.moves.clips[ci], S = this.nJ * 3;
    const i = Math.max(0, Math.min(c.frames - 2, Math.floor(f))), a = f - i;
    return [(c.data[i * S] * (1 - a) + c.data[(i + 1) * S] * a) / 1000, (c.data[i * S + 2] * (1 - a) + c.data[(i + 1) * S + 2] * a) / 1000];
  }

  /** The current clip at u, placed in the world (no offset), Catmull-Rom between frames. */
  private streamPose(out: Float32Array): void {
    const c = this.moves.clips[this.clip], S = this.nJ * 3, d = c.data;
    const f = this.u * c.fps;
    const i = Math.max(0, Math.min(c.frames - 2, Math.floor(f))), a = Math.max(0, Math.min(1, f - i));
    const i0 = Math.max(0, i - 1) * S, i1 = i * S, i2 = (i + 1) * S, i3 = Math.min(c.frames - 1, i + 2) * S;
    const a2 = a * a, a3 = a2 * a;
    const w0 = (-a3 + 2 * a2 - a) * 0.5, w1 = (3 * a3 - 5 * a2 + 2) * 0.5, w2 = (-3 * a3 + 4 * a2 + a) * 0.5, w3 = (a3 - a2) * 0.5;
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    for (let j = 0; j < this.nJ; j++) {
      const k = j * 3;
      const x = (d[i0 + k] * w0 + d[i1 + k] * w1 + d[i2 + k] * w2 + d[i3 + k] * w3) / 1000;
      const y = (d[i0 + k + 1] * w0 + d[i1 + k + 1] * w1 + d[i2 + k + 1] * w2 + d[i3 + k + 1] * w3) / 1000;
      const z = (d[i0 + k + 2] * w0 + d[i1 + k + 2] * w1 + d[i2 + k + 2] * w2 + d[i3 + k + 2] * w3) / 1000;
      out[k] = x * cp + z * sp + this.tx;
      out[k + 1] = y;
      out[k + 2] = -x * sp + z * cp + this.tz;
    }
  }

  /** Stream pose plus the decaying offset (turned with the dancer), then the leash. */
  private compose(): void {
    this.prevStream.set(this.stream);
    this.streamPose(this.stream);
    this.out.set(this.stream);
    this.blendT += this.lastDt;
    const blending = this.blendT < this.blendTau * BLEND_SPAN;
    if (blending) {
      // Position: critically damped, x0 (1 + t / τ) e^(-t / τ) (no jump, no kink); momentum: v0 t e^(-t / τv), carried
      // out quickly (so a long glide never flings the limbs on). Velocity at t = 0 is still v0 (no kink in the motion).
      const t = this.blendT, tau = this.blendTau, e = Math.exp(-t / tau);
      const tv = Math.min(tau, BLEND_TAU_V), ev = t * Math.exp(-t / tv);
      const c = this.moves.clips[this.clip];
      const d = this.headingAt(this.clip, this.u * c.fps) + this.phi - this.offHeading;
      const cd = Math.cos(d), sd = Math.sin(d);
      for (let j = 0; j < this.nJ; j++) {
        const k = j * 3;
        const ox = this.offset[k] * (1 + t / tau) * e + this.offVel[k] * ev;
        const oy = this.offset[k + 1] * (1 + t / tau) * e + this.offVel[k + 1] * ev;
        const oz = this.offset[k + 2] * (1 + t / tau) * e + this.offVel[k + 2] * ev;
        this.out[k] += ox * cd + oz * sd;
        this.out[k + 1] += oy;
        this.out[k + 2] += -ox * sd + oz * cd;
      }
    }
    // Foot locking: while blending, a foot planted in the move being blended into stays where it was planted (a
    // horizontal correction that cancels the blend's drift). Released when the foot lifts in the new move or the
    // correction grows past LOCK_MAX; the correction then shrinks at no more than CORR_V (no snap).
    let planted = 0;
    for (let s = 0; s < 2; s++) {
      const [, , ank, ball, toe] = LEGS[s], st = this.stream, ps = this.prevStream, corr = this.corr[s];
      let lowJ: number = ank;
      for (const j of [ball, toe]) if (st[j * 3 + 1] < st[lowJ * 3 + 1]) lowJ = j;
      const sv = Math.hypot(st[lowJ * 3] - ps[lowJ * 3], st[lowJ * 3 + 2] - ps[lowJ * 3 + 2]) / this.lastDt;
      const down = st[lowJ * 3 + 1] < PLANT_H && sv < PLANT_V;
      if (down) planted++;
      const fx = this.out[ank * 3], fz = this.out[ank * 3 + 2];   // where the foot would be
      if (down && this.footLock && (blending || this.locked[s])) {
        if (!this.locked[s]) { this.lockPos[s][0] = fx + corr[0]; this.lockPos[s][2] = fz + corr[1]; this.locked[s] = true; }
        const wx = this.lockPos[s][0] - fx, wz = this.lockPos[s][2] - fz;
        if (Math.hypot(wx, wz) <= LOCK_MAX) { corr[0] = wx; corr[1] = wz; } else this.locked[s] = false;
      } else this.locked[s] = false;
      if (!this.locked[s]) {
        const m = Math.hypot(corr[0], corr[1]), step = CORR_V * this.lastDt;
        if (m <= step) { corr[0] = 0; corr[1] = 0; } else { corr[0] *= 1 - step / m; corr[1] *= 1 - step / m; }
      }
      if (corr[0] !== 0 || corr[1] !== 0) this.holdFoot(s, fx + corr[0], fz + corr[1]);
    }
    // Leash: drift the placement back toward the centre (slowly: centimetres a second), never while both feet are
    // planted (it would slide them).
    const rx = this.out[0], rz = this.out[2], r = Math.hypot(rx, rz);
    if (r > LEASH_R && planted < 2) {
      const v = Math.min(LEASH_V, (r - LEASH_R) * 0.5) * this.lastDt / r * (planted ? 0.5 : 1);
      this.tx -= rx * v; this.tz -= rz * v;
    }
  }

  /** The joint of clip ci's planted foot at frame f (its lowest point, if under PLANT_H and nearly still), else -1. */
  private plantedFoot(ci: number, f: number): number {
    const c = this.moves.clips[ci], S = this.nJ * 3, d = c.data, i = Math.max(1, Math.min(c.frames - 1, Math.round(f)));
    let best = -1, bestY = PLANT_H;
    for (const [, , ank, ball, toe] of LEGS) for (const j of [ank, ball, toe]) {
      const y = d[i * S + j * 3 + 1] / 1000;
      const v = (Math.hypot(d[i * S + j * 3] - d[(i - 1) * S + j * 3], d[i * S + j * 3 + 2] - d[(i - 1) * S + j * 3 + 2]) / 1000) * c.fps;
      if (y < bestY && v < PLANT_V) { bestY = y; best = j; }
    }
    return best;
  }

  /** Move foot s (ankle, ball, toe) across the floor so its ankle is at (tx, tz), and re-solve its knee so the thigh
   * and shin keep their lengths. */
  private holdFoot(s: number, tx: number, tz: number): void {
    const [hip, knee, ank, ball, toe] = LEGS[s], o = this.out;
    const H = [o[hip * 3], o[hip * 3 + 1], o[hip * 3 + 2]], K0 = [o[knee * 3], o[knee * 3 + 1], o[knee * 3 + 2]], A0 = [o[ank * 3], o[ank * 3 + 1], o[ank * 3 + 2]];
    const l1 = Math.hypot(K0[0] - H[0], K0[1] - H[1], K0[2] - H[2]), l2 = Math.hypot(A0[0] - K0[0], A0[1] - K0[1], A0[2] - K0[2]);
    // The ankle's target across the floor (the height follows the move: a foot rolling onto its toes rises), kept
    // within the leg's reach.
    const A = [tx, A0[1], tz];
    let dx = A[0] - H[0], dy = A[1] - H[1], dz = A[2] - H[2];
    let dist = Math.hypot(dx, dy, dz);
    const maxD = (l1 + l2) * 0.999, minD = Math.abs(l1 - l2) + 1e-3;
    if (dist > maxD) { const k = maxD / dist; dx *= k; dy *= k; dz *= k; A[0] = H[0] + dx; A[1] = H[1] + dy; A[2] = H[2] + dz; dist = maxD; }
    dist = Math.max(dist, minD);
    const ux = dx / dist, uy = dy / dist, uz = dz / dist;
    // Bend the knee the way it bends now (the knee's offset from the hip–ankle line).
    const kx = K0[0] - H[0], ky = K0[1] - H[1], kz = K0[2] - H[2], along = kx * ux + ky * uy + kz * uz;
    let px = kx - along * ux, py = ky - along * uy, pz = kz - along * uz;
    const pl = Math.hypot(px, py, pz) || 1;
    px /= pl; py /= pl; pz /= pl;
    const aLen = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - aLen * aLen));
    o[knee * 3] = H[0] + ux * aLen + px * h; o[knee * 3 + 1] = H[1] + uy * aLen + py * h; o[knee * 3 + 2] = H[2] + uz * aLen + pz * h;
    // Ankle, ball and toe move together across the floor (the foot keeps its shape and height).
    const sx = A[0] - A0[0], sz = A[2] - A0[2];
    for (const j of [ank, ball, toe]) { o[j * 3] += sx; o[j * 3 + 2] += sz; }
  }

  /** Canonical pose and velocity (per second at `rate`) of clip ci at frame f. */
  private canonAt(ci: number, f: number, rate: number, pose: Float32Array, vel: Float32Array): void {
    const c = this.moves.clips[ci], P = this.prep[ci], S = this.nJ * 3;
    const i = Math.max(1, Math.min(c.frames - 2, Math.round(f)));
    for (let k = 0; k < S; k++) {
      pose[k] = P.canon[i * S + k];
      vel[k] = (P.canon[(i + 1) * S + k] - P.canon[(i - 1) * S + k]) * 0.5 * c.fps * rate;
    }
  }

  /** Best (exit beat, clip, entry beat) over exits e0..e1 of the current clip and entries of `clips`. */
  private makePlan(clips: number[], e0: number, e1: number, loop: boolean): Plan | null {
    const from = this.clip, cur = this.moves.clips[from], S = this.nJ * 3;
    const exitPose = new Float32Array(S), exitVel = new Float32Array(S), pose = new Float32Array(S), vel = new Float32Array(S);
    const rateFrom = this.rateOf(from, this.beatSec);
    const cands: Plan[] = [];
    // Pairs the transition test failed at the tested tempo nearest the music's.
    const bpm = 60 / this.beatSec, near = TESTED_BPM.reduce((a, b) => (Math.abs(b - bpm) < Math.abs(a - bpm) ? b : a), TESTED_BPM[0] ?? 120);
    const isBlocked = (a: number, b: number): boolean => (this.blocked.get(`${a}>${b}`) ?? []).includes(near);
    // The rules in order: never the same move twice in a row, never a blocked join, then the repeat gap (a recent
    // move that joins cleanly beats a fresh one that doesn't).
    const fresh = this.freshPool(clips), clean = (xs: number[]): number[] => xs.filter((x) => !isBlocked(from, x));
    const others = [...new Set(clips)].filter((x) => x !== from);
    const pool = clean(fresh).length ? clean(fresh) : clean(others).length ? clean(others) : fresh;
    for (let e = e0; e <= e1; e++) {
      this.canonAt(from, (cur.first + e * cur.period) * cur.fps, rateFrom, exitPose, exitVel);
      for (const ci of pool) {
        const c = this.moves.clips[ci], P = this.prep[ci], rate = this.rateOf(ci, this.beatSec);
        for (let k = 0; k <= P.lastBeat - RUNWAY_BEATS; k++) {
          if (ci === from && (loop ? k >= e - 1 : Math.abs(k - e) < 4)) continue;
          this.canonAt(ci, (c.first + k * c.period) * c.fps, rate, pose, vel);
          let cost = WAIT_COST * (e - e0);
          for (const [j, w] of MATCH) {
            for (let a = 0; a < 3; a++) {
              const dp = pose[j * 3 + a] - exitPose[j * 3 + a], dv = vel[j * 3 + a] - exitVel[j * 3 + a];
              cost += w * (dp * dp + VEL_W * dv * dv);
            }
          }
          // On a bar line of the music? (the clip's beats run in phase with the music's)
          const mb = this.musicBeat + (e - this.clipBeatAt) * beatsPerClipBeat(cur.period, this.beatSec);
          const onBar = Math.abs(mb / 4 - Math.round(mb / 4)) < 0.15;
          cands.push({ exit: e, ci, entry: k, cost: cost * (onBar ? 1 : 1 + OFF_BAR) + this.bias[ci] });
        }
      }
    }
    if (!cands.length) {
      // Nothing fits (a very short clip): its own first beat, on the last beat it can leave on.
      return e1 >= e0 ? { exit: e1, ci: from, entry: 0, cost: Infinity } : null;
    }
    const best = Math.min(...cands.map((x) => x.cost));
    const good = cands.filter((x) => x.cost <= best * (1 + MATCH_SLACK) + 1e-6);
    // Of the equally good entries, the least recently danced move (then at random).
    const oldest = Math.max(...good.map((x) => this.ageOf(x.ci)));
    const lru = good.filter((x) => this.ageOf(x.ci) === oldest);
    return lru[Math.floor(this.rand() * lru.length)];
  }

  /** World facing of the dancer as shown (from the hips, unwrapped near the stream's facing). */
  private shownHeading(): number {
    const c = this.moves.clips[this.clip];
    const s = this.headingAt(this.clip, this.u * c.fps) + this.phi;
    return s + wrapPi(hipsHeading(this.out) - s);
  }

  /** Continue into clip ci at frame f from the pose shown now. */
  private apply(ci: number, f: number, cost: number): void {
    const from = this.clip, S = this.nJ * 3;
    const head = this.shownHeading();
    const rx = this.out[0], rz = this.out[2];
    // Place the next clip where the dancer is, facing where the dancer faces.
    this.clip = ci;
    const c = this.moves.clips[ci];
    this.u = Math.max(0, f / c.fps);
    this.phi = head - this.headingAt(ci, f);
    let [qx, qz] = this.rootAt(ci, f);
    let ax = rx, az = rz;
    // Anchor (D108): if the new move has a foot planted, place it so that foot lands where the dancer's same foot
    // is now (the blend then never drags a planted foot across the floor); else line up the roots.
    const anc = this.anchor ? this.plantedFoot(ci, f) : -1;
    if (anc >= 0) {
      const i = Math.max(0, Math.min(c.frames - 1, Math.round(f))), o = i * S + anc * 3;
      qx = c.data[o] / 1000; qz = c.data[o + 2] / 1000;
      ax = this.out[anc * 3]; az = this.out[anc * 3 + 2];
    }
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    this.tx = ax - (qx * cp + qz * sp);
    this.tz = az - (-qx * sp + qz * cp);
    // What's left: an offset (position and velocity) that decays.
    const next = new Float32Array(S), ahead = new Float32Array(S), behind = new Float32Array(S);
    this.streamPose(next);
    const du = 1 / 120, rate = this.rateOf(ci, this.beatSec), u0 = this.u;
    this.u = u0 + du * rate; this.streamPose(ahead);
    this.u = u0 - du * rate; this.streamPose(behind);
    this.u = u0;
    const h = this.lastDt;
    let far = 0;
    for (let k = 0; k < S; k++) {
      this.offset[k] = this.out[k] - next[k];
      this.offVel[k] = (this.out[k] - this.prevOut[k]) / h - (ahead[k] - behind[k]) / (2 * du);
    }
    for (let j = 0; j < this.nJ; j++) far = Math.max(far, Math.hypot(this.offset[j * 3], this.offset[j * 3 + 1], this.offset[j * 3 + 2]));
    this.blendTau = Math.min(BLEND_TAU_MAX, BLEND_TAU + BLEND_PER_M * far);
    this.offHeading = head;
    this.blendT = 0;
    if (ci !== from) { this.recent.push(ci); if (this.recent.length > 32) this.recent.shift(); }
    this.onTransition?.({ from, to: ci, at: this.u, entry: f, cost });
  }
}

const wrapHalf = (x: number): number => x - Math.round(x);
