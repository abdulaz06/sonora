/**
 * What this build can do on this OS, from the backend's one table
 * (`get_capabilities`, src-tauri/src/platform.rs), plus the words the shared
 * screens use for it ("PC" or "Mac", "Follow Windows" or "Follow macOS").
 *
 * The backend enforces the same table: an unsupported command refuses even if
 * a screen asked. The web page and an older backend fall back to WINDOWS
 * (every feature the 1.2 desktop app had).
 */

export interface Capabilities {
  os: 'windows' | 'macos';
  arch: string;
  systemAudio: boolean;
  /** The OS asks before an app hears system audio (macOS). */
  audioPermission: boolean;
  /** Capture starts with the app; otherwise after `audio_begin` (macOS onboarding). */
  captureStartsImmediately: boolean;
  devicePinning: boolean;
  /** 'system': any player (Windows media session); 'players': Spotify and Music. */
  nowPlaying: 'system' | 'players';
  mediaControls: boolean;
  videoExport: boolean;
  liveRecording: boolean;
  fileManager: string;
}

export const WINDOWS: Capabilities = {
  os: 'windows', arch: 'x86_64', systemAudio: true, audioPermission: false, captureStartsImmediately: true,
  devicePinning: true, nowPlaying: 'system', mediaControls: true, videoExport: true, liveRecording: true, fileManager: 'Explorer',
};

export const MACOS: Capabilities = {
  os: 'macos', arch: 'aarch64', systemAudio: true, audioPermission: true, captureStartsImmediately: false,
  devicePinning: true, nowPlaying: 'players', mediaControls: true, videoExport: false, liveRecording: false, fileManager: 'Finder',
};

/** Fill anything an older or partial reply leaves out from the OS's defaults. */
export function normalise(raw: unknown): Capabilities {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Capabilities>;
  const base = r.os === 'macos' ? MACOS : WINDOWS;
  const out = { ...base };
  for (const k of Object.keys(base) as (keyof Capabilities)[]) {
    const v = r[k];
    if (v !== undefined && typeof v === typeof base[k]) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

let current: Capabilities = WINDOWS;

/** The table to assume when the backend can't be asked: by the OS the webview reports. */
export function fallbackFor(userAgent: string): Capabilities {
  return /Macintosh|Mac OS X/.test(userAgent) ? MACOS : WINDOWS;
}

/** Ask the backend (desktop). Never throws: falls back by the webview's OS. */
export async function loadCapabilities(invoke: (cmd: string) => Promise<unknown>, userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent): Promise<Capabilities> {
  try {
    current = normalise(await invoke('get_capabilities'));
  } catch {
    current = fallbackFor(userAgent);
  }
  return current;
}

/** The capabilities loaded at startup (WINDOWS until then, and on the web page). */
export const capabilities = (): Capabilities => current;

/** Tests: set the current table. */
export function setCapabilities(c: Capabilities): void {
  current = c;
}

/** The words the shared screens use for this OS. */
export interface OsWords {
  /** "PC" / "Mac" */
  computer: string;
  /** "Windows" / "macOS" */
  name: string;
  /** The audio chooser's default entry. */
  followDefault: string;
  /** Where Now Playing comes from, in a sentence. */
  nowPlayingSource: string;
  /** Graphics-driver advice for the GPU fallback screen. */
  gpuHelp: string;
}

export function osWords(c: Capabilities = current): OsWords {
  if (c.os === 'macos') {
    return {
      computer: 'Mac',
      name: 'macOS',
      followDefault: 'Follow macOS (recommended)',
      nowPlayingSource: 'It reads the song playing in Spotify or Apple Music (macOS asks once for each).',
      gpuHelp: 'Updating macOS usually fixes it (System Settings › General › Software Update).',
    };
  }
  return {
    computer: 'PC',
    name: 'Windows',
    followDefault: 'Follow Windows (recommended)',
    nowPlayingSource: 'It reads the cover your music app reports to Windows (Spotify, browsers, most players).',
    gpuHelp: 'Updating the graphics driver usually fixes it (from your PC maker, or from AMD, NVIDIA or Intel). On laptops with two graphics chips, set sonora to use the high-performance one in Windows Settings › System › Display › Graphics.',
  };
}

/** The desktop features a Platform offers, from the table (one place decides). */
export interface DesktopFeatures {
  videoExport: boolean;
  liveRecording: boolean;
  revealFiles: boolean;
  /** Onboarding explains the system-audio prompt before capture starts. */
  explainAudioPermission: boolean;
}

export function desktopFeatures(c: Capabilities): DesktopFeatures {
  return {
    videoExport: c.videoExport,
    liveRecording: c.liveRecording,
    // Revealing files only exists for saved videos.
    revealFiles: c.videoExport || c.liveRecording,
    explainAudioPermission: c.audioPermission && !c.captureStartsImmediately,
  };
}

/** When to suggest the audio permission: capture has run a while, nothing was
 *  ever heard, and the user expects sound (a player says it's playing). */
export function suspectAudioDenied(
  c: Capabilities,
  health: { capturing: boolean; sinceStartMs: number; sinceSoundMs: number | null },
  playing: boolean,
  afterMs = 8000,
): boolean {
  return c.audioPermission && health.capturing && health.sinceSoundMs === null && health.sinceStartMs >= afterMs && playing;
}
