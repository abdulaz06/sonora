# sonora on macOS (1.3)

Native macOS support: one repository, one app, one release. Apple Silicon first; Intel builds when they pass. macOS 14.2 Sonoma or later. Decision record: DECISIONS D109.

> **Status: builds, links and bundles on GitHub's macOS runner (CI); not yet run on a Mac.** Nothing here is production-ready until the [acceptance checklist](#5-acceptance-checklist-on-the-macbook) passes on the MacBook. The table below says how each part was checked.

| Part | How it was checked on Windows | Still needs the Mac |
|---|---|---|
| macOS Rust backend (tap capture, devices, Now Playing, tray, gating) | `cargo check` and `cargo clippy -D warnings` for `aarch64-apple-darwin` and `x86_64-apple-darwin` against the real objc2 bindings; on GitHub's `macos-15` runner: Clippy, `cargo test`, and a linked, bundled, ad-hoc-signed Apple Silicon app and DMG (CI `macos` job) | running, every behaviour |
| Pure logic (frames, players parsing, capabilities, device state) | `cargo test` (runs on Windows) | — |
| Web side on WebKit | `scripts/webkit-audit.mjs`: all 31 style × look × view combos in Playwright WebKit vs Chromium: no errors, identical frames | ANGLE-on-Metal, Apple GPU, Retina, refresh rates, performance |
| Release pipeline | `assemble.mjs` rebuilt v1.2.1's latest.json from the real assets: identical keys, URLs and signatures; minisign verifier checked against the real 1.2.1 signature | the first CI run on `macos-15` |
| Website | astro check, verify-site download checks with mocked Mac / Windows / phone visitors | — |

## 1. Architecture

Shared, unchanged: every style, look, view, filter, palette, the DSP (`sonora-dsp`) and its WASM twin, events and beat sync, settings, the menu and onboarding, Set Mode, the controller (BroadcastChannel between two windows of one origin: present in WebKit per the audit; delivery between two WKWebView windows to verify on the Mac), the update experience.

Platform-specific, behind narrow seams:

| Seam | Windows (unchanged) | macOS |
|---|---|---|
| `src-tauri/src/platform.rs` | one capabilities table, `get_capabilities`; commands call `platform::require(...)` | same table, video features off |
| `audio/capture.rs` / `audio/capture_macos.rs` (selected by `#[path]` in `audio/mod.rs`) | cpal WASAPI loopback (cpal is now a Windows-only dependency) | Core Audio process tap (objc2-core-audio): `CATapDescription` (global stereo tap excluding sonora, or a tap of the pinned device's first stream), unmuted, private; a private aggregate device holding only the tap (the output device isn't a sub-device: that would open its microphone, e.g. AirPods dropping to call quality); an IO proc into the same ring buffer and capture clock; listeners for the device dying and the tap's format or the device rate changing; RAII teardown |
| `audio/mod.rs` pipeline | identical loop: 1 s device poll, 500 ms debounce, 3 s watchdog, silence fill | same loop; waits for `audio_begin` before the first tap (onboarding explains the prompt first); capture health (`get_capture_health`) |
| `media/` | Windows media session (any player) | `media/mac.rs` asks Spotify and Apple Music over `osascript` (never launches a player: `pgrep` first and an `is running` guard in every script); covers from Music's own artwork, or Spotify's CDN (`https://i.scdn.co/image/…` only, via curl) |
| `out/` export + recording | Media Foundation AAC, `Videos\sonora` | every command refuses (`video export isn't available on macOS yet`); the web side never offers them |
| tray | 32 px tile, left click toggles the window | template icon in the menu bar (tinted for light / dark), click opens the menu; no Record / Export items; Dock icon reopens the window (`RunEvent::Reopen`); Tauri's default macOS app menu (About, Hide, Quit, Edit, View › Enter Full Screen, Window) |
| web side | `src/app/capabilities.ts`: loads the table, decides `videoIo`, `recorder`, `revealFile`, the E / F9 keys, the Recording section; the OS's words (PC / Mac, "Follow Windows / macOS", GPU advice) | same |
| bundle | `tauri.conf.json` (NSIS, MSI) | `tauri.macos.conf.json` merged on macOS (app, dmg, `minimumSystemVersion` 14.2, hardened runtime, entitlements), `Info.plist` (usage strings), `macos/sonora.entitlements` |

Adding macOS video later: give `out/aac.rs` a macOS encoder (AudioToolbox) and a Movies folder in `out/mod.rs`, flip `video_export` / `live_recording` in `platform::for_os`, check WebCodecs in WKWebView. The web side's export and recording code then turns on unchanged.

