"""Tổng hợp kết quả đã lưu của phiếu 612; không chỉnh số liệu hoặc ngưỡng."""
from pathlib import Path
import json

root = Path(__file__).resolve().parents[4]
game = root / 'games/immortality-cultivation'
queue = root / 'docs/codex-queue'
logs = game / 'scripts/balance/612-logs'
reports = {n: json.loads((queue / f'{n}-gates.json').read_text()) for n in ['600b', '611', '612']}
now, before = reports['612'], reports['611']
assert now['complete'] and now['expected'] == 370 and len(now['runs']) == 370 and not now['failures']
assert now['profile']['sameHashes'] and now['slots']['complete'] and len(now['slots']['runs']) == 200 and not now['slots']['mismatches']
invariants = json.loads((logs / 'invariants.json').read_text())
assert all(x['same'] for x in invariants['hashes'])
for name in ['check', 'test', 'build', 'matrix', 'slots', 'golden']:
    assert (logs / f'{name}.exit').read_text().strip() == '0', name

def gates(n): return {g['id']: g for g in reports[n]['gates']}
def mandatory(r): return [g for g in r['gates'] if not g['id'].startswith(('CB2 ·', 'CB4 ·', 'Linh Sa ·'))]
def score(r): return f"{sum(g['pass'] for g in mandatory(r))}/{len(mandatory(r))}"
def result(g): return g['value'] + (' · ĐẠT' if g['pass'] else ' · TRƯỢT')

lines = [
'# Phiếu 612 — Tĩnh Tâm Hộ Thể', '',
'Đã thêm thưởng đứng yên khi gõ, hình từ bốn ảnh có sẵn và biểu tượng tầng cạnh Health; âm chỉ có sự kiện/backlog. Giữ cấu hình gốc §5.3b: CB4 Cân bằng/Thử thách từ 40/65 xuống 0/10 điểm %, người đi vẫn thắng 100%. Đủ 370 trận và cổng ô 200/200 trùng 578. CB10 thắng đứng tăng lên 100%, vượt dải 60–80%; toàn bộ cân bằng chưa đạt. Heart/ô/golden giữ nguyên; dấu cấu hình talisman đổi có chủ đích. Check, test và build đều đạt. Không sinh ảnh/âm, không commit. Hình chưa được xem/chấm mù trong host chơi.', '',
'Ngày 25/11/2026. Một làn, dùng phản biện PASS vòng 2 của phiếu; không agent phụ. Đã đọc 600b-report, 611-report, NGO_DAO_CANH §5.3b. Chỉ ghi các đường được phép, Git chỉ status/diff.', '',
'## Cấu hình giữ và quy tắc', '',
'- `TALISMAN_RULES.stillMind`: giảm 0/250/450/600 ‰; tầng 1 sau 60 tick đứng và đang gõ, thêm tầng mỗi 90 tick; tối đa 3. Phím ô 1–4 có hiệu lực trong 90 tick. Không có phím thì không tích thêm; không tự mất tầng chỉ vì ngừng gõ.',
'- So vị trí world.heroes giữa hai tick; độ dời ≥1 mm là di chuyển. Đi liên tục 18+30=48 tick thì xóa tầng; dừng trong ân hạn thì giữ tầng. Nhảy >1.500 mm hoặc cast radiant-step xóa ngay; không tích khi đang lướt. Bị đánh không xóa.',
'- Tầng 3: nhịp đầu sau 240 tick, rồi mỗi 240 tick khi đứng và còn gõ; bán kính 2.500 mm, đẩy 1.500 mm bằng pushBeast đã được xuất sẵn. Không sửa survival-seek.ts hoặc wards.ts.',
'- Quan sát word-progress/cast ngay khi sim phát để ghi đồng hồ gõ đúng tick; Backspace và từ ngoài ô 1–4 không tích. Móc stepStillMind sau stepCasts, trước các đòn đánh. Bốn trường chính và tọa độ/đồng hồ phụ đều nguyên, thuộc world; băm riêng khi world.talismans có mặt. Giữ hai mẫu tầng theo tick để local trả sát thương tại strikeTick.',
'- Bắt buộc dùng quyền dự phòng `src/local/zones.ts`: trước đây wardHalves chia base trước hook, khiến tầng 3 + ward giảm 80%. Nay truyền cờ wardHalves vào survivalDamageTaken rồi nhân và chặn trần 750 ‰; đòn boss 250 HP còn 63 HP theo làm tròn half-up. Ward chặn hoàn toàn vẫn chặn; nhánh legacy giữ thứ tự cũ. Iron Skin vẫn xử lý theo đường sẵn có sau đó.',
'- **Giữ cấu hình gốc, chỉ 1/3 cấu hình được dùng.** CB4 cả hai preset đạt ≤15 điểm % và người đi ≥80%, nên điều kiện phải thử cấu hình khác không xảy ra. Không chỉnh các luật khác để kéo CB10 hoặc NĐ3/NĐ9 qua cổng.', '',
'## CB4 trước/sau', '',
'“Trước” là ma trận 611 đã lưu, ngay trước tính năng này; không gọi nó là lượt chạy lại mã 611. Mốc 600b được in riêng để đối chiếu phiếu. Mỗi hàng có 20 seed cho đứng và 20 seed cho đi, cùng mô hình Chuẩn.', '',
'| Preset | 600b lịch sử | 611 trước | 612 sau |', '|---|---|---|---|',
]
for preset in ['Cân bằng', 'Thử thách']:
    k = 'CB4 · ' + preset
    lines.append('| ' + preset + ' | ' + ' | '.join(result(gates(n)[k]) for n in ['600b','611','612']) + ' |')
