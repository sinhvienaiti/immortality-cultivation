"""Kết báo cáo 614b từ số đo lưu nguyên vẹn; không chạy thêm trận."""
from pathlib import Path
import json, sys
root = Path(__file__).resolve().parents[4]
game = root / 'games/immortality-cultivation'
queue = root / 'docs/codex-queue'
logs = game / 'scripts/balance/614b-logs'
kept = int(sys.argv[1])
rounds = [(i, json.loads(p.read_text())) for i in range(1, 4) if (p := logs / f'round{i}-summary.json').exists()]
s = dict(rounds)[kept]
v = json.loads((logs / 'invariants.json').read_text())
baseline = json.loads((game / 'scripts/balance/614b-baseline.json').read_text())
chosen = json.loads((queue / '614b-gates.json').read_text())
assert chosen == json.loads((logs / f'round{kept}-gates.json').read_text())
assert v['rules']['stillMind'] == s['knobs']
assert all(x['challengeUnchanged614']['same'] for _, x in rounds)
def verdict(ok): return 'ĐẠT' if ok else 'TRƯỢT'
def win(x, preset, policy): return x['presets'][preset][policy]['wins'] * 5
def number(x): return f'{x:.2f}'
def gate(x, name): return x['gates'][name]['value']
def cb4(x, preset):
    a = x['presets'][preset]
    return f"{a['gapPp']} điểm % · {verdict(a['priority1'])}"
def drift(x): return all(x['presets'][p][q]['cb9DriftPass'] for p in ['balanced','challenge'] for q in ['stand','mobile'])
def score(x):
    return (all(x['presets'][p]['priority1'] for p in ['balanced','challenge']), -max(65-win(x,'balanced','stand'), 0, win(x,'balanced','stand')-80),
        x['gates']['NĐ3 · backlash']['pass'] and x['gates']['NĐ9']['pass'], x['mandatoryPassed'])
eligible = [(i,x) for i,x in rounds if drift(x)]
best = max(score(x) for _,x in eligible)
assert score(s) == best
lines = ['# Phiếu 614b — Tĩnh Tâm Hộ Thể theo preset', '',
    f"Đã tách bảng giảm sát thương và nhịp đẩy theo preset, đo đủ {len(rounds)} lượt × (370 trận phù + 200 trận ô). Giữ lượt {kept} theo thứ tự ưu tiên của phiếu. Cân bằng đứng/đi {win(s,'balanced','stand')}/{win(s,'balanced','mobile')}%; Thử thách giữ 85/100%. CB4 đạt cả hai; CB10 Cân bằng {'đạt' if s['gates']['CB10 · thắng']['pass'] else 'chưa đạt'}. Tẩu Hỏa, NĐ9 và guard trung vị thật giữ đạt. Heart, survival không cờ, golden và ô 578 không đổi; toàn bộ 100 trận Thử thách mỗi lượt trùng 614. Check/test/build đạt. Không media, không commit.", '',
    'Ngày 26/11/2026; phiếu ngày 25/11. Một làn, áp dụng Sonnet critic PASS vòng 1 đã có trong phiếu; không gọi agent phụ. Đã đọc 612-report, 614-report, 614-gates và NGO_DAO_CANH §5.3b.', '',
    '## Bảng preset và phạm vi', '',
    f"- Cấu hình giữ: `reductionPm.balanced = {s['knobs']['reductionPm']['balanced']}`, `pulseTicks.balanced = {s['knobs']['pulseTicks']['balanced']}`. Thử thách luôn `[0,250,450,600]` và 240 tick.",
    '- `relax` và `learn` dùng cả hai giá trị `balanced`, nghĩa là hai preset này cũng yếu đi. Tra preset chỉ trong hàm nhỏ `stillMindPreset` ở `still-mind.ts`, dùng cho sát thương và hai lịch nhịp đẩy. Không cần sửa survival-strike.ts hoặc kiểu World.',
    '- Giữ tích tầng 60/90 tick, cửa sổ gõ 90, di chuyển 18 + ân hạn 30, bán kính đẩy 2.500 mm, độ đẩy 1.500 mm và trần giảm tổng 750‰. `beastHpPm=1000`, hồi ô 900/900/900, TRIALS và bot nguyên trạng 614.', '',
    '## Các lượt', '',
    'Mỗi tỷ lệ đứng/đi dùng 20 seed Chuẩn, cùng dân số và script 614. Mỗi lượt chỉ một cần gạt; lượt 1 bảng theo phiếu, lượt 2 chỉ bảng balanced, lượt 3 nếu có chỉ nhịp đẩy balanced.', '',
    '| Lượt | Dãy balanced ‰ | Nhịp CB/TT (tick) | CB4 Cân bằng | CB4 Thử thách | CB10 đứng/đi CB; TT (%) | Tẩu Hỏa | NĐ9 ô 2–4 | CB9 tuyệt đối | Cổng đạt |',
    '|---|---|---|---|---|---|---|---|---|---|']
