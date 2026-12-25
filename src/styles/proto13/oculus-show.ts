/**
 * Oculus (1.3, D125, D126): the light show. Which of the drum's lights burn, when, and how; no drawing in here.
 *
 *   pockets  the sixteen niches in the wall. Each has lights nobody sees: at its foot, at its head, up its left and its right side
 *            (from any height to any other, so light can climb in it), and a thin line round its back wall
 *   bays     the slit's eight, from its foot up
 *   beam     how much of the great beam is let through, from one rim of its opening to the other. It never goes on here and off there:
 *            one or two windows of light with soft edges, moved as if they had weight. A hit sends them on their way
 *
 * Two things are drawn by lot, bar by bar: a pattern (which pockets, when: one clear idea round the whole ring) and a play (what the
 * light does inside a pocket when its turn comes: all of it at once, shot up from the floor, thrown up and falling back, across it
 * from side to side, drawn round it as a line). The last few patterns are never drawn again at once. How wild it gets is the song's
 * doing: a few slow lights where it is quiet, patterns on the beat in a groove, a roll that doubles and doubles again while the
 * pockets fill up through a build, everything after a drop.
 *
 * Single pockets flicker as fast as they like. The picture as a whole doesn't: whatever goes dark in a pattern, about as much
 * comes on somewhere else. Only `strobe`, a setting that is off unless someone turns it on, lets the whole room go at once.
 */
import { createRng } from '../../engine/math';
export const POCKETS = 16, BAYS = 8, /** Places across the great beam. */ BEAM = 64;
/** Numbers a pocket: foot, head, left, right; from where up its sides to where (0 to 1), its line, how much of the palette's colour. */
export const EACH = 8;
/** The whole room never strobes faster than this (Hz), even when asked to. */
const STROBE_MAX = 10;
/** How much of a glow every pocket gives on a kick, whatever the pattern has it doing: a kick must never land in a gap. */
const KICK = 0.26;
/** How long a light rests before it may come on again where flashing is kept down (s): at most 2.6 times a second, and clearly less than a beat up to 150 a minute, so no light has to sit out every other beat. */
const REST = 0.38;
/** How hard a pattern plays on the beat, and between beats (in a groove, and when it is wild): the way a drummer would. */
const ON = 1.2, OFF = 0.75, OFF_WILD = 0.55;

export interface ShowMusic {
  dt: number;
  /** Where in the beat (0 to 1), and how sure that is. */ phase: number; sure: number;
  /** Hits this frame, 0 = none. */ kick: number; snare: number; hat: number; note: number;
  bass: number; level: number; calm: number;
  build: boolean; /** How far wound up (0 to 1). */ wound: number; /** The held breath before a drop. */ still: boolean; drop: boolean;
  /** The pocket the camera faces (a place on the ring, 0 to 16). */ front: number;
  /** The setting. */ strobe: boolean;
  /** The song's four voices, low to high (0 to 1 each). */ voices?: ArrayLike<number>;
  /** Drums are playing (0 to 1; not given: they are). Without them nothing flashes: one slow glow goes with the voice. */ kit?: number; /** Snares or hats roll (0 to 1): a build may roll the lights. Without that, or drums, it only gathers light. */ roll?: number;
  /** How much voice or melody there is, and how high it lies (0 to 1). */ sing?: number; high?: number;
}
type Play = 'block' | 'rise' | 'fall' | 'toss' | 'grow' | 'level' | 'jump' | 'side' | 'cross' | 'trace';
/** How the windows in the great beam go: to a new place on the beat; to and fro; apart and together; wide on the beat and narrow after it. */
type Sway = 'glide' | 'swing' | 'part' | 'iris';
interface S1 { x: number; v: number }
/** A spring that never overshoots, worked out exactly (the same at any frame rate). */
const spring = (s: S1, to: number, w: number, dt: number): void => { const d = s.x - to, b = s.v + w * d, e = Math.exp(-w * dt); s.x = to + (d + b * dt) * e; s.v = (s.v - w * b * dt) * e; };
interface Hit { k: number; tail: number; hold: number; hue: number; play: Play; span: number; way: number }
interface Pocket extends Hit { x: number; rate: number; at: number; go: number; next: Hit | null; /** Since it was lit (s). */ t: number; /** How high it stands (play `level`). */ lev: number; /** Gentle: whether it is on, how dark or bright it has been since it changed, and since when it is on (s). */ on: boolean; ext: number; since: number }
interface Bay { x: number; tail: number; hold: number; go: number; next: [number, number, number] | null; t: number }
interface Pattern { name: string; /** Steps a beat. */ div: number; /** What suits it, besides whole pockets. */ plays: Play[]; /** Which way round it goes. */ way?: number; step(s: number): void; /** Every frame, for what never stands still. */ flow?(): void }
type Maker = (hot: boolean) => Pattern;
/**
 * How a room's sixteen places lie (D129): `ring`, round the drum; `pairs`, two rows of eight that face each other, 7 and 8 the farthest
 * (0 and 15, 1 and 14 … are pairs); `stack`, one over the other, 0 the lowest; `blocks`, four blocks with four bands of light each, 0 a block's lowest.
 */
export type Lie = 'ring' | 'pairs' | 'stack' | 'blocks';
export const LIES: Record<string, Lie> = { oculus: 'ring', cross: 'pairs', baths: 'blocks', atrium: 'pairs', portals: 'pairs', stair: 'stack' };

const mod = (i: number, n: number): number => ((i % n) + n) % n, sat = (x: number): number => Math.min(1, Math.max(0, x)), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const ease = (x: number): number => { x = sat(x); return x * x * (3 - 2 * x); }, step = (a: number, b: number, x: number): number => ease((x - a) / (b - a));
const fresh = (): Pocket => ({ x: 0, k: 0, tail: 0.1, hold: 0, rate: 0, at: 0, hue: 0, go: -1, next: null, play: 'block', span: 0.2, way: 1, t: 9, lev: 1, on: false, ext: 0, since: 9 });

