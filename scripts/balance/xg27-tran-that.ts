/** Chạy từ thư mục game bằng node --import tsx scripts/balance/xg27-tran-that.ts [--serve]. */
import assert from "node:assert/strict";
import { runSurvival } from "./survival-bot";
import { playback } from "./xg27-playback";

const skills = ["ngu-kiem-giang","hoi-kiem-ho-than","frost-lance","van-kiem"] as const;
let peak = 0, at = 0, ready = false;
const busiest: Record<string, { live:number, tick:number }> = {};
// Máy quay sân mở đứng yên: chạy vòng chữ nhật quanh chỗ ra quân để quái không ra ngoài khung.
const M=60000;
const loop=(l:{x:number;z:number})=>{
  const x=l.x/M, z=l.z/M;
  if(z<=-23.4) return x<7.4 ? 8 : 2;
  if(z>=-16.6) return x>-7.4 ? 4 : 1;
  return x>0 ? 2 : 1;
};
const run = runSurvival({
  seed:3, bot:"standard", arena:"open", skills, policy:"mobile", preset:"challenge",
  iceRain:"lotus", evenHits:1, recordLog:true,
  // Giữ tuyệt chiêu. Từ đợt 4 chờ đủ 40 con rồi gõ tiếp.
  steer:(_w,l)=>loop(l),
  xd01:{choose:(w,v)=>w.waves.index>=3 && !ready ? undefined : v, release:()=>ready, observe:()=>{}},
}, w=>{
  const live = w.beasts.live;
  if (live>=40) ready=true;
  if (live>peak) { peak=live; at=w.tick; }
  for (const e of w.events.lastTick()) if (e.type==="hit" && e.skill && live>(busiest[e.skill]?.live??0))
    busiest[e.skill]={live,tick:e.tick};
  return false;
});
console.log({peak,at,busiest});
assert(peak>=40 && skills.every(id=>busiest[id]));
const runner = playback(run.header,run.log!);
for(let i=0;i<run.simulatedTicks;i++){ runner.tick(); runner.drain(); }
assert.deepEqual({tick:runner.world.tick,...runner.hashes()},run.checkpoints.at(-1));
console.log("Khớp trang trận", runner.hashes());

if(process.argv.includes("--serve")){
  const {createServer}=await import("vite");
  const server=await createServer({
    server:{host:"127.0.0.1",port:3977,strictPort:true,open:false},
    plugins:[{
      name:"xg27-playback", enforce:"pre",
      transform(code,id){
        if(!id.endsWith("/src/app/app.ts")) return;
        const start="const runner = createMatchRunner(header, stage);";
        assert(code.includes(start));
        return 'import { playback } from "/scripts/balance/xg27-playback.ts";\n'+
          code.replace(start,()=>`const runner = playback(${JSON.stringify(run.header)},${JSON.stringify(run.log)});`);
      },
    }],
  });
  await server.listen();
  console.log("http://127.0.0.1:3977/?mode=survival&arena=open&preset=challenge&seed=3&review=0&q=high&four="+skills.join(","));
}
