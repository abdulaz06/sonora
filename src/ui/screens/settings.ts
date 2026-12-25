/**
 * Settings, rebuilt for people who have never used a visualizer. Every control
 * has a plain label, its current value and an (i) card that explains what it
 * does, when to change it and what each option means (with a picture or loop
 * where words aren't enough). Per-style settings say which style they're for;
 * quality and frame rate are global.
 */

import { ART_STYLES, mediaFor, PIECES, SHORTCUTS, STYLE_INFO } from '../../app/catalog';
import type { Corner as MarkCorner } from '../../export/overlay';
import type { RecPreset } from '../../export/recorder';
import { setVideoPrefs, videoPrefs } from '../../export/video-prefs';
import type { Controller } from '../../app/controller';
import type { Platform } from '../../app/platform';
import { audioStatus } from '../../app/stores';
import { FLAT_ZOOM_MAX, FLAT_ZOOM_MIN } from '../../engine/camera';
import { MAX_DRIFT_PERIOD_S, MIN_DRIFT_PERIOD_S, PALETTES, paletteFromHue, swatchCss } from '../../engine/color-engine';
import type { QualityPreset } from '../../engine/quality';
import type { FilterId, FluteAngle, GlyphSize } from '../../engine/filters/filters';
import { SHOW_12, SHOW_13 } from '../../app/release';
import { fpsCapChoices, fpsLabel, SET_MODE_INTERVALS, type Corner } from '../../ipc/settings';
import { getStyle, presetsFor } from '../../styles/registry';
import { optionScale, optionsFor, optionText, variantSupportsLight, type LightMode, type StyleOption } from '../../styles/visual-style';
import {
  button, infoButton, keyList, meter, segmented, select, sheet, slider, thumb, toggle, type InfoContent,
} from '../ds/components';
import { h } from '../ds/dom';
import { albumInfo, albumTile } from './album-tile';
import { lockup } from './brand';
import { optionChoice, optionToggle } from './option-toggle';

const PRESET_MATCH = 0.03;
export const SECTIONS = ['visual', 'colour', 'filter', 'camera', 'feel', 'set mode', 'now playing', 'audio', 'recording', 'performance', 'system', 'keys', 'about'] as const;
export type SectionId = typeof SECTIONS[number];

export interface SettingsHandlers {
  /** Absent in the controller window (the intro plays on the output). */
  replayIntro?(): void;
  setSetMode(on: boolean): void;
  /** Open the controller (second screen); absent where there is none. */
  openController?(): void;
}

export interface SettingsSheet { open(section?: string): void; close(): void; isOpen(): boolean }

