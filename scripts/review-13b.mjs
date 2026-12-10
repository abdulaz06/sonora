// 1.3 Batch 1 review page: verify/review-1.3b/index.html (local only: it holds real-song clips).
//   node scripts/review-13b.mjs
// Echo's restored moves and floor work, the glowing echoes, the camera director, Horizon and Nebula rebuilt.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3b', E = 'verify/echo-1.3';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const copy = (from, to) => { if (existsSync(from)) { copyFileSync(from, join(OUT, to)); return to; } return null; };
const video = (id, note = '') => existsSync(join(OUT, `${id}-clip.mp4`))
  ? `<div class="media"><video src="${id}-clip.mp4" controls preload="none" poster="${id}-frame.jpg"></video>${existsSync(join(OUT, `${id}-916.jpg`)) ? `<img class="p916" src="${id}-916.jpg" alt="9:16">` : ''}</div>${note ? `<p class="note">${note}</p>` : ''}`
  : `<p class="miss">${id}: clip pending</p>`;

// ── Echo ──
const build = json(join(E, 'build.json'));
const before = json(join(E, 'build.r1.json'));
const names = (b, k) => new Set((b?.[k] ?? []).map((x) => x.name));
const back = [...names(build, 'private')].filter((n) => !names(before, 'private').has(n)).sort();
const floorMoves = (build?.candidates ?? []).filter((c) => c.floor && (names(build, 'open').has(c.name) || names(build, 'private').has(c.name)));
const rejected = build?.rejectedMixamo ?? [];
const tt = read(join(E, 'tt13.log')).split(/[\r\n]+/).filter((l) => l.trim() && !/^\d+\/\d+ \(/.test(l)).join('\n');
const variety = json(join(OUT, 'variety.json'));
const varietyPriv = json(join(OUT, 'variety-private.json'));
const vt = (v, label) => v ? `<h4>${label}</h4><table><tr><th>test track</th><th>set</th><th>changes</th><th>distinct (ignoring mirrors)</th><th>most of one move</th><th>shortest repeat gap</th></tr>
${v.results.map((r) => `<tr><td>${r.track}</td><td>${r.mode}</td><td>${r.changes}</td><td>${r.distinct} (${r.distinctBase})</td><td>${r.maxRepeat}×</td><td>${r.shortestGap ?? '—'} s</td></tr>`).join('')}</table>
<p>Gate (≥ ${v.gate.distinct} distinct in 3 minutes, no move more than ${v.gate.maxRepeat}×): <b class="${v.pass ? 'pass' : 'fail'}">${v.pass ? 'PASS' : 'FAIL'}</b></p>` : `<p class="miss">${label}: pending</p>`;

const echoHtml = `<h3>Mixamo moves back (${back.length})</h3>
<p>Every Mixamo move rejected only as "goofy" is back (the goofy score now only screens the open datasets). The private set: ${before?.private?.length ?? '?'} → ${build?.private?.length ?? '?'} moves (${2 * (build?.private?.length ?? 0)} with mirrors).</p>
<p class="note">${back.map(esc).join(', ')}</p>
<h3>Floor work</h3>
<p>A phrase may now go down to the floor: each stretch down at most 2 s, the floor at most 35% of the phrase, standing for its first and last beat. Joins only ever happen standing (the floor beats are marked in the move file and the planner skips them). The chooser only picks a floor move when the music has some energy, never in a breakdown, and then not again for 75 s, so the dancer never stays down or keeps going back.</p>
<table><tr><th>move</th><th>set</th><th>floor share</th><th>longest stretch down</th></tr>${floorMoves.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.src === 'mixamo' ? 'private' : 'open'}</td><td>${(c.floor.share * 100).toFixed(0)}%</td><td>${c.floor.longest.toFixed(2)} s</td></tr>`).join('')}</table>
<p class="note">The CMU breakdance from 1.2.1 (90_28) stays out: it goes down for over 3 s and inverts, past the limits. Of the breakdance moves you picked on Mixamo, Brooklyn Uprock is in with its dips; the Bboy and Breakdance Uprocks are in as standing moves (their floor stretches ran past the limits, so the standing phrases were kept).</p>
${video('echo-floor', 'Echo Glow, only the floor moves (a review switch, <code>?echoFloor</code>), changing move every 5 s on a real song (SAM WAITIN, "Aftermath", around its drop). In the app a floor move comes at most once every 75 s.')}
<h3>Still rejected (${rejected.length}): for drift or standing still, not for taste</h3><table>${rejected.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.why.join('; '))}</td></tr>`).join('')}</table>
<h3>Transitions (every move into every other, four tempos)</h3><pre>${esc(tt)}</pre>
<h3>Variety</h3>${vt(variety, 'Open set (web + desktop)')}${vt(varietyPriv, 'Desktop set (open + private)')}
<h3>Silk and Smoke: glowing echoes</h3>
<p>The time echoes and the in-sync dancers are now soft bodies of light: no joints, no bone segments. Each limb glows brightest along its middle and fades out softly, with a fuller torso and head; overlapping limbs blend with MAX instead of adding up, so the joints never turn into bright dots.</p>
${video('echo-silk', 'Echo Silk on Bicycle Ride, "I Think She Likes It" (build → drop: the echoes fan out).')}
${video('echo-smoke', 'Echo Smoke on SILVER BULLET, "Nobody Else" (build → drop).')}`;

