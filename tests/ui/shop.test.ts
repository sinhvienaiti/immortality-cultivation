import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createRequire } from "node:module";
const { JSDOM }=createRequire(new URL("../../../monkeytype/frontend/package.json",import.meta.url))("jsdom");
const shopHost=()=>new JSDOM().window.document.body as HTMLElement;
import { createInputRouter } from "../../src/app/input-router";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SHOP_MODE } from "../../src/content/rules";
import type { LocalInput, MechanismId, Phase, SimCommand, World } from "../../src/content/types";
import { createShopMode, canShop, isMechanism, MAX_LEVEL, rowLabel, shopItems, shopRows, ShopModeModel } from "../../src/ui/shop-mode";
import { onBreakStart, place, sell, upgrade } from "../../src/sim/shop";
import { makeWorld } from "../sim/combat-fixture";
import { createShopStrip, ShopStripModel } from "../../src/ui/shop-strip";

/** canon §5.1, §8.3, §14.3, D45, M0A_PLAN §6.6: shop mode by keys and the mouse strip, without a DOM. */

function shopWorld(options: { phase?: Phase; built?: readonly (readonly [number, MechanismId, number])[]; linhSa?: number } = {}): World {
  const slots = THANH_THACH_AI.field.mechSlots.map((slot) => ({ index: slot.index, mech: null as MechanismId | null, level: 0, paid: 0, paidInBreak: 0, breakId: 0, nextFire: 0 }));
  for (const [index, mech, level] of options.built ?? []) Object.assign(slots[index]!, { mech, level, paid: 150 * level, paidInBreak: 150 * level, breakId: 1 });
  return {
    header: {},
    stage: THANH_THACH_AI,
    phase: options.phase ?? "prep",
    tick: 100,
    mechanisms: { slots },
    shop: { breakId: 1 },
    consumables: { seats: [{ slots: [{ item: "hoi-xuan-dan", count: 2 }, { item: null, count: 0 }], cooldownUntil: 0 }] },
    economy: { wallets: [{ linhSa: options.linhSa ?? 500, thuHach: 0 }] },
  } as unknown as World;
}

function setup(world: World = shopWorld()) {
  const commands: SimCommand[] = [];
  let now = 1000;
  const cursor: number[] = [];
  const model = new ShopModeModel((command) => commands.push(command), 0, { now: () => now, onCursor: (index) => cursor.push(index) });
  model.setWorld(world);
  return { model, commands, cursor, advance: (ms: number) => (now += ms) };
}

const itemIndex = (id: string): number => shopItems().indexOf(id as never);

describe("the shop's stock and rows (canon §8.3, §12.3, §14.3)", () => {
  it("sells the three M0a mechanisms and the three đan phù, mechanisms first, fixed (never random)", () => {
    const items = shopItems();
    expect([...items].sort()).toEqual(["hoi-xuan-dan", "kiem-thung", "kim-than-phu", "loi-hoa-phu", "loi-phu-tru", "phong-an-vong"]);
    expect(items.slice(0, 3).every((id) => isMechanism(id))).toBe(true);
    expect(shopItems()).toEqual(items);
  });

  it("walks the 6 mechanism slots of the stage, then the seat's đan phù slots", () => {
    const rows = shopRows(shopWorld({ built: [[2, "loi-phu-tru", 2]] }), 0);
    expect(rows.map((row) => row.kind)).toEqual(["mech", "mech", "mech", "mech", "mech", "mech", "item", "item"]);
    expect(rows.slice(0, 6).map((row) => row.slotKind)).toEqual(THANH_THACH_AI.field.mechSlots.map((slot) => slot.kind));
    expect(rowLabel(rows[2]!)).toContain("level 2");
    expect(rowLabel(rows[6]!)).toContain("× 2");
    expect(rowLabel(rows[7]!)).toContain("empty");
  });

  it.each(["prep", "break"] as const)("quotes the actual refund in %s", phase => {
    const { world } = makeWorld({ phase });
    const wallet = world.economy.wallets[0]!;
    wallet.linhSa = 1000;
    if (phase === "break") onBreakStart(world);
    place(world, { type: "place", seat: 0, slot: 0, mech: "kiem-thung" });
    expect(wallet.linhSa).toBe(850);
    if (phase === "break") {
      onBreakStart(world);
      expect(shopRows(world, 0)[0]!.refund).toBe(105);
      upgrade(world, { type: "upgrade", seat: 0, slot: 0 });
      expect(wallet.linhSa).toBe(745);
    }
    const { model } = setup(world);
    model.open();
    model.handleAction("sell");
    const before = wallet.linhSa;
    expect(model.rows()[0]!.sameBreak).toBe(true);
    sell(world, { type: "sell", seat: 0, slot: 0 });
    const refund = wallet.linhSa - before;
    expect(refund).toBe(phase === "prep" ? 150 : 105 + 105);
    expect(model.message).toContain(`refund ${refund} Gold`);
  });

  it("opens in prep and breaks only and offers 3 levels", () => {
    expect((["prep", "warning", "wave", "break", "lull", "boss", "victory", "defeat"] as const).filter(canShop)).toEqual(["prep", "break"]);
    expect(MAX_LEVEL).toBe(3);
  });
});

