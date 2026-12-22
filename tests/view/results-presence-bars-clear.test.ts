import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { LocalState, World } from "../../src/content/types";
import { createGreyBoxView } from "../../src/view/stage";
import { PresenceKit } from "../../src/view/presence-kit";
import type { Renderer3D } from "../../src/view/renderer";

vi.mock("../../src/view/anim/hero-a3-animator", async () => {
  const T = await import("three");
  // A stand-in for the Animator-driven A3: the scene wiring only needs its root, model and no-op commands.
  return { HeroA3Animator: { load: async () => {
    const root = new T.Group();
    root.name = "hero-a3";
    const model = new T.Group();
    root.add(model);
    return { root, model, floorY: 0, gaits: false, busy: false, move: "", yaw: 0,
      place() {}, follow() {}, face() {}, charge() {}, release() {}, cancelCharge() {}, update() {}, dispose: () => root.removeFromParent() };
  } } };
});
afterEach(() => vi.restoreAllMocks());

function renderer(): Renderer3D {
  return {
    quality: "medium", camera: new THREE.PerspectiveCamera(), stage: { size: { width: 1280, height: 720 } },
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    addOverlay() { return () => {}; },
    project(_x: number, _y: number, _z: number, out: object) { Object.assign(out, { x: 640, y: 360, visible: true }); },
  } as unknown as Renderer3D;
}

it("settles presence and damaged bars in three fresh real scenes without disposing reusable resources", async () => {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
  const update = vi.spyOn(PresenceKit.prototype, "update");
  let baseline: Record<string, number> | undefined;
  for (let replay = 0; replay < 3; replay++) {
    const host = renderer(), view = createGreyBoxView(host);
    expect(view.player.debugPoolCounts().presence).toEqual({ live: 0, capacity: 0, kind: "absent" });
    await Promise.resolve();
    const world = {
      tick: 1, seats: [{ loadout: { guard: "ward", tamPhap: "kiem-tam" } }],
      words: { seats: [{ locked: 0 }], live: [{ seat: 0, typed: 5, text: "spell", slot: 1, state: "typing" }] },
      beasts: { list: [{ slot: 0, serial: 100, alive: true, freed: false, hp: 50, hpMax: 100,
        species: "phong-lang", tier: "small", elite: null, general: false, boss: false,
        cluster: -1, x: 0, z: -600000, y: 0, mode: "walk", seal: -1, posture: null, hardUntil: -1, slows: [] }] },
    } as unknown as World;
    const info: FrameInfo = { dt: 1 / 60, worldDt: 1 / 60, alpha: 1, now: 0,
      local: { x: 0, z: 0, facingX: 0, facingZ: 1000, down: false, shield: 0, moveTarget: null } as LocalState };
    try {
      for (let i = 0; i < 60; i++) view.player.frame(world, info);
      const kit = update.mock.contexts.at(-1) as PresenceKit;
      expect(kit.debugWispCounts().live).toBe(2);
      const sigil = kit.group.getObjectByName("presence-kit-sigil")!;
      const backing = kit.group.getObjectByName("presence-kit-backing")!;
      const dispose = vi.spyOn(kit, "dispose");
      view.actors.frame(world, info);
      const bars = host.layers.actors.getObjectByName("damaged-beast-health") as THREE.InstancedMesh;
      expect(bars.count).toBe(1);
      expect(bars.visible).toBe(true);
      const geometryDispose = vi.spyOn(bars.geometry, "dispose");
      const counts = () => ({ ...view.fx.debugPoolCounts(), ...view.actors.debugPoolCounts(), ...view.player.debugPoolCounts() });
      const capacity = () => Object.fromEntries(Object.entries(counts()).map(([name, count]) => [name, count.capacity]));
      baseline ??= capacity();
      expect(capacity()).toEqual(baseline);
      view.fx.swords.cast(0, 0, 2, -8); view.fx.swords.update(.01);
      view.actors.clear();
      expect(bars.count).toBe(0);
      expect(bars.visible).toBe(false);
      expect(bars.parent).toBe(host.layers.actors);
      view.clear(); view.clear();
      expect(Object.keys(counts())).toHaveLength(17);
      for (const [name, count] of Object.entries(counts())) expect(count.live, name).toBe(0);
      expect(capacity()).toEqual(baseline);
      expect(kit.debugWispCounts().live).toBe(0);
      for (const mesh of [sigil, backing]) {
        expect(mesh.parent).toBe(kit.group);
        expect(mesh.visible).toBe(true);
      }
      expect(dispose).not.toHaveBeenCalled();
      expect(geometryDispose).not.toHaveBeenCalled();
      for (let i = 0; i < 60; i++) kit.update(1 / 60, { typing01: 1, release: false, element: null });
      expect(kit.debugWispCounts().live).toBe(2);
      expect(() => view.dispose()).not.toThrow();
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(geometryDispose).toHaveBeenCalledTimes(1);
    } finally { view.dispose(); }
  }
});
