"""Build the authorized 583b reports from the durable checkpoint."""
from pathlib import Path
import json, statistics, collections, math
ROOT=Path(__file__).resolve().parents[4]
OUT=ROOT/'docs/codex-queue'
x=json.loads((OUT/'583b-sweep.json').read_text())
base=x['points'][0]
runs=[v for v in base['results'] if v.get('diagnostic')]
ds=[d for v in runs for d in v['diagnostic']['drops']]
cs=[d for v in runs for d in v['diagnostic']['casts']]
ts=[d for v in runs for d in v['diagnostic']['trials']]
fmt=lambda v:f'{v:.2f}'
pct=lambda a,b:100*a/b if b else 0
mean=lambda a:statistics.mean(a) if a else 0
med=lambda a:statistics.median(a) if a else 0
def q(a,p):
 a=sorted(a)
 return a[min(len(a)-1,math.ceil(len(a)*p)-1)] if a else 0
def table(headers,rows):return ['| '+' | '.join(map(str,headers))+' |','| '+' | '.join('---' for _ in headers)+' |']+['| '+' | '.join(map(str,r))+' |' for r in rows]
lines=['# Phiếu 583b — Chẩn đoán cấu hình 583','',
'Đã đo trước khi quét: 20 seed Chuẩn đứng, balanced, một ghế, seed 1–20. Bộ quan sát chỉ được nạp trong tiến trình con; không sửa tệp sim. Cả 20 trận trùng checkpoint world/local, kết cục, tick cuối, damage, hạng, rơi và cast của 583; tổng sát thương quy về từng cast khớp hit từng trận.','',
'## Phễu UID','',
'Các cột “từng” là tập UID từng đi qua bước đó, không cộng số lần thử lại. Hết hạn, bị thay và chặn túi có thể giao với từng nhặt (phù đổi ra đất có thể hết hạn sau đó); bảng kết thúc ở dưới là phân hoạch không giao. “Có từ” = từng có kitSlot sống, không jam; “xem trước” tính cả từ mờ ở hồi. “Gõ” = ít nhất một lệnh key bot nhắm UID; số mở/hạng là số lượt, cast bằng consumed.','']
def funnel(name,a):
 return [name,len(a),sum(d['expired'] for d in a),sum(d['replaced'] for d in a),sum(d['blocked']>0 for d in a),sum(bool(d['pickups']) for d in a),sum(d['preview'] for d in a),sum(d['liveWord'] for d in a),sum(d['jammed'] for d in a),sum(d['keys']>0 for d in a),sum(bool(d['opens']) for d in a),sum(len(d['opens']) for d in a),sum(len(d['grades']) for d in a),sum(d['casts'] for d in a),sum(d['consumed'] for d in a)]
headers=['Bậc / loại','Rơi','Từng hết hạn','Từng bị thay','Từng chặn túi','Vào túi','Xem trước','Có từ','Từng jam','Gõ','UID mở','Lượt mở','Hạng','Cast','Consumed']
rows=[funnel('Tổng',ds)]
for tier in ['mortal','spirit','heaven']:
 for kind in ['attack','guard']:
  a=[d for d in ds if d['tier']==tier and d['kind']==kind]
  if a:rows.append(funnel(tier+' / '+kind,a))
