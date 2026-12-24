#!/usr/bin/env bash
# One room's gates, as much at a time as the card takes: beat, flicker and refresh rates together, then the palettes; the cost comes last, on its own.
#   scripts/oculus/gate-room.sh oculus [beat] [dt] [colour] [cost]     DT_P: another run's refresh rates go on other ports (5130, 5131 …); needs numpy and Pillow on PATH's python
# The refresh rates are compared over 12 s, not 6: in 6 s the count of brightness swings is too small to compare (D125).
set -u
R=$1; shift; G=verify/gates-1.3/oculus; mkdir -p $G; parts=" ${*:-beat dt colour cost} "
has() { [[ $parts == *" $1 "* ]]; }
has beat && { (ONLY=$R P=5241 bash scripts/gates-13o.sh beat | grep " $R") & sleep 1; }
has dt && for r in 120 165; do (SONORA_QUERY="oculusRoom=$R" SONORA_HARNESS_PORT=$((${DT_P:-5130} + r)) node scripts/verify.mjs --dt-sweep --style oculus --variant oculus --flat --track house-124 --secs 12 --rates 60,$r --out verify/dt-sweep/$R-r$r 2>&1 | grep -E "fps:|PASS|FAIL|rror" | sed "s/^/DT $R r$r /" > $G/dt-$R-$r.txt) & sleep 1; done
wait
has dt && { cat $G/dt-$R-120.txt $G/dt-$R-165.txt | tee $G/dt-$R.txt; for r in oculus cross baths atrium portals stair; do cat $G/dt-$r.txt 2>/dev/null; done > $G/dt.log; }
has colour && ONLY=$R P=5261 bash scripts/gates-13o.sh colour | grep "COLOUR $R"
has cost && ONLY=$R bash scripts/gates-13o.sh cost
exit 0
