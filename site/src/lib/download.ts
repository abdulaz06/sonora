/**
 * Keeps every download link on the latest release without a redeploy, and
 * recommends the installer for the visitor's computer.
 *
 * Asks the GitHub API once per session (sessionStorage, so it never hits the
 * rate limit), then updates:
 *   a[data-dl]              → the recommended installer (Mac on a Mac, when there is one; else Windows)
 *   a[data-dl-os="windows"|"mac"] → that platform's installer
 *   [data-dl-os-name]       → "Windows" / "Mac" (lowercase with data-dl-os-name="lower")
 *   [data-dl-meta]          → "v1.3.0 · 34.7 MB · Windows 10 / 11" (or the Mac line)
 *   [data-dl-version]       → "v1.3.0"
 *   [data-mac-only]         → shown only when the release has a Mac installer
 *   [data-dl-alt]           → the other platform's link, when there is one
 * Falls back silently to the build-time values (Windows) when GitHub can't be reached.
 * macOS appears only once a published release carries a Mac installer.
 */
import { REPO } from '../../site.config.mjs';
import { release as built, type Installer } from './release';

// ── Tuning ──────────────────────────────────────────────────────
const CACHE_KEY = 'sonora.release.v2';
const CACHE_MS = 60 * 60 * 1000;

export type VisitorOs = 'windows' | 'mac' | 'mobile' | 'other';
export interface GhAsset { name: string; browser_download_url: string; size: number }
export interface Latest { version: string; windows: Installer | null; mac: Installer | null; at: number }

export const WINDOWS_REQ = 'Windows 10 / 11';
export const MAC_REQ = 'macOS 14.2+';

/** The visitor's OS from navigator fields (an iPad asking as a Mac is mobile). */
export function detectOs(nav: { userAgent?: string; platform?: string; maxTouchPoints?: number; userAgentData?: { platform?: string; mobile?: boolean } }): VisitorOs {
  const ua = nav.userAgent ?? '';
  const hint = nav.userAgentData?.platform ?? '';
  if (nav.userAgentData?.mobile || /Android|iPhone|iPod|Mobile/i.test(ua)) return 'mobile';
  if (/iPad/i.test(ua)) return 'mobile';
  if (hint === 'macOS' || /Macintosh|Mac OS X/.test(ua) || /^Mac/.test(nav.platform ?? '')) {
    return (nav.maxTouchPoints ?? 0) > 1 ? 'mobile' : 'mac';
  }
  if (hint === 'Windows' || /Windows/.test(ua) || /^Win/.test(nav.platform ?? '')) return 'windows';
  return 'other';
}

/**
 * The installers in a release's assets: the NSIS setup (else the MSI) for
 * Windows; for the Mac, a universal DMG, else the Apple Silicon one, else Intel.
 */
export function pickInstallers(assets: GhAsset[]): { windows: Installer | null; mac: Installer | null } {
  const to = (a: GhAsset | undefined, arch: string): Installer | null => (a ? { url: a.browser_download_url, asset: a.name, size: a.size, arch } : null);
  const win = assets.find((x) => /-setup\.exe$/i.test(x.name)) ?? assets.find((x) => /\.msi$/i.test(x.name));
  const dmg = (arch: string) => assets.find((x) => new RegExp(`_${arch}\\.dmg$`, 'i').test(x.name));
  const mac = to(dmg('universal'), 'universal') ?? to(dmg('aarch64'), 'aarch64') ?? to(dmg('x64'), 'x64');
  return { windows: to(win, 'x64'), mac };
}

/** Back-compat for older callers: the Windows installer. */
export function pickInstaller(assets: GhAsset[]): { url: string; size: number } | null {
  const w = pickInstallers(assets).windows;
  return w ? { url: w.url, size: w.size } : null;
}

/** Which platform to recommend. */
export function recommend(os: VisitorOs, rel: { mac: Installer | null }): 'windows' | 'mac' {
  return os === 'mac' && rel.mac ? 'mac' : 'windows';
}

