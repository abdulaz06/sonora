import { ART_STYLES } from '../app/release';
import type { StyleId } from '../styles/visual-style';
import { COMBOS } from './combos.mjs';

/** The styles, looks and views Export and the studio offer: only styles this build shows (an unreleased one stays out). */
export const PICKABLE = COMBOS.filter((c) => ART_STYLES.includes(c.style as StyleId));
