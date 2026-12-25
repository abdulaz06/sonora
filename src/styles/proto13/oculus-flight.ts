/**
 * Oculus (1.3, D124): the camera's flight. One continuous curve through a room, never a cut, paced by the music.
 *
 *   path    a curve through points a move hands out one after another, for as long as the move lasts; a new move starts
 *           from where the last one got to. The camera follows it rounded off over a few metres (over its length, not over
 *           time: the way it takes is the same however fast it goes), so nothing ever jumps, kinks or stops
 *   speed   slow in quiet parts, quicker in loud ones; it follows the song's energy over seconds, never a single beat; a drop sends it off
 *   look    its own smooth turn, apart from the way it flies: it can back away from the light and still face it
 *   lean    a little into its turns, as a crane or a drone would
 * Moves begin on a phrase (16 beats counted from the last drop) where the beat is sure, else after a while. A build backs
 * the camera off and slows it until it all but hangs there; the drop lets it go.
 * A room gives its safe space and its moves (FlightRoom). Pure numbers, no drawing: tested in oculus-flight.test.ts.
 */
import type { Cam } from '../shared/director';
import { ASCENT, DRUM_DOORS, NAVE, PASS, RINGS, TANK, VALLEY } from './oculus-rooms';

export type V3 = [number, number, number];
export interface FlightMusic {
  dt: number;
  /** How loud the song is now (0 to 1, slow), and 1 in a breakdown, an intro or silence. */
  level: number; calm: number;
  /** In a build (up to the drop), and how far wound up (0 to 1). */
  build: boolean; wound: number;
  drop: boolean;
  /** Where in the beat (0 to 1, 0 on it), and how sure that is (0 to 1). */
  phase: number; sure: number;
  /** Where the light falls on the water or the floor. */
  foot: V3;
  tall: boolean;
}
/** What a move sees when it starts: the camera, the way it goes and the way it looks, the light; and dice. */
export interface Start { at: V3; dir: V3; look: V3; foot: V3; rand: () => number }
export interface Move {
  name: string;
  /** The i-th point of its way, for ever (i from 0). */
  way(i: number): V3;
  /** What it looks at: t seconds in, from `at`, going along `dir` (a unit vector). */
  look(t: number, at: V3, dir: V3, foot: V3): V3;
  /** Its speed next to the others' (1), and its field of view (degrees, on a wide screen). */
  pace: number; fov: number;
  /** How far it may look away from what the room keeps in the picture (0: not at all, 1: wherever it likes). */
  free?: number | ((at: V3) => number);
}
export interface FlightRoom {
  /** The nearest place the camera may be. */
  inside(p: V3): V3;
  /** Where a visit begins (in the dark of the way in), and the way from there into the room. */
  start: { at: V3; dir: V3 }; arrive(s: Start): Move; /** That far in, the first real move may start. */ arrived(at: V3): boolean;
  /** The moves, by the kind of music they suit. */
  calm: ((s: Start) => Move)[]; groove: ((s: Start) => Move)[];
  /** Backing off through a build, and what the drop lets loose. */
  wind(s: Start): Move; drop(s: Start): Move;
  /** What should stay in the picture: a point to keep within a third of the frame, and how much that matters from here (0 to 1). */
  keep(at: V3, foot: V3): { at: V3; k: number };
  /** The still view: where the camera comes to rest, what it looks at from there, its field of view; and the last stretch of the way in, if it can't go straight there. */
  rest: { at: V3; look: V3; fov: number; way?: (s: Start) => V3[] };
  /** Out by a door: the way there, and where it is dark. */
  leave(s: Start): Move; door(at: V3): boolean;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sat = (x: number): number => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
interface S1 { x: number; v: number }
/** One small step of a spring that never overshoots. */
const spring = (s: S1, to: number, w: number, h: number): void => { s.v += (w * w * (to - s.x) - 2 * w * s.v) * h; s.x += s.v * h; };

/** The longest step (s), and how tightly the camera follows its path (1/m: it runs about 2/this behind). */
const STEP = 1 / 240, HOLD = 0.62;
/** How far up and down it may look (rad). */
const UP = 1.12, DOWN = 1.2;
/** The beats a phrase has, and the shortest and longest a move lasts (s). */
const PHRASE = 16, SHORT = 7, LONG = 17;

export class Flight {
  pos: V3; dir: V3;
  move: Move; t = 0;
  /** How fast it goes (m/s). */
  speed: S1 = { x: 0.5, v: 0 };
  leaving = false; private arriving = true;
  /** On its way out: how far the door still is (m), and when it should be through (s after it set off). A change of room is due: moves near the door come first. */
  private toGo = 0; private secs = 8; due = false;
  /** Still (D128): go to the room's one picked view, slow down on the way in and rest there, whatever the music does. */
  still = false; private homing = false; private home = 0; private stops: V3[] = [];
  private i = 0; private u = 0;
  private a: V3; private ta: V3; private b: V3; private tb: V3; private c: V3;
  /** The point it follows and the way that goes; how the camera goes along (per metre of path). */
  private lead: V3; private way: V3; private go: V3;
  private yaw: S1; private pitch: S1; private turnW: S1 = { x: 1, v: 0 }; private want = 0; private rate = 0;
  private fov: S1; private roll: S1 = { x: 0, v: 0 };
  private beats = 0; private last = 0; private surge = 0; private winding = false; private recent: string[] = [];
  /** The music's level, the way a slow hand would ride it. */
  private energy = -1;

  constructor(readonly room: FlightRoom, private readonly rand: () => number, foot: V3 = [0, 0, 0]) {
    this.pos = [...room.start.at]; this.dir = unit(room.start.dir);
    this.lead = this.a = this.b = this.c = this.pos; this.way = this.go = this.ta = this.tb = this.dir;
    this.move = room.arrive(this.from(foot));
    const l = unit(sub(this.move.look(0, this.pos, this.dir, foot), this.pos)); this.yaw = { x: Math.atan2(l[0], -l[2]), v: 0 }; this.want = this.yaw.x; this.pitch = { x: Math.asin(l[1]), v: 0 }; this.fov = { x: this.move.fov, v: 0 };
    this.route();
  }

  private from(foot: V3): Start { return { at: this.lead, dir: this.way, look: this.yaw ? [Math.sin(this.yaw.x), 0, -Math.cos(this.yaw.x)] : this.way, foot, rand: this.rand }; }
  private pick(calm: boolean, foot: V3): Move {
    const l = (calm ? this.room.calm : this.room.groove).map((f) => f(this.from(foot))), fresh = l.filter((m) => !this.recent.includes(m.name)); let p = fresh.length ? fresh : l;
    if (this.due && p.length > 2) { const far = (m: Move): number => this.reach(foot, m.way(2)) + this.reach(foot, m.way(5)), d = p.map((x) => ({ x, d: far(x) })).sort((a, b) => a.d - b.d); p = d.slice(0, Math.ceil(p.length / 2)).map((y) => y.x); }
    return p[Math.min(p.length - 1, Math.floor(this.rand() * p.length))];
  }
  /** Take up a move from here, going the way it goes. */
  private begin(m: Move): void {
    this.move = m; this.t = 0; this.recent.push(m.name); if (this.recent.length > 2) this.recent.shift(); this.route();
  }
  private point(i: number): V3 { const p = this.move.way(i); return this.leaving || this.arriving ? p : this.room.inside(p); }
  private route(): void {
    this.i = 0; this.u = 0; this.a = this.lead; this.ta = this.way; this.b = this.point(0); this.c = this.point(1); this.tb = unit(sub(this.c, this.a));
  }
  private onward(): void {
    this.i++; this.u = 0; this.a = this.b; this.ta = this.tb; this.b = this.c; this.c = this.point(this.i + 1); this.tb = unit(sub(this.c, this.a));
  }
  /** The curve between two points: place and slope. */
  private curve(u: number): { p: V3; d: V3 } {
    const L = len(sub(this.b, this.a)) || 1e-3, u2 = u * u, u3 = u2 * u, k = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * L, -2 * u3 + 3 * u2, (u3 - u2) * L], q = [6 * u2 - 6 * u, (3 * u2 - 4 * u + 1) * L, -6 * u2 + 6 * u, (3 * u2 - 2 * u) * L];
    const f = (w: number[]): V3 => [0, 1, 2].map((j) => w[0] * this.a[j] + w[1] * this.ta[j] + w[2] * this.b[j] + w[3] * this.tb[j]) as V3;
    return { p: f(k), d: f(q) };
  }

  /** On the way to its rest: the points still to pass, the last one the place itself. */
  private goHome(foot: V3, there = false): void {
    const r = this.room.rest; this.stops = [...((there ? null : r.way?.(this.from(foot))) ?? []), r.at]; this.homing = true; this.winding = false;
    const n = this.stops.length - 1, a = this.stops[n], b = n ? this.stops[n - 1] : this.lead, d = unit(sub(a, b));
    // (Past the place the curve would run on: it never gets that far.)
    this.begin({ name: 'rest', pace: 1, fov: r.fov, way: (i) => (i <= n ? this.stops[i] : [a[0] + d[0] * (i - n), a[1] + d[1] * (i - n), a[2] + d[2] * (i - n)]), look: () => r.look });
  }
  /** Straight to its rest, if that is where it should be (a room that opens in Still). */
  settle(foot: V3): void {
    if (!this.still) return; const r = this.room.rest, l = unit(sub(r.look, r.at)); this.arriving = false; this.lead = this.pos = [...r.at]; this.way = this.dir = l; this.go = [0, 0, 0]; this.speed = { x: 0, v: 0 }; this.home = 1;
    this.yaw = { x: Math.atan2(l[0], -l[2]), v: 0 }; this.want = this.yaw.x; this.rate = 0; this.pitch = { x: Math.asin(l[1]), v: 0 }; this.fov = { x: r.fov, v: 0 }; this.roll = { x: 0, v: 0 }; this.goHome(foot, true);
  }
  /** At rest: how far (0 to 1). */
  get resting(): number { return this.homing ? this.home : 0; }
  /** What is left of the way to its rest (m). */
  private get left(): number { let d = len(sub(this.b, this.lead)); for (let i = this.i; i < this.stops.length - 1; i++) d += len(sub(this.stops[i + 1], this.stops[i])); return this.i >= this.stops.length ? 0 : d; }

