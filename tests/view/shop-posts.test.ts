import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { TAOTIE } from "../../src/content/data/taotie";
import { slotPoint } from "../../src/sim/mechanisms";
import { resolveTaotie } from "../../src/sim/taotie";
import { telegraph, telegraphDef } from "../../src/sim/telegraph";
import type { Renderer3D } from "../../src/view/renderer";
import { createStageView } from "../../src/view/stage";
import { addBeast, makeWorld } from "../sim/combat-fixture";
import { flushPosts, gem, postLoader, type Part } from "./post-loader";

const host = () => ({ layers: { ground: new THREE.Group(), actors: new THREE.Group() } }) as unknown as Renderer3D;
const info = { dt: 1 / 60, alpha: 1 } as FrameInfo;
const pillar = "loi-phu-tru", net = "phong-an-vong";
const parts = (root: THREE.Object3D) => root.getObjectsByProperty("isMesh", true) as Part[];

describe("shop GLBs", () => {
  it.each([[pillar, 19876, 2.81], [net, 19480, .32]] as const)("warms and shares %s until teardown", async (mech, triangles, height) => {
    const { world } = makeWorld({ phase: "prep" });
    const load = vi.fn(postLoader);
    const view = createStageView(host(), world.stage, { postLoader: load });
    await flushPosts();
    const master = view.group.getObjectByName(mech + "-preload")!;
    expect(master.visible).toBe(false);
    const shared = new Set<THREE.Material | THREE.Texture | THREE.BufferGeometry>();
    for (const piece of parts(master)) {
      shared.add(piece.geometry).add(piece.material);
      for (const v of Object.values(piece.material)) if (v instanceof THREE.Texture) shared.add(v);
    }
    const freed = [...shared].map(resource => vi.spyOn(resource, "dispose"));
    const slot = world.mechanisms.slots[1]!;
    Object.assign(slot, { mech, level: 1 });
    view.frame(world, { ...info, dt: 0 });
    const a = view.group.getObjectByName("mech-1")!;
    const box = new THREE.Box3().setFromObject(a, true);
    expect(box.min.y).toBeCloseTo(0, 4);
    expect(box.max.y).toBeCloseTo(height, 4);
    expect(parts(a).reduce((n, p) => n + p.geometry.index!.count / 3, 0)).toBe(triangles);
    for (const [i, piece] of parts(a).entries()) {
      const original = parts(master)[i]!;
      expect(piece.geometry).toBe(original.geometry);
      expect(piece.material.map).toBe(original.material.map);
      if (piece === gem(a)) expect(piece.material).not.toBe(original.material);
      else expect(piece.material).toBe(original.material);
    }
    const glow = gem(a).material;
    const idle = glow.emissive.r;
    view.frame(world, { ...info, dt: .75 });
    expect(glow.emissive.r).toBeGreaterThan(idle);
    view.frame(world, { ...info, dt: 2.25 });
    expect(glow.emissive.r).toBeCloseTo(idle);
    const released = vi.spyOn(glow, "dispose");
    slot.mech = mech === net ? pillar : net;
    view.frame(world, info);
    expect(released).toHaveBeenCalledTimes(1);
    expect(a.parent).toBeNull();
    slot.mech = mech;
    view.frame(world, info);
    expect(load).toHaveBeenCalledTimes(2);
    for (const spy of freed) expect(spy).not.toHaveBeenCalled();
    view.dispose();
    for (const spy of freed) expect(spy).toHaveBeenCalledTimes(1);
  });

  it("attaches a late master only to the current slots and hides fixed slots in survival", async () => {
    const { world } = makeWorld({ phase: "prep" });
    const { world: escort } = makeWorld({ mode: "survival", phase: "prep" });
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    const view = createStageView(host(), world.stage, { postLoader: async url => {
      if (url.includes(net)) await pending;
      return postLoader(url);
    } });
    for (const slot of [1, 3]) Object.assign(world.mechanisms.slots[slot]!, { mech: net, level: 1 });
    view.frame(world, info);
    world.mechanisms.slots[1]!.mech = pillar;
    await flushPosts();
    view.frame(world, info);
    const first = view.group.getObjectByName("mech-1")!;
    expect(first.getObjectByName(pillar)).toBeDefined();
    expect(view.group.getObjectByName("mech-3")).toBeUndefined();
    finish();
    await flushPosts();
    view.frame(world, info);
    expect(view.group.getObjectByName("mech-1")).toBe(first);
    const fixed = view.group.getObjectByName("mech-3")!;
    expect(fixed.getObjectByName(net)).toBeDefined();
    Object.assign(escort.mechanisms.slots[3]!, { mech: net, level: 1 });
    view.frame(escort, info);
    expect(fixed.visible).toBe(false);
    view.frame(world, info);
    expect(fixed.visible).toBe(true);
    view.dispose();
  });

  it("leaves failed slots empty and disposes late files without attaching them", async () => {
    const { world } = makeWorld({ phase: "prep" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const pending = await postLoader("/assets/immortality-cultivation/mechanisms/" + net + ".glb");
    const freed = vi.spyOn(parts(pending)[0]!.geometry, "dispose");
    let finish!: (scene: THREE.Group) => void;
    const view = createStageView(host(), world.stage, { postLoader: url =>
      url.includes(net) ? new Promise(resolve => { finish = resolve; }) : Promise.reject(Error("offline")) });
    try {
      Object.assign(world.mechanisms.slots[1]!, { mech: pillar, level: 1 });
      await flushPosts();
      view.frame(world, info);
      expect(warn).toHaveBeenCalledWith("Mechanism unavailable", pillar, expect.any(Error));
      expect(view.group.getObjectByName("mech-1")).toBeUndefined();
      view.dispose();
      finish(pending);
      await flushPosts();
      expect(view.group.getObjectByName(net + "-preload")).toBeUndefined();
      expect(freed).toHaveBeenCalledTimes(1);
    } finally { warn.mockRestore(); }
  });

  it("spins from +Z, shrinks uniformly into Taotie's mouth and leaves the slot", async () => {
    const { world } = makeWorld({ mode: "survival" });
    const view = createStageView(host(), world.stage, { postLoader });
    await flushPosts();
    const slot = world.mechanisms.slots[1]!;
    Object.assign(slot, { mech: net, level: 3 });
    const boss = addBeast(world, "taotie");
    const flight = telegraph(world, telegraphDef(TAOTIE.devourTravel), boss, slotPoint(world, 1), boss);
    flight.taotieMechanism = { slot: 1, mech: net, level: 3, paid: slot.paid, breakId: slot.breakId };
    world.tick = (flight.startTick + flight.strikeTick) / 2;
    view.frame(world, info);
    const a = view.group.getObjectByName("mech-1")!;
    expect(a.rotation.y).toBeCloseTo(Math.PI);
    expect(a.position.y).toBeGreaterThan(10);
    world.tick = flight.strikeTick;
    view.frame(world, info);
    for (const size of a.scale.toArray()) expect(size).toBeCloseTo(1.16 * .12);
    resolveTaotie(world, flight, boss);
    view.frame(world, info);
    expect(a.parent).toBeNull();
    view.dispose();
  });
});