export class Show {
  /** Where the glow is that goes with a voice, how strong, how high it stands. */
  private song = { fill: { x: 0, v: 0 }, at: 0, to: 0, k: { x: 0, v: 0 }, y: { x: 0.4, v: 0 }, on: 0, since: 9 };
  /** How bright each pocket is in all, and what its lights do (EACH numbers a pocket). */
  readonly pockets = new Float32Array(POCKETS); readonly lights = new Float32Array(POCKETS * EACH); readonly bays = new Float32Array(BAYS); readonly beam = new Float32Array(BEAM).fill(1);
  /** How far the slit has the palette's colour; the whole room's strobe (1 but while it runs). */
  slitHue = 1; room = 1; strobing = false;
  /** The pattern playing (for tests and the curious). */
  name = '';
  heat = 0;
  /** The play of the pattern running. */
  play: Play = 'block';
  /** For eyes that can't take flashing: every light rests before it comes again, and nothing flickers. */
  gentle = false;

  private L = Array.from({ length: POCKETS }, fresh); private B: Bay[] = Array.from({ length: BAYS }, () => ({ x: 0, tail: 0.1, hold: 0, go: -1, next: null, t: 9 }));
  private pos = 0; private bps = 2; private last = -1; private heldFor = 0; private time = 0; private pat: Pattern | null = null; private stepAt = 0; private until = 0; private recent: string[] = [];
  private roll = 0; private rollN = 0; private wasBuild = false; private sinceDrop = 99; private front = 0; private snared = 0; private strokeWay = 0; private sway: Sway | null = null; private swayStep = -1; private swing = 0; private aim = { a: 0, b: 0, w: 1 }; private win = { a: { x: 0, v: 0 }, b: { x: 0, v: 0 }, w: { x: 1, v: 0 }, on: { x: 0, v: 0 } }; private slitJoins = false; private bassAt = 0; private accent = 0; private glint = 0; private glintN = 0; private way = 1; private span = 0.2; private lineK = 0;

  private stress = 1; private rand: () => number = () => 0.5; private drops = 0;
  /** Where it is, in beats since the last drop (or since it began). */
  get beats(): number { return this.pos; }

  constructor(private readonly seed: number, readonly lie: Lie = 'ring') { const o = lie === 'ring' ? null : this.own[lie]; if (o) { this.groove = [...this.groove, ...o[0], ...o[0]]; this.peak = [...this.peak, ...o[1], ...o[1]]; } }
  /**
   * New lots for what happens now, from where the song is and nothing else: what was drawn before (a hat more or less, another
   * frame rate) can't change them, so a song looks the same every time it is played or exported.
   */
  private deal(what: number, n: number): void { let h = this.seed | 0; for (const k of [what, this.drops, n]) { h = Math.imul(h ^ (k + 0x9e3779b9), 0x85ebca6b); h ^= h >>> 13; } this.rand = createRng(h); }
  private int(n: number): number { return Math.min(n - 1, Math.floor(this.rand() * n)); }
  private of<T>(l: readonly T[]): T { return l[this.int(l.length)]; }

  /** The calm show's lights fill up and fade as a whole: a shape that runs through one would light every spot in it twice. */
  private can(p: Play): Play { return !this.gentle || p === 'block' || p === 'level' || p === 'grow' ? p : p === 'side' || p === 'cross' ? 'side' : p === 'jump' ? 'block' : 'grow'; }
  /** Light one pocket: how strongly, how long it stays, how it goes, and how fast it flickers while it does (Hz). */
  private fire(i: number, k: number, tail: number, hold = 0, rate = 0, hue = 0, play: Play = this.play, way = this.way, span = this.span): void {
    const l = this.L[mod(Math.round(i), POCKETS)]; k *= this.stress; if (k < l.x * 0.8 || (this.gentle && l.t < REST)) return;
    this.light(l, { k, tail, hold, hue, play: this.can(play), way, span }); l.rate = this.gentle ? 0 : rate; l.at = mod(Math.round(i), 2) * 0.5; // (Neighbours flicker by turns: as many are lit as are dark.)
  }
  private light(l: Pocket, h: Hit): void {
    // (What moves stays lit until it is there.)
    const long = h.play === 'toss' ? 0.1 + h.span * 1.2 : h.play === 'block' || h.play === 'side' || h.play === 'level' || h.play === 'jump' ? 0 : h.span * 0.9;
    l.x = l.k = h.k; l.tail = h.tail; l.hold = Math.max(h.hold, long); l.hue = Math.max(l.hue, h.hue); l.play = h.play; l.way = h.way; l.span = h.span; l.t = 0; l.rate = 0;
  }
  /** The same, in a moment. */
  private later(i: number, after: number, h: Partial<Hit> & { k: number }): void {
    const l = this.L[mod(Math.round(i), POCKETS)], play = this.can(h.play ?? this.play); l.go = after; l.next = { tail: 0.12, hold: 0, hue: 0, way: this.way, span: this.span, ...h, k: h.k * this.stress, play };
  }
  private bay(i: number, k: number, tail: number, after = 0, hold = 0): void {
    if (i < 0 || i >= BAYS) return; const l = this.B[i]; if (this.gentle && l.t < REST) return; if (after <= 0) { if (k > l.x) { l.x = k; l.tail = tail; l.hold = hold; l.t = 0; } } else { l.go = after; l.next = [k, tail, hold]; }
  }
  private beat(n: number): number { return n / this.bps; }

