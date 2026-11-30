"""Phiếu 600b: phân rã dữ liệu gốc và lượt đo hiện hành, không sửa verdict."""
import json
from pathlib import Path
from collections import defaultdict
from statistics import median
import hashlib

ROOT = Path(__file__).resolve().parents[4]
GAME = Path(__file__).resolve().parents[2]
Q = ROOT / 'docs/codex-queue'
old = json.loads((Q / '600-gates.json').read_text())
new = json.loads((Q / '600b-gates.json').read_text())
pre = json.loads((GAME / 'scripts/balance/606-gates.json').read_text())

def main(r):
    return r['preset'] == 'balanced' and r['bot'] == 'standard' and r['policy'] == 'stand' and r.get('seats', 1) == 1 and not r.get('trialMode') and r['seed'] <= 20

def failure(t):
    timeout, errors = t['score']['timedOut'], t['score']['slips'] > t['allowedSlips']
    return 'cả hai' if timeout and errors else 'quá giờ' if timeout else 'quá lỗi' if errors else 'không'

def trials(rows):
    for r in rows:
        # Old grades are one per realm; two seats must not shift the grade-to-trial mapping.
        groups = {}
        for t in r.get('trials', []): groups.setdefault((t['tick'], t['uid']), len(groups))
        for t in r.get('trials', []):
            grade = t.get('grade', r['grades'][groups[(t['tick'], t['uid'])]])
            yield r, t, grade

def breakdown(rows, fn):
    d = defaultdict(lambda: {'total': 0, 'backlash': 0, 'quá giờ': 0, 'quá lỗi': 0, 'cả hai': 0})
    for r,t,g in trials(rows):
        a = d[str(fn(r,t,g))]; a['total'] += 1
        if g == 'backlash':
            a['backlash'] += 1
            why = failure(t)
            if why != 'không': a[why] += 1
    return dict(sorted(d.items()))

def inferred_tier(t):
    # Main solo population is balanced: no extra slip, and all question counts are complete.
    if t['kind'] == 'scripture': return {1:'mortal',2:'spirit',3:'heaven'}[t['allowedSlips']]
    return {1:'mortal',2:'mortal',3:'spirit',4:'heaven'}[t['items']]

def length(t):
    n=t['chars']; return '≤ 8 ký tự' if n<=8 else '9–20 ký tự' if n<=20 else '21–40 ký tự' if n<=40 else '> 40 ký tự'

def deadline(t):
    n=t['limitMs']; return '≤ 12 s' if n<=12000 else '12–20 s' if n<=20000 else '> 20 s'

def model(r): return f"{r['bot']}/{r.get('trialMode','normal')}/{r['preset']}/{r['policy']}/{r.get('seats',1)} ghế"

mandatory = lambda gates: [g for g in gates if not g['id'].startswith(('CB2 ·', 'CB4 ·', 'Linh Sa ·'))]
assert len(mandatory(old['gates'])) == len(mandatory(new['gates'])) == 25
origrows=[r for r in old['runs'] if main(r)]
rows=[r for r in new['runs'] if main(r)]
diagnostics = {
    'original600': {
        'mainByTierInferred': breakdown(origrows,lambda r,t,g:inferred_tier(t)),
        'mainByKind': breakdown(origrows,lambda r,t,g:t['kind']),
        'mainByLength': breakdown(origrows,lambda r,t,g:length(t)),
        'mainByLimit': breakdown(origrows,lambda r,t,g:deadline(t)),
        'mainByCause': breakdown(origrows,lambda r,t,g:failure(t)),
        'allModels': breakdown(old['runs'],lambda r,t,g:model(r)),
        'perMatch': [{'seed':r['seed'],'trials':len(r['trials']),'backlash':r['grades'].count('backlash')} for r in origrows],
        'failedTrials': [{'seed':r['seed'], **t, 'grade':g, 'inferredTier':inferred_tier(t)} for r,t,g in trials(origrows) if g=='backlash'],
        'missingHistoricalFields': ['talisman','quick','wave','live','nearby','targeted','hpPct','slotTyping'],
    },
    'current600b': {
        'mainByTier': breakdown(rows,lambda r,t,g:t['tier']),
        'mainByKind': breakdown(rows,lambda r,t,g:t['kind']),
        'mainByLength': breakdown(rows,lambda r,t,g:length(t)),
        'mainByLimit': breakdown(rows,lambda r,t,g:deadline(t)),
        'mainByCause': breakdown(rows,lambda r,t,g:failure(t)),
        'mainByThreat': breakdown(rows,lambda r,t,g:'có đòn báo nhắm người' if t['targeted'] else 'không có đòn báo nhắm người'),
        'mainByCrowd': breakdown(rows,lambda r,t,g:'≥ 4 thú trong 3 m' if t['nearby']>=4 else '< 4 thú trong 3 m'),
        'mainByLive': breakdown(rows,lambda r,t,g:'≥ 6 thú sống' if t['live']>=6 else '< 6 thú sống'),
        'allModels': breakdown(new['runs'],lambda r,t,g:model(r)),
    }
}
# The current pre-ticket baseline includes 606's approved card wiring, after the original 600.
def key(r): return (r['seed'],r['preset'],r['bot'],r['policy'],r.get('seats',1),r.get('trialMode','normal'))
prior={key(r):r for r in pre['runs']}
mismatches=[]
for r in new['runs']:
    p=prior[key(r)]
    for field in ['header','checkpoints','outcome','endTick','damage','grades','slotUnlocks','slotGrades','trialMs']:
        if r.get(field)!=p.get(field):mismatches.append([key(r),field])
