import "./card-manifest-fetch";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createLocal } from "../../src/local";
import { createHud, hudView } from "../../src/ui/hud";
import { makeWorld } from "../sim/combat-fixture";
import { TestDocument, TestNode } from "./word-fx-dom";

function fixture(survival: boolean) {
  const { world } = makeWorld(survival ? { mode: "survival" } : {});
  world.phase = "wave";
  const local = createLocal(0, world.stage, 1000);
  Object.assign(local, { hp: 0, down: true, tick: 600, downUntil: 1080 });
  const doc = new TestDocument();
  const host = new TestNode(doc, "main");
  const hud = createHud(host as unknown as HTMLElement, 0);
  const info: FrameInfo = { local, dt: .016, worldDt: .016, alpha: 0, now: 1000 };
  return { world, local, host, hud, info };
}

describe("xa79 defeat HUD revival", () => {
  it("does not promise revival when a survival player falls, including the terminal frame", () => {
    const { world, local, host, hud, info } = fixture(true);
    hud.onEvents([{ tick: 600, type: "player-down", seat: 0, x: 0, z: 0 }], world);
    expect(host.textContent).toContain("You fell");
    hud.frame(world, info);
    expect(host.textContent).not.toMatch(/revive/i);
    expect(hudView(world, local, 0)).toMatchObject({ down: true, downLeftS: 0 });
    world.phase = "defeat";
    hud.frame(world, { ...info, now: 1016 });
    expect(host.textContent).not.toMatch(/revive/i);
    hud.dispose();
  });

  it("preserves the real countdown for a nonterminal core-defense down", () => {
    const { world, local, host, hud, info } = fixture(false);
    hud.onEvents([{ tick: 600, type: "player-down", seat: 0, x: 0, z: 0 }], world);
    hud.frame(world, info);
    expect(host.textContent).toContain("Down: revive at core in 8 s");
    expect(host.textContent).toContain("Revive in 8 s");
    local.tick += 60;
    hud.frame(world, { ...info, now: 2000 });
    expect(hudView(world, local, 0).downLeftS).toBe(7);
    expect(host.textContent).toContain("Revive in 7 s");
    hud.dispose();
  });

  it.each(["defeat", "victory"] as const)("does not start a revival promise after %s in core defense", phase => {
    const { world, local, host, hud, info } = fixture(false);
    world.phase = phase;
    hud.onEvents([{ tick: 600, type: "player-down", seat: 0, x: 0, z: 0 }], world);
    hud.frame(world, info);
    expect(hudView(world, local, 0).downLeftS).toBe(0);
    expect(host.textContent).not.toMatch(/revive/i);
    hud.dispose();
  });
});
