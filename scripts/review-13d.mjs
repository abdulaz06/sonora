// 1.3 Batch 1, round 3 review page: verify/review-1.3d/index.html (local only: it holds real-song clips).
//   scripts/review-13d.sh && node scripts/review-13d.mjs
// Nebula's dragged bursts and its places as scenes (three new), the scene picker and reactive camera, Horizon's
// natural colour, palette slider, Drift and Plunge.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3d', ST = 'strips';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const video = (src, note = '', cls = '') => existsSync(join(OUT, `${src}-clip.mp4`))
  ? `<div class="media ${cls}"><video src="${src}-clip.mp4" controls preload="none" poster="${src}-frame.jpg"></video></div>${note ? `<p class="note">${note}</p>` : ''}`
  : `<p class="miss">${src}: clip pending</p>`;
const img = (f, alt) => existsSync(join(OUT, f)) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : '<p class="miss">pending</p>';
const costs = json(join(OUT, 'cost.json')) ?? {};
const costRow = (label, key) => `<tr><th>${label}</th>${['low', 'medium', 'high'].map((q) => `<td>${q}: ${costs[`${key} ${q}`] !== undefined ? `<span class="${costs[`${key} ${q}`] <= 16.7 ? 'pass' : 'fail'}">${costs[`${key} ${q}`].toFixed(2)} ms</span>` : '—'}</td>`).join('')}</tr>`;

// ── Scene picker and camera ──
const pickerHtml = `<p>A camera button in the bar (between the style switcher and the palette; key <b>N</b>) opens a strip of the look's scenes, each with a thumbnail. It shows for the Cosmos looks only for now, but it's built so any style can offer scenes later.</p>
<ul>
<li><b>Pick a scene:</b> the picture moves from where it is to that scene (Nebula dips through a forward rush into the new place; Horizon glides from the current camera into the new shot, with no cut). With Auto on, the ride carries on from there with the music.</li>
<li><b>Auto</b> (on by default): moves between scenes with the music. Off: stays on the scene you picked, which keeps moving and reacting. Both are remembered per look.</li>
<li><b>Thumbnails</b> are made on your machine when the strip first opens: Nebula's from the place's image, Horizon's traced from the shot itself in your palette. Nothing is stored as a render.</li>
</ul>
<div class="pair"><figure>${img(`${ST}/picker-nebula.jpg`, 'Nebula scene strip')}<figcaption>Nebula: the six places.</figcaption></figure><figure>${img(`${ST}/picker-horizon.jpg`, 'Horizon scene strip')}<figcaption>Horizon: every shot is a scene.</figcaption></figure></div>
<h3>The camera reacts to the song (both Cosmos looks)</h3>
<ul>
<li><b>Pace:</b> the shots' own motion speeds up with energy and a build (up to about 2×) and slows in calm parts (to about 0.55×). It changes on a spring, so the speed eases in and out and never jerks.</li>
<li><b>Build:</b> the camera slowly pushes in and the lens tightens a little: tension.</li>
<li><b>Drop:</b> a surge forward with a wide-angle rush and a partial roll, alternating left and right drop to drop, that springs back; the director also moves to a hero shot.</li>
<li>Kicks still give the small alternating roll and lens punch. All of it is time-based, so the frame rate doesn't change it (checked at 60, 120 and 165 fps).</li>
</ul>`;

// ── Nebula ──
const PLACES = [['cliffs', 'Cosmic Cliffs (Webb)'], ['tarantula', 'Tarantula (Webb)'], ['pillars', 'Pillars of Creation (Hubble)'],
  ['rho', 'Rho Ophiuchi (Webb), new'], ['horsehead', 'Horsehead (Webb), new'], ['lagoon', 'Lagoon (Hubble), new']];
