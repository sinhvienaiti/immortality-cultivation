"""583e: tái tạo bảng đối chiếu, phễu và báo cáo từ các lượt đo đã lưu."""
from pathlib import Path
import collections
import json
import re
import statistics

ROOT = Path(__file__).resolve().parents[4]
GAME = ROOT / 'games/immortality-cultivation'
QUEUE = ROOT / 'docs/codex-queue'
LOGS = GAME / 'scripts/balance/583e-logs'
ATTACKS = [('cloudpiercer', 'Cloudpiercer'), ('swordfall-formation', 'Swordfall'),
           ('crescent-barrage', 'Crescent'), ('celestial-sword-rain', 'Celestial')]


def table(headers, rows):
    return '\n'.join(['| ' + ' | '.join(headers) + ' |', '| ' + ' | '.join(['---'] * len(headers)) + ' |'] +
                     ['| ' + ' | '.join(map(str, row)) + ' |' for row in rows])


def med(values):
    values = [v for v in values if v is not None]
    return statistics.median(values) if values else None


def fmt(value):
    return '—' if value is None else f'{value:.2f}'


def ratio(n, d):
    return f'{n}/{d} ({100*n/d:.2f}%)' if d else '— (0 mẫu)'


def primary(r):
    return r['bot'] == 'standard' and r['preset'] == 'balanced' and r['policy'] == 'stand' and r.get('seats', 1) == 1


def children(r):
    return r['bot'] == 'child' and r['preset'] == 'relax' and r.get('seats', 1) == 1


def timing(cast, episodes):
    tick = cast['castTick']
    active = [e for e in episodes if e['seat'] == cast['seat'] and e['startTick'] <= tick and
              (e['endTick'] is None or tick < e['endTick'])]
    future = [e['startTick'] for e in episodes if e['seat'] == cast['seat'] and e['startTick'] > tick]
    return ((tick-active[-1]['startTick'])/60 if active and cast['castHeroCrowd'] >= 6 else None,
            (tick-min(future))/60 if future and cast['castHeroCrowd'] < 6 else None)


