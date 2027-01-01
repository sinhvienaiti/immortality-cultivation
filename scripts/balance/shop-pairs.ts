import { fork, execFileSync } from "node:child_process";
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { RANKS, type StockId, type Rank } from "../../src/content/data/shop-ranks";
import type { LocalState, World } from "../../src/content/types";
import { isEscort, stockPrice } from "../../src/sim/shop-ranks";
import { applyCommand } from "../../src/sim/world";
import { Shopper } from "./shop-policy";
import { runSurvival } from "./survival-bot";

export const speeds=[20,35,60] as const;
export const variants=SHOP_ITEMS.flatMap(id=>RANKS.map(rank=>({id,rank})));
export type Variant=typeof variants[number];
export const bots={20:"novice",35:"standard",60:"fast"} as const;
export const setup={policy:"mobile",preset:"balanced",arena:"open",skills:DEFAULT_SKILLS,iceRain:"lotus"} as const;
export type Speed=typeof speeds[number];

export interface Wave { start:number; loss:number; clear:number|null; hp:number; max:number }
class Trace {
  waves:Wave[]=[];
  private hp=0;
  observe=(w:World,l:LocalState)=>{
    const n=w.waves.index;
    if(n && n>this.waves.length) this.waves.push({start:w.waves.startedAt,loss:0,clear:null,hp:l.hp,max:l.hpMax});
    const row=this.waves[n-1];
    if(row){
      row.loss+=Math.max(0,this.hp-l.hp);
      row.hp=l.hp; row.max=l.hpMax;
      // The scheduled break can leave members of this cohort alive into later waves.
      for(let i=n;i>=1;i--){
        const r=this.waves[i-1]!;
        if(r.clear!==null) continue;
        if(i===w.waves.total ? w.phase==="victory" :
          (i<n || w.waves.groupsSpawned>=w.waves.groupsTotal) && !w.waves.liveByWave[i] &&
          !w.spawn.pending.some(p=>p.wave===i) && !w.survival!.portals.some(p=>p.wave===i)) r.clear=w.tick-r.start;
      }
    }
    this.hp=l.hp;
  };
}

// One isolated purchase with its exact price supplied by the experiment.
// Same wallet, combat hand, deck, menu time and cards as the no-purchase arm.
class Isolated extends Shopper {
  constructor(readonly variant?:{id:StockId;rank:Rank}) { super(()=>0); }
  override choose(w:World):undefined {
    if(w.tick || !this.variant) return;
    const {id,rank}=this.variant;
    w.shop.stalls![0]!.ranks[SHOP_ITEMS.indexOf(id)]=rank;
    w.economy.wallets[0]!.linhSa+=stockPrice(w,0,id);
    applyCommand(w,isEscort(id)?{type:"place",seat:0,mech:id,slot:0}:{type:"buy",seat:0,item:id});
    const installed=isEscort(id)?w.mechanisms.slots[0]!.rank:w.consumables.seats[0]!.slots[0]!.ranks?.[0];
    if(installed!==rank) throw Error("missing treatment");
  }
}

export function measure(seed:number,wpm:Speed,v?:Variant){
  const trace=new Trace();
  const shopper=new Isolated(v);
  const r=runSurvival({...setup,seed,bot:bots[wpm],shopWpm:wpm,shop:2,shopper,shopProbe:trace.observe});
  if(r.header.seats[0]!.profile.e!==wpm || Object.keys(r.stats.rejected).some(k=>/^(buy|place):/.test(k))) throw Error("invalid arm");
  return {seed,wpm,win:Number(r.outcome==="victory"),hp:r.hp,max:r.hpMax,end:r.endTick,waves:trace.waves,hash:r.header.rulesHash};
}
export type Trial=ReturnType<typeof measure>;
export type Pair={seed:number;wpm:Speed;arms:Trial[]};
export const pathFor=(mode:string,n:number)=>process.env.CAP+"/"+mode+"-"+n+".jsonl";
export function rows<T>(mode:string):T[]{
  return [1,2].flatMap(n=>{
    const path=pathFor(mode,n);
    return existsSync(path)?readFileSync(path,"utf8").split("\n").filter(Boolean).map(line=>JSON.parse(line) as T):[];
  });
}
export async function waitForPerf(){
  for(;;){
    try { execFileSync("pgrep",["-f","[h]eavy.sh --perf"]); }
    catch(e){ if((e as {status:number}).status===1) return; throw e; }
    await sleep(15000);
  }
}

export async function workers(mode:string,run:(seed:number,wpm:Speed)=>unknown){
  const args=process.argv.slice(2);
  const arg=(key:string)=>args.find(a=>a.startsWith("--"+key+"="))?.split("=")[1];
  const worker=Number(arg("worker"));
  if(arg("jobs")!=="2" || !process.env.CAP) throw Error("Set CAP and --jobs=2");
  if(!worker){
    await Promise.all([1,2].map(n=>new Promise<void>((resolve,reject)=>{
      const child=fork(process.argv[1]!,[...args,"--worker="+n]);
      child.on("exit",code=>code===0?resolve():reject(Error("worker "+code)));
    })));
    return;
  }
  const file=pathFor(mode,worker);
  const done=new Set(rows<Pair>(mode).map(p=>p.seed+"/"+p.wpm));
  for(let seed=worker;seed<=Number(arg("count")??200);seed+=2) for(const wpm of speeds){
    if(done.has(seed+"/"+wpm)) continue;
    await waitForPerf();
    const result=await run(seed,wpm) as object;
    appendFileSync(file,JSON.stringify({seed,wpm,...result})+"\n");
    if(seed<=2||seed%10===0) console.log(mode,seed,wpm,new Date().toISOString());
  }
}
