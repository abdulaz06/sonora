/**
 * What some styles have to say before they run at full strength (D127): one short sheet, the first time someone looks at
 * one. Set Mode may bring the style on by itself; nobody is asked then, and it stays on its safer setting.
 */
import type { Controller } from '../../app/controller';
import { button, sheet } from '../ds/components';
import { h } from '../ds/dom';

/** Call `check` whenever the style or the screen changes; `watching`: the picture is on, and by the person's own choice. */
export function createStyleNotice(ctl: Controller, watching: () => boolean): { check(): void } {
  let asked = '', close: (() => void) | null = null;
  return {
    check() {
      const id = ctl.settings.mode, n = ctl.styleNotice();
      if (close && (!n || !watching())) { close(); return; }
      if (!watching()) { asked = ''; return; }
      // (Closed without an answer: not asked again till the style is opened again.)
      if (!n || close || asked === id) { if (!n) asked = ''; return; }
      asked = id;
      const sh = sheet(n.title, { kind: 'modal', onClose: () => { close = null; } }), o = (v: number) => (): void => { sh.close(); ctl.setStyleOption(n.key, v); };
      close = () => sh.close();
      sh.body.append(h('h2', { class: 's-h2' }, n.title), ...n.body.map((p) => h('p', { class: 's-body', style: { marginTop: '12px' } }, p)),
        h('div', { style: { display: 'flex', gap: '10px', marginTop: '22px', flexWrap: 'wrap' } }, button(n.full, { variant: 'primary', onClick: o(0) }), button(n.safer, { onClick: o(1) })));
      sh.open();
    },
  };
}
