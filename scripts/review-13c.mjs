// 1.3 Batch 1, round 2 review page: verify/review-1.3c/index.html (local only: it holds real-song clips).
//   node scripts/review-13c.mjs
// Echo (glow per look, Silk's see-through dancers and drift, Smoke and Trace out), Nebula's two volume versions side
// by side, Horizon's changes.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3c', ST = 'strips';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const video = (id, note = '', cls = '') => existsSync(join(OUT, `${id}-clip.mp4`))
  ? `<div class="media ${cls}"><video src="${id}-clip.mp4" controls preload="none" poster="${id}-frame.jpg"></video></div>${note ? `<p class="note">${note}</p>` : ''}`
  : `<p class="miss">${id}: clip pending</p>`;
const img = (f, alt) => existsSync(join(OUT, f)) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : '<p class="miss">pending</p>';
const costs = json(join(OUT, 'cost.json')) ?? {};
const costRow = (label, key) => `<tr><th>${label}</th>${['low', 'medium', 'high'].map((q) => `<td>${q}: ${costs[`${key} ${q}`] !== undefined ? `<span class="${costs[`${key} ${q}`] <= 16.7 ? 'pass' : 'fail'}">${costs[`${key} ${q}`].toFixed(2)} ms</span>` : '—'}</td>`).join('')}</tr>`;

// ── Echo ──
const echoHtml = `<h3>Glow per look</h3>
<p>The glow slider now remembers a value for each of Echo's looks (and every other style's looks). Visor and Mask start at 115%, the others at 100%; Reset goes back to the look's own default. A glow you'd already set on a style carries over to all its looks once, so nothing you set is lost.</p>
<h3>Silk: see-through dancers</h3>
<p>The split dancers (the time echoes, the in-sync dancers, the drop fan) are now light figures like Echo Glow's: a wide soft halo along each limb, the spine and the head, plus a soft inner line, with no joints or bones drawn. Each dancer is drawn on its own (overlapping limbs inside one dancer never brighten), then the dancers are added together, so they glow through each other instead of stacking into solid outlines. On the main dancer the echoes stay faint, so they never cover its particles.</p>
<h3>Silk: particles</h3>
<p>The particles are bigger and crisper, drawn on top of the glow (the particles carry the dancer; the glow sits under them). The drift you liked in Smoke is now in Silk, kept small: on each beat a few particles come loose, float round the dancer on a slow swirl and get pulled back to their place; a drop lets about a third of them go for a moment.</p>
${video('echo-silk', 'Echo Silk on Bicycle Ride, "I Think She Likes It" (into the drop at about 12 s: the dancers fan out), 1080p High, desktop set.')}
<h3>Smoke and Trace</h3>
<p>Smoke is gone. Trace is gone from 1.3 builds (the released 1.2.2 keeps it until 1.3 ships); a saved Trace opens as Glow. Echo's looks in 1.3: Glow, Visor, Mask, Silk.</p>`;

// ── Nebula ──
const MODES = [['web', 'Web: gas as ~1.2 million points'], ['fog', 'Fog: gas as a ray-marched volume']];
const SCENES = [['cliffs', 'Webb: the Cosmic Cliffs'], ['tarantula', 'Webb: the Tarantula'], ['pillars', 'Hubble: the Pillars of Creation']];
const NB_SHOTS = ['fly-in', 'dive', 'orbit'];
const nebulaHtml = `<p>Rebuilt again, both ways you asked to compare. Shared by both versions:</p>
<ul>
<li><b>Scale:</b> the nebula is now a volume three times bigger, with a deep field of 20,000 stars behind and round it, a faint far glow where the gas thins, and the image's own stars placed through the gas. The cameras fly inside the gas: a dolly in from outside, a drift through the near strands, a dive straight through and out the far side, an orbit round a feature, a low skim.</li>
<li><b>Never a block or terrain:</b> there's no surface any more. The gas follows the image's depth map, but each bit of it has its own depth spread (thicker where the cloud is brighter), so there are no hills.</li>
<li><b>Local hits:</b> every kick lights a protostar somewhere in view, and the gas round it bursts outward toward the camera, then settles back. Every snare fires twin jets from a young star, with a small burst at its foot. A drop sets off four bursts across the view, and a light echo sweeps out from the brightest star. There's no full-screen wave any more.</li>
<li><b>More reactive:</b> bass, mids and hats light the red, green and blue gas; the mids and a build speed up the flow; hats make sparks in the gas twinkle; a breakdown slows and dims it.</li>
</ul>
<table><tr><th></th><th>Web</th><th>Fog</th></tr>
<tr><th>gas</th><td>~1.2M points sampled from the image: dense along its bright ridges (the strands), sparse in the voids</td><td>a glowing fog ray marched through the volume, cut into strands and voids by flowing ridged noise</td></tr>
<tr><th>flow</th><td>each point streams along a slow swirling flow, fades and comes back: up close you see it move</td><td>the whole fog warps slowly, and the strands drift through it</td></tr>
<tr><th>hits</th><td>points blown outward, a bright shell</td><td>the fog pushed outward, its rim lit</td></tr>
<tr><th>look</th><td>sharper, sparkly, more graphic, more contrast</td><td>softer, more like the photos, smoky</td></tr>
${costRow('frame cost, 1080p (web)', 'nebula-web')}${costRow('frame cost, 1080p (fog)', 'nebula-fog')}</table>
<div class="pair">${MODES.map(([m, label]) => `<div><h3>${label}</h3>${video(`cosmos-nebula-${m}`, `SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, directed.`, 'half')}</div>`).join('')}</div>
${SCENES.map(([s, title]) => `<h3>${title}</h3><table class="shots"><tr><th></th>${NB_SHOTS.map((sh) => `<th>${sh}</th>`).join('')}</tr>${MODES.map(([m]) => `<tr><th>${m}</th>${NB_SHOTS.map((sh) => `<td>${img(`${ST}/nb-${m}-${s}-${sh}-frame.jpg`, `${m} ${s} ${sh}`)}</td>`).join('')}</tr>`).join('')}</table>`).join('')}
<p class="ask">Which one ships (web, fog, or one as a third look)? Once you pick, I tune that one (colours, density, cost) and drop the other.</p>`;

