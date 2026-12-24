import { describe, expect, it } from 'vitest';
import { Doors } from './oculus-doors';

const H = 1 / 60;
/** Plays parts of a song; says when it would set off (it takes the time it is told to get out; `turned`: it was called back). */
function play(parts: [s: number, what: 'loud' | 'quiet' | 'build' | 'gap'][], reach = 30): { left: number[]; turned: number[] } {
  const d = new Doors(), left: number[] = [], turned: number[] = []; let t = 0, going = 0, was = '';
  for (const [s, what] of parts) {
    for (let k = 0; k < s / H; k++, t += H) {
      const drop = k === 0 && what === 'loud' && (was === 'build'), ok = d.update({ dt: H, quiet: what !== 'loud', build: what === 'build', drop, change: k === 0 && was === 'gap', reach: () => reach }, going > 0);
      if (!going && ok) { left.push(t); going = t; } else if (going && !ok) { turned.push(t); going = 0; } else if (going && t - going > d.secs) { going = 0; d.entered(); }
    }
    was = what;
  }
  return { left, turned };
}

describe('Oculus: when Auto changes rooms', () => {
  it('leaves as a loud part ends, in the first seconds of the quiet', () => {
    const { left, turned } = play([[70, 'loud'], [30, 'quiet'], [60, 'loud'], [30, 'quiet']]);
    expect(turned).toEqual([]); expect(left.length).toBe(2); expect(left[0] - 70).toBeLessThan(1); expect(left[1] - 160).toBeLessThan(1);
    // From too far off it stays.
    expect(play([[70, 'loud'], [30, 'quiet']], 80).left).toEqual([]);
  });
  it('stays through a groove, however long, and takes a bar without drums for what it is', () => {
    expect(play([[240, 'loud']]).left).toEqual([]);
    expect(play([[60, 'loud'], [0.2, 'quiet'], [60, 'loud'], [0.2, 'quiet'], [60, 'loud']]).left).toEqual([]);
  });
  it('sits a build through to its drop, and turns round for one that starts on the way out', () => {
    expect(play([[60, 'loud'], [16, 'build'], [15, 'loud']]).left).toEqual([]);
    const { left, turned } = play([[60, 'loud'], [8, 'quiet'], [16, 'build'], [18, 'loud']]);
    expect(left.length).toBe(1); expect(turned.length).toBe(1); expect(turned[0]).toBeCloseTo(68, 0);
    // Not in the quiet just after a drop, either.
    expect(play([[60, 'loud'], [8, 'build'], [9, 'loud'], [10, 'quiet'], [5, 'loud']]).left).toEqual([]);
  });
  it('turns round when the drums come back', () => { const { left, turned } = play([[60, 'loud'], [7, 'quiet'], [30, 'loud']]); expect(left.length).toBe(1); expect(turned.length).toBe(1); });
  it('gives every room its time, and does not try the door again and again', () => { const { left } = play(Array.from({ length: 12 }, (_, i): [number, 'loud' | 'quiet'] => [i % 2 ? 8 : 12, i % 2 ? 'quiet' : 'loud'])); for (let i = 1; i < left.length; i++) expect(left[i] - left[i - 1]).toBeGreaterThan(29); });
  it('goes on in music without drums, and with another song', () => {
    const { left } = play([[300, 'quiet']]); expect(left.length).toBe(3);
    expect(play([[30, 'loud'], [2, 'gap'], [20, 'quiet'], [30, 'loud']]).left.length).toBe(1);
  });
});
