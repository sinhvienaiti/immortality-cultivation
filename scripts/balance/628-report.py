"""Tổng hợp phiếu 628 từ kết quả đã lưu, không chạy thêm trận hoặc chỉnh ngưỡng."""
from pathlib import Path
import json
import re

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
QUEUE = GAME.parents[1] / 'docs/codex-queue'
LOGS = GAME / 'scripts/balance/628-logs'
r = json.loads((QUEUE / '628-gates.json').read_text())
b = json.loads((QUEUE / '614b-gates.json').read_text())
gates = {g['id']: g for g in r['gates']}
legacy = [g for g in r['gates'] if not g['id'].startswith(('CB2 ·', 'CB4 ·', 'Linh Sa ·', '628 ·'))]
mandatory = [g for g in r['gates'] if not g['id'].startswith('Linh Sa ·')]
assert r['complete'] and len(r['runs']) == r['expected'] == 370 and not r['failures']
assert len(legacy) == 25 and len(mandatory) == 32
assert r['slots']['complete'] and len(r['slots']['runs']) == 200 and not r['slots']['mismatches']
assert r['profile']['sameHashes']
inv = json.loads((LOGS / 'invariants.log').read_text())
assert inv['otherRulesUnchanged'] and inv['challengeRulesUnchanged'] and all(h['same'] for h in inv['hashes'])
assert inv['rules']['stillMind']['reductionPm']['balanced'] == [0,150,300,400]
assert inv['rules']['stillMind']['pulseTicks']['balanced'] == 360
assert inv['talisman']['rulesHash'] == 'c41591c1'
assert inv['talisman']['headerSha256'] == '21bd79c80fb14dc0cbb2259b6d6dcfea9008c8a0daf3eba9328d9a04aa61dc86'
assert inv['talisman']['tick600'] == {'world':'779f3c28','local':'05039150'}
for p in inv['pins']:
    assert p['noState']
    assert (p['world'], p['local']) == (('8ec23f68','725f950c') if p['mode']=='heart' else ('2336843c','51e2051b'))

def identity(x):
    return (x['seed'], x['preset'], x['bot'], x['policy'], x.get('seats',1), x.get('trialMode','normal'))
def deterministic(x):
    return {k:v for k,v in x.items() if k != 'timing'}
prior = {identity(x): x for x in b['runs']}
same = sum(deterministic(x) == deterministic(prior[identity(x)]) for x in r['runs'])
assert same == 370
assert json.loads((LOGS / 'matrix-provenance.json').read_text())['sourcesUnchanged']
assert json.loads((LOGS / 'provenance.json').read_text())['sourcesUnchanged']
codes = {name:int((LOGS / f'{name}.exit').read_text()) for name in ['matrix-loader','slots-loader','check','test','build','golden','invariants']}
assert not any(codes.values())
passed = lambda rows: sum(g['pass'] for g in rows)
verdict = lambda g: 'ĐẠT' if g['pass'] else 'TRƯỢT'
lines = ['# Phiếu 628 — CB4 theo preset và chạy lại cổng', '',
    'Đã đổi riêng ngưỡng chấm CB4 của phù: Cân bằng ≤20 điểm %, Thử thách ≤15; giữ nguyên luật chơi và cấu hình 614b. Một lượt đủ 370 trận phù + 200 trận ô, không lỗi, nguyên kết quả xác định của 614b. CB4 hai preset đạt; CB10 Cân bằng vẫn 85%, vượt cửa sổ 65–80%. Tẩu Hỏa và NĐ9 đạt; CB9 tuyệt đối còn trượt. Check/test/build, golden và các hex ghim đều đạt. Không media, không commit.', '',
    'Ngày 26/11/2026; một làn; dùng phản biện Sonnet PASS vòng 2 trong phiếu. Đã đọc 614b-report.md và 614b-gates.md.', '',
    '## Bảng cổng chính', '', '| Cổng | Số đo | Ngưỡng | Kết quả |', '|---|---|---|---|']
for name in ['CB4 · Cân bằng','CB4 · Thử thách','CB10 · thắng','628 · Cân bằng · mobile','628 · Thử thách · stand','628 · Thử thách · mobile','NĐ3 · backlash','NĐ9','CB9']:
    g = gates[name]
    lines.append(f"| {'Tẩu Hỏa · Chuẩn Cân bằng' if name=='NĐ3 · backlash' else name} | {g['value']} | {g['threshold']} | **{verdict(g)}** |")
lines += ['', f"**25 cổng gốc: {passed(legacy)}/25 đạt. Cổng bắt buộc: {passed(mandatory)}/32 đạt.** Hai hàng Linh Sa chỉ tham khảo, không cộng; 32 = 25 gốc + CB2/CB4 hai preset + 3 cửa sổ thắng. Bảng đầy đủ ở [628-gates.md](628-gates.md); dữ liệu ở [628-gates.json](628-gates.json).", '',
    'Đứng Cân bằng 85% ≥ đi 100% − 20 = 80%: đạt quan hệ CB4 mới. Riêng trần CB10 80% vẫn trượt; không sửa số hoặc loại seed để tạo PASS.', '',
    '## Bất biến và kiểm', '', '| Kiểm | Kết quả |', '|---|---|']
