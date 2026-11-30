"""Phiếu 583d: tổng hợp các vòng đã hoàn tất, không đổi số đo hoặc ngưỡng."""
from pathlib import Path
import json, statistics, collections
ROOT = Path(__file__).resolve().parents[4]
GAME = ROOT / 'games/immortality-cultivation'
QUEUE = ROOT / 'docs/codex-queue'
LOGS = GAME / 'scripts/balance/583d-logs'
def primary(r):
    return r['preset'] == 'balanced' and r['bot'] == 'standard' and r['policy'] == 'stand' and r.get('seats', 1) == 1
def fmt(v): return f'{v:.2f}'
def table(headers, rows):
    return '\n'.join(['| ' + ' | '.join(headers) + ' |', '| ' + ' | '.join(['---'] * len(headers)) + ' |'] + ['| ' + ' | '.join(map(str, row)) + ' |' for row in rows])
def trial_table(runs, child=False):
    rows = [r for r in runs if r['bot'] == 'child' and r['preset'] == 'relax' and r.get('seats', 1) == 1] if child else [r for r in runs if primary(r)]
    groups = collections.defaultdict(list)
    for r in rows:
        for t in r.get('trials', []):
            groups[(t['kind'], t['items'], '≤12' if t['chars'] <= 12 else '13–30' if t['chars'] <= 30 else '>30')].append(t)
    out = []
    for (kind, items, chars), trials in sorted(groups.items()):
        n = len(trials)
        fail = sum(t['score']['timedOut'] or t['score']['slips'] > t['allowedSlips'] for t in trials)
        out.append([kind, items, f"{chars} ({min(t['chars'] for t in trials)}–{max(t['chars'] for t in trials)})", n, f'{fail}/{n} ({fmt(100*fail/n)}%)', sum(t['score']['timedOut'] for t in trials), sum(t['score']['slips'] > t['allowedSlips'] for t in trials), sum(t['score']['accBps'] < 9000 for t in trials)])
    return table(['Loại', 'Số mục', 'Cỡ ký tự', 'Lượt', 'Tẩu Hỏa', 'Quá giờ', 'Quá lỗi', 'Acc <90%'], out)

def main():
    current = json.loads((QUEUE / '583d-gates.json').read_text())
    before = json.loads((QUEUE / '583c-gates.json').read_text())
    rounds = []
    for i in range(5):
        p = LOGS / f'round{i}.json'
        if not p.exists() or not p.stat().st_size: continue
        report = json.loads(p.read_text())
        if not report['complete'] or not report.get('slots', {}).get('complete'): continue
        rules = json.loads((LOGS / f'round{i}-rules.json').read_text())
        rows = [r for r in report['runs'] if primary(r)]
        rounds.append({'round': i, 'signature': report['signature'], 'path': str(p.relative_to(ROOT)), 'rules': rules,
            'gates': report['gates'], 'slots': {'matches': len(report['slots']['runs']), 'mismatches': report['slots']['mismatches']},
            'nd6': [{'seed': r['seed'], 'crowdKills': r['crowdKills'], 'talismanCrowdKills': r['talismanCrowdKills'], 'pct': 100*r['talismanCrowdKills']/r['crowdKills']} for r in rows]})
    current['rounds'] = rounds
    (QUEUE / '583d-gates.json').write_text(json.dumps(current, ensure_ascii=False, indent=2)+'\n')
    gates = current['gates']; old = {g['id']: g for g in before['gates']}
    comparison = table(['Cổng', '583c', '583d giữ', 'Đích', '583d'], [[g['id'], old.get(g['id'], {}).get('value', '—'), g['value'], g['threshold'], 'ĐẠT' if g['pass'] else 'TRƯỢT'] for g in gates])
    ids = ['CB10 · thắng', 'NĐ1', 'NĐ2 · rơi', 'NĐ3 · backlash', 'NĐ4', 'NĐ5', 'NĐ6']
    rt = table(['Vòng', 'Rơi bps bầy/Nhỏ/Vừa', 'Hồi s', 'Sức phù'] + ids + ['Ô'], [[r['round'], '/'.join(str(r['rules']['drop'][k]['chanceBps']) for k in ['swarm','small','medium']), r['rules']['cooldown']['realmMs']/1000, r['rules']['damagePm']['cloudpiercer']/1000] + [next(g['value'] for g in r['gates'] if g['id']==id) for id in ids] + ['200/200'] for r in rounds])
    rows = [r for r in current['runs'] if primary(r)]
    nd6 = table(['Seed', 'Hạ cụm ≥6', 'Do phù', 'Phần phù %'], [[r['seed'], r['crowdKills'], r['talismanCrowdKills'], fmt(100*r['talismanCrowdKills']/r['crowdKills'])] for r in rows])
    content = '# Phiếu 583d — Cổng đo và các vòng\n\n' + comparison + '\n\n## Các vòng (0 là mốc đo 583c)\n\n' + rt + '\n\n## NĐ6 từng seed của cấu hình giữ\n\n' + nd6 + '\n\n## Tẩu Hỏa theo loại và cỡ đề · Chuẩn\n\n' + trial_table(current['runs']) + '\n\n## Tẩu Hỏa theo loại và cỡ đề · Trẻ em / Thư giãn\n\n' + trial_table(current['runs'], True) + '\n\nCác cột quá giờ và quá lỗi có thể giao nhau; Acc <90% chỉ là chẩn đoán, không tự gây Tẩu Hỏa. Cỡ ký tự tính từ đáp án, gồm khoảng trắng giữa mục; không phải độ dài đề đã sửa. NĐ6 tính trung vị tỷ lệ từng trận, không lấy tỷ lệ gộp thay trung vị. Mẫu số gồm mọi nguồn kết liễu.\n'
    (QUEUE / '583d-gates.md').write_text(content)
    print(rt)
if __name__ == '__main__': main()
