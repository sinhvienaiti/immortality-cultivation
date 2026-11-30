"""Đọc số đo 622 đã lưu; không sinh thêm trận hoặc đổi ngưỡng."""
from pathlib import Path
import json
import statistics
import sys

GAME = Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
QUEUE = GAME.parents[1] / 'docs/codex-queue'
LOGS = GAME / 'scripts/balance/622-logs'

def identity(x):
    return tuple(x.get(k, d) for k,d in [('seed',0),('preset',''),('bot',''),('policy',''),('seats',1),('trialMode','normal')])

def deterministic(x):
    out = {k:v for k,v in x.items() if k not in ['timing','header']}
    out['header'] = {k:v for k,v in x['header'].items() if k != 'rulesHash'}
    return out

def summary(n):
    r = json.loads((LOGS / f'round{n}-gates.json').read_text())
    b = json.loads((QUEUE / '614-gates.json').read_text())
    old = json.loads((QUEUE / '614b-gates.json').read_text())
    inv = json.loads((LOGS / f'round{n}-invariants.log').read_text())
    assert r['complete'] and len(r['runs']) == r['expected'] == 370 and not r['failures']
    assert r['slots']['complete'] and len(r['slots']['runs']) == 200 and not r['slots']['mismatches']
    assert r['profile']['sameHashes']
    assert all(inv[k] for k in ['otherRulesUnchanged','challengeRulesUnchanged','fixedStillMindUnchanged','challengeMatchUnchanged'])
    assert all(h['same'] for h in inv['hashes'])
    prior = {identity(x):x for x in old['runs'] if x['preset']=='challenge'}
    challenge = [x for x in r['runs'] if x['preset']=='challenge']
    same = sum(deterministic(x)==deterministic(prior[identity(x)]) for x in challenge)
    assert len(challenge) == same == 100
    legacy = [g for g in r['gates'] if not g['id'].startswith(('CB2 ·','CB4 ·','Linh Sa ·','622 ·'))]
    mandatory = [g for g in r['gates'] if not g['id'].startswith('Linh Sa ·')]
    assert len(legacy)==25 and len(mandatory)==32
    s = {'round':n,'matches':370,'slots':200,'challengeSame614b':same,'knobs':inv['rules']['stillMind'],
         'rulesHash':inv['talisman']['rulesHash'],'headerSha256':inv['talisman']['headerSha256'],
         'gates':{g['id']:g for g in r['gates']},'presets':{},
         'legacyPassed':sum(g['pass'] for g in legacy),'mandatoryPassed':sum(g['pass'] for g in mandatory)}
    for p in ['balanced','challenge']:
        s['presets'][p] = {}
        for policy in ['stand','mobile']:
            def rows(report):
                return [x for x in report['runs'] if x['preset']==p and x['bot']=='standard' and x['policy']==policy and x.get('seats',1)==1 and x.get('trialMode','normal')=='normal' and x['seed']<=20]
            a,base = rows(r),rows(b)
            assert len(a)==len(base)==20
            med = statistics.median(x['realTimeMs']/60000 for x in a)
            delta = med-statistics.median(x['realTimeMs']/60000 for x in base)
            s['presets'][p][policy] = {'wins':sum(x['outcome']=='victory' for x in a),'medianRealMinutes':med,'delta614':delta,'guardPass':delta<=0.5}
    s['guardPass'] = all(s['presets'][p][q]['guardPass'] for p in s['presets'] for q in ['stand','mobile'])
    (LOGS / f'round{n}-summary.json').write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in s.items() if k!='gates'},ensure_ascii=False,indent=2))
    for k in ['CB4 · Cân bằng','CB4 · Thử thách','CB10 · thắng','NĐ3 · backlash','NĐ9','CB9']:
        print(s['gates'][k])

if __name__ == '__main__':
    if sys.argv[1] == 'summary':
        summary(int(sys.argv[2]))

