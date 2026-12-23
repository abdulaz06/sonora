#!/usr/bin/env node
/** Oculus plan (1.3): builds verify/oculus-plan/index.html from the stills, the spike's shots and cost.json. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const D = 'verify/oculus-plan', J = (f) => (existsSync(`${D}/${f}`) ? JSON.parse(readFileSync(`${D}/${f}`, 'utf8')) : {});
const stats = J('stats.json'), cost = J('cost.json');
const S = [
  ['oculus', 'Oculus', 'A drum 48 m across under a dome that steps in, ring by ring, to one round opening.', 'One shaft of sun. Its disc crawls over the far wall, the steps and the water.', 'Build: the opening narrows and the shaft tightens. Drop: it opens wide and light floods the pool. Snare: a flash through one niche door.', 'From the water’s edge, looking up; a slow circle of the pool; low across the water at the sun’s disc.'],
  ['cross', 'Cross', 'A nave with deep bays. The end wall is four slabs that don’t touch.', 'The gap between the slabs. Low sun comes through it and runs down the hall towards you; the water finishes the figure.', 'Build: the slabs slide closer. Drop: they part. Snare: the horizontal cut alone.', 'Standing on the steps, still; a slow walk down the side ledge; low, along the reflection.'],
  ['baths', 'Baths', 'Stone blocks as big as houses, standing in still water under a low roof.', 'Narrow slits in the roof. Each throws one blade that slashes down a block.', 'Build: the blades steepen. Kick: they swell. Snare: the slit over the open water. Drop: every slit opens.', 'On the ledge, two blocks in view; drifting past a corner as the next blade appears; close on lit stone.'],
  ['atrium', 'Atrium', 'A hall 78 m long: terraces on one side, one sheer wall on the other, a stair the width of the room at the end.', 'One long cut in the roof. Its light hits the water and is thrown back up the wall as slow ripples of light.', 'Bass: the ripples swell. Build: the cut narrows. Drop: the wall fills with moving light. Snare: the tall doorway at the end.', 'From the terrace side, across the hall; the ripple wall, close; the stair and door from the island.'],
  ['portals', 'Portals', 'My own. Five half-round arches, one behind another, in water that turns each one into a full circle.', 'A cut in the roof before each wall washes its face. The first arch stays black: a frame.', 'Build: the walls go dark from the front, one by one. Drop: they light in a wave, near to far. Snare: one wall.', 'On the axis, still, so the circles hold; a slow walk through the arches; from one side, looking back.'],
  ['stair', 'Stair', 'My own. A flight of 88 steps between two sheer walls, up to one tall door.', 'The door. Sun skims down the flight and catches the edge of every step.', 'Build: the door slab slides in, the light narrows to a line. Drop: it opens. Kick: the light runs down the steps.', 'At the foot, looking up; climbing, a step at a time; from the top, back down the light.'],
];
const row = (q) => S.map(([id]) => { const c = cost[id] ?? {}; return `<td>${c[`${q} 1920x1080`]?.toFixed(2) ?? '–'}</td><td>${c[`${q} 2560x1600`]?.toFixed(2) ?? '–'}</td>`; }).join('');
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Oculus: the plan</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#0b0b0a;color:#d8d5cd;font:16px/1.55 system-ui,"Segoe UI",sans-serif}
main{max-width:1240px;margin:0 auto;padding:56px 24px 96px}h1{font-size:44px;font-weight:600;letter-spacing:-.02em;margin:0 0 8px;color:#f3f0e8}h2{font-size:26px;font-weight:600;margin:72px 0 6px;color:#f3f0e8}h3{font-size:15px;font-weight:600;margin:0 0 4px;color:#f3f0e8}
p{max-width:70ch;margin:0 0 12px}.dim{color:#96928a}figure{margin:0}img{display:block;width:100%;background:#000}figcaption{font-size:13px;color:#96928a;padding:6px 0 0}
.pics{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,calc((100% - 24px)*.2215));gap:12px;margin:16px 0 12px}.live{display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:24px;align-items:end;margin:0 0 20px}
.live figure:last-child{width:160px}.notes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;font-size:15px}.notes p{margin:0}
table{border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;width:100%}th,td{text-align:right;padding:7px 8px;border-bottom:1px solid #262521}th{color:#96928a;font-weight:500}th:first-child,td:first-child{text-align:left}.wrap{overflow-x:auto}
ul{padding-left:20px;max-width:74ch}li{margin:0 0 7px}.two{display:grid;grid-template-columns:1fr 1fr;gap:40px}@media(max-width:800px){.pics,.live,.notes,.two{grid-template-columns:minmax(0,1fr)}h1{font-size:34px}}
</style><main>
<h1>Oculus: the plan</h1>
<p>You are always standing in one closed concrete room, at eye height, and light is coming in. Six rooms, each with one opening that explains itself.</p>
<p class="dim">The large pictures are the blockouts: grey concrete, light traced ray by ray. Under each is the same room drawn in real time on this PC by the method I propose, with Monolith’s scanned concrete. That one is a quick test, not the style: no palette, no music, blotchy bounce light.</p>
${S.map(([id, n, what, light, music, cam]) => `<h2>${n}</h2><p>${what}</p>
<div class="pics"><figure><img src="${id}-wide.jpg" alt="${n}, blockout, 16:9"><figcaption>Blockout. ${stats[`${id}-wide`]?.black ?? '–'}% of the frame is black, ${stats[`${id}-wide`]?.clipped ?? '–'}% clipped (the opening itself).</figcaption></figure><figure><img src="${id}-tall.jpg" alt="${n}, blockout, 9:16"><figcaption>9:16</figcaption></figure></div>
<div class="live"><figure><img src="${id}-live.jpg" alt="${n} in real time"><figcaption>Real-time test, High, 1080p.</figcaption></figure><figure><img src="${id}-wide.jpg" alt=""><figcaption>One-second test: does it still read this small?</figcaption></figure></div>
<div class="notes"><div><h3>Light</h3><p>${light}</p></div><div><h3>Music</h3><p>${music}</p></div><div><h3>Camera</h3><p>${cam}</p></div></div>`).join('')}
<h2>How it is drawn</h2>
<ul>
<li><b>Real rooms, not a fractal or a field of boxes.</b> Each is a closed mesh with thick walls, so light can only come through its openings, and edges are clean.</li>
<li><b>Bounce light is traced ahead of time</b> and stored as one number per point. The rooms are grey, so the colour is live: palettes, album colours and custom hue tint only the light, and can never stain the concrete.</li>
<li><b>The sun is live:</b> it moves, narrows and swells with the music, with real shadows.</li>
<li><b>Haze exists only inside a beam.</b> Each opening’s beam is an exact shape; outside it, nothing is added, so shadow air stays black.</li>
<li><b>The water is the room drawn a second time from below,</b> so reflections are exact at any angle. Ripples only bend it. The light it throws on walls uses the same ripples.</li>
<li><b>Tone:</b> its own film curve with a tight shoulder, so a drop gets bigger, not whiter.</li>
</ul>
<h2>Cost</h2>
<p>Milliseconds a frame on this PC, with the app’s own bloom and grain. Timed on the mesh the style will use: big faces with the light in a map. The music analysis, the snare’s second light and moving slabs come on top.</p>
<div class="wrap"><table><tr><th></th>${S.map(([, n]) => `<th colspan="2">${n}</th>`).join('')}</tr><tr><th></th>${S.map(() => '<th>1080p</th><th>1600p</th>').join('')}</tr>
<tr><td>High</td>${row('high')}</tr><tr><td>Medium</td>${row('medium')}</tr><tr><td>Low</td>${row('low')}</tr></table></div>
<p class="dim" style="margin-top:12px">Limits: High 6 ms at 1080p. Medium 2.0 ms at 1080p, 2.5 ms at 1600p. 1600p is 2560×1600.</p>
<h2>What I already want better</h2>
<ul><li>The shadows in Atrium, Cross and Stair are dark grey, not black yet. In the style, calm parts should be at least a third black.</li><li>In the real-time test the glow eats the corners of Stair’s door. It will be tighter.</li><li>The bounce light in the test is blotchy because it is stored at the corners of the mesh. Light maps fix that.</li></ul>
<h2>What stays from Monolith, what goes</h2>
<div class="two"><div><h3>Stays</h3><ul><li>The scanned concrete and its build script</li><li>Palette strength, in the Colour section</li><li>The scene picker hooks and runtime thumbnails</li><li>The shader lessons (one program per quality, no mixed literals)</li></ul></div><div><h3>Goes</h3><ul><li>The lattice, the ray march and the rails</li><li>The strip lights and the glow at the end of every shaft</li><li>The fog, the motion blur and the chase</li><li>The style itself, its picker entry and scripts</li></ul></div></div>
<h2>Your call</h2>
<p>Go, or change a room. I recommend all six: Portals and Stair read as fast as Oculus. If one has to go, drop Baths: it takes the longest to read.</p>
</main></html>`;
writeFileSync(`${D}/index.html`, html);
console.log(`${D}/index.html`);
