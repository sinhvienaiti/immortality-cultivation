import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { SOUNDS, backlogMajor, BACKLOG_SOUNDS, BACKLOG_WIRING } from '../../src/audio/catalog';
const out='/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-04/tu-tien/audio-wiring';
const hooks=readFileSync('src/audio/hooks.ts','utf8');
const aliases=Object.fromEntries([...hooks.slice(hooks.indexOf('const LEGACY_RECORDINGS'),hooks.indexOf('/** The sound id')).matchAll(/"([^"]+)": "([^"]+)"/g)].map(m=>[m[1],m[2]]));
const sources=JSON.parse(readFileSync('public/assets/immortality-cultivation/audio/sfx/backlog/SOURCES.json','utf8')).events;
const rows=['# Kiểm kê âm xa78 — 04/12/2026','', 'Nguồn: catalog, hooks, SOURCES và tệp thật trên đĩa. T là bậc vai trò; gain không phải số đo LUFS mới. NOT LISTENED. Các id legacy còn silent có thể đã được bộ phát đổi sang cue thật; không đếm chúng là âm bị mất.','', '| Sự kiện / cue | Tệp nguồn runtime | T | Trạng thái |','|---|---|---|---|'];
for(const card of SOUNDS){
 const wiring=BACKLOG_WIRING[card.id], alias=aliases[card.id];
 if(!card.silent&&!wiring)continue;
 const source=wiring?card:BACKLOG_SOUNDS.find(c=>c.id===alias);
 let state=wiring?'Đã nối xa78; đúng hook hiện có':alias?'Đã nối xa25 qua alias':card.id.startsWith('kiem-')?'Còn im; có nguyên liệu kiếm trong components':card.id.startsWith('tho-')?'Chờ hệ Thổ và emitter tương ứng':card.id.startsWith('tt-')?'Legacy; Tĩnh Tu dùng meditation.ts (xa26)':card.id==='tide-swarm'?'Chờ bộ quản lý mật độ và vòng đời nền':'Chờ nối đúng nguồn';
 const files=source?.files??[];
 for(const file of files)if(!existsSync('public'+file))throw Error('Missing '+file);
 rows.push(`| \`${card.id}\` | ${files.map(f=>'\`'+f.replace('/assets/immortality-cultivation/audio/sfx/','')+'\`').join(', ')||'Xem components/ và thư viện Firefly; chưa gán pool'} | ${wiring?'T'+wiring.tier:'Chưa gán mới'} | ${state} |`);
}
rows.push('','## Thư viện xa25 có sẵn và trạng thái emitter','','| Sự kiện | Tệp nguồn | T | Trạng thái |','|---|---|---|---|');
for(const c of BACKLOG_SOUNDS){
 const target=sources[c.id]?.target;
 let state=hooks.includes('\"'+c.id+'\"')||hooks.includes('\"'+c.id.replace(/^foe-/, '')+'\"')||/^foe-(wolf|ape|boar|crow|rat)-(spawn|hurt|hurt-heavy|death)$/.test(c.id)?'Đã có nhánh hook/alias xa25':'Thành phần dự trữ; chưa có hành vi riêng phát cue này';
 if(/^foe-(elite-(wolf|crow|boar|ape|rat)-roar|captain-(wolf|crow|boar|ape|rat)-call|telegraph-(circle|cone|line)|strike-(circle|cone|line)|rat-gnaw)$/.test(c.id))state='Đã nối xa25 qua nhánh động spawn/telegraph/hero-strike';
 if(c.id.startsWith('trib-'))state='Chờ hệ Thiên Kiếp; không có SimEvent tương ứng';
 else if(c.id.startsWith('meditation-'))state='Đã nối xa26; vòng đời phiên Tĩnh Tu';
 else if(/loop|footstep|breath|regen/.test(c.id))state='Chờ vòng đời/nhịp tiếp đất tương ứng; không phát một loop như one-shot';
 else if(c.id.startsWith('reward-')&&!['reward-linh-sa-burst','reward-linh-sa-pickup','reward-tally-total','reward-star-award'].includes(c.id))state='Chờ emitter nhận thưởng riêng; chưa có vật phẩm/animation tally tương ứng';
 else if(c.id==='reward-star-award')state='Đã nối xa78 cùng sự kiện victory có sao';
 else if(c.id.startsWith('ui-'))state='Đã nối xa25/xa26';
 rows.push(`| \`${c.id}\` | ${c.files!.map(f=>'\`'+f.split('/').pop()+'\`').join(', ')} | ${backlogMajor(c.id)?'T5–T6':c.bus==='ui'?'T1':/^foe-(boss|elite|captain)/.test(c.id)?'T3–T5':'T2–T3'}; nguồn ${target??'?'} LUFS-M | ${state} |`);
}
rows.push('','## Cần tạo / chờ Claude','','| Thành phần | Trạng thái | Mô tả Firefly |','|---|---|---|','| Cánh bướm | Cần tạo; không nối mới | Cánh mỏng phẩy nhẹ, khô, thân mảnh, đuôi 100–180 ms; 3–4 biến thể. Giữ lớp lấp lánh riêng. |','| Nhạc nền nhiều lớp | Chưa có bộ nhạc được xác nhận trong backlog | Bốn lớp cùng hòa âm và nhịp cho giữ ải; chuyển cường độ theo trận. Phiếu tạo nhạc riêng. |','', 'Thiên Kiếp, lõi thú, đan, đạo quả và loop đã có tệp: cần emitter/hệ thống, không đưa vào lô tạo âm. Không thay tiếng cánh bướm bằng âm tổng hợp.');
writeFileSync(out+'/TABLE.md',rows.join('\n')+'\n');
