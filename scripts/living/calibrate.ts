// Diagnostic only. Same readers and seeds as verify.ts. Measure damage to an
// unlimited gate so one pass gives the whole distribution, including losses.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { livingHeader } from "../../src/sim/living/common";
import { createEcho,stepEcho } from "../../src/sim/living/echo";
import { createRunaway,stepRunaway } from "../../src/sim/living/runaway";
import { forgeReader,runnerReader } from "./readers";

const runners = process.argv.includes("--runaway");
const part = Number(process.argv.find(s=>s.startsWith("--part="))?.slice(7));
const grid = process.argv.find(s=>s.startsWith("--grid="))?.slice(7);
const speeds = grid ? grid.split(",").map(Number) : runners ? [15,20,25,30,35,45,53,60,70,90] : [25,35,70];
const capacity = 1000;
function sample(wpm:number,seed:number,policy:string) {
  if (policy==="mix") {
    const s = createRunaway(livingHeader("runaway-words",seed,wpm));
    const read = runnerReader(wpm,seed,"mix");
    const gate = s.gate;
    s.gate = capacity;
    while (s.result==="playing") stepRunaway(s,read(s));
    return { wpm,policy,pace:s.interval,gate,damage:capacity-s.gate };
  }
  const s = createEcho(livingHeader("echo-forge",seed,wpm,policy==="hear"||policy==="two"));
  const read = forgeReader(wpm,seed,policy==="two"||policy==="hint");
  const gate = s.gate;
  s.gate = capacity;
  while (s.result==="playing") stepEcho(s,read(s));
  return { wpm,policy,pace:s.pace.slot,gate,damage:s.result==="won"?capacity-s.gate:capacity };
}
const policies = runners ? ["mix"] : ["hear","two","meaning","hint"];
type Row = ReturnType<typeof sample>;
if (part) {
  const rows: Row[] = [];
  for (const wpm of speeds) for (const policy of policies)
    for (let seed=part;seed<=100;seed+=2) rows.push(sample(wpm,seed,policy));
  console.log(JSON.stringify(rows));
} else {
  assert(process.argv.includes("--jobs=2"));
  const rows = (await Promise.all([1,2].map(async n => JSON.parse((await promisify(execFile)(process.execPath,
    ["--import","tsx",process.argv[1]!,"--part="+n,...process.argv.slice(2)])).stdout) as Row[]))).flat();
  for (const wpm of speeds) for (const policy of policies) {
    const group = rows.filter(r=>r.wpm===wpm && r.policy===policy);
    const {gate,pace} = group[0]!;
    const damages = group.map(r=>r.damage).sort((a,b)=>a-b);
    const wins = (n:number)=>damages.filter(d=>d<n).length;
    const target = damages[84]!+1;
    const options = Array.from({length:6},(_,i)=>target+i-3);
    console.log(wpm,policy,pace,gate,wins(gate),options.map(n=>n+":"+wins(n)).join(" "));
  }
}
