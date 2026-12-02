//! macOS Now Playing: polls Spotify and Apple Music (whichever plays, Spotify
//! first) over `osascript` and emits `media-session` like the Windows reader.
//!
//! - A player is asked only while it runs (`pgrep`), so sonora never launches
//!   one, and no Apple event is sent (no permission prompt) until it does.
//! - The first question asks the user's permission (Automation, per player).
//!   Refused: that player is left alone and `media-access` tells the app.
//! - Covers: Music hands over the bytes; Spotify gives an address on its image
//!   CDN, fetched once per track with curl (https, that host only).
//! - Visuals never depend on this: no player, no metadata, the audio still drives.

use std::io::Read;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use tauri::Emitter;

use super::players::{allowed_art_url, data_url, is_permission_error, parse_applescript_data, parse_state, Player, Reply};
use super::{MediaInfo, SharedMedia, MAX_ART_BYTES};

/// Poll while a player runs (ms); track changes show within this.
const POLL_MS: u64 = 1000;
/// Poll while none runs (ms): only `pgrep`, no Apple events.
const IDLE_MS: u64 = 2000;
/// A script that takes longer than this is abandoned (the player is busy).
const SCRIPT_TIMEOUT: Duration = Duration::from_secs(6);
/// The first question to a player may sit behind macOS's Automation consent
/// dialog until the user answers it.
const FIRST_TIMEOUT: Duration = Duration::from_secs(125);
/// A refused player is asked again this often (allowed later in System Settings: it comes back).
const RECHECK: Duration = Duration::from_secs(60);
/// A track whose cover didn't load is asked again on this many polls.
const ART_RETRIES: u32 = 5;

/// Run a process with a timeout → (success, stdout, stderr). The pipes are
/// drained on their own threads while it runs, so a large reply (Music's cover
/// as hex can be megabytes) never fills a pipe and stalls the child.
fn run(cmd: &mut Command, timeout: Duration) -> Option<(bool, String, String)> {
    let mut child = cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().ok()?;
    let drain = |pipe: Option<Box<dyn Read + Send>>| {
        std::thread::spawn(move || {
            let mut s = String::new();
            if let Some(mut p) = pipe {
                let _ = p.read_to_string(&mut s);
            }
            s
        })
    };
    let out = drain(child.stdout.take().map(|p| Box::new(p) as Box<dyn Read + Send>));
    let err = drain(child.stderr.take().map(|p| Box::new(p) as Box<dyn Read + Send>));
    let start = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if start.elapsed() < timeout => std::thread::sleep(Duration::from_millis(15)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
        }
    };
    // The pipes close when the child exits (or is killed), so the readers finish.
    let (out, err) = (out.join().unwrap_or_default(), err.join().unwrap_or_default());
    status.map(|s| (s.success(), out, err))
}

fn osascript(script: &str) -> Option<(bool, String, String)> {
    osascript_for(script, SCRIPT_TIMEOUT)
}

fn osascript_for(script: &str, timeout: Duration) -> Option<(bool, String, String)> {
    run(Command::new("/usr/bin/osascript").arg("-e").arg(script), timeout)
}

fn running(p: Player) -> bool {
    run(Command::new("/usr/bin/pgrep").arg("-xq").arg(p.process()), Duration::from_secs(2)).is_some_and(|(ok, _, _)| ok)
}

/// Spotify's cover (only from its CDN, size-capped) as a data: URL.
fn fetch_cover(url: &str) -> Option<String> {
    if !allowed_art_url(url) {
        return None;
    }
    let mut child = Command::new("/usr/bin/curl")
        .args(["-sfL", "--proto", "=https", "--max-time", "6", "--max-filesize", &MAX_ART_BYTES.to_string(), url])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let mut bytes = Vec::new();
    child.stdout.take()?.take(MAX_ART_BYTES as u64 + 1).read_to_end(&mut bytes).ok()?;
    let ok = child.wait().ok()?.success();
    if !ok {
        return None;
    }
    data_url(&bytes, MAX_ART_BYTES)
}

