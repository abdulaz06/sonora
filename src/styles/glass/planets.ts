/**
 * Glass › Chrome: huge planets covered in chrome tubes (planets.frag), packed
 * tight and scattered all round a flight path that weaves left and right
 * between them (D101/D102: claustrophobic, dreamlike scale; the original
 * Chrome's tube field and ripple on a planet). The camera passes closer than
 * the tubes allow: as it nears a planet the surface caves in around it (the
 * tubes sink into a bowl just ahead and fill back in behind), so it never
 * touches one. Chrome moonlets drift in the gaps.
 *
 *   kicks      a ring of lifted, glowing tubes runs across every planet (on
 *              the hit frame, from the side facing the camera); the moonlets
 *              flash
 *   beats      a band of light sweeps over every planet, pole to pole
 *   bars       pairs of planets ram into each other, the contact landing on a
 *              beat; the collision sends a big ring across both
 *   drop       the camera surges, the nearest pair collides a beat later with
 *              a flash (flash guard)
 *   intensity  flight speed, the travelling wave's speed and height; highs
 *              sparkle the key light
 *   build      the flight slows, the wave rises
 * The planets are placed along the flight path from a hash (an endless field),
 * never overlapping each other: a big one every third stretch, a colossus every
 * 110 m. Nothing pops: a planet joins the drawn set fading up out of the void
 * (and leaves fading back into it), with some slack so the set doesn't swap
 * back and forth. Every ring runs its full course: each kick adds a ring to
 * every planet (up to RINGS overlapping), none is cut short by the next.
 */

import { clamp01, createRng } from '../../engine/math';
import { simplex2 } from '../../engine/noise';
import type { SonoraEvent } from '../../engine/events';
import type { RGB } from '../../engine/color-engine';
import type { StyleContext } from '../visual-style';
import { drawQuad, makeProgram, setUniforms, type Program } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import planetsFrag from './shaders/planets.frag?raw';

// ── Tuning ──────────────────────────────────────────────────────
/** Planets drawn at most (the ones that look biggest: COLOSSUS_SLOTS colossi, the rest the packed system); a planet
 * fades up out of the void over FADE_IN (s) and back over FADE_OUT (s), and keeps its place until it falls KEEP_SLACK
 * places below the cut (no swapping back and forth). */
const MAX_PL = 16;
const COLOSSUS_SLOTS = 5;
const FADE_IN = 1.8;
const FADE_OUT = 0.8;
const KEEP_SLACK = 3;
/** Rings on a planet at once (each kick and collision adds one; each runs its course), their rise (s). */
const RINGS = 6;
const RING_RISE = 0.07;
/** March steps per quality. */
const STEPS: Record<'low' | 'medium' | 'high', number> = { low: 56, medium: 84, high: 120 };
/** Field: cell length along the path (m), radius range (m), rare giants (chance, radius range). */
const CELL = 20;
const RADIUS: [number, number] = [8, 20];
const GIANT: [number, number, number] = [3, 30, 46];
const AHEAD = 320;
/** How far the path passes from a planet's tube tops (m; negative: through where they'd be, the cave-in makes room):
 * CLOSE_SHARE of the planets pass at CLOSE (m) or nearer, the rest up to CLEAR_EXTRA (m) further out. */
const CLEARANCE = -1.2;
const CLOSE_SHARE = 0.45;
const CLEAR_EXTRA = 10;
/** Colossi: humongous planets filling the void round the system (review 4): one in COLOSSUS_SHARE of the stretches of
 * COLOSSUS_CELL (m) along the path, radius range (m), how far their surface stands off the path (m). */
const COLOSSUS_CELL = 110;
const COLOSSUS_SHARE = 1;
const COLOSSUS_R: [number, number] = [110, 260];
const COLOSSUS_OFF: [number, number] = [45, 170];
/** The cave-in: depth (m) under the camera, its radius (m). Deeper than the closest pass plus the camera's drift. */
const DENT: [number, number] = [3.6, 7];
/** Tubes: about this wide (m). */
const TUBE_CELL = 0.5;
/** Flight speed (m/s) quiet → loud, eased over SPEED_TAU (s); drop surge (m/s): it rises over SURGE_RISE (s) and decays
 * over SURGE_TAU (s) (smooth: never a jolt). */
