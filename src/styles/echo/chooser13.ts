/**
 * Echo's move chooser, 1.3 (D110): which moves the dance may go into next, and how well each suits the music now.
 *
 * No hard filters: every move is tagged on several dimensions (energy, bounce, smoothness, arm vs foot work, vibe),
 * each tag ranked within the loaded set (0..1); the music, heard over the last few seconds, gives a target on the
 * same dimensions (classified per section: tempo, syncopation, onset density, brightness, low-end weight, vocal
 * presence, smoothness); a move's cost is its distance from the target plus a vibe weight plus novelty. The pool is
 * the best share of the set, never fewer than MIN_POOL moves; the planner (motion13.ts) then picks the cleanest join
 * in it, the cost added to the join's.
 * Novelty memory: per song and per session; a move danced recently costs more, for longer the bigger the pool.
 * Rations: standouts (showpieces) at most once per big drop, with a long cooldown; poses only on an accent (a
 * breakdown or a stop), not too often.
 */
import type { Dance13, Kind13, Meta13, Vibe13 } from './motion13';

// ── Tuning ──────────────────────────────────────────────────────
export const MIN_POOL = 12;
/** Share of the eligible moves in the pool (above MIN_POOL). */
const POOL_SHARE = 0.35;
/** Weights of the tag distances, the vibe and novelty. */
const W = { energy: 1.0, bounce: 0.6, smooth: 0.5, arms: 0.35, vibe: 0.8, song: 0.25, recent: 1.2 };
/** Scale from chooser cost to the planner's (pose-distance) cost. */
const PLAN_K = 0.35;
/** Plays of one move (mirror included) in a song before it sits out, while enough others are left. */
const SONG_MAX = 2;
const RATION_S = 180;
/** Standouts: at most one per drop, then not for this long (s). Poses: at most once per POSE_GAP (s). */
const STANDOUT_COOLDOWN = 150;
const POSE_GAP = 45;
/** Moves with floor work (D116): only when the music has some energy, and then not again for this long (s). */
const FLOOR_GAP = 75, FLOOR_ENERGY = 0.45;
/** Music features are followed over this time constant (s). */
const MUSIC_TAU = 5;
/** Chance a change dances its move in half or double time (where natural speed allows). */
const ALT_TIME_P = 0.2;

