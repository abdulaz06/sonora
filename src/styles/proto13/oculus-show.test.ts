import { describe, expect, it } from 'vitest';
import { Show, type ShowMusic } from './oculus-show';

const BPM = 124, BEAT = 60 / BPM;
type Part = Partial<ShowMusic> & { drums?: boolean; hats?: boolean };
interface Seen { t: number; lamps: number[]; bays: number[]; gaps: number[]; name: string; strobing: boolean; room: number; aim: number[] }
/** Play `secs` seconds of a four-to-the-floor track (snares on 2 and 4, hats between) at `fps`. */
function play(s: Show, secs: number, fps: number, m: Part, t0 = 0, drop = false): Seen[] {
  const out: Seen[] = [], n = Math.round(secs * fps), hit = (t: number, every: number, at: number): number => (m.drums !== false && Math.floor((t - at) / every) !== Math.floor((t - at - 1 / fps) / every) ? 0.9 : 0);
  for (let i = 0; i < n; i++) {
    const t = t0 + i / fps;
    s.update({ dt: 1 / fps, phase: (t / BEAT) % 1, sure: 0.9, bass: 0.6, level: 0.6, calm: 0, build: false, wound: m.build ? i / n : 0, still: false, front: 4, strobe: false, note: 0, ...m, kick: hit(t, BEAT, 0), snare: hit(t, 2 * BEAT, BEAT), hat: m.hats === false ? 0 : hit(t, BEAT, BEAT / 2), drop: drop && i === 0 });
    out.push({ t, lamps: [...s.lamps], bays: [...s.bays], gaps: [...s.gaps], name: s.name, strobing: s.strobing, room: s.room, aim: [...s.aim] });
  }
  return out;
}
const make = (seed = 3): Show => new Show(seed), sum = (a: number[]): number => a.reduce((x, y) => x + y, 0), mean = (a: number[]): number => sum(a) / a.length, lit = (a: number[], k = 0.5): number => a.filter((x) => x > k).length;

