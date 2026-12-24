// Round 5's review page: what the pockets' light may do, side by side, to choose from. verify/review-1.3-oculus/index.html (local only: real songs).
//   scripts/oculus/review-r5.sh && scripts/oculus/gate-room.sh oculus && node scripts/oculus/review-r5.mjs
// Round 4's page stays beside it as round-4.html, and those before it.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3-oculus', G = 'verify/gates-1.3/oculus', D = 'r5';
if (!existsSync(join(OUT, 'round-4.html')) && existsSync(join(OUT, 'index.html'))) copyFileSync(join(OUT, 'index.html'), join(OUT, 'round-4.html'));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;'), has = (f) => existsSync(join(OUT, f)), miss = (f) => `<p class="miss">${esc(f)} pending</p>`;
const img = (f, alt) => (has(f) ? `<img src="${f}" alt="${esc(alt)}" loading="lazy">` : miss(f));
const vid = (f, poster, note) => `<div>${has(f) ? `<video src="${f}" controls loop preload="none" poster="${poster}"></video>` : miss(f)}<p class="note">${note}</p></div>`;
const rows = (r) => `<table class="t">${r.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;

const LOOKS = [
  ['block', 'Whole pocket', 'Each pocket lights up as one block, brightest at its edges.'],
  ['move', 'Light that moves', 'Light shoots up from the floor, drops from the top, is thrown up and falls back, or hops like an equaliser.'],
  ['sides', 'From the sides', 'Light jumps from one side of the pocket to the other, or sweeps across it.'],
  ['lines', 'Outlines', 'A thin line of light draws itself round the back wall of the pocket. Snares light it too.'],
  ['all', 'Everything', 'All four. Each pattern picks one of them, so you still see one idea at a time.'],
];
const CHANGED = [
  ['Floor lamps and beams', 'Gone, and so are the spots they made on the dome.'],
  ['Pockets', 'Lit by hidden lights right against the back wall, so you see the concrete, not a white rectangle.'],
  ['Floor and water', 'Light falls out onto the walkway, slanting when it comes from one side. It fades before the pool. The water reflects it.'],
  ['Patterns', 'One clear idea at a time: the ring chasing, half against half, a wave starting where you look, four pockets strobing in the dark.'],
  ['Flicker', 'Neighbours flicker by turns, so it reads as a pattern.'],
  ['Hats', 'They make lit pockets twinkle. Before, they set off random lights.'],
];
const beat = read(`${G}/beat.log`), dt = read(`${G}/dt.log`), colour = read(`${G}/colour.log`), cost = read(`${G}/cost.log`), ok = (b, t) => `<span class="${b ? 'pass' : 'fail'}">${t}</span>`;
const S = beat.match(/SYNC oculus .*seen (\d+)\D+\((\d+)%\), median rise ([\d.]+)%.*regional seen (\d+)\/(\d+)/), F = beat.match(/FLICKER oculus .*swings ([\d.]+)\/s.*clip mean [\d.]+% max ([\d.]+)%.*step ([\d.]+)/), passes = (colour.match(/COLOUR oculus oculus .* PASS/g) ?? []).length;
const ms = (size, q) => { const m = cost.match(new RegExp(`^${size} COST \\S*oculusRoom=oculus ${q}: median ([\\d.]+)`, 'm')); return m ? +m[1] : null; }, LIMIT = { '1920x1080': { low: 99, medium: 2.5, high: 10 }, '2560x1600': { low: 99, medium: 99, high: 99 } };
const checks = `<table><tr><th>Check (with everything on)</th><th>Result</th><th>Limit</th></tr>
<tr><td>Kicks you can see</td><td>${S ? ok(+S[4] >= 0.9 * +S[5], `${S[4]} of ${S[5]}`) : '–'}</td><td>at least 9 in 10</td></tr>
<tr><td>Flicker of the whole picture</td><td>${F ? ok(+F[1] <= 2.5, `${F[1]} swings a second`) : '–'}</td><td>2.5</td></tr>
<tr><td>Largest jump in one frame</td><td>${F ? ok(+F[3] <= 0.12, F[3]) : '–'}</td><td>0.12</td></tr>
<tr><td>Same at 60, 120 and 165 frames a second</td><td>${/DT oculus .*PASS/.test(dt) && !/DT oculus .*FAIL/.test(dt) ? ok(true, 'yes') : ok(false, 'see log')}</td><td></td></tr>
<tr><td>Flicker with every palette</td><td>${ok(passes > 0 && !/COLOUR oculus .*FAIL/.test(colour), `${passes} of ${passes + (colour.match(/COLOUR oculus oculus .* FAIL/g) ?? []).length}`)}</td><td></td></tr></table>`;
const costs = `<table><tr><th>One frame, ms</th><th>Low</th><th>Medium</th><th>High</th></tr>${Object.keys(LIMIT).map((s) => `<tr><td>${s.replace('x', ' × ')}</td>${['low', 'medium', 'high'].map((q) => { const v = ms(s, q); return `<td>${v === null ? '–' : ok(v <= LIMIT[s][q], v.toFixed(1))}</td>`; }).join('')}</tr>`).join('')}</table>`;

writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3: Oculus, round 5</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:24px;margin:64px 0 8px}h3{font-weight:500;font-size:18px;margin:28px 0 2px}p{max-width:74ch;margin:8px 0}.lead{color:#c9c4ba}a{color:#e9e6e0}
video,img{width:100%;display:block;background:#000}figure{margin:0 0 12px}.note{font-size:14px;color:#a39e94;margin-top:4px}.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.four{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.tall{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;max-width:1100px}table{border-collapse:collapse;margin:12px 0}th,td{text-align:left;font-weight:400;padding:7px 22px 7px 0;border-bottom:1px solid #232325;vertical-align:top}.t th{color:#c9c4ba;white-space:nowrap}.t td{max-width:78ch}
.pass{color:#a9d8a0}.fail{color:#ff9180}.miss{color:#777}
#stage{position:relative;aspect-ratio:16/9;max-width:calc((100vh - 130px) * 16 / 9);min-width:min(100%,560px);background:#000;cursor:pointer}#stage video{position:absolute;inset:0;height:100%;visibility:hidden}#stage video.on{visibility:visible}
#bar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px;align-items:center}button{font:inherit;color:#e9e6e0;background:#1a1a1c;border:1px solid #38383b;border-radius:6px;padding:9px 16px;cursor:pointer}button:hover{background:#242427}button:focus-visible{outline:2px solid #e9e6e0;outline-offset:2px}button[aria-pressed=true]{background:#e9e6e0;color:#0b0b0c;border-color:#e9e6e0}
#seek{flex:1 1 200px;accent-color:#e9e6e0;min-width:160px}
@media (max-width:900px){body{padding:24px 16px 80px}.two,.three{grid-template-columns:1fr}.four,.tall{grid-template-columns:1fr 1fr}.t th{white-space:normal}}
</style></head><body><h1>Oculus, round 5</h1><p class="lead">The lamps and their beams are gone. The light show now lives in the pockets, in five versions for you to choose from. You can also mix them, for example “moves and sides, no outlines”.</p><p class="note">Every clip has flickering lights. This page holds real songs, so it stays on this computer.</p>
<h2>Choose</h2><p>Same song, same seconds, same patterns. Switch while it plays: the music carries on. Keys 1 to 5 work too, and Space pauses.</p>
<div id="stage">${LOOKS.map(([k]) => (has(`${D}/${k}-clip.mp4`) ? `<video data-k="${k}" src="${D}/${k}-clip.mp4" poster="${D}/${k}-frame.jpg" preload="auto" muted playsinline></video>` : '')).join('')}</div>
<div id="bar"><button id="play">Play</button>${LOOKS.map(([k, n], i) => `<button data-look="${k}" aria-pressed="false">${i + 1}. ${n}</button>`).join('')}<input id="seek" type="range" min="0" max="30" step="0.01" value="0" aria-label="Where in the clip"></div><p class="note" id="says"></p>
<audio id="music" src="${D}/all-clip.mp4" preload="auto" loop></audio>
<h2>Half a second of each</h2>${LOOKS.map(([k, n, t], i) => `<h3>${i + 1}. ${n}</h3><p class="note">${t}</p>${['050', '34.36'].map((s) => `<div class="four" style="margin-bottom:6px">${[0, 1, 2, 3].map((j) => img(`${D}/s-${k}/oculus-fly-${s}-${j}.jpg`, `${n}, frame ${j + 1}`)).join('')}</div>`).join('')}`).join('')}
<h2>What changed</h2>${rows(CHANGED)}
<h2>Everything, with other music</h2><div class="two">${vid(`${D}/dense-clip.mp4`, `${D}/dense-frame.jpg`, 'A dense song: Bicycle Ride, I Think She Likes It, 62 to 92 s.')}${vid(`${D}/groove-clip.mp4`, `${D}/groove-frame.jpg`, 'A steady groove: Reece Rose, Defect, 40 to 70 s. No drop.')}</div>
<h2>Tall, for phones and reels</h2><div class="tall">${['024', '44.8', '50.3', '058'].map((t) => img(`${D}/oculus-fly-${t}-tall.jpg`, `9:16 at ${t} s`)).join('')}</div>
<h2>Low, Medium, High</h2><div class="three">${['low', 'medium', 'high'].map((q) => `<figure>${img(`${D}/${q}/oculus-fly-44.8.jpg`, q)}<figcaption class="note">${q[0].toUpperCase() + q.slice(1)}</figcaption></figure>`).join('')}</div>
<h2>Checks</h2>${checks}${costs}<p class="note">Your limits: High about 10 ms and Medium about 2.5 ms at 1080p.</p>
<h2>Earlier</h2><p><a href="round-4.html">Round 4: lamps and beams</a> · <a href="round-3.html">Round 3: the camera</a> · <a href="round-2.html">Round 2: all six rooms</a></p>
<script>
const says = ${JSON.stringify(Object.fromEntries(LOOKS.map(([k, , t]) => [k, t])))}, music = document.getElementById('music'), vs = [...document.querySelectorAll('#stage video')], bs = [...document.querySelectorAll('[data-look]')], play = document.getElementById('play'), seek = document.getElementById('seek');
let on = null;
function show(k) {
  const v = vs.find((x) => x.dataset.k === k); if (!v) return; on = v;
  bs.forEach((b) => b.setAttribute('aria-pressed', b.dataset.look === k)); document.getElementById('says').textContent = says[k];
  const go = () => { if (on !== v) return; vs.forEach((x) => { x.classList.toggle('on', x === v); if (x !== v) x.pause(); }); if (!music.paused) v.play(); };
  if (music.currentTime < 0.05 && music.paused) go(); else { v.addEventListener('seeked', go, { once: true }); v.currentTime = music.currentTime + (music.paused ? 0 : 0.08); }
}
function toggle() { if (music.paused) { music.play(); on.currentTime = music.currentTime; on.play(); play.textContent = 'Pause'; } else { music.pause(); on.pause(); play.textContent = 'Play'; } }
play.onclick = toggle; document.getElementById('stage').onclick = toggle; bs.forEach((b) => { b.onclick = () => show(b.dataset.look); });
seek.oninput = () => { music.currentTime = +seek.value; on.currentTime = +seek.value; };
addEventListener('keydown', (e) => { if (e.target.tagName === 'BUTTON' && e.key === ' ') return; if (e.key === ' ') { e.preventDefault(); toggle(); } const n = +e.key; if (n >= 1 && n <= bs.length) show(bs[n - 1].dataset.look); });
setInterval(() => { if (document.activeElement !== seek || !music.paused) seek.value = music.currentTime; if (!music.paused && on && !on.seeking && Math.abs(on.currentTime - music.currentTime) > 0.07) on.currentTime = music.currentTime + 0.03; if (!music.paused && on && on.paused && !on.seeking) on.play(); }, 200);
show('all');
</script></body></html>`);
console.log('→', join(OUT, 'index.html'));
