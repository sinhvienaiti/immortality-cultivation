import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const out='/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-05/tu-tien/load-time';
const before=JSON.parse(await readFile(join(out,'before.json'),'utf8'));
const after=JSON.parse(await readFile(join(out,'after.json'),'utf8'));
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const metrics={prepMs:'Tới chuẩn bị tương tác (ms)',entryMs:'Enter → frame wave đầu (ms)',totalMs:'Tổng tới wave, bỏ thời gian chụp/chờ nhập (ms)',bytes:'Byte truyền tài nguyên (không gồm HTML)',requests:'Request tài nguyên (gồm cache hit)',longTasks:'Số long task',longMs:'Tổng long task (ms)',shaderMs:'CPU API shader trong tải (ms)',entryShaderMs:'CPU API shader sau Enter (ms)'};
let md='# Phiếu xa82 — thời gian tải production\n\n';
md+='Mac mini M4, macOS 15.5, Chrome 158.0.8127.108, ANGLE Metal Apple M4; 1920×1080, DPR 1, High. Production `vite build` + preview 3032. Survival/open/talisman, seed 1, WPM 70; URL và dữ liệu gốc trong JSON. HEAD nền: `07a746a5183bb2a2be60e6605650cb732f9a798e`. Các sửa Frost/actors có sẵn được giữ nguyên.\n\n';
md+='Một Chrome với profile mới, cache lạnh bằng clearBrowserCache; mỗi lần lạnh theo sau bởi một lần ấm, xóa localStorage để giữ cùng trạng thái. Ba lần mỗi loại trước/sau. Chỉ một tác vụ GPU. Loạt `after-with-check-excluded.json` bị loại vì trùng bộ test; `after.json` được đo lại trong cùng Chrome khi bộ test đã dừng.\n\n';
for(const cache of ['cold','warm']) {
 md+=`## Cache ${cache==='cold'?'lạnh':'ấm'} — trung vị 3 lần\n\n| Chỉ số | Trước | Sau | Thay đổi |\n|---|---:|---:|---:|\n`;
 for(const [key,title] of Object.entries(metrics)) {
  const b=median(before.runs.filter(r=>r.cache===cache).map(r=>r[key]));
  const a=median(after.runs.filter(r=>r.cache===cache).map(r=>r[key]));
  md+=`| ${title} | ${b.toFixed(1)} | ${a.toFixed(1)} | ${b?((a/b-1)*100).toFixed(1)+'%':'0'} |\n`;
 }
 md+='\n';
}
md+='## Điểm nghẽn và thay đổi\n\nCác đầu Xiangliu được tải từng cặp; mỗi cặp chờ cả decode và resize worker trước khi lấy đầu tiếp theo. Worker lại nối mọi resize thành một chuỗi. Cache ấm vẫn chậm cho thấy đây không chỉ là mạng. Đổi thành pool 4 công việc có giới hạn; resize độc lập được chồng thời gian, giữ nguyên kích thước, bộ lọc high, sampler, geometry, shader và media. Pool dừng giao việc khi lỗi, chờ công việc đang chạy kết thúc rồi mới cho caller hủy worker.\n\n';
md+='Chuỗi preload hai boss trong actors.ts vẫn tuần tự: tệp bị cấm sửa trong phiếu. Giữ prewarm trước khi chiến đấu để tránh chuyển stall sang đòn đầu. Chưa tách thêm chunk: bản nền đã chia scene/boss; thời gian xử lý model lớn hơn chi phí JS. Không đổi VFX hoặc nén media. Pool 4 có thể tăng bộ nhớ tạm so với 2; chưa đo peak memory. Warm-cache long task tăng nhẹ, đã ghi đầy đủ thay vì chỉ chọn chỉ số tốt.\n\n';
md+='## Đối chiếu hình\n\nẢnh chuẩn bị và ảnh ngay sau frame wave đầu đã xem trực tiếp: bố cục, vật liệu, nhân vật và HUD giữ nguyên. Không pixel-identical do hoạt ảnh theo thời gian thực và độ trễ screenshot CDP. RMSE chuẩn hóa (0 = trùng tuyệt đối):\n\n';
for(const cache of ['cold','warm'])for(const shot of ['prep','first']){
 let result;
 try{result=execFileSync('/opt/homebrew/bin/magick',['compare','-metric','RMSE',join(out,`before-${cache}-${shot}.png`),join(out,`after-${cache}-${shot}.png`),'null:'],{encoding:'utf8',stdio:['ignore','pipe','pipe']})}
 catch(e){result=e.stderr.toString()}
 md+=`- ${cache}/${shot}: ${result.trim()}.\n`;
}
md+='\n## Giới hạn phép đo\n\nShader: tổng thời gian CPU của compileShader/linkProgram/getProgramParameter, không phải GPU timestamp hoặc toàn bộ thời gian compileAsync. Sau Enter không thấy lời gọi shader mới; khoảng 5 giây là chuyển pha trận hiện có. Byte/request từ Resource Timing của tài nguyên, không gồm document HTML; cache hit vẫn tính một resource entry. Cold chỉ là HTTP cache lạnh, shader/OS cache của cùng Chrome được giữ. Long task đo từ navigation tới frame wave; lần có screenshot có thêm thời gian chụp trước Enter. Ảnh chứng minh tương đương thị giác, chưa chứng minh trùng pixel hay bắt đúng duy nhất frame đầu.\n';
md+='\n## Kiểm tra\n\nChạy lại `pnpm check`: 259 tệp test đạt, 3.026 test đạt, một test bỏ qua. TypeScript chỉ lỗi đã biết `src/lab/ice-meteor-rain.ts:40`, thiếu `mistDepth`. Vite production build riêng đạt trước/sau. Test pool mới: giới hạn song song, xử lý mỗi mục một lần, drain khi lỗi, danh sách rỗng và giới hạn sai. Chrome, preview và profile đã dọn.\n';
await writeFile(join(out,'SUMMARY.md'),md);
console.log(md);