  // ── Patterns: one idea each, the whole ring in it ──
  private groove: Maker[] = [
    // Heads of light running round, their tails behind them.
    (hot) => { const h = this.of([2, 4]), by = this.of([1, -1]), b = this.int(16), div = hot ? 4 : 2; return { name: `chase ${h}`, div, plays: ['cross', 'cross', 'rise', 'trace'], way: by, step: (s) => { for (let j = 0; j < h; j++) this.fire(b + s * by + (j * 16) / h, 1.3, 0.55 / div + 0.04); } }; },
    // Every other one, every other two, four, one half against the other: over and back.
    (hot) => { const m = this.of([1, 2, 4, 8]), o = this.near(1), div = hot && m < 8 ? 2 : 1; return { name: `flip ${m}`, div, plays: ['toss', 'toss', 'rise', 'fall', 'side', 'trace'], step: (s) => { for (let i = 0; i < 16; i++) if (mod(Math.floor(i / m) + s, 2) === 0) this.fire(o + i, 1.05, 0.07, this.beat(0.7 / div)); } }; },
    // Out from where you look, both ways, or in from behind.
    (hot) => { const out = this.rand() < 0.6, div = hot ? 4 : 2; return { name: out ? 'opening' : 'closing', div, plays: ['cross', 'rise', 'fall', 'trace'], step: (s) => { const d = mod(s, 8), e = out ? d : 8 - d; for (const w of [-1, 1]) { this.fire(this.front + w * e, 1.35, 0.24, 0, 0, 0, this.play, out ? w : -w); this.fire(this.front + w * (e + 1), 0.6, 0.12, 0, 0, 0, this.play, out ? w : -w); } } }; },
    // A quarter of the ring stutters through a beat, and the quarter opposite; then the next.
    () => { const o = this.near(1), w = this.of([-1, 1]); return { name: 'stutter', div: 1, plays: ['side', 'jump', 'trace'], step: (s) => { const r = this.of([11, 13, 16]); for (const c of [0, 8]) for (let j = 0; j < 4; j++) this.fire(o + c + w * s * 4 + j, 1.2, 0.05, this.beat(0.72), r); } }; },
    // One side asks, the other answers.
    (hot) => { const o = this.near(1); return { name: 'answer', div: 1, plays: ['toss', 'side', 'fall', 'trace'], step: (s) => { for (const c of [0, 8]) for (let j = 0; j < 4; j++) this.fire(o + c + (s & 1 ? 4 : 0) + j, 1.2, 0.12, this.beat(0.4), s & 1 && hot ? 14 : 0, 0, this.play, s & 1 ? 1 : -1); } }; },
    // Two or four slow swells turning round the room: in a pocket, how high the light stands.
    (hot) => { const n = this.of([2, 2, 4]), w = this.of([-1, 1]) * (hot ? 1 : 0.5), b = this.rand() * 6.3; return { name: 'swell', div: 1, plays: [], step: () => {}, flow: () => this.tide(n, w, b, 0) }; },
    // It fills from one place, light by light, and empties the same way.
    () => { const o = this.near(1), w = this.of([-1, 1]); return { name: 'fill', div: 2, plays: ['grow', 'cross', 'trace'], way: w, step: (s) => { const d = mod(s, 16); if (d < 8) for (const c of [0, 8]) this.fire(o + c + w * d, 1.15, 0.08, this.beat((15 - 2 * d) / 2 + 0.4 * d)); } }; },
    // Every beat starts a wave where you look, and it runs round both ways.
    () => ({ name: 'ripple', div: 1, plays: ['toss', 'toss', 'rise', 'cross', 'trace'], step: () => { for (let i = -7; i <= 8; i++) this.later(this.front + i, 0.001 + Math.abs(i) * 0.05, { k: 1.25 * (1 - 0.05 * Math.abs(i)), tail: 0.16 }); } }),
    // Up in one, down in the next.
    (hot) => this.ladder(hot ? 2 : 1, 0),
  ];
  private peak: Maker[] = [
    () => { const m = this.of([1, 2, 4]); return { name: `slam ${m}`, div: 4, plays: ['side', 'fall', 'trace'], step: (s) => { for (let i = 0; i < 16; i++) if (mod(Math.floor(i / m) + s, 2) === 0) this.fire(i, 1.7, 0.02, this.beat(0.235), 0, mod(s, 16) < 8 ? 0 : 1); } }; },
    () => { const by = this.of([1, -1]), h = this.of([2, 2, 4]), b = this.int(16); return { name: 'whirl', div: 8, plays: ['cross', 'rise', 'trace'], way: by, step: (s) => { for (let j = 0; j < h; j++) this.fire(b + s * by + (j * 16) / h, 2, 0.12, 0, 0, j & 1); } }; },
    () => { const o = this.near(1); return { name: 'halves', div: 1, plays: ['side', 'jump', 'trace'], step: (s) => { const r = this.of([13, 15, 17]); for (let j = 0; j < 8; j++) this.fire(o + (s & 1 ? 8 : 0) + j, 1.7, 0.04, this.beat(0.9), r, 0); } }; },
    () => { const out = this.rand() < 0.7; return { name: 'burst', div: 8, plays: ['cross', 'rise', 'trace'], step: (s) => { const d = mod(s, 8), e = out ? d : 8 - d; for (const w of [-1, 1]) this.fire(this.front + w * e, 2, 0.13, 0, 0, s & 8 ? 1 : 0, this.play, out ? w : -w); } }; },
    // All dark but four in a row, and those strobe; then four others.
    () => ({ name: 'hunt', div: 1, plays: ['jump', 'side', 'trace'], step: (s) => { const o = this.front + [-4, 1, -2, 3][mod(s, 4)] - 0.5, r = this.of([12, 14, 16]); for (const c of [0, 8]) for (let j = 0; j < 4; j++) this.fire(o + c + j, 1.9, 0.05, this.beat(0.85), r, s & 2 ? 1 : 0); } }),
    () => this.ladder(2, 1),
    () => { const n = this.of([2, 4]), w = this.of([-1, 1]) * 2, b = this.rand() * 6.3; return { name: 'surge', div: 1, plays: [], step: () => {}, flow: () => this.tide(n, w, b, 1) }; },
    // Two waves at once, every other pocket each, half a beat apart.
    () => ({ name: 'echo', div: 2, plays: ['toss', 'side', 'trace'], step: (s) => { for (let i = -7; i <= 8; i++) if (mod(i + s, 2) === 0) this.later(this.front + i, 0.001 + Math.abs(i) * 0.03, { k: 1.9, tail: 0.1, hue: s & 4 ? 1 : 0 }); } }),
  ];
  // ── What only a room laid out like this can do ──
  private heard: ArrayLike<number> = [0, 0, 0, 0];
  private pair(d: number, k: number, tail: number, hold = 0, hue = 0): void { if (d < 0 || d > 7) return; this.fire(7 - d, k, tail, hold, 0, hue); this.fire(8 + d, k, tail, hold, 0, hue, this.play, -this.way); }
  /** Lit as high as `y` says, for as long as it says so. */
  private stand(i: number, k: number, y: number, hue = 0): void { const l = this.L[i]; if (k < l.x && l.play !== 'level' && l.play !== 'block') return; l.x = k; l.tail = 0.08; l.hold = 0; l.play = 'level'; l.lev = sat(y); l.rate = 0; l.t = 9; l.hue = Math.max(l.hue, hue); }
  private own: Record<Exclude<Lie, 'ring'>, [Maker[], Maker[]]> = {
    pairs: [[
      // From the far end towards you, both sides in step: a procession.
      (hot) => { const n = hot ? 2 : 1, div = hot ? 4 : 2, out = this.rand() < 0.75; return { name: 'procession', div, plays: ['cross', 'rise', 'fall', 'trace'], step: (s) => { for (let j = 0; j < n; j++) { const d = mod(s + j * 4, 8), e = out ? d : 7 - d; this.pair(e, 1.35, 0.26); } } }; },
      // One pair after another comes on and stays, till they all burn; then out the same way.
      () => { const out = this.rand() < 0.6; return { name: 'gates', div: 2, plays: ['grow', 'trace', 'toss'], step: (s) => { const d = mod(s, 16); if (d < 8) this.pair(out ? d : 7 - d, 1.15, 0.09, this.beat((15 - 2 * d) / 2 + 0.4 * d)); } }; },
      // Every other pair, two and two, near half against far half.
      (hot) => { const m = this.of([1, 2, 4]), div = hot && m < 4 ? 2 : 1; return { name: `facing ${m}`, div, plays: ['toss', 'toss', 'rise', 'side', 'trace'], step: (s) => { for (let d = 0; d < 8; d++) if (mod(Math.floor(d / m) + s, 2) === 0) this.pair(d, 1.05, 0.07, this.beat(0.7 / div)); } }; },
      // A row runs, the other one runs back.
      () => ({ name: 'relay', div: 4, plays: ['cross', 'rise', 'trace'], step: (s) => { const d = mod(s, 16); this.fire(d < 8 ? 7 - d : d, 1.35, 0.3); } }),
    ], [
      () => { const out = this.rand() < 0.8; return { name: 'tunnel', div: 8, plays: ['cross', 'rise', 'trace'], step: (s) => { for (const j of [0, 4]) { const d = mod(s + j, 8); this.pair(out ? d : 7 - d, 2, 0.13, 0, s & 8 ? 1 : 0); } } }; },
      // From side to side, all the way down.
      () => ({ name: 'zigzag', div: 4, plays: ['side', 'rise', 'fall', 'trace'], step: (s) => { const d = mod(s, 8); this.fire(s & 1 ? 7 - d : 8 + d, 2, 0.2, 0, 0, s & 8 ? 1 : 0); const e = mod(s + 4, 8); this.fire(s & 1 ? 8 + e : 7 - e, 1.5, 0.14); } }),
      () => { const m = this.of([1, 2]); return { name: `gavel ${m}`, div: 4, plays: ['side', 'fall', 'trace'], step: (s) => { for (let d = 0; d < 8; d++) if (mod(Math.floor(d / m) + s, 2) === 0) this.pair(d, 1.7, 0.02, this.beat(0.235), mod(s, 16) < 8 ? 0 : 1); } }; },
    ]],
    stack: [[
      // Up, one after another, their tails under them; or down like water.
      (hot) => { const h = this.of([1, 2]), up = this.rand() < 0.7; return { name: up ? 'ascent' : 'spill', div: hot ? 4 : 2, plays: ['block', 'cross', 'grow'], step: (s) => { for (let j = 0; j < h; j++) { const d = mod(s + (j * 16) / h, 16); this.fire(up ? d : 15 - d, 1.4, 0.3); } } }; },
      // As high as the bass is loud.
      () => ({ name: 'meter', div: 1, plays: [], step: () => {}, flow: () => { const h = 16 * sat(0.15 + 0.95 * this.bassAt) * (0.72 + 0.28 * Math.exp(-mod(this.pos, 1) * 2.2)); for (let i = 0; i < 16; i++) { const k = sat(h - i); if (k > 0.05) this.stand(i, 1.15 * k, 1, i > 11 ? 1 : 0); } } }),
      // From both ends to the middle and back.
      () => ({ name: 'meet', div: 2, plays: ['cross', 'grow', 'side'], step: (s) => { const d = mod(s, 16), e = d < 8 ? d : 15 - d; this.fire(e, 1.3, 0.22); this.fire(15 - e, 1.3, 0.22, 0, 0, 0, this.play, -this.way); } }),
    ], [
      () => ({ name: 'race', div: 8, plays: ['block', 'cross'], step: (s) => { for (const j of [0, 4, 8, 12]) this.fire(mod(s + j, 16), 2, 0.12, 0, 0, j === 4 ? 1 : 0); } }),
      () => { const m = this.of([1, 1, 2]); return { name: `slats ${m}`, div: 4, plays: ['side', 'block'], step: (s) => { for (let i = 0; i < 16; i++) if (mod(Math.floor(i / m) + s, 2) === 0) this.fire(i, 1.7, 0.02, this.beat(0.235), 0, mod(s, 16) < 8 ? 0 : 1); } }; },
      // Shot to the top on every beat, and falling back.
      () => ({ name: 'geyser', div: 1, plays: ['block', 'cross'], step: () => { for (let i = 0; i < 16; i++) { this.later(i, 0.001 + i * 0.012, { k: 1.9 - 0.05 * i, tail: 0.03 + 0.016 * (15 - i), hue: i > 10 ? 1 : 0 }); } } }),
    ]],
    blocks: [[
      // Four blocks, four voices: each as high as its voice is loud.
      () => { const t = this.int(4); return { name: 'equal', div: 1, plays: [], step: () => {}, flow: () => { for (let b = 0; b < 4; b++) { const v = sat((this.heard[(b + t) % 4] ?? 0) * 1.15 + 0.10), h = 4.3 * v; for (let i = 0; i < 4; i++) { const k = sat(h - i); if (k > 0.04) this.stand(b * 4 + i, 1.2 * k, 1, i === 3 ? 1 : 0); } } } }; },
      // One block at a time, from the water up.
      (hot) => { const w = this.of([1, -1, 2]); return { name: 'towers', div: hot ? 4 : 2, plays: ['cross', 'grow', 'trace', 'rise'], step: (s) => { const b = mod(Math.floor(s / 4) * w + (w === 2 ? Math.floor(s / 8) : 0), 4), i = mod(s, 4); this.fire(b * 4 + i, 1.35, 0.3); this.fire(mod(b + 2, 4) * 4 + 3 - i, 0.7, 0.2); } }; },
      // One storey at a time, right through all four.
      (hot) => ({ name: 'storeys', div: hot ? 2 : 1, plays: ['cross', 'side', 'toss', 'trace'], step: (s) => { const d = mod(s, 6), i = d < 4 ? d : 6 - d; for (let b = 0; b < 4; b++) this.fire(b * 4 + i, 1.15, 0.12, this.beat(hot ? 0.3 : 0.55), 0, 0, this.play, b & 1 ? 1 : -1); } }),
      // Round them all in a screw.
      (hot) => { const w = this.of([1, -1]); return { name: 'screw', div: hot ? 4 : 2, plays: ['cross', 'cross', 'rise', 'trace'], way: w, step: (s) => { for (let j = 0; j < 4; j++) this.fire(mod(w * s + j, 4) * 4 + mod(Math.floor(s / 4) + j, 4), 1.25, 0.26); } }; },
    ], [
      () => ({ name: 'pistons', div: 2, plays: ['toss', 'rise', 'trace'], step: (s) => { for (let b = 0; b < 4; b++) if ((b + s) & 1) for (let i = 0; i < 4; i++) this.later(b * 4 + i, 0.001 + i * 0.03, { k: 1.9, tail: 0.08, hue: i === 3 ? 1 : 0 }); } }),
      () => ({ name: 'lifts', div: 8, plays: ['cross', 'side', 'trace'], step: (s) => { for (let b = 0; b < 4; b++) this.fire(b * 4 + mod(b & 1 ? s : 3 - s, 4), 2, 0.09, 0, 0, s & 8 ? 1 : 0); } }),
      () => { const n = this.of([2, 3]); return { name: 'one', div: n, plays: ['jump', 'side', 'trace'], step: (s) => { const b = mod(s * (s & 4 ? 1 : 3), 4); for (let i = 0; i < 4; i++) this.fire(b * 4 + i, 1.9, 0.06, this.beat(0.7 / n), 0, s & 2 ? 1 : 0); } }; },
    ]],
  };
  private ladder(div: number, hue: number): Pattern { return { name: 'ladder', div, plays: [], step: (s) => { for (let i = 0; i < 16; i++) { const up = mod(i + s, 2) === 0; this.fire(i, 1.35, 0.1, 0, 0, up ? 0 : hue, up ? 'rise' : 'fall'); } } }; }
  /** A tide round the ring: n swells, w turns of one swell a bar. Where the light can climb it stands high and low; else it is bright and dim. */
  private tide(n: number, w: number, b: number, wild: number): void {
    const on = this.gentle ? 0.9 : 0.72 + 0.42 * Math.exp(-mod(this.pos, 1) * 3.2);
    for (let i = 0; i < 16; i++) {
      const c = 0.5 + 0.5 * Math.cos((i * n * Math.PI) / 8 - (this.gentle ? Math.min(1, Math.abs(w)) * Math.sign(w) : w) * this.pos * 1.5708 * 2 + b), l = this.L[i], k = (0.45 + 0.75 * c) * on * (1 + 0.4 * wild);
      if (k < l.x && l.play !== 'level' && l.play !== 'block') continue;
      l.x = k; l.tail = 0.08; l.hold = 0; l.play = 'level'; l.lev = 0.05 + 0.95 * c ** 1.6; l.rate = wild && !this.gentle && c > 0.8 ? 15 : 0; l.t = 9; if (wild && c > 0.85) l.hue = Math.max(l.hue, 0.8);
    }
  }
  /** A pocket drawn by lot, more likely than not one the camera sees. */
  private near(k: number): number { return this.rand() < k ? Math.round(this.front + (this.rand() + this.rand() - 1) * 5) : this.int(16); }

