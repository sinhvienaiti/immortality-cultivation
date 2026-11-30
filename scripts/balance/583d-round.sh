#!/bin/bash
# Phiếu 583d: một cấu hình cố định, đủ cổng talisman và ô rồi mới lưu vòng.
set -euo pipefail
cd /Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation
round="${1:?Cần tên vòng}"
case "$round" in round[0-4]|final) ;; *) exit 2 ;; esac
node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=583d
node --import tsx scripts/balance/survival-gates.ts --out-ticket=583d --verify-slots
cp ../../docs/codex-queue/583d-gates.json "scripts/balance/583d-logs/$round.json"
node --import tsx --input-type=module -e 'import {TALISMAN_RULES} from "./src/content/rules.ts"; process.stdout.write(JSON.stringify(TALISMAN_RULES,null,2)+"\n")' > "scripts/balance/583d-logs/$round-rules.json"
