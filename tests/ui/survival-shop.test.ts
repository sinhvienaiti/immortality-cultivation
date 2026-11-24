import { describe, expect, it } from "vitest";
import type { MechanismId, SimCommand } from "../../src/content/types";
import { MECHANISM_IDS, ShopModeModel, rowLabel, shopRows, slotAccepts } from "../../src/ui/shop-mode";
import { ShopStripModel } from "../../src/ui/shop-strip";
import { makeWorld } from "../sim/combat-fixture";

describe("survival shop", () => {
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