describe("shop mode by keys (canon §5.1, D45)", () => {
  it("closes at wave warning and rejects stale keyboard and mouse purchase intents", () => {
    const w = shopWorld();
    const t = setup(w);
    t.model.open();
    w.phase = "warning";
    t.model.setWorld(w);
    expect(t.model.isOpen).toBe(false);
    expect(t.cursor.at(-1)).toBe(-1);
    t.model.open();
    t.model.handleAction("enter");
    const strip = new ShopStripModel(t.model);
    strip.clickItem(itemIndex("hoi-xuan-dan"));
    expect(t.model.isOpen).toBe(false);
    expect(t.commands).toEqual([]);
  });

  it("drops letters, moves both cursors with wrap, and tells the stage which slot to light", () => {
    const t = setup();
    t.model.open();
    expect(t.model.isOpen).toBe(true);
    expect(t.model.handleLetter("a")).toBe(false);
    t.model.handleAction("arrow-left");
    expect(t.model.item).toBe(shopItems().length - 1);
    t.model.handleAction("arrow-right");
    expect(t.model.item).toBe(0);
    t.model.handleAction("arrow-up");
    expect(t.model.row).toBe(7);
    t.model.handleAction("arrow-down");
    t.model.handleAction("arrow-down");
    expect(t.model.row).toBe(1);
    // Slot 0 on open, then −1 on the đan phù row 7, then slots 0 and 1.
    expect(t.cursor).toEqual([0, -1, 0, 1]);
    expect(t.commands).toEqual([]);
  });

  it("Enter places a mechanism on an empty slot of its kind and buys a đan phù", () => {
    const t = setup();
    t.model.open();
    t.model.pick(itemIndex("kiem-thung"));
    t.model.point(0);
    t.model.handleAction("enter");
    expect(t.commands).toEqual([{ type: "place", seat: 0, slot: 0, mech: "kiem-thung" }]);
    // A post mechanism on the strip slot: a hint, no command.
    t.model.pick(itemIndex("loi-phu-tru"));
    t.model.handleAction("enter");
    expect(t.commands).toHaveLength(1);
    expect(t.model.message).toContain("post");
    t.model.pick(itemIndex("hoi-xuan-dan"));
    t.model.handleAction("enter");
    expect(t.commands.at(-1)).toEqual({ type: "buy", seat: 0, item: "hoi-xuan-dan" });
    // A mechanism on a đan phù row: a hint only.
    t.model.point(6);
    t.model.pick(itemIndex("phong-an-vong"));
    t.model.handleAction("enter");
    expect(t.commands).toHaveLength(2);
  });

  it("= upgrades and - sells only on a second press within the window, on the same slot", () => {
    const t = setup(shopWorld({ phase: "break", built: [[1, "loi-phu-tru", 1], [3, "phong-an-vong", MAX_LEVEL]] }));
    t.model.open();
    t.model.point(1);
    t.model.handleAction("upgrade");
    expect(t.commands).toEqual([]);
    expect(t.model.message).toContain("Press = again");
    t.advance(SHOP_MODE.confirmMs - 1);
    t.model.handleAction("upgrade");
    expect(t.commands).toEqual([{ type: "upgrade", seat: 0, slot: 1 }]);
    // Too slow: the second press only asks again.
    t.model.handleAction("sell");
    t.advance(SHOP_MODE.confirmMs + 1);
    t.model.handleAction("sell");
    expect(t.commands).toHaveLength(1);
    t.model.handleAction("sell");
    expect(t.commands.at(-1)).toEqual({ type: "sell", seat: 0, slot: 1 });
    // Moving the cursor cancels a pending press; a top-level mechanism cannot go up.
    t.model.handleAction("upgrade");
    t.model.handleAction("arrow-down");
    t.model.handleAction("arrow-up");
    t.model.handleAction("upgrade");
    expect(t.commands).toHaveLength(2);
    t.model.point(3);
    t.model.handleAction("upgrade");
    t.model.handleAction("upgrade");
    expect(t.commands).toHaveLength(2);
    expect(t.model.message).toContain("max level");
    // An empty slot: nothing to upgrade or sell.
    t.model.point(0);
    t.model.handleAction("sell");
    t.model.handleAction("sell");
    expect(t.commands).toHaveLength(2);
  });

  it("Esc leaves; through the real key router the arrows never reach the player while it is open", () => {
    const listeners = new Map<string, ((event: unknown) => void)[]>();
    const win = {
      performance: { now: () => 0 },
      addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, [...(listeners.get(type) ?? []), listener]),
      removeEventListener: () => undefined,
    };
    const fire = (code: string, key: string) => {
      for (const listener of listeners.get("keydown") ?? []) listener({ code, key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, keyCode: 0, timeStamp: 1, preventDefault() {} });
    };
    const t = setup(shopWorld({ built: [[1, "loi-phu-tru", 1]] }));
    const locals: LocalInput[] = [];
    const commands: SimCommand[] = [];
    createInputRouter(win as unknown as Window, { command: (command) => commands.push(command), local: (input) => locals.push(input) }, {
      seat: 0,
      origin: () => ({ x: 0, z: 0 }),
      shop: () => t.model,
      canShop: () => true,
      banQuyetLive: () => false,
    });
    fire("ArrowUp", "ArrowUp");
    expect(locals).toEqual([{ type: "arrows", mask: 1 }]);
    fire("Backquote", "`");
    expect(t.model.isOpen).toBe(true);
    // Opening stops the walk; arrows, Enter, = and - now belong to the shop.
    expect(locals.at(-1)).toEqual({ type: "arrows", mask: 0 });
    for (const [code, key] of [["ArrowDown", "ArrowDown"], ["ArrowLeft", "ArrowLeft"], ["ArrowRight", "ArrowRight"], ["Equal", "="], ["Equal", "="], ["KeyA", "a"]] as const) fire(code, key);
    expect(locals).toHaveLength(2);
    expect(t.commands).toEqual([{ type: "upgrade", seat: 0, slot: 1 }]);
    expect(commands).toEqual([]);
    fire("Escape", "Escape");
    expect(t.model.isOpen).toBe(false);
    fire("ArrowLeft", "ArrowLeft");
    expect(locals.at(-1)).toEqual({ type: "arrows", mask: 4 });
  });
});

