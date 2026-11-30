"""Báo cáo phiếu 614 từ ba lượt đã lưu; không tạo lượt đo mới."""
from pathlib import Path
import json,sys
root=Path(__file__).resolve().parents[4]; game=root/'games/immortality-cultivation'; queue=root/'docs/codex-queue'; logs=game/'scripts/balance/614-logs'
chosen=int(sys.argv[1]); rounds=[json.loads((logs/f'round{n}-summary.json').read_text()) for n in [1,2,3]]
r=rounds[chosen-1]; inv=json.loads((logs/'invariants.json').read_text())
assert all(s['complete'] and s['matches']==370 and s['slots']['complete'] and not s['slots']['mismatches'] and s['profileSameHashes'] for s in rounds)
assert all(x['same'] for x in inv['hashes'])
for name in ['check','test','build','golden']:assert (logs/f'{name}.exit').read_text().strip()=='0',name
def f(n):return f'{n:.2f}'
def g(s,k):return s['gates'][k]['value']
def yn(v):return 'ĐẠT' if v else 'TRƯỢT'
def rate(s,p,policy):return str(s['presets'][p][policy]['wins']*5)
def split(s):return f"{rate(s,'balanced','stand')}/{rate(s,'balanced','mobile')}; {rate(s,'challenge','stand')}/{rate(s,'challenge','mobile')}"
lines=['# Phiếu 614 — Cân bằng sau 611–612','',
f"Đã đo đủ ba lượt, mỗi lượt 370 trận phù và 200 trận ô đối chứng; giữ lượt {chosen} theo thứ tự ưu tiên của phiếu. Quy Chân bậc Phàm nhận thêm một slip; hồi ô 2–4 tăng lên 900‰. CB4 và người đi của cấu hình giữ đạt ở cả hai preset. Tẩu Hỏa 5,99% và NĐ9 ô 2–4 48,10% đạt; CB10 Cân bằng đứng vẫn thắng 100%, chưa đạt. Heart, survival không cờ, golden và mốc ô 578 giữ nguyên. Check/test/build đạt. Không đổi bot, ngưỡng hạng hoặc Tĩnh Tâm Hộ Thể; không media, không commit.",'',
'Ngày 25/11/2026. Một làn theo phiếu có Sonnet critic PASS vòng 2. Đã đọc báo cáo 611/612, gates 612 và NGO_DAO_CANH §2.5/§5/§5.3. Không dùng agent phụ.','',
'## Nền và cần gạt','',
'- JSON 612 thật: Tẩu Hỏa **24/232 = 10,34%**, NĐ9 ô 2–4 **50,07%**. Các số 26/233 và 51,49% trong phần hiện trạng của phiếu là mốc 611. Đối chiếu thời gian với 612, không thay nền cho dễ đạt.',
'- Lượt 1: `slotCooldownPm` cả ba ô 800→900; `TRIALS.truth.tiers.mortal.slips` 0→1. Đề tên **Return to Truth (Quy Chân), bậc Phàm**. Đây là đề gây 16/26 ca Tẩu Hỏa ở 611; cho một mục sai giảm rủi ro zero-slip mà vẫn chấm accuracy chuỗi cuối và giữ điều kiện không lỗi của Heaven-Sent. Luật chung này cũng được đề ấn nhanh kế thừa. Hai mục sai vẫn Tẩu Hỏa. Không cần thêm slip cho Vấn Tâm hoặc Bổ Khuyết.',
'- Lượt 2–3 chỉ đổi `TALISMAN_RULES.beastHpPm`; nhân half-up trong `maxHpOf` khi có `world.talismans`, trước nhân HP Thú Vương theo số ghế. Áp tất cả tier và cả hai preset; 1000 là mức trung tính. Không đổi SURVIVAL, số lượng thú hoặc sát thương thú.',
'- Chốt phiếu thắng đứng **65–80%**, đi **80–100%**, chênh **≤15 điểm %** ở cả hai preset. CB9 vẫn kiểm mọi seed theo dải cũ (tick 9–10,5 phút, thật ≤12 phút); guard thêm trung vị thật không tăng quá 0,5 phút. Không dùng dòng ≤12,5 phút mâu thuẫn ở §2.5 để nới cổng.','',
'## Ba lượt','',
'Đứng/đi và chênh viết theo thứ tự Cân bằng; Thử thách. Mỗi tỷ lệ thắng dùng 20 seed.','',
'| Lượt | HP ‰; hồi ô 2–4 ‰; slip Quy Chân Phàm | CB4 chênh | CB10 đứng/đi (%) | Tẩu Hỏa | NĐ9 ký tự ô 1 / ô 2–4 | Cổng đạt |',
'|---|---|---|---|---|---|---|']
for n,s in enumerate(rounds,1):
    gap='; '.join(str(s['presets'][p]['gapPp']) for p in ['balanced','challenge'])
    nd9=g(s,'NĐ9').split('gõ theo ký tự ô 1–4: ')[1]
    shares=nd9.split(' %;')[0].split(' / ');extra=nd9.split('ô 2–4 ')[1]
    lines.append(f"| {n}{' (giữ)' if n==chosen else ''} | {s['knobs']['beastHpPm']}; 900/900/900; 1 | {gap} | {split(s)} | {g(s,'NĐ3 · backlash')} | {shares[0]} / {extra} | {s['legacyPassed']}/{s['legacyCount']} gốc; {s['mandatoryPassed']}/{s['mandatoryCount']} bắt buộc |")
