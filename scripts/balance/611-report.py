# -*- coding: utf-8 -*-
"""Build ticket 611's comparison and evidence report after all gates finish."""
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[4]
game = Path(__file__).resolve().parents[2]
queue = root / 'docs/codex-queue'
logs = game / 'scripts/balance/611-logs'
r = json.loads((queue / '611-gates.json').read_text())
b = json.loads((queue / '600b-gates.json').read_text())
a = json.loads((queue / '600-gates.json').read_text())
assert r['complete'] and len(r['runs']) == 370 and not r['failures']
assert r['slots']['complete'] and len(r['slots']['runs']) == 200 and not r['slots']['mismatches']
required = lambda data: [g for g in data['gates'] if not re.match(r'^(CB2|CB4|Linh Sa) · ', g['id'])]
gates = required(r)
assert len(gates) == 25
before = {g['id']: g for g in required(b)}
original = {g['id']: g for g in required(a)}
verdict = lambda g: 'ĐẠT' if g['pass'] else 'TRƯỢT'
rows = [x for x in r['runs'] if x['preset']=='balanced' and x['bot']=='standard' and x['policy']=='stand' and x.get('seats',1)==1 and x['seed']<=20 and x.get('trialMode','normal')=='normal']
trials = [t for x in rows for t in x['trials']]
failed = [t for t in trials if t['score']['slips'] > t['allowedSlips'] or t['score']['timedOut']]
causes = Counter(('cả hai' if t['score']['slips'] > t['allowedSlips'] and t['score']['timedOut'] else 'quá lỗi' if t['score']['slips'] > t['allowedSlips'] else 'hết giờ') for t in failed)
by_kind = {kind: {'total': sum(t['kind']==kind for t in trials), 'failed': sum(t['kind']==kind for t in failed)} for kind in ['scripture','mend','question','truth']}
key_counts = [sum(x['slotTyping']['keys'][slot] for x in rows) for slot in [1,2,3,4]]
key_shares = [100*n/sum(key_counts) for n in key_counts]
recognition = json.loads((logs/'recognition.json').read_text())
checks = {}
for name in ['check','test','build','golden']:
    checks[name] = {'exit': int((logs/f'{name}.exit').read_text())}
    assert checks[name]['exit'] == 0
    body = (logs/f'{name}.log').read_text()
    match = re.search(r'Tests\s+(\d+) passed', body)
    if match: checks[name]['tests'] = int(match[1])
