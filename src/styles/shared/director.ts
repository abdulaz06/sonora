/**
 * Camera director (1.3, D116): free "action cams" for any 3D style.
 *
 * A style gives a set of shots. A shot is a camera path that loops on its own (an orbit, a skim along a ring, a dive
 * and pull-out), a function of its own clock. The director plays one shot, holds it for a while (longer when the
 * music is calm), then blends into the next over a few seconds: both shots keep moving during the blend, the eye
 * travels round a pivot (spherical blend: radius on a log scale, direction slerped) so it never cuts through the
 * subject, the target and lens ease across. A drop switches to a "hero" shot right away (a faster blend); a
 * breakdown prefers calm shots. Beats add a small roll and lens punch on top.
 *
 * 1.3 round 3: scenes you can pick (go(): a smooth move there; auto off: stay on it), and a reactive camera (opts.reactive):
 * the shots run at the music's pace, a build pulls the camera in, a drop surges it forward with a wide-angle rush and a
 * partial roll. Every one of these is a spring, so speed changes are smooth: no stutters.
 *
 * Still (D128): the camera glides from wherever it is to one picked view (the shot's own, or one for them all) and rests
 * there, dead still, whatever the music does; switched off, it sets off again the same way.
 */
import type { Vec3 } from '../../engine/math';

export interface Cam {
  eye: Vec3; target: Vec3; /** Roll round the view axis (rad). */ roll: number; /** Vertical field of view (rad). */ fov: number;
  /** A style's own effect amount for this shot (Horizon: the plunge's warp), 0 when absent; blended like the rest. */
  fx?: number;
}

export interface Shot {
  name: string;
  /** Shown in the scene picker (default: the name). */
  label?: string;
  /** Where the camera is `t` seconds into the shot (it loops by itself). `e` is the music (energy 0..1). */
  at(t: number, e: number): Cam;
  /** Hold range (s); the director picks within it (shorter with energy). */
  hold?: [number, number];
  /** Played on a drop. */
  hero?: boolean;
  /** Preferred in a breakdown / intro. */
  calm?: boolean;
  /** How often it's chosen next to the others (default 1). */
  weight?: number;
  /** Where the shot's clock starts when it's moved to (default: anywhere in its first 8 s). */
  start?: number;
  /** The shot's time for its picker thumbnail (default 4 s). */
  thumbAt?: number;
  /** The shot's time for its still view (default: its thumbnail's). */
  rest?: number;
  /** A shot that tells a story once (Horizon's plunge): with Auto on, it moves on when its clock reaches this. */
  cycle?: number;
}

export interface DirectorMusic { dt: number; energy: number; kick: number; drop: boolean; breakdown: boolean; calm: number; /** 0..1 */ build?: number }

/** How long the camera takes to come to rest, and to get going again (s). */
const REST_S = 6.5, GO_S = 5;
const smoother = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (t * 6 - 15) + 10); };
/** One step of a critically damped spring toward `to` (angular frequency w): smooth in speed as well as place. */
function spring(st: { x: number; v: number }, to: number, w: number, dt: number): void {
  const a = w * w * (to - st.x) - 2 * w * st.v;
  st.v += a * dt; st.x += st.v * dt;
}

export class Director {
  private cur = 0;
  private next = -1;
  private tCur = 0;
  private tNext = 0;
  private held = 0;
  private hold = 12;
  private blend = 0;
  private blendDur = 4;
  private roll = 0;
  private punch = 0;
  private recent: number[] = [];
  /** A picked move that began mid-blend starts from the picture as it was (held still), not from a shot. */
  private from: Cam | null = null;
  private last: Cam | null = null;
  // Reactive camera (opts.reactive): the shots' pace, a build's slow push in, a drop's surge and roll.
  private pace = { x: 1, v: 0 };
  private push = { x: 0, v: 0 };
  private surge = { x: 0, v: 0 };
  private dropRoll = 1;
  /** Pin one shot (the review page's shot strips: a cut, no music moves); null = directed. */
  pinned: number | null = null;
  /** Auto: move between shots with the music. Off: stay on the current one (it keeps looping). */
  auto = true;
  /** Still: come to rest on the picked view. */
  still = false;
  /** How far it has come to rest (0 on the move, 1 at rest). */
  private rest = 0;

