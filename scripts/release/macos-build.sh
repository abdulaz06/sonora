#!/usr/bin/env bash
# Build, sign and notarize the macOS app for one target, then collect the release files.
#
#   scripts/release/macos-build.sh <rust-target> <out-dir>
#   e.g. scripts/release/macos-build.sh aarch64-apple-darwin out
#
# Signing is used when APPLE_CERTIFICATE + APPLE_CERTIFICATE_PASSWORD + APPLE_SIGNING_IDENTITY
# are set (Developer ID Application, base64 .p12); notarization when either
# APPLE_API_KEY + APPLE_API_ISSUER + APPLE_API_KEY_P8 (the .p8 contents) or
# APPLE_ID + APPLE_PASSWORD + APPLE_TEAM_ID are set. Without them the app is
# ad-hoc signed ("-", tauri.macos.conf.json): fine for testing, never released.
# Empty variables (unset GitHub secrets) are removed first: the Tauri bundler
# treats an empty APPLE_CERTIFICATE as a certificate and fails.
#
# Writes to <out-dir>: sonora_<v>_<arch>.dmg, sonora_<v>_<arch>.app.tar.gz(.sig),
# and macos-<arch>.json ({ signed, notarized }) for the release job.
set -euo pipefail

target="${1:?rust target}"
out="${2:?out dir}"
version="$(node -p "require('./package.json').version")"
case "$target" in
  aarch64-apple-darwin) arch=aarch64 ;;
  x86_64-apple-darwin) arch=x64 ;;
  universal-apple-darwin) arch=universal ;;
  *) echo "unknown target $target" >&2; exit 2 ;;
esac

for v in APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID APPLE_API_KEY APPLE_API_ISSUER APPLE_API_KEY_P8; do
  if [ -z "${!v:-}" ]; then unset "$v"; fi
done

signed=false
if [ -n "${APPLE_CERTIFICATE:-}" ] && [ -n "${APPLE_CERTIFICATE_PASSWORD:-}" ] && [ -n "${APPLE_SIGNING_IDENTITY:-}" ]; then
  signed=true
else
  unset APPLE_CERTIFICATE APPLE_CERTIFICATE_PASSWORD APPLE_SIGNING_IDENTITY 2>/dev/null || true
fi

notarize=false
if $signed; then
  if [ -n "${APPLE_API_KEY:-}" ] && [ -n "${APPLE_API_ISSUER:-}" ] && [ -n "${APPLE_API_KEY_P8:-}" ]; then
    keydir="$(mktemp -d)"
    printf '%s' "$APPLE_API_KEY_P8" > "$keydir/AuthKey_${APPLE_API_KEY}.p8"
    export APPLE_API_KEY_PATH="$keydir/AuthKey_${APPLE_API_KEY}.p8"
    unset APPLE_API_KEY_P8 APPLE_ID APPLE_PASSWORD
    notarize=true
  elif [ -n "${APPLE_ID:-}" ] && [ -n "${APPLE_PASSWORD:-}" ] && [ -n "${APPLE_TEAM_ID:-}" ]; then
    unset APPLE_API_KEY APPLE_API_ISSUER APPLE_API_KEY_P8
    notarize=true
  fi
fi
if ! $notarize; then unset APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID APPLE_API_KEY APPLE_API_ISSUER APPLE_API_KEY_P8 2>/dev/null || true; fi
echo "macOS $target: signed=$signed notarize=$notarize"

# Finder styling of the DMG needs a GUI session; CI skips it (the layout keys still apply).
export TAURI_BUNDLER_DMG_IGNORE_CI=true
npx tauri build --target "$target" --bundles app,dmg

bundle="target/$target/release/bundle"
app="$bundle/macos/sonora.app"
dmg="$(ls "$bundle"/dmg/sonora_*.dmg | head -1)"

# The bundler notarizes and staples the .app only; the DMG gets its own ticket.
if $notarize; then
  if [ -n "${APPLE_API_KEY_PATH:-}" ]; then
    xcrun notarytool submit "$dmg" --key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY" --issuer "$APPLE_API_ISSUER" --wait
  else
    xcrun notarytool submit "$dmg" --apple-id "$APPLE_ID" --password "$APPLE_PASSWORD" --team-id "$APPLE_TEAM_ID" --wait
  fi
  xcrun stapler staple "$dmg"
  xcrun stapler validate "$app"
  xcrun stapler validate "$dmg"
  spctl --assess --type execute -vv "$app"
  spctl --assess --type open --context context:primary-signature -vv "$dmg"
fi
codesign --verify --deep --strict --verbose=2 "$app"
# Entitlements and Info.plist keys the app needs at runtime.
ents="$(codesign -d --entitlements - "$app" 2>/dev/null)"
case "$ents" in *com.apple.security.automation.apple-events*) ;; *) echo "missing the apple-events entitlement" >&2; exit 1 ;; esac
/usr/libexec/PlistBuddy -c 'Print :NSAudioCaptureUsageDescription' "$app/Contents/Info.plist" >/dev/null
/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$app/Contents/Info.plist"

mkdir -p "$out"
cp "$dmg" "$out/sonora_${version}_${arch}.dmg"
cp "$bundle/macos/sonora.app.tar.gz" "$out/sonora_${version}_${arch}.app.tar.gz"
cp "$bundle/macos/sonora.app.tar.gz.sig" "$out/sonora_${version}_${arch}.app.tar.gz.sig"
printf '{ "target": "%s", "arch": "%s", "signed": %s, "notarized": %s }\n' "$target" "$arch" "$signed" "$notarize" > "$out/macos-$arch.json"
ls -la "$out"