def publish(n):
    import re
    import shutil
    summaries = [json.loads(p.read_text()) for p in sorted(LOGS.glob('round*-summary.json'))]
    s = next(x for x in summaries if x['round']==n)
    inv = json.loads((LOGS / 'invariants.log').read_text())
    assert inv['configurationPinned'] and inv['talisman']['rulesHash']==s['rulesHash']
    assert all(inv[k] for k in ['otherRulesUnchanged','challengeRulesUnchanged','fixedStillMindUnchanged','challengeMatchUnchanged'])
    assert all(json.loads((LOGS / f'round{x["round"]}-provenance.json').read_text())['sourcesUnchanged'] for x in summaries)
    assert json.loads((LOGS / 'final-provenance.json').read_text())['sourcesUnchanged']
    codes = {name:int((LOGS / f'{name}.exit').read_text()) for name in ['test-before','check','test','build','golden','invariants']}
    assert not any(codes.values())
    for ext in ['json','md']:
        shutil.copyfile(LOGS / f'round{n}-gates.{ext}', QUEUE / f'622-gates.{ext}')
    verdict = lambda ok: 'ĐẠT' if ok else 'TRƯỢT'
    def value(x,key):
        g=x['gates'][key]
        return f"{g['value']} · {verdict(g['pass'])}"
    def wins(x,p):
        a=x['presets'][p]
        return f"{a['stand']['wins']*5}/{a['mobile']['wins']*5}"
    passed = s['gates']['CB10 · thắng']['pass'] and all(s['gates'][k]['pass'] for k in ['CB4 · Cân bằng','CB4 · Thử thách','622 · Cân bằng · mobile','622 · Thử thách · stand','622 · Thử thách · mobile','NĐ3 · backlash','NĐ9']) and s['guardPass']
    intro = (f"Đã đo {len(summaries)} lượt × (370 trận phù + 200 trận ô), giữ lượt {n}. "
             f"Cân bằng đứng/đi {wins(s,'balanced')}%; Thử thách {wins(s,'challenge')}%. "
             f"Đích phiếu 622 {verdict(passed).lower()}; Tẩu Hỏa, NĐ9 và guard xem bảng số thật bên dưới. "
             "100 trận Thử thách mỗi lượt trùng 614b, chỉ dấu cấu hình talisman đổi. Heart, survival-ô, mốc 578 và golden nguyên vẹn. Check/test/build đạt. Không media, không commit.")
    lines = ['# Phiếu 622 — CB10 Cân bằng sau 614b','',intro,'',
      'Ngày 26/11/2026; một làn, phản biện Sonnet PASS vòng 2 đã có trong phiếu. Đã đọc 614b-report.md, 628-report.md và 628-gates.md. Chấm theo 628: CB4 Cân bằng ≤20 điểm %, Thử thách ≤15; Cân bằng đứng 65–80%, đi 80–100%; Thử thách ghim 85/100%.','',
      '## Các lượt','',
      '| Lượt | Cần gạt balanced ‰; tick | CB4 Cân bằng | CB4 Thử thách | CB10 đứng/đi CB; TT (%) | Tẩu Hỏa | NĐ9 | CB9 | Cổng đạt |',
      '|---|---|---|---|---|---|---|---|---|']
    for x in summaries:
        k=x['knobs']; label=f"{x['round']}"+(' (giữ)' if x['round']==n else '')
        balanced_ok = x['gates']['CB10 · thắng']['pass'] and x['gates']['622 · Cân bằng · mobile']['pass']
        challenge_ok = x['gates']['622 · Thử thách · stand']['pass'] and x['gates']['622 · Thử thách · mobile']['pass']
        lines.append(f"| {label} | {k['reductionPm']['balanced']}; {k['pulseTicks']['balanced']} | {value(x,'CB4 · Cân bằng')} | {value(x,'CB4 · Thử thách')} | {wins(x,'balanced')} · {verdict(balanced_ok)}; {wins(x,'challenge')} · {verdict(challenge_ok)} | {value(x,'NĐ3 · backlash')} | {value(x,'NĐ9')} | {value(x,'CB9')} | {x['legacyPassed']}/25 gốc; {x['mandatoryPassed']}/32 bắt buộc |")
    lines += ['', 'Mỗi lượt chỉ đổi một cần gạt; mỗi hàng đứng/đi gồm đủ 20 seed Chuẩn. 32 cổng bắt buộc = 25 gốc + CB2/CB4 hai preset + ba cửa sổ thắng; hai hàng Linh Sa chỉ tham khảo, không cộng. Không bỏ seed hoặc cổng trượt.','',
      '## Guard trung vị thật','',
      '| Lượt | Cân bằng đứng/đi: phút (Δ614) | Thử thách đứng/đi: phút (Δ614) | Guard |','|---|---|---|---|']
    for x in summaries:
        def pair(p):
            return ' / '.join(f"{x['presets'][p][q]['medianRealMinutes']:.6f} ({x['presets'][p][q]['delta614']:+.6f})" for q in ['stand','mobile'])
        lines.append(f"| {x['round']} | {pair('balanced')} | {pair('challenge')} | {verdict(x['guardPass'])} |")
    lines += ['', 'Guard so trung vị chưa làm tròn với 614, cả bốn nhóm không tăng quá 0,5 phút. CB9 tuyệt đối vẫn xét mọi seed: tick 9–10,5 phút và thời gian thật ≤12 phút; guard không thay cổng này.','',
      '## Lượt giữ và phạm vi','',
      (LOGS / 'selection.txt').read_text().strip(),'',
      'Chỉ đổi phần balanced của TALISMAN_RULES.stillMind. relax/learn dùng cùng bảng và nhịp balanced nên cũng chịu thay đổi này. Thử thách giữ [0,250,450,600], 240 tick; beastHpPm=1000, slotCooldownPm=900/900/900, TRIALS và bot không sửa. Các mốc tích tầng/di chuyển, bán kính, lực đẩy và cap không đổi.','',
      '## Bất biến và kiểm','', '| Kiểm | Kết quả |','|---|---|']
    for name,title in [('test-before','pnpm test trước sửa'),('check','pnpm check'),('test','pnpm test sau sửa'),('build','pnpm build'),('golden','survival-golden.ts'),('invariants','622-verify.ts')]:
        text=(LOGS/f'{name}.log').read_text(); m=re.search(r'Tests\s+(\d+) passed',text)
        count=f"; {m[1]} ca test" if m else ''
        lines.append(f"| {title} | PASS, exit {codes[name]}{count}; scripts/balance/622-logs/{name}.log |")
    lines += [
      '| Ma trận mỗi lượt | 370/370, 0 lỗi; profiler khớp checkpoint; 100/100 trận Thử thách nguyên so 614b (mọi trường xác định và header trừ rulesHash; bỏ timing CPU) |',
      '| Ô mỗi lượt | 200/200 so 578, 0 khác biệt world/local/outcome/endTick/damage |',
      '| Heart thiếu cờ / slots, tick 600 | world 8ec23f68 / local 725f950c; không có stillMind |',
      '| Survival thiếu cờ / slots, tick 600 | world 2336843c / local 51e2051b; không có stillMind |',
      f"| Talisman start-only tick 600 | world {inv['talisman']['tick600']['world']} / local {inv['talisman']['tick600']['local']} |",
      f"| Header talisman giữ | rulesHash {s['rulesHash']}; SHA-256 {s['headerSha256']} |",
      '| Hai header legacy | SHA-256 ec56c7d90e814b94f6aaf556858eb45020440bd7099bb472ebe9ef485a0a7559; test ghim giữ nguyên |',
      f"| Trận mẫu Thử thách | 61 checkpoint; SHA-256 kết quả {inv['challengeResultSha256']} trùng 614b-baseline.json |"]
    for h in inv['hashes']:
        lines.append(f"| {h['path']} | Nguyên byte; SHA-256 {h['actual']} |")
    lines += ['', 'Mốc 622 mới ở scripts/balance/622-baseline.json ghim luật và header talisman giữ, không thay mốc Thử thách 614b. Nguồn TypeScript không đổi trong từng lượt và trong kiểm cuối; xem round*-provenance.json và final-provenance.json.','',
      '## Tái lập và tệp ghi','',
      'Tất cả lệnh nặng chạy tuần tự dưới khóa /tmp/tg-heavy.lock, bot --jobs=4; dùng node --import tsx như 628 để tránh socket IPC của CLI tsx. Runner từ chối khi 622-gates.json hoặc dấu bắt đầu/lưu của lượt đã tồn tại. Mỗi lượt hoàn tất được lưu nguyên trong 622-logs rồi dọn bản trung gian ở queue; cuối cùng chỉ xuất lại lượt giữ, không chạy thêm trận.','',
      '```sh','VITEST_MAX_THREADS=4 pnpm test --maxWorkers=4 --minWorkers=1',
      'python3 scripts/balance/622-run.py 1',
      '# Chỉ chạy các lượt 2/3 nếu bảng số yêu cầu, không đo lại lượt cũ.',
      'python3 scripts/balance/622-run.py final',
      f'python3 scripts/balance/622-report.py publish {n}','```','',
      '- src/content/rules.ts: chỉ bảng/nhịp balanced của stillMind theo lượt giữ.',
      '- scripts/balance/survival-gates.ts: nhánh phiếu 622, giữ ngưỡng và nhãn lịch sử 628.',
      '- scripts/balance/622-run.py, 622-report.py, 622-verify.ts, 622-baseline.json, 622-logs/**: runner, mốc, số đo và kiểm bất biến.',
      '- tests/sim/still-mind.test.ts, arena-fan.test.ts, survival-gates-628.test.ts: ghim cấu hình mới và kiểm nhánh chấm 622; test trận mẫu Thử thách giữ nguyên.',
      '- Repo cha: docs/codex-queue/622-gates.md, 622-gates.json, 622-report.md.','',
      'Không làm media/browser/video, không đổi cần gạt ngoài phiếu. Build có cảnh báo chunk main lớn hơn 600 kB (exit 0). Chủ dự án/Claude cần xem các cổng còn trượt trong 622-gates.md; không tuyên bố toàn bộ cân bằng đã đạt.']
    (QUEUE / '622-report.md').write_text('\n'.join(lines)+'\n')
    print(json.dumps({'keptRound':n,'ticketPass':passed,'mandatoryPassed':s['mandatoryPassed'],'codes':codes},ensure_ascii=False,indent=2))

if __name__ == '__main__' and sys.argv[1] == 'publish':
    publish(int(sys.argv[2]))
