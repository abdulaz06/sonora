// Runs the 1.3 transition test (transitions13-lib.ts) over the open and private move files and writes each file's
// tested graph into its trailer (the open file: joins between open moves; the private file: every join with a private
// move on either end), and the full results to verify/echo-1.3/transitions13.json.
//   npx esbuild scripts/echo/transition-test13.ts --bundle --platform=node --format=esm --outfile=node_modules/.cache/tt13.mjs
//   node node_modules/.cache/tt13.mjs <open.bin> [private.bin]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildSet, parseMoves13 } from '../../src/styles/echo/motion13';
import { testTransitions13, TEMPOS, MIN_EXITS } from './transitions13-lib';
// @ts-expect-error plain JS helper
import { splitTrailer, withTrailer } from './moves-lib.mjs';

const [openFile, privFile] = process.argv.slice(2);
const read = (f: string): ArrayBuffer => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const files = [openFile, ...(privFile && existsSync(privFile) ? [privFile] : [])];
const sets = files.map((f) => parseMoves13(read(f)));
const moves = buildSet(sets);
const nBase = sets.reduce((n, s) => n + s.clips.length, 0);
const t0 = Date.now();
const r = testTransitions13(moves, nBase, (d, t) => process.stdout.write(`\r${d}/${t} (${((Date.now() - t0) / 1000).toFixed(0)} s)`));
console.log();
const openNames = new Set(sets[0].clips.flatMap((c) => [c.name, `${c.name}~m`]));
const blocked = [...r.bad.entries()].map(([k, t]) => { const [a, b] = k.split('>'); return [a, b, [...new Set(t)].sort((x, y) => x - y)] as [string, string, number[]]; });
files.forEach((f, i) => {
  const { body, trailer } = splitTrailer(read(f));
  const mine = blocked.filter(([a, b]) => (i === 0 ? openNames.has(a) && openNames.has(b) : !(openNames.has(a) && openNames.has(b))));
  writeFileSync(f, withTrailer(body, { ...trailer, graph: { tempos: TEMPOS, blocked: mine } }));
  console.log(`${f}: ${mine.length} blocked pairs written`);
});
mkdirSync('verify/echo-1.3', { recursive: true });
writeFileSync('verify/echo-1.3/transitions13.json', JSON.stringify({ tempos: TEMPOS, results: r.results, exits: r.exits }, null, 0));
const ok = r.results.filter((x) => x.ok).length;
const short = r.exits.filter((e) => e.worstClean < MIN_EXITS || e.worstPoints < 2);
console.log(`joins: ${ok}/${r.results.length} clean; teleports: ${r.teleports}; moves under ${MIN_EXITS} clean exits or from one exit point at some tempo: ${short.length}`);
for (const e of short) console.log(`  ${e.move}: clean ${e.worstClean}, points ${e.worstPoints}, into ${e.worstInto}`);
const why: Record<string, number> = {};
for (const x of r.results) for (const w of x.why) { const k = w.split(' ')[0]; why[k] = (why[k] ?? 0) + 1; }
console.log('fail reasons:', JSON.stringify(why));
