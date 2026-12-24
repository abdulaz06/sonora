/** Oculus (1.3): fixed cameras for pictures (a room's own flight is in oculus-flight.ts). Apart from the style so scripts/oculus/clear.mjs can check them. */
import type { Cam } from '../shared/director';
import type { ShotDef, V3 } from './oculus-rooms';

/** The camera looks at a point this far ahead. */
const LOOK = 12;
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A shot's camera: there and back, level, the frame shifted up instead of the camera tilted. */
export function shotCam(s: ShotDef, tall: boolean, t: number): Cam {
  const d = tall ? { ...s, ...s.tall } : s, k = 0.5 - 0.5 * Math.cos((t / d.period) * Math.PI * 2), eye = mixV(d.a, d.b, k), la = mixV(d.la, d.lb, k);
  const x = la[0] - eye[0], z = la[2] - eye[2], l = Math.hypot(x, z) || 1;
  return { eye, target: [eye[0] + (x / l) * LOOK, eye[1], eye[2] + (z / l) * LOOK], roll: 0, fov: (d.fov * Math.PI) / 180, fx: d.shift };
}
