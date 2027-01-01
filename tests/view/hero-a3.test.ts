import { waitForReady } from "../limits";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { HERO_ASSETS } from "../../src/content/hero-assets";
import type { CastState, GuardChoice, LocalState, SimEvent, SlotId, World } from "../../src/content/types";
import { loadModel } from "../../src/kit/three/model-loader";
import { disposeHeroA3, HERO_A3_SLOT_CLIPS, heroA3SlotClip, loadHeroA3 } from "../../src/view/hero-a3";
import { createPlayerView, facingYaw, PLAYER_LOOK, type PlayerView } from "../../src/view/player-view";
import { HeroA3Animator } from "../../src/view/anim/hero-a3-animator";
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

function world(guard: GuardChoice = "ward", extra: Record<string, unknown> = {}): World {
  return { tick: 1, seats: [{ loadout: { guard } }, { loadout: { guard } }], ...extra } as unknown as World;
}

function frame(dt = 1 / 60, local: Partial<LocalState> = {}): FrameInfo {
  return {
    dt, worldDt: dt, alpha: 1, now: 0,
    local: { x: 0, z: 0, facingX: 0, facingZ: 1000, down: false, shield: 0, moveTarget: null, ...local } as LocalState,
  };
}

function cast(slot: SlotId | "seal" | "cleanse", state: CastState = "resolved", seat = 0, wordId = "test"): SimEvent {
  return { tick: 1, type: "cast", state, slot, seat, actionId: 1, wordId, origin: { x: 0, z: 0 } };
}

function auto(seat = 0): SimEvent {
  return { tick: 1, type: "skill-fx", stage: "auto", seat, skill: "auto", x: 0, z: 0, toX: 0, toZ: 1, count: 1 };
}

/** The player view with A3 on the lab Animator (model, then the gait clips and the sword, both missing here). */
async function player(seat = 0): Promise<{ view: PlayerView; hero: HeroA3Animator; actors: THREE.Group }> {
  loader.mockResolvedValueOnce(gltf()).mockRejectedValueOnce(new Error("gait 404")).mockRejectedValueOnce(new Error("optional sword 404"));
  const target = renderer();
  const view = createPlayerView(target, { seat });
  views.push(view);
  await waitForReady(() => expect(target.layers.actors.getObjectByName("hero-a3")).toBeDefined());
  const hero = await (vi.mocked(HeroA3Animator.load).mock.results.at(-1)!.value as Promise<HeroA3Animator>);
  return { view, hero, actors: target.layers.actors };
}

