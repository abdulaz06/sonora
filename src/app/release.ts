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

/** The five original art styles, in the order featured on the landing page. */
export const SHOWCASE_STYLES = ['ink', 'silk', 'wisp', 'warp', 'voyage'] as const satisfies readonly StyleId[];
/** The styles new in 1.2. */
export const NEW_STYLES_12: StyleId[] = ['glass', 'echo'];
export const ART_STYLES: StyleId[] = [...SHOWCASE_STYLES, ...(SHOW_12 ? NEW_STYLES_12 : [])];
