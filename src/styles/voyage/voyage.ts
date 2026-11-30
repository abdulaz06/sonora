/**
 * Voyage — a long camera flight through a raymarched Mandelbox (ref 12).
 *
 * The camera follows a spline laid through open space by a CPU mirror of the
 * distance estimator (mandelbox.ts), so it never clips the walls; its speed
 * is relative to the local clearance, so tight passages and big halls both
 * read at a comfortable pace. Beyond the fractal lies a thin landscape on the
 * inside of a giant cylinder (march.frag), rising on both sides into the sky.
 *
 * The landscape never reacts to beats; the fractal and the camera do.
 *   presence     → slow fold parameters and melt
 *   bass hits    → fold breath, emissive veins, slight chromatic split
 *   beat         → corkscrew twist of the fractal ahead (alternating)
 *   highs        → iridescent sheen
 *   beat         → alternating roll sway + a short FOV breath
 *   intensity    → flight speed and glow; build → faster, wider
 *   drop         → dive: surge, wide-angle punch and one barrel roll
 *   breakdown    → slower, deeper fog
 *
 * Performance: the march runs at a fraction of the scene resolution with a
 * per-frame sub-pixel jitter and a temporal upscale (resolve.frag); the step
 * budget adapts to the measured frame time. Low is genuinely lighter (fewer
 * pixels, steps, iterations, no extra AO taps).
 */

import { clamp, clamp01, createRng, expApproach, spring, type Vec3 } from '../../engine/math';
import { simplex2 } from '../../engine/noise';
import type { SonoraEvent } from '../../engine/events';
import type { QualityLevel, QualityParams } from '../../engine/quality';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { bindTarget, createTarget, deleteTarget, drawQuad, makeProgram, PingPong, setUniforms, withIncludes, type Target } from '../shared/gl';
import { cross, FlightPath, norm, type BoxParams, type FlightSpace } from './mandelbox';

import noiseSrc from '../shared/noise.glsl?raw';
import marchFrag from './shaders/march.frag?raw';
import resolveFrag from './shaders/resolve.frag?raw';
import presentFrag from './shaders/present.frag?raw';
import backdropSrc from './shaders/backdrop.glsl?raw';
import layoutSrc from './shaders/layout.glsl?raw';
import heightBakeFrag from './shaders/heightbake.frag?raw';
import { loadVoyageTextures, type VoyageTextures } from './textures';
import landBakeFrag from './shaders/landbake.frag?raw';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';

// ── Tuning ──────────────────────────────────────────────────────
interface Budget { marchScale: number; vistaScale: number; steps: number; iters: number; detail: number; ao: boolean; blend: number }
const BUDGET: Record<QualityLevel, Budget> = {
  low: { marchScale: 0.5, vistaScale: 0.5, steps: 56, iters: 8, detail: 1.6, ao: false, blend: 0.2 },
  medium: { marchScale: 0.5, vistaScale: 0.7, steps: 88, iters: 10, detail: 1.1, ao: true, blend: 0.15 },
  high: { marchScale: 0.75, vistaScale: 1.0, steps: 130, iters: 12, detail: 0.8, ao: true, blend: 0.12 },
};
/** Fractal parameters and the flight space inside the box. */
const BASE: BoxParams = { scale: 2.9, minR2: 0.25, fold: 1.0 };
const SPACE: FlightSpace = { bound: 3.0, clearance: 0.16 };
/** Melting warp: amplitude (world units) base / from mids / from builds, frequency. */
const WARP_BASE = 0.01;
const WARP_MID = 0.016;
const WARP_BUILD = 0.012;
const WARP_FREQ = 2.6;
/** Fractal beat reactions (the landscape never moves): bass fold breath, and a
 * corkscrew ahead of the camera on beats (rad per world unit: base + kick). */
const FOLD_BREATH = 0.035;
const TWIST_BASE = 0.004;
const TWIST_BEAT = 0.016;
/** Landscape cylinder: radius, and how far below the fractal's centre its floor lies. */
const LAND_R = 30;
const LAND_FLOOR = 9;
/** Building march steps per quality (wide shots). */
const LAND_STEPS: Record<QualityLevel, number> = { low: 32, medium: 56, high: 80 };
/** Backdrop looks, the City layout texture (size, z range) and aerial haze. */
type Backdrop = 'void' | 'city' | 'ocean';
const BACKDROP_INDEX: Record<Backdrop, number> = { void: 0, city: 1, ocean: 2 };
const LAND_TEX = 2048;
const LAND_ZSPAN = 240;
const LAND_FOG = 0.0105;
/** Wave bands for Ocean and the City's lakes: (direction angle, wavelength, amplitude, steepness).
 * Two swell trains down the axis, then wind waves and chop across. */
