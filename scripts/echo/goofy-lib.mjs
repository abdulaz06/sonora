// Echo's goofy score (1.3, D110): how silly a stretch of dance looks, measured on the motion, so a move set can be
// judged by numbers before anyone watches it. Penalised: repeated deep knee bends while bouncing (the screenshot
// move), elbows-out "chicken" arms and flapping, crouch-walking, exaggerated hip thrusts, sitting low. Rewarded:
// an upright spine, long lines (straight arms reaching out or up), continuous flowing arms. Popping, tutting,
// waving and robot are legitimate styles: they score on how clean they are (sharp but not flailing), not on style.
//   import { goofyFeatures, goofyScore } from './goofy-lib.mjs'
// Joints are scripts/echo/convert-cmu.py's (bone end points): 3 thorax, 7/12 shoulders, 8/13 elbows, 9/14 wrists,
// 17/22 hips, 18/23 knees, 19/24 ankles. Positions in mm, y up.

const SH = [7, 12], EL = [8, 13], WR = [9, 14], HIP = [17, 22], KN = [18, 23], AN = [19, 24];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (len(a) * len(b) || 1)))) * 180 / Math.PI;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Remove a centred moving average of W frames (keeps the bounce, drops the slow swell). */
function highpass(xs, W) {
  const n = xs.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, k = 0;
    for (let d = -W; d <= W; d++) { const j = Math.min(n - 1, Math.max(0, i + d)); s += xs[j]; k++; }
    out[i] = xs[i] - s / k;
  }
  return out;
}
const rms = (xs) => Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / Math.max(1, xs.length));

/** Per-frame pose descriptors used by the score and by pose matching. */
export function frameFeatures(clip, nJ, f) {
  const S = nJ * 3, d = clip.data;
  const P = (j) => [d[f * S + j * 3] / 1000, d[f * S + j * 3 + 1] / 1000, d[f * S + j * 3 + 2] / 1000];
  const lh = P(17), rh = P(22);
  let s = [lh[0] - rh[0], 0, lh[2] - rh[2]];
  const sl = Math.hypot(s[0], s[2]) || 1;
  s = [s[0] / sl, 0, s[2] / sl];                 // the dancer's left
  const fwd = [-s[2], 0, s[0]];                  // the way the hips face
  const knee = [0, 1].map((i) => 180 - angle(sub(P(HIP[i]), P(KN[i])), sub(P(AN[i]), P(KN[i]))));
  const arms = [0, 1].map((i) => {
    const sh = P(SH[i]), el = P(EL[i]), wr = P(WR[i]);
    const u = sub(el, sh), fa = sub(wr, el), out = i === 0 ? s : [-s[0], 0, -s[2]];
    const lat = dot(u, out), down = -u[1];
    const abd = Math.atan2(lat, down) * 180 / Math.PI;           // 0 hanging, 90 straight out to the side
    const flex = 180 - angle(sub(sh, el), fa);                   // 0 straight arm
    const reach = len(sub(wr, sh)) / (len(u) + len(fa));
    const forward = Math.abs(dot(u, fwd)) / (len(u) || 1);
    return { abd, flex, reach, forward, lat: dot(sub(el, P(3)), out), handUp: wr[1] - sh[1] };
  });
  const spine = sub(P(3), P(0));
  return { knee, arms, upright: spine[1] / (len(spine) || 1), fwd, root: P(0), thorax: P(3) };
}

/** A chicken arm: the elbow out to the side and bent near a right angle, the hand not reaching out. */
export const chickenArm = (a) => a.abd > 35 && a.abd < 115 && a.flex > 55 && a.flex < 140 && a.reach < 0.8 && a.forward < 0.6 && a.handUp < 0.12;

