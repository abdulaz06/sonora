import { describe, expect, it } from 'vitest';
import { EACH, POCKETS, Show, type Lie, type ShowMusic } from './oculus-show';

const BPM = 124, BEAT = 60 / BPM;
type Part = Partial<ShowMusic> & { drums?: boolean; hats?: boolean };
interface Seen { t: number; lights: number[]; all: number[]; bays: number[]; beam: number[]; name: string; strobing: boolean; room: number; play: string }
/** Play `secs` seconds of a four-to-the-floor track (snares on 2 and 4, hats between) at `fps`. */
function play(s: Show, secs: number, fps: number, m: Part, t0 = 0, drop = false): Seen[] {
  const out: Seen[] = [], n = Math.round(secs * fps), hit = (t: number, every: number, at: number): number => (m.drums !== false && Math.floor((t - at) / every) !== Math.floor((t - at - 1 / fps) / every) ? 0.9 : 0);
  for (let i = 0; i < n; i++) {
    const t = t0 + i / fps;
    s.update({ dt: 1 / fps, phase: (t / BEAT) % 1, sure: 0.9, bass: 0.6, level: 0.6, calm: 0, build: false, wound: m.build ? i / n : 0, still: false, front: 4, strobe: false, note: 0, ...m, kick: hit(t, BEAT, 0), snare: hit(t, 2 * BEAT, BEAT), hat: m.hats === false ? 0 : hit(t, BEAT, BEAT / 2), drop: drop && i === 0 });
    out.push({ t, lights: [...s.pockets], all: [...s.lights], bays: [...s.bays], beam: [...s.beam], name: s.name, strobing: s.strobing, room: s.room, play: s.play });
  }
  return out;
}
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0), mean = (a: number[]): number => sum(a) / a.length, lit = (a: number[], k = 0.5): number => a.filter((x) => x > k).length;

/** When a light came on: up by `a` after having gone down by as much. */
const flashes = (v: number[], t: number[], a: number): number[] => { const on: number[] = []; let lo = 9, hi = 0, up = false; v.forEach((x, i) => { if (up) { hi = Math.max(hi, x); if (x < hi - a) { up = false; lo = x; } } else { lo = Math.min(lo, x); if (x > lo + a) { up = true; hi = x; on.push(t[i]); } } }); return on; };

