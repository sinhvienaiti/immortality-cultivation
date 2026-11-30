"""Kết bảng đối chiếu, giữ dữ liệu từng seed và nêu rõ cổng chưa đo."""
import json
from pathlib import Path

repo = Path(__file__).resolve().parents[4]
game = repo / 'games/immortality-cultivation'
queue = repo / 'docs/codex-queue'
path = queue / '583c-gates.json'
report = json.loads(path.read_text())
old = json.loads((queue / '583-gates.json').read_text())
extra = report.get('extraDropPoint', {})
assert report['complete'] and len(report['runs']) == 240
assert extra.get('complete') and len(extra['runs']) == 240
assert report['slots']['complete'] and len(report['slots']['runs']) == 200
assert not report['slots']['mismatches']

old_gates = {g['id']: g for g in old['gates']}
extra_gates = {g['id']: g for g in extra['gates']}
blocked = [g['id'] for g in report['gates'] if g['value'].startswith('Chưa')]
report['unmeasuredGates'] = blocked
report['invariants'] = {
    'heart': {'world': '8ec23f68', 'local': '725f950c'},
    'survivalSlots': {'world': '2336843c', 'local': '51e2051b'},
    'pinnedTest': 'tests/sim/talisman-invariants.test.ts',

}
report['verification'] = {
    'before': {'files': 170, 'tests': 2030, 'passed': 2030, 'exit': 0, 'seconds': 36.79},
    'check': {'files': 171, 'tests': 2049, 'passed': 2049, 'exit': 0, 'testSeconds': 43.24, 'buildSeconds': 1.45},
    'test': {'files': 171, 'tests': 2049, 'passed': 2049, 'exit': 0, 'seconds': 37.43},
    'build': {'exit': 0, 'seconds': 1.41},
    'golden': {'matches': 3, 'passed': 3, 'exit': 0, 'seconds': 0.748},
}
path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')

def cell(text):
    return str(text).replace('|', '\\|').replace('\n', ' ')

def result(g):
    if not g:
        return 'Chưa đo ở 583'
    if g['value'].startswith('Chưa'):
        return g['value'] + ' · **CHƯA ĐO**'
    return g['value'] + (' · ĐẠT' if g['pass'] else ' · TRƯỢT')

lines = ['| Cổng | 583 | 583c · rơi ×0,7 | 583c · điểm thêm rơi ×1,0 | Đích §5 |',
         '|---|---|---|---|---|']
for gate in report['gates']:
    lines.append('| ' + ' | '.join(cell(x) for x in [gate['id'], result(old_gates.get(gate['id'])),
                  result(gate), result(extra_gates.get(gate['id'])), gate['threshold']]) + ' |')
table = '\n'.join(lines)
failed = [g['id'] for g in report['gates'] if not g['pass'] and not g['value'].startswith('Chưa')]
method = '''- Mỗi điểm đủ 240 trận: ma trận 200 của 583, 20 Trẻ em/Thư giãn và 20 Chuẩn/hai ghế; seed 1–20. Cổng chính dùng Chuẩn đứng/Cân bằng/một ghế. Không loại seed chết sớm; đợt chưa hoàn thành nhận Sinh lực 0.
- Cấu hình chính giữ rơi ×0,7, hồi 18 s, phù tấn công ×4; điểm thêm chỉ đổi rơi bầy/Nhỏ/Vừa thành 30/150/400 bps (×1,0). Không quét điểm thứ ba. Mỗi trận điểm thêm chạy trong tiến trình con riêng, không có loader hook hoặc vá chuỗi nguồn.
- Giờ bot cộng 1.500 ms mỗi mục ở Vấn Tâm, Bổ Khuyết và Quy Chân. Bot dùng buildTrial và scoreTrial thật; pErr, nhiễu tốc độ và xác suất nhớ giữ như 583. Hạng tính mọi lần thử lại, kể cả Tẩu Hỏa.
- Mô hình người chơi: phù thủ dùng khi một đòn đang báo bao phủ vị trí anh hùng hoặc Sinh lực <60%; nếu không thì khi đầy túi hoặc còn ≤5 s trước hết hạn (cùng khoảng nhấp nháy của phù). Đây là chính sách bot, không phải chặn trong sim. Phù tấn công vẫn cần ≥6 thú trong vùng, có ngoại lệ đầy túi ưu tiên UID tấn công cũ nhất của 583.
- Phần thời gian thử thách là tổng elapsedMs / (endTick × 1.000/60 + tổng elapsedMs); hai ghế vẫn cộng thời gian từng ghế để đối chiếu 583, là ước lượng bảo thủ chứ không phải max thời gian hai người. Chưa cộng chuyển bảng/cut-in của view.
- Kích/rơi tính UID thành công/rơi; bảo đảm dùng reason=pity từ talisman-drop, đối chiếu UID khi talisman-cast. Không suy từ pityHalf. Rơi ép và rơi chắc giữ thanh, rơi do dùng thanh đầy đặt lại 0.
- CB3 đã bỏ ở chế độ phù. Không dùng tỷ lệ sát thương làm số thay thế NĐ6.'''