// ── Camera director ──
const directorHtml = `<p>New for every style (<code>src/styles/shared/director.ts</code>): a style gives a set of looping shots and the director plays them like a camera operator. It holds a shot for 10 to 22 s (shorter when the music is busy), then blends into the next over about 5 s with both still moving. The camera travels round the subject, never through it, and the aim and lens ease across. A drop cuts quickly (2 s) to a "hero" shot; calm parts prefer calm shots; kicks add a small lens punch. Horizon and Nebula use it now; Ferro, Monolith, Meadow and Fibre get theirs in the next batches, and Voyage's cameras come closer then too.</p>`;

// ── Horizon ──
const HZ_SHOTS = [['orbit', 'a slow orbit just above the disk: the far side arches over the hole'], ['ring-skim', 'riding just above the disk round its orbit, looking ahead along it'],
  ['photon-dive', 'falling in toward the photon ring and pulling back out (hero)'], ['top-down', 'from above: the disk a spiral, turning'],
  ['edge-close', 'edge-on and close: the disk a blade of light, the far side a huge arc (hero)'], ['slingshot', 'an eccentric orbit: slow and far, then whipping past the hole (hero)']];
const strip = (prefix, shots) => `<div class="grid">${shots.map(([s, d]) => `<figure>${existsSync(join(OUT, `${prefix}-${s}.jpg`)) ? `<img src="${prefix}-${s}.jpg" alt="${s}">` : '<p class="miss">pending</p>'}<figcaption><b>${s}</b>: ${esc(d)}</figcaption></figure>`).join('')}</div>`;
const costs = json(join(OUT, 'cost.json')) ?? {};
const costRow = (combo) => `<table><tr><th>frame cost, 1920×1080 (step + GPU)</th>${['low', 'medium', 'high'].map((q) => `<td>${q}: ${costs[`${combo} ${q}`] !== undefined ? `<span class="${costs[`${combo} ${q}`] <= 16.7 ? 'pass' : 'fail'}">${costs[`${combo} ${q}`].toFixed(2)} ms</span>` : '—'}</td>`).join('')}</tr></table>`;
const horizonHtml = `<p>Rebuilt from scratch: every pixel's light ray is now traced step by step through the hole's curved space (the real Schwarzschild light paths), so the cameras can go right up close and the distortion stays correct: the far side of the disk bends over the top and under the bottom, secondary images ring the shadow, the stars and Milky Way (ESO's panorama, a real photo) smear into an Einstein ring. The disk: hotter inside, one side Doppler-brightened and the other dimmed, fine streaky turbulence that shears with the orbits, clumps and dark lanes, with detail sharpened to the pixel.</p>
<ul><li>kicks → the photon ring flares and a brightness wave runs out through the disk</li><li>bass → disk heat</li><li>hats → hot clumps fall in, spiralling faster as they go</li><li>build → the disk spins faster and brighter; drop → jets fire from the poles (lensed like everything else) and the camera cuts to a hero shot</li><li>breakdown → the disk cools, calm shots</li></ul>
${video('cosmos-horizon', 'SAM WAITIN, "Aftermath" (into the drop at 40 s), 1080p High, directed: the shots blend into each other.')}
<h3>The six shots (each loops; the director blends between them)</h3>${strip('hz', HZ_SHOTS)}
${costRow('cosmos:horizon:flat')}`;

