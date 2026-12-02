// The website's download choice: which OS the visitor is on, which installer a
// release offers, what to recommend. (The page behaviour is in site/scripts/verify-site.mjs.)
import { describe, expect, it } from 'vitest';

import { detectOs, metaFor, pickInstaller, pickInstallers, recommend, type GhAsset } from '../site/src/lib/installers';

const UA = {
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
};

const asset = (name: string, size = 1048576): GhAsset => ({ name, size, browser_download_url: `https://github.com/o/r/releases/download/v1.3.0/${name}` });
const WIN = [asset('sonora_1.3.0_x64-setup.exe', 36_000_000), asset('sonora_1.3.0_x64_en-US.msi'), asset('sonora_1.3.0_x64-setup.exe.sig'), asset('latest.json')];

describe('visitor OS', () => {
  it('tells Windows, Mac, phones and the rest apart', () => {
    expect(detectOs({ userAgent: UA.win, platform: 'Win32' })).toBe('windows');
    expect(detectOs({ userAgent: UA.macSafari, platform: 'MacIntel', maxTouchPoints: 0 })).toBe('mac');
    expect(detectOs({ userAgent: UA.win, userAgentData: { platform: 'macOS', mobile: false } })).toBe('mac');
    expect(detectOs({ userAgent: UA.iphone, platform: 'iPhone', maxTouchPoints: 5 })).toBe('mobile');
    expect(detectOs({ userAgent: UA.android })).toBe('mobile');
    expect(detectOs({ userAgent: UA.linux, platform: 'Linux x86_64' })).toBe('other');
  });

  it('an iPad asking as a Mac is not a Mac', () => {
    expect(detectOs({ userAgent: UA.macSafari, platform: 'MacIntel', maxTouchPoints: 5 })).toBe('mobile');
  });
});

describe('installers in a release', () => {
  it('a Windows-only release has no Mac installer (macOS stays unadvertised)', () => {
    const p = pickInstallers(WIN);
    expect(p.windows?.asset).toBe('sonora_1.3.0_x64-setup.exe');
    expect(p.mac).toBeNull();
    expect(pickInstaller(WIN)?.size).toBe(36_000_000);
  });

  it('picks the DMG: universal, else Apple Silicon, else Intel; never the updater archive', () => {
    expect(pickInstallers([...WIN, asset('sonora_1.3.0_aarch64.app.tar.gz')]).mac).toBeNull();
    expect(pickInstallers([...WIN, asset('sonora_1.3.0_aarch64.dmg')]).mac).toMatchObject({ asset: 'sonora_1.3.0_aarch64.dmg', arch: 'aarch64' });
    expect(pickInstallers([...WIN, asset('sonora_1.3.0_x64.dmg'), asset('sonora_1.3.0_aarch64.dmg')]).mac?.arch).toBe('aarch64');
    expect(pickInstallers([...WIN, asset('sonora_1.3.0_aarch64.dmg'), asset('sonora_1.3.0_universal.dmg')]).mac?.arch).toBe('universal');
    expect(pickInstallers([...WIN, asset('sonora_1.3.0_x64.dmg')]).mac?.arch).toBe('x64');
  });

  it('falls back to the MSI when there is no setup exe', () => {
    expect(pickInstallers([asset('sonora_1.3.0_x64_en-US.msi')]).windows?.asset).toMatch(/\.msi$/);
  });
});

describe('recommendation and labels', () => {
  const mac = pickInstallers([...WIN, asset('sonora_1.3.0_aarch64.dmg', 14_680_064)]);

  it('recommends the Mac installer only to Mac visitors and only when it exists', () => {
    expect(recommend('mac', mac)).toBe('mac');
    expect(recommend('mac', { mac: null })).toBe('windows');
    expect(recommend('windows', mac)).toBe('windows');
    expect(recommend('mobile', mac)).toBe('windows');
    expect(recommend('other', mac)).toBe('windows');
  });

  it('labels version, size and requirements per platform', () => {
    expect(metaFor('1.3.0', 'windows', mac.windows)).toBe('v1.3.0 · 34.3 MB · Windows 10 / 11');
    expect(metaFor('1.3.0', 'mac', mac.mac)).toBe('v1.3.0 · 14.0 MB · macOS 14.2+ · Apple Silicon');
    expect(metaFor('1.3.0', 'mac', { ...mac.mac!, arch: 'universal' })).toMatch(/Apple Silicon & Intel$/);
  });
});
