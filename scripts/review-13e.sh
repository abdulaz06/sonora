#!/usr/bin/env bash
# Media for the 1.3 Batch 2 review page (verify/review-1.3e, local only: real-song clips). Then: node scripts/review-13e.mjs
#   scripts/review-13e.sh            all
#   ONLY="monolith meadow" scripts/review-13e.sh
set -u
OUT=verify/review-1.3e; ST=$OUT/strips; mkdir -p "$ST"
FF=node_modules/ffmpeg-static/ffmpeg.exe
export SONORA_HARNESS_PORT=${SONORA_HARNESS_PORT:-5223}
only=${ONLY:-monolith meadow}
r() { node scripts/proto13.mjs "$@" > /dev/null 2>&1 || echo "render failed: $1"; }
strip() { $FF -y -loglevel error -i "$1" -vf "fps=0.5,scale=320:-1,tile=8x1" -frames:v 1 "$2"; }

if [[ " $only " == *" monolith "* ]]; then
  # The directed ride (Auto), 1080p High, through the drop at 40 s.
  P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 r monolith-ride monolith monolith silver-bullet-nobody-else 28 24 40
  # Each shot on its own (pinned), 720p Medium, 16 s through the drop; a strip of 8 frames.
  for s in plummet skim corkscrew look-up corner weave gaze; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="camShot=$s" r mono-$s monolith monolith silver-bullet-nobody-else 28 16 40
    strip $ST/mono-$s-clip.mp4 $ST/mono-$s-strip.jpg
  done
  # Palette strength: natural, the default 35%, full; palette 3 so the difference shows.
  for p in 0 0.35 1; do
    P13_OUT=$ST P13_QUALITY=high P13_SIZE=1280x720 P13_PALETTE=3 P13_OPTS="{\"palMix\":$p}" P13_QUERY="camShot=corkscrew" r mono-pal-$p monolith monolith sam-waitin-aftermath 30 2 36
  done
fi

if [[ " $only " == *" meadow "* ]]; then
  P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 r meadow-ride meadow meadow silver-bullet-nobody-else 28 24 40
  for pl in dandelion poppy sunset wildflower hillside; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="meadowPlace=$pl" r mead-$pl meadow meadow silver-bullet-nobody-else 28 16 40
    strip $ST/mead-$pl-clip.mp4 $ST/mead-$pl-strip.jpg
  done
  for p in 0 0.2 1; do
    P13_OUT=$ST P13_QUALITY=high P13_SIZE=1280x720 P13_PALETTE=3 P13_OPTS="{\"palMix\":$p}" P13_QUERY="meadowPlace=sunset" r mead-pal-$p meadow meadow sam-waitin-aftermath 30 2 36
  done
  # A kymograph: one row of the screen (through the rings' centre) stacked over 10 s; the columns sway out and back.
  P13_OUT=$ST P13_QUALITY=high P13_SIZE=960x540 P13_QUERY="meadowPlace=dandelion" r mead-kymo meadow meadow sam-waitin-aftermath 30 10
  "$FF" -y -loglevel error -i $ST/mead-kymo-clip.mp4 -f rawvideo -pix_fmt rgb24 - | ~/.venvs/sonora/Scripts/python.exe -I -c "
import sys, numpy as np
from PIL import Image
a = np.frombuffer(sys.stdin.buffer.read(), np.uint8).reshape(-1, 540, 960, 3)
Image.fromarray(a[:, 335]).resize((960, 2 * len(a))).save(sys.argv[1])" $ST/mead-kymo.png
fi
echo done