/** Features of frames [f0, f1) of a clip. */
export function goofyFeatures(clip, nJ, f0 = 0, f1 = clip.frames) {
  const fps = clip.fps, n = f1 - f0;
  const fr = [];
  for (let f = f0; f < f1; f++) fr.push(frameFeatures(clip, nJ, f));
  // Standing pelvis height: leg (hip → knee → ankle) + ankle height, as measure-moves.mjs.
  const S = nJ * 3, d = clip.data, p = (f, j, a) => d[f * S + j * 3 + a] / 1000;
  const dist = (f, a, b) => Math.hypot(p(f, a, 0) - p(f, b, 0), p(f, a, 1) - p(f, b, 1), p(f, a, 2) - p(f, b, 2));
  const legs = [];
  for (let f = f0; f < f1; f += 3) legs.push((dist(f, 17, 18) + dist(f, 18, 19) + dist(f, 22, 23) + dist(f, 23, 24)) / 2);
  legs.sort((a, b) => a - b);
  const stand = legs[legs.length >> 1] + 0.08;
  const lows = [];
  for (let f = f0; f < f1; f++) lows.push(Math.min(p(f, 19, 1), p(f, 21, 1), p(f, 24, 1), p(f, 26, 1)));
  const floor = [...lows].sort((a, b) => a - b)[Math.floor(n * 0.05)];

  // Sitting into the knees, against this dancer's own tall stance (95th percentile of pelvis height: a groove's
  // relaxed knees are its normal, a squat bounce drops well below it).
  const ratio = fr.map((x) => (x.root[1] - floor) / stand);
  const rs = [...ratio].sort((a, b) => a - b), tall = rs[Math.floor(n * 0.95)];
  const sink = ratio.map((r) => tall - r);
  const ss = [...sink].sort((a, b) => a - b);
  const sinkMid = ss[n >> 1], sinkDeep = ss[Math.floor(n * 0.9)];
  // Deep bends: both knees past 35° and the pelvis 8% or more below the tall stance.
  let deep = 0;
  for (let i = 0; i < n; i++) if (Math.min(fr[i].knee[0], fr[i].knee[1]) > 35 && sink[i] > 0.08) deep++;
  const bendShare = deep / n;
  const bob = highpass(fr.map((x) => x.root[1]), Math.round(fps / 2));
  const bobRms = rms(bob);
  // Bounce cycles per second (pelvis zero crossings / 2): a groove bounces on the beat, a sway doesn't.
  let zc = 0;
  for (let i = 1; i < n; i++) if ((bob[i - 1] < 0) !== (bob[i] < 0)) zc++;
  const bobHz = zc / 2 / (n / fps);
  const kneeBounce = clamp01(bendShare * 2.5) * clamp01(bobRms / 0.025) * clamp01((sinkDeep - 0.06) / 0.08);

  const chickenF = fr.map((x) => (chickenArm(x.arms[0]) ? 0.5 : 0) + (chickenArm(x.arms[1]) ? 0.5 : 0));
  const chickenShare = chickenF.reduce((a, b) => a + b, 0) / n;
  const flap = Math.max(...[0, 1].map((i) => rms(highpass(fr.map((x) => x.arms[i].lat), Math.round(fps / 3)))));
  const chicken = chickenShare * (0.5 + 0.5 * clamp01(flap / 0.03));

  // Hands on the own body (head, opposite shoulder, hips): the Macarena, the chicken dance's clapping, mime.
  let touch = 0;
  for (let f = f0; f < f1; f++) {
    const q = (j) => [p(f, j, 0), p(f, j, 1), p(f, j, 2)];
    const near = (h, js) => js.some((j) => len(sub(q(h), q(j))) < 0.16);
    if (near(11, [6, 12, 17, 22, 0]) || near(16, [6, 7, 17, 22, 0])) touch++;
  }
  const selfTouch = clamp01((touch / n - 0.1) / 0.4);

  // Zombie arms (Thriller, the Macarena's opening): both arms held forward, level and straight.
  const zombie = fr.filter((x) => x.arms.every((a) => a.forward > 0.75 && a.flex < 45 && Math.abs(a.handUp) < 0.2)).length / n;

  // Crouch-walk: sitting low while travelling.
  const W = Math.round(fps / 2);
  let crouchWalk = 0, low = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - W), b = Math.min(n - 1, i + W);
    const v = Math.hypot(fr[b].root[0] - fr[a].root[0], fr[b].root[2] - fr[a].root[2]) / ((b - a) / fps || 1);
    if (ratio[i] < 0.8 || sink[i] > 0.18) low++;
    if (sink[i] > 0.1 && v > 0.3) crouchWalk++;
  }
  crouchWalk /= n; low /= n;

  // Hip thrust: the pelvis pumping forward and back against the chest.
  const thrustRms = rms(highpass(fr.map((x) => dot(sub(x.root, x.thorax), x.fwd)), Math.round(fps / 2)));
  const thrust = clamp01((thrustRms - 0.02) / 0.04);

  // Rewards.
  const upright = fr.reduce((a, x) => a + x.upright, 0) / n;
  const extension = fr.filter((x) => x.arms.some((a) => a.flex < 30 && a.reach > 0.88 && (a.abd > 50 || a.handUp > -0.1))).length / n;
  // Flowing arms: hands keep moving (root-relative speed) at a low jerk for that speed. For a sinusoid of frequency
  // f, |jerk| / |velocity| = (2πf)²; ratio is that, normalised to a 1 Hz sway.
  let vSum = 0, jSum = 0;
  for (const h of [11, 16]) for (let f = f0 + 2; f < f1 - 1; f++) {
    const r = (g, a) => p(g, h, a) - p(g, 0, a);
    const v = Math.hypot(...[0, 1, 2].map((a) => r(f, a) - r(f - 1, a))) * fps;
    const j = Math.hypot(...[0, 1, 2].map((a) => r(f + 1, a) - 3 * r(f, a) + 3 * r(f - 1, a) - r(f - 2, a))) * fps ** 3;
    vSum += v; jSum += j;
  }
  const handSpeed = vSum / (2 * Math.max(1, n - 3));
  const jerkRatio = jSum / (vSum || 1) / (2 * Math.PI) ** 2;
  const flow = clamp01(handSpeed / 0.6) * clamp01(1 - (jerkRatio - 4) / 12);

  return { tall, sinkMid, sinkDeep, bendShare, bobRms, bobHz, kneeBounce, chickenShare, flap, chicken, zombie, selfTouch, crouchWalk, low, thrustRms, thrust, upright, extension, handSpeed, jerkRatio, flow };
}

