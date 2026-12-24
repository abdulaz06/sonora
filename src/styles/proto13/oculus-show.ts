/**
 * Oculus (1.3, D125): the light show. Which of the drum's lights burn, when, and how; no drawing in here.
 *
 *   lamps   sixteen, one at the foot of every niche, each with a thin beam up through the mist
 *   bays    the slit's eight, from its foot up
 *   gaps    eight ways between the blades of the opening: which sheets of the great beam are let through
 *   aim     where the lamps' beams lean: in over the water, and round it (every other one may go its own way)
 *
 * A pattern plays for a bar or two and hands over to another: which one, where it starts, which way it goes, how fast and
 * how many lights at a time are all drawn by lot, and the last few are never drawn again at once. How wild it gets is the
 * song's doing: a few slow lights where it is quiet, patterns on the beat in a groove, rolls that double and double again
 * through a build, everything after a drop.
 *
 * Single lights flicker as fast as they like. The picture as a whole doesn't: whatever goes dark in a pattern, about as much
 * comes on somewhere else. Only `strobe`, a setting that is off unless someone turns it on, lets the whole room go at once.
 */
import { createRng } from '../../engine/math';
export const LAMPS = 16, BAYS = 8, GAPS = 8;
/** The whole room never strobes faster than this (Hz), even when asked to. */
const STROBE_MAX = 10;
/** How much of a glow every lamp gives on a kick, whatever the pattern has it doing: a kick must never land in a gap. */
const KICK = 0.18;
/** How hard a pattern plays on the beat, and between beats (in a groove, and when it is wild): the way a drummer would. */
const ON = 1.2, OFF = 0.75, OFF_WILD = 0.55;

export interface ShowMusic {
  dt: number;
  /** Where in the beat (0 to 1), and how sure that is. */ phase: number; sure: number;
  /** Hits this frame, 0 = none. */ kick: number; snare: number; hat: number; note: number;
  bass: number; level: number; calm: number;
  build: boolean; /** How far wound up (0 to 1). */ wound: number; /** The held breath before a drop. */ still: boolean; drop: boolean;
  /** The lamp the camera faces (a place on the ring, 0 to 16). */ front: number;
  /** The setting. */ strobe: boolean;
}
interface Lamp { x: number; tail: number; hold: number; rate: number; duty: number; at: number; hue: number; go: number; k: number; next: [number, number, number, number] | null }
interface Pattern { name: string; /** Steps a beat. */ div: number; step(s: number): void }
type Maker = (hot: boolean) => Pattern;

const mod = (i: number, n: number): number => ((i % n) + n) % n, sat = (x: number): number => Math.min(1, Math.max(0, x)), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const fresh = (): Lamp => ({ x: 0, tail: 0.1, hold: 0, rate: 0, duty: 1, at: 0, hue: 0, go: -1, k: 0, next: null });

export class Show {
  readonly lamps = new Float32Array(LAMPS); readonly hues = new Float32Array(LAMPS); readonly bays = new Float32Array(BAYS); readonly gaps = new Float32Array(GAPS).fill(1);
  /** How far the beams lean in and round, a metre of height: even lamps' in, odd ones' in, even ones' round, odd ones' round. */
  readonly aim = [0.34, 0.34, 0, 0];
  /** How far the slit has the palette's colour; the whole room's strobe (1 but while it runs). */
  slitHue = 1; room = 1; strobing = false;
  /** The pattern playing (for tests and the curious). */
  name = '';
  heat = 0;

  private L = Array.from({ length: LAMPS }, fresh); private B = Array.from({ length: BAYS }, fresh); private G = new Float32Array(GAPS).fill(1);
  private pos = 0; private bps = 2; private last = -1; private time = 0; private pat: Pattern | null = null; private stepAt = 0; private until = 0; private recent: string[] = [];
  private roll = 0; private rollN = 0; private wasBuild = false; private sinceDrop = 99; private front = 0; private snared = 0; private aimTo = [0.34, 0.34, 0, 0]; private aimV = [0, 0, 0, 0]; private sway = 0; private strokeWay = 0; private chop: { kind: number; div: number; at: number } | null = null; private chopStep = -1; private slitJoins = false; private bassAt = 0; private accent = 0;

