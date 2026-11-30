#!/bin/bash
set -eu
cd /Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation
export VITEST_MAX_THREADS=4
run() {
  local name="$1"
  shift
  local code=0
  "$@" > "scripts/balance/614b-logs/${name}.log" 2>&1 || code=$?
  echo "$code" > "scripts/balance/614b-logs/${name}.exit"
  echo "$name: $code"
  return "$code"
}
run check pnpm check
run test pnpm test --maxWorkers=4 --minWorkers=1
run build pnpm build
run golden node --import tsx scripts/balance/survival-golden.ts
node --import tsx scripts/balance/614b-verify.ts > scripts/balance/614b-logs/invariants.json
