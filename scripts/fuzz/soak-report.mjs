// OUT=<same directory as soak.ts> node scripts/fuzz/soak-report.mjs > result.md
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const root = process.env.OUT;
if (!root) throw Error("Set OUT");
const rows = readdirSync(root).filter(f => /^match-\d{3}\.json$/.test(f)).sort()
  .map(f => JSON.parse(readFileSync(join(root, f), "utf8")));
if (rows.length !== 500 || rows.some((r, i) => r.index !== i || r.revision !== rows[0].revision ||
    !Number.isFinite(r.stepUs) || r.stepUs <= 0 || r.checks !== 1 + Math.floor(r.ticks / 600) ||
    !["victory", "defeat", "quit"].includes(r.end) || (i % 20 === 18) !== (r.end === "quit")))
  throw Error("incomplete or mixed run");
for (const r of rows.filter(r => r.end === "quit")) {
  const next = rows[r.index + 1];
  if (r.preset === next.preset || r.seed !== next.seed || r.wpm !== next.wpm ||
      JSON.stringify(r.skills) !== JSON.stringify(next.skills)) throw Error("restart at " + r.index);
}
const median = xs => {
  const a = [...xs].sort((a,b) => a - b);
  return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)]) / 2;
};
const sum = (rs, fn) => rs.reduce((acc, r) => acc + fn(r), 0);
const total = key => sum(rows, r => r.count[key]);
const peak = key => Math.max(...rows.map(r => r.peaks[key]));
const fmt = n => n.toLocaleString("vi-VN", {maximumFractionDigits:2});
const print = console.log;
const lots = Array.from({length: 10}, (_, i) => rows.slice(i*50, (i+1)*50));
const medians = lots.map(rs => median(rs.map(r => r.stepUs)));
const slopes = medians.flatMap((m,i) => medians.slice(i+1).map((n,j) => (n-m)/(j+1)));
const trend = 100 * median(slopes) * 9 / median(medians);
print("# Chạy bền Tu Tiên · 500 trận\n");
print(`Có ${fmt(sum(rows,r=>r.ticks))} bước chính và cùng số bước phát lại. Khớp ${fmt(sum(rows,r=>r.checks))} lần đối chiếu thế giới và người chơi, mỗi 600 bước và cuối trận. Có 25 lần bỏ dở để đổi từ relax sang challenge với cùng hạt, tốc độ gõ và bộ chiêu.\n`);
function table(groups) {
  print("| Nhóm | Trận | Thắng | Thua | Bỏ dở | Chọn thẻ | Chi Shop | Dùng bùa | Tiêu hồn | Trung vị µs/bước |");
  print("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const [label,rs] of groups) {
    const ends = ["victory","defeat","quit"].map(k => rs.filter(r=>r.end === k).length);
    const events = ["cards","shop","talismans","souls"].map(k => sum(rs,r=>r.count[k]));
    print("| " + [label,rs.length,...ends,...events,fmt(median(rs.map(r=>r.stepUs)))].join(" | ") + " |");
  }
  print("");
}
table([...new Set(rows.map(r=>r.mode))].sort().map(k=>[k,rows.filter(r=>r.mode===k)]).concat([["Tổng",rows]]));
print(`Nhặt ${total("pickups")} bùa. Dùng bùa tính theo talisman-consumed. Chi Shop tính giao dịch trừ tiền khi mua, xây hoặc nâng cấp. Có ${rows.filter(r=>r.shop===2).length} trận Shop bậc 2. Đổi nhịp thành công ${total("pace")} lần. Có ${new Set(rows.filter(r=>r.skills[0]).map(r=>r.skills[0].join(","))).size} bộ chiêu theo thứ tự ô.\n`);
print("## Theo lô\n");
table(lots.map((rs,i)=>[1+i*50+"–"+(i+1)*50,rs]));
print(`Đo riêng step bằng performance.now(), lấy trung bình từng trận rồi trung vị mỗi lô. Độ dốc Theil–Sen qua 10 lô quy ra cả lượt là ${fmt(trend)}% so với trung vị các lô. ${trend > 20 ? "Cảnh báo tăng trên 20%." : "Không vượt ngưỡng cảnh báo tăng 20%."} Tải máy và thành phần trận có thể ảnh hưởng số đo.\n`);
print(`Đỉnh quan sát gồm ${peak("pool")} ô quái, ${peak("pending")} lượt chờ sinh, ${peak("effects")} hiệu ứng đang theo dõi và ${peak("events")} sự kiện một bước. Quái đang đi đứng yên lâu nhất ${peak("idle")} bước. Ngưỡng kẹt là trên 1.200 bước liên tục trong đợt hoặc lúc đánh trùm, loại trừ khống chế và chờ đòn. Giới hạn mỗi trận 90.000 bước hoạt động hoặc 108.000 bước tổng.\n`);
print(`Ảnh chụp trạng thái cuối giữ tổng cộng ${total("inFlight")} lưỡi Nguyệt Nhận đã phóng và ${total("empty")} lượt chém rỗng.\n`);
if (trend > 20 || total("empty") || ["cards","shop","talismans","souls"].some(k=>!total(k))) process.exitCode = 1;