describe("the mouse strip (canon §14.3)", () => {
  it("buys a đan phù on a click, arms a mechanism then places it on an empty slot", () => {
    const t = setup();
    const strip = new ShopStripModel(t.model);
    strip.clickItem(itemIndex("kim-than-phu"));
    expect(t.commands).toEqual([{ type: "buy", seat: 0, item: "kim-than-phu" }]);
    strip.clickItem(itemIndex("phong-an-vong"));
    expect(strip.armed).toBe(itemIndex("phong-an-vong"));
    strip.clickRow(1);
    expect(t.commands.at(-1)).toEqual({ type: "place", seat: 0, slot: 1, mech: "phong-an-vong" });
    expect(strip.armed).toBe(-1);
    // A second click on the armed item disarms it.
    strip.clickItem(itemIndex("kiem-thung"));
    strip.clickItem(itemIndex("kiem-thung"));
    expect(strip.armed).toBe(-1);
  });

  it("selects a built slot; Nâng and Bán act on the second click", () => {
    const t = setup(shopWorld({ phase: "break", built: [[4, "loi-phu-tru", 1]] }));
    const strip = new ShopStripModel(t.model);
    strip.clickRow(4);
    expect(strip.selected).toBe(4);
    strip.act("upgrade");
    expect(t.commands).toEqual([]);
    strip.act("upgrade");
    expect(t.commands).toEqual([{ type: "upgrade", seat: 0, slot: 4 }]);
    strip.act("sell");
    strip.act("sell");
    expect(t.commands.at(-1)).toEqual({ type: "sell", seat: 0, slot: 4 });
    strip.clickRow(0);
    expect(strip.selected).toBe(-1);
  });
});

