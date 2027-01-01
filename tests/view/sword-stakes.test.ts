import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { TAOTIE } from "../../src/content/data/taotie";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { slotPoint } from "../../src/sim/mechanisms";
import { place, sell, upgrade } from "../../src/sim/shop";
import { resolveTaotie } from "../../src/sim/taotie";
import { telegraph, telegraphDef } from "../../src/sim/telegraph";
import { OPEN_GROUND_URLS } from "../../src/view/open-ground";
import type { Renderer3D } from "../../src/view/renderer";
import { createStageView, slotYaw } from "../../src/view/stage";
import { STAKE_SWORD } from "../../src/view/sword-stakes";
import { addBeast, makeWorld } from "../sim/combat-fixture";
import { field } from "./lifecycle/field";
import { stakeLoader } from "./stake-loader";

const renderer = () => ({ layers: { ground: new THREE.Group(), actors: new THREE.Group() } }) as unknown as Renderer3D;
const info = { dt: 1 / 60, alpha: 1 } as FrameInfo;
const flush = () => new Promise(resolve => setImmediate(resolve));
type Row = THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const blades = (slot: THREE.Object3D) => slot.getObjectByName("stakes") as Row;

// Track owners by identity, including buffers and samplers that survive a sale.
function ledger() {
  const counts = new Map<object, number>();
  function track(resource: THREE.EventDispatcher<{ dispose: {} }>) {
    if (counts.has(resource)) return;
    counts.set(resource, 0);
    resource.addEventListener("dispose", () => counts.set(resource, counts.get(resource)! + 1));
  }
  function visit(root: THREE.Object3D) {
    root.traverse(mesh => {
      if (!(mesh instanceof THREE.Mesh)) return;
      if (mesh instanceof THREE.InstancedMesh) track(mesh);
      track(mesh.geometry);
      track(mesh.material);
      for (const value of Object.values(mesh.material)) if (value instanceof THREE.Texture) track(value);
    });
  }
  return { visit, track, live: () => [...counts.values()].filter(n => !n).length,
    check: () => { for (const n of counts.values()) expect(n).toBe(1); } };
}

