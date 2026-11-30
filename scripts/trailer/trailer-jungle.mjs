#!/usr/bin/env node
// The sonora 1.2 trailer on "I've Been In Love" (Jungle, Channel Tres): about 60 s from the song's first two
// minutes, Echo dancing on the first drop (its looks stacked in a 9:16 panel), then Glass, Silk Helix, and Voyage
// under the filters; album colours from the Volcano cover; a "new in sonora 1.2" slide and the now-playing toast
// at the start, a label at each style change, the lockup at the end.
//
// The song's own bar grid sits half a beat off its kicks (the build's off-beat hats lead the detector), so cuts
// here sit on the kicks: bars counted from the drop's first kick (40.9 s), each snapped to the nearest kick.
//
//   node scripts/trailer/trailer-jungle.mjs            every draft's plan (A to E) → local-media/trailer/drafts
//   DRAFT=E node scripts/trailer/trailer-jungle.mjs     one of them
//   FINAL=1 …                                           60 fps finals: 3840×2160, or 2160×3840 for E (9:16)
//                                                       (drafts render at 30 fps: 1280×720, or 720×1280)
//   npm run reel -- local-media/trailer/drafts/<name>.plan.json --draft
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyse, findCover, listSongs, MEDIA, mmss } from '../reel/lib.mjs';
import { styleLine } from '../reel/plan-lib.mjs';

const song = listSongs().find((s) => s.slug.startsWith('jungle-channel-tres-i-ve-been-in-love'));
if (!song) throw new Error('song not found: local-media/songs/Jungle, Channel Tres - I\'ve Been In Love.mp3');
const a = analyse(song);
const FPS = a.fps ?? 60;

// Kicks: where the bass envelope first crosses 0.6.
const B = a.curve.bass;
const kicks = [];
for (let i = 1; i < B.length; i++) if (B[i] > 0.6 && B[i - 1] <= 0.6) kicks.push(i / FPS);
const DROP = 40.88, BAR = a.beatPeriod * 4;
const snap = (t) => {
  let best = t, bd = 0.12;
  for (const k of kicks) { const d = Math.abs(k - t); if (d < bd) { bd = d; best = k; } }
  return +best.toFixed(3);
};
/** Bar n from the drop (negative: before it), on its kick. */
const K = (n) => snap(DROP + n * BAR);

const full = !!process.env.FINAL;
const ALBUM_MONO = { album: true, mono: true };
const ALBUM = { album: true };
const SUB = 'echo · glass · silk helix · filters';

const helixDepth = { style: 'silk', variant: 'helix', depth: true };
const helixFlat = { style: 'silk', variant: 'helix', depth: false };
const glass = (variant) => ({ style: 'glass', variant, depth: false });
const echo = (variant) => ({ style: 'echo', variant, depth: false });
const voyage = (variant, filter) => ({ style: 'voyage', variant, depth: false, ...(filter ? { filter, label: `voyage · ${variant} + ${filter.split(':')[0] === 'reeded' ? 'reeded glass' : filter.split(':')[0]}` } : {}) });
const echoPanel = { style: 'echo', variant: 'glow', depth: false, label: 'echo · glow / visor / mask', panel: [{ variant: 'glow' }, { variant: 'visor' }, { variant: 'mask' }] };

