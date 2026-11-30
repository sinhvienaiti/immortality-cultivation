"""Lập báo cáo phiếu 641 từ số đo đã lưu; không chạy lại bot."""
import hashlib
import json
import os
from pathlib import Path

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
os.chdir(GAME)
BAL = Path('scripts/balance')
LOGS = BAL / '641-logs'
DOCS = Path('../../docs/codex-queue')


def load(path):
    return json.loads(path.read_text())


def write_new(path, data):
    with path.open('x') as out:
        out.write(data)


def status(passed):
    return 'ĐẠT' if passed else 'TRƯỢT'


def gate_table(gates):
    return ['| Cổng | Số đo | Ngưỡng | Kết quả |', '|---|---|---|---|'] + [
        f"| {g['id']} | {g['value']} | {g['threshold']} | **{status(g['pass'])}** |" for g in gates]


selection = load(LOGS / 'selection.json')
kept = selection['kept']
summary = load(BAL / f'641-{kept}-summary.json')
raw = load(BAL / f'641-{kept}.json')
assert raw['complete'] and not summary['mismatches'] and not summary['fanMismatches'] and not summary['controlMismatches']
assert f"beastHpPm: {selection['tuning']}" in Path('src/content/rules.ts').read_text()
audit = load(LOGS / 'invariants.log')
codes = load(LOGS / 'exits.json')
talisman = [r for r in raw['runs'] if r.get('skillMode') == 'talisman']
legacy = [r for r in raw['runs'] if not r.get('arena')]
open_slots = [r for r in raw['runs'] if r.get('arena') == 'open' and r.get('skillMode') != 'talisman']
fan = [r for r in raw['runs'] if r.get('arena') == 'fan']
assert [len(talisman), len(legacy), len(open_slots), len(fan)] == [370, 200, 200, 200]
pin = next(r for r in talisman if r['preset'] == 'balanced' and r['bot'] == 'standard' and r['policy'] == 'stand'
           and r['seed'] == 1 and r.get('seats', 1) == 1 and not r.get('trialMode'))
checkpoint = next(c for c in pin['checkpoints'] if c['tick'] == 600)
normal = [r for r in talisman if r['preset'] == 'balanced' and r['bot'] == 'standard' and r['policy'] == 'stand'
          and r['seed'] <= 20 and r.get('seats', 1) == 1 and not r.get('trialMode')]
counted = [g for g in summary['talisman'] if not g['id'].startswith('Linh Sa')]
source_before = load(LOGS / 'sources-before.json')
changed = [p for p, digest in source_before.items() if hashlib.sha256(Path(p).read_bytes()).hexdigest() != digest]
expected_changes = {'src/content/rules.ts', 'src/sim/elites.ts', 'src/app/app.ts', 'scripts/balance/627b-gates.ts', 'scripts/balance/survival-gates.ts'}
assert set(changed) == expected_changes, changed
source_audits = [load(LOGS / f"round-{r['round']}-sources.json") for r in selection['rounds']]
assert all(not a['changed'] for a in source_audits)
result = {
    'ticket': 641, 'skillMode': 'talisman', 'arena': 'open', 'tuning': summary['tuning'], 'keptRound': kept,
    'signature': raw['signature'], 'seeds': 20, 'jobs': 4, 'complete': True, 'expected': 370,
    'elapsedSeconds': summary['elapsedSeconds'], 'runs': talisman, 'failures': [], 'gates': summary['talisman'],
    'cards': [], 'profile': None, 'selection': selection,
    'slots': {'complete': True, 'runs': legacy, 'mismatches': summary['mismatches']},
    'controls': {'openSlotGates': summary['slots'], 'openSlots': open_slots, 'fan': fan, 'mismatches': summary['controlMismatches'], 'fanGateMismatches': summary['fanMismatches']},
    'pins': {'legacy': audit, 'openTalisman': {**summary['talismanOpen'], 'tick600': checkpoint}},
    'checks': codes, 'provenance': {'changedFromStart': changed, 'roundSourcesStable': True},
}
round_table = ['| Lượt | HP sân mở (‰) | Cân bằng đứng/đi | Thử thách đứng/đi | CB4 đạt | CB10 cửa sổ đạt | CB9 | Tẩu Hỏa / NĐ9 | Cổng đạt | Xếp hạng |',
               '|---|---|---|---|---|---|---|---|---|---|']