const WAVES = new Float32Array([
  0.08, 34, 1.7, 0.55, -0.28, 19, 0.85, 0.6, 0.42, 11, 0.42, 0.7, -0.65, 6.3, 0.2, 0.75,
  0.95, 3.7, 0.1, 0.8, -1.2, 2.2, 0.055, 0.8, 1.6, 1.3, 0.03, 0.8, -0.4, 0.8, 0.018, 0.8,
]);
/** Per quality: wave bands shaded, soft-shadow taps, horizon AO taps. */
const WORLD_TAPS: Record<QualityLevel, { waves: number; shadow: number; ao: number }> = {
  low: { waves: 5, shadow: 0, ao: 0 }, medium: { waves: 6, shadow: 8, ao: 4 }, high: { waves: 8, shadow: 14, ao: 6 },
};
/** City textures fade in over this long when they arrive mid-flight (s). */
const TEX_FADE_S = 0.6;
/** Wide shots: after this long without one (s), a calm moment also pulls out. */
const VISTA_IDLE_S = 60;
/** Exit: give up flying out after this long and stay inside (no cut: D101) (s); "outside" = |p|∞ beyond. */
const EXIT_MAX_S = 12;
const OUTSIDE = 4.5;
/** Exit flight speed multiplier (a purposeful fly-out, even in a breakdown), and the least it flies (m/s), reached over EXIT_RAMP_S
 * (in a quiet breakdown the clearance-relative speed covered barely a metre in the time: every wide shot ended as a cut). */
const EXIT_SPEED = 3.5;
const EXIT_MIN_V = 0.9;
const EXIT_RAMP_S = 1.2;
/** Vista: ease-in time, camera height and look-down-the-axis target (Ocean). */
const VISTA_EASE = 3.5;
const VISTA_Y = -1.5;
const VISTA_LOOK: Vec3 = [0, -3, 55];
/** Vista ends when the music picks up (intensity this far above where it
 * was, or a build / drop), or after the max (s). Idle-triggered shots are
 * shorter. Return: ease back to the exit, then replay the exit path backwards. */
const VISTA_PICKUP = 0.12;
const VISTA_IDLE_HOLD = 8;
const VISTA_MAX = 10;
const RETURN_EASE = 1.6;
const RETURN_RATE = 2;
/** Look-up shot (City): orbit radius and the camera height beside the fractal. */
const LOOKUP_R = 7.5;
const LOOKUP_Y = -2.5;
const LOOKUP_Z = -28;
/** Where on the ceiling (z) the look-up shot aims: the featured district sits around z = 0. */
const LOOKUP_AIM_Z = 6;
/** Wide shots: the fractal swells to FRAC_SWELL × over FRAC_GROW_TAU (s) and lifts by FRAC_LIFT (m) so it never meets the
 * ground; it shrinks back as the camera returns (FRAC_RETURN_TAU) or dives in (FRAC_DIVE_TAU) (D101: huge, coming at you). */
const FRAC_SWELL = 1.8;
const FRAC_LIFT = 1.6;
const FRAC_GROW_TAU = 2.4;
const FRAC_RETURN_TAU = 0.45;
const FRAC_DIVE_TAU = 0.2;
/** The fractal's half size (m) at scale 1; its corners reach √3 × that. Wide-shot cameras keep FRAC_MARGIN (m) past the corners. */
const FRAC_HALF = 4.5;
const FRAC_MARGIN = 1.7;
/** Void shot: the camera starts this much further (m) and creeps in over the shot (the fractal comes at you). */
const FRACTAL_CREEP = 4;
/** Dive back in (s) and the wide-shot field of view (deg). */
const DIVE_IN_S = 1.0;
const FOV_VISTA = 72;
/** Camera safety: push away from walls closer than this x clearance. */
const SAFE_K = 0.35;
/** Presence modulation of scale / minR2 (slow: seconds). */
const SCALE_MOD = 0.07;
const MINR_MOD = 0.06;
/** Flight speed in clearances per second at intensity 0 / 1. */
const SPEED_MIN = 0.35;
const SPEED_MAX = 1.9;
/** Field of view (deg): base, build widening, beat breath, drop punch. */
const FOV = 64;
const FOV_BUILD = 10;
const FOV_BEAT = 7;
const FOV_DROP = 24;
/** Beat roll sway impulse (rad/s) and slow wander (rad). */
const ROLL_KICK = 1.4;
const ROLL_WANDER = 0.45;
/** Drop dive: extra speed multiplier and decay (s); barrel roll duration (s). */
const DIVE_SPEED = 3.8;
const DIVE_TAU = 1.8;
const BARREL_S = 1.5;
/** Adaptive step budget: target frame interval (ms). */
const TARGET_MS = 1000 / 60;
const FAR = 14;
/** Far limit outside the fractal, so the whole structure stays in the shot. */
const FAR_VISTA = 40;
const HALTON: [number, number][] = [];
for (let i = 1; i <= 8; i++) {
  const h = (b: number): number => { let f = 1, r = 0, n = i; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; };
  HALTON.push([h(2) - 0.5, h(3) - 0.5]);
}

const smooth01 = (x: number): number => x * x * (3 - 2 * x);