describe("keyboard shop focus on close", () => {
  function setupShop() {
    const host = shopHost();
    const doc = host.ownerDocument;
    const opener = doc.createElement("button");
    host.append(opener);
    const commands: SimCommand[] = [];
    const shop = createShopMode(host, command => commands.push(command), 0);
    shop.frame(shopWorld(), {} as FrameInfo);
    return { doc, opener, commands, shop };
  }

  it("releases the offer immediately when opened from the body, including after cancelling placement", () => {
    const { doc, shop, commands } = setupShop();
    shop.open();
    expect(doc.activeElement?.getAttribute("data-item")).toBe("kiem-thung");
    shop.close();
    expect(doc.activeElement === doc.body).toBe(true);
    shop.open();
    shop.handleAction("enter");
    shop.flushFocus?.();
    expect(doc.activeElement?.hasAttribute("data-row")).toBe(true);
    shop.handleAction("escape");
    expect(doc.activeElement === doc.body).toBe(true);
    shop.open();
    expect(doc.activeElement?.getAttribute("data-item")).toBe("kiem-thung");
    expect(commands).toEqual([]);
    shop.dispose();
    doc.defaultView!.close();
  });

  it("returns to the opener without scrolling or activating it and leaves a covering dialog alone", () => {
    const { doc, shop, opener } = setupShop();
    const dialogButton = doc.createElement("button");
    doc.body.append(dialogButton);
    const click = vi.fn();
    opener.onclick = click;
    opener.focus();
    shop.open();
    const focus = vi.spyOn(opener, "focus");
    shop.close();
    expect(doc.activeElement === opener).toBe(true);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    shop.open();
    dialogButton.focus();
    shop.close();
    shop.close();
    expect(doc.activeElement === dialogButton).toBe(true);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(click).not.toHaveBeenCalled();
    shop.dispose();
    doc.defaultView!.close();
  });

  it.each(["hidden", "inert", "disabled", "removed"])("releases focus if the opener becomes %s", state => {
    const { doc, shop, opener } = setupShop();
    opener.focus();
    shop.open();
    if (state === "removed") opener.remove();
    else opener.setAttribute(state, "");
    shop.close();
    expect(doc.activeElement === doc.body).toBe(true);
    shop.dispose();
    doc.defaultView!.close();
  });
});

it("refreshes both shop hints and confirmation keys from current settings", () => {
  let map: Record<string, string> = {};
  const options = { keymap: () => map };
  const host = shopHost();
  const root = host as unknown as HTMLElement;
  const mode = createShopMode(root, () => {}, 0, options);
  const strip = createShopStrip(root, () => {}, 0, options);
  const world = shopWorld({ built: [[1, "loi-phu-tru", 1]] });
  mode.model.setWorld(world);
  mode.open();
  mode.model.point(1);
  const check = (shop: string, enter: string, upgrade: string, sell: string, arrows: string) => {
    mode.frame(world, {} as FrameInfo);
    strip.frame(world, {} as FrameInfo);
    expect(host.querySelector(".ic-shop__title")!.textContent).toBe("Shop " + shop);
    expect([...host.querySelectorAll(".ic-shop__legend")].map(n => [...n.children].map(c=>c.textContent).join(" · "))).toEqual([
      `←→ Item · ${arrows.replace(" ","")} Slot · ${enter} Buy/place · ${upgrade} Upgrade · ${sell} Sell · Esc Close`,
      shop + " Keyboard shop",
    ]);
    (host.ownerDocument.activeElement as HTMLElement).blur();
    mode.handleAction("enter");
    expect(mode.model.message).toBe(`Slot 2 contains Thunder pillar: ${upgrade} upgrade, ${sell} sell`);
    mode.handleAction("upgrade");
    expect(mode.model.message).toBe(`Press ${upgrade} again to upgrade Thunder pillar to level 2 (${mode.model.rows()[1]!.upgradeCost} Gold)`);
    mode.handleAction("sell");
    expect(mode.model.message).toBe(`Press ${sell} again to sell Thunder pillar (refund 150 Gold)`);
  };
  check("`", "Enter", "=", "-", "↑ ↓");
  map = { upgrade: "BracketRight", sell: "BracketLeft", shop: "Digit0", enter: "Slash", "arrow-up": "Digit7" };
  check("0", "/", "]", "[", "7 ↓");
  mode.dispose();
  strip.dispose();
});

