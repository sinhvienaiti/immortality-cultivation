import { expect, it } from "vitest";
import { Shopper } from "../../scripts/balance/shop-policy";
import { createWorld, applyCommand } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { testHeader } from "../sim/combat-fixture";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { stockModel } from "../../src/sim/shop-ranks";

const make=()=>createWorld(stage,1,{...testHeader({mode:"survival"}),shop:2});
const local=createLocal(0,stage,1000);
it("uses observations instead of item constants",()=>{
  const w=make();
  const bot=new Shopper((id)=>id==="kim-than-phu"?1:0);
  expect(bot.choose(w,local)).toMatchObject({type:"buy",item:"kim-than-phu"});
});
it("charges 15 ticks per word on the chosen offer",()=>{
  const w=make(), bot=new Shopper(()=>1);
  const cmd=bot.choose(w,local);
  const item=stockModel(w,0).items.find(i=>cmd?.type==="buy"&&cmd.item===i.id)!;
  expect(bot.readTicks).toBe([item.name,item.rank,item.category,item.effect].join(" ").split(" ").length*15);
});
it("holds a valuable unaffordable rank",()=>{
  const w=make(),bot=new Shopper((id,r)=>id==="loi-phu-tru"&&r==="Epic"?1:0);
  w.shop.stalls![0]!.ranks[1]="Epic";
  expect(bot.choose(w,local)).toMatchObject({type:"shop-hold",item:"loi-phu-tru"});
});
it("pays for a better feasible draw and accounts for typing trade",()=>{
  const w=make(),bot=new Shopper((id,r)=>id==="kiem-thung"&&r==="Rare"?1:0);
  const cmd=bot.choose(w,local)!;
  expect(cmd).toMatchObject({type:"shop-roll",word:"trade"});
  applyCommand(w,cmd);
  expect(w.economy.wallets[0]!.linhSa).toBe(190);
  expect(bot.tradeTicks).toBeGreaterThan(0);
});

it("does not expect a paid roll to inherit the opening discount",()=>{
  const w=make();
  w.economy.wallets[0]!.linhSa=20;
  w.shop.stalls![0]!.ranks[3]="Common";
  w.shop.stalls![0]!.bargain={id:"hoi-xuan-dan",price:5};
  const bot=new Shopper((id,r)=>id==="hoi-xuan-dan" && r==="Rare"?1:0);
  expect(bot.choose(w,local)).toBeUndefined();
});

function atBreak(gold:number, doses=1) {
  const w=make();
  w.economy.wallets[0]!.linhSa=2000;
  w.shop.stalls![0]!.ranks.fill("Common");
  for (const [slot,mech] of (["loi-phu-tru","phong-an-vong","kiem-thung"] as const).entries())
    applyCommand(w,{type:"place",mech,seat:0,slot});
  for(let n=0;n<doses;n++) applyCommand(w,{type:"buy",seat:0,item:"hoi-xuan-dan"});
  for(let n=0;n<3;n++) applyCommand(w,{type:"buy",seat:0,item:"kim-than-phu"});
  w.phase="break";
  w.shop.breakId++;
  w.economy.wallets[0]!.linhSa=gold;
  return w;
}

it.each(["A","B"] as const)("competes with a second dose once per break under %s",level=>{
  const w=atBreak(54);
  // Pill 1/30 (or .5/30) versus Sword stakes 3*.45/54.
  const bot=new Shopper(id=>id==="kiem-thung"?3:1,35,level);
  const cmd=bot.choose(w,local)!;
  expect(cmd).toMatchObject(level==="A"?{type:"buy",item:"hoi-xuan-dan"}:{type:"upgrade",slot:2});
  applyCommand(w,cmd);
  bot.choose(w,local);
  expect(bot).toMatchObject({contests:1,upgradeWins:level==="B"?1:0,noPurchase:0});
});

it("discounts the third dose twice and ignores full stacks",()=>{
  const bot=new Shopper(id=>id==="kiem-thung"?1.5:1,35,"B");
  expect(bot.choose(atBreak(54,2),local)?.type).toBe("upgrade");
  const full=new Shopper(()=>1);
  full.choose(atBreak(54,3),local);
  expect(full.contests).toBe(0);
});

it.each([[53,0],[54,1],[83,1],[84,0]])("compares the cheapest upgrade and dose on entry with %i Gold", (gold,n)=>{
  const w=atBreak(gold!);
  const bot=new Shopper(()=>0);
  expect(bot.choose(w,local)).toBeUndefined();
  expect(bot).toMatchObject({contests:n,noPurchase:n,upgradeWins:0});
});

it("does not enter the sample by spending down during a break",()=>{
  const w=atBreak(90);
  const bot=new Shopper(()=>1);
  applyCommand(w,bot.choose(w,local)!);
  expect(w.economy.wallets[0]!.linhSa).toBe(60);
  bot.choose(w,local);
  expect(bot.contests).toBe(0);
});

it("keeps an expired decision in the denominator and resets on the next break",()=>{
  const w=atBreak(54),bot=new Shopper(()=>1);
  w.phaseEndsAt=w.tick+1;
  expect(bot.choose(w,local)).toBeUndefined();
  expect(bot).toMatchObject({contests:1,noPurchase:1});
  w.shop.breakId++;
  w.phaseEndsAt+=1000;
  expect(bot.choose(w,local)?.type).toBe("buy");
  expect(bot).toMatchObject({contests:2,noPurchase:1});
});

import { benefitTable, netLoss, paired } from "../../scripts/balance/shop-metrics";
import { variants, type Pair, type Trial } from "../../scripts/balance/shop-pairs";

