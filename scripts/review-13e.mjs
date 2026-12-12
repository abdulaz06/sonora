// 1.3 Batch 2 review page: verify/review-1.3e/index.html (local only: it holds real-song clips).
//   scripts/review-13e.sh && scripts/gates-13e.sh && node scripts/review-13e.mjs
// Monolith (the megastructure descent, rebuilt) and Meadow (a real photo that breathes, rebuilt).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3e', ST = 'strips', GATES = 'verify/gates-1.3/batch2/gates.log';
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
const SHOTS = [['plummet', 'Plummet (hero): straight down the middle, looking down the shaft'], ['skim', 'Wall skim: close along one wall, the kitbash streaming past'],
  ['corkscrew', 'Corkscrew (hero): spiralling down, rolling'], ['look-up', 'Look up (calm): falling backwards, the light above'],
  ['corner', 'Corner: tucked into a corner, two walls converging'], ['weave', 'Weave (hero): swinging between the beams'], ['gaze', 'Gaze (calm): a slow fall, looking out through an opening']];
const monolithHtml = `<p>Rebuilt to the reference (D119): a fast fall down an endless shaft through a kitbashed megastructure. Thousands of slabs, fins, ribs, pipes, beams, cantilevers and window panels on four walls; the sun comes in sideways through openings and cuts across the shaft as hard light shafts in the haze.</p>
<ul>
<li><b>Light:</b> real-time PBR (metal and concrete; every box edge bevelled so its rims catch the light), shadows from the sun, ambient occlusion, and the haze ray-marched through the sun's shadow map, so the shafts are striped by the fins and beams in their way.</li>
<li><b>Speed:</b> camera motion blur from depth, a fixed shutter: lit edges stream into streaks, the same at any frame rate.</li>
<li><b>Music:</b> kicks lunge the fall and send a wave of light down the strip lights and windows, and some panels punch out; snares flare the sun shafts; hats flicker the windows; bass thickens the haze; mids make the panels breathe; a build speeds the fall and rolls more; the drop parts the walls into a vast hall and the light blazes; calm parts slow down and look up.</li>
<li><b>Cameras:</b> seven shots, each a scene in the picker (key <b>N</b>); Auto moves between them with the music, three of them heroes for the big moments.</li>
<li><b>Palette strength</b> (Colour settings): how much your palette colours the sun, windows and strips; all the way down: cream sunlight, warm windows, cool strips. 35% by default.</li>
</ul>
${video('monolith-ride', 'SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, directed with Auto on.')}
<h3>Every shot on its own (pinned)</h3>
${SHOTS.map(([s, t]) => `<p><b>${esc(t)}</b></p>${img(`${ST}/mono-${s}-strip.jpg`, s)}<p class="note">One frame every 2 s from 28 s to 44 s (the drop at 40 s). <a href="${ST}/mono-${s}-clip.mp4">clip</a> (720p Medium).</p>`).join('')}
<h3>Palette strength</h3>
<div class="grid">${[['0', '0%: natural'], ['0.35', '35% (default)'], ['1', '100%']].map(([p, t]) => `<figure>${img(`${ST}/mono-pal-${p}-frame.jpg`, t)}<figcaption>${t} (palette 3, Corkscrew)</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'monolith')}</table>`;

// ── Meadow ──
const PLACES = [['dandelion', 'Dandelions'], ['poppy', 'Poppies'], ['sunset', 'Evening meadow'], ['wildflower', 'Wildflowers'], ['hillside', 'Yellow hillside']];
const meadowHtml = `<p>Rebuilt to the reference (D119): a real photograph of a meadow that breathes. Rings of travelling waves run out through the grass from a point in the field, so every blade leans out and springs back as a ring passes and the field moves like water. The camera stays nearly still, as the illusion needs: a slow drift with a little parallax, pushing in through a build.</p>
<ul>
<li><b>How it moves:</b> the field is treated as the ground seen from the camera, so a ring on the ground is an ellipse on screen that flattens into the distance, and near grass moves more than far grass. Flower heads and blade tips move most, the shade under them less (a height map made from each photo). The lean shades the grass the way it would in the sun, and a ring of flattened grass round the centre is darker and cooler, as in the reference. Sky and trees stay still.</li>
<li><b>Music:</b> kicks send a ring of grass bursting out from the centre and lift the light in the shade (a gust of sun); bass deepens the slow breathing rings; mids are the wind, gusts sweeping across the field as a travelling sheen; hats make flower heads and seeds glint; snares a sideways gust; a build raises the wind, turns the light golden and pushes in; the drop sends one great ring and brings full sun; calm parts still the air and let clouds drift over.</li>
<li><b>Seeds and pollen</b> drift in the air with the wind, thrown up as each ring passes; near ones out of focus. Quiet in calm parts, more of them at a drop.</li>
<li><b>Places:</b> five photos, each a scene in the picker; Auto moves on after about 48 s, at a drop or breakdown when one comes, with a 2.5 s cross-fade. Photos from Wikimedia Commons (CC0, CC BY 2.0 / 4.0), credited in ASSETS.md.</li>
<li><b>Palette strength</b> (Colour settings): how much your palette tones the photo (its shadows toward your base colour, its lights toward your highlight). 20% by default; 0% is the photo as taken.</li>
</ul>
${video('meadow-ride', 'SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, Auto on (Dandelions).')}
<h3>The breathing, measured</h3>
<figure>${img(`${ST}/mead-kymo.png`, 'kymograph')}<figcaption>One row of the screen through the rings' centre, stacked down the page over 10 s (Dandelions, SAM WAITIN, "Aftermath"): the columns sway out and back in waves, mirrored either side of the centre, as in the reference's kymograph.</figcaption></figure>
<h3>Every place on its own (pinned)</h3>
${PLACES.map(([s, t]) => `<p><b>${t}</b></p>${img(`${ST}/mead-${s}-strip.jpg`, s)}<p class="note">One frame every 2 s from 28 s to 44 s (the drop at 40 s). <a href="${ST}/mead-${s}-clip.mp4">clip</a> (720p Medium).</p>`).join('')}
<h3>Palette strength</h3>
<div class="grid">${[['0', '0%: the photo as taken'], ['0.2', '20% (default)'], ['1', '100%']].map(([p, t]) => `<figure>${img(`${ST}/mead-pal-${p}-frame.jpg`, t)}<figcaption>${t} (palette 3, Evening meadow)</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'meadow')}</table>`;

const gatesHtml = log ? `<pre>${esc(log)}</pre>` : '<p class="miss">pending</p>';
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · batch 2</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1600px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}.media{margin-top:10px}video{width:1100px;max-width:90vw;background:#000}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0}figure img{width:100%;display:block}
figcaption{font-size:12px;color:rgba(236,231,223,.7);margin-top:4px}table{border-collapse:collapse;margin-top:8px;font-size:12px}
th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06);vertical-align:top}
.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:4px 0}
</style></head><body>
<h1>sonora 1.3 · batch 2</h1>
<nav><a href="#monolith">monolith</a><a href="#meadow">meadow</a><a href="#gates">gates</a></nav>
<h2 id="monolith">Monolith</h2>${monolithHtml}
<h2 id="meadow">Meadow</h2>${meadowHtml}
<h2 id="gates">Gates</h2><p>Sync (house-124), flicker (dense-128), frame-rate independence (60 / 120 / 165 fps), frame cost (median of 3, 1080p) and the smoke test; Ink Glow as the unchanged control.</p>${gatesHtml}
<p class="ask">For this batch: Monolith and Meadow (keep / change). Then batch 3: Ferro, Fibre and the quality presets.</p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