  constructor(readonly shots: Shot[], private readonly rand: () => number, private readonly pivot: Vec3 = [0, 0, 0],
    private readonly opts: { blend?: number; heroBlend?: number; pickBlend?: number; reactive?: boolean;
      /** Shares of the lens punch on a kick, of the surge on a drop, and of the roll that goes with it (default 1 each). */
      punch?: number; surge?: number; dropRoll?: number;
      /** One still view for all the shots (else each has its own). */
      restCam?: Cam;
      /** A style's own way from one shot to the next (Oculus: closed rooms); from is -1 when it starts from a still picture. */
      mix?: (a: Cam, b: Cam, k: number, from: number, to: number) => Cam } = {}) {
    this.cur = Math.floor(rand() * shots.length);
    this.tCur = shots[this.cur].start ?? rand() * 20;
    this.hold = this.pickHold(0.5);
  }

  /** Straight to rest, or straight on the move (no glide): for a style that starts that way. */
  settle(): void { this.rest = this.still ? 1 : 0; }
  /** A shot's camera, as far as it has come to rest. */
  private view(i: number, t: number, e: number): Cam {
    const s = this.shots[i]; if (this.rest <= 0) return s.at(t, e);
    const r = this.opts.restCam ?? s.at(s.rest ?? s.thumbAt ?? 4, 0.5); return this.rest >= 1 ? r : blendCams(s.at(t, e), r, smoother(this.rest), this.pivot);
  }

  get shotName(): string { return this.shots[this.cur].name + (this.next >= 0 ? ` → ${this.shots[this.next].name}` : ''); }
  /** The shot on screen (during a blend, the one it's going to). */
  get current(): number { return this.next >= 0 ? this.next : this.cur; }
  /** The current speed of the shots' clocks (1 = as written). */
  get speed(): number { return this.pace.x; }

  /** Go to shot i: a blend from the picture now (instant: a cut). Auto carries on from there if it's on. */
  go(i: number, instant = false): void {
    if (i < 0 || i >= this.shots.length) return;
    if (instant) {
      this.cur = i; this.next = -1; this.from = null; this.tCur = this.shots[i].start ?? this.rand() * 8;
      this.held = 0; this.hold = this.pickHold(0.5);
      return;
    }
    if (this.next === i || (this.next < 0 && this.cur === i)) { this.held = 0; return; }
    if (this.next >= 0 && this.last) this.from = this.last;
    this.next = -1;
    this.start(i, this.opts.pickBlend ?? 3.2, true);
  }

  private pickHold(e: number): number {
    const [a, b] = this.shots[this.cur].hold ?? [10, 18];
    return (a + (b - a) * this.rand()) * (1.25 - 0.5 * e);
  }

  private choose(m: DirectorMusic): number {
    const n = this.shots.length;
    const ok = (i: number): boolean => i !== this.cur && !this.recent.slice(-Math.min(2, n - 2)).includes(i);
    let pool = [...Array(n).keys()].filter(ok);
    if (m.drop) { const h = pool.filter((i) => this.shots[i].hero); if (h.length) pool = h; }
    else if (m.calm > 0.6) { const c = pool.filter((i) => this.shots[i].calm); if (c.length) pool = c; }
    else { const nh = pool.filter((i) => !this.shots[i].hero); if (nh.length) pool = nh; }
    if (!pool.length) pool = [...Array(n).keys()].filter((i) => i !== this.cur);
    if (!pool.length) return this.cur;
    const wsum = pool.reduce((a, i) => a + (this.shots[i].weight ?? 1), 0);
    let x = this.rand() * wsum;
    for (const i of pool) { x -= this.shots[i].weight ?? 1; if (x <= 0) return i; }
    return pool[pool.length - 1];
  }

