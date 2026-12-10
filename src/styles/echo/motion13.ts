/**
 * Echo's dance, 1.3 (D110): the 1.2.2 engine (motion.ts) grown into a larger, many-to-many move graph. Hidden behind
 * SHOW_13 until RELEASED_13 flips; motion.ts stays as it shipped.
 *
 * What is new against motion.ts:
 *   - the move file carries its own metadata and tested graph (a JSON trailer: scripts/echo/build-moves-13.mjs), so an
 *     open set and a private set (desktop only, D111) merge at load;
 *   - every move is also danced mirrored (left ↔ right), built at load; a move never follows its own mirror;
 *   - transitions leave and enter on half beats as well as beats (same half on both sides, so the beat phase holds),
 *     matched on pose, velocity and which feet are planted;
 *   - kinds: connectors (short neutral phrases the planner may pass through when no direct join is clean), poses (held
 *     with breathing, entered only on an accent, flowed into and out of slowly), standouts (showpieces; the chooser
 *     rations them) that may travel, then drift back;
 *   - half or double time for a move where its natural speed allows it (variety without new data);
 *   - the chooser (chooser13.ts) sets the pool and a per-move musical cost; the planner picks the cleanest join in it.
 * Unchanged: Catmull-Rom sampling, inertialized blends, planted-foot anchoring, foot locking with knee IK, the leash.
 */
import { beatsPerClipBeat, type Clip, type Moves, type Tempo, type Transition } from './motion';

export type Vibe13 = 'contemporary' | 'ballet' | 'grooves' | 'latin' | 'swing';
export type Kind13 = 'dance' | 'groove' | 'slow' | 'hype' | 'standout' | 'pose' | 'connector';
export interface Tags13 { energy: number; range: number; bounce: number; smooth: number; sharp: number; arms: number; feet: number; upright: number; extension: number; travel: number }
/** `floor`: half-beats (from the clip's first beat) where the dancer is down on the floor: never a join point (D116). */
export interface Meta13 { name: string; src: string; vibe: Vibe13; kind: Kind13; source: string; beats: number; goofy: number; tags: Tags13; mirrorOf?: number; floor?: number[]; floorShare?: number }
export interface Graph13 { tempos: number[]; blocked: [string, string, number[]][] }
export interface Moves13 extends Moves { meta: Meta13[]; graph: Graph13 }

/** Read a 1.3 move file: clips (motion.ts format) and the trailer. */
export function parseMoves13(buf: ArrayBuffer): Moves13 {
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
  let meta: Meta13[] = clips.map((c) => ({ name: c.name, src: 'cmu', vibe: 'contemporary', kind: 'dance', source: c.name, beats: 8, goofy: 0, tags: { energy: 0.3, range: 0.1, bounce: 0.01, smooth: 0.5, sharp: 6, arms: 0.5, feet: 0.3, upright: 1, extension: 0, travel: 0 } }));
  let graph: Graph13 = { tempos: [], blocked: [] };
  if (o + 4 <= buf.byteLength) {
    const n = v.getUint32(o, true);
    const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 4, n))) as { meta: Meta13[]; graph: Graph13 };
    meta = j.meta; graph = j.graph;
  }
  return { joints: nJ, bones, clips, meta, graph };
}

/** Left ↔ right joint pairs (scripts/echo/convert-cmu.py order). */
const MIRROR_J: number[] = (() => {
  const m = Array.from({ length: 27 }, (_, i) => i);
  for (let k = 0; k < 5; k++) { m[7 + k] = 12 + k; m[12 + k] = 7 + k; m[17 + k] = 22 + k; m[22 + k] = 17 + k; }
  return m;
})();

/** A clip danced the other way round: left and right swapped, x negated. */
export function mirrorClip(c: Clip, nJ: number): Clip {
  const S = nJ * 3, out = new Int16Array(c.data.length);
  for (let f = 0; f < c.frames; f++) for (let j = 0; j < nJ; j++) {
    const s = f * S + MIRROR_J[j] * 3, d = f * S + j * 3;
    out[d] = -c.data[s]; out[d + 1] = c.data[s + 1]; out[d + 2] = c.data[s + 2];
  }
  return { ...c, name: `${c.name}~m`, data: out };
}

