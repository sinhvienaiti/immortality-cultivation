"""Xuất đúng hai tệp báo cáo 627b, không ghi lại phiếu lịch sử."""
import json
from pathlib import Path
GAME=Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
ROOT=GAME.parents[1]
BAL=GAME/'scripts/balance'
load=lambda p:json.loads(p.read_text())
before=load(BAL/'627b-before-summary.json');after=load(BAL/'627b-after-summary.json')
exits=load(BAL/'627b-logs/exits.json')
geometry=load(BAL/'627b-logs/geometry.json')
arrival=load(BAL/'627b-logs/arrival.log')
invariants=load(BAL/'627b-logs/invariants.log')
fmt=lambda g:f"{g['value']} · {'ĐẠT' if g['pass'] else 'TRƯỢT'}"
lines=['# Phiếu 627b — Cổng sân mở trước/sau','',
 'Trước đo tại nguồn đang làm việc trước sửa, không dùng số sân cũ 622 làm sân mở. Sau chỉ đổi hình học `arena: "open"`; không đổi cân bằng, bot hoặc ngưỡng. Mỗi phía: 200 trận ô + 370 trận phù khác nhau. Sau thêm 200 ô sân cũ và 200 quạt. Bốn worker, không lỗi.','',
 'Lượt trước ban đầu chạy thừa 20 bản sao Chuẩn đứng (giao hai ma trận); đã xác nhận mọi trường xác định trùng nhau, bỏ bản sao khỏi mẫu số. Số liệu chính giữ 570 định danh duy nhất, không chọn lượt theo kết quả. Chứng cứ: `scripts/balance/627b-before-duplicates.json`.','',
 '| Nhóm / cổng | Trước | Sau | Ngưỡng |','|---|---|---|---|']
for group,title in [('slots','Ô'),('talisman','Phù')]:
 prior={g['id']:g for g in before[group]}
 for g in after[group]:
  lines.append(f"| {title} · {g['id']} | {fmt(prior[g['id']])} | {fmt(g)} | {g['threshold']} |")
lines+=['','## Đường đi và nguồn mép','', '| Chỉ số ô sân mở | Trước | Sau |','|---|---|---|']
for title,key in [('Tới anh hùng ≤2 m, trung vị (giây)','medianArrivalSeconds'),('Thú ra quân','spawned'),('Thú tới còn sống','arrived')]:
 lines.append(f"| {title} | {before['arena'][key]:.2f} | {after['arena'][key]:.2f} |")
for e,label in [('top','Trên'),('left','Trái'),('right','Phải')]:
 cells=[f"{s['arena']['edges'][e]}/{s['arena']['spawned']} ({s['arena']['edges'][e]*100/s['arena']['spawned']:.2f}%)" for s in [before,after]]
 lines.append(f'| Mép {label} | '+ ' | '.join(cells)+' |')
lines+=['', 'Thời gian chỉ tính thú còn sống đã tới; thú bị hạ/chưa tới không được tính 0. Toàn bộ 22 đường độc lập: đến vùng 2 m trong '+str(min(r['arrivalTick'] for r in arrival))+'–'+str(max(r['arrivalTick'] for r in arrival))+' tick, đều ≤600.','',
 f"Sân cũ: {after['legacyMatches']}/200 trận so mốc 578, {len(after['mismatches'])} sai khác seed/checkpoint world-local/outcome/endTick/damage. Quạt: {after['fanMatches']}/200 trận, {len(after['fanMismatches'])} hàng khác bảng 602.",'',
 'Dữ liệu từng trận và tóm tắt: `scripts/balance/627b-{before,after}.json`, `627b-{before,after}-summary.json`. Lệnh: `node --import tsx scripts/balance/627b-gates.ts before|after`; runner từ chối đo lại cấu hình đã hoàn tất. Ngưỡng 628 được gọi trực tiếp từ evaluator hiện hữu.']
(ROOT/'docs/codex-queue/627b-gates.md').write_text('\n'.join(lines)+'\n')
# Pin the intentional new open header and a representative recorded replay checkpoint.
pins=[]
for phase in ['before','after']:
 data=load(BAL/f'627b-{phase}.json')
 r=next(r for r in data['runs'] if r.get('skillMode')=='talisman' and r['preset']=='balanced' and r['bot']=='standard' and r['policy']=='stand' and r['seed']==1 and r.get('seats',1)==1 and not r.get('trialMode'))
 pins.append({'phase':phase,'configuration':(before if phase=='before' else after)['talismanOpen'],'tick600':r['checkpoints'][0]})
