import { describe, expect, it } from 'vitest';
import { openNotice, optionText, STYLE_NOTICE, STYLE_OPTIONS, valueFor, type StyleId } from './visual-style';

const opt = (id: StyleId, k: string) => STYLE_OPTIONS[id]!.find((o) => o.key === k)!;

describe('a style that asks first', () => {
  it('runs on its safer setting until it is answered, then as answered', () => {
    const o = opt('oculus', 'calmLights');
    expect(openNotice('oculus', undefined)?.key).toBe('calmLights'); expect(valueFor('oculus', o, undefined)).toBe(1); expect(valueFor('oculus', o, { strobe: 1 })).toBe(1);
    for (const v of [0, 1]) { expect(openNotice('oculus', { calmLights: v })).toBeNull(); expect(valueFor('oculus', o, { calmLights: v })).toBe(v); }
  });
  it('names a switch the style has; other styles ask nothing', () => {
    for (const [id, n] of Object.entries(STYLE_NOTICE)) expect(opt(id as StyleId, n!.key).toggle).toBe(true);
    expect(openNotice('ink', undefined)).toBeNull(); expect(valueFor('meadow', opt('meadow', 'palMix'), undefined)).toBe(0.2);
  });
});
it('a setting that is one of a few has a name for every value', () => {
  for (const l of Object.values(STYLE_OPTIONS)) for (const o of l!) if (o.choices) { expect([o.min, o.max, o.step]).toEqual([0, o.choices.length - 1, 1]); expect(optionText(o, o.max)).toBe(o.choices[o.max].toLowerCase()); }
});
