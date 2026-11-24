import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { HERO_ASSETS } from "../../src/content/hero-assets";
import type { CastState, GuardChoice, LocalState, SimEvent, SlotId, World } from "../../src/content/types";
import { loadModel } from "../../src/kit/three/model-loader";
import { disposeHeroA3, HERO_A3_SLOT_CLIPS, heroA3SlotClip, loadHeroA3 } from "../../src/view/hero-a3";
import { createPlayerView, facingYaw, PLAYER_LOOK, type PlayerView } from "../../src/view/player-view";
import type { Renderer3D } from "../../src/view/renderer";
import * as walkerRig from "../../src/view/walker-rig";

vi.mock("../../src/kit/three/model-loader", () => ({ loadModel: vi.fn() }));

// Names read from hero-fitted-a-a3-rig.glb, independently of the runtime mapping.
const GLB_CLIPS = ["A3_Idle", "A3_K1", "A3_K2", "A3_F", "A3_P4", "A3_P5", "A3_P6", "A3_P7", "A3_P8", "A3_P9", "A3_P10"];
const views: PlayerView[] = [];
const rigs: walkerRig.Walker[] = [];
const loader = vi.mocked(loadModel);

function gltf(): GLTF {
  const scene = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  body.name = "authored-body";
  body.position.y = 4; // Bind bounds y=2..6 test both scale and foot offset.
  const gesture = new THREE.Bone();
  gesture.name = "gesture";
  const socket = new THREE.Object3D();
  socket.name = "sword_float";
  socket.position.y = 4;
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshStandardMaterial());
  sword.name = "placeholder_jian";
  socket.add(sword);
  scene.add(body, gesture, socket);
  const animations = GLB_CLIPS.map((name) => new THREE.AnimationClip(name, name === "A3_K1" ? 2 : 1, [
    new THREE.NumberKeyframeTrack("gesture.rotation[x]", [0, 0.5, 1], name === "A3_Idle" ? [0, 0, 0] : [0, 0.4, 0]),
  ]));
  return { scene, animations } as unknown as GLTF;
}

function renderer(): Renderer3D {
  return { layers: { actors: new THREE.Group() } } as unknown as Renderer3D;
}

function world(guard: GuardChoice = "ward"): World {
  return { tick: 1, seats: [{ loadout: { guard } }, { loadout: { guard } }] } as unknown as World;
}

function frame(dt = 1 / 60, local: Partial<LocalState> = {}): FrameInfo {
  return {
    dt, worldDt: dt, alpha: 1, now: 0,
    local: { x: 0, z: 0, facingX: 0, facingZ: 1000, down: false, shield: 0, moveTarget: null, ...local } as LocalState,
  };
}

function cast(slot: SlotId | "seal" | "cleanse", state: CastState = "resolved", seat = 0): SimEvent {
  return { tick: 1, type: "cast", state, slot, seat, actionId: 1, wordId: "test", origin: { x: 0, z: 0 } };
}

function auto(seat = 0): SimEvent {
  return { tick: 1, type: "skill-fx", stage: "auto", seat, skill: "auto", x: 0, z: 0, toX: 0, toZ: 1, count: 1 };
}

async function player(seat = 0): Promise<{ view: PlayerView; walker: walkerRig.Walker }> {
  loader.mockResolvedValueOnce(gltf()).mockRejectedValueOnce(new Error("optional sword 404"));
  const view = createPlayerView(renderer(), { seat });
  views.push(view);
  await vi.waitFor(() => expect(view.root.getObjectByName("hero-a3")).toBeDefined());
  const walker = vi.mocked(walkerRig.createWalker).mock.results.at(-1)!.value as walkerRig.Walker;
  return { view, walker };
}

beforeEach(() => {
  loader.mockReset();
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(walkerRig, "createWalker");
});

afterEach(() => {
  for (const view of views.splice(0)) view.dispose();
  for (const rig of rigs.splice(0)) disposeHeroA3(rig);
  vi.restoreAllMocks();
});

