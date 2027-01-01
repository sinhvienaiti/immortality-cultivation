import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { mToU, uToM } from "../../src/sim/fixed";
import { slotPoint } from "../../src/sim/mechanisms";
import type { Renderer3D } from "../../src/view/renderer";
import { createStageView, slotYaw } from "../../src/view/stage";
import { flushPosts, postLoader } from "./post-loader";
import { stakeLoader } from "./stake-loader";
import { makeWorld } from "../sim/combat-fixture";

const info = { dt: 1 / 60 } as FrameInfo;
const renderer = () => ({ layers: { ground: new THREE.Group() } }) as unknown as Renderer3D;

describe("survival stage", () => {
  it("hides heart, nodes, pillars, gates, routes and fixed slot marks while retaining ground", () => {
    const { world } = makeWorld({ mode: "survival", phase: "prep" });
    const view = createStageView(renderer(), world.stage);
    view.frame(world, info);
    expect(view.marksShown).toBe(false);
    for (const name of ["heart", "rune", "barrier", "gates", "sky-route", "sky-route-shadow", "slot-marks", "node-tam-nhan", ...world.stage.field.pillars.map(p => "pillar-" + p.id)]) {
      expect(view.group.getObjectByName(name)?.visible, name).toBe(false);
    }
    expect(view.group.getObjectByName("ground-field")?.visible).toBe(true);
    const { world: heart } = makeWorld({ phase: "prep" });
    view.frame(heart, info);
    for (const name of ["heart", "rune", "gates", "sky-route", "slot-marks"]) expect(view.group.getObjectByName(name)?.visible, name).toBe(true);
    view.dispose();
  });

  it("follows sim slotPoint every frame without rebuilding models and highlights the moving slot", async () => {
    const { world } = makeWorld({ mode: "survival", phase: "prep" });
    // Deliberately put posts into slots authored as strips, and a strip into a post.
    for (const [index, mech] of ["loi-phu-tru", "phong-an-vong", "kiem-thung"].entries()) Object.assign(world.mechanisms.slots[index]!, { mech, level: 1 });
    const view = createStageView(renderer(), world.stage, { stakeLoader: await stakeLoader(), postLoader });
    await flushPosts();
    view.frame(world, info); view.highlightSlot(0);
    const models = [0, 1, 2].map(i => view.group.getObjectByName("mech-" + i)!);
    expect(models[0]!.getObjectByName("stakes")).toBeUndefined();
    expect(models[0]!.getObjectByName("top")).toBeDefined();
    expect(models[2]!.getObjectByName("stakes")).toBeDefined();
    world.heroes![0]!.x = mToU(5); world.heroes![0]!.z = mToU(-6);
    view.frame(world, info);
    for (let i = 0; i < 3; i += 1) {
      const sim = slotPoint(world, i);
      expect(models[i]!.rotation.y).toBe(i === 2 ? slotYaw(world.stage.field.mechSlots[i]!) : 0);
      expect(view.group.getObjectByName("mech-" + i)).toBe(models[i]);
      expect(view.slotPoint(i)).toEqual({ x: uToM(sim.x), z: uToM(sim.z) });
      expect(models[i]!.position.x).toBe(uToM(sim.x));
      expect(models[i]!.position.z).toBe(uToM(sim.z));
    }
    const highlight = view.group.getObjectByName("slot-highlight")!;
    expect(highlight.visible).toBe(true);
    expect(highlight.position.x).toBe(view.slotPoint(0)!.x);
    expect(highlight.position.z).toBe(view.slotPoint(0)!.z);
    view.highlightSlot(3); expect(highlight.visible).toBe(false);
    expect(view.slotPoint(3)).toBeNull();
    view.dispose();
  });
});
