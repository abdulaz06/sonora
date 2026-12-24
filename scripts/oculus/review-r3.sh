#!/usr/bin/env bash
# Media for round 3's page (verify/review-1.3-oculus/r3, local only: real-song clips). Then: node scripts/oculus/review-r3.mjs
#   scripts/oculus/review-r3.sh [clips] [stills]     default both; needs Pillow on PATH's python
set -u
OUT=verify/review-1.3-oculus/r3; mkdir -p "$OUT"
SB=silver-bullet-nobody-else; parts=${*:-clips stills}
clip() { SONORA_HARNESS_PORT=$1 P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY=$2 P13_WARM=$3 node scripts/proto13.mjs "$4" oculus oculus "$5" "$6" "$7" "$8" > /dev/null 2>&1 || echo "render failed: $4"; }
still() { port=$1; shift; SONORA_HARNESS_PORT=$port node scripts/oculus/stills.mjs --rooms oculus --shots fly --song $SB --warm 4 "$@" 2>&1 | grep oculus-fly; }
for p in $parts; do case $p in
  clips) clip 5223 oculusRoom=oculus 8 oculus $SB 22 30 46 & clip 5224 oculusRoom=oculus 8 dense bicycle-ride-i-think-she-likes-it 62 30 75 & clip 5225 "" 70 door jonty-fired-up 70 20 82 & wait ;;
  stills)
    for q in low medium high; do still 5223 --times 44.8 --quality $q --size 1920x1080 --out $OUT/$q & P=$!; [ $q = medium ] || wait $P; done; wait
    still 5223 --times 24,44.8,52,58 --size 720x1280 --out $OUT &
    still 5224 --times 42.75,43.5,44.25,45,45.75,46.5,47.25,48,48.75,49.5,50.25,51 --size 640x360 --out $OUT/drop & wait
    still 5223 --times 36,46,52,60,75 --size 1920x1080 --out $OUT/full ;;
esac; done
