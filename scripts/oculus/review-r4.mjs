// Round 4's review page: the Oculus room's light show. verify/review-1.3-oculus/index.html (local only: it holds real-song clips).
//   scripts/oculus/review-r4.sh && scripts/gates-13o.sh && node scripts/oculus/review-r4.mjs
// Round 3's page stays beside it as round-3.html, round 2's (all six rooms) as round-2.html.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3-oculus', G = 'verify/gates-1.3/oculus', D = 'r4';
if (!existsSync(join(OUT, 'round-3.html')) && existsSync(join(OUT, 'index.html'))) copyFileSync(join(OUT, 'index.html'), join(OUT, 'round-3.html'));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const has = (f) => existsSync(join(OUT, f)), miss = (f) => `<p class="miss">${esc(f)} pending</p>`;
const img = (f, alt) => (has(f) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : miss(f));
const vid = (f, poster, note) => `<div>${has(f) ? `<video src="${f}" controls loop preload="none" poster="${poster}"></video>` : miss(f)}<p class="note">${note}</p></div>`;
const rows = (r) => `<table class="t">${r.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;

const ASKED = [
  ['Lights in the water', 'Gone. So is the bright patch where the big beam met the water: it now sinks in as a dim shaft.'],
  ['Pool too shallow', 'There is no floor any more. The light goes down into black water and fades out.'],
  ['Camera bumped by the beat', 'Gone. Speed follows how loud the song is, over several seconds. It still sweeps on a drop. Everything else about the flight is as you liked it.'],
  ['Same order every time', 'Seventeen patterns, drawn by lot: where they start, which way, how fast, how many lights. None of the last three can come straight back.'],
  ['More flashy, more flicker', 'Single lights strobe 11 to 17 times a second. Every wall light throws a beam, and the beams swing and cross.'],
  ['The hole on top', 'Real sky now: cloud moving past, sun through it, blades with thickness, and a burning edge when the slab slides over.'],
  ['Behind the slit', 'A shaft almost three metres deep: concrete slabs across it and a tube of light at the back. It shifts as you fly past.'],
];
const SOUNDS = [
  ['Quiet parts', 'A few slow lights. A soft note lights one lamp, which takes a second to fade.'],
  ['Grooves', 'Patterns on the beat: chases, leaps, pairs, stutters, question and answer, light turning round the room.'],
  ['Builds', 'A roll that doubles, and doubles again, with more lights each time. The slit fills from its foot. Then darkness.'],
  ['Drops', 'Every lamp fires, outward from where you are looking. Then the fast patterns, with the big beam chopped by the blades.'],
  ['Snare', 'Throws the palette’s colour over whatever is lit, and runs a stroke through the slit, one of six kinds.'],
  ['Hats', 'Spark single lights.'],
  ['Bass', 'Sets how strongly the lights glow, and trembles the surface of the water.'],
];
const STROBE = [
  ['Off (the default)', 'Single lights strobe as fast as they like, but as some go dark others come on. The whole picture flashes at most once a second.'],
  ['On', 'For the first bar after a drop, then one bar in four, the whole room strobes, at most ten times a second. Turning it on shows a warning you have to accept.'],
];
const OWN = [
  ['Lamps in the floor', 'Beams have to come from somewhere, so there is a steel ring with thick glass in the walk before each niche.'],
  ['Spots on the dome', 'Each beam ends where it hits the concrete.'],
  ['Not safe for everyone, even with the strobe off', 'The strict safety rule also counts how much of the screen blinks. After a drop, about a quarter of it does, and up to two thirds of the busiest part, faster than three times a second. The rule allows a quarter of any part you look at. I suggest a short warning the first time someone opens Oculus.'],
  ['A gap in an older safety net', 'A second guard watches the whole picture in every style. It counts a very fast strobe as one flash. Nothing here relies on it, but it should be fixed on its own.'],
];

const beat = read(`${G}/beat.log`), dt = read(`${G}/dt.log`), colour = read(`${G}/colour.log`), cost = read(`${G}/cost.log`);
const ok = (b, t) => `<span class="${b ? 'pass' : 'fail'}">${t}</span>`;
const S = beat.match(/SYNC oculus .*seen (\d+)\D+\((\d+)%\), median rise ([\d.]+)%.*regional seen (\d+)\/(\d+)/), F = beat.match(/FLICKER oculus .*swings ([\d.]+)\/s.*clip mean [\d.]+% max ([\d.]+)%.*step ([\d.]+)/);
const passes = (colour.match(/COLOUR oculus oculus .* PASS/g) ?? []).length;
const ms = (size, q) => { const m = cost.match(new RegExp(`^${size} COST \\S*oculusRoom=oculus ${q}: median ([\\d.]+)`, 'm')); return m ? +m[1] : null; };
const LIMIT = { '1920x1080': { low: 99, medium: 2.5, high: 10 }, '2560x1600': { low: 99, medium: 99, high: 99 } };
const checks = `<table><tr><th>Check</th><th>Result</th><th>Limit</th></tr>
<tr><td>Kicks you can see</td><td>${S ? ok(+S[4] >= 0.9 * +S[5], `${S[4]} of ${S[5]}`) : '–'}</td><td>at least 9 in 10</td></tr>
<tr><td>Flicker</td><td>${F ? ok(+F[1] <= 2.5, `${F[1]} swings a second`) : '–'}</td><td>2.5</td></tr>
<tr><td>Largest jump in one frame</td><td>${F ? ok(+F[3] <= 0.12, F[3]) : '–'}</td><td>0.12</td></tr>
<tr><td>Blown-out picture</td><td>${F ? ok(+F[2] <= 6, `${F[2]}%`) : '–'}</td><td>6%</td></tr>
<tr><td>Same at 60, 120 and 165 frames a second</td><td>${/DT oculus .*PASS/.test(dt) && !/DT oculus .*FAIL/.test(dt) ? ok(true, 'yes') : ok(false, 'see log')}</td><td></td></tr>
<tr><td>Flicker with every palette</td><td>${ok(passes > 0 && !/COLOUR oculus .*FAIL/.test(colour), `${passes} of ${passes + (colour.match(/COLOUR oculus oculus .* FAIL/g) ?? []).length}`)}</td><td></td></tr></table>`;
const costs = `<table><tr><th>One frame, ms</th><th>Low</th><th>Medium</th><th>High</th></tr>${Object.keys(LIMIT).map((s) => `<tr><td>${s.replace('x', ' × ')}</td>${['low', 'medium', 'high'].map((q) => { const v = ms(s, q); return `<td>${v === null ? '–' : ok(v <= LIMIT[s][q], v.toFixed(1))}</td>`; }).join('')}</tr>`).join('')}</table>`;

writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3: Oculus, round 4</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:24px;margin:64px 0 8px}p{max-width:74ch;margin:8px 0}.lead{color:#c9c4ba}a{color:#e9e6e0}
video,img{width:100%;display:block;background:#000}figure{margin:0 0 12px}figcaption,.note{font-size:14px;color:#a39e94;margin-top:4px}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.tall{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;max-width:1100px}table{border-collapse:collapse;margin:12px 0}th,td{text-align:left;font-weight:400;padding:7px 22px 7px 0;border-bottom:1px solid #232325;vertical-align:top}.t th{color:#c9c4ba;white-space:nowrap}.t td{max-width:78ch}
.pass{color:#a9d8a0}.fail{color:#ff9180}.miss{color:#777}@media (max-width:900px){body{padding:24px 16px 80px}.two,.three{grid-template-columns:1fr}.tall{grid-template-columns:1fr 1fr}.t th{white-space:normal}}
</style></head><body><h1>Oculus, round 4</h1><p class="lead">The light show, the bottomless pool, and two light sources worth looking at. Still one room: the other five wait for your verdict on this one. The clips hold real songs, so this page stays on this computer.</p><p class="note">Every clip has flickering lights. The last one has a full strobe.</p>
<h2>Now, and before</h2><div class="two">${vid(`${D}/oculus-clip.mp4`, `${D}/oculus-frame.jpg`, 'Now. SILVER BULLET, Nobody Else, 22 to 52 s: a build and a drop at 29 s, and again at 43 s. 1080p, High.')}${vid('r3/oculus-clip.mp4', 'r3/oculus-frame.jpg', 'Round 3, the same 30 seconds.')}</div>
<h2>More music</h2><div class="two">${vid(`${D}/dense-clip.mp4`, `${D}/dense-frame.jpg`, 'A dense song: Bicycle Ride, I Think She Likes It, 62 to 92 s.')}${vid(`${D}/groove-clip.mp4`, `${D}/groove-frame.jpg`, 'A steady groove: Reece Rose, Defect, 40 to 70 s. No drop, so this is the everyday show.')}</div>
<h2>What you asked for</h2>${rows(ASKED)}
<h2>The two light sources</h2><div class="two">${[['up-new', 'The opening, now'], ['up-old', 'The opening, round 3'], ['slit-new', 'The slit, now'], ['slit-old', 'The slit, round 3']].map(([f, t]) => `<figure>${img(`${D}/${f}.jpg`, t)}<figcaption>${t}</figcaption></figure>`).join('')}</div>
<h2>One second of the show</h2><figure>${img(`${D}/second.jpg`, 'Twelve frames, a twelfth of a second apart')}<figcaption>Twelve frames, a twelfth of a second apart, after a drop.</figcaption></figure>
<h2>What plays when</h2>${rows(SOUNDS)}
<h2>The strobe setting</h2>${rows(STROBE)}<div class="two">${vid(`${D}/strobe-clip.mp4`, `${D}/strobe-frame.jpg`, 'Warning: full-screen strobe, about eight flashes a second. The setting turned on, SILVER BULLET, 40 to 52 s.')}</div>
<h2>My own notes</h2>${rows(OWN)}
<h2>Tall, for phones and reels</h2><div class="tall">${['024', '44.8', '052', '058'].map((t) => img(`${D}/oculus-fly-${t}-tall.jpg`, `9:16 at ${t} s`)).join('')}</div>
<h2>Low, Medium, High</h2><div class="three">${['low', 'medium', 'high'].map((q) => `<figure>${img(`${D}/${q}/oculus-fly-44.8.jpg`, q)}<figcaption>${q[0].toUpperCase() + q.slice(1)}</figcaption></figure>`).join('')}</div>
<h2>Checks</h2>${checks}${costs}<p class="note">Your limits: High about 10 ms and Medium about 2.5 ms at 1080p. Medium is just over: the light show costs it about 0.2 ms. A 60 Hz screen allows 16.7 ms a frame, a 165 Hz one 6.</p>
<h2>Earlier</h2><p><a href="round-3.html">Round 3: the camera</a> · <a href="round-2.html">Round 2: all six rooms</a></p></body></html>`);
console.log(`→ ${join(OUT, 'index.html')}`);