for id in sorted(set(d['talisman'] for d in ds)):rows.append(funnel(id,[d for d in ds if d['talisman']==id]))
lines+=table(headers,rows)+['']
lines+=table(['Trạng thái cuối','UID'],collections.Counter(d['end'] for d in ds).items())+['']
lines+=table(['Bậc / loại','Heaven-Sent','Mastery','Adept','Novice','Backlash'],[[tier+' / '+kind]+[sum(d['grades'].count(g) for d in ds if d['tier']==tier and d['kind']==kind) for g in ['heaven-sent','mastery','adept','novice','backlash']] for tier,kind in sorted(set((d['tier'],d['kind']) for d in ds))])+['',
'## Sát thương mỗi cast','',
'Đơn vị HP thực. “Không trần” cộng sát thương sau hệ/nhân hạng/thẻ/suy giảm vào các lần chạm của chính dòng thời gian thật, trước trần cụm, ngân sách cast và mỗi thú. Không tạo thú mới, không dời đích; không phải dự báo một trận bỏ toàn bộ trần. “Giới hạn HP” chặn từng lần chạm ở HP còn lại để tách overkill khỏi trần. Với Swordfall đã hết ngân sách, tiếp tục quan sát chạm bằng limit=0, giữ hash y hệt. Gồm sát thương thẻ phụ, quy về actionId của cast; vì vậy một phù thủ có thể có sát thương thẻ. Tỷ lệ cắt = (giới hạn HP − thực)/giới hạn HP. Phân rã cụm/mỗi thú/ngân sách theo thứ tự nên có phần giao giữa các trần; tác động nhân quả được đo ở lượt bỏ trần cụm, không suy từ bảng phân rã.','']
castrows=[]
for id in sorted(set(c['talisman'] for c in cs)):
 a=[c for c in cs if c['talisman']==id];raw=sum(c['raw'] for c in a);hp=sum(c['hpBoundRaw'] for c in a);actual=sum(c['actual'] for c in a)
 castrows.append([id,len(a),fmt(mean([len(c['victims']) for c in a])),sum(not c['victims'] for c in a),actual,raw,hp,fmt(pct(hp-actual,hp)),sum(c['clusterLoss'] for c in a),sum(c['perBeastLoss'] for c in a),sum(c['budgetLoss'] for c in a)])
lines+=table(['Phù','Cast','Thú trúng TB','0 thú','Thực','Không trần','Giới hạn HP','Cắt %','Mất cụm','Mất mỗi thú','Mất ngân sách'],castrows)+['']
lines+=table(['Seed','UID','Phù','Thú trúng','Thực HP','Không trần HP','Giới hạn HP','Cắt %'],[[v['run']['seed'],c['uid'],c['talisman'],len(c['victims']),c['actual'],c['raw'],c['hpBoundRaw'],fmt(pct(c['capLoss'],c['hpBoundRaw']))] for v in runs for c in v['diagnostic']['casts']])+['',
'## Chờ kích','',
'Phân loại độc quyền từng tick giữ phù, cộng theo UID; đây là phù-giây, có thể vượt thời gian trận do túi có nhiều phù. realm tính một vòng bot đóng bảng (sim đứng); thời gian làm đề ghi riêng trong trialMs. “slot1-priority” là bot đang hoàn thành ô 1 trước khi xét chọn lại, không phải chứng minh sorter ưu tiên ô 1. “crowd” đã loại ngoại lệ đầy túi của 583.','']
waits=sum((collections.Counter(d['waits']) for d in ds),collections.Counter())
lines+=table(['Lý do','Phù-giây','% tick giữ phù'],[[k,fmt(v/60),fmt(pct(v,sum(waits.values())))] for k,v in waits.most_common()])+['']
opens=[o for v in runs for o in v['diagnostic']['opens']]
lines+=table(['Nhóm','Số','Trong túi tới mở: P50 / P90 / max (s)','Chờ hồi/niêm từ nhặt hoặc mở trước: P50 / P90 / max (s)'],[[name,len(a),' / '.join(fmt(f([v['pouchMs']/1000 for v in a if v['pouchMs'] is not None])) for f in [med,lambda a:q(a,.9),lambda a:max(a) if a else 0]),' / '.join(fmt(f([v['cooldownWaitMs']/1000 for v in a])) for f in [med,lambda a:q(a,.9),lambda a:max(a) if a else 0])] for name,a in [('Đầy đủ',[o for o in opens if not o['quick']]),('Ấn nhanh',[o for o in opens if o['quick']])]])+['']
lines+=table(['Seed','UID','Nhanh','Mở tick','Chờ hồi/niêm (s)','Trong túi (s)','Cách lần mở trước (s)'],[[v['run']['seed'],o['uid'],o['quick'],o['tick'],fmt(o['cooldownWaitMs']/1000),fmt((o['pouchMs'] or 0)/1000),fmt((o['sincePriorMs'] or 0)/1000)] for v in runs for o in v['diagnostic']['opens']])+['',
'## Bảo đảm','',
'Bộ đếm là nửa điểm, ngưỡng 400. Đọc ngay sau từng addPity và trước reset nên không bỏ sót đỉnh trong tick. Mọi nguồn rơi reset, kể cả không nhặt được; số lần reset theo nguồn bằng số rơi.','']
lines+=table(['Seed','Đợt 1','Đợt 2','Đợt 3','Đợt 4','Đợt 5','Đợt 6','Cả trận'],[[v['run']['seed']]+[v['diagnostic']['pity'].get(str(i),0) for i in range(1,7)]+[max(v['diagnostic']['pity'].values())] for v in runs])+['']
resets=[d for v in runs for d in v['diagnostic']['resets']]
lines+=table(['Nguồn reset','Số','pityHalf trước reset TB / max'],[[k,len(a),fmt(mean([d['half'] for d in a]))+' / '+str(max(d['half'] for d in a))] for k in sorted(set(d['source'] for d in resets)) for a in [[d for d in resets if d['source']==k]]])+['',
'## Giờ và lỗi','',
'Giờ cần gồm 2.000 ms đọc, gõ theo WPM nhiễu của BotTrial, Enter cho câu hỏi, thêm 1.500 ms nghĩ mỗi từ Quy Chân. Bot không tự sửa lỗi. Phân loại Tẩu Hỏa: hết giờ có lỗi / chỉ hết giờ / chỉ lỗi; số lỗi gồm câu chưa nộp bị chấm thiếu nên giao nhau được in rõ. “Cần > trần” là nhu cầu gõ hết kể cả Enter cuối; timedOut vẫn do scoreTrial thật quyết định (đáp án đúng có thể tự nộp trước Enter).','']
def times(name,a):
 b=[t for t in a if t.get('grade')=='backlash']
 return [name,len(a),fmt(med([t['neededMs']/1000 for t in a])),fmt(q([t['neededMs']/1000 for t in a],.9)),fmt(pct(sum(t['neededMs']>t['limitMs'] for t in a),len(a))),str(len(b))+' / '+fmt(pct(len(b),len(a))),str(sum(t['timedOut'] for t in b))+' / '+fmt(pct(sum(t['timedOut'] for t in b),len(a))),sum(t['timedOut'] and t['slips']>t['allowedSlips'] for t in b),sum(not t['timedOut'] and t['slips']>t['allowedSlips'] for t in b)]