  private stress = 1; private rand: () => number = () => 0.5; private drops = 0;
  /** Where it is, in beats since the last drop (or since it began). */
  get beats(): number { return this.pos; }

  constructor(private readonly seed: number) {}
  /**
   * New lots for what happens now, from where the song is and nothing else: what was drawn before (a hat more or less, another
   * frame rate) can't change them, so a song looks the same every time it is played or exported.
   */
  private deal(what: number, n: number): void { let h = this.seed | 0; for (const k of [what, this.drops, n]) { h = Math.imul(h ^ (k + 0x9e3779b9), 0x85ebca6b); h ^= h >>> 13; } this.rand = createRng(h); }
  private int(n: number): number { return Math.min(n - 1, Math.floor(this.rand() * n)); }
  private of<T>(l: readonly T[]): T { return l[this.int(l.length)]; }

  /** Light one lamp: how strongly, how long it stays, how it goes, and how fast it flickers while it does (Hz). */
  private fire(i: number, k: number, tail: number, hold = 0, rate = 0, hue = 0): void {
    const l = this.L[mod(Math.round(i), LAMPS)]; k *= this.stress; if (k < l.x * 0.8) return;
    l.x = k; l.tail = tail; l.hold = hold; l.rate = rate; l.duty = 0.5; l.at = this.rand(); l.hue = Math.max(l.hue, hue);
  }
  private bay(i: number, k: number, tail: number, after = 0, hold = 0): void {
    if (i < 0 || i >= BAYS) return; const l = this.B[i]; if (after <= 0) { if (k > l.x) { l.x = k; l.tail = tail; l.hold = hold; } } else { l.go = after; l.k = k; l.next = [k, tail, hold, 0]; }
  }
  private beat(n: number): number { return n / this.bps; }