(BAL/'627b-baseline.json').write_text(json.dumps({'geometry':geometry,'talismanOpen':pins,'legacyPins':invariants['pins'],'unchangedFiles':invariants['hashes']},ensure_ascii=False,indent=2)+'\n')
lines=['# Phiếu 627b — Thu sân mở để hiện viền C','',
 'Đã tách `frame`/`play`, giữ camera, thu sân 6 m ở ba cạnh và miền kẹp thêm 0,5 m. Generator sinh 22 điểm 10+6+6 trên toàn mép, trọng số 2:1:1. Viền liền: lan can 0–2 m, vách 2–4 m, mây từ 4 m; giữ hai góc art. Đường ra quân và chiếu khung đạt. Không sửa cân bằng/media. Cổng và lỗi được ghi nguyên. Quay bị EPERM; chưa nghiệm thu hình ảnh. Test đầy đủ còn lỗi icon có trước sửa.','',
 'Ngày 26/11/2026, một làn, dùng phản biện PASS vòng 3 của phiếu. Đã đọc 602b/602c/627/628/622. Không agent phụ, không commit; chỉ Git status/diff.','',
 '## Hình học sinh tự động','', '| Miền (mm) | Trên trái | Trên phải | Dưới phải | Dưới trái |','|---|---|---|---|---|']
for title,v in [('frame',geometry['frame']),('play.vertices',geometry['play']['vertices']),('play.inset',geometry['play']['inset'])]:
 lines.append('| '+title+' | '+' | '.join(f"({p['xMm']}; {p['zMm']})" for p in v)+' |')
lines+=['', f"Bounds miền kẹp: `{geometry['play']['bounds']}`. Cạnh dưới sân giữ z; hai đỉnh dưới dịch vào theo cạnh bên. Sai số khoảng cách nguyên dưới 1 mm. Không còn cắt vòng tròn 33.500 mm.",'',
 '| Dãy spawn | Tọa độ (mm) |','|---|---|']
for edge,points in geometry['play']['spawns'].items():lines.append('| '+edge+' | '+'; '.join(f"({p['xMm']}, {p['zMm']})" for p in points)+' |')
lines+=['',f"22/22 tới vùng 2 m trong {min(r['arrivalTick'] for r in arrival)}–{max(r['arrivalTick'] for r in arrival)} tick; 22/22 tiến ≥1 m ở tick 120. Sinh lại bằng `node scripts/balance/open-arena-project.mjs`.",'',
 '## Cổng chính trước/sau','', '| Cổng | Trước | Sau |','|---|---|---|']
for group,select in [('slots',lambda g:g['id'].startswith('CB9') or g['id']=='CB10 · Sinh lực đợt 6'),('talisman',lambda g:g['id'].startswith(('CB4','628 ·')) or g['id']=='CB10 · thắng')]:
 prior={g['id']:g for g in before[group]}
 for g in after[group]:
  if select(g):lines.append(f"| {'Ô' if group=='slots' else 'Phù'} · {g['id']} | {fmt(prior[g['id']])} | {fmt(g)} |")
for e,label in [('top','Trên'),('left','Trái'),('right','Phải')]:lines.append(f"| Thú từ mép {label} | {before['arena']['edges'][e]*100/before['arena']['spawned']:.2f}% | {after['arena']['edges'][e]*100/after['arena']['spawned']:.2f}% |")
lines+=['', f"Thời gian tới anh hùng, trung vị: {before['arena']['medianArrivalSeconds']:.2f} → {after['arena']['medianArrivalSeconds']:.2f} giây. Bảng đầy đủ, ngưỡng và mẫu số: [627b-gates.md](627b-gates.md). Trước 570 định danh khác nhau (590 lời gọi, 20 bản sao trùng xác định loại khỏi mẫu số); sau 970/970 gồm 570 mở + 400 đối chứng, không lỗi. Không gọi cả bộ cân bằng là đạt.",'',
 '## Hex và bất biến','', '| Kiểm | Kết quả |','|---|---|',
 f"| Sân cũ so 578 | {after['legacyMatches']}/200, {len(after['mismatches'])} sai khác |",f"| Quạt so bảng 602 | {after['fanMatches']}/200, {len(after['fanMismatches'])} hàng khác |",'| Heart thiếu/slots, tick 600 | world `8ec23f68`, local `725f950c` |','| Survival thiếu/slots, tick 600 | world `2336843c`, local `51e2051b` |']
