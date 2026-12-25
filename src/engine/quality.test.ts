import { describe, expect, it } from 'vitest';
import { QUALITY_LEVELS, QualityManager, sceneScale } from './quality';

const feed = (q: QualityManager, ms: number, frames: number): void => { for (let i = 0; i < frames; i++) q.sample(ms); };

describe('auto quality', () => {
  it('steps down on sustained slow frames', () => {
    const q = new QualityManager(); q.setPreset('auto');
    feed(q, 1000 / 60, 300); expect(q.params.level).toBe('medium');
    feed(q, 40, 270); expect(q.params.level).toBe('low');
  });
  it('steps down when every frame is too slow to count as a hitch', () => {
    const q = new QualityManager(); q.setPreset('auto');
    feed(q, 900, 10); expect(q.params.level).toBe('low');
  });
  it('ignores a hitch or two, and a long stretch away from the tab', () => {
    const q = new QualityManager(); q.setPreset('auto');
    for (let i = 0; i < 40; i++) { feed(q, 400, 2); feed(q, 1000 / 60, 30); }
    feed(q, 60000, 1); feed(q, 1000 / 60, 90);
    expect(q.params.level).toBe('medium');
  });
  it('never goes to Ultra by itself, and leaves Ultra alone', () => {
    const q = new QualityManager(); q.setPreset('auto');
    feed(q, 1000 / 60, 60 * 240); expect(q.params.name).toBe('high');
    q.setPreset('ultra'); feed(q, 60, 900); expect(q.params.name).toBe('ultra'); expect(q.params.level).toBe('high');
  });
  it('draws Ultra larger than the screen, but not on a 4K one', () => {
    const u = QUALITY_LEVELS.ultra;
    expect(sceneScale(u, 1920, 1080)).toBe(1.25); expect(sceneScale(u, 3840, 2160)).toBeLessThan(1.06); expect(sceneScale(u, 5120, 2880)).toBe(1);
    expect(sceneScale(QUALITY_LEVELS.low, 3840, 2160)).toBe(0.6); expect(sceneScale(QUALITY_LEVELS.high, 1920, 1080)).toBe(1);
  });
  it('leaves a chosen level alone', () => {
    const q = new QualityManager(); q.setPreset('high');
    feed(q, 900, 50); expect(q.params.level).toBe('high');
  });
});