  // ── Patterns ──
  private groove: Maker[] = [
    // So many heads round the ring, by ones or in leaps.
    (hot) => { const h = this.of([2, 3, 4]), by = this.of([1, -1, 3, -3, 5, -5, 7]), b = this.int(16), div = hot ? 4 : this.of([1, 2, 2]); return { name: `chase ${by}`, div, step: (s) => { for (let j = 0; j < h; j++) this.fire(b + s * by + (j * 16) / h, 1.2, 0.34 / div + 0.03); } }; },
    // Every other one, every other two, every other four: over and back.
    (hot) => { const m = this.of([1, 2, 4]), div = hot ? 2 : 1; return { name: `flip ${m}`, div, step: (s) => { for (let i = 0; i < 16; i++) if (mod(Math.floor(i / m) + s, 2) === 0) this.fire(i, 0.95, 0.05, this.beat(0.8 / div)); } }; },
    // Opposite pairs, walking.
    () => { const by = this.of([1, -1, 3, 5]), b = this.int(8); return { name: 'pairs', div: 2, step: (s) => { for (const o of [0, 8]) { this.fire(b + s * by + o, 1.35, 0.13); this.fire(b + s * by + o + 1, 0.7, 0.09); } } }; },
    // Out from where you look, both ways, or in from behind.
    (hot) => { const out = this.rand() < 0.6, div = hot ? 4 : 2; return { name: out ? 'opening' : 'closing', div, step: (s) => { const d = mod(s, 8), e = out ? d : 8 - d; for (const w of [-1, 1]) { this.fire(this.front + w * e, 1.3, 0.2); this.fire(this.front + w * (e + 8), 0.8, 0.12); } } }; },
    // Here, there, anywhere.
    (hot) => { const n = this.of([2, 3]); return { name: 'pops', div: 4, step: () => { for (let j = 0; j < n; j++) this.fire(this.near(0.7), 1.4, 0.055, hot ? 0.03 : 0); } }; },
    // A few neighbours stutter through a beat, then others somewhere else.
    () => { const n = this.of([2, 3, 4]); return { name: 'stutter', div: 1, step: () => { const c = this.near(1), r = this.of([11, 13, 16]); for (let j = 0; j < n; j++) { this.fire(c + j, 1.35, 0.04, this.beat(0.72), r); this.fire(c + 8 + j, 0.9, 0.04, this.beat(0.72), r); } } }; },
    // Threes against the beat's twos.
    () => { const by = this.of([5, -5, 3]), b = this.int(16); return { name: 'threes', div: 3, step: (s) => { for (const o of [0, 5, 11]) this.fire(b + s * by + o, 1.2, 0.10); } }; },
    // One side asks, the other answers, stuttering.
    () => { const a = this.near(1); return { name: 'answer', div: 1, step: (s) => { const c = a + (s & 1 ? 6 : -1); for (let j = 0; j < 3; j++) { this.fire(c + j, 1.2, 0.09, this.beat(0.4), s & 1 ? 14 : 0); this.fire(c + 8 + j, 0.7, 0.09, this.beat(0.4), s & 1 ? 0 : 14); } } }; },
    // Two or three slow lobes of light turning round the room.
    () => { const n = this.of([2, 3]), w = this.of([-1, 1]) * this.of([0.5, 1]), b = this.rand() * 6.3; return { name: 'lobes', div: 4, step: (s) => { for (let i = 0; i < 16; i++) { const c = 0.5 + 0.5 * Math.cos((i * n * Math.PI) / 8 - w * s * 0.39 + b); if (c > 0.6) this.fire(i, 1.25 * c * c * c, 0.12); } } }; },
    // It fills from one place, light by light, and empties the same way.
    () => { const b = this.near(1), w = this.of([-1, 1]); return { name: 'fill', div: 2, step: (s) => { const d = mod(s, 16), on = d < 8; for (let j = 0; j < 8; j++) if (on ? j <= d : j > d - 8) this.fire(b + w * j, 0.85, 0.06, this.beat(0.42)); this.fire(b + w * (on ? d : d - 8), 1.4, 0.12); } }; },
  ];
  private peak: Maker[] = [
    () => { const m = this.of([1, 2, 4]); return { name: `slam ${m}`, div: 4, step: (s) => { for (let i = 0; i < 16; i++) if (mod(Math.floor(i / m) + s, 2) === 0) this.fire(i, 1.6, 0.03, this.beat(0.13), 0, mod(s, 8) < 4 ? 0 : 1); } }; },
    () => { const by = this.of([1, -1]), h = this.of([3, 4]), b = this.int(16); return { name: 'whirl', div: 8, step: (s) => { for (let j = 0; j < h; j++) this.fire(b + s * by + (j * 16) / h, 1.9, 0.085, 0, 0, j & 1); } }; },
    () => ({ name: 'machine', div: 4, step: (s) => { const c = this.near(0.85), n = this.of([2, 3, 4]); for (let j = 0; j < n; j++) this.fire(c + j, 1.9, 0.04, this.beat(0.2), 16, s & 1); for (let j = 0; j < 3; j++) this.fire(c + 7 + j, 1.2, 0.05, 0.03); } }),
    () => { const w = this.of([4, 8]); return { name: 'halves', div: 2, step: (s) => { const r = this.of([13, 15, 17]); for (let i = 0; i < 16; i++) if (mod(Math.floor((i + 1) / w) + s, 2) === 0) this.fire(i, 1.55, 0.03, this.beat(0.44), i & 1 ? r : r * 0.83, 0); } }; },
    () => ({ name: 'storm', div: 8, step: (s) => { for (let j = 0; j < 4; j++) this.fire(this.near(0.6), 1.8, 0.045, 0.02, 0, j === 0 && s & 2 ? 1 : 0); } }),
    () => { const out = this.rand() < 0.7; return { name: 'burst', div: 8, step: (s) => { const d = mod(s, 8), e = out ? d : 8 - d; for (const w of [-1, 1]) { this.fire(this.front + w * e, 2, 0.1, 0, 0, s & 8 ? 1 : 0); this.fire(this.front + w * (e + 4), 1.3, 0.07); } } }; },
    () => { const by = this.of([3, 5, 7, -5]), b = this.int(16); return { name: 'leaps', div: 8, step: (s) => { for (const o of [0, 1, 8, 9]) this.fire(b + s * by + o, 1.8, 0.055, 0, 0, s & 1); } }; },
  ];
  /** A lamp drawn by lot, more likely than not one the camera sees. */
  private near(k: number): number { return this.rand() < k ? Math.round(this.front + (this.rand() + this.rand() - 1) * 5) : this.int(16); }