const nebulaHtml = `<h3>Bursts: dragged, not popped</h3>
<ul>
<li>Each hit is now a blast front: the gas is pushed out from the hit by a front that travels outward and slows down (fast at first, easing), so the gas is <i>swept</i> outward with a bright rim where it piles up, rather than a ball that appears and vanishes.</li>
<li>Then it comes back: after about half a second the gas springs back toward where it was, overshoots a little and settles (a damped spring), so you see it travel out and return.</li>
<li>The heat fades over about 0.75 s behind the front (a short flash at the core, a longer glow in the swept gas).</li>
<li><b>Size follows the hit:</b> a soft kick makes a small puff, a hard kick a big blast (radius from about 2.5% to about 12% of the view, curved so strong hits stand out); bass adds to it. Snares are smaller and quicker; a drop sets off big ones.</li>
</ul>
<div class="pair">${['web', 'fog'].map((m) => `<div><h3>${m === 'web' ? 'Nebula Web' : 'Nebula Fog'}</h3>${video(`cosmos-nebula-${m}`, 'SILVER BULLET, "Nobody Else" (build → drop at 40 s; the clip starts at 28 s), 1080p High, directed with Auto on.', 'half')}</div>`).join('')}</div>
<h3>Places as scenes, three new</h3>
<p>The scenes are the places, as you asked; the camera keeps roaming each place on its own. Three new places: <b>Rho Ophiuchi</b> (Webb's first-anniversary image, weic2316a), <b>Horsehead</b> (Webb NIRCam close-up, weic2411a, the head and the sky above it, with one long diffraction spike painted out) and <b>Lagoon</b> (Hubble's 28th-anniversary image, heic1808a). All CC BY 4.0, credited in ASSETS.md. Each goes through the same build as the others: stars taken out of the gas and kept as a star list (with the telescope's own spike pattern), a depth map estimated.</p>
<p>Each place checked on its own below: pinned, both versions, 20 s through the drop. Every place stays filled and reactive through quiet parts and the drop.</p>
${PLACES.map(([s, t]) => `<h3>${t}</h3><table class="shots"><tr><th>web</th><td>${img(`${ST}/place-${s}-web-strip.jpg`, `${s} web`)}</td></tr><tr><th>fog</th><td>${img(`${ST}/place-${s}-fog-strip.jpg`, `${s} fog`)}</td></tr></table><p class="note">One frame every 2 s from 26 s to 44 s. Clips: <a href="${ST}/place-${s}-web-clip.mp4">web</a>, <a href="${ST}/place-${s}-fog-clip.mp4">fog</a> (720p Medium).</p>`).join('')}
<h3>Fixed while checking each place</h3>
<ul>
<li>The Dive shot flew out the back of the cloud and looked into empty space for several seconds, so with a place on its own the gas seemed to vanish before a drop. The dive now goes through the near half of the cloud and back, always facing gas.</li>
<li>Quiet parts dimmed the gas almost to nothing (to 25%); they now dim it to 45%, so a place still reads between the loud parts.</li>
<li>The Fly-in starts half way in, and its far point is nearer, so a pinned place never opens on a small cloud far away.</li>
<li>The cameras of each place now roam round where its gas actually is (worked out from the place's own points), so none drifts over empty sky (the Cliffs' top half) or sits in front of or behind the cloud.</li>
<li>Web blew out up to a third of the screen to flat white on a dense drop (the bigger bursts with the cameras now in the gas). The gas now goes on through a soft highlight shoulder: bright cores and bursts roll off and keep their colour. Fog uses the same shoulder.</li>
</ul>
<table>${costRow('frame cost, 1080p (web)', 'nebula-web')}${costRow('frame cost, 1080p (fog)', 'nebula-fog')}</table>`;

// ── Horizon ──
const HZ = [['orbit', 'Orbit: the hole now drifts off centre as it turns'], ['ring-skim', 'Ring skim'], ['photon-dive', 'Photon dive (hero)'],
  ['top-down', 'Above'], ['edge-close', 'Edge on (hero)'], ['slingshot', 'Slingshot (hero)']];
