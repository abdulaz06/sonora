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
  const { ART_STYLES, SHOWCASE_STYLES, RELEASED_12 } = await import('./release');
  expect(SHOWCASE_STYLES).toEqual(original);
  // Once 1.2 is released the deployed site shows the new styles too.
  expect(ART_STYLES).toEqual(RELEASED_12 ? [...original, 'glass', 'echo'] : styles);
});