describe("A3 assets and clips", () => {
  it("uses exactly two replaceable media URLs", () => {
    expect(HERO_ASSETS).toEqual({ model: "/assets/immortality-cultivation/hero/hero.glb", sword: "/assets/immortality-cultivation/hero/sword.glb" });
  });

  it("maps the game slots to the owner's A3 poses, with no dash clip", () => {
    expect(HERO_A3_SLOT_CLIPS).toEqual({ auto: "A3_P7", 1: "A3_K1", 2: "A3_K2", 3: { ward: "A3_P5", dash: null }, 4: "A3_P6", 5: "A3_P8", seal: "A3_P4", cleanse: "A3_P4", other: "A3_P4" });
    expect(heroA3SlotClip(3, "dash")).toBeNull();
    expect(heroA3SlotClip(3, "ward")).toBe("A3_P5");
    const clips: string[] = [HERO_A3_SLOT_CLIPS.auto, HERO_A3_SLOT_CLIPS[3].ward, HERO_A3_SLOT_CLIPS.other];
    for (const slot of [1, 2, 4, 5, "seal", "cleanse"] as const) clips.push(heroA3SlotClip(slot, "ward")!);
    for (const clip of clips) expect(GLB_CLIPS).toContain(clip);
  });

  it("fits bind height to PLAYER_LOOK, feet to zero, and preserves authored materials", async () => {
    const model = gltf();
    const body = model.scene.getObjectByName("authored-body") as THREE.Mesh;
    const material = body.material;
    loader.mockResolvedValueOnce(model).mockRejectedValueOnce(new Error("404"));
    const walker = await loadHeroA3(PLAYER_LOOK.heightM);
    rigs.push(walker);
    walker.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(walker.root);
    expect(bounds.max.y - bounds.min.y).toBeCloseTo(PLAYER_LOOK.heightM, 6);
    expect(bounds.min.y).toBeCloseTo(0, 6);
    expect(body.material).toBe(material);
    expect(walker.root.rotation.y).toBe(0);
    expect(model.scene.rotation.y).toBe(0);
    expect(walker.socket("placeholder_jian")!.visible).toBe(true);
    expect(loader.mock.calls).toEqual([[HERO_ASSETS.model], [HERO_ASSETS.sword]]);
    expect(console.info).toHaveBeenCalledTimes(1);
  });

  it("mounts a replacement sword at sword_float with the A3 tip/flat grip", async () => {
    const model = gltf();
    const sword = { scene: new THREE.Group(), animations: [] } as unknown as GLTF;
    loader.mockResolvedValueOnce(model).mockResolvedValueOnce(sword);
    const walker = await loadHeroA3(PLAYER_LOOK.heightM);
    rigs.push(walker);
    const grip = sword.scene.parent!;
    expect(grip.parent).toBe(walker.socket("sword_float"));
    expect(grip.position.toArray()).toEqual([0, 0, 0]);
    const tip = new THREE.Vector3(0, 1, 0).applyQuaternion(grip.quaternion);
    const flat = new THREE.Vector3(0, 0, 1).applyQuaternion(grip.quaternion);
    expect(tip.distanceTo(new THREE.Vector3(0, 1, 0))).toBeLessThan(1e-6);
    expect(flat.distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(1e-6);
    expect(walker.socket("placeholder_jian")!.visible).toBe(false);
    expect(console.info).not.toHaveBeenCalled();
  });
});

describe("A3 player lifecycle and facing", () => {
  it("keeps the capsule while loading and on loader failure", async () => {
    let reject!: (reason: Error) => void;
    loader.mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }));
    const view = createPlayerView(renderer());
    views.push(view);
    const figure = view.root.getObjectByName("player-fallback")!;
    expect(figure.visible).toBe(true);
    reject(new Error("model parse failure"));
    await vi.waitFor(() => expect(console.info).toHaveBeenCalledWith("A3: model unavailable; keeping the player capsule."));
    expect(figure.visible).toBe(true);
    expect(view.root.getObjectByName("hero-a3")).toBeUndefined();
    expect(view.root.children).toHaveLength(4);
  });

  it("parents the hero under the player, faces +z directly, and updates Idle during movement", async () => {
    const { view, walker } = await player();
    const update = vi.spyOn(walker, "update");
    expect(view.root.getObjectByName("player-fallback")!.visible).toBe(false);
    expect(walker.root.parent).toBe(view.root);
    view.frame(world(), frame(1, { x: 120_000, z: 180_000 }));
    expect(view.position.toArray()).toEqual([2, 0, 3]);
    expect(view.root.position.toArray()).toEqual([2, 0, 3]);
    expect(view.root.rotation.y).toBe(facingYaw(0, 1000));
    view.root.updateMatrixWorld(true);
    expect(walker.root.getWorldDirection(new THREE.Vector3()).distanceTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(1e-6);
    expect(walker.locomotion).toBe("idle");
    expect(update).toHaveBeenCalledWith(1);
    view.frame(world(), frame(1 / 60, { down: true }));
    expect(walker.root.rotation.x).toBe(-Math.PI / 2);
    view.frame(world(), frame());
    expect(walker.root.rotation.x).toBe(0);
  });

  it("releases the attached model's texture, geometry, material and mixer", async () => {
    const { view, walker } = await player();
    const body = walker.socket("authored-body") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const texture = vi.spyOn(body.material.map!, "dispose");
    const geometry = vi.spyOn(body.geometry, "dispose");
    const material = vi.spyOn(body.material, "dispose");
    const dispose = vi.spyOn(walker, "dispose");
    view.dispose();
    expect(texture).toHaveBeenCalledTimes(1);
    expect(geometry).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(walker.root.parent).toBeNull();
    views.pop();
  });

  it("disposes a late load instead of reattaching it after the view is gone", async () => {
    let reject!: (reason: Error) => void;
    loader.mockResolvedValueOnce(gltf()).mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }));
    const target = renderer();
    const view = createPlayerView(target);
    await vi.waitFor(() => expect(walkerRig.createWalker).toHaveBeenCalledTimes(1));
    const walker = vi.mocked(walkerRig.createWalker).mock.results[0]!.value as walkerRig.Walker;
    const dispose = vi.spyOn(walker, "dispose");
    view.dispose();
    reject(new Error("404"));
    await vi.waitFor(() => expect(dispose).toHaveBeenCalledTimes(1));
    expect(target.layers.actors.children).toHaveLength(0);
    expect(walker.root.parent).toBeNull();
  });
});