/** Merge move sets (open, then private) and add every move's mirror. Graphs merge; the mirror of a blocked pair is
 * blocked too (the test runs one side: a join and its mirror image are the same motion). */
export function buildSet(sets: Moves13[]): Moves13 {
  const base = sets[0];
  const clips: Clip[] = [], meta: Meta13[] = [];
  for (const s of sets) { clips.push(...s.clips); meta.push(...s.meta); }
  const n = clips.length;
  for (let i = 0; i < n; i++) {
    clips.push(mirrorClip(clips[i], base.joints));
    meta.push({ ...meta[i], name: `${meta[i].name}~m`, mirrorOf: i });
    meta[i] = { ...meta[i], mirrorOf: n + i };
  }
  const tempos = sets.map((s) => s.graph.tempos).find((t) => t.length) ?? [];
  const flip = (x: string): string => (x.endsWith('~m') ? x.slice(0, -2) : `${x}~m`);
  const blocked: [string, string, number[]][] = [];
  for (const s of sets) for (const [a, b, t] of s.graph.blocked) { blocked.push([a, b, t]); blocked.push([flip(a), flip(b), t]); }
  return { joints: base.joints, bones: base.bones, clips, meta, graph: { tempos, blocked } };
}

// ── Tuning ──────────────────────────────────────────────────────
const MATCH: [number, number][] = [[6, 1], [3, 1], [8, 0.7], [9, 1], [11, 0.6], [13, 0.7], [14, 1], [16, 0.6], [18, 0.8], [19, 1], [23, 0.8], [24, 1]];
const VEL_W = 0.006;
/** Cost when the planted feet differ (a weight change mid-join reads as a slip). */
const CONTACT_W = 0.08;
const BLEND_TAU = 0.14, BLEND_PER_M = 0.55, BLEND_TAU_MAX = 0.6, BLEND_TAU_V = 0.12, BLEND_SPAN = 9;
/** Into and out of a held pose: never quicker than this (s): the dancer flows into the hold. */
const POSE_TAU = 0.32;
const RUNWAY_BEATS = 4;
const LOOKAHEAD_BEATS = 4;
export const CHANGE_LOOKAHEAD_BEATS = 8;
const WAIT_COST = 0.01;
const MATCH_SLACK = 0.15;
const OFF_BAR = 0.35;
/** A plan this costly (pose distance) tries a connector first. */
const CONNECT_COST = 0.9;
/** The leash; faster after a travelling standout (not while both feet are planted, never a slide). */
const LEASH_R = 0.35, LEASH_V = 0.12, LEASH_V_FAST = 0.3;
const PHASE_GAIN = 0.6, PHASE_MAX = 0.25;
const LHIP = 17, RHIP = 22;
const LEGS = [[17, 18, 19, 20, 21], [22, 23, 24, 25, 26]] as const;
const PLANT_H = 0.07, PLANT_V = 0.25, LOCK_MAX = 0.2, CORR_V = 0.6;
/** Half or double time only when the move's speed stays within this of natural. */
const ALT_RATE = [0.8, 1.25];

interface Prep { heading: Float32Array; canon: Float32Array; lastFrame: number; lastHalf: number; contact: Uint8Array }

