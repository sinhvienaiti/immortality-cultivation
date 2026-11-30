/** Ticket 583b: resumable OFAT measurements, at most four isolated children. */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import type { Job, Overrides } from "./583b-worker";
import type { SurvivalRun } from "./survival-bot";

const output=fileURLToPath(new URL("../../../../docs/codex-queue/583b-sweep.json",import.meta.url));
const workerPath=fileURLToPath(new URL("./583b-worker.ts",import.meta.url));
export const AXES:{id:string;overrides:Overrides}[]=[
  {id:"baseline-583",overrides:{}},
  {id:"cooldown-12",overrides:{cooldownMs:12000}},{id:"cooldown-24",overrides:{cooldownMs:24000}},
  {id:"drop-1.0",overrides:{dropScale:1}},{id:"drop-1.5",overrides:{dropScale:1.5}},
  {id:"power-8",overrides:{attackPower:8}},{id:"no-cluster",overrides:{noCluster:true}},
  {id:"policy-ge6",overrides:{attackMin:6}},{id:"policy-ge3",overrides:{attackMin:3}},
  {id:"policy-immediate",overrides:{attackMin:0}},
  {id:"quick-6.5",overrides:{quickMs:6500}},{id:"trial-time-1.3",overrides:{trialTimeScale:1.3}},
];
export function sourceSignature():string{
  const files:string[]=[];
  const walk=(dir:string)=>{for(const ent of readdirSync(dir,{withFileTypes:true})){const p=`${dir}/${ent.name}`;if(ent.isDirectory())walk(p);else if(p.endsWith(".ts"))files.push(p);}};
  for(const dir of ["sim","local","content","typing","kit/balance","kit/platform"])walk(fileURLToPath(new URL(`../../src/${dir}`,import.meta.url)));
  for(const name of ["app","trial-build","trial-score","trial-sources"])files.push(fileURLToPath(new URL(`../../src/app/${name}.ts`,import.meta.url)));
  const h=createHash("sha256");for(const p of files.sort())h.update(p).update(readFileSync(p));return h.digest("hex");
}
export async function child(job:Job):Promise<any>{
  return new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,["--import","tsx",workerPath,JSON.stringify(job)],{stdio:["ignore","pipe","pipe"]});
    let out="",err="";const timer=setTimeout(()=>{proc.kill("SIGTERM");reject(new Error("583b child exceeded 5 minutes"));},300000);
    proc.stdout.on("data",v=>out+=v);proc.stderr.on("data",v=>err+=v);
    proc.once("error",v=>{clearTimeout(timer);reject(v);});
    proc.once("close",code=>{clearTimeout(timer);if(code!==0)reject(new Error(`583b child ${code}: ${err}`));else try{resolve(JSON.parse(out));}catch(v){reject(new Error(`${v}: ${out.slice(-400)}`));}});
  });
}
const sum=(xs:any[],f:(x:any)=>number)=>xs.reduce((s,x)=>s+f(x),0);
const pct=(a:number,b:number)=>b?a*100/b:0;
const median=(xs:number[])=>{const a=[...xs].sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]!:((a[i-1]??0)+(a[i]??0))/2;};
export function summary(results:any[]){
  const rows=results.map(v=>v.run),s=rows.filter(r=>r.bot==="standard"),c=rows.filter(r=>r.bot==="child");
  const grades=s.flatMap(r=>r.grades??[]),childGrades=c.flatMap(r=>r.grades??[]),total=sum(s,r=>r.damage.total);
  return {standard:s.length,child:c.length,cb3:pct(sum(s,r=>r.baseSwordDamage??0),total),talisman:pct(sum(s,r=>r.talismanDamage??0),total),
    activation:pct(sum(s,r=>r.uniqueFires??0),sum(s,r=>r.drops??0)),win:pct(s.filter(r=>r.outcome==="victory").length,s.length),
    nd1:median(s.map(r=>pct(r.trialMs??0,r.realTimeMs??0))),nd3:pct(grades.filter(g=>g==="backlash").length,grades.length),
    nd4:pct(childGrades.filter(g=>g==="backlash").length,childGrades.length),drops:sum(s,r=>r.drops??0)/Math.max(1,s.length),
    casts:sum(s,r=>r.fires??0)/Math.max(1,s.length),trials:grades.length,childTrials:childGrades.length,
    damage:sum(s,r=>r.talismanDamage??0),totalDamage:total,swordDamage:sum(s,r=>r.baseSwordDamage??0),
    guaranteeFires:sum(s,r=>r.guaranteeFires??0),grades:Object.fromEntries([...new Set(grades)].map(g=>[g,grades.filter(v=>v===g).length])),
    ticksRange:[Math.min(...s.map(r=>r.endTick)),Math.max(...s.map(r=>r.endTick))],
    realMsMax:Math.max(...s.map(r=>r.realTimeMs??0))};
}
function compact(result:any){
  const r=result.run;if(!r)return result;
  const {header,timing,incoming,control,cards,...run}=r;
  return {...result,run:{...run,rulesHash:header.rulesHash,cardsChosen:cards.chosen}};
}
export async function main(){
  const mode=process.argv[2]??"diagnose",signature=sourceSignature();
  let report:any;try{report=JSON.parse(readFileSync(output,"utf8"));}catch{report={ticket:"583b",startedAt:new Date().toISOString(),sourceSignature:signature,points:[],slots:{runs:[],mismatches:[]},machineSeconds:0,complete:false};}
  if(report.sourceSignature!==signature)throw new Error("583b deterministic source changed: keep checkpoint and investigate");
  const save=()=>writeFileSync(output,JSON.stringify(report,null,2)+"\n");
  const start=performance.now(),oldSeconds=report.machineSeconds;
  const pendingAllowed=()=>oldSeconds+(performance.now()-start)/1000<3*60*60;
  const pool=async(jobs:any[],run:(job:any)=>Promise<void>)=>{
    let next=0;await Promise.all(Array.from({length:4},async()=>{while(next<jobs.length&&pendingAllowed()){await run(jobs[next++]);report.machineSeconds=oldSeconds+(performance.now()-start)/1000;save();}}));
    if(next<jobs.length){report.stoppedForBudget=true;save();}
  };
  if(mode==="timing"){
    if(!report.timing)report.timing=await child({options:{skillMode:"talisman",seed:1,preset:"balanced",bot:"standard",policy:"stand"},timing:true});
  }else if(mode==="slots"){
    const baseline=JSON.parse(readFileSync(new URL("../../../../docs/codex-queue/578-baseline-slots.json",import.meta.url),"utf8"));
    if(!baseline.complete||baseline.runs.length!==200)throw new Error("Invalid 578 baseline");
    const jobs=baseline.runs.filter((r:SurvivalRun)=>!report.slots.runs.some((v:any)=>v.seed===r.seed&&v.preset===r.preset&&v.bot===r.bot&&v.policy===r.policy));
    await pool(jobs,async(expected:SurvivalRun)=>{
      const {run}=await child({options:{seed:expected.seed,preset:expected.preset,bot:expected.bot,policy:expected.policy,cardPolicy:expected.cards.policy}});
      for(const field of ["seed","checkpoints","outcome","endTick","damage"] as const)if(!isDeepStrictEqual(expected[field],run[field]))report.slots.mismatches.push(`${expected.preset}:${expected.bot}:${expected.policy}:${expected.seed}:${field}`);
      report.slots.runs.push(compact({run}).run);
      if(report.slots.runs.length%20===0)process.stdout.write(`Ô ${report.slots.runs.length}/200; khác ${report.slots.mismatches.length}\n`);
    });
    report.slots.complete=report.slots.runs.length===200&&report.slots.mismatches.length===0;
    report.slots.headerSha256=createHash("sha256").update(JSON.stringify(baseline.runs.map((r:SurvivalRun)=>r.header))).digest("hex");
  }else{
    if(mode!=="diagnose" && !report.diagnosisComplete)throw new Error("Diagnosis must complete before sweeping");
    const points=mode==="diagnose"?[AXES[0]!]:mode==="axes"?AXES:mode==="combos"?JSON.parse(process.argv[3]??"[]"):[];
    if(mode==="combos" && points.length>8)throw new Error("At most eight combinations");
    if(!points.length)throw new Error("Unknown or empty phase");
    for(const point of points){
      let data=report.points.find((v:any)=>v.id===point.id);
      if(!data){data={...point,results:[]};report.points.push(data);}
      if(!isDeepStrictEqual(data.overrides,point.overrides))throw new Error("Point changed under checkpoint");
      const tasks=[...Array.from({length:20},(_,i)=>({seed:i+1,preset:"balanced",bot:"standard"})),...Array.from({length:10},(_,i)=>({seed:i+1,preset:"relax",bot:"child"}))];
      const remaining=tasks.filter(t=>!data.results.some((r:any)=>r.run.seed===t.seed&&r.run.bot===t.bot));
      await pool(remaining,async(task)=>{
        const result=await child({options:{...task,policy:"stand",skillMode:"talisman"},overrides:point.overrides,diagnostic:point.id==="baseline-583"&&task.bot==="standard"});
        if(result.audit.castDamage!==result.audit.eventDamage)throw new Error(`Damage attribution mismatch ${JSON.stringify(result.audit)}`);
        data.results.push(compact(result));
      });
      data.results.sort((a:any,b:any)=>a.run.bot.localeCompare(b.run.bot)||a.run.seed-b.run.seed);data.summary=summary(data.results);data.complete=data.results.length===30;
      process.stdout.write(`${point.id}: ${JSON.stringify(data.summary)}\n`);save();if(!pendingAllowed())break;
    }
    if(mode==="diagnose"){
      const old=JSON.parse(readFileSync(new URL("../../../../docs/codex-queue/583-gates.json",import.meta.url),"utf8"));
      const current=report.points[0].results.filter((v:any)=>v.run.bot==="standard");
      report.baselineMismatches=[];
      for(const v of current){const ref=old.runs.find((r:SurvivalRun)=>r.seed===v.run.seed&&r.bot==="standard"&&r.preset==="balanced"&&r.policy==="stand"&&(r.seats??1)===1);
        for(const f of ["checkpoints","outcome","endTick","damage","grades","drops","fires","talismanDamage"] as const)if(!isDeepStrictEqual(ref?.[f],v.run[f]))report.baselineMismatches.push(`${v.run.seed}:${f}`);
      }
      report.diagnosisComplete=current.length===20&&report.baselineMismatches.length===0;
      if(!report.diagnosisComplete){save();throw new Error(`583b baseline differs: ${JSON.stringify(report.baselineMismatches)}`);}
    }
  }
  report.machineSeconds=oldSeconds+(performance.now()-start)/1000;save();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
