#!/usr/bin/env bash
# Media for the 1.3 round 3 review page (verify/review-1.3d, local only: real-song clips). Then: node scripts/review-13d.mjs
#   scripts/review-13d.sh            all
#   ONLY="nebula places horizon" scripts/review-13d.sh
set -u
OUT=verify/review-1.3d; ST=$OUT/strips; mkdir -p "$ST"
FF=node_modules/ffmpeg-static/ffmpeg.exe
export SONORA_HARNESS_PORT=${SONORA_HARNESS_PORT:-5213}
only=${ONLY:-nebula places horizon}
r() { node scripts/proto13.mjs "$@" > /dev/null 2>&1 || echo "render failed: $1"; }

if [[ " $only " == *" nebula "* ]]; then
  # The directed ride (places change, the camera reacts), both versions, 1080p High.
  for m in web fog; do
    P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY="nebMode=$m" r cosmos-nebula-$m cosmos nebula silver-bullet-nobody-else 28 24 40
  done
fi

if [[ " $only " == *" places "* ]]; then
  # Each place on its own (pinned), 720p Medium, 20 s through the drop at 40 s; a strip of 10 frames.
  for sc in cliffs tarantula pillars rho horsehead lagoon; do for m in web fog; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="nebMode=$m&nebScene=$sc" r place-$sc-$m cosmos nebula silver-bullet-nobody-else 26 20 40
    $FF -y -loglevel error -i $ST/place-$sc-$m-clip.mp4 -vf "fps=0.5,scale=320:-1,tile=10x1" -frames:v 1 $ST/place-$sc-$m-strip.jpg
  done; done
fi

if [[ " $only " == *" horizon "* ]]; then
  P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 r cosmos-horizon cosmos horizon sam-waitin-aftermath 30 24 40
  for s in drift plunge; do
    P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY="camShot=$s" r hz-$s cosmos horizon sam-waitin-aftermath 30 18 40
  done
  # Palette strength: natural, the default 40%, full; palette 3 so the difference shows.
  for p in 0 0.4 1; do
    P13_OUT=$ST P13_QUALITY=high P13_SIZE=1280x720 P13_PALETTE=3 P13_OPTS="{\"palMix\":$p}" P13_QUERY="camShot=edge-close" r hz-pal-$p cosmos horizon sam-waitin-aftermath 30 2 44
  done
  for s in orbit ring-skim photon-dive top-down edge-close slingshot; do
    P13_OUT=$ST P13_QUALITY=medium P13_SIZE=1280x720 P13_QUERY="camShot=$s" r hz-$s cosmos horizon sam-waitin-aftermath 30 2 44
  done
fi
echo done
