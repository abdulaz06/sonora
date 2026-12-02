/**
 * The website's download choice as pure functions (no DOM, no fetch, no
 * generated files): which OS the visitor is on, which installers a release
 * offers, what to recommend, the labels. download.ts applies them to the page;
 * tests/site-download.test.ts tests them.
 */

/** An installer asset. */
export interface Installer { url: string; asset: string; size: number; arch: string }

export type VisitorOs = 'windows' | 'mac' | 'mobile' | 'other';
export interface GhAsset { name: string; browser_download_url: string; size: number }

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
