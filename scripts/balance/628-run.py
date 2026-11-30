"""Chạy một lượt phiếu 628; tuần tự dưới khóa heavy của macOS."""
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
LOGS.mkdir(exist_ok=True)
os.environ['VITEST_MAX_THREADS'] = '4'

def sources():
    paths = sorted(p for folder in ['src', 'scripts/balance'] for p in (GAME / folder).rglob('*.ts'))
    return {str(p.relative_to(GAME)): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}

def run(name, command):
    with (LOGS / f'{name}.log').open('w') as output:
        code = subprocess.call(command, stdout=output, stderr=subprocess.STDOUT)
    (LOGS / f'{name}.exit').write_text(f'{code}\n')
    print(f'{name}: {code}', flush=True)
    return code

with open('/tmp/tg-heavy.lock', 'a') as lock:
    print('Đang lấy khóa heavy…', flush=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    print('Đã lấy khóa heavy; chạy tuần tự, 4 worker.', flush=True)
    report = GAME.parents[1] / 'docs/codex-queue/628-gates.json'
    if report.exists():
        raise SystemExit('Đã có số đo 628; không chạy lượt thứ hai.')
    before = sources()
    (LOGS / 'sources-before.json').write_text(json.dumps(before, indent=2) + '\n')
    codes = {}
    codes['matrix'] = run('matrix', ['pnpm', 'ic:survival:gates', '--', '--skill-mode=talisman', '--out-ticket=628'])
    if codes['matrix'] == 0:
        codes['slots'] = run('slots', ['pnpm', 'ic:survival:gates', '--', '--skill-mode=talisman', '--out-ticket=628', '--verify-slots'])
    codes['check'] = run('check', ['pnpm', 'check'])
    codes['test'] = run('test', ['pnpm', 'test', '--maxWorkers=4', '--minWorkers=1'])
    codes['build'] = run('build', ['pnpm', 'build'])
    codes['golden'] = run('golden', ['node', '--import', 'tsx', 'scripts/balance/survival-golden.ts'])
    codes['invariants'] = run('invariants', ['node', '--import', 'tsx', 'scripts/balance/614b-verify.ts'])
    after = sources()
    changed = [p for p in sorted(before.keys() | after.keys()) if before.get(p) != after.get(p)]
    (LOGS / 'provenance.json').write_text(json.dumps({'sourcesUnchanged': not changed, 'changed': changed, 'codes': codes}, ensure_ascii=False, indent=2) + '\n')
    sys.exit(1 if any(codes.values()) or changed else 0)