blocker = '''NĐ6 **chưa triển khai/đo chính xác**, không gán 0% hoặc coi là trượt cân bằng. Sự kiện hit hiện phát sau khi trừ máu và không có mã đòn hay dấu talisman; các skill-fx hiện có không tạo ranh giới đầy đủ cho từng nhát kiếm, lần quét đường và nhịp vùng. Đếm theo tick/nguồn hoặc tính lại sau mỗi con chết sẽ sai làm rõ của phiếu. Đã gửi yêu cầu cho phép sửa tối thiểu src/sim/combat.ts, src/sim/skills.ts, src/sim/crescent-barrage.ts để thêm sự kiện; ba tệp này nằm ngoài danh sách được ghi, nên chưa chạm. Cần chủ dự án xác nhận phạm vi rồi nối đầu dò qua sự kiện, viết test hai đòn cùng tick và nhiều con chết cùng đòn, sau đó chạy lại hai điểm.'''

gates_md = f'''# Phiếu 583c — Ngộ Đạo Cảnh: đo lại cổng

Hai điểm talisman đủ 240/240 trận mỗi điểm; điểm chính có {len(report['failures'])} lỗi worker. Cổng ô 200/200 trùng 578, 0 khác biệt. NĐ6 còn thiếu sự kiện được phép sửa; phiếu chưa hoàn tất.

{table}

## Phương pháp

{method}

## Cổng chưa đo

{blocker}

## Bất biến và kiểm

- Heart world/local: `8ec23f68` / `725f950c`; survival-ô: `2336843c` / `51e2051b`; test ghim xanh, không sửa tệp ghim.
- Cổng ô: 200/200 trùng seed, mọi checkpoint world/local, outcome, endTick và damage; không nạp override. Golden survival 3/3 khớp, không cập nhật fixture.
- pnpm check, pnpm test độc lập và pnpm build độc lập đều exit 0. Sau có 171 tệp, 2.049/2.049 test; trước có 170 tệp, 2.030/2.030 test.
- Bộ đo kiểm profiler cùng hash: {report['profile']['sameHashes']}. Đây không phải phép đo FPS/render.
- JSON giữ từng seed của cả hai điểm, cổng ô, nguồn ký, kiểm và danh sách cổng chưa đo. Không sửa báo cáo 583/583b hoặc mốc 578.
'''
(queue / '583c-gates.md').write_text(gates_md)