  private next(hot: boolean, wild: boolean): void {
    this.deal(1, Math.floor(this.pos / 4));
    const l = wild ? this.peak : this.groove; let p = this.of(l)(hot); for (let k = 0; k < 8 && this.recent.includes(p.name.split(' ')[0]); k++) p = this.of(l)(hot);
    // What the light does in a pocket while it plays: something that suits it, and not the same as before.
    const ok = p.plays.filter((x) => this.can(x) === x), other = ok.filter((x) => x !== this.play), c = other.length ? other : ok; this.play = c.length && this.rand() < 0.88 ? this.of(c) : 'block'; this.span = Math.min(0.32, Math.max(0.10, this.beat(1.5 / p.div))); this.way = p.way ?? 1;
    this.pat = p; this.name = p.name; this.recent.push(p.name.split(' ')[0]); if (this.recent.length > 3) this.recent.shift(); this.stepAt = Math.floor(this.pos * p.div) - 1;
    this.sway = wild && this.rand() < 0.6 ? this.of<Sway>(['glide', 'glide', 'swing', 'part', 'iris']) : null; this.slitJoins = this.rand() < (wild ? 0.5 : 0.3);
  }

  /** A stroke down the slit, one of six. */
  private stroke(k: number): void {
    let w = this.int(6); if (w === this.strokeWay) w = (w + 1) % 6; this.strokeWay = w;
    for (let i = 0; i < BAYS; i++) {
      if (w === 4) { this.bay(i, k, 0.10, (i & 1) * 0.11); continue; }
      const d = w === 0 ? i : w === 1 ? 7 - i : w === 2 ? Math.abs(i - 3.5) - 0.5 : w === 3 ? 3.5 - Math.abs(i - 3.5) : this.int(8);
      this.bay(i, k, 0.24, 0.001 + 0.017 * d * (w > 1 && w < 4 ? 2 : 1));
    }
  }

