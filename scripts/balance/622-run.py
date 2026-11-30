"""Đo tối đa ba lượt 622, mỗi lượt đúng một cần gạt, dưới khóa heavy."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
QUEUE = GAME.parents[1] / 'docs/codex-queue'
LOGS = GAME / 'scripts/balance/622-logs'
os.chdir(GAME)
os.environ['VITEST_MAX_THREADS'] = '4'
LOGS.mkdir(exist_ok=True)

def sources():
    return {str(p.relative_to(GAME)): hashlib.sha256(p.read_bytes()).hexdigest()
            for folder in ['src', 'scripts/balance'] for p in sorted((GAME / folder).rglob('*.ts'))}

def run(name, command):
    with (LOGS / f'{name}.log').open('w') as output:
        code = subprocess.call(command, stdout=output, stderr=subprocess.STDOUT)
    (LOGS / f'{name}.exit').write_text(f'{code}\n')
    print(f'{name}: {code}', flush=True)
    if code:
        raise SystemExit(code)

with open('/tmp/tg-heavy.lock', 'a') as lock:
    print('Chờ khóa heavy…', flush=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    print('Đã lấy khóa heavy.', flush=True)
    mode = sys.argv[1]
    if mode == 'final':
        before = sources()
        for name, command in [
            ('check', ['pnpm', 'check']),
            ('test', ['pnpm', 'test', '--maxWorkers=4', '--minWorkers=1']),
            ('build', ['pnpm', 'build']),
            ('golden', ['node', '--import', 'tsx', 'scripts/balance/survival-golden.ts']),
            ('invariants', ['node', '--import', 'tsx', 'scripts/balance/622-verify.ts'])]:
            run(name, command)
        after = sources()
        changed = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
        (LOGS / 'final-provenance.json').write_text(json.dumps({'sourcesUnchanged': not changed, 'changed': changed}, indent=2)+'\n')
        assert not changed, changed
    else:
        n = int(mode)
        assert n in [1, 2, 3], 'Chỉ tối đa ba lượt'
        report = QUEUE / '622-gates.json'
        assert not report.exists(), 'Đã có 622-gates.json; từ chối đo lại.'
        assert not (LOGS / f'round{n}-gates.json').exists(), 'Lượt đã đo; từ chối đo lại.'
        assert not (LOGS / f'round{n}-started.json').exists(), 'Lượt đã bắt đầu; giữ số đo, không chạy lại.'
        if n > 1:
            assert (LOGS / f'round{n-1}-summary.json').exists(), 'Phải hoàn tất lượt trước'
        before = sources()
        (LOGS / f'round{n}-started.json').write_text(json.dumps(before, indent=2)+'\n')
        run(f'round{n}-invariants', ['node', '--import', 'tsx', 'scripts/balance/622-verify.ts'])
        rules = json.loads((LOGS / f'round{n}-invariants.log').read_text())['rules']['stillMind']
        if n == 1:
            assert rules['reductionPm']['balanced'] == [0,100,200,300] and rules['pulseTicks']['balanced'] == 360
        else:
            previous = json.loads((LOGS / f'round{n-1}-summary.json').read_text())
            prior = previous['knobs']
            if n == 2:
                direction = 1 if previous['presets']['balanced']['stand']['wins'] < 16 else -1
                assert previous['presets']['balanced']['stand']['wins'] != 16, 'Đã đúng đích; không cần lượt 2'
                assert rules['pulseTicks'] == prior['pulseTicks']
                assert rules['reductionPm']['balanced'] == [0] + [x + 50*direction for x in prior['reductionPm']['balanced'][1:]]
            else:
                assert rules['reductionPm'] == prior['reductionPm']
                assert 420 <= rules['pulseTicks']['balanced'] <= 480
        for name, extra in [('matrix', []), ('slots', ['--verify-slots'])]:
            run(f'round{n}-{name}', ['node', '--import', 'tsx', 'scripts/balance/survival-gates.ts', '--skill-mode=talisman', '--out-ticket=622', '--jobs=4', *extra])
        after = sources()
        changed = [p for p in before.keys() | after.keys() if before.get(p) != after.get(p)]
        (LOGS / f'round{n}-provenance.json').write_text(json.dumps({'sourcesUnchanged': not changed, 'changed': changed}, indent=2)+'\n')
        assert not changed, changed
        for ext in ['json','md']:
            shutil.copyfile(QUEUE / f'622-gates.{ext}', LOGS / f'round{n}-gates.{ext}')
        run(f'round{n}-summary', ['python3','scripts/balance/622-report.py','summary',str(n)])
        # Archive a completed round before starting the next; final selection republishes it.
        for ext in ['json','md']:
            (QUEUE / f'622-gates.{ext}').unlink()
