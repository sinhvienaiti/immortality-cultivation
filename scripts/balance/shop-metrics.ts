import { bots, rows, setup, speeds, variants, type Pair, type Speed, type Trial } from "./shop-pairs";
import { survivalHeader } from "./survival-bot";
import type { Benefit } from "./shop-policy";

export const mean = (xs: number[]) => xs.reduce((a,b)=>a+b,0)/xs.length;

// Large-sample, two-sided paired 95% interval. One observation per seed.
export function paired(differences: number[]) {
  const n=differences.length;
  const avg=mean(differences);
  const ss=differences.reduce((s,x)=>s+(x-avg)**2,0);
  return {mean:avg, n, margin:n>1 ? 1.96*Math.sqrt(ss/(n*(n-1))) : NaN};
}

export function checkKeys(data:{seed:number;wpm:Speed}[], count=200){
  const keys=new Set(data.map(p=>p.wpm+"/"+p.seed));
  if(keys.size!==data.length || data.length!==count*speeds.length) throw Error("Incomplete or duplicate seed matrix");
  for(const speed of speeds) for(let i=1;i<=count;i++) if(!keys.has(speed+"/"+i)) throw Error("Missing "+speed+"/"+i);
}

export function checkTrials({seed,wpm,arms}:Pair,hashes:readonly string[]){
  if(hashes.length!==variants.length+1 || arms.length!==hashes.length ||
    arms.some((r,i)=>r.seed!==seed || r.wpm!==wpm || r.hash!==hashes[i] || !r.waves.length ||
      ![0,1].includes(r.win) || r.hp!==r.waves.at(-1)?.hp || r.max!==r.waves.at(-1)?.max ||
      (r.win && r.waves.some(w=>w.clear===null)) ||
      r.waves.some(w=>w.max<=0 || w.hp<0 || w.hp>w.max || w.loss<0 || (w.clear!==null && w.clear<=0))))
    throw Error("Invalid treatment or mixed rule versions "+seed+"/"+wpm);
}

export function currentRules(){
  return survivalHeader({...setup,bot:bots[20],shopWpm:20,shop:2,seed:1}).rulesHash;
}

export function calibration(){
  const data=rows<Pair>("calibrate").sort((a,b)=>a.seed-b.seed);
  checkKeys(data);
  // By default every column must use the running rules. For a selective rerun
  // pin the source hash of each unchanged column explicitly, never per seed.
  const current=currentRules();
  const hashes=process.env.SHOP_SOURCES?.split(",") ?? Array(variants.length+1).fill(current);
  if(!hashes.includes(current)) throw Error("Missing current calibration");
  for(const pair of data) checkTrials(pair,hashes);
  return data;
}

// A wave contributes its remaining health fraction at a common pace.
// Measure that pace in the no-item arm. No item coefficients or win bonus.
export function benefitTable(pairs:Pair[]):Benefit{
  if(!pairs.length || pairs.some(p=>p.wpm!==pairs[0]!.wpm)) throw Error("Expected a single speed");
  const waves=Math.max(...pairs.map(p=>p.arms[0]!.waves.length));
  const pace=Array.from({length:waves},(_,i)=>{
    const times=pairs.flatMap(p=>p.arms[0]!.waves[i]?.clear ?? []);
    return times.length ? mean(times) : 0;
  });
  const score=(r:Trial)=>r.waves.reduce((sum,w,i)=>
    sum+(w.clear ? w.hp/w.max*(pace[i]??0)/w.clear : 0),0);
  const values=variants.map((_,i)=>mean(pairs.map(p=>score(p.arms[i+1]!)-score(p.arms[0]!))));
  return (id,rank)=>values[variants.findIndex(v=>v.id===id && v.rank===rank)]!;
}

// Secondary endpoint. A survivor can take more cumulative damage after a heal.
export function netLoss(trial:Trial, index:number):number | undefined {
  const wave=trial.waves[index];
  if(!wave) return;
  return (trial.waves[index-1]?.hp ?? wave.max)-wave.hp;
}