summary = '''Đã sửa năm luật §5.2 trong chế độ phù: tự hút sau 90 tick và bay 15 tick, cộng giờ nghĩ mỗi mục, chấm theo chuỗi cuối, chính sách phù thủ và phân loại rơi để giữ thanh bảo đảm. Tỷ lệ kích tăng từ 29,67% lên 65,59%; thời gian trong cảnh lên 19,01% và vẫn ngoài đích. Hai điểm talisman đã đo đủ 480 trận; 200/200 trận ô trùng mốc 578. Kiểm cuối xanh 2.049 test, check/build đạt, golden giữ nguyên. Phiếu chưa hoàn tất: NĐ6 cần thêm sự kiện ở ba tệp ngoài danh sách được ghi; đã hỏi mở phạm vi và chưa sửa các tệp đó. Không tự đổi cân bằng để làm cổng xanh.'''
report_md = f'''# Phiếu 583c — Báo cáo

{summary}

## Cổng 583 / 583c

{table}

Cổng trượt đo được ở cấu hình giữ: {', '.join(failed)}. NĐ6 là thiếu phép đo, không phải một tỷ lệ trượt đã quan sát. Chủ dự án cần xem các dòng này trước khi quyết định phiếu cân bằng tiếp; điểm ×1,0 chỉ là thí nghiệm được giao, chưa đưa vào luật mặc định.

## Thực hiện

- `src/sim/talismans.ts`: landTick cả phù mới và phù thay ra; tự hút gần nhất, hòa ghế nhỏ, bỏ ghế bị hạ, dùng luật nhặt/túi/bậc/Thiên cũ; chặn ghi một lần và thử lại khi UID túi hoặc sức chứa/ghế đổi. Ba lần rút RNG của drawTalisman giữ nguyên; hàm trả talisman và reason, rơi ép có ưu tiên phân loại.
- `src/sim/realm.ts`, `src/content/rules.ts` (chỉ TALISMAN_RULES): cộng 1.500 ms/mục câu hỏi; ấn nhanh trần 4.500 + 1.500 × số mục; thường vẫn 28.000 ms. Các số rơi/hồi/sức của 583 giữ nguyên.
- `src/app/trial-score.ts`: chuỗi cuối so từng vị trí, Backspace đã sửa không bị phạt; câu chọn đóng góp số phím đã gõ, đúng toàn bộ hoặc 0. Cả scoreTrial và scoreItems đọc cùng bộ giải phím; questionErrors vẫn đếm mục sai, Heaven-Sent vẫn đòi 0 lỗi câu hỏi. Mục chưa nộp đóng góp độ dài cần gõ với 0 phím đúng.
- `src/content/types.ts`: landTick, dấu túi bị chặn và lý do rơi. Sim kích phù thủ vốn không có chặn máu; không xóa luật rơi theo máu thấp.
- `scripts/balance/survival-trial.ts`, `survival-gates.ts`: bot nghĩ cho cả ba loại câu hỏi, chính sách thủ theo phiếu, bảo đảm đọc lý do sự kiện; bỏ CB3 ở talisman, hỗ trợ mã --out-ticket=583c. `583c-worker.ts`, `583c-extra.ts`, `583c-report.py` thay cách chạy hook nguồn 583b bằng tiến trình cô lập và bảng đối chiếu. Bộ đo NĐ6 chưa nối.
- `tests/sim/talisman-583c.test.ts`: viết trước luật (đầu tiên 17/18 đỏ), cuối 19 test xanh, gồm tick 90+15, chặn rồi nhặt, tier/Thiên, ghế gần nhất, giờ nghĩ, biên 9.000/9.500/9.800, Backspace, câu chọn, bảo đảm, thủ và live/runLog/rebuild cùng hash. Các test nội dung, trial, loot, thẻ, bot, pause và fixture audio cập nhật đúng luật mới; 4 test bộ đo cũ chuyển sang worker 583c, không giảm số test.

## Bảo toàn và kiểm bắt buộc

| Kiểm | Kết quả |
|---|---|
| pnpm test trước | ĐẠT: 170 tệp, 2.030/2.030, exit 0, 36,79 s |
| pnpm check sau | ĐẠT: kit 73 tệp khớp; 171 tệp, 2.049/2.049, exit 0; test 43,24 s, build 1,45 s |
| pnpm test độc lập sau | ĐẠT: 171 tệp, 2.049/2.049, exit 0, 37,43 s |
| pnpm build độc lập sau | ĐẠT: TypeScript/Vite, exit 0, 1,41 s |
| Golden survival, không --update | ĐẠT: 3/3 trận đầy đủ, exit 0, 0,748 s |
| Heart hex ghim | world `8ec23f68`, local `725f950c`; xanh |
| Survival-ô hex ghim | world `2336843c`, local `51e2051b`; xanh |
| Cổng ô | 200/200 trùng 578; 0 khác seed/hash/outcome/endTick/damage |
| Cổng talisman chính | 240/240 trận, 0 lỗi worker; profiler cùng hash |
| Điểm thêm rơi ×1,0 | 240/240 trận; không đổi luật mặc định |
| Phạm vi / khoảng trắng | Chỉ các tệp cho phép; git diff --check đạt; không sửa UI/audio runtime, golden, heart/ô hoặc game khác |

Lượt check nháp phát hiện hai phép gán readonly trong fixture test; đã sửa bằng thay bản sao fixture, rồi chạy lại đủ các kiểm ở bảng. Cảnh báo import GLTFLoader tĩnh/động và kích thước chunk của Vite không làm build lỗi; không sửa view ngoài phạm vi.

## Chưa làm và cần chủ dự án xem

{blocker}

Không cần sửa src/sim/words.ts hoặc src/app/trial-build.ts. Không media, không browser/video, không commit/push/reset/clean/stash. Các tệp được tạo: docs/codex-queue/583c-{{report,gates}}.md, 583c-gates.json; công cụ và log nằm trong games/immortality-cultivation/scripts/balance/583c-*. Không sửa tài liệu thiết kế hoặc tệp của làn B.

## Phương pháp chi tiết

{method}
'''
(queue / '583c-report.md').write_text(report_md)
print('Đã ghi 583c-report.md và bảng cổng; cổng chưa đo:', ', '.join(blocked) or 'không')
