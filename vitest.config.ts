import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: '"test"' },
  // Transpile every test file with the root tsconfig's settings (a string: Vite then
  // skips looking up each file's tsconfig), so a test that
  // imports from site/ doesn't need the site's own packages (its tsconfig
  // extends Astro's, which CI doesn't install for the app checks).
  esbuild: { tsconfigRaw: JSON.stringify({ compilerOptions: { useDefineForClassFields: true, alwaysStrict: true } }) },
  test: { include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], environment: 'node' },
});