def funnel_tables(measured, select):
    rows = [r for r in measured['runs'] if r['funnel'] and select(r['options'])]
    counts, times, aims, summaries = [], [], [], []
    for id, name in ATTACKS:
        opens = [o for r in rows for o in r['funnel']['opens'] if o['talisman'] == id]
        casts = [(o, r['funnel']['episodes']) for r in rows for o in r['funnel']['casts'] if o['talisman'] == id]
        strikes = [s for r in rows for s in r['funnel']['strikes'] if s['talisman'] == id]
        hits = len(strikes)
        contacts = sum(s['contacts'] for s in strikes)
        kills = sum(s['kills'] for s in strikes)
        crowd_kills = sum(s['crowdKills'] for s in strikes)
        hero_open = sum(o['openHeroCrowd'] >= 6 for o in opens)
        hero_cast = sum(o['castHeroCrowd'] >= 6 for o, _ in casts)
        pack_cast = sum((o['castPack'] or {}).get('count', 0) >= 6 for o, _ in casts)
        active = [timing(o, e)[0] for o, e in casts]
        future = [timing(o, e)[1] for o, e in casts]
        bypass = sum(o['fullPouchBypassAtOpen'] for o in opens)
        ready = sum(o['tacticalReadyAtOpen'] for o in opens)
        aim = med([o['aimDistanceM'] for o, _ in casts])
        crowd_aims = [o['aimDistanceM'] for o, _ in casts if (o['castPack'] or {}).get('count', 0) >= 6]
        counts.append([name, len(opens), len(casts), hits, contacts, kills, crowd_kills])
        times.append([name, ratio(hero_open, len(opens)), ratio(hero_cast, len(casts)), ratio(pack_cast, len(casts)),
                      f'{fmt(med(active))} (n={sum(v is not None for v in active)})',
                      f'{fmt(med(future))} (n={sum(v is not None for v in future)})',
                      ratio(ready, len(opens)), ratio(bypass, len(opens)),
                      fmt(med([o['waitForCrowdTicks']/60 for o in opens]))])
        aims.append([name, fmt(aim), f'{fmt(med(crowd_aims))} (n={len(crowd_aims)})',
                     fmt(med([o['endpointDistanceM'] for o, _ in casts]))])
        summaries.append({'talisman': id, 'opens': len(opens), 'casts': len(casts), 'positiveStrikeIds': hits,
                          'contacts': contacts, 'kills': kills, 'crowdKills': crowd_kills,
                          'openHeroCrowd6': hero_open, 'castHeroCrowd6': hero_cast, 'castPack6': pack_cast,
                          'readyAtOpen': ready, 'fullPouchBypassAtOpen': bypass,
                          'aimDistanceMedianM': aim, 'crowdAimDistanceMedianM': med(crowd_aims)})
    return (table(['Phù', 'Mở cảnh', 'Kích thành công', 'Đòn trúng (strikeId)', 'Tiếp xúc gây sát thương', 'Thú hạ', 'Hạ có crowd ≥6'], counts),
            table(['Phù', 'Mở: ≥6 quanh hero', 'Phóng: ≥6 quanh hero', 'Phóng: cụm khả dụng ≥6', 'Δ từ đầu cụm đang có · s', 'Δ với cụm kế tiếp · s', 'Đúng vùng bot tại mở', 'Đầy túi bỏ qua vùng tại mở', 'Thiếu vùng khi phù khả dụng · trung vị s'], times),
            table(['Phù', 'Đích khóa → tâm cụm · trung vị m', 'Chỉ cụm ≥6 · trung vị m', 'Đầu cuối/vùng thực → tâm cụm · trung vị m'], aims), summaries)


def trial_groups(runs, predicate):
    groups = collections.defaultdict(list)
    for r in runs:
        if not predicate(r):
            continue
        for t in r.get('trials', []):
            groups[(t['kind'], t['items'])].append(t)
    return groups


def quick_comparison(old, current):
    rows = []
    for title, predicate in [('Chuẩn 35 WPM', primary), ('Trẻ em 15 WPM', children)]:
        before = [r for r in old['runs'] if predicate(r)]
        after = [r for r in current['runs'] if predicate(r)]
        grade = lambda rs: [g for r in rs for g in r['grades']]
        a, b = grade(before), grade(after)
        rows.append([title, 'Tẩu Hỏa mọi đề', ratio(a.count('backlash'), len(a)), ratio(b.count('backlash'), len(b))])
        ag, bg = trial_groups(before, lambda r: True), trial_groups(after, lambda r: True)
        for kind in ['question', 'truth']:
            cells = []
            for groups in [ag, bg]:
                ts = groups[(kind, 1)]
                fail = sum(t['score']['timedOut'] or t['score']['slips'] > t['allowedSlips'] for t in ts)
                timeout = sum(t['score']['timedOut'] for t in ts)
                cells.append(f'{ratio(fail, len(ts))}; hết giờ {timeout}')
            rows.append([title, f'{kind} · 1 mục · Tẩu Hỏa', *cells])
        for label, field in [('Thử thách TB/trận · s', 'trialMs'), ('Giờ thật TB/trận · phút', 'realTimeMs')]:
            divisor = 1000 if field == 'trialMs' else 60000
            rows.append([title, label, fmt(statistics.mean(r[field]/divisor for r in before)), fmt(statistics.mean(r[field]/divisor for r in after))])
    return table(['Hồ sơ', 'Chỉ số', '583d', '583e'], rows)


