// Round 7's review page: a new style (Obsidian), Ferro, Fibre and Oculus after Abdul's notes. verify/review-1.3-oculus/index.html (local only: real songs).
//   scripts/oculus/review-r7.sh && node scripts/oculus/review-r7.mjs
// Round 6's page stays beside it as round-6.html, and those before it.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3-oculus', D = 'r7';
if (!existsSync(join(OUT, 'round-6.html')) && existsSync(join(OUT, 'index.html'))) copyFileSync(join(OUT, 'index.html'), join(OUT, 'round-6.html'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;'), has = (f) => existsSync(join(OUT, f)), miss = (f) => `<p class="miss">${esc(f)} pending</p>`;
const img = (f, alt) => (has(f) ? `<a href="${f}"><img src="${f}" alt="${esc(alt)}" loading="lazy"></a>` : miss(f));
const fig = (f, t) => `<figure>${img(f, t)}<figcaption class="note">${esc(t)}</figcaption></figure>`;
const vid = (n) => (has(`${D}/${n}-clip.mp4`) ? `<video src="${D}/${n}-clip.mp4" controls loop preload="none" poster="${D}/${n}-frame.jpg"></video>` : miss(`${D}/${n}-clip.mp4`));
const list = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, table = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
const N = JSON.parse(readFileSync(join(OUT, D, 'notes.json'), 'utf8'));
const ROOMS = [['oculus', 'Oculus'], ['cross', 'Cross'], ['baths', 'Baths'], ['atrium', 'Atrium'], ['portals', 'Portals'], ['stair', 'Stair']];
const grid = (n, x) => `<div class="g g${n}">${x.join('')}</div>`;

writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3, round 7</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:26px;margin:72px 0 8px}h3{font-weight:500;font-size:18px;margin:30px 0 6px}p,ul{max-width:74ch;margin:8px 0}li{margin:4px 0}.lead{color:#c9c4ba}a{color:#e9e6e0}
video,img{width:100%;display:block;background:#000}figure{margin:0}.note{font-size:14px;color:#a39e94;margin-top:4px}.g{display:grid;gap:12px;margin:12px 0}.g2{grid-template-columns:repeat(2,minmax(0,1fr))}.g3{grid-template-columns:repeat(3,minmax(0,1fr))}.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin:20px 0}table{border-collapse:collapse;margin:12px 0;display:block;overflow-x:auto}th,td{text-align:left;font-weight:400;padding:7px 26px 7px 0;border-bottom:1px solid #232325;vertical-align:top}th{color:#c9c4ba}.miss{color:#777}
@media (max-width:900px){body{padding:24px 16px 80px}.g2,.g3{grid-template-columns:1fr}.g4{grid-template-columns:1fr 1fr}}
</style></head><body><h1>Sonora 1.3, round 7</h1><p class="lead">Your notes on Ferro, Fibre and Oculus, and one new style.</p><p class="note">Every clip has flashing lights. This page holds real songs, so it stays on this computer.</p>
<nav><a href="#obsidian">Obsidian (new)</a><a href="#oculus">Oculus</a><a href="#ferro">Ferro</a><a href="#fibre">Fibre</a><a href="#quality">Quality</a><a href="#checks">Checks</a><a href="#ask">What I need from you</a></nav>
<h2 id="obsidian">Obsidian, a new style</h2><p>A standing stone of black volcanic glass with a fire inside. The only way out for the light is the cracks.</p>${vid('obsidian')}${list(N.obsidian)}
<h3>Smoke glass, another palette and song</h3>${vid('obsidian-smoke')}
<h3>Four kinds of glass, three palettes</h3>${['Obsidian', 'Rainbow', 'Smoke', 'Coloured'].map((g, i) => grid(3, [0, 1, 2].map((p) => fig(`${D}/glass/g${i}-p${p}-${i < 2 ? '034' : '026'}.jpg`, `${g}, palette ${p + 1}`)))).join('')}
<h2 id="oculus">Oculus</h2>${list(N.oculus)}
<h3>Darkness, a slider in Oculus's settings</h3>${['oculus', 'baths', 'portals'].map((r) => grid(4, [['0', '0%'], ['0.35', '35%'], ['0.7', '70%, the default'], ['1', '100%']].map(([d, t]) => fig(`${D}/dark/${r}-${d}-46.2.jpg`, t)))).join('')}
<h3>The six rooms</h3>${grid(2, ROOMS.map(([r, n]) => `<figure>${vid(r)}<figcaption class="note">${n}</figcaption></figure>`))}
<h3>A song that is mostly voice</h3><p>One slow glow instead of the light show.</p>${vid('vocals')}
<h2 id="ferro">Ferro</h2>${list(N.ferro)}${vid('ferro')}
<h3>Before and after</h3>${grid(2, [fig('r6/ferro-frame.jpg', 'Round 6'), fig(`${D}/before/ferro-047.jpg`, 'Now')])}
<h3>Four metals</h3>${grid(4, ['Satin, the default', 'Black', 'Chrome', 'Tinted'].map((t, i) => fig(`${D}/metal/f${i}-047.jpg`, t)))}
<h2 id="fibre">Fibre</h2>${list(N.fibre)}${vid('fibre')}<h3>Another palette and song</h3>${vid('fibre-2')}
<h3>Before and after</h3>${grid(2, [fig('r6/fibre-frame.jpg', 'Round 6'), fig(`${D}/before/fibre-wide.jpg`, 'Now')])}
<h2 id="quality">Quality, with a new Ultra</h2>${list(N.quality)}${table(['Graphics time a frame at 1080p, ms', 'Low', 'Medium', 'High', 'Ultra'], N.cost)}
${[['obsidian', 'Obsidian'], ['ferro', 'Ferro'], ['fibre', 'Fibre'], ['oculus', 'Oculus, Baths']].map(([s, n]) => `<h3>${n}</h3>${grid(4, ['low', 'medium', 'high', 'ultra'].map((q) => fig(`${D}/levels/${s}-${q}-047.jpg`, q[0].toUpperCase() + q.slice(1))))}`).join('')}
<h2 id="checks">Checks</h2>${table(['', 'Kicks you can see', 'No flicker over the whole picture', 'All palettes', 'Same at 60, 120 and 165 fps'], N.checks)}<p>${esc(N.checksNote)}</p>
<h2 id="ask">What I need from you</h2>${list(N.ask)}
<h2>Earlier</h2><p><a href="round-6.html">Round 6: all six rooms</a> · <a href="round-5.html">Round 5</a> · <a href="round-4.html">Round 4</a> · <a href="round-3.html">Round 3</a> · <a href="round-2.html">Round 2</a></p>
</body></html>`);
console.log('→', join(OUT, 'index.html'));