export interface MusicNow {
  bpm: number; intensity: number; four: number; backbeat: number; sync: number; ambient: number;
  density: number; bright: number; low: number; vocal: number; smooth: number;
}
export interface MusicInput {
  bpm: number; intensity: number;
  rhythm: { four_on_floor: number; backbeat_groove: number; broken_beat: number; syncopated_dance: number; ambient_free: number };
  motion_density: number; mood: { brightness: number; smoothness: number };
  presence: { sub_bass: number; bass: number }; vocal: number;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** Section-level music: an exponential follower of the frame features. */
export class MusicTracker {
  now: MusicNow = { bpm: 120, intensity: 0.5, four: 0.5, backbeat: 0.3, sync: 0.2, ambient: 0.1, density: 0.4, bright: 0.5, low: 0.5, vocal: 0.3, smooth: 0.5 };
  private warm = 0;
  update(f: MusicInput, dt: number): void {
    const x: MusicNow = {
      bpm: f.bpm, intensity: f.intensity, four: f.rhythm.four_on_floor, backbeat: f.rhythm.backbeat_groove,
      sync: clamp01(f.rhythm.syncopated_dance + 0.5 * f.rhythm.broken_beat), ambient: f.rhythm.ambient_free,
      density: clamp01(f.motion_density), bright: clamp01(f.mood.brightness), low: clamp01((f.presence.sub_bass + f.presence.bass) / 2),
      vocal: clamp01(f.vocal), smooth: clamp01(f.mood.smoothness),
    };
    this.warm += dt;
    const k = this.warm < 1 ? 1 : 1 - Math.exp(-dt / MUSIC_TAU);
    for (const key of Object.keys(x) as (keyof MusicNow)[]) this.now[key] += (x[key] - this.now[key]) * k;
  }
}

/** What the music asks for: target tags (0..1) and vibe weights. */
export function targetOf(m: MusicNow, section: string): { energy: number; bounce: number; smooth: number; arms: number; vibe: Record<Vibe13, number> } {
  const calm = section === 'breakdown' || section === 'intro' || section === 'silence' || m.intensity < 0.3;
  const energy = section === 'drop' ? 1 : calm ? 0.1 + 0.3 * m.intensity : 0.25 + 0.65 * m.intensity;
  const bounce = clamp01(0.6 * m.four + 0.4 * m.backbeat + 0.4 * m.low - 0.7 * m.ambient - (calm ? 0.3 : 0));
  const smooth = clamp01(0.4 * m.smooth + 0.5 * m.ambient + 0.25 * m.vocal - 0.35 * m.density + (calm ? 0.25 : 0));
  const arms = clamp01(0.45 + 0.35 * m.vocal - 0.3 * m.density + 0.2 * m.ambient);
  const slow = m.bpm < 100, mid = m.bpm >= 100 && m.bpm < 128;
  const vibe: Record<Vibe13, number> = {
    contemporary: clamp01(0.55 + 0.4 * m.ambient + (calm ? 0.3 : 0) + (slow ? 0.2 : 0)),
    ballet: clamp01(0.25 + 0.5 * m.smooth * (calm || slow ? 1 : 0.4) + 0.3 * m.bright * (calm ? 1 : 0)),
    grooves: clamp01(0.2 + 0.6 * m.four + 0.5 * m.backbeat + (mid ? 0.2 : 0) - 0.5 * m.ambient - (calm ? 0.3 : 0)),
    latin: clamp01(0.15 + 0.8 * m.sync + (m.bpm >= 95 && m.bpm < 135 ? 0.15 : 0) - 0.4 * m.ambient - (calm ? 0.2 : 0)),
    swing: clamp01(0.1 + 0.6 * m.backbeat * (m.bpm >= 125 ? 1 : 0.4) + 0.3 * m.sync * (m.bpm >= 125 ? 1 : 0) - (calm ? 0.3 : 0)),
  };
  if (section === 'drop') for (const k of Object.keys(vibe) as Vibe13[]) vibe[k] = Math.max(vibe[k], 0.7);
  return { energy, bounce, smooth, arms, vibe };
}

/** Ranks (0..1) of a value across the set. */
function ranks(xs: number[]): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length);
  order.forEach(([, i], k) => { out[i] = xs.length > 1 ? k / (xs.length - 1) : 0.5; });
  return out;
}

export class Chooser13 {
  private readonly meta: Meta13[];
  /** Ranked tags per clip. */
  private readonly tag: { energy: number; bounce: number; smooth: number; arms: number }[];
  /** Review runs only (?echoFloor): the pool is the floor moves, any time, to show them. */
  reviewFloor = false;
  private readonly songCount = new Map<string, number>();
  /** Every move danced lately (base name, time), across songs: the ration window. */
  private readonly plays: { k: string; t: number }[] = [];
  private readonly sessionCount = new Map<string, number>();
  private time = 0;
  private lastStandout = -Infinity;
  private lastPose = -Infinity;
  private lastFloor = -Infinity;
  readonly music = new MusicTracker();
  /** Last pool and costs (debugging, the review page). */
  lastPool: number[] = [];

  constructor(private readonly dance: Dance13, private readonly rand: () => number) {
    this.meta = dance.moves.meta;
    const t = this.meta.map((m) => m.tags);
    const e = ranks(t.map((x) => x.energy)), b = ranks(t.map((x) => x.bounce)), s = ranks(t.map((x) => x.smooth - 0.02 * x.sharp));
    const a = ranks(t.map((x) => x.arms / (x.arms + x.feet + 1e-6)));
    this.tag = this.meta.map((_, i) => ({ energy: e[i], bounce: b[i], smooth: s[i], arms: a[i] }));
  }

  /** A move and its mirror share a name for novelty (the same move danced the other way round looks fresh, a little). */
  private base(ci: number): string { return this.meta[ci].name.replace(/~m$/, ''); }

  update(f: MusicInput, dt: number): void { this.time += dt; this.music.update(f, dt); }
  trackChange(): void { this.songCount.clear(); }

