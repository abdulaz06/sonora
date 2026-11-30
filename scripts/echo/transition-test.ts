// Every Echo transition, tested (D108; scripts/echo/transitions-lib.ts): prints the results and, with --write, writes
// the blocked pairs to src/styles/echo/moves-graph.ts.
//   npx vite-node scripts/echo/transition-test.ts [--write] [--no-lock] [--no-anchor]
import { readFileSync, writeFileSync } from 'node:fs';
import { parseMoves } from '../../src/styles/echo/motion';
import { MIN_EXITS, TEMPOS, testTransitions, type Result } from './transitions-lib';

const buf = readFileSync(new URL('../../src/assets/echo/moves.bin', import.meta.url));
const moves = parseMoves(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const { results, bad, exits } = testTransitions(moves, process.argv.includes('--no-lock'), process.argv.includes('--no-anchor'));
const N = moves.clips.length;
const total = N * (N - 1);
console.log(`pairs ${total} × ${TEMPOS.length} tempos: ${results.filter((r) => r.ok).length}/${results.length} transitions pass; ${bad.size} pairs blocked at some tempo, ${[...bad.values()].filter((v) => v.length === TEMPOS.length).length} at every tempo`);
const worst = (k: keyof Result): number => Math.max(...results.filter((r) => r.ok).map((r) => r[k] as number));
console.log(`passing joins, worst: speed ${worst('speed')}× accel ${worst('accel')}× foot slide ${worst('slide')} cm, sink ${worst('sink')} cm`);
for (const e of exits) if (e.good < MIN_EXITS || e.into < MIN_EXITS) console.log(`  ${e.move}: only ${e.good} good exits, ${e.into} good entries`);
const why: Record<string, number> = {};
for (const r of results) for (const w of r.why) { const k2 = w.split(' ')[0] + (w.includes('slide') ? ' slide' : w.includes('floor') ? ' floor' : ''); why[k2] = (why[k2] ?? 0) + 1; }
console.log('failures by kind:', JSON.stringify(why));
writeFileSync('verify/echo-1.2.2/transitions.json', JSON.stringify({ results, blocked: [...bad.entries()], exits }, null, 1));
if (process.argv.includes('--write')) {
  const list = [...bad.entries()].sort().map(([k, t]) => [...k.split('>'), t]);
  writeFileSync('src/styles/echo/moves-graph.ts', `/** Ordered move pairs that failed the transition test, and the tempos (BPM) they failed at (scripts/echo/transition-test.ts,
 * D108): at the nearest of TESTED_BPM to the music's tempo, a blocked pair is never planned. */
export const TESTED_BPM = ${JSON.stringify(TEMPOS)};
export const BLOCKED_PAIRS: [string, string, number[]][] = ${JSON.stringify(list)};
`);
  console.log(`wrote src/styles/echo/moves-graph.ts (${list.length} blocked pairs)`);
}
