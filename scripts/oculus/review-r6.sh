#!/usr/bin/env bash
# Media for round 6's page (verify/review-1.3-oculus/r6, local only: real-song clips): all six rooms. Then: node scripts/oculus/review-r6.mjs
#   scripts/oculus/review-r6.sh [rooms] [auto] [colours] [still] [tall] [levels] [send]     default everything but send; send: the generated test track, which may leave this computer
#   ONLY="cross stair" limits the rooms. Three renders at a time.
set -u
OUT=verify/review-1.3-oculus/r6; mkdir -p "$OUT"
SB=silver-bullet-nobody-else; R=${ONLY:-oculus cross baths atrium portals stair}; parts=${*:-rooms auto colours still tall levels}; n=5223
three() { n=$((n + 1)); sleep 1; [ $n = 5226 ] && { wait; n=5223; }; }
# clip <name> <query> <song> <start> <seconds> <second of the poster>
clip() { SONORA_HARNESS_PORT=$n P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY=$2 P13_WARM=8 P13_FPS=60 node scripts/proto13.mjs "$1" oculus oculus "$3" "$4" "$5" "$6" > /dev/null 2>&1 || echo "render failed: $1"; }
still() { local out=$1 room=$2; shift 2; SONORA_HARNESS_PORT=$n node scripts/oculus/stills.mjs --rooms "$room" --shots fly --song $SB --out "$OUT/$out" "$@" 2>&1 | grep -E "error|taken"; }
for p in $parts; do case $p in
  rooms) for r in $R; do clip "$r" "oculusRoom=$r" $SB 22 32 46 & three; done; wait; n=5223 ;;
  auto) clip auto "" bicycle-ride-i-think-she-likes-it "${AUTO_FROM:-40}" "${AUTO_SECS:-100}" 75 & wait ;;
  colours) for r in $R; do for c in 0 1 2; do still "colour-$c" "$r" --warm 5 --times 46.2 --size 960x540 --opts "{\"lightColour\":$c}" & three; done; done; wait; n=5223 ;;
  still) for r in $R; do still rest "$r" --warm 12 --times 34.3,46.2 --size 1280x720 --scene '{"still":true,"instant":true}' & three; done; wait; n=5223 ;;
  tall) for r in $R; do still tall "$r" --warm 5 --times 46.2 --size 720x1280 & three; done; wait; n=5223 ;;
  levels) for l in low medium high; do still "$l" "$(echo $R | tr ' ' ,)" --warm 5 --times 46.2 --quality $l --size 1920x1080 & three; done; wait; n=5223 ;;
  send) for r in $R; do clip "test-$r" "oculusRoom=$r" house-124 46 12 50 & three; done; wait; n=5223 ;;
esac; done
