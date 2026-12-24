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
  it.todo('counts a strobe faster than the trough window (0.3 s) as more than one flash: it never re-arms while one lasts');
});
