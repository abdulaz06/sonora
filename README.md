<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="DOCS/brand/sonora-lockup-bone.svg">
    <img src="DOCS/brand/sonora-lockup-night.svg" alt="sonora" width="360">
  </picture>
</p>

<p align="center"><strong>see your music.</strong><br>a visual instrument for whatever’s playing — a Windows music visualizer that listens to your PC and paints it, live, in time with every beat.</p>

<p align="center">
  <a href="https://github.com/abdulaz06/sonora/releases/latest"><img alt="Download the latest release for Windows" src="https://img.shields.io/github/v/release/abdulaz06/sonora?label=download%20for%20windows&style=for-the-badge&color=ECE7DF&labelColor=08080A"></a>
</p>
<p align="center"><a href="https://sonoravisuals.com"><strong>sonoravisuals.com</strong></a> · <a href="https://sonoravisuals.com/live">try it live in your browser</a> · <a href="https://sonoravisuals.com/media/sonora-trailer.mp4">watch the trailer</a> · <a href="https://sonoravisuals.com/engineering">how it works</a></p>

<p align="center"><a href="https://sonoravisuals.com/media/sonora-trailer.mp4"><img src="DOCS/assets/sonora-trailer.webp" alt="The sonora trailer (music: Kanye West, I Wonder): Silk and Voyage in the Graduation cover's colours" width="900"></a></p>
<p align="center"><sub>rendered by the engine on an original demo track · <a href="https://www.youtube.com/watch?v=kDKyOMpcxeI">early version (v0.1) demo</a></sub></p>

## Styles

Seven art styles, each with its own looks and views. Every frame below is a real render from the engine.

| | | |
|---|---|---|
| <img src="src/assets/media/ink-glow-640.webp" alt="Ink Glow"><br>**Ink** · Glow — liquid ink that blooms on every kick | <img src="src/assets/media/ink-marble-640.webp" alt="Ink Marble"><br>**Ink** · Marble — two-tone marbling | <img src="src/assets/media/ink-sumi-640.webp" alt="Ink Sumi"><br>**Ink** · Sumi — black ink on bone paper |
| <img src="src/assets/media/silk-640.webp" alt="Silk"><br>**Silk** — millions of points of light pulled into threads | <img src="src/assets/media/wisp-640.webp" alt="Wisp"><br>**Wisp** — three flames shedding smoke rings on the bass | <img src="src/assets/media/wisp-tunnel-640.webp" alt="Wisp Tunnel"><br>**Wisp** · Tunnel — chase the flames down an endless tunnel |
| <img src="src/assets/media/warp-640.webp" alt="Warp"><br>**Warp** — hyperspace that follows the song’s pace | <img src="src/assets/media/voyage-640.webp" alt="Voyage"><br>**Voyage** — a flight through a 3D fractal | <img src="src/assets/media/voyage-city-640.webp" alt="Voyage City"><br>**Voyage** · City — a curved world wraps around it |
| <img src="src/assets/media/glass-chrome-640.webp" alt="Glass Chrome"><br>**Glass** · Chrome — mirror-ball planets ringing on every kick | <img src="src/assets/media/echo-glow-640.webp" alt="Echo Glow"><br>**Echo** · Glow — a dancer of light on your beat | <img src="src/assets/media/silk-helix-depth-640.webp" alt="Silk Helix"><br>**Silk** · Helix — threads twisting round a ringed column |

Looks: Ink (Glow, Marble, Sumi), Silk (Silk, Helix), Wisp Depth (Ground, Tunnel), Voyage (Void, City, Ocean), Glass (Bubbles, Fins, Slats, Chrome), Echo (Glow, Trace, Visor, Mask). Views: **Depth** (a 3D camera that glides, banks on beats and lurches on drops) or **Flat** (a 2D canvas) for Ink, Silk and Wisp. Filters (Glyph, Reeded glass) go over any of them. Aura and Halo from v0.1 live under *Show classic styles*.

## What’s new in 1.2.1

- **Echo stays on its feet.** No floor moves or jumps, and moves never repeat back to back.

## What’s new in 1.2

