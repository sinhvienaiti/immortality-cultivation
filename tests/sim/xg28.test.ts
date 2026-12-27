import { expect, it, vi } from "vitest";
import { survivalHeader, runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { BLADEFALL } from "../../src/content/data/forge";
import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import { DEFAULT_SKILLS, SKILL_REGISTRY } from "../../src/content/data/skill-registry";
import { HIT_AREA } from "../../src/content/hit-area";
import { resolveForge, stepForge } from "../../src/sim/forge";
import { resolveFrostLance, stepFrostLances } from "../../src/sim/frost-lance";
import { wHpOf } from "../../src/sim/combat";
import { mmToU, mulDiv } from "../../src/sim/fixed";
import * as fixture from "./combat-fixture";
import { sample } from "./xg27-cases";

const { makeWorld, addBeast, castOf, at, advance } = fixture;
const options = { seed:1, bot:"standard", preset:"balanced", policy:"stand", arena:"open",
  skills:DEFAULT_SKILLS, iceRain:"lotus", evenHits:1 } as const;
it("preserves the pre-xg28 header and hashes the area independently",()=>{
  const old=survivalHeader(options), next=survivalHeader({...options,hitArea:1});
  expect(old.rulesHash).toBe("0827be21");
  expect(old).not.toHaveProperty("hitArea");
  expect(next.rulesHash).not.toBe(old.rulesHash);
  expect(next).toEqual({...old,hitArea:1,rulesHash:next.rulesHash});
});

it("rebuilds the flagged match with the same final checkpoint",()=>{
  const run=runSurvival({...options,hitArea:1,recordLog:true});
  expect(rebuildSurvival(JSON.parse(JSON.stringify(run)))).toEqual(run.checkpoints.at(-1));
});

function setup(enabled:boolean, lotus=true) {
  const fx=makeWorld({mode:"survival",skills:DEFAULT_SKILLS});
  Object.assign(fx.world.header,{evenHits:1,...(enabled?{hitArea:1}:{}),...(lotus?{iceRain:"lotus"}:{})});
  const cast=castOf(fx.world,4,{aim:at(0,-10),quality:"good"});
  const pair=(centre:{x:number;z:number},mm:number)=>[.95,1.10].map(r=>{
    const b=addBeast(fx.world,"nham-vien");
    b.hp=b.hpMax=100000;
    b.x=centre.x+mmToU(Math.round(r*mm)); b.z=centre.z;
    return b;
  });
  return {...fx,cast,pair};
}

for(const enabled of [false,true]) {
  it("Bladefall final ring shares one budget, with push, hitArea="+enabled,()=>{
    const {world:w,cast,pair,of}=setup(enabled);
    expect(resolveForge(w,cast,BLADEFALL)).toBe(true);
    const state=w.skills.forge![0]!;
    const radius=enabled?15178:11000;
    const bodies=pair(state.centre,radius);
    for(let i=0;i<8;i++) Object.assign(addBeast(w,"nham-vien"),state.centre,{hp:100000,hpMax:100000});
    w.tick=205;
    stepForge(w);
    const hits=of("hit");
    expect(hits).toHaveLength(9);
    expect(Math.max(...hits.map(h=>h.amount))-Math.min(...hits.map(h=>h.amount))).toBeLessThanOrEqual(1);
    expect(bodies.map(b=>b.hp<b.hpMax)).toEqual([true,false]);
    expect(bodies[0]!.x).toBeGreaterThan(state.centre.x+mmToU(radius*.95));
    expect(bodies[1]!.x).toBe(state.centre.x+mmToU(Math.round(radius*1.1)));
    expect(BLADEFALL.effect.strikes[4]!.radiusMm).toBe(11000);
  });
  for(const lotus of [false,true]) {
    it("checks each expanding front, control and visual payload, lotus="+lotus+" area="+enabled,()=>{
      const schedule=lotus?LOTUS_RAIN:FROST_LANCE.effect;
      const table:Readonly<Partial<Record<number,number>>>=lotus?HIT_AREA.lotusMm:HIT_AREA.classicMm;
      let extra=6;
      const blows=schedule.rain.map(([launch,,,,id],i)=>({k:id??(i<20&&i%4===0?i/4:extra++),tick:launch+schedule.fallTicks}));
      for(const {k,tick} of [...blows,{k:5,tick:schedule.finishTick}]) {
        const {world:w,cast,pair,of}=setup(enabled,lotus);
        expect(resolveFrostLance(w,cast,FROST_LANCE)).toBe(true);
        const state=w.skills.frostLances![0]!, strike=state.strikes[k]!;
        const picture=k===5?16000:3100, radius=enabled?table[k]??picture:picture;
        if(radius===picture) expect(strike).not.toHaveProperty("hitRadiusMm");
        else expect(strike.hitRadiusMm).toBeGreaterThan(picture*1.1);
        const bodies=pair(strike.at,radius);
        // Simultaneous fronts cannot push either probe off this front's boundary.
        for(const other of state.strikes) if(other!==strike) other.struck.push(...bodies.map(b=>b.serial));
        w.tick=tick;
        advance(w,k===5?26:15,[stepFrostLances]);
        expect(strike.struck,"k="+k).toEqual([bodies[0]!.serial]);
        expect(bodies.map(b=>b.hp<b.hpMax)).toEqual([true,false]);
        expect(bodies.map(b=>b.slows.some(s=>s.source==="frost-lance"))).toEqual([true,false]);
        expect(bodies.map(b=>b.hardUntil>w.tick)).toEqual([k===5,false]);
        expect(bodies[0]!.x).toBeGreaterThan(strike.at.x+mmToU(Math.round(radius*.95)));
        const fx=of("skill-fx").map(e=>e.frost);
        expect(fx.find(e=>e?.stage==="frost-charge")?.strikes[k]?.radiusMm).toBe(picture);
        expect(fx.find(e=>e?.stage==="frost-impact"&&e.k===k)).toMatchObject({radiusMm:picture});
      }
    });
  }
}

function flagged(entry:typeof SKILL_REGISTRY[number], count:1|10|50) {
  const spy=vi.spyOn(fixture,"makeWorld").mockImplementation(o=>{
    const fx=makeWorld(o);
    Object.assign(fx.world.header,{hitArea:1});
    return fx;
  });
  try { return sample(entry,count,true); } finally { spy.mockRestore(); }
}
it("keeps other skills' events, including Swordfall forecasts and line widths",()=>{
  expect(SKILL_REGISTRY).toHaveLength(31);
  for(const entry of SKILL_REGISTRY) {
    if(["frost-lance","ngu-kiem-giang"].includes(entry.id)) continue;
    if(entry.id==="phan-than") {
      // The fixture mirrors Bladefall. Its area changes, the summoning events do not.
      const mirror=(row:ReturnType<typeof sample>)=>row.events.filter(e=>e.type==="skill-fx" && e.skill===entry.id);
      const expected=mirror(sample(entry,10,true));
      expect(expected.length).toBeGreaterThan(0);
      expect(mirror(flagged(entry,10))).toEqual(expected);
      continue;
    }
    expect(flagged(entry,10).events,entry.id).toEqual(sample(entry,10,true).events);
  }
});
it("reports spent HP separately from 1 HP contacts after exhaustion",()=>{
  for(const entry of SKILL_REGISTRY.filter(s=>s.id==="frost-lance"||s.id==="ngu-kiem-giang")) {
    for(const n of [1,10,50] as const) {
      const totals=[sample(entry,n,true),flagged(entry,n)].map(({world,stats,exhaustedFloors})=>{
        if (entry.id==="frost-lance") {
          const e=FROST_LANCE.effect;
          const pool=(w:number)=>mulDiv(wHpOf(world,w),e.survivalDamagePm,1000);
          expect(stats.hp-exhaustedFloors).toBeLessThanOrEqual(pool(e.rainCapW100)+pool(e.finishCapW100));
        }
        expect(stats.contacts).toBe(stats.hits);
        return [stats.hits,stats.hp,exhaustedFloors];
      });
      console.info("xg28",entry.id,n,JSON.stringify(totals));
    }
  }
});