  private start(i: number, dur: number, force = false): void {
    if (i === this.cur && !force) return;
    this.next = i; this.tNext = this.shots[i].start ?? this.rand() * 8; this.blend = 0; this.blendDur = dur;
  }

  update(m: DirectorMusic): Cam {
    const dt = Math.min(m.dt, 0.1);
    const reactive = this.opts.reactive && this.pinned === null;
    // The shots' clocks run at the music's pace: quicker with energy and a build, slower when calm; a spring, so the
    // camera eases between speeds and never jerks.
    if (reactive) {
      const to = Math.min(2.1, Math.max(0.55, 0.65 + 0.75 * m.energy + 0.6 * (m.build ?? 0) - 0.3 * m.calm));
      spring(this.pace, to, 0.9, dt);
      spring(this.push, m.build ?? 0, 1.4, dt);
      if (m.drop) { this.surge.v += 3.2; this.dropRoll = -this.dropRoll; }
      spring(this.surge, 0, 2.6, dt);
    }
    const sdt = dt * (reactive ? Math.max(0.2, this.pace.x) : 1);
    this.tCur += sdt;
    this.held += dt;
    this.rest = this.pinned !== null ? 0 : Math.min(1, Math.max(0, this.rest + (this.still ? dt / REST_S : -dt / GO_S)));
    const live = 1 - smoother(this.rest);
    if (this.pinned !== null) {
      if (this.pinned !== this.cur) { this.cur = this.pinned; this.next = -1; this.from = null; this.tCur = 0; }
    } else if (this.next < 0 && this.auto) {
      if (m.drop && !this.shots[this.cur].hero && !this.still) this.start(this.choose(m), this.opts.heroBlend ?? 1.6);
      else if (this.held > this.hold * (this.still ? 2 : 1) || this.tCur >= (this.shots[this.cur].cycle ?? Infinity)) this.start(this.choose(m), this.opts.blend ?? 4.5);
    }
    let cam = this.from ?? this.view(this.cur, this.tCur, m.energy);
    if (this.next >= 0) {
      this.tNext += sdt;
      this.blend += dt / this.blendDur;
      const b = this.view(this.next, this.tNext, m.energy);
      if (this.blend >= 1) {
        this.recent.push(this.cur); if (this.recent.length > 6) this.recent.shift();
        this.cur = this.next; this.tCur = this.tNext; this.next = -1; this.from = null; this.held = 0; this.hold = this.pickHold(m.energy);
        cam = b;
      } else cam = this.opts.mix ? this.opts.mix(cam, b, smoother(this.blend), this.from ? -1 : this.cur, this.next) : blendCams(cam, b, smoother(this.blend), this.pivot);
    }
    this.last = cam;
    // Beat feel: a little roll that alternates per kick, and a lens punch.
    if (m.kick > 0.6) this.punch = Math.max(this.punch, m.kick);
    this.punch *= Math.exp(-dt / 0.18);
    this.roll += (0 - this.roll) * (1 - Math.exp(-dt / 0.4));
    let eye = cam.eye, fov = cam.fov * (1 + 0.035 * this.punch * live * (this.opts.punch ?? 1)), roll = cam.roll + this.roll * live;
    if (reactive) {
      // A build pulls the camera slowly in (tension); the drop releases it: a surge forward with a wide-angle rush and
      // a partial roll, springing back.
      const sg = this.surge.x * live * (this.opts.surge ?? 1), k = 0.12 * this.push.x * live + 0.1 * sg;
      eye = [eye[0] + (cam.target[0] - eye[0]) * k, eye[1] + (cam.target[1] - eye[1]) * k, eye[2] + (cam.target[2] - eye[2]) * k];
      fov *= 1 - 0.05 * this.push.x * live + 0.16 * Math.max(0, sg) + 0.04 * m.calm * live;
      roll += 0.16 * this.surge.x * live * this.dropRoll * (this.opts.dropRoll ?? 1);
    }
    return { eye, target: cam.target, roll, fov, fx: cam.fx ?? 0 };
  }
}

