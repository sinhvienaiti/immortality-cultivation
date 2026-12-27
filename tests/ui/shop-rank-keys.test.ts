import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { SimCommand } from "../../src/content/types";
import { createWorld, applyCommand } from "../../src/sim/world";
import { createShopMode } from "../../src/ui/shop-mode";
import { testHeader } from "../sim/combat-fixture";
const {JSDOM}=createRequire(new URL("../../../monkeytype/frontend/package.json",import.meta.url))("jsdom");

it("uses only the open shop's router, holds with Enter, trades with a word and still buys with Enter",()=>{
  const w=createWorld(THANH_THACH_AI,7,{...testHeader({mode:"survival"}),shop:2});
  const commands:SimCommand[]=[];
  const panel=createShopMode(new JSDOM().window.document.body,c=>{commands.push(c); applyCommand(w,c);},0);
  panel.onEvents([],w);
  expect(panel.handleLetter("t")).toBe(false);
  panel.open();
  panel.handleAction("arrow-right");
  panel.handleAction("enter");
  expect(commands).toEqual([{type:"shop-hold",seat:0,item:"loi-phu-tru"}]);
  const type=(word:string)=>{ for(const letter of word) panel.handleLetter(letter); };
  type("tra"); panel.close(); panel.open(); type("de");
  expect(commands).toHaveLength(1);
  type("tra"); panel.handleAction("backspace"); type("ade");
  expect(commands[1]).toEqual({type:"shop-roll",seat:0,word:"trade"});
  panel.model.pick(3);
  panel.handleAction("enter");
  expect(commands[2]).toEqual({type:"buy",seat:0,item:"hoi-xuan-dan"});
  expect(w.consumables.seats[0]!.slots[0]?.count).toBe(1);
  panel.dispose();
});

it("leaves legacy letters and Enter unchanged without the flag", () => {
  const w=createWorld(THANH_THACH_AI,1,testHeader({mode:"survival"}));
  const commands:SimCommand[]=[];
  const panel=createShopMode(new JSDOM().window.document.body,c=>commands.push(c),0);
  panel.onEvents([],w);
  panel.open();
  for(const letter of "trade") expect(panel.handleLetter(letter)).toBe(false);
  panel.model.pick(3);
  panel.handleAction("enter");
  expect(commands).toEqual([{type:"buy",seat:0,item:"hoi-xuan-dan"}]);
  panel.dispose();
});

it("keeps the old two-step placement and stops charging at the refresh limit", () => {
  const w=createWorld(THANH_THACH_AI,1,{...testHeader({mode:"survival"}),shop:2});
  const commands:SimCommand[]=[];
  const panel=createShopMode(new JSDOM().window.document.body,c=>{commands.push(c); applyCommand(w,c);},0);
  panel.onEvents([],w);
  panel.open();
  panel.handleAction("enter");
  expect(commands).toHaveLength(0);
  panel.handleAction("enter");
  expect(commands).toEqual([{type:"place",seat:0,slot:0,mech:"kiem-thung"}]);
  const type=()=>{ for(const letter of "trade") panel.handleLetter(letter); };
  type(); type(); type();
  expect(panel.model.message).toBe("Not enough Gold");
  expect(w.economy.wallets[0]!.linhSa).toBe(20);
  w.economy.wallets[0]!.linhSa=100;
  type(); type();
  expect(panel.model.message).toBe("Refresh limit reached");
  expect(w.economy.wallets[0]!.linhSa).toBe(70);
  expect(commands.filter(c=>c.type==="shop-roll")).toHaveLength(3);
  panel.dispose();
});

it("Enter activates the focused tab instead of holding the previous item",()=>{
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,7,{...testHeader({mode:"survival"}),shop:2});
  const commands:SimCommand[]=[];
  const panel=createShopMode(doc.body,c=>commands.push(c),0);
  panel.onEvents([],w); panel.open(); panel.model.pick(1);
  panel.frame(w,{} as Parameters<typeof panel.frame>[1]);
  doc.querySelector('[role="tab"][data-category="pills"]').focus();
  panel.handleAction("enter");
  expect(commands).toEqual([]);
  expect(panel.model.item).toBe(3);
  panel.dispose();
});