  update(m: ShowMusic): void {
    const dt = Math.min(m.dt, 0.1); this.time += dt; this.front = m.front; this.heard = m.voices ?? [m.bass, m.level, m.level, m.level]; this.sinceDrop = m.drop ? 0 : this.sinceDrop + dt;
    // The beat's clock: it runs at the last tempo it heard. The song is heard sixty times a second whatever the screen does, so on a fast
    // screen the phase stands still on some frames; the time since it last moved goes with it.
    let d = m.phase - this.last; if (d < -0.5) d += 1; const run = this.bps * dt; this.heldFor += dt;
    if (this.last < 0) this.pos = m.sure > 0.3 ? m.phase : 0; else this.pos += run;
    if (d !== 0) { const r = d / this.heldFor; if (m.sure > 0.3 && this.last >= 0 && r > 0.8 && r < 4) this.bps += (r - this.bps) * (1 - Math.exp(-this.heldFor / 1.5)); this.heldFor = 0; }
    // On the beat: whatever it is off by, it makes up within a few beats, never going back.
    if (m.sure > 0.3) { let off = m.phase + this.bps * Math.min(this.heldFor, 0.04) - mod(this.pos, 1); off -= Math.round(off); this.pos += Math.max(off * (1 - Math.exp(-dt / 0.2)), -0.7 * run); }
    this.last = m.phase;

    // How wild: the song's level, a drop's rush on top, nothing where it is quiet.
    const drums = m.kit ?? 1, want = drums * (1 - m.calm) * sat((m.level - 0.25) / 0.5) * 0.6; if (m.drop) this.heat = 1; this.heat += (want - this.heat) * (1 - Math.exp(-dt / (want > this.heat ? 1.5 : 13)));
    const soft = m.build && !m.drop && Math.max(drums, m.roll ?? 0) < 0.5, lone = drums < 0.5 && (!m.build || soft) && !m.drop && this.sinceDrop > 1.5, quiet = m.calm > 0.55 || lone || soft; if (m.calm > 0.5 || lone) this.heat *= Math.exp(-dt / 1.2);
    const wild = !quiet && this.heat > 0.6, hot = this.heat > 0.42;
    this.bassAt += (m.bass - this.bassAt) * (1 - Math.exp(-dt / 0.09)); this.accent = Math.max(this.accent * Math.exp(-dt / 0.14), m.kick * (this.gentle ? 0.25 : 1));

    // A drop is the first beat of a first bar.
    if (m.drop) { this.drops++; this.pos = m.sure > 0.3 && m.phase < 0.5 ? m.phase : 0; this.deal(2, 0); this.pat = null; this.until = -1; this.play = 'toss'; for (let i = 0; i < 16; i++) { const e = Math.abs(mod(i - Math.round(this.front) + 8, 16) - 8); this.later(i, 0.001 + e * 0.042, { k: 2.2, tail: 0.32, hold: 0.05, hue: 1, span: 0.8, play: 'toss' }); } this.stroke(1.5); }
    const bar = Math.floor(this.pos / (wild ? 4 : 8));
    if (m.build && !m.drop && !soft) {
      // A roll: twice as fast, and twice again; more and more lights in it, each shorter; then the held breath.
      if (!this.wasBuild) { this.deal(3, 0); this.roll = 0; this.rollN = this.int(16); this.pat = null; this.name = 'roll'; this.sway = null; this.swing = 0; this.play = 'level'; this.span = 0.2; }
      const w = sat(m.wound), div = w < 0.25 ? 1 : w < 0.5 ? 2 : w < 0.78 ? 4 : 8; this.roll += m.still ? 0 : dt * this.bps * div;
      while (this.roll >= 1) {
        // (The pockets fill as it winds up: light stands higher in them with every bar.)
        this.roll--; this.rollN++; const s = this.rollN, n = 2 + Math.floor(w * 6), top = 0.12 + 0.88 * w; this.play = 'level'; this.way = s & 1 ? 1 : -1; for (const l of this.L) l.lev = top;
        if (w < 0.5) for (let j = 0; j < 2; j++) this.fire(s * 3 + j * 8, 0.8 + w, 0.22); else for (let j = 0; j < n; j++) this.fire((s & 1) * n + j * 2 + s, 1.0 + 0.7 * w, mix(0.11, 0.035, w), 0, 0, w > 0.8 && s % 4 === 0 ? 1 : 0);
      }
      const up = w * 8.4; for (let i = 0; i < BAYS; i++) if (i < up - 1) { const l = this.B[i]; l.x = Math.max(l.x, m.still ? 0 : 0.30 + 0.25 * w); l.tail = 0.12; } else if (i < up && !m.still) { this.B[i].x = Math.max(this.B[i].x, mod(this.time * 13, 1) < 0.5 ? 0.9 * w : 0.1); this.B[i].tail = 0.04; }
    } else if (!quiet) {
      if (!this.pat || bar !== this.until) { if (!(m.drop || (this.sinceDrop < 0.5 && !this.pat))) this.next(hot, wild); this.until = bar; }
      const p = this.pat; if (p) { const s = Math.floor(this.pos * p.div); for (let k = Math.max(this.stepAt + 1, s - 3); k <= s; k++) { this.deal(4, k); this.stress = mod(k, p.div) === 0 ? ON : wild ? OFF_WILD : OFF; if (this.play === 'side') this.way = k & 1 ? 1 : -1; p.step(k); this.stress = 1; if (this.slitJoins && mod(k, Math.max(1, p.div / 2)) === 0) { const q = Math.floor(k / Math.max(1, p.div / 2)); if (wild) { for (let i = q & 1; i < BAYS; i += 2) this.bay(i, 0.8, 0.05, 0, this.beat(0.2)); } else this.bay(mod(q * 3, 8), 0.5, 0.12); } } this.stepAt = Math.max(this.stepAt, s); }
      this.pat?.flow?.();
    } else { this.pat = null; this.name = soft ? 'gather' : lone && m.calm <= 0.55 ? 'voice' : 'quiet'; this.sway = null; this.sing(m, dt, soft && !m.still ? sat(m.wound) : 0); if (m.note && m.sing === undefined) { this.deal(5, Math.round(this.pos * 2)); this.fire(this.near(1), 0.35 + 0.5 * m.note, 1.1, 0, 0, 0, this.of((['grow', 'side', 'trace'] as Play[]).concat('block')), this.of([-1, 1]), 0.9); } }
    if (!quiet) this.song.on *= Math.exp(-dt / 0.3); this.wasBuild = m.build && !soft;

    // Hits on top: a snare throws the palette's colour over what is lit, strokes the slit, and lights the lines; hats make what is lit twinkle.
    if (m.snare && !quiet) { this.deal(6, Math.round(this.pos * 2)); this.snared = 1; if (!m.build) { this.stroke(0.9 + 0.7 * m.snare); this.lineK = 1.2; } }
    if (m.hat && !quiet && !m.build && !this.gentle) { this.glint = 1; this.glintN++; } this.glint *= Math.exp(-dt / 0.035); this.lineK *= Math.exp(-dt / 0.16);

    this.drift(soft ? { ...m, build: false } : m, dt);

    // The whole room's strobe: only if asked for, for a bar at the drop and one in four after it.
    this.strobing = m.strobe && !this.gentle && !quiet && !m.build && this.heat > 0.6 && this.sinceDrop < 24 && this.sinceDrop > 0.1 && mod(Math.floor(this.pos / 4), 4) === 0;
    let div = 4; while (div * this.bps > STROBE_MAX) div /= 2; const lit = mod(this.pos * div, 1) < 0.45; this.room = this.strobing ? (lit ? 1.7 : 0.05) : 1;

    // What burns.
    // (On the Stair a light is a sixth of the picture: it takes a frame more to come up.)
    const fa = 1 - Math.exp(-dt / (this.lie === 'stack' ? 0.018 : 0.006)), bed = m.still ? 0 : (0.05 + ((wild ? 0.09 : 0.15) * this.bassAt + KICK * this.accent) * (1 - m.calm)) * (m.build ? 1 - 0.8 * sat(m.wound) : 1); this.snared *= Math.exp(-dt / 0.2);
    for (let i = 0; i < POCKETS; i++) {
      const l = this.L[i]; l.t += dt; if (l.go >= 0) { l.go -= dt; if (l.go < 0 && l.next) { if (l.next.k >= l.x * 0.8 && !(this.gentle && l.t < REST)) this.light(l, l.next); l.next = null; } }
      if (l.hold > 0) l.hold -= dt; else l.x *= Math.exp(-dt / l.tail); if (l.x < 0.01) { l.x = 0; l.rate = 0; }
      const f = (l.rate ? (mod(l.at + this.time * l.rate, 1) < 0.5 ? 1.15 : 0.05) : 1) * (mod(i + this.glintN, 2) ? 1 : 1 - 0.6 * this.glint), slow = quiet ? 0.13 * Math.max(0, Math.sin(this.time * 0.45 + i * 1.96)) ** 3 : 0, swell = bed * (0.7 + 0.3 * Math.sin(i * 0.785 + this.time * 0.9));
      let v = l.x * f * (0.70 + 0.28 * this.bassAt + 0.42 * this.accent), under = swell + slow; if (m.still) { v *= 0.3; under *= 0.3; } if (this.strobing) { v = lit ? 1.9 : 0; under = 0; }
      l.hue = Math.max(l.hue * Math.exp(-dt / 0.28), l.x > 0.3 ? this.snared * 0.9 : 0);
      v /= 1 + 0.40 * v;
      if (this.gentle) {
        // Whatever the patterns want: once it has come on and gone down, it doesn't come on again before it has rested.
        l.since += dt; const all = v + under; if (l.on) { l.ext = Math.max(l.ext, all); if (all < l.ext - 0.1) { l.on = false; l.ext = all; } } else { l.ext = Math.min(l.ext, all); if (all > l.ext + 0.1) { if (l.since < REST) v = Math.max(0, l.ext + 0.1 - under); else { l.on = true; l.ext = all; l.since = 0; } } }
      }
      this.shine(i, l, v, under, fa);
    }
    for (let i = 0; i < BAYS; i++) { const l = this.B[i]; l.t += dt; if (l.go >= 0) { l.go -= dt; if (l.go < 0 && l.next) { const [k, t, h] = l.next; if (k > l.x && !(this.gentle && l.t < REST)) { l.x = k; l.tail = t; l.hold = h; l.t = 0; } l.next = null; } } if (l.hold > 0) l.hold -= dt; else l.x *= Math.exp(-dt / l.tail); const v = this.strobing ? (lit ? 1.4 : 0) : l.x; this.bays[i] += (v - this.bays[i]) * fa; }
    this.slitHue += ((m.drop || this.snared > 0.5 ? 1 : 0.35) - this.slitHue) * (1 - Math.exp(-dt / (this.snared > 0.5 ? 0.02 : 0.5)));

  }

