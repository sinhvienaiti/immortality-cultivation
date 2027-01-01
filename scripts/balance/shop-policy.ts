import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { RANKS, SHOP_V2, STOCK, type Rank, type StockId } from "../../src/content/data/shop-ranks";
import { SIM, SURVIVAL } from "../../src/content/rules";
import type { LocalState, PointU, SimCommand, World } from "../../src/content/types";
import { cardShopPrice, upgradePrice } from "../../src/sim/shop";
import { isEscort, placement, rankPrice, stockModel } from "../../src/sim/shop-ranks";
import { levelPm } from "../../src/sim/mechanisms";
import { within, mmToU } from "../../src/sim/fixed";

export type DosePolicy = "A" | "B";
export type Benefit = (id:StockId,rank:Rank)=>number;
type Offer = ReturnType<typeof stockModel>["items"][number];
type Pick = { score:number; cmd:SimCommand; item:Offer };
const selection=(o:Offer)=>o.offer===undefined?{}:{offer:o.offer};

const eligible = ({id,state}:Offer) => !state.full && !(isEscort(id) && state.owned);
const escorts = (w:World) => w.mechanisms.slots.slice(0,SURVIVAL.escort.slots)
  .filter(s=>s.mech && (s.owner===undefined || s.owner===0));

export class Shopper {
  ticks = 0;
  openTicks = 0;
  readTicks = 0;
  tradeTicks = 0;
  delay = 0;
  upgrades = 0;
  contests = 0;
  upgradeWins = 0;
  noPurchase = 0;
  private observed = -1;
  private undecided = false;
  rolls = 0;
  holds = 0;
  buys: {id: StockId; rank: Rank}[] = [];
  private done = -1;

  constructor(private readonly benefit:Benefit, private readonly wpm=35, private readonly policy:DosePolicy="A") {}
  charge(ticks: number): void { this.ticks += ticks; }

  // Snapshot before cards or shop commands change the wallet, stock or levels.
  enterBreak(w:World):void {
    if (w.phase!=="break" || w.shop.breakId===this.observed) return;
    this.observed=w.shop.breakId;
    const money=w.economy.wallets[0]!.linhSa;
    const upgrade=Math.min(...escorts(w).map(s=>cardShopPrice(w,0,upgradePrice(s))).filter(cost=>cost>0));
    const purchase=Math.min(...stockModel(w,0).items.filter(eligible).map(o=>o.price));
    this.undecided=upgrade<=money && purchase<=money && money<upgrade+purchase;
    if (this.undecided) {
      this.contests++;
      // An expired break (even after holds or rolls) remains in the denominator.
      this.noPurchase++;
    }
  }

  choose(w: World, _local: LocalState): SimCommand | undefined {
    this.enterBreak(w);
    const rest=w.shop.breakId;
    if (rest===this.done) return;
    const money=w.economy.wallets[0]!.linhSa;
    const {items,fee,word}=stockModel(w,0);
    const choices:Pick[]=[];
    let hold:Pick|undefined;
    let redraw=0;
    const [common,rare]=SHOP_V2.thresholds[Math.min(rest,SHOP_V2.thresholds.length-1)]!;
    const chances=[common,rare-common,100-rare];
    for(const item of items){
      const {id,rank,state,price}=item;
      if(!eligible(item)) continue;
      const factor=this.policy==="A" ? 1 : 0.5 ** state.owned;
      const score=factor*this.benefit(id,rank)/Math.max(price,1);
      if(state.available){
        const cmd:SimCommand=isEscort(id)
          ? {type:"place",seat:0,mech:id,slot:placement(w,id),...selection(item)}
          : {type:"buy",seat:0,item:id,...selection(item)};
        choices.push({score,cmd,item});
      } else if(w.shop.stalls && !state.held && state.short && rest+1<w.waves.total && score>(hold?.score??0)){
        hold={score,item,cmd:{type:"shop-hold",seat:0,item:id,...selection(item)}};
      }
      if(fee!==null && !state.held && price>0){
        // Expected utility per stone after paying, without peeking at the next seed.
        const expected=RANKS.reduce((sum,r,i)=>{
          const cost=fee+rankPrice(w,0,id,r);
          return sum+(cost<=money?chances[i]!*factor*this.benefit(id,r)/cost:0);
        },0)/100;
        redraw=Math.max(redraw,expected);
      }
    }
    for(const slot of escorts(w)){
      if(!slot.mech) continue;
      const cost=cardShopPrice(w,0,upgradePrice(slot));
      if(!cost||cost>money) continue;
      const id=slot.mech, rank=slot.rank??"Common";
      const gain=this.benefit(id,rank)*(levelPm(slot.level+1)-levelPm(slot.level))/1000;
      const item={...items.find(o=>o.id===id)??items[slot.index]!,id,rank,
        name:MECHANISM_DEFS[id].name,category:STOCK[id].category,effect:STOCK[id].effects[RANKS.indexOf(rank)]!};
      choices.push({score:gain/cost,cmd:{type:"upgrade",seat:0,slot:slot.index},item});
    }
    const best=choices.sort((a,b)=>b.score-a.score)[0];
    const score=Math.max(0,best?.score??0);
    const reserve=hold && !items.some(i=>i.state.held) && hold.score>score && hold.score>=redraw;
    const trade=!reserve && redraw>score;
    const chosen=reserve?hold:best;
    if(!trade && (!chosen||chosen.score<=0)){this.done=rest;return;}
    const cmd:SimCommand=trade?{type:"shop-roll",seat:0,word}:chosen!.cmd;
    // Only open the detail of the selected offer. Reserve real ticks before dispatch.
    const item=chosen?.item;
    const words=!trade && item ? [item.name,...(w.shop.stalls?[item.rank,item.category]:[]),item.effect].join(" ").split(/\s+/).length:0;
    const read=words*SIM.tickHz/4;
    const type=trade?Math.ceil(word.length*12*SIM.tickHz/this.wpm):0;
    this.delay=read+type;
    if(w.tick+this.delay>=w.phaseEndsAt){this.done=rest;return;}
    this.tradeTicks+=type; this.readTicks+=read;
    if(cmd.type==="shop-hold") this.holds++;
    else if(cmd.type==="shop-roll") this.rolls++;
    else {
      if(this.undecided){
        this.undecided=false;
        this.noPurchase--;
        if(cmd.type==="upgrade") this.upgradeWins++;
      }
      if(cmd.type==="upgrade") this.upgrades++;
      else if(item) this.buys.push({id:item.id,rank:item.rank});
    }
    return cmd;
  }

  use(w: World, local: LocalState, origin: PointU): SimCommand | undefined {
    const pouch = w.consumables.seats[0]!;
    if (local.down || w.tick < pouch.cooldownUntil || w.tick % 15 || (w.phase !== "wave" && w.phase !== "boss")) return;
    const near = w.beasts.list.filter(b=>b.alive && within(b.x,b.z,origin.x,origin.z,mmToU(5000))).length;
    for (const id of ["hoi-xuan-dan","kim-than-phu","loi-hoa-phu"]) {
      const slot = pouch.slots.findIndex(s=>s.item===id && s.count);
      if (slot < 0) continue;
      if (id==="hoi-xuan-dan" ? local.hp > local.hpMax*.75 || local.healLeft :
        id==="kim-than-phu" ? local.shield || !near : near < 2 && !(near && w.phase==="boss")) continue;
      return {type:"consumable",seat:0,slot,origin,aim:null};
    }
  }
}
