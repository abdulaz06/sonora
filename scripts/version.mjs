#!/usr/bin/env node
// One version everywhere. package.json is the source of truth; the others must match it.
//
//   node scripts/version.mjs check [--tag v1.3.0]   exit 1 on any drift (CI, the release workflow)
//   node scripts/version.mjs set 1.3.0              write it to every file
//
// Files: package.json, package-lock.json (root + packages[""]), src-tauri/Cargo.toml,
// src-tauri/tauri.conf.json, Cargo.lock (the sonora package).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const write = (p, s) => writeFileSync(new URL(p, ROOT), s);

const CARGO_VERSION = /(\[package\]\s*\nname = "sonora"\s*\nversion = ")([^"]+)(")/;
const LOCK_VERSION = /(\[\[package\]\]\s*\nname = "sonora"\s*\nversion = ")([^"]+)(")/;
const SEMVER = /^\d+\.\d+\.\d+$/;

/** Every place the app version lives. */
export function readVersions(files = { read }) {
  const lock = JSON.parse(files.read('package-lock.json'));
  return {
    package: JSON.parse(files.read('package.json')).version,
    packageLock: lock.version,
    packageLockRoot: lock.packages?.['']?.version,
    cargoToml: CARGO_VERSION.exec(files.read('src-tauri/Cargo.toml'))?.[2],
    tauriConf: JSON.parse(files.read('src-tauri/tauri.conf.json')).version,
    cargoLock: LOCK_VERSION.exec(files.read('Cargo.lock'))?.[2],
  };
}

/** Problems with a set of versions (and the tag, if given). */
export function drift(versions, tag) {
  const want = versions.package;
  const out = [];
  if (!SEMVER.test(want ?? '')) out.push(`package.json version "${want}" isn't x.y.z`);
  for (const [where, v] of Object.entries(versions)) if (v !== want) out.push(`${where} is ${v ?? 'missing'}, package.json is ${want}`);
  if (tag && tag !== `v${want}`) out.push(`tag ${tag} doesn't match version ${want}`);
  return out;
}

/** The file edits that set every version to `v`. */
export function setVersion(v, files = { read, write }) {
  if (!SEMVER.test(v)) throw new Error(`"${v}" isn't x.y.z`);
  const keepEol = (src, json) => (src.includes('\r\n') ? json.replace(/\n/g, '\r\n') : json);
  const jsonSet = (p, f) => {
    const src = files.read(p);
    const j = JSON.parse(src);
    f(j);
    const indent = /\n( +)"/.exec(src)?.[1]?.length ?? 2;
    files.write(p, keepEol(src, JSON.stringify(j, null, indent) + (src.endsWith('\n') ? '\n' : '')));
  };
  jsonSet('package.json', (j) => { j.version = v; });
  jsonSet('package-lock.json', (j) => { j.version = v; if (j.packages?.['']) j.packages[''].version = v; });
  jsonSet('src-tauri/tauri.conf.json', (j) => { j.version = v; });
  for (const [p, re] of [['src-tauri/Cargo.toml', CARGO_VERSION], ['Cargo.lock', LOCK_VERSION]]) {
    const src = files.read(p);
    if (!re.test(src)) throw new Error(`no sonora version in ${p}`);
    files.write(p, src.replace(re, `$1${v}$3`));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, arg, val] = process.argv.slice(2);
  if (cmd === 'set') {
    setVersion(arg);
    console.log(`version ${arg} written to package.json, package-lock.json, tauri.conf.json, Cargo.toml, Cargo.lock`);
  } else if (cmd === 'check') {
    const tag = arg === '--tag' ? val : undefined;
    const v = readVersions();
    const problems = drift(v, tag);
    if (problems.length) {
      for (const p of problems) console.error(`::error::${p}`);
      process.exit(1);
    }
    console.log(`version ${v.package} everywhere${tag ? ` (tag ${tag})` : ''}`);
  } else {
    console.error('usage: node scripts/version.mjs check [--tag vX.Y.Z] | set X.Y.Z');
    process.exit(2);
  }
}
