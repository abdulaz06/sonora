#!/usr/bin/env node
// Prototype check-in page: clips, 9:16 stills and arc sheets with a note per item on what changed and
// what to look for, plus extra sheets.
//   node scripts/proto-page.mjs            (review 6: verify/proto-1.2-r6/)
// Clips come from scripts/review-12.mjs (REVIEW_OUT=verify/proto-1.2-r6, REVIEW_CLIP=start,seconds).
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'verify', process.env.PROTO_DIR || 'proto-1.2-r6');
const ITEMS = [
  ['echo-visor', 'Echo · Visor', 'No more particles. The figure is more lifelike. The cloth folds where a joint bends: elbows and the waist fold at the front, knees at the back, with soft drape folds down the sleeves and legs. The wool has a fine twill and a fibre sheen at the edges. The jacket parts below its button to show the lining, with pocket flaps, a breast welt and pick-stitched lapels. Cotton is soft, cufflinks sit at the cuffs, the collar is at the neck, and the helmet sits lower on it. The LEDs sit 5 mm behind the visor glass, so they shift against it as the head turns. Shadows are softer, and on high quality the figure renders above screen resolution.'],
  ['echo-mask', 'Echo · Mask', 'The same, in the Mask helmet (its LED matrix sits behind the full visor).'],
  ['glass-chrome', 'Glass · Chrome', 'Nothing pops in any more: a planet fades up out of the void as it joins the scene and fades back as it leaves, with some slack so the set never swaps back and forth. There is a steady rhythm of big planets to weave through: a big one every third stretch and a colossus every 110 m, spread round the path. The flight speed eases between levels and the drop surge rises smoothly. Every hit adds its own ring to each planet, and each ring runs its full course while the next ones overlap it (up to six at once), so nothing flickers. The beat band also fades in and out at the poles.'],
];
const EXTRAS = [
  ['turntable-visor.png', 'Visor from three sides', 'Front, three-quarter and back, in a still pose: the open jacket front, pocket flaps, collar, cufflinks, the visor LEDs.'],
  ['turntable-mask.png', 'Mask from three sides', 'The same in the Mask helmet.'],
];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const body = ITEMS.map(([id, title, note]) => `<section><h2>${esc(title)}</h2><p>${esc(note)}</p>
<div class="m">${existsSync(join(OUT, `${id}-clip.mp4`)) ? `<video src="${id}-clip.mp4" controls preload="none" poster="${id}-arc.jpg"></video>` : '<p class="miss">clip missing</p>'}
${existsSync(join(OUT, `${id}-916.jpg`)) ? `<img class="p" src="${id}-916.jpg" alt="9:16">` : ''}</div>
${existsSync(join(OUT, `${id}-arc.jpg`)) ? `<img class="a" src="${id}-arc.jpg" alt="arc">` : ''}</section>`).join('\n');
const extras = EXTRAS.filter(([f]) => existsSync(join(OUT, f))).map(([f, title, note]) => `<section><h2>${esc(title)}</h2><p>${esc(note)}</p><img class="a" src="${f}" alt="${esc(title)}"></section>`).join('\n');
writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.2 · prototypes, review 6</title>
<style>body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1400px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{font-size:15px;letter-spacing:.08em;text-transform:uppercase;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;margin-top:40px}
p{max-width:980px;color:rgba(236,231,223,.85)}.m{display:flex;gap:16px;align-items:flex-start}video{width:960px;max-width:72vw;background:#000}.p{height:540px}.a{width:100%;margin-top:8px}.miss{color:rgba(236,231,223,.4)}</style></head><body>
<h1>sonora 1.2 · prototypes, review 6</h1>
<p>Your review 5 notes, applied: Chrome with no pop-ins, a steady set of big planets, smooth motion and ripples that each run their course; Echo's figure without particles and pushed toward realism. Each clip is 40 s of the house-124 test track from 40 s, with audio.</p>
${body}
${extras}
</body></html>`);
console.log(`→ ${join(OUT, 'index.html')}`);
