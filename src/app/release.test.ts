import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const original = ['ink', 'silk', 'wisp', 'warp', 'voyage'];
it.each([
  { hostname: 'sonoravisuals.com', dev: false, styles: original },
  { hostname: 'localhost', dev: false, styles: [...original, 'glass', 'echo'] },
  { hostname: 'localhost', dev: true, styles: [...original, 'glass', 'echo'] },
])('selects the intended styles for $hostname with dev=$dev', async ({ hostname, dev, styles }) => {
  vi.stubGlobal('location', { hostname });
  vi.stubEnv('DEV', dev);
  const { ART_STYLES, SHOWCASE_STYLES, RELEASED_12, SHOW_13, PROTO_STYLES_13 } = await import('./release');
  expect(SHOWCASE_STYLES).toEqual(original);
  // Once 1.2 is released the deployed site shows the new styles too; local builds add the 1.3 prototypes.
  expect(ART_STYLES).toEqual([...(RELEASED_12 ? [...original, 'glass', 'echo'] : styles), ...(SHOW_13 ? PROTO_STYLES_13 : [])]);
  if (hostname === 'sonoravisuals.com') expect(ART_STYLES.some((s) => PROTO_STYLES_13.includes(s))).toBe(false);
});

it.each([
  { hostname: 'sonoravisuals.com', dev: false, tauri: false, show: false },
  { hostname: 'tauri.localhost', dev: false, tauri: true, show: false },
  { hostname: 'localhost', dev: true, tauri: true, show: true },
  { hostname: 'localhost', dev: false, tauri: false, show: true },
  { hostname: 'tauri.localhost', dev: false, tauri: true, preview: true, show: true },
  { hostname: 'sonoravisuals.com', dev: false, tauri: false, preview: true, show: false },
])('1.3 shows on $hostname (dev=$dev, desktop=$tauri, preview=$preview): $show', async ({ hostname, dev, tauri, preview, show }) => {
  vi.stubEnv('VITE_PREVIEW_13', preview ? '1' : '');
  vi.stubGlobal('location', { hostname, search: '' });
  vi.stubGlobal('window', tauri ? { __TAURI_INTERNALS__: {} } : {});
  vi.stubEnv('DEV', dev);
  const { SHOW_13, RELEASED_13 } = await import('./release');
  expect(SHOW_13).toBe(RELEASED_13 || show);
  // Export and the studio offer a 1.3 style only where 1.3 shows.
  const { PICKABLE } = await import('../export/pickable');
  expect(PICKABLE.some((c) => (c.style as string) === 'oculus')).toBe(RELEASED_13 || show);
  expect(PICKABLE.some((c) => (c.style as string) === 'echo')).toBe(true);
});

it('no workflow builds a preview: what is released never has 1.3 unlocked early', () => {
  const all = Object.values(import.meta.glob('../../.github/workflows/*.yml', { query: '?raw', import: 'default', eager: true, exhaustive: true }) as Record<string, string>);
  expect(all.length).toBeGreaterThan(2); for (const text of all) expect(text).not.toMatch(/VITE_PREVIEW_13|app:preview/);
});
