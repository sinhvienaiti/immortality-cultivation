import { createRequire } from "node:module";
import type { FrameInfo } from "../../src/app/contracts";
import { buy, place, upgrade } from "../../src/sim/shop";
import { describe, expect, it } from "vitest";
import type { MechanismId, SimCommand } from "../../src/content/types";
import { MECHANISM_IDS, ShopModeModel, rowLabel, shopRows, slotAccepts } from "../../src/ui/shop-mode";
import { createShopStrip, ShopStripModel } from "../../src/ui/shop-strip";
import { makeWorld } from "../sim/combat-fixture";

describe("survival shop", () => {
  it("refreshes Merchant's Seal prices and charges the quoted amounts", () => {
    const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
    const dom = new JSDOM();
    const host = dom.window.document.body as HTMLElement;
    const { world } = makeWorld({ mode: "survival", phase: "prep" });
    const wallet = world.economy.wallets[0]!;
    wallet.linhSa = 1000;
    const strip = createShopStrip(host, command => {
      if (command.type === "buy") buy(world, command);
      if (command.type === "place") place(world, command);
      if (command.type === "upgrade") upgrade(world, command);
    }, 0, { now: () => 1000 });
    const price = (id: string) => host.querySelector(`[data-item="${id}"] .ic-shop__price`)?.textContent;
    const click = (selector: string) => host.querySelector<HTMLElement>(selector)!.click();
    try {
      strip.frame(world, {} as FrameInfo);
      click(".ic-shop-handle");
      click("[data-category=pills]");
      expect(price("hoi-xuan-dan")).toBe("30");
      world.cards!.owned.push("merchants-seal");
      strip.frame(world, {} as FrameInfo);
      expect(price("hoi-xuan-dan")).toBe("27");

      click('[data-item="hoi-xuan-dan"]');
      expect(host.textContent).toContain("Buy Healing pill (27 Gold)");
      expect(wallet.linhSa).toBe(1000 - 27);
      click("[data-category=mechanisms]");
      expect(price("kiem-thung")).toBe("135");
      click('[data-item="kiem-thung"]');
      click('[data-row="0"]');
      expect(wallet.linhSa).toBe(1000 - 27 - 135);
      click('[data-row="0"]');
      click(".ic-shop__act");
      expect(host.textContent).toContain("to level 2 (95 Gold)");
      click(".ic-shop__act");
      expect(wallet.linhSa).toBe(1000 - 27 - 135 - 95);
    } finally {
      strip.dispose();
      dom.window.close();
    }
  });

  it("exposes exactly Escort 1–3 to both shop presenters", () => {
    const { world } = makeWorld({ mode: "survival", phase: "prep" });
    const rows = shopRows(world, 0);
    expect(rows).toHaveLength(3);
    expect(rows.map(row => row.index)).toEqual([0, 1, 2]);
    expect(rows.map(row => row.slotKind)).toEqual([null, null, null]);
    expect(rows.map(rowLabel)).toEqual(["Escort 1 · empty", "Escort 2 · empty", "Escort 3 · empty"]);
    const model = new ShopModeModel(() => {}, 0);
    model.setWorld(world);
    model.open();
    model.handleAction("arrow-up");
    expect(model.row).toBe(2);
    model.handleAction("arrow-down");
    expect(model.row).toBe(0);
  });

  it.each(MECHANISM_IDS)("allows %s in all three slots through keyboard and mouse", mech => {
    for (const slot of [0, 1, 2]) {
      const { world } = makeWorld({ mode: "survival", phase: "prep" });
      const commands: SimCommand[] = [];
      const shop = new ShopModeModel(command => commands.push(command), 0);
      shop.setWorld(world);
      shop.pick(MECHANISM_IDS.indexOf(mech)); shop.point(slot);
      shop.handleAction("enter");
      expect(commands.pop()).toEqual({ type: "place", seat: 0, slot, mech });
      const strip = new ShopStripModel(shop);
      strip.clickItem(MECHANISM_IDS.indexOf(mech)); strip.clickRow(slot);
      expect(commands.pop()).toEqual({ type: "place", seat: 0, slot, mech });
      for (const kind of ["strip", "post"] as const) expect(slotAccepts(mech, kind, true)).toBe(true);
    }
  });

  it("keeps consumable purchases available without extra slot rows", () => {
    const { world } = makeWorld({ mode: "survival", phase: "prep" });
    const commands: SimCommand[] = [];
    const shop = new ShopModeModel(command => commands.push(command), 0);
    shop.setWorld(world);
    const strip = new ShopStripModel(shop);
    strip.clickItem(3);
    expect(commands).toEqual([{ type: "buy", seat: 0, item: "hoi-xuan-dan" }]);
  });

  it("preserves six heart mechanism rows, item rows and slot-kind validation", () => {
    const { world } = makeWorld({ phase: "prep" });
    expect(shopRows(world, 0).filter(row => row.kind === "mech")).toHaveLength(6);
    expect(shopRows(world, 0).filter(row => row.kind === "item").length).toBeGreaterThan(0);
    const commands: SimCommand[] = [];
    const shop = new ShopModeModel(command => commands.push(command), 0);
    shop.setWorld(world);
    const row = shopRows(world, 0).findIndex(row => row.slotKind === "strip");
    shop.point(row); shop.pick(1); shop.handleAction("enter");
    expect(commands).toHaveLength(0);
    expect(shop.message).toContain("requires post");
    expect(slotAccepts("loi-phu-tru", "strip")).toBe(false);
    expect(slotAccepts("kiem-thung", "post")).toBe(false);
    for (const mech of MECHANISM_IDS as readonly MechanismId[]) expect(slotAccepts(mech, null)).toBe(true);
  });
});

import { createShopMode } from "../../src/ui/shop-mode";
import { sell } from "../../src/sim/shop";

it.each(["keyboard","mouse"])("keeps the %s shop command sequence", input => {
  const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
  const dom = new JSDOM();
  const {world} = makeWorld({phase:"prep"});
  world.economy.wallets[0]!.linhSa = 1000;
  const commands: SimCommand[] = [];
  const mode = createShopMode(dom.window.document.body, c => {
    commands.push(c);
    if (c.type === "place") place(world,c);
    if (c.type === "upgrade") upgrade(world,c);
    if (c.type === "sell") sell(world,c);
  },0,{now:()=>100});
  const frame = () => mode.frame(world,{} as FrameInfo);
  frame();
  if(input==="keyboard"){
    mode.open(); frame();
    for(const key of ["enter","enter","upgrade","upgrade","sell","sell","arrow-right","arrow-right","arrow-right","enter"] as const){
      mode.handleAction(key); frame();
    }
  }else{
    const strip = new ShopStripModel(mode.model);
    strip.clickItem(0); strip.clickRow(0); strip.clickRow(0);
    for(const key of ["upgrade","sell"] as const){ strip.act(key); strip.act(key); }
    strip.clickItem(3);
  }
  expect(commands).toEqual([
    {type:"place",seat:0,slot:0,mech:"kiem-thung"},
    {type:"upgrade",seat:0,slot:0},
    {type:"sell",seat:0,slot:0},
    {type:"buy",seat:0,item:"hoi-xuan-dan"},
  ]);
  mode.dispose(); dom.window.close();
});
