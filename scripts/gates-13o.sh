#!/usr/bin/env bash
# Gates for 1.3's Oculus, room by room:
#   scripts/gates-13o.sh [part …]     ONLY="oculus stair" limits the rooms (the other rooms' last results stay); parts: beat (sync + flicker), dt, colour, cost, rest; default all, one after another
# Writes verify/gates-1.3/oculus/<part>.log. dt and colour want the venv on PATH (ink-metrics.py). `cost` wants the GPU to itself.
out=verify/gates-1.3/oculus; mkdir -p "$out"
ALL="oculus cross baths atrium portals stair"; R=${ONLY:-$ALL}; O="--style oculus --variant oculus --flat"
parts=${*:-beat dt colour cost rest}
# Three rooms at a time, each lane on its own port (from P up, so two parts can run side by side).
P=${P:-5241}
lanes() { fn=$1; lane() { port=$1; shift; for r in "$@"; do case " $R " in *" $r "*) $fn $r $port ;; esac; done; }; lane $P oculus baths & lane $((P + 1)) cross atrium & lane $((P + 2)) portals stair & wait; }
beat() { export SONORA_HARNESS_PORT=$2 SONORA_QUERY="oculusRoom=$1"
  node scripts/verify.mjs --sync $O --track house-124 2>&1 | grep -E "kicks|rror" | sed "s/^/SYNC $1 /" > "$out/beat-$1.txt"
  node scripts/verify.mjs --flicker $O --track dense-128 --resp 1 2>&1 | grep -E "swings|FLICKER|flicker|rror" | sed "s/^/FLICKER $1 /" >> "$out/beat-$1.txt"; }
dt() { export SONORA_HARNESS_PORT=$2 SONORA_QUERY="oculusRoom=$1"
  node scripts/verify.mjs --dt-sweep $O --track house-124 --out "verify/dt-sweep/oculus-$1" 2>&1 | grep -E "fps:|PASS|FAIL|rror" | sed "s/^/DT $1 /" > "$out/dt-$1.txt"; }
colour() { export SONORA_HARNESS_PORT=$2 SONORA_QUERY="oculusRoom=$1"
  # (The tool skips palettes it already has a result for: start clean, or an old look passes for the new one.)
  rm -f "verify/palettes/oculus-$1/flicker.json"
  node scripts/palette-matrix.mjs --name "oculus-$1" --combos oculus --flicker --no-metrics 2>&1 | grep -E "FLICKER|PASS|rror|clip|swings" | sed "s/^/COLOUR $1 /" > "$out/colour-$1.txt"; }
for p in $parts; do
  case $p in
    beat|dt|colour) lanes $p; for r in $ALL; do cat "$out/$p-$r.txt"; done | tee "$out/$p.log" ;;
    cost) for r in $R; do for s in ${SIZES:-1920x1080 2560x1600}; do node scripts/cost.mjs "oculus:oculus:flat@oculusRoom=$r" --q low,medium,high --rounds 3 --size $s 2>&1 | grep -E "COST|rror" | sed "s/^/$s /"; done > "$out/cost-$r.txt"; done; for r in $ALL; do cat "$out/cost-$r.txt" 2>/dev/null; done | tee "$out/cost.log" ;;
    rest) { npx tsc --noEmit -p . && echo "TSC clean"; npx vitest run 2>&1 | grep -E "Tests|Test Files|FAIL"; npm run -s check:parity 2>&1 | tail -2; npx astro check --root site 2>&1 | grep -E "error|warning|hint" | tail -3; node scripts/oculus/clear.mjs; node scripts/smoke.mjs 2>&1 | tail -4; } | tee "$out/rest.log" ;;
  esac
done
