/**
 * Echo — a dancer made of light (refs: echo/).
 *
 * Motion capture (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu;
 * converted by scripts/echo/convert-cmu.py) joined into one continuous dance
 * (motion.ts): every move flows into the next on the beat, never snapping back
 * to a start point, and each clip's own beat is retimed onto the music's.
 * Earlier poses come back as time-echo copies in the palette, and a smear
 * buffer keeps the trails. The camera orbits at eye level.
 *
 *   phrases / drops    the dance moves on to new moves (planned on the beat)
 *   drop               echoes multiply and fan out; later in the drop a trio,
 *                      then a ring of in-sync dancers (they slide out and back)
 *   breakdown          slower, expressive moves; fewer, wider echoes
 *   kicks              the figure flares on the hit frame
 *   intensity          how many echoes and how far apart in time
 * Looks: Glow (light on black: the glowing body and lines of light), Trace
 * (translucent ink bodies with a darker contour on a bright ground, reel11),
 * and the android body (android.ts): a suited figure in a robot helmet, two
 * looks (Visor, Mask): light pours off it (the visor's LEDs, ghosts of
 * light and a smear), reflected in the floor with its shadow.
 * Options (D102): Glow (how much light pours off), Move changes (every 10 s
 * up to every 32 beats: a new move, always flowed into on the beat).
 */

import { clamp01, createRng, lookAt, mat4, multiply, perspective, type Vec3 } from '../../engine/math';
import { simplex2 } from '../../engine/noise';
import type { SonoraEvent } from '../../engine/events';
import type { RGB } from '../../engine/color-engine';
import type { QualityParams } from '../../engine/quality';
import { STYLE_OPTIONS, type StyleContext, type StyleDeps, type VisualStyle } from '../visual-style';
import { bindTarget, createTarget, deleteTarget, drawQuad, makeProgram, setUniforms, type Target } from '../shared/gl';
import fullscreenVert from '../../engine/shaders/fullscreen.vert?raw';
import capsuleVert from './shaders/capsule.vert?raw';
import capsuleFrag from './shaders/capsule.frag?raw';
import displayFrag from './shaders/display.frag?raw';
import bodyFrag from './shaders/body.frag?raw';
import movesUrl from '../../assets/echo/moves.bin?url';
import { trackAsset } from '../../engine/assets';
import { CHANGE_LOOKAHEAD_BEATS, Dance, moodOf, parseMoves, type Moves } from './motion';
import { MOVE_META } from './moves-meta';
import movesUrl13 from '../../assets/echo/moves-13.bin?url';
import { SHOW_13 } from '../../app/release';
import { buildSet, Dance13, parseMoves13, type Moves13 } from './motion13';
import { Chooser13 } from './chooser13';
import { EchoParticles } from './particles13';
/** The private move set's URL in a desktop build that has it (vite.config.ts, D111), else ''. */
declare const __ECHO_PRIVATE_MOVES__: string;

/** Review renders only (never set in the app): ?echoVibe=<vibe> dances one vibe's moves, ?echoMoveEvery=<s> changes move that often. */
const REVIEW = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const REVIEW_VIBE = REVIEW?.get('echoVibe') ?? null;
const REVIEW_EVERY = Number(REVIEW?.get('echoMoveEvery')) || 0;
/** Review runs (the variety gate, the 3-minute runs): ?echoLog keeps every move danced on window.__echoMoves. */
const MOVE_LOG: { t: number; move: string }[] | null = REVIEW?.has('echoLog') ? ((globalThis as { __echoMoves?: { t: number; move: string }[] }).__echoMoves = []) : null;
import { createAndroid, type Android, type Skin } from './android';

// ── Tuning ──────────────────────────────────────────────────────
/** Joint names in the move file's order (convert-cmu.py JOINTS). */
const JOINTS = ['root', 'lowerback', 'upperback', 'thorax', 'lowerneck', 'upperneck', 'head',
  'lclavicle', 'lhumerus', 'lradius', 'lwrist', 'lhand', 'rclavicle', 'rhumerus', 'rradius', 'rwrist', 'rhand',
  'lhipjoint', 'lfemur', 'ltibia', 'lfoot', 'ltoes', 'rhipjoint', 'rfemur', 'rtibia', 'rfoot', 'rtoes'];
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i])) as Record<string, number>;
/** Body volume: radius (m) at the near end of the bone ending at each joint; it tapers to TAPER at the far end. */
const RADIUS: Record<string, number> = {
  lowerback: 0.12, upperback: 0.13, thorax: 0.13, lowerneck: 0.055, upperneck: 0.05, head: 0.1,
  lclavicle: 0.055, rclavicle: 0.055, lhumerus: 0.052, rhumerus: 0.052, lradius: 0.043, rradius: 0.043,
  lwrist: 0.034, rwrist: 0.034, lhand: 0.028, rhand: 0.028, lhipjoint: 0.085, rhipjoint: 0.085,
  lfemur: 0.08, rfemur: 0.08, ltibia: 0.056, rtibia: 0.056, lfoot: 0.045, rfoot: 0.045, ltoes: 0.032, rtoes: 0.032,
};
const TAPER = 0.8;
/** Trace: extra capsules that fill the torso and round the head: [joint a, joint b, radius (m)]. */
const FILL: [string, string, number][] = [
  ['lclavicle', 'lhipjoint', 0.075], ['rclavicle', 'rhipjoint', 0.075], ['lclavicle', 'rclavicle', 0.07],
  ['lhipjoint', 'rhipjoint', 0.085], ['thorax', 'lhipjoint', 0.09], ['thorax', 'rhipjoint', 0.09], ['head', 'head', 0.105],
];
/** Trace: light trails from the hands and feet: samples, time between samples (s). */
const TRAIL_JOINTS = ['lhand', 'rhand', 'ltoes', 'rtoes'];
const TRAIL_SAMPLES = 12;
const TRAIL_STEP = 0.03;
/** Time echoes: count quiet → loud and in a drop, per look; time between echoes (s) loud → quiet. */
const ECHOES = { glow: [3, 7], trace: [2, 5] } as const;
const DROP_ECHOES = { glow: 13, trace: 5 } as const;
const ECHO_GAP: [number, number] = [0.1, 0.22];
/**
 * Drop fan: the echoes split off the dancer into a line, spreading sideways (m per step out) and turning (rad per
 * step). On the drop each echo peels out of the dancer in turn, inner ones first (FAN_STAGGER s per step), easing out
 * over FAN_IN s with a slight overshoot (1.2.2: it used to be there in one frame); the line then closes back over
 * FAN_TAU (s). The drop's extra echoes fade in as they leave the body, and fade out over FAN_FADE s before the drop's
 * echo count ends (no echo pops in or out).
 */
