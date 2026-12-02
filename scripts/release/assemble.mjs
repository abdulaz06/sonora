#!/usr/bin/env node
// Assemble one release from every platform's build output, verify it, and write latest.json.
//
//   node scripts/release/assemble.mjs --dir release-assets --tag v1.3.0 [--notes DOCS/release-notes/v1.3.0.md]
//
// Fails (exit 1, nothing written) unless:
//   - the tag, package.json, tauri.conf.json and Cargo.toml all name the same version,
//   - every asset carries that version, both Windows installers are present,
//   - every updater artifact's .sig verifies against the public key in tauri.conf.json,
//     and its trusted comment names that file,
//   - every mac DMG has its updater archive (and the other way round).
// The workflow publishes only after this passes (and after the release is approved).
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildManifest, classify, summarise } from './manifest.mjs';
import { verifyMinisign } from './minisign.mjs';
import { readVersions } from '../version.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const dir = args.dir ?? 'release-assets';
const tag = args.tag ?? process.env.GITHUB_REF_NAME;
const repo = args.repo ?? process.env.GITHUB_REPOSITORY ?? 'abdulaz06/sonora';
if (!tag) { console.error('assemble: --tag is required'); process.exit(1); }

const errors = [];
const versions = readVersions();
const version = versions.package;
for (const [where, v] of Object.entries(versions)) if (v !== version) errors.push(`${where} is ${v}, package.json is ${version}`);

const notesFile = args.notes ?? (existsSync(`DOCS/release-notes/${tag}.md`) ? `DOCS/release-notes/${tag}.md` : 'DOCS/release-notes/latest.md');
const notes = readFileSync(notesFile, 'utf8').trim();
const pubkey = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).plugins.updater.pubkey;

const files = readdirSync(dir).filter((n) => n !== 'latest.json');
const assets = files.filter((n) => !n.endsWith('.sig'));
const signatures = {};
const updaterArtifacts = (() => {
  const c = classify(assets);
  return [c.nsis, c.msi, ...c.mac.map((m) => m.name)].filter(Boolean);
})();
for (const name of updaterArtifacts) {
  const sigPath = join(dir, `${name}.sig`);
  if (!existsSync(sigPath)) { errors.push(`${name}: no .sig`); continue; }
  const sig = readFileSync(sigPath, 'utf8');
  // tauri signs before the workflow renames the mac archive; the trusted comment
  // records the name it had then. Windows names are never changed.
  const r = verifyMinisign(readFileSync(join(dir, name)), sig, pubkey);
  if (!r.ok) { errors.push(`${name}: ${r.reason}`); continue; }
  const signedName = /\tfile:([^\t]+)/.exec(r.trusted)?.[1] ?? '';
  const expected = name.endsWith('.app.tar.gz') ? 'sonora.app.tar.gz' : name;
  if (signedName !== expected) errors.push(`${name}: signed as ${signedName || '?'}, expected ${expected}`);
  signatures[name] = sig;
  console.log(`verified  ${name}  (${r.trusted.replace(/\t/g, ' ')})`);
}

const { manifest, errors: manifestErrors } = buildManifest({ version, notes, pubDate: new Date().toISOString(), repo, tag, files: assets, signatures });
errors.push(...manifestErrors);

if (errors.length) {
  for (const e of errors) console.error(`::error::${e}`);
  console.error(`assemble: ${errors.length} problem(s); latest.json not written`);
  process.exit(1);
}
writeFileSync(join(dir, 'latest.json'), JSON.stringify(manifest, null, 2));
console.log(`latest.json for ${tag}:`);
for (const l of summarise(manifest)) console.log(`  ${l}`);
