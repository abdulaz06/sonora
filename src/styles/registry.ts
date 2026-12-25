import { CAMERA_PRESETS, presetView, type CameraPreset } from '../engine/camera';
/**
 * Style registry — the single list of every style Sonora ships. Add a new
 * style by writing its module and appending a descriptor here.
 */

import { ART_STYLES, SHOW_13 } from '../app/release';
import { STYLE_VARIANTS, type StyleCategory, type StyleDeps, type StyleDescriptor, type StyleId, type VisualStyle } from './visual-style';

// Styles (their code and shaders) load on demand: the web page fetches only
// what it shows. The desktop app, the dev page and the harness preload them
// all before the engine starts (preloadStyles), so nothing changes there.
type Factory = (deps: StyleDeps) => VisualStyle;
const LOADERS: Record<StyleId, () => Promise<Factory>> = {
  ink: () => import('./ink/ink').then((m) => m.createInkStyle),
  silk: () => import('./strands/strands').then((m) => m.createSilkStyle),
  wisp: () => import('./strands/strands').then((m) => m.createWispStyle),
  warp: () => import('./strands/strands').then((m) => m.createWarpStyle),
  voyage: () => import('./voyage/voyage').then((m) => m.createVoyageStyle),
  glass: () => import('./glass/glass').then((m) => m.createGlassStyle),
  echo: () => import('./echo/echo').then((m) => m.createEchoStyle),
  aura: () => import('./classic/aura').then((m) => m.createAuraStyle),
  halo: () => import('./classic/halo-spectrum').then((m) => m.createHaloStyle),
  cosmos: () => import('./proto13/cosmos').then((m) => m.createCosmosStyle),
  ferro: () => import('./proto13/ferro').then((m) => m.createFerroStyle),
  fibre: () => import('./proto13/fibre').then((m) => m.createFibreStyle),
  meadow: () => import('./proto13/meadow').then((m) => m.createMeadowStyle),
  obsidian: () => import('./proto13/obsidian').then((m) => m.createObsidianStyle),
  oculus: () => import('./proto13/oculus').then((m) => m.createOculusStyle),
};
const factories: Partial<Record<StyleId, Factory>> = {};
const loading: Partial<Record<StyleId, Promise<Factory>>> = {};

/** Load a style's code (once). */
export function loadStyle(id: StyleId): Promise<Factory> {
  const f = factories[id];
  if (f) return Promise.resolve(f);
  loading[id] ??= LOADERS[id]().then((x) => { factories[id] = x; return x; });
  return loading[id]!;
}

/** Whether a style's code is here (the engine can build it at once). */
export const styleLoaded = (id: StyleId): boolean => !!factories[id];

/** Load several styles (default: all). */
/** The 1.3 prototypes: loaded only where SHOW_13 is on (dev and local harness), never by a production app. */
const PROTOTYPES: StyleId[] = ['cosmos', 'ferro', 'fibre', 'meadow', 'obsidian', 'oculus'];
export async function preloadStyles(ids: StyleId[] = (Object.keys(LOADERS) as StyleId[]).filter((id) => SHOW_13 || !PROTOTYPES.includes(id))): Promise<void> {
  await Promise.all(ids.map((id) => loadStyle(id)));
}

const lazy = (id: StyleId) => (deps: StyleDeps): VisualStyle => {
  const f = factories[id];
  if (!f) throw new Error(`style ${id} isn't loaded yet`);
  return f(deps);
};

export const STYLES: StyleDescriptor[] = [
  {
    id: 'ink', label: 'Ink', category: 'art',
    variants: STYLE_VARIANTS.ink, defaultVariant: 'glow',
    supportsLight: true, supportsDepth: true, defaultDepth: true,
    create: lazy('ink'),
  },
  {
    id: 'silk', label: 'Silk', category: 'art',
    variants: STYLE_VARIANTS.silk, defaultVariant: 'silk',
    supportsLight: true, supportsDepth: true, defaultDepth: false,
    create: lazy('silk'),
  },
  {
    id: 'wisp', label: 'Wisp', category: 'art',
    variants: STYLE_VARIANTS.wisp, defaultVariant: 'ground',
    supportsLight: false, supportsDepth: true, defaultDepth: false,
    create: lazy('wisp'),
  },
  {
    id: 'warp', label: 'Warp', category: 'art',
    variants: STYLE_VARIANTS.warp, defaultVariant: 'warp',
    supportsLight: false, supportsDepth: false, defaultDepth: false,
    create: lazy('warp'),
  },
  {
    id: 'voyage', label: 'Voyage', category: 'art',
    variants: STYLE_VARIANTS.voyage, defaultVariant: 'void',
    supportsLight: false, supportsDepth: false, defaultDepth: false,
    create: lazy('voyage'),
  },
  {
    id: 'glass', label: 'Glass', category: 'art',
    glyphKick: 1,
    variants: STYLE_VARIANTS.glass, defaultVariant: 'bubbles',
    supportsLight: false, supportsDepth: false, defaultDepth: false,
    create: lazy('glass'),
  },
  {
    id: 'echo', label: 'Echo', category: 'art',
    variants: STYLE_VARIANTS.echo, defaultVariant: 'glow',
    supportsLight: true, supportsDepth: false, defaultDepth: false,
    create: lazy('echo'),
  },
  {
    id: 'aura', label: 'Aura', category: 'classic',
    variants: STYLE_VARIANTS.aura, defaultVariant: 'circle',
    supportsLight: false, supportsDepth: false, defaultDepth: false,
    create: lazy('aura'),
  },
  {
    id: 'halo', label: 'Halo', category: 'classic',
    variants: STYLE_VARIANTS.halo, defaultVariant: 'soft',
    supportsLight: false, supportsDepth: false, defaultDepth: false,
    create: lazy('halo'),
  },
];

// 1.3 prototypes: in no picker (ART_STYLES leaves them out); the harness and the dev page reach them by id.
const proto = (id: StyleId, label: string, defaultVariant: string): StyleDescriptor => ({
  id, label, category: 'art', prototype: true, variants: STYLE_VARIANTS[id], defaultVariant,
  supportsLight: false, supportsDepth: false, defaultDepth: false, create: lazy(id),
});
STYLES.push(proto('cosmos', 'Cosmos', 'nebula'), proto('ferro', 'Ferro', 'ferro'), proto('fibre', 'Fibre', 'fibre'), proto('meadow', 'Meadow', 'meadow'), proto('obsidian', 'Obsidian', 'obsidian'), proto('oculus', 'Oculus', 'oculus'));

export const DEFAULT_STYLE: StyleId = 'ink';

export function getStyle(id: StyleId): StyleDescriptor {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

export function isStyleId(v: unknown): v is StyleId {
  return typeof v === 'string' && STYLES.some((s) => s.id === v);
}

/** Styles visible in pickers (classic hidden unless enabled). */
export function visibleStyles(showClassic: boolean, category?: StyleCategory): StyleDescriptor[] {
  return STYLES.filter((s) => (!category || s.category === category) &&
    (s.category === 'classic' ? showClassic : ART_STYLES.includes(s.id)));
}

/** Camera presets for a style (its own views where it has them: camera.ts STYLE_CAMERA_VIEWS). */
export function presetsFor(id: StyleId): CameraPreset[] {
  return CAMERA_PRESETS.map((p) => ({ ...p, view: presetView(id, p.id)! }));
}
