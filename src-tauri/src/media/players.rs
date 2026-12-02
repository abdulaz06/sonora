//! macOS Now Playing from Spotify and Apple Music, asked over AppleScript: the
//! scripts and the parsing of their replies. Pure text in, `MediaInfo` out, so
//! it is unit-tested on every platform; `mac.rs` runs the scripts.
//!
//! Why players and not "everything": the system-wide Now Playing service
//! (MediaRemote) is a private framework, closed to third-party apps since
//! macOS 15.4. Spotify and Music publish scripting dictionaries; asking them
//! needs the user's Automation permission, once per player.
#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use super::MediaInfo;

/// Field separator in a script's reply (ASCII unit separator: never in titles).
pub const SEP: char = '\u{1f}';

/// A player sonora can ask.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Player {
    Spotify,
    Music,
}

impl Player {
    pub const ALL: [Player; 2] = [Player::Spotify, Player::Music];

    pub fn bundle_id(self) -> &'static str {
        match self {
            Player::Spotify => "com.spotify.client",
            Player::Music => "com.apple.Music",
        }
    }

    /// The process name (`pgrep -x`), to check it runs without asking it.
    pub fn process(self) -> &'static str {
        match self {
            Player::Spotify => "Spotify",
            Player::Music => "Music",
        }
    }

    /// The name the app shows for it (and `MediaInfo::app`; album colours
    /// spot Spotify adverts by it).
    pub fn label(self) -> &'static str {
        match self {
            Player::Spotify => "Spotify",
            Player::Music => "Music",
        }
    }

    /// The state script: one line `state SEP title SEP artist SEP album SEP art-url`,
    /// or "" when the player isn't running or has stopped. The `is running`
    /// guard means sonora never launches a player; the timeout keeps a busy
    /// player from holding the poll. `first`: the first question to this
    /// player, which may wait on macOS's Automation consent dialog, so it gets
    /// two minutes instead of three seconds.
    pub fn state_script(self, first: bool) -> String {
        let art = match self {
            Player::Spotify => "artwork url of t",
            Player::Music => "\"\"",
        };
        format!(
            r#"if application id "{id}" is running then
  with timeout of {secs} seconds
    tell application id "{id}"
      if player state is stopped then return ""
      set t to current track
      set s to character id 31
      return (player state as text) & s & (name of t) & s & (artist of t) & s & (album of t) & s & ({art})
    end tell
  end timeout
end if
return """#,
            id = self.bundle_id(),
            secs = if first { 120 } else { 3 },
        )
    }

    /// Music only: the current cover as AppleScript data (`«data PNGf…»`), or "".
    pub fn artwork_script(self) -> Option<String> {
        match self {
            Player::Spotify => None,
            Player::Music => Some(format!(
                r#"if application id "{id}" is running then
  with timeout of 5 seconds
    tell application id "{id}"
      if (count of artworks of current track) is 0 then return ""
      return raw data of artwork 1 of current track
    end tell
  end timeout
end if
return """#,
                id = self.bundle_id(),
            )),
        }
    }

    /// Previous / play-pause / next, sent only while the player runs.
    pub fn control_script(self, action: &str) -> String {
        let verb = match action {
            "prev" => "previous track",
            "next" => "next track",
            _ => "playpause",
        };
        format!(
            r#"if application id "{id}" is running then
  with timeout of 3 seconds
    tell application id "{id}" to {verb}
  end timeout
end if"#,
            id = self.bundle_id(),
        )
    }
}

/// What a state reply says, before the cover is attached.
#[derive(Clone, Debug, PartialEq)]
pub struct Reply {
    pub playing: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    /// Spotify's cover address ("" for Music, which hands over the bytes).
    pub art_url: String,
}

/// Parse a state reply; `None` for "" (not running, stopped) or a malformed line.
pub fn parse_state(reply: &str) -> Option<Reply> {
    let line = reply.trim_end_matches(['\r', '\n']);
    if line.is_empty() {
        return None;
    }
    let mut f = line.split(SEP);
    let state = f.next()?.trim();
    let title = f.next()?.trim().to_string();
    let artist = f.next().unwrap_or("").trim().to_string();
    let album = f.next().unwrap_or("").trim().to_string();
    let art_url = f.next().unwrap_or("").trim().to_string();
    if title.is_empty() || title == "missing value" {
        return None;
    }
    let clean = |s: String| if s == "missing value" { String::new() } else { s };
    Some(Reply { playing: state == "playing", title, artist: clean(artist), album: clean(album), art_url: clean(art_url) })
}

impl Reply {
    /// The track identity (a new key fetches a new cover).
    pub fn key(&self) -> String {
        format!("{}\u{0}{}\u{0}{}", self.title, self.artist, self.album)
    }

    pub fn into_info(self, player: Player, art: String) -> MediaInfo {
        MediaInfo {
            title: self.title,
            artist: self.artist,
            album: self.album,
            art,
            playing: self.playing,
            app: player.label().into(),
            can_prev: true,
            can_next: true,
            can_play_pause: true,
        }
    }
}

/// Only Spotify's own image CDN is fetched for covers (https, one host): the
/// one network request Now Playing makes on macOS, for the artwork the
/// player itself is showing.
pub fn allowed_art_url(url: &str) -> bool {
    url.strip_prefix("https://i.scdn.co/image/")
        .is_some_and(|rest| !rest.is_empty() && rest.chars().all(|c| c.is_ascii_alphanumeric()))
}

