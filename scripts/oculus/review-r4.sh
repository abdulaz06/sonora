#!/usr/bin/env bash
# Media for round 4's page (verify/review-1.3-oculus/r4, local only: real-song clips). Then: node scripts/oculus/review-r4.mjs
#   scripts/oculus/review-r4.sh [clips] [stills] [send]     default clips stills; send: the clip with the generated test track, which may leave this computer
set -u
OUT=verify/review-1.3-oculus/r4; mkdir -p "$OUT"
SB=silver-bullet-nobody-else; parts=${*:-clips stills}
clip() { SONORA_HARNESS_PORT=$1 P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY=oculusRoom=oculus P13_WARM=8 P13_FPS=60 P13_OPTS=${8:-} node scripts/proto13.mjs "$2" oculus oculus "$3" "$4" "$5" "$6" > /dev/null 2>&1 || echo "render failed: $2"; }
still() { port=$1; shift; SONORA_HARNESS_PORT=$port node scripts/oculus/stills.mjs --rooms oculus --shots fly --song $SB --warm 4 "$@" 2>&1 | grep oculus-fly; }
for p in $parts; do case $p in
  clips) clip 5223 oculus $SB 22 30 46 & sleep 1; clip 5224 dense bicycle-ride-i-think-she-likes-it 62 30 75 & sleep 1; clip 5225 groove reece-rose-defect 40 30 52 & wait; clip 5226 strobe $SB 40 12 44.05 "" '{"strobe":1}' ;;
  send) clip 5227 test house-124 24 24 40 ;;
  stills)
    still 5223 --times 44.8 --quality low --size 1920x1080 --out $OUT/low & sleep 1; still 5224 --times 44.8 --quality medium --size 1920x1080 --out $OUT/medium & sleep 1; still 5225 --times 44.8 --size 1920x1080 --out $OUT/high & sleep 1
    still 5226 --times 24,44.8,52,58 --size 720x1280 --out $OUT & wait
    still 5223 --times 45.2 --strip 12x0.0833 --size 640x360 --out $OUT/second & sleep 1; still 5224 --times 41 --size 1920x1080 --query "oculusEye=3,14,6,-0.6,24,-1.2,62" --out $OUT/up & sleep 1
    still 5225 --times 46.2 --size 1920x1080 --query "oculusEye=4,3.4,-9,10.0,5.6,-25,46" --out $OUT/slit & sleep 1; still 5226 --times 30.6,46,52,60,75 --size 1920x1080 --out $OUT/full & wait ;;
esac; done
