#!/usr/bin/env node
// The goofy score's contact sheet (A1 review): the removed moves (the screenshot's twist first), and every candidate
// phrase scoring near the cutoff, with frames from its worst 8 s window, so the cut can be judged by eye.
//   node scripts/echo/goofy-sheet.mjs <build.json> <out.png>   (needs the candidate files build-moves-13.mjs read)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { GOOFY_CUT } from './goofy-lib.mjs';

const [buildJson, outPng] = process.argv.slice(2);
const b = JSON.parse(readFileSync(buildJson, 'utf8'));
const V = 'verify/echo-1.3/';
const fileOf = (src) => ({ cmu: V + 'cmu.bin', deepdance: V + 'deepdance.bin', mixamo: V + 'mixamo.bin' })[src];
const sourceOf = (name) => (b.candidates.find((c) => c.name === name));
const rows = [];
const times = (c, n = 8) => Array.from({ length: n }, (_, i) => c.t0 + ((i + 0.5) / n) * Math.min(8, c.t1 - c.t0));
const clipOf = (c) => c.src === 'cmu' ? c.name.replace(/^[a-z]+-|-[a-z]$/g, '') : c.name.replace(/-[a-z]$/, '');
const add = (c, label) => rows.push({ label, file: fileOf(c.src), clip: clipOf(c), times: times(c), note: `score ${c.goofy.toFixed(2)} (cut ${GOOFY_CUT})\n${c.ok ? 'kept' : c.why.join(', ')}`, colour: c.goofy > GOOFY_CUT ? [240, 140, 120] : [170, 220, 170] });
const tw = sourceOf('grooves-141_12-a');
if (tw) add(tw, 'grooves-141_12-a (twist): the screenshot move');
const near = b.candidates.filter((c) => c.name !== 'grooves-141_12-a' && c.kind !== 'pose' && Math.abs(c.goofy - GOOFY_CUT) < 0.45 && !c.why.some((w) => /drift|still|travel/.test(w)))
  .sort((x, y) => y.goofy - x.goofy);
// At most 22 near the cut: spread over the range.
const step = Math.max(1, Math.floor(near.length / 22));
near.filter((_, i) => i % step === 0).slice(0, 22).forEach((c) => add(c, c.name));
const spec = V + 'goofy-sheet.json';
writeFileSync(spec, JSON.stringify({ title: `Goofy score near the cut (${GOOFY_CUT}): red = removed, green = kept; frames over the worst 8 s`, cols: 8, rows }));
execFileSync(process.env.SONORA_PY ?? 'python', ['scripts/echo/stick-sheet.py', outPng, spec], { stdio: 'inherit' });
