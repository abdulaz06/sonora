#!/usr/bin/env bash
# Gates for the 1.3 round 3 changes (Cosmos: reactive director, bursts, places, Horizon colour), one log:
#   scripts/gates-13d.sh [outDir]   (default verify/gates-1.3/round3)
# The venv must be on PATH for dt-sweep. A cost run wants the GPU to itself.
out=${1:-verify/gates-1.3/round3}
mkdir -p "$out"
log="$out/gates.log"; : > "$log"
export SONORA_HARNESS_PORT=${SONORA_HARNESS_PORT:-5217}
for v in horizon nebula fog; do
  node scripts/verify.mjs --sync --style cosmos --variant $v --flat --track house-124 2>&1 | grep -E "kicks|rror" | sed "s/^/SYNC $v /" | tee -a "$log"
  node scripts/verify.mjs --flicker --style cosmos --variant $v --flat --resp 1 --track dense-128 2>&1 | grep -E "swings|FLICKER|flicker|rror" | sed "s/^/FLICKER $v /" | tee -a "$log"
done
# One untouched style, as a check that the shared changes (renderer, HUD) moved nothing.
node scripts/verify.mjs --sync --style ink --variant glow --flat --track house-124 2>&1 | grep -E "kicks|rror" | sed "s/^/SYNC ink-glow /" | tee -a "$log"
for v in horizon nebula fog; do
  node scripts/verify.mjs --dt-sweep --style cosmos --variant $v --flat --track house-124 2>&1 | grep -E "PASS|FAIL|rror" | sed "s/^/DT $v /" | tee -a "$log"
done
for v in horizon nebula fog; do
  node scripts/cost.mjs cosmos:$v:flat --q low,medium,high --rounds 3 2>&1 | grep -E "COST|rror" | sed "s/^/$v /" | tee -a "$log"
done
node scripts/smoke.mjs 2>&1 | tail -3 | sed "s/^/SMOKE /" | tee -a "$log"
echo "gates done" | tee -a "$log"