const SPEED: [number, number] = [2.4, 8];
const SPEED_TAU = 1.4;
const SURGE = 12;
const SURGE_RISE = 0.6;
const SURGE_TAU = 1.3;
/** Collisions: approach time (beats) so the contact lands on a beat; bounce-back share and decay (s). */
const APPROACH_BEATS = 2;
const BOUNCE = 0.35;
const BOUNCE_TAU = 0.8;
/** Collisions every this many beats: drop / loud / otherwise (0 = none). */
const COLLIDE_EVERY = { drop: 8, loud: 16, calm: 0 };
/** Ring strengths and their decay (s): kick, collision. */
const KICK_RING = 1.5;
const KICK_RING_TAU = 0.55;
const HIT_RING = 2.6;
const HIT_RING_TAU = 1.4;
/** Kick: the light seen in the chrome lifts by this share on the hit frame (the void itself never pulses). */
const KICK_STUDIO = 0.16;
/** Distance fog into the void (1/m). */
const FOG = 0.0024;
/** Studio light levels (as Glass's studio: the same in every palette). */
const LUMA_MID = 0.2;
const LUMA_HI = 0.59;

interface Ring { dir: V3; age: number; amp: number; tau: number }
interface Planet { key: number; base: [number, number, number]; r: number; rows: number; tilt: number; seed: number; spinRate: number; spin: number;
  off: [number, number, number]; rings: Ring[] }
interface Slot { p: Planet; vis: number; want: boolean; colossus: boolean }
/** A ring's strength now: it rises over RING_RISE and fades over its time constant. */
const ringEnv = (g: Ring): number => g.amp * Math.min(1, g.age / RING_RISE) ** 2 * (3 - 2 * Math.min(1, g.age / RING_RISE)) * Math.exp(-g.age / g.tau);
/** A world direction in a planet's own frame (planets.frag toPlanet): the ring rides the surface as it turns. */
function toPlanet(p: Planet, n: V3): V3 {
  const ct = Math.cos(p.tilt), st = Math.sin(p.tilt);
  const m: V3 = [n[0], ct * n[1] - st * n[2], st * n[1] + ct * n[2]];
  const ca = Math.cos(p.spin), sa = Math.sin(p.spin);
  return [ca * m[0] - sa * m[2], m[1], sa * m[0] + ca * m[2]];
}
/** Add a ring, replacing the faintest if the planet is full (by then it has all but faded). */
function addRing(p: Planet, worldDir: V3, amp: number, tau: number): void {
  const g: Ring = { dir: toPlanet(p, worldDir), age: 0, amp, tau };
  if (p.rings.length < RINGS) { p.rings.push(g); return; }
  let k = 0;
  for (let i = 1; i < p.rings.length; i++) if (ringEnv(p.rings[i]) < ringEnv(p.rings[k])) k = i;
  p.rings[k] = g;
}
interface Collision { a: number; b: number; t0: number; dur: number; dir: [number, number, number]; gap: number; flash: boolean; hit: boolean }

const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export interface Planets {
  onEvent(e: SonoraEvent, ctx: StyleContext): void;
  update(ctx: StyleContext): void;
  draw(ctx: StyleContext, w: number, h: number, level: 'low' | 'medium' | 'high'): void;
  dispose(): void;
}