// ── Horizon ──
const HZ = [['orbit', 'a slow orbit just above the disk, closer than before'], ['ring-skim', 'riding just above the disk'], ['photon-dive', 'falling toward the photon ring and out (hero)'],
  ['top-down', 'now 30° up (not overhead), rarer and shorter'], ['edge-close', 'edge-on and close (hero)'], ['slingshot', 'an eccentric orbit whipping past (hero)']];
const horizonHtml = `<ul>
<li><b>Top-down:</b> now about 30° above the disk instead of nearly overhead, so the disk reads in 3D. It's held for 6 to 9 s (was 12 to 18), it's no longer one of the calm shots (breakdowns used to pick it a lot), and it's chosen less than half as often as the others.</li>
<li><b>Scale:</b> the disk is about 45% bigger, a faint dusty halo carries on past it to nearly three times its old size, and the cameras sit closer, so the disk fills and overflows the frame.</li>
<li><b>Sky blended into the scene:</b> a layer of dust now hangs round the hole between the disk and the stars, lit by the disk and turning slowly with it (faster further in). It's bent by the lens like everything else, so the sky moves behind real 3D material and never reads as a flat picture.</li>
<li><b>Rings alive, more glow:</b> the fine ringlets ripple inward all the time, the dark lanes drift slowly, and two spiral density waves turn through the disk. The glow above and below the disk is about 1.7× stronger and thicker, and pulses with the kicks, with more bloom on top.</li>
<li><b>The bright beam (jets):</b> no longer a hard line. Each jet is a soft cone that widens with height, a bright core inside a broad sheath, with knots spiralling out. It fades in from the poles and out with height, and its axis precesses slowly. It's still lensed round the hole. It's quite subtle now; say if you want it stronger.</li>
<li><b>Star tint:</b> the sky's stars lean 20% toward the palette (its primary and highlight).</li>
</ul>
${video('cosmos-horizon', 'SAM WAITIN, "Aftermath" (into the drop at 40 s: jets on; the clip starts at 30 s), 1080p High, directed.')}
<h3>The shots</h3><div class="grid">${HZ.map(([s, d]) => `<figure>${img(`${ST}/hz-${s}-frame.jpg`, s)}<figcaption><b>${s}</b>: ${esc(d)}</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'horizon')}</table><p class="note">Twice batch 1's cost at High (5.5 ms then): the dust layer and the halo's finer steps near the disk. Still inside 60 fps at High here; it's the first place to optimise once you're happy with the look.</p>`;

const gates = read(join(OUT, 'gates.html'));
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · batch 1, round 2</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1600px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}.media{margin-top:10px}video{width:1100px;max-width:90vw;background:#000}.half video{width:100%;max-width:none}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0}figure img{width:100%;display:block}
figcaption{font-size:12px;color:rgba(236,231,223,.7);margin-top:4px}table{border-collapse:collapse;margin-top:8px;font-size:12px}
th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06);vertical-align:top}
.shots td{width:32%}.shots img{width:100%;display:block}.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:4px 0}
</style></head><body>
<h1>sonora 1.3 · batch 1, round 2</h1>
<nav><a href="#echo">echo</a><a href="#nebula">nebula</a><a href="#horizon">horizon</a><a href="#gates">gates</a></nav>
<h2 id="echo">Echo</h2>${echoHtml}
<h2 id="nebula">Cosmos · Nebula: web or fog</h2>${nebulaHtml}
<h2 id="horizon">Cosmos · Horizon</h2>${horizonHtml}
<h2 id="gates">Gates</h2>${gates || '<p class="miss">pending</p>'}
<p class="ask">For this round: Silk (keep / change), Nebula (web or fog), Horizon (keep / change). Then Batch 2: Monolith and Meadow.</p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