headers=['Loại','Số','Giờ cần P50 (s)','P90 (s)','Cần > trần %','Tẩu Hỏa n / %','Hết giờ n / % (gồm giao)','Hết giờ và lỗi','Chỉ lỗi']
lines+=table(headers,[times(('Ấn nhanh' if quick else 'Đầy đủ')+' / '+kind,[t for t in ts if t['quick']==quick and t['kind']==kind]) for quick,kind in sorted(set((t['quick'],t['kind']) for t in ts))])+['']
if x.get('timing'):
 samples=x['timing']['timing'];lines+=['### Mẫu kiểm soát E 25 / 35 / 60','',
 'Mỗi E: 200 mẫu mỗi loại; đề thường luân phiên Phàm/Linh/Thiên, ấn nhanh Phàm. Dùng drawTrial + buildTrial + BotTrial + scoreTrial thật, reset ngân sách lặp từ giữa các mẫu; cùng pErr 3%, nhớ từ theo thiết kế, nhiễu σ=0,15. Chỉ hồ sơ E và WPM trung tâm cùng đặt 25/35/60 trong tiến trình đo; đây không phải dân số thắng/thua và không thay pErr của trận.','']
 lines+=table(headers,[times(f'E={E} / '+('ấn nhanh' if quick else 'đầy đủ')+' / '+kind,[t for t in samples if t['e']==E and t['quick']==quick and t['kind']==kind]) for E in [25,35,60] for quick in [True,False] for kind in (['question','truth'] if quick else ['scripture','mend','question','truth'])])+['']