const DRAFTS = {
  // A: the build into the drop. Silk Helix carries the build, Bubbles the hush before it, Echo's three looks hit
  // with the drop, then a full-frame tour.
  A: {
    name: 'jungle-A-build',
    from: -7, to: 22, palette: ALBUM_MONO,
    shots: [
      [-7, helixDepth], [-3, glass('bubbles')], [0, echoPanel], [4, echo('visor')], [6, glass('fins')],
      [8, glass('chrome')], [11, glass('slats')], [13, helixFlat], [15, voyage('city', 'reeded:radial')],
      [17, voyage('void', 'glyph:large')], [19, echo('glow')],
    ],
    lockup: 20, slide: [0.5, 4.5], toast: 4.8, firstLabel: 4.7,
  },
  // B: a cold open two bars before the drop, faster cuts, the album's full palette (not one colour family).
  B: {
    name: 'jungle-B-coldopen',
    from: -2, to: 27, palette: ALBUM,
    shots: [
      [-2, helixDepth], [0, echoPanel], [4, echo('mask')], [6, glass('chrome')], [8, glass('bubbles')],
      [10, glass('fins')], [12, glass('slats')], [14, { ...helixDepth }], [16, voyage('void', 'glyph:large')],
      [18, voyage('ocean', 'reeded:vertical')], [20, helixFlat], [22, echo('visor')],
    ],
    lockup: 25, slide: [0.3, 3.8], toast: 4.3, firstLabel: null,
  },
  // C: panels for every family: Echo's looks on the drop, then Glass's, then one Voyage shot three ways (no filter,
  // glyph, reeded glass), each followed by one look full frame.
  C: {
    name: 'jungle-C-panels',
    from: -7, to: 22, palette: ALBUM_MONO,
    shots: [
      [-7, helixDepth], [-3, glass('slats')], [0, echoPanel], [4, echo('visor')],
      [6, { ...glass('bubbles'), label: 'glass · bubbles / fins / chrome', panel: [{ variant: 'bubbles' }, { variant: 'fins' }, { variant: 'chrome' }] }],
      [9, glass('chrome')], [12, helixFlat],
      [14, { ...voyage('void'), label: 'filters · none / glyph / reeded glass', panel: [{ tag: 'no filter' }, { filter: 'glyph:large', tag: 'glyph' }, { filter: 'reeded:radial', tag: 'reeded glass' }] }],
      [17, voyage('city', 'reeded:radial')], [19, echo('mask')],
    ],
    lockup: 20, slide: [0.5, 4.5], toast: 4.8, firstLabel: 4.7,
  },
  // D (after the notes on A): about two minutes, no rush. A long intro (Silk Helix, then Bubbles), Echo Glow from the
  // build (19 s before the first vocal, which lands on the drop) through the drop, Echo's three looks stacked a few bars
  // after it, every Glass look with time to breathe, the filters introduced as filters (a card, then one scene three
  // ways, then each over another style), and Echo in its suit for the song's second lift (1:47), under the lockup.
  D: {
    name: 'jungle-D-long',
    from: -19, to: 36, palette: ALBUM_MONO,
    shots: [
      [-19, helixDepth], [-14, glass('bubbles')], [-9, echo('glow')],
      [4, { ...echoPanel, label: 'echo · three looks: glow / visor / mask' }],
      [10, glass('fins')], [14, glass('chrome')], [18, glass('slats')],
      [21, { ...voyage('city'), noLabel: true }],
      [23, { ...voyage('city'), label: 'filters: one style, three ways', panel: [{ tag: 'no filter' }, { filter: 'glyph:large', tag: 'glyph' }, { filter: 'reeded:radial', tag: 'reeded glass' }] }],
      [27, { ...echo('glow'), filter: 'glyph:large', label: 'echo · glow + glyph filter' }],
      [29, { ...glass('chrome'), filter: 'reeded:radial', label: 'glass · chrome + reeded glass filter' }],
      [31, helixDepth], [32, echo('visor')],
    ],
    cards: [[21, 23, 'new: filters', 'not a style: a filter goes over any style · glyph · reeded glass']],
    events: [[32, 'drop']],
    lockup: 34, slide: [0.5, 4.5], toast: 4.8, firstLabel: 4.7,
  },
  // E (after the notes on D): D's cut in 9:16 for Reels. Every shot a full-width 16:9 screen in the middle, Night
  // above and below; the three-screen parts slide two more full-width screens out above and below the one playing
  // (the look that continues stays in the middle), and back in for the next cut. Each mode gets a card above the
  // picture on its cut (kicker, name, one line), fading after a few seconds; the mark sits below the picture.
  E: {
    name: 'jungle-E-vertical', layout: 'stack',
    from: -19, to: 36, palette: ALBUM_MONO,
    shots: [
      [-19, helixDepth], [-14, glass('bubbles')], [-9, echo('glow')],
      [4, { ...echo('glow'), panel: [{ variant: 'visor', tag: 'echo · visor' }, { variant: 'glow', tag: 'echo · glow' }, { variant: 'mask', tag: 'echo · mask' }] }],
      [10, glass('fins')], [14, glass('chrome')], [18, glass('slats')],
      [21, { ...voyage('city'), card: { kicker: 'also new', title: 'filters', line: 'not a style: a filter goes over any style', hold: true } }],
      [23, { ...voyage('city'), panel: [{ filter: 'glyph:large', tag: 'glyph filter' }, { tag: 'no filter' }, { filter: 'reeded:radial', tag: 'reeded glass filter' }] }],
      [27, { ...echo('glow'), filter: 'glyph:large', card: { kicker: 'new filter', title: 'glyph', line: 'the picture redrawn in characters, over echo glow' } }],
      [29, { ...glass('chrome'), filter: 'reeded:radial', card: { kicker: 'new filter', title: 'reeded glass', line: 'ribbed glass over the picture, over glass chrome' } }],
      [31, helixDepth], [32, echo('visor')],
    ],
    events: [[32, 'drop']],
    lockup: 34, slide: [0.5, 4.5], toast: 4.8, firstCard: 4.7,
  },
};