const FAN_SPREAD = 0.42;
const FAN_TURN = 0.2;
const FAN_TAU = 5;
const FAN_IN = 1.1;
const FAN_STAGGER = 0.07;
const FAN_FADE = 1.5;
/** The drop's echo count lasts this long (s). */
const DROP_ECHO_S = 10;
/**
 * In-sync dancers: trio spacing (m), ring radius (m). A formation steps out of the dancer over FORM_IN (s): eased
 * with a slight overshoot, fading in while it is still inside the dancer, the trio swinging round as it comes out
 * (FORM_SWING rad), the ring's dancers one after another (RING_STAGGER of the way in between the first and the last);
 * back into the dancer over FORM_OUT. FORM_TAU eases the camera's framing of it.
 */
const ROW_GAP = 1.15;
const RING_R = 2.4;
const FORM_TAU = 0.45;
const FORM_IN = 1.1;
const FORM_OUT = 0.8;
const FORM_SWING = 1.1;
const RING_STAGGER = 0.45;
/** History kept for echoes and trails (s). */
const HISTORY_S = 2.4;
/** Trail buffer keep per 1/60 s (Glow, Trace). */
const TRAIL_KEEP = [0.9, 0.86];
/** Camera orbit at eye level: distance (m), height, speed (rad/s); framing eases over CAM_TAU (s). */
const CAM_DIST = 3.7;
const CAM_H = 1.25;
const LOOK_Y = 0.95;
const ORBIT = 0.07;
const CAM_TAU = 0.6;
/** Kick: rim flare (Glow, Trace), the Trace body's pop, decay (s). */
const KICK_FLARE = [1.1, 1.0];
const KICK_POP = 0.035;
const KICK_TAU = 0.14;
/** After the drop's fan, formations change every FORM_BEATS. (Move changes: the option, D102.) */
const FORM_BEATS = 16;
/** Android: camera distance (closer: the surface detail reads) and the height it looks at. */
const ANDROID_DIST = 3.25;
const ANDROID_LOOK_Y = 0.82;
/** After a drop the formations keep going this long (s) while the music stays loud. */
const POST_DROP_S = 75;

type P3 = [number, number, number];
const FADE_FRAG = `#version 300 es
precision highp float; uniform vec4 u_color; out vec4 frag; void main() { frag = u_color; }`;
/** Silk: one ghost body, copied (added) into the figure layer. */
const COPY_FRAG = `#version 300 es
precision highp float; uniform sampler2D u_tex; uniform vec2 u_res; out vec4 frag;
void main() { frag = texture(u_tex, gl_FragCoord.xy / u_res); }`;
const mixRgb = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

let moves: Moves | null = null;
/** 1.3 (D110, behind SHOW_13): the open set, plus the private set where the build has it, mirrors added. */
let moves13: Moves13 | null = null;
let loading: Promise<void> | null = null;
async function load13(): Promise<void> {
  const open = parseMoves13(await (await fetch(movesUrl13)).arrayBuffer());
  const url = typeof __ECHO_PRIVATE_MOVES__ === 'string' ? __ECHO_PRIVATE_MOVES__ : '';
  const priv = url ? await fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : null;
  moves13 = buildSet(priv ? [open, parseMoves13(priv)] : [open]);
}
function loadMoves(): Promise<void> {
  loading ??= trackAsset(SHOW_13 ? load13() : fetch(movesUrl).then((r) => r.arrayBuffer()).then((buf) => { moves = parseMoves(buf); }));
  return loading;
}

/** An Echo option's default (the settings apply theirs once the style is made). */
const optionDefault = (key: string): number => STYLE_OPTIONS.echo?.find((o) => o.key === key)?.default ?? 1;

type Formation = 'trio' | 'ring';
interface Slot { x: number; z: number; turn: number; k: number }
type Look = 'glow' | 'trace' | Skin | 'silk';

const smooth01 = (x: number): number => x * x * (3 - 2 * x);
/** Ease out with a slight overshoot (settles at 1). */
const easeOutBack = (x: number): number => { const c = 1.2, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; };