const horizonHtml = `<h3>Natural colour, palette on the outside</h3>
<ul>
<li>The hole now has a natural black-hole colour: the inner disk and the photon ring are white-hot (a warm white), and a soft lensed haze of light round the shadow adds glow and makes the light bending easier to see.</li>
<li>The palette only takes over the outer disk, the dust, the jets and the glow above and below, blending in from the inner edge outward.</li>
<li>A new <b>Palette strength</b> slider in Colour settings (Horizon only) sets how much: 0% fully natural, 40% by default, 100% the palette over all the outer parts. The photon ring stays white even at 100%.</li>
</ul>
<div class="grid">${[['0', 'Palette strength 0%: natural'], ['0.4', '40% (default)'], ['1', '100%']].map(([p, t]) => `<figure>${img(`${ST}/hz-pal-${p}-frame.jpg`, t)}<figcaption>${t} (palette 3, Edge on)</figcaption></figure>`).join('')}</div>
<h3>More of the hole moving</h3>
<p><b>Drift</b> (new): a wider shot where the whole hole sails across the frame, so you see the ring's lensing bend the disk and the sky as it moves. Orbit's aim now drifts off centre too.</p>
${video('hz-drift', 'Drift pinned, SAM WAITIN, "Aftermath" from 30 s, 1080p High.')}
<h3>Plunge (new): into the hole</h3>
<p>A 16 s story: from out past the disk, the camera falls in, slowly at first, then faster, the view widening and rolling as it's pulled in. Light streaks rush inward toward the shadow (a blueshifted inward blur plus warp lines), then a white-out of about a second, and you come out at the next shot (or the plunge starts again with Auto off).</p>
${video('hz-plunge', 'Plunge pinned, SAM WAITIN, "Aftermath" from 30 s, 1080p High.')}
<h3>Directed ride</h3>
${video('cosmos-horizon', 'SAM WAITIN, "Aftermath" (into the drop at 40 s; the clip starts at 30 s), 1080p High, directed with Auto on.')}
<h3>Every shot (each a scene in the picker)</h3><div class="grid">${HZ.map(([s, d]) => `<figure>${img(`${ST}/hz-${s}-frame.jpg`, s)}<figcaption>${esc(d)}</figcaption></figure>`).join('')}</div>
<table>${costRow('frame cost, 1080p', 'horizon')}</table>
<p class="note">Frame cost depends a lot on the shot. Per shot at High 1080p this round adds about 5% (Orbit 15.0, Edge on 16.4, Photon dive 13.3 ms; last round 23.5, 15.5, 12.6). The new wide shots are the heaviest: Drift about 21 ms, Plunge about 22 ms (the whole disk, halo and dust in view; the plunge's blur at full resolution). They're over 60 fps at High here, so they're first in line in the polish pass (half-resolution dust and blur, fewer steps far out).</p>
<p class="note">Also fixed: a kick lifted the whole picture in one frame in close shots (the new haze pulsed with the kick ring); the haze no longer pulses, and the ring pulse rises over 20 ms instead of instantly.</p>`;

const gates = read(join(OUT, 'gates.html'));
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · batch 1, round 3</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1600px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}.media{margin-top:10px}video{width:1100px;max-width:90vw;background:#000}.half video{width:100%;max-width:none}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0}figure img{width:100%;display:block}
figcaption{font-size:12px;color:rgba(236,231,223,.7);margin-top:4px}table{border-collapse:collapse;margin-top:8px;font-size:12px}
th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06);vertical-align:top}
.shots{width:100%}.shots img{width:100%;display:block}.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:4px 0}
</style></head><body>
<h1>sonora 1.3 · batch 1, round 3</h1>
<nav><a href="#scenes">scenes</a><a href="#nebula">nebula</a><a href="#horizon">horizon</a><a href="#gates">gates</a></nav>
<h2 id="scenes">Cosmos · scene picker and camera</h2>${pickerHtml}
<h2 id="nebula">Cosmos · Nebula Web and Nebula Fog</h2>${nebulaHtml}
<h2 id="horizon">Cosmos · Horizon</h2>${horizonHtml}
<h2 id="gates">Gates</h2>${gates || '<p class="miss">pending</p>'}
<p class="ask">For this round: bursts, places and picker (keep / change), Horizon's colour, Drift and Plunge (keep / change). Then I move on to the polish pass on the winners.</p>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
