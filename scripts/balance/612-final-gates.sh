#!/bin/bash
set -eu
cd /Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation
export VITEST_MAX_THREADS=4
run() {
  local name="$1"
  shift
  local result=0
  "$@" > "scripts/balance/612-logs/$name.log" 2>&1 || result=$?
  echo "$result" > "scripts/balance/612-logs/$name.exit"
  echo "$name: $result"
  return "$result"
}
run test pnpm test --maxWorkers=4 --minWorkers=1
run build pnpm build
run matrix node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=612 --jobs=4 --fresh
run slots node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=612 --jobs=4 --verify-slots
run golden node --import tsx scripts/balance/survival-golden.ts
node --import tsx scripts/balance/612-verify.ts > scripts/balance/612-logs/invariants.json
echo 'invariants: 0'
