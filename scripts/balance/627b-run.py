"""Phiếu 627b: cổng và kiểm tra tuần tự, giữ cả lỗi nền và log đầy đủ."""
import fcntl
import os
from pathlib import Path
import subprocess
import json
GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
os.chdir(GAME)
LOGS = GAME / 'scripts/balance/627b-logs'
commands = [
 ('matrix-after', ['node','--import','tsx','scripts/balance/627b-gates.ts','after']),
 ('check', ['pnpm','check']),
 ('test', ['pnpm','test','--maxWorkers=4','--minWorkers=1']),
 ('build', ['pnpm','build']),
 ('golden', ['node','--import','tsx','scripts/balance/survival-golden.ts']),
 ('invariants', ['node','--import','tsx','scripts/balance/622-verify.ts']),
 ('arrival', ['node','--import','tsx','scripts/balance/open-arena-arrival.ts']),
]
codes = {}
with open('/tmp/tg-heavy.lock','a') as lock:
 fcntl.flock(lock,fcntl.LOCK_EX)
 for name,command in commands:
  print(name, flush=True)
  with (LOGS / f'{name}.log').open('w') as output:
   codes[name] = subprocess.call(command,stdout=output,stderr=subprocess.STDOUT,env={**os.environ,'VITEST_MAX_THREADS':'4'})
  (LOGS / f'{name}.exit').write_text(str(codes[name])+'\n')
  print(name, codes[name], flush=True)
  (LOGS / 'exits.json').write_text(json.dumps(codes,indent=2)+'\n')
print(json.dumps(codes),flush=True)