  /** Go out by the door (the room changes once it is through). */
  leave(foot: V3, secs = 8): void { if (this.leaving || this.arriving) return; this.toGo = this.reach(foot); this.secs = secs; this.leaving = true; this.homing = false; this.begin(this.room.leave(this.from(foot))); }
  /** How far it is to the door from here, or from another place (m). */
  reach(foot: V3, from: V3 = this.lead): number {
    const m = this.room.leave({ ...this.from(foot), at: from, rand: () => 0.5 }); let p = from, d = 2 / HOLD;
    for (let i = 0; i < 40; i++) { const q = m.way(i); d += len(sub(q, p)); if (this.room.door(q)) break; p = q; } return d;
  }
  /** Called back before it is through the door: true if it stays. */
  stay(foot: V3): boolean {
    if (!this.leaving || len(sub(this.room.inside(this.lead), this.lead)) > 0.02) return false;
    this.leaving = this.winding = false; this.beats = 0; this.begin(this.pick(false, foot)); return true;
  }
  get out(): boolean { return this.leaving && this.room.door(this.pos); }

  update(m: FlightMusic): Cam {
    // Beats go by where the phase starts over; a drop is a phrase's first beat.
    if (m.phase < this.last - 0.5) this.beats++; this.last = m.phase;
    const calm = m.calm > 0.55;
    if (this.homing && !this.still) { this.homing = false; this.beats = 0; this.begin(this.pick(calm, m.foot)); }
    if (this.still && !this.leaving && !this.homing && (!this.arriving || this.room.arrived(this.lead))) { this.arriving = false; this.goHome(m.foot); }
    if (this.homing) { this.surge *= 0; }
    else if (this.arriving) { this.surge = m.drop ? 0.7 : this.surge; if (this.room.arrived(this.lead)) { this.arriving = false; this.begin(m.drop ? this.room.drop(this.from(m.foot)) : this.pick(calm, m.foot)); } }
    else if (m.drop) { this.beats = 0; this.surge = 1; this.winding = false; if (!this.leaving) this.begin(this.room.drop(this.from(m.foot))); }
    else if (!this.leaving) {
      if (m.build && !this.winding) { this.winding = true; this.begin(this.room.wind(this.from(m.foot))); }
      if (!m.build && this.winding) { this.winding = false; this.begin(this.pick(calm, m.foot)); }
      const phrase = m.sure > 0.35 && this.beats >= PHRASE;
      if (!this.winding && this.t > SHORT && (phrase || this.t > LONG)) { this.beats = 0; this.begin(this.pick(calm, m.foot)); }
    }
    if (this.beats >= PHRASE) this.beats = 0;

    const dt = Math.min(m.dt, 0.1), n = Math.max(1, Math.ceil(dt / STEP)); for (let k = 0; k < n; k++) this.step(m, dt / n);

    // A camera wants the whole lens on a tall screen: the same width of room as half a wide one's.
    const f = this.fov.x + (m.tall ? 17 : 0), at = this.pos, c = Math.cos(this.pitch.x), l: V3 = [Math.sin(this.yaw.x) * c, Math.sin(this.pitch.x), -Math.cos(this.yaw.x) * c];
    return { eye: [...at], target: [at[0] + l[0] * 12, at[1] + l[1] * 12, at[2] + l[2] * 12], roll: this.roll.x, fov: (f * Math.PI) / 180, fx: 0 };
  }

  private step(m: FlightMusic, h: number): void {
    this.t += h; this.surge *= Math.exp(-h / 2.6); this.home += ((this.homing ? 1 : 0) - this.home) * (1 - Math.exp(-h / 1.6));
    // Speed: the music's level; a drop's rush, spent over a few seconds; a build winds it down to a hover.
    this.energy += (m.level - this.energy) * (this.energy < 0 ? 1 : 1 - Math.exp(-h / 2.4));
    const lively = sat((this.energy - 0.12) / 0.6), cruise = mix(mix(1.1, 3.5, lively), 0.75 + 0.5 * lively, m.calm) * this.move.pace;
    const to = this.homing ? Math.min(5.5, 0.5 * this.left) : this.leaving ? Math.min(6.6, Math.max(3.2, this.toGo / Math.max(this.secs - this.t, 0.6))) : this.arriving ? 2.6 + 1.6 * lively : m.build ? mix(1.7, 0.16, sat(m.wound * 1.15)) : cruise + 9.5 * this.surge * this.surge;
    spring(this.speed, to, this.surge > 0.55 ? 5 : m.build ? 1.8 : 1.1, h);
    const v = this.homing ? Math.max(0, Math.min(this.speed.x, 0.9 * this.left)) : Math.max(0.02, this.speed.x);
    const ds = v * h; this.toGo = Math.max(0, this.toGo - ds); this.u += ds / Math.max(len(this.curve(this.u).d), 0.05);
    if (this.u >= 1) this.onward();
    const c = this.curve(this.u); this.lead = this.leaving || this.arriving ? c.p : this.room.inside(c.p); this.way = unit(c.d);
    // (Coming to rest it closes up on its path in time too, or it would hang back a few metres short of the place.)
    const dw = ds + 1.5 * this.home * h;
    this.go = this.go.map((g, j) => g + (HOLD * HOLD * (this.lead[j] - this.pos[j]) - 2 * HOLD * g) * dw) as V3;
    this.pos = this.pos.map((p, j) => p + this.go[j] * dw) as V3; if (len(this.go) > 1e-3) this.dir = unit(this.go);

    // Look: towards what the move wants to see. A far turn is taken no quicker than a middling one: it has weight.
    const w = unit(sub(this.move.look(this.t, this.pos, this.dir, m.foot), this.pos)), to2 = Math.min(UP, Math.max(-DOWN, Math.asin(w[1])));
    spring(this.turnW, this.surge > 0.4 || this.leaving ? 2.1 : mix(0.95, 1.4, lively), 2, h);
    // Whatever the move looks at, the light stays in the picture.
    let want = Math.atan2(w[0], -w[2]); if (!this.leaving && !this.homing) { const q = this.room.keep(this.pos, m.foot), b = Math.atan2(q.at[0] - this.pos[0], -(q.at[2] - this.pos[2])), W = m.tall ? 0.3 : 0.62; let o = want - b; o -= Math.round(o / TAU) * TAU; want -= q.k * (1 - (typeof this.move.free === 'function' ? this.move.free(this.pos) : this.move.free ?? 0)) * (o - soft(o, W)); }
    // (Going round something the look would trail behind: it leads by about as much.)
    let turn = want - this.want; turn -= Math.round(turn / TAU) * TAU; this.want = want; this.rate += (soft(turn / h, 1.3) - this.rate) * Math.min(1, h * 3);
    let dy = want + (1.7 * this.rate) / this.turnW.x - this.yaw.x; dy -= Math.round(dy / TAU) * TAU; if (Math.abs(dy) > 2.6 && dy * this.yaw.v < 0) dy = -dy;
    spring(this.yaw, this.yaw.x + soft(dy, 0.95), this.turnW.x, h); spring(this.pitch, this.pitch.x + soft(to2 - this.pitch.x, 0.6), this.turnW.x, h);
    spring(this.fov, this.move.fov + 7 * this.surge, 1.4, h);

    // Lean: into its turns, less the steeper it looks, and with how quickly it goes.
    spring(this.roll, soft(this.yaw.v * Math.min(v, 7) * 0.05 * Math.cos(this.pitch.x), 0.14), 1.5, h);
  }
}
const TAU = Math.PI * 2;
/** x, but never past m, and no corner where it stops. */
const soft = (x: number, m: number): number => m * Math.tanh(x / m);

// ── The drum ──
const R = 24, H = 12, TOP = 23.5, OR = 4.6;
/** The dome's profile: how wide the drum is at a height. */
function drumR(y: number): number {
  if (y < H) return R; const f = Math.asin(sat((y - H - 0.7) / (TOP - H - 0.7))) / (Math.PI / 2); return R - 0.9 - (R - 0.9 - OR - 0.9) * f;
}
const pol = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
const angOf = (p: V3): number => Math.atan2(p[2], p[0]);
/** Which way round it is going already (or the shorter way, when it is going straight). */
const spin = (s: Start): number => { const c = s.at[0] * s.dir[2] - s.at[2] * s.dir[0]; return Math.abs(c) > 1.2 ? Math.sign(c) : s.rand() < 0.5 ? -1 : 1; };
/** A point of the beam, k of the way from the water up to the opening. */
const onBeam = (foot: V3, k: number): V3 => [foot[0] * (1 - k), foot[1] + (TOP - foot[1]) * k, foot[2] * (1 - k)];
const ahead = (at: V3, dir: V3, d: number, y: number): V3 => { const l = Math.hypot(dir[0], dir[2]) || 1; return [at[0] + (dir[0] / l) * d, y, at[2] + (dir[2] / l) * d]; };
const blend = (a: V3, b: V3, k: number): V3 => { const s = k * k * (3 - 2 * k); return [mix(a[0], b[0], s), mix(a[1], b[1], s), mix(a[2], b[2], s)]; };
/** The door the camera leaves by: at the back of niche 12. */
const DOOR = DRUM_DOORS.out * (TAU / 16), IN = DRUM_DOORS.in * (TAU / 16), BACK = R + 3.6;