// ── Nebula ──
const NB_SHOTS = [['fly-in', 'a slow dolly from the whole view deep into the gas and back'], ['drift', 'across the face: near gas slides past the far'], ['crane', 'low, looking up the gas'], ['skim', 'fast and close over the gas (hero)'], ['orbit', 'swinging round a feature to show its depth (hero)']];
for (const s of ['cliffs', 'tarantula', 'pillars']) { copy(`verify/cosmos/neb-${s}-sheet.jpg`, `neb-${s}-sheet.jpg`); }
const nebulaHtml = `<p>Rebuilt from scratch, nothing like Ink any more: three real telescope images, each split offline into the gas with the stars taken out, a depth map, and the stars themselves. The gas becomes a 3D surface the camera flies into; the stars sit in 3D in front of and inside it (real parallax), each drawn with its telescope's diffraction spikes (Webb's six plus two, Hubble's four).</p>
<ul><li>bass → lights the red emission (the image's red channel); mids → the green; hats → the blue, and the stars twinkle</li>
<li>kicks → a protostar ignites in the dust: a flare with long spikes</li><li>strong kicks → a shock front: a shell expands through the gas from a star, a bright rim that ripples the surface as it passes</li>
<li>snares → Herbig-Haro jets: a young star fires twin beams</li><li>build → the camera flies faster, the gas brightens; drop → a light echo sweeps out from the brightest star; breakdown → the gas dims, the dust darkens</li>
<li>scenes change every ~2 minutes (or on a late breakdown) through a short dip</li></ul>
${video('cosmos-nebula', 'SILVER BULLET, "Nobody Else" (build → drop at 40 s), 1080p High, directed.')}
${['cliffs', 'tarantula', 'pillars'].map((s) => `<h3>${{ cliffs: 'Webb: the Cosmic Cliffs in Carina', tarantula: 'Webb: the Tarantula Nebula', pillars: 'Hubble: the Pillars of Creation' }[s]}</h3>${strip(`nb-${s}`, NB_SHOTS)}
<details><summary>How it was split (original · gas without stars · depth · star mask)</summary><img class="sheet" src="neb-${s}-sheet.jpg" alt=""></details>`).join('')}
${costRow('cosmos:nebula:flat')}`;

const gates = read(join(OUT, 'gates.html'));
const summary = read(join(OUT, 'summary.html'));
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · batch 1</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1500px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}h4{font-size:13px;margin:18px 0 6px;color:rgba(236,231,223,.75)}.media{display:flex;gap:16px;align-items:flex-start;margin-top:10px}
video{width:1100px;max-width:74vw;background:#000}.p916{height:620px}.sheet{width:100%}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0}figure img{width:100%;display:block}figcaption{font-size:12px;color:rgba(236,231,223,.7);margin-top:4px}
table{border-collapse:collapse;margin-top:8px;font-size:12px}th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}
td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06)}.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:2px 0}summary{cursor:pointer;color:rgba(236,231,223,.75);margin-top:8px}
</style></head><body>
<h1>sonora 1.3 · batch 1</h1>
<nav><a href="#summary">summary</a><a href="#echo">echo</a><a href="#director">cameras</a><a href="#horizon">horizon</a><a href="#nebula">nebula</a><a href="#gates">gates</a><a href="#next">next</a></nav>
<h2 id="summary">summary</h2>${summary}
<h2 id="echo">Echo</h2>${echoHtml}
<h2 id="director">The camera director</h2>${directorHtml}
<h2 id="horizon">Cosmos · Horizon</h2>${horizonHtml}
<h2 id="nebula">Cosmos · Nebula</h2>${nebulaHtml}
<h2 id="gates">Gates</h2>${gates}
<h2 id="next">Next</h2><p>Batch 2: Monolith (the fast rolling descent through a kitbashed megastructure, D115) and Meadow (the photo-real breathing illusion). Batch 3: Ferro (more reactive elements, a bigger world, HD textures, cameras), Fibre (the smoke-mass reel as its own style), quality presets beyond Low / Medium / High / Auto.</p>
<p class="ask">For this batch: keep / change, per item (Echo moves, floor work, glowing echoes, Horizon, Nebula, the cameras).</p>
<h2 id="sources">Image credits (ASSETS.md)</h2><pre>${esc(read('ASSETS.md').split('## Cosmos imagery, 1.3')[1] ?? '')}</pre>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
