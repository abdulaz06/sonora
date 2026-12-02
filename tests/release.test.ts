// Release tooling: signature verification, the combined updater manifest, version sync.
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';

// @ts-expect-error plain .mjs modules without types
import { buildManifest, classify } from '../scripts/release/manifest.mjs';
// @ts-expect-error plain .mjs modules without types
import { verifyMinisign } from '../scripts/release/minisign.mjs';
// @ts-expect-error plain .mjs modules without types
import { drift, readVersions, setVersion } from '../scripts/version.mjs';

/** A throwaway minisign key, signing like Tauri does (ED: BLAKE2b-512 prehash), Tauri-wrapped in base64. */
function keypair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url');
  const keyId = Buffer.from('0123456789abcdef', 'hex');
  const pubText = `untrusted comment: minisign public key: 0123456789ABCDEF\n${Buffer.concat([Buffer.from('Ed'), keyId, raw]).toString('base64')}\n`;
  const signFile = (data: Buffer, file: string, id = keyId): string => {
    const sig = sign(null, createHash('blake2b512').update(data).digest(), privateKey);
    const trusted = `timestamp:1796007352\tfile:${file}\tversion:1.3.0`;
    const global = sign(null, Buffer.concat([sig, Buffer.from(trusted)]), privateKey);
    const text = `untrusted comment: signature from tauri secret key\n${Buffer.concat([Buffer.from('ED'), id, sig]).toString('base64')}\ntrusted comment: ${trusted}\n${global.toString('base64')}\n`;
    return Buffer.from(text).toString('base64');
  };
  return { pubkey: Buffer.from(pubText).toString('base64'), signFile };
}

describe('minisign verification', () => {
  const k = keypair();
  const data = Buffer.from('an installer');

  it('accepts a good signature and returns the trusted comment', () => {
    const r = verifyMinisign(data, k.signFile(data, 'sonora_1.3.0_x64-setup.exe'), k.pubkey);
    expect(r.ok).toBe(true);
    expect(r.trusted).toContain('file:sonora_1.3.0_x64-setup.exe');
  });

  it('rejects a changed file, another key, and garbage', () => {
    const sig = k.signFile(data, 'a');
    expect(verifyMinisign(Buffer.from('an installex'), sig, k.pubkey)).toMatchObject({ ok: false, reason: 'signature does not match the file' });
    expect(verifyMinisign(data, sig, keypair().pubkey).ok).toBe(false);
    expect(verifyMinisign(data, k.signFile(data, 'a', Buffer.alloc(8, 7)), k.pubkey).reason).toMatch(/signed with key/);
    expect(verifyMinisign(data, 'bm90IGEgc2ln', k.pubkey).ok).toBe(false);
  });

  it('rejects a tampered trusted comment', () => {
    const text = Buffer.from(k.signFile(data, 'a'), 'base64').toString().replace('file:a', 'file:b');
    expect(verifyMinisign(data, Buffer.from(text).toString('base64'), k.pubkey).reason).toMatch(/trusted comment/);
  });
});