describe.each<Lie>(['ring', 'pairs', 'stack', 'blocks'])('Oculus: the light show, places in a %s', (lie) => {
  const make = (seed = 3): Show => new Show(seed, lie);
  it('never plays the same thing twice running, and gets through many patterns', () => {
    const f = play(make(), 120, 60, {}), names = f.map((x) => x.name.split(' ')[0]).filter((x, i, a) => x && x !== a[i - 1]);
    expect(names.length).toBeGreaterThan(20); expect(new Set(names).size).toBeGreaterThan(7); for (let i = 3; i < names.length; i++) expect(names.slice(i - 3, i)).not.toContain(names[i]);
  });
  it('is on the beat at any refresh rate, though the song is heard sixty times a second', () => {
    const at = [60, 90, 120, 165, 240].map((fps) => { const s = make(); for (let i = 1; i <= 20 * fps; i++) { const heard = Math.floor(i * 60 / fps + 1e-6) / 60; s.update({ dt: 1 / fps, phase: (heard / BEAT) % 1, sure: 0.9, kick: 0, snare: 0, hat: 0, note: 0, bass: 0.6, level: 0.6, calm: 0, build: false, wound: 0, still: false, drop: false, front: 4, strobe: false }); } return (s as unknown as { pos: number }).pos; });
    for (const x of at) expect(Math.abs(x - 20 / BEAT)).toBeLessThan(0.02);
  });
  it('is another show for another night', () => { const a = play(make(1), 40, 60, {}), b = play(make(2), 40, 60, {}); expect(a.map((x) => x.name).join()).not.toBe(b.map((x) => x.name).join()); });
  it('grows with the song: quiet, groove, drop', () => {
    const change = (f: Seen[]): number => mean(f.slice(1).map((x, i) => sum(x.lights.map((v, j) => Math.abs(v - f[i].lights[j])))));
    const s = make(), q = play(s, 20, 60, { calm: 1, level: 0.2, bass: 0.1, drums: false }), g = play(s, 30, 60, {}, 20), d = play(s, 14, 60, { level: 0.9 }, 50, true);
    expect(Math.max(...q.flatMap((x) => x.lights))).toBeLessThan(0.5); expect(change(g)).toBeGreaterThan(8 * change(q)); // (Up a stair the groove already runs through all sixteen.)
    expect(change(d)).toBeGreaterThan((lie === 'stack' ? 1.35 : 1.7) * change(g));
  });
  it('lets single pockets strobe, but never the lot of them at once', () => {
    const s = make(5); play(s, 20, 60, {}); const d = play(s, 16, 60, { level: 0.9 }, 20, true).slice(60);
    // Most pockets are dark at any time; what all give together swings far less than any one of them.
    expect(mean(d.map((x) => lit(x.lights)))).toBeLessThan(10); const one = d.map((x) => x.lights[4]), all = d.map((x) => mean(x.lights)), dev = (a: number[]): number => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2))) / mean(a);
    expect(dev(all)).toBeLessThan((lie === 'ring' ? 0.6 : 0.72) * dev(one)); const f = flashes(all, d.map((x) => x.t), 0.25); for (let k = 3; k < f.length; k++) expect(f[k] - f[k - 3]).toBeGreaterThan(1); expect(d.some((x) => x.strobing || x.room !== 1)).toBe(false);
  });
  it('rolls faster and faster through a build, then holds its breath', () => {
    const s = make(8); play(s, 12, 60, {}); const b = play(s, 8, 60, { build: true, drums: false }, 12), ups = (f: Seen[]): number => sum(f.slice(1).map((x, i) => x.lights.filter((v, j) => v > 0.5 && f[i].lights[j] <= 0.5).length));
    expect(ups(b.slice(300))).toBeGreaterThan(3 * ups(b.slice(0, 180))); const h = play(s, 1, 60, { build: true, wound: 1, still: true, drums: false }, 20); expect(Math.max(...h[59].lights)).toBeLessThan(0.15); expect(Math.max(...h[59].bays)).toBeLessThan(0.1);
  });
  it('strobes the whole room only when asked to, only after a drop, ten times a second at most', () => {
    const s = make(4), g = play(s, 20, 60, { strobe: true, level: 0.5 }); expect(g.some((x) => x.strobing)).toBe(false);
    const d = play(s, 20, 240, { strobe: true, level: 0.9 }, 20, true), on = d.filter((x) => x.strobing); expect(on.length / 240).toBeGreaterThan(1.5); expect(on.length).toBeLessThan(d.length * 0.6);
    const flashes = on.slice(1).filter((x, i) => x.room > 1 && on[i].room < 1).length; expect(flashes / (on.length / 240)).toBeLessThan(10.2);
  });
  it('is the same show at any refresh rate', () => { const a = play(make(6), 40, 60, {}), b = play(make(6), 40, 165, {}); expect(Math.abs(mean(a.map((x) => mean(x.lights))) / mean(b.map((x) => mean(x.lights))) - 1)).toBeLessThan(0.12); });
  it('is that very show: the same patterns and the same lights, whatever the frame rate and however many hats were heard', () => {
    const at = (fps: number, m: Part): Seen[] => { const s = make(6), f = [...play(s, 20, fps, m), ...play(s, 20, fps, { ...m, level: 0.9 }, 20, true)]; return Array.from({ length: 1200 }, (_, i) => f[Math.min(f.length - 1, Math.round((i * fps) / 30))]); };
    const a = at(60, {}); for (const [b, k] of [[at(165, {}), 0.95], [at(120, {}), 0.95], [at(60, { hats: false }), 0.95]] as const) {
      expect(a.filter((x, i) => x.name === b[i].name).length / a.length).toBeGreaterThan(k);
      expect(mean(a.map((x, i) => (lit(x.lights.map((v, j) => Math.abs(v - b[i].lights[j])), 0.5) < 5 ? 1 : 0)))).toBeGreaterThan(0.85);
    }
  });
  it('finds the beat, wherever it starts and however unsure the song was before', () => {
    const s = make(6), off = (t: number): number => { const e = s.beats - t / BEAT; return Math.abs(e - Math.round(e)); };
    play(s, 5.3, 60, { sure: 0.1 }, 0.4 * BEAT); expect(off(5.3 + 0.4 * BEAT)).toBeGreaterThan(0.1); play(s, 3, 60, {}, 5.3 + 0.4 * BEAT); expect(off(8.3 + 0.4 * BEAT)).toBeLessThan(0.05);
    play(s, 4, 60, {}, 20 * BEAT, true); expect(Math.abs(s.beats - 4 / BEAT)).toBeLessThan(0.05);
  });
  it('fills the pockets with light through a build', () => {
    const s = make(8); play(s, 12, 60, {}); const b = play(s, 8, 60, { build: true, drums: false }, 12), top = (f: Seen[]): number => Math.max(...f.flatMap((x) => x.lights.map((v, i) => (v > 0.35 ? x.all[i * EACH + 5] : 0))));
    expect(top(b.slice(60, 120))).toBeLessThan(0.45); expect(top(b.slice(420))).toBeGreaterThan(0.85);
  });
  it('does many things in a pocket, and none of them out of its bounds', () => {
    const s = make(5), f = [...play(s, 40, 60, {}), ...play(s, 20, 60, { level: 0.9 }, 40, true), ...play(s, 6, 60, { build: true, drums: false }, 60), ...play(s, 10, 60, { calm: 1, level: 0.2, note: 0.5, drums: false }, 66)];
    expect(new Set(f.map((x) => x.play)).size).toBeGreaterThan(5); const ok = (l: number[]): boolean => l.every((v) => v >= 0 && Number.isFinite(v)) && l[4] <= l[5] && l[5] <= 1 && l[7] <= 1;
    expect(f.filter((x) => !Array.from({ length: POCKETS }, (_, i) => x.all.slice(i * EACH, (i + 1) * EACH)).every(ok)).length).toBe(0);
  });
  it('moves the great beam, and never lets it jump: no place in it changes by much from one frame to the next, and its middle travels', () => {
    for (const seed of [1, 4, 6]) {
      const s = make(seed), f = [...play(s, 20, 60, {}), ...play(s, 30, 60, { level: 0.9 }, 20, true), ...play(s, 8, 60, { build: true, drums: false }, 50)], at = (b: number[]): number => sum(b.map((v, i) => v * i)) / sum(b);
      let most = 0, step = 0, from = 99, to = 0; f.forEach((x, i) => { if (i) { most = Math.max(most, ...x.beam.map((v, j) => Math.abs(v - f[i - 1].beam[j]))); step = Math.max(step, Math.abs(at(x.beam) - at(f[i - 1].beam))); } from = Math.min(from, at(x.beam)); to = Math.max(to, at(x.beam)); });
      expect(most).toBeLessThan(0.45); expect(step).toBeLessThan(2.4); expect(to - from).toBeGreaterThan(14); expect(Math.max(...f.map((x) => mean(x.beam)))).toBeLessThan(1.25); expect(Math.min(...f.slice(60).map((x) => mean(x.beam)))).toBeGreaterThan(0.6);
    }
  });
  it('gentle: no pocket comes on more than three times in any second, however wild the song', () => {
    const s = make(4); s.gentle = true; const f = [...play(s, 20, 120, { strobe: true }), ...play(s, 20, 120, { strobe: true, level: 0.9 }, 20, true), ...play(s, 6, 120, { build: true, drums: false }, 40)]; expect(f.some((x) => x.strobing)).toBe(false);
    for (let i = 0; i < POCKETS; i++) {
      const on = flashes(f.map((x) => x.lights[i]), f.map((x) => x.t), 0.12);
      for (let k = 3; k < on.length; k++) expect(on[k] - on[k - 3]).toBeGreaterThan(1);
    }
  });
  it('gentle: nor does any one spot in a light, whatever shape crosses it, nor the walls between', () => {
    const s = make(4); s.gentle = true; const f = [...play(s, 40, 60, {}), ...play(s, 40, 60, { level: 0.9 }, 40, true)], t = f.map((x) => x.t);
    const often = (v: number[]): number => { const on = flashes(v, t, 0.2); let most = 0; for (let k = 0; k < on.length; k++) most = Math.max(most, on.filter((x) => x >= on[k] && x < on[k] + 1).length); return most; };
    let spot = 0, wall = 0;
    for (let i = 0; i < POCKETS; i++) for (const y of [0.1, 0.35, 0.6, 0.9]) for (const x of [0, 1]) {
      spot = Math.max(spot, often(f.map(({ all }) => { const j = i * EACH; return all[j] * Math.exp(-4 * y) + all[j + 1] * Math.exp(-4 * (1 - y)) + (y >= all[j + 4] && y <= all[j + 5] ? all[j + 2 + x] : 0); })));
    }
    for (let i = 0; i < f[0].bays.length; i++) wall = Math.max(wall, often(f.map((x) => x.bays[i])));
    expect([spot, wall].map((x) => x <= 3)).toEqual([true, true]);
  });
  it('a voice with no drums: one slow glow, never a flash, whatever the hits say', () => {
    const s = make(), q: number[][] = []; play(s, 12, 60, { level: 0.7 }, 0);
    for (let i = 0; i < 60 * 24; i++) { const t = 12 + i / 60; s.update({ dt: 1 / 60, phase: (t / BEAT) % 1, sure: 0.9, bass: 0.4, level: 0.5, calm: 0, build: false, wound: 0, still: false, front: 4, strobe: false, note: 0, kit: Math.exp(-i / 21), sing: 0.5 + 0.5 * Math.sin(t * 1.9), high: 0.6, kick: 0, snare: 0, hat: 0, drop: false }); q.push([...s.pockets]); }
    expect(s.name).toBe('voice'); const late = q.slice(180);
    expect(Math.max(...late.flat())).toBeGreaterThan(0.25);
    let jump = 0; for (let i = 6; i < late.length; i++) for (let j = 0; j < 16; j++) jump = Math.max(jump, Math.abs(late[i][j] - late[i - 6][j])); expect(jump).toBeLessThan(0.22);
    for (const f of late) expect(lit(f, 0.3)).toBeLessThanOrEqual(5);
  });
});