// ── Copy for the (i) cards ──────────────────────────────────────
const INFO = {
  style: (): InfoContent => ({
    title: 'style', scope: 'the visual',
    body: ['The kind of visual on screen. Each style has its own personality and keeps its own settings (colours, feel, camera).'],
    options: ART_STYLES.map((s) => [STYLE_INFO[s].label, STYLE_INFO[s].line]),
  }),
  look: (style: string): InfoContent => ({
    title: 'look', scope: `for ${style}`,
    body: ['A variation of the style: same movement, different material.'],
    options: STYLE_INFO[style as keyof typeof STYLE_INFO]?.looks.map((l) => [l.label, l.line + (l.depthOnly ? ' (Depth view)' : '')]) ?? [],
  }),
  view: (style: string): InfoContent => ({
    title: 'view', scope: `for ${style}`,
    body: ['How you look at the visual. Depth puts a 3D camera over it that glides, banks on beats and lurches on drops. Flat looks straight at it like a canvas.',
      'Change it to taste; Flat is a little lighter on the graphics card.'],
    media: [{ src: mediaFor(`${style}-view-depth`), caption: 'depth' }, { src: mediaFor(`${style}-view-flat`), caption: 'flat' }],
  }),
  light: (): InfoContent => ({
    title: 'background', scope: 'this look',
    body: ['Dark or paper-light background for looks that support both.'],
    options: [['Auto', 'The look’s natural background (Sumi is paper, the rest are dark).'], ['Dark', 'Always dark.'], ['Light', 'Always light, like ink on paper.']],
    media: [{ src: mediaFor('explain-light-dark'), caption: 'dark' }, { src: mediaFor('explain-light-light'), caption: 'light' }],
  }),
  filter: (): InfoContent => ({
    title: 'filter', scope: 'all styles',
    body: ['Draws every style through a filter. It applies to whatever is on screen, and to recordings and exports too.',
      'Glyph keeps steady characters on steady pictures: a character only changes when the picture under it really does.'],
    options: [['None', 'The visual as it is.'], ['Glyph', 'The picture redrawn as characters: brighter areas get denser characters, edges become lines.'],
      ['Reeded glass', 'The picture seen through ribbed glass, each rib bending its own slice of the image.'], ['G', 'Switch filters while the visual plays.']],
    media: [{ src: mediaFor('explain-filter-none'), caption: 'none' }, { src: mediaFor('explain-filter-glyph'), caption: 'glyph' }, { src: mediaFor('explain-filter-reeded'), caption: 'reeded glass' }],
  }),
  glyphSize: (): InfoContent => ({ title: 'character size', scope: 'glyph', body: ['How big each character is. Small shows more of the picture; large reads as bold type from across the room.'] }),
  flutes: (): InfoContent => ({ title: 'ribs', scope: 'reeded glass', body: ['Width: how wide each rib of glass is.', 'Direction: upright, tilted, or fanning out from the centre.'] }),
  classic: (): InfoContent => ({ title: 'classic styles', body: ['Adds Aura and Halo, the original visuals from sonora 0.1, to the menu.'] }),
  palette: (style: string, match: boolean): InfoContent => ({
    title: 'palette', scope: match ? 'all styles' : `for ${style}`,
    body: ['The set of colours the visual paints with. Each swatch shows the main colour and, in its corner, the contrasting colour used for details.',
      'Number keys 1–9 switch palettes while the visual plays. Custom builds a palette around any colour you pick.'],
  }),
  drift: (style: string, match: boolean): InfoContent => ({
    title: 'colour drift', scope: match ? 'all styles' : `for ${style}`,
    body: ['Slowly turns every colour of the palette around the colour wheel, so a long session never stays one colour.',
      'Off keeps the palette exactly as it is. Drift speed sets how long one full turn takes.'],
  }),
  match: (): InfoContent => ({
    title: 'same colours for every style',
    body: ['Normally each style remembers its own palette and drift, so Ink can be blue while Warp is gold.',
      'Turn this on to use one set of colours everywhere. Other settings (feel, camera) stay per style.'],
  }),
  camera: (style: string): InfoContent => ({
    title: 'camera', scope: `for ${style}`,
    body: ['In the Depth view a camera flies over the visual. Presets are good starting points; height, tilt and curve fine-tune it.',
      'You can also drag on the picture to look around, scroll to change height, and double-click to snap back to the nearest preset.'],
    options: presetsFor('ink').map((p) => [p.label, p.hint]),
    media: ['glide', 'planet', 'valley', 'overhead'].map((c) => ({ src: mediaFor(`explain-cam-${c}`), caption: c })),
  }),
  height: (): InfoContent => ({ title: 'height, tilt, curve', body: ['Height: how far above the surface the camera flies.', 'Tilt: from looking toward the horizon to looking straight down.', 'Curve: bend the surface down like a planet (∩) or up around you like a bowl (U). The middle is flat.'] }),
  zoom: (style: string): InfoContent => ({ title: 'zoom', scope: `for ${style}`, body: ['How close the Flat view sits. The middle of the slider is the default; double-click it to snap back. Scroll on the picture to zoom too.'] }),
  resp: (style: string): InfoContent => ({
    title: 'responsiveness', scope: `for ${style}`,
    body: ['How hard the visual moves on each beat. Smooth flows and glides; Punchy snaps and jumps on every hit.',
      'Only the motion changes: brightness stays steady either way, so Punchy never strobes.'],
    media: [{ src: mediaFor('explain-resp-smooth'), caption: 'smooth' }, { src: mediaFor('explain-resp-punchy'), caption: 'punchy' }],
  }),
  rings: (): InfoContent => ({ title: 'rings', scope: 'for aura', body: ['How many concentric shapes Aura draws.'] }),
  recSize: (): InfoContent => ({
    title: 'recording', scope: 'desktop',
    body: ['F9, the Record button or the tray records the visual itself (not your desktop) with the sound sonora hears, into Videos\sonora.',
      '“As shown” records at the size of the window or screen; a preset scales it. Picture and sound stay in sync within a frame.'],
  }),
  recMark: (): InfoContent => ({
    title: 'mark and outro', scope: 'recordings and exports',
    body: ['Every video sonora makes carries a small sonora mark in a corner you choose (inside the safe zones on 9:16).',
      'The outro adds a 2 s end card: made with sonora · sonoravisuals.com. Turn it off here or on the Export screen.'],
  }),
  setmode: (): InfoContent => ({
    title: 'set mode',
    body: ['Lets sonora choose, like a VJ: it switches style, look and view when the track changes, and sometimes on a big drop after a long build.',
      'It picks to suit the music: calm, beatless music leans to Ink, Wisp and Voyage; driving four-on-the-floor leans to Silk, Warp and Voyage dives. It never repeats itself straight away.'],
    options: [['M', 'Turn it on or off from anywhere.']],
  }),
  include: (): InfoContent => ({ title: 'what it can choose', body: ['Untick anything you never want Set Mode to pick. With nothing ticked it uses everything.'] }),
  interval: (): InfoContent => ({ title: 'at most every', body: ['The shortest time between switches. Track changes and drops can only switch once this much time has passed.'] }),
  setpal: (): InfoContent => ({ title: 'change palettes', body: ['Also pick a fresh palette at each switch. Off keeps each style’s own colours. While album colours are on, the cover chooses the colours instead.'] }),
  controller: (): InfoContent => ({
    title: 'controller', scope: 'second screen',
    body: ['For a TV setup: the visual stays full screen on the TV, and a controller window on your laptop works as the remote, with a live preview of what the TV shows, now playing, Set Mode, styles, palettes and every setting.',
      'Keys pressed in the controller act on the visual. Closing it never stops the visual. Shortcut: R. Also in the tray menu.'],
  }),
  np: (): InfoContent => ({
    title: 'now playing',
    body: ['Shows the song your music app reports to Windows (Spotify, browsers, most players): title, artist and cover. It appears for a few seconds when the track changes or the mouse moves, then fades.',
      'Track changes also tell the visuals a new song has started.'],
  }),
  npControls: (): InfoContent => ({ title: 'controls', body: ['Previous, play/pause and next buttons under the song, sent to the app that’s playing.'] }),
  device: (platform: string): InfoContent => platform === 'web'
    ? { title: 'audio source', body: ['In the browser, sonora needs a source: share a tab that plays music (best), your whole computer, the microphone, or play a file.'] }
    : {
      title: 'listen to',
      body: ['sonora listens to what your PC plays through an output (speakers, headphones, a headset). It doesn’t record anything and nothing leaves your computer.',
        'Recommended: follow Windows. It switches by itself when you plug something in. Pick a device only if your music plays somewhere else.'],
    },
  quality: (): InfoContent => ({
    title: 'quality', scope: 'all styles',
    body: ['How much detail the graphics card draws. Higher is sharper but works the card harder (and laptops warmer).'],
    options: [['Low', 'Smaller render size and simulations. Laptops and built-in graphics.'], ['Medium', 'Balanced. Smooth on most graphics cards.'], ['High', 'Full resolution and the finest detail.'], ...(SHOW_13 ? [['Ultra', 'Everything there is, drawn larger than your screen and brought down. Strong graphics cards only; Auto never picks it.'] as [string, string]] : []), ['Auto', 'Starts at Medium and steps up or down to stay smooth.']],
    media: [{ src: mediaFor('explain-quality-low'), caption: 'low' }, { src: mediaFor('explain-quality-high'), caption: 'high' }],
  }),
  fps: (hz: number): InfoContent => {
    const d = hz ? `${fpsLabel(hz)} Hz` : 'your display';
    const uneven = fpsCapChoices(hz, 0).filter((c) => c.uneven).map((c) => c.label);
    return {
      title: 'frame rate', scope: 'all styles',
      body: [
        `How many pictures per second sonora draws. Match (the default) draws one for every refresh of ${hz ? `your ${d} display` : 'your display'}: the smoothest motion.`,
        hz ? `The other numbers that are a whole fraction of ${d} (every 2nd or 3rd refresh) stay just as even and ease the load on the graphics card.` : 'Lower numbers ease the load on the graphics card.',
        uneven.length ? `${uneven.join(', ')} may stutter on this display: they don't fit its refresh evenly, so some pictures stay on screen longer than others.` : '',
      ].filter(Boolean),
    };
  },
  showFps: (): InfoContent => ({
    title: 'show fps', scope: 'all styles',
    body: ['A small counter in a corner: pictures per second, what the frame rate is set to, and the slowest picture of the last second. Shortcut: P. It is never part of the visual itself.'],
  }),
  openLast: (): InfoContent => ({ title: 'open straight into my last visual', body: ['Skip the home menu on launch and start where you left off. Esc still brings the menu back.'] }),
  monitor: (): InfoContent => ({ title: 'fullscreen display', body: ['Which screen fullscreen uses. “Current” uses whichever screen the window is on.'] }),
  updates: (): InfoContent => ({ title: 'updates', body: ['Checks GitHub for a new version when sonora starts. If there is one, a small notice offers to install it. Nothing else is sent.'] }),
};