### Permissions

- **System Audio Recording** (`NSAudioCaptureUsageDescription`). macOS asks the first time a tap starts. There is no public API to read or request it, and a denied tap is silent, not an error. So: onboarding's audio check says macOS will ask and to choose Allow, starts capture then (`audio_begin`), and lists the setting in its troubleshooting with an **Open System Settings** button. If capture has run 8 s, nothing was ever heard and a player says it's playing, a toast points to the setting (once).
- **Automation** (`NSAppleEventsUsageDescription`, entitlement `com.apple.security.automation.apple-events`). macOS asks once per player when sonora first asks it. Refused (error −1743): that player is left alone and a toast says where to allow it. The visuals never depend on it.
- Settings: `x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture` (Screen & System Audio Recording). The audio-only anchor isn't documented, so this opens the pane that holds both lists.

### Parity

| Feature | Windows | macOS 1.3 |
|---|---|---|
| System audio, no driver | ✓ WASAPI loopback | ✓ process tap (14.2+) |
| Follow the default output, switch on change | ✓ | ✓ (rebuilds the tap) |
| Pin a device | ✓ endpoint id | ✓ device UID |
| Recover from unplug / sleep / stalls | ✓ | ✓ listeners + watchdog (to verify) |
| All styles, looks, views, filters, palettes, Set Mode | ✓ | ✓ (WebKit-audited; Metal to verify) |
| Controller window | ✓ | ✓ |
| Now Playing title / artist / album / cover | ✓ any player | ✓ Spotify, Apple Music |
| Album colours | ✓ | ✓ (Spotify / Music covers) |
| Previous / play-pause / next | ✓ | ✓ Spotify, Apple Music |
| Video export | ✓ | — deferred |
| Live recording | ✓ | — deferred |
| Tray / menu bar | ✓ | ✓ (no Record / Export) |
| Fullscreen on a chosen display | ✓ | ✓ native full screen (own Space) |
| In-app updates | ✓ | ✓ (from the first signed release) |
| Settings | `%APPDATA%\com.abdul.sonora` | `~/Library/Application Support/com.abdul.sonora` |

## 2a. The CI development build (no tools on the Mac)

Every push to `feature/macos` runs the `ci` workflow; its `macos` job builds `sonora_<version>_aarch64.dmg` (ad-hoc signed, hardened runtime, no updater files) and uploads it as the run's **sonora-macos-dev** artifact (kept 7 days). The job asserts the bundle id `com.abdul.sonora`, `LSMinimumSystemVersion` 14.2, both usage strings, arm64, an ad-hoc signature with the runtime flag, both entitlements, and that the DMG mounts with `sonora.app` and the Applications link.

**Install**
1. Open the run (Actions › ci › the latest run on `feature/macos`), download **sonora-macos-dev** (GitHub serves it as a zip; Safari usually unzips it to the `.dmg`).
2. Open the DMG, drag **sonora** onto **Applications**, eject the DMG.
3. First open (ad-hoc signed and downloaded, so Gatekeeper blocks it): open `/Applications/sonora.app` once, choose **Done** on the warning, then System Settings › Privacy & Security › scroll to *"sonora" was blocked* › **Open Anyway** › confirm with your password / Touch ID. From then on it opens normally.
   Terminal alternative: `xattr -dr com.apple.quarantine /Applications/sonora.app`, then open it.
4. Replacing a build: quit sonora, drag the new one over the old (Replace). macOS may ask for the permissions again (a new ad-hoc signature); if it doesn't hear audio, run `tccutil reset AudioCapture com.abdul.sonora` and reopen.

The version in the file name is the branch's current version (1.2.1); it is a development build and never updates itself to a release (it has no updater files, and releases have no Mac entry yet).

**Diagnostics when something fails**
- *Live log:* quit sonora, then in Terminal: `/Applications/sonora.app/Contents/MacOS/sonora 2>&1 | tee ~/Desktop/sonora-log.txt`. It prints the audio lines (`Audio capture started on …`, `Audio tap: … Hz, … ch …`, device changes, Now Playing refusals). Only do this after the app's own permissions are granted (from Terminal, macOS attributes new permission prompts to Terminal).
- *Unified log (no Terminal launch needed):* `log show --last 10m --predicate 'process == "sonora" OR subsystem == "com.apple.coreaudio" OR (subsystem == "com.apple.TCC" AND eventMessage CONTAINS[c] "sonora")' --info > ~/Desktop/sonora-unified.txt`
- *Crash:* Console.app › Crash Reports › `sonora-*.ips` (or `~/Library/Logs/DiagnosticReports/`).
- *Web side:* Safari › Settings › Advanced › Show features for web developers; then the Develop menu shows sonora's window for its console (development builds of WKWebView may not be inspectable; if absent, the live log above is the source).
- *Audio devices:* `system_profiler SPAudioDataType > ~/Desktop/audio.txt`; Audio MIDI Setup shows any leftover "sonora system audio" device (there should be none).
- *Permissions:* System Settings › Privacy & Security › Screen & System Audio Recording, and › Automation › sonora.
- Send the files plus macOS version (` sw_vers`), Mac model and what you did.

