import { readFileSync } from "node:fs";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { isEscort } from "../../src/sim/shop-ranks";
import { benefitTable, calibration, checkKeys, currentRules } from "./shop-metrics";
import { bots, rows, setup, speeds, variants, waitForPerf, workers, type Speed } from "./shop-pairs";
import { Shopper, type DosePolicy, type Benefit } from "./shop-policy";
import { runSurvival } from "./survival-bot";

export const modes=["off","shop","stock"] as const;
export type Mode=typeof modes[number];

function play(seed:number,wpm:Speed,mode:Mode,benefit:Benefit,policy:DosePolicy="A"){
  const shopper=new Shopper(benefit,wpm,policy);
  let deals=0, changed=0, lastBreak=-1, lastRoll=-1;
  const result=runSurvival({...setup,seed,bot:bots[wpm],shopWpm:wpm,shopper,
    shop:mode==="off"?undefined:2,stock:mode==="stock"?2:undefined,
    shopProbe(w){
      const stall=w.shop.stalls?.[0];
      const roll=stall?.rolls??0;
      if(lastBreak===w.shop.breakId && lastRoll===roll) return;
      shopper.enterBreak(w);
      lastBreak=w.shop.breakId;
      lastRoll=roll;
      if(stall?.ids && new Set(stall.ids).size<stall.ids.length) changed++;
      deals++;
    },
  });
  const {buys,ticks,openTicks,readTicks,tradeTicks,rolls,holds,upgrades,contests,upgradeWins,noPurchase}=shopper;
  const {outcome,economy,stats,header}=result;
  if((header.shop===2)!==(mode!=="off") || (header.stock===2)!==(mode==="stock") || header.seats[0]!.profile.e!==wpm)
    throw Error("Wrong mode or speed");
  return {mode,policy,seed,wpm,outcome,earned:economy.earned,buys,ticks,openTicks,readTicks,tradeTicks,rolls,holds,upgrades,
    contests,upgradeWins,noPurchase,deals,changed,rejected:stats.rejected,hash:header.rulesHash};
}
export type Run=ReturnType<typeof play>;
export type Study={seed:number;wpm:Speed;runs:Run[]};

// The archived calibration JSONL is optional for the two-policy experiment.
function publishedBenefits(){
  const doc=readFileSync(new URL("../../../../docs/games/tu-tien/design/SHOP_BAC.md",import.meta.url),"utf8");
  const lines=doc.split("\n");
  const values=variants.map(({id,rank})=>{
    const name=(isEscort(id)?MECHANISM_DEFS[id]:CONSUMABLE_DEFS[id]).name;
    const matches=lines.filter(line=>line.startsWith("| "+name+" "+rank+" |"));
    const cells=matches[0]?.split("|").slice(2,-1)??[];
    if(matches.length!==1 || cells.length!==speeds.length) throw Error("Missing or repeated row "+name+" "+rank);
    return cells.map(cell=>{
      const value=cell.trim().match(/^(-?\d+,\d+) · \d+$/);
      if(!value) throw Error("Invalid benefit "+cell);
      return Number(value[1]!.replace(",","."));
    });
  });
  return new Map<Speed,Benefit>(speeds.map((speed,k)=>[speed,(id,rank)=>
    values[variants.findIndex(v=>v.id===id && v.rank===rank)]![k]!]));
}

if(process.argv.includes("--decisions")){
  const benefits=publishedBenefits();
  const policies=["A","B"] as const;
  await workers("decisions",async(seed,wpm)=>{
    const runs:Run[]=[];
    for(const policy of policies){
      await waitForPerf();
      runs.push(play(seed,wpm,"shop",benefits.get(wpm)!,policy));
    }
    return {runs};
  });
  if(!process.argv.some(arg=>arg.startsWith("--worker="))){
    const studies=rows<Study>("decisions");
    checkKeys(studies);
    const hash=currentRules();
    for(const {seed,wpm,runs} of studies){
      if(runs.length!==2 || runs.some((r,i)=>r.seed!==seed || r.wpm!==wpm || r.policy!==policies[i] ||
        r.mode!=="shop" || r.hash!==hash || r.noPurchase<0 || r.upgradeWins+r.noPurchase>r.contests ||
        r.upgradeWins>r.upgrades || Object.keys(r.rejected).some(k=>/^(buy|place|upgrade|shop-hold|shop-roll):/.test(k))))
        throw Error("Invalid decisions "+seed+"/"+wpm);
    }
    for(const policy of policies) for(const wpm of speeds){
      const runs=studies.flatMap(s=>s.runs.filter(r=>r.wpm===wpm && r.policy===policy));
      const sum=(key:"contests"|"upgradeWins"|"noPurchase")=>runs.reduce((n,r)=>n+r[key],0);
      console.log({policy,wpm,contests:sum("contests"),upgradeWins:sum("upgradeWins"),noPurchase:sum("noPurchase")});
    }
  }
} else {
  const data=calibration();
  const benefits=new Map(speeds.map(speed=>[speed,benefitTable(data.filter(p=>p.wpm===speed))]));
  await workers("study",async(seed,wpm)=>{
    const runs:Run[]=[];
    for(const mode of modes){
      await waitForPerf();
      runs.push(play(seed,wpm,mode,benefits.get(wpm)!));
    }
    return {runs};
  });
}