describe("A3 local event routing", () => {
  it("plays each resolved cast once, skips held/fizzled and other seats, and reads the current guard", async () => {
    const { view, walker } = await player(1);
    const play = vi.spyOn(walker, "play");
    view.onEvents([cast(1, "held", 1), cast(1, "fizzled", 1), cast(1, "resolved", 0), auto(0)], world());
    expect(play).not.toHaveBeenCalled();
    for (const slot of [1, 2, 3, 4, 5, "seal", "cleanse"] as const) view.onEvents([cast(slot, "resolved", 1)], world());
    expect(play.mock.calls).toEqual(["A3_K1", "A3_K2", "A3_P5", "A3_P6", "A3_P8", "A3_P4", "A3_P4"].map((clip) => [clip, 0.08]));
    play.mockClear();
    view.onEvents([cast(3, "resolved", 1)], world("dash"));
    expect(play).not.toHaveBeenCalled();
    view.onEvents([cast(3, "resolved", 1)], world("ward"));
    expect(play).toHaveBeenCalledWith("A3_P5", 0.08);
  });

  it("keeps auto from interrupting a cast until its full returned duration has elapsed", async () => {
    const { view, walker } = await player();
    const play = vi.spyOn(walker, "play");
    view.onEvents([auto(), cast(1), auto()], world());
    expect(play.mock.calls).toEqual([["A3_P7", 0.08], ["A3_K1", 0.08]]);
    view.frame(world(), frame(1.99));
    view.onEvents([auto()], world());
    expect(play).toHaveBeenCalledTimes(2);
    view.frame(world(), frame(0.02));
    view.onEvents([auto()], world());
    expect(play).toHaveBeenLastCalledWith("A3_P7", 0.08);
    expect(play).toHaveBeenCalledTimes(3);
  });
});