  /**
   * A voice with no drums under it: one glow, two places wide, that fills with the voice and empties with its breath, and moves on along the
   * room while there is none. Nothing comes on at once. If it builds (`gather`, 0 to 1), one place after another fills from the floor up, from
   * the glow outwards.
   */
  private sing(m: ShowMusic, dt: number, gather = 0): void {
    const s = this.song, v = sat(m.sing ?? 0); s.since += dt;
    if (s.on < 0.02 && s.since > 1) { this.deal(9, Math.round(this.time)); s.at = s.to = this.near(1); s.since = 0; }
    s.on += (1 - s.on) * (1 - Math.exp(-dt / 1.2)); spring(s.k, ease((v - 0.12) / 0.75), 2.6, dt); spring(s.y, 0.25 + 0.75 * sat(m.high ?? 0.5), 2.2, dt); spring(s.fill, gather, gather ? 2.4 : 1.6, dt);
    // (It goes on when the voice breathes, or after a while anyway.)
    if ((s.k.x < 0.12 && s.since > 3) || s.since > 11) { this.deal(9, Math.round(this.time)); s.to = s.at + this.of([-2, 2, 3, -3]); s.since = 0; } s.at += (s.to - s.at) * (1 - Math.exp(-dt / 2.2));
    for (let i = 0; i < POCKETS; i++) for (const [o, w] of [[0, 1], [8, 0.35]] as const) { const d = mod(i - s.at - o + 8, 16) - 8, k = w * s.on * Math.max(0, s.k.x) * Math.exp(-((d / 1.15) ** 2)); if (k > 0.015) this.stand(i, 1.05 * k, 0.15 + 0.85 * s.y.x); }
    if (s.fill.x > 0.02) for (let i = 0; i < POCKETS; i++) { const d = Math.abs(mod(i - s.at + 8, 16) - 8), k = ease(s.fill.x * 2.1 - d / 7.5) * s.on; if (k > 0.015) this.stand(i, k * (0.42 + 0.4 * Math.max(0, s.k.x)), 0.1 + 0.9 * k * s.fill.x); }
  }