lines+=['',
'25 cổng gốc giữ cách đếm 612, riêng CB10 thắng siết tối thiểu 65 theo phiếu. 32 cổng bắt buộc gồm 25 cổng đó + CB2/CB4 hai preset + ba cửa sổ thắng bổ sung (đi Cân bằng, đứng/đi Thử thách); hai dòng Linh Sa vẫn in ở gates, không cộng. Guard thời gian in riêng ngay dưới, không tính trùng CB9. Không bỏ seed hay cổng trượt.','',
'## CB9 mỗi lượt','',
'Trung vị thật 612: Cân bằng đứng/đi **12,1971 / 11,7336** phút; Thử thách **12,4605 / 11,8178** phút. Dù phiếu nhắm trung vị đứng, báo cả người đi để không giấu độ dài trận.','',
'| Lượt | CB9 mọi seed Cân bằng đứng | Trung vị thật CB đứng/đi (Δ612 phút) | Trung vị thật TT đứng/đi (Δ612 phút) | Guard cả bốn |','|---|---|---|---|---|']
for n,s in enumerate(rounds,1):
    cols=[]
    for p in ['balanced','challenge']:
        cols.append(' / '.join(f"{f(s['presets'][p][q]['medianRealMinutes'])} ({s['presets'][p][q]['delta612']:+.2f})" for q in ['stand','mobile']))
    ok=all(s['presets'][p][q]['cb9DriftPass'] for p in ['balanced','challenge'] for q in ['stand','mobile'])
    lines.append(f"| {n} | {g(s,'CB9')} · {yn(s['gates']['CB9']['pass'])} | {' | '.join(cols)} | {yn(ok)} |")
lines+=['','Lượt 2 Cân bằng đứng tăng chính xác **0,497536 phút**; chấm guard bằng số chưa làm tròn, không dùng +0,50 ở bảng để đổi verdict.','',
'## Lượt giữ và giới hạn','', (logs/'selection.txt').read_text().strip(),'',
f"Cấu hình giữ: HP **{r['knobs']['beastHpPm']}‰**, hồi ô **900/900/900‰**, slip Quy Chân Phàm **1**. Tẩu Hỏa **{g(r,'NĐ3 · backlash')}**; NĐ9 **{g(r,'NĐ9')}**. CB2: {g(r,'CB2 · Cân bằng')} / {g(r,'CB2 · Thử thách')}, đều giữ ngưỡng ≥55%.",'',
'## NĐ3: không giấu hạng xấu thêm','',
'| Hạng | 612 | Lượt 1 | Lượt 2 | Lượt 3 |','|---|---|---|---|---|']
b=json.loads((queue/'612-gates.json').read_text());bg={x['id']:x for x in b['gates']}
for grade in ['heaven-sent','mastery','adept','novice','backlash']:
    key='NĐ3 · '+grade
    lines.append('| '+grade+' | '+bg[key]['value']+' | '+' | '.join(g(s,key)+' · '+yn(s['gates'][key]['pass']) for s in rounds)+' |')
