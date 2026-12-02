import { afterEach, describe, expect, it } from 'vitest';

import { shortcutsFor } from './catalog';
import { capabilities, desktopFeatures, loadCapabilities, MACOS, normalise, osWords, setCapabilities, suspectAudioDenied, WINDOWS } from './capabilities';

afterEach(() => setCapabilities(WINDOWS));

describe('capabilities', () => {
  it('reads the backend table (the Rust side serialises camelCase)', async () => {
    const reply = { os: 'macos', arch: 'aarch64', systemAudio: true, audioPermission: true, captureStartsImmediately: false, devicePinning: true, nowPlaying: 'players', mediaControls: true, videoExport: false, liveRecording: false, fileManager: 'Finder' };
    const c = await loadCapabilities(async (cmd) => { expect(cmd).toBe('get_capabilities'); return reply; });
    expect(c).toEqual(reply);
    expect(capabilities()).toEqual(reply);
  });

  it('falls back to every 1.2 feature when the backend is older or unreachable', async () => {
    expect(await loadCapabilities(async () => { throw new Error('unknown command'); }, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toEqual(WINDOWS);
    // A Mac webview never falls back to Windows' features (no export, capture waits for onboarding).
    expect(await loadCapabilities(async () => { throw new Error('unknown command'); }, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')).toEqual(MACOS);
    expect(normalise(null)).toEqual(WINDOWS);
    expect(normalise({ os: 'windows' })).toEqual(WINDOWS);
  });

  it('fills missing or mistyped fields from the OS defaults', () => {
    const c = normalise({ os: 'macos', videoExport: 'yes', arch: 'x86_64' });
    expect(c.videoExport).toBe(false);
    expect(c.arch).toBe('x86_64');
    expect(c.nowPlaying).toBe('players');
  });

  it('macOS offers no export, recording or file reveal; Windows keeps them all', () => {
    expect(desktopFeatures(MACOS)).toEqual({ videoExport: false, liveRecording: false, revealFiles: false, explainAudioPermission: true });
    expect(desktopFeatures(WINDOWS)).toEqual({ videoExport: true, liveRecording: true, revealFiles: true, explainAudioPermission: false });
    // A future macOS encoder: flipping the table brings the features back.
    expect(desktopFeatures({ ...MACOS, videoExport: true }).videoExport).toBe(true);
    expect(desktopFeatures({ ...MACOS, videoExport: true }).revealFiles).toBe(true);
  });

  it('hides the Export and Record keys where they are deferred', () => {
    const mac = shortcutsFor(MACOS).map(([k]) => k[0]);
    const win = shortcutsFor(WINDOWS).map(([k]) => k[0]);
    expect(mac).not.toContain('E');
    expect(mac).not.toContain('F9');
    expect(win).toContain('E');
    expect(win).toContain('F9');
    expect(shortcutsFor(MACOS).find(([k]) => k[0] === 'F')?.[1]).toContain('⌃⌘F');
    expect(shortcutsFor(WINDOWS).find(([k]) => k[0] === 'F')?.[1]).toBe('Fullscreen (also F11)');
  });

  it('speaks the OS’s words', () => {
    expect(osWords(WINDOWS)).toMatchObject({ computer: 'PC', name: 'Windows', followDefault: 'Follow Windows (recommended)' });
    expect(osWords(MACOS)).toMatchObject({ computer: 'Mac', name: 'macOS', followDefault: 'Follow macOS (recommended)' });
    expect(osWords(MACOS).nowPlayingSource).toMatch(/Spotify or Apple Music/);
    setCapabilities(MACOS);
    expect(osWords().computer).toBe('Mac');
  });

  it('suspects a denied tap only after a while, with nothing ever heard, while a player plays', () => {
    const silent = { capturing: true, sinceStartMs: 9000, sinceSoundMs: null };
    expect(suspectAudioDenied(MACOS, silent, true)).toBe(true);
    expect(suspectAudioDenied(MACOS, silent, false)).toBe(false);
    expect(suspectAudioDenied(MACOS, { ...silent, sinceStartMs: 3000 }, true)).toBe(false);
    expect(suspectAudioDenied(MACOS, { ...silent, sinceSoundMs: 200 }, true)).toBe(false);
    expect(suspectAudioDenied(MACOS, { ...silent, capturing: false }, true)).toBe(false);
    expect(suspectAudioDenied(WINDOWS, silent, true)).toBe(false);
  });
});