/** Blend two cameras: the eye in spherical coordinates round `pivot` (never through it), the rest linearly. */
export function blendCams(a: Cam, b: Cam, k: number, pivot: Vec3): Cam {
  const da: Vec3 = [a.eye[0] - pivot[0], a.eye[1] - pivot[1], a.eye[2] - pivot[2]];
  const db: Vec3 = [b.eye[0] - pivot[0], b.eye[1] - pivot[1], b.eye[2] - pivot[2]];
  const ra = Math.hypot(...da) || 1e-6, rb = Math.hypot(...db) || 1e-6;
  const ua = da.map((x) => x / ra) as Vec3, ub = db.map((x) => x / rb) as Vec3;
  const dot = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2]));
  const om = Math.acos(dot);
  let u: Vec3;
  if (om < 1e-3) u = [ua[0] + (ub[0] - ua[0]) * k, ua[1] + (ub[1] - ua[1]) * k, ua[2] + (ub[2] - ua[2]) * k];
  else if (om > Math.PI - 1e-3) {
    // Opposite sides: go over the top (+y), not through the pivot.
    const s = Math.sin(k * Math.PI);
    u = [ua[0] * (1 - k) + ub[0] * k, ua[1] * (1 - k) + ub[1] * k + s, ua[2] * (1 - k) + ub[2] * k];
  } else {
    const sa = Math.sin((1 - k) * om) / Math.sin(om), sb = Math.sin(k * om) / Math.sin(om);
    u = [ua[0] * sa + ub[0] * sb, ua[1] * sa + ub[1] * sb, ua[2] * sa + ub[2] * sb];
  }
  const ul = Math.hypot(...u) || 1;
  const r = Math.exp(Math.log(ra) + (Math.log(rb) - Math.log(ra)) * k);
  const L = (x: number, y: number): number => x + (y - x) * k;
  return {
    eye: [pivot[0] + (u[0] / ul) * r, pivot[1] + (u[1] / ul) * r, pivot[2] + (u[2] / ul) * r],
    target: [L(a.target[0], b.target[0]), L(a.target[1], b.target[1]), L(a.target[2], b.target[2])],
    roll: L(a.roll, b.roll), fov: L(a.fov, b.fov), fx: L(a.fx ?? 0, b.fx ?? 0),
  };
}

/** Camera basis for a ray-traced style: forward, right, up (with roll). */
export function camBasis(c: Cam): { fwd: Vec3; right: Vec3; up: Vec3 } {
  const f: Vec3 = [c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]];
  const fl = Math.hypot(...f) || 1;
  const fwd = f.map((x) => x / fl) as Vec3;
  let wup: Vec3 = [0, 1, 0];
  if (Math.abs(fwd[1]) > 0.995) wup = [0, 0, 1];
  let r: Vec3 = [fwd[1] * wup[2] - fwd[2] * wup[1], fwd[2] * wup[0] - fwd[0] * wup[2], fwd[0] * wup[1] - fwd[1] * wup[0]];
  const rl = Math.hypot(...r) || 1; r = r.map((x) => x / rl) as Vec3;
  let u: Vec3 = [r[1] * fwd[2] - r[2] * fwd[1], r[2] * fwd[0] - r[0] * fwd[2], r[0] * fwd[1] - r[1] * fwd[0]];
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  const right: Vec3 = [r[0] * cr + u[0] * sr, r[1] * cr + u[1] * sr, r[2] * cr + u[2] * sr];
  u = [u[0] * cr - r[0] * sr, u[1] * cr - r[1] * sr, u[2] * cr - r[2] * sr];
  return { fwd, right, up: u };
}