it("compares two runs on the same seed and counts uncleared waves as zero benefit",()=>{
  const arm=(hp:number,clear:number|null):Trial=>({
    seed:1,wpm:20,win:Number(!!clear),hp,max:100,end:300,hash:"example",
    waves:[{start:1,loss:100-hp,clear,hp,max:100}],
  });
  const p:Pair={seed:1,wpm:20,arms:[arm(50,100),...variants.map(()=>arm(50,100))]};
  p.arms[1]=arm(60,100);
  p.arms[2]=arm(50,50);
  p.arms[3]=arm(100,null);
  const benefit=benefitTable([p]);
  expect(benefit("kiem-thung","Common")).toBeCloseTo(.1);
  expect(benefit("kiem-thung","Rare")).toBeCloseTo(.5);
  expect(benefit("kiem-thung","Epic")).toBeCloseTo(-.5);
  expect(benefit("phong-an-vong","Epic")).toBe(0);
});

it("uses the sampling error of within-seed differences",()=>{
  expect(paired([1,1,1])).toMatchObject({mean:1,margin:0,n:3});
  expect(paired([-1,0,1]).mean).toBe(0);
  expect(paired(Array.from({length:200},(_,i)=>i%2?1:-1)).margin).toBeCloseTo(.14,2);
});

import { runSurvival } from "../../scripts/balance/survival-bot";
import { setup } from "../../scripts/balance/shop-pairs";

it("waits the full reading interval in the simulation before sending a purchase",()=>{
  const shopper=new Shopper(id=>id==="hoi-xuan-dan"?1:0);
  const r=runSurvival({...setup,bot:"standard",shop:2,seed:1,shopper,recordLog:true,maxTicks:300},
    w=>w.consumables.seats[0]!.slots.some(s=>s.count>0));
  const buy=r.log?.find(e=>"command" in e && e.command.type==="buy");
  expect(shopper.readTicks).toBeGreaterThan(0);
  expect(buy?.tick).toBe(shopper.readTicks);
});

it("separates repeated damage after healing from net Health spent in a wave", ()=>{
  const sample:Trial={seed:1,wpm:20,win:0,hp:0,max:100,end:300,hash:"example",waves:[
    {start:1,loss:40,clear:20,hp:60,max:100},
    {start:30,loss:30,clear:40,hp:70,max:100},
    {start:90,loss:105,clear:null,hp:0,max:100},
  ]};
  expect([0,1,2,3].map(k=>netLoss(sample,k))).toEqual([40,-10,70,undefined]);
});

import { checkKeys, checkTrials } from "../../scripts/balance/shop-metrics";
it("rejects missing, repeated, swapped or incompatible calibration trials",()=>{
  const keys=([20,35,60] as const).map(wpm=>({wpm,seed:1}));
  expect(()=>checkKeys(keys,1)).not.toThrow();
  expect(()=>checkKeys([...keys,keys[0]!],1)).toThrow();
  expect(()=>checkKeys(keys.slice(1),1)).toThrow();
  const pair:Pair={seed:1,wpm:20,arms:Array.from({length:variants.length+1},()=>({
    seed:1,wpm:20,win:1,hp:100,max:100,end:300,hash:"sample",
    waves:[{start:1,loss:0,clear:299,hp:100,max:100}],
  }))};
  const hashes=pair.arms.map(t=>t.hash);
  expect(()=>checkTrials(pair,hashes)).not.toThrow();
  pair.arms[1]!.seed=2;
  expect(()=>checkTrials(pair,hashes)).toThrow();
  pair.arms[1]!.seed=1;
  pair.arms[2]!.hash="old";
  expect(()=>checkTrials(pair,hashes)).toThrow();
  pair.arms[2]!.hash="sample";
  pair.arms[3]!.waves[0]!.clear=null;
  expect(()=>checkTrials(pair,hashes)).toThrow();
});

it("freezes the entry prices even if the card phase changes the budget",()=>{
  const w=atBreak(54), bot=new Shopper(()=>1);
  w.cardOffer={} as NonNullable<typeof w.cardOffer>;
  bot.enterBreak(w);
  delete w.cardOffer;
  w.economy.wallets[0]!.linhSa=200;
  applyCommand(w,bot.choose(w,local)!);
  bot.choose(w,local);
  expect(bot).toMatchObject({contests:1,upgradeWins:0,noPurchase:0});
});

it("does not let a hold settle a decision before the first purchase",()=>{
  const w=atBreak(54),bot=new Shopper(id=>id==="kiem-thung"?1:id==="loi-phu-tru"?20:0);
  // Free one post so the unaffordable pillar is eligible for a hold.
  applyCommand(w,{type:"sell",seat:0,slot:0});
  w.economy.wallets[0]!.linhSa=54;
  const hold=bot.choose(w,local)!;
  expect(hold.type).toBe("shop-hold");
  applyCommand(w,hold);
  expect(bot).toMatchObject({contests:1,noPurchase:1});
  expect(bot.choose(w,local)?.type).toBe("upgrade");
  expect(bot).toMatchObject({contests:1,upgradeWins:1,noPurchase:0});
});

it("ignores prep and cannot count another placement of an installed mechanism",()=>{
  const w=atBreak(54);
  w.phase="prep";
  const bot=new Shopper(()=>1);
  bot.choose(w,local);
  expect(bot.contests).toBe(0);
  w.phase="break";
  w.shop.breakId++;
  applyCommand(w,{type:"sell",seat:0,slot:0});
  w.economy.wallets[0]!.linhSa=200;
  const stakes=new Shopper(id=>id==="kiem-thung"?1:0);
  expect(stakes.choose(w,local)?.type).toBe("upgrade");
  expect(stakes.contests).toBe(0);
});