export function createEchoStyle(deps: StyleDeps): VisualStyle {
  const { gl, quadVAO } = deps;
  const rng = createRng(deps.seed ^ 0xec40);
  let quality = deps.quality;
  let look: Look = 'glow';
  /** Options (D102). */
  let glowOpt = optionDefault('glow');
  let moveEvery = REVIEW_EVERY || optionDefault('moveEvery');
  let android: Android | null = null;
  /** 1.3 (Silk): the particle body. */
  let parts: EchoParticles | null = null;
  let lastChangeT = 0;
  void loadMoves();
  const cap = makeProgram(gl, capsuleVert, capsuleFrag);
  const bodyP = makeProgram(gl, capsuleVert, bodyFrag);
  const disp = makeProgram(gl, fullscreenVert, displayFrag);
  const fade = makeProgram(gl, fullscreenVert, FADE_FRAG);
  const copyP = makeProgram(gl, fullscreenVert, COPY_FRAG);
  // Instanced capsules (bodies, lines, trails share one buffer in ranges).
  const MAX_INST = 3072;
  const inst = new Float32Array(MAX_INST * 10);
  const vao = gl.createVertexArray()!;
  const corners = gl.createBuffer()!;
  const ibuf = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
  gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  const stride = 40;
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0); gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 16); gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 24); gl.vertexAttribDivisor(3, 1);
  gl.bindVertexArray(null);
  let trail: Target | null = null;
  let fig: Target | null = null;
  let bodyT: Target | null = null;
  /** Silk: one ghost body at a time (MAX inside a body, then added: bodies see through each other). */
  let ghostT: Target | null = null;
  /** Silk: each ghost body's instance range and screen box (x0, y0, x1, y1). */
  const ghostSpans: { a: number; b: number; box: [number, number, number, number] }[] = [];

  // ── State ──
  let time = 0;
  let dance: Dance | null = null;
  let dance13: Dance13 | null = null;
  let chooser: Chooser13 | null = null;
  let beats = 0, prevPhase = 0;
  let kick = 0;
  /** Time since the drop's fan opened (s; -1: none). */
  let dropT = -1;
  let orbit = rng() * Math.PI * 2;
  /** Formation weights (eased) and the one wanted now. */
  const formW: Record<Formation, number> = { trio: 0, ring: 0 };
  /** Each formation's progress out of the dancer (0 inside it .. 1 in place), linear in time; eased in slots(). */
  const formP: Record<Formation, number> = { trio: 0, ring: 0 };
  /** How far an echo `step` places out has spread on the drop's fan (0 .. 1, overshooting a little, then closing). */
  const fanAt = (step: number): number => {
    if (dropT < 0) return 0;
    const p = clamp01((dropT - FAN_STAGGER * (step - 1)) / FAN_IN);
    return easeOutBack(p) * Math.exp(-Math.max(0, dropT - FAN_IN) / FAN_TAU);
  };
  /** How visible a drop-only echo `step` places out is: it fades in as it leaves the dancer. */
  const emergeAt = (step: number): number => (dropT < 0 ? 1 : smooth01(clamp01((dropT - FAN_STAGGER * (step - 1)) / (FAN_IN * 0.4))));
  let form: Formation | null = null, formBeat = 0, formIdx = 0;
  let camAz = orbit, camDist = CAM_DIST;
  const camC: [number, number] = [0, 0];
  const hist: { t: number; p: Float32Array }[] = [];

  const beatSecOf = (ctx: StyleContext): number => 60 / Math.max(60, Math.min(200, ctx.frame.beat.bpm || 120));
  /** Any move may follow any other; the music's mood leans the choice (D108). */
  const allMoves = (): number[] => {
    if (!dance) return [];
    const all = dance.moves.clips.map((_, i) => i);
    if (!REVIEW_VIBE) return all;
    const only = all.filter((i) => MOVE_META.find((m) => m.name === dance!.moves.clips[i].name)?.vibe === REVIEW_VIBE);
    return only.length ? only : all;
  };
  const moodNow = (ctx: StyleContext, section: string) => moodOf(ctx.frame.beat.bpm || 120, ctx.intensitySmoothed, section);
  /** On to a new move (another one, flowed into on a well-matched beat), leaning toward the music's mood now. */
  function changeMoves(section: string, ctx: StyleContext, accent = false): void {
    lastChangeT = time;
    if (dance13 && chooser) {
      chooser.choose(section, accent);
      dance13.request(dance13.set, beatSecOf(ctx), CHANGE_LOOKAHEAD_BEATS);
      return;
    }
    if (!dance) return;
    dance.setMood(moodNow(ctx, section));
    dance.set = allMoves();
    dance.request(dance.set, beatSecOf(ctx), true, CHANGE_LOOKAHEAD_BEATS);
  }

  /** Where the in-sync dancers stand around the dancer (each formation slides out from the centre as it eases in). */
  function slots(lowQ: boolean): Slot[] {
    const out: Slot[] = [];
    // Each dancer starts inside the main one and swings out to its place (and back in when the formation ends).
    const t = formP.trio;
    if (t > 0.001) {
      const e = easeOutBack(t), vis = smooth01(clamp01(t / 0.35)), swing = (1 - smooth01(t)) * FORM_SWING;
      for (const sd of [-1, 1]) out.push({ x: sd * ROW_GAP * e, z: -0.35 * e, turn: sd * swing, k: 0.75 * vis });
    }
    const r = formP.ring;
    if (r > 0.001) {
      const n = lowQ ? 6 : 9;
      for (let i = 1; i <= n; i++) {
        const pi = clamp01((r - (RING_STAGGER * (i - 1)) / (n - 1)) / (1 - RING_STAGGER));
        if (pi <= 0.001) continue;
        const e = easeOutBack(pi), vis = smooth01(clamp01(pi / 0.35)), a = (i / (n + 1)) * Math.PI * 2;
        out.push({ x: Math.sin(a) * RING_R * e, z: (Math.cos(a) - 1) * RING_R * e, turn: a * smooth01(pi), k: 0.8 * vis });
      }
    }
    return out;
  }


  /** 1.3: the chooser picks the pool from the music, the planner the cleanest join in it (motion13.ts, chooser13.ts). */
  function step13(ctx: StyleContext, loud: boolean): void {
    const es = ctx.eventState, dt = ctx.dt, f = ctx.frame;
    if (!dance13 || !chooser) {
      dance13 = new Dance13(moves13!, rng);
      chooser = new Chooser13(dance13, rng);
      chooser.reviewFloor = REVIEW?.has('echoFloor') ?? false;
      dance13.onTransition = (t) => { chooser!.danced(t.to); MOVE_LOG?.push({ t: time, move: dance13!.moves.clips[t.to].name }); };
    }
    chooser.update({ bpm: f.beat.bpm || 120, intensity: ctx.intensitySmoothed, rhythm: f.rhythm, motion_density: f.motion_density, mood: f.mood, presence: f.presence, vocal: f.elements.vocal.presence }, dt);
    if (dance13.clip < 0) {
      const pool = chooser.choose(es.section);
      const first = pool.slice(0, 3);
      const ci = first[Math.floor(rng() * first.length)] ?? 0;
      dance13.start(ci, rng() * Math.PI * 2);
      chooser.danced(ci);
      MOVE_LOG?.push({ t: time, move: dance13.moves.clips[ci].name });
      lastChangeT = time;
    }
    if (time - lastChangeT >= moveEvery && !dance13.pending && ctx.beatPhase < 0.2 && Math.floor(beats) % 4 === 0) {
      changeMoves(loud ? 'drop' : es.section, ctx);
    }
    // Near its end a move loops into the pool the chooser set; refresh it for the music now.
    if (!dance13.pending && dance13.beatsLeft < 6 && time - lastPoolT > 2) { chooser.choose(loud ? 'drop' : es.section); lastPoolT = time; }
    const slow = es.section === 'silence' ? 0.2 : 0.35 + 0.65 * ctx.fadeInOut;
    dance13.step(dt, { beatSec: beatSecOf(ctx), beats, confidence: ctx.beatConfidence }, slow);
    hist.push({ t: time, p: dance13.out.slice() });
    while (hist.length > 2 && time - hist[0].t > HISTORY_S) hist.shift();
  }
  let lastPoolT = -99;

  return {
    id: 'echo',

    onEvent(e: SonoraEvent, ctx: StyleContext): void {
      if (e.type === 'drop') { changeMoves('drop', ctx); dropT = 0; form = null; formBeat = beats; formIdx = 0; }
      else if (e.type === 'breakdown') changeMoves('breakdown', ctx, true);
      else if (e.type === 'trackChange') { chooser?.trackChange(); changeMoves(ctx.eventState.section, ctx); }
    },

    update(ctx: StyleContext): void {
      const dt = ctx.dt;
      time += dt;
      const fadeIn = ctx.fadeInOut;
      const es = ctx.eventState;
      if (ctx.beatPhase < prevPhase - 0.5) beats = Math.floor(beats) + 1;
      beats = Math.floor(beats) + ctx.beatPhase;
      prevPhase = ctx.beatPhase;
      kick = Math.max(kick * Math.exp(-dt / KICK_TAU), ctx.bassHits * fadeIn);
      if (dropT >= 0) { dropT += dt; if (dropT > FAN_IN + FAN_TAU * 6) dropT = -1; }
      orbit += dt * ORBIT * (1 + ctx.intensitySmoothed);
      // Formations: the drop opens with the fan; then a trio and a ring take turns on the beat grid
      // while the drop (or the loud groove after it) lasts. Elsewhere the dancer is alone.
      const afterDrop = es.section === 'steady' && es.sinceDrop < POST_DROP_S && ctx.intensitySmoothed > 0.5;
      const loud = es.section === 'drop' || afterDrop;
      if (loud) {
        if (beats - formBeat >= FORM_BEATS && ctx.beatPhase < 0.25) {
          form = formIdx % 2 === 0 ? 'trio' : 'ring';
          formIdx++; formBeat = beats;
        }
      } else form = null;
      const kf = 1 - Math.exp(-dt / FORM_TAU);
      for (const f of ['trio', 'ring'] as const) {
        formW[f] += ((form === f ? 1 : 0) - formW[f]) * kf;
        formP[f] = form === f ? Math.min(1, formP[f] + dt / FORM_IN) : Math.max(0, formP[f] - dt / FORM_OUT);
      }
      if (SHOW_13) { if (moves13) step13(ctx, loud); return; }
      if (!moves) return;
      if (!dance) {
        dance = new Dance(moves, rng);
        if (MOVE_LOG) dance.onTransition = (t) => { if (t.to !== t.from) MOVE_LOG.push({ t: time, move: dance!.moves.clips[t.to].name }); };
        // The first move: one that suits the music now (of the best few for its mood, at random).
        dance.setMood(moodNow(ctx, es.section));
        dance.set = allMoves();
        const fit = dance.moodFit().filter((i) => dance!.set.includes(i));
        dance.start(fit[Math.floor(rng() * Math.min(3, fit.length))] ?? 0, rng() * Math.PI * 2);
        MOVE_LOG?.push({ t: time, move: dance.moves.clips[dance.clip].name });
        lastChangeT = time;
      }
      // Every `moveEvery` seconds (the option), on a bar line, on to a new move.
      if (time - lastChangeT >= moveEvery && !dance.pending && ctx.beatPhase < 0.2 && Math.floor(beats) % 4 === 0) {
        changeMoves(loud ? 'drop' : es.section, ctx);
      }
      const slow = es.section === 'silence' ? 0.2 : 0.35 + 0.65 * fadeIn;
      dance.step(dt, { beatSec: beatSecOf(ctx), beats, confidence: ctx.beatConfidence }, slow);
      hist.push({ t: time, p: dance.out.slice() });
      while (hist.length > 2 && time - hist[0].t > HISTORY_S) hist.shift();
    },

    render(ctx: StyleContext): void {
      const W = ctx.width, H = ctx.height;
      if (!trail || trail.w !== W || trail.h !== H) {
        deleteTarget(gl, trail); deleteTarget(gl, fig); deleteTarget(gl, bodyT); deleteTarget(gl, ghostT); deleteTarget(gl, ghostT); ghostT = null;
        trail = createTarget(gl, W, H, { internal: gl.RGBA16F });
        fig = createTarget(gl, W, H, { internal: gl.RGBA16F });
        bodyT = createTarget(gl, W, H, { internal: gl.RGBA16F });
      }
      const trailT = trail, figT = fig!, bodyTT = bodyT!;
      const pal = ctx.palette;
      const light = ctx.light;
      const cam = ctx.camera;
      const es = ctx.eventState;
      const glowK = clamp01(ctx.intensityGlow);
      const fadeIn = ctx.fadeInOut;
      const dt = ctx.dt;
      const lowQ = quality.level === 'low';
      const L = light ? 'trace' : 'glow';
      const isAnd = !light && (look === 'visor' || look === 'mask');
      const g = glowOpt;
      const live = hist[hist.length - 1]?.p;

      // Framing: the dancer (its root drifts a little) and its formation; always at eye level.
      const sl = slots(lowQ);
      // Aim at the middle of everyone (a ring's centre, not its front dancer).
      let minX = 0, maxX = 0, sx = 0, sz = 0, sw = 1;
      for (const q of sl) { minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); sx += q.x * q.k; sz += q.z * q.k; sw += q.k; }
      const portrait = W < H;
      const wantDist = Math.max(isAnd ? ANDROID_DIST : CAM_DIST, (maxX - minX) * (portrait ? 1.05 : 0.62) + 1.6, RING_R * 2.2 * formW.ring) * (portrait ? 1.25 : 1);
      // A trio is seen from the front (it lines up end-on otherwise); alone or in a ring, the camera orbits.
      const frontK = clamp01(formW.trio * 1.5 - formW.ring);
      const orbitAz = orbit + simplex2(time * 0.03, 1) * 0.5;
      const frontAz = 0.45 * Math.sin(time * 0.11);
      const wantAz = orbitAz + Math.atan2(Math.sin(frontAz - orbitAz), Math.cos(frontAz - orbitAz)) * frontK;
      const kc = 1 - Math.exp(-dt / CAM_TAU);
      let dAz = wantAz - camAz; dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
      camAz += dAz * kc; camDist += (wantDist - camDist) * kc;
      if (frontK > 0.5) orbit += Math.atan2(Math.sin(camAz - orbitAz), Math.cos(camAz - orbitAz)) * kc;   // the orbit resumes from where the camera is
      if (live) { camC[0] += (live[0] - camC[0]) * kc * 0.5; camC[1] += (live[2] - camC[1]) * kc * 0.5; }
      const dist = camDist * (1 - 0.12 * cam.lurchAmount);
      const az = camAz;
      const lookZ = camC[1] + sz / sw;
      const lookX = camC[0] + sx / sw;
      const eye: Vec3 = [lookX + Math.sin(az) * dist, CAM_H + 0.25 * simplex2(time * 0.04, 2), lookZ + Math.cos(az) * dist];
      const view = mat4(), proj = mat4(), vp = mat4();
      const roll = cam.roll * 1.3;
      lookAt(view, eye, [lookX, isAnd ? ANDROID_LOOK_Y : LOOK_Y, lookZ], [Math.sin(roll) * Math.cos(az), Math.cos(roll), -Math.sin(roll) * Math.sin(az)]);
      const fov = (portrait ? 58 : 44) * Math.PI / 180 + (cam.fov - 52 * Math.PI / 180) * 0.6;
      perspective(proj, fov, W / H, 0.05, 80);
      multiply(vp, proj, view);
      const focal = H / (2 * Math.tan(fov / 2));
      const project = (x: number, y: number, z: number): P3 => {
        const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
        const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
        const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        return [(cx / cw * 0.5 + 0.5) * W, (cy / cw * 0.5 + 0.5) * H, cw];
      };

      let n = 0;
      const push = (pa: P3, pb: P3, ra: number, rb: number, col: RGB, inten: number, glow: number, minR = 0.8): void => {
        if (n >= MAX_INST || pa[2] < 0.1 || pb[2] < 0.1) return;
        const o = n * 10;
        inst[o] = pa[0]; inst[o + 1] = pa[1]; inst[o + 2] = pb[0]; inst[o + 3] = pb[1];
        inst[o + 4] = Math.max(minR, ra * focal / pa[2]); inst[o + 5] = Math.max(minR, rb * focal / pb[2]);
        inst[o + 6] = col[0] * inten; inst[o + 7] = col[1] * inten; inst[o + 8] = col[2] * inten; inst[o + 9] = glow;
        n++;
      };
      /** A pose's joints placed in the world: turned about the dancer's root, moved by (dx, dz), scaled about the feet. */
      const place = (p: Float32Array, dx: number, dz: number, turn: number, scale: number): P3[] => {
        const ct = Math.cos(turn), st = Math.sin(turn);
        const rx = live ? live[0] : p[0], rz = live ? live[2] : p[2];
        const pts: P3[] = [];
        for (let j = 0; j < JOINTS.length; j++) {
          const x0 = (p[j * 3] - rx) * scale, y0 = p[j * 3 + 1] * scale, z0 = (p[j * 3 + 2] - rz) * scale;
          pts.push(project(x0 * ct - z0 * st + rx + dx, y0, x0 * st + z0 * ct + rz + dz));
        }
        return pts;
      };
      const addLines = (pts: P3[], col: RGB, inten: number, glow: number, rScale: number, minR = 0.8): void => {
        const bones = (moves13 ?? moves)?.bones;
        if (!bones) return;
        for (const [a, b] of bones) { const r = (RADIUS[JOINTS[b]] ?? 0.04) * rScale; push(pts[a], pts[b], r, r * TAPER, col, inten, glow, minR); }
      };
      /** Silk's split dancers (echoes, in-sync dancers): see-through light figures, as Glow's are: a wide soft halo
       *  and a soft (not crisp) inner line, no joints or bones drawn. Drawn one
       *  body at a time: MAX inside a body (overlapping limbs never brighten, so no joint dots), then added, so bodies
       *  see through each other. Records the body's range and screen box for that pass. */
      const ghostBody = (pts: P3[], col: RGB, inten: number, sc: number): void => {
        const a = n;
        // Light figures, not bodies (Review 1: the filled torso read worse than the figure): a soft halo along each
        // limb, the spine and the head, and a soft inner line.
        addLines(pts, col, inten * 0.26, 0.9, 0.8 * sc, 1);
        push(pts[J.root], pts[J.thorax], 0.14 * sc, 0.15 * sc, col, inten * 0.24, 0.9, 1);
        push(pts[J.upperneck], pts[J.head], 0.095 * sc, 0.105 * sc, col, inten * 0.26, 0.9, 1);
        addLines(pts, col, inten * 0.42, 0.9, 0.38 * sc, 1);
        push(pts[J.root], pts[J.thorax], 0.07 * sc, 0.075 * sc, col, inten * 0.36, 0.9, 1);
        push(pts[J.upperneck], pts[J.head], 0.05 * sc, 0.065 * sc, col, inten * 0.42, 0.9, 1);
        if (n <= a) return;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let q = a; q < n; q++) {
          const o = q * 10, rr = Math.max(inst[o + 4], inst[o + 5]) * 1.95 + 3;
          x0 = Math.min(x0, inst[o] - rr, inst[o + 2] - rr); x1 = Math.max(x1, inst[o] + rr, inst[o + 2] + rr);
          y0 = Math.min(y0, inst[o + 1] - rr, inst[o + 3] - rr); y1 = Math.max(y1, inst[o + 1] + rr, inst[o + 3] + rr);
        }
        ghostSpans.push({ a, b: n, box: [x0, y0, x1, y1] });
      };
      const addBody = (pts: P3[], strength: number): void => {
        const bones = (moves13 ?? moves)?.bones;
        if (!bones) return;
        for (const [a, b] of bones) { const r = RADIUS[JOINTS[b]] ?? 0.04; push(pts[a], pts[b], r, r * TAPER, [0, 0, 0], 0, strength); }
        for (const [a, b, r] of FILL) push(pts[J[a]], pts[J[b]], r, r, [0, 0, 0], 0, strength);
      };
      const poseAt = (delay: number): Float32Array | null => {
        const t = time - delay;
        for (let i = hist.length - 1; i > 0; i--) {
          if (hist[i - 1].t <= t) {
            const a = hist[i - 1], b = hist[i];
            const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
            const out = new Float32Array(a.p.length);
            for (let j = 0; j < out.length; j++) out[j] = a.p[j] + (b.p[j] - a.p[j]) * k;
            return out;
          }
        }
        return hist[0]?.p ?? null;
      };

      ghostSpans.length = 0;
      // 1. Time echoes behind the dancer, fanned out sideways after a drop (oldest first).
      const drop = es.section === 'drop' && es.sinceDrop < DROP_ECHO_S;
      const E = ECHOES[L];
      const baseCount = Math.round((lowQ ? 0.6 : 1) * (isAnd ? 0.5 : 1) * (es.section === 'breakdown' ? E[0] + (light ? 2 : 0) : E[0] + (E[1] - E[0]) * glowK));
      const count = drop ? Math.max(baseCount, Math.round((lowQ ? 0.6 : 1) * (isAnd ? 0.45 : 1) * DROP_ECHOES[L])) : baseCount;
      // The drop's extra echoes fade out before its echo count ends.
      const extraOut = 1 - smooth01(clamp01((es.sinceDrop - (DROP_ECHO_S - FAN_FADE)) / FAN_FADE));
      const gap = (ECHO_GAP[1] - (ECHO_GAP[1] - ECHO_GAP[0]) * clamp01(ctx.intensitySmoothed)) * (es.section === 'breakdown' ? 1.8 : 1);
      // Echo colours run from the primary into the secondary (analogous: no grey in between).
      const ramp = (k: number): RGB => mixRgb(pal.primary, pal.secondary, k);
      const right: [number, number] = [Math.cos(az), -Math.sin(az)];
      /** Android: its echoes are ghosts of the body (drawn after it), not lines. */
      const ghosts: { p: Float32Array; dx: number; dz: number; turn: number; k: number; vis: number }[] = [];
      for (let i = count; i >= 1; i--) {
        const p = poseAt(i * gap);
        if (!p) continue;
        const k = i / count;
        const step = Math.ceil(i / 2), side = (i % 2 ? 1 : -1) * step, fan = fanAt(step);
        // A drop-only echo appears as it leaves the dancer and fades before the drop's count ends.
        const vis = i > baseCount ? emergeAt(step) * extraOut : 1;
        if (vis < 0.01) continue;
        if (isAnd) { ghosts.push({ p, dx: right[0] * side * FAN_SPREAD * fan, dz: right[1] * side * FAN_SPREAD * fan, turn: side * FAN_TURN * fan, k, vis }); continue; }
        const pts = place(p, right[0] * side * FAN_SPREAD * fan, right[1] * side * FAN_SPREAD * fan, side * FAN_TURN * fan, 1);
        if (look === 'silk') {
          // On the dancer (not fanned out) an echo is a faint time trail: stacked there they'd add into a glow that
          // swamps the particles. Fanned out (a drop) each is a full see-through body.
          const ei = vis * (1 - k * 0.6) * (0.4 + 0.6 * fadeIn) * (1 + kick) * (0.5 + 0.5 * Math.min(1.3, g)) * (0.22 + 0.78 * clamp01(Math.abs(fan)));
          ghostBody(pts, mixRgb(ramp(k), pal.highlight, 0.25), 0.75 * ei, 0.95 - 0.15 * k);
        }
        else if (light) addLines(pts, ramp(k), vis * (1 - k * 0.7) * (0.4 + 0.6 * fadeIn), Math.min(1, 0.5 * (1 - 0.75 * k) * (1 + 1.6 * kick)), 0.95 - 0.15 * k);
        else addLines(pts, ramp(k), vis * 0.42 * (1 - k * 0.7) * (0.4 + 0.6 * fadeIn) * (isAnd ? 0.45 + 0.55 * Math.min(1.3, g) : 1), 0.35 * Math.min(1.2, g), 0.38 - 0.12 * k, 1);
      }
      /** A pose's joints in the world (as place(), unprojected). */
      const placeWorld = (p: Float32Array, dx: number, dz: number, turn: number): Float32Array => {
        const ct = Math.cos(turn), st = Math.sin(turn);
        const rx = live ? live[0] : p[0], rz = live ? live[2] : p[2];
        const o = new Float32Array(p.length);
        for (let j = 0; j < JOINTS.length; j++) {
          const x0 = p[j * 3] - rx, z0 = p[j * 3 + 2] - rz;
          o[j * 3] = x0 * ct - z0 * st + rx + dx; o[j * 3 + 1] = p[j * 3 + 1]; o[j * 3 + 2] = x0 * st + z0 * ct + rz + dz;
        }
        return o;
      };

      if (isAnd) {
        // ── Android (android.ts): the suited figure with light round it: an afterglow where it moves, light echoes
        // behind, the visor's LEDs (bloom), its reflection and shadow on the floor. No particles (review 5). ──
        const skin = look as Skin;
        const fadeB = 0.45 + 0.55 * fadeIn;
        const echoEnd = n;
        const motesEnd = n;
        if (live && g > 0.01) addLines(place(live, 0, 0, 0, 1), ramp(0.2), 0.03 * fadeB * g * (1 + 1.5 * kick), 0.8, 1.1, 1);
        const smearEnd = n;
        const dancers: Slot[] = live ? [{ x: 0, z: 0, turn: 0, k: 1 }, ...sl.filter((q) => q.k > 0.02)] : [];
        gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 10);
        bindTarget(gl, trailT);
        gl.enable(gl.BLEND);
        gl.useProgram(fade.prog);
        gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
        gl.blendColor(0, 0, 0, Math.pow(TRAIL_KEEP[0], dt * 60));
        setUniforms(gl, fade, { u_color: [0, 0, 0, 0] });
        drawQuad(gl, quadVAO);
        gl.blendFunc(gl.ONE, gl.ONE);
        drawCaps(cap, echoEnd, smearEnd - echoEnd, 0.8, W, H, false);
        bindTarget(gl, figT);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawCaps(cap, 0, motesEnd, 0.4 + 0.8 * Math.min(1.3, g), W, H, false);
        bindTarget(gl, bodyTT);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        // The bodies: the key light's shadow map of them all, their reflections, their shadows on the floor, then the
        // dancers and their ghosts.
        android ??= createAndroid(gl);
        const emit = (0.55 + 0.45 * fadeIn) * (0.4 + 0.6 * Math.min(1.4, g));
        const shown: { body: ReturnType<Android['pose']>; a: number; main: boolean }[] = [];
        if (live) dancers.forEach((q, i) => {
          // An in-sync dancer passing close to the camera fades away (never a body filling the lens).
          const near = Math.hypot(live[0] + q.x - eye[0], live[2] + q.z - eye[2]);
          const a = Math.min(1, q.k * 1.25) * (i === 0 ? 1 : smooth01(Math.min(1, Math.max(0, (near - 1.1) / 1.0))));
          if (a > 0.01) shown.push({ body: android!.pose(placeWorld(live, q.x, q.z, q.turn)), a, main: i === 0 });
        });
        // Above the screen's resolution on High only (Medium and Low keep their frame time).
        android.begin(W, H, view, shown.filter((d) => d.a > 0.5).map((d) => d.body), skin, quality.level === 'high');
        const base = { viewProj: vp, view, eye: eye as [number, number, number], skin, emit, pal, time, kick, ghost: 0, ghostCol: pal.primary };
        for (const d of shown) if (d.main || !lowQ) android.draw(d.body, { ...base, mirror: true, alpha: d.a });
        android.floor(vp, 0.55 * (0.5 + 0.5 * fadeIn));
        for (const d of shown) android.draw(d.body, { ...base, mirror: false, alpha: d.a });
        // Ghosts: the earlier poses as light (hidden behind the body), fanned out on the drop.
        for (const gh of ghosts) {
          android.draw(android.pose(placeWorld(gh.p, gh.dx, gh.dz, gh.turn)), { ...base, mirror: false, alpha: 1, ghost: gh.vis * 0.3 * (1 - 0.75 * gh.k) * (0.4 + 0.6 * fadeIn) * (0.35 + 0.65 * Math.min(1.3, g)), ghostCol: ramp(gh.k) });
        }
        const robot = android.end();
        display(ctx, project, focal, live, [0.05 * (0.4 + 0.6 * g), 0.25 * (0.4 + 0.6 * g)], [0, 0, 0], [0, 0, 0], [0, 0, 0], trailT, figT, bodyTT, robot, 0.4 + 0.6 * g);
        const post = ctx.post;
        post.bloom = 0.4 * (0.3 + 0.7 * g); post.bloomThreshold = 1.15; post.vignette = 0.36; post.exposure = 1.05;
        return;
      }

      if (look === 'silk') {
        // ── 1.3: a body of light ribbons (particles13.ts) drawn into the smear buffer (the trails make the ribbons) and,
        // crisper, into the figure layer. Every other dancer (time echoes, in-sync dancers) is see-through light
        // (ghostBody). Batch 1 review: bigger particles that carry the look, the glow under them, not over them. ──
        const bones = (moves13 ?? moves)?.bones ?? [];
        parts ??= new EchoParticles(gl, bones, (b) => RADIUS[JOINTS[b]] ?? 0.04);
        parts.setup(Math.round(7000 * (lowQ ? 0.5 : quality.level === 'high' ? 1.3 : 1)), rng);
        if (live) parts.update(live, dt, { kick, drop: es.dropEnvelope, beats, level: glowK, fade: fadeIn }, rng);
        const xf: [number, number, number, number][] = live ? [[0, 0, 0, 1]] : [];
        const root: [number, number] = live ? [live[0], live[2]] : [0, 0];
        const fadeB = 0.45 + 0.55 * fadeIn;
        const gk = 0.5 + 0.5 * Math.min(1.3, g);
        const bodyCol = mixRgb(pal.primary, pal.highlight, 0.45);
        if (live) for (const q of sl) {
          if (q.k <= 0.02) continue;
          ghostBody(place(live, q.x, q.z, q.turn, 1), mixRgb(bodyCol, pal.highlight, 0.25), 0.8 * q.k * fadeB * (1 + kick) * gk, 1);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 10);
        bindTarget(gl, trailT);
        gl.enable(gl.BLEND);
        gl.useProgram(fade.prog);
        gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
        const keep = Math.pow(0.9, dt * 60);
        gl.blendColor(0, 0, 0, keep);
        setUniforms(gl, fade, { u_color: [0, 0, 0, 0] });
        drawQuad(gl, quadVAO);
        gl.blendFunc(gl.ONE, gl.ONE);
        const silkCol = mixRgb(pal.primary, pal.highlight, 0.45);
        // Each frame adds what the fade took away (as at 60 fps), so the trail is as bright at any frame rate.
        const trailK = 0.34 * fadeB * (1 + kick) * gk * ((1 - keep) / 0.1);
        parts.draw(vp, root, H, [silkCol[0] * trailK, silkCol[1] * trailK, silkCol[2] * trailK], xf, 3.4, 1);
        // The figure layer (fresh each frame, so moving bodies never stack into outlines): the split dancers, MAX-blended
        // (where limbs overlap a body doesn't brighten: no dots, no bands), then the particles' crisp cores.
        bindTarget(gl, figT);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (ghostSpans.length) {
          ghostT ??= createTarget(gl, W, H, { internal: gl.RGBA16F });
          gl.enable(gl.SCISSOR_TEST);
          for (const sp of ghostSpans) {
            const bx = Math.max(0, Math.floor(sp.box[0])), by = Math.max(0, Math.floor(sp.box[1]));
            const bw = Math.min(W, Math.ceil(sp.box[2])) - bx, bh = Math.min(H, Math.ceil(sp.box[3])) - by;
            if (bw <= 0 || bh <= 0) continue;
            gl.scissor(bx, by, bw, bh);
            bindTarget(gl, ghostT);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.blendEquation(gl.MAX);
            drawCaps(cap, sp.a, sp.b - sp.a, 0.95, W, H, false, true);
            gl.blendEquation(gl.FUNC_ADD);
            bindTarget(gl, figT);
            gl.useProgram(copyP.prog);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, ghostT.tex[0]);
            setUniforms(gl, copyP, { u_tex: 0, u_res: [W, H] });
            drawQuad(gl, quadVAO);
          }
          gl.disable(gl.SCISSOR_TEST);
        }
        const figK = 0.62 * fadeB * (1 + 0.5 * kick);
        parts.draw(vp, root, H, [silkCol[0] * figK, silkCol[1] * figK, silkCol[2] * figK], xf, 2.8, 0);
        bindTarget(gl, bodyTT);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        display(ctx, project, focal, live, [0.04, 0.2], [0, 0, 0], [0, 0, 0], [0, 0, 0], trailT, figT, bodyTT, null, 1);
        const post = ctx.post;
        post.bloom = 0.42 * gk; post.bloomThreshold = 0.85; post.vignette = 0.35; post.exposure = 0.85;
        return;
      }

      if (!light) {
        // ── Glow: the glowing body (a faint wide glow) and bright lines of light; in-sync dancers alike.
        // The Glow option (D102) scales the wide glow, the smear and the bloom; at 0 only crisp lines of light. ──
        const liveCol: RGB = mixRgb(pal.primary, pal.highlight, 0.7);
        const fadeB = 0.45 + 0.55 * fadeIn;
        const liveI = 0.7 * fadeB * (1 + KICK_FLARE[0] * kick);
        const figure = (pts: P3[], k: number): void => {
          if (g > 0.01) addLines(pts, ramp(0.2), 0.1 * fadeB * (1 + 2 * kick) * k * g, 0.8 * Math.min(1, g), 1.1 + 0.15 * kick, 1);
          addLines(pts, liveCol, liveI * k, 0.6 * Math.min(1.25, g), 0.42 + 0.06 * kick, 1);
        };
        // Every dancer (the in-sync ones too) smears into the trail buffer: that's what makes a glowing body.
        const dancersStart = n;
        if (live) for (const q of sl) figure(place(live, q.x, q.z, q.turn, 1), q.k);
        if (live) figure(place(live, 0, 0, 0, 1), 1);
        const dancersEnd = n;
        gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 10);
        // Trails: fade, then the dancer (it smears as it moves).
        bindTarget(gl, trailT);
        gl.enable(gl.BLEND);
        gl.useProgram(fade.prog);
        gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
        gl.blendColor(0, 0, 0, Math.pow(TRAIL_KEEP[0], dt * 60));
        setUniforms(gl, fade, { u_color: [0, 0, 0, 0] });
        drawQuad(gl, quadVAO);
        gl.blendFunc(gl.ONE, gl.ONE);
        drawCaps(cap, dancersStart, dancersEnd - dancersStart, 0.8, W, H, light);
        // The crisp figures, added.
        bindTarget(gl, figT);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawCaps(cap, 0, n, 0.3 + 1.1 * Math.min(1, g), W, H, light);
        bindTarget(gl, bodyTT);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        display(ctx, project, focal, live, [0.05 * (0.3 + 0.7 * g), 0.32 * (0.3 + 0.7 * g)], [0, 0, 0], [0, 0, 0], [0, 0, 0], trailT, figT, bodyTT, null, g);
        const post = ctx.post;
        post.bloom = 0.7 * g; post.bloomThreshold = 0.8; post.vignette = 0.35; post.exposure = 0.76;
        return;
      }

      // ── Trace: hand and foot trails, a faint skeleton, translucent bodies with a darker contour. ──
      const trailStart = n;
      if (live) {
        const trailCol: RGB = mixRgb(pal.shade, pal.secondary, 0.4);
        const prev: (P3 | null)[] = TRAIL_JOINTS.map(() => null);
        for (let si = 0; si <= TRAIL_SAMPLES; si++) {
          const p = si === 0 ? live : poseAt(si * TRAIL_STEP);
          if (!p) break;
          const fk = 1 - si / TRAIL_SAMPLES;
          TRAIL_JOINTS.forEach((jn, ti) => {
            const j = J[jn];
            const q = project(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]);
            const pq = prev[ti];
            if (pq) push(pq, q, 0.018 * (fk + 0.15), 0.018 * fk, trailCol, 0.7 * fk * (0.5 + 0.5 * fadeIn) * (1 + 0.8 * kick), 0.6 * fk);
            prev[ti] = q;
          });
        }
      }
      const pop = 1 + KICK_POP * kick;
      const placed = live ? [{ pts: place(live, 0, 0, 0, pop), k: 1 }, ...sl.map((q) => ({ pts: place(live, q.x, q.z, q.turn, 1), k: q.k }))] : [];
      const coreCol: RGB = mixRgb(pal.shade, pal.primary, 0.2);
      let smearEnd = n;
      placed.forEach((pl, pi) => {
        addLines(pl.pts, coreCol, 0.5 * pl.k * (0.45 + 0.55 * fadeIn), 0.55 * pl.k, 0.16);
        if (pi === 0) smearEnd = n;   // only the centre dancer smears
      });
      const lineEnd = n;
      const bodyStart = n;
      for (const pl of placed) addBody(pl.pts, pl.k);
      const bodyEnd = n;
      gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 10);
      bindTarget(gl, trailT);
      gl.enable(gl.BLEND);
      gl.useProgram(fade.prog);
      gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
      gl.blendColor(0, 0, 0, Math.pow(TRAIL_KEEP[1], dt * 60));
      setUniforms(gl, fade, { u_color: [0, 0, 0, 0] });
      drawQuad(gl, quadVAO);
      gl.blendFunc(gl.ONE, gl.ONE);
      drawCaps(cap, trailStart, smearEnd - trailStart, 0.6, W, H, light);
      bindTarget(gl, figT);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendEquation(gl.MAX);
      drawCaps(cap, 0, lineEnd, 1.0, W, H, light);
      bindTarget(gl, bodyTT);
      gl.clear(gl.COLOR_BUFFER_BIT);
      drawCaps(bodyP, bodyStart, bodyEnd - bodyStart, 0, W, H, light);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      const rimCol: RGB = mixRgb(pal.shade, [0, 0, 0], 0.25);
      const fillCol: RGB = mixRgb(pal.primary, pal.paper, 0.45);
      display(ctx, project, focal, live, [0.08, 0.62], rimCol, fillCol, [0, 0, 0], trailT, figT, bodyTT, null, 1);
      const post = ctx.post;
      post.tonemap = 'none'; post.bloom = 0; post.vignette = 0.12;
    },

    setQuality(q: QualityParams): void { quality = q; },
    setVariant(id: string): void { look = ([...(SHOW_13 ? ['silk'] : ['trace']), 'visor', 'mask'] as string[]).includes(id) ? id as Look : 'glow'; },
    getVariant: () => look,
    setOption(key: string, value: number): void {
      if (key === 'glow') glowOpt = Math.max(0, Math.min(2, value));
      else if (key === 'moveEvery') moveEvery = REVIEW_EVERY || Math.max(5, Math.min(60, value));
    },
    dispose(): void {
      android?.dispose();
      parts?.dispose();
      gl.deleteProgram(cap.prog); gl.deleteProgram(bodyP.prog); gl.deleteProgram(disp.prog); gl.deleteProgram(fade.prog);
      gl.deleteBuffer(corners); gl.deleteBuffer(ibuf); gl.deleteVertexArray(vao);
      deleteTarget(gl, trail); deleteTarget(gl, fig); deleteTarget(gl, bodyT);
    },
  };

  function drawCaps(prog: typeof cap, first: number, count: number, glowReach: number, W: number, H: number, light: boolean, soft = false): void {
    if (count <= 0) return;
    gl.useProgram(prog.prog);
    setUniforms(gl, prog, { u_res: [W, H], u_glow: glowReach, u_light: light, u_soft: soft ? 1 : 0 });
    gl.bindVertexArray(vao);
    const off = first * 40;
    gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 40, off);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 40, off + 16);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 40, off + 24);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.bindVertexArray(null);
  }

  /** The final composite: background, trails, figures, bodies (Trace), the floor pool. */
  function display(ctx: StyleContext, project: (x: number, y: number, z: number) => P3, focal: number, live: Float32Array | undefined,
    pool: [number, number], rim: RGB, fill: RGB, core: RGB, trailT: Target, figT: Target, bodyTT: Target, robot: WebGLTexture | null, trailK: number): void {
    const pal = ctx.palette, light = ctx.light, fadeIn = ctx.fadeInOut;
    ctx.bindScene();
    gl.useProgram(disp.prog);
    // Floor pool under the dancer's feet (projected), its radius from the dancer's size on screen.
    const rx = live ? live[0] : 0, rz = live ? live[2] : 0;
    const pc = project(rx, 0, rz);
    const pr = Math.max(20, 0.9 * focal / Math.max(0.5, pc[2]));
    const poolK = (pool[0] + pool[1] * kick) * (0.4 + 0.6 * fadeIn);
    const poolCol = light ? mixRgb(pal.shade, pal.secondary, 0.3) : mixRgb(pal.primary, pal.highlight, 0.3);
    const rimI = light ? 1 : 0;
    const fillI = light ? 1 : 0;
    setUniforms(gl, disp, {
      u_trail: trailT.tex[0], u_fig: figT.tex[0], u_body: bodyTT.tex[0], u_res: [ctx.width, ctx.height], u_bg: pal.bg, u_paper: pal.paper, u_light: light, u_time: time,
      u_pool: [pc[0], pc[1], pr * (light ? 1.2 : 1.6), pr * (light ? 0.4 : 0.45)], u_pool_k: poolK, u_pool_col: poolCol,
      u_body_rim: [rim[0] * rimI, rim[1] * rimI, rim[2] * rimI], u_body_fill: [fill[0] * fillI, fill[1] * fillI, fill[2] * fillI],
      u_body_core: core, u_robot: robot ?? figT.tex[0], u_robot_on: robot ? 1 : 0, u_trail_k: trailK,
    });
    drawQuad(gl, quadVAO);
  }
}
