/**
 * Flash safety (WCAG 2.3.1: no more than three flashes in any one second).
 *
 * Two layers:
 *  1. `request()` — styles ask before a deliberate flash (inversion cut,
 *     glitch strobe, drop flash). At most FLASHES_PER_SECOND are granted in
 *     any rolling second, with a minimum gap between them.
 *  2. `observe()` — the renderer feeds the measured mean luminance of each
 *     frame (async GPU readback, ~1 frame late). Large swings from any source
 *     (beat pulses, cuts, strobes) are counted; if the limit is reached the
 *     guard engages `damping` for a while, and the composite pulls each frame
 *     toward the running luminance so further swings stay small.
 * The one way past it is `asked()`: a strobe the person at the screen has turned on themselves, past its warning.
 */

// ── Tuning ──────────────────────────────────────────────────────
const FLASHES_PER_SECOND = 3;
/** Minimum time between granted deliberate flashes (s). */
const MIN_GAP_S = 0.25;
/** A luminance change of at least this much (0–1), brighter or darker, counts
 * as a flash: on paper looks a hit that darkens the picture is a flash too. */
const FLASH_DELTA = 0.1;
/** Window used to find the trough / peak before a change (s). */
const TROUGH_WINDOW_S = 0.3;
/** How long damping stays engaged after the limit is hit (s). */
const DAMP_HOLD_S = 1.2;
/** How fast damping ramps in / out (per second). */
const DAMP_RATE_IN = 12;
const DAMP_RATE_OUT = 2;
/** Running-luminance follower time constant (s). */
const RUNNING_TAU = 0.6;

export class FlashGuard {
  private granted: number[] = [];
  private measured: number[] = [];
  /** Those that came before the picture had settled from the last one. */
  private quick: number[] = [];
  private history: { t: number; l: number }[] = [];
  private armed = true;
  /** Which way the picture has been going (1 brighter, -1 darker, 0 not known yet), and how far it got. */
  private way = 0;
  private far = -1;
  private first = 1;
  private dampUntil = -Infinity;
  private damp = 0;
  private running = 0;
  private last = 0;
  private time = 0;
  private lastObserved = -1;
  private free = -Infinity;

  /** 0–1: how strongly the composite holds luminance steady right now. */
  get damping(): number { return this.damp; }
  /** Running mean luminance the composite steers toward while damping. */
  get target(): number { return this.running; }
  /** Latest measured luminance (one frame or so late). */
  get current(): number { return this.last; }
  /** Large flashes measured in the last second. */
  get recentFlashes(): number { return this.measured.length + this.quick.length; }
  /** True while deliberate flashes are being refused. */
  get limited(): boolean { return this.time < this.dampUntil; }

  /** Ask for a deliberate flash; returns whether it may happen now. */
  request(): boolean {
    const t = this.time;
    this.granted = this.granted.filter((g) => t - g < 1);
    const lastGrant = this.granted[this.granted.length - 1] ?? -Infinity;
    if (this.limited || this.granted.length + this.recentFlashes >= FLASHES_PER_SECOND || t - lastGrant < MIN_GAP_S) {
      return false;
    }
    this.granted.push(t);
    return true;
  }

  /** A strobe that was asked for (a setting, off unless turned on, with its warning): not held back while it runs. Call it every frame it does. */
  asked(): void { this.free = this.time + 0.15; this.dampUntil = -Infinity; }

  /** Advance time (every rendered frame). */
  tick(dt: number): void {
    this.time += dt;
    const engaged = this.time < this.dampUntil;
    const rate = engaged ? DAMP_RATE_IN : -DAMP_RATE_OUT;
    this.damp = Math.min(1, Math.max(0, this.damp + rate * dt));
  }

  private hold(t: number): void { if (t > this.free) this.dampUntil = t + DAMP_HOLD_S; }

  /** Has the picture just gone the way of its first flash again, there and back? */
  private turned(l: number): boolean {
    if ((l - this.far) * this.way > 0) { this.far = l; return false; }
    if (Math.abs(l - this.far) < FLASH_DELTA) return false;
    this.way = -this.way; this.far = l;
    return this.way === this.first;
  }

  /** Feed a measured mean luminance (0–1) of the displayed frame. */
  observe(luma: number): void {
    const t = this.time;
    this.last = luma;
    // Time-based (it assumed 60 observations a second: at 165 fps the running
    // mean followed 2.75x faster than tuned).
    const dt = this.lastObserved < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, t - this.lastObserved));
    this.lastObserved = t;
    this.running += (1 - Math.exp(-dt / RUNNING_TAU)) * (luma - this.running);
    this.history.push({ t, l: luma });
    while (this.history.length && t - this.history[0].t > TROUGH_WINDOW_S) this.history.shift();
    this.measured = this.measured.filter((m) => t - m < 1);
    this.quick = this.quick.filter((m) => t - m < 1);
    let trough = Infinity, peak = -Infinity;
    for (const h of this.history) { trough = Math.min(trough, h.l); peak = Math.max(peak, h.l); }
    // Count each change once (a rise from the trough or a drop from the peak);
    // re-arm once the level is back near the recent range.
    const change = Math.max(luma - trough, peak - luma);
    if (this.armed && change >= FLASH_DELTA) {
      this.armed = false;
      this.measured.push(t);
      if (this.measured.length >= FLASHES_PER_SECOND) this.hold(t);
      this.first = this.way = luma - trough >= peak - luma ? 1 : -1;
      this.far = luma;
    } else if (!this.armed) {
      // While it keeps blinking faster than the window it never settles, so it would count as the one flash it began with: here
      // every time it comes back up, or goes back down on a picture that darkens, is one more.
      if (this.turned(luma)) { this.quick.push(t); if (this.recentFlashes > FLASHES_PER_SECOND) this.hold(t); }
      if (change < FLASH_DELTA * 0.5) this.armed = true;
    }
  }
}
