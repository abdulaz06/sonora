/**
 * Fibre's camera moves (1.3, D143): what the camera does on top of its wide shots (the Director's), flown like a drone.
 *   swoop  a fast pass: in, low along the skin and round to another side, and back out. About two and a half seconds
 *   dive   straight at the mass, through the middle of it and out behind, turning round inside to watch it close
 * Between moves the camera stands well back; each leaves it on a new side (`yaw`), so there is no one place it comes home to.
 * The fibres make way: `path` is the piece of the way just ahead, and the simulation keeps them off it (SIM_F).
 */
import type { Vec3 } from '../../engine/math';
import type { Cam } from '../shared/director';

const S = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (t * 6 - 15) + 10); }, mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const spin = (v: Vec3, a: number): Vec3 => { const s = Math.sin(a), c = Math.cos(a); return [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s]; };
const len = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);

/** How long each takes (s), how near a swoop comes to the middle, how far ahead the fibres part (s) and how wide. */
export const DIVE = 3.0, SWOOP = 2.7, NEAR = 1.95, AHEAD = 0.42, CLEAR = 0.40;
/** At least so long between two moves (s): after a swoop, and before a swoop that only the time asks for. */
const REST = 6, OFTEN = 13;

interface Move { kind: 'swoop' | 'dive'; t: number; turn: number; lift: number }
export interface MoveMusic { dt: number; drop: boolean; /** This frame's kick, 0 if none. */ kick: number; /** 0 to 1: whether drums play. */ drums: number; energy: number; calm: number; /** A build is on. */ build: boolean; /** The camera is to rest. */ still: boolean }
export interface Path { a: Vec3; b: Vec3; r: number; k: number }

export class Moves {
  /** How far round the moves have taken it so far. */
  yaw = 0;
  private now: Move | null = null; private since = 0; private quiet = 9; private hits = 0.8;
  readonly path: Path = { a: [0, 0, 0], b: [0, 0, 0], r: CLEAR, k: 0 };
  /** 0 to 1: how much of a rush it is just now (the lens, the light it carries). */
  rush = 0;
  constructor(private readonly rand: () => number) {}
  get flying(): 'swoop' | 'dive' | null { return this.now?.kind ?? null; }
  start(kind: Move['kind']): void { const side = this.rand() < 0.5 ? -1 : 1; this.now = { kind, t: 0, turn: side * (kind === 'dive' ? 2.35 + 0.5 * this.rand() : 1.5 + 1.1 * this.rand()), lift: this.rand() * 2 - 1 }; this.since = 0; }

  /** Where it is `t` into a move, from the wide shot `c`. */
  private at(c: Cam, m: Move, t: number): Cam {
    const side = Math.sign(m.turn), D = len(c.eye);
    if (m.kind === 'swoop') {
      const s = t / SWOOP, k = S(s / 0.40) * (1 - S((s - 0.42) / 0.58)), a = m.turn * S(s * 1.02), e = spin(c.eye, a), r = mix(1, NEAR / D, k);
      // It looks where it is going, a little past the edge of the mass.
      const tan = spin([e[2] * side, 0, -e[0] * side], 0), tl = Math.hypot(tan[0], tan[2]) || 1, T = spin(c.target, a);
      return { eye: [e[0] * r, e[1] * r * (1 - 0.6 * k) + 0.45 * k * m.lift, e[2] * r], target: [T[0] + (tan[0] / tl) * 0.62 * k, T[1] * (1 - k), T[2] + (tan[2] / tl) * 0.62 * k], roll: c.roll - side * 0.42 * k, fov: mix(c.fov, 1.10, k) };
    }
    const s = t / DIVE, h0 = 1 - S(s / 0.56), h1 = S((s - 0.34) / 0.66), look = m.turn * S((s - 0.36) / 0.48), k = S(s / 0.34) * (1 - S((s - 0.45) / 0.55)), e0 = c.eye, e1 = spin(c.eye, m.turn), b = Math.sin(Math.PI * Math.min(1, s)) * 0.16 * side;
    const x: Vec3 = [e0[2] / D, 0, -e0[0] / D], eye: Vec3 = [e0[0] * h0 + e1[0] * h1 + x[0] * b, e0[1] * h0 + e1[1] * h1 + 0.10 * k * m.lift, e0[2] * h0 + e1[2] * h1 + x[2] * b];
    const f = spin([c.target[0] - e0[0], c.target[1] - e0[1], c.target[2] - e0[2]], look), l = len(f); return { eye, target: [eye[0] + (f[0] / l) * 2, eye[1] + (f[1] / l) * 2 * (1 - 0.5 * k), eye[2] + (f[2] / l) * 2], roll: c.roll + side * 0.55 * Math.sin(Math.PI * 2 * Math.min(1, s)) * k, fov: mix(c.fov, 1.38, k) };
  }

  update(base: Cam, m: MoveMusic): Cam {
    const dt = m.dt; this.since += dt; this.quiet = m.drums > 0.5 ? 0 : this.quiet + dt;
    // (A kick is a big one if it is well over the last few: they fade from its memory in about ten seconds.)
    const big = m.kick > 0.3 && m.kick > 1.18 * this.hits; if (m.kick) this.hits += (m.kick - this.hits) * 0.2;
    if (m.drop && !m.still) this.start('dive');
    else if (!this.now && !m.still && !m.build && m.kick > 0 && m.energy > 0.35 && m.calm < 0.5 && m.drums > 0.4 && (this.since > OFTEN || (this.since > REST && big))) this.start('swoop');
    let cam: Cam = { ...base, eye: spin(base.eye, this.yaw), target: spin(base.target, this.yaw) }; this.path.k *= Math.exp(-dt / 0.25); this.rush = 0;
    const q = this.now; if (!q) return cam;
    q.t += dt; const T = q.kind === 'dive' ? DIVE : SWOOP; if (q.t >= T) { this.yaw += q.turn; this.now = null; return { ...base, eye: spin(base.eye, this.yaw), target: spin(base.target, this.yaw) }; }
    const from = cam, next = this.at(from, q, Math.min(T, q.t + AHEAD)); cam = this.at(from, q, q.t);
    const s = q.t / T; this.rush = S(s / 0.34) * (1 - S((s - 0.5) / 0.5)); this.path.a = cam.eye; this.path.b = next.eye; this.path.k = Math.max(this.path.k, Math.min(1, this.rush * 1.6)); return cam;
  }
}
