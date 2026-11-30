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

/**
 * Which moves suit which section. Any move can follow any other. Echo only dances standing up (1.2.1, D107): the
 * floor moves (breakdance, the Russian squat-kicks), the leaps and jumps, and moments of them in the other clips are
 * gone from the move file (scripts/echo/clean-moves.mjs). The drive set is the most energetic standing moves.
 */
export const MOVE_SETS = {
  calm: ['modern-arms', 'modern-high', 'whirl', 'lambada', 'salsa-c'],
  steady: ['salsa-a', 'salsa-c', 'salsa-d', 'salsa-e', 'salsa-f', 'salsa-g', 'lambada', 'modern-steps'],
  drive: ['twist', 'modern-steps', 'salsa-g', 'salsa-f', 'salsa-b', 'whirl'],
} as const;
export type MoveSet = keyof typeof MOVE_SETS;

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

  constructor(moves: Moves, rand: () => number) {
    this.moves = moves;
    this.nJ = moves.joints;
    this.rand = rand;
    this.prep = moves.clips.map((c) => prepare(c, moves.joints));
    this.offset = new Float32Array(this.nJ * 3);
    this.offVel = new Float32Array(this.nJ * 3);
    this.out = new Float32Array(this.nJ * 3);
    this.prevOut = new Float32Array(this.nJ * 3);
  }

  index(name: string): number { return this.moves.clips.findIndex((c) => c.name === name); }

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
    this.streamPose(this.out);
    this.blendT += this.lastDt;
    if (this.blendT < this.blendTau * BLEND_SPAN) {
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
    // Leash: drift the placement back toward the centre (slowly: centimetres a second).
    const rx = this.out[0], rz = this.out[2], r = Math.hypot(rx, rz);
    if (r > LEASH_R) {
      const v = Math.min(LEASH_V, (r - LEASH_R) * 0.5) * this.lastDt / r;
      this.tx -= rx * v; this.tz -= rz * v;
    }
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
    const pool = this.freshPool(clips);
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
          cands.push({ exit: e, ci, entry: k, cost });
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
    const [qx, qz] = this.rootAt(ci, f);
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    this.tx = rx - (qx * cp + qz * sp);
    this.tz = rz - (-qx * sp + qz * cp);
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
