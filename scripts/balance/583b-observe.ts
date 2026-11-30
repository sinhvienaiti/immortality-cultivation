/** Ticket 583b: process-local, read-only probes. Never imported by the shipped game. */
import type { BeastState, Cast, LocalState, SimCommand, SimEvent, World } from "../../src/content/types";
import type { HitBy } from "../../src/sim/combat";
import type { TrialSheet } from "../../src/app/trial-build";
import { DAMAGE } from "../../src/content/rules";
import { TALISMANS } from "../../src/content/data/talismans";

export interface DropProbe {
  uid:number; talisman:keyof typeof TALISMANS; tier:string; kind:string; source:string; dropTick:number;
  pickups:number[]; blocked:number; replaced:boolean; expired:boolean; burned:boolean;
  preview:boolean; liveWord:boolean; jammed:boolean; keys:number; opens:number[]; grades:string[];
  casts:number; consumed:boolean; waits:Record<string,number>; end:string;
}
export interface CastProbe {
  uid:number; talisman:string; tick:number; actionId:number; source:string; gradeDamagePm:number;
  origin:unknown; aim:unknown; victims:number[]; attempts:number; raw:number; hpBoundRaw:number;
  actual:number; cappedAttempts:number; capLoss:number; overkill:number; clusterLoss:number;
  budgetLoss:number; perBeastLoss:number;
}
export interface TrialProbe {
  kind:string; quick:boolean; tier:string; e:number; wpm:number; neededMs:number; limitMs:number;
  expectedMs:number; elapsedMs:number; keys:number; grade?:string; timedOut:boolean; slips:number;
  allowedSlips:number; questionErrors:number; accBps:number; speedBps:number; uid:number;
}
export const probe={drops:[] as DropProbe[],casts:[] as CastProbe[],trials:[] as TrialProbe[],
  pity:{} as Record<string,number>,resets:[] as {tick:number;wave:number;half:number;source:string}[],
  opens:[] as {uid:number;tick:number;quick:boolean;cooldownWaitMs:number;remainingCooldownMs:number;sincePriorMs:number|null;pouchMs:number|null}[]};
