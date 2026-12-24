/**
 * The pictures of a look's scenes, for the picker on the visual's bar and for the controller: each drawn once per look and
 * colours, and kept.
 */
import type { Controller } from './controller';

const W = 320, H = 180;
/** Looks and colours kept (a picture is some 15 KB). */
const KEEP = 60;
const made = new Map<string, Promise<string | null>>();

/** What the pictures of the scenes on screen now go by. */
export function sceneKey(ctl: Controller): string {
  const s = ctl.settings;
  return `${s.mode}:${ctl.variantFor(s.mode)}:${s.albumColours ? 'a' : s.paletteIndex}:${s.customHue}`;
}
/** A scene's picture as a data URL (null: it can't be drawn). */
export function sceneThumb(ctl: Controller, id: string): Promise<string | null> {
  const key = `${sceneKey(ctl)}:${id}`; let p = made.get(key);
  if (!p) {
    p = ctl.scenes()?.thumb(id, W, H) ?? Promise.resolve(null); made.set(key, p);
    if (made.size > KEEP) made.delete(made.keys().next().value!);
    // (One that didn't come out is tried again the next time it is wanted.)
    void p.then((u) => { if (!u) made.delete(key); });
  }
  return p;
}
