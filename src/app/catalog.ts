/**
 * Catalog: the plain-language words and media for every style, look and view.
 * One vocabulary everywhere (defined in the first-run intro):
 *   style    the kind of visual
 *   look     a variation of a style
 *   view     Depth (3D camera) or Flat (2D canvas)
 *   palette  the colours
 * Media come from `npm run media` (src/assets/media/, names in its manifest).
 */

import type { MediaSrc } from '../ui/ds/components';
import type { StyleId } from '../styles/visual-style';
import { ART_STYLES, SHOW_12, SHOW_13 } from './release';
export { ART_STYLES, NEW_STYLES_12 } from './release';

const FILES = import.meta.glob('../assets/media/*.{webp,webm}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const url = (file: string): string | undefined => FILES[`../assets/media/${file}`];

/** Shipped still widths, largest first (HD stills are 1920; (i) card pictures 960; palette swatches 480). */
const WIDTHS = [1920, 1280, 960, 640, 480];
const SMALL_WIDTHS = [640, 480];
/** Still (HD + small, with their widths for srcset) and loop for a media name; falls back to `fallback`'s files. */
export function mediaFor(name: string, fallback?: string): MediaSrc {
  const big = WIDTHS.find((w) => url(`${name}-${w}.webp`));
  if (!big && fallback && fallback !== name) return mediaFor(fallback);
  const small = SMALL_WIDTHS.find((w) => url(`${name}-${w}.webp`)) ?? big;
  return {
    still: big ? url(`${name}-${big}.webp`)! : '',
    stillW: big,
    stillSmall: small ? url(`${name}-${small}.webp`)! : '',
    stillSmallW: small,
    loop: url(`${name}.webm`),
    alt: '',
  };
}
export const hasMedia = (name: string): boolean => WIDTHS.some((w) => url(`${name}-${w}.webp`));

export interface LookInfo { id: string; label: string; line: string; media: string; /** Only in the Depth view (Wisp). */ depthOnly?: boolean }
export interface ViewInfo { depth: string; flat: string }
export interface StyleInfo {
  id: StyleId;
  label: string;
  /** One plain line: what you see and what music it suits. */
  line: string;
  /** A longer sentence for the style detail screen. */
  more: string;
  /** Music it suits, as a short tag line. */
  suits: string;
  looks: LookInfo[];
  /** Depth / Flat explanations when the style has both views. */
  views?: ViewInfo;
  /** Heavy on the graphics card. */
  heavy?: boolean;
}

export const STYLE_INFO: Record<StyleId, StyleInfo> = {
  ink: {
    id: 'ink', label: 'Ink',
    line: 'Liquid ink that blooms on every kick and drifts with the melody.',
    more: 'Colour pours into the dark on each beat and streams away along slow currents. Calm enough for an evening, sharp enough for a club.',
    suits: 'anything with a beat',
    looks: [
      { id: 'glow', label: 'Glow', line: 'Glowing colour on black.', media: 'ink-glow' },
      { id: 'marble', label: 'Marble', line: 'Two-tone marbling with a fine grain.', media: 'ink-marble' },
      { id: 'sumi', label: 'Sumi', line: 'Black ink dropped on bone paper.', media: 'ink-sumi' },
    ],
    views: { depth: 'Fly low over the ink as a 3D surface.', flat: 'Look straight down at it, like a canvas.' },
  },
  silk: {
    id: 'silk', label: 'Silk',
    line: 'Millions of points of light pulled into flowing threads.',
    more: 'Threads gather and twist with the bass and flare on every hit; builds tie them into a knot that bursts on the drop.',
    suits: 'house, techno, clean electronic',
    looks: SHOW_12 ? [
      { id: 'silk', label: 'Silk', line: 'Threads flowing on currents.', media: 'silk' },
      { id: 'helix', label: 'Helix', line: 'Threads of light twisting into a column ringed like a planet; kicks send waves round the rings.', media: 'silk-helix' },
    ] : [],
    views: { depth: 'The threads float as sheets above a ground you glide over.', flat: 'Threads flowing across a flat black canvas.' },
  },
  wisp: {
    id: 'wisp', label: 'Wisp',
    line: 'Three flames darting through the dark, shedding smoke rings on the bass.',
    more: 'Small, alive and a little hypnotic. Flat keeps them on a black canvas; Depth gives them a world to fly through.',
    suits: 'slower, moodier music',
    looks: [
      { id: 'ground', label: 'Ground', line: 'Flames over a dark plain, lighting the ground.', media: 'wisp-ground', depthOnly: true },
      { id: 'tunnel', label: 'Tunnel', line: 'Chase the flames down an endless tunnel.', media: 'wisp-tunnel', depthOnly: true },
    ],
    views: { depth: 'Fly with the flames in 3D, over the ground or down a tunnel.', flat: 'The flames on a flat black canvas.' },
  },
  warp: {
    id: 'warp', label: 'Warp',
    line: 'Stars streaking past at hyperspace speed.',
    more: 'Quiet parts hang almost still, builds accelerate, and every drop jumps forward. The simplest style, and the loudest.',
    suits: 'big builds and drops',
    looks: [],
  },
  voyage: {
    id: 'voyage', label: 'Voyage',
    line: 'A flight through an endless 3D fractal, with wide shots of the world outside.',
    more: 'The camera dives through folding fractal space and pulls out in quiet passages to show the world around it.',
    suits: 'long, evolving tracks',
    heavy: true,
    looks: [
      { id: 'void', label: 'Void', line: 'The fractal floating in a starry sky.', media: 'voyage-void' },
      { id: 'city', label: 'City', line: 'A curved world of cities wraps around it.', media: 'voyage-city' },
      { id: 'ocean', label: 'Ocean', line: 'A world-sized ocean with huge swells.', media: 'voyage-ocean' },
    ],
  },
  glass: {
    id: 'glass', label: 'Glass',
    line: 'Glass and chrome, bending the light into rainbows: bubbles, a ribbon you fly beside, worlds of chrome.',
    more: 'Glass bubbles drift and swell on every kick, an endless ribbon of glass slats swells and shrinks as you fly alongside it, and huge chrome planets collide on the beat. Nothing ever jumps: the drop sends everything outward and it drifts back.',
    suits: 'downtempo, R&B, polished pop',
    heavy: true,
    looks: [
      { id: 'bubbles', label: 'Bubbles', line: 'Glass bubbles that swell on the kick; bullet time on the drop.', media: 'glass-bubbles' },
      { id: 'fins', label: 'Fins', line: 'An endless ribbon of glass you fly beside, swelling like a dream, under the stars.', media: 'glass-fins' },
      { id: 'slats', label: 'Slats', line: 'Glass slats twisting with the bars, flipping on the kick.', media: 'glass-slats' },
      { id: 'chrome', label: 'Chrome', line: 'Mirror-ball planets you weave through, ringing on every kick.', media: 'glass-chrome' },
    ],
  },
  echo: {
    id: 'echo', label: 'Echo',
    line: 'A dancer on your beat, made of light or in a suit and robot helmet, trailing echoes of itself.',
    more: 'Real dance moves, retimed so the steps land on the beat. Echoes of the last moments follow the dancer; on the drop they multiply and fan out around it.',
    suits: 'dance, pop, R&B',
    looks: [
      { id: 'glow', label: 'Glow', line: 'Light on black.', media: 'echo-glow' },
      ...(SHOW_13 ? [] : [{ id: 'trace', label: 'Trace', line: 'Red and violet echoes on a bright ground.', media: 'echo-trace' }]),
      { id: 'visor', label: 'Visor', line: 'A sharp black suit, a chrome helmet with a visor band, glowing on the beat.', media: 'echo-visor' },
      { id: 'mask', label: 'Mask', line: 'A sharp black suit, a full black visor in a chrome frame, glowing on the beat.', media: 'echo-mask' },
      ...(SHOW_13 ? [
        { id: 'silk', label: 'Silk', line: 'Prototype: a body of light ribbons, see-through glowing echoes.', media: 'echo-silk' },
      ] : []),
    ],
  },
  // 1.3 prototypes: in the menu only where SHOW_13 is on (local builds), no stills yet.
  cosmos: {
    id: 'cosmos', label: 'Cosmos', line: 'Prototype: fly into Webb and Hubble nebulae, or round a ray-traced black hole.',
    more: 'Prototype (1.3 batch 1).', suits: 'electronic, ambient, cinematic',
    looks: [
      { id: 'nebula', label: 'Nebula Web', line: 'Webb and Hubble nebulae as a million flowing points of gas that burst on the beat.', media: 'cosmos-nebula' },
      { id: 'fog', label: 'Nebula Fog', line: 'Webb and Hubble nebulae as a glowing fog of strands that bursts on the beat.', media: 'cosmos-nebula' },
      { id: 'horizon', label: 'Horizon', line: 'A black hole ray traced through curved space, the Milky Way bent round it.', media: 'cosmos-horizon' },
    ],
  },
  ferro: {
    id: 'ferro', label: 'Ferro', line: 'Prototype: a lake of liquid metal in a ring of light, standing up in a thousand spikes with every beat.',
    more: 'Prototype (1.3). Each kick runs out through the spikes as a wave, the bass raises the middle, a build draws it up, and a drop tears it out of the lake as a spiked ball. The lamps play the light show, and the metal mirrors them. Black, chrome or tinted metal, in settings.',
    suits: 'techno, electronic, bass music', looks: [],
  },
  fibre: {
    id: 'fibre', label: 'Fibre', line: 'Prototype: a million fibres in one spinning, folding mass that the music punches, winds up and blows apart.',
    more: 'Prototype (1.3). Three bodies of fibre melt into each other, each with a spin of its own, lit from the side. A kick punches a side out, the bass swells it, a build winds it into a tight, glowing knot, and a drop blows it apart before it gathers into a new shape. Quiet parts loosen it into veils.',
    suits: 'electronic, ambient, bass music', looks: [],
  },
  obsidian: {
    id: 'obsidian', label: 'Obsidian', line: 'Prototype: a standing stone of black volcanic glass with a fire inside, and every beat breaks it open.',
    more: 'Prototype (1.3). Kicks strike the stone and blades of light stand out of its cracks. On a snare half of it turns on the other half like a puzzle, a build solves it again, faster and faster, and a drop blows it apart: the pieces hang in the air and join into a wheel round the fire. Four kinds of glass, in settings.',
    suits: 'techno, bass music, cinematic', looks: [],
  },
  meadow: { id: 'meadow', label: 'Meadow', line: 'Prototype: a real flower field that blooms and empties with the music, waves of wind turning grass to flowers and back.', more: 'Prototype (1.3 batch 2). Photos: Unsplash and Wikimedia Commons (credits in ASSETS.md).', suits: 'ambient, chill, folk, acoustic', looks: [] },
  oculus: {
    id: 'oculus', label: 'Oculus', line: 'Prototype: stand inside vast concrete rooms while the light comes in, and swells, narrows and floods the water with the music.',
    more: 'Prototype (1.3). Six rooms over still water: Oculus, Cross, Baths, Atrium, Portals and Stair. Kicks swell the light, snares cut through a slit in the wall, a build closes the opening and a drop throws it wide. Your palette colours only the light. Concrete: ambientCG (CC0).',
    suits: 'techno, cinematic, ambient, dark', looks: [],
  },
  aura: {
    id: 'aura', label: 'Aura', line: 'The original rings, particles and glow from sonora 0.1.', more: 'Classic.', suits: 'nostalgia',
    looks: [],
  },
  halo: {
    id: 'halo', label: 'Halo', line: 'The original circular spectrum from sonora 0.1.', more: 'Classic.', suits: 'nostalgia',
    looks: [],
  },
};

export const CLASSIC_STYLES: StyleId[] = ['aura', 'halo'];

/** Media name for what's on screen for a style / look / view. */
export function mediaNameFor(style: StyleId, look: string, depth: boolean): string {
  const info = STYLE_INFO[style];
  // The style heroes are Flat Wisp and Flat Silk (with loops).
  if (style === 'wisp') return depth ? `wisp-${look}` : 'wisp';
  if (style === 'silk' && look === 'helix') return depth ? 'silk-helix-depth' : 'silk-helix';
  if (style === 'silk' && !depth) return 'silk';
  if (style === 'silk') return 'silk-view-depth';
  if (info.looks.length > 0 && info.looks.some((l) => l.id === look)) {
    if (style === 'ink' && !depth) return 'ink-view-flat';
    return `${style}-${look}`;
  }
  if (info.views) return `${style}-view-${depth ? 'depth' : 'flat'}`;
  return style;
}

/** Human summary like "ink · glow · depth". */
export function describe(style: StyleId, look: string, depth: boolean, hasDepth: boolean): string {
  const info = STYLE_INFO[style];
  const parts = [info.label];
  const l = info.looks.find((x) => x.id === look);
  if (l && (!l.depthOnly || depth)) parts.push(l.label);
  if (hasDepth) parts.push(depth ? 'Depth' : 'Flat');
  return parts.join(' · ').toLowerCase();
}

/**
 * Set Mode pieces: every style / look the autopilot can choose (the include
 * list). `energy` places it on the calm (0) → driving (1) scale; `views` are
 * the views it may use.
 */
export interface Piece { id: string; style: StyleId; look: string; label: string; views: ('depth' | 'flat')[]; energy: number; media: string }
/** 1.2 pieces (calm 0 → driving 1). */
const PIECES_12: Piece[] = [
  { id: 'glass:bubbles', style: 'glass', look: 'bubbles', label: 'Glass · Bubbles', views: ['flat'], energy: 0.4, media: 'glass-bubbles' },
  { id: 'glass:fins', style: 'glass', look: 'fins', label: 'Glass · Fins', views: ['flat'], energy: 0.55, media: 'glass-fins' },
  { id: 'glass:slats', style: 'glass', look: 'slats', label: 'Glass · Slats', views: ['flat'], energy: 0.5, media: 'glass-slats' },
  { id: 'glass:chrome', style: 'glass', look: 'chrome', label: 'Glass · Chrome', views: ['flat'], energy: 0.6, media: 'glass-chrome' },
  { id: 'echo:glow', style: 'echo', look: 'glow', label: 'Echo · Glow', views: ['flat'], energy: 0.6, media: 'echo-glow' },
  ...(SHOW_13 ? [] : [{ id: 'echo:trace', style: 'echo' as StyleId, look: 'trace', label: 'Echo · Trace', views: ['flat'] as ('flat' | 'depth')[], energy: 0.45, media: 'echo-trace' }]),
  { id: 'echo:visor', style: 'echo', look: 'visor', label: 'Echo · Visor', views: ['flat'], energy: 0.6, media: 'echo-visor' },
  { id: 'echo:mask', style: 'echo', look: 'mask', label: 'Echo · Mask', views: ['flat'], energy: 0.6, media: 'echo-mask' },
];
/** 1.3 pieces, behind the 1.3 flag. */
const PIECES_13: Piece[] = [
  { id: 'ferro', style: 'ferro', look: 'ferro', label: 'Ferro', views: ['flat'], energy: 0.65, media: 'ferro' },
  { id: 'fibre', style: 'fibre', look: 'fibre', label: 'Fibre', views: ['flat'], energy: 0.55, media: 'fibre' },
  { id: 'obsidian', style: 'obsidian', look: 'obsidian', label: 'Obsidian', views: ['flat'], energy: 0.6, media: 'obsidian' },
  { id: 'oculus', style: 'oculus', look: 'oculus', label: 'Oculus', views: ['flat'], energy: 0.4, media: 'oculus' },
];
export const PIECES: Piece[] = [
  { id: 'ink:glow', style: 'ink', look: 'glow', label: 'Ink · Glow', views: ['depth', 'flat'], energy: 0.45, media: 'ink-glow' },
  { id: 'ink:marble', style: 'ink', look: 'marble', label: 'Ink · Marble', views: ['depth', 'flat'], energy: 0.35, media: 'ink-marble' },
  { id: 'ink:sumi', style: 'ink', look: 'sumi', label: 'Ink · Sumi', views: ['depth', 'flat'], energy: 0.2, media: 'ink-sumi' },
  { id: 'silk', style: 'silk', look: 'silk', label: 'Silk', views: ['flat', 'depth'], energy: 0.75, media: 'silk' },
  ...(SHOW_12 ? [{ id: 'silk:helix', style: 'silk' as StyleId, look: 'helix', label: 'Silk · Helix', views: ['flat', 'depth'] as ('flat' | 'depth')[], energy: 0.65, media: 'silk-helix' }] : []),
  { id: 'wisp:flat', style: 'wisp', look: 'ground', label: 'Wisp · Flat', views: ['flat'], energy: 0.35, media: 'wisp-view-flat' },
  { id: 'wisp:ground', style: 'wisp', look: 'ground', label: 'Wisp · Ground', views: ['depth'], energy: 0.25, media: 'wisp-ground' },
  { id: 'wisp:tunnel', style: 'wisp', look: 'tunnel', label: 'Wisp · Tunnel', views: ['depth'], energy: 0.7, media: 'wisp-tunnel' },
  { id: 'warp', style: 'warp', look: 'warp', label: 'Warp', views: ['flat'], energy: 0.9, media: 'warp' },
  { id: 'voyage:void', style: 'voyage', look: 'void', label: 'Voyage · Void', views: ['flat'], energy: 0.55, media: 'voyage-void' },
  { id: 'voyage:city', style: 'voyage', look: 'city', label: 'Voyage · City', views: ['flat'], energy: 0.5, media: 'voyage-city' },
  { id: 'voyage:ocean', style: 'voyage', look: 'ocean', label: 'Voyage · Ocean', views: ['flat'], energy: 0.45, media: 'voyage-ocean' },
  ...PIECES_12.filter((p) => ART_STYLES.includes(p.style)),
  ...PIECES_13.filter((p) => ART_STYLES.includes(p.style)),
];

export const SHORTCUTS: [string[], string][] = [
  [['F'], 'Fullscreen (also F11)'],
  [['Esc'], 'Back / menu'],
  [['H'], 'Hide everything (clean mode)'],
  [['M'], 'Set Mode on / off'],
  [['S'], 'Next style'],
  [['V'], 'Next look or view'],
  [['1–9'], 'Palettes'],
  [['A'], 'Album colours on / off'],
  [['R'], 'Controller on a second screen (desktop)'],
  [['E'], 'Export a video from a song (desktop)'],
  [['F9'], 'Record the visual with the sound (desktop)'],
  [['D'], 'Audio signals (advanced)'],
  [['P'], 'Show / hide FPS'],
  ...(SHOW_12 ? [[['G'], 'Filter: none, glyph, reeded glass']] as [string[], string][] : []),
];
