import { describe, expect, it } from 'vitest';
import { FlashGuard } from './flash-guard';

/** The picture going bright and dark `hz` times a second for `secs`; what the guard makes of it. */
function blink(g: FlashGuard, hz: number, secs: number, asked = false): FlashGuard {
  for (let i = 0; i < secs * 60; i++) { if (asked) g.asked(); g.tick(1 / 60); g.observe(((i / 60) * hz) % 1 < 0.5 ? 0.6 : 0.05); }
  return g;
}
const HZ = 1.6; // There and back: 3.2 changes a second.
describe('the flash guard', () => {
  it('holds back a picture that keeps flashing', () => { const g = blink(new FlashGuard(), HZ, 2.5); expect(g.damping).toBe(1); expect(g.limited).toBe(true); expect(g.request()).toBe(false); });
  it('lets a strobe through that was asked for, and is back on duty when it ends', () => {
    const g = blink(new FlashGuard(), HZ, 2.5, true); expect(g.damping).toBe(0); expect(g.limited).toBe(false); expect(blink(g, HZ, 2.5).damping).toBe(1);
  });
  it('grants three flashes a second at most', () => { const g = new FlashGuard(); let n = 0; for (let i = 0; i < 60; i++) { g.tick(1 / 60); if (g.request()) n++; } expect(n).toBe(3); });
  it('counts a fast strobe for what it is', () => {
    for (const hz of [4, 6, 10, 15]) { const g = blink(new FlashGuard(), hz, 1.6); expect(g.limited, `${hz} a second`).toBe(true); expect(g.recentFlashes).toBeGreaterThan(hz * 0.8 - 1); expect(g.recentFlashes).toBeLessThan(hz * 1.2 + 1); }
  });
  it('lets kicks be: a jump up and a fade, fewer than three a second', () => {
    for (const hz of [1.5, 1.9, 2.3, 2.6]) { const g = new FlashGuard(); let most = 0; for (let i = 0; i < 600; i++) { g.tick(1 / 60); g.observe(0.2 + 0.25 * Math.exp(-(((i / 60) * hz) % 1) / hz / 0.1)); if (g.limited) most++; } expect(most, `${hz} a second`).toBe(0); }
  });
});
