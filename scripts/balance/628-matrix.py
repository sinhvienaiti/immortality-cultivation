"""Dùng loader tsx trực tiếp vì CLI cần socket IPC bị sandbox chặn."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
LOGS = GAME / 'scripts/balance/628-logs'
os.chdir(GAME)
with open('/tmp/tg-heavy.lock', 'a') as lock:
    print('Chờ khóa heavy để đo ma trận bằng loader…', flush=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    report = GAME.parents[1] / 'docs/codex-queue/628-gates.json'
    if report.exists():
        raise SystemExit('Đã có số đo 628; không khởi tạo lượt thứ hai.')
    for name, arguments in [('matrix-loader', []), ('slots-loader', ['--verify-slots'])]:
        command = ['node', '--import', 'tsx', 'scripts/balance/survival-gates.ts', '--skill-mode=talisman', '--out-ticket=628', *arguments]
        print(' '.join(command), flush=True)
        with (LOGS / f'{name}.log').open('w') as output:
            code = subprocess.call(command, stdout=output, stderr=subprocess.STDOUT)
        (LOGS / f'{name}.exit').write_text(f'{code}\n')
        print(f'{name}: {code}', flush=True)
        if code:
            sys.exit(code)
    before = json.loads((LOGS / 'sources-before.json').read_text())
    after = {str(p.relative_to(GAME)): hashlib.sha256(p.read_bytes()).hexdigest()
             for folder in ['src', 'scripts/balance'] for p in (GAME / folder).rglob('*.ts')}
    changed = [p for p in sorted(before.keys() | after.keys()) if before.get(p) != after.get(p)]
    (LOGS / 'matrix-provenance.json').write_text(json.dumps({'sourcesUnchanged': not changed, 'changed': changed}, indent=2) + '\n')
    sys.exit(1 if changed else 0)
