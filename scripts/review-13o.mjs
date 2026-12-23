// Oculus review page: verify/review-1.3-oculus/index.html (local only: it holds real-song clips).
//   scripts/review-13o.sh && scripts/gates-13o.sh && node scripts/review-13o.mjs
// The words of the critique are in review-13o-notes.mjs.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CRITIQUE, OPEN, SUMMARY } from './review-13o-notes.mjs';

const OUT = 'verify/review-1.3-oculus', G = 'verify/gates-1.3/oculus', C = 'verify/oculus-build/critique', BEFORE = 'verify/oculus-build/s3';
mkdirSync(join(OUT, 'critique'), { recursive: true }); mkdirSync(join(OUT, 'before'), { recursive: true });
for (const [from, to] of [[C, 'critique'], [BEFORE, 'before']]) if (existsSync(from)) for (const f of readdirSync(from)) if (f.endsWith('.jpg')) copyFileSync(join(from, f), join(OUT, to, f));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), json = (f) => (existsSync(f) ? JSON.parse(read(f)) : {});
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const has = (f) => existsSync(join(OUT, f)), img = (f, alt) => (has(f) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : `<p class="miss">${esc(f)} pending</p>`);
const ROOMS = [['oculus', 'Oculus', 'A round hall, a stepped dome, one opening. The light walks across the water.'], ['cross', 'Cross', 'Four slabs that never touch; the gap between them is the light.'], ['baths', 'Baths', 'Stone blocks standing in black water, a blade of light down each.'],
  ['atrium', 'Atrium', 'A long terraced hall under a cut roof; the water throws its light up a sheer wall.'], ['portals', 'Portals', 'Five half-round arches the water completes into circles.'], ['stair', 'Stair', '88 steps up to one tall door of light.']];
const SHOTS = { oculus: ['edge', 'wade', 'round', 'under'], cross: ['steps', 'ledge', 'low', 'behind'], baths: ['ledge', 'channel', 'stone', 'corner'], atrium: ['hall', 'ripples', 'island', 'terrace'], portals: ['axis', 'through', 'side', 'face'], stair: ['foot', 'climb', 'water'] };
const SONG = { oculus: 'SILVER BULLET, Nobody Else', atrium: 'SILVER BULLET, Nobody Else', stair: 'SILVER BULLET, Nobody Else', cross: 'Bicycle Ride, I Think She Likes It', baths: 'Bicycle Ride, I Think She Likes It', portals: 'Bicycle Ride, I Think She Likes It' };
const MOMENTS = ['calm', 'build', 'drop', 'kick', 'snare'], num = { silver: json(`${C}/silver.json`), bicycle: json(`${C}/bicycle.json`), 'silver-tall': json(`${C}/silver-tall.json`), 'bicycle-tall': json(`${C}/bicycle-tall.json`) };
const pc = (x) => `${(x * 100).toFixed(0)}%`;
const numbers = (id) => `<table><tr><th>Song, format</th>${MOMENTS.map((m) => `<th>${m}</th>`).join('')}</tr>${Object.entries(num).map(([k, v]) => (v[id] ? `<tr><th>${k.startsWith('silver') ? 'Nobody Else (sparse)' : 'I Think She Likes It (dense)'}${k.endsWith('tall') ? ', 9:16' : ''}</th>${MOMENTS.map((m) => { const r = v[id][m]; return `<td>${r ? `${pc(r.dark)} dark, ${r.key > 9999 ? '&gt;9999' : Math.round(r.key)}:1${r.clip > 0.0005 ? `, <span class="fail">${(r.clip * 100).toFixed(1)}% clipped</span>` : ''}` : '–'}</td>`; }).join('')}</tr>` : '')).join('')}</table>`;

