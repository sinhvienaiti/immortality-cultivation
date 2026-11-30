"""Phiếu 641: tối đa ba lượt HP; giữ sớm khi hòa, không đo lại kết quả đã chốt."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
os.chdir(GAME)
LOGS = Path('scripts/balance/641-logs')
FINAL = Path('../../docs/codex-queue/641-gates.json')
os.environ['VITEST_MAX_THREADS'] = '4'


def sources():
    return {str(p): hashlib.sha256(p.read_bytes()).hexdigest()
            for folder in ['src', 'tests', 'scripts/balance']
            for p in Path(folder).rglob('*.ts')}


def run(name, command):
    print(name, flush=True)
    with (LOGS / f'{name}.log').open('w') as output:
        code = subprocess.call(command, stdout=output, stderr=subprocess.STDOUT)
    (LOGS / f'{name}.exit').write_text(f'{code}\n')
    print(f'{name}: {code}', flush=True)
    return code


def tuning(hp):
    p = Path('src/content/rules.ts')
    text, count = re.subn(r'(export const OPEN_ARENA_TUNING = \{ beastHpPm: )\d+', rf'\g<1>{hp}', p.read_text())
    assert count == 1
    p.write_text(text)


def assess(summary):
    gates = summary['talisman']
    cb4 = [g for g in gates if g['id'].startswith('CB4 ·')]
    cb10 = [g for g in gates if g['id'] == 'CB10 · thắng' or g['id'].startswith('641 ·')]
    cb9 = next(g for g in gates if g['id'] == 'CB9')
    all_cb10 = len(cb10) == 4 and all(g['pass'] for g in cb10)
    counted = [g for g in gates if not g['id'].startswith('Linh Sa') and not (all_cb10 and g['id'] == 'CB9')]
    rank = [sum(g['pass'] for g in cb4), sum(g['pass'] for g in cb10), 0 if all_cb10 else int(cb9['pass']), sum(g['pass'] for g in counted)]
    return rank, all_cb10


with open('/tmp/tg-heavy.lock', 'a') as lock:
    print('Chờ khóa heavy…', flush=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    if FINAL.exists():
        raise SystemExit('Đã có 641-gates.json: từ chối đo lại.')
    # Resume a finished round from its summary, never rerun it.
    rounds = []
    hp = 1150
    for number in range(1, 4):
        if hp in [r['beastHpPm'] for r in rounds]:
            print('Dừng: mức HP kế tiếp đã đo; không lặp lượt.', flush=True)
            break
        tuning(hp)
        before = sources()
        summary_path = Path(f'scripts/balance/641-{number}-summary.json')
        if not summary_path.exists():
            code = run(f'round-{number}', ['node', '--import', 'tsx', 'scripts/balance/627b-gates.ts', f'641-{number}', '--out-ticket=641'])
            if code:
                raise SystemExit(code)
        summary = json.loads(summary_path.read_text())
        assert summary['tuning']['beastHpPm'] == hp
        changed = [p for p, digest in sources().items() if before.get(p) != digest]
        (LOGS / f'round-{number}-sources.json').write_text(json.dumps({'sources': before, 'changed': changed}, indent=2) + '\n')
        if changed or summary['mismatches'] or summary['fanMismatches'] or summary['controlMismatches']:
            raise SystemExit('Nguồn hoặc đối chứng đổi: dừng, không chốt lượt.')
        rank, all_cb10 = assess(summary)
        item = {'round': number, 'beastHpPm': hp, 'rank': rank, 'allCb10': all_cb10, 'gates': summary['talisman']}
        rounds.append(item)
        (LOGS / 'rounds.json').write_text(json.dumps(rounds, ensure_ascii=False, indent=2) + '\n')
        print(json.dumps(item, ensure_ascii=False), flush=True)
        important = [g for g in summary['talisman'] if g['id'].startswith('CB4 ·') or g['id'] in ['NĐ9', 'NĐ3 · backlash']]
        if all_cb10 and all(g['pass'] for g in important):
            break
        runs = json.loads(Path(f'scripts/balance/641-{number}.json').read_text())['runs']
        stand = [r for r in runs if r.get('skillMode') == 'talisman' and r['preset'] == 'balanced' and r['bot'] == 'standard' and r['policy'] == 'stand' and r.get('seats', 1) == 1 and r.get('seed', 0) <= 20 and not r.get('trialMode')]
        win = sum(r['outcome'] == 'victory' for r in stand) * 100 / len(stand)
        hp += 100 if win > 80 else -100
    kept = max(rounds, key=lambda r: r['rank'])
    tuning(kept['beastHpPm'])
    (LOGS / 'selection.json').write_text(json.dumps({'kept': kept['round'], 'tuning': kept['beastHpPm'], 'rounds': rounds,
        'order': 'CB4 → cửa sổ CB10 → CB9 → số cổng; CB9 không xếp hạng hoặc cộng khi toàn bộ cửa sổ CB10 đạt; hòa giữ lượt sớm'}, ensure_ascii=False, indent=2) + '\n')
    codes = {}
    for name, command in [
        ('check', ['pnpm', 'check']),
        ('test', ['pnpm', 'test', '--maxWorkers=4', '--minWorkers=1']),
        ('build', ['pnpm', 'build']),
        ('golden', ['node', '--import', 'tsx', 'scripts/balance/survival-golden.ts']),
        ('invariants', ['node', '--import', 'tsx', 'scripts/balance/622-verify.ts']),
    ]:
        codes[name] = run(name, command)
    (LOGS / 'exits.json').write_text(json.dumps(codes, indent=2) + '\n')
    print('Đã đo và kiểm; sẵn sàng lập báo cáo.', flush=True)
