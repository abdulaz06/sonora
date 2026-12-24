#!/usr/bin/env bash
# Media for round 5's page (verify/review-1.3-oculus/r5, local only: real-song clips): the same seconds with each way the pockets' light can play.
# Then: node scripts/oculus/review-r5.mjs
#   scripts/oculus/review-r5.sh [looks] [more] [stills] [send]     default looks more stills; send: the generated test track, which may leave this computer
set -u
OUT=verify/review-1.3-oculus/r5; mkdir -p "$OUT"
SB=silver-bullet-nobody-else; parts=${*:-looks more stills}; LOOKS="block move sides lines all"
q() { [ "$1" = all ] && echo "oculusRoom=oculus" || echo "oculusRoom=oculus&oculusPockets=$1"; }
# clip <port> <name> <look> <song> <start> <seconds> <second of the poster>
clip() { SONORA_HARNESS_PORT=$1 P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY=$(q "$3") P13_WARM=8 P13_FPS=60 node scripts/proto13.mjs "$2" oculus oculus "$4" "$5" "$6" "$7" > /dev/null 2>&1 || echo "render failed: $2"; }
still() { local port=$1 look=$2; shift 2; SONORA_HARNESS_PORT=$port node scripts/oculus/stills.mjs --rooms oculus --shots fly --song $SB --query "$(q "$look")" "$@" 2>&1 | grep -E "error|taken"; }
for p in $parts; do n=5223; case $p in
  looks) for l in $LOOKS; do clip $n "$l" $l $SB 22 30 46 & n=$((n + 1)); sleep 1; [ $n = 5226 ] && wait; done; wait ;;
  more) clip 5223 dense all bicycle-ride-i-think-she-likes-it 62 30 75 & sleep 1; clip 5224 groove all reece-rose-defect 40 30 52 & wait ;;
  send) for l in $LOOKS; do clip $n "test-$l" $l house-124 46 10 50 & n=$((n + 1)); sleep 1; [ $n = 5226 ] && wait; done; wait
    # One after another, each with its name on it.
    F="C\\:/Windows/Fonts/segoeui.ttf"; i=0; in=(); g=""; c=""
    for l in "block:1  Whole pocket" "move:2  Light that moves" "sides:3  From the sides" "lines:4  Outlines" "all:5  Everything"; do
      in+=(-t 7 -ss 2 -i "$OUT/test-${l%%:*}-clip.mp4"); g+="[$i:v]scale=1280:720,fps=60,drawtext=fontfile='$F':text='${l#*:}':x=36:y=h-62:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=12[v$i];[$i:a]afade=t=in:d=0.05,afade=t=out:st=6.9:d=0.1[a$i];"; c+="[v$i][a$i]"; i=$((i + 1)); done
    ffmpeg -y -v error "${in[@]}" -filter_complex "$g${c}concat=n=5:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 25 -maxrate 1600k -bufsize 3200k -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$OUT/five-versions-test-track.mp4" ;;
  stills) for l in $LOOKS; do still $n $l --warm 5 --times 50,34.36 --strip 4x0.12 --size 960x540 --out "$OUT/s-$l" & n=$((n + 1)); sleep 1; done; wait
    for l in low medium high; do still $n all --warm 5 --times 44.8 --quality $l --size 1920x1080 --out "$OUT/$l" & n=$((n + 1)); sleep 1; done; still $n all --warm 5 --times 24,44.8,50.3,58 --size 720x1280 --out "$OUT" & wait ;;
esac; done