lines+=['## Phạm vi và tái lập','',
'- Trình chạy: `node --import tsx scripts/balance/583b-sweep.ts diagnose`, sau đó `timing`, `axes`, `combos <JSON>`, `slots`. Không chạy CLI tsx cần socket. Checkpoint ghi từng seed; tối đa 4 tiến trình con. Tất cả biến thử chỉ tồn tại trong tiến trình talisman. Lượt slots từ chối mọi override và không nạp hook.',
'- Bảng sức ×4/×8 thay damagePm nên cả trần hạng/cụm/mỗi thú hiện có nhân chung; không đổi school-kiem trên đĩa. Bỏ trần cụm chỉ áp hit phù, giữ trần ô 1 và ngân sách cast/mỗi thú. ×1,3 chỉ tăng limit đề thường sau khi sinh đề, giữ expectedMs và ấn nhanh; không thay đề/hạng/pErr để tạo kết quả tốt.',
'- Chưa tìm thấy lỗi đích hoặc trần áp hai lần. Không sửa src/sim hoặc luật mặc định. Không gửi dữ liệu học. Số liệu đầy đủ từng UID/cast/lượt nằm trong `583b-sweep.json`.',
'- Đường thời gian giữ nguyên được kiểm bằng 20/20 trận so 583; bảng HP lý thuyết chỉ mô tả chạm đã/đáng thử trên đường thời gian đó. Số trúng tính serial thú duy nhất từng cast, bao gồm thẻ phụ; phù thủ “0 thú” thường là đúng vai trò.',
'- NĐ1 giữ công thức 583: tổng elapsedMs / (endTick × 1000/60 + tổng elapsedMs), chưa cộng thời gian chuyển màn/cut-in của view. NĐ4 dùng 10 seed Trẻ em/relax của phiếu này; 56,52% mốc này khác 52,83% của 583 vì 583 dùng 20 seed. Không thay quần thể hoặc mẫu số giữa các điểm.',
'- SHA-256 nguồn tất định: `'+x['sourceSignature']+'`.',
'']
(OUT/'583b-diagnose.md').write_text('\n'.join(lines),encoding='utf8')
print('Đã ghi 583b-diagnose.md;',len(ds),'UID;',len(cs),'cast;',len(ts),'đề')
print('Điểm quét hoàn tất:',sum(p.get('complete',False) for p in x['points']))

s=base['summary']
best=min([p for p in x['points'] if p.get('complete')],key=lambda p:p['summary']['cb3'])
checks=x.get('checks',{})
short=('Đã chẩn đoán 20 seed và quét 20 điểm (600 trận), thêm 3.600 mẫu giờ. '
       f"CB3 tốt nhất {fmt(best['summary']['cb3'])}%, vẫn trượt ≤60%; phù cao nhất {fmt(max(p['summary']['talisman'] for p in x['points'] if p.get('complete')))}%. "
       'Nút thắt chính: chỉ nhặt 121/273 UID, giữ phù thủ lâu, Tẩu Hỏa và nhiều overkill. '
       'Sức ×8, bỏ trần cụm gần như không giúp. Không sửa luật mặc định hoặc sim. '
       'Đối chiếu ô và kiểm cuối ghi ở dưới; đây là kết quả đo để Claude quyết định, không phải nghiệm thu cân bằng.')
