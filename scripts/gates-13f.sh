#!/usr/bin/env bash
# Gates for 1.3 Batch 2 round 2 (Monolith and Meadow rebuilt), one log:
#   scripts/gates-13f.sh [outDir]   (default verify/gates-1.3/batch2r2)
# The venv must be on PATH for dt-sweep. A cost run wants the GPU to itself.
out=${1:-verify/gates-1.3/batch2r2}
mkdir -p "$out"
log="$out/gates.log"; : > "$log"
export SONORA_HARNESS_PORT=${SONORA_HARNESS_PORT:-5227}
for s in monolith meadow; do
  node scripts/verify.mjs --sync --style $s --variant $s --flat --track house-124 2>&1 | grep -E "kicks|rror" | sed "s/^/SYNC $s /" | tee -a "$log"
  node scripts/verify.mjs --flicker --style $s --variant $s --flat --track dense-128 2>&1 | grep -E "swings|FLICKER|flicker|rror" | sed "s/^/FLICKER $s /" | tee -a "$log"
  node scripts/verify.mjs --dt-sweep --style $s --variant $s --flat --track house-124 2>&1 | grep -E "fps:|PASS|FAIL|rror" | sed "s/^/DT $s /" | tee -a "$log"
done
# One untouched style, as a check that nothing shared moved.
node scripts/verify.mjs --sync --style ink --variant glow --flat --track house-124 2>&1 | grep -E "kicks|rror" | sed "s/^/SYNC ink-glow /" | tee -a "$log"
for s in monolith meadow; do
  node scripts/cost.mjs $s:$s:flat --q low,medium,high --rounds 3 2>&1 | grep -E "COST|rror" | sed "s/^/$s /" | tee -a "$log"
done
node scripts/smoke.mjs 2>&1 | tail -3 | sed "s/^/SMOKE /" | tee -a "$log"
echo "gates done" | tee -a "$log"
