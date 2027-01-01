import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import type { play } from "./match";
import type { SkillId } from "../../src/content/types";

type Row = ReturnType<typeof play>;
const root = process.env.OUT;
if (!root) throw Error("Set OUT to the batch directory");
const rows = readdirSync(root).filter(f => /^lot-\d+\.json$/.test(f))
  .flatMap(f => JSON.parse(readFileSync(root + "/" + f,"utf8")) as Row[])
  .sort((a,b) => a.index - b.index);
if (new Set(rows.map(r => r.index)).size !== rows.length || !rows.length) throw Error("Empty or duplicate batch");
const invalid = rows.filter(r => !r.bySeat || r.bySeat.length !== r.seats || r.hash.split("/").length !== r.seats + 1 ||
  !/^[a-f0-9]{8}(\/[a-f0-9]{8}){1,2}$/.test(r.hash) ||
  (r.revision !== 2 && (r.mode === "heart" || (r.seats === 2 && (r.dead || r.end !== "victory")))) ||
  !r.total || 100*r.noise < 5*r.total || 100*r.noise > 30*r.total || r.active > 90000);
const gaps = Array.from({length:rows.at(-1)!.index+1},(_,i)=>i).filter(i=>!rows.some(r=>r.index===i));
const full = rows.filter(r => r.end !== "quit");
const ids = SKILL_REGISTRY.map(x => x.id);
const casts = ids.map(id => full.filter(r => r.bySeat.some(seat => seat.includes(id))).length);
const pairs = ids.map((a,i) => ids.map((b,j) => i===j ? 0 :
  full.filter(r => r.bySeat.some(seat => seat.includes(a) && seat.includes(b))).length));
const missing: SkillId[][] = [];
for (const [i,a] of ids.entries()) {
  for (let j=0;j<i;j++) for(let n=pairs[i]![j]!;n<5;n++) missing.push([a,ids[j]!]);
}
const sum = (fn:(r:Row)=>number) => rows.reduce((acc,r)=>acc+fn(r),0);
const wins = full.filter(r=>r.end==="victory").length;
const bosses = full.filter(r=>r.boss).length;
const min = Math.min(...pairs.flatMap((line,i)=>line.slice(0,i)));
console.error({rows:rows.length,full:full.length,wins,bosses,leastSkill:Math.min(...casts),leastPair:min,
  missing:missing.length,gaps:gaps.slice(0,15),invalid:invalid.map(r=>r.index)});
if (process.argv[2] === "--targets") {
  writeFileSync(root + "/targets-" + (rows.at(-1)!.index+1) + ".json",JSON.stringify(missing));
} else if (process.argv[2] === "--table") {
  if (invalid.length || gaps.length || full.length < 3000 || bosses < 900 || wins < 300 ||
      Math.min(...casts)<150 || min < 5) throw Error("Coverage gate failed");
  const fmt = (n:number) => n.toLocaleString("vi-VN");
  const lines = [
    "## Kết quả theo lô", "",
    `Đã phát lại từ tệp ${fmt(rows.length)} trận, khớp băm thế giới và từng người. Có ${fmt(full.length)} trận đánh đến hết, gồm ${fmt(wins)} thắng và ${fmt(full.length-wins)} thua. ${fmt(bosses)} trận gặp trùm. Loại ${rows.length-full.length} lượt bỏ trận khỏi các ngưỡng này và bảng chiêu.`, "",
    `Kiểm ${fmt(sum(r=>r.ticks))} nhịp trước khi phát lại. Trận dài nhất có ${fmt(Math.max(...rows.map(r=>r.active)))} nhịp tính giờ, dưới giới hạn 90.000. Trong ${fmt(sum(r=>r.total))} lệnh của người chơi có ${fmt(sum(r=>r.noise))} lệnh lạ. Tỷ lệ từng trận từ ${(100*Math.min(...rows.map(r=>r.noise/r.total))).toFixed(2).replace(".",",")}% đến ${(100*Math.max(...rows.map(r=>r.noise/r.total))).toFixed(2).replace(".",",")}%. Có ${fmt(sum(r=>r.downUltimate))} lần bấm tuyệt kỹ khi đã gục.`, "",
    "| Chế độ | Đến hết | Thắng | Thua | Gặp trùm | Bỏ |", "|---|---:|---:|---:|---:|---:|",
  ];
  for (const name of new Set(rows.map(r=>r.mode))) {
    const rr = rows.filter(r=>r.mode===name);
    const n = rr.filter(r=>r.end!=="quit");
    const win = n.filter(r=>r.end==="victory").length;
    lines.push(`| ${name} | ${n.length} | ${win} | ${n.length-win} | ${n.filter(r=>r.boss).length} | ${rr.length-n.length} |`);
  }
  lines.push("", "### Tổ hợp đã thử", "", "Các bảng dưới đây tính cả lượt bỏ trận.", "");
  const group = (key:string, get:(r:Row)=>string|number)=>{
    const tally = new Map<string|number,number>();
    for(const r of rows) tally.set(get(r),(tally.get(get(r))??0)+1);
    lines.push("- "+key+" gồm "+Array.from(tally,([k,v])=>k+" ("+v+")").join(", ")+".");
  };
  group("Màn",r=>r.stage);
  group("Sân",r=>r.arena??"chữ nhật");
  group("Số người",r=>r.seats);
  group("Đường tu",r=>r.path??"không chọn");
  group("Cờ carry",r=>r.carry);
  group("Số từ mỗi phút",r=>r.wpm);
  group("Độ khó",r=>r.preset);
  lines.push("", "Số lệnh gửi, kể cả lệnh bị từ chối", "", "| Lệnh | Lượt |","|---|---:|");
  for (const key of [...new Set(rows.flatMap(r=>Object.keys(r.counts)))].sort())
    lines.push(`| ${key} | ${fmt(sum(r=>r.counts[key as keyof Row["counts"]]??0))} |`);
  lines.push("", "## Chiêu đã tung", "",
    `Chỉ tính sự kiện cast có trạng thái resolved. Mỗi chiêu hoặc cặp tính tối đa một lần mỗi trận. Hai chiêu phải do cùng một người tung. Cả ${ids.length} chiêu qua ngưỡng 150, thấp nhất ${Math.min(...casts)}. Cả ${ids.length*(ids.length-1)/2} cặp qua ngưỡng 5, thấp nhất ${min}. Có tính cả luu-quang-bo mà checkSkillSet cho phép trong bản ghi cũ.`, "",
    "| Mã | Chiêu | Số trận |","|---:|---|---:|", ...ids.map((id,i)=>`| ${i+1} | ${id} | ${casts[i]} |`));
  for(let lo=0;lo<ids.length-1;lo+=10) {
    const cols=ids.map((_,i)=>i).slice(lo,Math.min(ids.length-1,lo+10));
    lines.push("", `### Cặp với mã ${lo+1} đến ${cols.at(-1)!+1}`, "", "| Mã | "+cols.map(i=>i+1).join(" | ")+" |","|---:|"+cols.map(()=>"---:|").join(""));
    for (let j=lo+1;j<ids.length;j++) lines.push("| "+(j+1)+" | "+cols.map(i=>i<j?pairs[j]![i]:"").join(" | ")+" |");
  }
  console.log(lines.join("\n"));
}
