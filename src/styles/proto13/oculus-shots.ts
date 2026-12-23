/** Oculus (1.3): the rooms' cameras, as the shared director wants them. Apart from the style so scripts/oculus/clear.mjs can check them. */
import type { Cam } from '../shared/director';
import type { ShotDef, V3 } from './oculus-rooms';

/** The camera looks at a point this far ahead (the director leans it at most a fifth of the way there). */
const LOOK = 12;
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A shot as the director wants it: there and back, level, the frame shifted up instead of the camera tilted. */
export function shotCam(s: ShotDef, tall: boolean, t: number): Cam {
  const d = tall ? { ...s, ...s.tall } : s, k = 0.5 - 0.5 * Math.cos((t / d.period) * Math.PI * 2), eye = mixV(d.a, d.b, k), la = mixV(d.la, d.lb, k);
  const x = la[0] - eye[0], z = la[2] - eye[2], l = Math.hypot(x, z) || 1;
  return { eye, target: [eye[0] + (x / l) * LOOK, eye[1], eye[2] + (z / l) * LOOK], roll: 0, fov: (d.fov * Math.PI) / 180, fx: d.shift };
}

/** From one shot to the next along a straight line, turning on the way. */
export function walk(a: Cam, b: Cam, k: number): Cam {
  const eye = mixV(a.eye, b.eye, k), ya = Math.atan2(a.target[0] - a.eye[0], -(a.target[2] - a.eye[2])), yb = Math.atan2(b.target[0] - b.eye[0], -(b.target[2] - b.eye[2]));
  let d = yb - ya; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; const y = ya + d * k, m = (u: number, v: number): number => u + (v - u) * k;
  return { eye, target: [eye[0] + Math.sin(y) * LOOK, eye[1], eye[2] - Math.cos(y) * LOOK], roll: m(a.roll, b.roll), fov: m(a.fov, b.fov), fx: m(a.fx ?? 0, b.fx ?? 0) };
}
