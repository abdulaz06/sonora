/**
 * A style's own on/off setting (D125). One that can do someone harm asks first: turning it on opens a warning, and it stays
 * off until the warning is answered. Turning it off never asks.
 */
import type { StyleOption } from '../../styles/visual-style';
import { button, segmented, sheet, toggle } from '../ds/components';
import { h } from '../ds/dom';

/** A setting that is one of a few, by name. */
export function optionChoice(o: StyleOption, v: number, set: (v: number) => void): HTMLElement {
  return segmented(o.choices!.map((label, i) => ({ value: String(i), label })), String(Math.round(v)), (x) => set(Number(x)), o.label).el;
}

export function optionToggle(o: StyleOption, on: boolean, set: (v: number) => void): HTMLElement {
  const t = toggle('', on, (v) => {
    if (!v || !o.warn) { set(v ? o.max : o.min); return; }
    t.set(false);
    const w = o.warn, sh = sheet(w.title, { kind: 'modal' });
    const no = button(w.no, { variant: 'primary', onClick: () => sh.close() }), yes = button(w.yes, { onClick: () => { sh.close(); t.set(true); set(o.max); } });
    sh.body.append(h('h2', { class: 's-h2' }, w.title), ...w.body.map((p) => h('p', { class: 's-body', style: { marginTop: '12px' } }, p)), h('div', { style: { display: 'flex', gap: '10px', marginTop: '22px', flexWrap: 'wrap' } }, no, yes));
    sh.open();
  });
  t.input.setAttribute('aria-label', o.label);
  return t.el;
}
