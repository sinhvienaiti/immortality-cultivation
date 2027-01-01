import "./card-manifest-fetch";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createLocal } from "../../src/local";
import { createHud, hudView, lowHealthNotice } from "../../src/ui/hud";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

describe("survival HUD", () => {
  it("makes local Health primary, hides Core and suppresses its low warning", () => {
    const { world } = makeWorld({ mode: "survival" });
    world.formation.heart = 1;
    const local = createLocal(0, world.stage, 1000);
    Object.assign(local, { hp: 249, hpMax: 1000 });
    const view = hudView(world, local, 0);
    expect(view).toMatchObject({ hp: 249, hpMax: 1000, coreHidden: true, healthPrimary: true, healthLow: true, heartLow: false });
    expect(lowHealthNotice(view, false)).toEqual({ text: "Health below 25%", kind: "warn" });
    expect(lowHealthNotice(view, true)).toBeNull();
    local.hp = 250;
    expect(lowHealthNotice(hudView(world, local, 0), false)).toBeNull();
  });

  it("preserves the heart values and original Core threshold", () => {
    const { world } = makeWorld();
    world.formation.heart = 299;
    Object.assign(world.formation, { heartMax: 1000 });
    const local = createLocal(0, world.stage, 1000);
    Object.assign(local, { hp: 100, shield: 120 });
    expect(hudView(world, local, 0)).toMatchObject({ hp: 100, hpMax: local.hpMax, shield: 120, down: false, downLeftS: 0, heart: 299, heartMax: 1000, heartLow: true, posture: null, coreHidden: false, healthPrimary: false, healthLow: false });
    expect(lowHealthNotice(hudView(world, local, 0), false)).toBeNull();
  });

  it("moves the existing life bar to the Core position, pulses smoothly and warns once per crossing", () => {
    const { world } = makeWorld({ mode: "survival" });
    world.formation.heart = 1;
    const local = createLocal(0, world.stage, 1000);
    Object.assign(local, { hp: 249, hpMax: 1000 });
    const doc = new TestDocument();
    const host = new TestNode(doc, "main");
    const hud = createHud(host as unknown as HTMLElement, 0);
    const info: FrameInfo = { local, dt: .016, worldDt: .016, alpha: .5, now: 1000 };
    hud.frame(world, info);
    const panels = host.all(node => node.className.includes("ic-hud__heart"));
    expect(panels[0]!.hidden).toBe(true);
    expect(panels[1]!.hidden).toBe(false);
    const life = panels[1]!.children[0]!;
    expect(life.textContent).toContain("Health");
    // The moved row inherits the same scaled plaque styles as Core.
    expect(life.style.getPropertyValue("font-size")).toBe("");
    const track = life.children.find(node => node.className === "ic-bar")!;
    expect(track.style.getPropertyValue("height")).toBe("");
    const fill = track.children[0]!;
    const firstOpacity = Number(fill.style.getPropertyValue("opacity"));
    hud.frame(world, { ...info, now: 1016 });
    expect(Math.abs(Number(fill.style.getPropertyValue("opacity")) - firstOpacity)).toBeLessThan(.05);
    expect(host.all(node => node.className.includes("ic-notice "))).toHaveLength(1);
    expect(host.textContent).toContain("Health below 25%");
    expect(host.textContent).not.toContain("Core below");
    hud.frame(world, { ...info, now: 5000 });
    expect(host.all(node => node.className.includes("ic-notice "))).toHaveLength(0);
    hud.frame(world, { ...info, now: 5016 });
    expect(host.all(node => node.className.includes("ic-notice "))).toHaveLength(0);
    local.hp = 300;
    hud.frame(world, { ...info, now: 5032 });
    local.hp = 200;
    hud.frame(world, { ...info, now: 5048 });
    expect(host.all(node => node.className.includes("ic-notice "))).toHaveLength(1);
    hud.dispose();
    expect(host.children).toHaveLength(0);
  });
});
