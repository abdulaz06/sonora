/**
 * Glass — raymarched refractive forms in a void (refs: glass/).
 *
 *   bubbles   big separate glass bubbles among glass beads, close enough to
 *             crowd the camera (it weaves between them, never through one)
 *   fins      an endless twisting ribbon of tinted slats, flown alongside like
 *             an FPV (a chase camera); waves of giant slats rise far ahead and
 *             settle as they reach the camera, one crest each bar (a stadium
 *             wave seen coming)
 *   slats     the same ribbon, endless, seen from a choreographed camera that
 *             moves on to another shot every 16 beats (side, low along it,
 *             above, down its length, right beside it)
 *   chrome    huge planets covered in chrome tubes, colliding (planets.ts)
 *
 * Glass refracts with a per-channel index (rainbow fringes), Fresnel, bounded
 * internal reflections; the light is a palette-tinted void (nebula, dust lanes,
 * stars) with softboxes hung in it, so the colour comes from the palette and
 * the glints from the lights.
 *
 * No cuts, no resets (D101): every camera move, every new arrangement and
 * every count change glides; beats light, ripple and swell on top of a flow
 * that never stops for them.
 *   beats      ribbon: the twist turns a step each bar (eased, on the bar line,
 *              so it never runs loose on a fast song); slat edges light on the
 *              beat; a wave crest arrives each bar
 *   kicks      ripple the surfaces and flare the light seen in the glass;
 *              bubbles swell; ribbon: a domino turn runs along the slats
 *   highs      sparkle the glints
 *   intensity  flow speed and (bubbles) how many there are
 *   build      bubbles: the camera pushes in; ribbon: the twist tightens
 *   drop       bubbles: bullet time: the burst freezes mid-air while the
 *              camera sweeps round and a soap film swirls over the glass, then
 *              time runs on and they drift back; fins surge; slats change shot
 *   quiet      everything slows and settles; the light dims
 * Rendered at a reduced resolution per quality and scaled up (Low: fewer
 * steps, no internal bounce).
 */

import { clamp01, createRng } from '../../engine/math';
import { simplex2 } from '../../engine/noise';
import type { SonoraEvent } from '../../engine/events';
import type { RGB } from '../../engine/color-engine';
import type { QualityParams } from '../../engine/quality';
import type { StyleContext, StyleDeps, VisualStyle } from '../visual-style';
import { bindTarget, createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Program, type Target } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import glassFrag from './shaders/glass.frag?raw';
import { createPlanets, type Planets } from './planets';
import { srgbToOklab } from '../../engine/oklch';

/** The glass's second light colour: the palette's secondary, unless its hue sits more than 90° from the primary's
 * (Neon's cyan against its magenta): light through tinted glass mixes two such colours to grey-lavender, so the glass
 * takes the coloured palette slot nearest the primary's hue instead (Neon: its pink). The void seen directly keeps the
 * secondary (D104). */