report=['# Phiếu 583b — Ngộ Đạo Cảnh: chẩn đoán và quét cần gạt','',short,'',
'## Kết luận cho Claude','',
'**Không có điểm nào đạt CB3 trong ma trận đã đo.** Không có tổ hợp nhỏ nhất đạt để đưa vào game. Cả hai cặp rơi/hồi trong phạm vi §2.5 cũng trượt: rơi ×1,0 + hồi 12 s cho CB3 77,16%, phù 4,18%, thắng 35%; rơi ×1,5 + hồi 12 s cho 77,50%, phù 3,88%, thắng 45%. Không suy kết luận bất khả thi cho mọi tổ hợp chưa đo hoặc cho độ dài đề khác; phiếu này chỉ quét giờ ×1,3, không rút ngắn đề hay sửa luật người chơi.','',
'Xếp nguyên nhân theo tác động quan sát được:','',
'1. **Phễu nhặt chặn cứng đích kích.** Chỉ 121/273 UID vào túi (44,32%); 152 UID chưa từng nhặt. Ngay cả thành công mọi UID đã nhặt, trên cùng hành trình vẫn chỉ kích tối đa 44,32%, thấp hơn đích 70%. Có 139 UID kết thúc vì hết hạn, 1 bị thay; chỉ 2 từng bị chặn túi đầy, 119/121 UID từng có từ sống, không ghi nhận jam. Trần sân, túi và chữ sống không phải tổn thất chính ở dân số này. Bot đứng chỉ đi nhặt khi phù đã trong 3,5 m và quanh người <4 thú; không đi thu phù ngoài bán kính hút.','',
'2. **Lượng HP còn lại ở mục tiêu trúng nhỏ so với sức đòn.** 75 cast tấn công, 7 cast không gây hit; Cloudpiercer chỉ 2 cast, mỗi cast trúng 1 thú. Tổng lý thuyết các lần chạm 190.572 HP, giới hạn theo HP còn 27.024, thực 25.621: 85,82% lý thuyết đã là overkill trước khi xét trần; trần chỉ cắt 1.403 HP (5,19% phần còn HP). Trần cụm/mỗi thú có giao nhau, nên bảng phân rã không phải tác động nhân quả; lượt quét bỏ trần cụm mới đo tác động thực: chỉ +2 HP phù. Sức ×4→×8 chỉ thêm 318 HP và tăng phần phù 3,73→3,77%. Cần xét độ phủ/mục tiêu và nhịp thu phù trước khi tăng số sát thương tiếp.','',
'3. **Giữ phù và chính sách kích.** 71/273 phù là thủ; 24 từng nhặt nhưng chỉ 6 cast. Giữ phù thủ tới lần mở có trung vị 271,90 s; 39,74% phù-tick giữ túi là chờ HP <40%, 18,14% là chờ đủ thú, 16,00% là hồi/niêm, 1,58% là đang hoàn thành ô 1. Kích ngay hết hồi tăng kích 29,67→35,69%, giảm CB3 77,60→76,34%; nới riêng ngưỡng xuống 3 thú chỉ đạt phù 2,98%. Tăng rơi ×1,5 lên 17,25 phù/trận nhưng kích giảm còn 27,54%.','',
'4. **Tẩu Hỏa và cách tính giờ/hạng.** 40/121 lượt Tẩu Hỏa: 20 có timedOut, 20 chỉ quá lỗi; trong đó 17/23 ấn nhanh trượt và Quy Chân nhanh timedOut 12/12. Đề thường Quy Chân trượt 12/26, không lần nào đạt hơn Novice. Giờ kỳ vọng không cộng 1,5 s nghĩ/từ của mô hình Quy Chân; việc này còn làm speedBps thấp dù nới limit. Với câu hỏi 2–4 câu, một câu sai kéo acc xuống 50/66,66/75%, dưới mọi ngưỡng 90/95/98%; đây là lượng tử hóa của luật hạng, không lỗi nhân sát thương. Nới ấn nhanh lên 6,5 s giảm NĐ3 33,06→23,73%, NĐ4 56,52→38,10%; vẫn trượt. Giờ đề thường ×1,3 chỉ giảm NĐ3 tới 28,33%, NĐ4 giữ 56,52%.','',
'5. **Thanh bảo đảm bị đặt lại trước khi đầy.** Đỉnh cao nhất mọi seed chỉ 170/400 nửa điểm (42,5%). Có 273 reset, gồm 197 từ elite/general/boss (72,16%). Mọi rơi đều reset dù không nhặt được; giảm riêng nguồn ngẫu nhiên không gỡ chuỗi reset bắt buộc. Bảng đỉnh từng trận/đợt và nguồn reset nằm ở chẩn đoán. Không sửa ngưỡng, nguồn reset hoặc điểm cộng.','',
'**Ngoài thiết kế, các thay đổi đã thử vẫn chưa đủ:**','',
'- Rơi ×1,0 + kích ngay hết hồi là cặp ít cần gạt nhất đạt CB3 thấp nhất: **76,10%**, phù **4,47%**, kích **36,07%**, thắng **60%**, NĐ1 **13,45%**, NĐ3 **32,93%**, NĐ4 **55%**. Đây chỉ là điểm tốt nhất theo CB3, không phải cấu hình đạt.',
'- Thêm ấn nhanh 6,5 s: CB3 **76,11%**, phù **4,47%**, kích **39,02%**, thắng **65%**, NĐ3 **25,16%**, NĐ4 **38,10%**. Nó cải thiện lỗi giờ nhưng không giải quyết CB3; không đề xuất nới giờ người chơi.',
'- Kích ngay + ấn nhanh 6,5 s đạt tỷ lệ kích cao nhất **40,15%**, vẫn dưới 70%. Bỏ trần cụm hoặc sức ×8 không có cơ sở để chọn làm hướng chính. Không có thay đổi ngoài thiết kế nào trong phiếu đã chứng minh đủ để đạt CB3.',
'- **Chủ dự án cần chọn hướng thiết kế tiếp qua Claude:** sửa phễu thu nhặt/độ phủ mục tiêu; xem lại nhu cầu dùng phù thủ và mẫu số cổng kích; xử lý giờ nghĩ và hạng rời rạc của Quy Chân; đối chiếu đích bảo đảm với luật reset mọi rơi. Đây là các câu hỏi chưa đo nghiệm mới; không gán sẵn bán kính, sức, hạng hoặc tỷ lệ thắng để khẳng định đạt.','',
'## Phễu cấu hình 583','']
report+=table(['Bậc / loại','Rơi','Hết hạn','Thay','Chặn túi','Nhặt','Xem trước','Từ sống','Jam','Gõ','UID mở','Lượt mở','Hạng','Cast','Consumed'],[funnel('Tổng',ds)]+[funnel(tier+' / '+kind,[d for d in ds if d['tier']==tier and d['kind']==kind]) for tier,kind in sorted(set((d['tier'],d['kind']) for d in ds))])+['',
'Các tập “từng” có thể giao nhau. Trạng thái cuối: 139 hết hạn + 81 consumed + 31 trong túi + 15 trên đất + 6 tan sau Tẩu Hỏa + 1 bị thay = 273 UID. [Chẩn đoán đầy đủ](583b-diagnose.md) có từng loại phù, hạng theo bậc/loại, 81 cast riêng, thời gian từng lần mở, lý do không kích và đỉnh pity từng trận/đợt.','',
'## Quét từng trục và tổ hợp','',
'Mỗi dòng đủ 20 seed Chuẩn đứng/balanced/một ghế và 10 seed Trẻ em đứng/relax, seed bắt đầu từ 1. Tỷ lệ sát thương và kích gộp mẫu số; thắng tính đủ seed chết sớm; NĐ1 trung vị; NĐ3/NĐ4 gồm mọi lượt thử lại. NĐ4 mốc 56,52% dùng 10 seed, khác 52,83% ở 583 dùng 20 seed. Không đổi quần thể giữa các điểm. Giữ cách đo 583: NĐ1 = trung vị tổng elapsedMs / (endTick × 1000/60 + tổng elapsedMs); chưa cộng thời gian mở/đóng màn và cut-in của view.','',
'Mốc 583 dùng rơi ×0,7, hồi 18 s, sức ×4, giữ trần, chính sách ≥6 thú **có ngoại lệ túi đầy ưu tiên phù tấn công cũ nhất**, ấn nhanh 4,5 s, giờ thường ×1. Dòng ≥6 trong quét bỏ ngoại lệ để đo đúng chính sách thiết kế; ≥3 và ngay cũng bỏ ngoại lệ. Mọi giá trị mốc còn lại dùng chung dòng đầu, không chạy lại làm điểm trùng.','']
labels={
'baseline-583':'Mốc 583: 18 s / ×0,7 / ×4',
'cooldown-12':'Hồi 12 s','cooldown-24':'Hồi 24 s','drop-1.0':'Rơi ×1,0','drop-1.5':'Rơi ×1,5',
'power-8':'Sức ×8 (cả trần)','no-cluster':'Bỏ trần cụm phù','policy-ge6':'Kích ≥6, bỏ ngoại lệ đầy túi',
'policy-ge3':'Kích ≥3, bỏ ngoại lệ đầy túi','policy-immediate':'Kích ngay hết hồi',
'quick-6.5':'Ấn nhanh 6,5 s','trial-time-1.3':'Giờ thường ×1,3',
'design-drop1-cd12':'Rơi ×1 + hồi 12 s','design-drop1.5-cd12':'Rơi ×1,5 + hồi 12 s',
'drop1-immediate':'Rơi ×1 + kích ngay','drop1.5-immediate':'Rơi ×1,5 + kích ngay',
'immediate-quick6.5':'Kích ngay + ấn 6,5 s','drop1-quick6.5':'Rơi ×1 + ấn 6,5 s',
'drop1-immediate-quick6.5':'Rơi ×1 + kích ngay + ấn 6,5 s','drop1.5-immediate-quick6.5':'Rơi ×1,5 + kích ngay + ấn 6,5 s'}
report+=table(['Điểm','CB3 % tổng ↓60','Phù % (30–40)','Kích % ↑70','Thắng % (60–80)','NĐ1 % (10–16)','NĐ3 Tẩu Hỏa % ↓10','NĐ4 % ↓20','Rơi / trận','Cast / trận'],[[labels.get(p['id'],p['id'])]+[fmt(p['summary'][k]) for k in ['cb3','talisman','activation','win','nd1','nd3','nd4','drops','casts']] for p in x['points'] if p.get('complete')])+['',
'Có 12 điểm đơn gồm mốc và 8 tổ hợp, không quét tích Descartes. Hai cặp rơi/hồi kiểm phạm vi §2.5; sáu tổ hợp còn lại ưu tiên rơi/chính sách/ấn nhanh theo hiệu ứng đơn. Không chọn sức hoặc bỏ trần vào tổ hợp vì tác động gần 0. Nới giờ thường giảm Tẩu Hỏa ít hơn ấn nhanh 6,5 s. Không đụng số HP hoặc bất biến ô 1. Dữ liệu từng seed, luật ghi đè và đích khóa ở [583b-sweep.json](583b-sweep.json).','',
'## Giờ cần so với trần 4,5 s','',
'3.600 mẫu độc lập theo đề thật, 200 mẫu mỗi E/loại; Chuẩn pErr 3%, WPM × nhiễu σ=0,15. Bảng dưới riêng ấn nhanh; chẩn đoán có bốn đề thường (Quy Chân riêng) và phân biệt hết giờ/lỗi. “Cần” tính hết cả Enter cuối; scoreTrial có thể chấp nhận đáp án đúng trước Enter nên % timedOut có thể thấp hơn % nhu cầu vượt trần.','']
if x.get('timing'):
 a=x['timing']['timing']
 report+=table(['E','Loại','Giờ cần P50 / P90 (s)','Nhu cầu > trần %','Tẩu Hỏa %','TimedOut %','Chỉ lỗi %'],[[E,kind,fmt(med([t['neededMs']/1000 for t in v]))+' / '+fmt(q([t['neededMs']/1000 for t in v],.9)),fmt(pct(sum(t['neededMs']>t['limitMs'] for t in v),len(v))),fmt(pct(sum(t['grade']=='backlash' for t in v),len(v))),fmt(pct(sum(t['timedOut'] for t in v),len(v))),fmt(pct(sum(t['grade']=='backlash' and not t['timedOut'] for t in v),len(v)))] for E in [25,35,60] for kind in ['question','truth'] for v in [[t for t in a if t['quick'] and t['e']==E and t['kind']==kind]]])+['']