it("sends the selected copy's index for purchases, holds and placement only under stock=2",()=>{
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,7,{...testHeader({mode:"survival"}),shop:2,stock:2});
  const commands:SimCommand[]=[];
  const panel=createShopMode(doc.body,c=>{commands.push(c);applyCommand(w,c);},0);
  const stall=w.shop.stalls![0]!;
  stall.ids![2]="kiem-thung";
  stall.ranks[0]="Common"; stall.ranks[2]="Epic";
  panel.onEvents([],w); panel.open();
  const frame=()=>panel.frame(w,{} as Parameters<typeof panel.frame>[1]);
  panel.model.pick(2); frame();
  expect(doc.body.textContent).toContain("Pulses push and briefly pin foes");
  panel.handleAction("enter"); frame(); panel.handleAction("enter");
  expect(commands[0]).toEqual({type:"place",seat:0,mech:"kiem-thung",slot:0,offer:2});
  expect(w.mechanisms.slots[0]!.rank).toBe("Epic");
  panel.model.pick(0); frame(); panel.handleAction("enter");
  expect(commands[1]).toEqual({type:"shop-hold",seat:0,item:"kiem-thung",offer:0});
  w.economy.wallets[0]!.linhSa=100;
  panel.model.pick(3); frame(); panel.handleAction("enter");
  expect(commands[2]).toEqual({type:"buy",seat:0,item:"hoi-xuan-dan",offer:3});
  panel.dispose();
});

import { createShopStrip } from "../../src/ui/shop-strip";
import { onBreakStart } from "../../src/sim/shop";

it("does not let a previous purchase hide Pouch full on reopening the mouse strip",()=>{
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,1,{...testHeader({mode:"survival"}),shop:2});
  const strip=createShopStrip(doc.body,c=>applyCommand(w,c),0);
  const frame=()=>strip.frame(w,{} as Parameters<typeof strip.frame>[1]);
  frame();
  doc.querySelector(".ic-shop-handle").click();
  w.economy.wallets[0]!.linhSa=400;
  for(let i=0;i<3;i++) { strip.model.clickItem(3); strip.model.clickItem(4); }
  frame();
  w.phase="wave"; frame();
  w.economy.wallets[0]!.linhSa=5;
  w.phase="break"; onBreakStart(w); frame();
  doc.querySelector(".ic-shop-handle").click();
  expect(doc.querySelector('[data-ui="shop-strip"]').textContent).toContain("Pouch full");
  strip.dispose();
});

function heldShop() {
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,7,{...testHeader({mode:"survival"}),shop:2});
  const commands:SimCommand[]=[];
  const panel=createShopMode(doc.body,c=>{commands.push(c);applyCommand(w,c);},0);
  const frame=()=>panel.frame(w,{} as Parameters<typeof panel.frame>[1]);
  w.economy.wallets[0]!.linhSa=150;
  w.shop.stalls![0]!.ranks[0]="Common";
  w.shop.stalls![0]!.ranks[1]="Epic";
  applyCommand(w,{type:"place",mech:"kiem-thung",slot:0,seat:0});
  panel.onEvents([],w); panel.open(); frame();
  panel.handleAction("arrow-right"); frame();
  expect(doc.activeElement.dataset.offer).toBe("1");
  panel.handleAction("enter"); frame();
  expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  commands.length=0;
  return {doc,w,commands,panel,frame};
}

it.each([false,true])("keeps a held Epic through two Enters on a built escort (redraw %s)",redraw=>{
  const {doc,w,commands,panel,frame}=heldShop();
  panel.handleAction("arrow-right"); frame();
  panel.handleAction("arrow-right"); frame();
  expect(doc.activeElement.dataset.item).toBe("hoi-xuan-dan");
  panel.handleAction("arrow-down"); frame();
  expect(doc.activeElement.dataset.row).toBe("0");
  panel.handleAction("enter");
  if (redraw) frame();
  panel.handleAction("enter"); frame();
  expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  expect(commands).toEqual([]);
  expect(doc.activeElement.dataset.row).toBe("0");
  panel.dispose();
});

