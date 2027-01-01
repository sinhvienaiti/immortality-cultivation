/** Matched experiments only. Throws on missing, duplicate or mixed-version records. */
import { writeFileSync } from "node:fs";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SIM } from "../../src/content/rules";
import { isEscort } from "../../src/sim/shop-ranks";
import { benefitTable, calibration, checkKeys, currentRules, mean, netLoss, paired } from "./shop-metrics";
import { rows, speeds, variants, type Trial, type Speed } from "./shop-pairs";
import type { Study, Run, Mode } from "./shop-study";

const data=calibration();
const studies=rows<Study>("study");
checkKeys(studies);
const modes:Mode[]=["off","shop","stock"];
const all=studies.flatMap(r=>r.runs);
const hash=new Set(all.map(r=>r.hash));
for(const p of studies){
  if(p.runs.length!==3 || p.runs.some((r,i)=>r.seed!==p.seed || p.wpm!==r.wpm || r.mode!==modes[i] ||
    !["victory","timeout","defeat"].includes(r.outcome) || r.buys.some(b=>!variants.some(v=>v.id===b.id && v.rank===b.rank)) ||
    r.openTicks>r.ticks || r.readTicks+r.tradeTicks>r.ticks || r.upgradeWins>r.contests ||
    r.policy!=="A" || !Number.isInteger(r.noPurchase) || r.noPurchase<0 || r.noPurchase+r.upgradeWins>r.contests || r.upgradeWins>r.upgrades ||
    (r.mode==="off" && (r.holds || r.rolls || r.buys.some(b=>b.rank!=="Common"))) ||
    (r.mode!=="stock" && r.changed))) throw Error("Invalid study "+p.seed+"/"+p.wpm);
}
if(hash.size!==3 || modes.some(mode=>new Set(all.filter(r=>r.mode===mode).map(r=>r.hash)).size!==1)
  || all.find(r=>r.mode==="shop")!.hash!==currentRules()) throw Error("Incompatible rules");

const line:string[]=[];
function table(head:string[],body:(number|string)[][]){
  line.push("", "| "+head.join(" | ")+" |","|"+head.map(()=>"---").join("|")+"|",
    ...body.map(r=>"| "+r.join(" | ")+" |"),"");
}
const fmt=(n:number,d=2)=>Number.isFinite(n)?n.toFixed(d).replace(".",","):"—";
const pct=(x:number,n:number)=>n?fmt(100*x/n)+" %":"—";
const count=(x:number,n:number)=>x+"/"+n+" ("+pct(x,n)+")";
const name=(id:typeof SHOP_ITEMS[number])=>(isEscort(id)?MECHANISM_DEFS[id]:CONSUMABLE_DEFS[id]).name;
const sum=(rs:Run[],get:(r:Run)=>number)=>rs.reduce((s,r)=>s+get(r),0);
const wins=(rs:Run[])=>rs.filter(r=>r.outcome==="victory").length;
const subset=(mode:Mode,w?:Speed)=>all.filter(r=>r.mode===mode && (!w || r.wpm===w));
const flags:string[]=[];
line.push("# xg12 · Shop có bậc", "",
  "Sinh tồn, Cân bằng, sân mở, di chuyển, bốn chiêu mặc định và mưa sen. Hạt 1–200, tay gõ 20, 35 và 60 từ/phút. Giới hạn 13 phút. Hết giờ tính là không thắng.",
  "", "## Mua theo giá thật · 1.800 trận", "",
  "Mỗi hạt chạy ba lần. off tắt cả hai cờ, shop bật shop=2, stock bật thêm stock=2. Δ thắng tính bằng điểm phần trăm, Δ thu so với off cùng tốc độ. Thời gian trung bình theo giây mỗi trận. Cột thao tác cộng cả phần chờ sau lệnh vượt quá giờ nghỉ. Cột ở Shop chỉ tính trong giờ mở quầy. Đổi và giữ là tổng số lệnh. Quầy lặp đếm những lần bày hai bậc của một mã, kể cả đổi trả phí.");