export function glassSecond(pal: { primary: RGB; secondary: RGB; accent: RGB; highlight: RGB }): RGB {
  const lch = (c: RGB): [number, number] => { const [, a, b] = srgbToOklab(c); return [Math.atan2(b, a), Math.hypot(a, b)]; };
  const gap = (x: number, y: number): number => { const d = Math.abs(x - y) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
  const [hp] = lch(pal.primary);
  if (gap(lch(pal.secondary)[0], hp) <= Math.PI / 2) return pal.secondary;
  let best = pal.secondary, bd = Infinity;
  for (const c of [pal.highlight, pal.accent]) {
    const [h, ch] = lch(c);
    if (ch > 0.05 && gap(h, hp) < bd) { bd = gap(h, hp); best = c; }
  }
  return bd <= Math.PI / 2 ? best : pal.secondary;
}

// ── Tuning ──────────────────────────────────────────────────────
type Look = 'bubbles' | 'fins' | 'slats' | 'chrome';
const SCENE: Record<Exclude<Look, 'chrome'>, number> = { bubbles: 0, fins: 1, slats: 3 };
/** March resolution (share of the scene target), steps and internal bounces per quality. */
const RES: Record<QualityParams['level'], number> = { low: 0.55, medium: 0.72, high: 1 };
const STEPS: Record<QualityParams['level'], number> = { low: 48, medium: 80, high: 120 };
/** The ribbon's thin slats take more steps (rays graze many of them). */
const RIBBON_STEPS = 1.3;
const BOUNCES: Record<QualityParams['level'], number> = { low: 0, medium: 1, high: 2 };
/** Bubbles: how many (quiet → loud; they grow in and shrink away), size range (m), how far they spread, smooth-union width (calm → bass). */
const BALLS: [number, number] = [5, 8];
const BALL_R: [number, number] = [0.34, 0.62];
const SPREAD = 1.4;
/** Bubbles: they swell on the kick by this share; the beads' density. */
const BALL_KICK = 0.09;
const DUST = 1;
const BLEND_K: [number, number] = [0.07, 0.24];
/** Bubbles: a new arrangement (drop, new song) glides in over this long (s). */
const LAYOUT_TAU = 3.5;
/** Bubbles: the drop's burst rises over BURST_RISE (s) and eases back over BURST_TAU (s). */
const BURST_RISE = 0.35;
const BURST_TAU = 1.6;
/** Bubbles camera: distance (m) near ↔ far over a slow dolly, its period (s); a build pushes in by this share; the drop swoops out;
 * it keeps CAM_CLEAR (m) from every bubble's surface (it weaves between them). */
const BUB_DIST: [number, number] = [1.35, 3.5];
const BUB_DOLLY_S = 26;
const BUB_BUILD_IN = 0.3;
const BUB_SWOOP = 1.4;
const CAM_CLEAR = 0.32;
/** Bubbles' drop, bullet time: time slows to BT_SLOW of itself after BT_DELAY (s; the burst has begun), over BT_IN (s); it holds
 * for BT_HOLD_BEATS (BT_HOLD_S range) and runs on again over BT_OUT (s). Meanwhile the camera sweeps round (rad/s) and closes in. */
const BT_SLOW = 0.05;
const BT_DELAY = 0.18;
const BT_IN = 0.3;
const BT_HOLD_BEATS = 4;
const BT_HOLD_S: [number, number] = [1.6, 2.8];
const BT_OUT = 1.3;
const BT_SWEEP = 0.85;
const BT_CLOSE = 0.22;
/** Soap film: in over FILM_IN (s) with the bullet time, out over FILM_TAU (s) after it. The light inside swells with it. */
const FILM_IN = 0.7;
const FILM_TAU = 4.5;
/** Camera orbit (rad/s). */
const ORBIT = 0.05;
/** Kick: ripple strength, key-light flare and its decay (s). */
const KICK_RIPPLE = 1;
const KICK_FLARE = 0.7;
const KICK_TAU = 0.16;
/** Kick: the light seen in and through the glass lifts by this share on the hit frame (fixed headroom); the void seen directly
 * never does (motion gate's background step). */
const KICK_STUDIO: Record<Exclude<Look, 'chrome'>, number> = { bubbles: 0.38, fins: 0.62, slats: 0.62 };
/** Studio light levels (mid and top), the same in every palette (Ocean's). */
const STUDIO_MID_LUMA = 0.2;
const STUDIO_HI_LUMA = 0.59;
const toLuma = (c: RGB | number[], target: number): RGB => {
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const k = Math.min(2.5, Math.max(0.4, target / Math.max(l, 1e-3)));
  return [c[0] * k, c[1] * k, c[2] * k];
};
/** Ribbon: the twist turns RIB_STEP (rad) each bar, eased over RIB_STEP_BEATS from the bar line, plus a slow drift (rad/s). */
const RIB_STEP: Record<'fins' | 'slats', number> = { fins: Math.PI / 7, slats: Math.PI / 10 };
const RIB_STEP_BEATS = 0.9;
const RIB_DRIFT = 0.05;
/** Kick domino: a turn (rad) running along the slats at this speed (m/s). */
const FLIP: Record<'fins' | 'slats', number> = { fins: 0.85, slats: 0.7 };
const FLIP_SPEED = 7;
/** Fins: chase speed along the endless ribbon (m/s, quiet → loud), drop surge (m/s); camera offset beside and above it. */
const FIN_SPEED: [number, number] = [0.35, 1.6];
const FIN_SURGE = 4;
const FIN_CAM: [number, number] = [-1.3, 2.0];
/** Fins camera hits: FOV punch (rad) and roll kick (rad) on each kick. */
const FIN_FOV_KICK = 0.06;
const FIN_ROLL_KICK = 0.035;
/** Fins waves: slat scale at rest and on a crest; crest spacing (m; one arrives each bar), how far ahead they're seen (m). */
const FIN_SWELL: [number, number] = [0.7, 3.4];
const CREST_SPACING = 5.2;
const CREST_REACH = 18;
const FIN_GAP = 0.55;
/** A slat's reach from the ribbon's axis at scale 1 (m), plus the axis's own wave. */
const SLAT_REACH = 0.45;
const AXIS_WAVE = 0.27;
/** Slats: crest scale and spacing (m); the camera's shots (az about the ribbon, elevation, distance, look ahead along it (m)),
 * a new one every SHOT_BEATS (and on drops), eased over SHOT_TAU (s); it drifts along the ribbon (m/s, quiet → loud). */
const SLAT_CREST = 1.5;
const SLAT_SPACING = 3.2;
interface Shot { az: number; elev: number; dist: number; ahead: number }
const SHOTS: Shot[] = [
  { az: Math.PI / 2, elev: 0.16, dist: 2.2, ahead: 0 },
  { az: Math.PI / 2 + 0.95, elev: -0.05, dist: 1.5, ahead: 0.6 },
  { az: Math.PI / 2 - 0.35, elev: 0.92, dist: 2.5, ahead: 0 },
  { az: 0.24, elev: 0.22, dist: 3.0, ahead: 1.4 },
  { az: Math.PI / 2 + 0.28, elev: 0.06, dist: 1.12, ahead: 0.25 },
  { az: -Math.PI / 2 + 0.35, elev: 0.3, dist: 2.0, ahead: 0 },
];
const SHOT_BEATS = 16;
const SHOT_TAU = 2.2;
const SLAT_DRIFT: [number, number] = [0.08, 0.32];

export function createGlassStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0x61a5);
  let quality = deps.quality;
  let look: Look = 'bubbles';
  const progs: Partial<Record<string, Program>> = {};
  const glassProg = (l: Exclude<Look, 'chrome'>): Program => {
    // One program per look: the bounce count is a uniform (a constant bound would be unrolled by D3D's compiler).
    return (progs[l] ??= makeProgram(gl, fullscreenVert, glassFrag, `#define SCENE ${SCENE[l]}`));
  };
  let up: Program | null = null;
  const upProgram = (): Program => (up ??= makeProgram(gl, fullscreenVert, `#version 300 es
precision highp float; uniform sampler2D u_src; uniform vec2 u_res; uniform vec2 u_src_res; out vec4 frag;
// Bilinear scale-up with a light sharpen (keeps the glass edges crisp).
void main() { vec2 uv = gl_FragCoord.xy / u_res; vec2 tx = 1.0 / u_src_res;
  vec3 c = texture(u_src, uv).rgb;
  vec3 b = (texture(u_src, uv + vec2(tx.x, 0.0)).rgb + texture(u_src, uv - vec2(tx.x, 0.0)).rgb + texture(u_src, uv + vec2(0.0, tx.y)).rgb + texture(u_src, uv - vec2(0.0, tx.y)).rgb) * 0.25;
  frag = vec4(max(c + (c - b) * 0.35, 0.0), 1.0); }`));
  let target: Target | null = null;
  let planets: Planets | null = null;
  const planetsOf = (): Planets => (planets ??= createPlanets(gl, quadVAO, deps.seed));

  // ── State ──
  let time = 0;
  let flowT = 0;
  let spin = 0;
  let energy = 0;
  let beats = 0, prevPhase = 0;
  let finX = 0, finSurge = 0, finRoll = 0, finRollSign = 1;
  let orbit = rng() * Math.PI * 2;
  let layout = rng() * 100, layoutTarget = layout;
  let kickArmed = true;
  let kick = 0;
  let rippleT = 9;
  let rippleC: [number, number, number] = [0, 0, 0];
  let burstT = 99, burst = 0;
  let swoop = 0, swoopV = 0;
  let sparkle = 0;
  let countNow = 6;
  let dollyT = rng() * BUB_DOLLY_S;
  let buildIn = 0;
  // Bubbles' drop.
  let btT = 99, btHold = 2, bt = 0, film = 0, sweep = 0;
  // Ribbon.
  let flipX = 0, flipAge = 99;
  let slatX = 0;
  let shot = 0, shotBeat = 0;
  const shotNow: Shot = { ...SHOTS[0] };
  const shotVel: Shot = { az: 0, elev: 0, dist: 0, ahead: 0 };

  const ballPos = (i: number, t: number): [number, number, number, number] => {
    const s = layout + i * 7.31;
    const r = (0.45 + 0.75 * (0.5 + 0.5 * Math.sin(s * 1.7))) * SPREAD;
    const a = s + t * (0.11 + 0.05 * Math.sin(s)) + spin * 0.6;
    // Quiet: the bubbles settle a little lower.
    const y = Math.sin(s * 2.3 + t * 0.17) * 0.6 - 0.12 * (1 - energy);
    const presence = clamp01(countNow - i);
    const rad = (BALL_R[0] + (BALL_R[1] - BALL_R[0]) * (0.5 + 0.5 * Math.sin(s * 3.1 + t * 0.2))) * (1 + BALL_KICK * kick) * presence;
    return [Math.cos(a) * r * (1 + burst * 0.8), y * (1 + burst * 0.6), Math.sin(a) * r * (1 + burst * 0.8), rad];
  };
  /** How far the bullet time has slowed things (0 none, 1 nearly still). */
  const btAmount = (): number => {
    const t = btT - BT_DELAY;
    if (t < 0) return 0;
    if (t < BT_IN) return smooth01(t / BT_IN);
    if (t < BT_IN + btHold) return 1;
    return 1 - smooth01(Math.min(1, (t - BT_IN - btHold) / BT_OUT));
  };
  /** The ribbon's twist now: a slow drift plus a step each bar, eased from the bar line (beat-locked). */
  const ribbonSpin = (l: 'fins' | 'slats'): number => {
    const bar = Math.floor(beats / 4), into = beats - bar * 4;
    return time * RIB_DRIFT + RIB_STEP[l] * (bar + smooth01(Math.min(1, into / RIB_STEP_BEATS)));
  };
  const crestPhase = (): number => { const x = beats / 4; return x - Math.floor(x); };

  return {
    id: 'glass',

    onEvent(e: SonoraEvent, ctx: StyleContext): void {
      if (look === 'chrome') { planetsOf().onEvent(e, ctx); return; }
      if (e.type === 'drop') {
        // A new arrangement glides in (never a jump); the burst rises and, in bullet time, hangs in the air.
        layoutTarget += 1.5 + rng() * 2; burstT = 0; rippleT = 0; rippleC = [0, 0, 0]; finSurge = 1;
        if (look === 'bubbles') {
          btT = 0;
          const bs = 60 / Math.max(60, Math.min(200, ctx.frame.beat.bpm || 120));
          btHold = Math.max(BT_HOLD_S[0], Math.min(BT_HOLD_S[1], BT_HOLD_BEATS * bs));
        } else swoopV += 2.2;
        if (look === 'slats') nextShot();
      } else if (e.type === 'trackChange') layoutTarget += 1 + rng() * 2;
    },

    update(ctx: StyleContext): void {
      const dt = ctx.dt;
      time += dt;
      if (look === 'chrome') { planetsOf().update(ctx); return; }
      const fade = ctx.fadeInOut;
      const es = ctx.eventState;
      if (ctx.beatPhase < prevPhase - 0.5) beats = Math.floor(beats) + 1;
      beats = Math.floor(beats) + ctx.beatPhase;
      prevPhase = ctx.beatPhase;
      // Energy: how alive the music is (slow), so quiet passages slow and settle everything.
      energy += (clamp01(ctx.intensitySmoothed * 1.3) * fade - energy) * (1 - Math.exp(-dt / 1.5));
      // Bullet time (bubbles' drop): the flow, the burst and the beads nearly stop; the camera doesn't.
      btT += dt;
      bt = btAmount();
      const ts = 1 - (1 - BT_SLOW) * bt;
      film = btT < BT_DELAY + BT_IN + btHold ? Math.min(1, film + dt / FILM_IN) : film * Math.exp(-dt / FILM_TAU);
      sweep += dt * BT_SWEEP * bt;
      const pace = 0.25 + 0.75 * energy;
      flowT += dt * pace * ts;
      spin += dt * (0.12 + 0.9 * ctx.intensitySmoothed) * (0.4 + 0.6 * fade) * ts;
      orbit += dt * ORBIT * (0.5 + ctx.intensitySmoothed);
      layout += (layoutTarget - layout) * (1 - Math.exp(-dt * ts / LAYOUT_TAU));
      burstT += dt * ts;
      // Rises from rest (no jump), then eases back.
      burst = burstT < BURST_RISE ? smooth01(burstT / BURST_RISE) : Math.exp(-(burstT - BURST_RISE) / BURST_TAU);
      // Camera swoop: a spring (out on the drop, back by itself).
      swoopV += (-swoop * 6 - swoopV * 4.2) * dt;
      swoop += swoopV * dt;
      dollyT += dt * (0.5 + 0.8 * energy);
      buildIn += ((es.section === 'build' ? es.buildProgress : 0) - buildIn) * (1 - Math.exp(-dt / 1.2));
      finSurge *= Math.exp(-dt / 1.2);
      finRoll *= Math.exp(-dt / 0.35);
      finX += dt * ((FIN_SPEED[0] + (FIN_SPEED[1] - FIN_SPEED[0]) * ctx.intensitySmoothed) * (0.35 + 0.65 * fade) + FIN_SURGE * finSurge);
      slatX += dt * (SLAT_DRIFT[0] + (SLAT_DRIFT[1] - SLAT_DRIFT[0]) * energy);
      rippleT += dt * ts;
      flipAge += dt;
      kick *= Math.exp(-dt / KICK_TAU);
      // Frame-accurate: the bass envelope flares the key light on the hit frame.
      kick = Math.max(kick, ctx.bassHits * fade);
      sparkle = Math.max(sparkle * Math.exp(-dt / 0.12), ctx.highHits);
      if (ctx.bassHits < 0.3) kickArmed = true;
      if (kickArmed && ctx.bassHits > 0.55 && fade > 0.1) {
        kickArmed = false;
        rippleT = 0;
        if (look === 'fins') { finRollSign = -finRollSign; finRoll = finRollSign * FIN_ROLL_KICK; flipX = finX + FIN_CAM[0] + 0.4; flipAge = 0; }
        if (look === 'slats') { flipX = slatX + (rng() - 0.5) * 1.2; flipAge = 0; }
        const b = ballPos(Math.floor(rng() * Math.max(1, Math.floor(countNow))), flowT);
        rippleC = look === 'bubbles' ? [b[0], b[1], b[2]] : look === 'fins' ? [finX + 1.2 + rng() * 1.6, 0, 0] : [slatX + (rng() - 0.5) * 1.6, 0, 0];
      }
      const want = BALLS[0] + (BALLS[1] - BALLS[0]) * clamp01(ctx.intensityGlow);
      countNow += (want - countNow) * (1 - Math.exp(-dt / 3));
      // Slats: on to another shot every SHOT_BEATS (on a bar line); every parameter eases there (a critically damped spring).
      if (look === 'slats') {
        if (beats - shotBeat >= SHOT_BEATS && ctx.beatPhase < 0.25 && Math.floor(beats) % 4 === 0) nextShot();
        const w = 1 / SHOT_TAU;
        const tgt = SHOTS[shot];
        for (const k of ['az', 'elev', 'dist', 'ahead'] as const) {
          const a = -w * w * (shotNow[k] - tgt[k]) - 2 * w * shotVel[k];
          shotVel[k] += a * dt;
          shotNow[k] += shotVel[k] * dt;
        }
      }
    },

    render(ctx: StyleContext): void {
      const pal = ctx.palette;
      const cam = ctx.camera;
      const q = quality.level;
      const w = Math.max(1, Math.round(ctx.width * RES[q])), h = Math.max(1, Math.round(ctx.height * RES[q]));
      if (!target || target.w !== w || target.h !== h) { deleteTarget(gl, target); target = createTarget(gl, w, h, { internal: gl.RGBA16F }); }
      if (look === 'chrome') {
        bindTarget(gl, target);
        gl.disable(gl.BLEND);
        planetsOf().draw(ctx, w, h, q);
        ctx.bindScene();
        const sp0 = upProgram();
        gl.useProgram(sp0.prog);
        setUniforms(gl, sp0, { u_src: target.tex[0], u_res: [ctx.width, ctx.height], u_src_res: [w, h] });
        drawQuad(gl, quadVAO);
        const post0 = ctx.post;
        post0.bloom = 0.55; post0.bloomThreshold = 0.95; post0.exposure = 0.85; post0.vignette = 0.35;
        return;
      }
      const L = look;
      const glowK = clamp01(ctx.intensityGlow);
      const es = ctx.eventState;

      // Forms (bubbles).
      const balls: number[] = [];
      const bl: [number, number, number, number][] = [];
      for (let i = 0; i < 10; i++) { const b = i < Math.ceil(countNow) ? ballPos(i, flowT) : [0, -99, 0, 0] as [number, number, number, number]; bl.push(b); balls.push(b[0], b[1], b[2], b[3]); }

      let pos: [number, number, number];
      let tgt: [number, number, number] = [0, 0, 0];
      let roll = cam.roll * 1.2;
      if (L === 'bubbles') {
        // A slow dolly in among the bubbles and out, with a drift; builds push in; the drop swoops round in bullet time.
        const dolly = 0.5 - 0.5 * Math.cos((dollyT / BUB_DOLLY_S) * Math.PI * 2);
        const dist = (BUB_DIST[0] + (BUB_DIST[1] - BUB_DIST[0]) * dolly) * (1 - BUB_BUILD_IN * buildIn) * (1 + BUB_SWOOP * Math.max(0, swoop) * 0.25) * (1 - BT_CLOSE * bt) * (1 - cam.lurchAmount * 0.1);
        const elev = 0.12 + 0.32 * simplex2(time * 0.021, 7) + 0.18 * Math.sin(dollyT * 0.19) + 0.3 * Math.sin(sweep * 0.7) * bt;
        const az = orbit + simplex2(time * 0.025, 3) * 0.7 + sweep;
        pos = [Math.cos(az) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.sin(az) * Math.cos(elev) * dist];
        // Never inside a bubble: pushed out to CAM_CLEAR past every surface (it weaves between them).
        for (let it = 0; it < 3; it++) for (const b of bl) {
          if (b[3] <= 0.01) continue;
          const dx = pos[0] - b[0], dy = pos[1] - b[1], dz = pos[2] - b[2];
          const d = Math.hypot(dx, dy, dz) || 1e-3, need = b[3] * 1.12 + CAM_CLEAR;
          if (d < need) { const k = need / d; pos = [b[0] + dx * k, b[1] + dy * k, b[2] + dz * k]; }
        }
        tgt = [simplex2(time * 0.03, 8) * 0.25, simplex2(time * 0.03, 9) * 0.15, simplex2(time * 0.03, 10) * 0.25];
      } else if (L === 'fins') {
        // Chase: alongside the endless ribbon, a little above it, looking ahead along it at the waves coming;
        // never inside a slat (near the camera a wave has settled), always close.
        const sway = simplex2(time * 0.05, 4);
        const camX = finX + FIN_CAM[0];
        let sw = 0;
        for (const dx of [-0.3, 0, 0.3, 0.6]) sw = Math.max(sw, finScale(camX + dx, camX, crestPhase()));
        const D = Math.max(FIN_CAM[1] + 0.3 * sway, SLAT_REACH * sw + AXIS_WAVE + FIN_GAP);
        const phi = 0.3 + 0.12 * simplex2(time * 0.04, 5);
        pos = [camX, D * Math.sin(phi), D * Math.cos(phi)];
        // Looking ahead at an angle, so the waves coming read in profile.
        tgt = [finX + 4.6, 0.35 + 0.05 * Math.sin(time * 0.3), -0.35 * sway];
        roll += finRoll;
      } else {
        // Slats: the current shot (eased), drifting along the endless ribbon.
        const s = shotNow;
        const dist = s.dist * (1 - cam.lurchAmount * 0.12);
        const az = s.az + 0.12 * simplex2(time * 0.03, 3);
        const elev = s.elev + 0.05 * Math.sin(time * 0.07);
        pos = [slatX + Math.cos(az) * Math.cos(elev) * dist, Math.sin(elev) * dist, Math.sin(az) * Math.cos(elev) * dist];
        tgt = [slatX + s.ahead, 0, 0];
      }
      const f = norm3([tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]]);
      let r = norm3(cross3(f, [0, 1, 0]));
      let u = cross3(r, f);
      [r, u] = [add3(mul3(r, Math.cos(roll)), mul3(u, Math.sin(roll))), add3(mul3(u, Math.cos(roll)), mul3(r, -Math.sin(roll)))];
      const fov = (L === 'fins' ? 58 : L === 'slats' ? 44 : 50) * Math.PI / 180 + (cam.fov - 52 * Math.PI / 180) + (L === 'fins' ? FIN_FOV_KICK * kick : 0);

      // Light from the palette; quiet passages dim it a little.
      const studio = 1 + KICK_STUDIO[L] * kick;
      const dim = 0.78 + 0.22 * energy;
      const lo = mix3(pal.bg, pal.shade, 0.5).map((x) => x * 1.4) as RGB;
      const second = glassSecond(pal);
      const mid = toLuma(second, STUDIO_MID_LUMA);
      const hi = toLuma(mix3(pal.highlight, pal.primary, 0.35), STUDIO_HI_LUMA);
      const keyI = (1.9 + 1.2 * glowK) * (1 + KICK_FLARE * kick) * dim;
      const key = mul3(mix3([1, 1, 1], pal.highlight, 0.25), keyI);
      const rim = mul3(pal.accent, (1.4 + 0.6 * glowK) * dim);
      const tint: RGB = L === 'bubbles' ? mix3([1, 1, 1], second, 0.12) as RGB : normTint(pal.primary, 0.75);
      const beatPulse = Math.pow(1 - ctx.beatPhase, 8) * clamp01(ctx.beatConfidence * 1.5) * (0.4 + 0.6 * ctx.fadeInOut);
      const rib = L === 'fins' || L === 'slats' ? L : null;

      bindTarget(gl, target);
      gl.disable(gl.BLEND);
      const p = glassProg(L);
      gl.useProgram(p.prog);
      setUniforms(gl, p, {
        u_res: [w, h], u_time: time, u_flow_t: flowT, u_cam_pos: pos, u_cam_fwd: f, u_cam_right: r, u_cam_up: u, u_tan_half: Math.tan(fov / 2),
        u_steps: Math.round(STEPS[q] * (L === 'bubbles' ? 1 : RIBBON_STEPS)), u_bounces: BOUNCES[q], u_octaves: 5, u_layers: 2, u_three: 3, u_env_lo: lo, u_env_mid: mid, u_env_hi: hi, u_key: key, u_rim: rim, u_sparkle: sparkle, u_studio: studio,
        u_balls: balls, u_ball_count: Math.ceil(countNow), u_blend_k: BLEND_K[0] + (BLEND_K[1] - BLEND_K[0]) * clamp01(ctx.bassPresence),
        u_ripple: [rippleC[0], rippleC[1], rippleC[2], KICK_RIPPLE * (rippleT < 1.5 ? 1 : 0)], u_ripple_t: rippleT,
        u_spin: rib ? ribbonSpin(rib) : spin, u_twist: 0.1 + 0.16 * es.buildProgress + 0.05 * glowK,
        u_dust: L === 'bubbles' ? DUST * (0.45 + 0.55 * ctx.fadeInOut) * (0.6 + 0.4 * energy) : 0.5 * DUST * ctx.fadeInOut, u_dust_kick: kick, u_dust_t: flowT,
        u_tint: tint, u_reform: burst * (L === 'bubbles' ? 1 : 0.5),
        u_swell: L === 'fins' ? FIN_SWELL : [1, SLAT_CREST],
        u_crest: L === 'fins' ? [finX + FIN_CAM[0], CREST_SPACING, crestPhase(), CREST_REACH] : [0, SLAT_SPACING, -crestPhase(), 0],
        u_flip: rib ? [flipX, flipAge, flipAge < 4 ? FLIP[rib] * (0.4 + 0.6 * ctx.fadeInOut) : 0, FLIP_SPEED] : [0, 9, 0, 0],
        u_beat: rib ? beatPulse : 0,
        u_film: L === 'bubbles' ? film : 0, u_film_t: time, u_inner: L === 'bubbles' ? 0.6 * bt + 0.25 * film : 0,
        u_c0: pal.primary, u_c1: pal.secondary, u_c1g: second, u_c2: pal.accent, u_bg: pal.bg,
      });
      drawQuad(gl, quadVAO);

      ctx.bindScene();
      const sp = upProgram();
      gl.useProgram(sp.prog);
      setUniforms(gl, sp, { u_src: target.tex[0], u_res: [ctx.width, ctx.height], u_src_res: [w, h] });
      drawQuad(gl, quadVAO);
      const post = ctx.post;
      post.bloom = 0.5;
      post.bloomThreshold = 1.0;
      post.exposure = 1;
      post.vignette = 0.3;
    },

    setQuality(qp: QualityParams): void { quality = qp; },
    setVariant(id: string): void { look = id === 'fins' ? 'fins' : id === 'slats' ? 'slats' : id === 'chrome' ? 'chrome' : 'bubbles'; },
    getVariant: () => look,
    dispose(): void {
      for (const x of Object.values(progs)) if (x) gl.deleteProgram(x.prog);
      if (up) gl.deleteProgram(up.prog);
      planets?.dispose();
      deleteTarget(gl, target);
    },
  };

  /** Slats: another shot (never the same one twice). */
  function nextShot(): void {
    let n = Math.floor(rng() * (SHOTS.length - 1));
    if (n >= shot) n++;
    shot = n;
    shotBeat = beats;
  }
}

/** Fins: how big the slat at x is with the camera at camX (the same curve as glass.frag's crestOf / slatScale). */
function finScale(x: number, camX: number, phase: number): number {
  const d = x - camX;
  const c = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * (d / CREST_SPACING + phase)), 4);
  const env = smoothstep(0.6, 4.5, d) * (1 - smoothstep(CREST_REACH * 0.55, CREST_REACH, d));
  return FIN_SWELL[0] + (FIN_SWELL[1] - FIN_SWELL[0]) * c * env + 0.12;
}

const smooth01 = (x: number): number => x * x * (3 - 2 * x);
const smoothstep = (e0: number, e1: number, x: number): number => smooth01(Math.max(0, Math.min(1, (x - e0) / (e1 - e0))));
type V3 = [number, number, number];
const norm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a: readonly number[], k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const mix3 = (a: readonly number[], b: readonly number[], t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A transmission tint from a colour: its hue at full brightness, `k` of the way from white. */
function normTint(c: RGB, k: number): RGB {
  const m = Math.max(c[0], c[1], c[2], 1e-3);
  return mix3([1, 1, 1], [c[0] / m, c[1] / m, c[2] / m], k);
}
