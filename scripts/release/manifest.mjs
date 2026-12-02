// The combined updater manifest (latest.json) for one release, built once from
// every platform's artifacts after all builds finished (no job ever edits a
// shared manifest, so nothing races). Pure functions; assemble.mjs does the I/O.
//
// Keys tauri-plugin-updater looks up: `{os}-{arch}-{installer}` first, then
// `{os}-{arch}` (os: windows | darwin; installer: nsis | msi | app).
// Windows keeps the exact shape every 1.x release had (tauri-action's):
// windows-x86_64 → the MSI, plus -msi and -nsis, so installed copies update as before.

/** Release asset names, as the workflow names them (tauri's own names for Windows). */
export const ASSET_PATTERNS = {
  nsis: /^sonora_(\d+\.\d+\.\d+)_x64-setup\.exe$/,
  msi: /^sonora_(\d+\.\d+\.\d+)_x64_en-US\.msi$/,
  macArchive: /^sonora_(\d+\.\d+\.\d+)_(aarch64|x64|universal)\.app\.tar\.gz$/,
  dmg: /^sonora_(\d+\.\d+\.\d+)_(aarch64|x64|universal)\.dmg$/,
};

/** Updater arch for a mac asset arch. */
const MAC_ARCH = { aarch64: ['aarch64'], x64: ['x86_64'], universal: ['aarch64', 'x86_64'] };

export const downloadUrl = (repo, tag, name) => `https://github.com/${repo}/releases/download/${tag}/${name}`;

/**
 * Classify release assets. `names` are file names; returns what each is, the
 * versions found in them, and names that match nothing.
 */
export function classify(names) {
  const out = { nsis: null, msi: null, mac: [], dmg: [], versions: new Set(), other: [] };
  for (const n of names) {
    let m;
    if ((m = ASSET_PATTERNS.nsis.exec(n))) { out.nsis = n; out.versions.add(m[1]); }
    else if ((m = ASSET_PATTERNS.msi.exec(n))) { out.msi = n; out.versions.add(m[1]); }
    else if ((m = ASSET_PATTERNS.macArchive.exec(n))) { out.mac.push({ name: n, arch: m[2] }); out.versions.add(m[1]); }
    else if ((m = ASSET_PATTERNS.dmg.exec(n))) { out.dmg.push({ name: n, arch: m[2] }); out.versions.add(m[1]); }
    else if (!n.endsWith('.sig')) out.other.push(n);
  }
  return out;
}

/**
 * Build latest.json.
 * @param {{ version: string, notes: string, pubDate: string, repo: string, tag: string,
 *           files: string[], signatures: Record<string, string> }} o
 *   files: asset names; signatures: asset name → its .sig content (Tauri base64).
 * @returns {{ manifest: object, errors: string[] }}
 */
export function buildManifest({ version, notes, pubDate, repo, tag, files, signatures }) {
  const errors = [];
  const c = classify(files);
  if (tag !== `v${version}`) errors.push(`tag ${tag} doesn't match version ${version}`);
  for (const v of c.versions) if (v !== version) errors.push(`an asset carries version ${v}, expected ${version}`);
  if (!c.nsis) errors.push('missing the Windows NSIS installer');
  if (!c.msi) errors.push('missing the Windows MSI installer');

  const platforms = {};
  const entry = (name) => {
    const signature = signatures[name];
    if (!signature) { errors.push(`missing signature for ${name}`); return null; }
    return { signature: signature.trim(), url: downloadUrl(repo, tag, name) };
  };
  if (c.msi) {
    const e = entry(c.msi);
    if (e) { platforms['windows-x86_64'] = e; platforms['windows-x86_64-msi'] = { ...e }; }
  }
  if (c.nsis) {
    const e = entry(c.nsis);
    if (e) platforms['windows-x86_64-nsis'] = e;
  }
  // Native archives win over a universal one for the same arch.
  const macs = [...c.mac].sort((a, b) => (a.arch === 'universal') - (b.arch === 'universal'));
  for (const m of macs) {
    const e = entry(m.name);
    if (!e) continue;
    for (const arch of MAC_ARCH[m.arch]) {
      if (platforms[`darwin-${arch}`]) continue;
      platforms[`darwin-${arch}`] = e;
      platforms[`darwin-${arch}-app`] = { ...e };
    }
  }
  // Every DMG ships with its updater archive (and the other way round).
  for (const d of c.dmg) if (!c.mac.some((m) => m.arch === d.arch)) errors.push(`${d.name} has no updater archive`);
  for (const m of c.mac) if (!c.dmg.some((d) => d.arch === m.arch)) errors.push(`${m.name} has no DMG installer`);

  return { manifest: { version, notes, pub_date: pubDate, platforms }, errors };
}

/** Which platforms a manifest serves, for the summary. */
export function summarise(manifest) {
  return Object.entries(manifest.platforms).map(([k, v]) => `${k} → ${v.url.split('/').pop()}`);
}