assert all(inferred_tier(t)==t['tier'] for r,t,g in trials(rows))
diagnostics['sameAs606']={'runs':len(new['runs']),'mismatches':mismatches}
permatch=[]
for r in rows:
    keys=r['slotTyping']['keys'][1:5]; total=sum(keys)
    permatch.append({'seed':r['seed'],'keys':keys,'uses':r['slotTyping']['uses'][1:5],
        'completed':r['slotTyping']['completed'][1:5],'shares':[100*k/total for k in keys], 'ward':r['wardStats']})
diagnostics['slotTypingPerMatch']=permatch
keys=[sum(r['slotTyping']['keys'][i] for r in rows) for i in range(1,5)]
shares=[100*k/sum(keys) for k in keys]
diagnostics['slotTypingTotal']={'keys':keys,'uses':[sum(r['slotTyping']['uses'][i] for r in rows) for i in range(1,5)],'shares':shares,
    'slot1Pass':40<=shares[0]<=65,'slots234Pass':30<=sum(shares[1:])<=50,
    'proposed5Percent': [{'seed':r['seed'],'slot':slot,'share':p['shares'][slot-1]} for r,p in zip(rows,permatch) for slot in [2,3,4] if any(e['slot']==slot and e['seat']==0 for e in r['slotUnlocks']) and p['shares'][slot-1]<5]}
cb4=[]
cb4source=json.loads((GAME/'scripts/balance/600b-logs/event-meter-before.json').read_text())['runs']
for preset in ['balanced','challenge']:
    for policy in ['stand','mobile']:
        pop=[r for r in cb4source if r['preset']==preset and r['bot']=='standard' and r['policy']==policy and not r.get('trialMode') and r.get('seats',1)==1 and r['seed']<=20]
        cb4.append({'preset':preset,'policy':policy,'matches':len(pop),'wins':sum(r['outcome']=='victory' for r in pop),
            'medianIncoming':median(sum(r['incoming']['byDef'].values()) for r in pop),
            'incomingByDef':{k:sum(r['incoming']['byDef'].get(k,0) for r in pop) for k in sorted(set(k for r in pop for k in r['incoming']['byDef']))},
            'medianSeconds':median(r['endTick']/60 for r in pop),'medianMaxLive':median(r['stats']['maxLive'] for r in pop),
            'medianMovedPercent':median(100*r['stats']['movedTicks']/r['endTick'] for r in pop),
            'wardStarts':sum(r['wardStats']['starts'] for r in pop),'wardBlocks':sum(r['wardStats']['blocks'] for r in pop),
            'slotUses':[sum(r['slotTyping']['uses'][i] for r in pop) for i in range(1,5)]})
diagnostics['cb4']=cb4
new['diagnostics600b']=diagnostics
(Q/'600b-gates.json').write_text(json.dumps(new,ensure_ascii=False,indent=2)+'\n')
lines=['# Phiếu 600b — Cổng và phân rã theo phím','',
    f"Ma trận {len(new['runs'])}/370, lỗi worker {len(new['failures'])}; cấu hình TALISMAN_RULES vòng 2 của 600; nguồn hiện hành sau 606/602b. Chỉ thêm phép đo, không chỉnh số hay luật.",'',
    f"So nền hiện hành 606: {len(new['runs'])}/370 trận, {len(mismatches)} sai khác trên header/checkpoint/outcome/endTick/damage/grades/mở ô/bậc/giờ đề. Chênh so 600 cũ không quy cho bộ đo 600b.",'',
    '## 25 cổng bắt buộc trước/sau','','| Cổng | 600 vòng 2 | 600b hiện hành | Ngưỡng giữ |','|---|---|---|---|']
for a,b in zip(mandatory(old['gates']),mandatory(new['gates'])):
    assert a['id']==b['id'] and a['threshold']==b['threshold']
    lines.append(f"| {a['id']} | {a['value']} · {'ĐẠT' if a['pass'] else 'TRƯỢT'} | {b['value']} · {'ĐẠT' if b['pass'] else 'TRƯỢT'} | {b['threshold']} |")