const room = ([id, label, line]) => `<section id="${id}"><h2>${label}</h2><p class="lead">${esc(line)}</p>
<div class="pair"><div><video src="clips/${id}-clip.mp4" controls loop preload="none" poster="clips/${id}-frame.jpg"></video><p class="note">30 s, ${SONG[id]}, 1080p High, the room's own cameras on Auto.</p></div>${has(`clips/${id}-916.jpg`) ? `<figure class="tall">${img(`clips/${id}-916.jpg`, `${label}, 9:16`)}<figcaption>9:16, at the drop</figcaption></figure>` : ''}</div>
<h3>One second at each moment</h3>
${MOMENTS.map((m) => `<figure class="strip">${img(`critique/${id}-silver-${m}.jpg`, `${label}: ${m}`)}<figcaption>${m}</figcaption></figure>`).join('')}
<details><summary>The dense song, and 9:16</summary>${['bicycle'].flatMap((s) => MOMENTS.map((m) => `<figure class="strip">${img(`critique/${id}-${s}-${m}.jpg`, m)}<figcaption>${m}, I Think She Likes It</figcaption></figure>`)).join('')}${['calm', 'drop'].map((m) => `<figure class="strip narrow">${img(`critique/${id}-silver-${m}-tall.jpg`, m)}<figcaption>${m}, 9:16</figcaption></figure>`).join('')}</details>
<h3>Critique</h3><table class="crit"><tr><th>Checked</th><th>First version</th><th>What changed, and where it stands</th></tr>${(CRITIQUE[id] ?? []).map((r) => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</table>
${numbers(id)}<p class="note">Dark: the share of the frame under 16/255. The ratio: the brightest twentieth of the frame against its darkest quarter, in light.</p>
<h3>Every camera, before and after the polish</h3><div class="ba">${SHOTS[id].map((s) => `<figure>${img(`before/${id}-${s}-044.jpg`, `${s} before`)}<figcaption>${s}, before</figcaption></figure><figure>${img(`stills/${id}-${s}-044.jpg`, `${s} after`)}<figcaption>${s}, after</figcaption></figure>`).join('')}</div></section>`;

