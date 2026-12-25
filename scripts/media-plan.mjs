// Media plan: every thumbnail / preview loop the app (and the landing page)
// ships. Rendered by scripts/media.mjs from the engine in audio time.
//
// Fields
//   name        output base name: <style>, <style>-<look>, <style>-view-<depth|flat>, explain-*, pal-*
//   kind        style | look | view | classic | explain | palette
//   style, look, depth (true/false), light (auto|dark|light), camera (preset id), palette (index)
//   track       generated test track
//   candidates  track times rendered for curation (contact sheet)
//   pick        chosen time (after reviewing the contact sheet)
//   loop        seconds of preview loop rendered from `pick` (0 = still only)
//   sizes       still widths shipped (default [1920, 640]: the 1080p master itself, and a small one)
//   quality     engine quality (default high)
//   resp        responsiveness (default 0.6)
//   query       extra page query (e.g. a room and shot of Oculus)

const H = 'house-124';
const T = 'halftime-140';
const D = 'dense-128';

const style = (name, o) => ({ name, kind: 'style', loop: 4, ...o });
const look = (name, o) => ({ name, kind: 'look', loop: 4, ...o });
const view = (name, o) => ({ name, kind: 'view', loop: 0, ...o });

export const PLAN = [
  // ── Style heroes ──
  style('ink', { style: 'ink', look: 'glow', depth: true, track: H, candidates: [26, 38, 47, 52, 56, 61, 66, 72], pick: 66, palette: 3 }),
  style('silk', { style: 'silk', look: 'silk', depth: false, track: H, candidates: [30, 40, 48, 51, 55, 60, 68, 76], pick: 51 }),
  style('wisp', { style: 'wisp', look: 'ground', depth: false, track: H, candidates: [30, 40, 48, 51, 55, 60, 68, 76], pick: 51, palette: 2 }),
  style('warp', { style: 'warp', look: 'warp', track: H, palette: 1, candidates: [30, 44, 48, 50, 53, 58, 66, 76], pick: 50 }),
  style('voyage', { style: 'voyage', look: 'void', track: H, candidates: [30, 40, 47, 51, 55, 60, 66, 74], pick: 66, palette: 6 }),

  // ── Looks ──
  look('ink-glow', { style: 'ink', look: 'glow', depth: true, track: H, candidates: [30, 44, 50, 54, 58, 64, 70, 76], pick: 54 }),
  look('ink-marble', { style: 'ink', look: 'marble', depth: true, track: H, candidates: [30, 44, 50, 54, 58, 64, 70, 76], pick: 50, palette: 5 }),
  look('ink-sumi', { style: 'ink', look: 'sumi', depth: true, track: H, candidates: [30, 44, 50, 54, 58, 64, 70, 76], pick: 54 }),
  look('wisp-ground', { style: 'wisp', look: 'ground', depth: true, track: H, candidates: [30, 44, 50, 54, 58, 64, 70, 76], pick: 54, palette: 2 }),
  look('wisp-tunnel', { style: 'wisp', look: 'tunnel', depth: true, track: H, candidates: [30, 44, 50, 54, 58, 64, 70, 76], pick: 50, palette: 3 }),
  look('voyage-void', { loop: 2.5, style: 'voyage', look: 'void', track: H, candidates: [95, 96, 97, 97.5, 98, 98.5], pick: 96 }),
  look('voyage-city', { loop: 3.5, style: 'voyage', look: 'city', track: H, candidates: [86, 88, 90, 92, 94, 96, 98, 100], pick: 90, palette: 5 }),
  look('voyage-ocean', { loop: 3.5, style: 'voyage', look: 'ocean', track: H, candidates: [86, 88, 90, 92, 94, 96, 98, 100], pick: 95 }),

  // ── Views (stills) ──
  view('ink-view-depth', { style: 'ink', look: 'glow', depth: true, track: H, candidates: [44, 54, 64, 72], pick: 64 }),
  view('ink-view-flat', { style: 'ink', look: 'glow', depth: false, track: H, candidates: [44, 54, 64, 72], pick: 64 }),
  view('silk-view-depth', { style: 'silk', look: 'silk', depth: true, track: H, candidates: [44, 54, 64, 72], pick: 44 }),
  view('silk-view-flat', { style: 'silk', look: 'silk', depth: false, track: H, candidates: [44, 54, 64, 72], pick: 44 }),
  view('wisp-view-depth', { style: 'wisp', look: 'ground', depth: true, track: H, candidates: [44, 54, 64, 72], pick: 44, palette: 2 }),
  view('wisp-view-flat', { style: 'wisp', look: 'ground', depth: false, track: H, candidates: [44, 54, 64, 72], pick: 44, palette: 2 }),

  // ── 1.2 styles (heroes loop; looks are stills to keep the installer small, D-entry) ──
  style('glass', { style: 'glass', look: 'bubbles', track: H, candidates: [30, 44, 51, 53, 56, 62, 70, 80, 86], pick: 53, loop: 3 }),
  style('echo', { style: 'echo', look: 'glow', track: H, candidates: [30, 44, 51, 53, 56, 62, 70, 86], pick: 51, loop: 3 }),
  look('silk-helix', { style: 'silk', look: 'helix', depth: false, track: H, candidates: [30, 44, 48, 51, 56, 62, 70, 76], pick: 56, loop: 3 }),
  { name: 'silk-helix-depth', kind: 'look', style: 'silk', look: 'helix', depth: true, track: H, candidates: [44, 56, 62, 70], pick: 56, loop: 0 },
  ...[['glass', 'bubbles', 51], ['glass', 'fins', 44], ['glass', 'slats', 56], ['glass', 'chrome', 51], ['echo', 'glow', 62], ['echo', 'trace', 53], ['echo', 'visor', 30], ['echo', 'mask', 62]].map(([s, l, t]) => (
    { name: `${s}-${l}`, kind: 'look', style: s, look: l, track: H, candidates: [30, 44, 51, 53, 56, 62, 70, 86], pick: t, loop: 0 })),
  // ── 1.3 (`query` picks a room, a scene or a shot) ──
  style('cosmos', { style: 'cosmos', look: 'horizon', track: H, candidates: [30, 44, 50.5, 52, 56, 62, 70, 76], pick: 62, loop: 3 }),
  look('cosmos-nebula', { style: 'cosmos', look: 'nebula', track: H, candidates: [30, 44, 50.5, 52, 56, 62, 70, 76], pick: 70, loop: 0 }),
  look('cosmos-fog', { style: 'cosmos', look: 'fog', track: H, candidates: [30, 44, 50.5, 52, 56, 62, 70, 76], pick: 52, loop: 0 }),
  look('cosmos-horizon', { style: 'cosmos', look: 'horizon', track: H, candidates: [30, 44, 50.5, 52, 56, 62, 70, 76], pick: 52, loop: 0 }),
  style('fibre', { style: 'fibre', look: 'fibre', track: H, candidates: [57, 63, 64.5, 66, 68, 70], pick: 63, loop: 3, query: 'camShot=round' }),
  style('ferro', { style: 'ferro', look: 'ferro', track: H, candidates: [44, 50.5, 52, 54, 58, 64], pick: 50.5, loop: 3, query: 'camShot=under' }),
  style('obsidian', { style: 'obsidian', look: 'obsidian', track: H, candidates: [44, 50.5, 52, 58, 64, 70], pick: 70, loop: 3, query: 'camShot=round' }),
  style('meadow', { style: 'meadow', look: 'meadow', track: H, candidates: [30, 44, 50.5, 52, 56, 62, 70, 76], pick: 50.5, loop: 3 }),
  style('oculus', { style: 'oculus', look: 'oculus', track: H, candidates: [30, 44, 50.5, 52, 54, 58, 64, 72], pick: 52, loop: 3, query: 'oculusRoom=oculus&camShot=edge' }),
  // Filter (i) card pictures: the same frame with each filter.
  ...[['none', ''], ['glyph', 'glyph'], ['reeded', 'reeded']].map(([n, f]) => (
    { name: `explain-filter-${n}`, kind: 'explain', style: 'ink', look: 'glow', depth: true, track: H, candidates: [54], pick: 54, loop: 0, ...(f ? { filter: f } : {}) })),

  // ── Classic ──
  { name: 'aura', kind: 'classic', style: 'aura', look: 'circle', track: H, candidates: [50, 56, 62, 70], pick: 62, loop: 0, quality: 'medium' },
  { name: 'halo', kind: 'classic', style: 'halo', look: 'soft', track: H, candidates: [50, 56, 62, 70], pick: 70, loop: 0, quality: 'medium' },

  // ── Settings explainers ──
  { name: 'explain-resp-smooth', kind: 'explain', style: 'silk', look: 'silk', depth: false, track: H, candidates: [56], pick: 56, loop: 3, resp: 0 },
  { name: 'explain-resp-punchy', kind: 'explain', style: 'silk', look: 'silk', depth: false, track: H, candidates: [56], pick: 56, loop: 3, resp: 1 },
  { name: 'explain-light-dark', kind: 'explain', style: 'ink', look: 'sumi', depth: false, light: 'dark', track: H, candidates: [58], pick: 58, loop: 0 },
  { name: 'explain-light-light', kind: 'explain', style: 'ink', look: 'sumi', depth: false, light: 'light', track: H, candidates: [58], pick: 58, loop: 0 },
  { name: 'explain-quality-low', kind: 'explain', style: 'voyage', look: 'void', track: H, candidates: [55], pick: 55, loop: 0, quality: 'low', crop: 0.5 },
  { name: 'explain-quality-high', kind: 'explain', style: 'voyage', look: 'void', track: H, candidates: [55], pick: 55, loop: 0, quality: 'high', crop: 0.5 },
  ...['glide', 'horizon', 'planet', 'valley', 'overhead'].map((c) => (
    { name: `explain-cam-${c}`, kind: 'explain', style: 'ink', look: 'glow', depth: true, camera: c, track: H, candidates: [56], pick: 56, loop: 0 })),
  { name: 'explain-drift-off', kind: 'explain', style: 'ink', look: 'glow', depth: false, track: D, candidates: [40], pick: 40, loop: 0, palette: 0 },

  // ── Palettes, per style (swatch picker thumbnails) ──
  ...['ink', 'silk', 'wisp', 'warp', 'voyage', 'glass', 'echo'].flatMap((s) => Array.from({ length: 9 }, (_, i) => ({
    name: `pal-${s}-${i}`, kind: 'palette', style: s,
    look: { ink: 'glow', silk: 'silk', wisp: 'ground', warp: 'warp', voyage: 'void', glass: 'bubbles', echo: 'glow' }[s],
    depth: s === 'ink', track: H, candidates: [54], pick: 54, loop: 0, sizes: [480], palette: i, quality: 'medium', warmup: 8,
  }))),
  ...Array.from({ length: 9 }, (_, i) => ({
    name: `pal-oculus-${i}`, kind: 'palette', style: 'oculus', look: 'oculus', track: H, candidates: [54], pick: 54, loop: 0, sizes: [480], palette: i, quality: 'medium', warmup: 8, query: 'oculusRoom=oculus&camShot=edge',
  })),
];

/** Defaults applied to every entry. */
export function withDefaults(e) {
  const sizes = e.kind === 'explain' ? [960, 640] : [1920, 640];
  return { light: 'auto', palette: 0, quality: 'high', resp: 0.6, sizes, warmup: 12, ...e };
}