export function createSettings(ctl: Controller, platform: Platform, on: SettingsHandlers): SettingsSheet {
  const s = ctl.settings;
  const sh = sheet('settings', { onClose: () => { unsubs.forEach((u) => u()); unsubs = []; } });
  const nav = h('nav', { class: 'st-nav' });
  const content = h('div');
  sh.body.append(content);
  sh.body.before(nav);
  let unsubs: (() => void)[] = [];
  let devices: { value: string; label: string }[] = [];
  let monitors: { value: string; label: string }[] = [];

  const sections: Record<string, HTMLElement> = {};
  // Recording and exports are desktop features.
  const shown = SECTIONS.filter((id) => (id !== 'recording' || platform.kind === 'desktop') && (id !== 'filter' || SHOW_12));
  nav.append(...shown.map((id) => {
    const b = h('button', { type: 'button' }, id);
    b.addEventListener('click', () => sections[id]?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    return b;
  }));
  sh.body.addEventListener('scroll', () => {
    const top = sh.body.getBoundingClientRect().top + 8;
    let cur = shown[0] as string;
    for (const id of shown) if (sections[id] && sections[id].getBoundingClientRect().top <= top) cur = id;
    nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', String(b.textContent === cur)));
  });

  const row = (label: string, info: InfoContent | (() => InfoContent), value: string | Node | null, control?: Node | null, inline = false): HTMLElement => {
    const head = h('div', { class: 'st-row-head' },
      h('div', { class: 'lbl' }, h('span', null, label), infoButton(info)),
      inline ? null : (value === null ? null : (typeof value === 'string' ? h('span', { class: 'val' }, value) : value)));
    if (inline) return h('div', { class: 'st-row inline' }, head, control ?? null);
    return h('div', { class: 'st-row' }, head, control ?? null);
  };
  const section = (id: SectionId, title: string, scope: string | null, ...rows: (Node | null)[]): HTMLElement => {
    const el = h('section', { class: 'st-sec' }, h('div', { class: 'st-sec-head' }, h('h2', { class: 's-h2' }, title), scope ? h('span', { class: 's-chip' }, scope) : null), ...rows);
    sections[id] = el;
    return el;
  };

  function build(): void {
    const id = s.mode;
    const d = getStyle(id);
    const info = STYLE_INFO[id];
    const name = info.label.toLowerCase();
    const look = ctl.variantFor(id);
    const depth = ctl.depthFor(id);
    const depthOn = d.supportsDepth && depth;
    const forStyle = `for ${name}`;
    const colourScope = s.matchColours ? 'all styles' : forStyle;

    const optionRow = (o: StyleOption): HTMLElement => {
      if (o.toggle) return row(o.label, () => ({ title: o.label.toLowerCase(), scope: forStyle, body: [o.info] }), null, optionToggle(o, ctl.styleOption(o.key) > (o.min + o.max) / 2, (v) => ctl.setStyleOption(o.key, v)), true);
      if (o.choices) return row(o.label, () => ({ title: o.label.toLowerCase(), scope: forStyle, body: [o.info] }), null, optionChoice(o, ctl.styleOption(o.key), (v) => ctl.setStyleOption(o.key, v)));
      const k = optionScale(o);
      return row(o.label, () => ({ title: o.label.toLowerCase(), scope: forStyle, body: [o.info] }), optionText(o, ctl.styleOption(o.key)),
        slider({ min: Math.round(o.min * k), max: Math.round(o.max * k), step: Math.max(1, Math.round(o.step * k)), value: Math.round(ctl.styleOption(o.key) * k), tick: Math.round(o.default * k),
          ends: o.ends, ariaLabel: o.label, onInput: (v) => ctl.setStyleOption(o.key, v / k), onReset: () => ctl.setStyleOption(o.key, o.default) }).el);
    };

    // Visual
    const visual = section('visual', 'visual', forStyle,
      info.looks.length && (id !== 'wisp' || depthOn) ? row('Look', INFO.look(id), info.looks.find((l) => l.id === look)?.label ?? '',
        segmented(info.looks.map((l) => ({ value: l.id, label: l.label })), look, (v) => ctl.setVariant(v), 'Look').el) : null,
      d.supportsDepth ? row('View', INFO.view(id), depth ? 'Depth' : 'Flat',
        segmented([{ value: 'depth', label: 'Depth' }, { value: 'flat', label: 'Flat' }], depth ? 'depth' : 'flat', (v) => ctl.setDepth(v === 'depth'), 'View').el) : null,
      variantSupportsLight(d, look) ? row('Background', INFO.light(), s.lightModes[id] ?? 'auto',
        segmented((['auto', 'dark', 'light'] as LightMode[]).map((m) => ({ value: m, label: m })), s.lightModes[id] ?? 'auto', (v) => ctl.setLightMode(v), 'Background').el) : null,
      id === 'aura' ? row('Rings', INFO.rings(), String(s.ringCount), slider({ min: 2, max: 10, value: s.ringCount, onInput: (v) => ctl.setRingCount(v) }).el) : null,
      ...optionsFor(id, look).filter((o) => o.section !== 'colour').map(optionRow),
      row('Show classic styles', INFO.classic(), null, toggle('', s.showClassic, (v) => ctl.setShowClassic(v)).el, true));
    if (!visual.querySelector('.st-row:not(.inline)')) visual.insertBefore(h('p', { class: 'st-note', style: { marginTop: '0', marginBottom: '14px' } }, `${info.label} has one look and one view.`), visual.children[1]);

    // Colour: Album first, then swatches applied to a thumbnail of this style.
    const pals = h('div', { class: 'st-pals' });
    const web = platform.kind === 'web';
    const alb = ctl.album.get();
    pals.append(albumTile(alb, s.albumColours, web, () => ctl.setAlbumColours(!s.albumColours)));
    PALETTES.forEach((p, i) => {
      const t = thumb({ media: mediaFor(`pal-${id}-${i}`, `pal-ink-${i}`), title: p.name, selected: !s.albumColours && s.paletteIndex === i, hoverPlay: false, onClick: () => ctl.setPalette(i) });
      t.el.classList.add('pal-thumb');
      t.media.el.append(h('i', { class: 'pal-chip', style: { background: swatchCss(p) } }));
      pals.append(t.el);
    });
    const custom = h('button', { class: 's-thumb pal-thumb', type: 'button', 'aria-pressed': String(!s.albumColours && s.paletteIndex < 0) },
      h('div', { class: 's-media', style: { background: paletteFromHue(s.customHue).preview, position: 'relative' } },
        h('i', { class: 'pal-chip', style: { background: swatchCss(paletteFromHue(s.customHue)) } })),
      h('span', { class: 's-thumb-row' }, h('span', { class: 's-thumb-title' }, 'Custom')));
    custom.addEventListener('click', () => ctl.setCustomHue(s.customHue));
    pals.append(custom);
    const ownName = s.paletteIndex >= 0 ? PALETTES[s.paletteIndex]?.name ?? '' : 'Custom';
    const palName = s.albumColours ? (alb.status === 'cover' ? 'album' : `album · ${ownName.toLowerCase()} for now`) : ownName;
    const colour = section('colour', 'colour', colourScope,
      row('Colours from album art', albumInfo(web), null, toggle('', s.albumColours, (v) => ctl.setAlbumColours(v)).el, true),
      row('Palette', INFO.palette(name, s.matchColours), palName, pals),
      s.albumColours ? h('p', { class: 'st-note', style: { marginTop: '-6px' } }, `When there's no cover, ${ownName} is used${s.matchColours ? '' : ` for ${name}`}. Picking a palette turns album colours off.`) : null,
      s.paletteIndex < 0 ? row('Custom colour', { title: 'custom colour', body: ['Pick any colour; sonora builds a matching palette around it.'] }, `${s.customHue}°`,
        slider({ min: 0, max: 360, value: s.customHue, hue: true, onInput: (v) => ctl.setCustomHue(v) }).el) : null,
      ...optionsFor(id, look).filter((o) => o.section === 'colour').map(optionRow),
      row('Colour drift', INFO.drift(name, s.matchColours), null, toggle('', s.autoDrift, (v) => ctl.setAutoDrift(v)).el, true),
      s.autoDrift ? row('Drift speed', INFO.drift(name, s.matchColours), cycle(s.driftPeriod),
        slider({ min: MIN_DRIFT_PERIOD_S, max: MAX_DRIFT_PERIOD_S, step: 10, value: MAX_DRIFT_PERIOD_S + MIN_DRIFT_PERIOD_S - s.driftPeriod, ends: ['slow', 'fast'], onInput: (v) => ctl.setDriftPeriod(MAX_DRIFT_PERIOD_S + MIN_DRIFT_PERIOD_S - v) }).el) : null,
      row('Same colours for every style', INFO.match(), null, toggle('', s.matchColours, (v) => ctl.setMatchColours(v)).el, true));

    // Filter (global)
    const fl = s.filter;
    const filterSec = !SHOW_12 ? null : section('filter', 'filter', 'all styles',
      row('Filter', INFO.filter(), fl.id === 'none' ? 'none' : fl.id === 'glyph' ? 'glyph' : 'reeded glass',
        segmented([{ value: 'none', label: 'None' }, { value: 'glyph', label: 'Glyph' }, { value: 'reeded', label: 'Reeded glass' }], fl.id, (v) => ctl.setFilter({ id: v as FilterId }), 'Filter').el),
      fl.id === 'glyph' ? row('Character size', INFO.glyphSize(), fl.glyphSize,
        segmented((['small', 'medium', 'large'] as GlyphSize[]).map((v) => ({ value: v, label: v })), fl.glyphSize, (v) => ctl.setFilter({ glyphSize: v }), 'Character size').el) : null,
      fl.id === 'reeded' ? row('Rib width', INFO.flutes(), fl.fluteWidth < 0.02 ? 'very fine' : `${Math.round(fl.fluteWidth * 100)}`,
        slider({ min: 0, max: 100, value: Math.round(fl.fluteWidth * 100), ends: ['very fine', 'wide'], ariaLabel: 'Rib width', onInput: (v) => ctl.setFilter({ fluteWidth: v / 100 }) }).el) : null,
      fl.id === 'reeded' ? row('Rib direction', INFO.flutes(), fl.fluteAngle,
        segmented((['radial', 'vertical', 'angled'] as FluteAngle[]).map((v) => ({ value: v, label: v })), fl.fluteAngle, (v) => ctl.setFilter({ fluteAngle: v }), 'Rib direction').el) : null);

    // Camera
    const presets = presetsFor(id);
    const active = presets.find((p) => Math.abs(p.view.height - s.camera.height) < PRESET_MATCH && Math.abs(p.view.tilt - s.camera.tilt) < PRESET_MATCH && Math.abs(p.view.curve - s.camera.curve) < PRESET_MATCH);
    const ownCamera = id === 'wisp' && depthOn && look === 'tunnel';
    const zoomToSlider = (z: number): number => (z <= 1 ? 50 * (z - FLAT_ZOOM_MIN) / (1 - FLAT_ZOOM_MIN) : 50 + 50 * (z - 1) / (FLAT_ZOOM_MAX - 1));
    const sliderToZoom = (n: number): number => (n <= 50 ? FLAT_ZOOM_MIN + (1 - FLAT_ZOOM_MIN) * (n / 50) : 1 + (FLAT_ZOOM_MAX - 1) * ((n - 50) / 50));
    const camera = section('camera', 'camera', forStyle,
      ...(ownCamera ? [h('p', { class: 'st-note', style: { marginTop: '0' } }, 'The tunnel has its own camera that rides behind the flames. Switch the look to Ground for camera presets.')]
        : depthOn ? [
          row('Preset', INFO.camera(name), active?.label ?? 'custom',
            segmented(presets.map((p) => ({ value: p.id, label: p.label, title: p.hint })), active?.id ?? ('' as string), (v) => { const p = presets.find((x) => x.id === v); if (p) ctl.setCamera({ ...p.view }); }, 'Camera preset').el),
          row('Height', INFO.height(), `${Math.round(s.camera.height * 100)}`, slider({ min: 0, max: 100, value: Math.round(s.camera.height * 100), ends: ['skim the surface', 'high above'], onInput: (v) => ctl.setCamera({ ...s.camera, height: v / 100 }) }).el),
          row('Tilt', INFO.height(), `${Math.round(s.camera.tilt * 100)}`, slider({ min: 0, max: 100, value: Math.round(s.camera.tilt * 100), ends: ['toward horizon', 'straight down'], onInput: (v) => ctl.setCamera({ ...s.camera, tilt: v / 100 }) }).el),
          row('Curve', INFO.height(), s.camera.curve > 0.05 ? 'planet' : s.camera.curve < -0.05 ? 'bowl' : 'flat', slider({ min: -100, max: 100, value: Math.round(s.camera.curve * 100), tick: 0, ends: ['bowl  u', 'flat', 'planet  ∩'], onInput: (v) => ctl.setCamera({ ...s.camera, curve: v / 100 }) }).el),
        ] : d.supportsDepth || id === 'ink' ? [
          row('Zoom', INFO.zoom(name), s.flatZoom === 1 ? 'default' : s.flatZoom.toFixed(2), slider({ min: 0, max: 100, value: Math.round(zoomToSlider(s.flatZoom)), tick: 50, ends: ['close', 'wide'], onInput: (v) => ctl.setFlatZoom(Math.abs(v - 50) <= 2 ? 1 : sliderToZoom(v)), onReset: () => { ctl.setFlatZoom(1); } }).el),
          h('p', { class: 'st-note' }, 'Switch the view to Depth for camera presets.'),
        ] : [h('p', { class: 'st-note', style: { marginTop: '0' } }, `${info.label} moves its own camera with the music.`)]));

    // Feel
    const feel = section('feel', 'feel', forStyle,
      row('Responsiveness', INFO.resp(name), s.responsiveness < 0.34 ? 'smooth' : s.responsiveness > 0.66 ? 'punchy' : 'balanced',
        slider({ min: 0, max: 100, value: Math.round(s.responsiveness * 100), tick: 60, ends: ['smooth', 'punchy'], onInput: (v) => ctl.setResponsiveness(v / 100) }).el));

    // Set Mode
    const inc = h('div', { class: 'st-include' });
    for (const p of PIECES) {
      const on0 = s.setMode.include.length === 0 || s.setMode.include.includes(p.id);
      const t = thumb({ media: mediaFor(p.media), title: p.label, selected: on0, hoverPlay: false, onClick: () => {
        const all = PIECES.map((x) => x.id);
        let list = s.setMode.include.length ? [...s.setMode.include] : all;
        list = list.includes(p.id) ? list.filter((x) => x !== p.id) : [...list, p.id];
        s.setMode.include = list.length === all.length ? [] : list;
        ctl.commit();
      } });
      inc.append(t.el);
    }
    const setmode = section('set mode', 'set mode', 'autopilot',
      row('Set Mode', INFO.setmode(), null, toggle('', s.setMode.on, (v) => on.setSetMode(v)).el, true),
      row('What it can choose', INFO.include(), s.setMode.include.length ? `${s.setMode.include.length} of ${PIECES.length}` : 'everything', inc),
      row('At most every', INFO.interval(), fmtInterval(s.setMode.minInterval),
        segmented(SET_MODE_INTERVALS.map((n) => ({ value: String(n), label: fmtInterval(n) })), String(s.setMode.minInterval), (v) => { s.setMode.minInterval = Number(v); ctl.commit(); }, 'Interval').el),
      row('Change palettes too', INFO.setpal(), null, toggle('', s.setMode.palettes, (v) => { s.setMode.palettes = v; ctl.commit(); }).el, true),
      on.openController ? row('Controller', INFO.controller(), null, button('Open on a second screen', { size: 'sm', icon: 'expand', onClick: () => { sh.close(); on.openController?.(); } })) : null);

    // Now playing
    const np = section('now playing', 'now playing', null,
      row('Show the song', INFO.np(), null, toggle('', s.nowPlaying.show, (v) => { s.nowPlaying.show = v; ctl.commit(); }).el, true),
      row('Position', INFO.np(), s.nowPlaying.position.replace('-', ' '),
        segmented((['top-left', 'top-right', 'bottom-left', 'bottom-right'] as Corner[]).map((c) => ({ value: c, label: c.replace('-', ' ') })), s.nowPlaying.position, (v) => { s.nowPlaying.position = v; ctl.commit(); }, 'Position').el),
      row('Controls', INFO.npControls(), null, toggle('', s.nowPlaying.controls, (v) => { s.nowPlaying.controls = v; ctl.commit(); }).el, true),
      platform.kind === 'web' ? h('p', { class: 'st-note' }, 'Now playing reads the Windows media session, so it only works in the desktop app.') : null);

    // Audio
    const mtr = meter(28);
    const dev = h('span', { class: 'val' });
    unsubs.push(audioStatus.subscribe((a) => { mtr.set(a.level); dev.textContent = a.hearing ? 'hearing music' : 'quiet'; }));
    const audioCtl = platform.kind === 'web'
      ? button('Choose audio source', { onClick: () => { sh.close(); platform.openSourceChooser?.(); } })
      : select([{ value: 'default', label: 'Follow Windows (recommended)' }, ...devices], s.audioDevice, (v) => {
        const lbl = devices.find((x) => x.value === v)?.label ?? '';
        s.audioDevice = v; s.audioDeviceName = v === 'default' ? '' : lbl; ctl.commit(); platform.setDevice(v, lbl);
      }, 'Listen to').el;
    const audio = section('audio', 'audio', null,
      row(platform.kind === 'web' ? 'Source' : 'Listen to', INFO.device(platform.kind), dev, h('div', null, audioCtl, h('div', { style: { marginTop: '14px' } }, mtr.el),
        h('p', { class: 'st-note' }, audioStatus.get().device ? `Now: ${audioStatus.get().device}.` : 'Nothing found yet.'))));

    // Recording (desktop): size, frame rate, the mark's corner and the outro (shared with exports).
    const vp = videoPrefs();
    const recording = platform.kind === 'desktop' ? section('recording', 'recording', 'f9',
      row('Size', INFO.recSize(), null, segmented([{ value: 'output', label: 'as shown' }, { value: '720', label: '720p' }, { value: '1080', label: '1080p' }, { value: '1440', label: '1440p' }, { value: '2160', label: '4k' }], vp.recPreset, (v) => { setVideoPrefs({ recPreset: v as RecPreset }); }, 'Recording size').el),
      row('Frame rate', INFO.recSize(), null, segmented([{ value: '30', label: '30 fps' }, { value: '60', label: '60 fps' }], String(vp.recFps), (v) => { setVideoPrefs({ recFps: Number(v) as 30 | 60 }); }, 'Recording frame rate').el),
      row('Mark', INFO.recMark(), null, segmented([{ value: 'tl', label: 'top left' }, { value: 'tr', label: 'top right' }, { value: 'bl', label: 'bottom left' }, { value: 'br', label: 'bottom right' }], vp.corner, (v) => { setVideoPrefs({ corner: v as MarkCorner }); }, 'Mark corner').el),
      row('Outro', INFO.recMark(), null, toggle('', vp.outro, (v) => { setVideoPrefs({ outro: v }); }).el, true)) : null;

    // Performance
    const perf = section('performance', 'performance', 'all styles',
      row('Quality', INFO.quality(), s.quality, segmented(([...['low', 'medium', 'high'], ...(SHOW_13 ? ['ultra'] : []), 'auto'] as QualityPreset[]).map((q) => ({ value: q, label: q })), s.quality, (v) => ctl.setQuality(v), 'Quality').el),
      (() => {
        const hz = ctl.renderer.displayHz();
        const choices = fpsCapChoices(hz, s.fpsCap);
        const cur = choices.find((c) => c.value === s.fpsCap);
        return row('Frame rate', INFO.fps(hz), cur ? (cur.value === 0 ? (hz ? `match ${fpsLabel(hz)} hz` : 'match display') : `${cur.label} fps`) : '',
          segmented(choices.map((c) => ({ value: String(c.value), label: c.label })), String(s.fpsCap), (v) => ctl.setFpsCap(Number(v)), 'Frame rate').el);
      })(),
      row('Show FPS', INFO.showFps(), null, toggle('', s.showFps, (v) => ctl.setShowFps(v)).el, true),
      s.showFps ? row('FPS position', INFO.showFps(), s.fpsCorner.replace('-', ' '),
        segmented((['top-left', 'top-right', 'bottom-left', 'bottom-right'] as Corner[]).map((c) => ({ value: c, label: c.replace('-', ' ') })), s.fpsCorner, (v) => { s.fpsCorner = v; ctl.commit(); }, 'FPS position').el) : null);

    // System
    const system = section('system', 'system', null,
      row('Open straight into my last visual', INFO.openLast(), null, toggle('', s.openLastVisual, (v) => { s.openLastVisual = v; ctl.commit(); }).el, true),
      platform.listMonitors ? row('Fullscreen display', INFO.monitor(), null,
        select([{ value: '', label: 'Current' }, ...monitors], s.fullscreenMonitor ?? '', (v) => { s.fullscreenMonitor = v || null; ctl.commit(); }, 'Fullscreen display').el) : null,
      platform.checkForUpdate ? row('Check for updates', INFO.updates(), null, toggle('', s.checkUpdates, (v) => { s.checkUpdates = v; ctl.commit(); }).el, true) : null,
      on.replayIntro ? h('div', { class: 'st-row', style: { display: 'flex', gap: '8px' } }, button('Show the intro again', { size: 'sm', onClick: () => { sh.close(); on.replayIntro?.(); } })) : null);

    const keys = section('keys', 'keys', null, keyList([...SHORTCUTS, [['C'], 'Next camera preset (Depth)']]));
    const about = section('about', 'about', null, h('div', { class: 'st-about' }, lockup(),
      h('p', { class: 's-h3', style: { margin: '0' } }, 'see your music.'),
      h('p', { class: 's-small', style: { margin: '0' } }, `version ${platform.version}. a visual instrument for whatever’s playing.`),
      h('p', { class: 's-small', style: { margin: '0' } }, 'sonora analyses sound on your computer only. no audio, song or usage data ever leaves it.'),
      h('p', { class: 's-small', style: { margin: '0' } }, 'album covers are read on this computer for album colours and never leave it.'),
      h('p', { class: 's-micro', style: { margin: '0' } }, 'free for non-commercial use: polyform noncommercial license 1.0.0. © 2026 abdul.'),
      h('p', { class: 's-micro', style: { margin: '0' } }, 'fonts: inter and ibm plex mono, sil open font license. third-party licenses: third-party-notices.md in the install folder.'),
      SHOW_12 ? h('p', { class: 's-micro', style: { margin: '0' } }, 'echo’s dance moves: the data used in this project was obtained from mocap.cs.cmu.edu. the database was created with funding from nsf eia-0196217. sources and licences of every asset: assets.md.') : null));

    const scroll = sh.body.scrollTop;
    content.replaceChildren(...[visual, colour, filterSec, camera, feel, setmode, np, audio, recording, perf, system, keys, about].filter((x): x is HTMLElement => !!x));
    sh.body.scrollTop = scroll;
  }

  const rebuild = (): void => {
    if (!sh.isOpen()) return;
    const a = document.activeElement;
    if (a instanceof HTMLInputElement && a.type === 'range' && sh.el.contains(a)) {
      // Don't rebuild under a dragging slider; do it once it's released.
      a.addEventListener('change', () => build(), { once: true });
      return;
    }
    build();
  };
  ctl.subscribe(rebuild);
  ctl.album.subscribe(rebuild, false);

  return {
    open(sec?: string) {
      sh.open();
      build();
      void platform.listDevices().then((list) => { devices = list.map((x) => ({ value: x.id, label: x.name })); rebuild(); });
      void platform.listMonitors?.().then((list) => { monitors = list.map((m) => ({ value: m.name, label: m.label })); rebuild(); });
      if (sec) requestAnimationFrame(() => sections[sec]?.scrollIntoView({ block: 'start' }));
    },
    close: () => sh.close(),
    isOpen: () => sh.isOpen(),
  };
}

function cycle(seconds: number): string {
  const m = seconds / 60;
  return m < 1.5 ? `${Math.round(seconds)} s / turn` : `${m.toFixed(m < 10 ? 1 : 0)} min / turn`;
}
const fmtInterval = (s: number): string => (s < 60 ? `${s}s` : `${Math.round(s / 60)} min`);