describe('Oculus: the light show', () => {
  it('never plays the same thing twice running, and gets through many patterns', () => {
    const f = play(make(), 120, 60, {}), names = f.map((x) => x.name.split(' ')[0]).filter((x, i, a) => x && x !== a[i - 1]);
    expect(names.length).toBeGreaterThan(20); expect(new Set(names).size).toBeGreaterThan(7); for (let i = 3; i < names.length; i++) expect(names.slice(i - 3, i)).not.toContain(names[i]);
  });
  it('is another show for another night', () => { const a = play(make(1), 40, 60, {}), b = play(make(2), 40, 60, {}); expect(a.map((x) => x.name).join()).not.toBe(b.map((x) => x.name).join()); });
  it('grows with the song: quiet, groove, drop', () => {
    const change = (f: Seen[]): number => mean(f.slice(1).map((x, i) => sum(x.lamps.map((v, j) => Math.abs(v - f[i].lamps[j])))));
    const s = make(), q = play(s, 20, 60, { calm: 1, level: 0.2, bass: 0.1, drums: false }), g = play(s, 30, 60, {}, 20), d = play(s, 14, 60, { level: 0.9 }, 50, true);
    expect(Math.max(...q.flatMap((x) => x.lamps))).toBeLessThan(0.5); expect(change(g)).toBeGreaterThan(8 * change(q)); expect(change(d)).toBeGreaterThan(1.7 * change(g));
  });
  it('lets single lamps strobe, but never the lot of them at once', () => {
    const s = make(5); play(s, 20, 60, {}); const d = play(s, 16, 60, { level: 0.9 }, 20, true).slice(60);
    // Most lamps are dark at any time; what all give together swings far less than any one of them.
    expect(mean(d.map((x) => lit(x.lamps)))).toBeLessThan(10); const one = d.map((x) => x.lamps[4]), all = d.map((x) => mean(x.lamps)), dev = (a: number[]): number => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2))) / mean(a);
    expect(dev(all)).toBeLessThan(0.6 * dev(one)); expect(Math.max(...d.map((x) => lit(x.lamps)))).toBeLessThan(16); expect(d.some((x) => x.strobing || x.room !== 1)).toBe(false);
  });
  it('rolls faster and faster through a build, then holds its breath', () => {
    const s = make(8); play(s, 12, 60, {}); const b = play(s, 8, 60, { build: true, drums: false }, 12), ups = (f: Seen[]): number => sum(f.slice(1).map((x, i) => x.lamps.filter((v, j) => v > 0.5 && f[i].lamps[j] <= 0.5).length));
    expect(ups(b.slice(300))).toBeGreaterThan(3 * ups(b.slice(0, 180))); const h = play(s, 1, 60, { build: true, wound: 1, still: true, drums: false }, 20); expect(Math.max(...h[59].lamps)).toBeLessThan(0.15); expect(Math.max(...h[59].bays)).toBeLessThan(0.1);
  });
  it('strobes the whole room only when asked to, only after a drop, ten times a second at most', () => {
    const s = make(4), g = play(s, 20, 60, { strobe: true, level: 0.5 }); expect(g.some((x) => x.strobing)).toBe(false);
    const d = play(s, 20, 240, { strobe: true, level: 0.9 }, 20, true), on = d.filter((x) => x.strobing); expect(on.length / 240).toBeGreaterThan(1.5); expect(on.length).toBeLessThan(d.length * 0.6);
    const flashes = on.slice(1).filter((x, i) => x.room > 1 && on[i].room < 1).length; expect(flashes / (on.length / 240)).toBeLessThan(10.2);
  });
  it('is the same show at any refresh rate', () => { const a = play(make(6), 40, 60, {}), b = play(make(6), 40, 165, {}); expect(Math.abs(mean(a.map((x) => mean(x.lamps))) / mean(b.map((x) => mean(x.lamps))) - 1)).toBeLessThan(0.12); });
  it('is that very show: the same patterns and the same lamps, whatever the frame rate and however many hats were heard', () => {
    const at = (fps: number, m: Part): Seen[] => { const s = make(6), f = [...play(s, 20, fps, m), ...play(s, 20, fps, { ...m, level: 0.9 }, 20, true)]; return Array.from({ length: 1200 }, (_, i) => f[Math.min(f.length - 1, Math.round((i * fps) / 30))]); };
    const a = at(60, {}); for (const [b, k] of [[at(165, {}), 0.95], [at(120, {}), 0.95], [at(60, { hats: false }), 0.95]] as const) {
      expect(a.filter((x, i) => x.name === b[i].name).length / a.length).toBeGreaterThan(k);
      expect(mean(a.map((x, i) => (lit(x.lamps.map((v, j) => Math.abs(v - b[i].lamps[j])), 0.5) < 5 ? 1 : 0)))).toBeGreaterThan(0.85);
    }
  });
  it('finds the beat, wherever it starts and however unsure the song was before', () => {
    const s = make(6), off = (t: number): number => { const e = s.beats - t / BEAT; return Math.abs(e - Math.round(e)); };
    play(s, 5.3, 60, { sure: 0.1 }, 0.4 * BEAT); expect(off(5.3 + 0.4 * BEAT)).toBeGreaterThan(0.1); play(s, 3, 60, {}, 5.3 + 0.4 * BEAT); expect(off(8.3 + 0.4 * BEAT)).toBeLessThan(0.05);
    play(s, 4, 60, {}, 20 * BEAT, true); expect(Math.abs(s.beats - 4 / BEAT)).toBeLessThan(0.05);
  });
  it('leans the beams smoothly, and never into the wall behind them', () => {
    const s = make(9); play(s, 10, 60, {}); const d = play(s, 20, 60, { level: 0.9 }, 10, true); for (let i = 1; i < d.length; i++) for (let k = 0; k < 4; k++) expect(Math.abs(d[i].aim[k] - d[i - 1].aim[k])).toBeLessThan(0.05); expect(Math.min(...d.flatMap((x) => x.aim.slice(0, 2)))).toBeGreaterThan(-0.05);
  });
});
