/**
 * Quality presets that change real work: render resolution, simulation size,
 * solver iterations, particle counts, mesh density and bloom depth — not just
 * post-processing values.
 *
 * `auto` starts at Medium and watches frame time: sustained slow frames step
 * down; long stretches of fast frames step back up (with a ban on returning
 * to a level that just failed, so it does not oscillate). One very long frame
 * is a hitch and is ignored; several in a row are a machine that can't keep up.
 *
 * Ultra (1.3, D138) is High for a strong card, picked by hand: Auto never goes there. A style that knows it (`name`) does more
 * real work; to any other it is High, drawn a quarter larger each way and brought down, so every edge and thread is finer.
 */

export type QualityLevel = 'low' | 'medium' | 'high';
export type QualityName = QualityLevel | 'ultra';
export type QualityPreset = QualityName | 'auto';

export interface QualityParams {
  level: QualityLevel;
  /** The level's name: the same, but for Ultra (whose `level` is high). */
  name: QualityName;
  /** Scene render resolution relative to the canvas backing store. */
  renderScale: number;
  /** Velocity/pressure grid resolution (cells along the long side). */
  simResolution: number;
  /** Dye / detail field resolution (texels along the long side). */
  dyeResolution: number;
  /** Pressure-solver (Jacobi) iterations, or raymarch-step budget. */
  iterations: number;
  /** Multiplier for particle counts. */
  particleScale: number;
  /** Ground mesh resolution (vertices per side) for depth views. */
  meshResolution: number;
  /** Bloom mip levels. */
  bloomLevels: number;
}

export const QUALITY_LEVELS: Record<QualityName, QualityParams> = {
  low: {
    level: 'low', name: 'low', renderScale: 0.6, simResolution: 160, dyeResolution: 1024,
    iterations: 12, particleScale: 0.35, meshResolution: 160, bloomLevels: 4,
  },
  medium: {
    level: 'medium', name: 'medium', renderScale: 0.85, simResolution: 384, dyeResolution: 2048,
    iterations: 22, particleScale: 0.7, meshResolution: 320, bloomLevels: 5,
  },
  high: {
    level: 'high', name: 'high', renderScale: 1.0, simResolution: 512, dyeResolution: 3072,
    iterations: 32, particleScale: 1.0, meshResolution: 448, bloomLevels: 6,
  },
  ultra: {
    level: 'high', name: 'ultra', renderScale: 1.25, simResolution: 512, dyeResolution: 3072,
    iterations: 32, particleScale: 1.0, meshResolution: 448, bloomLevels: 6,
  },
};

// ── Auto tuning ─────────────────────────────────────────────────
/** Frames averaged per decision window. */
const AUTO_WINDOW = 90;
/** Step down when the average frame time exceeds this × the display interval. */
const AUTO_SLOW_RATIO = 1.22;
/** Step up when below this ratio for `AUTO_UP_AFTER_S`. */
const AUTO_FAST_RATIO = 1.04;
const AUTO_UP_AFTER_S = 25;
/** Minimum time between changes, and how long a failed level stays banned (s). */
const AUTO_COOLDOWN_S = 4;
const AUTO_BAN_S = 90;
/** Ignore frame deltas above this (tab switches, hitches) (ms)… */
const AUTO_MAX_SAMPLE_MS = 200;
/** …unless this many come one after another: then every frame is that slow, and Auto steps down at once. */
const AUTO_STUCK_FRAMES = 6;

/** No picture is drawn larger than this for Ultra's sake (pixels): a 4K screen has enough of its own. */
const ULTRA_MAX = 9.2e6;
/** How large the scene is drawn for a canvas of w by h. */
export const sceneScale = (q: QualityParams, w: number, h: number): number => q.renderScale <= 1 ? q.renderScale : Math.max(1, Math.min(q.renderScale, Math.sqrt(ULTRA_MAX / Math.max(1, w * h))));

const ORDER: QualityName[] = ['low', 'medium', 'high'];

export class QualityManager {
  private preset: QualityPreset = 'medium';
  private level: QualityName = 'medium';
  private samples: number[] = [];
  private displayMs = 1000 / 60;
  /** Frame interval the cap allows (ms); 0 = uncapped. */
  private budgetMs = 0;
  private fastFor = 0;
  private sinceChange = 0;
  /** Very long frames in a row. */
  private stuck = 0;
  private bannedUntil: Partial<Record<QualityName, number>> = {};
  private clock = 0;
  private listeners: ((p: QualityParams) => void)[] = [];

  get params(): QualityParams { return QUALITY_LEVELS[this.level]; }
  get currentPreset(): QualityPreset { return this.preset; }

  onChange(cb: (p: QualityParams) => void): void { this.listeners.push(cb); }

  setPreset(p: QualityPreset): void {
    this.preset = p;
    this.samples = [];
    this.fastFor = 0;
    this.setLevel(p === 'auto' ? 'medium' : p);
  }

  /** The frame-rate cap's interval (ms), or 0 when uncapped. Capped frames
   *  alternate between display intervals, so Auto judges against the cap. */
  setFrameBudget(ms: number): void { this.budgetMs = Math.max(0, ms); }

  /** Feed the real wall-clock frame delta (ms). */
  sample(frameMs: number): void {
    if (frameMs <= 0) return;
    if (frameMs > AUTO_MAX_SAMPLE_MS) {
      const idx = ORDER.indexOf(this.level);
      if (++this.stuck < AUTO_STUCK_FRAMES || this.preset !== 'auto' || idx === 0) return;
      this.bannedUntil[this.level] = this.clock + AUTO_BAN_S;
      this.samples = [];
      this.setLevel(ORDER[idx - 1]);
      return;
    }
    this.stuck = 0;
    this.clock += frameMs / 1000;
    this.sinceChange += frameMs / 1000;
    this.samples.push(frameMs);
    if (this.samples.length < AUTO_WINDOW) return;
    const sorted = [...this.samples].sort((a, b) => a - b);
    // The fastest frames approximate the display refresh interval.
    this.displayMs = Math.min(this.displayMs * 0.9 + sorted[Math.floor(sorted.length * 0.1)] * 0.1, 1000 / 30);
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    const windowS = avg * this.samples.length / 1000;
    this.samples = [];
    if (this.preset !== 'auto') return;

    const ratio = avg / Math.max(this.displayMs, this.budgetMs);
    const idx = ORDER.indexOf(this.level);
    if (ratio > AUTO_SLOW_RATIO && idx > 0 && this.sinceChange > AUTO_COOLDOWN_S) {
      this.bannedUntil[this.level] = this.clock + AUTO_BAN_S;
      this.setLevel(ORDER[idx - 1]);
      return;
    }
    this.fastFor = ratio < AUTO_FAST_RATIO ? this.fastFor + windowS : 0;
    const up = ORDER[idx + 1];
    if (up && this.fastFor > AUTO_UP_AFTER_S && (this.bannedUntil[up] ?? 0) < this.clock) {
      this.setLevel(up);
    }
  }

  private setLevel(l: QualityName): void {
    this.fastFor = 0;
    this.sinceChange = 0;
    this.stuck = 0;
    if (l === this.level) {
      for (const cb of this.listeners) cb(this.params);
      return;
    }
    this.level = l;
    for (const cb of this.listeners) cb(this.params);
  }
}
