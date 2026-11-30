#!/usr/bin/env node
// The 1.2.2 review page (verify/review-1.2.2/index.html): Echo's expanded dance, for Abdul to judge.
//   node scripts/echo/review-page.mjs
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'verify/review-1.2.2';
const seg = JSON.parse(readFileSync('verify/echo-1.2.2/segments.json', 'utf8'));
const cmu = JSON.parse(readFileSync('verify/echo-1.2.2/cmu-index.json', 'utf8'));
const tr = JSON.parse(readFileSync('verify/echo-1.2.2/transitions.json', 'utf8'));
const desc = (t) => { const [s, n] = t.split('_').map(Number); return cmu.find((o) => o.s === s && o.t === n)?.d ?? ''; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
if (existsSync('verify/echo-1.2.2/contact.png')) copyFileSync('verify/echo-1.2.2/contact.png', join(OUT, 'moves-contact.png'));

const video = (name, caption) => existsSync(join(OUT, name, 'reel.mp4'))
  ? `<figure><video controls preload="metadata" src="${name}/reel.mp4"></video><figcaption>${caption}</figcaption></figure>`
  : `<figure class="missing"><div>not rendered: ${name}</div><figcaption>${caption}</figcaption></figure>`;

// Moves.
const counts = {};
for (const m of seg.moves) counts[m.vibe] = (counts[m.vibe] ?? 0) + 1;
const exits = new Map(tr.exits.map((e) => [e.move, e]));
const rows = seg.moves.map((m) => `<tr><td>${m.name}</td><td>${m.vibe}</td><td>${m.trial}</td><td>${esc(desc(m.trial))}</td><td>${m.t0}–${m.t1} s</td><td>${(m.t1 - m.t0).toFixed(1)} s · ${m.beats} beats</td><td>${m.level.toFixed(2)}</td><td>${exits.get(m.name)?.good ?? '–'} / ${exits.get(m.name)?.into ?? '–'}</td><td>CMU mocap: free for all uses (ASSETS.md)</td></tr>`).join('');

// Transitions.
const res = tr.results, ok = res.filter((r) => r.ok);
const worst = (k) => Math.max(...ok.map((r) => r[k]));
const byKind = {};
for (const r of res) for (const w of r.why) { const k = w.startsWith('foot slide') ? 'foot slide' : w.startsWith('foot') ? 'into the floor' : w.split(' ')[0]; byKind[k] = (byKind[k] ?? 0) + 1; }
const tempos = [...new Set(res.map((r) => r.bpm))];
const perTempo = tempos.map((t) => { const rr = res.filter((r) => r.bpm === t); return `${t} BPM: ${rr.filter((r) => r.ok).length}/${rr.length}`; }).join(' · ');

// Gates.
const gl = (f, re) => read(join('verify/gates-1.2.2', f)).split('\n').filter((l) => re.test(l)).map((l) => esc(l.replace(/\[[^\]]*\]/, '').trim())).join('\n');
const gates = [gl('syncflicker.log', /^SYNC|FLICKER.*(PASS|FAIL)/), gl('motion.log', /^MOTION/), gl('dt.log', /dt-sweep (PASS|FAIL)/), read('verify/gates-1.2.2/colour.log').trim()].filter(Boolean).join('\n');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>sonora 1.2.2 review: Echo's dance</title><style>
body{background:#08080a;color:#ece7df;font:15px/1.55 Inter,system-ui,sans-serif;max-width:1500px;margin:36px auto;padding:0 24px}
h1{font-weight:600;letter-spacing:-.02em;margin-bottom:4px}h2{font-weight:600;margin:44px 0 10px}p,li{max-width:96ch;color:#cfc8bd}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:18px}figure{margin:0}video{width:100%;background:#000;border:1px solid #222}
figcaption{font:13px "IBM Plex Mono",monospace;color:#aaa;margin-top:6px}.missing div{aspect-ratio:16/9;border:1px dashed #444;display:grid;place-items:center;color:#777}
table{border-collapse:collapse;font:12.5px/1.5 "IBM Plex Mono",monospace;width:100%}td,th{padding:3px 12px 3px 0;text-align:left;border-bottom:1px solid #1d1d20;color:#bdb6ab;vertical-align:top}th{color:#777}
pre{background:#111;padding:14px;overflow:auto;font:12px/1.5 "IBM Plex Mono",monospace;color:#bdb6ab}.box{border:1px solid #333;padding:14px 18px;margin:14px 0}b{color:#ece7df}img{max-width:100%;border:1px solid #222}
</style></head><body>
<h1>sonora 1.2.2 review: Echo's dance</h1>
<p>Echo dances only standing, solo moves now, chosen by the music and joined so the feet stay put. Below: a clip per vibe, three 3-minute runs, a transitions reel, every move with its source and licence, and the numbers. Reply <b>Ship it</b> (with any tweaks) to release 1.2.2.</p>

<div class="box"><b>What I found, and what it means for the target of ~40 moves in four vibes</b>
<ul>
<li><b>${seg.moves.length} moves pass</b>: ${Object.entries(counts).map(([k, v]) => `${v} ${k === 'latin' ? 'Latin' : k === 'grooves' ? (v === 1 ? 'groove' : 'grooves') : k}`).join(', ')}. Every one is standing (no floor moment, no jump), solo, smooth, in place and really danced.</li>
<li><b>CMU is the only source whose terms clearly allow bundling.</b> Motorica (Charleston, jazz, hip-hop) is research-only with no redistribution; AIST++ (house, hip-hop, ballet jazz, solo dancers) needs a commercial licence from AIST for any product built on it. Both are written up in ASSETS.md with quotes.</li>
<li><b>CMU has little groove or Latin that's solo.</b> Its salsa (30 trials) is a couple captured together: one dancer's hand is at the partner 62–91% of every trial, and the free moments are mostly the two waiting for the music. Only one solo salsa stretch survives. No Charleston, house or hip-hop footwork exists in CMU.</li>
<li><b>So the salsa Echo dances in 1.2.1 is partnered</b> (arms in hold with an invisible partner). Under "solo only" it goes in 1.2.2, which is why upbeat songs now lean on the lambada, the one solo salsa and the twist.</li>
</ul>
<b>Your options</b> (none needed to ship this as is):
<ol>
<li>Ship 1.2.2 with these ${seg.moves.length} moves (more contemporary and ballet, thin on grooves and Latin).</li>
<li>Keep 1.2.1's partnered salsa in the upbeat pool despite the partner artefacts (more Latin energy).</li>
<li>Ask for permission: AIST (aistdancedb-ml@aist.go.jp) for AIST++, or Motorica AB (simonal@kth.se) for their dance set; either would fill grooves and Latin/swing properly.</li>
<li>Record or commission a small standing dance set with clear redistribution rights.</li>
</ol></div>

<h2>A clip per vibe</h2><p>Each dances only that vibe's moves (a review-only switch). Contemporary and ballet over a calm pad; grooves and Latin over "I've Been In Love" (~115 BPM).</p>
<div class="grid">${video('vibe-contemporary', 'contemporary · 30 s')}${video('vibe-ballet', 'ballet · 30 s')}${video('vibe-grooves', 'grooves · 30 s (one move: the twist)')}${video('vibe-latin', 'Latin · 30 s (the lambada and one solo salsa)')}</div>

<h2>Three minutes each: calm, groovy, upbeat</h2><p>The music picks: calm leans contemporary and ballet, groovy leans grooves, upbeat leans Latin, drops take the biggest moves. Echo Glow, 960×540 drafts.</p>
<div class="grid">${video('run-calm', 'calm · a looped ambient test pad (no calm song in local-media) · 3:00')}${video('run-groovy', 'groovy · "I\'ve Been In Love", Jungle and Channel Tres (~115 BPM) · 3:00')}${video('run-upbeat', 'upbeat · "I Think She Likes It", Bicycle Ride (130 BPM) · 3:00')}</div>

<h2>Transitions reel</h2><p>A new move every 5 s (review-only) in Echo Visor, whose floor and shadows show any foot slide.</p>
<div class="grid">${video('transitions', 'transitions every 5 s · Visor · 60 s')}</div>

<h2>How moves join</h2>
<ul>
<li>Every ordered pair of moves is danced at ${tempos.join(', ')} BPM, twice (the planner picks at random among near-equal entries): <b>${ok.length} of ${res.length}</b> joins pass (${perTempo}).</li>
<li>Tests per join: pose jump (joint speed ≤ 1.6× and acceleration ≤ 3.2× either move's own peak), foot slide (a held foot may travel ≤ 5 cm more than the move's own foot), floor (≤ 4 cm under either move's lowest foot). Failures: ${Object.entries(byKind).map(([k, v]) => `${v} ${k}`).join(', ')}.</li>
<li>Worst passing join: speed ${worst('speed')}×, acceleration ${worst('accel')}×, foot slide ${worst('slide')} cm, ${worst('sink')} cm under the lowest foot.</li>
<li>A pair that fails is blocked at that tempo (${tr.blocked.length} pairs blocked at some tempo); every move keeps at least 3 clean exits at every tempo (the table: worst-tempo exits / entries).</li>
<li>How: the new move is placed so its planted foot lands on the dancer's planted foot; the rest of the pose glides (inertialization, 0.14–0.6 s); a foot the new move holds still is locked across the floor during the glide (knee re-solved), let go when it lifts; exits prefer the music's bar lines; never the same move twice in a row, not again within three others.</li>
</ul>

<h2>The moves</h2><p>Source: CMU Graphics Lab Motion Capture Database (licence: "free for all uses"; acknowledged in About). Energy: 0 = calmest, 1 = most driving.</p>
<table><tr><th>move</th><th>vibe</th><th>trial</th><th>CMU description</th><th>from the trial</th><th>length</th><th>energy</th><th>exits / entries</th><th>licence</th></tr>${rows}</table>
<p><img src="moves-contact.png" alt="Every move: front and side stick figures, pelvis and foot traces"></p>

<h2>Gates (Echo, every look)</h2><pre>${gates || 'not run yet'}</pre>
</body></html>`;
writeFileSync(join(OUT, 'index.html'), html);
console.log(join(OUT, 'index.html'));