export const DRUM: FlightRoom = {
  inside(p) {
    let [x, y, z] = p; const r = Math.hypot(x, z);
    // Over the walk round the wall the floor is higher.
    y = Math.max(y, r > 17.4 ? mix(0.7, 1.95, sat((r - 17.4) / 1.9)) : 0.7); y = Math.min(y, TOP - 3.6);
    const max = Math.min(y > H - 2 ? drumR(y + 1.4) - 1.7 : R - 2.1, R - 2.1); if (r > max) { x *= max / r; z *= max / r; }
    return [x, y, z];
  },
  start: { at: pol(IN, BACK + 3.2, 1.85), dir: [-Math.cos(IN), 0, -Math.sin(IN)] },
  // Out of the passage and over the steps, low, till the whole height of it opens overhead.
  arrive: () => ({ name: 'arrive', pace: 1, fov: 66, way: (i) => i < 3 ? pol(IN, 26 - i * 4.5, 1.9 - i * 0.12) : pol(IN - 0.12 * (i - 2), 14 - (i - 2) * 1.2, 1.7), look: (t, at, _dir, foot) => blend([at[0] * 0.2, 2.6, at[2] - 14 * Math.sin(IN)], onBeam(foot, 0.3), sat((t - 1.5) / 5)) }),
  arrived: (p) => Math.hypot(p[0], p[2]) < 15.5,
  calm: [
    // Low and slow round the middle, looking up into the opening.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'gaze', pace: 0.8, fov: 74, way: (i) => pol(a + k * (0.55 + i * 0.6), 11 + 2 * Math.sin(i * 0.9), 1.25 + 0.5 * Math.sin(i * 0.7)), look: (t, _at, _dir, foot) => blend(onBeam(foot, 0.32), [foot[0] * 0.12, TOP - 1, foot[2] * 0.12], sat((t - 2) / 7)) }; },
    // A hand above the water, towards the light.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'float', pace: 0.75, fov: 66, way: (i) => pol(a + k * (0.4 + i * 0.5), 15.5 - 3 * Math.sin(i * 0.8 + 0.6), 0.85), look: (_t, _at, _dir, foot) => onBeam(foot, 0.17) }; },
    // From under the rings, down on to the dark water.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'aloft', pace: 1.05, fov: 68, way: (i) => pol(a + k * (0.5 + i * 0.55), 13 - Math.min(i, 3) * 0.6, s.at[1] + (13.5 - s.at[1]) * sat((i + 1) / 4)), look: (t, _at, _dir, foot) => blend(onBeam(foot, 0.4), onBeam(foot, 0.02), sat((t - 3) / 8)) }; },
  ],
  groove: [
    // Round the drum, the beam in the middle of it all.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'orbit', pace: 1.1, fov: 64, way: (i) => pol(a + k * (0.45 + i * 0.5), 16.5, 3.6 + 1.9 * Math.sin(i * 0.75 + 0.5)), look: (_t, _at, _dir, foot) => onBeam(foot, 0.26) }; },
    // Across the pool just above the water, past the light, and round for another run.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'skim', pace: 1.35, fov: 72, way: (i) => { const n = Math.floor(i / 4), b = a + n * (Math.PI + k * 0.75), j = i % 4; return j === 0 ? pol(b + k * 0.5, 9.5, 0.95) : j === 1 ? pol(b + k * 1.35, 6.5, 0.8) : j === 2 ? pol(b + k * 2.35, 10.5, 1) : pol(b + k * 2.95, 16.5, 2.1); }, look: (_t, at, dir, foot) => { const f = ahead(at, dir, 11, at[1] + 2.6), b = onBeam(foot, 0.2); return [mix(f[0], b[0], 0.5), mix(f[1], b[1], 0.5), mix(f[2], b[2], 0.5)]; } }; },
    // Along the walk, close by the piers: they go past like a train's windows.
    (s) => { const k = spin(s), a = angOf(s.at); return { name: 'piers', pace: 1.2, fov: 70, way: (i) => pol(a + k * (0.5 + i * 0.3), 21.3, 2.3 + 0.5 * Math.sin(i * 0.5)), look: (_t, at, dir) => { const f = ahead(at, dir, 10, 3.6), r = Math.hypot(at[0], at[2]) || 1; return [f[0] - (at[0] / r) * 1.2, f[1], f[2] - (at[2] / r) * 1.2]; } }; },
    // Up the wall in a wide turn, the pool falling away below.
    (s) => { const k = spin(s), a = angOf(s.at), y0 = s.at[1], up = y0 < 8; return { name: up ? 'climb' : 'sink', pace: 1.3, fov: 68, way: (i) => pol(a + k * (0.5 + i * 0.52), up ? 16 - Math.min(i, 6) * 0.65 : 11.5 + Math.min(i, 6) * 0.75, up ? Math.min(15.5, y0 + (i + 1) * 2.1) : Math.max(1.6, y0 - (i + 1) * 2)), look: (t, _at, _dir, foot) => up ? blend(onBeam(foot, 0.45), onBeam(foot, 0.08), sat((t - 2) / 7)) : onBeam(foot, 0.14) }; },
  ],
  // Away from the light, facing it: low by the wall, or if it is high up, higher still, over the beam.
  wind(s) {
    const a = angOf(s.at), f = angOf(s.foot), far = Math.hypot(s.foot[0], s.foot[2]) > 1 ? f + Math.PI : a; let d = far - a; d -= Math.round(d / TAU) * TAU;
    if (s.at[1] > 8.5) return { name: 'wind-high', pace: 1, fov: 62, way: (i) => pol(a + d * Math.min(1, (i + 1) * 0.12), 9.5 - Math.min(i, 5) * 0.5, Math.min(17.2, s.at[1] + (i + 1) * 1.1)), look: (_t, _at, _dir, foot) => onBeam(foot, 0.03) };
    return { name: 'wind', pace: 1, fov: 60, way: (i) => pol(a + d * Math.min(1, (i + 1) * 0.16), Math.min(18.2, Math.max(Math.hypot(s.at[0], s.at[2]), 8) + (i + 1) * 1.3), mix(s.at[1], 1.15, sat((i + 1) / 3))), look: (_t, _at, _dir, foot) => onBeam(foot, 0.42) };
  },
  drop(s) {
    const a = angOf(s.at), f = angOf(s.foot), fr = Math.min(14, Math.hypot(s.foot[0], s.foot[2]));
    if (s.at[1] > 8.5) {
      // Down the light, out over the water, and round.
      const k = spin(s), g = f + k * 2.6;
      return { name: 'dive', pace: 1.35, fov: 72, way: (i) => i === 0 ? pol(f - k * 0.7, fr * 0.55 + 2.4, s.at[1] * 0.55) : i === 1 ? pol(f - k * 0.1, fr + 1.5, 2) : i === 2 ? pol(f + k * 0.75, 15.5, 1) : i === 3 ? pol(f + k * 1.6, 16.5, 1.3) : pol(g + k * (i - 4) * 0.55, 16, Math.min(7, 1.8 + (i - 3) * 1.2)), look: (t, at, dir, foot) => blend(onBeam(foot, 0), blend(ahead(at, dir, 11, at[1] + 2.4), onBeam(foot, 0.25), sat((t - 4) / 3)), sat((t - 0.7) / 1.6)) };
    }
    // At the light, then up round it in one long turn, till the pool is a coin far below.
    let d = f - a; d -= Math.round(d / TAU) * TAU; const k = Math.abs(d) > 2.6 ? spin(s) : Math.sign(d) || 1, near = Math.max(6.2, fr * 0.45);
    return { name: 'rise', pace: 1.3, fov: 74, way: (i) => i === 0 ? pol(a + k * 0.35, near + 3.5, Math.max(1.5, s.at[1])) : pol(a + k * (0.35 + i * 0.85), near + 2.6 + Math.min(i, 4) * 0.5, Math.min(16.4, 1.2 + i * 2.9)), look: (t, _at, _dir, foot) => blend(blend(onBeam(foot, 0.3), onBeam(foot, 0.62), sat(t / 1.8)), onBeam(foot, 0.03), sat((t - 2) / 3.4)) };
  },
  rest: { at: pol(IN + 0.42, 19.2, 1.9), look: [0, 8.4, 0], fov: 76 },
  keep(at, foot) { const k = sat((at[1] - foot[1]) / (TOP - foot[1])) * 0.6, p = onBeam(foot, 0.18 + k * 0.5), d = Math.hypot(p[0] - at[0], p[2] - at[2]); return { at: p, k: sat((d - 2.5) / 3.5) }; },
  leave(s) {
    const a = angOf(s.at); let d = DOOR - a; d -= Math.round(d / TAU) * TAU;
    return { name: 'leave', pace: 1, fov: 64, way: (i) => i === 0 ? pol(a + d * 0.55, Math.min(Math.hypot(s.at[0], s.at[2]), 14) * mix(0.9, 0.55, sat(Math.abs(d) / Math.PI)) + 1, mix(s.at[1], 2.1, 0.6)) : i === 1 ? pol(DOOR, 16, 2) : i === 2 ? pol(DOOR, 21, 1.85) : pol(DOOR, 21 + (i - 2) * 3.4, 1.78), look: () => pol(DOOR, BACK + 8, 1.8) };
  },
  door: (p) => Math.hypot(p[0], p[2]) > BACK + 3.2,
};

// ── The halls ──
/**
 * Up and down a hall for ever: up one side towards its far end (-z), round, and back down the other. `a`: how far off the middle;
 * z0, z1: where it turns (its bends lie outside them). From where the camera is, the way it is going; `q`: metres on from there.
 */
function laps(s: Start, a: number, z0: number, z1: number): (q: number) => { x: number; z: number; in: boolean } {
  const L = z1 - z0, C = Math.PI * a, all = 2 * (L + C), up = s.dir[2] < 0, k = (up ? 1 : -1) * (Math.abs(s.at[0]) > 0.4 ? Math.sign(s.at[0]) : s.rand() < 0.5 ? -1 : 1), z = Math.min(z1, Math.max(z0, s.at[2])), q0 = up ? z1 - z : L + C + z - z0;
  return (d) => {
    let q = (q0 + d) % all; if (q < L) return { x: k * a, z: z1 - q, in: true }; q -= L; if (q < C) { const t = q / a; return { x: k * a * Math.cos(t), z: z0 - a * Math.sin(t), in: true }; } q -= C;
    if (q < L) return { x: -k * a, z: z0 + q, in: false }; q -= L; const t = q / a; return { x: -k * a * Math.cos(t), z: z1 + a * Math.sin(t), in: false };
  };
}
/** Metres between the points of a way up and down. */
const PACES = 4;