const wrapPi = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const wrapHalf = (x: number): number => x - Math.round(x);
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
  for (let f = 0; f < F; f++) {
    let s = 0, n = 0;
    for (let k = -3; k <= 3; k++) { const g = Math.min(F - 1, Math.max(0, f + k)); s += raw[g]; n++; }
    heading[f] = s / n;
  }
  const canon = new Float32Array(F * S);
  const contact = new Uint8Array(F);
  for (let f = 0; f < F; f++) {
    const o = f * S, ca = Math.cos(-heading[f]), sa = Math.sin(-heading[f]);
    const rx = c.data[o] / 1000, rz = c.data[o + 2] / 1000;
    for (let j = 0; j < nJ; j++) {
      const x = c.data[o + j * 3] / 1000 - rx, z = c.data[o + j * 3 + 2] / 1000 - rz;
      canon[o + j * 3] = x * ca + z * sa;
      canon[o + j * 3 + 1] = c.data[o + j * 3 + 1] / 1000;
      canon[o + j * 3 + 2] = -x * sa + z * ca;
    }
    // Which feet are planted (bit 0 left, bit 1 right): low and nearly still.
    const g = Math.max(1, f);
    LEGS.forEach(([, , ank, ball, toe], s) => {
      let low: number = ank;
      for (const j of [ball, toe]) if (c.data[o + j * 3 + 1] < c.data[o + low * 3 + 1]) low = j;
      const v = (Math.hypot(c.data[g * S + low * 3] - c.data[(g - 1) * S + low * 3], c.data[g * S + low * 3 + 2] - c.data[(g - 1) * S + low * 3 + 2]) / 1000) * c.fps;
      if (c.data[o + low * 3 + 1] / 1000 < PLANT_H && v < PLANT_V) contact[f] |= 1 << s;
    });
  }
  const lastFrame = F - 3;
  return { heading, canon, lastFrame, lastHalf: Math.floor(((lastFrame / c.fps - c.first) / c.period) * 2), contact };
}

/** A planned transition: leave on half-beat `exit` (clip half beats from its first beat), enter clip `ci` at half beat `entry`. */
interface Plan { exit: number; ci: number; entry: number; cost: number }

export class Dance13 {
  readonly moves: Moves13;
  private readonly prep: Prep[];
  private readonly floorHalf: Uint8Array[];
  private readonly nJ: number;
  private readonly rand: () => number;
  clip = -1;
  u = 0;
  /** Music beats per clip beat for the current clip (its natural mapping, or half / double time). */
  private mul = 1;
  private phi = 0;
  private tx = 0;
  private tz = 0;
  private readonly offset: Float32Array;
  private readonly offVel: Float32Array;
  private offHeading = 0;
  private blendT = 99;
  private blendTau = BLEND_TAU;
  readonly out: Float32Array;
  private readonly prevOut: Float32Array;
  private lastDt = 1 / 60;
  private plan: Plan | null = null;
  private beatSec = 0.5;
  onTransition: ((t: Transition & { exitHalf: number; entryHalf: number; mul: number }) => void) | null = null;
  /** The moves the next change or loop may go into (the chooser's pool). */
  set: number[] = [];
  /** Connectors (always allowed as a bridge when no direct join is clean). */
  readonly connectors: number[];
  readonly recent: number[] = [];
  /** Per-clip cost from the chooser (music fit, novelty). */
  readonly bias: Float32Array;
  private readonly blocked: Map<string, number[]>;
  private musicBeat = 0;
  private clipBeatAt = 0;
  readonly stream: Float32Array;
  private readonly prevStream: Float32Array;
  private readonly lockPos = [new Float32Array(3), new Float32Array(3)];
  private readonly locked = [false, false];
  private readonly corr = [new Float32Array(2), new Float32Array(2)];
  footLock = true;
  anchor = true;
  leash = true;
  /** Pass through a connector when no direct join is clean (off in the transition test: it measures direct joins). */
  bridge = true;
  /** Half or double time allowed for the next entry (the chooser's call). */
  altTime = false;
  /** Seconds the leash runs fast (after a travelling standout). */
  private leashFast = 0;