  /** The great beam: its windows on their way. Every beat gives them somewhere to go; they set off at once and settle into it. */
  private drift(m: ShowMusic, dt: number): void {
    const W = this.win, A = this.aim, wound = sat(m.wound), roll = m.build && wound > 0.25 && !m.still, on = roll || (!!this.sway && this.sinceDrop > 0.5), s = Math.floor(this.pos), fresh = s !== this.swayStep; let quick = 7;
    if (fresh) this.swayStep = s;
    if (roll) { this.swing += dt * this.bps * mix(0.2, 0.45, wound) * 6.2832; A.a = A.b = 0.62 * Math.sin(this.swing); A.w = mix(0.62, 0.3, wound); quick = 14; }
    else if (this.sway === 'swing') { A.a = A.b = 0.64 * Math.sin(this.pos * 1.5708); A.w = 0.36; quick = 14; }
    else if (this.sway === 'glide') { if (fresh) { this.deal(8, s); const to = [-0.62, 0, 0.62].filter((x) => Math.abs(x - A.a) > 0.3); A.a = A.b = this.of(to); } A.w = 0.36; }
    else if (this.sway === 'part') { const far = mod(s, 2) === 0 ? 0.68 : 0.12; A.a = -far; A.b = far; A.w = 0.25; }
    else if (this.sway === 'iris') { A.a = A.b = 0; A.w = 0.24 + 0.72 * Math.exp(-mod(this.pos, 1) * 2.6); quick = 10; }
    spring(W.a, A.a, quick, dt); spring(W.b, A.b, quick, dt); spring(W.w, A.w, quick, dt); spring(W.on, on ? 1 : 0, on ? 7 : 5, dt);
    const k = sat(W.on.x), w = Math.max(0.12, W.w.x); let all = 0;
    for (let i = 0; i < BEAM; i++) { const x = ((i + 0.5) / BEAM) * 2.1 - 1.05, f = (c: number): number => 1 - step(w - 0.2, w + 0.3, Math.abs(x - c)), v = 1 - (1 - f(W.a.x)) * (1 - f(W.b.x)); this.beam[i] = 0.05 + 0.95 * v; all += this.beam[i] / BEAM; }
    // (What it lights less of, it lights the more: about as much in all.)
    const more = Math.min(2.1, 0.92 / all); for (let i = 0; i < BEAM; i++) this.beam[i] = mix(1, this.beam[i] * more, k);
  }

