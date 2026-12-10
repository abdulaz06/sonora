/**
 * 1.3 prototypes: the music, as each prototype reads it (at least three layers each, plus events).
 *
 *   kick    a fast envelope from the bass hits, and a count of kicks (one per hit that crosses KICK_ON)
 *   snare   mid hits;  hats   high hits (twinkle, streaks)
 *   bass    sustained low end (bassPresence);  mids   sustained mids (midPresence)
 *   build   0..1 through a build;  drop   1 at a drop, decaying;  calm   1 in a breakdown / intro / silence
 * Per-hit logic runs per analysis frame (ctx.analysisFrames), so it doesn't depend on the refresh rate.
 */
import type { StyleContext } from '../visual-style';

const KICK_ON = 0.45, KICK_OFF = 0.25;
const KICK_TAU = 0.12, HAT_TAU = 0.08, SNARE_TAU = 0.15;

export class Drive {
  kick = 0; snare = 0; hats = 0; bass = 0; mids = 0; build = 0; drop = 0; calm = 0; level = 0; fade = 0;
  /** Kicks heard since the last update (to fire one thing per kick). */
  kicksNow = 0; hatsNow = 0; snaresNow = 0;
  kicks = 0;
  /** True on the frame a drop or breakdown event arrives. */
  dropNow = false; breakdownNow = false; buildNow = false;
  private kickArmed = true; private hatArmed = true; private snareArmed = true;
  time = 0;

  update(ctx: StyleContext): void {
    const dt = ctx.dt;
    this.time += dt;
    this.kicksNow = this.hatsNow = this.snaresNow = 0;
    const f = ctx.analysisFrames > 0;
    if (f) {
      if (this.kickArmed && ctx.bassHits > KICK_ON) { this.kicksNow++; this.kicks++; this.kickArmed = false; this.kick = Math.max(this.kick, ctx.bassHits); }
      else if (ctx.bassHits < KICK_OFF) this.kickArmed = true;
      if (this.hatArmed && ctx.highHits > 0.4) { this.hatsNow++; this.hatArmed = false; this.hats = Math.max(this.hats, ctx.highHits); }
      else if (ctx.highHits < 0.2) this.hatArmed = true;
      if (this.snareArmed && ctx.midHits > 0.45) { this.snaresNow++; this.snareArmed = false; this.snare = Math.max(this.snare, ctx.midHits); }
      else if (ctx.midHits < 0.25) this.snareArmed = true;
    }
    this.kick *= Math.exp(-dt / KICK_TAU);
    this.hats *= Math.exp(-dt / HAT_TAU);
    this.snare *= Math.exp(-dt / SNARE_TAU);
    const k = 1 - Math.exp(-dt / 0.25);
    this.bass += (ctx.bassPresence - this.bass) * k;
    this.mids += (ctx.midPresence - this.mids) * k;
    const es = ctx.eventState;
    this.build = es.section === 'build' ? es.buildProgress : 0;
    this.drop = es.dropEnvelope;
    const calmT = es.section === 'breakdown' || es.section === 'intro' || es.section === 'silence' ? 1 : 0;
    this.calm += (calmT - this.calm) * (1 - Math.exp(-dt / 1.5));
    this.level = ctx.intensityGlow;
    this.fade = ctx.fadeInOut;
    this.dropNow = ctx.events.some((e) => e.type === 'drop');
    this.breakdownNow = ctx.events.some((e) => e.type === 'breakdown');
    this.buildNow = ctx.events.some((e) => e.type === 'build');
  }
}

/** Palette colour scaled (RGB 0..1). */
export const rgb = (c: readonly number[], k = 1): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
