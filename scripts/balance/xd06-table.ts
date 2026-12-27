/** Print Markdown only after validating the paired design. Run with the capture directory as argument. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { HABITS } from "../../src/content/data/habits";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { botParams } from "../../src/kit/balance/typist";
import { survivalHeader } from "./survival-bot";
import type { Sample } from "./xd06";

const folder = process.argv[2]!;
const bots = ["child", "standard", "fast"] as const;
const arms = ["off","ignore","react"] as const;
const variants = [...HABITS.order, "all", "both"] as const;
const names = {pounce:"Vồ hụt", tunnel:"Đào ngầm", eye:"Mắt lặng", relay:"Tiếp sức", devour:"Nuốt chiêu",
  all:"Cả năm", both:"Cả năm + foes=2"};
const rows = new Map<string, Sample>();
const key = (seed: number, bot: string, variant: string, arm: string) => [seed, bot, variant, arm].join("/");
const sum = (ns: number[]) => ns.reduce((x,y) => x+y, 0);
const mean = (ns: number[]) => sum(ns)/ns.length;
const fmt = (n: number, digits = 2) => n.toFixed(digits).replace(".",",");
const signed = (n: number) => (n>0 ? "+" : "") + fmt(n);
const hashes = new Map<string, string>();
const preview = process.argv[3] === "--preview";
for (let lane = 0; lane <= 1; lane++) {
  const lines = readFileSync(join(folder, "trial"+lane+".ndjson"), "utf8").trim().split("\n");
  if (!preview) assert.equal(lines.length, 5575);
  for (const line of lines) {
    const r: Sample = JSON.parse(line);
    assert.equal(Math.floor((r.seed-62000)/5)%2, lane);
    assert.equal(r.strikes+r.counters+r.cancel, r.warns);
    assert.equal(r.waves, r.waveTicks.length);
    assert.ok(r.waves <= 6 && r.waveTicks.every(n => Number.isInteger(n) && n > 0));
    assert.ok([r.hp, r.starts, r.switches, r.changes, r.warns, r.counters, r.strikes, r.cancel]
      .every(n => Number.isInteger(n) && n >= 0));
    assert.ok(Number.isFinite(r.metres) && r.metres >= 0);
    assert.equal(r.duration, sum(r.waveTicks));
    assert.ok(r.end>0 && r.end<=108000 && r.ticks>0 && (r.win === 0 || r.win === 1));
    assert.equal(r.rate, r.starts*3600/r.ticks);
    assert.ok(r.arm !== "off" || !r.warns);
    assert.ok(r.variant==="all" || r.variant==="both" || r.seen.every(x=>x===r.variant));
    const id = key(r.seed,r.bot,r.variant,r.arm);
    assert.ok(!rows.has(id), id);
    rows.set(id,r);
    const mode = (r.variant==="both" ? "2/" : "0/") + (r.arm === "off" ? "off" : r.variant);
    if (!hashes.has(mode)) hashes.set(mode, survivalHeader({ seed:r.seed, bot:r.bot, policy:"mobile", preset:"balanced",
      arena:"open", skills:DEFAULT_SKILLS, iceRain:"lotus", foes:r.variant==="both"?2:undefined,
      habits:r.arm==="off"?undefined:1, habitOnly:r.variant==="both" || r.variant==="all"?undefined:r.variant }).rulesHash);
    assert.equal(r.hash, hashes.get(mode), id);
  }
}
const triples = variants.map(variant => {
  const data: Record<typeof arms[number], Sample>[] = [];
  for (let seed = 62000; seed < (variant==="both" ? 62050 : 63000); seed++) {
    const single = HABITS.order[(seed-62000)%5]!;
    const mixed = variant==="both" || variant==="all";
    if (!mixed && single!==variant) continue;
    const group = (mixed ? [bots[seed%3]!] : bots).map(bot => {
      const get = (arm: typeof arms[number]) => rows.get(key(seed,bot,variant==="all" && arm==="off"?single:variant,arm));
      return {off:get("off")!,ignore:get("ignore")!,react:get("react")!};
    });
    if (preview && group.some(t=>!t.off || !t.ignore || !t.react)) continue;
    assert.ok(group.every(t=>t.off && t.ignore && t.react), variant+"/"+seed);
    data.push(...group);
  }
  return {variant, data};
});
if (!preview) {
  assert.equal(new Set(hashes.values()).size,9);
  for (const {variant,data} of triples) {
    assert.equal(data.length,variant==="both"?50:variant==="all"?1000:600);
    if (variant==="both") for (const arm of arms) assert.ok(data.every(t=>t[arm].foeWarns>0));
    if (variant==="all" || variant==="both") assert.equal(new Set(data.flatMap(t=>t.react.seen)).size,5);
  }
}
// One independent observation per seed. All three hands share that seed in the isolated tests.
function interval(delta: number[]) {
  const n = delta.length;
  const m = mean(delta);
  const t = n===50 ? 2.00958 : n===200 ? 1.97196 : 1.96235;
  const h = t * Math.sqrt(sum(delta.map(d=>(d-m)**2))/(n*(n-1)));
  return {m, lo:m-h, hi:m+h, text:"["+signed(m-h)+" • "+signed(m+h)+"]"};
}
const lines: string[] = [];
const line = (s="")=>lines.push(s);
const fail: string[] = [];
const benefit: string[] = [];
const activeCounters: string[] = [];
line("# xd06 · Hành vi của thú trong Sinh tồn");
line();
line("27/12/2026 · Sân mở, Cân bằng, bốn chiêu mặc định, Mưa băng hoa sen. Cả ba nhánh cùng hạt, cùng hồ sơ gõ và cùng cách né đòn thường. Cờ mặc định tắt.");
line();
line("## Có đổi cách chơi không?");
line();
line("Chỉ số đã chọn trước là số lần bắt đầu di chuyển mỗi phút trong pha đợt thường. Một lần bắt đầu cần có phím hướng và vị trí thực sự đổi sau khi đứng yên. Đổi hướng khi đang đi không tính thêm. Tính trên từng trận rồi lấy trung bình. Cột cuối đếm số lần thú ra đòn thành công mà phản ứng tránh được so với lờ đi, bình quân mỗi trận.");
line();
line("| Hành vi | Hạt | Tắt | Lờ | Phản ứng | Đổi so với tắt | Chênh lần/phút [KTC 95%] | Bớt đòn [KTC 95%] |");
line("|---|---:|---:|---:|---:|---:|---:|---:|");
for (const {variant:v,data:d} of triples) {
  const bySeed = (fn:(t:typeof d[number])=>number) => {
    const groups = new Map<number,number[]>();
    for (const t of d) groups.set(t.off.seed,[...(groups.get(t.off.seed)??[]),fn(t)]);
    return [...groups.values()].map(mean);
  };
  const rate = arms.map(a=>mean(d.map(t=>t[a].rate)));
  const diff = bySeed(t=>t.react.rate-t.off.rate);
  const change = interval(diff), gain = interval(bySeed(t=>t.ignore.strikes-t.react.strikes));
  const pct = 100*change.m/rate[0]!;
  if (!(pct>=10 && change.lo>0 && gain.lo>0)) fail.push(v);
  line("| "+names[v]+" | "+diff.length+" | "+rate.map(n=>fmt(n)).join(" | ")+" | "+signed(pct)+"% | "+signed(change.m)+" "+change.text+" | "+fmt(gain.m)+" "+gain.text+" |");
  const counters = interval(bySeed(t=>t.react.counters-t.ignore.counters));
  const howMany = (arm:"ignore"|"react", k:"counters"|"cancel") => sum(d.map(t=>t[arm][k]));
  activeCounters.push("| "+names[v]+" | "+howMany("ignore","counters")+" / "+howMany("react","counters")+
    " | "+howMany("ignore","cancel")+" / "+howMany("react","cancel")+" | "+signed(counters.m)+" "+counters.text+" |");
  const hp = interval(bySeed(t=>t.react.hp-t.ignore.hp));
  const wins = interval(bySeed(t=>100*(t.react.win-t.ignore.win)));
  const exposure = (arm:"ignore"|"react") => {
    const strikes = sum(d.map(t=>t[arm].strikes));
    const total = sum(d.map(t=>t[arm].warns));
    return strikes+"/"+total+" ("+fmt(100*strikes/total)+"%)";
  };
  benefit.push("| "+names[v]+" | "+exposure("ignore")+" | "+exposure("react")+" | "+signed(hp.m)+" "+hp.text+" | "+signed(wins.m)+" "+wins.text+" |");
}
line();
line("Mỗi hành vi riêng có 200 hạt, mỗi hạt chơi cả ba tốc độ. Lấy trung bình ba chênh lệch trong từng hạt trước khi tính khoảng tin cậy Student hai phía trên 200 giá trị độc lập. Tỉ lệ đổi bằng chênh trung bình chia mức tắt. Hai hàng cuối dùng một tốc độ mỗi hạt. Các khoảng tin cậy tính riêng từng phép so sánh.");
line();
line("## Phản ứng giúp được gì so với lờ đi?");
line();
line("Lợi ích chọn trước là giảm số đòn thực hiện thành công mỗi trận. Bảng dưới cho biết thêm tỉ lệ thành công trên tổng số dấu, kể cả dấu bị hủy. Hai cột cuối lấy phản ứng trừ lờ đi theo cặp hạt. Khoảng chứa 0 nghĩa là chưa xác định được chiều thay đổi ở mức 95%.");
line();
line("| Hành vi | Đòn/dấu khi lờ | Đòn/dấu khi phản ứng | Chênh máu cuối trận [KTC 95%] | Chênh thắng theo điểm % [KTC 95%] |");
line("|---|---:|---:|---:|---:|");
lines.push(...benefit);
line();
line("Một dấu có thể biến mất vì thú chết. Để phân biệt với việc người chơi hóa giải, hai cột giữa đếm riêng từng loại kết thúc theo thứ tự **lờ / phản ứng**. Cột cuối lấy số lần hóa giải ở nhánh phản ứng trừ nhánh lờ, mỗi trận. Cả hai nhánh đều được hồi máu khi hóa giải, kể cả khi tình cờ đứng đúng chỗ.");
line();
line("| Hành vi | Hóa giải | Hủy | Hóa giải thêm mỗi trận [KTC 95%] |");
line("|---|---:|---:|---:|");
lines.push(...activeCounters);
line();
line("## Thắng trọn trận");
line();
line("| Hành vi | Bộ ba | Tắt | Lờ | Phản ứng | Phản ứng − tắt (điểm %) | Lờ − tắt (điểm %) | Máu cuối trận tắt / lờ / phản ứng |");
line("|---|---:|---:|---:|---:|---:|---:|---:|");
for (const {variant:v,data:d} of triples) {
  const win = arms.map(a=>100*mean(d.map(t=>t[a].win)));
  const diff = win[2]!-win[0]!, ignored=win[1]!-win[0]!;
  if (v==="all" && Math.abs(diff)>6+1e-9) fail.push("win");
  line("| "+names[v]+" | "+d.length+" | "+win.map(n=>fmt(n)+"%").join(" | ")+" | "+signed(diff)+" | "+signed(ignored)+" | "+arms.map(a=>fmt(mean(d.map(t=>t[a].hp)),1)).join(" / ")+" |");
}
line();
line("Đối chiếu cân bằng trên 1.000 cặp hạt riêng biệt khi bật cả năm, mỗi hạt chọn một tốc độ theo phần dư khi chia 3. Dùng lại kết quả tắt cùng hạt và tốc độ. Hàng có foes=2 giữ cờ đó ở cả ba nhánh, dùng 50 hạt đầu để kiểm tra tương tác.");
line();
const paired = triples.find(g => g.variant === "all")!.data;
for (const arm of ["off", "ignore"] as const) {
  const delta = paired.map(t => 100*(t.react.win-t[arm].win));
  const ci = interval(delta);
  line("- So phản ứng với "+(arm === "off" ? "tắt" : "lờ đi")+", có "+delta.filter(x=>x>0).length+
    " hạt chuyển thua thành thắng, "+delta.filter(x=>x<0).length+" hạt chuyển thắng thành thua và "+
    delta.filter(x=>!x).length+" hạt giữ kết quả. Chênh "+signed(ci.m)+" điểm phần trăm, KTC 95% "+ci.text+".");
}
line();
line("## Chi tiết theo nhịp gõ");
line();
line("Mỗi ô theo thứ tự **tắt / lờ / phản ứng**. Thời gian tính từ wave-start đến wave-end trên các đợt đã kết thúc. Đợt 6 có thể tính cả lúc trùm đã ra. Các cột đổi ô, bước và mét chỉ tính trong pha wave, bình quân mỗi trận kể cả trận thua. Đổi ô tính hai lần tung chiêu thành công liên tiếp khác ô trong cùng đợt. Cột cuối bỏ các dấu bị hủy.");
line();
line("| Hành vi | Từ/phút | Hạt | Thắng (%) | Giây/đợt | Đổi ô | Lần bắt đầu đi | Mét | Đòn thành công lờ / phản ứng |");
line("|---|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const {variant:v,data} of triples) for (const bot of bots) {
  const d=data.filter(t=>t.off.bot===bot);
  const values = (fn:(rs:Sample[])=>number, skip=false) => arms.slice(+skip).map(a=>fmt(fn(d.map(t=>t[a])))).join(" / ");
  const field = (k:"switches"|"starts"|"metres"|"strikes")=>values(rs=>mean(rs.map(r=>r[k])), k==="strikes");
  line("| "+names[v]+" | "+botParams(bot).wpm+" | "+d.length+" | "+values(rs=>100*mean(rs.map(r=>r.win)))+" | "+values(rs=>mean(rs.flatMap(r=>r.waveTicks))/60)+" | "+[field("switches"),field("starts"),field("metres"),field("strikes")].join(" | ")+" |");
}
line();
line("## So cùng đợt trên cùng hạt");
line();
line("Mỗi ô ghi **số bộ ba cùng kết thúc đợt đó · chênh giây**. Lấy thời gian phản ứng trừ thời gian tắt. Số âm nghĩa là kết thúc sớm hơn. Loại cả bộ ba nếu có nhánh chưa kết thúc đợt này. Cách ghép này tránh so đợt đầu của trận thua với đợt cuối của trận thắng, nhưng chỉ đại diện cho nhóm đi được đến đó.");
line();
line("| Hành vi | Đợt 1 | Đợt 2 | Đợt 3 | Đợt 4 | Đợt 5 | Đợt 6 |");
line("|---|---:|---:|---:|---:|---:|---:|");
for (const {variant:v,data} of triples) {
  const cells = Array.from({length:6}, (_,i) => {
    const d = data.filter(t => arms.every(a => t[a].waves > i));
    return d.length ? d.length+" · "+signed(mean(d.map(t=>(t.react.waveTicks[i]!-t.off.waveTicks[i]!)/60))) : "—";
  });
  line("| "+names[v]+" | "+cells.join(" | ")+" |");
}
line();
line("## Cách đọc và kiểm lại");
line();
line("- Hạt 62000–62999 chia lần lượt cho năm hành vi theo thứ tự bảng. Mỗi hạt chạy tắt, lờ và phản ứng. Bot đợi 42 tick (0,7 giây) sau dấu, chỉ xét vùng báo cố định, biên sân, vị trí chân và các ô hiện sẵn. Khi dấu tắt, sau 0,7 giây bot tìm về vị trí bắn cũ trong tối đa 1,5 giây. Lượt về có thể tính thêm một lần bắt đầu đi. Nếu cần né đòn thường, bot ưu tiên né và bỏ lượt về. Hình và tiếng chưa dựng nên chưa đo khả năng đọc dấu của người thật.");
const devour = triples.find(t=>t.variant==="devour")!.data;
line("- Nuốt chiêu có hai cách thoát. Bot chủ động chọn từ ở ô khác "+sum(devour.map(t=>t.react.changes))+" lần trong "+devour.length+" trận. Cột đổi ô chỉ tính chiêu đã tung, gồm cả những lần đổi theo nhịp thường.");
line("- Đo bản 3 sau khi thử cách né trên các hạt 61000–61069. Hóa giải hồi 1,5% máu tối đa với Thử hoặc Viên, 3% với Lang. Cùng luật cho cả hai bot khi bật. Không dùng lại các trận thử trong bảng.");
line("- Một đòn thành công có thể là bước nhảy đúng hướng, chui qua đất, đá trúng, chuyển tốc độ hoặc tích lực cắn. Bớt đòn không đồng nghĩa với tăng tỉ lệ thắng hay máu cuối trận. Hủy vì thú chết hoặc hết pha được ghi riêng.");
const rs=[...rows.values()];
line("- "+fmt(rs.length,0)+" trận riêng biệt, dài nhất "+fmt(Math.max(...rs.map(r=>r.end))/60,1)+" giây. Không trận chạm giới hạn 30 phút. Tất cả "+sum(rs.map(r=>r.warns))+" dấu đều khép lại, gồm "+sum(rs.map(r=>r.counters))+" lần hóa giải, "+sum(rs.map(r=>r.strikes))+" lần thành công và "+sum(rs.map(r=>r.cancel))+" lần hủy.");
line('- Kết quả được gộp trực tiếp từ từng trận. Chạy lại từ thư mục bản sao với thư mục đích trống, mỗi chỉ số i bằng 0 rồi 1, qua `../../.local/bin/heavy.sh --cores=2 node_modules/.bin/tsx scripts/balance/xd06.ts "$R/trial${i}.ndjson" "$i" 0 199`. Biến R trỏ tới thư mục đích.');
line("- Băm luật tắt "+hashes.get("0/off")+", bật "+hashes.get("0/all")+", chỉ foes=2 "+hashes.get("2/off")+", bật cả hai "+hashes.get("2/both")+". Sau khi tạo đủ hai tệp tạm trial0.ndjson và trial1.ndjson, chạy `../../.local/bin/heavy.sh --cores=2 node_modules/.bin/tsx scripts/balance/xd06-table.ts \"$R\"` để in lại bảng.");
if (fail.length && !preview) throw Error("Check: "+fail.join(", "));
console.log(lines.join("\n"));