## 2. Build and run on the MacBook

### Get the branch onto the Mac without CI (a git bundle)

On Windows, the branch is bundled into one file:

```powershell
git bundle create verify\macos\sonora-feature-macos.bundle feature/macos
```

Copy `verify\macos\sonora-feature-macos.bundle` to the Mac (AirDrop, USB stick, a shared folder), then on the Mac:

```sh
git clone -b feature/macos ~/Downloads/sonora-feature-macos.bundle ~/sonora
cd ~/sonora
git config core.hooksPath .githooks
```

(Or skip all of this and use the CI development build, section 2a.)

### One-time tools (Apple Silicon)

```sh
xcode-select --install                       # Command Line Tools (clang, codesign, the SDK)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh   # Rust (stable)
source "$HOME/.cargo/env"
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
# Node 22: from nodejs.org, or `brew install node@22`
```

### Build and open

```sh
npm ci
npm run gen:audio
cargo test --workspace && npx tsc --noEmit && npm test     # the checks CI runs
npx tauri build --target aarch64-apple-darwin --bundles app,dmg \
  --config '{"bundle":{"createUpdaterArtifacts":false}}'
open target/aarch64-apple-darwin/release/bundle/macos/sonora.app
```

Test the bundled `.app`, not `tauri dev`: from a terminal, macOS asks the terminal for the audio permission instead of sonora. The `--config` flag skips the updater archive, which needs the private signing key. A locally built app isn't quarantined, so it opens directly.

Each ad-hoc build has a new code signature, so macOS may ask for the permissions again. To start over:

```sh
tccutil reset AudioCapture com.abdul.sonora
tccutil reset AppleEvents com.abdul.sonora
rm -rf ~/Library/Application\ Support/com.abdul.sonora     # settings (first-run again)
```

