/**
 * Visual style interface (v2).
 *
 * A style is described by a `StyleDescriptor` (static metadata + factory, see
 * `registry.ts`) and implemented as a `VisualStyle` instance that owns its GL
 * resources. Each frame the renderer builds a `StyleContext` and calls:
 *
 *   onEvent(e, ctx)  for each event detected since the last frame (optional)
 *   update(ctx)      per-frame logic, no GL state changes required
 *   render(ctx)      draw; the scene FBO is bound and sized to ctx.width/height
 *
 * Styles consume the mapping layer (fade, intensity, presence, hits, juiced
 * FFT, beat) plus events, the world camera, the resolved palette, the quality
 * parameters, and may tweak `ctx.post` (bloom, grain, tonemap) for this frame.
 * Adding a style: write the module, add the id to `StyleId` and
 * `STYLE_VARIANTS`, add a descriptor to `registry.ts`, then verify with
 * `npm run verify` on all test tracks against the Quality Bar (DOCS/16).
 */

import type { AudioFeatureFrame } from '../types/audio-frame';
import type { BeatPulse } from '../engine/beat-pulse';
import type { WorldCamera } from '../engine/camera';
import type { ColorEngine, ResolvedPalette } from '../engine/color-engine';
import type { EventState, SonoraEvent } from '../engine/events';
import type { FlashGuard } from '../engine/flash-guard';
import type { GenerativeState } from '../engine/generative';
import type { QualityParams } from '../engine/quality';
import { SHOW_12, SHOW_13 } from '../app/release';

export type StyleId = 'ink' | 'silk' | 'wisp' | 'warp' | 'voyage' | 'glass' | 'echo' | 'aura' | 'halo'
  // 1.3 prototypes (behind SHOW_13, harness and dev only until approved)
  | 'cosmos' | 'ferro' | 'fibre' | 'meadow' | 'obsidian' | 'oculus';
export type StyleCategory = 'art' | 'classic';
/** Background preference: follow the variant's default, or force one. */
export type LightMode = 'auto' | 'dark' | 'light';

export interface VariantOption {
  id: string;
  label: string;
  /** True if this variant is ink-on-paper by default. */
  defaultLight?: boolean;
  /** Overrides the style's `supportsLight` for this variant. */
  lightCapable?: boolean;
}

/** Static variant definitions per style (UI reads these without an instance). */
export const STYLE_VARIANTS: Record<StyleId, VariantOption[]> = {
  ink: [
    { id: 'glow', label: 'Glow' },
    { id: 'marble', label: 'Marble' },
    { id: 'sumi', label: 'Sumi', defaultLight: true },
  ],
  silk: [{ id: 'silk', label: 'Silk' }, ...(SHOW_12 ? [{ id: 'helix', label: 'Helix' }] : [])],
  // Wisp's looks apply to its Depth view only (Flat is one look).
  wisp: [
    { id: 'ground', label: 'Ground', lightCapable: false },
    { id: 'tunnel', label: 'Tunnel', lightCapable: false },
  ],
  warp: [{ id: 'warp', label: 'Warp', lightCapable: false }],
  voyage: [
    { id: 'void', label: 'Void' },
    { id: 'city', label: 'City' },
    { id: 'ocean', label: 'Ocean' },
  ],
  glass: [
    { id: 'bubbles', label: 'Bubbles', lightCapable: false },
    { id: 'fins', label: 'Fins', lightCapable: false },
    { id: 'slats', label: 'Slats', lightCapable: false },
    { id: 'chrome', label: 'Chrome', lightCapable: false },
  ],
  echo: [
    { id: 'glow', label: 'Glow' },
    // Trace goes at 1.3 (Batch 1 review): a saved Trace falls back to Glow there; Glow in light mode still draws it.
    ...(SHOW_13 ? [] : [{ id: 'trace', label: 'Trace', defaultLight: true }]),
    // The android: a suited figure in one of two robot helmets (D102, D103).
    { id: 'visor', label: 'Visor', lightCapable: false },
    { id: 'mask', label: 'Mask', lightCapable: false },
    // 1.3: a body of light ribbons.
    ...(SHOW_13 ? [{ id: 'silk', label: 'Silk', lightCapable: false }] : []),
  ],
  aura: [
    { id: 'circle', label: 'Circle' },
    { id: 'triangle', label: 'Triangle' },
    { id: 'square', label: 'Square' },
  ],
  halo: [
    { id: 'soft', label: 'Soft' },
    { id: 'sharp', label: 'Sharp' },
  ],
  cosmos: [{ id: 'nebula', label: 'Nebula Web', lightCapable: false }, { id: 'fog', label: 'Nebula Fog', lightCapable: false }, { id: 'horizon', label: 'Horizon', lightCapable: false }],
  ferro: [{ id: 'ferro', label: 'Ferro', lightCapable: false }],
  fibre: [{ id: 'fibre', label: 'Fibre', lightCapable: false }],
  meadow: [{ id: 'meadow', label: 'Meadow', lightCapable: false }],
  obsidian: [{ id: 'obsidian', label: 'Obsidian', lightCapable: false }],
  oculus: [{ id: 'oculus', label: 'Oculus', lightCapable: false }],
};

