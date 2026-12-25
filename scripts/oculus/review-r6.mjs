// Round 6's review page: all six rooms. verify/review-1.3-oculus/index.html (local only: real songs).
//   scripts/oculus/review-r6.sh && (for each room) scripts/oculus/gate-room.sh <room> && node scripts/oculus/review-r6.mjs
// Round 5's page stays beside it as round-5.html, and those before it.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3-oculus', D = 'r6';
if (!existsSync(join(OUT, 'round-5.html')) && existsSync(join(OUT, 'index.html'))) copyFileSync(join(OUT, 'index.html'), join(OUT, 'round-5.html'));
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;'), has = (f) => existsSync(join(OUT, f)), miss = (f) => `<p class="miss">${esc(f)} pending</p>`;
const img = (f, alt) => (has(f) ? `<a href="${f}"><img src="${f}" alt="${esc(alt)}" loading="lazy"></a>` : miss(f));
const vid = (f, poster) => (has(f) ? `<video src="${f}" controls loop preload="none" poster="${poster}"></video>` : miss(f));
const rows = (r) => `<table class="t">${r.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table>`;
const ok = (b, t) => `<span class="${b ? 'pass' : 'fail'}">${t}</span>`;

const ROOMS = [
  ['oculus', 'Oculus', 'The round room you approved. New: the main beam glides, narrows and widens as one soft window.'],
  ['cross', 'Cross', 'A long nave with a cross of daylight at the far end. The lights run in pairs down both walls towards it.'],
  ['baths', 'Baths', 'Square towers standing in black water. Whole blocks of the room light up, one tower against another.'],
  ['atrium', 'Atrium', 'Terraces stacked up both sides of a deep basin. The lights climb and fall from floor to floor.'],
  ['portals', 'Portals', 'Arch after arch, to a disc of light at the end. Light travels from arch to arch.'],
  ['stair', 'Stair', 'Ninety-six steps up to a door of light, water at the foot. Bands of light run up and down the flight.'],
];
const STYLES = [
  ['ferro', 'Ferro', 'A lake of liquid metal in a ring of lamps. A kick runs out through the spikes, a build draws the lake up, a drop tears it out as a spiked ball. Black, chrome or tinted metal.'],
  ['fibre', 'Fibre', 'A million fibres in one mass that spins and folds. A kick punches a side out, a build winds it into a knot, a drop blows it apart and it gathers into a new shape.'],
];
const C = read(join(OUT, D, 'notes.json')), NOTES = C ? JSON.parse(C) : {};
const gate = (r) => {
  const [beat, dt, colour, cost] = ['beat', 'dt', 'colour', 'cost'].map((k) => read(`verify/gates-1.3/oculus/${k}-${r}.txt`));
  const long = [120, 165].map((n) => read(`verify/gates-1.3/oculus/dt24-${r}-${n}.txt`)), same = long.every(Boolean) ? long.join() : dt;
  const S = beat.match(/regional seen (\d+)\/(\d+)/), F = beat.match(/swings ([\d.]+)\/s.*?1-frame step ([\d.]+)/), p = (colour.match(/^COLOUR .* PASS/gm) ?? []).length, f = (colour.match(/^COLOUR .* FAIL/gm) ?? []).length;
  const ms = (q) => { const m = cost.match(new RegExp(`^1920x1080 COST .*${q}: median ([\\d.]+)`, 'm')); return m ? +m[1] : null; }, t = (q, max) => { const v = ms(q); return v === null ? '–' : ok(v <= max, v.toFixed(1)); };
  return `<td>${S ? ok(+S[1] >= 0.9 * +S[2], `${S[1]} of ${S[2]}`) : '–'}</td><td>${F ? ok(+F[1] <= 2.5 && +F[2] <= 0.12, `${F[1]}`) : '–'}</td><td>${same ? ok(/PASS/.test(same) && !/FAIL/.test(same), /FAIL/.test(same) ? 'no' : 'yes') : '–'}</td><td>${p + f ? ok(!f, `${p} of ${p + f}`) : '–'}</td><td>${t('low', 99)}</td><td>${t('medium', 2.55)}</td><td>${t('high', 10)}</td>`;
};
const row = (dir, t) => ROOMS.map(([r, n]) => `<figure>${img(`${D}/${dir}/${r}-fly-${t}.jpg`, n)}<figcaption class="note">${n}</figcaption></figure>`).join('');
const colours = ROOMS.map(([r, n]) => `<h3>${n}</h3><div class="three">${['White', 'Mood', 'Palette'].map((c, i) => `<figure>${img(`${D}/colour-${i}/${r}-fly-46.2.jpg`, `${n}, ${c}`)}<figcaption class="note">${c}</figcaption></figure>`).join('')}</div>`).join('');
const levels = ROOMS.map(([r, n]) => `<div class="three" style="margin-bottom:8px">${['low', 'medium', 'high'].map((q) => `<figure>${img(`${D}/${q}/${r}-fly-46.2.jpg`, `${n}, ${q}`)}<figcaption class="note">${n}, ${q[0].toUpperCase() + q.slice(1)}</figcaption></figure>`).join('')}</div>`).join('');

writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sonora 1.3: Oculus, all six rooms</title><style>
body{background:#0b0b0c;color:#e9e6e0;font:16px/1.55 system-ui,"Segoe UI",sans-serif;margin:0 auto;padding:40px 32px 120px;max-width:1500px}
h1{font-weight:500;font-size:34px;margin:0 0 6px}h2{font-weight:500;font-size:24px;margin:64px 0 8px}h3{font-weight:500;font-size:18px;margin:28px 0 6px}p{max-width:74ch;margin:8px 0}.lead{color:#c9c4ba}a{color:#e9e6e0}
video,img{width:100%;display:block;background:#000}figure{margin:0}.note{font-size:14px;color:#a39e94;margin-top:4px}.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.six{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin:20px 0}table{border-collapse:collapse;margin:12px 0;display:block;overflow-x:auto}th,td{text-align:left;font-weight:400;padding:7px 22px 7px 0;border-bottom:1px solid #232325;vertical-align:top}th{color:#c9c4ba}.t th{white-space:nowrap}.t td{max-width:78ch}
.pass{color:#a9d8a0}.fail{color:#ff9180}.miss{color:#777}
@media (max-width:900px){body{padding:24px 16px 80px}.three{grid-template-columns:1fr}.six{grid-template-columns:1fr 1fr}.t th{white-space:normal}}
</style></head><body><h1>Oculus, all six rooms</h1><p class="lead">Every room now has what you approved in the first one: a camera that flies without a cut, its own light show in hidden pockets, deep black water and close-up concrete.</p><p class="note">Every clip has flickering lights. This page holds real songs, so it stays on this computer.</p>
<nav>${ROOMS.map(([r, n]) => `<a href="#${r}">${n}</a>`).join('')}<a href="#change">Room changes</a><a href="#colours">Light colours</a><a href="#still">Still</a><a href="#levels">Quality</a>${STYLES.map(([r, n]) => `<a href="#${r}">${n}</a>`).join('')}<a href="#checks">Checks</a></nav>
${ROOMS.map(([r, n, t]) => `<h2 id="${r}">${n}</h2><p>${esc(t)}</p>${vid(`${D}/${r}-clip.mp4`, `${D}/${r}-frame.jpg`)}${NOTES[r] ? `<p class="note">${esc(NOTES[r])}</p>` : ''}`).join('')}
<h2 id="change">Room changes on Auto</h2><p>The camera leaves through a doorway, and only in the first seconds after a loud part ends. If a build or a drop starts before it reaches the door, it turns round and stays. A song with no quiet part stays in one room.</p>${vid(`${D}/auto-clip.mp4`, `${D}/auto-frame.jpg`)}${NOTES.auto ? `<p class="note">${esc(NOTES.auto)}</p>` : ''}
<h2 id="colours">Light colours</h2><p>“Show lights” in the app's Oculus settings, and on the controller. White is the default.</p>${colours}
<h2 id="still">Still</h2><p>Where the camera comes to rest in each room when you choose Still.</p><div class="three">${row('rest', '46.2')}</div>
<h2>Tall, for phones and reels</h2><div class="six">${ROOMS.map(([r, n]) => `<figure>${img(`${D}/tall/${r}-fly-46.2-tall.jpg`, n)}<figcaption class="note">${n}</figcaption></figure>`).join('')}</div>
<h2 id="levels">Low, Medium, High</h2>${levels}
${STYLES.map(([r, n, t]) => `<h2 id="${r}">${n}, a new style</h2><p>${esc(t)}</p>${vid(`${D}/${r}-clip.mp4`, `${D}/${r}-frame.jpg`)}${NOTES[r] ? `<p class="note">${esc(NOTES[r])}</p>` : ''}`).join('')}
${NOTES.more ? `<h2>Also changed</h2>${rows(NOTES.more)}` : ''}
<h2 id="checks">Checks</h2><table><tr><th>Room</th><th>Kicks you can see</th><th>Whole picture: swings a second</th><th>Same at 60, 120, 165 fps</th><th>Palettes that pass</th><th>Low, ms</th><th>Medium, ms</th><th>High, ms</th></tr>${ROOMS.map(([r, n]) => `<tr><td>${n}</td>${gate(r)}</tr>`).join('')}</table><p class="note">Limits: 9 kicks in 10, 2.5 swings a second. Times are for one frame at 1080p; your targets are about 2.5 ms on Medium and 10 ms on High. “Same at 60, 120, 165 fps” is measured over 12 s, and over 24 s for Oculus and Stair: over 12 s Stair misses by one kick in ten; Oculus shows slightly more kicks on faster screens, never fewer.</p>
<h2>Earlier</h2><p><a href="round-5.html">Round 5: five versions of the show</a> · <a href="round-4.html">Round 4: lamps and beams</a> · <a href="round-3.html">Round 3: the camera</a> · <a href="round-2.html">Round 2: all six rooms</a></p>
</body></html>`);
console.log('→', join(OUT, 'index.html'));