for p in pins:lines.append(f"| Talisman-open {p['phase']} | rulesHash `{p['configuration']['rulesHash']}`; header SHA-256 `{p['configuration']['headerSha256']}`; Chuẩn đứng seed 1 tick 600 world `{p['tick600']['world']}`, local `{p['tick600']['local']}` |")
lines+=['', 'Dấu mới được ghi có chủ đích trong `scripts/balance/627b-baseline.json`; không cập nhật golden cũ. `622-verify.ts` kiểm SHA-256 fixture/golden/mốc 578 và luật ngoài phạm vi; log tại `scripts/balance/627b-logs/invariants.log`.','',
 '## Kiểm tra','', '| Lệnh | Kết quả |','|---|---|','| pnpm test trước | FAIL nền: 2642 đạt/1 trượt, cards-fixes / scholars-echo |','| Test tập trung trước cổng sau | PASS 30/30 |']
for name,label in [('matrix-after','Ma trận sau'),('check','pnpm check'),('test','pnpm test sau'),('build','pnpm build'),('golden','survival-golden.ts'),('invariants','622-verify.ts'),('arrival','open-arena-arrival.ts')]:lines.append(f"| {label} | {'PASS' if exits[name]==0 else 'FAIL'} · exit {exits[name]} · `scripts/balance/627b-logs/{name}.log` |")
lines+=['', 'Không nới hoặc sửa test icon để che lỗi nền. `pnpm check` dừng ở test nên build được chạy riêng. Log test sau ghi số ca thực tế và lỗi; build còn cảnh báo chunk lớn như nền.','',
 '## Quay còn chặn quyền','',
 '`PRE_WAVE_SHOT=1` đã thử đúng đường đích, bị `EPERM mkdir` tại `/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/open-arena/627-b`. Chưa mở Chrome, chưa bật dev, không để lại tiến trình hoặc khung thô. Chưa có ảnh/video. Không đổi chỗ xuất để né sandbox.','',
 'Claude chạy trong phiên được ghi review, từ thư mục game (nếu 3018 có server của người khác, dùng server đó):','', '```sh','pnpm dev --port 3018 > /private/tmp/627b-dev.log 2>&1 &','arena_dev_pid=$!','PRE_WAVE_SHOT=1 CAPTURE_FPS=15 OUT_DIR=/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/open-arena/627-b node scripts/capture/arena-demo.mjs','kill "$arena_dev_pid"','```','',
 'Ảnh dự kiến: `arena-pre-wave.jpg`, `arena-wave1-20s.jpg`; video `arena-demo-1080p60.mp4` trong thư mục trên. Sau quay, metadata ABOUT trỏ phiếu 627b, prune khung thô theo script, cập nhật review index bằng phiên Claude có quyền. Chủ dự án cần xem nối góc, độ phủ art lan can/vách/mây ở camera thật và những cổng còn trượt. Test chiếu khung không thay nghiệm thu hình ảnh.','',
 '## Tệp của phiếu','',
 '- Trong game: `src/content/open-arena.ts` chỉ do generator ghi; `src/sim/arena.ts`; `src/view/cliff-altar.ts`, `open-ground.ts`; `scripts/balance/open-arena-project.mjs`, một móc `OPEN_ARENA.play.spawns` trong `survival-bot.ts`, `627b-*`; `tests/sim/arena-open.test.ts`, `tests/view/cliff-altar.test.ts`, `open-ground.test.ts`.',
 '- Repo cha: `docs/codex-queue/627b-gates.md`, `627b-report.md`. Giữ nguyên thay đổi có sẵn của các agent khác; không sửa rules, golden, UI, media, stage, capture script hoặc phiếu lịch sử.']
(ROOT/'docs/codex-queue/627b-report.md').write_text('\n'.join(lines)+'\n')
