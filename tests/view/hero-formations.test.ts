import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import { HERO_FORMATION_TABLE, heroFormationSpec, SWORD_FORMATION_SKILLS } from "../../src/view/skills/hero-formation-table";
import { formationTimeline, HeroFormationView } from "../../src/view/skills/hero-formation-view";
import { HeroFormations } from "../../src/view/skills/hero-formations";
import type { FrameInfo } from "../../src/app/contracts";
import type { World, SimEvent } from "../../src/content/types";

describe("hero skill → formation (pure inventory)", () => {
  it("covers every content skill; every sword uses the approved sword array", () => {
    for (const skill of SCHOOL_KIEM) expect(HERO_FORMATION_TABLE[skill.id as keyof typeof HERO_FORMATION_TABLE].element).toBe("sword");
    expect(Object.values(SWORD_FORMATION_SKILLS).every(id => HERO_FORMATION_TABLE[id].element === "sword")).toBe(true);
    expect(HERO_FORMATION_TABLE[ FROST_LANCE.id as "frost-lance" ]).toEqual({ element: "ice", slot: 4, existing: true });
    expect(heroFormationSpec("frost-lance", 2)).toBeNull();
    expect(heroFormationSpec("flame-slash")?.element).toBe("fire");
  });
  it("suppresses auto and short basic charges; keeps the 0.3 s threshold and ultimate sizes", () => {
    expect(heroFormationSpec("phi-kiem", 10)).toBeNull();
    for (const id of ["ngu-kiem-quyet", "nhat-tuyen-xuyen-van"]) {
      expect(heroFormationSpec(id, 0.299)).toBeNull(); expect(heroFormationSpec(id, 0.3)?.radiusM).toBe(3);
    }
    expect(heroFormationSpec("lac-kiem-tran")?.radiusM).toBe(3);
    expect(heroFormationSpec("thien-ha-kiem-vu")?.radiusM).toBe(5.5);
    // Sword Ward v17 and Myriad Swords v13 bring their own swords round the hero: no generic ring under them.
    for (const id of ["hoi-kiem-ho-than", "van-kiem"]) expect(heroFormationSpec(id, 2)).toBeNull();
    expect(heroFormationSpec("unknown", 10)).toBeNull();
  });
  it("keeps the last sword, zone beat, barrage flight and ultimate hit in the array's lifetime", () => {
    const timeline = (id: string) => formationTimeline(SCHOOL_KIEM.find(s => s.id === id)!);
    expect(timeline("ngu-kiem-quyet").last).toBe(19 / 60);
    expect(timeline("lac-kiem-tran").last).toBe(6.4);
    expect(timeline("nguyet-nhan-lien-hoan").last).toBe((306 + 85) / 60);
    expect(timeline("nguyet-nhan-lien-hoan").beats).toEqual([51, 102, 153, 204, 255, 306].map(t => t / 60));
    expect(timeline("thien-ha-kiem-vu")).toEqual({ last: 2, beats: [0, 0.5, 1.25, 2] });
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mockImages() {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, onLoad) => {
    const texture = new THREE.Texture(); queueMicrotask(() => onLoad?.(texture)); return texture;
  });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ cols: 8, rows: 4, frames: 32, fps: 12 }) })));
}
describe("two pooled hero arrays", () => {
  it("unfolds under the feet, pulses on release and is gone within 0.4 s of the final blow", async () => {
    mockImages(); const layer = new THREE.Group(), fx = new HeroFormations(layer);
    try {
      await fx.ready;
      fx.charge("one", "lac-kiem-tran", 1, 2, 3);
      fx.sample(1.5, 2, 3);
      const form = layer.children[0]!, core = form.getObjectByName("formation-core") as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
      expect(form.visible).toBe(true); expect(form.position.toArray()).toEqual([2, 0.085, 3]);
      const before = core.material.uniforms.uI!.value;
      fx.release("one", "lac-kiem-tran", 1.5, 2, 3, 1, 0, [0, 1]); fx.sample(1.5, 2, 3);
      expect(core.material.uniforms.uI!.value).toBeGreaterThan(before);
      fx.sample(2.5, 2, 3); expect(form.visible).toBe(true);
      fx.sample(2.86, 2, 3); expect(form.visible).toBe(false);
      form.traverse(o => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial; if (m) { expect(m.uniforms.uAlpha!.value).toBeLessThanOrEqual(0.7); expect(m.depthTest).toBe(true); } });
    } finally { fx.dispose(); }
  });
  it("uses both arrays for consecutive casts and cancels interrupted typing", async () => {
    mockImages(); const layer = new THREE.Group(), fx = new HeroFormations(layer);
    try {
      await fx.ready;
      fx.release("one", "lac-kiem-tran", 0, 0, 0, 2);
      fx.charge("two", "nguyet-nhan-lien-hoan", 0.5, 0, 0); fx.sample(0.8, 0, 0);
      expect(layer.children.filter(f => f.visible)).toHaveLength(2);
      expect(layer.children).toHaveLength(2);
      fx.cancel("two", 0.8); fx.sample(1.2, 0, 0); expect(layer.children[1]!.visible).toBe(false);
      fx.clear(); expect(layer.children.every(f => !f.visible)).toBe(true);
    } finally { fx.dispose(); }
  });
  it("adopts a look requested before textures finish loading", async () => {
    mockImages(); const layer = new THREE.Group(), fx = new HeroFormations(layer);
    try {
      fx.charge("early", "lac-kiem-tran", 0, 0, 0);
      await fx.ready; fx.sample(0.5, 0, 0);
      expect(layer.children[0]!.getObjectByName("formation-core")!.visible).toBe(true);
    } finally { fx.dispose(); }
  });
  it("an unrelated held cast cannot cancel a word currently charging", async () => {
    mockImages(); const layer = new THREE.Group(), view = new HeroFormationView(layer, 0);
    const word = { seat: 0, slot: 4, state: "typing", index: 1, wordId: "new", firstKeyTick: 60 };
    const world = { tick: 60, seats: [{ loadout: { guard: "ward", slot4: "lac-kiem-tran" } }], words: { live: [word] } } as unknown as World;
    const frame = { dt: 1 / 60, alpha: 0, local: { x: 0, z: 0 } } as FrameInfo;
    try {
      view.frame(world, frame, false); await Promise.resolve(); await Promise.resolve();
      world.tick = 90; view.frame(world, frame, false);
      view.onEvents([{ type: "cast", tick: 90, state: "fizzled", slot: 1, seat: 0, wordId: "old" } as SimEvent], world);
      world.tick = 120; view.frame(world, frame, false);
      expect(layer.children[0]!.visible).toBe(true);
      view.onEvents([{ type: "cast", tick: 120, state: "resolved", slot: 3, seat: 0, wordId: "old", actionId: 1, origin: { x: 0, z: 0 } } as SimEvent], world);
      world.tick = 160; view.frame(world, frame, false);
      expect(layer.children[0]!.visible).toBe(true);
    } finally { view.dispose(); }
  });
  it("main host reads typing and resolved casts without mutating the world", async () => {
    mockImages(); const layer = new THREE.Group(), view = new HeroFormationView(layer, 0);
    const word = { seat: 0, slot: 4, state: "typing", index: 1, firstKeyTick: 60 };
    const world = { tick: 60, seats: [{ loadout: { guard: "ward", slot4: "lac-kiem-tran" } }], words: { live: [word] } } as unknown as World;
    const frame = { dt: 1 / 60, alpha: 0, local: { x: 0, z: 0 } } as FrameInfo;
    try {
      view.frame(world, frame, false); world.tick = 90; view.frame(world, frame, false);
      const before = JSON.stringify(world);
      view.onEvents([{ type: "cast", tick: 90, state: "resolved", slot: 4, seat: 0, actionId: 1, origin: { x: 0, z: 0 } } as SimEvent], world);
      expect(JSON.stringify(world)).toBe(before);
      expect(layer.children).toHaveLength(2);
    } finally { view.dispose(); }
  });
  it("retains a basic skill's qualifying charge through its held-target retry", async () => {
    mockImages(); const layer = new THREE.Group(), view = new HeroFormationView(layer, 0);
    const word = { seat: 0, slot: 1, state: "typing", index: 1, wordId: "held-word", firstKeyTick: 60 };
    const world = { tick: 60, seats: [{ loadout: { guard: "ward" } }], words: { live: [word] } } as unknown as World;
    const frame = { dt: 1 / 60, alpha: 0, local: { x: 0, z: 0 } } as FrameInfo;
    const event = { type: "cast", tick: 90, state: "held", slot: 1, seat: 0, wordId: "held-word", actionId: 4, origin: { x: 0, z: 0 } } as SimEvent;
    try {
      view.frame(world, frame, false); world.tick = 90; view.frame(world, frame, false);
      view.onEvents([event], world); word.state = "held";
      world.tick = 120; view.frame(world, frame, false);
      view.onEvents([{ ...event, tick: 120, state: "resolved" } as SimEvent], world);
      world.tick = 126; view.frame(world, frame, false);
      expect(layer.children[1]!.visible).toBe(true);
    } finally { view.dispose(); }
  });
  it("yields the permanent gold disc during a cast and restores it on teardown", async () => {
    mockImages(); const layer = new THREE.Group(), ground = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.9, emissiveIntensity: 2 }));
    floor.name = "open-formation-disc"; ground.add(floor);
    const view = new HeroFormationView(layer, 0, undefined, ground);
    const world = { tick: 60, seats: [{ loadout: { guard: "ward", slot4: "lac-kiem-tran" } }], words: { live: [{ seat: 0, slot: 4, state: "typing", index: 1, wordId: "charge", firstKeyTick: 60 }] } } as unknown as World;
    const frame = { dt: 0.1, alpha: 0, local: { x: 0, z: 0 } } as FrameInfo;
    try {
      for (let i = 0; i < 10; i++) { floor.material.emissiveIntensity = 2; world.tick = 60 + i * 6; view.frame(world, frame, false); }
      expect(floor.material.opacity).toBeLessThan(0.2);
      view.clear(); expect(floor.material.opacity).toBe(0.9); expect(floor.material.emissiveIntensity).toBe(2);
    } finally { view.dispose(); floor.geometry.dispose(); floor.material.dispose(); }
  });
});