describe('updater manifest', () => {
  const sigs = (names: string[]): Record<string, string> => Object.fromEntries(names.map((n) => [n, `sig-of-${n}`]));
  const win = ['sonora_1.3.0_x64-setup.exe', 'sonora_1.3.0_x64_en-US.msi'];
  const mac = ['sonora_1.3.0_aarch64.app.tar.gz', 'sonora_1.3.0_aarch64.dmg'];
  const base = { version: '1.3.0', notes: 'n', pubDate: '2026-12-01T00:00:00Z', repo: 'o/r', tag: 'v1.3.0' };

  it('keeps the Windows keys every 1.x release had (windows-x86_64 → the MSI)', () => {
    const { manifest, errors } = buildManifest({ ...base, files: win, signatures: sigs(win) });
    expect(errors).toEqual([]);
    expect(Object.keys(manifest.platforms).sort()).toEqual(['windows-x86_64', 'windows-x86_64-msi', 'windows-x86_64-nsis']);
    expect(manifest.platforms['windows-x86_64'].url).toBe('https://github.com/o/r/releases/download/v1.3.0/sonora_1.3.0_x64_en-US.msi');
    expect(manifest.platforms['windows-x86_64-nsis'].url).toMatch(/x64-setup\.exe$/);
    expect(manifest.platforms['windows-x86_64-msi'].signature).toBe('sig-of-sonora_1.3.0_x64_en-US.msi');
    expect(manifest).toMatchObject({ version: '1.3.0', notes: 'n', pub_date: '2026-12-01T00:00:00Z' });
  });

  it('adds Apple Silicon under darwin-aarch64 and darwin-aarch64-app', () => {
    const files = [...win, ...mac];
    const { manifest, errors } = buildManifest({ ...base, files, signatures: sigs(files.filter((f) => !f.endsWith('.dmg'))) });
    expect(errors).toEqual([]);
    expect(manifest.platforms['darwin-aarch64'].url).toMatch(/sonora_1\.3\.0_aarch64\.app\.tar\.gz$/);
    expect(manifest.platforms['darwin-aarch64-app']).toEqual(manifest.platforms['darwin-aarch64']);
    expect(manifest.platforms['darwin-x86_64']).toBeUndefined();
  });

  it('serves Intel from a universal build unless a native Intel build exists', () => {
    const uni = ['sonora_1.3.0_universal.app.tar.gz', 'sonora_1.3.0_universal.dmg'];
    let files = [...win, ...mac, ...uni];
    let { manifest, errors } = buildManifest({ ...base, files, signatures: sigs(files) });
    expect(errors).toEqual([]);
    expect(manifest.platforms['darwin-aarch64'].url).toMatch(/aarch64\.app/);
    expect(manifest.platforms['darwin-x86_64'].url).toMatch(/universal\.app/);
    const intel = ['sonora_1.3.0_x64.app.tar.gz', 'sonora_1.3.0_x64.dmg'];
    files = [...win, ...mac, ...uni, ...intel];
    ({ manifest, errors } = buildManifest({ ...base, files, signatures: sigs(files) }));
    expect(errors).toEqual([]);
    expect(manifest.platforms['darwin-x86_64'].url).toMatch(/_x64\.app/);
  });

  it('refuses incomplete or mismatched releases', () => {
    const files = [...win, ...mac];
    const e = (o: Partial<typeof base> & { files?: string[]; signatures?: Record<string, string> }): string[] =>
      buildManifest({ ...base, files, signatures: sigs(files), ...o }).errors;
    expect(e({ files: ['sonora_1.3.0_x64-setup.exe'], signatures: sigs(['sonora_1.3.0_x64-setup.exe']) })).toContain('missing the Windows MSI installer');
    expect(e({ tag: 'v1.3.1' })).toContain("tag v1.3.1 doesn't match version 1.3.0");
    expect(e({ files: [...files, 'sonora_1.2.9_x64-setup.exe'] }).join()).toMatch(/version 1\.2\.9/);
    expect(e({ signatures: sigs(win) })).toContain('missing signature for sonora_1.3.0_aarch64.app.tar.gz');
    expect(e({ files: [...win, 'sonora_1.3.0_aarch64.dmg'] })).toContain('sonora_1.3.0_aarch64.dmg has no updater archive');
    expect(e({ files: [...win, 'sonora_1.3.0_aarch64.app.tar.gz'] })).toContain('sonora_1.3.0_aarch64.app.tar.gz has no DMG installer');
  });

  it('classifies assets and ignores signatures', () => {
    const c = classify([...win, ...mac, 'latest.json.sig', 'notes.txt']);
    expect(c.nsis).toBe(win[0]);
    expect(c.msi).toBe(win[1]);
    expect(c.mac).toEqual([{ name: mac[0], arch: 'aarch64' }]);
    expect(c.other).toEqual(['notes.txt']);
  });
});

describe('version sync', () => {
  const fake = (over: Record<string, string> = {}) => {
    const files: Record<string, string> = {
      'package.json': '{\n  "name": "sonora",\n  "version": "1.2.1"\n}\n',
      'package-lock.json': '{\n  "version": "1.2.1",\n  "packages": {\n    "": {\n      "version": "1.2.1"\n    }\n  }\n}\n',
      'src-tauri/Cargo.toml': '[package]\nname = "sonora"\nversion = "1.2.1"\n',
      'src-tauri/tauri.conf.json': '{\r\n  "version": "1.2.1"\r\n}\r\n',
      'Cargo.lock': '[[package]]\nname = "sonora"\nversion = "1.2.1"\ndependencies = []\n\n[[package]]\nname = "sonora-dsp"\nversion = "1.0.2"\n',
      ...over,
    };
    return { files, io: { read: (p: string) => files[p], write: (p: string, s: string) => { files[p] = s; } } };
  };

  it('the repository has one version everywhere', () => {
    expect(drift(readVersions())).toEqual([]);
  });

  it('finds drift and a mismatched tag', () => {
    const { io } = fake({ 'src-tauri/Cargo.toml': '[package]\nname = "sonora"\nversion = "1.2.0"\n' });
    expect(drift(readVersions(io))).toEqual(['cargoToml is 1.2.0, package.json is 1.2.1']);
    expect(drift(readVersions(fake().io), 'v1.3.0')).toEqual(["tag v1.3.0 doesn't match version 1.2.1"]);
  });

  it('sets every file, keeping other packages and line endings', () => {
    const { files, io } = fake();
    setVersion('1.3.0', io);
    expect(drift(readVersions(io), 'v1.3.0')).toEqual([]);
    expect(files['Cargo.lock']).toContain('name = "sonora-dsp"\nversion = "1.0.2"');
    expect(files['src-tauri/tauri.conf.json']).toBe('{\r\n  "version": "1.3.0"\r\n}\r\n');
    expect(() => setVersion('1.3', io)).toThrow();
  });
});
