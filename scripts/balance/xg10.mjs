/** From the game root under heavy.sh --cores=2: node --import tsx scripts/balance/xg10.mjs --jobs=2 measure|verify|report */
import assert from "node:assert/strict";
import { fork, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { eventPlan } from "../../src/content/data/run-events.ts";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry.ts";
import { runSurvival } from "./survival-bot.ts";

const [jobs, mode, worker] = process.argv.slice(2);
assert(jobs === "--jobs=2" && ["measure","verify","report"].includes(mode));
const output = "../../../typing-game-review/captures/tu-tien/xg10/";
const speeds = [[15,"child"], [20,"novice"], [25,"novice"], [30,"standard"],
  [35,"standard"], [45,"skilled"], [60,"fast"], [70,"fast"]];
const matrix = [
  ...speeds.map(([wpm,bot]) => ({wpm,bot,preset:"balanced",n:200})),
  ...["relax","learn","challenge"].map(preset => ({wpm:35,bot:"standard",preset,n:100})),
];
const plans = [null];
for (let i = 1; i <= 200; i++) plans.push(eventPlan(i, plans.at(-1)?.ids));
const file = i => ".xg10-" + i + ".jsonl";
const rows = i => existsSync(file(i)) ? readFileSync(file(i),"utf8").split("\n").filter(Boolean).map(JSON.parse) : [];
const key = r => [r.preset,r.wpm,r.seed].join("-");
const base = { policy:"stand", arena:"open", skills:DEFAULT_SKILLS, iceRain:"lotus" };

async function waitForPerf() {
  for (;;) {
    const check = spawnSync("pgrep",["-f","[h]eavy.sh --perf"]);
    if (check.status === 1) return;
    assert.equal(check.status,0);
    await sleep(5000);
  }
}

function play(options,policy) {
  const plan = plans[options.seed];
  const events = [];
  let lastHp, current;
  const run = runSurvival({...options, encounter:{policy,previous:plan.previous}}, (world,local) => {
    // Local reads the preceding tick's hits before the new world's events.
    if (current) current.lost += Math.max(0,lastHp-local.hp)*100/local.hpMax;
    lastHp = local.hp;
    for (const e of world.events.lastTick()) {
      if (e.type !== "run-event") continue;
      if (e.status === "offer") {
        current = {id:e.id,lost:0,status:"offer",gold:0};
        events.push(current);
      } else if (e.status === "start") {
        current.lost = 0;
        current.started = true;
      } else if (e.status !== "progress") {
        assert.equal(current.id,e.id);
        Object.assign(current,{status:e.status,gold:e.gold});
        current = undefined;
      }
    }
    return false;
  });
  assert.notEqual(run.outcome,"timeout",JSON.stringify(options));
  assert.equal(run.header.seats[0].profile.e,options.wpm);
  assert.deepEqual(run.header.runEvents,plan);
  assert(!current && !Object.keys(run.stats.rejected).some(k=>k.startsWith("run-event:")));
  if (policy === "pass") assert(events.every(e => !e.started && !e.gold));
  return {win:run.outcome==="victory",tick:run.endTick,events};
}

if (mode === "report") {
  report([...rows(0),...rows(1)]);
} else if (!worker) {
  await Promise.all(["0","1"].map(i => new Promise((resolve,reject) => {
    fork(fileURLToPath(import.meta.url),[jobs,mode,i]).on("exit",code => code===0 ? resolve() : reject(Error(String(code))));
  })));
} else if (mode === "verify") {
  const before = await import("../../.base-xg10/scripts/balance/survival-bot.ts");
  for (let seed=1+Number(worker);seed<=80;seed+=2) {
    await waitForPerf();
    const opts = {...base,seed,bot:["child","novice","standard","fast"][seed%4],preset:"balanced"};
    const a = before.runSurvival(opts), b = runSurvival(opts);
    assert.equal(a.header.rulesHash,b.header.rulesHash);
    assert.deepEqual(a.checkpoints,b.checkpoints);
    assert.equal(a.outcome,b.outcome);
  }
  console.log(worker,"40/40");
} else {
  const done = new Set(rows(worker).map(key));
  for (const {wpm,bot,preset,n} of matrix) {
    for (let seed=1+Number(worker);seed<=n;seed+=2) {
      const row = {preset,wpm,seed};
      if (done.has(key(row))) continue;
      await waitForPerf();
      const opts = {...base,...row,bot};
      appendFileSync(file(worker),JSON.stringify({...row,take:play(opts,"take"),pass:play(opts,"pass")})+"\n");
      if (seed%50 < 2) console.log(worker,preset,wpm,seed);
    }
  }
}

function report(all) {
  const byKey = new Map(all.map(r=>[key(r),r]));
  assert.equal(byKey.size,all.length);
  assert.equal(all.length,matrix.reduce((n,g)=>n+g.n,0));
  const fmt = x => x.toFixed(2).replace(".",",");
  const names = {balanced:"Balanced",relax:"Relax",learn:"Learn",challenge:"Challenge"};
  const lines = ["# xg10 · Đo biến cố Sinh tồn","",
    "Mỗi cặp dùng cùng hạt, tốc độ, bộ chiêu mặc định và lịch sử. Đứng tại chỗ trên sân mở, Lotus, tắt feel. Hạt 1 đến 200 cho Balanced, 1 đến 100 cho từng mức còn lại. Mỗi nhánh đều chờ đọc. Bỏ hết từ chối sau khi đọc, nhận hết thử cả hai đề nghị kể cả khi có thể gõ hỏng.",
    "", "## Kết quả theo cặp hạt","",
    "| Mức | Từ/phút | Nhận thắng | Bỏ thắng | Lệch (điểm %) | Thua → thắng | Thắng → thua |",
    "|---|---:|---:|---:|---:|---:|---:|"];
  const typing = ["","## Hoàn thành trên số lần hiện đề nghị","",
    "Mẫu số gồm cả khi bỏ dở, hết giờ hoặc bị ngắt. Mua thành công mới tính cho thương nhân. Đếm trên nhánh nhận, không tính những lần chưa được mời.","",
    "| Mức | Từ/phút | Thương nhân | Thú báu | Phong ấn | Tiếng vọng |",
    "|---|---:|---:|---:|---:|---:|"];
  const risks = ["","## Vàng và máu trong thời gian hiệu lực","",
    "Vàng là phần thưởng tăng thêm, tính cả lần không hạ quái. Cộng mức giảm máu qua từng tick theo % máu tối đa, không trừ phần hồi ở tick sau. Tỉ số là tổng vàng chia tổng điểm phần trăm máu mất, dấu — khi không mất máu. Đây là tổn thất quan sát được trong cửa sổ, không suy ra sát thương do riêng biến cố gây ra.","",
    "| Mức | Từ/phút | Trăng / Sương (lượt) | Vàng TB Trăng / Sương | % máu mất TB Trăng / Sương | Vàng mỗi 1% máu Trăng / Sương |",
    "|---|---:|---:|---:|---:|---:|"];
  const failed = [];
  for (const {wpm,preset,n} of matrix) {
    const pairs = Array.from({length:n},(_,i)=>byKey.get(key({wpm,preset,seed:i+1})));
    const count = f => pairs.filter(f).length;
    const take = count(r=>r.take.win), pass = count(r=>r.pass.win), diff = 100*(take-pass)/n;
    const label = "| "+names[preset]+" | "+wpm+" | ";
    lines.push(label+[take+"/"+n,pass+"/"+n,fmt(diff),count(r=>r.take.win&&!r.pass.win),count(r=>r.pass.win&&!r.take.win)].join(" | ")+" |");
    if (Math.abs(diff)>4) failed.push(preset+" "+wpm+" · lệch thắng");
    const events = pairs.flatMap(r=>r.take.events);
    typing.push(label+["merchant","treasure","seal","echo"].map(id=>{
      const offers = events.filter(e=>e.id===id);
      const wins = offers.filter(e=>e.status==="won").length, total = offers.length;
      if (wpm<=35 && (!total || wins*100<60*total)) failed.push(preset+" "+wpm+" · "+id);
      return total ? wins+"/"+total+" ("+fmt(100*wins/total)+"%)" : "—";
    }).join(" | ")+" |");
    const stats = ["moon","fog"].map(id=>{
      const rows = events.filter(e=>e.id===id && e.started);
      assert(rows.length);
      const sum = field => rows.reduce((v,e)=>v+e[field],0);
      return {n:rows.length,gold:sum("gold")/rows.length,hp:sum("lost")/rows.length,
        ratio:sum("lost") ? fmt(sum("gold")/sum("lost")) : "—"};
    });
    if (stats[0].gold<stats[1].gold) failed.push(preset+" "+wpm+" · vàng");
    risks.push(label+["n","gold","hp","ratio"].map(field=>stats.map(r=>["gold","hp"].includes(field)?fmt(r[field]):r[field]).join(" / ")).join(" | ")+" |");
  }
  writeFileSync(output+"bang.md",[...lines,...typing,...risks,"",
    failed.length ? "Chưa đạt ở "+failed.join(", ")+".":"Đạt cả ba ngưỡng về chênh lệch thắng, tỉ lệ hoàn thành và vàng trung bình.",""].join("\n"));
  console.log(all.length,"cặp",failed);
  if (failed.length) process.exitCode = 1;
}
