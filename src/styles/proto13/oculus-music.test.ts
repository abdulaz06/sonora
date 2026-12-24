import { describe, expect, it } from 'vitest';
import { Melody } from './oculus-music';
import { castRay, ROOM_IDS, ROOMS, triangles, type V3 } from './oculus-rooms';
import { shotCam } from './oculus-shots';

/** Bars of a held note (a peak and its octave) over a bed; `loud` scales all of it. */
const bars = (at: number | null, loud = 1, bed = 0.2): Float32Array => {
  const b = new Float32Array(128).fill(bed * loud);
  if (at !== null) for (const [i, k] of [[at, 0.6], [at + 12, 0.35]] as const) { b[i] += k * loud; b[i - 1] += k * 0.4 * loud; b[i + 1] += k * 0.4 * loud; }
  return b;
};
const play = (m: Melody, secs: number, f: (t: number) => Float32Array, each?: () => void): number => { let n = 0; for (let i = 0; i < secs * 60; i++) { m.update(f(i / 60), 1); n += m.notes; each?.(); } return n; };

describe('Oculus hears', () => {
  it('a tune going up and down', () => {
    const m = new Melody(); play(m, 6, (t) => bars(t % 2 < 1 ? 55 : 75));
    play(m, 1.5, () => bars(75)); const up = m.high; play(m, 1.5, () => bars(55));
    expect(up).toBeGreaterThan(0.75); expect(m.high).toBeLessThan(0.25);
  });
  it('single notes, once each, and nothing in a steady sound', () => {
    const m = new Melody(); play(m, 3, () => bars(null));
    expect(play(m, 8, (t) => bars(t % 1 < 0.5 ? 60 + 3 * (Math.floor(t) % 4) : null))).toBeGreaterThanOrEqual(7);
    const s = new Melody(); play(s, 3, () => bars(60)); expect(play(s, 5, () => bars(60))).toBe(0);
  });
  it('the voices of a quiet part soon after a loud one', () => {
    const m = new Melody(); play(m, 10, (t) => bars(60, 1 + 0.2 * Math.sin(t * 3)));
    play(m, 4, (t) => bars(60, 0.4 + 0.06 * Math.sin(t * 3)));
    let lo = 1, hi = -1; play(m, 5, (t) => bars(60, 0.4 + 0.06 * Math.sin(t * 3)), () => { lo = Math.min(lo, m.voices[2]); hi = Math.max(hi, m.voices[2]); });
    expect(hi - lo).toBeGreaterThan(0.8);
  });
  it('the same at any refresh rate (one call for many analysis frames, or one each)', () => {
    const a = new Melody(), b = new Melody(), x = bars(66);
    for (let i = 0; i < 120; i++) a.update(x, 1); for (let i = 0; i < 40; i++) b.update(x, 3);
    expect(b.high).toBeCloseTo(a.high, 6); expect(b.voices[1]).toBeCloseTo(a.voices[1], 6);
  });
  it('silence and short frames without a fuss', () => {
    const m = new Melody(); play(m, 2, () => new Float32Array(128)); m.update(new Float32Array(10), 1);
    for (const v of [m.high, m.strong, m.note, ...m.voices]) expect(Number.isFinite(v)).toBe(true);
  });
});

describe.each(ROOM_IDS)('Oculus: the slabs of %s', (id) => {
  const r = ROOMS[id](), wants = [undefined, ...[-1, 1].flatMap((v) => [[v, v, v, v, v], [v, -v, v, -v, v], [v, v, -v, -v, v]])], opens = [0, 0.03, 0.35, 0.7, 1];
  it('stay finite, and what bounces stays within what was baked', () => {
    for (const o of opens) for (const v of wants) {
      const a = r.at(o, v); expect(a.frac).toBeGreaterThanOrEqual(-1e-6); expect(a.frac).toBeLessThanOrEqual(1.75); expect(a.portals.length).toBe(r.at(1).portals.length);
      for (const p of a.portals) for (const w of [...p.c, ...p.u, ...p.v]) expect(Number.isFinite(w)).toBe(true);
    }
  });
  it('never uncover a gap: from where the cameras stand, the sky is only ever seen through an opening', () => {
    let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // Does a ray pass through this rectangle (a little larger, for its rim)?
    const through = (e: V3, d: V3, p: { c: V3; u: V3; v: V3 }): boolean => {
      const n: V3 = [p.u[1] * p.v[2] - p.u[2] * p.v[1], p.u[2] * p.v[0] - p.u[0] * p.v[2], p.u[0] * p.v[1] - p.u[1] * p.v[0]], dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (Math.abs(dn) < 1e-9) return false;
      const t = ((p.c[0] - e[0]) * n[0] + (p.c[1] - e[1]) * n[1] + (p.c[2] - e[2]) * n[2]) / dn; if (t < 0) return false;
      const q = [0, 1, 2].map((i) => e[i] + d[i] * t - p.c[i]), uu = p.u[0] ** 2 + p.u[1] ** 2 + p.u[2] ** 2, vv = p.v[0] ** 2 + p.v[1] ** 2 + p.v[2] ** 2;
      return Math.abs(q[0] * p.u[0] + q[1] * p.u[1] + q[2] * p.u[2]) < uu + 0.08 * Math.sqrt(uu) && Math.abs(q[0] * p.v[0] + q[1] * p.v[1] + q[2] * p.v[2]) < vv + 0.08 * Math.sqrt(vv);
    };
    const full = r.at(1).portals, eyes = r.shots.map((s) => shotCam(s, false, 0.25 * s.period).eye as V3); let looked = 0, sky = 0; const gaps: string[] = [];
    for (const o of opens) for (const v of wants) {
      const a = r.at(o, v), { tris } = triangles({ ...r, at: () => a });
      for (let k = 0; k < 60; k++) {
        const e = eyes[k % eyes.length], p = full[Math.floor(rnd() * full.length)], x = (rnd() * 2 - 1) * 2.2, y = (rnd() * 2 - 1) * 1.6, d = [0, 1, 2].map((i) => p.c[i] + p.u[i] * x + p.v[i] * y - e[i]) as V3, l = Math.hypot(...d); d.forEach((_, i) => { d[i] /= l; });
        looked++; if (castRay(tris, e, d) < 399) continue;
        sky++; if (![...a.portals, r.cut].some((q) => through(e, d, q))) gaps.push(`open ${o} voices ${v} from ${e.map((w) => w.toFixed(1))} toward ${d.map((w) => w.toFixed(2))}`);
      }
    }
    expect(looked).toBeGreaterThan(1000); expect(gaps.slice(0, 4), `${gaps.length} of ${sky} looks at the sky`).toEqual([]);
  });
});