it.each([false,true])("keeps Upgrade and Sell focused across offer previews (ranks %s)",ranks=>{
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,1,{...testHeader({mode:"survival"}),...(ranks?{shop:2 as const}:{})});
  applyCommand(w,{type:"place",mech:"kiem-thung",slot:0,seat:0});
  const strip=createShopStrip(doc.body,c=>applyCommand(w,c),0);
  strip.frame(w,{} as Parameters<typeof strip.frame>[1]);
  doc.querySelector(".ic-shop-handle").click();
  doc.querySelector('[data-row="0"]').click();
  for (const action of ["upgrade","sell"]) {
    const button=doc.querySelector('[data-action="'+action+'"]');
    button.focus();
    const other=doc.querySelector('[data-offer="1"]');
    for(const type of ["mouseenter","mouseleave"]){
      other.dispatchEvent(new doc.defaultView.MouseEvent(type));
      expect(doc.activeElement===button).toBe(true);
    }
  }
  strip.dispose();
});

it("delegates Enter on an empty escort, including before focus catches up",()=>{
  for (const redraw of [false,true]) {
    const {doc,w,commands,panel,frame}=heldShop();
    panel.handleAction("arrow-right"); frame();
    panel.handleAction("arrow-down");
    if(redraw) {
      frame();
      expect(doc.activeElement.dataset.target).toBe("true");
    }
    panel.handleAction("enter");
    expect(commands).toEqual([{type:"place",seat:0,mech:"phong-an-vong",slot:1}]);
    expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
    panel.dispose();
  }
});

it("never creates a hold from mouse clicks on tabs, items or escort slots",()=>{
  const {doc,w,commands,panel,frame}=heldShop();
  const click=(selector:string)=>{doc.querySelector(selector).click();frame();};
  click('[data-category="pills"]');
  click('[data-row="0"]');
  click('[data-offer="3"]');
  click('[data-category="mechanisms"]');
  click('[data-offer="2"]');
  click('[data-row="1"]');
  expect(commands.map(c=>c.type)).toEqual(["buy","place"]);
  expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  panel.dispose();
});

it("delegates Enter while a button still has focus and holds only back on an offer",()=>{
  const {doc,w,commands,panel,frame}=heldShop();
  panel.handleAction("arrow-right"); frame();
  panel.handleAction("arrow-right"); frame();
  const button=doc.createElement("button");
  doc.body.append(button);
  button.focus();
  panel.handleAction("enter"); frame();
  expect(commands).toEqual([]);
  expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  doc.querySelector('[data-offer="3"]').focus();
  expect(doc.activeElement.dataset.item).toBe("hoi-xuan-dan");
  panel.handleAction("enter");
  expect(commands).toEqual([{type:"shop-hold",seat:0,item:"hoi-xuan-dan"}]);
  panel.dispose();
});

it("keeps strip actions and an unaffordable mouse purchase separate from holds",()=>{
  const doc=new JSDOM().window.document;
  const w=createWorld(THANH_THACH_AI,7,{...testHeader({mode:"survival"}),shop:2});
  const commands:SimCommand[]=[];
  const strip=createShopStrip(doc.body,c=>{commands.push(c);applyCommand(w,c);},0);
  w.shop.stalls![0]!.ranks[1]="Epic";
  applyCommand(w,{type:"shop-hold",seat:0,item:"loi-phu-tru"});
  strip.frame(w,{} as Parameters<typeof strip.frame>[1]);
  const click=(selector:string)=>doc.querySelector(selector).click();
  click(".ic-shop-handle");
  click('[data-offer="0"]');
  click('[data-row="0"]');
  click('[data-row="0"]');
  click('[data-action="upgrade"]');
  click('[data-action="sell"]');
  w.economy.wallets[0]!.linhSa=0;
  click('[data-category="pills"]');
  click('[data-offer="3"]');
  expect(commands.map(c=>c.type)).toEqual(["place","buy"]);
  expect(w.shop.stalls![0]!.held).toBe("loi-phu-tru");
  strip.dispose();
});