lines+=['',f"Bắt buộc đạt: {sum(g['pass'] for g in mandatory(old['gates']))}/25 → {sum(g['pass'] for g in mandatory(new['gates']))}/25. NĐ9 vẫn chấm theo HP; cột ký tự không đổi verdict.",'',
    '## Gõ theo ký tự và lần dùng từng trận','','Mỗi phím chữ bot gửi cho từ ô 1–4 đã chọn tính một lần, kể cả phím sai, phím cuối và phím được miễn lỗi; eventKeys lưu riêng đối chứng qua sự kiện router. Backspace/release, các phím ngoài từ ô đã chọn, từ phù/ấn/thẻ và phím trong bảng thử thách không thuộc mẫu số này. Phím nhắm từ nhưng router bỏ qua vẫn tính ở keys; eventKeys thể hiện phần router ghi nhận. Dùng = đã gõ xong từ và cast resolved, khử trùng actionId; ô 3 xác nhận thêm ward-start. Tỷ lệ thô trong JSON cộng 100%; làm tròn bảng có thể lệch 0,01%.','',
    '| Seed | Phím ô 1/2/3/4 | Dùng thành công ô 1/2/3/4 | % ký tự ô 1/2/3/4 | Ward đỡ |','|---|---|---|---|---|']
for p in permatch:lines.append(f"| {p['seed']} | {' / '.join(map(str,p['keys']))} | {' / '.join(map(str,p['uses']))} | {' / '.join(f'{v:.2f}' for v in p['shares'])} | {p['ward']['blocks']} |")
lines+=['',f"Gộp phím: {keys}; gộp tỷ lệ: {' / '.join(f'{v:.2f}' for v in shares)} %. Ô 1: {'ĐẠT' if diagnostics['slotTypingTotal']['slot1Pass'] else 'TRƯỢT'} 40–65%; ô 2–4: {'ĐẠT' if diagnostics['slotTypingTotal']['slots234Pass'] else 'TRƯỢT'} 30–50%. Đề xuất mỗi ô đã mở ≥5%: {len(diagnostics['slotTypingTotal']['proposed5Percent'])} cặp seed/ô dưới ngưỡng; không thuộc 25 cổng."]
for era, section in [('original600','600 gốc: 55/237'),('current600b','600b hiện hành')]:
    lines+=['',f'## Tẩu Hỏa — {section}']
    for name,data in diagnostics[era].items():
        if not isinstance(data,dict):continue
        lines+=['',f'### {name}','','| Nhóm | Đề | Tẩu Hỏa | % | Quá lỗi | Quá giờ | Cả hai |','|---|---|---|---|---|---|---|']
        for label,a in data.items():lines.append(f"| {label} | {a['total']} | {a['backlash']} | {100*a['backlash']/a['total']:.2f} | {a['quá lỗi']} | {a['quá giờ']} | {a['cả hai']} |")
lines+=['','600 gốc không lưu trực tiếp bậc phù, mật độ thú, HP hoặc đòn báo tại lúc mở. Bậc ở mainByTierInferred được suy ra duy nhất từ bảng TRIALS: Sao Kinh có allowedSlips 1/2/3 tương ứng Phàm/Linh/Thiên; loại khác có 1–2/3/4 mục tương ứng Phàm/Linh/Thiên. Đối chiếu quy tắc này với tier ghi trực tiếp của toàn bộ đề Chuẩn 600b phải khớp. Không phục dựng mật độ/đòn báo cho 55 ca lịch sử; phần thời điểm chỉ lấy lượt hiện hành. Cả 55 score gốc được lưu riêng trong diagnostics600b.original600.failedTrials. Nhóm hai ghế đếm câu trả lời từng ghế với hạng đội, không ghép lệch chỉ mục grades.','',
    '## CB4 riêng — không chỉnh thiết kế','','| Preset | Chính sách | Thắng | HP nhận trung vị | Giây trung vị | Max thú trung vị | % tick đi trung vị | Ward mở/đỡ tổng | Dùng ô 1/2/3/4 tổng |','|---|---|---|---|---|---|---|---|']
for r in cb4:lines.append(f"| {r['preset']} | {r['policy']} | {r['wins']}/{r['matches']} | {r['medianIncoming']:.1f} | {r['medianSeconds']:.2f} | {r['medianMaxLive']:.1f} | {r['medianMovedPercent']:.2f} | {r['wardStarts']}/{r['wardBlocks']} | {' / '.join(map(str,r['slotUses']))} |")
lines+=['','Chỉ dùng 370 trận hiện hành và dữ liệu 600/606 đã có; 0 trận CB4 thêm. HP nhận là sự kiện player-hit sau các lớp giảm/đỡ, là tổng tích lũy có hồi máu nên có thể vượt HP tối đa. Dữ liệu byDef đầy đủ trong JSON. Đây là tương quan đứng/đi, chưa phải thí nghiệm loại ward hoặc đổi tốc thú.','',
    '## Cổng ô và profiler','',f"Ô: {len(new.get('slots',{}).get('runs',[]))}/200; khớp mốc 578: {new.get('slots',{}).get('complete',False)}; sai khác {len(new.get('slots',{}).get('mismatches',[]))}.",f"Profiler cùng checkpoint: {new['profile']['sameHashes']}; không phải phép đo FPS."]
(Q/'600b-gates.md').write_text('\n'.join(lines)+'\n')
print(json.dumps({'mandatoryPass':sum(g['pass'] for g in mandatory(new['gates'])),'sameAs606':diagnostics['sameAs606'],'slotTyping':diagnostics['slotTypingTotal'],'cb4':cb4},ensure_ascii=False,indent=2))