// ── The nave (Cross) ──
const NX = NAVE.x - 1.35, NZ0 = NAVE.z + 4.2, NZ1 = 5.2, NTOP = NAVE.high - 1.5 - 1.7, CROSSING: V3 = [0, NAVE.arm - 1.4, NAVE.z], OUT = NAVE.z0 + 0.5 * NAVE.period;
export const NAVE_FLIGHT: FlightRoom = {
  inside(p) {
    const x = Math.min(NX, Math.max(-NX, p[0])), z = Math.min(NZ1, Math.max(NZ0, p[2])), low = Math.max(mix(0.75, 1.75, sat((Math.abs(x) - 3.4) / 1.4)), mix(0.75, 1.8, sat((z - 1.6) / 2.2)));
    return [x, Math.min(NTOP, Math.max(low, p[1])), z];
  },
  start: { at: [0, NAVE.floor + 1.5, NAVE.end + 1.5 + PASS.long - 2.6], dir: [0, 0, -1] },
  // Out of the passage with the cross dead ahead, down over the steps on to the water.
  arrive: () => ({ name: 'arrive', pace: 1, fov: 62, way: (i) => [0.5 * Math.sin(i * 0.8), i < 3 ? 1.86 : 1.35, NAVE.end - 1 - i * 4.4], look: (t) => blend([0, 5.4, NAVE.z], CROSSING, sat((t - 2) / 5)) }),
  arrived: (p) => p[2] < 1.5,
  calm: [
    // Low over the water, the cross always there: going to it, or drawing back from it.
    (s) => { const l = laps(s, 2.3, NZ0 + 12, 0); return { name: 'float', pace: 0.8, fov: 62, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.05 + 0.35 * Math.sin(i * 0.6), p.z]; }, look: (_t, at) => [0, 4.6 + 0.05 * (at[2] - NAVE.z), NAVE.z] }; },
    // The same way, looking up: beams, and the line of light in the ceiling.
    (s) => { const l = laps(s, 3.1, NZ0 + 14, -2); return { name: 'gaze', pace: 0.8, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.9 + 0.5 * Math.sin(i * 0.5), p.z]; }, look: (t, at) => blend(CROSSING, [0, NAVE.high - 2, at[2] - 13], 0.8 * sat((t - 2) / 6) * sat((14 - t) / 4)) }; },
    // Up under the beams, the cross lying in the water below.
    (s) => { const l = laps(s, 3.4, NZ0 + 13, -4); return { name: 'aloft', pace: 1, fov: 68, way: (i) => { const p = l((i + 1) * PACES); return [p.x, s.at[1] + (13.2 - s.at[1]) * sat((i + 1) / 5), p.z]; }, look: (t, at) => blend(CROSSING, [0, 0, Math.min(at[2] - 12, -24)], 0.75 * sat((t - 3) / 6)) }; },
  ],
  groove: [
    // Down the middle, a hand above the water.
    (s) => { const l = laps(s, 1.9, NZ0 + 11, 0); return { name: 'skim', pace: 1.4, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 0.95 + 0.25 * Math.sin(i * 0.9), p.z]; }, look: (_t, at, dir) => (dir[2] < 0 ? [0, 5.2, NAVE.z] : [0, 6.4, Math.min(at[2] - 12, NAVE.z)]) }; },
    // Along the walk, by the piers: near ones go by on one side, the far row stands across the water.
    (s) => { const l = laps(s, NX - 0.35, NZ0 + 14, -4); return { name: 'walk', pace: 1.2, fov: 70, free: 0.45, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 2.5 + 0.5 * Math.sin(i * 0.45), p.z]; }, look: (_t, at) => [-Math.sign(at[0] || 1) * NAVE.x * 0.75 * sat(Math.abs(at[0]) / 3), 5.4, at[2] - 13] }; },
    // Away from the light, looking where it falls: the lit bays, and the cross's picture on the end wall, thrown there by the water.
    (s) => { const l = laps(s, 2.6, NZ0 + 11, -6); return { name: 'behind', pace: 1.15, fov: 68, free: 1, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.7 + 0.6 * Math.sin(i * 0.5), p.z]; }, look: (_t, at, dir) => blend([0, 5, at[2] - 16], [-at[0], 5.4, at[2] + 16], sat(0.5 + 1.1 * dir[2])) }; },
    // Up the whole height of it and down again, in long turns.
    (s) => { const l = laps(s, 4.2, NZ0 + 14, -6), up = s.at[1] < 7; return { name: up ? 'climb' : 'sink', pace: 1.3, fov: 68, way: (i) => { const p = l((i + 1) * PACES); return [p.x, up ? Math.min(NTOP - 1, s.at[1] + (i + 1) * 1.9) : Math.max(1.2, s.at[1] - (i + 1) * 1.9), p.z]; }, look: (t) => (up ? blend(CROSSING, [0, 2, NAVE.z + 6], sat((t - 2) / 7)) : blend([0, 2, NAVE.z + 6], CROSSING, sat((t - 1) / 6))) }; },
  ],
  // Back down the nave, on to its middle line, the cross getting smaller.
  wind: (s) => s.look[2] > 0.25 ? {
    // Looking away from the light it doesn't turn round for that: it backs off to the cross, which lies on the wall at the other end.
    name: 'wind-back', pace: 1, fov: 58, free: 1, way: (i) => { const k = 0.72 ** (i + 1); return [s.at[0] * k, mix(1.4, s.at[1], k), NZ0 + 1 + (s.at[2] - NZ0 - 1) * k - 0.02 * i]; }, look: () => [0, 8.6, NAVE.end],
  } : ({ name: 'wind', pace: 1, fov: 56, way: (i) => { const k = 0.72 ** (i + 1); return [s.at[0] * k, mix(s.at[1] > 9 ? 11.5 : 1.3, s.at[1], k), 4.2 - (4.2 - s.at[2]) * k + 0.02 * i]; }, look: () => [0, NAVE.arm - 2.6, NAVE.z] }),
  drop(s) {
    const k = s.rand() < 0.5 ? -1 : 1;
    // Looking down the nave: down it, low, all of it going off on both sides; at its end up and round, and there is the cross.
    if (s.look[2] > 0.25) {
      const n = Math.max(1, Math.round((-9 - s.at[2]) / 6.5)), turn = (at: V3): boolean => at[1] > 5.4;
      return { name: 'away', pace: 1.35, fov: 76, free: 1, way: (i) => {
        if (i < n) return [s.at[0] * (1 - (i + 1) / n) * 0.7, mix(s.at[1], 1.6, sat((i + 1) / Math.min(3, n))), s.at[2] + ((-9 - s.at[2]) * (i + 1)) / n]; const j = i - n;
        return j === 0 ? [k * 2.2, 4.4, -4.5] : j === 1 ? [k * 3.4, 7.4, -0.5] : j === 2 ? [0, 9.4, 1.6] : [-k * 2.4, 10.4, 0.6 - (j - 3) * 3.6];
      }, look: (_t, at) => (turn(at) ? CROSSING : [0, 5.6, at[2] + 17]) };
    }
    // Near the light already: off it, backwards, fast, till all sixteen bays are in the picture.
    if (s.at[2] < -27) return { name: 'pull', pace: 1.35, fov: 74, way: (i) => [mix(s.at[0], k * 1.4, sat((i + 1) / 3)) * (i % 2 ? 1 : 0.8), Math.min(9.6, Math.max(1.4, s.at[1]) + (i + 1) * 0.95), Math.min(2.5 + i * 0.05, s.at[2] + (i + 1) * 5.2)], look: () => CROSSING };
    // Straight at it, low, the bays going by; then up before it and round, to look back down on all of it.
    const n = Math.max(1, Math.round((s.at[2] + 25) / 6.5)), low = s.at[1] > 8 ? 2.2 : 1.5, up = (at: V3): number => sat((at[1] - 3.4) / 3) * sat((-14 - at[2]) / 6 + (at[1] > 9 ? 1 : 0));
    return { name: 'rush', pace: 1.35, fov: 76, free: up, way: (i) => {
      if (i < n) return [s.at[0] * (1 - (i + 1) / n) * 0.7, mix(s.at[1], low, sat((i + 1) / Math.min(3, n))), s.at[2] + ((-25 - s.at[2]) * (i + 1)) / n]; const j = i - n;
      return j === 0 ? [k * 2.4, 4.6, -30.5] : j === 1 ? [k * 3.2, 8.4, -33.5] : j === 2 ? [0, 11.4, -35] : [-k * 3, 12.8, -32 + (j - 3) * 4.4];
    }, look: (_t, at) => (up(at) > 0.5 ? [at[0] * -0.4, 3.5, at[2] + 17] : [0, 7.6, NAVE.z]) };
  },
  // Low, on the middle line, all of it in the picture and in the water.
  rest: { at: [0, 1.4, 1.2], look: [0, 7.9, NAVE.z], fov: 64 },
  keep: (at) => ({ at: CROSSING, k: 0.92 * sat((Math.hypot(at[0], at[2] - NAVE.z) - 4) / 9) }),
  leave(s) {
    const p: V3[] = [...(s.at[2] > OUT + 17 ? [[1.2, 2, OUT + 16] as V3] : []), [1.4, 2, OUT + 5.4], [-2.4, 2, OUT + 0.7], [-NAVE.x, 1.92, OUT], [-NAVE.back - 0.6, 1.86, OUT]];
    return { name: 'leave', pace: 1, fov: 64, way: (i) => (i < p.length ? p[i] : [-NAVE.back - 0.6 - (i - p.length + 1) * 3.2, 1.86, OUT]), look: (_t, at) => blend([-NAVE.back - 8, 1.9, OUT], [-4, 3, OUT], sat((at[2] - OUT - 7) / 7)) };
  },
  door: (p) => p[0] < -NAVE.back - 4,
};