export function createVoyageStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0xf4ac);
  let quality = deps.quality;
  const march = makeProgram(gl, fullscreenVert, withIncludes(marchFrag, { noise: noiseSrc, backdrop: withIncludes(backdropSrc, { layout: layoutSrc }) }));
  let backdrop: Backdrop = 'void';
  // City layout: baked once on first use (terrain, water, cities, forests).
  let landTex: Target | null = null;
  function ensureLand(): void {
    if (landTex) return;
    landTex = createTarget(gl, LAND_TEX, LAND_TEX, { internal: gl.RGBA16F, filter: gl.LINEAR });
    gl.bindTexture(gl.TEXTURE_2D, landTex.tex[0]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const bake = makeProgram(gl, fullscreenVert, withIncludes(landBakeFrag, { noise: noiseSrc }));
    bindTarget(gl, landTex);
    gl.disable(gl.BLEND);
    gl.useProgram(bake.prog);
    setUniforms(gl, bake, { u_size: [LAND_TEX, LAND_TEX], u_r: LAND_R, u_zspan: LAND_ZSPAN });
    drawQuad(gl, quadVAO);
    gl.deleteProgram(bake.prog);
  }
  // City textures (aerial imagery and materials): loaded the first time City shows.
  let tex: VoyageTextures | null = null;
  let texReq: Promise<void> | null = null;
  let texMix = 0;
  let texFailed = false;
  const blankArray = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, blankArray);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  const requestTextures = (): Promise<void> => {
    if (!deps.loadAssets || texFailed) return Promise.resolve();
    texReq ??= loadVoyageTextures(gl).then((t) => { tex = t; }, (e: unknown) => { texFailed = true; console.warn('sonora: Voyage textures failed to load', e); });
    return texReq;
  };
  // The City's height field, baked from the layout (and the imagery once it's here).
  let heightTex: Target | null = null;
  let heightBakedWith: 'none' | 'plain' | 'tex' = 'none';
  function ensureHeights(): void {
    const want = tex ? 'tex' : 'plain';
    if (!landTex || heightBakedWith === want) return;
    if (!heightTex) {
      heightTex = createTarget(gl, LAND_TEX, LAND_TEX, { internal: gl.RGBA16F, filter: gl.LINEAR });
      gl.bindTexture(gl.TEXTURE_2D, heightTex.tex[0]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const bake = makeProgram(gl, fullscreenVert, withIncludes(heightBakeFrag, { layout: layoutSrc }));
    bindTarget(gl, heightTex);
    gl.disable(gl.BLEND);
    gl.useProgram(bake.prog);
    setUniforms(gl, bake, { u_size: [LAND_TEX, LAND_TEX], u_land_r: LAND_R, u_zspan: LAND_ZSPAN, u_land_tex: landTex.tex[0], u_tex_aerial: tex ? tex.aerial : blankArray, u_tex: tex ? 1 : 0 });
    drawQuad(gl, quadVAO);
    gl.deleteProgram(bake.prog);
    heightBakedWith = want;
  }
  const resolve = makeProgram(gl, fullscreenVert, resolveFrag);
  const present = makeProgram(gl, fullscreenVert, presentFrag);
  let low: Target | null = null;
  let hist: PingPong | null = null;
  let resetHist = true;

  // Live fractal parameters (read by the path planner too).
  const params: BoxParams = { ...BASE, warpAmp: WARP_BASE, warpFreq: WARP_FREQ, warpTime: 0, lip: 1 };
  const path = new FlightPath(() => params, () => SPACE, rng);

  let time = 0;
  let frameIdx = 0;
  let pos: Vec3 = path.sample(0);
  let fwd: Vec3 = [0, 0, -1];
  let up: Vec3 = [0, 1, 0];
  let roll = 0, rollVel = 0, rollSign = 1;
  let fov = FOV, fovVel = 0;
  let dive = 0;
  let barrelT = 99, barrelSign = 1;
  let flashEnv = 0;
  let scaleS = 0, minrS = 0, veins = 0;
  let fogS = 0.16;
  let warpMid = 0;
  let twistEnv = 0, twistSign = 1;
  const safe: Vec3 = [0, 0, 0];
  let stepScale = 1;
  let lastReal = -1, realMs = TARGET_MS;
  let prev: { pos: Vec3; right: Vec3; up: Vec3; fwd: Vec3; tan: number } | null = null;
  // Wide shots
  type Mode = 'inside' | 'exit' | 'vista' | 'return' | 'dive';
  type Shot = 'axis' | 'lookup' | 'fractal';
  let shot: Shot = 'axis';
  let lookupNext = true;
  let entryGlow = 0;
  const trailPos: Vec3[] = [];
  const trailFwd: Vec3[] = [];
  let retFrom: { pos: Vec3; fwd: Vec3 } = { pos: [0, 0, 0], fwd: [0, 0, 1] };
  let mode: Mode = 'inside';
  let modeT = 0;
  let lastVista = 0;
  let vistaIdle = false;
  let vistaFrom: { pos: Vec3; fwd: Vec3 } = { pos: [0, 0, 0], fwd: [0, 0, 1] };
  let vistaAngle = 0;
  let diveFrom: Vec3 = [0, 0, 0];
  /** The fractal's scale in the world (1 inside; it swells in wide shots) and its lift. */
  let fracS = 1;
  const fracLift = (): number => FRAC_LIFT * (fracS - 1) / (FRAC_SWELL - 1);
  let diveTo: Vec3 = [0, 0, 0];

  function setMode(m: Mode): void { mode = m; modeT = 0; }

  function startVista(cut: boolean): void {
    path.setGoal(null);
    vistaFrom = { pos: [...pos], fwd: [...fwd] };
    vistaAngle = Math.atan2(pos[2], pos[0]) || 0;
    // Which shot: Void shows the fractal among the stars, Ocean looks down the
    // axis at the swells, City alternates the axis view and the city overhead.
    if (backdrop === 'void') shot = 'fractal';
    else if (backdrop === 'ocean') shot = 'axis';
    else { shot = lookupNext ? 'lookup' : 'axis'; lookupNext = !lookupNext; }
    if (cut) { resetHist = true; trailPos.length = 0; trailFwd.length = 0; }
    setMode('vista');
  }

  /** Fly back in: retrace the exit path (collision-free) if we have one. */
  function startReturn(): void {
    if (trailPos.length < 12) { startDive(); return; }
    retFrom = { pos: [...pos], fwd: [...fwd] };
    setMode('return');
  }

  function startDive(): void {
    path.reset();
    diveFrom = [...pos];
    diveTo = path.sample(0);
    setMode('dive');
  }

  /** Wide-shot camera position / look target / up hint at time t into the shot. */
  function vistaPose(t: number): { p: Vec3; look: Vec3; upHint: Vec3 } {
    const a = vistaAngle + t * 0.035;
    // Every shot keeps the (swelling) fractal close and big in the frame, seen from low down so it towers.
    const h = FRAC_HALF * fracS, lift = fracLift();
    const clear = Math.sqrt(3) * h + FRAC_MARGIN;
    if (shot === 'lookup') {
      // Back down the axis from the fractal, looking up at an angle so the
      // towers overhead show in profile, hanging down, past the fractal.
      const z = Math.min(LOOKUP_Z * 0.45, -(clear + 2.5));
      // Aimed so the fractal fills the lower frame and the city wraps overhead.
      const p: Vec3 = [Math.cos(a * 0.6) * LOOKUP_R * 0.8, LOOKUP_Y + 0.6 * Math.sin(t * 0.2), z + Math.sin(a * 0.6) * 2];
      return { p, look: [p[0] * 0.2, lift + 1.3 * h, LOOKUP_AIM_Z * 0.3], upHint: [0, 1, 0] };
    }
    if (shot === 'fractal') {
      // Low orbit just past the corners, creeping in: its edges sweep by overhead.
      const r = clear + FRACTAL_CREEP * (1 - smooth01(Math.min(1, t / 9)));
      const p: Vec3 = [Math.cos(a) * r, lift - 0.3 * h + 0.25 * h * Math.sin(t * 0.13), Math.sin(a) * r];
      return { p, look: [0, lift + 0.15 * h, 0], upHint: [0, 1, 0] };
    }
    // Ocean: behind the fractal, off to one side, looking down the axis at the swells past it.
    const side = Math.sin(a * 2) >= 0 ? 1 : -1;
    const p: Vec3 = [side * (h * 1.05 + FRAC_MARGIN) + Math.cos(a) * 1.5, Math.min(VISTA_Y + 1.2 * Math.sin(t * 0.11), lift - 0.35 * h), -(clear + 3) + Math.sin(a) * 2];
    return { p, look: [VISTA_LOOK[0] * 0.3 + p[0] * 0.2, VISTA_LOOK[1], VISTA_LOOK[2]], upHint: [0, 1, 0] };
  }

  function ensure(w: number, h: number): void {
    const b = BUDGET[quality.level];
    // Wide shots render sharper (the landscape is the subject there).
    const sc = mode === 'vista' || mode === 'return' ? b.vistaScale : b.marchScale;
    const lw = Math.max(32, Math.round(w * sc)), lh = Math.max(32, Math.round(h * sc));
    if (!low || low.w !== lw || low.h !== lh) {
      deleteTarget(gl, low);
      low = createTarget(gl, lw, lh, { internal: gl.RGBA16F, filter: gl.LINEAR });
      resetHist = true;
    }
    if (!hist || hist.read.w !== w || hist.read.h !== h) {
      hist?.dispose();
      hist = new PingPong(gl, w, h, { internal: gl.RGBA16F, filter: gl.LINEAR });
      resetHist = true;
    }
  }

  function restart(): void {
    path.reset();
    pos = path.sample(0);
    const ahead = path.sample(SPACE.clearance);
    fwd = norm([ahead[0] - pos[0], ahead[1] - pos[1], ahead[2] - pos[2]]);
    resetHist = true;
    prev = null;
  }

  /** Camera on the vista orbit or diving back in (no planner). */
  function flyScripted(ctx: StyleContext, dt: number): void {
    const es = ctx.eventState;
    const fade = ctx.fadeInOut;
    let target: Vec3, look: Vec3;
    let upHint: Vec3 = [0, 1, 0];
    const lerp3 = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    if (mode === 'vista') {
      const e = Math.min(1, modeT / VISTA_EASE);
      const k = e * e * (3 - 2 * e);
      const vp = vistaPose(modeT);
      target = lerp3(vistaFrom.pos, vp.p, k);
      const ahead: Vec3 = [vistaFrom.pos[0] + vistaFrom.fwd[0] * 4, vistaFrom.pos[1] + vistaFrom.fwd[1] * 4, vistaFrom.pos[2] + vistaFrom.fwd[2] * 4];
      look = lerp3(ahead, vp.look, k);
      upHint = k > 0.5 ? vp.upHint : [0, 1, 0];
      pos = target;
    } else if (mode === 'return') {
      // Ease back to where the exit ended, then retrace the exit backwards.
      const n = trailPos.length;
      const end = trailPos[n - 1];
      const endIn: Vec3 = [end[0] - trailFwd[n - 1][0] * 3, end[1] - trailFwd[n - 1][1] * 3, end[2] - trailFwd[n - 1][2] * 3];
      if (modeT < RETURN_EASE) {
        const e = modeT / RETURN_EASE;
        const k = e * e * (3 - 2 * e);
        pos = lerp3(retFrom.pos, end, k);
        const ahead: Vec3 = [retFrom.pos[0] + retFrom.fwd[0] * 4, retFrom.pos[1] + retFrom.fwd[1] * 4, retFrom.pos[2] + retFrom.fwd[2] * 4];
        look = lerp3(ahead, endIn, k);
      } else {
        const fi = (n - 1) - (modeT - RETURN_EASE) * 60 * RETURN_RATE;
        if (fi <= 0) {
          const f0 = trailFwd[0];
          path.restartAt(trailPos[0], [-f0[0], -f0[1], -f0[2]]);
          pos = [...trailPos[0]];
          lastVista = time;
          trailPos.length = 0; trailFwd.length = 0;
          setMode('inside');
          return;
        }
        const i0 = Math.floor(fi), k = fi - i0;
        const i1 = Math.min(n - 1, i0 + 1);
        pos = lerp3(trailPos[i0], trailPos[i1], k);
        const f = lerp3(trailFwd[i0], trailFwd[i1], k);
        look = [pos[0] - f[0] * 3, pos[1] - f[1] * 3, pos[2] - f[2] * 3];
      }
    } else {
      // Dive: accelerate from the vista into the fractal; hand over to the
      // planner at the end (masked by speed, the FOV punch and the roll).
      const e = Math.min(1, modeT / DIVE_IN_S);
      const k = e * e * e;
      pos = [diveFrom[0] + (diveTo[0] - diveFrom[0]) * k, diveFrom[1] + (diveTo[1] - diveFrom[1]) * k, diveFrom[2] + (diveTo[2] - diveFrom[2]) * k];
      look = path.sample(SPACE.clearance * 4);
      if (e >= 1) {
        resetHist = true;
        lastVista = time;
        setMode('inside');
        const ahead = path.sample(SPACE.clearance);
        fwd = norm([ahead[0] - pos[0], ahead[1] - pos[1], ahead[2] - pos[2]]);
        return;
      }
    }
    const fwdT = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
    const k = expApproach(dt, mode === 'dive' ? 0.12 : 0.6);
    fwd = norm([fwd[0] + (fwdT[0] - fwd[0]) * k, fwd[1] + (fwdT[1] - fwd[1]) * k, fwd[2] + (fwdT[2] - fwd[2]) * k]);
    const lean = expApproach(dt, 1.5);
    up = [up[0] + upHint[0] * lean, up[1] + upHint[1] * lean, up[2] + upHint[2] * lean];
    const d = up[0] * fwd[0] + up[1] * fwd[1] + up[2] * fwd[2];
    up = norm([up[0] - fwd[0] * d, up[1] - fwd[1] * d, up[2] - fwd[2] * d]);
    // Beat camera still works out here: roll sway and FOV breath.
    const onBeat = ctx.beatConfidence > 0.3 ? ctx.beatOnset : ctx.bassHits > 0.75 && veins === ctx.bassHits;
    if (onBeat && fade > 0.05) {
      rollVel += ROLL_KICK * 0.6 * rollSign * (0.4 + 0.6 * fade);
      rollSign = -rollSign;
      fovVel += FOV_BEAT * 6 * (0.5 + 0.5 * fade);
    }
    [roll, rollVel] = spring(roll, rollVel, 0.15 * simplex2(time * 0.05, 11), 2.2, dt);
    const fovT = mode === 'vista' ? FOV_VISTA : mode === 'return' ? FOV : FOV + FOV_DROP * 0.5;
    [fov, fovVel] = spring(fov, fovVel, fovT, 3, dt);
    dive *= Math.exp(-dt / DIVE_TAU);
    barrelT += dt;
    flashEnv *= Math.exp(-dt / 0.22);
    // Wide shots: thin air, so the (swollen, distant) fractal reads clearly against the world.
    const fogT = mode === 'vista' ? 0.012 : es.section === 'breakdown' ? 0.3 : 0.14;
    fogS += (fogT - fogS) * expApproach(dt, 1.2);
  }

  return {
    id: 'voyage',

    onEvent(e: SonoraEvent, ctx: StyleContext): void {
      if (e.type === 'drop') {
        // Out on a wide shot: the drop dives back into the fractal.
        if (mode === 'vista' || mode === 'exit' || mode === 'return') startDive();
        // The drop belongs to the camera: surge, wide-angle punch, barrel roll.
        if (ctx.flash.request()) flashEnv = 1;
        dive = 1;
        fovVel += FOV_DROP * 6;
        barrelT = 0;
        barrelSign = rng() < 0.5 ? -1 : 1;
      } else if (e.type === 'bigHit') {
        rollVel += ROLL_KICK * 1.4 * rollSign;
        rollSign = -rollSign;
      } else if (e.type === 'trackChange') {
        path.setGoal(null);
        setMode('inside');
        restart();
      }
    },

    update(ctx: StyleContext): void {
      const dt = ctx.dt;
      time += dt;
      const fade = ctx.fadeInOut;
      const es = ctx.eventState;

      // Adaptive step budget from the real frame interval (offline renders: the full budget, so frames never depend on timing).
      if (ctx.offline) stepScale = 1;
      else {
        const now = performance.now();
        if (lastReal > 0) realMs += (Math.min(now - lastReal, 100) - realMs) * 0.05;
        lastReal = now;
        if (realMs > TARGET_MS * 1.12) stepScale = Math.max(0.55, stepScale - 0.01);
        else if (realMs < TARGET_MS * 0.9) stepScale = Math.min(1, stepScale + 0.004);
      }

      // Fractal parameters drift with presence over seconds; never on beats.
      scaleS += (ctx.midPresence - scaleS) * expApproach(dt, 2.5);
      minrS += (ctx.highPresence - minrS) * expApproach(dt, 3);
      veins = Math.max(veins * Math.exp(-dt / 0.16), ctx.bassHits);
      params.scale = BASE.scale - SCALE_MOD * (scaleS - 0.4) + 0.02 * simplex2(time * 0.03, 7);
      params.minR2 = clamp(BASE.minR2 + MINR_MOD * (minrS - 0.3), 0.12, 0.5);
      params.fold = BASE.fold + FOLD_BREATH * veins;
      warpMid += (ctx.midPresence - warpMid) * expApproach(dt, 2);
      params.warpAmp = (WARP_BASE + WARP_MID * warpMid + WARP_BUILD * es.buildProgress) * (0.5 + 0.5 * fade);
      params.warpTime = time;
      params.lip = 1 / (1 + params.warpAmp * WARP_FREQ * 2.5 + (TWIST_BASE + TWIST_BEAT) * 6);

      // Wide shots: pull out in breakdowns, or at a calm moment after a minute.
      modeT += dt;
      if (mode === 'inside' && modeT > 4 && es.section !== 'silence') {
        const calm = es.section !== 'build' && es.section !== 'drop' && es.dropEnvelope < 0.1 && ctx.intensityGlow < 0.55;
        const breakdown = es.section === 'breakdown';
        if (breakdown || (time - lastVista > VISTA_IDLE_S && calm)) {
          vistaIdle = !breakdown;
          entryGlow = ctx.intensityGlow;
          trailPos.length = 0; trailFwd.length = 0;
          // Head outward through the structure toward a point beyond the box.
          const out = norm([pos[0] || 0.1, pos[1] * 0.3, pos[2] || 0.1]);
          path.setGoal([out[0] * 14, out[1] * 14, out[2] * 14]);
          setMode('exit');
        }
      }
      // The music picking up ends a wide shot (or cancels a fly-out).
      const pickup = ctx.intensityGlow > entryGlow + VISTA_PICKUP || es.section === 'build' || es.section === 'drop'
        || (!vistaIdle && es.section !== 'breakdown');
      if (mode === 'exit') {
        trailPos.push([...pos]); trailFwd.push([...fwd]);
        const outside = Math.max(Math.abs(pos[0]), Math.abs(pos[1]), Math.abs(pos[2])) > OUTSIDE;
        if (pickup) { path.setGoal(null); lastVista = time; setMode('inside'); }
        else if (outside) startVista(false);
        // No way out in time: stay inside (never a cut) and try again in a while.
        else if (modeT > EXIT_MAX_S) { path.setGoal(null); lastVista = time - VISTA_IDLE_S * 0.5; trailPos.length = 0; trailFwd.length = 0; setMode('inside'); }
      }
      if (mode === 'vista' && (pickup || modeT > (vistaIdle ? VISTA_IDLE_HOLD : VISTA_MAX))) startReturn();
      // The fractal swells while we're out, and is back to its own size before the camera reaches it.
      const swellTo = mode === 'vista' ? FRAC_SWELL : 1;
      const swellTau = mode === 'vista' ? FRAC_GROW_TAU : mode === 'dive' ? FRAC_DIVE_TAU : FRAC_RETURN_TAU;
      fracS += (swellTo - fracS) * expApproach(dt, swellTau);
      if (mode === 'inside' || mode === 'exit') fracS = 1;
      if (mode === 'vista' || mode === 'dive' || mode === 'return') {
        flyScripted(ctx, dt);
        return;
      }

      // Flight.
      dive *= Math.exp(-dt / DIVE_TAU);
      const sp = SPACE;
      const clear = clamp(path.de(pos), sp.clearance * 0.2, sp.clearance * 3);
      const speed = clear * (SPEED_MIN + (SPEED_MAX - SPEED_MIN) * ctx.intensitySmoothed + 0.8 * es.buildProgress)
        * (0.3 + 0.7 * fade) * (mode === 'exit' ? EXIT_SPEED : es.section === 'breakdown' ? 0.6 : 1) * (1 + DIVE_SPEED * dive);
      const exitFloor = mode === 'exit' ? EXIT_MIN_V * smooth01(Math.min(1, modeT / EXIT_RAMP_S)) : 0;
      path.advance(Math.max(speed, exitFloor) * dt);
      const onPath = path.sample(0);
      // Safety: if the warping walls come too close, ease away.
      const here: Vec3 = [onPath[0] + safe[0], onPath[1] + safe[1], onPath[2] + safe[2]];
      const dHere = path.de(here);
      if (dHere < SAFE_K * sp.clearance) {
        const e = 0.01;
        const g = norm([
          path.de([here[0] + e, here[1], here[2]]) - dHere,
          path.de([here[0], here[1] + e, here[2]]) - dHere,
          path.de([here[0], here[1], here[2] + e]) - dHere,
        ]);
        const push = (SAFE_K * sp.clearance - dHere) * Math.min(1, dt * 8);
        safe[0] += g[0] * push; safe[1] += g[1] * push; safe[2] += g[2] * push;
      } else {
        const k0 = Math.exp(-dt / 2);
        safe[0] *= k0; safe[1] *= k0; safe[2] *= k0;
      }
      pos = [onPath[0] + safe[0], onPath[1] + safe[1], onPath[2] + safe[2]];
      const look = path.sample(Math.max(sp.clearance, clear * 2.5));
      const fwdT = norm([look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]]);
      const k = expApproach(dt, 0.45);
      fwd = norm([fwd[0] + (fwdT[0] - fwd[0]) * k, fwd[1] + (fwdT[1] - fwd[1]) * k, fwd[2] + (fwdT[2] - fwd[2]) * k]);
      // Keep "up" orthogonal, leaning gently toward world up.
      const lean = expApproach(dt, 4);
      up = [up[0], up[1] + lean, up[2]];
      const d = up[0] * fwd[0] + up[1] * fwd[1] + up[2] * fwd[2];
      up = norm([up[0] - fwd[0] * d, up[1] - fwd[1] * d, up[2] - fwd[2] * d]);

      // Beat: alternating roll sway and a short FOV breath (camera only).
      const onBeat = ctx.beatConfidence > 0.3 ? ctx.beatOnset : ctx.bassHits > 0.75 && veins === ctx.bassHits;
      if (onBeat && fade > 0.05) {
        rollVel += ROLL_KICK * rollSign * (0.4 + 0.6 * fade) * (0.6 + 0.8 * ctx.responsiveness);
        rollSign = -rollSign;
        fovVel += FOV_BEAT * 9 * (0.5 + 0.5 * fade) * (0.6 + 0.8 * ctx.responsiveness);
        twistEnv = 1;
        twistSign = -twistSign;
      }
      twistEnv *= Math.exp(-dt / 0.35);
      [roll, rollVel] = spring(roll, rollVel, ROLL_WANDER * simplex2(time * 0.05, 11), 2.2, dt);
      const fovT = FOV + FOV_BUILD * es.buildProgress;
      [fov, fovVel] = spring(fov, fovVel, fovT, 5, dt);
      barrelT += dt;
      flashEnv *= Math.exp(-dt / 0.22);
      const fogT = es.section === 'breakdown' ? 0.3 : es.section === 'silence' ? 0.24 : 0.14;
      fogS += (fogT - fogS) * expApproach(dt, 1.5);
    },

    ready(): Promise<void> {
      if (backdrop !== 'city') return Promise.resolve();
      return requestTextures().then(() => { if (tex) texMix = 1; });
    },

    render(ctx: StyleContext): void {
      // Heights are baked at once (plain), and again with the imagery when it arrives.
      if (backdrop === 'city') { ensureLand(); void requestTextures(); ensureHeights(); }
      if (tex) texMix = Math.min(1, texMix + ctx.dt / TEX_FADE_S);
      ensure(ctx.width, ctx.height);
      const L = low!, H = hist!;
      const b = BUDGET[quality.level];
      const pal = ctx.palette;
      const aspect = ctx.width / ctx.height;
      const tan = Math.tan(((Math.min(fov, 120) * Math.PI) / 180) / 2);
      // Drop barrel roll: one full eased turn.
      const bt = clamp01(barrelT / BARREL_S);
      const barrel = barrelSign * Math.PI * 2 * bt * bt * (3 - 2 * bt);
      // Camera basis with roll.
      const r0 = norm(cross(fwd, up));
      const u0 = cross(r0, fwd);
      const rl = roll + barrel + ctx.camera.rotation * 0.3;
      const cr = Math.cos(rl), sr = Math.sin(rl);
      const right: Vec3 = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
      const camUp: Vec3 = [u0[0] * cr - r0[0] * sr, u0[1] * cr - r0[1] * sr, u0[2] * cr - r0[2] * sr];
      const jit = HALTON[frameIdx % HALTON.length];
      frameIdx++;
      // The sun sits toward one end of the cylinder axis, like a habitat's end cap.
      const sun = norm([0.12, 0.3, 1]);
      const fade = ctx.fadeInOut;

      gl.disable(gl.BLEND);
      bindTarget(gl, L);
      gl.useProgram(march.prog);
      setUniforms(gl, march, {
        u_res: [L.w, L.h], u_jitter: jit, u_cam_pos: pos, u_cam_right: right, u_cam_up: camUp, u_cam_fwd: fwd,
        u_tan_half: tan, u_aspect: aspect,
        u_warp_amp: params.warpAmp ?? 0, u_warp_freq: WARP_FREQ, u_lip: params.lip ?? 1, u_frac_xf: [0, fracLift(), 0, fracS],
        u_twist: (TWIST_BASE + TWIST_BEAT * twistEnv * (0.6 + 0.8 * ctx.responsiveness)) * twistSign,
        u_backdrop: BACKDROP_INDEX[backdrop], u_land_tex: landTex ? landTex.tex[0] : H.read.tex[0], u_zspan: LAND_ZSPAN, u_land_fog: LAND_FOG,
        u_land_r: LAND_R, u_land_cy: LAND_R - LAND_FLOOR, u_land_steps: LAND_STEPS[quality.level],
        u_scale: params.scale, u_min_r2: params.minR2, u_fold: params.fold, u_iters: b.iters,
        u_steps: Math.round(b.steps * stepScale), u_detail: b.detail, u_far: mode === 'inside' ? FAR : FAR_VISTA, u_ao_on: b.ao,
        u_sun: sun, u_bg: pal.bg, u_c0: pal.primary, u_c1: pal.secondary, u_c2: pal.accent, u_c3: pal.highlight,
        // Against Void's dark sky the bass-lit veins read stronger: keep them gentler there.
        u_time: time, u_pulse: clamp01(veins) * (0.4 + 0.6 * fade) * (backdrop === 'void' ? 0.55 : 1),
        u_glow: clamp01(0.5 * ctx.intensityGlow + 0.5 * ctx.eventState.buildProgress + 0.6 * ctx.eventState.dropEnvelope) * fade,
        u_shimmer: clamp01(0.6 * ctx.highPresence + 0.6 * ctx.highHits) * fade,
        u_fog: fogS, u_light: 0.45 + 0.55 * fade,
        u_tex: tex ? texMix : 0, u_q: quality.level === 'high' ? 2 : quality.level === 'medium' ? 1 : 0,
        u_waves: WAVES, u_wave_n: WORLD_TAPS[quality.level].waves, u_wave_march: 4,
        u_shadow_n: WORLD_TAPS[quality.level].shadow, u_ao_n: WORLD_TAPS[quality.level].ao,
        u_tex_detail: tex ? tex.detail : blankArray, u_tex_aerial: tex ? tex.aerial : blankArray,
        u_height_tex: heightTex && heightBakedWith !== 'none' ? heightTex.tex[0] : H.read.tex[0], u_hbaked: heightTex && heightBakedWith !== 'none' && backdrop === 'city' ? 1 : 0,
      });
      drawQuad(gl, quadVAO);

      bindTarget(gl, H.write);
      gl.useProgram(resolve.prog);
      const p = prev ?? { pos, right, up: camUp, fwd, tan };
      setUniforms(gl, resolve, {
        u_cur: L.tex[0], u_hist: H.read.tex[0], u_res: [H.write.w, H.write.h], u_low_res: [L.w, L.h], u_jitter: jit,
        u_cam_pos: pos, u_cam_right: right, u_cam_up: camUp, u_cam_fwd: fwd, u_tan_half: tan,
        u_prev_pos: p.pos, u_prev_right: p.right, u_prev_up: p.up, u_prev_fwd: p.fwd, u_prev_tan_half: p.tan,
        u_aspect: aspect, u_reset: resetHist, u_blend: b.blend,
      });
      drawQuad(gl, quadVAO);
      H.swap();
      resetHist = false;
      prev = { pos: [...pos], right, up: camUp, fwd: [...fwd], tan };

      ctx.bindScene();
      gl.useProgram(present.prog);
      setUniforms(gl, present, {
        u_src: H.read.tex[0], u_res: [ctx.width, ctx.height],
        u_chroma: mode === 'inside' || mode === 'exit' ? (0.002 + 0.0035 * ctx.bassHits) * (0.4 + 0.6 * fade) : 0,
      });
      drawQuad(gl, quadVAO);

      const post = ctx.post;
      post.tonemap = 'filmic';
      post.exposure = 1 + 0.4 * flashEnv;
      post.bloom = 0.35;
      post.bloomThreshold = 0.95;
      post.grain = 0.03;
      post.vignette = 0.32;
      post.flash = 0;
    },

    setVariant(id: string): void {
      if (id === 'void' || id === 'city' || id === 'ocean') { backdrop = id; resetHist = true; }
    },
    getVariant: () => backdrop,
    setQuality(q: QualityParams): void { quality = q; resetHist = true; },
    dispose(): void {
      deleteTarget(gl, low);
      deleteTarget(gl, landTex);
      deleteTarget(gl, heightTex);
      gl.deleteTexture(blankArray);
      // The City textures stay with the GL context (loadVoyageTextures caches them per context).
      hist?.dispose();
      gl.deleteProgram(march.prog);
      gl.deleteProgram(resolve.prog);
      gl.deleteProgram(present.prog);
    },
  };
}
