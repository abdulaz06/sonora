// Quick sampled run of the 1.3 transition test (engine experiments): node … <open.bin> [private.bin] <stride> [noleash]
import { existsSync, readFileSync } from 'node:fs';
import { buildSet, parseMoves13 } from '../../src/styles/echo/motion13';
import { testTransitions13 } from './transitions13-lib';
const a = process.argv.slice(2);
const read = (f: string): ArrayBuffer => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const files = a.filter((x) => x.endsWith('.bin') && existsSync(x));
const stride = Number(a.find((x) => /^\d+$/.test(x)) ?? 20);
const sets = files.map((f) => parseMoves13(read(f)));
const moves = buildSet(sets);
const nBase = sets.reduce((n, s) => n + s.clips.length, 0);
const r = testTransitions13(moves, nBase, undefined, { stride, tempos: [124], leash: !a.includes('noleash') });
const why: Record<string, number> = {};
for (const x of r.results) for (const w of x.why) { const k = w.replace(/[\d.]+.*$/, '').trim(); why[k] = (why[k] ?? 0) + 1; }
console.log(`clean ${r.results.filter((x) => x.ok).length}/${r.results.length}`, JSON.stringify(why));