for i,x in rounds:
    nd9 = gate(x,'NĐ9').split('ô 2–4 ')[-1]
    lines.append(f"| {i}{' (giữ)' if i==kept else ''} | {x['knobs']['reductionPm']['balanced']} | {x['knobs']['pulseTicks']['balanced']}/240 | {cb4(x,'balanced')} | {cb4(x,'challenge')} | {win(x,'balanced','stand')}/{win(x,'balanced','mobile')}; {win(x,'challenge','stand')}/{win(x,'challenge','mobile')} | {gate(x,'NĐ3 · backlash')} · {verdict(x['gates']['NĐ3 · backlash']['pass'])} | {nd9} · {verdict(x['gates']['NĐ9']['pass'])} | {gate(x,'CB9')} · {verdict(x['gates']['CB9']['pass'])} | {x['legacyPassed']}/25 gốc; {x['mandatoryPassed']}/32 bắt buộc |")
lines += ['', '25 cổng gốc theo 614; 32 bắt buộc thêm CB2/CB4 hai preset và ba cửa sổ thắng. Riêng 614b chấm Thử thách đứng đúng 85%, đi đúng 100% theo mốc giữ, không dùng cửa sổ 65–80% cũ của 614. Linh Sa vẫn in nhưng không cộng; guard thời gian in riêng. Không bỏ seed hoặc cổng trượt.', '',
    '## CB9 và guard trung vị thật', '',
    'Trung vị nền 614: Cân bằng đứng/đi 12,070064 / 11,812467 phút; Thử thách 12,240925 / 11,937628 phút. Guard chấm số chưa làm tròn, không tăng quá 0,5 phút; báo cả người đi.', '',
    '| Lượt | CB đứng/đi: trung vị thật (Δ614 phút) | TT đứng/đi: trung vị thật (Δ614 phút) | Guard bốn nhóm |', '|---|---|---|---|']
for i,x in rounds:
    cells=[]
    for preset in ['balanced','challenge']:
        cells.append(' / '.join(f"{x['presets'][preset][q]['medianRealMinutes']:.6f} ({x['presets'][preset][q]['delta614']:+.6f})" for q in ['stand','mobile']))
    lines.append(f"| {i} | {' | '.join(cells)} | {verdict(drift(x))} |")
lines += ['', '## Lượt giữ và phần chưa đạt', '',
    f"Giữ lượt **{kept}**: cả ba lượt giữ CB4 hai preset, Tẩu Hỏa/NĐ9 đạt và cùng 21/32 cổng bắt buộc; lượt 3 đưa thắng đứng Cân bằng gần cửa sổ CB10 nhất (lệch 5 điểm %, so với 10 và 15 ở lượt 2/1). Thứ tự xét: CB4 và người đi cả hai preset → CB10 Cân bằng → Tẩu Hỏa ≤10% cùng NĐ9 đạt → số cổng bắt buộc.",
    'CB10 vẫn chấm đúng cửa sổ 65–80%; nếu mọi lượt giữ CB4 đều trượt CB10, chọn tỷ lệ gần cửa sổ hơn tại bước ưu tiên CB10, không đổi verdict. Nếu bằng toàn bộ tiêu chí thì giữ lượt sớm hơn. Guard bốn nhóm phải đạt trước khi xét giữ.', '',
    'Người đi Cân bằng thắng 100% trong mọi lượt. Do đó đứng ≤80% sẽ chênh ít nhất 20 điểm %, vượt CB4 ≤15; đứng đạt CB4 phải ≥85%. Không có lượt nào đồng thời thỏa cả hai cửa sổ này. Đã dùng đủ lượt được phép, không đổi bot hoặc ngưỡng để tạo PASS. CB9 tuyệt đối vẫn là nợ cân bằng; guard trung vị không thay thế cổng tuyệt đối.', '',
    'NĐ9 lượt giữ: ' + gate(s,'NĐ9') + '.', '',
    'Các hạng NĐ3 lượt giữ: ' + '; '.join(g + ': ' + gate(s,'NĐ3 · '+g) + ' · ' + verdict(s['gates']['NĐ3 · '+g]['pass']) for g in ['heaven-sent','mastery','adept','novice','backlash']) + '. Sơ Khuy 15,67% vượt trần quy ước 15%; không gọi phần hạng đã đạt toàn bộ.', '',
    '## Kiểm tra và bất biến', '',
    '| Kiểm | Kết quả |', '|---|---|',
    '| pnpm test trước sửa | PASS, 199 tệp; 2.503/2.503 |',
    '| Test cuối (check và test độc lập) | PASS, 199 tệp; 2.509/2.509, gồm 24 ca still-mind |',
    '| Đối chiếu nguồn đo | Dấu nguồn ma trận và ô khớp mã giữ; provenance.json. Header 100 trận Thử thách/lượt chỉ đổi rulesHash; challenge-audit.json |']
