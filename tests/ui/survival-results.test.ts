import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createLocal } from "../../src/local";
import { createResults, harvestView } from "../../src/ui/results";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

describe("survival results", () => {
  it.each([[700, 3], [699, 2], [400, 2], [399, 1]] as const)("derives stars from local health %i independently of the heart victory event", (hp, stars) => {
    const { world } = makeWorld({ mode: "survival" });
    const view = harvestView(world, 0, "victory", 1, null, { hp, hpMax: 1000 });
    expect(view.title).toBe("Results · Survived");
    expect(view.stars).toBe(stars);
    expect(view.rpg[0]).toEqual({ label: "Health remaining", value: hp + " / 1.000" });
  });

  it("reports zero on defeat even if the supplied local health is stale", () => {
    const { world } = makeWorld({ mode: "survival" });
    const view = harvestView(world, 0, "defeat", 3, null, { hp: 800, hpMax: 1000 });
    expect(view).toMatchObject({ title: "Results · You fell", stars: 0 });
    expect(view.rpg[0]).toEqual({ label: "Health remaining", value: "0 / 1.000" });
    expect(harvestView(world, 0, "retreat", 3, null).stars).toBe(0);
  });

  it("preserves heart callers without a local argument", () => {
    const { world } = makeWorld();
    Object.assign(world.formation, { heart: 712, heartMax: 1000 });
    const view = harvestView(world, 0, "victory", 2, null);
    expect(view).toMatchObject({ title: "Results · Pass defended", stars: 2 });
    expect(view.rpg[0]).toEqual({ label: "Core remaining", value: "71 %" });
    expect(harvestView(world, 0, "defeat", 3, null).title).toBe("Results · Pass fallen");
  });

  it("passes FrameInfo.local to the result presenter", () => {
    const { world } = makeWorld({ mode: "survival" });
    const doc = new TestDocument(), host = new TestNode(doc, "main");
    const results = createResults(host as unknown as HTMLElement);
    const local = createLocal(0, world.stage, 1000);
    Object.assign(local, { hp: 450, hpMax: 1000 });
    results.onEvents([{ type: "victory", tick: 1, stars: 3 }], world);
    results.frame(world, { local } as FrameInfo);
    expect(results.view).toMatchObject({ stars: 2, title: "Results · Survived" });
    expect(host.textContent).toContain("Health remaining450 / 1.000");
    results.dispose();
  });
});