// ── The tank (Baths) ──
/** Ways between things: points, and which of them see each other. */
interface Net { at: [number, number][]; to: [number, number][] }
/** The channels between the four towers, by their crossings. */
const SIDE = 14.2, CHANNELS: Net = {
  at: [[0, 0.4], [-SIDE, 0.2], [SIDE - 0.5, -3], [0, -17.5], [-SIDE, -17.5], [0, -21.5], [SIDE - 0.5, -21.5], [0, -36.4], [-SIDE, -36.4], [0, -38], [SIDE - 0.5, -38]],
  to: [[0, 1], [0, 2], [0, 3], [1, 4], [3, 4], [3, 5], [2, 6], [5, 6], [5, 7], [4, 8], [7, 8], [7, 9], [9, 10], [6, 10]],
};
const flat = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The nearest place on a line of points (closed or not): how far along it, how far off. */
function onLine(l: readonly (readonly [number, number])[], p: readonly [number, number], closed: boolean): { q: number; d: number } {
  let q = 0, best = { q: 0, d: 1e9 }; for (let i = 0; i < l.length - (closed ? 0 : 1); i++) { const a = l[i], b = l[(i + 1) % l.length], L = flat(a, b), t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))), d = flat(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); if (d < best.d - 1e-6) best = { q: q + t * L, d }; q += L; } return best;
}
/** The shortest way through a net, from one place to another: the crossings on it. */
function through(n: Net, from: [number, number], to: [number, number]): [number, number][] {
  const near = (p: [number, number]): [number, number] => { let b = n.to[0], d = 1e9; for (const e of n.to) { const k = onLine([n.at[e[0]], n.at[e[1]]], p, false).d; if (k < d - 1e-6) { d = k; b = e; } } return b; };
  const s = near(from), t = near(to), dist = n.at.map((a, i) => (s.includes(i) ? flat(a, from) : 1e9)), back = n.at.map(() => -1); if (s[0] === t[0] && s[1] === t[1]) return [];
  for (let k = 0; k < n.at.length; k++) for (const [a, b] of n.to) for (const [i, j] of [[a, b], [b, a]]) { const d = dist[i] + flat(n.at[i], n.at[j]); if (d < dist[j] - 1e-6) { dist[j] = d; back[j] = i; } }
  let at = t.reduce((a, b) => (dist[a] + flat(n.at[a], to) <= dist[b] + flat(n.at[b], to) ? a : b)); const out: [number, number][] = []; while (at >= 0) { out.unshift(n.at[at]); at = back[at]; } return out;
}
/** Rounds through the channels: about one tower, or in and out between them. */
const ROUNDS: [number, number][][] = [[0, 3, 4, 1], [0, 5, 6, 2], [3, 7, 8, 4], [5, 9, 10, 6], [3, 4, 8, 7, 5, 6, 2, 0], [3, 9, 10, 6, 5, 3, 4, 1, 0]].map((l) => l.map((i) => CHANNELS.at[i]));
/** Along one of the rounds that pass by here, the way it is going, for ever. */
interface Round { (q: number): [number, number]; /** What lies ahead of a place on it: round the next corner already, and rather the towers than the walls. */ view(at: V3, up: number, far?: number): V3 }
function round(s: Start, long: boolean): Round {
  const p: [number, number] = [s.at[0], s.at[2]], all = ROUNDS.map((l, i) => ({ l, i, ...onLine(l, p, true) })), near = Math.min(...all.map((r) => r.d)), ok = all.filter((r) => r.d < near + 0.8), good = ok.filter((r) => long === r.i > 3), c = good.length ? good : ok, r = c[Math.min(c.length - 1, Math.floor(s.rand() * c.length))];
  const L = r.l.reduce((a, b, i) => a + flat(b, r.l[(i + 1) % r.l.length]), 0), at = (q: number): [number, number] => { let u = ((q % L) + L) % L; for (let i = 0; ; i = (i + 1) % r.l.length) { const a = r.l[i], b = r.l[(i + 1) % r.l.length], d = flat(a, b); if (u <= d) return [mix(a[0], b[0], u / d), mix(a[1], b[1], u / d)]; u -= d; } };
  const a = at(r.q - 0.5), b = at(r.q + 0.5), k = (b[0] - a[0]) * s.dir[0] + (b[1] - a[1]) * s.dir[2] >= 0 ? 1 : -1;
  return Object.assign((q: number) => at(r.q + k * q), { view: (e: V3, up: number, far = 20): V3 => { const p = at(onLine(r.l, [e[0], e[2]], true).q + k * far), c = [e[0] * 0.2, -19.5] as const, w = 0.10 + 0.58 * sat((Math.abs(p[1] + 19.5) - 7) / 9); return [mix(p[0], c[0], w), e[1] + up, mix(p[1], c[1], w)]; } });
}
/** Over the towers' tops there is room to go anywhere. */
const OVER = TANK.top + 1.35, WET = 1.55;
/** The height of a low move's step i: from over the towers first out over a channel, then down it, never across a tower's edge. */
const down = (s: Start, i: number, y: number): number => (s.at[1] < OVER - 1.5 || i > 2 ? y : Math.max(y, [OVER + 0.3, 8.6, 4.4][i]));
export const TANK_FLIGHT: FlightRoom = {
  inside(p) {
    let x = Math.min(TANK.x - 3.1, Math.max(-TANK.x + 1.7, p[0])), z = Math.min(4.6, Math.max(TANK.z0 + 3.2, p[2])), y = Math.min(TANK.high - 1.5 - 0.9, Math.max(mix(0.75, 1.8, sat((z - 1.6) / 2)), p[1]));
    if (y < OVER) for (const b of TANK.blocks) {
      const l = x - (b[0] - WET), r = b[2] + WET - x, n = z - (b[1] - WET), f = b[3] + WET - z; if (Math.min(l, r, n, f) <= 0) continue;
      const u = OVER - y, m = Math.min(l, r, n, f, u); if (m === u) y = OVER; else if (m === l) x -= l; else if (m === r) x += r; else if (m === n) z -= n; else z += f;
    }
    return [x, y, z];
  },
  start: { at: [0, TANK.floor + 1.5, TANK.z1 + 1.5 + PASS.long - 2.6], dir: [0, 0, -1] },
  arrive: () => ({ name: 'arrive', pace: 1, fov: 66, way: (i) => [0.4 * Math.sin(i * 0.8), i < 2 ? 1.88 : 1.4, TANK.z1 - 1 - i * 4], look: (t) => blend([0, 3, -30], [0, 5.6, -30], sat((t - 1.5) / 5)) }),
  arrived: (p) => p[2] < 0.6,
  calm: [
    // A hand above the black water, from channel to channel.
    (s) => { const l = round(s, true); return { name: 'float', pace: 0.85, fov: 66, way: (i) => { const p = l((i + 1) * 4); return [p[0], down(s, i, 1.05 + 0.3 * Math.sin(i * 0.7)), p[1]]; }, look: (_t, at) => l.view(at, 2) }; },
    // The same, looking up along the slabs to the light in the roof.
    (s) => { const l = round(s, true); return { name: 'gaze', pace: 0.8, fov: 76, way: (i) => { const p = l((i + 1) * 4); return [p[0], down(s, i, 1.6 + 0.4 * Math.sin(i * 0.5)), p[1]]; }, look: (t, at) => l.view(at, mix(2.5, 8, sat((t - 2) / 5) * sat((14 - t) / 4))) }; },
    // Up out of the channels and over the roofs of the towers.
    (s) => { const l = round(s, false); return { name: 'aloft', pace: 1.05, fov: 72, way: (i) => { const p = l((i + 1) * 4), k = sat((i + 1) / 5); return [p[0] * mix(1, 0.75, sat((i - 5) / 3)), s.at[1] + (14.3 - s.at[1]) * k, p[1]]; }, look: (t, at) => blend(l.view(at, 1.5), [0, 1, -20], sat((t - 3) / 5)) }; },
  ],
  groove: [
    // In and out between the towers, quick, the lit gaps going by on both sides.
    (s) => { const l = round(s, true); return { name: 'weave', pace: 1.4, fov: 76, way: (i) => { const p = l((i + 1) * 4); return [p[0], down(s, i, 2.6 + 1.1 * Math.sin(i * 0.55)), p[1]]; }, look: (_t, at) => l.view(at, 1.8) }; },
    // Round one tower, up its whole height in a screw; or down it.
    (s) => { const l = round(s, false), up = s.at[1] < 7; return { name: up ? 'screw' : 'sink', pace: 1.3, fov: 72, way: (i) => { const p = l((i + 1) * 4); return [p[0], up ? Math.min(13.6, s.at[1] + (i + 1) * 1.1) : Math.max(1.3, s.at[1] - (i + 1) * 1.3), p[1]]; }, look: (_t, at) => l.view(at, up ? -0.8 : 1.5, 18) }; },
    // Half way up, level with the gaps.
    (s) => { const l = round(s, true), y = s.at[1] < 5 ? 7.2 : 4.5; return { name: 'level', pace: 1.25, fov: 72, way: (i) => { const p = l((i + 1) * 4); return [p[0], down(s, i, mix(s.at[1], y, sat((i + 1) / 4))), p[1]]; }, look: (_t, at) => l.view(at, 0.4) }; },
    // Low, a hand above the water, everything twice.
    (s) => { const l = round(s, true); return { name: 'skim', pace: 1.4, fov: 74, way: (i) => { const p = l((i + 1) * 4); return [p[0], down(s, i, 0.95 + 0.2 * Math.sin(i * 0.9)), p[1]]; }, look: (_t, at) => l.view(at, 2.4) }; },
  ],
  // Back down the middle channel, away from what it looks at; over the towers, back and up; from a side channel, on to the middle.
  wind(s) {
    if (s.at[1] > OVER - 1) { const k = s.look[2] < 0 ? 1 : -1; return { name: 'wind-high', pace: 1, fov: 64, way: (i) => { const q = 0.76 ** (i + 1); return [s.at[0] * q, mix(14.6, s.at[1], q), (k > 0 ? 3 : -37) + (s.at[2] - (k > 0 ? 3 : -37)) * q]; }, look: () => [0, 3, -19 - k * 4] }; }
    if (Math.abs(s.at[0]) < 2.4) { const k = s.look[2] < 0 ? 1 : -1, e = k > 0 ? 2.6 : -37.6; return { name: 'wind', pace: 1, fov: 60, way: (i) => { const q = 0.74 ** (i + 1); return [s.at[0] * q, mix(1.5, s.at[1], q), e + (s.at[2] - e) * q + 0.02 * i * k]; }, look: (_t, at) => [0, 5.4, at[2] - 24 * k] }; }
    const l = round(s, true); return { name: 'wind-round', pace: 1, fov: 64, way: (i) => { const p = l((i + 1) * 3); return [p[0], down(s, i, mix(s.at[1], 1.6, sat((i + 1) / 4))), p[1]]; }, look: (_t, at) => l.view(at, 3.2) };
  },
  drop(s) {
    const k = s.rand() < 0.5 ? -1 : 1, w = s.look[2] < 0 ? -1 : 1;
    // Over the towers: down between them, and off along the water.
    if (s.at[1] > OVER - 2) {
      const z = Math.min(-8, Math.max(-31, s.at[2])), v = z < -19.5 ? 1 : -1, l = round({ ...s, at: [0, 2, z + v * 9], dir: [0, 0, v] }, true);
      return { name: 'dive', pace: 1.35, fov: 78, way: (i) => { if (i < 3) return [s.at[0] * [0.35, 0.03, 0][i], [12.9, 7, 2.2][i], z + v * [2.5, 6, 9][i]]; const p = l((i - 2) * 5); return [p[0], 1.35 + 0.35 * Math.min(i - 3, 6), p[1]]; }, look: (t, at) => blend([0, 0, at[2] + v * 13], l.view(at, 3.2), sat((t - 1.2) / 1.6)) };
    }
    // In the middle: down it between all four, low; at its end up, over, and there they all are from above.
    if (Math.abs(s.at[0]) < 2.6) {
      const end = w < 0 ? -33 : -4, n = Math.max(1, Math.round(((end - s.at[2]) * w) / 6)), far = (end - s.at[2]) * w > 4;
      return { name: 'run', pace: 1.35, fov: 78, way: (i) => {
        if (far && i < n) return [s.at[0] * (1 - (i + 1) / n), mix(s.at[1], 1.5, sat((i + 1) / 2)) + (i === n - 1 ? 7 : i === n - 2 ? 2.6 : 0), s.at[2] + ((end - s.at[2]) * (i + 1)) / n]; const j = far ? i - n : i;
        return j === 0 ? [k * 0.8, 12, end + w * 2.6] : j === 1 ? [k * 3, 13.6, end + w * 2.4] : j === 2 ? [k * 5.5, 14.3, end - w * 0.5] : [k * (5.5 - (j - 2) * 1.6), 14.5, end - w * (0.5 + (j - 2) * 4.6)];
      }, look: (_t, at) => (at[1] > 4 || (end - at[2]) * w < 12 ? [at[0] * -0.5, 0, at[2] - w * 13] : [0, 4.6, at[2] + w * 16]) };
    }
    // In a side channel: straight up beside a tower, gap after gap, out over its top.
    const l = round(s, false); return { name: 'rise', pace: 1.35, fov: 76, way: (i) => { const p = l((i + 1) * 3.2), q = sat((i - 5) / 3); return [p[0] * (1 - 0.6 * q), Math.min(14.4, s.at[1] + (i + 1) * 2.6), p[1]]; }, look: (_t, at) => (at[1] < 9 ? l.view(at, 3) : [0, 1, -19.5]) };
  },
  // Just inside, low, on the middle channel: two towers near, two far, the lit wall at the end between them.
  rest: { at: [-0.9, 1.9, 4], look: [0.4, 6.4, -30], fov: 72, way: (s) => through(CHANNELS, [s.at[0], s.at[2]], [0, 0.4]).concat([[0, 0.4]]).map(([x, z], i, a) => [x, i === a.length - 1 ? 1.8 : Math.max(1.8, mix(s.at[1], 1.8, sat((i + 1) / 2))), z] as V3) },
  keep: () => ({ at: [0, 5, -20], k: 0 }),
  leave(s) {
    const p: V3[] = [...through(CHANNELS, [s.at[0], s.at[2]], [0, -38]).map(([x, z], i): V3 => [x, Math.max(1.8, mix(s.at[1], 1.8, sat((i + 1) / 2))), z]), [0, 1.9, -39.4], [0, 1.9, TANK.z0 - 0.6]];
    return { name: 'leave', pace: 1, fov: 66, way: (i) => (i < p.length ? p[i] : [0, 1.9, TANK.z0 - 0.6 - (i - p.length + 1) * 3.2]), look: (_t, at, dir) => (Math.abs(at[0]) < 2 && at[1] < 6 ? [0, 1.9, TANK.z0 - 8] : ahead(at, dir, 10, at[1] + 0.6)) };
  },
  door: (p) => p[2] < TANK.z0 - 4,
};

