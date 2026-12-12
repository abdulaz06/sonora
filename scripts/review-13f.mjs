// 1.3 Batch 2 round 2 review page: verify/review-1.3f/index.html (local only: it holds real-song clips).
//   scripts/review-13f.sh && scripts/gates-13f.sh && node scripts/review-13f.mjs
// Monolith (a lattice of shafts you chase through) and Meadow (flowers that close and open), after Abdul's Review 2 notes (D120).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3f', ST = 'strips', GATES = 'verify/gates-1.3/batch2r2/gates.log';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const video = (src, note = '', cls = '') => existsSync(join(OUT, `${src}-clip.mp4`))
  ? `<div class="media ${cls}"><video src="${src}-clip.mp4" controls preload="none" poster="${src}-frame.jpg"></video></div>${note ? `<p class="note">${note}</p>` : ''}`
  : `<p class="miss">${src}: clip pending</p>`;
const img = (f, alt) => existsSync(join(OUT, f)) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : '<p class="miss">pending</p>';

// Costs and the gate log, from gates-13e.sh.
const log = read(GATES);
const costs = {};
for (const m of log.matchAll(/^(\w+) COST \S+ (\w+): median ([\d.]+) ms/gm)) costs[`${m[1]} ${m[2]}`] = Number(m[3]);
const costRow = (label, key) => `<tr><th>${label}</th>${['low', 'medium', 'high'].map((q) => `<td>${q}: ${costs[`${key} ${q}`] !== undefined ? `<span class="${costs[`${key} ${q}`] <= 16.7 ? 'pass' : 'fail'}">${costs[`${key} ${q}`].toFixed(2)} ms</span>` : '—'}</td>`).join('')}</tr>`;

// ── Monolith ──
const RIDES = [['chase', 'Chase: down the middle of the shaft, banking into the turns'], ['skim', 'Skim: tucked near a corner, the wall streaming past'],
  ['corkscrew', 'Corkscrew: spinning down the shafts'], ['drift', 'Drift: slower, looking up the shaft ahead']];
