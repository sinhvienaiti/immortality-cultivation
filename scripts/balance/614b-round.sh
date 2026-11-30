#!/bin/bash
set -eu
cd /Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation
round="$1"
case "$round" in 1|2|3) ;; *) echo 'Chỉ tối đa ba lượt'; exit 1 ;; esac
if [ -e "scripts/balance/614b-logs/round${round}-summary.json" ]; then
  echo 'Lượt đã đo đủ; không chạy lại.'
  exit 1
fi
run() {
  local name="$1"
  shift
  local code=0
  "$@" > "scripts/balance/614b-logs/round${round}-${name}.log" 2>&1 || code=$?
  echo "$code" > "scripts/balance/614b-logs/round${round}-${name}.exit"
  echo "Lượt $round · $name: $code"
  return "$code"
}
node --import tsx scripts/balance/614b-verify.ts > "scripts/balance/614b-logs/round${round}-invariants.json"
run matrix node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=614b --jobs=4
run slots node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=614b --jobs=4 --verify-slots
python3 scripts/balance/614b-summary.py "$round"
