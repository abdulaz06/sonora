import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Dance, moodOf, parseMoves, REPEAT_GAP } from '../src/styles/echo/motion';
import { MOVE_META } from '../src/styles/echo/moves-meta';
import { BLOCKED_PAIRS, TESTED_BPM } from '../src/styles/echo/moves-graph';
import { MIN_EXITS } from '../scripts/echo/transitions-lib';
// @ts-expect-error: a plain-JS tool (scripts/echo), shared with the tests
import { measureClip, verdict, STAND_K } from '../scripts/echo/measure-moves.mjs';

// Echo only dances standing up, solo, never repeats a move back to back, leans toward the music's mood, and never
// plans a transition the transition test failed (D107, D108).
const buf = readFileSync(new URL('../src/assets/echo/moves.bin', import.meta.url));
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const names = moves.clips.map((c) => c.name);

describe('Echo stands', () => {
  it('no clip has a floor moment or a jump', () => {
    const bad = moves.clips.map((c) => ({ c, v: verdict(measureClip(c, moves.joints)) })).filter((x) => x.v.kind !== 'standing');
    expect(bad.map((x) => `${x.c.name}: ${x.v.kind}: ${x.v.why.join('; ')}`)).toEqual([]);
  });

  it('every move has its vibe and energy, and several clean exits at every tested tempo', () => {
    expect(MOVE_META.map((m) => m.name).sort()).toEqual([...names].sort());
    for (const bpm of TESTED_BPM) {
      const blocked = new Set(BLOCKED_PAIRS.filter(([, , t]) => t.includes(bpm)).map(([a, b]) => `${a}>${b}`));
      for (const a of names) expect(names.filter((b) => b !== a && !blocked.has(`${a}>${b}`)).length, `${a} at ${bpm}`).toBeGreaterThanOrEqual(MIN_EXITS);
    }
  });

  const MOODS = [
    { name: 'calm', bpm: 84, intensity: 0.25, section: 'breakdown' },
    { name: 'groovy', bpm: 112, intensity: 0.55, section: 'steady' },
    { name: 'upbeat', bpm: 136, intensity: 0.7, section: 'steady' },
  ];
  const shares: Record<string, Record<string, number>> = {};
  it.each(MOODS)('six minutes $name: no repeats back to back or within the gap, no blocked join, the pelvis up', ({ name, bpm, intensity, section }) => {
    const beatSec = 60 / bpm, dt = 1 / 60;
    let seed = 7;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const d = new Dance(moves, rand);
    const all = names.map((_, i) => i);
    d.setMood(moodOf(bpm, intensity, section));
    d.set = all;
    d.start(d.moodFit()[0]);
    const played = [d.clip];
    d.onTransition = (t) => played.push(t.to);
    const near = TESTED_BPM.reduce((a, b) => (Math.abs(b - bpm) < Math.abs(a - bpm) ? b : a));
    const blocked = new Set(BLOCKED_PAIRS.filter(([, , t]) => t.includes(near)).map(([a, b]) => `${a}>${b}`));
    const standMin = Math.min(...moves.clips.map((c) => measureClip(c, moves.joints).leg + 0.08));
    let beats = 0, minRoot = Infinity, t = 0, next = 12;
    for (let k = 0; k < 6 * 60 * 60; k++) {
      t += dt; beats += dt / beatSec;
      if (t >= next && !d.pending) { d.request(all, beatSec, true, 8); next = t + 12; }
      d.step(dt, { beatSec, beats, confidence: 1 });
      minRoot = Math.min(minRoot, d.out[1]);
    }
    expect(played.length).toBeGreaterThan(20);
    const gap = Math.min(REPEAT_GAP, names.length - 1);
    for (let i = 1; i < played.length; i++) {
      for (let k = Math.max(0, i - gap); k < i; k++) expect(played[k], `move ${i} came back after ${i - k}`).not.toBe(played[i]);
      expect(blocked.has(`${names[played[i - 1]]}>${names[played[i]]}`), `${names[played[i - 1]]} → ${names[played[i]]}`).toBe(false);
    }
    expect(minRoot).toBeGreaterThan(STAND_K * standMin);
    const share: Record<string, number> = {};
    for (const ci of played) { const v = MOVE_META.find((m) => m.name === names[ci])!.vibe; share[v] = (share[v] ?? 0) + 1 / played.length; }
    shares[name] = share;
  });

  it('the music leans the vibe: Latin and grooves more on upbeat than calm music, contemporary and ballet more on calm', () => {
    const sum = (m: string, vs: string[]): number => vs.reduce((n, v) => n + (shares[m]?.[v] ?? 0), 0);
    expect(sum('upbeat', ['latin', 'grooves']), JSON.stringify(shares)).toBeGreaterThan(sum('calm', ['latin', 'grooves']));
    expect(sum('calm', ['contemporary', 'ballet']), JSON.stringify(shares)).toBeGreaterThan(sum('upbeat', ['contemporary', 'ballet']));
  });
});
