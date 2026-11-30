/**
 * Echo's android: a suited figure in a robot helmet, driven by the motion
 * capture (D102, D103). Every piece is rigid and rides one bone (no skinning,
 * so it moves exactly with the dancer); a bone's frame comes from the joints:
 * along the bone, with the front set by the elbow / knee hinge (both bones of
 * a hinge are square to it, so it never flips) and carried down the limb; the
 * left side is mirrored so x is outward on both.
 *
 * The figure: a slim black suit (jacket with shoulder pads, lapels and a hem
 * over the hips, trousers with a crease), a white shirt in the V with a collar
 * and cuffs, a black silk tie, polished shoes, articulated robot gloves. Two
 * helmets, one per look: Visor (a round dome, a dark visor band across the
 * eyes under a brow, a face plate with a slit, ear discs) and Mask (a glossy
 * black shell, one dark visor over the whole face in a metal frame, rounded
 * side pods). Helmets, frames and gloves are chrome tinted by the palette; the
 * visors are dark mirrors with an LED glow behind them on hits.
 *
 * Each piece is a rounded box (optionally round in its cross-section, tapered,
 * swollen through the middle, swept and wrapped round the limb). Shading: GGX,
 * a camera-relative softbox studio, a shadow map from the key light (the body
 * shadows itself and the floor), contact occlusion from capsules round the
 * limbs; cloth sheen, silk, leather, lacquer, chrome. Drawn into a 4×
 * multisampled buffer with depth.
 */

import { lookAt, mat4, multiply } from '../../engine/math';
import { makeProgram, setUniforms, type Program } from '../shared/gl';
import androidVert from './shaders/android.vert?raw';
import androidFrag from './shaders/android.frag?raw';

/** The looks: which helmet. */
export type Skin = 'visor' | 'mask';

/** Joints (convert-cmu.py order). */
const ROOT = 0, UPPERBACK = 2, THORAX = 3, LOWERNECK = 4, UPPERNECK = 5, HEAD = 6;
const LCLAV = 7, LHUM = 8, LRAD = 9, LHAND = 11, RCLAV = 12, RHUM = 13, RRAD = 14, RHAND = 16;
const LHIP = 17, LFEM = 18, LTIB = 19, LTOE = 21, RHIP = 22, RFEM = 23, RTIB = 24, RTOE = 26;

/** Bones (frames): pelvis, abdomen, chest, neck, head, then L/R pairs. */
const B = { pelvis: 0, abdomen: 1, chest: 2, neck: 3, head: 4, uarm: 5, farm: 7, hand: 9, thigh: 11, shin: 13, foot: 15 } as const;
const BONES = 17;
/** Part ids (the shader lays out its details per part). */
const P = { hem: 0, jacket: 1, chest: 2, neck: 3, helmet: 4, shirt: 5, sleeve: 6, lapel: 7, glove: 8, thigh: 9, shin: 10, shoe: 11, pod: 12, visor: 13, face: 14, finger: 15, tie: 16, button: 17, collar: 18 } as const;
/** Materials (android.frag M_*). */
const MAT = { chrome: 0, metal: 1, trim: 2, visor: 3, cloth: 4, shirt: 5, silk: 6, leather: 7, lacquer: 8 } as const;
/** Pelvis frame length (m). */
const PELVIS_LEN = 0.15;
/** Shadow map size (texels) and the margin round the dancers it covers (m). */
const SHADOW_SIZE = 2048;
const SHADOW_MARGIN = 1.1;
/** Supersampling: at most SUPER × the screen's resolution per axis, at most SUPER_PIXELS pixels. */
const SUPER = 1.3;
const SUPER_PIXELS = 2.9e6;

type V3 = [number, number, number];

interface Build { pos: number[]; nrm: number[]; info: number[]; tex: number[]; half: number[]; idx: number[] }

/** A rounded box in its own panel space (x across, y along the bone, z out of the surface): optionally round in its
 * x–y section (a disc or a tube), tapered and swollen along y, swept, wrapped round an axis parallel to y at `wrap` (m)
 * behind its mid-surface, turned (yaw, pitch, roll) and placed on a bone: at share `a` of its length, offset by `at` (m). */
interface Box {
  bone: number; mat: number; part: number;
  a: number; at: V3; half: V3; r: number;
  /** Round in x–y (discs, pods). */
  round?: boolean;
  /** Elliptical in x–z (a tailored tube: torso, sleeves, trouser legs). */
  tube?: boolean;
  tx?: [number, number]; tz?: [number, number];
  /** A swell through the middle of the length, as a share of the width. */
  bulge?: number;
  /** Shear: x and z move by these shares of y. */
  sh?: [number, number];
  wrap?: number; rot?: V3;
  ao?: number;
  /** Detail level: 1 normal, 0.5 for the small pieces (fingers). */
  lod?: number;
}