it("tracks a single cursor across items and legal targets and exposes shop messages", () => {
  const host = shopHost();
  const mode = createShopMode(host as unknown as HTMLElement, () => {}, 0);
  const world = shopWorld();
  mode.model.setWorld(world);
  mode.open();
  const check = (item: number | null, slot: number | null) => {
    mode.frame(world, {} as FrameInfo);
    for (const [name, index] of [["ic-shop__item", item], ["ic-shop__slot", slot]] as const) {
      const nodes = [...host.querySelectorAll("."+name)];
      const current = nodes.filter(n => n.hasAttribute("aria-current"));
      if (index === null) { expect(current).toHaveLength(0); continue; }
      expect(current).toHaveLength(1);
      const node=name.endsWith("slot")?host.querySelector('[data-row="'+index+'"]'):nodes[index];
      expect(current[0]).toBe(node);
      expect(node!.getAttribute("aria-current")).toBe("true");
      expect(node!.classList.contains("is-cursor")).toBe(true);
    }
  };
  check(0, null);
  expect(host.querySelector("[role=dialog]")?.getAttribute("aria-modal")).toBe("true");
  const message = host.querySelector(".ic-shop__msg")!;
  expect(message.getAttribute("role")).toBe("status");
  expect(message.getAttribute("aria-live")).toBe("polite");
  mode.handleAction("arrow-right");
  check(1, null);
  mode.handleAction("arrow-down");
  check(null, 1);
  mode.handleAction("arrow-up");
  check(null, 5);
  mode.handleAction("arrow-left");
  check(0, null);
  mode.handleAction("upgrade");
  check(0, null);
  expect(message.textContent).not.toBe("");
  mode.dispose();
});