  private next(hot: boolean, wild: boolean): void {
    this.deal(1, Math.floor(this.pos / 4));
    const l = wild ? this.peak : this.groove; let p = this.of(l)(hot); for (let k = 0; k < 8 && this.recent.includes(p.name.split(' ')[0]); k++) p = this.of(l)(hot);
    this.pat = p; this.name = p.name; this.recent.push(p.name.split(' ')[0]); if (this.recent.length > 3) this.recent.shift(); this.stepAt = Math.floor(this.pos * p.div) - 1;
    // Where the beams lean while it plays: together, or every other one against its neighbour, crossing.
    const a = wild ? 0.45 + 0.6 * this.rand() : 0.30 + 0.35 * this.rand(), r = (this.rand() * 2 - 1) * (wild ? 0.75 : 0.4), x = this.rand() < (wild ? 0.65 : 0.4); this.aimTo = [a, x ? a * 0.7 : a, r, x ? -r : r]; this.sway = wild ? 0.3 : 0.1;
    this.chop = wild ? { kind: this.int(4), div: this.of([2, 4, 4]), at: this.int(8) } : null; this.slitJoins = this.rand() < (wild ? 0.7 : 0.35);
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
    const dt = Math.min(m.dt, 0.1); this.time += dt; this.front = m.front; this.sinceDrop = m.drop ? 0 : this.sinceDrop + dt;
    // The beat's clock: the song's where it is sure of itself, else the last tempo it heard, running on.
    let d = m.phase - this.last; if (d < -0.5) d += 1; const run = this.bps * dt;
    if (this.last < 0) this.pos = m.sure > 0.3 ? m.phase : 0;
    else if (m.sure > 0.3 && d > 0 && d < 0.35) {
      const r = d / dt; if (r > 0.8 && r < 4) this.bps += (r - this.bps) * (1 - Math.exp(-dt / 1.5)); this.pos += Math.min(d, 3 * run);
    } else this.pos += run;
    // On the beat: whatever it is off by, it makes up within a few beats, never going back.
    if (m.sure > 0.3) { let off = m.phase - mod(this.pos, 1); off -= Math.round(off); this.pos += Math.max(off * (1 - Math.exp(-dt / 0.2)), -0.7 * run); }
    this.last = m.phase;

    // How wild: the song's level, a drop's rush on top, nothing where it is quiet.
    const want = (1 - m.calm) * sat((m.level - 0.25) / 0.5) * 0.6; if (m.drop) this.heat = 1; this.heat += (want - this.heat) * (1 - Math.exp(-dt / (want > this.heat ? 1.5 : 13)));
    if (m.calm > 0.5) this.heat *= Math.exp(-dt / 1.2);
    const quiet = m.calm > 0.55, wild = !quiet && this.heat > 0.6, hot = this.heat > 0.42;
    this.bassAt += (m.bass - this.bassAt) * (1 - Math.exp(-dt / 0.09)); this.accent = Math.max(this.accent * Math.exp(-dt / 0.14), m.kick);

    // A drop is the first beat of a first bar.
    if (m.drop) { this.drops++; this.pos = m.sure > 0.3 && m.phase < 0.5 ? m.phase : 0; this.deal(2, 0); this.pat = null; this.until = -1; for (let i = 0; i < 16; i++) { const e = Math.abs(mod(i - Math.round(this.front) + 8, 16) - 8), l = this.L[i]; l.go = 0.001 + e * 0.042; l.next = [2.1, 0.32, 0.05, 1]; } this.stroke(1.5); }
    const bar = Math.floor(this.pos / (wild ? 4 : 8));
    if (m.build && !m.drop) {
      // A roll: twice as fast, and twice again; more and more lights in it, each shorter; then the held breath.
      if (!this.wasBuild) { this.deal(3, 0); this.roll = 0; this.rollN = this.int(16); this.pat = null; this.name = 'roll'; this.aimTo = [0.9, 0.9, 0.12, 0.12]; this.sway = 0.03; this.chop = null; }
      const w = sat(m.wound), div = w < 0.25 ? 1 : w < 0.5 ? 2 : w < 0.78 ? 4 : 8; this.roll += m.still ? 0 : dt * this.bps * div;
      while (this.roll >= 1) {
        this.roll--; this.rollN++; const s = this.rollN, n = 2 + Math.floor(w * 6);
        if (w < 0.5) for (let j = 0; j < 2; j++) this.fire(s * 3 + j * 8, 0.8 + w, 0.22); else for (let j = 0; j < n; j++) this.fire((s & 1) * n + j * 2 + s, 1.0 + 0.7 * w, mix(0.11, 0.035, w), 0, 0, w > 0.8 && s % 4 === 0 ? 1 : 0);
        if (w > 0.4) { for (let i = 0; i < GAPS; i++) this.G[i] = mod(i + s, w > 0.8 ? 2 : 4) < (w > 0.8 ? 1 : 2) ? 1.75 : 0.12; }
      }
      const up = w * 8.4; for (let i = 0; i < BAYS; i++) if (i < up - 1) { const l = this.B[i]; l.x = Math.max(l.x, m.still ? 0 : 0.30 + 0.25 * w); l.tail = 0.12; } else if (i < up && !m.still) { this.B[i].x = Math.max(this.B[i].x, mod(this.time * 13, 1) < 0.5 ? 0.9 * w : 0.1); this.B[i].tail = 0.04; }
    } else if (!quiet) {
      if (!this.pat || bar !== this.until) { if (!(m.drop || (this.sinceDrop < 0.5 && !this.pat))) this.next(hot, wild); this.until = bar; }
      const p = this.pat; if (p) { const s = Math.floor(this.pos * p.div); for (let k = Math.max(this.stepAt + 1, s - 3); k <= s; k++) { this.deal(4, k); this.stress = mod(k, p.div) === 0 ? ON : wild ? OFF_WILD : OFF; p.step(k); this.stress = 1; if (this.slitJoins && mod(k, Math.max(1, p.div / 2)) === 0) { const q = Math.floor(k / Math.max(1, p.div / 2)); if (wild) { for (let i = q & 1; i < BAYS; i += 2) this.bay(i, 0.8, 0.05, 0, this.beat(0.2)); } else this.bay(mod(q * 3, 8), 0.5, 0.12); } } this.stepAt = Math.max(this.stepAt, s); }
    } else { this.pat = null; this.name = 'quiet'; this.aimTo = [0.36 + 0.10 * Math.sin(this.time * 0.13), 0.36 + 0.10 * Math.sin(this.time * 0.11 + 2), 0.18 * Math.sin(this.time * 0.09), 0.18 * Math.sin(this.time * 0.09)]; this.sway = 0; this.chop = null; if (m.note) { this.deal(5, Math.round(this.pos * 2)); this.fire(this.near(1), 0.35 + 0.5 * m.note, 1.1); } }
    this.wasBuild = m.build;

    // Hits on top: a snare throws the palette's colour over what is lit, and strokes the slit; hats spark single lights.
    if (m.snare && !quiet) { this.deal(6, Math.round(this.pos * 2)); this.snared = 1; if (!m.build) this.stroke(0.9 + 0.7 * m.snare); const c = this.near(1); for (let j = 0; j < 2; j++) this.fire(c + j * this.of([1, 8]), 1.5, 0.12, 0.02, 0, 1); }
    if (m.hat && !quiet && !m.build) { this.deal(7, Math.round(this.pos * 4)); this.fire(this.near(1), 0.55 + 0.5 * m.hat, 0.03, 0.02); }

    // The blades' gaps: their light goes back and forth between them, about as much in all.
    const c = this.chop; let any = m.build && m.wound > 0.4 && !m.still;
    if (c && this.sinceDrop > 0.35) { any = true; const s = Math.floor(this.pos * c.div) + c.at; if (s !== this.chopStep) { this.chopStep = s; this.deal(8, s); const a = mod(s, 7); for (let i = 0; i < GAPS; i++) { const on = c.kind === 0 ? mod(i + s, 2) === 0 : c.kind === 1 ? mod(i - a, 7) < 3 : c.kind === 2 ? (Math.abs(i - 3.8) < 1.7) === (s % 2 === 0) : this.rand() < 0.5; this.G[i] = on ? (c.kind === 1 ? 2 : 1.75) : 0.1; } } }
    if (!any) this.G.fill(1); const fg = 1 - Math.exp(-dt / (any ? 0.010 : 0.25)); for (let i = 0; i < GAPS; i++) this.gaps[i] += (this.G[i] - this.gaps[i]) * fg;

    // The whole room's strobe: only if asked for, for a bar at the drop and one in four after it.
    this.strobing = m.strobe && !quiet && !m.build && this.heat > 0.6 && this.sinceDrop < 24 && this.sinceDrop > 0.1 && mod(Math.floor(this.pos / 4), 4) === 0;
    let div = 4; while (div * this.bps > STROBE_MAX) div /= 2; const lit = mod(this.pos * div, 1) < 0.45; this.room = this.strobing ? (lit ? 1.7 : 0.05) : 1;

    // What burns.
    const fa = 1 - Math.exp(-dt / 0.006), bed = m.still ? 0 : (0.05 + ((wild ? 0.09 : 0.15) * this.bassAt + KICK * this.accent) * (1 - m.calm)) * (m.build ? 1 - 0.8 * sat(m.wound) : 1); this.snared *= Math.exp(-dt / 0.2);
    for (let i = 0; i < LAMPS; i++) {
      const l = this.L[i]; if (l.go >= 0) { l.go -= dt; if (l.go < 0 && l.next) { const [k, t, h, u] = l.next; l.x = Math.max(l.x, k); l.tail = t; l.hold = h; l.rate = 0; l.hue = Math.max(l.hue, u); l.next = null; } }
      if (l.hold > 0) l.hold -= dt; else l.x *= Math.exp(-dt / l.tail); if (l.x < 0.01) { l.x = 0; l.rate = 0; }
      const f = l.rate ? (mod(l.at + this.time * l.rate, 1) < l.duty ? 1.15 : 0.05) : 1, slow = quiet ? 0.13 * Math.max(0, Math.sin(this.time * 0.45 + i * 1.96)) ** 3 : 0, swell = bed * (0.7 + 0.3 * Math.sin(i * 0.785 + this.time * 0.9));
      let v = l.x * f * (0.72 + 0.32 * this.bassAt + 0.25 * this.accent) + swell + slow; if (m.still) v *= 0.3; if (this.strobing) v = lit ? 1.9 : 0;
      this.lamps[i] += (v - this.lamps[i]) * fa; l.hue = Math.max(l.hue * Math.exp(-dt / 0.28), l.x > 0.3 ? this.snared * 0.9 : 0); this.hues[i] = sat(l.hue);
    }
    for (let i = 0; i < BAYS; i++) { const l = this.B[i]; if (l.go >= 0) { l.go -= dt; if (l.go < 0 && l.next) { const [k, t, h] = l.next; if (k > l.x) { l.x = k; l.tail = t; l.hold = h; } l.next = null; } } if (l.hold > 0) l.hold -= dt; else l.x *= Math.exp(-dt / l.tail); const v = this.strobing ? (lit ? 1.4 : 0) : l.x; this.bays[i] += (v - this.bays[i]) * fa; }
    this.slitHue += ((m.drop || this.snared > 0.5 ? 1 : 0.35) - this.slitHue) * (1 - Math.exp(-dt / (this.snared > 0.5 ? 0.02 : 0.5)));

    // The beams lean over slowly, like something heavy being turned; quicker when it is wild.
    const w = wild ? 3.4 : m.build ? 1.6 : 1.3, n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, turn = (this.pos * Math.PI) / 4;
    for (let k = 0; k < 4; k++) { const to = this.aimTo[k] + this.sway * (k < 2 ? 0.6 * Math.sin(turn + k) : Math.sin(turn * 0.5 + (k & 1) * 0.7)); for (let j = 0; j < n; j++) { this.aimV[k] += (w * w * (to - this.aim[k]) - 2 * w * this.aimV[k]) * h; this.aim[k] += this.aimV[k] * h; } }
  }
}
