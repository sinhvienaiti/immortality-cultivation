import { describe, expect, it } from "vitest";
import { optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { RANKS, SHOP_V2, STOCK, type Rank, type StockId } from "../../src/content/data/shop-ranks";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { matchRulesHash } from "../../src/content/match-rules";
import type { ConsumableId, MechanismId, World } from "../../src/content/types";
import { rngState } from "../../src/kit/platform/rng";
import { createLocal } from "../../src/local/index";
import { onConsumable, stepConsumableEffects } from "../../src/local/consumables";
import { msToTicks, pct } from "../../src/sim/fixed";
import { hashWorld, hashedFloats, HASH_SKIP } from "../../src/sim/hash";
import { stepMechanisms } from "../../src/sim/mechanisms";
import { onBreakStart, sellRefund, upgradePrice } from "../../src/sim/shop";
import { stockModel, stockPrice, stockRank } from "../../src/sim/shop-ranks";
import { applyCommand, createWorld } from "../../src/sim/world";
import { addBeast, at, testHeader } from "./combat-fixture";

function make(seed = 1, seats = 1) {
  const h = testHeader({ seed, seats, mode: "survival" });
  return createWorld(stage, seed, { ...h, shop: 2 });
}
const wallet = (w: World) => w.economy.wallets[0]!;
const stall = (w: World) => w.shop.stalls![0]!;
const force = (w: World, id: StockId, rank: Rank) => { stall(w).ranks[SHOP_ITEMS.indexOf(id)] = rank; };
const roll = (w: World, word = "trade") => applyCommand(w, { type:"shop-roll", seat:0, word });
const hold = (w: World, item: StockId) => applyCommand(w, { type:"shop-hold", seat:0, item });
const buy = (w: World, item: ConsumableId) => applyCommand(w, { type:"buy", seat:0, item });
const use = (w: World, aim = at(0,-5)) => applyCommand(w, { type:"consumable", seat:0, origin:at(0,-5), aim, slot:0 });

describe("opt-in stock", () => {
  it("omits every extension by default, includes the rules only for shop=2", () => {
    expect(optionsFromUrl("?shop=1", false)).not.toHaveProperty("shop");
    expect(optionsFromUrl("?shop=2", false).shop).toBeUndefined();
    expect(optionsFromUrl("?shop=2", true).shop).toBe(2);
    const h = testHeader({ mode:"survival" });
    const off = createWorld(stage,h.seed,h);
    expect(off.shop).toEqual({breakId:0});
    expect(matchRulesHash(stage,h)).not.toBe(matchRulesHash(stage,{...h,shop:2}));
    const before = hashWorld(off);
    roll(off); hold(off, "loi-phu-tru");
    expect(hashWorld(off)).toBe(before);
    expect(rngState(off.rng)).toEqual(rngState(make(h.seed).rng));
  });

  it("pins the original rules and reproducible prep examples", () => {
    const open = {mode:"survival", arena:"open", fourSkills:true, iceRain:"lotus"} as const;
    expect(matchRulesHash(stage)).toBe("6b6e80f0");
    expect(matchRulesHash(stage,{mode:"survival"})).toBe("60619d38");
    expect(matchRulesHash(stage,open)).toBe("960ee9d1");
    expect(matchRulesHash(stage,{...open,spacedPractice:[]})).toBe("f095d2d0");
    expect(matchRulesHash(stage,{mode:"survival",arena:"open",skillMode:"talisman"})).toBe("820a3800");
    expect([1,10,5].map(seed=>stockRank(make(seed),0,"kiem-thung"))).toEqual(RANKS);
  });

  it("does not modify either wallet or the draw when the offer is blocked", () => {
    const w=make(48,2);
    const before=JSON.stringify([w.shop,w.economy.wallets]);
    w.cardOffer={} as NonNullable<World["cardOffer"]>;
    roll(w); hold(w,"loi-phu-tru"); buy(w,"hoi-xuan-dan");
    expect(JSON.stringify([w.shop,w.economy.wallets])).toBe(before);
  });

  it("keeps the held rank through the next deal, clears on purchase, and charges exactly the model price", () => {
    const w=make(48);
    hold(w,"loi-phu-tru");
    roll(w);
    onBreakStart(w);
    expect(stockRank(w,0,"loi-phu-tru")).toBe("Epic");
    hold(w,"loi-phu-tru");
    wallet(w).linhSa=360;
    const item=stockModel(w,0).items[1]!;
    expect(item).toMatchObject({price:360,state:{available:true,held:true,short:0}});
    applyCommand(w,{type:"place",seat:0,slot:0,mech:"loi-phu-tru"});
    expect(wallet(w).linhSa).toBe(0);
    expect(stall(w).held).toBeNull();
    expect(w.mechanisms.slots[0]).toMatchObject({rank:"Epic",paid:item.price});
  });

  it("does not mark down stock after a full pouch makes room", () => {
    const w=make();
    wallet(w).linhSa=400;
    for(let i=0;i<3;i++) { buy(w,"hoi-xuan-dan"); buy(w,"kim-than-phu"); }
    wallet(w).linhSa=0;
    onBreakStart(w);
    const item=stockModel(w,0).items[3]!;
    expect(item).toMatchObject({state:{full:true,available:false}});
    buy(w,"hoi-xuan-dan");
    expect(w.consumables.seats[0]!.slots[0]!.count).toBe(3);
    use(w);
    expect(stockModel(w,0).items[3]!.state.available).toBe(false);
    buy(w,"hoi-xuan-dan");
    expect(w.consumables.seats[0]!.slots[0]!.count).toBe(2);
    expect(stockPrice(w,0,"hoi-xuan-dan")).toBeGreaterThan(0);
  });

  it("preserves category, approved copy and all 18 short descriptions", () => {
    const w = make();
    for (const rank of RANKS) {
      stall(w).ranks.fill(rank);
      const {items} = stockModel(w,0);
      expect(items.map(x=>x.id)).toEqual(SHOP_ITEMS);
      expect(items.map(x=>x.category)).toEqual(["Control","Attack","Control","Heal","Guard","Talisman"]);
      expect(items.every(i=>i.rank===rank && i.effect.split(" ").length<=7)).toBe(true);
      if (rank==="Common") {
        expect(items.map(x=>x.price)).toEqual([150,300,250,30,40,50]);
        expect(items.map(x=>x.effect)).toEqual(["Slows and wounds foes","Strikes nearby foes","Binds a nearby foe",
          "Restores Health over time","Shields your Health","Blasts foes at range"]);
      }
    }
    expect(new Set(Object.values(STOCK).flatMap(r=>r.effects)).size).toBe(18);
  });

  it("deals six unique ids, changes stock, leaves other streams untouched, and offers a usable item even at zero", () => {
    for (let seed=1;seed<=200;seed++) {
      const w=make(seed);
      const state=rngState(w.rng);
      for (let i=1;i<=5;i++) {
        const prev=stall(w).ranks;
        wallet(w).linhSa = seed % 45;
        onBreakStart(w);
        const rows = stockModel(w,0).items;
        expect(rows.map(r=>r.id)).toEqual(SHOP_ITEMS);
        expect(stall(w).ranks).not.toEqual(prev);
        expect(rows.some(r=>r.state.available)).toBe(true);
      }
      expect(rngState(w.rng)).toEqual(state);
    }
  });

  it("marks down an item that fits only once per deal, without generating currency", () => {
    const w=make();
    for (let i=0;i<3;i++) buy(w,"hoi-xuan-dan");
    buy(w,"kim-than-phu");
    wallet(w).linhSa = 0;
    const earned=w.stats.linhSaEarned;
    onBreakStart(w);
    expect(stall(w).bargain).toEqual({id:"kim-than-phu",price:0});
    buy(w,"kim-than-phu"); buy(w,"kim-than-phu");
    expect(w.consumables.seats[0]!.slots[1]!.count).toBe(2);
    expect(w.stats.linhSaEarned).toBe(earned);
    expect(wallet(w).linhSa).toBe(0);
  });

  it("locks one unaffordable rank through rolls and the next deal, separately per seat", () => {
    const w=make(8,2);
    const second=JSON.stringify(w.shop.stalls![1]);
    hold(w,"kiem-thung");
    expect(stall(w).held).toBeNull();
    hold(w,"phong-an-vong"); hold(w,"loi-phu-tru");
    const rank=stockRank(w,0,"loi-phu-tru");
    roll(w,"trader");
    expect(stall(w).rolls).toBe(0);
    for (const fee of SHOP_V2.fees) {
      expect(stockModel(w,0).fee).toBe(fee);
      const money=wallet(w).linhSa;
      roll(w);
      expect(wallet(w).linhSa).toBe(money-fee);
      expect(stall(w).held).toBe("loi-phu-tru");
      expect(stockRank(w,0,"loi-phu-tru")).toBe(rank);
    }
    roll(w);
    expect(wallet(w).linhSa).toBe(140);
    expect(stockModel(w,0).fee).toBeNull();
    expect(JSON.stringify(w.shop.stalls![1])).toBe(second);
    expect(w.economy.wallets[1]!.linhSa).toBe(200);
    onBreakStart(w);
    expect(stall(w)).toMatchObject({rolls:0,held:null});
    expect(stockRank(w,0,"loi-phu-tru")).toBe(rank);
    expect(hashedFloats(w,HASH_SKIP)).toEqual([]);
    wallet(w).linhSa=9;
    roll(w);
    expect(stall(w).rolls).toBe(0);
    w.phase="wave"; wallet(w).linhSa=100;
    roll(w); hold(w,"loi-phu-tru");
    expect(stall(w)).toMatchObject({rolls:0,held:null});
  });

  it("follows and charges the buyer in a two-seat match", () => {
    const w=make(9,2);
    const [first,second]=w.heroes!;
    Object.assign(first!,at(10,-5));
    Object.assign(second!,at(0,-5));
    const before=hashWorld(w);
    const cost=stockPrice(w,1,"kiem-thung");
    applyCommand(w,{type:"place",mech:"kiem-thung",slot:0,seat:1});
    expect(hashWorld(w)).not.toBe(before);
    expect(wallet(w).linhSa).toBe(200);
    expect(w.economy.wallets[1]!.linhSa).toBe(200-cost);
    expect(stockModel(w,0).items[0]!.state.owned).toBe(0);
    const far=addBeast(w,"phong-lang",{x:9,z:-5});
    const near=addBeast(w,"phong-lang",{x:1,z:-5});
    w.phase="wave";
    stepMechanisms(w);
    expect(near.hp).toBeLessThan(near.hpMax);
    expect(far.hp).toBe(far.hpMax);
  });

  it("replays the command log, including holds and rolls", () => {
    const h={...testHeader({mode:"survival"}), shop:2 as const};
    const runner=createMatchRunner({...h,rulesHash:matchRulesHash(stage,h)});
    runner.send({type:"shop-hold",item:"loi-phu-tru",seat:0});
    runner.send({type:"shop-roll",word:"trade",seat:0});
    runner.send({type:"buy",item:"kim-than-phu",seat:0});
    runner.send({type:"consumable",slot:0,origin:at(0,0),aim:null,seat:0});
    runner.send({type:"start"});
    for(let i=0;i<610;i++) runner.tick();
    runner.stop();
    expect(replayCheck(runner)).toMatchObject({same:true,official:{same:true}});
  });

  it("keeps the paid rank on upgrade, preserves discounts/refunds and prevents cross-seat sale", () => {
    const w=make(4,2);
    wallet(w).linhSa=1000;
    w.cards!.owned.push("merchants-seal");
    force(w,"kiem-thung","Epic");
    const cost=stockPrice(w,0,"kiem-thung");
    expect(cost).toBeLessThan(180);
    applyCommand(w,{type:"place",mech:"kiem-thung",slot:0,seat:0});
    const slot=w.mechanisms.slots[0]!;
    expect(slot.paid).toBe(cost);
    expect(sellRefund(w,slot)).toBe(cost);
    expect(upgradePrice(slot)).toBe(54);
    onBreakStart(w);
    applyCommand(w,{type:"upgrade",slot:0,seat:0});
    applyCommand(w,{type:"sell",slot:0,seat:1});
    expect(slot).toMatchObject({level:2,rank:"Epic",owner:0});
    expect(upgradePrice(slot)).toBe(81);
    expect(sellRefund(w,slot)).toBe(Math.round(cost*.7)+slot.paidInBreak);
    applyCommand(w,{type:"sell",slot:0,seat:0});
    expect(slot).not.toHaveProperty("rank");
  });
});

describe("ranked effects", () => {
  function escort(mech:MechanismId, rank:Rank, fly=false) {
    const w=make();
    wallet(w).linhSa=500;
    force(w,mech,rank);
    applyCommand(w,{type:"place",mech,seat:0,slot:0});
    w.phase="wave";
    Object.assign(w.heroes![0]!,at(0,-5));
    const b=addBeast(w,fly?"hoa-nha":"nham-vien",{x:1,z:-5,gate:fly?"sky":"A"});
    if (fly) b.y=100;
    const other=addBeast(w,"phong-lang",{x:2,z:-5});
    w.tick=300;
    stepMechanisms(w);
    return {w,b,other};
  }
  it("stakes push or pin only at pulses, within the hard-control budget", () => {
    expect(escort("kiem-thung","Rare").b.x).toBe(at(1.5,0).x);
    const {w,b}=escort("kiem-thung","Epic");
    expect(b.hardUntil).toBe(w.tick+1+msToTicks(SHOP_V2.stakesPinMs));
    b.hardUntil=-1;
    b.hardTicks=w.tick;
    w.tick+=60;
    stepMechanisms(w);
    expect(b.hardUntil).toBe(-1);
  });
  it("compensates the Epic stakes pin with a stronger damage pulse",()=>{
    const rare=escort("kiem-thung","Rare").b;
    const epic=escort("kiem-thung","Epic").b;
    expect(2*(epic.hpMax-epic.hp)).toBeGreaterThanOrEqual(3*(rare.hpMax-rare.hp));
  });
  it("pillars slow or acquire airborne targets", () => {
    expect(escort("loi-phu-tru","Rare").b.slows[0]?.pct).toBe(20);
    const common=escort("loi-phu-tru","Common",true).b;
    expect(common.hp).toBe(common.hpMax);
    const epic=escort("loi-phu-tru","Epic",true).b;
    expect(epic.hp).toBeLessThan(epic.hpMax);
  });
  it("nets damage their captive or slow its neighbours", () => {
    const rare=escort("phong-an-vong","Rare").b;
    expect(rare.hp).toBeLessThan(rare.hpMax);
    const {b,other}=escort("phong-an-vong","Epic");
    expect(b.hardUntil).toBeGreaterThan(300);
    expect(b.hp).toBeLessThan(rare.hp);
    expect([rare.hpMax-rare.hp,b.hpMax-b.hp]).toEqual([14,36]);
    expect(b.slows).toHaveLength(0);
    expect(other.slows[0]?.pct).toBe(30);
  });
  it("queues mixed pills FIFO and applies the shield to the buyer only", () => {
    const w=make(4,2);
    const me=createLocal(0,stage,1000), other=createLocal(1,stage,1000);
    me.hp=200;
    for (const r of ["Rare","Epic"] as const) {
      force(w,"hoi-xuan-dan",r);
      buy(w,"hoi-xuan-dan");
    }
    use(w); use(w);
    expect(w.consumables.seats[0]!.slots[0]!.ranks).toEqual(["Epic"]);
    for (const e of w.events.drain()) if(e.type==="consumable") onConsumable(me,e);
    expect(me.hp).toBe(200);
    expect(me.shield).toBe(pct(me.hpMax,8));
    for (me.tick=0;me.tick<120;me.tick++) stepConsumableEffects(me);
    expect(me.hp).toBe(350);
    w.tick=480; use(w);
    for (const e of w.events.drain()) if(e.type==="consumable") {
      onConsumable(me,e); onConsumable(other,e);
    }
    expect(me.hp).toBe(410);
    expect(me.shield).toBe(pct(me.hpMax,12));
    expect(other.shield).toBe(0);
  });
  it("wards preserve the shield and add recovery or knockback", () => {
    for(const rank of ["Rare","Epic"] as const) {
      const w=make();
      force(w,"kim-than-phu",rank); buy(w,"kim-than-phu");
      const b=addBeast(w,"nham-vien",{x:1,z:-5});
      w.phase="wave"; use(w);
      const local=createLocal(0,stage,1000);
      for(const e of w.events.drain()) if(e.type==="consumable") onConsumable(local,e);
      expect(local.shield).toBe(120);
      expect(local.healLeft).toBe(48);
      expect(b.x).toBe(at(rank==="Epic"?2.5:1,0).x);
    }
  });
  it("keeps a missed talisman, then scatters and pins survivors of the ordinary blast", () => {
    let rareDamage=0;
    for(const rank of ["Rare","Epic"] as const) {
      const w=make();
      force(w,"loi-hoa-phu",rank); buy(w,"loi-hoa-phu");
      w.phase="wave";
      applyCommand(w,{type:"consumable",seat:0,origin:at(0,-5),aim:null,slot:0});
      expect(w.consumables.seats[0]!.slots[0]!.ranks).toEqual([rank]);
      const b=addBeast(w,"nham-vien",{x:1,z:-5});
      b.hp=b.hpMax=1000; w.tick=300;
      use(w);
      expect(b.hp).toBeLessThan(1000);
      if(rank==="Rare") rareDamage=1000-b.hp;
      else expect(1000-b.hp).toBeGreaterThanOrEqual(rareDamage*1.5-1);
      expect(b.x).toBe(at(2,0).x);
      expect(b.hardUntil).toBe(w.tick+1+msToTicks(300));
    }
  });
});

describe("xg12",()=>{
  it("Epic keeps the Rare push, slow and wound",()=>{
    const w=make();
    wallet(w).linhSa=1200;
    for(const [slot,mech] of (["kiem-thung","loi-phu-tru","phong-an-vong"] as const).entries()){
      force(w,mech,"Epic");
      applyCommand(w,{type:"place",mech,seat:0,slot});
    }
    Object.assign(w.heroes![0]!,at(0,-5));
    const b=addBeast(w,"nham-vien",{x:1,z:-5});
    w.tick=300; w.phase="wave"; stepMechanisms(w);
    expect(b.x).toBe(at(1.5,0).x);
    expect(b.slows.some(s=>s.pct===20)).toBe(true);
  });
  it("Rare pill absorbs hits even at full Health and keeps the ordinary recovery",()=>{
    const local=createLocal(0,stage,1000);
    local.hp=local.hpMax;
    onConsumable(local,{type:"consumable",seat:0,tick:0,x:0,z:0,kind:"hoi-xuan-dan",rank:"Rare"});
    expect(local.shield).toBe(pct(local.hpMax,8));
    expect(local.shieldUntil).toBe(local.tick+msToTicks(4000));
    expect(local.healLeft).toBe(150);
  });
  it("charges all three rolls, never pays a new bargain or free resale",()=>{
    const w=make(); wallet(w).linhSa=60;
    roll(w); roll(w); roll(w);
    expect(wallet(w).linhSa).toBe(0);
    expect(stall(w).bargain).toBeNull();
    buy(w,"hoi-xuan-dan");
    expect(w.consumables.seats[0]!.slots[0]!.count).toBe(0);
    const slot=w.mechanisms.slots[0]!;
    Object.assign(slot,{mech:"kiem-thung",paid:0,paidInBreak:0,breakId:w.shop.breakId});
    expect(sellRefund(w,slot)).toBe(0);
  });
  it("reports a full pouch exactly at break start, even after spending or selling",()=>{
    const w=make();wallet(w).linhSa=800;
    applyCommand(w,{type:"place",mech:"kiem-thung",seat:0,slot:0});
    for(let i=0;i<3;i++){buy(w,"hoi-xuan-dan");buy(w,"kim-than-phu");}
    wallet(w).linhSa=5;onBreakStart(w);
    expect(stockModel(w,0)).toMatchObject({message:"Pouch full",fee:10});
    roll(w);
    expect(stall(w).rolls).toBe(0);
    applyCommand(w,{type:"sell",seat:0,slot:0});
    expect(stockModel(w,0)).toMatchObject({message:"Pouch full"});
    expect(stall(w).bargain).toBeNull();
  });
  it("emits success once per hold, roll and zero-price buy",()=>{
    const w=make();wallet(w).linhSa=10;
    hold(w,"loi-phu-tru");roll(w);roll(w);onBreakStart(w);
    buy(w,"hoi-xuan-dan");buy(w,"hoi-xuan-dan");
    expect(w.events.drain().filter(e=>e.type.startsWith("shop-")).map(e=>e.type))
      .toEqual(["shop-held","shop-rolled","shop-free"]);
  });
  it("stock=2 rotates ids and keeps distinct ranks, essentials and precise commands",()=>{
    expect(optionsFromUrl("?stock=2",false)).not.toHaveProperty("stock");
    expect(optionsFromUrl("?shop=2&stock=2",false)).not.toHaveProperty("stock");
    expect(optionsFromUrl("?shop=2&stock=2",true)).toMatchObject({shop:2,stock:2});
    let duplicate=0;
    for(let seed=1;seed<=100;seed++){
      const h={...testHeader({seed,mode:"survival"}),shop:2 as const,stock:2 as const};
      const w=createWorld(stage,seed,h);
      const items=stockModel(w,0).items;
      expect(new Set(items.map(i=>i.id+i.rank)).size).toBe(6);
      expect(items.map(i=>i.id)).toEqual(expect.arrayContaining(["hoi-xuan-dan","loi-phu-tru","loi-hoa-phu"]));
      const i=items.findIndex((v,k)=>items.some((b,j)=>j<k&&b.id===v.id));
      if(i<0) continue;
      duplicate++;
      const {id,rank,price}=items[i]!;
      wallet(w).linhSa=0;
      applyCommand(w,{type:"shop-hold",seat:0,item:id,offer:i});
      rollAtCost(w);
      expect(stockModel(w,0).items[i]).toMatchObject({id,rank,state:{held:true}});
      onBreakStart(w);
      expect(stockModel(w,0).items[i]).toMatchObject({id,rank,state:{held:false}});
      wallet(w).linhSa=500;
      const cmd = i<3 ? {type:"place" as const,mech:id as MechanismId,seat:0,slot:0} :
        {type:"buy" as const,item:id as ConsumableId,seat:0};
      applyCommand(w,cmd);
      expect(wallet(w).linhSa).toBe(500);
      applyCommand(w,{...cmd,offer:i});
      expect(wallet(w).linhSa).toBe(500-price);
      expect(i<3?w.mechanisms.slots[0]!.rank:w.consumables.seats[0]!.slots[0]!.ranks?.[0]).toBe(rank);
    }
    expect(duplicate).toBeGreaterThan(0);
    function rollAtCost(w:World){wallet(w).linhSa=100;roll(w);}
  });
});

it("reserves the only stack with room even with the second talisman held",()=>{
  for(let seed=1;seed<=40;seed++){
    const w=createWorld(stage,seed,{...testHeader({seed,mode:"survival"}),shop:2,stock:2});
    const items=stockModel(w,0).items;
    const slots=w.consumables.seats[0]!.slots;
    Object.assign(slots[0]!,{item:"hoi-xuan-dan",count:3});
    Object.assign(slots[1]!,{item:"kim-than-phu",count:2});
    wallet(w).linhSa=5;
    applyCommand(w,{type:"shop-hold",seat:0,item:items[4]!.id,offer:4});
    onBreakStart(w);
    const next=stockModel(w,0).items;
    expect(next[4]).toMatchObject({id:items[4]!.id,rank:items[4]!.rank});
    expect(next.some(i=>i.id==="kim-than-phu" && i.state.available)).toBe(true);
    expect(next.some(i=>i.id==="loi-hoa-phu")).toBe(true);
  }
});

it("does not mark a full pouch as blocked if its owner can upgrade",()=>{
  const w=make();
  wallet(w).linhSa=1000;
  applyCommand(w,{type:"place",mech:"kiem-thung",seat:0,slot:0});
  for(let i=0;i<3;i++){buy(w,"hoi-xuan-dan");buy(w,"kim-than-phu");}
  wallet(w).linhSa=upgradePrice(w.mechanisms.slots[0]!);
  onBreakStart(w);
  expect(stockModel(w,0).message).toBeUndefined();
  applyCommand(w,{type:"upgrade",seat:0,slot:0});
  expect(wallet(w).linhSa).toBe(0);
  expect(stockModel(w,0).message).toBeUndefined();
  expect(stall(w).bargain).toBeNull();
});

it("keeps an attacking talisman if a displaced ward is held next",()=>{
  const w=createWorld(stage,1,{...testHeader({mode:"survival"}),shop:2,stock:2});
  const slots=w.consumables.seats[0]!.slots;
  Object.assign(slots[0]!,{item:"hoi-xuan-dan",count:3});
  Object.assign(slots[1]!,{item:"kim-than-phu",count:2});
  Object.assign(stall(w),{held:"loi-hoa-phu",heldOffer:4});
  wallet(w).linhSa=40;
  onBreakStart(w);
  expect(stockModel(w,0).items[5]!.id).toBe("kim-than-phu");
  wallet(w).linhSa=20;
  applyCommand(w,{type:"shop-hold",seat:0,item:"kim-than-phu",offer:5});
  roll(w);
  expect(stockModel(w,0).items[5]!.state.held).toBe(true);
  expect(stockModel(w,0).items.some(i=>i.id==="loi-hoa-phu")).toBe(true);
});

it("keeps the initial full-pouch notice through a paid reroll",()=>{
  const w=make();
  wallet(w).linhSa=500;
  for(let i=0;i<3;i++){ buy(w,"hoi-xuan-dan"); buy(w,"kim-than-phu"); }
  wallet(w).linhSa=10;
  onBreakStart(w);
  roll(w);
  expect(wallet(w).linhSa).toBe(0);
  expect(stockModel(w,0).message).toBe("Pouch full");
});

it("records and replays indexed shop commands, and hashes stock only under shop",()=>{
  const base=testHeader({mode:"survival"});
  const h={...base,shop:2 as const,stock:2 as const};
  expect(matchRulesHash(stage,{...base,stock:2})).toBe(matchRulesHash(stage,base));
  expect(matchRulesHash(stage,h)).not.toBe(matchRulesHash(stage,{...base,shop:2}));
  const runner=createMatchRunner({...h,rulesHash:matchRulesHash(stage,h)});
  runner.send({type:"shop-hold",item:"loi-phu-tru",seat:0,offer:1});
  runner.send({type:"shop-roll",word:"trade",seat:0});
  runner.send({type:"buy",item:"hoi-xuan-dan",seat:0,offer:3});
  runner.send({type:"start"});
  for(let i=0;i<610;i++) runner.tick();
  runner.stop();
  expect(replayCheck(runner)).toMatchObject({same:true,official:{same:true}});
});


it("Epic pill grants a stronger shield and splits the same dose into burst and recovery",()=>{
  const local=createLocal(0,stage,1000);
  local.hp=100;
  const event={type:"consumable",seat:0,tick:0,x:0,z:0,kind:"hoi-xuan-dan",rank:"Epic"} as const;
  onConsumable(local,event);
  expect(local.hp).toBe(160);
  expect(local.shield).toBe(72);
  expect(local.shieldUntil).toBe(local.tick+msToTicks(8000));
  expect(local.healLeft).toBe(90);
  for(local.tick=0;local.tick<120;local.tick++) stepConsumableEffects(local);
  expect(local.hp).toBe(250);
  local.shield=120;
  local.shieldUntil=700;
  onConsumable(local,{...event,rank:"Rare"});
  expect(local.shield).toBe(120);
  expect(local.shieldUntil).toBe(700);
});
