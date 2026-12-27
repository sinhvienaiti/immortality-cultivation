/** node --import tsx scripts/balance/run-events-report.mjs */
import assert from 'node:assert/strict'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {ENCOUNTERS, eventPlan} from '../../src/content/data/run-events.ts'

const directory = '../../../typing-game-review/captures/tu-tien/xg04/'
const bots = {novice:25,standard:35,fast:70}
const names = {
  merchant:'Thương nhân', treasure:'Thú báu', moon:'Trăng máu', seal:'Từ bị phong ấn', strays:'Bầy lạc đàn',
  fog:'Sương mù', spirit:'Linh thú', duel:'Thách đấu', rain:'Mưa linh khí', echo:'Tiếng vọng'
}
const plans = [null]
for (let seed = 1; seed <= 220; seed++) plans.push(eventPlan(seed,plans.at(-1)?.ids))
const key = r => r.bot+'-'+r.seed
function read(policy) {
  const rows = [0,1].flatMap(i => readFileSync(directory+policy+'-'+i+'.jsonl','utf8').trim().split('\n').map(JSON.parse))
  const expected = policy==='feel'?20:200
  assert.equal(rows.length,3*expected)
  assert.equal(new Set(rows.map(key)).size, rows.length)
  for (const r of rows) {
    const first = policy==='feel'?201:1
    assert(r.seed >= first && r.seed < first+expected && r.bot in bots && typeof r.win === 'boolean')
    assert(r.tick>0 && r.tick<=13*60*60 && r.hash.tick===r.tick && r.hash.world && r.hash.local)
    if (policy==='off') continue
    assert.equal(r.revision,2)
    assert.deepEqual(r.plan,plans[r.seed])
    assert(!r.rejected['run-event:event-choice'],key(r))
    assert.equal(r.events.length,new Set(r.events.map(e=>e.id)).size)
    assert.deepEqual(r.events.map(e=>e.id),r.plan.ids,key(r))
    for (const e of r.events) {
      const index = r.plan.ids.indexOf(e.id)
      assert(index>=0 && r.plan.waves[index]===e.wave)
      if (policy==='pass' || (policy==='first' && index===1)) {
        assert(!e.accepted && !e.gold && !e.qiPm && !e.bought)
      } else if (policy!=='play') assert.notEqual(e.status,'passed')
      if (e.id==='fog' && e.status==='won') assert(e.gold>=ENCOUNTERS.fog.gold)
    }
  }
  return rows
}
const paired = process.argv.includes('--paired')
const policies = ['off','play','take','pass','feel']
if (paired) policies.push('first')
const data = Object.fromEntries(policies.map(policy=>[policy,read(policy)]))
const number = x => x.toFixed(2).replace('.',',')
const pct = (n,d) => d ? number(n*100/d)+'%' : '—'
const wins = rows => rows.filter(r=>r.win).length
const rowsFor = (policy,bot) => data[policy].filter(r=>!bot || r.bot===bot)
const summary = ['# xg04 · Đo Sinh tồn, 26/12/2026','',
  (paired ? 'Năm' : 'Bốn') + ' nhánh, mỗi nhánh 200 hạt × 3 tốc độ. Cùng hạt 1–200, sân mở, đứng tại chỗ, Cân bằng, bốn chiêu mặc định, Lotus, tắt feel. Nhánh bật chọn theo tình thế. Hai nhánh đối chứng nhận hết hoặc bỏ hết cả hai đề nghị. Đơn vị chênh lệch là điểm phần trăm (đpt).','',
  '| Từ/phút | Tắt | Bật | Bật − tắt | Nhận hết | Bỏ hết | Nhận − bỏ | Qua cả hai ngưỡng |',
  '|---:|---:|---:|---:|---:|---:|---:|---|']
