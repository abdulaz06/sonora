#!/usr/bin/env bash
# Media for the Oculus review page (verify/review-1.3-oculus, local only: real-song clips). Then: node scripts/review-13o.mjs
#   scripts/review-13o.sh [clips] [after] [colour]     default all; ONLY="cross stair" limits the rooms
set -u
OUT=verify/review-1.3-oculus; mkdir -p "$OUT"/{clips,stills}
rooms=${ONLY:-oculus cross baths atrium portals stair}; parts=${*:-clips after colour}
SB=silver-bullet-nobody-else; BR=bicycle-ride-i-think-she-likes-it; SW=sam-waitin-aftermath
clip() { # room port: 30 s through a build and two drops, cameras on Auto, 1080p High
  case $1 in oculus|atrium|stair) song=$SB; at=22; still=45 ;; cross|baths|portals) song=$BR; at=62; still=75 ;; esac
  SONORA_HARNESS_PORT=$2 P13_OUT=$OUT/clips P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY="oculusRoom=$1" node scripts/proto13.mjs "$1" oculus oculus $song $at 30 $still > /dev/null 2>&1 || echo "render failed: $1"; }
for p in $parts; do case $p in
  clips)
    set -- $rooms; ( for r in "$@"; do case $r in oculus|baths|portals) clip $r 5223 ;; esac; done ) & ( for r in "$@"; do case $r in cross|atrium|stair) clip $r 5224 ;; esac; done ) & wait
    # And Auto through the rooms, a minute of it.
    [ -n "${ONLY:-}" ] || SONORA_HARNESS_PORT=5223 P13_OUT=$OUT/clips P13_QUALITY=high P13_SIZE=1920x1080 node scripts/proto13.mjs auto oculus oculus $SW 40 60 46 > /dev/null 2>&1 || echo "render failed: auto" ;;
  after)  # The same frames as before the polish (verify/oculus-build/s3): daylight, 44 s into Silver Bullet
    ( SONORA_HARNESS_PORT=5223 node scripts/oculus/stills.mjs --rooms oculus,atrium,portals --shots all --times 44 --opts '{"palMix":0}' --out $OUT/stills > /dev/null 2>&1 ) & ( SONORA_HARNESS_PORT=5224 node scripts/oculus/stills.mjs --rooms cross,baths,stair --shots all --times 44 --opts '{"palMix":0}' --out $OUT/stills > /dev/null 2>&1 ) & wait ;;
  colour) # One frame a room at palette strength 0, 35% (default) and 100%, palette 4
    for v in 0 0.35 1; do ( SONORA_HARNESS_PORT=5223 node scripts/oculus/stills.mjs --rooms oculus,atrium,portals --times 46 --size 960x540 --palette 3 --opts "{\"palMix\":$v}" --out $OUT/stills/pal-$v > /dev/null 2>&1 ) & ( SONORA_HARNESS_PORT=5224 node scripts/oculus/stills.mjs --rooms cross,baths,stair --times 46 --size 960x540 --palette 3 --opts "{\"palMix\":$v}" --out $OUT/stills/pal-$v > /dev/null 2>&1 ) & wait; done ;;
esac; done
