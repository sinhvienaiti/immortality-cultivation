// node --import tsx scripts/living/verify.ts --jobs=2 [--runaway]
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { livingHeader } from "../../src/sim/living/common";
import { createDragon,stepDragon } from "../../src/sim/living/dragon";
import { createEcho,stepEcho } from "../../src/sim/living/echo";
import { createRunaway,stepRunaway } from "../../src/sim/living/runaway";
import { dragonReader,forgeReader,runnerReader } from "./readers";

const runners = process.argv.includes("--runaway");
const speeds = runners ? [15,20,25,30,35,45,53,60,70,90] : [25,35,70];
const policies = runners ? ["mix","gate"] : ["read","hear","two","meaning","hint"];
const part = Number(process.argv.find(s=>s.startsWith("--part="))?.slice(7));
const sample = 100;
function match<S extends {tick:number;result:string;events:unknown[];completed:number}>(
  create:()=>S, step:(state:S,key?:string)=>void, read:(state:S)=>string) {
  const s = create();
  const keys = new Map<number,string>();
  const trace = [JSON.stringify(s.events)];
  while (s.result === "playing") {
    assert(s.tick < 22000);
    const key = read(s);
    if (key) keys.set(s.tick+1,key);
    step(s,key);
    if (s.events.length) trace.push(JSON.stringify([s.tick,s.events]));
  }
  const replay = create();
  let index = 0;
  assert.equal(trace[index++],JSON.stringify(replay.events));
  for (let i=1;i<=s.tick;i++) {
    step(replay,keys.get(i));
    if (replay.events.length) assert.equal(trace[index++],JSON.stringify([i,replay.events]));
  }
  assert.equal(index,trace.length);
  assert.deepEqual(replay,s);
  const idle = create();
  while (idle.result === "playing" && idle.tick < 22000) step(idle);
  assert.equal(idle.result,"lost");
  return { win:Number(s.result==="won"),ticks:s.tick,words:s.completed };
}

function play(wpm:number,seed:number,policy:string) {
  if (policy === "read") {
    const h = livingHeader("word-dragon",seed,wpm);
    return match(()=>createDragon(h),stepDragon,dragonReader(wpm));
  }
  if (policy === "gate" || policy === "mix") {
    const h = livingHeader("runaway-words",seed,wpm);
    return match(()=>createRunaway(h),stepRunaway,runnerReader(wpm,seed,policy));
  }
  const h = livingHeader("echo-forge",seed,wpm,policy==="hear"||policy==="two");
  return match(()=>createEcho(h),stepEcho,forgeReader(wpm,seed,policy==="two"||policy==="hint"));
}

type Row = ReturnType<typeof play> & {wpm:number; seed:number; policy:string};
if (part) {
  const rows: Row[] = [];
  for (const wpm of speeds) for (const policy of policies) for (let seed=part;seed<=sample;seed+=2)
    rows.push({wpm,seed,policy,...play(wpm,seed,policy)});
  console.log(JSON.stringify(rows));
} else {
  assert(process.argv.includes("--jobs=2"));
  const rows = (await Promise.all([1,2].map(async n => JSON.parse((await promisify(execFile)(process.execPath,
    ["--import","tsx",process.argv[1]!,"--part="+n,...(runners ? ["--runaway"] : [])])).stdout) as Row[]))).flat();
  const errors: string[] = [];
  for (const wpm of speeds) for (const policy of policies) {
    const group = rows.filter(r=>r.wpm===wpm && r.policy===policy);
    assert.equal(group.length,sample);
    const wins = group.reduce((n,r)=>n+r.win,0);
    const times = group.map(r=>r.ticks).sort((a,b)=>a-b);
    const min = times[0]!, max = times.at(-1)!;
    const median = (times[49]!+times[50]!)/2;
    console.log(wpm,policy,wins,[min,median,max].map(t=>(t/60).toFixed(2)).join("/"));
    if (policy==="read" && (min<10800 || max>18000 || wins<80)) errors.push("read "+wpm);
    if (policy==="mix" && (wins<80 || wins>92)) errors.push("mix "+wpm);
    if (!runners && policy!=="read" && (wins<80 || wins>95)) errors.push(policy+" "+wpm);
  }
  assert.deepEqual(errors,[]);
}
