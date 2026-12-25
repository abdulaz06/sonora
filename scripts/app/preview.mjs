#!/usr/bin/env node
// The desktop app with the unreleased 1.3 styles unlocked, for showing it before the release: one .exe, no installer, never published.
//   npm run app:preview                    → target/release/sonora.exe, copied to local-media/preview/sonora-1.3-preview.exe
// What unlocks them is a variable at build time (src/app/release.ts); the release workflow never sets it, and a test makes sure of that.
// It keeps its settings where the installed app does.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.CI) { console.error('A preview build is for this computer only.'); process.exit(1); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const r = spawnSync('npx', ['tauri', 'build', '--no-bundle'], { cwd: root, shell: true, stdio: 'inherit', env: { ...process.env, VITE_PREVIEW_13: '1' } });
if (r.status) process.exit(r.status);
const exe = join(root, 'target', 'release', process.platform === 'win32' ? 'sonora.exe' : 'sonora'), to = join(root, 'local-media', 'preview');
if (!existsSync(exe)) { console.error(`no ${exe}`); process.exit(1); }
mkdirSync(to, { recursive: true });
const out = join(to, process.platform === 'win32' ? 'sonora-1.3-preview.exe' : 'sonora-1.3-preview');
copyFileSync(exe, out);
console.log(`${out} (${(statSync(out).size / 1e6).toFixed(0)} MB)`);