const mb = (bytes: number): string => (bytes ? `${(bytes / 1048576).toFixed(1)} MB` : '');
export const macArch = (arch: string): string => (arch === 'universal' ? 'Apple Silicon & Intel' : arch === 'x64' ? 'Intel' : 'Apple Silicon');

/** "v1.3.0 · 34.7 MB · Windows 10 / 11" / "v1.3.0 · 14.0 MB · macOS 14.2+ · Apple Silicon". */
export function metaFor(version: string, platform: 'windows' | 'mac', i: Installer | null): string {
  const parts = [`v${version}`, i ? mb(i.size) : ''];
  if (platform === 'mac') parts.push(MAC_REQ, macArch(i?.arch ?? 'aarch64'));
  else parts.push(WINDOWS_REQ);
  return parts.filter(Boolean).join(' · ');
}

async function latest(): Promise<Latest | null> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null') as Latest | null;
    if (cached && Date.now() - cached.at < CACHE_MS) return cached;
  } catch { /* storage blocked */ }
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const j = (await r.json()) as { tag_name: string; assets: GhAsset[] };
    const picked = pickInstallers(j.assets ?? []);
    if (!picked.windows) return null;
    const l: Latest = { version: j.tag_name.replace(/^v/, ''), ...picked, at: Date.now() };
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(l)); } catch { /* storage blocked */ }
    return l;
  } catch {
    return null;
  }
}

/** Apply a release to the page for this visitor (exported for the site checks). */
export function apply(rel: { version: string; windows: Installer | null; mac: Installer | null }, os: VisitorOs, doc: Document = document): void {
  const set = (e: Element, text: string): void => { if (e.textContent !== text) e.textContent = text; };
  const href = (a: HTMLAnchorElement, url: string | undefined): void => { if (url && a.href !== url) a.href = url; };
  const pick = recommend(os, rel);
  const other = pick === 'mac' ? 'windows' : 'mac';
  const name = { windows: 'Windows', mac: 'Mac' };
  doc.documentElement.dataset.dlOs = pick;
  doc.querySelectorAll<HTMLAnchorElement>('a[data-dl]').forEach((a) => href(a, rel[pick]?.url));
  doc.querySelectorAll<HTMLAnchorElement>('a[data-dl-os]').forEach((a) => href(a, rel[a.dataset.dlOs as 'windows' | 'mac']?.url));
  doc.querySelectorAll<HTMLElement>('[data-dl-os-name]').forEach((e) => set(e, e.dataset.dlOsName === 'lower' ? name[pick].toLowerCase() : name[pick]));
  doc.querySelectorAll<HTMLElement>('[data-dl-meta]').forEach((e) => set(e, metaFor(rel.version, (e.dataset.dlMetaOs as 'windows' | 'mac' | undefined) ?? pick, rel[(e.dataset.dlMetaOs as 'windows' | 'mac' | undefined) ?? pick]) + (e.dataset.dlSuffix ?? '')));
  doc.querySelectorAll<HTMLElement>('[data-dl-version]').forEach((e) => set(e, `v${rel.version}`));
  doc.querySelectorAll<HTMLElement>('[data-mac-only]').forEach((e) => { e.hidden = !rel.mac; });
  // The Mac requirement follows the DMG offered (Intel Macs can't run an Apple Silicon build).
  const macArchText = rel.mac?.arch === 'universal' ? 'Apple Silicon or Intel' : rel.mac?.arch === 'x64' ? 'Intel' : 'Apple Silicon (M1 or newer)';
  doc.querySelectorAll<HTMLElement>('[data-dl-mac-arch]').forEach((e) => set(e, macArchText));
  doc.querySelectorAll<HTMLAnchorElement>('a[data-dl-alt]').forEach((a) => {
    const target = rel[other];
    a.hidden = !target || !rel.mac;
    href(a, target?.url);
    const label = a.querySelector('[data-dl-alt-name]') ?? a;
    set(label, `also for ${name[other]}`);
  });
}

export async function refreshDownloads(): Promise<void> {
  const os = detectOs(navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } });
  // Build-time values first (the right installer straight away), then the live release.
  apply({ version: built.version, windows: built.windows, mac: built.mac }, os);
  const l = await latest();
  if (l) apply(l, os);
}