(If `tccutil` doesn't accept `AudioCapture`, switch sonora off and on again in System Settings › Privacy & Security › Screen & System Audio Recording.)

Logs: `/Applications/sonora.app/Contents/MacOS/sonora` run from Terminal prints the audio lines (`Audio capture started on …`, `Audio tap: 48000 Hz, 2 ch …`). Permissions asked while running it this way go to Terminal, so use it for logs only after the app's own permissions are settled.

## 3. Apple Developer account, signing and notarization

Needed for anything you hand to other people: without a Developer ID signature and notarization, Gatekeeper blocks a downloaded app. The release workflow never attaches unsigned Mac builds, so the website shows no Mac download until this is done.

1. **Join the Apple Developer Program** (developer.apple.com/programs, US$99/year, individual is fine). Note your **Team ID** (Membership details).
2. **Developer ID Application certificate** (only the Account Holder can create it): on the Mac, Keychain Access › Certificate Assistant › Request a Certificate From a Certificate Authority (saved to disk), then developer.apple.com › Certificates › + › **Developer ID Application** (G2 Sub-CA), upload the request, download and double-click the certificate.
3. **Export it**: Keychain Access › login › My Certificates › the "Developer ID Application: …" entry (with its key) › Export as `.p12` with a strong password. Then:
   ```sh
   base64 -i DeveloperID.p12 | pbcopy        # the APPLE_CERTIFICATE secret
   security find-identity -v -p codesigning  # copy "Developer ID Application: Name (TEAMID)"
   ```
4. **Notarization key** (recommended over an Apple ID password): App Store Connect › Users and Access › Integrations › App Store Connect API › Team Keys › + (access: Developer). Download `AuthKey_XXXXXXXXXX.p8` once; note the **Key ID** and the **Issuer ID**.
5. **GitHub secrets** (repository › Settings › Secrets and variables › Actions):

| Secret | Value |
|---|---|
| `APPLE_CERTIFICATE` | base64 of the .p12 |
| `APPLE_CERTIFICATE_PASSWORD` | the .p12 password |
| `APPLE_SIGNING_IDENTITY` | `Developer ID Application: Name (TEAMID)` |
| `APPLE_API_KEY` | the Key ID |
| `APPLE_API_ISSUER` | the Issuer ID |
| `APPLE_API_KEY_P8` | the whole contents of the .p8 file |
| *(instead of the three API secrets)* `APPLE_ID`, `APPLE_PASSWORD` (an app-specific password from appleid.apple.com), `APPLE_TEAM_ID` | |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | already set (the updater key; never change it, or installed copies stop updating) |

Delete the .p12 and .p8 from disk once stored (keep offline backups). Never commit them.

`scripts/release/macos-build.sh` drops empty secrets (the Tauri bundler fails on an empty `APPLE_CERTIFICATE`), signs with hardened runtime and the entitlements, lets the bundler notarize and staple the `.app`, then notarizes and staples the DMG itself, and checks `codesign`, `spctl`, `stapler`, the entitlements and the plist before collecting the files.

To try signing locally first: import the .p12 into your login keychain, then `APPLE_SIGNING_IDENTITY="Developer ID Application: …" npx tauri build --target aarch64-apple-darwin --bundles app,dmg --config '{"bundle":{"createUpdaterArtifacts":false}}'` and `codesign -dvv --entitlements - target/aarch64-apple-darwin/release/bundle/macos/sonora.app`.

## 4. Releases and updates

1. `node scripts/version.mjs set 1.3.0`, write `DOCS/release-notes/v1.3.0.md`, commit, tag `v1.3.0`, push the tag.
2. `release.yml`: preflight (one version everywhere, matching the tag; notes exist) → `windows` (tests, NSIS + MSI, signed updater files) and `macos` (Apple Silicon required, Intel optional; tests, DMG + `sonora_<v>_aarch64.app.tar.gz` + `.sig`) in parallel → `assemble`: Mac files are kept only when Developer ID signed **and** notarized; every updater signature is verified against the public key in `tauri.conf.json`; one `latest.json` is written; a **draft** release is created with everything. A failed build leaves no release; nothing edits a shared manifest.
3. Check the draft on GitHub, then **Actions › publish › Run workflow** with the tag (optionally add required reviewers to the `release` environment). It re-checks the draft (version, keys, every URL inside the release, signatures present) and publishes. Only then do the updater (`releases/latest/download/latest.json`) and the website see it.

`latest.json` keys: `windows-x86_64` (the MSI, as every 1.x release), `windows-x86_64-msi`, `windows-x86_64-nsis` (installed copies look up their installer's key first), `darwin-aarch64` and `darwin-aarch64-app` (and `darwin-x86_64(-app)` when an Intel or universal build is included). Windows copies update exactly as before; Mac copies update from the first release after the one they installed.

Website: the Mac button, requirement, steps and the "video export and recording are Windows-only for now" line appear only when the latest published release has a DMG. Mac visitors then get the DMG, Windows visitors the installer they get today, both see the other platform's link.

## 5. Acceptance checklist on the MacBook

Record the macOS version, Mac model, and pass / fail / note for each. Use a bundled `.app` (section 2), later the signed DMG.

**Install and first launch**
- [ ] DMG opens with the app and an Applications link; drag-install works; the app opens (signed build: no Gatekeeper warning)
- [ ] Dock icon, menu bar icon (tinted correctly in light and dark menu bars), app menu (About sonora, Hide, Quit ⌘Q), Edit menu works in text fields
- [ ] Onboarding: the intro says "Mac"; the audio check explains the prompt; macOS asks for **System Audio Recording** only when the audio check opens (not at launch)
- [ ] Allow → the meter moves and "got it" shows within a few seconds of music
- [ ] Repeat with **Don't Allow** (`tccutil reset AudioCapture com.abdul.sonora`): troubleshooting lists the setting; **Open System Settings** opens Screen & System Audio Recording; after allowing and reopening, sound arrives; with music playing in Spotify and still denied, the "can't hear your Mac" toast appears after ~8 s, once
- [ ] Skip intro on a fresh install: capture still starts (the prompt appears then)
- [ ] Second launch: no prompt, capture starts at once

**System audio**
- [ ] Spotify, Apple Music, Safari/Chrome (YouTube), a game, system sounds all drive the visuals
- [ ] Playback is unchanged: no mute, no volume change, no glitch, no latency added; the orange microphone dot never appears (note which indicator macOS does show for system audio recording, if any); "sonora system audio" never appears in Sound settings or other apps' device lists
- [ ] Silence: visuals decay and rest; no stutter; CPU low
- [ ] Levels, beat sync and drops feel the same as on Windows with the same song (compare side by side if possible)
- [ ] Built-in speakers, wired headphones, **AirPods** (connect while playing: switches within ~2 s; make a call / use the AirPods mic so they switch profile, then back), a USB / HDMI / AirPlay output
- [ ] Default-device switching in Control Centre follows within ~2 s; Settings › Audio "Listen to" lists the outputs; pinning one stays on it while the default changes; unplugging the pinned device stops capture cleanly, plugging it back resumes
- [ ] A multichannel interface (if available): still hears audio (note the level)
- [ ] Sleep 1 min and 10 min with music, wake: capture resumes within a few seconds without restarting the app
- [ ] Quit (⌘Q, menu bar Quit): no hang; relaunch works; no leftover aggregate device in Audio MIDI Setup

**Now Playing and album colours**
- [ ] Spotify running: macOS asks once to let sonora control Spotify; Allow → title, artist, cover; album colours follow; prev / play-pause / next work; ads keep your palette
- [ ] Apple Music: the same (its own prompt); a track without artwork falls back cleanly
- [ ] Neither running: nothing is launched by sonora (watch the Dock for a minute); no prompts
- [ ] Deny Automation for one player: the toast says where to allow it; visuals and the other player unaffected
- [ ] Set Mode switches on drops and track changes (Spotify playing), and on drops with no metadata (Safari playing)

**Styles and rendering (Medium, then High; also Auto)**
- [ ] Ink (glow, marble, sumi × depth / flat), Silk (silk, helix × views), Wisp (ground, tunnel × views), Warp, Voyage (void, city, ocean), Glass (bubbles, fins, slats, chrome), Echo (glow, trace, visor, mask), classic Aura and Halo, every filter (glyph sizes, reeded angles), every palette, album palettes, light looks
- [ ] Sharp on Retina (no blur, correct size), smooth on 120 Hz ProMotion (Settings › Performance shows the refresh rate; Show FPS ~120 on Medium) and at 60 Hz
- [ ] First switch to Glass / Voyage Void: note the shader compile pause (Windows: ~0.8–1.7 s)
- [ ] 20 minutes of Set Mode: no slowdown, no growing memory (Activity Monitor: sonora and its WebContent process), fans / temperature reasonable on battery
- [ ] Fullscreen (F, ⌃⌘F, the HUD button): native full screen in its own Space; Esc / F leaves; Mission Control and Spaces behave; the menu bar and Dock hide

**Displays and controller**
- [ ] External display: Settings › Output picks a display; fullscreen lands there; unplugging it brings the window back
- [ ] Controller (R, or the menu bar): opens on the other display; live preview, now playing, Set Mode, styles, palettes all work; closing it never stops the output
- [ ] Window size and position persist across launches; a saved position on a missing display recentres

**Deferred features are really gone**
- [ ] No Export button, no E or F9 action, no Recording section in Settings, no Record / Export in the menu bar or the controller, the keys list has no E / F9

**Updates (signed releases)**
- [ ] With 1.3.0 installed from the published DMG, publish 1.3.1 through the pipeline: the "sonora 1.3.1 is available" toast appears, Install downloads, verifies and relaunches into 1.3.1, permissions are kept
- [ ] A Windows 1.2.1 install updates to 1.3.0 in place

## 6. Known limits and risks

- Now Playing on macOS covers Spotify and Apple Music only (the system-wide service is private and closed to third-party apps since macOS 15.4). Browsers and other players: visuals and Set Mode work from the audio; no title or cover.
- No public way to read the audio permission: a denied tap and true silence look the same; sonora infers it from silence plus a player that says it's playing.
- A global tap on a device with more than two output channels has been reported to come in at a lower level; the analysis normalises, but note it in testing.
- Refused Automation is re-checked every minute, so allowing a player in System Settings brings Now Playing back without a restart. The first question to each player waits up to two minutes for the consent dialog.
- Spotify covers are fetched from Spotify's image CDN (the same image the Spotify app shows): the only network request Now Playing makes on macOS. Apple Music covers come from the app.
- Bluetooth profile switches (AirPods mic) change the sample rate; the stream is flagged and rebuilt, with the analyser re-created at the new rate.
- Intel: compiled (type-checked) and built in CI when it passes; not tested on hardware. Apple Silicon is the launch target.
- `tauri.macos.conf.json` uses ad-hoc signing (`-`) unless `APPLE_SIGNING_IDENTITY` is set, so local and CI test builds work without an account.