/** A style's own setting, shown as a slider in the settings sheet and the controller (D102). */
export interface StyleOption {
  key: string;
  label: string;
  /** One or two sentences for the info button. */
  info: string;
  min: number;
  max: number;
  step: number;
  default: number;
  ends: [string, string];
  /** Shown beside the label: the value with this unit ('s', '%' of the default). */
  unit?: 's' | '%';
  /** Only for these looks (all when absent). */
  looks?: string[];
  /** Which settings section shows it (default 'visual'). */
  section?: 'visual' | 'colour';
  /** A switch, not a slider: min is off, max is on. */
  toggle?: boolean;
  /** One of a few, by name: the value is its place in this list. */
  choices?: string[];
  /** Asked before it is turned on. */
  warn?: { title: string; body: string[]; yes: string; no: string };
}

/** Per-style settings (D102). */
export const STYLE_OPTIONS: Partial<Record<StyleId, StyleOption[]>> = {
  cosmos: [
    { key: 'palMix', label: 'Palette strength', info: 'How much your palette colours the black hole. All the way down it glows a natural white-hot; up, the palette takes over the outer disk, the halo and the glow, blending into white toward the centre.',
      min: 0, max: 1, step: 0.05, default: 0.4, ends: ['natural', 'palette'], unit: '%', looks: ['horizon'], section: 'colour' },
  ],
  meadow: [
    { key: 'palMix', label: 'Palette strength', info: 'How much your palette tones the photo: its shadows toward your base colour, its lights toward your highlight. All the way down it is the photo as taken.',
      min: 0, max: 1, step: 0.05, default: 0.2, ends: ['natural', 'palette'], unit: '%', section: 'colour' },
    { key: 'camMove', label: 'Camera move', info: 'All the way down the camera is locked off, like a tripod, and only the field moves. Up, it drifts slowly between two framings of the field, with a little parallax, and pushes in through a build.',
      min: 0, max: 1, step: 0.05, default: 0.5, ends: ['locked', 'drifting'], unit: '%' },
    { key: 'spread', label: 'Wave sources', info: 'Where the waves start. All the way down every wave runs out from the one flattened ring; up, more of the beats start their own ring somewhere else in the field, so the waves cross. Drops and breakdowns always come from the ring.',
      min: 0, max: 1, step: 0.05, default: 0.35, ends: ['one ring', 'all over'], unit: '%' },
  ],
  ferro: [
    { key: 'finish', label: 'Metal', info: 'What the lake is made of. Satin: dark steel with a fine grain, the lamps wide soft glows along every spike. Black: polished, oil-dark. Chrome: a bright mirror. Tinted: metal in the colour of your palette.',
      min: 0, max: 3, step: 1, default: 0, ends: ['', ''], choices: ['Satin', 'Black', 'Chrome', 'Tinted'], section: 'colour' },
  ],
  fibre: [
    { key: 'palMix', label: 'Palette strength', info: 'How much your palette colours the light on the fibres. All the way down it is white light on white fibre, like smoke in a film studio.',
      min: 0, max: 1, step: 0.05, default: 0.8, ends: ['white', 'palette'], unit: '%', section: 'colour' },
    { key: 'length', label: 'Fibre length', info: 'How long a trail each fibre draws as it moves. Short looks like fine dust and smoke, long like brushed hair.',
      min: 0, max: 1, step: 0.05, default: 0.5, ends: ['dust', 'hair'], unit: '%' },
  ],
  obsidian: [
    { key: 'stone', label: 'Glass', info: 'What the stone is made of. Obsidian: black volcanic glass that only lets light through where it is thin. Rainbow: the rare kind, with bands of your palette deep in the black. Smoke: dark but clear, so you see the fire through it. Coloured: clear glass in the colour of your palette.',
      min: 0, max: 3, step: 1, default: 0, ends: ['', ''], choices: ['Obsidian', 'Rainbow', 'Smoke', 'Coloured'], section: 'colour' },
    { key: 'palMix', label: 'Palette strength', info: 'How much your palette colours the light: the fire in the stone, its beams, and the lamps round it.',
      min: 0, max: 1, step: 0.05, default: 0.8, ends: ['white', 'palette'], unit: '%' },
  ],
  oculus: [
    { key: 'palMix', label: 'Palette strength', info: 'How much your palette colours the light: the beams, where they land, the glow they throw back and the ripples on the walls. The concrete itself never changes. All the way down it is daylight.',
      min: 0, max: 1, step: 0.05, default: 0.35, ends: ['daylight', 'palette'], unit: '%', section: 'colour' },
    { key: 'dark', label: 'Darkness', info: 'How dark the rooms are. All the way down, daylight fills them. Up, the walls sink into black: only the openings and the light show are left, and every hit shows the room for a moment.',
      min: 0, max: 1, step: 0.05, default: 0.7, ends: ['daylight', 'black'], unit: '%' },
    { key: 'lightColour', label: 'Show lights', info: 'The colour of the lights hidden in the walls. White: cold white everywhere, your palette on snares and drops. Mood: every room has its own colour, your palette on snares and drops. Palette: your palette most of the time, white on snares and drops.',
      min: 0, max: 2, step: 1, default: 0, ends: ['', ''], choices: ['White', 'Mood', 'Palette'], section: 'colour' },
    { key: 'calmLights', label: 'Calmer lights', info: 'Keeps the light show but takes the flicker out of it: every light comes up gently and rests before it comes on again, and the strobe stays off. For anyone sensitive to flashing light.',
      min: 0, max: 1, step: 1, default: 0, ends: ['off', 'on'], toggle: true },
    { key: 'strobe', label: 'Strobe', info: 'Off, single lights still flicker fast, but never the whole room at once. On, the whole room strobes at drops, up to ten flashes a second. Flashing light can trigger seizures in people with photosensitive epilepsy, and the strobe is far stronger.',
      min: 0, max: 1, step: 1, default: 0, ends: ['off', 'on'], toggle: true,
      warn: { title: 'Turn on full-room strobe?', body: ['At drops the whole screen will flash up to ten times a second. Flashing like this can trigger seizures in people with photosensitive epilepsy, including people who have never had one.', 'Leave it off if anyone who may see the screen could be affected. At a public show, warn people before they come in.'], yes: 'Turn on strobe', no: 'Keep it off' } },
  ],
  echo: [
    { key: 'glow', label: 'Glow', info: 'How much light pours off the dancer: its glowing body, the smear it leaves and the bloom. All the way down is crisp lines of light only.',
      min: 0, max: 1.5, step: 0.05, default: 0.3, ends: ['crisp', 'glowing'], unit: '%', looks: ['glow', 'visor', 'mask'] },
    { key: 'moveEvery', label: 'Move changes', info: 'How often the dancer moves on to a new move. It always flows into the next one on the beat; slower is every 32 beats.',
      min: 10, max: 16, step: 1, default: 10, ends: ['every 10 s', 'every 32 beats'], unit: 's' },
  ],
};