/** The weights (calibrated in scripts/echo/goofy-calibrate.mjs on the removed vs the elegant moves; DECISIONS D110). */
export const GOOFY_W = { kneeBounce: 2.0, chicken: 2.5, zombie: 2.0, selfTouch: 1.0, novelty: 1.5, crouchWalk: 1.5, thrust: 0.6, low: 1.5, upright: 0.6, extension: 0.6, flow: 0.4 };
/** Novelty dances named by their source (a name is evidence too: the Mixamo and CMU titles say what a clip is). */
export const NOVELTY = /twist|macarena|chicken|thriller|zombie|silly|mickey|ymca|gangnam|floss|funny/i;
/** Above this a stretch is goofy: the removed moves score 1.5 and up (the screenshot twist 3.2), the best contemporary
 * and ballet 0.68 at most (scripts/echo/goofy-calibrate.mjs, 2026-12-09); the contact sheet showed elbows-out arms
 * still in the 0.8–1.0 band (scripts/echo/goofy-sheet.mjs), so the cut sits at 0.8. */
export const GOOFY_CUT = 0.8;

export function goofyScore(g, name = '') {
  const w = GOOFY_W;
  return (NOVELTY.test(name) ? w.novelty : 0) + w.selfTouch * g.selfTouch + w.kneeBounce * g.kneeBounce + w.chicken * g.chicken + w.zombie * g.zombie + w.crouchWalk * g.crouchWalk + w.thrust * g.thrust + w.low * g.low
    - w.upright * clamp01((g.upright - 0.8) / 0.18) - w.extension * g.extension - w.flow * g.flow + 0.6;
}

/** The screenshot pose (DOCS/reference/new-styles-1.3/echo-looks/current-echo-goofy-pose-*.jpg): both knees bent
 * deep, both elbows out and bent with the hands up near the shoulders. 1 when every part matches. */
export function screenshotPose(x) {
  const knees = clamp01((Math.min(x.knee[0], x.knee[1]) - 20) / 20);
  const arms = x.arms.map((a) => (chickenArm(a) && a.handUp > -0.25 ? 1 : 0)).reduce((s, v) => s + v, 0) / 2;
  return knees * arms;
}
