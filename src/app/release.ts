/**
 * 1.2 features (the new styles and the filters) stayed off the deployed website
 * until 1.2.0 shipped: the app, the dev page, the harness and a local site
 * preview showed them. RELEASED_12 flipped at the release (1.2.0); ?hide12 still
 * shows a local build as the site was before it.
 */
import type { StyleId } from '../styles/visual-style';

export const RELEASED_12 = true;

const onDeployedSite = typeof location !== 'undefined' && /(^|\.)sonoravisuals\.com$|\.vercel\.app$/.test(location.hostname);
/** ?hide12 (local builds): show the app as the website does before the release (the landing page's screenshots). */
const hide12 = typeof location !== 'undefined' && /[?&]hide12\b/.test(location.search);

/** Whether 1.2 features show here. */
export const SHOW_12 = RELEASED_12 || (!onDeployedSite && !hide12);

/**
 * 1.3 (D110): Echo's new move set and the new styles stay hidden in every production build (the website and the
 * desktop installer) until RELEASED_13 flips at the 1.3.0 release. The dev page, the harness, `tauri dev` and a
 * local site preview show them; ?hide13 shows a local build as production does. Stricter than 1.2's flag on purpose:
 * main may carry 1.3 work while the released app and the site keep 1.2.2.
 * One exception: a desktop build made with VITE_PREVIEW_13=1 (`npm run app:preview`, on Abdul's computer only) shows
 * them too, to take to a party before the release. The release workflow never sets it (release.test.ts looks).
 */
export const RELEASED_13 = false;
const devBuild = !!import.meta.env?.DEV;
/** A desktop build with 1.3 unlocked. It never offers an update: that would swap it for the public app. */
export const previewBuild = import.meta.env?.VITE_PREVIEW_13 === '1';
const inDesktopApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
const hide13 = typeof location !== 'undefined' && /[?&]hide13\b/.test(location.search);
/** Whether 1.3 features show here. */
export const SHOW_13 = RELEASED_13 || (!hide13 && (devBuild || (previewBuild && !onDeployedSite) || (!onDeployedSite && !inDesktopApp && typeof location !== 'undefined')));

/** The five original art styles, in the order featured on the landing page. */
export const SHOWCASE_STYLES = ['ink', 'silk', 'wisp', 'warp', 'voyage'] as const satisfies readonly StyleId[];
/** The styles new in 1.2. */
export const NEW_STYLES_12: StyleId[] = ['glass', 'echo'];
/** The 1.3 prototypes under review: in the menu wherever SHOW_13 is on (dev, `tauri dev`, a local preview), never in production. */
export const PROTO_STYLES_13: StyleId[] = ['cosmos', 'ferro', 'fibre', 'meadow', 'obsidian', 'oculus'];
export const ART_STYLES: StyleId[] = [...SHOWCASE_STYLES, ...(SHOW_12 ? NEW_STYLES_12 : []), ...(SHOW_13 ? PROTO_STYLES_13 : [])];