// ── The valley (Atrium) ──
const VZ0 = VALLEY.z0 + 4.6, VZ1 = 3.6, VTOP = VALLEY.high - 1.7 - 1.5, SLIT_: V3 = [0, 12.5, VALLEY.z0];
/** How far off the middle there is room at a height. */
const wide = (y: number): number => (y < 4.6 ? VALLEY.x - VALLEY.lip - 1.55 : VALLEY.x - VALLEY.lip - 1.55 + ((y - 4.6) / VALLEY.up) * VALLEY.back);
/** A bird's way down the valley: from side to side, high on the slopes and low over the water. `n`: metres from one side to the other. */
const swoops = (s: Start, n: number, low: number, high: number): ((i: number) => V3) => {
  const l = laps(s, 2, VZ0 + 6, VZ1 - 6), k = s.at[0] < 0 ? -1 : 1; return (i) => { const q = (i + 1) * 5, p = l(q), a = (q / n) * Math.PI, y = low + (high - low) * (0.5 - 0.5 * Math.cos(2 * a)), x = k * Math.sin(a) * (wide(y) - 0.6); return [x, mix(s.at[1], y, sat((i + 1) / 3)), p.z]; };
};
/** Which way it looks along the valley: the way it goes; before the far wall it looks round already, back over all of it. */
const onward = (at: V3, dir: V3): number => (at[2] < -45 ? 1 : Math.sign(dir[2] || -1));
export const VALLEY_FLIGHT: FlightRoom = {
  inside(p) {
    const y0 = Math.min(VTOP, p[1]), z = Math.min(VALLEY.z1 - VALLEY.x + wide(Math.max(y0, 0)), Math.max(VZ0, p[2])), ends = Math.max(sat((z - 1.4) / 2.2), sat((-54.4 - z) / 2.2)), x0 = Math.min(wide(Math.max(y0, 0)), Math.max(-wide(Math.max(y0, 0)), p[0])), y = Math.max(y0, mix(0.75, 2.35, Math.max(ends, sat((Math.abs(x0) - 4.6) / 1.8))));
    const w = wide(y); return [Math.min(w, Math.max(-w, x0)), y, z];
  },
  start: { at: [0, VALLEY.y + 1.42, VALLEY.z1 + VALLEY.back + PASS.long - 2.4], dir: [0, 0, -1] },
  arrive: () => ({ name: 'arrive', pace: 1, fov: 68, way: (i) => [0.5 * Math.sin(Math.max(0, i - 1) * 0.8), i < 2 ? 2.32 : 2.1, VALLEY.z1 + 0.6 - i * 4.4], look: (t) => blend([0, 4, -50], [0, 8.4, -50], sat((t - 1.5) / 5)) }),
  arrived: (p) => p[2] < 0,
  calm: [
    // Low over the water, the terraces rising on both sides like a landscape.
    (s) => { const l = laps(s, 2.6, VZ0 + 12, VZ1 - 6); return { name: 'float', pace: 0.9, fov: 68, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.1 + 0.35 * Math.sin(i * 0.6), p.z]; }, look: (_t, at, dir) => [at[0] * -0.3, 5.6, at[2] + 24 * onward(at, dir) * sat(Math.abs(dir[2]) * 1.5)] }; },
    // Up from the water to the light in the roof.
    (s) => { const l = laps(s, 3, VZ0 + 12, VZ1 - 8); return { name: 'gaze', pace: 0.85, fov: 78, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.9 + 0.5 * Math.sin(i * 0.5), p.z]; }, look: (t, at, dir) => { const w = onward(at, dir); return blend([0, 6, at[2] + 24 * w], [0, VALLEY.high, at[2] + 15 * w], sat((t - 2) / 5) * sat((14 - t) / 4)); } }; },
    // High under the beams, the whole of it below.
    (s) => { const l = laps(s, 6, VZ0 + 14, VZ1 - 10); return { name: 'aloft', pace: 1.1, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, s.at[1] + (18.4 - s.at[1]) * sat((i + 1) / 6), p.z]; }, look: (t, at, dir) => { const w = onward(at, dir); return blend([0, at[1] + 1, at[2] + 22 * w], [at[0] * -0.4, 3, at[2] + 24 * w], sat((t - 2) / 5)); } }; },
  ],
  groove: [
    // Like a bird: over the water, up one side, across, up the other.
    (s) => { const w = swoops(s, 34, 3.2, 10.5); return { name: 'swoop', pace: 1.5, fov: 74, way: w, look: (_t, at, dir) => [at[0] * 0.1 + dir[0] * 9, 0.62 * at[1] + 1.6, at[2] + 19 * onward(at, dir)] }; },
    // Along one of the terraces, close by its edge, the other side of the valley across from it.
    (s) => { const y = s.at[1] > 9 ? 6.6 : 12.4, l = laps(s, wide(y) - 0.3, VZ0 + 18, VZ1 - 13); return { name: 'edge', pace: 1.4, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, mix(s.at[1], y, sat((i + 1) / 4)), p.z]; }, look: (_t, at, dir) => [at[0] - Math.sign(at[0] || 1) * 11, at[1] - 2.2, at[2] + 17 * onward(at, dir)] }; },
    // A hand above the water, quick.
    (s) => { const l = laps(s, 2.2, VZ0 + 10, VZ1 - 5); return { name: 'skim', pace: 1.5, fov: 76, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 0.95 + 0.2 * Math.sin(i * 0.9), p.z]; }, look: (_t, at, dir) => [at[0] * -0.4, 6, at[2] + 22 * onward(at, dir) * sat(Math.abs(dir[2]) * 1.5)] }; },
    // Up its whole height, or down, in long turns.
    (s) => { const l = laps(s, 5, VZ0 + 14, VZ1 - 9), up = s.at[1] < 9; return { name: up ? 'climb' : 'sink', pace: 1.4, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, up ? Math.min(19, s.at[1] + (i + 1) * 2) : Math.max(1.4, s.at[1] - (i + 1) * 2.2), p.z]; }, look: (_t, at, dir) => [at[0] * -0.5, up ? at[1] * 0.45 + 2 : at[1] * 0.4 + 4, at[2] + 20 * onward(at, dir)] }; },
  ],
  // Back along the middle from what it looks at, low; or if it is high up, higher.
  wind(s) {
    const k = s.look[2] < 0 ? 1 : -1, e = k > 0 ? 1.2 : -55, high = s.at[1] > 10;
    return { name: high ? 'wind-high' : 'wind', pace: 1, fov: 62, way: (i) => { const q = 0.74 ** (i + 1); return [s.at[0] * q, mix(high ? 18.6 : 1.5, s.at[1], q), e + (s.at[2] - e) * q + 0.02 * i * k]; }, look: (_t, at) => [0, high ? 4 : 7.4, at[2] - 26 * k] };
  },
  drop(s) {
    const k = s.rand() < 0.5 ? -1 : 1, w = s.look[2] < 0 ? -1 : 1, end = w < 0 ? -44 : -14, left = (end - s.at[2]) * w;
    // High up: down one side in a long curve, along the water, and away.
    if (s.at[1] > 10) return { name: 'dive', pace: 1.4, fov: 80, way: (i) => { const y = [12.6, 5.6, 1.7, 1.25][i] ?? Math.min(9, 1.3 + (i - 3) * 1.5), l = left > 8 ? w : -w, z = Math.min(-2, Math.max(-57, s.at[2] + l * (i + 1) * 5.4)); return [i < 4 ? k * [6.5, 5, 1.6, 0][i] : k * -1 * Math.min(6, (i - 3) * 2), y, z]; }, look: (t, at, dir) => blend([0, 0, at[2] + 15 * onward(at, dir)], [at[0] * -0.3, 6.5, at[2] + 22 * onward(at, dir)], sat((t - 0.8) / 2)) };
    // Low: down the middle with the lines, up one slope, and round over the top of it all.
    const n = Math.max(1, Math.round(left / 6.5));
    return { name: 'rush', pace: 1.4, fov: 80, way: (i) => {
      if (left > 6 && i < n) return [s.at[0] * (1 - (i + 1) / n), mix(s.at[1], 1.5, sat((i + 1) / 2)) + (i === n - 1 ? 1.4 : 0), s.at[2] + ((end - s.at[2]) * (i + 1)) / n]; const j = left > 6 ? i - n : i;
      return j === 0 ? [k * 4.5, 7, end + w * 4.5] : j === 1 ? [k * 9.5, 12.4, end + w * 6.5] : j === 2 ? [k * 8, 17, end + w * 3] : [k * (8 - (j - 2) * 3.2), Math.max(17, 18.4 - 0.1 * j), end - w * (j - 2) * 5];
    }, look: (_t, at) => (at[1] > 9 ? [at[0] * -0.3, 2, at[2] - w * 20] : [0, 6.4, at[2] + w * 22]) };
  },
  // Low at the near end, on the middle line: both slopes, the slit of light at the far end, all of it again in the water.
  rest: { at: [0, 2.5, 4.6], look: [0, 9.2, -50], fov: 72 },
  keep: () => ({ at: SLIT_, k: 0 }),
  leave(s) {
    const n = Math.max(1, Math.ceil((s.at[2] + 46) / 7)), z = Math.min(s.at[2], -46);
    return { name: 'leave', pace: 1, fov: 66, way: (i) => (i < n ? [s.at[0] * (1 - (i + 1) / n) ** 1.5, mix(s.at[1], 2.6, sat((i + 1) / n)), s.at[2] + ((z - 2 - s.at[2]) * (i + 1)) / n] : [0, 2.42, z - 2 - (i - n + 1) * 4.2]), look: (t, at) => blend([at[0] * 0.3, Math.max(3, at[1] * 0.6), at[2] - 16], [0, 2.4, VALLEY.z0 - 8], sat((t - 1) / 3)) };
  },
  door: (p) => p[2] < VALLEY.z0 - 4,
};