export function createPlanets(gl: WebGL2RenderingContext, quadVAO: WebGLVertexArrayObject, seed: number): Planets {
  const rng = createRng(seed ^ 0xc407);
  const progs: Partial<Record<string, Program>> = {};
  const prog = (bounce: number): Program => (progs[bounce] ??= makeProgram(gl, fullscreenVert, planetsFrag, `#define MAX_PL ${MAX_PL}\n#define RINGS ${RINGS}\n#define BOUNCE ${bounce}`));

  let time = 0, s = 0, v = SPEED[0], surge = 0, surgeT = 99, kick = 0, sparkle = 0, flash = 0, waveT = 0, waveAmp = 0.5, beatPh = 0, beatK = 0;
  /** The planets being drawn, each fading in or out. */
  const drawn: Slot[] = [];
  let beats = 0, prevPhase = 0, lastCollideBeat = 0;
  let kickArmed = true;
  const planets = new Map<number, Planet>();
  const collisions: Collision[] = [];
  let pendingDrop = false;

  /** The flight path (planets.frag pathXY): it weaves left and right, and up and down a little. */
  const path = (z: number): [number, number, number] => [14 * Math.sin(z * 0.021) + 5 * Math.sin(z * 0.0083 + 1.3), 5 * Math.sin(z * 0.013 + 0.4), -z];

  /** Colossi round the system: humongous, slow, out past the packed planets, filling the void in every direction. */
  const colossi = new Map<number, Planet>();
  function refreshColossi(): void {
    const c0 = Math.floor((s - 400) / COLOSSUS_CELL), c1 = Math.floor((s + 1100) / COLOSSUS_CELL);
    for (const [k] of colossi) if (k < c0 || k > c1) colossi.delete(k);
    for (let c = c0; c <= c1; c++) {
      if (colossi.has(c) || hash(c * 3.1 + 9.7) > COLOSSUS_SHARE) continue;
      const h1 = hash(c * 6.1 + 0.9), h2 = hash(c * 7.3 + 2.2), h3 = hash(c * 8.9 + 4.4);
      const r = COLOSSUS_R[0] + (COLOSSUS_R[1] - COLOSSUS_R[0]) * h3;
      const z = (c + 0.5 * h1) * COLOSSUS_CELL;
      // Spread round the path by the golden angle: there's always one in some direction, never two together.
      const a = c * 2.399963 + h2 * 0.5;
      let d = r + COLOSSUS_OFF[0] + (COLOSSUS_OFF[1] - COLOSSUS_OFF[0]) * hash(c * 9.9 + 1.3);
      const q = path(z);
      const at = (dd: number): [number, number, number] => [q[0] + Math.cos(a) * dd, q[1] + Math.sin(a) * dd, q[2]];
      for (let it = 0; it < 30; it++) {
        const b = at(d);
        let clear = true;
        for (const o of colossi.values()) if (Math.hypot(b[0] - o.base[0], b[1] - o.base[1], b[2] - o.base[2]) < r + o.r + 30) { clear = false; break; }
        if (clear) break;
        d += 25;
      }
      colossi.set(c, {
        key: 1e6 + c, base: at(d), r, rows: Math.round(Math.PI * r / TUBE_CELL), tilt: (hash(c * 2.3) - 0.5) * 2.4, seed: hash(c * 4.7) * 100,
        spinRate: (0.002 + 0.006 * hash(c * 5.3)) * (hash(c * 6.7) < 0.5 ? -1 : 1), spin: h1 * 6,
        off: [0, 0, 0], rings: [],
      });
    }
  }

  /** Planets of the cells around the camera (from a hash), all round the path at any angle, packed close but never
   * overlapping one another or a colossus (each is pushed out from the path until it clears the ones placed). */
  function refresh(): void {
    refreshColossi();
    const c0 = Math.floor((s - 40) / CELL), c1 = Math.floor((s + AHEAD) / CELL);
    for (const [k] of planets) if (k < c0 || k > c1) planets.delete(k);
    for (let c = c0; c <= c1; c++) {
      if (planets.has(c)) continue;
      const h1 = hash(c * 1.7 + 0.3), h2 = hash(c * 2.9 + 1.1), h3 = hash(c * 4.3 + 2.7), h4 = hash(c * 5.9 + 3.3);
      // A big one every third stretch (a steady rhythm of big planets to fly between).
      const giant = ((c % GIANT[0]) + GIANT[0]) % GIANT[0] === 0;
      void h4;
      const r = giant ? GIANT[1] + (GIANT[2] - GIANT[1]) * h3 : RADIUS[0] + (RADIUS[1] - RADIUS[0]) * h3;
      const z = (c + 0.2 + 0.6 * h1) * CELL;
      // Mostly to the sides (the weave passes them left and right), some above and below.
      const a = h2 * Math.PI * 2 + 0.6 * Math.sin(h2 * 12.9);
      const close = hash(c * 7.7) < CLOSE_SHARE;
      let d = r + 0.62 + CLEARANCE + (close ? 1.2 * hash(c * 8.3) : 1.2 + CLEAR_EXTRA * hash(c * 8.3));
      const p = path(z);
      const at = (dd: number): [number, number, number] => [p[0] + Math.cos(a) * dd, p[1] + Math.sin(a) * dd * 0.8, p[2]];
      for (let it = 0; it < 40; it++) {
        const b = at(d);
        let clear = true;
        for (const o of [...planets.values(), ...colossi.values()]) {
          if (Math.hypot(b[0] - o.base[0], b[1] - o.base[1], b[2] - o.base[2]) < r + o.r + 2.2) { clear = false; break; }
        }
        if (clear) break;
        d += 2;
      }
      planets.set(c, {
        key: c, base: at(d), r,
        rows: Math.round(Math.PI * r / TUBE_CELL), tilt: (hash(c * 9.1) - 0.5) * 2.4, seed: hash(c * 11.3) * 100,
        spinRate: (0.006 + 0.02 * hash(c * 13.7)) * (hash(c * 15.1) < 0.5 ? -1 : 1), spin: h1 * 6,
        off: [0, 0, 0], rings: [],
      });
    }
  }

  /** A planet's place, kept clear of the flight path (a collision could push one into the camera's way). */
  const posOf = (p: Planet): [number, number, number] => {
    const c: [number, number, number] = [p.base[0] + p.off[0], p.base[1] + p.off[1], p.base[2] + p.off[2]];
    const q = path(-c[2]);
    const dx = c[0] - q[0], dy = c[1] - q[1];
    const d = Math.hypot(dx, dy) || 1e-3;
    const need = p.r + 0.62 + CLEARANCE;
    if (d < need) { c[0] = q[0] + dx / d * need; c[1] = q[1] + dy / d * need; }
    return c;
  };

  /** Which planets are drawn: the ones that look biggest from the path (colossi and the packed system have their own
   * quotas). One joins fading up from the void and leaves fading back; it keeps its place until it falls KEEP_SLACK
   * below the cut, so the set never swaps back and forth. A planet left behind the camera goes at once (unseen). */
  function updateDrawn(dt: number): void {
    const eye = path(s);
    const size = (p: Planet): number => {
      const c = posOf(p);
      if (-c[2] - s < -p.r - 4) return -1;   // behind the camera
      const d = Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]);
      return d - p.r < 6 ? 1e9 - d : p.r / d;
    };
    const rank = (list: Planet[]): Map<number, number> => {
      const sorted = list.map((p) => ({ p, k: size(p) })).filter((e) => e.k > 0).sort((a, b) => b.k - a.k);
      return new Map(sorted.map((e, i) => [e.p.key, i]));
    };
    const rn = rank([...planets.values()]), rc = rank([...colossi.values()]);
    const quotaN = MAX_PL - COLOSSUS_SLOTS;
    for (let i = drawn.length - 1; i >= 0; i--) {
      const d = drawn[i];
      const alive = d.colossus ? colossi.get(d.p.key - 1e6) === d.p : planets.get(d.p.key) === d.p;
      const r = (d.colossus ? rc : rn).get(d.p.key);
      if (!alive || r === undefined) { drawn.splice(i, 1); continue; }
      d.want = r < (d.colossus ? COLOSSUS_SLOTS : quotaN) + KEEP_SLACK;
    }
    const has = new Set(drawn.map((d) => d.p.key));
    const join = (list: Map<number, number>, map: Map<number, Planet>, quota: number, colossus: boolean): void => {
      for (const [key, r] of list) {
        if (r >= quota || has.has(key) || drawn.length >= MAX_PL) continue;
        if (drawn.filter((d) => d.colossus === colossus && d.want).length >= quota) continue;
        const p = map.get(colossus ? key - 1e6 : key);
        if (p) { drawn.push({ p, vis: 0, want: true, colossus }); has.add(key); }
      }
    };
    join(rc, colossi, COLOSSUS_SLOTS, true);
    join(rn, planets, quotaN, false);
    for (let i = drawn.length - 1; i >= 0; i--) {
      const d = drawn[i];
      d.vis += ((d.want ? 1 : 0) - d.vis) * (1 - Math.exp(-dt / (d.want ? FADE_IN : FADE_OUT)));
      if (!d.want && d.vis < 0.01) drawn.splice(i, 1);
    }
  }

  /** Two planets ahead that can meet: close enough to each other, far enough ahead to be seen coming. */
  function startCollision(beatSec: number, withFlash: boolean, ahead: [number, number]): void {
    const cand = [...planets.values()].filter((p) => { const dz = -p.base[2] - s; return dz > ahead[0] && dz < ahead[1]; });
    let best: [Planet, Planet, number] | null = null;
    for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
      const A = cand[i], B = cand[j];
      if (collisions.some((c) => c.a === A.key || c.b === A.key || c.a === B.key || c.b === B.key)) continue;
      const pa = posOf(A), pb = posOf(B);
      const gap = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) - A.r - B.r - 1.24;
      if (gap < 1 || gap > 40) continue;
      const score = (A.r + B.r) - gap * 0.4;
      if (!best || score > best[2]) best = [A, B, score];
    }
    if (!best) return;
    const [A, B] = best;
    const pa = posOf(A), pb = posOf(B);
    const d: [number, number, number] = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const L = Math.hypot(d[0], d[1], d[2]) || 1;
    collisions.push({ a: A.key, b: B.key, t0: time, dur: APPROACH_BEATS * beatSec, dir: [d[0] / L, d[1] / L, d[2] / L], gap: L - A.r - B.r - 1.24, flash: withFlash, hit: false });
  }

  return {
    onEvent(e: SonoraEvent): void {
      if (e.type === 'drop') { surgeT = 0; pendingDrop = true; }
    },

    update(ctx: StyleContext): void {
      const dt = ctx.dt;
      time += dt;
      const fade = ctx.fadeInOut;
      const es = ctx.eventState;
      if (ctx.beatPhase < prevPhase - 0.5) beats = Math.floor(beats) + 1;
      beats = Math.floor(beats) + ctx.beatPhase;
      prevPhase = ctx.beatPhase;
      const beatSec = 60 / Math.max(60, Math.min(200, ctx.frame.beat.bpm || 120));
      surgeT += dt;
      surge = surgeT < SURGE_RISE ? smooth01(surgeT / SURGE_RISE) : Math.exp(-(surgeT - SURGE_RISE) / SURGE_TAU);
      kick = Math.max(kick * Math.exp(-dt / 0.16), ctx.bassHits * fade);
      sparkle = Math.max(sparkle * Math.exp(-dt / 0.12), ctx.highHits);
      flash *= Math.exp(-dt / 0.12);
      const build = es.section === 'build' ? es.buildProgress : 0;
      const vWant = (SPEED[0] + (SPEED[1] - SPEED[0]) * ctx.intensitySmoothed) * (0.3 + 0.7 * fade) * (1 - 0.45 * build);
      v += (vWant - v) * (1 - Math.exp(-dt / SPEED_TAU));
      s += dt * (v + SURGE * surge);
      waveT += dt * (0.8 + 2.6 * ctx.intensitySmoothed) * (0.3 + 0.7 * fade);
      waveAmp += ((0.35 + 0.5 * clamp01(ctx.bassPresence) + 0.4 * build) * (0.4 + 0.6 * fade) - waveAmp) * (1 - Math.exp(-dt / 0.8));
      refresh();
      for (const p of [...planets.values(), ...colossi.values()]) {
        p.spin += dt * p.spinRate * (0.5 + ctx.intensitySmoothed);
        for (const g of p.rings) g.age += dt;
        p.rings = p.rings.filter((g) => g.age < 7 * g.tau);
      }
      updateDrawn(dt);
      beatPh = ctx.beatPhase;
      beatK = clamp01(ctx.beatConfidence * 1.5) * (0.4 + 0.6 * fade);
      // Kicks: a ring on every planet, from the side facing the camera (frame-accurate).
      if (ctx.bassHits < 0.3) kickArmed = true;
      if (kickArmed && ctx.bassHits > 0.55 && fade > 0.1) {
        kickArmed = false;
        const cam = path(s);
        for (const p of [...planets.values(), ...colossi.values()]) {
          const c = posOf(p);
          const v = [cam[0] - c[0] + (rng() - 0.5) * p.r * 0.5, cam[1] - c[1] + (rng() - 0.5) * p.r * 0.5, cam[2] - c[2]];
          const L = Math.hypot(v[0], v[1], v[2]) || 1;
          addRing(p, [v[0] / L, v[1] / L, v[2] / L], KICK_RING * Math.min(1, ctx.bassHits * 1.2) * fade * (p.r > 90 ? 0.6 : 1), KICK_RING_TAU);
        }
      }
      // Collisions on the beat grid; the drop's lands one beat after the drop.
      if (pendingDrop) { pendingDrop = false; startCollision(beatSec * 0.5, true, [40, 120]); lastCollideBeat = Math.floor(beats); }
      const every = es.section === 'drop' ? COLLIDE_EVERY.drop : ctx.intensitySmoothed > 0.55 ? COLLIDE_EVERY.loud : COLLIDE_EVERY.calm;
      if (every > 0 && Math.floor(beats) - lastCollideBeat >= every && Math.floor(beats) % 2 === 0) {
        lastCollideBeat = Math.floor(beats);
        startCollision(beatSec, false, [60, 180]);
      }
      for (let i = collisions.length - 1; i >= 0; i--) {
        const c = collisions[i];
        const A = planets.get(c.a), B = planets.get(c.b);
        if (!A || !B) { collisions.splice(i, 1); continue; }
        const t = time - c.t0;
        const total = A.r + B.r;
        // Approach (eased in: they accelerate into each other), then a slow, damped bounce back.
        const share = t < c.dur ? Math.pow(t / c.dur, 2.2) : 1 - BOUNCE * (1 - Math.exp(-(t - c.dur) / BOUNCE_TAU)) * Math.exp(-(t - c.dur) / (BOUNCE_TAU * 4));
        const move = c.gap * share * 0.5;
        const wa = B.r / total, wb = A.r / total;   // the smaller planet moves more
        A.off = [c.dir[0] * move * 2 * wa, c.dir[1] * move * 2 * wa, c.dir[2] * move * 2 * wa];
        B.off = [-c.dir[0] * move * 2 * wb, -c.dir[1] * move * 2 * wb, -c.dir[2] * move * 2 * wb];
        if (!c.hit && t >= c.dur) {
          c.hit = true;
          addRing(A, c.dir, HIT_RING, HIT_RING_TAU);
          addRing(B, [-c.dir[0], -c.dir[1], -c.dir[2]], HIT_RING, HIT_RING_TAU);
          if (c.flash && ctx.flash.request()) flash = 1;
        }
        if (t > c.dur + 10) collisions.splice(i, 1);
      }
    },

    draw(ctx: StyleContext, w: number, h: number, level: 'low' | 'medium' | 'high'): void {
      const pal = ctx.palette;
      const cam = ctx.camera;
      // Chase camera: on the path, looking ahead, banking into the curves.
      const eye = path(s);
      eye[0] += simplex2(time * 0.04, 1) * 1.2; eye[1] += simplex2(time * 0.035, 2) * 0.8;
      const ahead = path(s + 20);
      const f = norm([ahead[0] - eye[0] + simplex2(time * 0.02, 5) * 3, ahead[1] - eye[1] + simplex2(time * 0.02, 6) * 2, ahead[2] - eye[2]]);
      // Bank into the weave (the path's sideways curvature ahead).
      const curve = path(s + 24)[0] - 2 * path(s + 12)[0] + path(s)[0];
      const roll = cam.roll * 1.2 - curve * 0.045;
      let r = norm(cross(f, [0, 1, 0]));
      let u = cross(r, f);
      [r, u] = [add(mul(r, Math.cos(roll)), mul(u, Math.sin(roll))), add(mul(u, Math.cos(roll)), mul(r, -Math.sin(roll)))];
      const fov = 66 * Math.PI / 180 + (cam.fov - 52 * Math.PI / 180) + kick * 0.025;

      // The drawn planets (updateDrawn), each with its fade and its rings.
      const pl: number[] = [], sp: number[] = [], rg: number[] = [], vis: number[] = [];
      for (let i = 0; i < MAX_PL; i++) {
        const e = drawn[i];
        if (!e) {
          pl.push(0, -9999, 0, 0.01); sp.push(0, 10, 0, 0); vis.push(0);
          for (let k = 0; k < RINGS; k++) rg.push(0, 0, 0, 99);
          continue;
        }
        const c = posOf(e.p);
        pl.push(c[0], c[1], c[2], e.p.r);
        sp.push(e.p.spin, e.p.rows, e.p.tilt, e.p.seed);
        vis.push(smooth01(e.vis));
        for (let k = 0; k < RINGS; k++) {
          const g = e.p.rings[k];
          if (!g) { rg.push(0, 0, 0, 99); continue; }
          const a = ringEnv(g);
          rg.push(g.dir[0] * a, g.dir[1] * a, g.dir[2] * a, g.age);
        }
      }
      const glowK = clamp01(ctx.intensityGlow);
      // The light sources in the void (as Glass's studio, the same level in every palette).
      const studio = 1 + KICK_STUDIO * kick;
      const lo = mixc(pal.bg, pal.shade, 0.5).map((x) => x * 1.4) as RGB;
      const mid = toLuma(pal.secondary, LUMA_MID);
      const hi = toLuma(mixc(pal.highlight, pal.primary, 0.35), LUMA_HI);
      const key = mul(mixc([1, 1, 1], pal.highlight, 0.25), (1.8 + 1.2 * glowK));
      const rim = mul(pal.accent, 1.3 + 0.6 * glowK);
      const p = prog(level === 'low' ? 0 : 1);
      gl.useProgram(p.prog);
      setUniforms(gl, p, {
        u_res: [w, h], u_time: time, u_cam_pos: eye, u_cam_fwd: f, u_cam_right: r, u_cam_up: u, u_tan_half: Math.tan(fov / 2),
        u_steps: STEPS[level], u_count: drawn.length, u_pl: pl, u_spin: sp, u_rings: rg, u_vis: vis,
        u_wave_t: waveT, u_wave_amp: waveAmp,
        u_env_lo: lo, u_env_mid: mid, u_env_hi: hi, u_key: key, u_rim: rim, u_tint: mixc([1, 1, 1], pal.primary, 0.2),
        u_c0: pal.primary, u_c1: pal.secondary, u_c2: pal.accent, u_bg: pal.bg, u_studio: studio, u_sparkle: sparkle, u_fog: FOG, u_flash: flash,
        u_dent: DENT, u_beat: [beatPh, beatK], u_kick: kick,
      });
      drawQuad(gl, quadVAO);
    },

    dispose(): void { for (const x of Object.values(progs)) if (x) gl.deleteProgram(x.prog); },
  };
}

type V3 = [number, number, number];
const smooth01 = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const norm = (a: readonly number[]): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: readonly number[], k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mixc = (a: readonly number[], b: readonly number[], t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const toLuma = (c: readonly number[], target: number): V3 => {
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const k = Math.min(2.5, Math.max(0.4, target / Math.max(l, 1e-3)));
  return [c[0] * k, c[1] * k, c[2] * k];
};