// The stack layout's mode cards: the kicker, the style (Bone) and look (dimmer), one line on what it does.
const CARDS = {
  'silk:helix': { kicker: 'new look', title: 'silk', dim: 'helix', line: 'threads of light twisting round a ringed column' },
  'glass:bubbles': { kicker: 'new style', title: 'glass', dim: 'bubbles', line: 'glass bubbles that swell on every kick' },
  'glass:fins': { kicker: 'new style', title: 'glass', dim: 'fins', line: 'an endless ribbon of glass under the stars' },
  'glass:chrome': { kicker: 'new style', title: 'glass', dim: 'chrome', line: 'mirror-ball planets, ringing on every kick' },
  'glass:slats': { kicker: 'new style', title: 'glass', dim: 'slats', line: 'glass slats flipping like dominoes on the kick' },
  'echo:glow': { kicker: 'new style', title: 'echo', dim: 'glow', line: 'a dancer made of light, on your beat' },
  'echo:visor': { kicker: 'new style', title: 'echo', dim: 'visor', line: 'a dancer in a sharp suit and a robot helmet' },
  'echo:mask': { kicker: 'new style', title: 'echo', dim: 'mask', line: 'a sharp suit, a full black visor in a chrome frame' },
};
/** A card's time on screen (s): it rises in on the cut and fades out after this (sooner if the next cut comes first). */
const CARD_SPAN = 3.2;
function bandCards(d, shots, W0, cardAt) {
  const out = [{ num: '1.2', lockup: true, title: 'new in 1.2', line: 'echo · glass · silk helix · filters', at: +(W0 + d.slide[0]).toFixed(3), end: +(W0 + d.slide[1]).toFixed(3), fadeIn: 0.5, fadeOut: 0.4 }];
  for (const [i, s] of shots.entries()) {
    if (s.panel) continue;
    const c = s.card ?? CARDS[`${s.style}:${s.variant}`];
    if (!c) continue;
    const next = shots[i + 1]?.at ?? cardAt;
    const at = i === 0 ? W0 + d.firstCard : s.at + 0.12;
    const end = c.hold ? next - 0.25 : Math.min(at + CARD_SPAN, next - 0.15);
    out.push({ num: '1.2', kicker: c.kicker, title: c.title, dim: c.dim, line: c.line, at: +at.toFixed(3), end: +end.toFixed(3) });
  }
  return out;
}