  constructor(moves: Moves13, rand: () => number) {
    this.moves = moves;
    this.nJ = moves.joints;
    this.rand = rand;
    this.prep = moves.clips.map((c) => prepare(c, moves.joints));
    // Floor half-beats (plus one either side) can't be left or entered: a join from the floor would pop the body up.
    this.floorHalf = moves.clips.map((_, i) => {
      const m = new Uint8Array(this.prep[i].lastHalf + 2);
      for (const h of moves.meta[i]?.floor ?? []) for (let k = h - 1; k <= h + 1; k++) if (k >= 0 && k < m.length) m[k] = 1;
      return m;
    });
    this.offset = new Float32Array(this.nJ * 3);
    this.offVel = new Float32Array(this.nJ * 3);
    this.out = new Float32Array(this.nJ * 3);
    this.prevOut = new Float32Array(this.nJ * 3);
    this.stream = new Float32Array(this.nJ * 3);
    this.prevStream = new Float32Array(this.nJ * 3);
    this.bias = new Float32Array(moves.clips.length);
    const idx = new Map(moves.clips.map((c, i) => [c.name, i]));
    this.blocked = new Map(moves.graph.blocked.filter(([a, b]) => idx.has(a) && idx.has(b)).map(([a, b, t]) => [`${idx.get(a)}>${idx.get(b)}`, t]));
    this.connectors = moves.meta.map((m, i) => (m.kind === 'connector' ? i : -1)).filter((i) => i >= 0);
  }

  index(name: string): number { return this.moves.clips.findIndex((c) => c.name === name); }
  kind(ci: number): Kind13 { return this.moves.meta[ci]?.kind ?? 'dance'; }
  /** The same move the other way round (or the original of a mirror). */
  mirrorOf(ci: number): number { return this.moves.meta[ci]?.mirrorOf ?? -1; }

  /** Playback rate of clip ci at this tempo (natural mapping; mul overrides it). */
  rateOf(ci: number, beatSec: number, mul = beatsPerClipBeat(this.moves.clips[ci].period, beatSec)): number {
    return this.moves.clips[ci].period / (beatSec * mul);
  }