def log_result(name):
    text = (LOGS / name).read_text()
    clean = re.sub(r'\x1b\[[0-9;]*m', '', text)
    files = re.search(r'Test Files\s+(\d+) passed', clean)
    tests = re.search(r'Tests\s+(\d+) passed', clean)
    duration = re.search(r'Duration\s+([\d.]+s)', clean)
    return f"{files[1]} tệp; {tests[1]}/{tests[1]}; {duration[1]}" if tests else 'Xem log'


def main():
    old = json.loads((QUEUE / '583d-gates.json').read_text())
    current = json.loads((QUEUE / '583e-gates.json').read_text())
    measured = json.loads((LOGS / 'funnel.json').read_text())
    assert current['complete'] and len(current['runs']) == 240 and not current['failures']
    assert current['slots']['complete'] and len(current['slots']['runs']) == 200 and not current['slots']['mismatches']
    assert current['profile']['sameHashes'] and measured['complete'] and len(measured['runs']) == 440
    assert all(r['sameRun'] for r in measured['runs'])
    before_rules = json.loads((GAME / 'scripts/balance/583d-logs/round2-rules.json').read_text())
    rules = json.loads((LOGS / 'rules.json').read_text())
    before_rules['quick']['maxMs'] = 12000
    assert before_rules == rules
    gates = current['gates']; prior_gates = {g['id']: g for g in old['gates']}
    comparison = table(['Cổng', '583d', '583e', 'Đích giữ nguyên', '583d → 583e'], [
        [g['id'], prior_gates[g['id']]['value'], g['value'], g['threshold'],
         ('ĐẠT' if prior_gates[g['id']]['pass'] else 'TRƯỢT') + ' → ' + ('ĐẠT' if g['pass'] else 'TRƯỢT')] for g in gates])
    counts, timing_table, aims, summary = funnel_tables(measured, primary)
    all_counts, _, _, _ = funnel_tables(measured, lambda r: True)
    child_counts, _, _, _ = funnel_tables(measured, children)
    impact = quick_comparison(old, current)
    quick_rows = []
    for name, predicate in [('Chuẩn', primary), ('Trẻ em', children)]:
        opens = [t for r in measured['runs'] if r['funnel'] and predicate(r['options']) for t in r['funnel']['trialOpens'] if t['quick']]
        quick_rows.append([name, len(opens), f"{min(t['expectedMs'] for t in opens)}–{max(t['expectedMs'] for t in opens)}",
                           '6000', f"{min(t['limitMs'] for t in opens)}–{max(t['limitMs'] for t in opens)}",
                           sum(t['limitMs'] == 12000 for t in opens)])
    quick_table = table(['Hồ sơ', 'Ấn nhanh 583e', 'expectedMs 583e', 'Trần cũ ms', 'limitMs mới', 'Chạm 12 s'], quick_rows)
    method = """- Dân số chính: 20 seed balanced/standard/stand/một ghế, đúng dân số NĐ6. Phụ lục giữ cả Trẻ em và mọi 240 trận.
- Kích = sự kiện `talisman-cast` của phù tấn công, kể cả kích không có nạn nhân; mở cảnh gồm lần Tẩu Hỏa. Đòn trúng = số `strikeId` riêng có sát thương HP thực >0. Một kích có thể nhiều đòn (nhịp vùng, lưỡi, nhịp mưa kiếm); tiếp xúc = số cặp lần gọi đòn/thú gây sát thương. Không diễn giải trúng/kích thành xác suất. Thú hạ và crowd dùng bản ghi kết liễu thật trước đòn của 583d; không tính đuôi thẻ không có nhãn phù.
- Chỉ hook `combat.ts` trước `beast.hp -= d` và `survival-bot.ts` để lấy world/sự kiện; không hook hay ghi `skills.ts`, không chạm RNG, tham số, HP, lệnh, lựa chọn bot hoặc hash. Toàn bộ 440 lượt chạy có móc trùng toàn bộ trường của lượt không móc, không chỉ băm cuối. Tổng hạ crowd trong phễu trùng bộ đếm NĐ6 của từng trận.
- Quanh hero = ≥6 thú sống, HP>0 trong bán kính 6 m tính từ vị trí hero. Mỗi tick lấy ranh giới xuất hiện/mất; thời điểm mở và phóng đọc trực tiếp world. Δ từ đầu cụm chỉ tính khi lúc phóng vẫn có cụm quanh hero và có đoạn đo tương ứng. Δ với cụm kế tiếp âm khi phóng trước khi cụm hiện, chỉ có mẫu nếu cụm còn xuất hiện về sau. Giờ là tick/60, không cộng thời gian bảng dừng; mở và phóng thường lệch một tick sim, còn thời gian thực làm đề nằm trong trialMs.
- Cụm đông nhất khả dụng: chọn điểm thú sống trong tầm chiêu của hero có nhiều thú nhất trong 6 m; hòa chọn serial nhỏ. Tâm là trọng tâm tọa độ các thú trong cụm ấy. Đây là phép đo độc lập theo số lượng; runtime chọn theo trọng số W và footprint từng chiêu. Không suy ra đích sai chỉ từ khoảng cách khác 0. Đích khóa là `realm.aim`; đo lúc phóng. Cloudpiercer còn có đầu cuối tuyến kéo tới hết chiều dài, nên cột đầu cuối khác cột đích khóa. Ba phù vùng dùng điểm vùng thực. Khoảng cách đo ở mọi lần kích có tâm, thêm cột chỉ cụm ≥6; lưu tọa độ/cỡ cụm từng lần trong JSON thô.
- Bot **có chờ vùng**, theo `talismanReady`: ≥6 trong tuyến/footprint chưa nhân hạng, không phải luôn chờ ≥6 trong 6 m quanh hero. **Túi đầy là ngoại lệ:** `chooseWord` ưu tiên phù tấn công UID cũ nhất khi hết hồi, bỏ yêu cầu vùng. Đã bắt đầu gõ thì không tái kiểm điều kiện vùng từng phím. Cột đúng vùng/đầy túi đọc ở bước ngay trước mở; có thể khác đếm world lúc mở. Bộ đếm thiếu vùng chỉ tính lúc phù sống/sẵn, không niêm, hết hồi, không card/realm/down và không được ngoại lệ UID cũ nhất; mỗi lần mở reset bộ đếm của UID. Có thể gồm lúc gõ tiếp từ đã bắt đầu, nên không coi là thời gian bot đứng chờ thuần. Bộ đếm thiếu vùng/đầy túi chỉ cho ghế 0; crowd, đích và đòn đo mọi ghế. Dân số chính chỉ một ghế.
- NĐ6 chính thức vẫn là trung vị từng trận; phễu gộp chỉ giải thích nguyên nhân, không thay cổng hoặc nới chuẩn. Không chỉnh chính sách bot, đích chiêu, sức phù hay cỡ đề trong phiếu.
"""
    nd6_rows = [r for r in current['runs'] if primary(r)]
    seeds = table(['Seed', 'Hạ crowd ≥6 mọi nguồn', 'Do phù', '%'], [[r['seed'], r['crowdKills'], r['talismanCrowdKills'], fmt(100*r['talismanCrowdKills']/r['crowdKills'])] for r in nd6_rows])
    current['rules583e'] = rules
    current['funnel583e'] = {'complete': True, 'signature': measured['signature'], 'elapsedSeconds': measured['elapsedSeconds'],
                             'matchedTalismans': 240, 'matchedSlots': 200, 'raw': 'games/immortality-cultivation/scripts/balance/583e-logs/funnel.json',
                             'primaryByType': summary}
    (QUEUE / '583e-gates.json').write_text(json.dumps(current, ensure_ascii=False, indent=2) + '\n')
    (QUEUE / '583e-gates.md').write_text('# Phiếu 583e — Cổng và phễu NĐ6\n\n' + comparison + '\n\n## Phễu chính · Chuẩn\n\n' + counts + '\n\n' + timing_table + '\n\n' + aims + '\n\n## Tác động giờ\n\n' + impact + '\n\n' + quick_table + '\n\n## Phụ lục · Trẻ em\n\n' + child_counts + '\n\n## Phụ lục · mọi 240 trận\n\n' + all_counts + '\n\n## NĐ6 từng seed\n\n' + seeds + '\n\n## Phương pháp\n\n' + method + '\n200/200 ô trùng mốc 578; 240/240 phù và 200/200 ô có móc trùng lượt không móc. Profiler cùng băm. Chữ ký nguồn nằm trong JSON.\n')
    gate = lambda id: next(g for g in gates if g['id'] == id)['value']
    passed = sum(g['pass'] for g in gates)
    summary_text = (f"Sửa giờ ấn nhanh: `min(12.000, floor(expectedMs × 1,6))`; giờ nghĩ tính một lần. "
                    f"Đề 5 chữ: Chuẩn 6 → 8,891 s; Trẻ em 6 → 12 s. Giữ rơi ×1,0, hồi 30 s, sức ×4. "
                    f"Thắng {gate('CB10 · thắng')}; NĐ4 {gate('NĐ4')}; NĐ6 {gate('NĐ6')}. "
                    f"Đạt {passed}/{len(gates)} cổng. Phễu từng phù ghi rõ thời điểm, đích và ngoại lệ túi đầy. "
                    "Móc không đổi kết quả 240/240 phù, 200/200 ô; ô trùng mốc 578. Check, test, build đạt.")
    assert len(summary_text.split()) <= 150
    checks = table(['Kiểm', 'Kết quả'], [
        ['pnpm test trước', log_result('test-before.log') + '; exit 0'],
        ['Test viết trước', '8 test luật đỏ, 2 test hex xanh; fixture replay đổi seed 2 → 10 để thực sự có ấn nhanh; sau 11/11 xanh. Phễu viết trước, ban đầu thiếu mô-đun; sau 5/5 xanh, gồm timing worker 4.800 đề.'],
        ['pnpm check sau', 'ĐẠT; kit 73 tệp; ' + log_result('check-after.log') + '; TypeScript/Vite đạt; exit 0'],
        ['pnpm test độc lập sau', log_result('test-after.log') + '; exit 0'],
        ['pnpm build độc lập sau', 'ĐẠT TypeScript/Vite; exit 0; xem build-after.log'],
        ['Golden survival (không --update)', '3/3 trận đầy đủ khớp; exit 0'],
        ['Cổng talisman --out-ticket=583e', f"{len(current['runs'])}/240; 0 lỗi; profiler cùng băm; {current['elapsedSeconds']:.2f} s"],
        ['Cổng ô --verify-slots', f"200/200; 0 khác seed/checkpoint world-local/outcome/endTick/damage; {current['slots']['elapsedSeconds']:.2f} s"],
        ['Móc script độc lập', f"240/240 phù + 200/200 ô trùng toàn bộ trường; {measured['elapsedSeconds']:.2f} s"],
        ['Hex tick 600', 'heart 8ec23f68 / 725f950c; survival-ô 2336843c / 51e2051b'],
        ['Cấu hình giữ', 'So toàn TALISMAN_RULES với vòng 2 của 583d: chỉ quick.maxMs đổi 4500 → 12000'],
    ])
    text = '# Phiếu 583e — Giờ ấn nhanh theo hồ sơ và phễu NĐ6\n\n' + summary_text
    text += '\n\n## Sửa luật và tác động cả hai hồ sơ\n\nGiờ nghĩ 1.500 ms/mục đã nằm trong expectedMs; trần mới 12.000 ms không cộng thêm phần nghĩ. Tỉ lệ giới hạn/kỳ vọng cùng công thức đề thường ở E 25/35/60 khi chưa chạm trần; E 15 kiểm riêng trần. Không sửa thiết kế §1.3/§5.2: Claude cập nhật sau phiếu. Các ngưỡng lỗi/hạng, thời gian hồi và cỡ đề giữ nguyên. Bảng dưới là hai dân số 20 seed mỗi nhóm; số lượt khác nhau do diễn tiến trận đổi. Hàng question/truth 1 mục lấy cùng cách nhóm của 583d, không coi là cặp đề cố định.\n\n' + impact + '\n\n' + quick_table
    text += '\n\n## Phễu NĐ6 theo loại phù · Chuẩn 20 seed\n\n' + counts + '\n\n' + timing_table + '\n\n' + aims
    text += '\n\n## Cổng 583d / 583e · đủ §5\n\n' + comparison
    text += '\n\n## Mốc ô, test và kiểm\n\n' + checks
    text += '\n\nLượt check đầu bắt được một kỳ vọng cũ ghim 6.000 ms ở realm-pause.test.ts; đã cập nhật theo công thức được duyệt, chạy lại xanh. Công cụ timing 583b nạp móc combat/drop lịch sử có anchor đã lỗi thời; nhánh timing nay chỉ nạp móc đề/WPM/chấm điểm cần thiết, cập nhật anchor trả về BotTrial để giữ metadata. Test 4.800 đề E 15/25/35/60 kiểm cả nhánh co thời gian chẩn đoán đề thường; ấn nhanh luôn theo công thức 583e. Không dùng các móc combat/drop cũ để đo phễu. Số test gồm nguồn hiện tại của làn B. Cảnh báo Vite về import GLTFLoader/chunk lớn không gây lỗi. Không cập nhật golden hoặc baseline; không sửa UI/audio.\n\n## Cách đọc số đo và hướng để Claude chọn\n\n' + method
    text += '\nKhông chọn thêm cần gạt. Claude có thể đối chiếu tỷ lệ mở/phóng khi có cụm và ngoại lệ đầy túi để quyết định chính sách bot; so điểm khóa với tâm cụm để quyết định đích; so số đòn trúng → hạ → hạ crowd của từng phù để quyết định thiết kế. Khoảng cách khác 0 của phép đo số lượng chưa đủ chứng minh runtime chọn sai vì runtime dùng trọng số W/footprint.\n'
    text += '\n## Tệp đã ghi và phần bỏ qua\n\n- Runtime: `src/sim/realm.ts`; chỉ `TALISMAN_RULES.quick.maxMs` trong `src/content/rules.ts`.\n- Công cụ: `scripts/balance/583b-worker.ts`, `583b-hooks.ts`, `survival-gates.ts`; mới `583e-{observe,hooks,worker,funnel}.ts`, `583e-report.py`, `583e-logs/**`.\n- Test: mới `tests/sim/talisman-583e.test.ts`, `talisman-583e-probe.test.ts`; cập nhật kỳ vọng `talisman-583c.test.ts`, `realm-pause.test.ts`, `tests/content/talismans.test.ts`. Các đường ngắn tính từ `games/immortality-cultivation`.\n- Kết quả: `docs/codex-queue/583e-{gates.md,gates.json,report.md}`. Raw phễu ở `scripts/balance/583e-logs/funnel.json`; bảng phụ và từng seed ở `583e-gates.md`; mỗi lần mở có tọa độ, crowd, thời điểm và mỗi đòn có strikeId.\n- Không sửa `skills.ts`, `src/ui/**`, `src/audio/**`, thiết kế/docs game, golden, baseline; không media; không Git ngoài status/diff; không chỉnh bot/đích/đòn để kéo cổng xanh. Các cổng trượt là kết quả cần Claude xem, không phải hạng mục được phép tự sửa.\n'
    (QUEUE / '583e-report.md').write_text(text)
    print(comparison)
    print('\n' + counts + '\n\n' + timing_table + '\n\n' + aims)


if __name__ == '__main__':
    main()