table(["Từ/phút","Cờ","Thắng","Δ thắng","Hết giờ","Thu/trận","Δ thu","Ở Shop","Thao tác","Đọc","Gõ trade","Giữ","Đổi","Quầy lặp"],speeds.flatMap(w=>modes.map(mode=>{
  const a=subset(mode,w), base=subset("off",w);
  const sec=(f:(r:Run)=>number)=>fmt(sum(a,f)/a.length/SIM.tickHz);
  const earned=(s:Run[])=>sum(s,r=>r.earned);
  const d=100*(wins(a)-wins(base))/a.length;
  const income=100*(earned(a)/earned(base)-1);
  const change=(f:(r:Run)=>number)=> (sum(a,f)-sum(base,f))/a.length/SIM.tickHz;
  const shopTime=change(r=>r.openTicks), actionTime=change(r=>r.ticks);
  if(Math.abs(d)>4 || income>5 || shopTime>0 || actionTime>0)
    flags.push(mode+" "+w+" · Δ thắng "+fmt(d)+" điểm %, Δ thu "+fmt(income)+" %, Δ ở Shop "+fmt(shopTime)+" s, Δ thao tác "+fmt(actionTime)+" s.");
  return [w,mode,count(wins(a),a.length),fmt(d),a.filter(r=>r.outcome==="timeout").length,fmt(earned(a)/a.length),
    fmt(income)+" %",sec(r=>r.openTicks),sec(r=>r.ticks),sec(r=>r.readTicks),sec(r=>r.tradeTicks),sum(a,r=>r.holds),sum(a,r=>r.rolls),count(sum(a,r=>r.changed),sum(a,r=>r.deals))];
})));
line.push("Mức A tính đủ lợi ích cho mỗi liều còn chỗ. Chỉ tính một lần khi vào giờ nghỉ nếu đủ tiền cho từng phương án nhưng không đủ cả hai. Giữ và đổi không tính là mua. Tỷ trọng tính trên lượt mua, loại lệnh nâng. Lệnh lỗi chỉ đếm mua, đặt, nâng, đổi và giữ.");
table(["Từ/phút","Cờ","Lượt mua","Lượt nâng","Nâng trước/nghỉ đủ điều kiện","Không mua","Lỗi",...SHOP_ITEMS.map(name)],
  modes.flatMap(mode=>[...speeds,undefined].map(w=>{
    const a=subset(mode,w),b=a.flatMap(r=>r.buys);
    const u=sum(a,r=>r.upgradeWins),n=sum(a,r=>r.contests);
    const bad=sum(a,r=>Object.entries(r.rejected).reduce((v,[key,k])=>v+(/^(shop-hold|shop-roll|buy|place|upgrade):/.test(key)?k:0),0));
    if(mode!=="off" && bad) flags.push(mode+" "+(w??"chung")+" · nâng "+count(u,n)+", lỗi "+bad+".");
    return [w??"Chung",mode,b.length,sum(a,r=>r.upgrades),count(u,n),sum(a,r=>r.noPurchase),bad,
      ...SHOP_ITEMS.map(id=>{
        const k=b.filter(v=>v.id===id).length;
        if(!w && mode!=="off" && (k/b.length<.08 || k/b.length>.35)) flags.push(mode+" · "+name(id)+" "+pct(k,b.length)+".");
        return count(k,b.length);
      })];
  })));
line.push("### Từng bậc trong trận mua tự do","","Thắng khi có và không có món chỉ là tương quan. Một trận mua nhiều lần vẫn chỉ tính một lần trong nhóm có.");
table(["Món","Bậc",...modes.flatMap(m=>[m+" · lần","Có","Không"])],variants.map(({id,rank})=>[name(id),rank,...modes.flatMap(mode=>{
  const a=subset(mode), hit=(r:Run)=>r.buys.filter(b=>b.id===id&&b.rank===rank).length;
  const yes=a.filter(hit),no=a.filter(r=>!hit(r));
  return [sum(a,hit),count(wins(yes),yes.length),count(wins(no),no.length)];
})]));
line.push("## Ép đúng một món · 11.400 trận","",
 "Mỗi hạt và tốc độ có một trận trắng dùng chung và 18 trận cấp đúng giá để đặt một cơ quan cấp 1 hoặc mua một liều lúc bày trận. Không mua thêm, không đổi quầy. Cùng bộ bài, lịch gõ và cách dùng đồ. Tác dụng chỉ xuất hiện khi có mục tiêu hoặc đủ điều kiện dùng.",
 "", "Lợi ích là chênh lệch trung bình so với trắng của tổng điểm sáu đợt. Điểm đợt bằng tỷ lệ máu còn cuối đợt nhân thời gian dọn trung bình của nhóm trắng cùng đợt và tốc độ, chia cho thời gian dọn của trận. Đợt chưa dọn tính 0. Bot dùng cùng bảng cho cả ba cờ. Kết quả mua tự do dùng lại hạt của bảng lợi ích, chưa kiểm trên tập độc lập.",
 "", "Máu mất cộng các lần máu giảm giữa hai nhịp liên tiếp, kể cả máu mất sau khi được hồi. Cột ròng bổ sung lấy máu cuối đợt trước (đợt đầu lấy máu đầy) trừ máu cuối đợt này. Số âm là hồi nhiều hơn mất. Cột này không thay thế phép kiểm máu mất cộng dồn. Đồng hồ dọn tính từ lúc bắt đầu đợt đến khi hết nhóm sinh, cổng và thú thuộc đợt đó, kể cả qua giờ nghỉ. Đợt 6 tính cả trùm. Trung bình thời gian chỉ lấy các đợt đã dọn. Cột n ghi số trận có dữ liệu.",
 "", "So trên cùng hạt. Rare so với Common. Mỗi ô Δ của Epic ghi hai dòng, so với Rare trước rồi so với Common. Δ = bậc trên trừ bậc dưới. Biên 95 % xấp xỉ bằng 1,96 lần sai số chuẩn của hiệu theo hạt. Thắng dùng toàn bộ 200 cặp. Máu so khi cả hai đã vào đợt, thời gian so khi cả hai dọn xong. Không gán thời gian 0 cho trận thua. Dấu **!** chỉ trường hợp kém quá biên, chưa hiệu chỉnh nhiều phép so. Không thấy chênh lệch rõ chưa chứng minh hai bậc tương đương.");