/// AppleScript data as osascript prints it (`«data PNGf89504E47…»`) → bytes.
pub fn parse_applescript_data(reply: &str) -> Option<Vec<u8>> {
    let s = reply.trim();
    let inner = s.strip_prefix("«data ")?.strip_suffix('»')?;
    // Four-character type code, then hex.
    let hex = inner.get(4..)?;
    if hex.is_empty() || hex.len() % 2 != 0 {
        return None;
    }
    (0..hex.len()).step_by(2).map(|i| u8::from_str_radix(&hex[i..i + 2], 16).ok()).collect()
}

/// Image bytes → a data: URL (PNG or JPEG by signature); `None` when too big or not an image.
pub fn data_url(bytes: &[u8], max: usize) -> Option<String> {
    use base64::Engine;
    if bytes.is_empty() || bytes.len() > max {
        return None;
    }
    let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else {
        return None;
    };
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// osascript's error text says Automation was refused (errAEEventNotPermitted).
pub fn is_permission_error(stderr: &str) -> bool {
    stderr.contains("-1743") || stderr.contains("Not authorized to send Apple events")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(fields: &[&str]) -> String {
        fields.join(&SEP.to_string()) + "\n"
    }

    #[test]
    fn parses_a_playing_spotify_track() {
        let r = parse_state(&line(&["playing", "Aftermath", "Artist A", "Album A", "https://i.scdn.co/image/ab67616d0000b273abc"])).unwrap();
        assert!(r.playing);
        assert_eq!(r.title, "Aftermath");
        assert_eq!(r.artist, "Artist A");
        assert_eq!(r.album, "Album A");
        assert!(allowed_art_url(&r.art_url));
        let info = r.into_info(Player::Spotify, String::new());
        assert_eq!(info.app, "Spotify");
        assert!(info.can_prev && info.can_next && info.can_play_pause);
    }

    #[test]
    fn paused_music_and_missing_values() {
        let r = parse_state(&line(&["paused", "Track", "missing value", "missing value", ""])).unwrap();
        assert!(!r.playing);
        assert_eq!(r.artist, "");
        assert_eq!(r.album, "");
        assert_eq!(r.art_url, "");
    }

    #[test]
    fn nothing_playing_is_none() {
        assert_eq!(parse_state(""), None);
        assert_eq!(parse_state("\n"), None);
        assert_eq!(parse_state(&line(&["playing", "", "a", "b", ""])), None);
        assert_eq!(parse_state("garbage"), None, "a line without fields is not a track");
    }

    #[test]
    fn keys_change_with_the_track() {
        let a = parse_state(&line(&["playing", "One", "X", "Y", ""])).unwrap();
        let b = parse_state(&line(&["paused", "One", "X", "Y", ""])).unwrap();
        let c = parse_state(&line(&["playing", "Two", "X", "Y", ""])).unwrap();
        assert_eq!(a.key(), b.key(), "pausing is the same track");
        assert_ne!(a.key(), c.key());
    }

    #[test]
    fn only_spotify_cdn_covers_are_fetched() {
        assert!(allowed_art_url("https://i.scdn.co/image/ab67616d0000b273e8b066f70c206551210d902b"));
        assert!(!allowed_art_url("http://i.scdn.co/image/abc"));
        assert!(!allowed_art_url("https://i.scdn.co.evil.example/image/abc"));
        assert!(!allowed_art_url("https://i.scdn.co/image/../x"));
        assert!(!allowed_art_url("https://i.scdn.co/image/"));
        assert!(!allowed_art_url("https://example.com/image/abc"));
        assert!(!allowed_art_url("file:///etc/passwd"));
    }

    #[test]
    fn decodes_applescript_picture_data() {
        let bytes = parse_applescript_data("«data PNGf89504E470D0A1A0A»\n").unwrap();
        assert_eq!(bytes, vec![0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        assert!(data_url(&bytes, 1000).unwrap().starts_with("data:image/png;base64,"));
        let jpeg = parse_applescript_data("«data JPEGFFD8FFE0»").unwrap();
        assert!(data_url(&jpeg, 1000).unwrap().starts_with("data:image/jpeg;base64,"));
        assert_eq!(parse_applescript_data(""), None);
        assert_eq!(parse_applescript_data("«data PNGf123»"), None, "odd hex");
        assert_eq!(parse_applescript_data("«data PNGfZZ»"), None, "not hex");
        assert_eq!(data_url(&[1, 2, 3], 1000), None, "not an image");
        assert_eq!(data_url(&bytes, 4), None, "too big");
    }

    #[test]
    fn scripts_never_launch_a_player() {
        for p in Player::ALL {
            assert!(p.state_script(false).starts_with(&format!("if application id \"{}\" is running then", p.bundle_id())));
            for a in ["prev", "playpause", "next"] {
                assert!(p.control_script(a).starts_with("if application id"));
            }
        }
        assert!(Player::Music.artwork_script().unwrap().contains("is running"));
        assert!(Player::Spotify.state_script(true).contains("with timeout of 120 seconds"), "room for the consent dialog");
        assert!(Player::Spotify.state_script(false).contains("with timeout of 3 seconds"));
        assert!(Player::Spotify.artwork_script().is_none());
        assert!(Player::Spotify.control_script("prev").contains("previous track"));
        assert!(Player::Music.control_script("next").contains("next track"));
        assert!(Player::Music.control_script("playpause").contains("playpause"));
    }

    #[test]
    fn spots_refused_automation() {
        assert!(is_permission_error("execution error: Not authorized to send Apple events to Spotify. (-1743)"));
        assert!(!is_permission_error("execution error: Spotify got an error: Can't get current track. (-1728)"));
    }
}