- **Glass.** Bubbles that swell on the kick and slow to bullet time on the drop under a soap film; Fins, an endless ribbon of glass under the stars; Slats, a ribbon of glass slats twisting with the bars; Chrome, a universe of mirror-ball planets you weave through, rings running across them on every kick.
- **Echo.** A dancer on your beat: real dance moves retimed so the steps land on it, trailing echoes that fan out on the drop. As light (Glow), as coloured echoes (Trace), or in a sharp suit and robot helmet (Visor, Mask). Its own sliders: Glow and Move changes.
- **Silk · Helix.** Threads twisting into a column ringed like a planet; Depth circles it, Flat looks down it.
- **Filters.** Glyph and Reeded glass go over any style (`G`).
- **Sharper menus**: every thumbnail and preview re-rendered at full HD. And a plain-words page on [how sonora listens](https://sonoravisuals.com/how-it-listens).

| | | |
|---|---|---|
| <img src="src/assets/media/glass-bubbles-640.webp" alt="Glass Bubbles"><br>**Glass** · Bubbles | <img src="src/assets/media/glass-chrome-640.webp" alt="Glass Chrome"><br>**Glass** · Chrome | <img src="src/assets/media/glass-fins-640.webp" alt="Glass Fins"><br>**Glass** · Fins |
| <img src="src/assets/media/echo-glow-640.webp" alt="Echo Glow"><br>**Echo** · Glow | <img src="src/assets/media/echo-visor-640.webp" alt="Echo Visor"><br>**Echo** · Visor | <img src="src/assets/media/silk-helix-depth-640.webp" alt="Silk Helix Depth"><br>**Silk** · Helix |

## What’s new in 1.1

- **Make videos.** Export (home menu, tray or `E`) turns a song into a video of sonora reacting to it: pick a moment on the song strip (bars, drops, three suggestions) or the whole track, a style, a styles tour, a beat switch or a showcase, 16:9 / 9:16 / 1:1 / 4:5 up to 4K at 30 or 60 fps. Rendered frame by frame in the song’s time (a slower PC just takes longer), hardware H.264 with Windows’ own AAC, into `Videos\sonora`. Every video carries a small sonora mark; an optional end card says where it came from.
- **Text in videos.** A title card (a corner line or a cinematic card), your own lines with their own timing, place, size and font (four display fonts included), and the now-playing card; the preview shows exactly what renders.
- **Record live.** `F9` (or the HUD, tray, controller) records the visual itself with the sound sonora hears, in sync within a frame, without slowing the visual.
- **New Voyage worlds.** City is real aerial farmland, woods, towns and shores with soft shadows and haze; Ocean is a real sea with swells, foam and glints. The palette lives in the light: each one gives the world its own time of day.
- **A faster browser demo:** the live page loads the styles as you open them.

## What’s new in 1.0.2

- **Colours from your album art.** The visuals take their palette from the cover of what’s playing, fading to the new album’s colours on a track change. They stay vivid in every style (never muddy or grey); with no cover, an advert or a black-and-white cover your own palette stays. The Album tile comes first in every palette picker; `A` toggles it. The cover is analysed on your computer and never leaves it.
- **The controller for TV setups.** The visual full screen on the TV, a remote on your laptop: a live preview of exactly what the TV shows, now playing, Set Mode (lock to a style, next now, calm ↔ driving), styles, palettes, glow, camera, the output display, blackout and freeze, and every setting. `R`, the tray, or Settings › Set Mode.
- **Neon’s colour drift** sways around its colours instead of turning into olive or dull shades.

## What’s new in 1.0.1

- **Nine palettes on keys 1–9**, tuned in OKLCH to stay vivid in every style, look and view: Ocean, Aurora, Ember, Neon, Crimson, Solar, Violet, Sunset, Acid. Voyage now takes the palette across the whole fractal, its sky and its sea; Wisp's smoke stays coloured; custom colours and colour drift never go muddy, and palette changes fade without passing through grey.
- **Smoother Ink.** Drops grow into the flow instead of popping in, Marble's fine lines no longer break up, and Ink looks the same at any refresh rate.
- **Frame rate matches the display** by default (every frame on 144 or 165 Hz screens), with even half / third rates, and an optional FPS counter (`P`).
- **The website**, with the engine running live on an original demo track, a [try-it-live page](https://sonoravisuals.com/live) (a file, the microphone or a browser tab) and the [engineering story](https://sonoravisuals.com/engineering).

## What’s new in 1.0

- **A home menu.** Every launch opens on a menu of the five styles; hover one to watch it move, open it to compare looks and views side by side, and press Start: the thumbnail grows into the live visual. Continue picks up where you left off.
- **First run.** A short intro explains what sonora is, checks that it can hear your music (with plain advice if it can’t) and defines the four words you need: style, look, view, palette.
- **Set Mode.** Let sonora choose, like a VJ: it switches style, look and view when the track changes, or on a big drop after a long build, picking calm visuals for calm music and driving ones for four-on-the-floor. Never more often than you allow.
- **Now playing.** The song, artist and cover from Spotify, browsers or any player that reports to Windows, shown for a few seconds when the track changes, with previous / play / next. Real track changes also tell the visuals a new song started.
- **Settings for everyone.** Every control has an (i) card that explains it, with pictures where words aren’t enough (Smooth vs Punchy, Depth vs Flat, camera presets, quality). Palettes are shown on the current style.
- **A proper Windows app.** Updates from GitHub with one click, a tray menu (Menu, Set Mode, Fullscreen), fullscreen on the display you choose, devices remembered by their Windows id, and a clear message instead of a black screen on graphics cards that can’t run it.

## How it works

```text
WASAPI loopback (desktop, Rust)         Web Audio + AudioWorklet (browser)
                 \                        /
        sonora-dsp — one Rust crate, native or WebAssembly
        FFT → bands → per-band normalisation → onsets → beat / tempo
        mapping layer: fade, intensity, presence ×7, hits ×7, spectrum
                              |
                AudioFeatureFrame, 60 per second of audio
                              |
        event layer: drop · build · breakdown · big hit · track change
                              |
        WebGL 2 style (world camera, palette, quality) → bloom / tonemap / grain
```

The same analysis crate runs in the desktop app and in the browser (a parity check confirms they produce the same frames), so the renderer can be developed and verified in a plain browser. The home menu shows pre-rendered media only: the engine stops rendering while it’s open and keeps listening, so meters stay live.

## Guarantees, enforced by a harness

A verification harness renders any style against generated test tracks in a real browser on the GPU, deterministically in audio time, and checks:

- **Beat sync** — every art look visibly reacts to ≥ 90% of kicks (`--sync`, whole-screen and regional).
- **Flicker** — fewer than 2.5 large brightness swings per second either way, no single-frame jump over 0.12, at most 6% blown out, on a loud, dense track at Punchy (`--flicker`). Every deliberate flash goes through a WCAG 2.3.1 limiter.
- **Motion** — big shapes move, not fine shimmer: fine-detail share ≤ 45% and a steady background (`scripts/motion-check.py`).
- **Cost** — synced frame cost per style at 1080p (1–6 ms on a laptop GPU at Medium).

The same harness renders every thumbnail and preview loop in the app (`npm run media`).

## Keyboard

| Key | Action |
| --- | --- |
| `F` / `F11` | Fullscreen |
| `Esc` | Back / menu |
| `H` | Hide everything (clean mode) |
| `M` | Set Mode on / off |
| `S` | Next style |
| `V` | Next look (or view) |
| `1`–`9` | Palettes |
| `A` | Album colours on / off |
| `R` | Controller on a second screen |
| `D` | Audio signals (advanced) |
| `C` | Next camera preset (Depth) |
| Arrows / Enter | Move around the menu |

## Privacy

sonora analyses sound on your computer only. No audio, song titles, album covers or usage data ever leave it. The only network request is the update check against GitHub Releases, which you can turn off in Settings › System.

## Install

Download the installer from [Releases](https://github.com/abdulaz06/sonora/releases/latest). The installers aren’t code-signed yet, so Windows SmartScreen may warn on first launch: choose **More info → Run anyway**.

## Build from source

Windows, with Node.js 20+, stable Rust (MSVC) plus `rustup target add wasm32-unknown-unknown`, `cargo install wasm-pack`, the Microsoft C++ Build Tools and WebView2 ([Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)).

```bash
git config core.hooksPath .githooks   # once per clone: the repository's commit-msg hook
npm install
npm run tauri dev                 # desktop app with real system audio
npm run dev:web                   # renderer in the browser, http://localhost:5173/web.html
npm run tauri build               # NSIS + MSI installers
npm test                          # settings migration, Set Mode, event layer
npm run test:smoke                # menu → detail → visual → menu in a real browser
cargo test --workspace            # DSP on synthetic signals
npm run verify -- --style ink --variant glow --track house-124 --sync
npm run media                     # re-render every thumbnail and loop
node scripts/version.mjs check    # one version in every manifest (set: node scripts/version.mjs set X.Y.Z)
```

macOS (14.2+, Apple Silicon), with the Xcode Command Line Tools, Node.js 22, stable Rust plus `rustup target add wasm32-unknown-unknown` and `cargo install wasm-pack`:

```bash
npm ci
npx tauri build --target aarch64-apple-darwin --bundles app,dmg --config '{"bundle":{"createUpdaterArtifacts":false}}'
open target/aarch64-apple-darwin/release/bundle/macos/sonora.app
```

Test the bundled app rather than `tauri dev` (from a terminal, macOS asks the terminal for the system-audio permission). Video export and recording are Windows-only for now. Platform notes, signing and the Mac acceptance checklist: [`DOCS/MACOS.md`](DOCS/MACOS.md).

## Tech

Rust (cpal WASAPI loopback on Windows, a Core Audio process tap on macOS, a platform-free DSP crate, wasm-bindgen, the Windows media session API) · TypeScript strict · raw WebGL 2 (GPU fluids and particles, raymarching, HDR post) · Tauri 2 (updater, tray) · Playwright + system Edge for verification · Vitest.

## Roadmap

- Steam release
- More styles

## License

sonora is free to use and study, but not for commercial use: it’s licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE). For any other licensing, ask. Third-party parts keep their own licenses ([THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).