let worldRef:World|undefined;
let uid=0, quick=false, tier="", e=35;
let priorOpen:number|undefined;
const priorWait=new Map<number,number>();
let timingE:number|undefined;
let noCluster=false;
export function configureProbe(value:boolean):void{noCluster=value;}
let ceilingRaw:number|undefined;
let damageBefore:{cast:CastProbe;raw:number;hp:number;cluster:number;budget:number;perBeast:number}|undefined;
const budgets=new Map<number,{cast:number;beast:number}>();
const drop=(id:number)=>probe.drops.find(d=>d.uid===id);
const lastCast=(by:HitBy)=>by.seat===0?[...probe.casts].reverse().find(c=>by.card?.talisman ? c.actionId===by.card.actionId : c.source===by.source):undefined;
export function setTimingE(value:number|undefined):void {timingE=value;}
export function probeWpm(value:number):number{return timingE??value;}
export function pityProbe(world:World):void {
  if(!world.talismans)return;
  const k=String(world.waves.index);
  probe.pity[k]=Math.max(probe.pity[k]??0,world.talismans.pityHalf);
}
export function resetProbe(world:World,source:string):void {
  pityProbe(world);probe.resets.push({tick:world.tick,wave:world.waves.index,half:world.talismans!.pityHalf,source});
}
export function castProbe(world:World,cast:Cast):void {
  if(!cast.talisman)return;
  probe.casts.push({uid,talisman:cast.talisman,tick:world.tick,actionId:cast.actionId??-1,source:`slot${cast.slot}`,
    gradeDamagePm:cast.gradeDamagePm??1000,origin:cast.origin,aim:cast.aim,victims:[],attempts:0,
    raw:0,hpBoundRaw:0,actual:0,cappedAttempts:0,capLoss:0,overkill:0,clusterLoss:0,budgetLoss:0,perBeastLoss:0});
}
export function noteCeiling(raw:number):void{ceilingRaw=raw;}
export function takeCeiling():number|undefined{const raw=ceilingRaw;ceilingRaw=undefined;return raw;}
export function noteBudget(serial:number,cast:number,beast=Number.MAX_SAFE_INTEGER):void{budgets.set(serial,{cast:Math.max(0,cast),beast:Math.max(0,beast)});}
export function damageProbe(world:World,beast:BeastState,d:number,by:HitBy,phase:"before"|"after",theory?:number):void {
  const c=lastCast(by);if(!c)return;
  if(phase==="before"){
    const actualRaw=theory??d;
    const at=by.area?.clusters.indexOf(beast.cluster)??-1;
    const cluster=!by.area||beast.cluster<0||noCluster?Number.MAX_SAFE_INTEGER:at>=0?by.area.left[at]!:
      Math.floor(world.beasts.list.filter(b=>b.alive&&b.cluster===beast.cluster).reduce((n,b)=>n+b.hp,0)*DAMAGE.clusterCapPct/100);
    const budget=budgets.get(beast.serial);budgets.delete(beast.serial);
    damageBefore={cast:c,raw:actualRaw,hp:beast.hp,cluster,budget:budget?.cast??by.limit??Number.MAX_SAFE_INTEGER,perBeast:budget?.beast??(actualRaw>d?d:Number.MAX_SAFE_INTEGER)};
  }else if(damageBefore){
    const p=damageBefore;damageBefore=undefined;
    const hpBound=Math.min(p.raw,p.hp),loss=Math.max(0,hpBound-d);
    c.attempts++;c.raw+=p.raw;c.hpBoundRaw+=hpBound;c.actual+=d;c.capLoss+=loss;
    c.overkill+=Math.max(0,p.raw-p.hp);if(loss>0)c.cappedAttempts++;
    let remaining=hpBound;
    const cluster=Math.min(remaining,p.cluster);c.clusterLoss+=remaining-cluster;remaining=cluster;
    const perBeast=Math.min(remaining,p.perBeast);c.perBeastLoss+=remaining-perBeast;remaining=perBeast;
    const budget=Math.min(remaining,p.budget);c.budgetLoss+=remaining-budget;
    if(d>0 && !c.victims.includes(beast.serial))c.victims.push(beast.serial);
  }
}
export function trialProbe(sheet:TrialSheet,neededMs:number,wpm:number,elapsedMs:number,keys:number,score:{timedOut:boolean;slips:number;questionErrors:number;accBps:number;speedBps:number}):void {
  probe.trials.push({kind:sheet.kind,quick,tier,e:timingE??e,wpm,neededMs:Math.round(neededMs),limitMs:sheet.limitMs,
    expectedMs:sheet.expectedMs,elapsedMs,keys,uid,...score,allowedSlips:sheet.allowedSlips});
}
export function timingContext(isQuick:boolean,isTier:string,E:number):void{quick=isQuick;tier=isTier;e=E;}
function event(world:World,event:SimEvent):void {
  if(event.type==="talisman-drop"){
    const def=TALISMANS[event.talisman];
    probe.drops.push({uid:event.uid,talisman:event.talisman,tier:def.tier,kind:def.kind,source:event.source,dropTick:world.tick,
      pickups:[],blocked:0,replaced:false,expired:false,burned:false,preview:false,liveWord:false,jammed:false,
      keys:0,opens:[],grades:[],casts:0,consumed:false,waits:{},end:""});
  }
  if(event.type==="talisman-pickup")drop(event.uid)?.pickups.push(world.tick);
  if(event.type==="talisman-blocked"){const d=drop(event.uid);if(d)d.blocked++;}
  if(event.type==="talisman-replaced"){const d=drop(event.uid);if(d)d.replaced=true;}
  if(event.type==="talisman-expire"){const d=drop(event.uid);if(d)d.expired=true;}
  if(event.type==="talisman-burn"){const d=drop(event.uid);if(d)d.burned=true;}
  if(event.type==="realm-open"){
    uid=event.uid;const r=world.talismans!.realm!;quick=r.quick;tier=r.tier;e=world.talismans!.trialE;
    const d=drop(uid);d?.opens.push(world.tick);
    const wait=(d?.waits.cooldown??0)+(d?.waits.sealed??0);
    probe.opens.push({uid,tick:world.tick,quick,cooldownWaitMs:(wait-(priorWait.get(uid)??0))*1000/60,remainingCooldownMs:Math.max(0,(quick?world.talismans!.quickCooldownUntil:world.talismans!.realmCooldownUntil)-world.tick)*1000/60,
      sincePriorMs:priorOpen===undefined?null:(world.tick-priorOpen)*1000/60,
      pouchMs:d?.pickups.length?(world.tick-d.pickups.at(-1)!)*1000/60:null});priorOpen=world.tick;priorWait.set(uid,wait);
  }
  if(event.type==="realm-close"){
    drop(event.uid)?.grades.push(event.grade);
    const t=probe.trials.at(-1);if(t)t.grade=event.grade;
  }
  if(event.type==="slot-unlocked" || event.type==="slot-upgraded" || event.type==="slot-maxed"){const d=drop(uid);if(d)d.casts++;}
  if(event.type==="talisman-consumed"){const d=drop(event.uid);if(d)d.consumed=true;}
  pityProbe(world);
}
export function attachProbe(world:World):void {
  worldRef=world;const push=world.events.push.bind(world.events);
  world.events.push=(ev)=>{event(world,ev);push(ev);};
}
export function sampleProbe(world:World,local:LocalState,commands:readonly SimCommand[],target:string,menuAt:number,ready:(id:keyof typeof TALISMANS)=>boolean):void {
  pityProbe(world);const s=world.talismans;if(!s)return;
  for(const p of s.pouch[0]!){
    const d=drop(p.uid);if(!d)continue;
    const w=world.words.live[p.wordIndex]!;
    if(w.next>=0 || w.kitSlot>=0)d.preview=true;
    const live=w.kitSlot>=0&&!w.jammed&&(w.state==="ready"||w.state==="typing");
    d.liveWord ||= live;d.jammed ||= w.jammed;
    for(const cmd of commands)if(cmd.type==="key" && target.startsWith(`${w.index}:`))d.keys++;
    const quick=TALISMANS[p.talisman].quick;
    const full=s.pouch[0]!.length>=s.pouchSize[0]!;
    const oldest=full?s.pouch[0]!.filter(v=>!TALISMANS[v.talisman].quick).sort((a,b)=>a.uid-b.uid)[0]:undefined;
    const reason=s.realm?"realm":world.cardOffer?"card":local.down?"down":!world.words.awake[0]?"asleep":p.sealed?"sealed":
      world.tick<(quick?s.quickCooldownUntil:s.realmCooldownUntil)?"cooldown":!live?"word-unavailable":
      !quick && p!==oldest && !ready(p.talisman)?"crowd":quick&&!ready(p.talisman)?"hp-guard":
      world.tick<menuAt?"shop":target.startsWith(`${w.index}:`)?"typing":
      world.words.live.some(v=>v.slot===1&&target.startsWith(`${v.index}:`))?"slot1-priority":"other-word";
    d.waits[reason]=(d.waits[reason]??0)+1;
  }
}
export function finishProbe():typeof probe {
  const w=worldRef;
  for(const d of probe.drops)d.end=d.consumed?"consumed":d.burned?"burned":d.expired?"expired":d.replaced?"replaced":
    w?.talismans?.pouch.some(p=>p.some(v=>v.uid===d.uid))?"pouch-end":"ground-end";
  return probe;
}