// ── The arches (Portals) ──
/** The way through is half a tube: how wide; where it may begin and end; what it all leads to. */
const TUBE = RINGS.r - 1.55, AZ0 = RINGS.z0 + 4.2, AZ1 = 9.6, DISC: V3 = [0, 4.4, RINGS.z0];
/** Ahead, the way it goes: nearly the middle line, `y` up, wherever it is itself. Past the last arches it looks round, back through them all, before it turns. */
const along = (at: V3, dir: V3, y: number, d = 24): V3 => [at[0] * 0.25, y, at[2] + d * (at[2] < -60 ? 1 : at[2] > -2.5 ? -1 : Math.sign(dir[2] || -1) * sat(Math.abs(dir[2]) * 1.6))];
export const RINGS_FLIGHT: FlightRoom = {
  inside(p) {
    const z = Math.min(AZ1, Math.max(AZ0, p[2])), low = mix(0.8, 1.9, Math.max(sat((z - 7.4) / 2.2), sat((-72 - z) / 2.2))), y = Math.min(TUBE, Math.max(low, p[1])), w = Math.sqrt(Math.max(0, TUBE * TUBE - y * y));
    return [Math.min(w, Math.max(-w, p[0])), y, z];
  },
  start: { at: [0, RINGS.floor + 1.5, RINGS.z1 + 1.5 + PASS.long - 2.6], dir: [0, 0, -1] },
  // Out of the passage: circle within circle, all the way down.
  arrive: () => ({ name: 'arrive', pace: 1, fov: 70, way: (i) => [0.4 * Math.sin(i * 0.8), i < 1 ? 1.92 : i < 2 ? 1.75 : 1.5, RINGS.z1 - 1 - i * 4], look: (t) => blend([0, 2.4, RINGS.z0], DISC, sat((t - 1.5) / 5)) }),
  arrived: (p) => p[2] < 3.5,
  calm: [
    // Along the line where the arches meet their pictures in the water.
    (s) => { const l = laps(s, 1.7, AZ0 + 8, 4); return { name: 'float', pace: 0.95, fov: 68, way: (i) => { const p = l((i + 1) * PACES); return [p.x * (1 + 0.6 * Math.sin(i * 0.4)), 1.15 + 0.35 * Math.sin(i * 0.6), p.z]; }, look: (_t, at, dir) => along(at, dir, 2.6) }; },
    // The same, looking up as the crowns go over.
    (s) => { const l = laps(s, 2.4, AZ0 + 9, 3); return { name: 'gaze', pace: 0.9, fov: 78, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1.7 + 0.5 * Math.sin(i * 0.5), p.z]; }, look: (t, at, dir) => along(at, dir, mix(3, 15, sat((t - 2) / 5) * sat((14 - t) / 4))) }; },
    // Close under the crowns, the circles' other halves below.
    (s) => { const l = laps(s, 2, AZ0 + 9, 2); return { name: 'aloft', pace: 1, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [p.x, mix(s.at[1], 6.6, sat((i + 1) / 5)), p.z]; }, look: (t, at, dir) => along(at, dir, mix(4.4, 0.6, sat((t - 3) / 5))) }; },
  ],
  groove: [
    // Round the inside of it like a rider on a wall of death: up one side, over, down the other, arch after arch.
    (s) => { const l = laps(s, 0.6, AZ0 + 7, 5), k = s.at[0] < 0 ? -1 : 1, a0 = Math.atan2(Math.max(0.9, s.at[1]), Math.abs(s.at[0]) + 0.5); return { name: 'round', pace: 1.45, fov: 76, way: (i) => { const p = l((i + 1) * 4.5), h = Math.PI / 2 - 0.17, a = 0.17 + h - h * Math.cos(Math.min(a0, h) * 0.8 + (i + 1) * 0.42), r = mix(3, TUBE - 0.5, sat((i + 1) / 4)); return [k * r * Math.cos(a), Math.max(1, r * Math.sin(a)), p.z]; }, look: (_t, at, dir) => along(at, dir, 3, 21) }; },
    // A hand above the water, quick.
    (s) => { const l = laps(s, 1.8, AZ0 + 8, 5); return { name: 'skim', pace: 1.55, fov: 78, way: (i) => { const p = l((i + 1) * PACES); return [p.x, 1 + 0.15 * Math.sin(i * 0.9), p.z]; }, look: (_t, at, dir) => along(at, dir, 3) }; },
    // From side to side through them, each arch at another angle.
    (s) => { const l = laps(s, 1, AZ0 + 8, 4), k = s.at[0] < 0 ? -1 : 1; return { name: 'weave', pace: 1.4, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [k * 5.2 * Math.cos((i + 1) * 0.5) * sat((i + 1) / 3), 2.6 + 0.9 * Math.sin(i * 0.5), p.z]; }, look: (_t, at, dir) => [at[0] * -0.5, 3.4, along(at, dir, 0, 22)[2]] }; },
    // Up from the water to the crowns, or down.
    (s) => { const l = laps(s, 2.6, AZ0 + 9, 3), up = s.at[1] < 4; return { name: up ? 'climb' : 'sink', pace: 1.35, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [p.x, up ? Math.min(6.6, s.at[1] + (i + 1) * 0.9) : Math.max(1.1, s.at[1] - (i + 1) * 0.9), p.z]; }, look: (_t, at, dir) => along(at, dir, up ? 2 : 4) }; },
  ],
  // Back along the axis, slower and slower: ring after ring comes in from the edge of the picture.
  wind(s) {
    const k = s.look[2] < 0 ? 1 : -1, e = k > 0 ? 7 : -72; return { name: 'wind', pace: 1, fov: 60, way: (i) => { const q = 0.78 ** (i + 1); return [s.at[0] * q, mix(2, s.at[1], q), e + (s.at[2] - e) * q + 0.02 * i * k]; }, look: (_t, at) => [0, 3.6, at[2] - 30 * k] };
  },
  drop(s) {
    const w = s.look[2] < 0 ? -1 : 1, end = w < 0 ? -62 : -4, left = (end - s.at[2]) * w, k = s.rand() < 0.5 ? -1 : 1;
    // Not much of it left ahead: backwards through them, fast, each arch bursting in from all round.
    if (left < 24) { const to = w < 0 ? 4 : -70; return { name: 'pull', pace: 1.5, fov: 82, way: (i) => { const z = s.at[2] - w * (i + 1) * 5.5, over = (z - to) * -w; return [mix(s.at[0], k * 1.6 * Math.sin(i * 0.5), sat((i + 1) / 3)), mix(s.at[1], 3.2, sat((i + 1) / 3)), over > 0 ? to - w * 0.06 * i : z]; }, look: (_t, at) => [0, 3.4, at[2] + w * 26] }; }
    // Straight through all of them, down the middle; up under the last ones, and round.
    const n = Math.max(1, Math.round(left / 6.5));
    return { name: 'rush', pace: 1.55, fov: 84, way: (i) => {
      if (i < n) return [s.at[0] * (1 - (i + 1) / n) ** 2 + k * 1.1 * Math.sin((i + 1) * 0.8) * sat(i / 3), mix(s.at[1], 1.7, sat((i + 1) / 2)) + 1.6 * sat((i - n + 4) / 4), end + w * left * -(1 - (i + 1) / n)]; const j = i - n;
      return j === 0 ? [k * 2.2, 4.6, end + w * 5] : j === 1 ? [k * 0.6, 5.6, end + w * 7.6] : j === 2 ? [-k * 2.2, 5.8, end + w * 5] : [-k * 2, 5.6, end - w * (j - 2) * 5];
    }, look: (_t, at, dir) => along(at, dir, 3, 26) };
  },
  // Over the water before the first arch, on the axis: circles in circles, as far as there are any.
  rest: { at: [0, 1.95, 9.1], look: [0, 4.7, RINGS.z0], fov: 74 },
  keep: () => ({ at: DISC, k: 0 }),
  leave(s) {
    const z = Math.min(s.at[2] - 3, -62), n = Math.max(1, Math.ceil((s.at[2] - z) / 7));
    return { name: 'leave', pace: 1, fov: 68, way: (i) => (i < n ? [s.at[0] * (1 - (i + 1) / n) ** 1.5, mix(s.at[1], 2, sat((i + 1) / n)), s.at[2] + ((z - s.at[2]) * (i + 1)) / n] : [0, 1.93, z - (i - n + 1) * 4.2]), look: (t, at) => blend([0, 3.4, at[2] - 20], [0, 1.95, RINGS.z0 - 8], sat((t - 1) / 3)) };
  },
  door: (p) => p[2] < RINGS.z0 - 4,
};

