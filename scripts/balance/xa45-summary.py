"""Use shared bands; never count a timeout as a win or an observed boss kill."""
import json
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path('/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-02/tu-tien/balance')
NAMES = {'tuong-lieu': 'Xiangliu', 'taotie': 'Taotie', 'child': 'Trẻ em 15', 'novice': 'Mới 25',
         'standard': 'Chuẩn 35', 'fast': 'Nhanh 70', 'stand': 'Đứng', 'mobile': 'Cơ động'}


def med(values):
    return statistics.median(values) if values else None


def pct(part, total):
    return part * 100 / total if total else 0


def summarize(rows):
    runs = [r['run'] for r in rows]
    bosses = [r['boss'] for r in rows]
    reached = [b for b in bosses if b['spawnedAt'] is not None]
    total = sum(r['damage']['total'] for r in runs)
    typed = sum(r['damage']['typed'] for r in runs)
    # In this survival scenario only Taotie damages its own adds through the formation bucket.
    friendly_fire = sum(r['damage']['formation'] for r in runs) if rows[0]['job']['boss'] == 'taotie' else 0
    casts, boss_casts, attacks = Counter(), Counter(), Counter()
    for b in bosses:
        casts.update(b['casts']); boss_casts.update(b['bossCasts']); attacks.update(b['attacks'])
    main_attacks = (['tuong-lieu-cuu-dau-kich', 'tuong-lieu-doc-cau', 'vuong-goi-dan']
                    if rows[0]['job']['boss'] == 'tuong-lieu' else
                    ['taotie-van-phe', 'taotie-dong-dien-tran', 'taotie-phe-hon'])
    common = {
        'matches': len(rows), 'outcomes': dict(Counter(r['outcome'] for r in runs)),
        'winPct': pct(sum(r['outcome'] == 'victory' for r in runs), len(rows)),
        'reached': len(reached), 'contacted': sum(bool(b['damageToBoss']) for b in reached),
        'bossKills': sum(b['killedAt'] is not None for b in reached),
        'killSeconds': med([(b['killedAt'] - b['spawnedAt']) / 60 for b in reached if b['killedAt'] is not None]),
        'hpEndPct': med([r['hp'] * 100 / r['hpMax'] for r in runs]),
        'completedHpPct': med([r['hp'] * 100 / r['hpMax'] for r in runs if r['outcome'] != 'timeout']),
        'completed': sum(r['outcome'] != 'timeout' for r in runs),
        'hpBossRemovedPct': med([pct(b['hpMax'] - b['hpLeft'], b['hpMax']) for b in reached]),
        'bossIncomingHpMean': statistics.mean([b['hpDamage'] for b in reached]) if reached else None,
        'bossIncomingShieldMean': statistics.mean([b['shieldDamage'] for b in reached]) if reached else None,
        'pressurePct': statistics.mean([r['flow']['p'] / 10 for r in rows]),
        'idlePct': statistics.mean([r['flow']['i'] / 10 for r in rows]),
        'overloadPct': statistics.mean([r['flow']['o'] / 10 for r in rows]),
        'nearMean': statistics.mean([r['flow']['n'] for r in rows]),
        'typedPct': pct(typed, total), 'supportPct': pct(total - typed, total),
        'frostDamage': sum(b['frostDamage'] for b in bosses),
        'frostTotalPct': pct(sum(b['frostDamage'] for b in bosses), total),
        'taotieFriendlyFire': friendly_fire,
        'frostPlayerSidePct': pct(sum(b['frostDamage'] for b in bosses), total - friendly_fire),
        'frostTypedPct': pct(sum(b['frostDamage'] for b in bosses), typed),
        'frostBossDamage': sum(b['frostBossDamage'] for b in bosses),
        'frostHits': sum(b['frostHits'] for b in bosses),
        'frostFreezeScheduledSeconds': sum(b['frostFreezeScheduledTicks'] for b in bosses) / 60,
        'casts': dict(casts), 'bossCasts': dict(boss_casts), 'attacks': dict(attacks),
        'castPct': {k: pct(v, sum(casts.values())) for k, v in casts.items()},
        'bossCastPct': {k: pct(v, sum(boss_casts.values())) for k, v in boss_casts.items()},
        'bossMainAttackPct': {k: pct(attacks[k], sum(attacks[j] for j in main_attacks)) for k in main_attacks},
        'slotDamagePct': [pct(sum(r['damage']['typedBySlot'][i] for r in runs), typed) for i in range(6)],
    }
    # B1 is only a partial matrix here (novice/standard/fast); children use Relax for its official gate.
    common['sharedBands'] = {
        'win75to90': 75 <= common['winPct'] <= 90,
        's35to65': 35 <= common['hpEndPct'] <= 65 if common['completed'] == len(rows) else None,
        'pProxy15to35': 15 <= common['pressurePct'] <= 35,
        'iMax10': common['idlePct'] <= 10,
        'oMax8LowerBound': False if common['overloadPct'] > 8 else None,
        'b2NoEasySignal': not (common['hpEndPct'] >= 90 and common['idlePct'] >= 20),
    }
    return common


