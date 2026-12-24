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
import { DRUM_DOORS } from './oculus-rooms';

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
/** What a move sees when it starts: the camera, the way it goes, the light; and dice. */
export interface Start { at: V3; dir: V3; foot: V3; rand: () => number }
export interface Move {
  name: string;
  /** The i-th point of its way, for ever (i from 0). */
  way(i: number): V3;
  /** What it looks at: t seconds in, from `at`, going along `dir` (a unit vector). */
  look(t: number, at: V3, dir: V3, foot: V3): V3;
  /** Its speed next to the others' (1), and its field of view (degrees, on a wide screen). */
  pace: number; fov: number;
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

  private from(foot: V3): Start { return { at: this.lead, dir: this.way, foot, rand: this.rand }; }
  private pick(calm: boolean, foot: V3): Move {
    const l = (calm ? this.room.calm : this.room.groove).map((f) => f(this.from(foot))), fresh = l.filter((m) => !this.recent.includes(m.name)), p = fresh.length ? fresh : l;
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
  private goHome(foot: V3): void {
    const r = this.room.rest; this.stops = [...(r.way?.(this.from(foot)) ?? []), r.at]; this.homing = true; this.winding = false;
    const n = this.stops.length - 1, a = this.stops[n], b = n ? this.stops[n - 1] : this.lead, d = unit(sub(a, b));
    // (Past the place the curve would run on: it never gets that far.)
    this.begin({ name: 'rest', pace: 1, fov: r.fov, way: (i) => (i <= n ? this.stops[i] : [a[0] + d[0] * (i - n), a[1] + d[1] * (i - n), a[2] + d[2] * (i - n)]), look: () => r.look });
  }
  /** Straight to its rest, if that is where it should be (a room that opens in Still). */
  settle(foot: V3): void {
    if (!this.still) return; const r = this.room.rest, l = unit(sub(r.look, r.at)); this.arriving = false; this.lead = this.pos = [...r.at]; this.way = this.dir = l; this.go = [0, 0, 0]; this.speed = { x: 0, v: 0 }; this.home = 1;
    this.yaw = { x: Math.atan2(l[0], -l[2]), v: 0 }; this.want = this.yaw.x; this.rate = 0; this.pitch = { x: Math.asin(l[1]), v: 0 }; this.fov = { x: r.fov, v: 0 }; this.roll = { x: 0, v: 0 }; this.goHome(foot);
  }
  /** At rest: how far (0 to 1). */
  get resting(): number { return this.homing ? this.home : 0; }
  /** What is left of the way to its rest (m). */
  private get left(): number { let d = len(sub(this.b, this.lead)); for (let i = this.i; i < this.stops.length - 1; i++) d += len(sub(this.stops[i + 1], this.stops[i])); return this.i >= this.stops.length ? 0 : d; }

  /** Go out by the door (the room changes once it is through). */
  leave(foot: V3): void { if (this.leaving || this.arriving) return; this.leaving = true; this.homing = false; this.begin(this.room.leave(this.from(foot))); }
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
    const to = this.homing ? Math.min(5.5, 0.5 * this.left) : this.leaving ? 5 : this.arriving ? 2.6 + 1.6 * lively : m.build ? mix(1.7, 0.16, sat(m.wound * 1.15)) : cruise + 9.5 * this.surge * this.surge;
    spring(this.speed, to, this.surge > 0.55 ? 5 : m.build ? 1.8 : 1.1, h);
    const v = this.homing ? Math.max(0, Math.min(this.speed.x, 0.9 * this.left)) : Math.max(0.02, this.speed.x);
    const ds = v * h; this.u += ds / Math.max(len(this.curve(this.u).d), 0.05);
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
    let want = Math.atan2(w[0], -w[2]); if (!this.leaving && !this.homing) { const q = this.room.keep(this.pos, m.foot), b = Math.atan2(q.at[0] - this.pos[0], -(q.at[2] - this.pos[2])), W = m.tall ? 0.3 : 0.62; let o = want - b; o -= Math.round(o / TAU) * TAU; want -= q.k * (o - soft(o, W)); }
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

/** The rooms with a flight of their own (the others still go from shot to shot). */
export const FLIGHTS: Partial<Record<string, FlightRoom>> = { oculus: DRUM };