function rotate(v: V3, rot: V3 | undefined): V3 {
  if (!rot) return v;
  let [x, y, z] = v;
  // Rz(roll), then Rx(pitch), then Ry(yaw).
  if (rot[2]) { const c = Math.cos(rot[2]), s = Math.sin(rot[2]); [x, y] = [x * c - y * s, x * s + y * c]; }
  if (rot[1]) { const c = Math.cos(rot[1]), s = Math.sin(rot[1]); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (rot[0]) { const c = Math.cos(rot[0]), s = Math.sin(rot[0]); [x, z] = [x * c + z * s, -x * s + z * c]; }
  return [x, y, z];
}

/** Grid coordinates along one axis of a rounded box: a few rows in each rounded edge (they carry its highlight), the
 * flat middle as many as its length (or its bend) needs. */
function axisPts(h: number, r: number, flatStep: number, edgeN: number): number[] {
  const f = Math.max(0, h - r);
  const pts: number[] = [];
  for (let k = edgeN; k >= 1; k--) pts.push(-(f + r * Math.sin((k / edgeN) * Math.PI / 2)));
  const n = f < 1e-6 ? 0 : Math.max(1, Math.ceil((2 * f) / flatStep));
  if (n === 0) pts.push(0);
  else for (let k = 0; k <= n; k++) pts.push(-f + (2 * f * k) / n);
  for (let k = 1; k <= edgeN; k++) pts.push(f + r * Math.sin((k / edgeN) * Math.PI / 2));
  return pts;
}

function addBox(m: Build, b: Box, seed: number): void {
  const [hx, hy, hz] = b.half;
  const r = Math.min(b.r, hx, hy, hz);
  const lod = b.lod ?? 1;
  const edgeN = lod < 1 ? 2 : r > 0.025 ? 6 : 3;
  const step = lod < 1 ? 0.03 : b.round || b.tube ? 0.008 : 0.016;
  const bendStep = b.wrap ? Math.min(step, b.wrap * 0.16) : step;
  const ax = [axisPts(hx, r, bendStep, edgeN), axisPts(hy, r, step, edgeN), axisPts(hz, r, step, edgeN)];
  const inner: V3 = [hx - r, hy - r, hz - r];
  const deform = (p: V3): V3 => {
    let [x, y, z] = p;
    if (b.round) {
      // Square → disc in x–y.
      const u = x / hx, v = y / hy;
      x = hx * u * Math.sqrt(Math.max(0, 1 - (v * v) / 2));
      y = hy * v * Math.sqrt(Math.max(0, 1 - (u * u) / 2));
    }
    if (b.tube) {
      // Square → ellipse in x–z (the ends stay flat with their small rounding, hidden where pieces overlap).
      const u = x / hx, w = z / hz;
      x = hx * u * Math.sqrt(Math.max(0, 1 - (w * w) / 2));
      z = hz * w * Math.sqrt(Math.max(0, 1 - (u * u) / 2));
    }
    const t = (y + hy) / (2 * hy);
    if (b.tx) x *= b.tx[0] + (b.tx[1] - b.tx[0]) * t;
    if (b.tz) z *= b.tz[0] + (b.tz[1] - b.tz[0]) * t;
    if (b.bulge) { const k = 1 + b.bulge * Math.sin(Math.PI * Math.max(0, Math.min(1, t))); x *= k; z *= k; }
    if (b.sh) { x += b.sh[0] * y; z += b.sh[1] * y; }
    if (b.wrap) { const R = b.wrap + z, th = x / b.wrap; x = R * Math.sin(th); z = R * Math.cos(th) - b.wrap; }
    const q = rotate([x, y, z], b.rot);
    return [q[0] + b.at[0], q[1] + b.at[1], q[2] + b.at[2]];
  };
  for (let k = 0; k < 3; k++) for (const sgn of [-1, 1]) {
    const i = (k + 1) % 3, j = (k + 2) % 3;
    const ui = ax[i], vj = ax[j];
    const base = m.pos.length / 4;
    for (let vv = 0; vv < vj.length; vv++) for (let uu = 0; uu < ui.length; uu++) {
      const p: V3 = [0, 0, 0];
      p[k] = sgn * b.half[k]; p[i] = ui[uu]; p[j] = vj[vv];
      // Exact rounded box: the point on the core box, pushed out by r along the way to the face point.
      const c: V3 = [Math.max(-inner[0], Math.min(inner[0], p[0])), Math.max(-inner[1], Math.min(inner[1], p[1])), Math.max(-inner[2], Math.min(inner[2], p[2]))];
      let n: V3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      const nl = Math.hypot(n[0], n[1], n[2]);
      if (nl < 1e-9) { n = [0, 0, 0]; n[k] = sgn; } else n = [n[0] / nl, n[1] / nl, n[2] / nl];
      const s: V3 = [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r];
      // The normal through the deformation, from two tangents (exact, so neighbouring faces meet without a seam).
      const t1 = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      const t2 = cross(n, t1);
      const e = 1e-4;
      const P0 = deform(s);
      const P1 = deform([s[0] + t1[0] * e, s[1] + t1[1] * e, s[2] + t1[2] * e]);
      const P2 = deform([s[0] + t2[0] * e, s[1] + t2[1] * e, s[2] + t2[2] * e]);
      const Pn = deform([s[0] + n[0] * e, s[1] + n[1] * e, s[2] + n[2] * e]);
      let nn = norm(cross(sub(P1, P0), sub(P2, P0)));
      if (dot(nn, sub(Pn, P0)) < 0) nn = [-nn[0], -nn[1], -nn[2]];
      if (!Number.isFinite(nn[0])) nn = [0, 1, 0];
      m.pos.push(P0[0], P0[1], P0[2], b.a);
      m.nrm.push(nn[0], nn[1], nn[2]);
      m.info.push(b.bone, b.mat, b.part, b.ao ?? 1);
      m.tex.push(s[0], s[1], s[2]);
      m.half.push(hx, hy, hz, seed);
    }
    const W = ui.length;
    for (let vv = 0; vv < vj.length - 1; vv++) for (let uu = 0; uu < W - 1; uu++) {
      const a0 = base + vv * W + uu, a1 = a0 + 1, a2 = a0 + W, a3 = a2 + 1;
      m.idx.push(a0, a2, a1, a1, a2, a3);
    }
  }
}

/** The suited figure in one of the two helmets (bone frame: x outward (left on the torso), y along the bone, z front; m). */
function buildMesh(skin: Skin): Build {
  const m: Build = { pos: [], nrm: [], info: [], tex: [], half: [], idx: [] };
  let seed = 0;
  const box = (bone: number, mat: number, part: number, a: number, at: V3, half: V3, r: number, o: Partial<Box> = {}): void => {
    addBox(m, { bone, mat, part, a, at, half, r, ...o }, (seed++ * 0.618) % 1);
  };
  const { chrome: C, metal: M, visor: V, cloth: W, shirt: SH, silk: SK, leather: L, lacquer: K } = MAT;
  const PI = Math.PI, H = PI / 2;

  // ── Pelvis (y up): the trousers' seat, the jacket's hem hanging over the hips.
  box(B.pelvis, W, P.thigh, 0, [0, -0.035, 0], [0.13, 0.085, 0.1], 0.04, { tube: true, tx: [0.9, 1], ao: 0.9 });
  box(B.pelvis, W, P.hem, 0, [0, 0.03, 0.002], [0.152, 0.075, 0.108], 0.02, { tube: true, tx: [1.03, 0.94], tz: [1.03, 0.93] });
  for (const sd of [-1, 1]) box(B.pelvis, W, P.lapel, 0, [sd * 0.088, 0.03, 0.098], [0.036, 0.013, 0.004], 0.003, { rot: [sd * 0.62, 0, 0], wrap: 0.12 });
  // ── Abdomen: the jacket's waist, two buttons.
  box(B.abdomen, W, P.jacket, 0.5, [0, 0, 0], [0.148, 0.14, 0.104], 0.02, { tube: true, tx: [1, 1.02] });
  for (const a of [0.42, 0.78]) box(B.abdomen, M, P.button, a, [0, 0, 0.087], [0.007, 0.007, 0.003], 0.003, { round: true });
  // ── Chest: the jacket narrowing to the waist, shoulder pads, the shirt in the V, lapels, the tie and its knot.
  box(B.chest, W, P.chest, 0.42, [0, 0, -0.002], [0.188, 0.125, 0.11], 0.024, { tube: true, tx: [0.77, 1], tz: [0.93, 1] });
  // The shoulders: a yoke rounding off over the top, sloping down from the collar.
  box(B.chest, W, P.chest, 0.86, [0, 0, -0.004], [0.19, 0.06, 0.106], 0.055, { tube: true, tx: [1, 0.72], tz: [1, 0.8] });
  box(B.chest, W, P.collar, 1.02, [0, 0, -0.006], [0.07, 0.024, 0.07], 0.022, { tube: true, tx: [1.1, 0.9], tz: [1.1, 0.9] });
  box(B.chest, SH, P.shirt, 0.66, [0, 0, 0.1], [0.056, 0.074, 0.012], 0.008, { tx: [0.12, 1], wrap: 0.12 });
  for (const sd of [-1, 1]) box(B.chest, W, P.lapel, 0.64, [sd * 0.044, 0, 0.11], [0.021, 0.084, 0.005], 0.004, { rot: [0, 0, -sd * 0.33], tx: [0.55, 1.35], wrap: 0.14 });
  box(B.chest, W, P.lapel, 0.62, [0.092, 0, 0.1], [0.026, 0.005, 0.003], 0.002, { rot: [0.5, 0, 0.06], wrap: 0.13 });
  box(B.chest, SK, P.tie, 0.6, [0, 0, 0.114], [0.012, 0.066, 0.0035], 0.003, { tx: [1.5, 0.7] });
  box(B.chest, SK, P.tie, 0.94, [0, 0, 0.108], [0.012, 0.012, 0.008], 0.006, { tx: [0.8, 1.1] });
  // ── Neck: black under the helmet, the shirt collar round it, its points in front.
  box(B.neck, W, P.neck, 0.5, [0, 0, 0], [0.045, 0.062, 0.048], 0.012, { tube: true, ao: 0.8 });
  box(B.neck, W, P.collar, 0.12, [0, 0, -0.004], [0.06, 0.024, 0.062], 0.02, { tube: true, tx: [1.05, 0.9], tz: [1.05, 0.9] });
  box(B.neck, SH, P.collar, 0.34, [0, 0, 0.003], [0.049, 0.018, 0.052], 0.015);
  for (const sd of [-1, 1]) box(B.neck, SH, P.collar, 0.22, [sd * 0.02, 0, 0.05], [0.015, 0.022, 0.004], 0.003, { rot: [0, 0, sd * 0.55] });

  // ── The helmet.
  if (skin === 'visor') {
    // A round dome; a dark visor band across the eyes under a brow; a face plate with a slit below it; ear discs.
    box(B.head, C, P.helmet, 0.48, [0, 0, -0.014], [0.088, 0.106, 0.104], 0.085, { tz: [0.95, 1] });
    box(B.head, V, P.visor, 0.45, [0, 0, 0.062], [0.091, 0.026, 0.03], 0.016, { wrap: 0.07 });
    box(B.head, C, P.helmet, 0.59, [0, 0, 0.066], [0.095, 0.008, 0.033], 0.007, { wrap: 0.072 });
    box(B.head, C, P.face, 0.20, [0, 0, 0.058], [0.07, 0.043, 0.034], 0.028, { wrap: 0.062, tx: [0.72, 1] });
    for (const sd of [-1, 1]) {
      box(B.head, C, P.pod, 0.43, [sd * 0.092, 0, -0.008], [0.03, 0.03, 0.012], 0.012, { rot: [sd * H, 0, 0], round: true });
      box(B.head, M, P.pod, 0.43, [sd * 0.103, 0, -0.008], [0.018, 0.018, 0.006], 0.006, { rot: [sd * H, 0, 0], round: true });
    }
  } else {
    // A glossy black shell; one dark visor over the whole face in a metal frame (sides and chin); rounded side pods.
    box(B.head, K, P.helmet, 0.48, [0, 0, -0.012], [0.09, 0.112, 0.104], 0.09, { tz: [0.94, 1], tx: [0.92, 1] });
    for (const sd of [-1, 1]) {
      box(B.head, C, P.face, 0.43, [sd * 0.074, -0.004, 0.05], [0.009, 0.058, 0.006], 0.004, { rot: [sd * 0.92, 0, 0], tx: [0.9, 1] });
      box(B.head, C, P.pod, 0.43, [sd * 0.088, 0, -0.012], [0.03, 0.042, 0.012], 0.012, { rot: [sd * H, 0, 0], round: true });
      box(B.head, C, P.pod, 0.43, [sd * 0.098, 0, -0.012], [0.02, 0.03, 0.006], 0.006, { rot: [sd * H, 0, 0], round: true });
    }
    box(B.head, C, P.face, 0.06, [0, 0, 0.05], [0.066, 0.011, 0.012], 0.008, { wrap: 0.06 });
  }

  for (const sd of [0, 1]) {
    const ua = B.uarm + sd, fa = B.farm + sd, ha = B.hand + sd, th = B.thigh + sd, sn = B.shin + sd, ft = B.foot + sd;
    // ── Sleeves (the jacket), the shirt cuff at the wrist.
    box(ua, W, P.sleeve, 0.52, [0, 0, 0], [0.05, 0.16, 0.05], 0.03, { tube: true, tx: [1.06, 0.86], tz: [1.06, 0.86] });
    box(ua, W, P.sleeve, 0.0, [0, 0, 0], [0.056, 0.05, 0.056], 0.05, { tube: true });
    box(fa, W, P.sleeve, 0.44, [0, 0, 0], [0.044, 0.12, 0.044], 0.024, { tube: true, tx: [1, 0.88], tz: [1, 0.88] });
    box(fa, SH, P.shirt, 1, [0, -0.004, 0], [0.036, 0.013, 0.035], 0.012);
    box(fa, C, P.button, 1, [0.036, -0.004, 0.0], [0.006, 0.006, 0.003], 0.003, { rot: [H, 0, 0], round: true });
    // ── Robot gloves: a cuff, a palm, layered back plates, knuckles, four fingers of three segments curling toward the
    // palm, a thumb.
    box(ha, C, P.glove, 0, [0, 0.008, 0], [0.032, 0.014, 0.036], 0.012);
    box(ha, C, P.glove, 0, [0, 0.046, 0], [0.016, 0.04, 0.036], 0.011);
    box(ha, C, P.glove, 0, [0.017, 0.036, 0], [0.032, 0.024, 0.007], 0.005, { rot: [H, 0, 0] });
    box(ha, C, P.glove, 0, [0.016, 0.066, 0], [0.03, 0.014, 0.006], 0.004, { rot: [H, 0, 0] });
    box(ha, M, P.glove, 0, [0.011, 0.085, 0], [0.007, 0.007, 0.037], 0.005);
    const curl = [0.28, 0.5, 0.42];
    for (let f = 0; f < 4; f++) {
      const z = -0.027 + f * 0.018, k = f === 3 ? 0.82 : f === 0 ? 0.92 : 1;
      let px = 0, py = 0.09, phi = 0;
      [0.026, 0.02, 0.016].forEach((L0, s) => {
        const Ls = L0 * k;
        phi += curl[s];
        const dx = -Math.sin(phi), dy = Math.cos(phi);
        box(ha, C, P.finger, 0, [px + dx * Ls / 2, py + dy * Ls / 2, z], [0.0082, Ls / 2 + 0.0015, 0.0076], 0.005, { rot: [0, 0, phi], lod: 0.5 });
        px += dx * Ls; py += dy * Ls;
      });
    }
    {
      let p: V3 = [-0.006, 0.02, 0.038];
      for (const [Ls, extra] of [[0.028, 0], [0.022, 0.35]]) {
        const rot: V3 = [0, 0.75, 0.35 + extra];
        const d = rotate([0, 1, 0], rot);
        box(ha, C, P.finger, 0, [p[0] + d[0] * Ls / 2, p[1] + d[1] * Ls / 2, p[2] + d[2] * Ls / 2], [0.009, Ls / 2 + 0.0015, 0.0084], 0.0055, { rot, lod: 0.5 });
        p = [p[0] + d[0] * Ls, p[1] + d[1] * Ls, p[2] + d[2] * Ls];
      }
    }
    // ── Trousers: tapering to the knee, a straight leg with a slight break over the shoe.
    box(th, W, P.thigh, 0.52, [0, 0, 0], [0.082, 0.225, 0.08], 0.03, { tube: true, tx: [1.04, 0.76], tz: [1.04, 0.76], ao: 0.95 });
    box(sn, W, P.shin, 0.49, [0, 0, 0], [0.062, 0.22, 0.062], 0.024, { tube: true, tx: [0.98, 1.0], tz: [0.98, 1.04] });
    // ── Shoes (y along the foot, z up): a polished upper narrowing to the toe, a sole, a heel.
    box(ft, L, P.shoe, 0.46, [0, 0, -0.012], [0.042, 0.112, 0.034], 0.028, { tz: [1, 0.62], tx: [1, 0.86] });
    box(ft, M, P.shoe, 0.47, [0, 0, -0.045], [0.045, 0.126, 0.007], 0.005, { tx: [1, 0.88] });
    box(ft, M, P.shoe, 0.04, [0, -0.006, -0.04], [0.04, 0.03, 0.014], 0.006);
  }
  return m;
}

/** A dancer's body, ready to draw: its bone frames and its occluders (capsules round the torso, head and limbs). */
export interface Body { bones: Float32Array; caps: Float32Array; centre: V3 }

export interface DrawOpts {
  viewProj: Float32Array;
  view: Float32Array;
  eye: V3;
  skin: Skin;
  /** Reflection in the floor (drawn faint, fading with depth). */
  mirror: boolean;
  /** Overall strength (in-sync dancers easing in). */
  alpha: number;
  /** Emissive strength (the visor's LEDs; kicks flare them); the glow option scales it. */
  emit: number;
  pal: { primary: readonly number[]; secondary: readonly number[]; accent: readonly number[]; highlight: readonly number[]; bg: readonly number[] };
  time: number;
  kick: number;
  /** > 0: an echo, drawn as light only (a rim) at this strength in `ghostCol`, behind the solid bodies. */
  ghost: number;
  ghostCol: readonly number[];
}

export interface Android {
  /** A dancer's frames from its world joint positions (27 × xyz). */
  pose(joints: Float32Array): Body;
  /** Start a frame: clear the buffer at this size, and render the key light's shadow map of these bodies. */
  /** `supersample`: render above the screen's resolution (High quality), up to SUPER per axis and SUPER_PIXELS. */
  begin(w: number, h: number, view: Float32Array, bodies: Body[], skin: Skin, supersample?: boolean): void;
  /** The bodies' shadows on the floor (after the reflections, before the bodies). */
  floor(viewProj: Float32Array, strength: number): void;
  draw(body: Body, o: DrawOpts): void;
  /** Resolve; the texture holds premultiplied colour and coverage. */
  end(): WebGLTexture;
  dispose(): void;
}

interface Mesh { vao: WebGLVertexArrayObject; bufs: WebGLBuffer[]; count: number }

export function createAndroid(gl: WebGL2RenderingContext): Android {
  const prog: Program = makeProgram(gl, androidVert, androidFrag, `#define BONES ${BONES}`);
  const depthProg: Program = makeProgram(gl, androidVert, `#version 300 es
precision highp float; out vec4 frag; void main() { frag = vec4(1.0); }`, `#define BONES ${BONES}`);
  const floorProg: Program = makeProgram(gl, `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_corner;
uniform mat4 u_vp; uniform vec3 u_centre; uniform float u_r;
out vec3 v_p;
void main() { v_p = vec3(u_centre.x + a_corner.x * u_r, 0.0, u_centre.z + a_corner.y * u_r); gl_Position = u_vp * vec4(v_p, 1.0); }`, `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 v_p;
uniform sampler2DShadow u_shadow; uniform mat4 u_light_vp; uniform vec3 u_centre; uniform float u_r; uniform float u_k;
out vec4 frag;
void main() {
  vec4 lp = u_light_vp * vec4(v_p, 1.0);
  vec3 s = lp.xyz / lp.w * 0.5 + 0.5;
  vec2 tx = 1.0 / vec2(textureSize(u_shadow, 0));
  float lit = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) lit += texture(u_shadow, vec3(s.xy + vec2(x, y) * tx * 2.5, s.z - 0.002));
  lit /= 25.0;
  float fade = 1.0 - smoothstep(u_r * 0.6, u_r, length(v_p.xz - u_centre.xz));
  frag = vec4(0.0, 0.0, 0.0, (1.0 - lit) * u_k * fade);
}`);
  // One mesh per helmet, built on first use.
  const meshes: Partial<Record<Skin, Mesh>> = {};
  const meshOf = (skin: Skin): Mesh => {
    const have = meshes[skin];
    if (have) return have;
    const mb = buildMesh(skin);
    const vao = gl.createVertexArray()!;
    const bufs = [gl.createBuffer()!, gl.createBuffer()!, gl.createBuffer()!, gl.createBuffer()!, gl.createBuffer()!, gl.createBuffer()!];
    gl.bindVertexArray(vao);
    const attr = (loc: number, b: WebGLBuffer, data: number[], size: number): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attr(0, bufs[0], mb.pos, 4);
    attr(1, bufs[1], mb.nrm, 3);
    attr(2, bufs[2], mb.info, 4);
    attr(3, bufs[3], mb.tex, 3);
    attr(4, bufs[4], mb.half, 4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs[5]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mb.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return (meshes[skin] = { vao, bufs, count: mb.idx.length });
  };
  const quadVao = gl.createVertexArray()!;
  const quadBuf = gl.createBuffer()!;
  gl.bindVertexArray(quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // 4× multisampled colour + depth, resolved into a texture, a little above the screen's resolution where that's
  // affordable (up to SUPER × the pixels, never past SUPER_PIXELS): crisper highlights on the fine edges.
  let W = 0, H = 0;
  const msFb = gl.createFramebuffer()!, rsFb = gl.createFramebuffer()!;
  let msColor: WebGLRenderbuffer | null = null, msDepth: WebGLRenderbuffer | null = null, tex: WebGLTexture | null = null;
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  function resize(w: number, h: number): void {
    if (w === W && h === H) return;
    W = w; H = h;
    if (msColor) gl.deleteRenderbuffer(msColor);
    if (msDepth) gl.deleteRenderbuffer(msDepth);
    if (tex) gl.deleteTexture(tex);
    msColor = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, msColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    msDepth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, msDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msFb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msDepth);
    tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, rsFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // The key light's shadow map (depth, compared in the shader with a soft filter).
  const shadowTex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowFb = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const lightVp = mat4(), lightView = mat4(), lightProj = mat4();
  let keyDir: V3 = [0, 1, 0];
  let shadowCentre: V3 = [0, 0, 0], shadowR = 2;

  /** A bone frame: origin o, along y (length L), front from `front` made square to it; x = y × z. */
  function frame(bones: Float32Array, b: number, o: V3, y: V3, L: number, front: V3, fallback: V3): void {
    let z = sub(front, mul(y, dot(front, y)));
    if (len(z) < 0.2) { const f2 = sub(fallback, mul(y, dot(fallback, y))); z = len(f2) > 1e-4 ? f2 : z; }
    z = norm(z);
    const x = cross(y, z);
    bones.set([o[0], o[1], o[2], L, x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0], b * 16);
  }

  function pose(Pj: Float32Array): Body {
    const bones = new Float32Array(BONES * 16);
    const Jt = (j: number): V3 => [Pj[j * 3], Pj[j * 3 + 1], Pj[j * 3 + 2]];
    const seg = (a: number, b: number): { o: V3; y: V3; L: number } => { const d = sub(Jt(b), Jt(a)); const L = Math.max(1e-3, len(d)); return { o: Jt(a), y: mul(d, 1 / L), L }; };
    const right = norm(sub(Jt(RHIP), Jt(LHIP)));
    const up = norm(sub(Jt(THORAX), Jt(ROOT)));
    const fwdP = norm(cross(up, right));
    const shoulders = norm(sub(Jt(RCLAV), Jt(LCLAV)));
    const ch = seg(UPPERBACK, LOWERNECK);
    const fwdC = norm(cross(ch.y, shoulders));
    frame(bones, B.pelvis, Jt(ROOT), up, PELVIS_LEN, fwdP, [0, 0, -1]);
    const ab = seg(ROOT, UPPERBACK);
    frame(bones, B.abdomen, ab.o, ab.y, ab.L, norm(add(fwdP, fwdC)), fwdP);
    frame(bones, B.chest, ch.o, ch.y, ch.L, fwdC, fwdP);
    const nk = seg(LOWERNECK, UPPERNECK);
    frame(bones, B.neck, nk.o, nk.y, nk.L, fwdC, up);
    const hd = seg(UPPERNECK, HEAD);
    frame(bones, B.head, hd.o, hd.y, Math.max(0.16, hd.L), fwdC, up);
    // Limbs: the hinge (elbow, knee) sets the front, blended to the torso's front while the limb is straight.
    const limb = (b: number, s: number, j0: number, j1: number, j2: number, j3: number, torsoFwd: V3, knee: boolean): void => {
      const A = seg(j0, j1), F = seg(j1, j2), Hd = seg(j2, j3);
      const hr = knee ? cross(F.y, A.y) : cross(A.y, F.y);
      const bend = len(hr);
      const frontHinge = bend > 1e-4 ? norm(cross(mul(hr, 1 / bend), A.y)) : torsoFwd;
      const w = smooth(0.12, 0.45, bend);
      const tf = sub(torsoFwd, mul(A.y, dot(torsoFwd, A.y)));
      const frontA = len(tf) > 1e-3 ? norm(add(mul(norm(tf), 1 - w), mul(frontHinge, w))) : frontHinge;
      frame(bones, b + s, A.o, A.y, A.L, frontA, knee ? up : torsoFwd);
      const k0 = (b + s) * 16;
      const hx: V3 = [bones[k0 + 4], bones[k0 + 5], bones[k0 + 6]];
      const nb = knee ? B.shin : B.farm;
      const frontF = cross(hx, F.y);
      frame(bones, nb + s, F.o, F.y, F.L, frontF, frontA);
      const k1 = (nb + s) * 16;
      const hx2: V3 = [bones[k1 + 4], bones[k1 + 5], bones[k1 + 6]];
      if (knee) frame(bones, B.foot + s, Hd.o, Hd.y, Hd.L, mul(F.y, -1), up);
      else frame(bones, B.hand + s, Hd.o, Hd.y, Hd.L, cross(hx2, Hd.y), frontF);
    };
    limb(B.uarm, 0, LCLAV, LHUM, LRAD, LHAND, fwdC, false);
    limb(B.uarm, 1, RCLAV, RHUM, RRAD, RHAND, fwdC, false);
    limb(B.thigh, 0, LHIP, LFEM, LTIB, LTOE, fwdP, true);
    limb(B.thigh, 1, RHIP, RFEM, RTIB, RTOE, fwdP, true);
    // The left side mirrored, so x is outward on both.
    for (const b of [B.uarm, B.farm, B.hand, B.thigh, B.shin, B.foot]) for (let k = 4; k < 7; k++) bones[b * 16 + k] = -bones[b * 16 + k];
    // How far each joint is bent (0 straight … 1 fully), for the cloth's folds: in each bone's spare slots, at its start
    // joint (slot 7) and its end joint (slot 11).
    const yOf = (b: number): V3 => [bones[b * 16 + 8], bones[b * 16 + 9], bones[b * 16 + 10]];
    const ang = (a: V3, b: V3): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
    const down: V3 = mul(up, -1);
    for (const sd of [0, 1]) {
      const elbow = Math.min(1, ang(yOf(B.uarm + sd), yOf(B.farm + sd)) / 2.0);
      const knee = Math.min(1, ang(yOf(B.thigh + sd), yOf(B.shin + sd)) / 1.9);
      const shoulder = Math.min(1, Math.max(0, ang(yOf(B.uarm + sd), down) - 0.35) / 1.8);
      const hip = Math.min(1, Math.max(0, ang(yOf(B.thigh + sd), down) - 0.25) / 1.4);
      bones[(B.uarm + sd) * 16 + 7] = shoulder; bones[(B.uarm + sd) * 16 + 11] = elbow;
      bones[(B.farm + sd) * 16 + 7] = elbow;
      bones[(B.thigh + sd) * 16 + 7] = hip; bones[(B.thigh + sd) * 16 + 11] = knee;
      bones[(B.shin + sd) * 16 + 7] = knee;
    }
    const waist = Math.min(1, ang(yOf(B.abdomen), yOf(B.chest)) / 0.7);
    bones[B.abdomen * 16 + 11] = waist; bones[B.chest * 16 + 7] = waist;
    // Occluders: capsules (a, radius; b) round the torso, head, upper arms, forearms, thighs and shins.
    const caps = new Float32Array(11 * 8);
    const cap = (i: number, a: V3, b: V3, r: number): void => { caps.set([a[0], a[1], a[2], r, b[0], b[1], b[2], 0], i * 8); };
    cap(0, Jt(ROOT), Jt(LOWERNECK), 0.14); cap(1, Jt(UPPERNECK), Jt(HEAD), 0.095);
    cap(2, Jt(LCLAV), Jt(LHUM), 0.05); cap(3, Jt(RCLAV), Jt(RHUM), 0.05);
    cap(4, Jt(LHUM), Jt(LRAD), 0.045); cap(5, Jt(RHUM), Jt(RRAD), 0.045);
    cap(6, Jt(LHIP), Jt(LFEM), 0.075); cap(7, Jt(RHIP), Jt(RFEM), 0.075);
    cap(8, Jt(LFEM), Jt(LTIB), 0.056); cap(9, Jt(RFEM), Jt(RTIB), 0.056);
    cap(10, Jt(LRAD), Jt(LHAND), 0.035);
    return { bones, caps, centre: [Pj[0], Pj[1], Pj[2]] };
  }

  return {
    pose,

    begin(w0: number, h0: number, view: Float32Array, bodies: Body[], skin: Skin, supersample = true): void {
      const ss = supersample ? Math.max(1, Math.min(SUPER, Math.sqrt(SUPER_PIXELS / Math.max(1, w0 * h0)))) : 1;
      const w = Math.round(w0 * ss), h = Math.round(h0 * ss);
      resize(w, h);
      const mesh = meshOf(skin);
      // Key light: camera-relative (upper left, in front), as the shader's.
      const camR: V3 = [view[0], view[4], view[8]], camB: V3 = [view[2], view[6], view[10]];
      keyDir = norm(add(add(mul(camR, -0.55), [0, 0.8, 0]), mul(camB, 0.6)));
      // Fit the shadow map round every body.
      let cx = 0, cz = 0;
      for (const b of bodies) { cx += b.centre[0]; cz += b.centre[2]; }
      cx /= Math.max(1, bodies.length); cz /= Math.max(1, bodies.length);
      let rr = 0;
      for (const b of bodies) rr = Math.max(rr, Math.hypot(b.centre[0] - cx, b.centre[2] - cz));
      shadowCentre = [cx, 0.9, cz];
      shadowR = rr + SHADOW_MARGIN;
      const eyeL: V3 = add(shadowCentre, mul(keyDir, 6));
      lookAt(lightView, eyeL, shadowCentre, Math.abs(keyDir[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
      ortho(lightProj, -shadowR, shadowR, -shadowR, shadowR, 0.5, 12);
      multiply(lightVp, lightProj, lightView);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFb);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clearDepth(1);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      gl.useProgram(depthProg.prog);
      gl.bindVertexArray(mesh.vao);
      for (const b of bodies) {
        setUniforms(gl, depthProg, { u_vp: lightVp, u_bones: b.bones, u_mirror: 0 });
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, msFb);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
    },

    floor(viewProj: Float32Array, strength: number): void {
      gl.bindFramebuffer(gl.FRAMEBUFFER, msFb);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(floorProg.prog);
      setUniforms(gl, floorProg, { u_vp: viewProj, u_centre: [shadowCentre[0], 0, shadowCentre[2]], u_r: shadowR, u_shadow: shadowTex, u_light_vp: lightVp, u_k: strength });
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    },

    draw(body: Body, o: DrawOpts): void {
      const mesh = meshOf(o.skin);
      gl.bindFramebuffer(gl.FRAMEBUFFER, msFb);
      gl.viewport(0, 0, W, H);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(prog.prog);
      const pal = o.pal;
      setUniforms(gl, prog, {
        u_vp: o.viewProj, u_view: o.view, u_bones: body.bones, u_mirror: o.mirror ? 1 : 0, u_eye: o.eye,
        u_alpha: o.alpha, u_emit: o.emit, u_time: o.time, u_kick: o.kick, u_caps: body.caps,
        u_c_primary: pal.primary as number[], u_c_secondary: pal.secondary as number[], u_c_accent: pal.accent as number[], u_c_highlight: pal.highlight as number[], u_c_bg: pal.bg as number[],
        u_ghost: o.ghost, u_ghost_col: o.ghostCol as number[],
        u_shadow: shadowTex, u_light_vp: lightVp, u_key_dir: keyDir, u_shadow_on: o.ghost > 0 ? 0 : 1,
      });
      gl.bindVertexArray(mesh.vao);
      gl.depthMask(o.ghost <= 0);
      if (o.mirror || o.alpha < 0.999 || o.ghost > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    },

    end(): WebGLTexture {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rsFb);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      return tex!;
    },

    dispose(): void {
      gl.deleteProgram(prog.prog); gl.deleteProgram(depthProg.prog); gl.deleteProgram(floorProg.prog);
      for (const ms of Object.values(meshes)) if (ms) { for (const b of ms.bufs) gl.deleteBuffer(b); gl.deleteVertexArray(ms.vao); }
      gl.deleteBuffer(quadBuf);
      gl.deleteVertexArray(quadVao);
      if (msColor) gl.deleteRenderbuffer(msColor);
      if (msDepth) gl.deleteRenderbuffer(msDepth);
      if (tex) gl.deleteTexture(tex);
      gl.deleteTexture(shadowTex);
      gl.deleteFramebuffer(msFb); gl.deleteFramebuffer(rsFb); gl.deleteFramebuffer(shadowFb);
    },
  };
}

function ortho(out: Float32Array, l: number, r: number, b: number, t: number, n: number, f: number): void {
  out.fill(0);
  out[0] = 2 / (r - l); out[5] = 2 / (t - b); out[10] = -2 / (f - n);
  out[12] = -(r + l) / (r - l); out[13] = -(t + b) / (t - b); out[14] = -(f + n) / (f - n); out[15] = 1;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const smooth = (e0: number, e1: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