for name in ['check','test','build','golden']:
    code=(logs/f'{name}.exit').read_text().strip()
    assert code=='0'
    lines.append(f"| {'survival-golden.ts' if name=='golden' else 'pnpm '+name} | PASS, exit {code}; `scripts/balance/614b-logs/{name}.log` |")
for i,x in rounds:
    lines.append(f"| Lượt {i}: dân số/ô/profiler | {x['matches']}/370, {x['failures']} lỗi; 200/200 so 578, 0 khác biệt; profiler cùng hash; 100/100 trận Thử thách trùng 614 |")
lines += [
    '| Heart tick 600, thiếu cờ và slots | world **8ec23f68** / local **725f950c**, không có stillMind |',
    '| Survival-ô tick 600, thiếu cờ và slots | world **2336843c** / local **51e2051b**, không có stillMind |',
    '| Talisman start-only tick 600 | world **779f3c28** / local **05039150** |',
    f"| Header talisman giữ | rulesHash **{v['talisman']['rulesHash']}**; SHA-256 **{v['talisman']['headerSha256']}** |",
    '| Hai header legacy | SHA-256 ec56c7d90e814b94f6aaf556858eb45020440bd7099bb472ebe9ef485a0a7559, giữ nguyên |',
    f"| Mốc Thử thách seed 1 | {len(baseline['result']['checkpoints'])} checkpoint nguyên vẹn; cuối tick {baseline['result']['endTick']}, world {baseline['result']['checkpoints'][-1]['world']}, local {baseline['result']['checkpoints'][-1]['local']}; {baseline['result']['outcome']} |",
    f"| SHA-256 kết quả mẫu | {baseline['resultSha256']} |",
    f"| Luật khác/luật Thử thách | {verdict(v['otherRulesUnchanged'])} / {verdict(v['challengeRulesUnchanged'])} so 614 |"]
for pin in v['hashes']:
    assert pin['same']
    lines.append(f"| {pin['path']} | SHA-256 {pin['actual']}; nguyên byte |")
lines += ['', 'Chỉ dấu cấu hình talisman đổi có chủ đích từ rulesHash f00bb8d1 / SHA f3f2d2371c297bc2391e99d278410a194676a7f9c1401229dab5a6fb0cf556c5 của 614. So mẫu trước/sau loại duy nhất rulesHash trong header và thời gian profiler của máy; các trường header khác, toàn bộ checkpoint và toàn bộ kết quả xác định được so nguyên JSON byte. Không sửa fixture golden hoặc mốc 578.', '',
    'Test cập nhật giảm sát thương đủ bốn preset và bốn tầng, sát thương kết hợp ward/cap và lịch tầng trước đòn. Test phân biệt lịch đẩy đầu/lặp của cả bốn preset bằng nhịp balanced khác challenge, khôi phục luật sau test; ghim nguyên bảng giữ và mọi tick/range/cap. Test trận mẫu chạy lại thật, không sinh lại mốc sau sửa. Test header chỉ đổi SHA talisman, giữ hai SHA legacy.', '',
    '## Tệp đã ghi và tái lập', '',
    '- Trong game: src/content/rules.ts (chỉ TALISMAN_RULES.stillMind), src/sim/still-mind.ts.',
    '- Tests: tests/sim/still-mind.test.ts, tests/sim/arena-fan.test.ts (chỉ SHA talisman/comment).',
    '- scripts/balance: survival-gates.ts (nhánh 614b), 614b-baseline.ts/.json, 614b-verify.ts, 614b-round.sh, 614b-summary.py, 614b-final-checks.sh, 614b-report.py, 614b-logs/**.',
    '- Repo cha: docs/codex-queue/614b-gates.md, 614b-gates.json, 614b-report.md. Gates cuối là nguyên bản lượt giữ; đủ ma trận/đối chứng mỗi lượt nằm trong 614b-logs.',
    '- Tái lập số: `bash scripts/balance/614b-round.sh <1|2|3>` từ chối lượt đã đủ; dùng dữ liệu lưu để đọc lại bằng 614b-summary.py. Không chạy lại để vượt ba lượt. Không chạy 614b-baseline.ts sau sửa; script từ chối ghi đè mốc.',
    '- Kiểm cuối: `VITEST_MAX_THREADS=4 bash scripts/balance/614b-final-checks.sh`; đọc báo cáo bằng `python3 scripts/balance/614b-report.py '+str(kept)+'`.', '',
    'Không làm media, browser, video, chấm hình hoặc sửa thiết kế vì ngoài phiếu. Chủ dự án/điều phối cần chốt xung đột CB4–CB10 và phần CB9 còn trượt; đây không phải tuyên bố toàn bộ cân bằng đạt. Không commit/push/reset/clean/stash; Git chỉ status/diff.', '']
(queue/'614b-report.md').write_text('\n'.join(lines))
print('Đã ghi docs/codex-queue/614b-report.md')