const warnings:string[]=[];
let comparisons=0;
function ci(d:number[],tag:string,higher=false){
  if(d.length<2) throw Error("Insufficient pairs "+tag);
  comparisons++;
  const {mean:m,margin,n}=paired(d);
  const bad=higher?m < -margin:m > margin;
  const s=fmt(m)+" ± "+fmt(margin)+" ("+n+")";
  if(bad) warnings.push(tag+" · "+s);
  return s+(bad?" **!**":"");
}
for(const wpm of speeds){
  const ps=data.filter(p=>p.wpm===wpm);
  const value=benefitTable(ps);
  const arms=[undefined,...variants];
  const waveCount=Math.max(...ps.flatMap(p=>p.arms.map(a=>a.waves.length)));
  const label=(i:number)=>arms[i]?name(arms[i]!.id)+" "+arms[i]!.rank:"Trắng";
  function compare(i:number,metric:string,delta:(a:Trial,b:Trial)=>number[],higher=false){
    const v=arms[i];
    if(!v || v.rank==="Common") return "—";
    const lower=v.rank==="Epic"?[i-1,i-2]:[i-1];
    return lower.map(j=>ci(ps.flatMap(p=>delta(p.arms[i]!,p.arms[j]!)),
      wpm+" · "+label(i)+" so với "+arms[j]!.rank+" · "+metric,higher)).join("<br>");
  }
  line.push("### "+wpm+" từ/phút");
  table(["Món","Thắng","Δ thắng ± biên (điểm %)","Lợi ích","Mất/trận","Dọn trọn trận (s)"],arms.map((v,i)=>{
    const a=ps.map(p=>p.arms[i]!);
    const delta=compare(i,"thắng",(a,b)=>[100*(a.win-b.win)],true);
    return [label(i),count(a.filter(r=>r.win).length,a.length),delta,v?fmt(value(v.id,v.rank),5):"—",
      fmt(mean(a.map(r=>r.waves.reduce((s,x)=>s+x.loss,0)))),fmt(mean(a.filter(r=>r.win).map(r=>r.end/SIM.tickHz)))];
  }));
  for(let k=0;k<waveCount;k++){
    line.push("#### Đợt "+(k+1)+" · "+wpm+" từ/phút");
    table(["Món","Vào","Máu mất","Δ máu ± biên (n)","Ròng","Dọn xong","Giây","Δ giây ± biên (n)"],arms.map((v,i)=>{
      const a=ps.flatMap(p=>p.arms[i]!.waves[k]??[]);
      const times=a.flatMap(r=>r.clear===null?[]:[r.clear/SIM.tickHz]);
      function delta(key:"loss"|"clear"){
        return compare(i,"đợt "+(k+1)+(key==="loss"?" · máu":" · giây"),(a,b)=>{
          const x=a.waves[k]?.[key], y=b.waves[k]?.[key];
          return x==null || y==null ? [] : [(x-y)/(key==="clear"?SIM.tickHz:1)];
        });
      }
      return [label(i),a.length,fmt(mean(a.map(r=>r.loss))),delta("loss"),fmt(mean(ps.flatMap(p=>netLoss(p.arms[i]!,k)??[]))),times.length,fmt(mean(times)),delta("clear")];
    }));
  }
}
line.splice(3,0,"","## Kết quả ngoài mốc","",
  "Bậc trên kém quá biên 95 % ở "+warnings.length+" phép so trong tổng số "+comparisons+".",
  ...warnings.map(t=>"- "+t),"","Mốc của xg06. Không đặt mục tiêu tỷ lệ nâng. Tỷ trọng kiểm trên cả ba tốc độ gộp.",...flags.map(t=>"- "+t));
line.push("## Đối chiếu","","Mã luật theo thứ tự off, shop, stock là "+modes.map(m=>subset(m)[0]!.hash).join(", ")+".");
for(const source of new Set(data[0]!.arms.map(r=>r.hash))){
  const columns=data[0]!.arms.flatMap((r,i)=>{
    const v=variants[i-1];
    return r.hash===source?[v?name(v.id)+" "+v.rank:"Trắng"]:[];
  });
  line.push("", "Mã luật khi đo riêng "+source+" · "+columns.join(", ")+".");
}
writeFileSync(process.env.CAP+"/bang.md",line.join("\n")+"\n");
console.log(warnings,flags);