for item in selection['rounds']:
    number = item['round']
    data = load(BAL / f'641-{number}.json')['runs']
    rates = []
    for preset in ['balanced', 'challenge']:
        pair = []
        for policy in ['stand', 'mobile']:
            rows = [r for r in data if r.get('skillMode') == 'talisman' and r['preset'] == preset and r['bot'] == 'standard'
                    and r['policy'] == policy and r['seed'] <= 20 and r.get('seats', 1) == 1 and not r.get('trialMode')]
            assert len(rows) == 20
            pair.append(f"{sum(r['outcome'] == 'victory' for r in rows) * 5}%")
        rates.append('/'.join(pair))
    gates = {g['id']: g for g in item['gates']}
    passed = [g for g in item['gates'] if not g['id'].startswith('Linh Sa')]
    round_table.append(f"| {number}{' · giữ' if number == kept else ''} | {item['beastHpPm']} | {rates[0]} | {rates[1]} | {item['rank'][0]}/2 | {item['rank'][1]}/4 | {status(gates['CB9']['pass'])} | {status(gates['NĐ3 · backlash']['pass'])} / {status(gates['NĐ9']['pass'])} | {sum(g['pass'] for g in passed)}/{len(passed)} | {item['rank']} |")
reason = f"Giữ lượt {kept}, HP {selection['tuning']}‰ theo thứ tự CB4 → bốn cửa sổ CB10 → CB9 → số cổng; hòa giữ lượt sớm. Khi cả bốn cửa sổ CB10 đạt, CB9 chỉ báo và không tham gia xếp hạng hoặc số cổng để chọn lượt."
remaining = [g['id'] for g in counted if not g['pass']]
summary_text = (f"Đã thêm hệ số HP riêng cho talisman sân mở; giữ lượt {kept} ở {selection['tuning']}‰ sau {len(selection['rounds'])} lượt. "
                f"{sum(g['pass'] for g in counted)}/{len(counted)} cổng bắt buộc đạt; cổng trượt được giữ nguyên kết quả. "
                "Sân cũ, quạt và ô sân mở giữ nguyên 600/600 kết quả xác định; golden và hex ghim được kiểm riêng. "
                "Hash talisman sân cũ hiện tại là a8ae78f4 theo 622, khác mốc 628 nêu trong phiếu nhưng không đổi bởi 641. "
                "Check/test còn lỗi icon scholars-echo có trước sửa. Không media, không commit.")
md = ['# Phiếu 641 — Cổng talisman sân mở', '', summary_text, '', *round_table, '', reason, '',
      'Mỗi lượt 970 trận: 370 talisman sân mở + 200 ô sân mở + 200 ô sân cũ + 200 quạt. Seed 1–20 cho cổng chính; NĐ10 50 seed ghép cặp. Không loại seed chết sớm. Linh Sa tham khảo, không cộng số cổng.', '',
      *gate_table(summary['talisman']), '', '## Ô sân mở giữ nguyên', '', *gate_table([g for g in summary['slots'] if g['id'].startswith(('CB4', 'CB9', 'CB10'))]), '', 'Ô sân mở chỉ là đối chứng; hệ số HP không áp dụng nên CB9 ô còn trượt như 627b.', '', '## Bất biến và phương pháp', '',
      '600/600 đối chứng nguyên mọi trường ngoài thời gian CPU so 627b-after.json. Riêng 200 sân cũ khớp 578 ở seed/checkpoint/outcome/endTick/damage; quạt khớp các hàng 602. Nguồn TypeScript không đổi trong từng lượt.', '',
      f"Cân bằng Chuẩn đứng: tick {min(r['endTick'] for r in normal)/3600:.4f}–{max(r['endTick'] for r in normal)/3600:.4f} phút; thật {min(r['realTimeMs'] for r in normal)/60000:.4f}–{max(r['realTimeMs'] for r in normal)/60000:.4f} phút. CB9 xét mọi seed, gồm seed thua; ≤12 phút thật là thời gian mô hình người chơi, không phải CPU.", '',
      'Lệnh: `python3 scripts/balance/641-run.py` dưới khóa `/tmp/tg-heavy.lock`; bot dùng `node --import tsx scripts/balance/627b-gates.ts 641-1|641-2|641-3 --out-ticket=641`. Runner từ chối khi 641-gates.json tồn tại; từng lượt đã hoàn tất cũng bị từ chối đo lại.', '']
