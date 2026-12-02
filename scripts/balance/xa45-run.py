"""Deterministic xa45 matrix; at most four workers, with durable per-match results."""
import argparse
import concurrent.futures
import hashlib
import json
import subprocess
import time
from pathlib import Path

GAME = Path(__file__).resolve().parents[2]
OUTPUT = Path('/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-02/tu-tien/balance')


def fingerprint():
    files = [GAME / 'src/app/app.ts']
    for directory in ['src/content', 'src/sim', 'src/local', 'src/typing', 'src/tinh-tu/sim', 'src/kit']:
        files.extend((GAME / directory).rglob('*.ts'))
    files.extend((GAME / 'scripts/balance').glob('survival*.ts'))
    files.extend((GAME / 'scripts/balance').glob('xa45*.ts'))
    hashes = {str(p.relative_to(GAME)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(set(files))}
    return hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest(), hashes


def key(job):
    return json.dumps(job, sort_keys=True, separators=(',', ':'))


def worker(job):
    start = time.monotonic()
    result = subprocess.run(['node', '--import', 'tsx', 'scripts/balance/xa45-worker.ts', json.dumps(job)],
                            cwd=GAME, capture_output=True, text=True, timeout=180)
    if result.returncode:
        raise RuntimeError(result.stderr[-4000:])
    row = json.loads(result.stdout)
    return {'job': job, **row, 'wallSeconds': time.monotonic() - start}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('round', choices=['baseline', 'round1', 'round2', 'round3'])
    parser.add_argument('--seeds', type=int, default=20)
    parser.add_argument('--jobs', type=int, choices=range(1, 5), default=4)
    parser.add_argument('--frost-only', action='store_true')
    args = parser.parse_args()
    if args.seeds < 20:
        parser.error('Cổng chung yêu cầu ít nhất 20 seed')
    jobs = []
    for boss in ['tuong-lieu', 'taotie']:
        for bot in ['child', 'novice', 'standard', 'fast']:
            for policy in ['stand', 'mobile']:
                for slot4 in (['frost-lance'] if args.frost_only else ['frost-lance', 'nguyet-nhan-lien-hoan']):
                    for seed in range(1, args.seeds + 1):
                        options = dict(seed=seed, preset='balanced', bot=bot, policy=policy, arena='open', slot4=slot4)
                        job = dict(boss=boss, options=options)
                        jobs.append(job)
    signature, sources = fingerprint()
    path = OUTPUT / f'{args.round}.json'
    report = json.loads(path.read_text()) if path.exists() else {
        'ticket': 'xa45', 'round': args.round, 'signature': signature, 'sources': sources,
        'expected': len(jobs), 'jobs': args.jobs, 'runs': [], 'failures': [], 'complete': False,
        'head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=GAME, text=True).strip()}
    if report['signature'] != signature or report['expected'] != len(jobs):
        raise RuntimeError('Nguồn hoặc ma trận đã đổi; không trộn cấu hình trong cùng lượt')
    wanted = {key(job) for job in jobs}
    done = {key(row['job']) for row in report['runs']}
    if not done.issubset(wanted) or len(done) != len(report['runs']):
        raise RuntimeError('Không trộn ma trận khác hoặc trận trùng trong một lượt')
    pending = [job for job in jobs if key(job) not in done]
    report['failures'] = []
    start = time.monotonic()
    prior_seconds = report.get('wallSeconds', 0)

    def save():
        report['wallSeconds'] = prior_seconds + time.monotonic() - start
        temporary = path.with_suffix('.tmp')
        temporary.write_text(json.dumps(report, ensure_ascii=False) + '\n')
        temporary.replace(path)

    save()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = {pool.submit(worker, job): job for job in pending}
        for future in concurrent.futures.as_completed(futures):
            try:
                report['runs'].append(future.result())
            except Exception as error:
                report['failures'].append({'job': futures[future], 'error': str(error)})
            save()
            if (len(report['runs']) + len(report['failures'])) % 40 == 0:
                print(f"{args.round}: {len(report['runs'])}/{len(jobs)}, lỗi {len(report['failures'])}", flush=True)
    after, _ = fingerprint()
    report['complete'] = len(report['runs']) == len(jobs) and not report['failures'] and after == signature
    report['sourceStable'] = after == signature
    save()
    if not report['complete']:
        raise RuntimeError('Ma trận chưa hoàn tất hoặc nguồn thay đổi; xem báo cáo JSON')
    print(f'Đã lưu {path}', flush=True)


if __name__ == '__main__':
    main()
