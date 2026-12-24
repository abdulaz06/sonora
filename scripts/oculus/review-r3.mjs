// Round 3's review page: the Oculus room, flown through. verify/review-1.3-oculus/index.html (local only: it holds real-song clips).
//   scripts/oculus/review-r3.sh && scripts/gates-13o.sh && node scripts/oculus/review-r3.mjs
// Round 2's page (all six rooms) stays beside it as round-2.html.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3-oculus', G = 'verify/gates-1.3/oculus', D = 'r3';
if (!existsSync(join(OUT, 'round-2.html')) && existsSync(join(OUT, 'index.html'))) copyFileSync(join(OUT, 'index.html'), join(OUT, 'round-2.html'));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const has = (f) => existsSync(join(OUT, f)), miss = (f) => `<p class="miss">${esc(f)} pending</p>`;
const img = (f, alt) => (has(f) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : miss(f));
const vid = (f, poster, note) => `<div>${has(f) ? `<video src="${f}" controls loop preload="none" poster="${poster}"></video>` : miss(f)}<p class="note">${note}</p></div>`;
const rows = (r) => `<table class="t">${r.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;

const CAMERA = [
  ['Quiet parts', 'It drifts at walking pace: along the steps, low over the water, or up under the dome.'],
  ['Grooves', 'It circles the light, skims the pool, slips behind the piers or climbs. The louder the music, the faster. Every beat adds a soft swell to the speed. A new move starts every 16 beats.'],
  ['Builds', 'It winds up: slows almost to a stop, low or high, facing the light.'],
  ['Drops', 'It lets go: up round the beam towards the opening, or down from the dome to the water. Fast at first, then it settles over a few seconds, leaning a little into the turn.'],
  ['Leaving', 'After about 75 seconds, or at a breakdown, it flies out through a doorway into the dark, and the next room starts from there.'],
];
const SOUNDS = [
  ['Bass', 'New: lines set in the floor of the pool light up, and each note runs outward along them. It also pushes the mist.'],
  ['Hats', 'New: nudge the blades across the opening, so the bars of light slide. Still a patter of drops on the water.'],
  ['Snare', 'New: swings the blades the other way. Still draws the slit in one stroke.'],
  ['Drop', 'New: the mist is blown apart and closes again. The blades turn edge on, so the full beam comes in.'],
  ['Build', 'New: the blades close as well as the lid.'],
  ['Kick, melody, voices', 'As before: a wave and a pulse of light; the beam turns and the ripple light climbs.'],
];
const LOOK = [
  ['Water', 'It has a floor 2.3 m down, seen through a moving surface that bends it. It darkens with depth, and drops leave rings and small crowns.'],
  ['Ripple light', 'Worked out by bending sunlight through the waves, so it makes real folded lines on the floor and the walls.'],
  ['Concrete', 'Three new 4K scans, laid in panels with joints, tie holes, stains and a tide line. No visible repeat, and edges are slightly worn.'],
  ['Light', 'The edge of the sunlight is exact: sharp near the opening, softer further away, no stair steps anywhere.'],
  ['Mist', 'Thin curls inside the beam only, never outside it.'],
  ['Motion', 'A film camera’s shutter: fast moves smear slightly, as in a film.'],
  ['Scale', 'Doorways, steps and handrails, so the size of the room is plain.'],
];
const OWN = [
  ['Added after going through it myself', 'The film shutter, the handrails and the tie holes were mine. Tell me if any of them bother you.'],
  ['What I would look at next', 'The first second of a drop. The app only knows a drop once it lands, so the move starts on it and not before it.'],
  ['What I left out on purpose', 'More lights in the air, more rain, a second beam. The room is at its best when one thing leads.'],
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

writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3: Oculus, round 3</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:24px;margin:64px 0 8px}p{max-width:74ch;margin:8px 0}.lead{color:#c9c4ba}a{color:#e9e6e0}
video,img{width:100%;display:block;background:#000}figure{margin:0 0 12px}figcaption,.note{font-size:14px;color:#a39e94;margin-top:4px}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.tall{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;max-width:1100px}table{border-collapse:collapse;margin:12px 0}th,td{text-align:left;font-weight:400;padding:7px 22px 7px 0;border-bottom:1px solid #232325;vertical-align:top}.t th{color:#c9c4ba;white-space:nowrap}.t td{max-width:78ch}
.pass{color:#a9d8a0}.fail{color:#ff9180}.miss{color:#777}@media (max-width:900px){body{padding:24px 16px 80px}.two,.three{grid-template-columns:1fr}.tall{grid-template-columns:1fr 1fr}.t th{white-space:normal}}
</style></head><body><h1>Oculus, round 3</h1><p class="lead">One room, finished: the camera flies it in time with the music, and it is built to be seen from close up. The other five rooms are untouched and wait for your verdict on this one. The clips hold real songs, so this page stays on this computer.</p>
<h2>Now, and before</h2><div class="two">${vid(`${D}/oculus-clip.mp4`, `${D}/oculus-frame.jpg`, 'Now. SILVER BULLET, Nobody Else, 22 to 52 s: a build and a drop at 29 s, and again at 43 s. 1080p, High.')}${vid('clips/oculus-clip.mp4', 'clips/oculus-frame.jpg', 'Round 2, the same 30 seconds.')}</div>
<h2>More music</h2><div class="two">${vid(`${D}/dense-clip.mp4`, `${D}/dense-frame.jpg`, 'A dense song: Bicycle Ride, I Think She Likes It, 62 to 92 s.')}${vid(`${D}/door-clip.mp4`, `${D}/door-frame.jpg`, 'Leaving through the door: Jonty, Fired Up, 70 to 90 s. The room after it still has round 2’s camera.')}</div>
<h2>Through a drop</h2><figure>${img(`${D}/drop.jpg`, 'Frames through a drop')}<figcaption>Every 0.75 s from the end of the build.</figcaption></figure>
<h2>What the camera does</h2>${rows(CAMERA)}
<h2>What is new in how it reacts</h2>${rows(SOUNDS)}
<h2>What is new in the look</h2>${rows(LOOK)}
<figure>${img(`${D}/close.jpg`, 'Details at full size')}<figcaption>Pieces of 1080p frames at full size.</figcaption></figure>
<h2>My own notes</h2>${rows(OWN)}
<h2>Tall, for phones and reels</h2><div class="tall">${['024', '44.8', '052', '058'].map((t) => img(`${D}/oculus-fly-${t}-tall.jpg`, `9:16 at ${t} s`)).join('')}</div>
<h2>Low, Medium, High</h2><div class="three">${['low', 'medium', 'high'].map((q) => `<figure>${img(`${D}/${q}/oculus-fly-44.8.jpg`, q)}<figcaption>${q[0].toUpperCase() + q.slice(1)}</figcaption></figure>`).join('')}</div>
<h2>Checks</h2>${checks}${costs}<p class="note">Your limits: High about 10 ms and Medium about 2.5 ms at 1080p. A 60 Hz screen allows 16.7 ms a frame, a 165 Hz one 6.</p>
<h2>Earlier</h2><p><a href="round-2.html">Round 2: all six rooms</a></p></body></html>`);
console.log(`→ ${join(OUT, 'index.html')}`);
