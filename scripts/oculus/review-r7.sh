#!/usr/bin/env bash
# Media for round 7's page (verify/review-1.3-oculus/r7, local only: real-song clips): Obsidian, Ferro, Fibre, Oculus. Then: node scripts/oculus/review-r7.mjs
#   scripts/oculus/review-r7.sh [new] [styles] [rooms] [stills] [send]     default everything but send; send: the generated test track, which may leave this computer
# Three renders at a time.
set -u
OUT=verify/review-1.3-oculus/r7; mkdir -p "$OUT"
SB=silver-bullet-nobody-else; BR=bicycle-ride-i-think-she-likes-it; parts=${*:-new styles rooms stills}; n=5223
three() { n=$((n + 1)); sleep 1; [ $n = 5226 ] && { wait; n=5223; }; }
# clip <name> <style> <query> <song> <start> <seconds> <second of the poster> [palette] [options]
clip() { SONORA_HARNESS_PORT=$n P13_OUT=$OUT P13_QUALITY=high P13_SIZE=1920x1080 P13_QUERY=$3 P13_WARM=8 P13_FPS=60 P13_PALETTE=${8:-0} P13_OPTS=${9:-} node scripts/proto13.mjs "$1" "$2" "$2" "$4" "$5" "$6" "$7" > /dev/null 2>&1 || echo "render failed: $1"; }
L="node scripts/look.mjs --size 1920x1080 --song $SB"
for p in $parts; do case $p in
  # (Glass alone: when only Obsidian changed.)
  glass) clip obsidian obsidian "" $BR 14 48 31 & three; clip obsidian-smoke obsidian "" sam-waitin-aftermath 34 28 47 2 '{"stone":2}' & wait; n=5223 ;;
  new) clip obsidian obsidian "" $BR 14 48 31 & three; clip obsidian-smoke obsidian "" sam-waitin-aftermath 34 28 47 2 '{"stone":2}' & three; clip vocals oculus "oculusRoom=portals" jungle-channel-tres-i-ve-been-in-love 30 20 40 & three; wait; n=5223 ;;
  styles) clip ferro ferro "" $SB 24 36 47 & three; clip fibre fibre "" $SB 24 36 34 & three; clip fibre-2 fibre "" sam-waitin-aftermath 38 24 45 1 & three; wait; n=5223 ;;
  rooms) for r in oculus cross baths atrium portals stair; do clip "$r" oculus "oculusRoom=$r" $SB 26 24 46 & three; done; wait; n=5223 ;;
  stills)
    $L --out $OUT/dark --style oculus $(for r in oculus baths portals; do for d in 0 0.35 0.7 1; do echo "--job name=$r-$d;query=oculusRoom=$r;times=46.2;opts={\"dark\":$d}"; done; done) > /dev/null 2>&1
    $L --out $OUT/glass --style obsidian $(for g in 0 1 2 3; do for p in 0 1 2; do echo "--job name=g$g-p$p;query=camShot=round;times=26,34;palette=$p;opts={\"stone\":$g}"; done; done) > /dev/null 2>&1
    $L --out $OUT/metal --style ferro $(for f in 0 1 2 3; do echo "--job name=f$f;query=camShot=under;times=47;opts={\"finish\":$f}"; done) > /dev/null 2>&1
    $L --out $OUT/levels $(for s in obsidian ferro fibre oculus; do for q in low medium high ultra; do echo "--job name=$s-$q;style=$s;quality=$q;times=47$([ $s = oculus ] && echo ';query=oculusRoom=baths')"; done; done) > /dev/null 2>&1
    $L --out $OUT/before --times 30.5,47 --job 'name=ferro;style=ferro' --job 'name=fibre;style=fibre' > /dev/null 2>&1 ;;
  send) clip test-obsidian obsidian "" house-124 40 24 52 & three; clip test-ferro ferro "" house-124 46 14 52 & three; clip test-fibre fibre "" house-124 46 14 52 & three; wait; n=5223 ;;
esac; done