fn music_cover() -> Option<String> {
    let (ok, out, _) = osascript(&Player::Music.artwork_script()?)?;
    if !ok {
        return None;
    }
    data_url(&parse_applescript_data(&out)?, MAX_ART_BYTES)
}

/// Per-player memory: whether it ever answered, when it refused, the cover of the current track.
#[derive(Default)]
struct Seen {
    answered: bool,
    denied_at: Option<Instant>,
    key: String,
    art: String,
    art_tries: u32,
}

pub fn run_loop(app: tauri::AppHandle, state: SharedMedia) {
    let mut seen: [Seen; 2] = Default::default();
    let mut reported_denied: Vec<&'static str> = Vec::new();
    loop {
        let mut info: Option<MediaInfo> = None;
        let mut any_running = false;
        let mut paused: Option<MediaInfo> = None;
        for (i, p) in Player::ALL.into_iter().enumerate() {
            if seen[i].denied_at.is_some_and(|t| t.elapsed() < RECHECK) || !running(p) {
                continue;
            }
            any_running = true;
            let first = !seen[i].answered;
            let timeout = if first { FIRST_TIMEOUT } else { SCRIPT_TIMEOUT };
            let Some((ok, out, err)) = osascript_for(&p.state_script(first), timeout) else { continue };
            if !ok {
                if is_permission_error(&err) {
                    if seen[i].denied_at.is_none() {
                        eprintln!("Now Playing: Automation access to {} was refused", p.label());
                    }
                    seen[i].denied_at = Some(Instant::now());
                } else {
                    eprintln!("Now Playing: {} script failed: {}", p.label(), err.trim());
                }
                continue;
            }
            seen[i].answered = true;
            seen[i].denied_at = None;
            let Some(reply) = parse_state(&out) else { continue };
            let key = reply.key();
            let fetch = |r: &Reply| match p {
                Player::Spotify => fetch_cover(&r.art_url),
                Player::Music => music_cover(),
            };
            if key != seen[i].key {
                seen[i].key = key;
                seen[i].art_tries = 0;
                seen[i].art = fetch(&reply).unwrap_or_default();
            } else if seen[i].art.is_empty() && seen[i].art_tries < ART_RETRIES {
                // The player may set the cover a moment after the title, or a fetch failed.
                seen[i].art_tries += 1;
                seen[i].art = fetch(&reply).unwrap_or_default();
            }
            let m = reply.into_info(p, seen[i].art.clone());
            if m.playing {
                info = Some(m);
                break;
            }
            paused.get_or_insert(m);
        }
        let info = info.or(paused);
        {
            let mut cur = state.current.lock();
            if *cur != info {
                *cur = info.clone();
                let _ = app.emit("media-session", &info);
            }
            *state.active.lock() = info.as_ref().map(|m| m.app.clone()).unwrap_or_default();
        }
        let denied: Vec<&'static str> =
            Player::ALL.into_iter().enumerate().filter(|(i, _)| seen[*i].denied_at.is_some()).map(|(_, p)| p.label()).collect();
        if denied != reported_denied {
            reported_denied = denied.clone();
            let _ = app.emit("media-access", &denied);
        }
        std::thread::sleep(Duration::from_millis(if any_running { POLL_MS } else { IDLE_MS }));
    }
}

/// Previous / play-pause / next to the player that's showing (else the first running one).
pub fn control(action: &str, active: &str) -> Result<(), String> {
    let target = Player::ALL
        .into_iter()
        .find(|p| p.label() == active)
        .filter(|p| running(*p))
        .or_else(|| Player::ALL.into_iter().find(|p| running(*p)))
        .ok_or("no player is running")?;
    match osascript(&target.control_script(action)) {
        Some((true, _, _)) => Ok(()),
        Some((false, _, err)) => Err(err.trim().to_string()),
        None => Err("the player didn't answer".into()),
    }
}