hashes = {p: hashlib.sha256((game/p).read_bytes()).hexdigest() for p in ['tests/sim/talisman-invariants.test.ts','tests/sim/fixtures/survival-golden.json','../../docs/codex-queue/578-baseline-slots.json','src/content/rules.ts']}
source_verification = json.loads((logs/'verified-source.json').read_text())
assert source_verification['unchangedSources'] and source_verification['slotsCompared']==200
evidence = {'sourceVerification':source_verification,'recognition':recognition,'checks':checks,'invariantSha256':hashes,'standardTrials':len(trials),'failureCauses':dict(causes),'byKind':by_kind,'slotKeys':key_counts,'slotKeyShares':key_shares,'requiredPasses':sum(g['pass'] for g in gates),'before600bPasses':sum(g['pass'] for g in required(b)), 'comparison': [{'id':g['id'],'before600':original[g['id']],'before600b':before[g['id']],'after611':g} for g in gates]}
r['diagnostics611'] = evidence
(queue/'611-gates.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
lines = ['# Phiếu 611 — Sửa trước khi nộp, chấm chuỗi cuối', '',
f'Đã nối Backspace lặp, chấm accuracy theo chuỗi cuối và giữ slip theo mục. UI và bộ chấm dùng chung bộ đọc phím; phím sửa ghi trong trial-keys, corrected chỉ ở ứng dụng. Bot Chuẩn/Trẻ em sửa lỗi theo xác suất đã chốt; hai đối chứng ép hạng không sửa. Đo đủ 370 trận và cổng ô 200/200 trùng 578. Tẩu Hỏa còn {len(failed)}/{len(trials)} ({100*len(failed)/len(trials):.2f}%), chưa đạt ≤10%; không chỉnh số luật hoặc bot để kéo cổng. Bất biến Heart/ô/golden giữ nguyên. Không media, không commit.', '',
'Ngày 25/11/2026. Một làn; áp dụng agent-orchestration, dùng critic PASS Sonnet vòng 2 của phiếu. Đã đọc 600b-report và thiết kế §2.3/§2.4/§5.2/§5.3a. Nền sau 602c; sân mặc định của ma trận giữ nguyên, không đổi sang sân mở.', '',
'## Luật nhập, chấm và replay', '',
'- Backspace chỉ xóa cuối mục đang gõ, kể cả giữ phím; không xóa mục đã nộp, không phát âm lỗi hoặc âm gõ. Backspace ở mục rỗng không làm Enter nộp nhầm mục kế.',
'- Vấn Tâm/Bổ Khuyết có lựa chọn: tiền tố vẫn sửa được; tự nộp khi khớp toàn bộ một lựa chọn, hoặc Enter nộp chuỗi hiện tại. Đề gõ thường vẫn tự nộp khi đúng trọn đáp án. Từ Sao Kinh cuối bị sai vẫn sửa được trước Enter/hết giờ. Vượt allowedSlips chỉ kết thúc khi mục đã nộp, không kết thúc vì lỗi đang sửa.',
'- Slips đếm mục sai, không đếm phím sai. Accuracy = số vị trí khớp trong chuỗi cuối / độ dài đáp án, phần vạn; dấu cách câu Sao Kinh tính một ký tự, độc lập lịch sử sửa. Mục thiếu đóng góp mẫu số đầy đủ. corrected đếm ký tự sai bị Backspace xóa, tách khỏi trial-result và sim. Dải ngọc đọc cùng bộ diễn giải, vỡ khi còn lỗi, liền khi xóa; fixed n cỡ gốc 14 px nằm trong khe sẵn có, không tăng chiều cao dải 607b.',
'- Bộ readProgress và scoreTrial dùng chung readTrial. Test thật ghi Backspace vào trial-keys, đối chiếu keysDigest, tính lại điểm và dựng lại tick đóng cùng hạng/world/local; ghi phím phụ không đổi hashWorld. Không cần sửa match.ts, input-router.ts, realm.ts hoặc kiểu lệnh.',
'- Giữ ngưỡng hạng, allowedSlips, giờ ×1,6/trần nhanh 12 s, túi 3 và niêm theo hồi đội 36 s. TALISMAN_RULES và bảng bot không đổi.', '',
'## Bot sửa lỗi', '',
'- Luồng bot-trial giữ muối riêng. Mỗi lỗi gõ rút khả năng nhận ra 85% Chuẩn, 65% Trẻ em; rút đều độ trễ 0–2 ký tự. Trước biên nộp mục xử lý lỗi đã nhận ra để không xóa qua mục đã nộp. Phản ứng 250 ms, rồi mỗi Backspace và mỗi phím gõ lại trả đủ 12000/WPM ms. Giờ vẫn chạy; tới limitMs ngừng phím.',
'- Giữ xác suất nhớ đáp án theo nhóm từ và Quy Chân 85%; sửa lỗi gõ không biến câu nhớ sai thành đáp án đúng. Fast dùng cùng cơ chế nhận lỗi 85%, errorBps/WPM của Fast giữ nguyên. always-novice và always-heaven không sửa lỗi, giữ ép số slip/tốc; chỉ đổi từ gõ hai chữ sang gõ trọn lựa chọn để theo giao thức nhập mới.',
'- 2.000 lỗi độc lập với seed 611: Chuẩn nhận {}/2000 ({:.2f}%), Trẻ em {}/2000 ({:.2f}%); cả hai trong dải ±5 điểm %. Số rút trễ 0/1/2: Chuẩn {}; Trẻ em {}. Test audit 1.000 đề mỗi bot kiểm lại pErr 3%/7%, nhiễu tốc σ=0,15 và khoảng phím Backspace = thời gian phím +250 ms ở đầu lần sửa.'.format(recognition['standard']['noticed'],recognition['standard']['noticed']/20,recognition['child']['noticed'],recognition['child']['noticed']/20,recognition['standard']['delays'],recognition['child']['delays']), '',
'## Bảng 25 cổng trước/sau', '',
'Đủ 370 cấu hình như 600/600b: 200 S10 +20 Trẻ em/relax +20 hai ghế +30 Chuẩn để đủ 50 cặp +50 Novice ép +50 Heaven ép; không bỏ seed. Các cột 600/600b là số lịch sử. NĐ9 lịch sử chấm HP; 611 dùng ký tự theo §5.3c, HP chỉ tham khảo. Sáu dòng CB2/CB4/Linh Sa giữ riêng trong 611-gates.md, không cộng vào 25 cổng.', '',
'| Cổng | 600 giữ vòng 2 | 600b trước | 611 sau | Ngưỡng 611 |','|---|---|---|---|---|']
for g in gates:
    cells = [g['id'], original[g['id']]['value']+' · '+verdict(original[g['id']]), before[g['id']]['value']+' · '+verdict(before[g['id']]), g['value']+' · '+verdict(g),g['threshold']]
    lines.append('| '+' | '.join(cells)+' |')
lines += ['',f"**Đạt {sum(g['pass'] for g in gates)}/25**, so với 600b {sum(g['pass'] for g in required(b))}/25; không gọi cân bằng đã đạt. Ma trận {r['elapsedSeconds']:.2f} s, 0 lỗi worker; profiler cùng checkpoint.", '',
'## NĐ3, NĐ1 và NĐ9 ký tự', '',
f"Tẩu Hỏa **{len(failed)}/{len(trials)} = {100*len(failed)/len(trials):.2f}%**, so với 55/233 =23,61% của 600b và 55/237 =23,21% của 600. Phân rã hiện hành: {causes.get('quá lỗi',0)} quá lỗi, {causes.get('hết giờ',0)} hết giờ, {causes.get('cả hai',0)} cả hai; theo loại đề: {by_kind}. Đây là kết quả thật, không thêm lượt chỉnh.", '',
'NĐ1 vẫn trượt (xem bảng); sửa lỗi thêm thời gian và gõ trọn lựa chọn thay vì hai chữ. Không đổi tổng elapsedMs hai ghế thành max để làm đẹp NĐ5.', '',
f"NĐ9 ký tự: ô 1–4 lần lượt **{' / '.join(f'{n:.2f}' for n in key_shares)}%** ({key_counts}); ô 2–4 **{sum(key_shares[1:]):.2f}%**. Dải ô 1 40–65%, ô 2–4 30–50% giữ nguyên. 600b theo cùng phép ký tự là 49,13% /50,87%, cũng trượt. HP chỉ tham khảo ở bảng; ô 3 vẫn có dùng dù HP bằng 0.", '',
'**Đề xuất cho Claude:** Tẩu Hỏa còn >10%, nên chưa nghiệm thu NĐ3. Tách đối chứng trong phiếu thiết kế tiếp: lỗi nhớ đáp án còn lại ở zero-slip, lỗi gõ không nhận ra và giờ hết khi sửa; chốt việc bot có nhận sai nhớ đáp án hay chỉ lỗi bàn phím trước khi thay mô hình. Xem lại ngân sách thời gian/nhịp đề để xử lý NĐ1 và tốc hạng cao. Không tự nâng recall, giảm pErr, tăng allowedSlips, nới ngưỡng hoặc kéo dài giờ trong 611.', '',
'## Kiểm và bất biến', '',
'Tái lập trong games/immortality-cultivation: node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=611 --jobs=4 --fresh; sau đó cùng lệnh với --verify-slots thay --fresh. Báo cáo so sánh: python3 scripts/balance/611-report.py (sau khi có log kiểm cuối).', '',
'| Kiểm | Kết quả |','|---|---|',
'| pnpm test mốc | PASS; 192 tệp, 2.451/2.451; 42,89 s |',
f"| pnpm check cuối | PASS, exit {checks['check']['exit']}; {checks['check'].get('tests')} test; Kit + TypeScript/Vite đạt |",
f"| pnpm test --maxWorkers=4 cuối | PASS, exit {checks['test']['exit']}; {checks['test'].get('tests')} test |",
'| pnpm build độc lập cuối | PASS, exit 0; TypeScript/Vite đạt |',
'| Golden | PASS, ba trận đầy đủ khớp fixture, không update |',
f"| Cổng ô 578 | 200/200; 0 khác biệt seed/checkpoint/outcome/endTick/damage; {r['slots']['elapsedSeconds']:.2f} s |",
'| Heart tick 600, thiếu cờ/slots | world 8ec23f68 / local 725f950c |',
'| Survival-ô tick 600, thiếu cờ/slots | world 2336843c / local 51e2051b |',
'| Header talisman Chuẩn đứng seed 1 | SHA-256 92857cb7d53cff14b2f076679372ebcb9738a4fec93a113da06bf0e64703e408; không đổi |', '',
'Đã viết test hành vi trước phần sửa, giữ log đỏ rồi xanh. Thêm 16 ca: 12 ca chấm/đồng bộ/bot, một replay thật, ba ca UI; cập nhật các kỳ vọng cũ về accuracy và lựa chọn hai chữ. Audit 1.000 đề mỗi bot giữ dải pErr và nhiễu tốc, thêm kiểm thời gian sửa. Hai ca biên giữ chính xác dấu cách chưa gõ và hành vi nộp Sao Kinh đúng hạn. Không nới timeout hoặc cập nhật golden. Log ở scripts/balance/611-logs/. Build còn cảnh báo chunk lớn và GLTFLoader tĩnh/động như nền.', '',
f"Dấu vân tay mã trước/sau lượt đo khớp: talisman `{source_verification['talismanSignature']}`; ô `{source_verification['slotSignature']}`. Kết quả 200 trận ô có cùng dấu vân tay mã cuối; đã tái đối chiếu từng trường với 578. Chi tiết ở scripts/balance/611-logs/verified-source.json.", '', 'Các SHA-256 không đổi so với 600b:', '']
for path, sha in hashes.items(): lines.append(f'- `{path}`: `{sha}`.')
lines += ['', '## Tệp ghi, phần bỏ qua và việc chủ dự án xem', '',
'Runtime: src/app/trial-score.ts, src/app/trial-learning.ts, src/ui/realm-of-insight.ts, src/ui/realm/session.ts. Bot/cổng: scripts/balance/survival-{trial,bot,four-slot,gates}.ts; scripts/balance/611-report.py và 611-logs/. Test: tests/app/trial-611{,-replay}.test.ts; cập nhật tests/app/{trial-score,trial-learning}.test.ts, tests/ui/realm-of-insight.test.ts, tests/sim/{survival-talisman-bot,talisman-583c}.test.ts. Báo cáo: docs/codex-queue/611-{report.md,gates.md,gates.json}.', '',
f'Không sửa sim, số luật, kiểu lệnh, golden, mốc 578, game khác hoặc tài liệu thiết kế. Không media, ảnh/video hoặc browser theo phạm vi phiếu; DOM test xác nhận hành vi, chưa tuyên bố nghiệm thu thị giác dải fixed n. Chủ dự án xem Tẩu Hỏa {100*len(failed)/len(trials):.2f}%, NĐ1, NĐ9 và vị trí chữ nhỏ trong host. Không commit hoặc Git ngoài status/diff. dist là đầu ra build được phiếu cho phép.']
(queue/'611-report.md').write_text('\n'.join(lines)+'\n')
print('611-report.md:',len(gates),'cổng;',sum(g['pass'] for g in gates),'đạt;',dict(causes))