beforeEach(() => {
  loader.mockReset();
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(walkerRig, "createWalker");
  vi.spyOn(HeroA3Animator, "load");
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
    loader.mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; })).mockRejectedValueOnce(new Error("gait 404"));
    const view = createPlayerView(renderer());
    views.push(view);
    const figure = view.root.getObjectByName("player-fallback")!;
    expect(figure.visible).toBe(true);
    reject(new Error("model parse failure"));
    await waitForReady(() => expect(console.info).toHaveBeenCalledWith("A3: model unavailable; keeping the player capsule."));
    expect(figure.visible).toBe(true);
    expect(view.root.getObjectByName("hero-a3")).toBeUndefined();
    expect(view.root.children).toHaveLength(4);
  });

  it("puts the Animator-driven hero in the actors layer, follows the drawn position, faces +z and lies down", async () => {
    const { view, hero, actors } = await player();
    const update = vi.spyOn(hero, "update");
    expect(view.root.getObjectByName("player-fallback")!.visible).toBe(false);
    expect(hero.root.parent).toBe(actors);
    expect(hero.gaits).toBe(false);
    view.frame(world(), frame(1, { x: 120_000, z: 180_000 }));
    expect(view.position.toArray()).toEqual([2, 0, 3]);
    expect(hero.root.position.x).toBeCloseTo(2, 6);
    expect(hero.root.position.z).toBeCloseTo(3, 6);
    expect(view.root.rotation.y).toBeCloseTo(facingYaw(0, 1000), 6);
    hero.root.updateMatrixWorld(true);
    // The model's front is −z under the Animator's root (a +z GLB wrapped in a half turn).
    const front = hero.model.getWorldDirection(new THREE.Vector3()).negate();
    expect(front.distanceTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(1e-6);
    expect(update).toHaveBeenCalledWith(1);
    view.frame(world(), frame(1 / 60, { x: 120_000, z: 180_000, down: true }));
    expect(hero.model.rotation.x).toBe(Math.PI / 2);
    view.frame(world(), frame(1 / 60, { x: 120_000, z: 180_000 }));
    expect(hero.model.rotation.x).toBe(0);
    expect(hero.model.position.y).toBe(hero.floorY);
  });

  it("releases the attached model's texture, geometry and material, and leaves the scene", async () => {
    const { view, hero } = await player();
    const body = hero.model.getObjectByName("authored-body") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const texture = vi.spyOn(body.material.map!, "dispose");
    const geometry = vi.spyOn(body.geometry, "dispose");
    const material = vi.spyOn(body.material, "dispose");
    const dispose = vi.spyOn(hero, "dispose");
    view.dispose();
    expect(texture).toHaveBeenCalledTimes(1);
    expect(geometry).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(hero.root.parent).toBeNull();
    views.pop();
  });

  it("disposes a late load instead of reattaching it after the view is gone", async () => {
    let reject!: (reason: Error) => void;
    loader.mockResolvedValueOnce(gltf()).mockRejectedValueOnce(new Error("gait 404")).mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; }));
    const dispose = vi.spyOn(HeroA3Animator.prototype, "dispose");
    const target = renderer();
    const view = createPlayerView(target);
    await waitForReady(() => expect(loader).toHaveBeenCalledTimes(3));
    view.dispose();
    reject(new Error("404"));
    await waitForReady(() => expect(dispose).toHaveBeenCalledTimes(1));
    expect(target.layers.actors.children).toHaveLength(0);
  });
});

