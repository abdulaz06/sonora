/** Build-time release info (scripts/release.mjs), with display helpers. */
import data from '../generated/release.json';

export interface Installer { url: string; asset: string; size: number; arch: string }
export interface Release {
  version: string;
  tag: string;
  /** The Windows installer (kept at the top level: /download and older checks use it). */
  url: string;
  asset: string | null;
  size: number;
  publishedAt: string | null;
  resolved: boolean;
  windows: Installer | null;
  /** The Mac DMG, only when the published release carries one. */
  mac: Installer | null;
}
const raw = data as Partial<Release> & { url: string; version: string };
export const release: Release = {
  tag: `v${raw.version}`, asset: null, size: 0, publishedAt: null, resolved: false,
  ...raw,
  windows: raw.windows ?? (raw.asset ? { url: raw.url, asset: raw.asset, size: raw.size ?? 0, arch: 'x64' } : null),
  mac: raw.mac ?? null,
};
export const sizeLabel = (bytes: number): string => (bytes ? `${(bytes / 1048576).toFixed(1)} MB` : '');
export const metaLabel = (r: Release): string => [`v${r.version}`, sizeLabel(r.size), 'Windows 10 / 11'].filter(Boolean).join(' · ');
export const macMetaLabel = (r: Release): string => (r.mac
  ? [`v${r.version}`, sizeLabel(r.mac.size), 'macOS 14.2+', r.mac.arch === 'universal' ? 'Apple Silicon & Intel' : r.mac.arch === 'x64' ? 'Intel' : 'Apple Silicon'].join(' · ')
  : '');
