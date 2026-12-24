/**
 * In-visual controls: a minimal bar that hides itself (Menu, what's on screen
 * + quick switcher, Set Mode, palette, fullscreen, settings), the now-playing
 * overlay and the Set Mode corner label. H hides everything (clean mode).
 */

import { describe, mediaFor, STYLE_INFO } from '../../app/catalog';
import type { Controller } from '../../app/controller';
import type { Platform } from '../../app/platform';
import { sceneThumb } from '../../app/scene-thumbs';
import { nowPlaying, type MediaInfo } from '../../app/stores';
import { PALETTES, paletteFromHue, swatchCss } from '../../engine/color-engine';
import { getStyle } from '../../styles/registry';
import type { SceneControl } from '../../styles/visual-style';
import { button, icon, thumb, toast, toggle, type Thumb, type Toggle } from '../ds/components';
import { append, h } from '../ds/dom';
import { albumTile } from './album-tile';
import { glint } from './brand';

/** Idle time before the bar hides (ms); how long the song shows on a change (ms). */
const IDLE_MS = 2600;
const NP_SHOW_MS = 5000;

export interface HudHandlers {
  menu(): void;
  settings(section?: string): void;
  setMode(on: boolean): void;
  /** Desktop: start / stop a recording. */
  record?: () => void;
}

export interface Hud {
  show(): void;
  hide(): void;
  setClean(on: boolean): void;
  isClean(): boolean;
  toggleQuick(): void;
  /** 1.3: the scene strip (places / camera shots), for looks that have scenes. */
  toggleScenes(): void;
  flashNowPlaying(): void;
}

/** The now-playing toast's content (cover, title, artist · album, optional
 * controls): the HUD and the reel overlays (the app's real toast) share it. */
export function nowPlayingContent(m: Pick<MediaInfo, 'art' | 'title' | 'artist' | 'album'>, ctlRow: Node | null = null): (Node | null)[] {
  return [
    m.art ? h('img', { src: m.art, alt: '' }) : null,
    h('div', { class: 'np-t' }, h('span', { class: 'np-title' }, m.title), h('span', { class: 'np-meta s-micro' }, [m.artist, m.album].filter(Boolean).join(' · ')), ctlRow),
  ];
}

