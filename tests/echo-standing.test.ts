import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Dance, MOVE_SETS, parseMoves, REPEAT_GAP } from '../src/styles/echo/motion';
// @ts-expect-error: a plain-JS tool (scripts/echo), shared with the tests
import { measureClip, verdict, STAND_K } from '../scripts/echo/measure-moves.mjs';

// Echo only dances standing up, and never repeats a move back to back (1.2.1, D107).
const buf = readFileSync(new URL('../src/assets/echo/moves.bin', import.meta.url));
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

describe('Echo stands', () => {
  it('no clip has a floor moment or a jump', () => {
    const bad = moves.clips.map((c) => ({ c, v: verdict(measureClip(c, moves.joints)) })).filter((x) => x.v.kind !== 'standing');
    expect(bad.map((x) => `${x.c.name}: ${x.v.kind}: ${x.v.why.join('; ')}`)).toEqual([]);
  });

  it('every move set names real clips, enough for the anti-repeat rule', () => {
    for (const [set, names] of Object.entries(MOVE_SETS)) {
      for (const n of names) expect(moves.clips.some((c) => c.name === n), `${set}: ${n}`).toBe(true);
      expect(new Set(names).size, set).toBeGreaterThanOrEqual(REPEAT_GAP + 1);
    }
  });

  it.each([96, 124, 150])('six minutes at %i BPM: moves never repeat back to back or within the gap, the pelvis stays up', (bpm) => {
    const beatSec = 60 / bpm, dt = 1 / 60;
    let seed = 7;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const d = new Dance(moves, rand);
    const sets = (['steady', 'drive', 'calm', 'drive'] as const).map((s) => MOVE_SETS[s].map((n) => d.index(n)));
    const played: { ci: number; set: number }[] = [];
    let setIdx = 0;
    d.set = sets[0];
    d.start(d.set[0]);
    played.push({ ci: d.clip, set: 0 });
    d.onTransition = (t) => played.push({ ci: t.to, set: setIdx });
    // The standing height of the shortest performer: the pelvis must stay above STAND_K of it.
    const standMin = Math.min(...moves.clips.map((c) => measureClip(c, moves.joints).leg + 0.08));
    let beats = 0, minRoot = Infinity, t = 0, nextChange = 12;
    for (let k = 0; k < 6 * 60 * 60; k++) {
      t += dt; beats += dt / beatSec;
      if (t >= nextChange && !d.pending) {
        if (Math.floor(t / 60) % 2 === 1) setIdx = (setIdx + 1) % sets.length;   // a new section now and then
        d.set = sets[setIdx];
        d.request(d.set, beatSec, true, 8);
        nextChange = t + 12;
      }
      d.step(dt, { beatSec, beats, confidence: 1 });
      minRoot = Math.min(minRoot, d.out[1]);
    }
    expect(played.length).toBeGreaterThan(20);
    for (let i = 1; i < played.length; i++) expect(played[i].ci, `move ${i} repeats move ${i - 1}`).not.toBe(played[i - 1].ci);
    // Within one section's set, a move waits for min(REPEAT_GAP, set size - 1) others.
    for (let i = 1; i < played.length; i++) {
      const gap = Math.min(REPEAT_GAP, new Set(sets[played[i].set]).size - 1);
      for (let k = Math.max(0, i - gap); k < i; k++) if (played[k].set === played[i].set) expect(played[k].ci, `move ${i} came back after ${i - k}`).not.toBe(played[i].ci);
    }
    expect(minRoot).toBeGreaterThan(STAND_K * standMin);
  });
});