lines += ['', '**CB4 đạt 2/2; người đi thắng 20/20 ở cả hai preset.** CB10 đứng Cân bằng thắng 20/20 =100%, trượt dải 60–80%. Với người đi giữ 100%, CB4 ≤15 đòi đứng ≥85%; vì vậy không thể đồng thời nằm trong dải CB10 tối đa 80% ở dân số này. Đây là xung đột số đích cần chủ dự án xem, không nới cổng trong phiếu.', '',
'## Các cổng khác', '',
f'25 cổng cũ đạt **{score(now)}**, trước 611 **{score(before)}**; không gọi toàn bộ cân bằng đã đạt. CB2/CB4/Linh Sa nằm riêng trong gates; riêng CB4 là cổng bắt buộc của phiếu 612.', '',
'| Cổng | 611 trước | 612 sau | Ngưỡng giữ |', '|---|---|---|---|']
for g in mandatory(now):
    old = gates('611')[g['id']]
    lines.append(f"| {g['id']} | {result(old)} | {result(g)} | {g['threshold']} |")
lines += ['', f"Ma trận cuối: **370/370**, 0 lỗi worker, {now['elapsedSeconds']:.2f} s; profiler cùng checkpoint. Thành phần: 200 S10 +20 Trẻ em/relax +20 hai ghế +30 Chuẩn để đủ 50 cặp +50 always-novice +50 always-heaven. Không đổi lựa chọn từ, WPM, sai phím, sửa lỗi thử thách, chính sách thẻ hoặc preset. Dùng sân mặc định của 600b/611; không tự đổi sang sân mở.", '',
'## Kiểm tra và bất biến', '',
'| Kiểm | Kết quả |', '|---|---|',
'| pnpm test trước | PASS, 194 tệp, 2.467/2.467 |',
'| Test mới | 23/23: 18 sim, 4 presenter hình, 1 HUD; test hành vi viết trước triển khai, lưu log đỏ/xanh |',
'| pnpm check cuối | PASS, exit 0; Kit + 197 tệp/2.490 test + TypeScript/Vite |',
'| pnpm test độc lập cuối | PASS, exit 0; 197 tệp, 2.490/2.490 |',
'| pnpm build độc lập | PASS, exit 0; TypeScript/Vite |',
'| Golden | PASS 3/3 trận đầy đủ; không update fixture |',
f"| Ô so 578 | 200/200, 0 khác biệt; {now['slots']['elapsedSeconds']:.2f} s |", 
'| Heart tick 600, thiếu cờ/slots | world 8ec23f68 / local 725f950c; không có stillMind |',
'| Survival-ô tick 600, thiếu cờ/slots | world 2336843c / local 51e2051b; không có stillMind |',
f"| Talisman start-only tick 600, seed 1/Chuẩn đứng, không gõ | world {invariants['talisman']['tick600']['world']} / local {invariants['talisman']['tick600']['local']} |", 
f"| Header talisman mới | SHA-256 {invariants['talisman']['headerSha256']}; rulesHash {invariants['talisman']['rulesHash']} |", 
'| Ba tệp ghim | talisman-invariants.test.ts, survival-golden.json, 578-baseline-slots.json trùng SHA-256 của 600b |',
'| git diff --check, đúng các tệp phiếu | PASS |', '',
'Header talisman thay SHA-256 từ 92857cb7d53cff14b2f076679372ebcb9738a4fec93a113da06bf0e64703e408 vì matchRulesHash đã băm TALISMAN_RULES. Cập nhật đúng nhánh talisman trong arena-fan.test.ts; hai SHA header legacy không đổi. Lượt check/test đầu sau sửa trượt đúng ca này; lưu check-header-red.log/test-header-red.log, không xóa dấu vết. Không sửa app.ts hoặc các tệp fixture bất biến. Cảnh báo import GLTFLoader tĩnh/động và chunk lớn giữ như nền.', '',
'## Hình, HUD, âm và phần chưa nghiệm thu', '',
'- Bốn PNG sao chép nguyên byte vào fx/still-mind; SOURCES.md ghi đường gốc/vai trò. Sigil alpha 0,25/0,40/0,55, xoay chậm; quầng chỉ tầng 3, hai dải khí atlas nhạt, vòng nhịp đẩy nở 0,6 s. Tắt sigil presence cũ khi có tầng để vòng chân là điểm nhấn. Mọi hình mới đều từ plane có texture; không thêm hình học vòng hoặc hạt tự vẽ. Reduced motion dừng xoay/atlas, hạ lớp phụ, nhịp đẩy chỉ tan tại cỡ cuối; tài nguyên được dispose.',
'- Biểu tượng nền slot-corona 28 px cạnh Health, số tầng runtime, tên truy cập English; tầng 0 ẩn. Chỉ tải lớp hình ở talisman. Sự kiện still-mind có stage layer/lost/pulse; không nối tệp âm, đã thêm dòng backlog tiếng ngân lên tầng và nhịp đẩy theo Q6.',
'- Không sinh ảnh mới hoặc âm mới; không sửa wards.ts, SURVIVAL, gameplay ngoài talisman, golden hoặc mốc 578. Không chạy browser/chụp/video/chấm mù vì phiếu không cấp đường ghi capture/review; test presenter không phải nghiệm thu thị giác. Chủ dự án/điều phối cần xem hình trong host chơi ở thiết lập thật, nhất là vòng chân/quầng và biểu tượng Health; chưa tuyên bố đạt điểm nghệ thuật.', '',
'## Tệp đã ghi', '',
'Đường dưới đây tính từ games/immortality-cultivation, trừ dòng cuối:', '',
'- src/sim/still-mind.ts, world.ts, survival-strike.ts, hash.ts.',
'- src/content/rules.ts (chỉ TALISMAN_RULES), types.ts; src/local/zones.ts (lý do ở trên).',
'- src/view/player-view.ts, still-mind-view.ts; src/ui/hud-wings.ts (chỉ biểu tượng tầng).',
'- public/assets/immortality-cultivation/fx/still-mind/{sigil-formation.png,wisps-qi-rise.atlas.png,circle_02.png,slot-corona.png,SOURCES.md}.',
'- tests/sim/still-mind.test.ts, tests/sim/arena-fan.test.ts (chỉ SHA talisman/comment); tests/view/still-mind-view.test.ts, tests/ui/still-mind-hud.test.ts.',
'- scripts/balance/survival-gates.ts (nhánh 612, đủ 370 trận, NĐ9 ký tự và mô tả đúng phiếu); 612-verify.ts, 612-final-gates.sh, 612-report.py, 612-logs/**.',
'- Tại repo cha: docs/work/tasks/audio-backlog.md (thêm một dòng); docs/codex-queue/612-gates.md, 612-gates.json, 612-report.md.', '',
'Tái lập: VITEST_MAX_THREADS=4 pnpm check; bash scripts/balance/612-final-gates.sh; python3 scripts/balance/612-report.py. Log ở scripts/balance/612-logs, số liệu gốc ở docs/codex-queue/612-gates.json. Không commit/push/reset/clean/stash.',
]
(queue / '612-report.md').write_text('\n'.join(lines) + '\n')
print('Đã ghi docs/codex-queue/612-report.md')