for name, title in [('check','pnpm check'),('test','pnpm test --maxWorkers=4 --minWorkers=1'),('build','pnpm build'),('golden','survival-golden.ts'),('invariants','614b-verify.ts')]:
    text = (LOGS / f'{name}.log').read_text()
    counts = re.search(r'Tests\s+(\d+) passed', text)
    suffix = f"; {counts[1]} ca test" if counts else ''
    lines.append(f'| `{title}` | PASS, exit {codes[name]}{suffix}; `scripts/balance/628-logs/{name}.log` |')
lines += [
    '| Ma trận / profiler | 370/370; 0 lỗi; hash profiler khớp; 370/370 kết quả (gồm header và mọi checkpoint, trừ thời gian CPU) nguyên so 614b |',
    '| Survival-ô | 200/200 so 578, 0 khác biệt seed/checkpoint world-local/outcome/endTick/damage |',
    '| Heart thiếu cờ / slots · tick 600 | world 8ec23f68 / local 725f950c; không có stillMind |',
    '| Survival thiếu cờ / slots · tick 600 | world 2336843c / local 51e2051b; không có stillMind |',
    '| Talisman start-only · tick 600 | world 779f3c28 / local 05039150 |',
    '| Header talisman | rulesHash c41591c1; SHA-256 21bd79c80fb14dc0cbb2259b6d6dcfea9008c8a0daf3eba9328d9a04aa61dc86 |',
    '| Fixture golden / test bất biến / baseline 578 | Giữ nguyên byte, SHA-256 khớp mốc 614b |',
    '| Nguồn trong thời gian đo/kiểm | Không đổi, `provenance.json` và `matrix-provenance.json` |',
    '', 'Build có cảnh báo chunk main lớn hơn 600 kB; build vẫn exit 0, ngoài phạm vi phiếu.', '',
    '## Lệnh thật và tệp ghi', '',
    'Chạy từ `/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation`, tuần tự dưới khóa `/tmp/tg-heavy.lock`, bot mặc định 4 worker:', '',
    '```sh', 'pnpm ic:survival:gates -- --skill-mode=talisman --out-ticket=628',
    '# CLI tsx lỗi EPERM khi mở socket IPC trước khi có số đo; thay bằng loader:',
    'node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=628',
    'node --import tsx scripts/balance/survival-gates.ts --skill-mode=talisman --out-ticket=628 --verify-slots',
    'VITEST_MAX_THREADS=4 pnpm check',
    'VITEST_MAX_THREADS=4 pnpm test --maxWorkers=4 --minWorkers=1',
    'pnpm build', 'node --import tsx scripts/balance/survival-golden.ts',
    'node --import tsx scripts/balance/614b-verify.ts', '```', '',
    '- `scripts/balance/survival-gates.ts`: nhận talisman bằng `runs.some`; CB4 20/15, survival không cờ giữ SURVIVAL.gates và chuỗi kết quả cũ; thêm 628 vào nhánh bốn chiêu, NĐ9 ký tự, CB10 65–80 và ghim Thử thách 85/100.',
    '- `tests/sim/survival-gates-628.test.ts`: 5 ca biên, dân số thiếu, cửa sổ lịch sử và cô lập survival không cờ/slots; test riêng đạt 5/5.',
    '- `scripts/balance/628-run.py`, `628-matrix.py`, `628-report.py`, `628-logs/**`: lệnh, log, mã thoát và dấu nguồn; runner từ chối đo lại khi đã có 628-gates.json.',
    '- Repo cha: `docs/codex-queue/628-gates.md`, `628-gates.json`, `628-report.md`.', '',
    'Không sửa src/content/rules.ts, bot, sim, fixture hoặc các phiếu lịch sử. Không làm media/browser/video vì ngoài phiếu. Chủ dự án cần xem CB10 còn 85% và các cổng gốc còn trượt; phiếu này không tuyên bố toàn bộ cân bằng đạt.', '',
    '## 25 cổng gốc', '', '| Cổng | Số đo | Ngưỡng | Kết quả |', '|---|---|---|---|']
for g in legacy:
    lines.append(f"| {g['id']} | {g['value']} | {g['threshold']} | **{verdict(g)}** |")
(QUEUE / '628-report.md').write_text('\n'.join(lines) + '\n')
summary = {'legacyPassed':passed(legacy), 'legacyCount':25, 'mandatoryPassed':passed(mandatory), 'mandatoryCount':32, 'deterministicSame614b':same, 'codes':codes}
(LOGS / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(summary, ensure_ascii=False, indent=2))
