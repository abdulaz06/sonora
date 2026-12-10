import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSet, Dance13, mirrorClip, parseMoves13 } from '../src/styles/echo/motion13';
import { Chooser13, MIN_POOL, type MusicInput } from '../src/styles/echo/chooser13';
// @ts-expect-error: a plain-JS tool (scripts/echo), shared with the tests
import { measureClip, verdict } from '../scripts/echo/measure-moves.mjs';
// @ts-expect-error: a plain-JS tool
import { goofyFeatures, goofyScore, GOOFY_CUT } from '../scripts/echo/goofy-lib.mjs';

// Echo 1.3 (D110): the open set stands, is under the goofy cut, mirrors cleanly, carries a tested graph, and the
// dance never repeats a move or its mirror back to back, never plans a blocked join and never teleports.
const buf = readFileSync(new URL('../src/assets/echo/moves-13.bin', import.meta.url));
const open = parseMoves13(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
// The private set (desktop only, git-ignored) joins the dance tests when it's here: floor moves are mostly in it.
const privUrl = new URL('../local-media/private-assets/moves-mx.bin', import.meta.url);
const privBuf = existsSync(privUrl) ? readFileSync(privUrl) : null;
const priv = privBuf ? parseMoves13(privBuf.buffer.slice(privBuf.byteOffset, privBuf.byteOffset + privBuf.byteLength)) : null;
const moves = buildSet(priv ? [open, priv] : [open]);
const nOwn = open.clips.length + (priv?.clips.length ?? 0);

describe('Echo 1.3 moves', () => {
  it('carries metadata and a tested graph for every clip', () => {
    expect(open.meta.map((m) => m.name)).toEqual(open.clips.map((c) => c.name));
    expect(open.graph.tempos).toEqual([90, 124, 150, 174]);
  });

  it('every clip stands (floor moves: only where marked, briefly) and is under the goofy cut', () => {
    // A floor move (D116) declares its floor half-beats and stands at both ends; the builder enforced the limits.
    const bad = open.clips.map((c, i) => ({ c, i, v: verdict(measureClip(c, open.joints)) }))
      .filter((x) => x.v.kind !== 'standing' && !(open.meta[x.i].floor?.length && (open.meta[x.i].floorShare ?? 1) <= 0.35));
    expect(bad.map((x) => `${x.c.name}: ${x.v.why.join('; ')}`)).toEqual([]);
    for (const [i, c] of open.clips.entries()) {
      if (open.meta[i].kind === 'pose' || open.meta[i].floor?.length) continue;
      const s = goofyScore(goofyFeatures(c, open.joints, 0, c.frames), c.name);
      expect(s, c.name).toBeLessThan(GOOFY_CUT + 0.25);
    }
  });

  it('a mirror swaps left and right, and twice is the original', () => {
    const c = open.clips[0], m = mirrorClip(c, open.joints), mm = mirrorClip(m, open.joints);
    expect(Array.from(mm.data)).toEqual(Array.from(c.data));
    // Left wrist of the mirror = right wrist of the original, x negated.
    expect(m.data[9 * 3]).toBe(-c.data[14 * 3]);
    expect(m.data[9 * 3 + 1]).toBe(c.data[14 * 3 + 1]);
    expect(moves.clips.length).toBe(2 * nOwn);
    expect(moves.meta[nOwn].mirrorOf).toBe(0);
  });

  const music = (bpm: number, intensity: number): MusicInput => ({
    bpm, intensity, rhythm: { four_on_floor: 0.6, backbeat_groove: 0.3, broken_beat: 0.1, syncopated_dance: 0.2, ambient_free: intensity < 0.3 ? 0.6 : 0.05 },
    motion_density: intensity, mood: { brightness: 0.5, smoothness: 1 - intensity }, presence: { sub_bass: intensity, bass: intensity }, vocal: 0.3,
  });
  it.each([
    { name: 'calm', bpm: 84, intensity: 0.2, section: 'breakdown' },
    { name: 'groovy', bpm: 118, intensity: 0.55, section: 'steady' },
    { name: 'upbeat', bpm: 140, intensity: 0.8, section: 'drop' },
  ])('six minutes $name: no repeat or mirror back to back, no blocked join, no teleport, the pelvis up', ({ bpm, intensity, section }) => {
    const beatSec = 60 / bpm, dt = 1 / 60;
    let seed = 11;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const d = new Dance13(moves, rand), ch = new Chooser13(d, rand);
    const seq: number[] = [];
    const floorJoins: string[] = [];
    const onFloor = (ci: number, h: number): boolean => (moves.meta[ci].floor ?? []).some((x) => Math.abs(x - h) <= 1);
    d.onTransition = (t) => {
      if (t.to !== t.from) seq.push(t.to);
      ch.danced(t.to);
      if (onFloor(t.from, t.exitHalf) || onFloor(t.to, t.entryHalf)) floorJoins.push(`${moves.meta[t.from].name}@${t.exitHalf} > ${moves.meta[t.to].name}@${t.entryHalf}`);
    };
    ch.update(music(bpm, intensity), 1);
    const pool = ch.choose(section);
    expect(pool.length).toBeGreaterThanOrEqual(Math.min(MIN_POOL, moves.clips.length));
    d.start(pool[0]);
    seq.push(pool[0]);
    const blocked = new Set(moves.graph.blocked.filter(([, , t]) => t.includes([90, 124, 150, 174].reduce((x, y) => (Math.abs(y - bpm) < Math.abs(x - bpm) ? y : x)))).map(([a, b]) => `${a}>${b}`));
    let beats = 0, maxStep = 0, minPelvis = Infinity, minPelvisFloor = Infinity;
    const prev = new Float32Array(d.out.length);
    for (let f = 0; f < 6 * 60 * 60; f++) {
      beats += dt / beatSec;
      ch.update(music(bpm, intensity), dt);
      if (f % 600 === 300) { ch.choose(section); d.request(d.set, beatSec, 8); }
      prev.set(d.out);
      d.step(dt, { beatSec, beats, confidence: 1 });
      if (f > 0) for (let j = 0; j < moves.joints; j++) maxStep = Math.max(maxStep, Math.hypot(d.out[j * 3] - prev[j * 3], d.out[j * 3 + 1] - prev[j * 3 + 1], d.out[j * 3 + 2] - prev[j * 3 + 2]));
      // Standing moves keep the pelvis up; floor moves may go down (briefly, by the stand test), never through the floor.
      if (d.clip >= 0 && moves.meta[d.clip].floor?.length) minPelvisFloor = Math.min(minPelvisFloor, d.out[1]);
      else minPelvis = Math.min(minPelvis, d.out[1]);
    }
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i], 'same move twice').not.toBe(seq[i - 1]);
      expect(seq[i], 'straight into its own mirror').not.toBe(moves.meta[seq[i - 1]].mirrorOf);
      expect(blocked.has(`${moves.clips[seq[i - 1]].name}>${moves.clips[seq[i]].name}`), 'blocked join').toBe(false);
    }
    expect(seq.length).toBeGreaterThan(20);
    expect(floorJoins, 'a join on the floor').toEqual([]);
    if (section === 'breakdown') expect(seq.filter((c) => moves.meta[c].floor?.length).map((c) => moves.meta[c].name), 'floor work in a breakdown').toEqual([]);
    expect(maxStep).toBeLessThan(0.25);
    expect(minPelvis).toBeGreaterThan(0.5);
    expect(minPelvisFloor).toBeGreaterThan(0.12);
  });
});
