/** One fresh process per run: table overrides never reach a slot control or another point. */
import { pathToFileURL } from "node:url";
import { installProbeHooks } from "./583b-hooks";
import { finishProbe, configureProbe, probe, setTimingE, timingContext } from "./583b-observe";
import type { SurvivalOptions } from "./survival-bot";

export interface Overrides { cooldownMs?:number; dropScale?:number; attackPower?:number; noCluster?:boolean; attackMin?:number; quickMs?:number; trialTimeScale?:number }
export interface Job {options:SurvivalOptions; overrides?:Overrides; timing?:boolean;diagnostic?:boolean}
export async function runJob(job:Job){
  if(job.options.skillMode!=="talisman" && (job.overrides || job.diagnostic || job.timing))throw new Error("583b refuses overrides or hooks in slots");
  const hook=job.options.skillMode==="talisman"?installProbeHooks(job.overrides?.attackMin,job.overrides?.noCluster,job.overrides?.trialTimeScale,job.timing):undefined;
  const {runSurvival,survivalHeader}=await import("./survival-bot");
  const {TALISMAN_RULES,DAMAGE}=await import("../../src/content/rules");
  // Full clone passed across the child boundary, then copied into the existing module object.
  const rules=JSON.parse(JSON.stringify(TALISMAN_RULES));
  const o=job.overrides??{};configureProbe(o.noCluster??false);
  if(o.cooldownMs!==undefined)rules.cooldown.realmMs=o.cooldownMs;
  if(o.dropScale!==undefined){for(const [key,base] of Object.entries({swarm:30,small:150,medium:400}))rules.drop[key].chanceBps=Math.round(base*o.dropScale);}
  if(o.attackPower!==undefined)for(const key of ["cloudpiercer","swordfall-formation","crescent-barrage","celestial-sword-rain"])rules.damagePm[key]=o.attackPower*1000;
  if(o.quickMs!==undefined)rules.quick.maxMs=o.quickMs;
  if(job.options.skillMode==="talisman")Object.assign(TALISMAN_RULES,rules);
  const capOverride={clusterCapPct:o.noCluster?null:DAMAGE.clusterCapPct,scope:"talisman hits only; slot1 unchanged",trialTimeScale:o.trialTimeScale??1};
  if(job.timing){
    const {BotTrial,trialSources}=await import("./survival-trial");
    const {drawTrial,gradeTrial}=await import("../../src/sim/realm");
    const {buildTrial}=await import("../../src/app/trial-build");
    const {createWorld}=await import("../../src/sim/world");
    const {THANH_THACH_AI}=await import("../../src/content/data/stage-m0a");
    const sources=trialSources();
    for(const E of [15,25,35,60])for(const quick of [true,false])for(const kind of quick?["question","truth"] as const:["scripture","mend","question","truth"] as const){
      const header=survivalHeader(job.options),world=createWorld(THANH_THACH_AI,8317+E,header);
      (world.talismans! as unknown as {trialE:number}).trialE=E;setTimingE(E);
      const hand=new BotTrial(8317+E,"standard");
      for(let i=0;i<200;i++){
        for(const key of Object.keys(world.talismans!.trialWordUses))delete world.talismans!.trialWordUses[Number(key)];world.talismans!.lastTrialKind=undefined;
        const tier=quick?"mortal":["mortal","spirit","heaven"][i%3] as "mortal"|"spirit"|"heaven";
        let draw;do{draw=drawTrial(world,tier,quick);}while(draw?.kind!==kind);
        const realm={...draw,quick,talisman:quick?"sword-ward":"cloudpiercer",ownerSeat:0,uid:1,openTick:0,aim:null,origin:{x:0,z:0},results:{},waitingSeats:[0]} as import("../../src/content/types").TalismanRealm;
        timingContext(quick,tier,E);
        const sheet=buildTrial(realm,header.deck,sources.vocab,sources.passages),a=hand.answer(sheet,header.deck);
        probe.trials.at(-1)!.grade=gradeTrial([{type:"trial-result",seat:0,uid:1,...a.score,quit:false}],realm).grade;
      }
    }
    hook?.deregister();return {timing:probe.trials,rules,capOverride};
  }
  const run=runSurvival(job.options),diagnostic=job.diagnostic?finishProbe():undefined;
  const all=finishProbe();
  const result={run,capOverride,rules:job.options.skillMode==="talisman"?rules:undefined,diagnostic,
    audit:{castDamage:all.casts.reduce((n,c)=>n+c.actual,0),eventDamage:run.talismanDamage??0}};
  hook?.deregister();return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)process.stdout.write(JSON.stringify(await runJob(JSON.parse(process.argv[2]!)))+"\n");