const monolithHtml = `<p>Rebuilt after your notes (D120). The world is now one structure that repeats at every scale: square shafts running in all three directions, every 30 m, and the walls between them pierced by the same shafts at a third the size, and a ninth (and a 27th at High). So every opening you see is another shaft exactly like the one you are in, and there is always another route: up, down, left, right, at every size.</p>
<ul>
<li><b>The chase:</b> the camera rides down a shaft and swerves into a side shaft at a junction (up, down or sideways, never back). It never runs out: the structure goes on in every direction. It turns more in a build, less in calm parts, and always on a drop.</li>
<li><b>On the beat:</b> the speed locks to the tempo so the junctions fly past on the beat: one every two beats, every beat in a build or a drop, every four in calm parts.</li>
<li><b>Concrete:</b> real scanned concrete (ambientCG, CC0): board-formed panels, ribbed walls, and weathering over both. It is scaled with each opening, so a small shaft is the same structure, only smaller.</li>
<li><b>Light, palette-led:</b> strips of light along the shafts' inside edges in your palette's colours, with a pulse running down them after each kick; daylight from above; haze, and a glow at the far end of every shaft. Kicks also punch the lens wider and snares twitch the roll.</li>
<li><b>Rides:</b> four ways to ride, each a scene in the picker (key <b>N</b>); Auto moves between them.</li>
<li><b>Palette strength</b> now defaults to 75% (palette-led); all the way down gives cool white strips, cream daylight and grey haze.</li>
</ul>
${video('monolith-ride', 'SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, Auto on.')}
<h3>Every ride on its own (pinned)</h3>
${RIDES.map(([s, t]) => `<p><b>${esc(t)}</b></p>${img(`${ST}/mono-${s}-strip.jpg`, s)}<p class="note">One frame every 2 s from 28 s to 44 s (the drop at 40 s). <a href="${ST}/mono-${s}-clip.mp4">clip</a> (720p Medium).</p>`).join('')}
<h3>Palette strength</h3>
<div class="grid four">${[['0', '0%: natural'], ['0.5', '50%'], ['0.75', '75% (default)'], ['1', '100%']].map(([p, t]) => `<figure>${img(`${ST}/mono-pal-${p}-frame.jpg`, t)}<figcaption>${t} (palette 3, Chase)</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'monolith')}</table>`;

// ── Meadow ──
const PLACES = [['buttercup', 'Buttercups (new: Uwe Conrad, Unsplash)'], ['hillside', 'Yellow hillside (kept, now at its full 4032 px)'], ['wildflower', 'Wildflowers (new: Schwyter, Unsplash)'], ['poppy', 'Poppies (new: M Polinder, Unsplash)']];
const meadowHtml = `<p>Rebuilt after your notes (D120): the flowers themselves now close and open with the music, and the grass stays.</p>
<ul>
<li><b>How:</b> every flower in each photo is found and cut out on its own (tens of thousands per photo), and the field is rebuilt underneath as plain grass, filled in from the grass beside each flower. In the app every flower can shrink down into the grass and bloom back up again, one by one; a closed flower is just grass.</li>
<li><b>With the music:</b> each wave carries a change. Kicks send waves that turn patches of the field from flowers to grass or back (alternating sparse and full), sometimes as bands across the ring; behind a wave the field holds its new state until the next wave comes through, so sections stay stuck as grass or as flowers for a while, as in the reference. A drop sends one great wave that blooms everything; a breakdown empties the field. Every wave also dips the flowers it passes and leans the grass, as before.</li>
<li><b>Places:</b> three new, denser photos, and the Yellow hillside kept at full resolution so its far flowers stay separate flowers. Dandelions and the evening meadow are out (too sparse).</li>
<li><b>Camera move</b> (new slider; your choice of A or B): all the way down the camera is locked off; up, it drifts slowly between two wide framings of each field. 50% by default.</li>
<li><b>Wave sources</b> (new slider): all the way down every wave runs out from the one ring; up, more beats start their own ring somewhere else in the field. 35% by default.</li>
<li><b>Scenes icon:</b> the camera icon read as Record, so Scenes now shows a picture in front of another.</li>
</ul>
${video('meadow-ride', 'SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, Auto on.')}
<h3>Every place on its own (pinned)</h3>
${PLACES.map(([s, t]) => `<p><b>${esc(t)}</b></p>${img(`${ST}/mead-${s}-strip.jpg`, s)}<p class="note">One frame every 2 s from 28 s to 44 s (the drop at 40 s). <a href="${ST}/mead-${s}-clip.mp4">clip</a> (720p Medium).</p>`).join('')}
<h3>The two new sliders at their ends</h3>
${[['camMove-0', 'Camera move 0%: locked off'], ['camMove-1', 'Camera move 100%: drifting'], ['spread-0', 'Wave sources 0%: one ring'], ['spread-1', 'Wave sources 100%: all over']].map(([s, t]) => `<p><b>${t}</b></p>${img(`${ST}/mead-${s}-strip.jpg`, s)}<p class="note">Yellow hillside, SAM WAITIN, "Aftermath", 30–46 s. <a href="${ST}/mead-${s}-clip.mp4">clip</a>.</p>`).join('')}
<h3>Palette strength</h3>
<div class="grid">${[['0', '0%: the photo as taken'], ['0.2', '20% (default)'], ['1', '100%']].map(([p, t]) => `<figure>${img(`${ST}/mead-pal-${p}-frame.jpg`, t)}<figcaption>${t} (palette 3, Poppies)</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'meadow')}</table>`;

const gatesHtml = log ? `<pre>${esc(log)}</pre>` : '<p class="miss">pending</p>';
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · batch 2, round 2</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1600px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}.media{margin-top:10px}video{width:1100px;max-width:90vw;background:#000}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.grid.four{grid-template-columns:repeat(4,1fr)}figure{margin:0}figure img{width:100%;display:block}
figcaption{font-size:12px;color:rgba(236,231,223,.7);margin-top:4px}table{border-collapse:collapse;margin-top:8px;font-size:12px}
th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06);vertical-align:top}
.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:4px 0}
</style></head><body>
<h1>sonora 1.3 · batch 2, round 2</h1>
<nav><a href="#monolith">monolith</a><a href="#meadow">meadow</a><a href="#gates">gates</a></nav>
<h2 id="monolith">Monolith</h2>${monolithHtml}
<h2 id="meadow">Meadow</h2>${meadowHtml}
<h2 id="gates">Gates</h2><p>Sync (house-124), flicker (dense-128), frame-rate independence (60 / 120 / 165 fps), frame cost (median of 3, 1080p) and the smoke test; Ink Glow as the unchanged control.</p>${gatesHtml}
<p class="ask">For this round: Monolith and Meadow (keep / change); for Meadow, which Camera move and Wave sources defaults you prefer. Then batch 3: Ferro, Fibre and the quality presets.</p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
