//! Shared device-selection state.
//!
//! Cross-thread state between the Tauri command handlers and the pipeline:
//!  - `preference`: what the *user* wants (system default, or a pinned device).
//!    Mutated by Tauri command handlers; read by the audio pipeline thread.
//!  - `current`:    the device the pipeline is *actually* capturing from.
//!    Written by the pipeline thread on every successful (re)start; read by
//!    the `get_current_audio_device` command so the UI can label the source.
//!  - `begun`:      whether capture may start. On by default; on macOS it
//!    waits for the app (onboarding first explains the system-audio prompt).
//!  - capture health: when capture started and when it last heard a non-zero
//!    sample, so the app can tell "nothing playing" from "can't hear".

use parking_lot::Mutex;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Instant;

/// Public-facing description of an output device for the device picker UI:
/// a stable id (the Windows endpoint id, the macOS device UID) and its name.
#[derive(Clone, Debug, Serialize)]
pub struct DeviceInfo {
    pub id: String,
    pub name: String,
}

/// What the user has asked us to capture from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum DevicePreference {
    /// Follow the system default — auto-switch when it changes.
    Default,
    /// Stay on this specific device regardless of the system default:
    /// its stable id, and its display name as the fallback.
    Pinned { id: String, name: String },
}

/// Capture health for the app (`get_capture_health`).
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CaptureHealth {
    /// Capture may start (always on Windows; on macOS once the app asked).
    pub begun: bool,
    /// A capture is running.
    pub capturing: bool,
    /// Milliseconds since the running capture started (0 when none runs).
    pub since_start_ms: u64,
    /// Milliseconds since a non-zero sample was last heard; `None` if none
    /// has been heard since the app started.
    pub since_sound_ms: Option<u64>,
}

pub struct DeviceState {
    preference: Mutex<DevicePreference>,
    current: Mutex<String>,
    begun: AtomicBool,
    started: Mutex<Option<Instant>>,
    last_sound: Mutex<Option<Instant>>,
}

impl DeviceState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            preference: Mutex::new(DevicePreference::Default),
            current: Mutex::new(String::new()),
            begun: AtomicBool::new(crate::platform::CAPABILITIES.capture_starts_immediately),
            started: Mutex::new(None),
            last_sound: Mutex::new(None),
        })
    }

    pub fn preference(&self) -> DevicePreference {
        self.preference.lock().clone()
    }

    pub fn set_preference(&self, p: DevicePreference) {
        *self.preference.lock() = p;
    }

    pub fn current(&self) -> String {
        self.current.lock().clone()
    }

    /// The pipeline (re)started on `name`, or stopped (`""`).
    pub fn set_current(&self, name: String) {
        *self.started.lock() = if name.is_empty() { None } else { Some(Instant::now()) };
        *self.current.lock() = name;
    }

    pub fn begun(&self) -> bool {
        self.begun.load(Ordering::Relaxed)
    }

    pub fn begin(&self) {
        self.begun.store(true, Ordering::Relaxed);
    }

    /// The pipeline heard a non-zero sample.
    pub fn heard(&self, at: Instant) {
        *self.last_sound.lock() = Some(at);
    }

    pub fn health(&self, now: Instant) -> CaptureHealth {
        let ms = |t: Instant| now.saturating_duration_since(t).as_millis() as u64;
        let started = *self.started.lock();
        CaptureHealth {
            begun: self.begun(),
            capturing: started.is_some(),
            since_start_ms: started.map(ms).unwrap_or(0),
            since_sound_ms: self.last_sound.lock().map(ms),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn preference_round_trip() {
        let s = DeviceState::new();
        assert_eq!(s.preference(), DevicePreference::Default);
        let p = DevicePreference::Pinned { id: "uid-1".into(), name: "AirPods".into() };
        s.set_preference(p.clone());
        assert_eq!(s.preference(), p);
    }

    #[test]
    fn health_tracks_capture_and_sound() {
        let s = DeviceState::new();
        let t0 = Instant::now();
        let h = s.health(t0);
        assert!(!h.capturing);
        assert_eq!(h.since_start_ms, 0);
        assert_eq!(h.since_sound_ms, None);

        s.set_current("Speakers".into());
        let later = Instant::now() + Duration::from_millis(1500);
        let h = s.health(later);
        assert!(h.capturing);
        assert!(h.since_start_ms >= 1500);
        assert_eq!(h.since_sound_ms, None, "silence is not sound");

        s.heard(later);
        assert_eq!(s.health(later).since_sound_ms, Some(0));

        s.set_current(String::new());
        assert!(!s.health(later).capturing, "a stopped capture is not capturing");
    }

    #[test]
    fn begin_flag() {
        let s = DeviceState::new();
        s.begin();
        assert!(s.begun());
    }
}