import { existsSync } from "node:fs";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SHOP_CATEGORIES, categoryOf, itemDescription, itemIcon, itemUse, visibleRows, shortfall } from "../../src/ui/shop-view";
it("classifies every shop id exactly once and ships both icon sizes",()=>{
  for(const id of shopItems()){
    expect(SHOP_CATEGORIES.filter(c=>c.ids.includes(id))).toHaveLength(1);
    for(const size of [64,128] as const)expect(existsSync("public"+itemIcon(id,size))).toBe(true);
  }
  expect(shopItems().map(categoryOf)).toEqual(["mechanisms","mechanisms","mechanisms","pills","pills","pills"]);
});
it("formats all six base effects, units, fit and rebound pouch keys",()=>{
  expect(shopItems().map(id=>itemDescription(id))).toEqual([
    "Strip: 4 × 2 m. Slows ground beasts by 25% and hits each second.",
    "Every 4 s, hits up to 3 ground beasts within 7 m.",
    "Every 10 s, traps a beast within 7 m. Lowers Posture. Holds it for up to 3 s.",
    "Restores 25% health over 2 s.",
    "Shield: 20% of max health for 8 s.",
    "Blast radius: 3 m. Aim anywhere on the field. Auto-target: 14 m.",
  ]);
  const effect=MECHANISM_DEFS["kiem-thung"].effect;
  if(effect.kind!=="strip")throw Error("Expected strip");
  expect(itemDescription("kiem-thung",{...effect,lengthMm:5750})).toContain("5.75 × 2");
  expect(itemUse("hoi-xuan-dan",{"item-1":"Digit7"},false,3)).toBe("Use with 7 / 2 / 3");
  expect(itemUse("kiem-thung",{},true)).toBe("Fits: any escort slot");
});
it("groups only empty rows and keeps original indices in both match modes",()=>{
  const rows=shopRows(makeWorld({phase:"prep"}).world,0);
  expect(visibleRows(rows,null)).toEqual([{group:"+6 empty slots"},{group:"+2 empty pouch slots"}]);
  expect(visibleRows([rows[0]!, rows.at(-1)!],null)).toEqual([{group:"+1 empty slot"},{group:"+1 empty pouch slot"}]);
  for(const id of ["kiem-thung","loi-phu-tru"] as const){
    const list=visibleRows(rows,id);
    expect(list.flatMap(r=>"index" in r?[r.index]:[])).toEqual(id==="kiem-thung"?[0,2]:[1,3,4,5]);
    expect(list.at(-2)).toEqual({group:id==="kiem-thung"?"+4 other empty slots":"+2 other empty slots"});
  }
  const escorts=shopRows(makeWorld({phase:"prep",mode:"survival"}).world,0);
  expect(visibleRows(escorts,null,true)).toEqual([{group:"+3 empty escort slots"}]);
  expect(visibleRows(escorts,"kiem-thung",true)).toHaveLength(3);
  expect(visibleRows(shopRows(shopWorld({built:[[5,"loi-phu-tru",1]]}),0),null).slice(0,2)).toMatchObject([{index:5},{index:6}]);
});
it("routes Enter and Space to tabs without a purchase or ultimate and follows arrows across categories",()=>{
  const host=shopHost(),win=host.ownerDocument.defaultView!,commands:SimCommand[]=[];
  const world=shopWorld({linhSa:200}),send=(c:SimCommand)=>{commands.push(c)};
  const shop=createShopMode(host,send,0);
  const router=createInputRouter(win,{command:send,local:()=>{}},{seat:0,origin:()=>({x:0,z:0}),shop:()=>shop,canShop:()=>true,banQuyetLive:()=>true});
  const frame=()=>shop.frame(world,{} as FrameInfo);
  const key=(code:string)=>{
    for(const type of ["keydown","keyup"])win.dispatchEvent(new win.KeyboardEvent(type,{code,key:code==="Space"?" ":code,bubbles:true}));
    frame();
  };
  frame();shop.open();frame();
  expect(host.querySelectorAll('[role=tab]')).toHaveLength(2);
  for(const [code,category] of [["Space","pills"],["Enter","mechanisms"],["Enter","pills"]] as const){
    host.querySelector<HTMLElement>("[data-category="+category+"]")!.focus();
    key(code);
    expect(host.querySelector("[aria-selected=true]")?.getAttribute("data-category")).toBe(category);
    expect(commands).toEqual([]);
  }
  key("ArrowRight");expect(host.querySelector("[aria-current]")?.getAttribute("data-item")).toBe("kim-than-phu");
  key("ArrowLeft");key("ArrowLeft");expect(host.querySelector("[aria-current]")?.getAttribute("data-item")).toBe("phong-an-vong");
  expect(host.querySelectorAll("[data-item]")).toHaveLength(6);
  for(const [id,need] of [["phong-an-vong",50],["loi-phu-tru",100]] as const){
    const button=host.querySelector<HTMLElement>('[data-item="'+id+'"]')!;
    button.focus();frame();
    expect(button.getAttribute("aria-label")).toContain("Need "+need+" more Gold");
    expect(button.querySelector(".ic-shop__need")?.textContent).toBe("Need "+need+" more");
    expect(button.querySelector(".ic-shop__coin")).toBeTruthy();
    expect(button.classList.contains("is-poor")).toBe(true);
    expect(win.getComputedStyle(button.querySelector(".ic-shop__price")!).textDecorationLine).not.toBe("line-through");
    expect(host.querySelector(".ic-shop__detail")?.textContent).toContain("Need "+need+" more Gold");
  }
  expect(shortfall(150,200)).toBe(0);
  router.dispose();shop.dispose();win.close();
});
it("prioritizes held and built items over hover and restores focus after a sale",()=>{
  const host=shopHost(),doc=host.ownerDocument,world=makeWorld({phase:"prep"}).world;
  const cursors:number[]=[];
  const mode=createShopMode(host,c=>{
    if(c.type==="place")place(world,c);
    if(c.type==="sell")sell(world,c);
  },0,{onCursor:i=>cursors.push(i)});
  const frame=()=>mode.frame(world,{} as FrameInfo);
  const key=(k:Parameters<typeof mode.handleAction>[0])=>{mode.handleAction(k);frame()};
  const card=()=>host.querySelector(".ic-shop__detail")!.textContent!;
  const hover=()=>host.querySelector("[data-item=loi-phu-tru]")!.dispatchEvent(new doc.defaultView!.MouseEvent("mouseenter"));
  frame();mode.open();frame();
  hover();expect(card()).toContain("Thunder pillar");
  key("enter");key("arrow-down");hover();
  expect(card()).toContain("Sword stakes");
  expect(doc.activeElement?.getAttribute("data-row")).toBe("2");
  key("enter");expect(card()).not.toContain("Level");
  for(let i=0;i<3;i++)key("arrow-right");
  key("arrow-down");expect(card()).toContain("Level 1");
  key("sell");expect(doc.activeElement?.getAttribute("data-row")).toBe("2");
  key("sell");expect(doc.activeElement?.getAttribute("data-item")).toBe("hoi-xuan-dan");
  expect(cursors.at(-1)).toBe(-1);
  expect(host.querySelectorAll("[data-empty-group][tabindex]")).toHaveLength(0);
  mode.dispose();doc.defaultView!.close();
});

it("shows the soul pouch keys including the remapped third item", () => {
  expect(itemUse("hoi-xuan-dan", {}, true, 3, true)).toBe("Use with 6 / 7 / 8");
  expect(itemUse("hoi-xuan-dan", { "soul-item-3": "Digit9" }, true, 3, true)).toBe("Use with 6 / 7 / 9");
});
