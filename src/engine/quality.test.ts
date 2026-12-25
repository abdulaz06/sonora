import { describe, expect, it } from 'vitest';
import { QualityManager } from './quality';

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
  it('leaves a chosen level alone', () => {
    const q = new QualityManager(); q.setPreset('high');
    feed(q, 900, 50); expect(q.params.level).toBe('high');
  });
});