describe("Sword stakes on a fake renderer", () => {
  it("prewarms one GLB, plants two ranks and releases just the sold slot", async () => {
    const { world } = makeWorld({ phase: "prep" });
    world.economy.wallets[0]!.linhSa = 5000;
    const host = renderer(), files = await stakeLoader(), resources = ledger();
    const view = createStageView(host, world.stage, { stakeLoader: files });
    await flush();
    expect(files.sword).toHaveBeenCalledWith(STAKE_SWORD);
    expect(files.disc).toHaveBeenCalledWith(OPEN_GROUND_URLS.disc);
    const master = view.group.getObjectByName("sword-stakes-preload")!;
    expect(master.visible).toBe(false);
    blades(master).material.emissive.setRGB(.02, .04, .06);
    resources.visit(master);
    const baseline = resources.live();
    const build = (slot: number) => {
      place(world, { type: "place", seat: 0, slot, mech: "kiem-thung" });
      view.frame(world, info);
      const root = view.group.getObjectByName("mech-" + slot)!;
      resources.visit(root);
      return root;
    };
    const a = build(0), b = build(2), row = blades(a);
    expect(a.rotation.y).toBeCloseTo(slotYaw(world.stage.field.mechSlots[0]!));
    expect(a.children).toHaveLength(2);
    expect(row).toBeInstanceOf(THREE.InstancedMesh);
    expect(row.count).toBe(6);
    expect(row.geometry.index!.count / 3).toBe(11974);
    expect(row.material.normalMap).toBeTruthy();
    expect(row.material.roughnessMap).toBeTruthy();
    expect(row.geometry).toBe(blades(b).geometry);
    expect(row.material).not.toBe(blades(b).material);
    expect(row.material.map).toBe(blades(b).material.map);
    const seals = a.getObjectByName("stake-seals") as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    expect(seals.count).toBe(2);
    expect(seals.material.opacity).toBeLessThan(.5);
    expect(seals.material.map).toBeTruthy();
    const matrix = new THREE.Matrix4();
    row.geometry.computeBoundingBox();
    for (let i = 0; i < row.count; i++) {
      row.getMatrixAt(i, matrix);
      const bounds = row.geometry.boundingBox!.clone().applyMatrix4(matrix);
      expect(bounds.min.x).toBeGreaterThan(-1);
      expect(bounds.max.x).toBeLessThan(1);
      expect(bounds.min.z).toBeGreaterThan(-2);
      expect(bounds.max.z).toBeLessThan(2);
      expect(new THREE.Vector3(0, .999, 0).applyMatrix4(matrix).y).toBeLessThan(0);
      expect(new THREE.Vector3().applyMatrix4(matrix).y).toBeGreaterThan(1);
    }
    view.highlightSlot(0);
    expect(view.group.getObjectByName("slot-highlight")!.visible).toBe(true);
    for (const height of [1.18, 1.36]) {
      upgrade(world, { type: "upgrade", seat: 0, slot: 0 });
      view.frame(world, info);
      expect(blades(view.group.getObjectByName("mech-0")!)).toBe(row);
      expect(a.scale.y).toBeCloseTo(height);
    }
    view.onEvents([{ type: "mechanism", stage: "trigger", mech: "kiem-thung", level: 3, slot: 0, tick: 0, x: 0, z: 0 }], world);
    view.frame(world, info);
    expect(row.material.emissive.r).toBeGreaterThan(.5);
    expect(blades(b).material.emissive.r).toBe(.02);
    view.frame(world, { ...info, dt: .3 });
    expect(row.material.emissive.toArray()).toEqual([.02, .04, .06]);
    for (const slot of [0, 2]) {
      sell(world, { type: "sell", seat: 0, slot });
      view.frame(world, info);
      expect(view.group.getObjectByName("mech-" + slot)).toBeUndefined();
      expect(resources.live()).toBe(baseline + (slot === 0 ? 3 : 0));
    }
    build(0);
    expect(files.sword).toHaveBeenCalledTimes(1);
    view.dispose();
    resources.check();
    expect(host.layers.ground.children).toHaveLength(0);
  });

  it("travels to Taotie's mouth and releases instances at contact without freeing the arena disc", async () => {
    const { world } = makeWorld({ mode: "survival", stage: { ...THANH_THACH_AI, arena: "open" } });
    const files = await stakeLoader(), host = renderer(), resources = ledger();
    const view = createStageView(host, world.stage, { stakeLoader: files });
    await flush();
    const floor = view.group.getObjectByName("open-formation-disc") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    expect(files.disc).not.toHaveBeenCalled();
    resources.visit(view.group.getObjectByName("sword-stakes-preload")!);
    const baseline = resources.live();
    const slot = world.mechanisms.slots[0]!;
    Object.assign(slot, { mech: "kiem-thung", level: 1 });
    const boss = addBeast(world, "taotie");
    const rig = new THREE.Group(), mouth = new THREE.Group();
    rig.name = "boss-taotie-approved-31-bones";
    mouth.name = "FX_MOUTH"; mouth.position.set(2, 6, -9);
    rig.add(mouth); host.layers.actors.add(rig);
    const flight = telegraph(world, telegraphDef(TAOTIE.devourTravel), boss, slotPoint(world, 0), boss);
    flight.taotieMechanism = { slot: 0, mech: "kiem-thung", level: 1, paid: slot.paid, breakId: slot.breakId };
    world.tick = (flight.startTick + flight.strikeTick) / 2;
    view.frame(world, info);
    const a = view.group.getObjectByName("mech-0")!;
    resources.visit(a);
    expect(a.position.y).toBeGreaterThan(10);
    expect((a.getObjectByName("stake-seals") as Row).material.map).toBe(floor.material.map);
    world.tick = flight.strikeTick;
    view.frame(world, info);
    expect(a.scale.x).toBeCloseTo(.12);
    expect(a.position.distanceTo(mouth.position)).toBeLessThan(.0001);
    resolveTaotie(world, flight, boss);
    view.frame(world, info);
    expect(a.parent).toBeNull();
    expect(resources.live()).toBe(baseline);
    view.dispose();
    resources.check();
  });

  it("keeps the warmed shader and geometry through repeat buys on the fake GPU", async () => {
    const files = await stakeLoader(), f = field();
    const { world } = makeWorld({ phase: "prep" });
    const before = f.gpu.counts();
    const view = createStageView(f.renderer, world.stage, { stakeLoader: files });
    try {
      await flush();
      f.gl.compile(view.group.getObjectByName("sword-stakes-preload")!, f.renderer.camera);
      const warm = f.gpu.counts(), programs = f.gpu.programCount;
      for (let i = 0; i < 3; i++) {
        Object.assign(world.mechanisms.slots[0]!, { mech: "kiem-thung", level: 1 });
        view.frame(world, info);
        f.gl.render(view.group.getObjectByName("mech-0")!, f.renderer.camera);
        expect(f.gpu.counts()).toEqual({ ...warm, material: warm.material + 1 });
        expect(f.gpu.programCount).toBe(programs);
        Object.assign(world.mechanisms.slots[0]!, { mech: null, level: 0 });
        view.frame(world, info);
        expect(f.gpu.counts()).toEqual(warm);
      }
      expect(f.gpu.reloads).toBe(0);
      view.dispose();
      expect(f.gpu.counts()).toEqual(before);
      expect(f.gpu.programCount).toBe(0);
    } finally {
      f.dispose();
    }
    expect(f.gpu.live.size).toBe(0);
  });

  it("drops late files after exit, without a temporary plank or a resurrected purchase", async () => {
    const { world } = makeWorld({ phase: "prep" });
    const files = await stakeLoader(), resources = ledger();
    resources.visit(files.scene);
    resources.track(files.texture);
    const view = createStageView(renderer(), world.stage, { stakeLoader: files });
    Object.assign(world.mechanisms.slots[0]!, { mech: "kiem-thung", level: 1 });
    view.frame(world, info);
    expect(view.group.getObjectByName("mech-0")).toBeUndefined();
    view.dispose();
    await flush();
    expect(view.group.getObjectByName("sword-stakes-preload")).toBeUndefined();
    resources.check();
  });
});