  /** What a pocket's lights give now: `v` in all, `under` the glow that is always there. */
  private shine(i: number, l: Pocket, v: number, under: number, fa: number): void {
    const e = sat(l.t / l.span); let foot = 0, head = 0, a = 0, b = 0, y0 = 0, y1 = 1, line = 0;
    if (this.strobing || l.play === 'block') { foot = 2.1; head = 0.45; a = b = 0.75; }
    else if (l.play === 'rise') { const q = 1 - (1 - e) ** 2; y1 = 0.08 + 1.06 * q; y0 = y1 - 0.34; a = b = 2.3; foot = 1.6 * Math.exp(-l.t / 0.06); head = 1.5 * step(0.7, 1, q); }
    else if (l.play === 'fall') { const q = e * e; y0 = 0.92 - 1.06 * q; y1 = y0 + 0.34; a = b = 2.3; head = 1.5 * Math.exp(-l.t / 0.06); foot = 2.2 * step(0.7, 1, q); }
    else if (l.play === 'toss') { const up = 0.09, d = l.t - up; y1 = (0.55 + 0.45 * sat(l.k)) * (d < 0 ? 1 - (1 - l.t / up) ** 2 : Math.max(0, 1 - (d / (l.span * 1.5)) ** 2)); foot = 1.0; a = b = 1.7; head = 1.0 * step(0.85, 1, y1); }
    else if (l.play === 'grow') { y1 = 0.06 + 0.94 * ease(e); foot = 1.0; a = b = 1.5; head = 0.7 * step(0.9, 1, y1); }
    // (Like an equaliser's bars: another height with every flicker.)
    else if (l.play === 'jump') { const n = Math.floor(l.at + this.time * (l.rate || 12)), h = Math.sin(n * 12.9898 + i * 78.233) * 43758.5453; y1 = 0.12 + 0.88 * (h - Math.floor(h)); foot = 0.9; a = b = 1.9; head = 0.9 * step(0.88, 1, y1); }
    else if (l.play === 'level') { y1 = l.lev; foot = 0.7 + 0.3 * l.lev; a = b = 1.6; head = 0.7 * step(0.88, 1, l.lev); }
    else if (l.play === 'side' || l.play === 'cross') { const c = l.play === 'side' ? (l.rate ? Math.floor((l.at + this.time * l.rate) / 2) & 1 : 0) : ease(e); a = 3.2 * (1 - c); b = 3.2 * c; if (l.way < 0 !== (l.play === 'side')) [a, b] = [b, a]; foot = head = 0.12; }
    else { y1 = ease(e); line = 1.7; foot = 0.16; a = b = 0.14; }
    y0 = sat(y0); y1 = Math.max(y0 + 0.01, sat(y1)); line = this.gentle ? 0 : Math.max(line * v, this.lineK * Math.min(1, 0.25 + v) * (v > 0.12 ? 1 : 0));
    const o = this.lights, j = i * EACH, to = [foot * v + 2 * under, head * v + 0.4 * under, a * v + 0.25 * under, b * v + 0.25 * under]; for (let k = 0; k < 4; k++) o[j + k] += (to[k] - o[j + k]) * fa;
    o[j + 4] = y0; o[j + 5] = y1; o[j + 6] += (line - o[j + 6]) * fa; o[j + 7] = sat(l.hue); this.pockets[i] += (v + under - this.pockets[i]) * fa;
  }
}