  /** Note what the dance went into (novelty memory). */
  danced(ci: number): void {
    const k = this.base(ci);
    this.songCount.set(k, (this.songCount.get(k) ?? 0) + 1);
    this.plays.push({ k, t: this.time });
    while (this.plays.length && this.plays[0].t < this.time - RATION_S) this.plays.shift();
    this.sessionCount.set(k, (this.sessionCount.get(k) ?? 0) + 1);
    if (this.meta[ci].kind === 'standout') this.lastStandout = this.time;
    if (this.meta[ci].kind === 'pose') this.lastPose = this.time;
    if (this.meta[ci].floor?.length) this.lastFloor = this.time;
  }

  /** Costs and pool for a change now; sets the dance's pool, bias and time variation. `accent`: a stop or breakdown. */
  choose(section: string, accent = false): number[] {
    const d = this.dance, N = this.meta.length, tgt = targetOf(this.music.now, section);
    const drop = section === 'drop';
    const standoutOk = drop && this.time - this.lastStandout > STANDOUT_COOLDOWN;
    const poseOk = accent && this.time - this.lastPose > POSE_GAP;
    const kindOk = (k: Kind13): boolean => k !== 'connector' && (k !== 'standout' || standoutOk) && (k !== 'pose' || poseOk);
    const floorOk = tgt.energy >= FLOOR_ENERGY && section !== 'breakdown' && this.time - this.lastFloor > FLOOR_GAP;
    let eligible: number[] = [];
    for (let i = 0; i < N; i++) if (kindOk(this.meta[i].kind) && (floorOk || !this.meta[i].floor?.length)) eligible.push(i);
    if (this.reviewFloor) eligible = this.meta.map((m, i) => (m.floor?.length ? i : -1)).filter((i) => i >= 0);
    const poolN = Math.max(MIN_POOL, Math.ceil(POOL_SHARE * eligible.length));
    // Twice in a song, or in the last three minutes across songs, is plenty: a move danced twice (either way round)
    // sits out while enough others are left.
    const lately = new Map<string, number>();
    for (const p of this.plays) if (p.t >= this.time - RATION_S) lately.set(p.k, (lately.get(p.k) ?? 0) + 1);
    const fresh = eligible.filter((i) => Math.max(this.songCount.get(this.base(i)) ?? 0, lately.get(this.base(i)) ?? 0) < SONG_MAX);
    if (fresh.length >= poolN) eligible = fresh;
    // Recency: the moves danced lately (by base name), scaled by the pool size.
    const gap = Math.max(3, Math.round(poolN / 3));
    const recentBases = d.recent.slice(-gap).map((c) => this.base(c));
    const cost = new Float32Array(N).fill(Infinity);
    for (const i of eligible) {
      const t = this.tag[i], m = this.meta[i];
      let c = W.energy * Math.abs(t.energy - tgt.energy) + W.bounce * Math.abs(t.bounce - tgt.bounce) + W.smooth * Math.abs(t.smooth - tgt.smooth) + W.arms * Math.abs(t.arms - tgt.arms);
      c += W.vibe * (1 - (tgt.vibe[m.vibe] ?? 0.3));
      c += W.song * (this.songCount.get(this.base(i)) ?? 0) + 0.05 * (this.sessionCount.get(this.base(i)) ?? 0);
      const r = recentBases.lastIndexOf(this.base(i));
      if (r >= 0) c += W.recent * (1 - (recentBases.length - 1 - r) / gap);
      // A drop wants its showpiece when one is allowed; a poseable accent its pose.
      if (m.kind === 'standout' && standoutOk) c -= 1.5;
      if (m.kind === 'pose' && poseOk) c -= 1.2;
      cost[i] = c;
    }
    const pool = [...eligible].sort((a, b) => cost[a] - cost[b]).slice(0, Math.min(eligible.length, poolN));
    for (let i = 0; i < N; i++) d.bias[i] = Number.isFinite(cost[i]) ? PLAN_K * cost[i] : 0;
    d.set = pool;
    d.altTime = !drop && this.rand() < ALT_TIME_P;
    this.lastPool = pool;
    return pool;
  }
}
