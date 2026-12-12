#!/usr/bin/env bash
# Media for the 1.3 Batch 2 round 2 review page (verify/review-1.3f, local only: real-song clips). Then: node scripts/review-13f.mjs
#   scripts/review-13f.sh            all
#   ONLY="monolith meadow" scripts/review-13f.sh
set -u
OUT=verify/review-1.3f; ST=$OUT/strips; mkdir -p "$ST"
FF=node_modules/ffmpeg-static/ffmpeg.exe
export SONORA_HARNESS_PORT=${SONORA_HARNESS_PORT:-5223}
only=${ONLY:-monolith meadow}
r() { node scripts/proto13.mjs "$@" > /dev/null 2>&1 || echo "render failed: $1"; }
strip() { $FF -y -loglevel error -i "$1" -vf "fps=0.5,scale=320:-1,tile=8x1" -frames:v 1 "$2"; }

if [[ " $only " == *" monolith "* ]]; then
  # The chase with Auto on, 1080p High, through the drop at 40 s.
  P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 r monolith-ride monolith monolith silver-bullet-nobody-else 28 24 40
  # Each ride pinned, 720p Medium, 16 s through the drop; a strip of 8 frames.
  for s in chase skim corkscrew drift; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="camShot=$s" r mono-$s monolith monolith silver-bullet-nobody-else 28 16 40
    strip $ST/mono-$s-clip.mp4 $ST/mono-$s-strip.jpg
  done
  # Palette strength: natural, half, the default 75%, full; palette 3 so the difference shows.
  for p in 0 0.5 0.75 1; do
    P13_OUT=$ST P13_QUALITY=high P13_SIZE=1280x720 P13_PALETTE=3 P13_OPTS="{\"palMix\":$p}" P13_QUERY="camShot=chase" r mono-pal-$p monolith monolith sam-waitin-aftermath 30 2 36
  done
fi

if [[ " $only " == *" meadow "* ]]; then
  P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 r meadow-ride meadow meadow silver-bullet-nobody-else 28 24 40
  for pl in buttercup hillside wildflower poppy; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="meadowPlace=$pl" r mead-$pl meadow meadow silver-bullet-nobody-else 28 16 40
    strip $ST/mead-$pl-clip.mp4 $ST/mead-$pl-strip.jpg
  done
  # The two sliders at their ends (Yellow hillside, 16 s each).
  for o in camMove spread; do for v in 0 1; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_OPTS="{\"$o\":$v}" P13_QUERY="meadowPlace=hillside" r mead-$o-$v meadow meadow sam-waitin-aftermath 30 16 38
    strip $ST/mead-$o-$v-clip.mp4 $ST/mead-$o-$v-strip.jpg
  done; done
  for p in 0 0.2 1; do
    P13_OUT=$ST P13_QUALITY=high P13_SIZE=1280x720 P13_PALETTE=3 P13_OPTS="{\"palMix\":$p}" P13_QUERY="meadowPlace=poppy" r mead-pal-$p meadow meadow sam-waitin-aftermath 30 2 36
  done
fi
echo done
