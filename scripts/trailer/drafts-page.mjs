#!/usr/bin/env node
// A local page to compare trailer drafts: each draft's video with its shot list.
//   node scripts/trailer/drafts-page.mjs jungle      → local-media/trailer/drafts/jungle.html
// (local-media is git-ignored: the drafts carry the song.)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEDIA, mmss } from '../reel/lib.mjs';
import { styleLine } from '../reel/plan-lib.mjs';

const prefix = process.argv[2] ?? 'jungle';
const dir = join(MEDIA, 'trailer', 'drafts');
const NOTES = {
  'jungle-A-build': 'The build into the drop. Silk Helix carries the build, Bubbles the hush before the drop, Echo\'s three looks hit with the drop, then one look after another, full frame. Album colours as one family (oranges into reds).',
  'jungle-B-coldopen': 'A cold open: two bars of Silk Helix, the drop four seconds in, quicker cuts (every two bars), the album\'s full palette instead of one family: the colour extraction adds a pink accent the cover barely has, so A and C sit closer to the cover.',
  'jungle-D-long': `After your notes on A: 1:55, no rush. A long intro (Silk Helix, then Bubbles, 10 s each), Echo Glow from the build at 0:22 (19 s before the first vocal on the drop) through the drop, Echo's three looks stacked a few bars later, each Glass look for 6–8 s, the filters introduced as filters (a "new: filters" card, one scene three ways, then Glyph over Echo and Reeded glass over Chrome), and Echo in its suit for the song's second lift at 1:47, under the lockup.`,
  'jungle-E-vertical': `After your notes on D: the same cut in 9:16 for Reels. Every shot is a full-width 16:9 screen in the middle with Night above and below. In the three-screen parts the look that's playing stays in the middle and two more full-width screens slide out above and below it (Echo: Visor / Glow / Mask; filters: Glyph / none / Reeded glass), each named on a chip, then slide back in for the next cut. Every mode gets a card above the picture on its cut (the site's "1.2 ── new style" kicker, the name, one line), fading after about 3 s; the sonora mark sits below the picture, the now-playing toast there at the start.`,
  'jungle-C-panels': 'Panels for every family: Echo\'s looks on the drop, later Glass\'s (Bubbles / Fins / Chrome) and one Voyage shot three ways (no filter / glyph / reeded glass), each followed by one look full frame. Same window and colours as A; the glyph filter at its large size (A and B use the medium one, which reads as noise at this size).',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const plans = readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith('.plan.json') && !f.includes('smoke') && !f.includes('-final') && !f.includes('-test'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
  .filter((p) => existsSync(join(dir, p.name, 'reel.mp4')))
  .sort((a, b) => b.name.localeCompare(a.name));   // the newest draft first
const cards = plans.map((p) => {
  const W0 = p.window.start, W1 = p.window.end;
  const rows = p.shots.map((s, i) => {
    const end = p.shots[i + 1]?.at ?? W1;
    return `<tr><td>${(s.at - W0).toFixed(1)} s</td><td>${mmss(s.at)}</td><td>${esc(s.label ?? styleLine(s, false))}</td><td>${(end - s.at).toFixed(1)} s</td></tr>`;
  }).join('');
  return `<section><h2>${esc(p.name.replace(`${prefix}-`, '').replace(/^(\w)-/, '$1 · '))}</h2>
<p>${esc(NOTES[p.name] ?? '')}</p>
<video class="${p.size[1] > p.size[0] ? 'tall' : ''}" controls preload="metadata" src="${p.name}/reel.mp4" poster="${p.name}/cover.jpg"></video>
<p class="m">song ${mmss(W0)}–${mmss(W1)} (${(W1 - W0).toFixed(1)} s) · drop at ${((p.events?.[0]?.at ?? W0) - W0).toFixed(1)} s · lockup at ${(p.card.at - W0).toFixed(1)} s</p>
<table><tr><th>in video</th><th>song</th><th>shot</th><th>length</th></tr>${rows}</table></section>`;
}).join('\n');
writeFileSync(join(dir, `${prefix}.html`), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.2 trailer drafts</title>
<style>body{background:#08080a;color:#ece7df;font:15px/1.5 Inter,system-ui,sans-serif;max-width:1340px;margin:40px auto;padding:0 24px}
h1{font-weight:600;letter-spacing:-.02em}h2{font-weight:600;margin:48px 0 4px}video{width:100%;background:#000;border:1px solid #222}video.tall{width:auto;height:min(86vh,1100px);display:block}
table{border-collapse:collapse;font:13px/1.6 "IBM Plex Mono",monospace;margin-top:8px}td,th{padding:2px 18px 2px 0;text-align:left;color:#bdb6ab}th{color:#777}
.m{font:13px "IBM Plex Mono",monospace;color:#999}p{max-width:72ch}</style></head><body>
<h1>sonora 1.2 trailer · drafts</h1>
<p>"I've Been In Love" (Jungle, Channel Tres), about 60 s from the first two minutes, album colours from the Volcano cover. Drafts render at 30 fps, Medium quality (16:9 at 1280×720, 9:16 at 720×1280); the finals render at 60 fps, High (3840×2160, or 2160×3840 for 9:16). Cuts sit on the kicks (bars counted from the drop's first kick at 0:40.9).</p>
${cards}
</body></html>`);
console.log(join(dir, `${prefix}.html`));