report = ['# Phiếu 641 — HP talisman chỉ ở sân mở', '', summary_text, '', 'Ngày 26/11/2026; một làn; phản biện Sonnet PASS vòng 2 theo phiếu. Đã đọc 627b-report/gates và 628-report. Không agent phụ, không sửa mật độ.', '',
          '## Các lượt và lượt giữ', '', *round_table, '', reason, '',
          'Xếp hạng là [số CB4 đạt, số cửa sổ thắng CB10 đạt, CB9 nếu còn dùng, số cổng đạt dùng để chọn]. Các cổng Sinh lực CB10 vẫn được báo và tính trong số cổng cuối. Dừng trước ba lượt nếu CB4, cửa sổ CB10, Tẩu Hỏa và NĐ9 đều đạt hoặc mức HP kế tiếp đã đo.', '',
          'Cổng còn trượt: ' + ', '.join(remaining) + '. Không tuyên bố toàn bộ cân bằng đạt.', '',
          '## Cổng lượt giữ', '', *gate_table(summary['talisman']), '',
          'CB9 là thời gian tick và thời gian mô hình người chơi; không phải thời gian CPU. Dữ liệu min–max dùng cả seed thua. Bảng đầy đủ: [641-gates.md](641-gates.md); dữ liệu từng trận: [641-gates.json](641-gates.json).', '',
          '## Ô sân mở giữ nguyên', '', *gate_table([g for g in summary['slots'] if g['id'].startswith(('CB4', 'CB9', 'CB10'))]), '', 'Ô sân mở chỉ là đối chứng; hệ số HP không áp dụng nên CB9 ô còn trượt như 627b.', '', '## Hex và bất biến', '', '| Kiểm | Kết quả |', '|---|---|',
          '| Heart thiếu/slots · tick 600 | world `8ec23f68` / local `725f950c` |',
          '| Survival thiếu/slots · tick 600 | world `2336843c` / local `51e2051b` |',
          '| Talisman sân cũ · tick 600 | world `779f3c28` / local `05039150` |',
          f"| Talisman sân cũ · hash/header | `{audit['talisman']['rulesHash']}` / SHA-256 `{audit['talisman']['headerSha256']}`; nguyên mốc 622 |",
          f"| Talisman sân mở · dấu mới có chủ đích | rulesHash `{summary['talismanOpen']['rulesHash']}`; header SHA-256 `{summary['talismanOpen']['headerSha256']}`; tick 600 world `{checkpoint['world']}` / local `{checkpoint['local']}` |",
          '| Sân cũ so 578 | 200/200, 0 khác biệt seed/checkpoint/outcome/endTick/damage |',
          '| Quạt / ô sân mở / ô sân cũ so 627b | 600/600 nguyên mọi trường ngoài timing; 0 hàng quạt khác 602 |',
          '| Fixture golden, test bất biến, baseline 578 | SHA-256 nguyên mốc; không cập nhật golden |',
          '| Nguồn trong từng lượt | Không đổi; `641-logs/round-*-sources.json` |', '',
          'Mốc `c41591c1` của 628 đã được thay bởi 622 trước phiếu này: `622-baseline.json` và `627b-logs/invariants.log` đều ghim `a8ae78f4`. 641 giữ nguyên nguồn hiện hành; không sửa TALISMAN_RULES để quay về hash lịch sử. Khác biệt này không phải thay đổi của 641.', '',
          '## Kiểm tra', '', '| Lệnh | Kết quả |', '|---|---|',
          '| pnpm test trước | FAIL nền: 2.652 đạt / 1 trượt; scholars-echo; `641-logs/test-before.log` |',
          '| Test tập trung | PASS 20/20 (641 và 628); `641-logs/focused-fixed.log` |',
          '| TypeScript trước bot | PASS; `641-logs/types-fixed.log` |']
for name, label in [('check', 'pnpm check'), ('test', 'pnpm test sau'), ('build', 'pnpm build'), ('golden', 'survival-golden.ts'), ('invariants', '622-verify.ts')]:
    report.append(f"| {label} | {'PASS' if codes[name] == 0 else 'FAIL'} · exit {codes[name]}; `scripts/balance/641-logs/{name}.log` |")
report += ['', 'Check dừng ở test icon; build được chạy riêng. Không sửa media hoặc nới test để che lỗi nền. Build vẫn có cảnh báo chunk lớn nếu log ghi. Không làm browser/video vì phiếu cấm media.', '',
           '## Tệp đã ghi', '',
           '- Game: `src/content/rules.ts` chỉ thêm OPEN_ARENA_TUNING; `src/sim/elites.ts` chỉ hệ số HP; `src/app/app.ts` chỉ hash và import hằng số cần thiết.',
           '- Cổng: `scripts/balance/survival-gates.ts`, `627b-gates.ts`, `641-run.py`, `641-report.py`, `641-[1-3]*`, `641-logs/**`; hai test mới `tests/sim/open-arena-tuning-641.test.ts`, `survival-gates-641.test.ts`.',
           '- Repo cha: `docs/codex-queue/641-gates.md`, `641-gates.json`, `641-report.md`.', '',
           'Chủ dự án cần xem các cổng còn trượt và khác biệt hash lịch sử nêu trên. Không chỉnh thú, kỹ năng, mật độ, golden, hình học hoặc nguồn ngoài danh sách cho phép.', '']
write_new(DOCS / '641-gates.md', '\n'.join(md))
write_new(DOCS / '641-report.md', '\n'.join(report))
# Final JSON seals measurement only after all reviewable outputs have been prepared.
write_new(DOCS / '641-gates.json', json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(f'Đã ghi 641-report.md và 641-gates.md/json; giữ lượt {kept}.')