const which = process.env.DRAFT ? [process.env.DRAFT.toUpperCase()] : Object.keys(DRAFTS);
const dir = join(MEDIA, 'trailer', 'drafts');
mkdirSync(dir, { recursive: true });
for (const id of which) {
  const d = DRAFTS[id];
  if (!d) throw new Error(`no draft ${id} (A to E)`);
  const W0 = K(d.from), W1 = K(d.to);
  const shots = d.shots.map(([n, s]) => ({ at: K(n), ...s, palette: d.palette }));
  // The first shot's label waits for the slide (none when the shot is gone by then).
  if (d.firstLabel === null) shots[0].noLabel = true; else shots[0].labelDelay = d.firstLabel;
  const cardAt = K(d.lockup);
  const name = `${d.name}${full ? '-final' : ''}`;
  const stack = d.layout === 'stack';
  const plan = stack ? {
    format: 'trailer', layout: 'stack', song: song.file, title: 'I\'ve Been In Love', artist: 'Jungle, Channel Tres', cover: findCover(song),
    window: { start: W0, end: W1 },
    size: full ? [2160, 3840] : [1080, 1920], draftSize: [720, 1280],
    fps: 60, quality: 'high', supersample: 1, preroll: 'full',
    events: [{ at: K(0), type: 'drop' }, ...(d.events ?? []).map(([n, type]) => ({ at: K(n), type }))],
    shots, labels: false, bandCards: bandCards(d, shots, W0, cardAt), bandMark: true,
    nowPlaying: [+(W0 + d.toast).toFixed(3)], text: 'none', mark: false,
    card: { at: cardAt, line: 'see your music.' }, fadeIn: 0.6, coverAt: K(1) + 0.4,
    name, out: `local-media/trailer/drafts/${name}`,
    ...(full ? { encode: { crf: 14, maxrate: '120M', bufsize: '240M' } } : {}),
  } : {
    format: 'trailer', song: song.file, title: 'I\'ve Been In Love', artist: 'Jungle, Channel Tres', cover: findCover(song),
    window: { start: W0, end: W1 },
    size: full ? [3840, 2160] : [1920, 1080], draftSize: [1280, 720],
    fps: 60, quality: 'high', supersample: 1, preroll: 'full',
    events: [{ at: K(0), type: 'drop' }, ...(d.events ?? []).map(([n, type]) => ({ at: K(n), type }))],
    shots, labels: true, labelPalette: false,
    textCards: [
      { text: 'new in sonora 1.2', sub: SUB, at: +(W0 + d.slide[0]).toFixed(3), end: +(W0 + d.slide[1]).toFixed(3), fadeIn: 0.5, fadeOut: 0.4 },
      ...(d.cards ?? []).map(([a, b, text, sub]) => ({ text, sub, at: +(K(a) + 0.3).toFixed(3), end: +(K(b) - 0.2).toFixed(3), fadeIn: 0.5, fadeOut: 0.4 })),
    ],
    nowPlaying: [+(W0 + d.toast).toFixed(3)], text: 'none', mark: false,
    card: { at: cardAt, line: 'see your music.' }, fadeIn: 0.6, coverAt: K(1) + 0.4,
    name, out: `local-media/trailer/drafts/${name}`,
    ...(full ? { encode: { crf: 14, maxrate: '120M', bufsize: '240M' } } : {}),
  };
  const dur = (i) => (shots[i + 1]?.at ?? W1) - shots[i].at;
  console.log(`\n${name}: ${mmss(W0)}–${mmss(W1)} (${(W1 - W0).toFixed(1)} s)`);
  console.log(shots.map((s, i) => `  ${mmss(s.at)} +${(s.at - W0).toFixed(1).padStart(4)} s  ${(s.label ?? styleLine(s, false)).padEnd(38)} ${dur(i).toFixed(1)} s`).join('\n'));
  console.log(`  lockup ${mmss(cardAt)} (+${(cardAt - W0).toFixed(1)} s)`);
  writeFileSync(join(dir, `${name}.plan.json`), JSON.stringify(plan, null, 1));
}
