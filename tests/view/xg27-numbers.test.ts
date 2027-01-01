import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { ScreenPoint } from "../../src/app/contracts";
import { DamageCompiler, SHOWN_PER_HP } from "../../src/view/damage-compile";
import { DamageNumbers, Kind, type DamageRow } from "../../src/view/damage-numbers";
import type { Renderer3D } from "../../src/view/renderer";
import { sample, skills, scenes } from "../sim/xg27-cases";

// Same pool, projection pass, merge clock and ripple delay as High/Full.
// Project the entire test grid into the viewport; no canvas or browser.
function measure({world,events,stats}:ReturnType<typeof sample>) {
  const n = new DamageNumbers({
    quality:"high", addOverlay:()=>()=>{},
    project(x:number,y:number,z:number,out:ScreenPoint) {
      return Object.assign(out,{x:960+x*32,y:720-y*32+z*22,visible:true});
    },
  } as unknown as Renderer3D);
  const compiler = new DamageCompiler(n);
  let booked=0, lost=0, refused=0, unseen=0, shown=0, latest=0, unseenHp=0;
  const waiting:{row:DamageRow, target:number, cast:number, start:number, count:number, value:number, drops:number, amount:number, packSeed?:number}[]=[];
  // Track contacts independently of small rows. A pack can outlive a row or reuse its own slot.
  const packHp = new Map<number, number>();
  let next=0;
  for(let f=0; next<events.length || waiting.length; f++){
    while(next<events.length && events[next]!.tick===f){
      const e=events[next++]!;
      if(e.type==="skill-fx" || e.type==="cast") compiler.event(e);
      if(e.type!=="hit") continue;
      const before=n.rows.map(r=>({value:r.value,count:r.count,order:r.order}));
      const orders=n.packs.map(p=>p.order);
      const drops=n.dropped;
      compiler.hit(e,world,e.x,1,e.z);
      const pack=n.packs.find((p,i)=>p.live && p.order!==orders[i]);
      if(pack) packHp.set(pack.seed,(packHp.get(pack.seed) ?? 0)+e.amount);
      const i=n.rows.findIndex((r,i)=>r.live && r.kind!==Kind.Total && r.target===e.beast.serial && r.order!==before[i]!.order);
      if(i===-1){
        if(n.dropped===drops) throw Error("missing row below cap: "+stats.id);
        refused++; lost+=e.amount; continue;
      }
      const row=n.rows[i]!;
      const delta=(row.value-(row.count===1 ? 0 : before[i]!.value)) / SHOWN_PER_HP;
      if(delta!==e.amount || (row.count>1 && row.count!==before[i]!.count+1)) throw Error("bad merge: "+stats.id);
      booked+=delta;
      waiting.push({row,target:row.target,cast:row.cast,start:f,count:row.count,value:row.value,drops:n.dropped,amount:delta,packSeed:pack?.seed});
    }
    n.update(1/60);
    if(!waiting.length) continue;
    n.layout(1920,1080);
    for(let j=waiting.length-1;j>=0;j--){
      const p=waiting[j]!,r=p.row;
      if(!r.live || r.target!==p.target || r.cast!==p.cast || r.count<p.count || r.value<p.value){
        if(n.dropped===p.drops) throw Error("lost before display: "+stats.id);
        unseen++; unseenHp+=p.amount;
      } else if(r.visible && r.alpha>0 && r.length>0){
        shown++; latest=Math.max(latest,f-p.start+1);
      } else if(r.pack?.visible && r.pack.seed===p.packSeed && r.pack.has(p.target)){
        expect(r.pack.value / SHOWN_PER_HP, stats.id+" / "+p.target).toBe(packHp.get(r.pack.seed));
        shown++; latest=Math.max(latest,f-p.start+1);
      } else if(f-p.start<7) continue;
      else throw Error("late number: "+stats.id+" / "+p.target);
      waiting.splice(j,1);
    }
  }
  expect(shown+refused+unseen).toBe(stats.contacts);
  expect(booked+lost).toBe(stats.hp);
  if(!n.dropped) expect(booked).toBe(stats.hp);
  return {...stats,shown,refused,unseen,drops:n.dropped,latest,booked,lost,unseenHp};
}

it("shows each contact within eight frames, including merged hits, and counts pool losses separately",()=>{
  const rows=skills.flatMap(entry=>scenes.map(scene=>measure(sample(entry,scene,true))));
  if(process.env.XG27_REPORT) writeFileSync(".xg27-numbers.json",JSON.stringify(rows));
});

it("keeps actual hero loss above even boss crits and cast totals at capacity", () => {
  const renderer = { quality:"high", addOverlay:()=>()=>{} } as unknown as Renderer3D;
  const numbers = new DamageNumbers(renderer);
  for (let i = 0; i < 64; i++) numbers.show(i, 10000, 0, 1, 0, 5, 0, i, Kind.Skill, 0, 4);
  expect(numbers.show(-1, 1, 0, 1, 0, 0, 0, 0, Kind.Hurt)).toBe(true);
  for (let i = 64; i < 132; i++) numbers.show(i, 99999, 0, 1, 0, 5, 0, i, Kind.Total);
  expect(numbers.rows.find(r => r.live && r.kind === Kind.Hurt)?.value).toBe(1);
  const only = new DamageNumbers(renderer, 1);
  only.show(-1, 2, 0, 1, 0, 0, 0, 0, Kind.Hurt);
  expect(only.show(3, 99999, 0, 1, 0, 5, 0, 1, Kind.Total)).toBe(false);
  expect(only.rows[0]?.value).toBe(2);
});
