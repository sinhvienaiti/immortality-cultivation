#!/bin/bash
set -eu
cd /Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation
round="$1"
factor="$2"
case "$round" in 2|3) ;; *) echo 'Chỉ lượt 2 hoặc 3 được chỉnh HP'; exit 1 ;; esac
if [ -e "scripts/balance/614-logs/round${round}-summary.json" ]; then
  echo 'Lượt này đã đo đủ; không chạy lại.'
  exit 1
fi
python3 - "$factor" <<'PY'
from pathlib import Path
import re, sys
factor=int(sys.argv[1]); assert 1000 <= factor <= 2000
p=Path('src/content/rules.ts');s=p.read_text()
s,n=re.subn(r'beastHpPm: \d+,',f'beastHpPm: {factor},',s);assert n==1
p.write_text(s)
PY
run() {
  local name="$1"
  shift
  local code=0
  "$@" > "scripts/balance/614-logs/round${round}-${name}.log" 2>&1 || code=$?
  echo "$code" > "scripts/balance/614-logs/round${round}-${name}.exit"
  echo "Lượt $round · $name: $code"
  return "$code"
}
node --import tsx scripts/balance/614-verify.ts > "scripts/balance/614-logs/round${round}-invariants.json"
run matrix node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=614 --jobs=4 --fresh
run slots node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=614 --jobs=4 --verify-slots
python3 scripts/balance/614-summary.py "$round"