  start(ci: number, heading = 0): void {
    const c = this.moves.clips[ci];
    this.clip = ci;
    this.mul = beatsPerClipBeat(c.period, this.beatSec);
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

  /** Change move into the best join of `clips`, leaving within `lookahead` clip beats. */
  request(clips: number[], beatSec: number, lookahead = LOOKAHEAD_BEATS): void {
    if (this.clip < 0) { this.start(clips[Math.floor(this.rand() * clips.length)] ?? 0); return; }
    this.beatSec = beatSec;
    const now = this.halfNow(), last = this.prep[this.clip].lastHalf;
    this.plan = this.makePlan(clips, Math.min(now + 1, last), Math.min(now + 2 * lookahead, last), false);
  }

  get pending(): boolean { return this.plan !== null; }
  /** Clip beats left before the current clip must loop. */
  get beatsLeft(): number { return (this.prep[this.clip].lastHalf - this.halfNow()) / 2; }

  step(dt: number, tempo: Tempo, slow = 1): void {
    if (this.clip < 0) return;
    this.beatSec = tempo.beatSec;
    this.musicBeat = tempo.beats;
    const c0 = this.moves.clips[this.clip];
    this.clipBeatAt = (this.u - c0.first) / c0.period;
    const P = this.prep[this.clip];
    if (!this.plan && this.halfNow() >= P.lastHalf - 2 * LOOKAHEAD_BEATS) {
      this.plan = this.makePlan(this.set.length ? this.set : [this.clip], Math.min(this.halfNow() + 1, P.lastHalf), P.lastHalf, true);
    }
    let rate = this.phasedRate(tempo) * slow;
    const c = this.moves.clips[this.clip];
    if (this.plan && this.u + dt * rate >= c.first + (this.plan.exit / 2) * c.period) {
      const pl = this.plan;
      this.plan = null;
      const lead = (this.u - c.first) / c.period - pl.exit / 2;
      const n = this.moves.clips[pl.ci];
      this.apply(pl.ci, (n.first + (pl.entry / 2 + lead) * n.period) * n.fps, pl.cost, pl.exit, pl.entry);
      rate = this.phasedRate(tempo) * slow;
    }
    this.u += dt * rate;
    const cc = this.moves.clips[this.clip];
    if (this.u * cc.fps > this.prep[this.clip].lastFrame) this.u = this.prep[this.clip].lastFrame / cc.fps;
    this.prevOut.set(this.out);
    this.lastDt = Math.max(1e-3, dt);
    if (this.leashFast > 0) this.leashFast -= dt;
    this.compose();
  }

  // ── Internals ──
  private halfNow(): number {
    const c = this.moves.clips[this.clip];
    return Math.floor(((this.u - c.first) / c.period) * 2 + 1e-6);
  }

  private phasedRate(tempo: Tempo): number {
    const c = this.moves.clips[this.clip];
    let rate = c.period / (tempo.beatSec * this.mul);
    if (tempo.confidence > 0.3) {
      const motionBeat = (this.u - c.first) / c.period;
      const err = wrapHalf(motionBeat * this.mul - tempo.beats);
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

  private compose(): void {
    this.prevStream.set(this.stream);
    this.streamPose(this.stream);
    this.out.set(this.stream);
    this.blendT += this.lastDt;
    const blending = this.blendT < this.blendTau * BLEND_SPAN;
    if (blending) {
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
    let planted = 0;
    for (let s = 0; s < 2; s++) {
      const [, , ank, ball, toe] = LEGS[s], st = this.stream, ps = this.prevStream, corr = this.corr[s];
      let lowJ: number = ank;
      for (const j of [ball, toe]) if (st[j * 3 + 1] < st[lowJ * 3 + 1]) lowJ = j;
      const sv = Math.hypot(st[lowJ * 3] - ps[lowJ * 3], st[lowJ * 3 + 2] - ps[lowJ * 3 + 2]) / this.lastDt;
      const down = st[lowJ * 3 + 1] < PLANT_H && sv < PLANT_V;
      if (down) planted++;
      const fx = this.out[ank * 3], fz = this.out[ank * 3 + 2];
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
    const rx = this.out[0], rz = this.out[2], r = Math.hypot(rx, rz);
    const lv = this.leashFast > 0 || this.kind(this.clip) === 'standout' ? LEASH_V_FAST : LEASH_V;
    if (this.leash && r > LEASH_R && planted < 2) {
      const v = Math.min(lv, (r - LEASH_R) * 0.5) * this.lastDt / r * (planted ? 0.5 : 1);
      this.tx -= rx * v; this.tz -= rz * v;
    }
  }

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

  private holdFoot(s: number, tx: number, tz: number): void {
    const [hip, knee, ank, ball, toe] = LEGS[s], o = this.out;
    const H = [o[hip * 3], o[hip * 3 + 1], o[hip * 3 + 2]], K0 = [o[knee * 3], o[knee * 3 + 1], o[knee * 3 + 2]], A0 = [o[ank * 3], o[ank * 3 + 1], o[ank * 3 + 2]];
    const l1 = Math.hypot(K0[0] - H[0], K0[1] - H[1], K0[2] - H[2]), l2 = Math.hypot(A0[0] - K0[0], A0[1] - K0[1], A0[2] - K0[2]);
    const A = [tx, A0[1], tz];
    let dx = A[0] - H[0], dy = A[1] - H[1], dz = A[2] - H[2];
    let dist = Math.hypot(dx, dy, dz);
    const maxD = (l1 + l2) * 0.999, minD = Math.abs(l1 - l2) + 1e-3;
    if (dist > maxD) { const k = maxD / dist; dx *= k; dy *= k; dz *= k; A[0] = H[0] + dx; A[1] = H[1] + dy; A[2] = H[2] + dz; dist = maxD; }
    dist = Math.max(dist, minD);
    const ux = dx / dist, uy = dy / dist, uz = dz / dist;
    const kx = K0[0] - H[0], ky = K0[1] - H[1], kz = K0[2] - H[2], along = kx * ux + ky * uy + kz * uz;
    let px = kx - along * ux, py = ky - along * uy, pz = kz - along * uz;
    const pl = Math.hypot(px, py, pz) || 1;
    px /= pl; py /= pl; pz /= pl;
    const aLen = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - aLen * aLen));
    o[knee * 3] = H[0] + ux * aLen + px * h; o[knee * 3 + 1] = H[1] + uy * aLen + py * h; o[knee * 3 + 2] = H[2] + uz * aLen + pz * h;
    const sx = A[0] - A0[0], sz = A[2] - A0[2];
    for (const j of [ank, ball, toe]) { o[j * 3] += sx; o[j * 3 + 2] += sz; }
  }

  private canonAt(ci: number, f: number, rate: number, pose: Float32Array, vel: Float32Array): number {
    const c = this.moves.clips[ci], P = this.prep[ci], S = this.nJ * 3;
    const i = Math.max(1, Math.min(c.frames - 2, Math.round(f)));
    for (let k = 0; k < S; k++) {
      pose[k] = P.canon[i * S + k];
      vel[k] = (P.canon[(i + 1) * S + k] - P.canon[(i - 1) * S + k]) * 0.5 * c.fps * rate;
    }
    return P.contact[i];
  }

  private isBlocked(a: number, b: number): boolean {
    const t = this.moves.graph.tempos;
    if (!t.length) return false;
    const bpm = 60 / this.beatSec, near = t.reduce((x, y) => (Math.abs(y - bpm) < Math.abs(x - bpm) ? y : x), t[0]);
    return (this.blocked.get(`${a}>${b}`) ?? []).includes(near);
  }

  /** Best (exit half beat, clip, entry half beat) over exits h0..h1 of the current clip into `clips`. */
  private makePlan(clips: number[], h0: number, h1: number, loop: boolean): Plan | null {
    const from = this.clip, mirror = this.mirrorOf(from);
    // Never this move again straight away, nor its mirror; never a blocked join.
    const ok = (x: number): boolean => x !== from && x !== mirror && !this.isBlocked(from, x);
    let pool = [...new Set(clips)].filter(ok);
    // Every move asked for is blocked from here: any unblocked move of the dance kinds (never a blocked join).
    if (!pool.length) pool = this.moves.meta.map((m, i) => (m.kind !== 'pose' && m.kind !== 'standout' ? i : -1)).filter((i) => i >= 0 && ok(i));
    let best = this.bestJoin(pool, h0, h1, loop);
    // No clean direct join: pass through a connector (never from one connector into another).
    if (this.bridge && this.kind(from) !== 'connector' && (!best || best.cost - this.bias[best.ci] > CONNECT_COST) && this.connectors.length) {
      const via = this.bestJoin(this.connectors.filter((x) => x !== from && x !== mirror && !this.isBlocked(from, x)), h0, h1, loop);
      if (via && (!best || via.cost - this.bias[via.ci] < best.cost - this.bias[best.ci])) best = via;
    }
    if (!best) return h1 >= h0 ? { exit: h1 - (h1 % 2), ci: from, entry: 0, cost: Infinity } : null;
    return best;
  }

  private bestJoin(pool: number[], h0: number, h1: number, loop: boolean): Plan | null {
    const from = this.clip, cur = this.moves.clips[from], S = this.nJ * 3;
    const exitPose = new Float32Array(S), exitVel = new Float32Array(S), pose = new Float32Array(S), vel = new Float32Array(S);
    const rateFrom = this.rateOf(from, this.beatSec, this.mul);
    const cands: Plan[] = [];
    const fromFloor = this.floorHalf[from];
    for (let e = h0; e <= h1; e++) {
      if (fromFloor[e]) continue;
      const exitC = this.canonAt(from, (cur.first + (e / 2) * cur.period) * cur.fps, rateFrom, exitPose, exitVel);
      for (const ci of pool) {
        const c = this.moves.clips[ci], P = this.prep[ci], rate = this.rateOf(ci, this.beatSec);
        // Same half of the beat on both sides (an exit on a beat enters on a beat): the step stays on the music.
        const toFloor = this.floorHalf[ci];
        for (let k = e % 2; k <= P.lastHalf - 2 * RUNWAY_BEATS; k += 2) {
          if (toFloor[k]) continue;
          if (ci === from && (loop ? k >= e - 2 : Math.abs(k - e) < 8)) continue;
          const ct = this.canonAt(ci, (c.first + (k / 2) * c.period) * c.fps, rate, pose, vel);
          let cost = WAIT_COST * (e - h0) * 0.5 + (ct !== exitC ? CONTACT_W : 0);
          for (const [j, w] of MATCH) {
            for (let a = 0; a < 3; a++) {
              const dp = pose[j * 3 + a] - exitPose[j * 3 + a], dv = vel[j * 3 + a] - exitVel[j * 3 + a];
              cost += w * (dp * dp + VEL_W * dv * dv);
            }
          }
          const mb = this.musicBeat + (e / 2 - this.clipBeatAt) * this.mul;
          const onBar = Math.abs(mb / 4 - Math.round(mb / 4)) < 0.15;
          cands.push({ exit: e, ci, entry: k, cost: cost * (onBar ? 1 : 1 + OFF_BAR) + this.bias[ci] });
        }
      }
    }
    if (!cands.length) return null;
    const best = Math.min(...cands.map((x) => x.cost));
    const good = cands.filter((x) => x.cost <= best * (1 + MATCH_SLACK) + 1e-6);
    // Least recently danced, a move and its mirror counting as one (else a move danced twice mirrored looks new).
    const ageOf = (ci: number): number => {
      const m = this.mirrorOf(ci), i = Math.max(this.recent.lastIndexOf(ci), m >= 0 ? this.recent.lastIndexOf(m) : -1);
      return i < 0 ? Infinity : this.recent.length - 1 - i;
    };
    const oldest = Math.max(...good.map((x) => ageOf(x.ci)));
    const lru = good.filter((x) => ageOf(x.ci) === oldest);
    return lru[Math.floor(this.rand() * lru.length)];
  }

  private shownHeading(): number {
    const c = this.moves.clips[this.clip];
    const s = this.headingAt(this.clip, this.u * c.fps) + this.phi;
    return s + wrapPi(hipsHeading(this.out) - s);
  }

  private apply(ci: number, f: number, cost: number, exitHalf: number, entryHalf: number): void {
    const from = this.clip, S = this.nJ * 3, fromKind = this.kind(from);
    const head = this.shownHeading();
    const rx = this.out[0], rz = this.out[2];
    this.clip = ci;
    const c = this.moves.clips[ci];
    // Tempo mapping: natural, or half / double time when allowed and still near natural speed.
    const nat = beatsPerClipBeat(c.period, this.beatSec);
    this.mul = nat;
    if (this.altTime && this.kind(ci) !== 'pose' && this.kind(ci) !== 'connector') {
      const alts = [nat * 2, nat / 2].filter((m) => { const r = c.period / (this.beatSec * m); return m >= 0.5 && m <= 4 && r >= ALT_RATE[0] && r <= ALT_RATE[1]; });
      if (alts.length) this.mul = alts[Math.floor(this.rand() * alts.length)];
      this.altTime = false;
    }
    this.u = Math.max(0, f / c.fps);
    this.phi = head - this.headingAt(ci, f);
    let [qx, qz] = this.rootAt(ci, f);
    let ax = rx, az = rz;
    const anc = this.anchor ? this.plantedFoot(ci, f) : -1;
    if (anc >= 0) {
      const i = Math.max(0, Math.min(c.frames - 1, Math.round(f))), o = i * S + anc * 3;
      qx = c.data[o] / 1000; qz = c.data[o + 2] / 1000;
      ax = this.out[anc * 3]; az = this.out[anc * 3 + 2];
    }
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    this.tx = ax - (qx * cp + qz * sp);
    this.tz = az - (-qx * sp + qz * cp);
    const next = new Float32Array(S), ahead = new Float32Array(S), behind = new Float32Array(S);
    this.streamPose(next);
    const du = 1 / 120, rate = this.rateOf(ci, this.beatSec, this.mul), u0 = this.u;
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
    if (this.kind(ci) === 'pose' || fromKind === 'pose') this.blendTau = Math.max(this.blendTau, POSE_TAU);
    if (fromKind === 'standout') this.leashFast = 8;
    this.offHeading = head;
    this.blendT = 0;
    if (ci !== from) { this.recent.push(ci); if (this.recent.length > 64) this.recent.shift(); }
    this.onTransition?.({ from, to: ci, at: this.u, entry: f, cost, exitHalf, entryHalf, mul: this.mul });
  }
}
