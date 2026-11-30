/** Phiếu 602b: đo đường tự nhiên của từng điểm, không đổi tốc độ/cân bằng. */
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { arenaSpawnPoints, insideArena } from "../../src/sim/arena";
import { dist, mmToU } from "../../src/sim/fixed";
import { spawnBeast } from "../../src/sim/spawn";
import { createWorld, step } from "../../src/sim/world";
import { survivalHeader } from "./survival-bot";
const table=arenaSpawnPoints("open");
const rows=[];
for(const [edge,points] of [["top",table.arc],["left",table.left],["right",table.right]] as const) for(const [index,p] of points.entries()) {
  const h=survivalHeader({seed:1,preset:"balanced",bot:"standard",policy:"stand",arena:"open"});
  const w=createWorld(stage,h.seed,h),hero=w.heroes![0]!;
  const b=spawnBeast(w,"phong-lang","A",{wave:1,x:p.x,z:p.z});
  let arrivalTick:number|null=null, remaining600Mm=0, moved120Mm=0;
  const initial=dist(b.x,b.z,hero.x,hero.z);
  for(let tick=1;tick<=2400;tick++) {
    step(w);
    if(!insideArena(b.x,b.z,"open"))throw new Error(`${edge}/${index}: ngoài sân`);
    const remaining=dist(b.x,b.z,hero.x,hero.z);
    if(tick===120)moved120Mm=Math.round((initial-remaining)/mmToU(1));
    if(tick===600)remaining600Mm=Math.round(remaining/mmToU(1));
    if(arrivalTick===null && remaining<=mmToU(2000))arrivalTick=tick;
  }
  rows.push({edge,index:index+1,xMm:p.x/mmToU(1),zMm:p.z/mmToU(1),distanceMm:Math.round(initial/mmToU(1)),moved120Mm,remaining600Mm,arrivalTick});
}
console.log(JSON.stringify(rows,null,2));
if(rows.some(r=>r.moved120Mm<1000 || r.arrivalTick===null))process.exitCode=1;