let pass = true
for (const [bot,wpm] of Object.entries(bots)) {
  const [off,play,take,skip] = ['off','play','take','pass'].map(p=>wins(rowsFor(p,bot)))
  const ok = Math.max(Math.abs(play-off),Math.abs(take-skip))<=8
  pass &&= ok
  const show = n => n+'/200 ('+pct(n,200)+')'
  summary.push('| '+[wpm,show(off),show(play),number((play-off)/2),show(take),show(skip),number((take-skip)/2),ok?'Đạt':'Chưa đạt'].join(' | ')+' |')
}
summary.push('', 'Để kiểm tra kẹt, chạy thêm hạt 201–220 với feel=2 và nhận hết. Tất cả 60 trận kết thúc trước giới hạn 13 phút.','',
  '| Từ/phút | Thắng với feel=2 | Dài nhất (giây) |','|---:|---:|---:|')
for (const [bot,wpm] of Object.entries(bots)) {
  const rs = rowsFor('feel',bot)
  summary.push('| '+[wpm,wins(rs)+'/20',number(Math.max(...rs.map(r=>r.tick))/60)].join(' | ')+' |')
}
summary.push('','## Kết quả đổi chiều khi bật biến cố','',
  'So từng trận theo hạt và tốc độ. Hai cột giữa so chọn theo tình thế với tắt. Cột cuối so bỏ hết với tắt để kiểm tra việc chỉ đưa ra lời mời có ảnh hưởng đến trận hay không. Băm thế giới khi bật có thêm trạng thái biến cố, nên ở đây đối chiếu băm cục bộ cùng tick kết thúc và kết quả.','',
  '| Từ/phút | Thua thành thắng | Thắng thành thua | Bỏ hết khớp tắt |',
  '|---:|---:|---:|---:|')
const offByKey = new Map(data.off.map(r=>[key(r),r]))
for (const [bot,wpm] of Object.entries(bots)) {
  const play = rowsFor('play',bot)
  const gain = play.filter(r => r.win && !offByKey.get(key(r)).win).length
  const loss = play.filter(r => !r.win && offByKey.get(key(r)).win).length
  const same = rowsFor('pass',bot).filter(r => {
    const ref = offByKey.get(key(r))
    return r.tick===ref.tick && r.win===ref.win && r.hash.local===ref.hash.local
  }).length
  assert.equal(same,200,'pass/off '+bot)
  summary.push('| '+[wpm,gain,loss,same+'/200'].join(' | ')+' |')
}
summary.push('','## Kết quả theo biến cố','',
  'Mỗi mẫu là một lần hiện đề nghị. Nhận tính khi thử thách bắt đầu hoặc mua được thẻ, chia cho số lần hiện. Nếu mục tiêu đã chết và hết hạn chờ, lời mời tính là hết hạn dù bot đã bấm nhận. Qua thử thách, thắng trận và thưởng trung bình tính trên lần nhận, kể cả thất bại. Tiền ghi chênh lệch trực tiếp, không cộng lợi tức của thẻ. Mưa tính Chân Nguyên thực nạp, bỏ phần tràn. Cột thẻ ghi số món mua thành công. Thắng khi bỏ chỉ tính các lượt chủ động từ chối.','')
