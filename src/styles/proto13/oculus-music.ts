/**
 * Oculus (1.3): the parts of the music the shared drive doesn't hear: a melody, single soft notes, and four voices.
 * Read off the analyser's 128 bars (20 Hz to 20 kHz, about a semitone each), one analysis frame at a time (60 a second),
 * so it doesn't depend on the refresh rate.
 *
 *   high      0..1  how high the melody or voice lies within its own recent range (what stands out of the bars around it)
 *   strong    0..1  how much of it there is, within its own recent range
 *   notes     single notes starting: how many since the last update, for the parts that have no drums
 *   voices    -1..1 each: bass, low mids, mids, highs, against their own last few seconds
 */
const DT = 1 / 60, LO = 44, HI = 96;   // 215 Hz to 3.5 kHz
const VOICES = [[13, 33], [37, 60], [60, 85], [93, 115]] as const;
const f = (tau: number): number => 1 - Math.exp(-DT / tau);
const K = { sal: f(0.05), slow: f(0.25), strong: f(0.18), high: f(0.2), out: f(0.15), rate: f(2), range: DT / 14, mean: f(2.4), fall: f(1.1), dev: f(3), settle: f(2.5), voice: f(0.05) };
const TOP = Math.exp(-DT / 12);
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));

export class Melody {
  high = 0.5; strong = 0; notes = 0; note = 0;
  readonly voices = [0, 0, 0, 0];
  private s = new Float32Array(128); private slow = new Float32Array(128);
  private top = 0.02; private at = 66; private lo = 55; private hi = 75; private raw = 0; private rlo = 0.3; private rhi = 0.8; private rate = 0.02; private since = 9;
  private mean = [0, 0, 0, 0]; private dev = [0.05, 0.05, 0.05, 0.05]; private started = false;

  /** `frames`: analysis frames since the last call (the bars are the newest one's). */
  update(bars: ArrayLike<number>, frames: number): void {
    this.notes = 0;
    for (let i = 0; i < Math.min(frames, 8); i++) this.step(bars);
  }

  private step(b: ArrayLike<number>): void {
    if (b.length < 128) return;
    // What stands out of its neighbours: partials of notes and voices do, drums and noise don't.
    let sum = 0, e = 0, c = 0, flux = 0;
    for (let j = LO - 4; j < LO + 4; j++) sum += b[j];
    for (let i = LO; i < HI; i++) {
      sum += b[i + 4]; const over = Math.max(0, b[i] - sum / 9 - 0.03); sum -= b[i - 4];
      this.s[i] += (over - this.s[i]) * K.sal; const v = this.s[i], w = v * v;
      flux += Math.max(0, v - this.slow[i] - 0.01); this.slow[i] += (v - this.slow[i]) * K.slow; e += w; c += i * w;
    }
    this.top = Math.max(e, this.top * TOP, 0.02);
    this.raw += (Math.sqrt(e / this.top) - this.raw) * K.strong;
    this.rlo = this.raw < this.rlo ? this.raw : this.rlo + (this.raw - this.rlo) * K.range; this.rhi = this.raw > this.rhi ? this.raw : this.rhi + (this.raw - this.rhi) * K.range;
    this.strong = e < 1e-4 ? this.strong * 0.98 : clamp((this.raw - this.rlo) / Math.max(this.rhi - this.rlo, 0.25), 0, 1);
    if (e > 1e-3) this.at += (c / e - this.at) * K.high;
    this.lo = this.at < this.lo ? this.at : this.lo + (this.at - this.lo) * K.range; this.hi = this.at > this.hi ? this.at : this.hi + (this.at - this.hi) * K.range;
    this.high += (clamp((this.at - this.lo) / Math.max(this.hi - this.lo, 4), 0, 1) - this.high) * K.out;
    // A note starts: the parts that stand out grow all at once, against how much they usually do.
    this.rate += (flux - this.rate) * K.rate; this.since += DT;
    if (flux > Math.max(0.06, 1.9 * this.rate) && this.since > 0.25) { this.notes++; this.since = 0; this.note = clamp(flux / (4 * this.rate + 0.05), 0.35, 1); }
    VOICES.forEach(([a, z], k) => {
      let m = 0; for (let i = a; i < z; i++) m += b[i]; m /= z - a;
      if (!this.started) this.mean[k] = m;
      // (When it falls away the new middle is found sooner, and the range shrinks to fit: a quiet part moves as much as a loud one.)
      const d = m - this.mean[k]; this.mean[k] += d * (d < 0 ? K.fall : K.mean); const D = Math.min(Math.abs(d), 1.6 * this.dev[k] + 0.004); this.dev[k] += (D - this.dev[k]) * (D < this.dev[k] ? K.settle : K.dev);
      this.voices[k] += (clamp(d / (1.25 * Math.max(this.dev[k], 0.02)), -1, 1) - this.voices[k]) * K.voice;
    });
    this.started = true;
  }
}
