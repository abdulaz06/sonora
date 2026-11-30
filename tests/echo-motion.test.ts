import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { beatsPerClipBeat, Dance, MOVE_SETS, parseMoves } from '../src/styles/echo/motion';

// Every move must flow into every other move (and into itself at its end) with no jump
// (D101): around each transition, no joint moves or accelerates much faster than either
// move ever does on its own at that tempo.
const buf = readFileSync(new URL('../src/assets/echo/moves.bin', import.meta.url));
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const J = moves.joints, S = J * 3, dt = 1 / 60;
const SPEED_MAX = 1.6, ACCEL_MAX = 3.2;

/** A clip's own peak joint step and acceleration per 1/60 s at this tempo. */
function natural(ci: number, beatSec: number): { v: number; a: number } {
  const c = moves.clips[ci];
  const k = (c.period / (beatSec * beatsPerClipBeat(c.period, beatSec))) * dt * c.fps;
  let v = 0, a = 0;
  for (let f = 1; f < c.frames - 1; f++) for (let j = 0; j < J; j++) {
    let dv = 0, da = 0;
    for (let x = 0; x < 3; x++) {
      const p0 = c.data[(f - 1) * S + j * 3 + x], p1 = c.data[f * S + j * 3 + x], p2 = c.data[(f + 1) * S + j * 3 + x];
      dv += ((p2 - p1) / 1000) ** 2; da += ((p2 - 2 * p1 + p0) / 1000) ** 2;
    }
    v = Math.max(v, Math.sqrt(dv) * k); a = Math.max(a, Math.sqrt(da) * k * k);
  }
  return { v, a };
}

describe('Echo: moves join without a jump', () => {
  it.each([90, 124, 174])('every pair and every loop at %i BPM', (bpm) => {
    const beatSec = 60 / bpm;
    const nat = moves.clips.map((_, i) => natural(i, beatSec));
    let seed = 11;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const bad: string[] = [];
    let count = 0;
    const used = [...new Set(Object.values(MOVE_SETS).flat())].map((n) => moves.clips.findIndex((c) => c.name === n));
    expect(used.every((i) => i >= 0)).toBe(true);
    const N = used.length;
    for (const A of used) for (const B of used) {
      const d = new Dance(moves, rand);
      d.set = [A];
      d.start(A);
      const frames: Float32Array[] = [];
      const tr: { i: number; from: number; to: number }[] = [];
      d.onTransition = (t) => tr.push({ i: frames.length, from: t.from, to: t.to });
      let beats = 0;
      const run = (n: number): void => {
        for (let k = 0; k < n; k++) { beats += dt / beatSec; d.step(dt, { beatSec, beats, confidence: 1 }); frames.push(d.out.slice()); }
      };
      if (A === B) run(1200);   // loops into itself
      else { run(180); d.request([B], beatSec); d.set = [B]; run(200); }
      for (let ti = 0; ti < tr.length; ti++) {
        const t = tr[ti], end = ti + 1 < tr.length ? tr[ti + 1].i : frames.length;
        let mv = 0, ma = 0;
        for (let f = Math.max(2, t.i - 1); f < Math.min(end, t.i + 60); f++) for (let j = 0; j < J; j++) {
          let dv = 0, da = 0;
          for (let x = 0; x < 3; x++) {
            const p0 = frames[f - 2][j * 3 + x], p1 = frames[f - 1][j * 3 + x], p2 = frames[f][j * 3 + x];
            dv += (p2 - p1) ** 2; da += (p2 - 2 * p1 + p0) ** 2;
          }
          mv = Math.max(mv, Math.sqrt(dv)); ma = Math.max(ma, Math.sqrt(da));
        }
        count++;
        const rv = mv / Math.max(nat[t.from].v, nat[t.to].v), ra = ma / Math.max(nat[t.from].a, nat[t.to].a);
        if (rv > SPEED_MAX || ra > ACCEL_MAX) bad.push(`${moves.clips[t.from].name} → ${moves.clips[t.to].name}: speed ${rv.toFixed(2)}×, accel ${ra.toFixed(2)}×`);
      }
    }
    expect(count).toBeGreaterThan(N * N);
    expect(bad).toEqual([]);
  }, 120_000);
});