for (const policy of ['play','take','pass']) {
  const rs = data[policy]
  summary.push('### '+({play:'Chọn theo tình thế',take:'Luôn nhận',pass:'Luôn từ chối'})[policy], '',
    'Số trận hiện đủ hai đề nghị là '+rs.filter(r=>r.events.length===2).length+'/600. Có '+rs.flatMap(r=>r.events).filter(e=>e.status==='expired').length+' lần hết hạn chờ.','',
    '| Từ/phút | Biến cố | Hiện / đã xếp | Nhận | Qua thử thách | Thắng khi nhận | Vàng TB | Khí TB | Thẻ | Thắng khi bỏ |',
    '|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|')
  for (const bot of [null,...Object.keys(bots)]) for (const id of Object.keys(ENCOUNTERS)) {
    const assigned = rowsFor(policy,bot).filter(r=>r.plan.ids.includes(id))
    const offers = assigned.flatMap(r=>r.events.filter(e=>e.id===id).map(e=>({...e,win:r.win})))
    const taken = offers.filter(e=>e.accepted)
    const skipped = offers.filter(e=>e.status==='passed')
    const n = taken.length
    const avg = f => n?number(taken.reduce((sum,e)=>sum+f(e),0)/n):'—'
    summary.push('| '+[bots[bot]??'Chung',names[id],offers.length+'/'+assigned.length,n+' ('+pct(n,offers.length)+')',
      pct(taken.filter(e=>e.status==='won').length,n),pct(wins(taken),n),avg(e=>e.gold),avg(e=>e.qiPm/1000),taken.filter(e=>e.bought).length,pct(wins(skipped),skipped.length)].join(' | ')+' |')
  }
  summary.push('')
}
if (paired) {
  const byKey = p => new Map(data[p].map(r => [key(r),r]))
  const accept = byKey('take'), decline = byKey('pass')
  summary.push('## Đổi đúng một lựa chọn trên cùng hạt','',
    'Nhánh thứ năm chỉ nhận đề nghị đầu. Để đo biến cố đầu, so nhánh này với bỏ cả hai. Để đo biến cố sau, so nhận cả hai với nhánh này. Lựa chọn còn lại giữ nguyên ở từng cặp. Mỗi ô ghi số trận thắng trên toàn bộ hạt đã xếp mã đó, kể cả nếu mục tiêu mất trước lúc nhận. Δ tính bằng điểm phần trăm.','',
    '| Biến cố | Hạt mỗi mức | 25 nhận / bỏ | Δ 25 | 35 nhận / bỏ | Δ 35 | 70 nhận / bỏ | Δ 70 | Cùng phía hơn 4 ở cả ba mức |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---|')
  for (const id of Object.keys(ENCOUNTERS)) {
    const cells = [], diffs = []
    let count
    for (const bot of Object.keys(bots)) {
      const assigned = rowsFor('first',bot).filter(r => r.plan.ids.includes(id))
      count = assigned.length
      const yes = wins(assigned.map(r => r.plan.ids[0]===id ? r : accept.get(key(r))))
      const no = wins(assigned.map(r => r.plan.ids[0]===id ? decline.get(key(r)) : r))
      const delta = (yes-no)*100/count
      diffs.push(delta)
      cells.push(yes+' / '+no, number(delta))
    }
    const excess = diffs.every(d=>d>4) || diffs.every(d=>d< -4)
    pass &&= !excess
    summary.push('| '+[names[id],count,...cells,excess?'Có':'Không'].join(' | ')+' |')
  }
  summary.push('')
}
summary.push('## So sánh hai cách chọn theo các hạt có cùng mã','',
  'Chia theo cặp đã xếp trước trận để tránh loại trận thua sớm. Một trận có hai mã nên xuất hiện ở hai dòng. Chênh lệch của từng nhóm nhỏ có thể chịu ảnh hưởng của mã còn lại. Cột cuối kiểm tra có cùng một phía dẫn trên 4 đpt ở cả ba tốc độ hay không.','',
  '| Biến cố | Hạt mỗi mức | 25 nhận / bỏ | Δ 25 | 35 nhận / bỏ | Δ 35 | 70 nhận / bỏ | Δ 70 | Cùng vượt |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---|')
for (const id of Object.keys(ENCOUNTERS)) {
  const diffs=[], cells = []
  let count=0
  for (const bot of Object.keys(bots)) {
    const [a,b] = ['take','pass'].map(p=>rowsFor(p,bot).filter(r=>r.plan.ids.includes(id)))
    count=a.length
    const delta=100*(wins(a)-wins(b))/count
    diffs.push(delta)
    cells.push(wins(a)+' / '+wins(b),number(delta))
  }
  const excess=diffs.every(d=>d>4)||diffs.every(d=>d< -4)
  pass &&= !excess
  summary.push('| '+[names[id],count,...cells,excess?'Có':'Không'].join(' | ')+' |')
}
summary.push('','Mỗi tệp JSONL giữ kết quả theo hạt, mã đã xếp, kết quả từng biến cố và băm cuối trận. Hai tệp mỗi nhánh chia hạt lẻ và chẵn.','')
const output = directory+'bang.md'
const content = summary.join('\n')
if (existsSync(output)) assert.equal(readFileSync(output,'utf8')===content,true,'Bảng đã có khác kết quả mới. Giữ nguyên tệp cũ.')
else writeFileSync(output,content,{flag:'wx'})
console.log(summary.slice(0,16).join('\n'))
if (!pass) process.exitCode=1