lines+=['',
'Lượt giữ: Heaven-Sent tăng 1,29→1,84% nhưng vẫn trượt đích 10–20%; Mastery từ 44,40 xuống 39,17% và đạt; Adept xấu thêm từ 37,93 lên 41,94% (+4,01 điểm %), vẫn vượt trần 35%; Novice từ 6,03 lên 11,06%, vẫn đạt. Không thay tốc hoặc điều kiện zero-error để kéo hạng. Bảng giữ đủ mọi phân bố, không chỉ báo Tẩu Hỏa.','',
'## Bất biến và kiểm','',
'| Kiểm | Kết quả |','|---|---|',
'| Test trước | PASS: 197 tệp, 2.490/2.490 |',
'| Cổng ô | Mỗi lượt 200/200 so 578, không khác checkpoint/outcome/endTick/damage |',
'| Ma trận | Mỗi lượt 370/370, 0 lỗi; profiler cùng hash |',
'| Heart tick 600, thiếu cờ và slots | world **8ec23f68**, local **725f950c** |',
'| Survival tick 600, thiếu cờ và slots | world **2336843c**, local **51e2051b** |',
f"| Talisman tick 600, start-only seed 1 | world **{inv['talisman']['tick600']['world']}**, local **{inv['talisman']['tick600']['local']}** |",
f"| Header talisman mới | SHA-256 **{inv['talisman']['headerSha256']}**; rulesHash **{inv['talisman']['rulesHash']}** |",
'| Header legacy | SHA-256 ec56c7d90e814b94f6aaf556858eb45020440bd7099bb472ebe9ef485a0a7559, cả thiếu cờ và slots |',
'| Golden | PASS 3/3; không update fixture |']
for name in ['check','test','build']:
    lines.append(f'| pnpm {name} | PASS, exit 0; `scripts/balance/614-logs/{name}.log` |')
lines.append('| Test cuối | 198 tệp, 2.493/2.493; thêm 3 ca HP/Quy Chân, không xóa ca |')
for h in inv['hashes']:lines.append(f"| Ghim {h['path']} | SHA-256 {h['actual']}; nguyên byte |")
lines+=['',
'Dấu talisman đổi có chủ đích so SHA 612 b723ef22faef86cc1c4b369e4dc3265ba9e63a66465b5c373e124723ee666304 / rulesHash 92a29de8. Chỉ cập nhật nhánh talisman trong test header; hai SHA legacy giữ nguyên. Test slips cập nhật đúng luật mới, không xóa ca. Test mới thử hệ số 1250 để chứng minh Heart/survival-ô không nhận HP mới ngay cả khi cấu hình giữ trung tính; kiểm Quy Chân một lỗi/hai lỗi và điều kiện Heaven-Sent.','',
'## Tệp và tái lập','',
'- Trong game: `src/content/rules.ts` (chỉ TALISMAN_RULES), `src/content/data/talismans.ts` (một slips), `src/sim/elites.ts` (nhân HP có điều kiện).',
'- Test: `tests/content/talismans.test.ts`, `tests/sim/talisman-600b.test.ts`, `tests/sim/arena-fan.test.ts`, `tests/sim/talisman-balance-614.test.ts`.',
'- Công cụ/số liệu: `scripts/balance/survival-gates.ts` (chỉ nhánh 614), `614-round.sh`, `614-final-checks.sh`, `614-summary.py`, `614-verify.ts`, `614-report.py`, `614-logs/**`.',
'- Repo cha: `docs/codex-queue/614-gates.md`, `614-gates.json`, `614-report.md`. JSON cuối là nguyên bản lượt giữ; Markdown chỉ sửa mô tả phương pháp cho đúng mô hình bốn ô (không đổi số hoặc verdict); ba ma trận và ba đối chứng đầy đủ lưu trong logs.',
'- Lệnh ma trận: `node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=614 --jobs=4 --fresh`; đối chứng: thay `--fresh` bằng `--verify-slots`. Không chạy lại sau khi khôi phục để vượt giới hạn ba lượt.',
'- Kiểm cuối: `VITEST_MAX_THREADS=4 pnpm check`, `pnpm test`, `pnpm build`; golden và `614-verify.ts`. Không browser, video, media hoặc sửa tài liệu thiết kế; phiếu không cấp các đường ghi đó.','']
(queue/'614-report.md').write_text('\n'.join(lines))
print('Đã ghi 614-report.md')
