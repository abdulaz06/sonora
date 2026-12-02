//! What this build can do on this operating system: one table, read by the
//! backend (commands refuse what the platform doesn't support) and sent to the
//! web side (`get_capabilities`), which hides what isn't there.
//!
//! Windows: everything. macOS (1.3): system audio, Now Playing from Spotify and
//! Apple Music, the controller, updates; video export and live recording are
//! deferred (no AAC or video encoder wired up yet), so their commands refuse.
//! A future macOS encoder flips `video_export` / `live_recording` here and the
//! existing export and recording code takes over unchanged.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capabilities {
    /// "windows" or "macos".
    pub os: &'static str,
    /// CPU architecture of this build ("x86_64", "aarch64").
    pub arch: &'static str,
    /// System audio capture (WASAPI loopback; a Core Audio process tap).
    pub system_audio: bool,
    /// The OS asks the user before an app may hear system audio (macOS:
    /// "System Audio Recording"); the app explains it and can open the setting.
    pub audio_permission: bool,
    /// Capture starts with the app; otherwise it waits for `audio_begin` (macOS:
    /// onboarding first explains the permission prompt).
    pub capture_starts_immediately: bool,
    /// The user can pin a specific output device.
    pub device_pinning: bool,
    /// Where Now Playing comes from: "system" (any player, the Windows media
    /// session) or "players" (Spotify and Apple Music, asked directly).
    pub now_playing: &'static str,
    /// Previous / play-pause / next reach the player.
    pub media_controls: bool,
    /// Offline video export (Export screen).
    pub video_export: bool,
    /// Live recording of the visual with the system audio.
    pub live_recording: bool,
    /// The file manager's name, for "show in …".
    pub file_manager: &'static str,
}

/// The table for one operating system ("windows", "macos").
pub const fn for_os(os: &str) -> Capabilities {
    let mac = matches!(os.as_bytes(), b"macos");
    Capabilities {
        os: if mac { "macos" } else { "windows" },
        arch: std::env::consts::ARCH,
        system_audio: true,
        audio_permission: mac,
        capture_starts_immediately: !mac,
        device_pinning: true,
        now_playing: if mac { "players" } else { "system" },
        media_controls: true,
        video_export: !mac,
        live_recording: !mac,
        file_manager: if mac { "Finder" } else { "Explorer" },
    }
}

/// This build's capabilities.
pub const CAPABILITIES: Capabilities = for_os(std::env::consts::OS);

/// Features a command can require.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Feature {
    VideoExport,
    LiveRecording,
}

impl Capabilities {
    pub const fn has(&self, f: Feature) -> bool {
        match f {
            Feature::VideoExport => self.video_export,
            Feature::LiveRecording => self.live_recording,
        }
    }

    /// `Ok` when supported, otherwise the error a refused command returns.
    pub fn require(&self, f: Feature) -> Result<(), String> {
        if self.has(f) {
            return Ok(());
        }
        let what = match f {
            Feature::VideoExport => "video export",
            Feature::LiveRecording => "live recording",
        };
        Err(format!("{what} isn't available on {} yet", if self.os == "macos" { "macOS" } else { self.os }))
    }
}

/// Shorthand for commands: refuse unless this build supports `f`.
pub fn require(f: Feature) -> Result<(), String> {
    CAPABILITIES.require(f)
}

#[tauri::command]
pub fn get_capabilities() -> Capabilities {
    CAPABILITIES
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_keeps_every_feature() {
        let w = for_os("windows");
        assert_eq!(w.os, "windows");
        assert!(w.system_audio && w.device_pinning && w.media_controls);
        assert!(w.video_export && w.live_recording);
        assert!(w.capture_starts_immediately && !w.audio_permission);
        assert_eq!(w.now_playing, "system");
        assert_eq!(w.file_manager, "Explorer");
        assert!(w.require(Feature::VideoExport).is_ok());
        assert!(w.require(Feature::LiveRecording).is_ok());
    }

    #[test]
    fn macos_defers_video_and_asks_for_audio() {
        let m = for_os("macos");
        assert_eq!(m.os, "macos");
        assert!(m.system_audio && m.device_pinning && m.media_controls);
        assert!(!m.video_export && !m.live_recording);
        assert!(m.audio_permission && !m.capture_starts_immediately);
        assert_eq!(m.now_playing, "players");
        assert_eq!(m.file_manager, "Finder");
        assert_eq!(m.require(Feature::VideoExport).unwrap_err(), "video export isn't available on macOS yet");
        assert_eq!(m.require(Feature::LiveRecording).unwrap_err(), "live recording isn't available on macOS yet");
    }

    #[test]
    fn this_build_matches_its_os() {
        let expect = if cfg!(target_os = "macos") { "macos" } else { "windows" };
        assert_eq!(CAPABILITIES.os, expect);
        assert_eq!(CAPABILITIES.arch, std::env::consts::ARCH);
    }

    #[test]
    fn serializes_camel_case_for_the_web_side() {
        let v = serde_json::to_value(for_os("macos")).unwrap();
        assert_eq!(v["videoExport"], false);
        assert_eq!(v["liveRecording"], false);
        assert_eq!(v["audioPermission"], true);
        assert_eq!(v["captureStartsImmediately"], false);
        assert_eq!(v["nowPlaying"], "players");
        assert_eq!(v["fileManager"], "Finder");
    }
}