/** Said once, the first time someone opens a style that can do harm (D127). Until it is answered the style runs with its safer setting on. */
export interface StyleNotice {
  /** The switch that makes it safer (one of its STYLE_OPTIONS). A stored value for it, on or off, is the answer. */
  key: string;
  title: string; body: string[]; full: string; safer: string;
}
export const STYLE_NOTICE: Partial<Record<StyleId, StyleNotice>> = {
  oculus: { key: 'calmLights', title: 'Oculus has fast, flickering lights', body: ['When a song gets loud, lights in this style flicker many times a second. Flashing light can trigger seizures in people with photosensitive epilepsy, including people who have never had one.',
    'With calmer lights the show goes on without the flicker. You can switch at any time in settings, under Visual.'], full: 'Show everything', safer: 'Use calmer lights' },
};

/** A style's options for a look, and an option's value from stored values (clamped, else its default). */
export function optionsFor(id: StyleId, look?: string): StyleOption[] {
  return (STYLE_OPTIONS[id] ?? []).filter((o) => !o.looks || !look || o.looks.includes(look));
}
export function optionValue(o: StyleOption, stored: Record<string, number> | undefined): number {
  const v = stored?.[o.key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(o.min, Math.min(o.max, v)) : o.default;
}
/** The notice a style still has to give, going by its stored settings. */
export function openNotice(id: StyleId, stored: Record<string, number> | undefined): StyleNotice | null { const n = STYLE_NOTICE[id]; return n && stored?.[n.key] === undefined ? n : null; }
/** What an option of a style is set to: its value, and the safer one where the style's notice hasn't been answered. */
export const valueFor = (id: StyleId, o: StyleOption, stored: Record<string, number> | undefined): number => (openNotice(id, stored)?.key === o.key ? o.max : optionValue(o, stored));
/** An option's value as shown beside its label. */
export function optionText(o: StyleOption, v: number): string {
  return o.choices ? o.choices[Math.round(v)].toLowerCase() : o.toggle ? (v > (o.min + o.max) / 2 ? 'on' : 'off') : o.unit === 's' ? `every ${Math.round(v)} s` : o.unit === '%' ? `${Math.round(v * 100)}%` : String(Math.round(v * 100) / 100);
}
/** Slider units: whole steps (a 0.05 step becomes 1 of 100). */
export const optionScale = (o: StyleOption): number => (o.step < 1 ? Math.round(1 / Math.min(o.step, 0.01)) : 1);

/** Shared dependencies handed to a style at construction time. */
export interface StyleDeps {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  /** Shared fullscreen quad VAO (positions in [-1,1]², attribute 0). */
  quadVAO: WebGLVertexArrayObject;
  quality: QualityParams;
  /** Session seed, so the same song twice looks related but not identical. */
  seed: number;
  /** Load texture assets when a look needs them (false: the site's shader prewarm). */
  loadAssets: boolean;
}

/** Per-frame post-processing controls. Reset to defaults every frame. */
export interface PostControls {
  exposure: number;
  /** Bloom amount added to the scene. */
  bloom: number;
  /** HDR luminance above which pixels bloom ("true highlights" ≈ 1). */
  bloomThreshold: number;
  grain: number;
  vignette: number;
  /** 'filmic' for HDR emissive scenes, 'none' for display-referred (paper) scenes. */
  tonemap: 'filmic' | 'none';
  /** Multiplier on the global drop flash (0 disables). */
  flash: number;
}

export interface StyleSignals {
  fadeInOut: number;
  intensity: number;
  /** Intensity through the responsiveness envelope: drive motion with this. */
  intensitySmoothed: number;
  /** Slow, fixed intensity follower: drive brightness / density with this, so
   *  the Responsiveness slider never turns into flicker. */
  intensityGlow: number;
  bassHits: number;
  bassPresence: number;
  midHits: number;
  midPresence: number;
  highHits: number;
  highPresence: number;
  beatPhase: number;
  beatConfidence: number;
  beatOnset: boolean;
  /** Analysis frames (60 per second of audio) that arrived since the last
   * rendered frame: per-hit logic runs per analysis frame so it is the same
   * at any refresh rate. */
  analysisFrames: number;
  /** Responsiveness slider, 0 = smooth, 1 = punchy. */
  responsiveness: number;
}

export interface StyleContext extends StyleSignals {
  /** Offline render (exports): nothing may depend on wall-clock time, so the same plan gives the same frames. */
  offline: boolean;
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  quadVAO: WebGLVertexArrayObject;
  /** Size of the bound scene target (canvas × render scale for art styles). */
  width: number;
  height: number;
  /** Re-bind the scene target (after rendering into your own FBOs). */
  bindScene(): void;

  frame: AudioFeatureFrame;
  time: number;
  dt: number;

  /** Events detected since the previous render frame. */
  events: readonly SonoraEvent[];
  eventState: EventState;
  camera: WorldCamera;
  palette: ResolvedPalette;
  /** Resolved light/dark for this frame (after 'auto' and variant default). */
  light: boolean;
  /** Depth (3D) view requested — only meaningful if `supportsDepth`. */
  depth: boolean;
  quality: QualityParams;
  post: PostControls;
  /** Ask `flash.request()` before any deliberate flash (inversion, strobe). */
  flash: FlashGuard;

  beatPulse: BeatPulse;
  colorEngine: ColorEngine;
  generative: GenerativeState;
}

export interface VisualStyle {
  readonly id: StyleId;
  /** Resolves once the current look's assets are loaded (exports and the harness wait for it). */
  ready?(): Promise<void>;
  update(ctx: StyleContext): void;
  render(ctx: StyleContext): void;
  dispose(): void;
  resize?(width: number, height: number): void;

  // ── Optional hooks ──
  /** Variant list (mirrors STYLE_VARIANTS). */
  variants?: VariantOption[];
  /** Called once per event before `update`. */
  onEvent?(e: SonoraEvent, ctx: StyleContext): void;
  /** Quality changed: rebuild sims / meshes at the new sizes. */
  setQuality?(q: QualityParams): void;
  setVariant?(id: string): void;
  getVariant?(): string;
  /** The style's own settings (STYLE_OPTIONS), by key. */
  setOption?(key: string, value: number): void;
  /** Classic Aura only. */
  setRingCount?(n: number): void;
  getRingCount?(): number;
  /** 1.3: the current look's scenes (places or camera shots you can pick), or null if it has none. */
  scenes?(): SceneControl | null;
}

/** 1.3: a scene you can pick (a place, or a camera shot). */
export interface SceneInfo { id: string; label: string }
/** 1.3: picking scenes. Auto (on by default) moves between them with the music; off, the visual stays on one. */
/** Where someone left a style's scenes: on Auto or on one of them, flying or still. */
export interface ScenePref { id?: string; auto: boolean; still?: boolean }
export interface SceneControl {
  list(): SceneInfo[];
  /** The scene on screen (during a change, the one it's moving to). */
  current(): string;
  auto(): boolean;
  /** Still: the camera has glided (or is gliding) to the scene's one picked view and rests there. */
  still(): boolean;
  /** Go to a scene (a smooth move from the picture now; instant: straight there), and/or set Auto, and/or Still. */
  set(o: { id?: string; auto?: boolean; still?: boolean; instant?: boolean }): void;
  /** A still of a scene, as an image URL (null if it can't be made yet). */
  thumb(id: string, w: number, h: number): Promise<string | null>;
}

export interface StyleDescriptor {
  id: StyleId;
  label: string;
  category: StyleCategory;
  /** A 1.3 prototype under review: registered for the harness, in no picker or menu. */
  prototype?: boolean;
  variants: VariantOption[];
  defaultVariant: string;
  /** Offers a light (ink-on-paper) look. */
  supportsLight: boolean;
  /** Offers a 3D depth view (with a Flat toggle). */
  supportsDepth: boolean;
  /** Depth on by default when supported. */
  defaultDepth: boolean;
  /** How much the Glyph filter adds its own kick lift (0–1, default 0): for styles whose kick light
   * is subtle, so the character grid would hide it. Styles that already flash on kicks leave it off
   * (doubling their swings fails the flicker gate). */
  glyphKick?: number;
  create(deps: StyleDeps): VisualStyle;
}

/** Resolve the effective light flag for a style/variant/user preference. */
export function resolveLight(desc: StyleDescriptor, variant: string, mode: LightMode): boolean {
  const v = desc.variants.find((x) => x.id === variant);
  if (!(v?.lightCapable ?? desc.supportsLight)) return false;
  if (mode === 'light') return true;
  if (mode === 'dark') return false;
  return v?.defaultLight ?? false;
}

/** Whether the Background (light/dark) control applies to this variant. */
export function variantSupportsLight(desc: StyleDescriptor, variant: string): boolean {
  return desc.variants.find((x) => x.id === variant)?.lightCapable ?? desc.supportsLight;
}
