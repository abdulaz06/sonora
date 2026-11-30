import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseMoves } from '../src/styles/echo/motion';
import { BLOCKED_PAIRS, TESTED_BPM } from '../src/styles/echo/moves-graph';
import { TEMPOS, testTransitions } from '../scripts/echo/transitions-lib';

// Every join the engine may plan is clean (D101, D108): the transition test (scripts/echo/transitions-lib.ts: pose
// jump, foot slide, ground penetration, two samples per pair at four tempos) finds no failing pair that the committed
// graph (moves-graph.ts) allows. If the moves or the engine change, run scripts/echo/transition-test.ts --write.
const buf = readFileSync(new URL('../src/assets/echo/moves.bin', import.meta.url));
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

describe('Echo: every allowed join is clean', () => {
  it('the committed transition graph is current', () => {
    expect(TESTED_BPM).toEqual(TEMPOS);
    const committed = new Map(BLOCKED_PAIRS.map(([a, b, t]) => [`${a}>${b}`, t]));
    const { results } = testTransitions(moves);
    const allowedButBad = results.filter((r) => !r.ok && !(committed.get(`${r.from}>${r.to}`) ?? []).includes(r.bpm));
    expect(allowedButBad.map((r) => `${r.from} → ${r.to} at ${r.bpm}: ${r.why.join(', ')}`)).toEqual([]);
    expect(results.filter((r) => r.ok).length).toBeGreaterThan(results.length / 3);
  }, 120_000);
});