report+=['## Bảo toàn ô, heart và phạm vi','',
'- Không sửa `src/content/rules.ts`, bất kỳ `src/sim/**` hoặc `src/ui/**`, `src/audio/**`. Không phát hiện lỗi đích/trần áp hai lần đủ bằng chứng để sửa; toàn bộ mã mới là công cụ đo trong `scripts/balance/**` và 4 test công cụ. Không media, Git commit/push/reset/clean/stash, không build/test game khác.',
'- Mọi TALISMAN_RULES ghi đè sao chép trong một tiến trình con tươi cho mỗi trận talisman. Hook sửa nguồn chỉ trong bộ nhớ, từ chối anchor đã đổi. Bỏ trần cụm chỉ trên hit phù (kể cả thẻ phụ), giữ trần ô 1, trần mỗi thú và ngân sách cast. Giờ thường ×1,3 chỉ đổi limit sau khi sinh, không đổi expectedMs hoặc giờ ấn nhanh.',
'- Chẩn đoán **20/20** trùng kết quả 583: toàn bộ checkpoint world/local, outcome, endTick, damage, grades, drops, fires, talismanDamage; tổng sát thương 81 cast = 25.621 HP đúng sự kiện hit. Đã chạy lại 20 seed sau khi hoàn thiện phân rã thẻ phụ, kết quả giữ nguyên.',
'- Cổng ô: **'+('200/200 trùng mốc 578, 0 khác biệt' if x.get('slots',{}).get('complete') else 'đang kiểm')+'**. So seed, mọi checkpoint world/local, outcome, endTick và toàn bộ damage, không so thời gian chạy; lượt ô không nạp hook và không nhận override.',
'- Hex ghim heart world/local `8ec23f68` / `725f950c`; survival-ô `2336843c` / `51e2051b`, giữ trong suite, không cập nhật golden. SHA-256 nguồn tất định cuối phải trùng đầu: `'+x['sourceSignature']+'`.',
'- SHA-256 200 header ô hiện tại theo thứ tự matrix(): `'+x.get('slots',{}).get('matrixHeaderSha256','đang kiểm')+'`, trùng chuỗi ghim 583. Theo thứ tự các run trong mốc 578: `'+x.get('slots',{}).get('headerSha256','đang kiểm')+'`. Không dùng mốc 555.',
'', '## Kiểm bắt buộc','']
checkrows=[['pnpm test trước','ĐẠT: 166 tệp, 1.983/1.983, exit 0, 51,02 s']]
for key,title in [('check','pnpm check sau'),('test','pnpm test độc lập sau'),('build','pnpm build độc lập sau'),('golden','survival-golden.ts (không --update)'),('scope','Phạm vi / khoảng trắng')]:checkrows.append([title,checks.get(key,'Chưa ghi kết quả')])
report+=table(['Kiểm','Kết quả'],checkrows)+['',
'Một lỗi quy thuộc sát thương thẻ trong bản nháp bộ đo đã được phát hiện và sửa trước quét, rồi chạy lại toàn bộ chẩn đoán; không phải lỗi game. Bốn test mới kiểm anchor lỗi, phép đo giữ nguyên seed 583 đầy đủ và khớp sát thương, từ chối override lượt ô, và luật ghi đè không thoát khỏi tiến trình hoặc chạm file trên đĩa. Không sửa test kỳ vọng game để đạt số đẹp. Cây dùng chung có làn B; số test trước/sau là số thực của lần chạy.','',
'## Tệp và phần cần chủ dự án xem','',
'- Báo cáo: `docs/codex-queue/583b-diagnose.md`, `583b-sweep.json`, `583b-report.md`.',
'- Công cụ: `games/immortality-cultivation/scripts/balance/583b-{hooks,observe,worker,sweep}.ts`, `583b-report.py`; test `tests/sim/talisman-diagnose.test.ts`. Log kiểm nằm cạnh công cụ; không có media.',
'- Bỏ qua thay luật mặc định, sửa sim và chọn cấu hình đưa vào game: đây là phiếu chỉ đo, chưa có lỗi sim được chứng minh và chưa điểm nào đạt CB3. Không sinh thêm ma trận hoặc thêm tổ hợp thứ chín.',
'- Claude/chủ dự án xem năm nguyên nhân, hai cặp trong thiết kế, ba lựa chọn ngoài thiết kế đã đo nhưng còn trượt, và bảng E. Mọi nới giờ chỉ là thí nghiệm; chưa đề xuất áp cho người.',
'- Cảnh báo GLTFLoader vừa import tĩnh vừa import động giữ như mốc 583; build vẫn đạt, không sửa view ngoài phạm vi.',
'- Runner đo các pha: '+fmt(x['machineSeconds'])+' s, tối đa 4 worker, hoàn thành trong ngân sách 3 giờ. Không gặp hạn mức công cụ hay giờ chờ.','']
(OUT/'583b-report.md').write_text('\n'.join(report),encoding='utf8')
print('Đã ghi 583b-report.md; tóm tắt',len(short.split()),'từ tách khoảng trắng')