export function createHud(ctl: Controller, platform: Platform, on: HudHandlers): Hud {
  const s = ctl.settings;
  const nStyle = h('span', { class: 'n-style' });
  const nDesc = h('span', { class: 'n-desc s-micro' });
  const now = h('button', { class: 'now', type: 'button', title: 'Switch look, view or palette' }, nStyle, nDesc, icon('chevronDown'));
  const smBtn = button('Set mode', { title: 'Set Mode (M)', onClick: () => on.setMode(!s.setMode.on) });
  const swatch = h('i', { class: 'swatch' });
  const palBtn = button('', { title: 'Palette', onClick: () => toggleQuick() });
  palBtn.append(swatch);
  const fsBtn = button('', { icon: 'expand', title: 'Fullscreen (F)', onClick: () => platform.toggleFullscreen() });
  // 1.3: scenes (places / camera shots) for looks that have them.
  const camBtn = button('Scenes', { icon: 'scenes', title: 'Scenes: places and camera shots (N)', onClick: () => toggleScenes() });
  // Recording (desktop): the button shows the time while it runs; a small indicator stays in the corner.
  const recBtn = on.record ? button('Record', { title: 'Record the visual with the sound (F9)', onClick: () => on.record?.() }) : null;
  const recDot = h('i', { class: 'rec-dot' });
  const recTime = h('span', { class: 's-label s-bone' });
  const recInd = h('div', { class: 'rec-ind s-root', hidden: true }, recDot, recTime);
  const bar = h('div', { class: 'hud-bar' },
    h('div', null, button('Menu', { icon: 'grid', title: 'Menu (Esc)', onClick: () => on.menu() }), now),
    h('div', null, smBtn, recBtn, camBtn, palBtn, fsBtn, button('', { icon: 'settings', title: 'Settings', onClick: () => on.settings() })));
  const qs = h('div', { class: 'qs', role: 'dialog', 'aria-label': 'Quick switcher' });
  const scn = h('div', { class: 'qs scn', role: 'dialog', 'aria-label': 'Scenes' });
  const hud = h('div', { class: 'hud s-root', hidden: true }, qs, scn, bar);
  const smLabel = h('div', { class: 'sm-label s-root', hidden: true }, glint(), h('span', { class: 's-label s-bone' }, 'set mode'));
  smLabel.querySelector('svg')!.setAttribute('style', 'width:18px;height:18px;color:var(--bone)');
  const np = h('div', { class: 'np-overlay s-root' });
  document.body.append(hud, smLabel, np, recInd);
  const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  platform.recorder?.onChange((st) => {
    const on2 = st.state === 'recording' || st.state === 'finishing' || st.state === 'starting';
    recInd.hidden = !on2;
    recInd.classList.toggle('finishing', st.state === 'finishing');
    recTime.textContent = st.state === 'starting' ? 'rec' : st.state === 'finishing' ? `saving · ${clock(st.elapsed)}` : `rec · ${clock(st.elapsed)}`;
    if (recBtn) {
      recBtn.querySelector('span')!.textContent = st.state === 'recording' ? `Stop · ${clock(st.elapsed)}` : st.state === 'finishing' ? 'Saving…' : 'Record';
      recBtn.setAttribute('aria-pressed', String(st.state === 'recording'));
    }
  });
  now.addEventListener('click', () => toggleQuick());

  platform.onFullscreenChange((fs) => fsBtn.replaceChildren(icon(fs ? 'collapse' : 'expand')));

  // ── Quick switcher ──
  function buildQuick(): void {
    const id = s.mode;
    const d = getStyle(id);
    const info = STYLE_INFO[id];
    const look = ctl.variantFor(id);
    const depth = ctl.depthFor(id);
    qs.replaceChildren();
    if (info.looks.length) {
      const r = h('div', { class: 'qs-row' });
      for (const l of info.looks) {
        r.append(thumb({ media: mediaFor(l.media), title: l.label, selected: l.id === look && (!l.depthOnly || depth),
          onClick: () => { if (l.depthOnly && !depth) ctl.setDepth(true); ctl.setVariant(l.id); } }).el);
      }
      qs.append(h('div', { class: 'qs-grp' }, h('span', { class: 's-label' }, 'look'), r));
    }
    if (d.supportsDepth) {
      const r = h('div', { class: 'qs-row' });
      for (const dp of [true, false]) {
        r.append(thumb({ media: mediaFor(`${id}-view-${dp ? 'depth' : 'flat'}`), title: dp ? 'Depth' : 'Flat', selected: depth === dp, onClick: () => ctl.setDepth(dp) }).el);
      }
      qs.append(h('div', { class: 'qs-grp' }, h('span', { class: 's-label' }, 'view'), r));
    }
    const r = h('div', { class: 'qs-row pal' });
    r.append(albumTile(ctl.album.get(), s.albumColours, platform.kind === 'web', () => ctl.setAlbumColours(!s.albumColours), true));
    PALETTES.slice(0, 9).forEach((p, i) => {
      const t = thumb({ media: mediaFor(`pal-${id}-${i}`, `pal-ink-${i}`), title: `${i + 1} ${p.name}`, selected: !s.albumColours && s.paletteIndex === i, hoverPlay: false, onClick: () => ctl.setPalette(i) });
      t.el.classList.add('pal-thumb');
      t.media.el.append(h('i', { class: 'pal-chip', style: { background: swatchCss(p) } }));
      r.append(t.el);
    });
    qs.append(h('div', { class: 'qs-grp' }, h('div', { style: { display: 'flex', justifyContent: 'space-between' } }, h('span', { class: 's-label' }, 'palette'), h('span', { class: 's-micro' }, `a album · 1–9 · ${s.matchColours ? 'all styles' : `for ${info.label.toLowerCase()}`}`)), r));
  }
  function toggleQuick(): void {
    const open = !qs.classList.contains('open');
    if (open) { buildQuick(); closeScenes(); }
    qs.classList.toggle('open', open);
    bar.classList.toggle('pinned', open);
  }
  document.addEventListener('pointerdown', (e) => {
    const p = e.composedPath();
    if (qs.classList.contains('open') && !(p.includes(qs) || p.includes(now) || p.includes(palBtn))) { qs.classList.remove('open'); bar.classList.remove('pinned'); }
    if (scn.classList.contains('open') && !(p.includes(scn) || p.includes(camBtn))) closeScenes();
  });

  // ── Scenes (1.3): a live thumbnail per scene and Auto; picking one moves there, Auto carries on from it if on ──
  let scnTiles: { id: string; t: Thumb }[] = [];
  let scnAuto: Toggle | null = null, scnStill: Toggle | null = null;
  let scnTimer = 0;
  const sceneNote = (sc: SceneControl): string => (sc.auto() ? 'auto: changes with the music' : 'staying on this one') + (sc.still() ? ' · camera still' : '');
  function buildScenes(): void {
    const sc = ctl.scenes();
    scn.replaceChildren();
    scnTiles = [];
    if (!sc) return;
    const r = h('div', { class: 'qs-row' });
    for (const x of sc.list()) {
      const t = thumb({ media: { still: '' }, title: x.label, selected: x.id === sc.current(), hoverPlay: false, onClick: () => { ctl.setScene(x.id); syncScenes(); } });
      void sceneThumb(ctl, x.id).then((url) => { if (url) t.media.set({ still: url }); });
      r.append(t.el);
      scnTiles.push({ id: x.id, t });
    }
    const tg = toggle('Auto', sc.auto(), (on) => { ctl.setSceneAuto(on); syncScenes(); });
    scnAuto = tg;
    const st = toggle('Still camera', sc.still(), (on) => { ctl.setSceneStill(on); syncScenes(); });
    st.el.title = 'The camera glides to one spot in each scene and stays there';
    scnStill = st;
    const head = h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '18px' } },
      h('span', { class: 's-label' }, 'scenes'), h('span', { class: 's-micro', style: { marginRight: 'auto' } }, sceneNote(sc)), st.el, tg.el);
    scn.append(h('div', { class: 'qs-grp' }, head, r));
  }
  /** Keep the strip in step: Auto moves between scenes on its own. */
  function syncScenes(): void {
    const sc = ctl.scenes();
    if (!sc) { closeScenes(); return; }
    const cur = sc.current();
    for (const x of scnTiles) x.t.setSelected(x.id === cur);
    scnAuto?.set(sc.auto()); scnStill?.set(sc.still());
    const note = scn.querySelector('.qs-grp .s-micro');
    if (note) note.textContent = sceneNote(sc);
  }
  function closeScenes(): void {
    if (!scn.classList.contains('open')) return;
    scn.classList.remove('open');
    if (!qs.classList.contains('open')) bar.classList.remove('pinned');
    window.clearInterval(scnTimer);
  }
  function toggleScenes(): void {
    if (scn.classList.contains('open')) { closeScenes(); return; }
    if (!ctl.scenes()) return;
    qs.classList.remove('open');
    buildScenes();
    scn.classList.add('open');
    bar.classList.add('pinned');
    window.clearInterval(scnTimer);
    scnTimer = window.setInterval(syncScenes, 400);
  }

  function sync(): void {
    const id = s.mode;
    const d = getStyle(id);
    nStyle.textContent = STYLE_INFO[id].label.toLowerCase();
    nDesc.textContent = describe(id, ctl.variantFor(id), ctl.depthFor(id), d.supportsDepth).split(' · ').slice(1).join(' · ');
    smBtn.setAttribute('aria-pressed', String(s.setMode.on));
    smLabel.hidden = !s.setMode.on || hud.hidden;
    const p = s.paletteIndex >= 0 ? PALETTES[s.paletteIndex] : null;
    const alb = ctl.album.get();
    swatch.style.background = swatchCss(s.albumColours && alb.palette ? alb.palette : p ?? paletteFromHue(s.customHue));
    np.className = `np-overlay s-root ${s.nowPlaying.position}${np.classList.contains('show') ? ' show' : ''}`;
    if (qs.classList.contains('open')) buildQuick();
    camBtn.hidden = !ctl.scenes();
    if (scn.classList.contains('open')) { if (ctl.scenes()) syncScenes(); else closeScenes(); }
  }
  ctl.subscribe(sync);
  ctl.album.subscribe(() => sync(), false);

  // ── Idle / clean mode ──
  let idleTimer = 0;
  let clean = false;
  const active = (): boolean => !hud.hidden;
  function wake(): void {
    if (!active()) return;
    document.body.classList.remove('sonora-idle');
    camBtn.hidden = !ctl.scenes();
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => { if (active()) document.body.classList.add('sonora-idle'); }, IDLE_MS);
    if (lastMedia) peekNowPlaying(IDLE_MS + 400);
  }
  ['pointermove', 'pointerdown', 'wheel'].forEach((ev) => document.addEventListener(ev, wake, { passive: true }));

  // ── Now playing overlay ──
  let lastMedia: MediaInfo | null = null;
  let npTimer = 0;
  function renderNp(m: MediaInfo): void {
    const ctlRow = s.nowPlaying.controls && platform.mediaControl ? h('div', { class: 'np-ctl' },
      m.canPrev ? h('button', { type: 'button', title: 'Previous', onclick: () => platform.mediaControl?.('prev') }, icon('prev')) : null,
      m.canPlayPause ? h('button', { type: 'button', title: m.playing ? 'Pause' : 'Play', onclick: () => platform.mediaControl?.('playpause') }, icon(m.playing ? 'pause' : 'play')) : null,
      m.canNext ? h('button', { type: 'button', title: 'Next', onclick: () => platform.mediaControl?.('next') }, icon('next')) : null) : null;
    np.replaceChildren();
    append(np, nowPlayingContent(m, ctlRow));
  }
  function peekNowPlaying(ms: number): void {
    if (!lastMedia || !s.nowPlaying.show || !active() || clean) return;
    np.classList.add('show');
    window.clearTimeout(npTimer);
    npTimer = window.setTimeout(() => np.classList.remove('show'), ms);
  }
  let lastKey = '';
  nowPlaying.subscribe((m) => {
    lastMedia = m && m.title ? m : null;
    if (!lastMedia) { np.classList.remove('show'); np.replaceChildren(); lastKey = ''; return; }
    renderNp(lastMedia);
    const key = `${lastMedia.title}\u0000${lastMedia.artist}`;
    if (key !== lastKey) { lastKey = key; peekNowPlaying(NP_SHOW_MS); }
  });

  return {
    show() {
      hud.hidden = false;
      sync();
      wake();
    },
    hide() {
      hud.hidden = true;
      smLabel.hidden = true;
      np.classList.remove('show');
      qs.classList.remove('open');
      closeScenes();
      document.body.classList.remove('sonora-idle');
    },
    setClean(v: boolean) {
      clean = v;
      document.body.classList.toggle('sonora-clean', v);
      if (v) { qs.classList.remove('open'); closeScenes(); np.classList.remove('show'); }
      toast(v ? 'clean mode · h to show controls' : 'controls back', { ms: 1600 });
      if (!v) wake();
    },
    isClean: () => clean,
    toggleQuick,
    toggleScenes,
    flashNowPlaying: () => peekNowPlaying(NP_SHOW_MS),
  };
}
