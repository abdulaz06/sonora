// 1.3 Review 1 page: verify/review-1.3a/index.html (local only: it holds real-song clips).
//   node scripts/review-13a.mjs
// Reads verify/echo-1.3/* (move build, goofy calibration, transition test), verify/review-1.3a/* (variety gate, real
// song runs, prototype clips, costs) and writes one page.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.3a', E = 'verify/echo-1.3';
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const json = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const copy = (from, to) => { if (existsSync(from)) { copyFileSync(from, join(OUT, to)); return to; } return null; };

// ── Echo ────────────────────────────────────────────────────────
const build = json(join(E, 'build.json'));
const count = (list, key) => list.reduce((m, x) => { const k = key(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});
const OLD = { contemporary: 11, ballet: 3, grooves: 1, latin: 2 };
const openBy = build ? count(build.open, (x) => `${x.vibe} / ${x.kind}`) : {};
const privBy = build ? count(build.private, (x) => `${x.vibe} / ${x.kind}`) : {};
const vibeOpen = build ? count(build.open, (x) => x.vibe) : {};
const vibePriv = build ? count(build.private, (x) => x.vibe) : {};
const vibes = [...new Set([...Object.keys(OLD), ...Object.keys(vibeOpen), ...Object.keys(vibePriv)])];
const countsTable = `<table><tr><th>vibe</th><th>1.2.2</th><th>1.3 open (web + desktop)</th><th>1.3 with the private set (desktop)</th></tr>
${vibes.map((v) => `<tr><td>${v}</td><td>${OLD[v] ?? 0}</td><td>${vibeOpen[v] ?? 0} (${2 * (vibeOpen[v] ?? 0)} with mirrors)</td><td>${(vibeOpen[v] ?? 0) + (vibePriv[v] ?? 0)} (${2 * ((vibeOpen[v] ?? 0) + (vibePriv[v] ?? 0))} with mirrors)</td></tr>`).join('')}
<tr><th>total</th><th>17</th><th>${build?.open.length} (${2 * build?.open.length})</th><th>${build?.open.length + build?.private.length} (${2 * (build?.open.length + build?.private.length)})</th></tr></table>
<p class="note">By kind: open ${esc(JSON.stringify(openBy))}; private ${esc(JSON.stringify(privBy))}.</p>`;

const variety = json(join(OUT, 'variety.json'));
const varietyTable = variety ? `<table><tr><th>test track</th><th>set</th><th>changes</th><th>distinct (ignoring mirrors)</th><th>most of one move</th><th>shortest repeat gap</th></tr>
${variety.results.map((r) => `<tr><td>${r.track}</td><td>${r.mode}</td><td>${r.changes}</td><td class="${r.mode === '1.3' ? (r.distinct >= 20 ? 'pass' : 'fail') : ''}">${r.distinct} (${r.distinctBase})</td><td class="${r.mode === '1.3' ? (r.maxRepeat <= 2 ? 'pass' : 'fail') : ''}">${r.maxRepeat}×</td><td>${r.shortestGap ?? '—'} s</td></tr>`).join('')}</table>
<p>Gate (1.3: ≥ ${variety.gate.distinct} distinct moves in 3 minutes, no move more than ${variety.gate.maxRepeat}×): <b class="${variety.pass ? 'pass' : 'fail'}">${variety.pass ? 'PASS' : 'FAIL'}</b>. Three minutes per track (looped), default move changes (every 10 s), Echo Glow.</p>` : '<p class="miss">variety gate pending</p>';

const cal = json(join(E, 'goofy-cal.json')) ?? [];
const CUT = 0.8;
const sets = [...new Set(cal.map((c) => c.set))];
const med = (xs) => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
const calTable = `<table><tr><th>calibration set</th><th>moves</th><th>lowest</th><th>median</th><th>highest</th><th>over the cut</th></tr>${sets.map((k) => { const v = cal.filter((c) => c.set === k).map((c) => c.score); return `<tr><td>${k}</td><td>${v.length}</td><td>${Math.min(...v).toFixed(2)}</td><td>${med(v).toFixed(2)}</td><td>${Math.max(...v).toFixed(2)}</td><td>${v.filter((x) => x >= CUT).length}</td></tr>`; }).join('')}</table>
<p class="note">removed = moves taken out in 1.2.1 / 1.2.2 for looking wrong; shipped = 1.2.2's set (its one move over the cut is the twist); mixamo = every Mixamo file. These score whole files; the set builder scores each cut phrase, so a file just under the cut can still lose its phrases (the rejected list below). Nearest the cut:</p>
<table><tr><th>set</th><th>move</th><th>goofy score (worst 8 s)</th></tr>${[...cal].sort((a, b) => Math.abs(a.score - CUT) - Math.abs(b.score - CUT)).slice(0, 16).sort((a, b) => b.score - a.score).map((c) => `<tr><td>${c.set}</td><td>${esc(c.name)}</td><td class="${c.score >= CUT ? 'fail' : 'pass'}">${c.score.toFixed(2)}</td></tr>`).join('')}</table>`;
copy(join(E, 'goofy-sheet.png'), 'goofy-sheet.png');
copy(join(E, 'posematch.png'), 'posematch.png');
copy(join(E, 'twist-glow', 'f00012.jpg'), 'twist-glow.jpg');
for (const f of ['moves-13-sheet/contact.png', 'mx-sheet/contact.png']) copy(join(E, f), f.replace('/contact', ''));
const rejected = build?.rejectedMixamo ?? [];

const tt = read(join(E, 'tt13.log')).split(/[\r\n]+/).filter((l) => l.trim() && !/^\d+\/\d+ \(/.test(l)).join('\n');
const gate = (f) => read(f).split('\n').filter((l) => /SYNC|PASS|FAIL/.test(l)).map((l) => l.replace(/, median rise.*regional/, ', regional')).join('\n');
const gatesHtml = `<h3>Echo (final move file)</h3><pre>${esc(gate('verify/gates-1.3/final/syncflicker.log'))}</pre>
<h3>Echo frame-rate independence (60 / 120 / 165 fps)</h3><pre>${esc(read('verify/gates-1.3/dt.log').split('\n').filter((l) => /dt-sweep/.test(l)).join('\n'))}</pre>
<h3>Kaleido over every style</h3><pre>${esc(gate('verify/gates-1.3/filters.log'))}</pre>
<p class="note">Silk fails the one-frame step with or without a filter: its own drop inversion (D68, 0.64–0.77 in every run since 1.0, reported, not gated). Echo under Kaleido shows 9 of 23 kicks (alone: 23): the fold samples a wedge beside the dancer. Left for your call (D114).</p>
<h3>Prototypes</h3><pre>${esc(gate('verify/gates-1.3/protos/syncflicker.log').split('\n').filter((l) => !/laser/.test(l)).join('\n'))}\n${esc(gate('verify/gates-1.3/laser/syncflicker.log'))}</pre>
<p class="note">Sync here is the whole-screen test; the scenes that answer kicks in one place (Nebula's filaments, Meadow's flowers, Monolith's blocks) show up in the regional count. Horizon reads kicks in 10 of 23 regions: its ring pulse is small on screen, so it would need a stronger kick response in Part C. Laser was fixed after its first run (step 0.43 → 0.08, D114).</p>
<h3>App and site</h3><p>tsc clean; vitest 76/76 (11 files); smoke test passes; DSP parity OK; astro check 0 errors; Lighthouse (performance · accessibility · best practices · SEO): home 100·100·100·100 mobile and desktop, engineering 100 ×4 both, /live 100 ×4 mobile, 95·95·100·100 desktop (last logged: 47·92·100·100).</p>
<h3>Builds</h3><p>Desktop (<code>tauri build --no-bundle</code>): with the private file 48.8 MB, the file inside; without it 48.0 MB, no reference, dances the open set. Web build and site: no private file, no reference to it.</p>`;
const runs = json(join(OUT, 'runs', 'summary.json')) ?? [];
const runs122 = json(join(OUT, 'runs-122', 'summary.json')) ?? [];

// ── Prototypes ──────────────────────────────────────────────────
const cost = (file) => Object.fromEntries(read(join(OUT, file)).split('\n').filter((l) => l.startsWith('COST')).map((l) => { const m = l.match(/^COST (\S+) medium: median ([\d.]+)/); return m ? [m[1], Number(m[2])] : null; }).filter(Boolean));
const c1080 = cost('cost-1080.txt'), c1600 = cost('cost-1600.txt');
const PROTOS = [
  { id: 'cosmos-nebula', title: 'Cosmos · Nebula', combo: 'cosmos:nebula:flat', song: 'SILVER BULLET, "Nobody Else" (build → drop)', layers: [
    'mids → inflow: three slow orbiting emitters feed H-alpha / OIII gas into Ink\'s fluid solver',
    'kicks → filaments ignite: hot, detailed splats with an outward push',
    'bass → shock shells sweep out and brighten the gas they cross (and push it)',
    'hats → stars twinkle (three parallax layers, dimmed by dust lanes)',
    'build → more inflow and stirring; drop → a star flashes at the centre (flash guard) and a big shell; breakdown → calmer, dimmer gas, thicker dust'] },
  { id: 'cosmos-horizon', title: 'Cosmos · Horizon', combo: 'cosmos:horizon:flat', song: 'SAM WAITIN, "Aftermath" (into the drop)', layers: [
    'kicks → the photon ring pulses and a brightness wave runs out through the disk',
    'hats → hot clumps fall in, spiralling faster near the hole',
    'bass → disk heat and the ring\'s glow',
    'build → the disk spins faster; drop → polar jets, the camera swings closer; breakdown → the disk cools, the camera drifts top-down',
    'camera orbits between edge-on and top-down; lensing is screen-space (thin lens), the near disk drawn on top'] },
  { id: 'ferro', title: 'Ferro', combo: 'ferro:ferro:flat', song: 'Bicycle Ride, "I Think She Likes It" (build → drop)', layers: [
    'bass → the field: the hex spike lattice rises and sharpens',
    'kicks → spikes jab and the softboxes pulse',
    'mids → the magnet travels faster, the lattice shimmers',
    'hats → rim glints on the spike tips',
    'build → field climbs, camera pushes in; drop → a crown of tall spikes rings the magnet; breakdown → a calm mirror with slow ripples'] },
  { id: 'meadow', title: 'Meadow', combo: 'meadow:meadow:flat', song: 'Jungle & Channel Tres, "I\'ve Been In Love" (groove, build)', layers: [
    'mids → wind: gusts sweep across the field',
    'bass → shockwave rings flatten the grass outward as they pass',
    'kicks → flower heads pulse open and brighten',
    'hats → pollen glints; calm parts bring out fireflies',
    'build → wind rises, sun sinks; drop → a big ring and a burst of pollen; breakdown → still air'] },
  { id: 'monolith', title: 'Monolith', combo: 'monolith:monolith:flat', song: 'SILVER BULLET, "Nobody Else" (build → drop)', layers: [
    'kicks → blocks punch out of the walls toward the camera',
    'snares / hats → light shafts flare (broad on snares, thin flickers on hats)',
    'bass → the haze thickens and glows; mids → blocks breathe in and out',
    'build → the flight speeds up and the canyon narrows; drop → the walls part and the ceiling lifts into an atrium',
    'breakdown → slow drift, long shafts'] },
  { id: 'laser', title: 'Laser', combo: 'laser:laser:flat', song: 'SAM WAITIN, "Aftermath" (into the drop)', layers: [
    'kicks → beams fire and the fans snap to a new spread',
    'hats → a fine scan flickers across the sheets',
    'bass → thicker haze (wider, softer beams); mids → the rig sweeps',
    'build → scans speed up, beams narrow; drop → a tunnel of beams round the camera, strobes through the flash guard',
    'breakdown → a single slow sheet'] },
  { id: 'echo-silk', title: 'Echo · Silk (look)', combo: 'echo:silk:flat', song: 'Bicycle Ride, "I Think She Likes It" (build → drop)', layers: [
    'the dance (1.3 set) → 7,000 particles bound to the bones, each on a spring of its own stiffness: the loose ones trail as ribbons in the smear buffer',
    'kicks → springs loosen (ribbons stretch) and brighten',
    'drop → ribbons flung outward, then settle; echoes fan out as in Glow',
    'level → glow; fade → brightness'] },
  { id: 'echo-smoke', title: 'Echo · Smoke (look)', combo: 'echo:smoke:flat', song: 'SILVER BULLET, "Nobody Else" (build → drop)', layers: [
    'the dance → a soft cloud of 3,200 particles on the body',
    'beats → a share blows off along swirling noise, rises and thins, then returns (more with the kick)',
    'drop → the whole body disperses, then re-forms over a few seconds',
    'kicks → the smoke warms toward the highlight colour'] },
  { id: 'kaleido-ink', title: 'Kaleido filter (6-way, over Ink Glow)', combo: 'ink:glow:flat:kaleido:6', song: 'Bicycle Ride, "I Think She Likes It" (drop)', layers: [
    'a global filter: the frame folded into 2 / 4 / 6 / 8 mirrored wedges round a slowly drifting centre; the wedges turn slowly',
    'reacts through whatever style is under it; costs under 0.1 ms (budget 0.3 ms)'] },
];
const budget = (v, lim) => (v === undefined ? '—' : `<span class="${v <= lim ? 'pass' : 'fail'}">${v.toFixed(2)} ms</span>`);
const protoHtml = PROTOS.map((p) => `<section id="${p.id}"><h3>${esc(p.title)}</h3>
<div class="media">${existsSync(join(OUT, `${p.id}-clip.mp4`)) ? `<video src="${p.id}-clip.mp4" controls preload="none" poster="${p.id}-frame.jpg"></video>` : '<p class="miss">clip pending</p>'}
${existsSync(join(OUT, `${p.id}-916.jpg`)) ? `<img class="p916" src="${p.id}-916.jpg" alt="9:16">` : ''}</div>
<p class="note">Song: ${esc(p.song)}. 25 s, Medium quality.</p>
<ul>${p.layers.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
<table><tr><th>frame cost</th><td>1080p Medium ${budget(c1080[p.combo], 2.0)} (limit 2.0) · 2560×1600 ${budget(c1600[p.combo], 2.5)} (limit 2.5)</td></tr></table>
<p class="ask">Keep for Part C? <b>yes / no</b></p></section>`).join('');

const refs = `<table><tr><th>reference (this GPU, Medium)</th><td>1080p: Silk ${c1080['silk:silk:flat'] ?? '—'}, Ink Glow ${c1080['ink:glow:flat'] ?? '—'}, Echo Glow ${c1080['echo:glow:flat'] ?? '—'} ms · 2560×1600: Silk ${c1600['silk:silk:flat'] ?? '—'}, Ink ${c1600['ink:glow:flat'] ?? '—'}, Echo Glow ${c1600['echo:glow:flat'] ?? '—'} ms. Lagging on the Mac (measured earlier): Voyage 3.8–4.0, Glass 2.9–4.4, Visor/Mask 6.2 ms at 1080p.</td></tr></table>`;

const runRows = (list) => list.map((r) => `<tr><td>${esc(r.label)}</td><td>${esc(r.song)}</td><td>${r.changes}</td><td>${r.distinct} (${r.distinctBase})</td><td>${r.maxRepeat}×</td><td>${r.shortestGap ?? '—'} s</td></tr>`).join('');
const runsHtml = `<table><tr><th>run</th><th>song</th><th>changes</th><th>distinct (ignoring mirrors)</th><th>most of one</th><th>shortest gap</th></tr>
${runs122.length ? `<tr><th colspan="6">1.2.2 set</th></tr>${runRows(runs122)}` : ''}<tr><th colspan="6">1.3 set (open + private, as the desktop app)</th></tr>${runRows(runs)}</table>
${runs.map((r) => `<h4>${esc(r.label)}: ${esc(r.song)}</h4><img class="sheet" src="runs/${r.label}-sheet.jpg" alt="">`).join('')}`;

const summary = read(join(OUT, 'summary.html'));
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.3 · review 1</title>
<style>
body{background:#08080a;color:#ece7df;font:14px/1.55 "IBM Plex Mono",Consolas,monospace;margin:0;padding:32px 40px;max-width:1400px}
h1{font-size:20px;letter-spacing:.12em;text-transform:uppercase}h2{margin-top:48px;border-top:1px solid rgba(236,231,223,.12);padding-top:16px;letter-spacing:.1em;text-transform:uppercase;font-size:15px}
h3{font-size:14px;margin:28px 0 8px}h4{font-size:13px;margin:18px 0 6px;color:rgba(236,231,223,.75)}section{margin-bottom:34px}.media{display:flex;gap:16px;align-items:flex-start}
video{width:960px;max-width:72vw;background:#000}.p916{height:540px}.sheet{width:100%}
table{border-collapse:collapse;margin-top:8px;font-size:12px}th{text-align:left;color:rgba(236,231,223,.6);font-weight:400;vertical-align:top;padding:2px 12px 2px 0}
td{padding:2px 12px 2px 0;border-bottom:1px solid rgba(236,231,223,.06)}.fail{color:#ff8a7a}.pass{color:#b9e3b0}pre{white-space:pre-wrap;font-size:12px;color:rgba(236,231,223,.8)}
a{color:#ece7df}.miss{color:rgba(236,231,223,.4)}nav a{margin-right:12px}.note{color:rgba(236,231,223,.65);font-size:12px}.ask{color:#f2d27a}
img{max-width:100%}ul{margin:6px 0 6px 18px;padding:0}li{margin:2px 0}
</style></head><body>
<h1>sonora 1.3 · review 1</h1>
<nav><a href="#summary">summary</a><a href="#echo">echo</a><a href="#protos">prototypes</a><a href="#gates">gates</a><a href="#private">private moves</a><a href="#sources">sources</a></nav>
<h2 id="summary">summary</h2>${summary}
<h2 id="echo">Echo's moves</h2>
<h3>Move counts by vibe, 1.2.2 → 1.3</h3>${countsTable}
<h3>Variety gate (generated test tracks), 1.2.2 vs 1.3</h3>${varietyTable}
<h3>Three minutes on real songs (a frame every 6 s, the move being danced under each)</h3><p class="note">Echo Glow, the desktop set (open + private). There's no truly calm real song in local-media; "calm" is the one with the fewest onsets (Jonty, "Fired Up"). The generated ambient pad is in the variety gate above.</p>${runsHtml}
<h3>Transitions</h3>
${existsSync(join(OUT, 'echo-transitions-clip.mp4')) ? `<video src="echo-transitions-clip.mp4" controls preload="none" poster="echo-transitions-frame.jpg"></video><p class="note">Transitions reel: Echo Glow changing move every 4 s (the app's fastest is every 10 s) on a real song, so many joins in a row.</p>` : ''}
<pre>${esc(tt)}</pre>
<p class="note">Every move into every other (and every mirror) at 90 / 124 / 150 / 174 BPM. A join fails on any teleport (a joint jumping more than 25 cm in one frame), speed over 1.6× or acceleration over 3.2× either move's own peak, a root step over 1.8× its own, a held foot sliding over 5 cm, or a foot over 4 cm into the floor. Failed joins are blocked at those tempos (written into the move files); the dance never plans one.</p>
<h3>Goofy score</h3>
<p>Screenshot move found: <b>CMU 141_12, the twist</b> (deep repeated knee bends while bouncing, elbows out at chest height; goofy 3.23). Removed.</p>
<div class="media">${existsSync(join(OUT, 'twist-glow.jpg')) ? '<img src="twist-glow.jpg" style="width:48%" alt="the twist in Echo Glow">' : ''}${existsSync(join(OUT, 'posematch.png')) ? '<img src="posematch.png" style="width:48%" alt="pose match">' : ''}</div>
${calTable}
<p class="note">Cut at 0.8. The sheet shows the moves nearest the cut (above it: removed; below: kept).</p>
<img class="sheet" src="goofy-sheet.png" alt="near the cut">
<h3>The new set (front-view contact sheets)</h3>
<img class="sheet" src="moves-13-sheet.png" alt="open set"><img class="sheet" src="mx-sheet.png" alt="private set">
<h3>Mixamo rejected (${rejected.length})</h3><table>${rejected.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.why.join('; '))}</td></tr>`).join('')}</table>
<h2 id="protos">Prototypes</h2>${refs}${protoHtml}
<h2 id="gates">Gates</h2>${gatesHtml}
<h2 id="private">Private moves (Mixamo): what's needed from you</h2>${read(join(OUT, 'private-steps.html'))}
<h2 id="sources">Sources and licences (ASSETS.md)</h2><pre>${esc(read('ASSETS.md').split('## Glyph filter characters')[0].split('## Echo motion data (')[1] ? '## Echo motion data (' + read('ASSETS.md').split('## Glyph filter characters')[0].split('## Echo motion data (')[1] : '')}</pre>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), page);
console.log(`→ ${join(OUT, 'index.html')}`);
