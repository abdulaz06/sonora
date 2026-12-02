/**
 * What differs between the desktop app and the web page. The shell and
 * screens only talk to this interface.
 */

import type { DeviceInfo } from '../ipc/audio-device';

export type MediaAction = 'prev' | 'playpause' | 'next';

export interface MonitorInfo { name: string; label: string }

export interface Platform {
  kind: 'desktop' | 'web';
  /** Output devices (desktop) for the audio chooser. */
  listDevices(): Promise<DeviceInfo[]>;
  /** Pin a device by id, or 'default' to follow the system default. */
  setDevice(id: string, name: string): void;
  /** Web: open the browser source chooser (tab / file / mic). */
  openSourceChooser?(): void;
  toggleFullscreen(): void;
  isFullscreen(): boolean;
  onFullscreenChange(cb: (fs: boolean) => void): void;
  /** Displays for fullscreen (desktop). */
  listMonitors?(): Promise<MonitorInfo[]>;
  mediaControl?(a: MediaAction): void;
  /** Check for an update; resolves with its version or null. */
  checkForUpdate?(): Promise<string | null>;
  installUpdate?(): Promise<void>;
  version: string;
  /** Tray / other process events into the app. */
  onTray?(cb: (action: string) => void): void;
  /** Tell the tray Set Mode's state. */
  setTraySetMode?(on: boolean): void;
  /** Open the controller (the remote) on the display the output isn't on; `offer` asks first. */
  openController?(offer?: boolean): void;
  /** Move the output to a display (by monitor name), fullscreen there. */
  moveOutput?(monitor: string): Promise<void>;
  /** The display the output window is on (monitor name), '' if unknown. */
  outputMonitor?(): Promise<string>;
  /** Exports and recordings write video files (desktop only; the web page has no Export). */
  videoIo?(): Promise<import('../ui/screens/export').ExportIo>;
  /** Live recording of the visual with the system audio (desktop). */
  recorder?: import('../export/recorder').Recorder;
  /** Show a saved video in the file manager (desktop, where videos are saved). */
  revealFile?(path: string): void;
  /** Tell the tray whether a recording runs. */
  setTrayRecording?(on: boolean): void;
  /** What this build can do here (desktop: from the backend; absent on the web page). */
  capabilities?: import('./capabilities').Capabilities;
  /** macOS: let capture start (onboarding explains the system-audio prompt first). */
  beginAudio?(): void;
  /** macOS: open the system-audio permission setting. */
  openAudioPermission?(): void;
}