// ── Gates and cost ──
const beat = read(`${G}/beat.log`), dt = read(`${G}/dt.log`), colour = read(`${G}/colour.log`), cost = read(`${G}/cost.log`), rest = read(`${G}/rest.log`), extra = read(`${G}/extra.log`);
const ok = (b, t) => `<span class="${b ? 'pass' : 'fail'}">${t}</span>`;
const gate = ROOMS.map(([id, label]) => {
  const s = beat.match(new RegExp(`SYNC ${id} .*seen (\\d+)\\D+\\((\\d+)%\\), median rise ([\\d.]+)%.*motion on kicks ×([\\d.]+), regional seen (\\d+)/(\\d+)`)), f = beat.match(new RegExp(`FLICKER ${id} .*swings ([\\d.]+)/s.*clip mean [\\d.]+% max ([\\d.]+)%.*step ([\\d.]+)`)), d = dt.match(new RegExp(`DT ${id} .*(PASS|FAIL)`)), c = colour.match(new RegExp(`COLOUR ${id} .*(PASS|FAIL)`));
  return `<tr><th>${label}</th><td>${s ? ok(+s[2] >= 90, `${s[2]}%`) + `, +${s[3]}%` : '–'}</td><td>${s ? `${s[5]}/${s[6]}` : '–'}</td><td>${s ? `×${s[4]}` : '–'}</td><td>${f ? ok(+f[1] <= 2.5, `${f[1]}/s`) : '–'}</td><td>${f ? ok(+f[3] <= 0.12, f[3]) : '–'}</td><td>${f ? ok(+f[2] <= 6, `${f[2]}%`) : '–'}</td><td>${d ? ok(d[1] === 'PASS', d[1].toLowerCase()) : '–'}</td><td>${c ? ok(c[1] === 'PASS', c[1].toLowerCase()) : '–'}</td></tr>`;
}).join('');
const LIMIT = { '1920x1080': { low: 1.9, medium: 2.0, high: 6 }, '2560x1600': { low: 2.4, medium: 2.5, high: 99 } };
const costs = (size) => `<table><tr><th>${size.replace('x', ' × ')}</th><th>Low</th><th>Medium</th><th>High</th></tr>${ROOMS.map(([id, label]) => `<tr><th>${label}</th>${['low', 'medium', 'high'].map((q) => { const m = cost.match(new RegExp(`^${size} COST \\S*oculusRoom=${id} ${q}: median ([\\d.]+)`, 'm')); return `<td>${m ? ok(+m[1] <= LIMIT[size][q], `${m[1]} ms`) : '–'}</td>`; }).join('')}</tr>`).join('')}</table>`;
const pal = `<table class="pal"><tr><th></th><th>0%: daylight</th><th>35% (default)</th><th>100%</th></tr>${ROOMS.map(([id, label]) => `<tr><th>${label}</th>${['0', '0.35', '1'].map((v) => `<td>${img(`stills/pal-${v}/${id}-${SHOTS[id][0]}-046.jpg`, `${label} at ${v}`)}</td>`).join('')}</tr>`).join('')}</table>`;

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3: Oculus, review</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:15px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:26px;margin:72px 0 4px;border-top:1px solid #2a2a2c;padding-top:28px}h3{font-weight:500;font-size:16px;margin:30px 0 8px;color:#cfcac0}
section{scroll-margin-top:34px}p{max-width:78ch;margin:8px 0}.lead{color:#b9b4aa}nav{position:sticky;top:0;background:#0b0b0cee;padding:12px 0;z-index:2}nav a{color:#e9e6e0;margin-right:18px;text-decoration:none;border-bottom:1px solid #555}
video,img{width:100%;display:block;background:#000}.pair{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:16px;align-items:start}figure{margin:0 0 10px}figcaption,.note{font-size:13px;color:#98938a;margin-top:4px}
.strip.narrow img{max-width:900px}.ba{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}table{border-collapse:collapse;margin:10px 0;font-size:13.5px}th{text-align:left;font-weight:500;color:#cfcac0;vertical-align:top}td,th{padding:5px 14px 5px 0;border-bottom:1px solid #222}
.crit td{max-width:52ch;vertical-align:top}.pal td{width:30%}.pass{color:#a9d8a0}.fail{color:#ff9180}.miss{color:#777}summary{cursor:pointer;color:#cfcac0;margin:10px 0}ul{max-width:80ch;padding-left:20px}pre{font-size:12px;white-space:pre-wrap;color:#98938a}
@media (max-width:900px){.pair{grid-template-columns:1fr}.ba{grid-template-columns:1fr 1fr}}
</style></head><body><h1>Oculus</h1><p class="lead">Six concrete rooms and the light that comes into them. Replaces Monolith. Behind the 1.3 switch; the clips hold real songs, so this page stays on this computer.</p>
<nav>${ROOMS.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('')}<a href="#colour">Colour</a><a href="#gates">Gates</a><a href="#cost">Cost</a><a href="#open">Limits</a></nav>
<h3>Where it stands</h3><ul>${SUMMARY.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h3>A minute on Auto</h3>${has('clips/auto-clip.mp4') ? `<video src="clips/auto-clip.mp4" controls loop preload="none" poster="clips/auto-frame.jpg"></video><p class="note">SAM WAITIN, Aftermath, 40 to 100 s, 1080p High: the style choosing its own rooms and cameras.</p>` : '<p class="miss">pending</p>'}
${ROOMS.map(room).join('')}
<section id="colour"><h2>Colour</h2><p>Palettes, album colours and the custom hue colour the light only. The slider is “Palette strength”, in the Colour section.</p>${pal}</section>
<section id="gates"><h2>Gates</h2><table><tr><th>Room</th><th>Kicks seen, rise</th><th>By region</th><th>Motion on kicks</th><th>Swings (≤ 2.5/s)</th><th>One-frame step (≤ 0.12)</th><th>Blown out (≤ 6%)</th><th>60/120/165 fps</th><th>All palettes</th></tr>${gate}</table>
<p class="note">Kicks: house-124. Flicker and colour: dense-128 at Punchy, 12 s from just before the drop.</p><details><summary>Logs</summary><pre>${esc([beat, dt, colour, rest, extra].join('\n'))}</pre></details></section>
<section id="cost"><h2>Cost</h2>${costs('1920x1080')}${costs('2560x1600')}<p class="note">Median of three runs, a frame of the whole app on this PC. Limits: Medium 2.0 ms at 1080p and 2.5 ms at 2560 × 1600, High about 6 ms at 1080p, Low lighter than Medium.</p>${(read(`${G}/compile.log`).match(/: (\d+) ms/) ?? [])[1] ? `<p class="note">First frame after choosing the style, shaders included, in a fresh browser: ${read(`${G}/compile.log`).match(/: (\d+) ms/)[1]} ms.</p>` : ''}</section>
<section id="open"><h2>Limits and open points</h2><ul>${OPEN.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section></body></html>`;
writeFileSync(join(OUT, 'index.html'), page); console.log(`→ ${join(OUT, 'index.html')}`);