// ── The great stair (Stair) ──
const STEEP = ASCENT.h / ASCENT.d, TOPY = ASCENT.per * ASCENT.n * ASCENT.h, SZT = -ASCENT.per * ASCENT.n * ASCENT.d, SZ0 = SZT - ASCENT.land, HALF = ASCENT.x - 1.7, GATE: V3 = [0, TOPY + 5.2, SZ0];
/** The height of the water, the steps or the landing at z; a height over that. */
const floorAt = (z: number): number => (z > 0 ? 0 : Math.min(TOPY, 0.17 - z * STEEP)), over = (z: number, h: number): number => floorAt(z) + h;
/** What it looks at: going up, the door of light, and up the flight before it; going down, the steps running into the water; near that it looks round, back up all of it (it turns where the slots go by: by the water and on the landing the walls are bare). `up`: how far over the steps, d m ahead. */
const flight = (at: V3, dir: V3, d: number, up: number): V3 => { const w = at[2] > -17 ? -1 : at[2] < -36 ? 1 : Math.sign(dir[2] || -1) * sat(Math.abs(dir[2]) * 1.8), z = at[2] + d * w; return w < 0 ? blend([at[0] * 0.2, over(z, up), z], [0, GATE[1], SZ0], 0.62) : [at[0] * 0.2, over(z, up * 0.7), z]; };
export const ASCENT_FLIGHT: FlightRoom = {
  inside(p) {
    const z = Math.min(9.9, Math.max(-48.4, p[2])), low = over(z, mix(0.8, 1.55, Math.max(sat((1.8 - z) / 2), sat((z - 8.2) / 1.7)))), high = 10.4 + Math.min(-SZT, Math.max(0, -z)) * STEEP;
    return [Math.min(HALF, Math.max(-HALF, p[0])), Math.min(high, Math.max(low, p[1])), z];
  },
  start: { at: [0, ASCENT.floor + 1.5, ASCENT.z1 + 1.5 + PASS.long - 2.6], dir: [0, 0, -1] },
  // Out of the passage over the water; the light at the top of it all from the first step.
  arrive: () => ({ name: 'arrive', pace: 1, fov: 64, way: (i) => [0.4 * Math.sin(i * 0.8), i < 1 ? 1.92 : i < 2 ? 1.75 : i < 4 ? 1.5 : over(ASCENT.z1 - 1 - i * 4, 1.8), ASCENT.z1 - 1 - i * 4], look: (t) => blend([0, 4, -20], [0, GATE[1] - 5, SZ0], sat((t - 1.5) / 5)) }),
  arrived: (p) => p[2] < 7,
  calm: [
    // Slowly up over the steps, or down them, the height of someone walking.
    (s) => { const l = laps(s, 2.2, SZT - 0.6, 5.4); return { name: 'float', pace: 0.95, fov: 64, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, 1.75 + 0.3 * Math.sin(i * 0.6)), p.z]; }, look: (_t, at, dir) => flight(at, dir, 16, 2.4) }; },
    // The same, looking up the slots into the dark.
    (s) => { const l = laps(s, 2.6, SZT - 0.4, 5); return { name: 'gaze', pace: 0.9, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, 2 + 0.4 * Math.sin(i * 0.5)), p.z]; }, look: (t, at, dir) => flight(at, dir, 14, mix(2.6, 9, sat((t - 2) / 5) * sat((14 - t) / 4))) }; },
    // High over it, close under the ceiling, all ninety-six steps below.
    (s) => { const l = laps(s, 2.8, SZT, 3.6), h0 = s.at[1] - floorAt(s.at[2]); return { name: 'aloft', pace: 1.05, fov: 70, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, mix(h0, 8, sat((i + 1) / 5))), p.z]; }, look: (t, at, dir) => flight(at, dir, 17, mix(4, 0.4, sat((t - 2) / 5))) }; },
  ],
  groove: [
    // Up the steps, quick and low, as if running.
    (s) => { const l = laps(s, 1.9, SZT - 1, 6); return { name: 'run', pace: 1.5, fov: 74, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, 1.6), p.z]; }, look: (_t, at, dir) => flight(at, dir, 15, 2.2) }; },
    // Along one wall, its slots going by.
    (s) => { const l = laps(s, HALF - 0.4, -38, 3); return { name: 'wall', pace: 1.35, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, 3.2 + 0.8 * Math.sin(i * 0.5)), p.z]; }, look: (_t, at, dir) => { const q = flight(at, dir, 13, 3.6); return [-at[0] * 0.75, q[1], q[2]]; } }; },
    // From wall to wall, over the light on the steps.
    (s) => { const l = laps(s, 1, SZT - 1, 5), k = s.at[0] < 0 ? -1 : 1; return { name: 'weave', pace: 1.4, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [k * 5 * Math.cos((i + 1) * 0.48) * sat((i + 1) / 3), over(p.z, 3.4 + 1.2 * Math.sin(i * 0.48)), p.z]; }, look: (_t, at, dir) => { const q = flight(at, dir, 16, 2.4); return [at[0] * -0.35, q[1], q[2]]; } }; },
    // From the steps up under the ceiling, or down to them.
    (s) => { const l = laps(s, 2.6, SZT - 0.4, 4), h0 = s.at[1] - floorAt(s.at[2]), up = h0 < 4.5; return { name: up ? 'climb' : 'sink', pace: 1.35, fov: 72, way: (i) => { const p = l((i + 1) * PACES); return [p.x, over(p.z, up ? Math.min(8.4, h0 + (i + 1) * 1.2) : Math.max(1.7, h0 - (i + 1) * 1.2)), p.z]; }, look: (_t, at, dir) => flight(at, dir, 16, up ? 1.4 : 3) }; },
  ],
  // Looking up: back down to the water, the whole flight before it. Looking down: back up to the door.
  wind(s) {
    const k = s.look[2] < 0 || s.at[2] > -15 ? 1 : -1, e = k > 0 ? 8.6 : -47.6, h0 = s.at[1] - floorAt(s.at[2]);
    return { name: k > 0 ? 'wind' : 'wind-top', pace: 1, fov: 60, way: (i) => { const q = 0.77 ** (i + 1), z = e + (s.at[2] - e) * q + 0.02 * i * k; return [s.at[0] * q, over(z, mix(k > 0 ? 1.6 : 2.6, h0, q)), z]; }, look: (_t, at) => (k > 0 ? [0, 13.5, SZ0] : [0, over(at[2] + 24, 1), at[2] + 24]) };
  },
  drop(s) {
    const w = s.look[2] < 0 ? -1 : 1, k = s.rand() < 0.5 ? -1 : 1, h0 = s.at[1] - floorAt(s.at[2]);
    if (w < 0 && s.at[2] > -19) {
      // Up all of it, along the light; before the door up, and round, to look back down.
      const n = Math.max(1, Math.round((s.at[2] + 38) / 6.2)), high = (at: V3): boolean => at[2] < -35.5; // (Round while the slots go by: on the landing the walls are bare.)
      return { name: 'rush', pace: 1.5, fov: 80, way: (i) => {
        if (i < n) { const z = s.at[2] + ((-38 - s.at[2]) * (i + 1)) / n; return [s.at[0] * (1 - (i + 1) / n) + k * 0.9 * sat(i / 3), over(z, mix(h0, 1.75, sat((i + 1) / 2))), z]; } const j = i - n;
        return j === 0 ? [k * 2.6, TOPY + 3.4, -43.6] : j === 1 ? [k * 2.4, TOPY + 6.4, -47] : j === 2 ? [-k * 1.2, TOPY + 8, -47.4] : (() => { const z = -43 + (j - 3) * 4.6; return [-k * 2.4, over(z, Math.max(5.5, 8.6 - (j - 3) * 0.5)), z] as V3; })();
      }, look: (_t, at) => (high(at) ? [0, over(at[2] + 24, 0.4), at[2] + 24] : [0, GATE[1] - 1, SZ0]) };
    }
    if (w > 0 && s.at[2] < -20) {
      // Down it like a wave, out over the water, and up again.
      const n = Math.max(1, Math.round((1 - s.at[2]) / 6.2));
      return { name: 'swoop', pace: 1.5, fov: 80, way: (i) => {
        if (i < n) { const z = s.at[2] + ((1 - s.at[2]) * (i + 1)) / n; return [s.at[0] * (1 - (i + 1) / n) + k * 1.2 * Math.sin((i + 1) * 0.7), over(z, mix(h0, 1.7, sat((i + 1) / 2))), z]; } const j = i - n;
        return j === 0 ? [k * 2.4, 1.2, 5.6] : j === 1 ? [k * 0.9, 2.2, 8.4] : j === 2 ? [-k * 1.7, 3.4, 6.4] : (() => { const z = 6 - (j - 2) * 4.4; return [-k * 2.2, over(z, Math.min(6.5, 3.4 + (j - 2) * 0.8)), z] as V3; })();
      }, look: (_t, at, dir) => (at[2] > -17 ? [at[0] * 0.2, mix(over(at[2] - 15, 2), GATE[1], 0.62), mix(at[2] - 15, SZ0, 0.62)] : flight(at, dir, 15, 2)) }; // (Round before the water: it backs out over it with the whole flight before it.)
    }
    // Close to what it looks at: backwards, fast, till all of it is in the picture.
    const e = w < 0 ? 8.4 : -47.4; return { name: 'pull', pace: 1.5, fov: 80, way: (i) => { const z0 = s.at[2] - w * (i + 1) * 5.4, past = (z0 - e) * -w > 0, z = past ? e - w * 0.05 * i : z0; return [mix(s.at[0], k * 1.2, sat((i + 1) / 3)), over(z, mix(h0, w < 0 ? 4.4 : 6.8, sat((i + 1) / 3))), z]; }, look: (_t, at) => (w < 0 ? [0, 14, SZ0] : [0, over(at[2] + 24, 0.6), at[2] + 24]) };
  },
  // Over the water, on the middle line: the whole flight, the door, and both again in the water.
  rest: { at: [0, 1.75, 9.4], look: [0, 12.2, SZ0], fov: 66 },
  keep: () => ({ at: GATE, k: 0 }),
  leave(s) {
    const n = Math.max(1, Math.ceil((s.at[2] + 44) / 6.5)), y = TOPY + 1.5, z0 = ASCENT.out, h0 = s.at[1] - floorAt(s.at[2]), a = Math.min(s.at[2], -44);
    const p: V3[] = [[-1.6, y + 0.3, z0 + 1.9], [-4.4, y + 0.1, z0 + 0.3], [-ASCENT.x - 0.4, y, z0]];
    return { name: 'leave', pace: 1, fov: 66, way: (i) => { if (i < n) { const z = s.at[2] + ((a - s.at[2]) * (i + 1)) / n; return [s.at[0] * (1 - (i + 1) / n), over(z, mix(h0, 1.9, sat((i + 1) / 2))), z]; } const j = i - n; return j < 3 ? p[j] : [-ASCENT.x - 0.4 - (j - 2) * 3.4, y, z0]; }, look: (_t, at) => blend([-ASCENT.x - 9, y, z0], [0, GATE[1] - 2, SZ0], sat((at[2] - z0 - 3) / 8)) };
  },
  door: (p) => p[0] < -ASCENT.x - ASCENT.deep - 1.5 - 2.2,
};

/** Each room's flight. */
export const FLIGHTS: Record<string, FlightRoom> = { oculus: DRUM, cross: NAVE_FLIGHT, baths: TANK_FLIGHT, atrium: VALLEY_FLIGHT, portals: RINGS_FLIGHT, stair: ASCENT_FLIGHT };