describe("A3 local event routing", () => {
  it("releases each resolved cast once on its slot's move and A3 clip, skipping held/fizzled, other seats and the dash", async () => {
    const { view, hero } = await player(1);
    const release = vi.spyOn(hero.anim, "release");
    view.onEvents([cast(1, "held", 1), cast(1, "fizzled", 1), cast(1, "resolved", 0), auto(0)], world());
    expect(release).not.toHaveBeenCalled();
    for (const slot of [1, 2, 3, 4, 5, "seal", "cleanse"] as const) view.onEvents([cast(slot, "resolved", 1)], world());
    // The lab A3 profile's slotClips: k1 K1, k2 K2, guard P5, k4 P6, k5 P8, others P4 (clip keys of anim/hero-a3-animator.ts).
    expect(release.mock.calls.map((call) => [call[0], call[1]])).toEqual([["k1", "skill1"], ["k2", "thrust"], ["guard", "skill2"], ["k4", "g6"], ["k5", "ult"], ["k9", "attack"], ["k9", "attack"]]);
    release.mockClear();
    view.onEvents([cast(3, "resolved", 1)], world("dash"));
    expect(release).not.toHaveBeenCalled();
    view.onEvents([cast(3, "resolved", 1)], world("ward"));
    expect(release).toHaveBeenCalledWith("guard", "skill2", expect.any(Number), expect.any(Number), true);
  });

  it("winds up with the typed word's keys, releases on the resolved cast, and never re-charges that word", async () => {
    const { view, hero } = await player();
    const charge = vi.spyOn(hero.anim, "charge");
    const release = vi.spyOn(hero.anim, "release");
    const live = { seat: 0, typed: 2, text: "spell", slot: 2, state: "typing", wordId: "w1" };
    const typing = world("ward", { words: { seats: [{ locked: 0 }], live: [live] } });
    view.frame(typing, frame());
    expect(charge).toHaveBeenLastCalledWith("k2", "thrust", 0.4, 3, expect.any(Number), expect.any(Number));
    view.frame(typing, frame());
    expect(charge).toHaveBeenCalledTimes(1); // no new key, no new charge
    live.typed = 5;
    view.onEvents([cast(2, "resolved", 0, "w1")], typing);
    view.frame(typing, frame());
    expect(release).toHaveBeenCalledWith("k2", "thrust", expect.any(Number), expect.any(Number), true);
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it("keeps auto from interrupting a cast while the body charges or strikes", async () => {
    const { view, hero } = await player();
    const release = vi.spyOn(hero.anim, "release");
    view.onEvents([auto()], world());
    expect(release).toHaveBeenLastCalledWith("auto", "g7", 0, 1, true);
    const busy = vi.spyOn(HeroA3Animator.prototype, "busy", "get").mockReturnValue(true);
    vi.spyOn(HeroA3Animator.prototype, "move", "get").mockReturnValue("k1");
    view.onEvents([auto()], world());
    expect(release).toHaveBeenCalledTimes(1);
    busy.mockReturnValue(false);
    view.onEvents([auto()], world());
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("raises the arm on the Ult clip for Ice Meteor Rain, from the typed word, and lets go 3 ticks before the first launch", async () => {
    const { view, hero } = await player();
    const charge = vi.spyOn(hero.anim, "charge"), release = vi.spyOn(hero.anim, "release");
    const live = { seat: 0, typed: 2, text: "frost", slot: 4, state: "typing", wordId: "w4" };
    const at = (tick: number, typing = false): World => ({ tick, seats: [{ loadout: { guard: "ward", slot4: "frost-lance" } }], words: { seats: [{ locked: typing ? 0 : -1 }], live: typing ? [live] : [] } } as unknown as World);
    view.frame(at(99, true), frame());
    expect(charge).toHaveBeenLastCalledWith("k5", "ult", 0.4, 3, expect.any(Number), expect.any(Number));
    // The sim emits the charge before the cast's own event, both on tick 100.
    const frost = { tick: 100, type: "skill-fx", seat: 0, skill: "frost-lance", stage: "frost-charge", x: 0, z: 0, toX: 0, toZ: 0, count: 41,
      frost: { stage: "frost-charge", castId: 1, castTick: 100, x: 0, z: 0, centreX: 4000, centreZ: -9000, strikes: [] } } as unknown as SimEvent;
    view.onEvents([frost, { ...cast(4), tick: 100 }], at(101));
    const ticks: number[] = [];
    for (let tick = 101; tick <= 300; tick += 1) { const n = release.mock.calls.length; view.frame(at(tick), frame()); if (release.mock.calls.length > n) ticks.push(tick); }
    expect(ticks).toEqual([100 + 69 - 3]);
    expect(release).toHaveBeenCalledWith("k5", "ult", 4, -9, true);
    expect(charge).toHaveBeenLastCalledWith("k5", "ult", 1, 1, 4, -9);
  });

  it("gestures each Crescent Barrage sweep on its own launch tick", async () => {
    const { view, hero } = await player();
    const release = vi.spyOn(hero.anim, "release");
    const crescent = (tick: number): World => ({ tick, seats: [{ loadout: { guard: "ward", slot4: "nguyet-nhan-lien-hoan" } }] } as unknown as World);
    view.frame(crescent(100), frame());
    view.onEvents([cast(4)], crescent(100));
    expect(release).not.toHaveBeenCalled();
    const clips: string[] = [];
    for (let tick = 101; tick <= 420; tick += 1) {
      view.frame(crescent(tick), frame());
      const last = release.mock.calls.at(-1);
      if (last && release.mock.calls.length > clips.length) {
        expect(tick % 51).toBe((100 + 51 - 3) % 51); // 3 ticks before each launch (51, 102, …)
        clips.push(String(last[1]));
      }
    }
    expect(clips).toEqual(["g6", "g7", "g6", "g7", "g6", "ult"]);
  });
});