def group(report):
    buckets = defaultdict(list)
    for row in report['runs']:
        o = row['job']['options']
        buckets[(row['job']['boss'], o['bot'], o['policy'], o['slot4'])].append(row)
    return {':'.join(k): summarize(v) for k, v in buckets.items()}


def f(value):
    return '—' if value is None else f'{value:.1f}'


def main():
    reports = {}
    for phase in ['baseline', 'round1', 'round2', 'round3']:
        path = ROOT / f'{phase}.json'
        if path.exists():
            report = json.loads(path.read_text())
            if not report['complete']:
                raise RuntimeError(f'{phase}: chưa hoàn tất')
            reports[phase] = {'groups': group(report), 'signature': report['signature'],
                              'matches': len(report['runs']), 'sourceStable': report['sourceStable']}
    (ROOT / 'summary.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
    lines = ['# Cân bằng boss sinh tồn · xa45 · 02/12/2026', '',
             '**Chưa đạt cổng chung sau 1.600 trận và ba vòng chỉnh HP.** Bot Chuẩn vẫn chỉ thắng 30% với Xiangliu, 30–50% với Taotie ở vòng cuối. Đã trả data gốc; không giữ cấu hình trượt cổng. Xem bảng từng lượt và quyết định cuối bên dưới.', '',
             '## Phương pháp', '',
             '- Sân mở, Sinh tồn, Cân bằng, bộ điều nhịp bật, 20 seed (1–20) cho từng ô. Bot có sẵn: Trẻ em 15, Mới 25, Chuẩn 35, Nhanh 70 WPM; mỗi bot chạy Đứng và Cơ động. Chế độ chiêu `slots` (Mưa băng là lựa chọn ô 4, chưa có trong danh mục phù `TALISMANS`); Hộ thân, thẻ greedy-damage và mua đồ giữ nguyên. Chế độ phù `talisman` nằm ngoài ma trận này.',
             '- Trận đủ sáu đợt; chỉ thay `world.stage.boss` trong bộ đo trước tick 0 cho Taotie. Xiangliu là boss sân mở thực tế. Không dùng lệnh dev, không thêm tiến tới boss, không sửa luật và không tạo boss giả ở ngay đầu trận.',
             '- Ở lượt gốc, mỗi cấu hình chạy thêm đối chứng cùng seed, thay Mưa băng bằng Crescent Barrage; ba vòng chỉnh chỉ đo Mưa băng. Đây là đóng góp khi đổi toàn bộ lựa chọn chiêu; không phải phép trừ sát thương giữ nguyên mọi phím.',
             '- Tối đa bốn worker. Mỗi trận lưu bền trong JSON, kèm dấu băm nguồn; kiểm tra nguồn không đổi từ đầu tới cuối mỗi ma trận. Taotie là kịch bản đo, chưa được nối thành boss cuối mặc định của game. Header hiện có được giữ; signature của báo cáo bao phủ data Taotie ngoài rulesHash mặc định.',
             '- Timeout ở giới hạn có sẵn 46.800 tick = 13 phút là **chưa thắng**. Thời gian hạ boss chỉ tính khi có sự kiện chết thật; — là chưa hạ, không lấy thời gian dừng làm TTK.',
             '- Sinh lực cuối trung vị tính cả trận thua = 0 và timeout còn sống; số này là chẩn đoán khi trận chưa kết thúc, không dùng timeout để nghiệm thu S. Các tỉ lệ cast/damage chỉ bao phủ phần đã chơi tới lúc dừng; thời gian đóng băng trong JSON là thời lượng lên lịch, không phải thời gian khống chế hữu hiệu. Sát thương boss trực tiếp là HP thực trừ và khiên thực hấp thụ (không gộp thú được gọi); trung bình chỉ lấy các trận đã ra boss, còn tỉ lệ cast/damage gộp mọi trận, đo ngay tại lời gọi trả sát thương, không suy ra từ chênh máu đầu/cuối có hồi máu.',
             '- P là phép đo tham khảo: thú trong 3 m quanh hero hoặc bất kỳ telegraph đang báo, cộng cửa sổ mất máu của FlowMeter. Vì có cả đòn không gây damage/ngoài vị trí hero, P có thể cao hơn áp lực thật và không đủ để chấm B1; I dùng chữ khả kiến và quyết định thẻ/trial. O mới đo chạm trần chữ/hàng đợi >4; chưa tính chuỗi bỏ khóa, nên là cận dưới. Không chấm đạt B1 đầy đủ; Q theo đường đi không áp dụng cho sân sinh tồn, B4–B9 và độ học chưa đo trong phiếu này.',
             '- Cổng chính thức: BALANCE.md §3, §7 / canon D15: thắng 75–90%, S 35–65%, P 15–35%, I ≤10%, O ≤8% ở Cân bằng; B3 Mới ≥70%. Không dùng CB10 60–80% hoặc dải riêng cũ. Trẻ em ở Cân bằng chỉ là phép thử thêm, không thay cổng Thư giãn.', '',
             '## Trước và sau', '',
             '| Lượt | Boss | Bot WPM | Lối | Thắng | Thua / timeout | HP khi dừng % | Tới boss | Hạ boss | TTK TV s | Boss trừ HP / khiên TB | Boss mất HP % TV |',
             '|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|']
    for phase, report in reports.items():
        for boss in ['tuong-lieu', 'taotie']:
            for bot in ['child', 'novice', 'standard', 'fast']:
                for policy in ['stand', 'mobile']:
                    s = report['groups'].get(':'.join([boss, bot, policy, 'frost-lance']))
                    if not s:
                        continue
                    lines.append(f"| {phase} | {NAMES[boss]} | {NAMES[bot]} | {NAMES[policy]} | {f(s['winPct'])}% | {s['outcomes'].get('defeat', 0)} / {s['outcomes'].get('timeout', 0)} | {f(s['hpEndPct'])} | {s['reached']}/20 | {s['bossKills']} | {f(s['killSeconds'])} | {f(s['bossIncomingHpMean'])} / {f(s['bossIncomingShieldMean'])} | {f(s['hpBossRemovedPct'])} |")
    lines += ['', '## Cổng chung trên cấu hình gốc với Mưa băng', '',
              '| Boss | Bot | Lối | Thắng (75–90) | HP dừng (tham khảo S 35–65) | P tham khảo (15–35) | I (≤10) | O cận dưới (≤8) | Kết luận |',
              '|---|---|---|---:|---:|---:|---:|---:|---|']
    baseline = reports['baseline']['groups']
    for key, s in baseline.items():
        boss, bot, policy, slot = key.split(':')
        if slot != 'frost-lance' or bot == 'child':
            continue
        verdict = 'FAIL' if not s['sharedBands']['win75to90'] else 'Chưa đủ cổng'
        lines.append(f"| {NAMES[boss]} | {NAMES[bot]} | {NAMES[policy]} | {f(s['winPct'])} | {f(s['hpEndPct'])} | {f(s['pressurePct'])} | {f(s['idlePct'])} | {f(s['overloadPct'])} | {verdict} |")
    lines += ['', '## Đóng góp Mưa băng · cấu hình gốc', '',
              'Tổng damage lấy từ shares của production. Taotie gây damage lên chính thú của nó qua bucket `formation`; cột phe ta loại phần đó, cột damage gõ chỉ tính thao tác gõ của hero.', '',
              '| Boss | Bot | Lối | Băng / tổng damage % | Băng / damage phe ta % | Băng / damage gõ % | Băng trúng boss HP | HP dừng băng − Crescent điểm % | Thắng băng − Crescent điểm % |',
              '|---|---|---|---:|---:|---:|---:|---:|---:|']
    for key, s in baseline.items():
        boss, bot, policy, slot = key.split(':')
        if slot != 'frost-lance':
            continue
        c = baseline[':'.join([boss, bot, policy, 'nguyet-nhan-lien-hoan'])]
        lines.append(f"| {NAMES[boss]} | {NAMES[bot]} | {NAMES[policy]} | {f(s['frostTotalPct'])} | {f(s['frostPlayerSidePct'])} | {f(s['frostTypedPct'])} | {s['frostBossDamage']} | {f(s['hpEndPct']-c['hpEndPct'])} | {f(s['winPct']-c['winPct'])} |")
    lines += ['', '## Tỉ lệ dùng chiêu hero · cấu hình gốc với Mưa băng', '',
              'Tỉ lệ là số cast `resolved` chia tổng cast đã giải quyết, gồm cả Ấn/Tẩy. Không dùng số phím hoặc phần damage thay cho tần suất dùng chiêu. Ô 3 phòng thủ có sát thương bằng 0 vẫn được tính.', '',
              '| Boss | Bot | Lối | Ô 1 % | Ô 2 % | Ô 3 % | Ô 4 % | Ô 5 % | Ấn % | Tẩy % |',
              '|---|---|---|---:|---:|---:|---:|---:|---:|---:|']
    for key, s in baseline.items():
        boss, bot, policy, slot = key.split(':')
        if slot == 'frost-lance':
            parts = ' | '.join(f(s['castPct'].get(k, 0)) for k in ['1', '2', '3', '4', '5', 'seal', 'cleanse'])
            lines.append(f'| {NAMES[boss]} | {NAMES[bot]} | {NAMES[policy]} | {parts} |')
    lines += ['', '## Tỉ lệ chiêu chính của boss · cấu hình gốc với Mưa băng', '',
              'Chia số telegraph bắt đầu của ba chiêu chính; không tính các nhánh bay, hút, sóng là một chiêu mới. Xiangliu: Cửu Đầu Kích / Độc Cầu / Gọi Đàn. Taotie: Vạn Phệ / Động Địa Trấn / Phệ Hồn.', '',
              '| Boss | Bot | Lối | Chiêu A % | Chiêu B % | Chiêu C % |',
              '|---|---|---|---:|---:|---:|']
    for key, s in baseline.items():
        boss, bot, policy, slot = key.split(':')
        if slot == 'frost-lance':
            parts = ' | '.join(f(v) for v in s['bossMainAttackPct'].values())
            lines.append(f'| {NAMES[boss]} | {NAMES[bot]} | {NAMES[policy]} | {parts} |')
    lines += ['', 'Chi tiết cast trong riêng pha boss, damage từng ô, số lần từng đòn boss và dữ liệu từng seed ở `summary.json` và `baseline.json`; pha con Taotie (bay/hút/sóng) ghi riêng, không tính thành chiêu chính mới.', '']
    conclusion = ROOT / 'conclusion.md'
    if conclusion.exists():
        lines += ['', conclusion.read_text().strip(), '']
    (ROOT / 'balance-bosses.md').write_text('\n'.join(lines))
    print('Đã ghi summary.json và balance-bosses.md')


if __name__ == '__main__':
    main()
