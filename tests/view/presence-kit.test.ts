import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { Element, LocalState, SimEvent, World } from "../../src/content/types";
import { mToU } from "../../src/sim/fixed";
import { disposeHeroA3, loadHeroA3 } from "../../src/view/hero-a3";
import { createPlayerView, type PlayerView, type PlayerViewOptions } from "../../src/view/player-view";
import { PresenceKit, presenceKitBaseUrl, type PresenceState } from "../../src/view/presence-kit";
import type { Renderer3D } from "../../src/view/renderer";
import type { Walker } from "../../src/view/walker-rig";

vi.mock("../../src/view/hero-a3", async (original) => ({
  ...await original<typeof import("../../src/view/hero-a3")>(),
  loadHeroA3: vi.fn(),
  disposeHeroA3: vi.fn((walker: Walker) => walker.root.removeFromParent()),
}));

const STEP = 1 / 60;
const IDLE: PresenceState = { typing01: 0, release: false, element: null };
const kits: PresenceKit[] = [];
const views: PlayerView[] = [];

beforeEach(() => {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
});
afterEach(() => {
  for (const view of views.splice(0)) view.dispose();
  for (const kit of kits.splice(0)) kit.dispose();
  vi.restoreAllMocks();
  vi.mocked(loadHeroA3).mockReset();
  vi.mocked(disposeHeroA3).mockClear();
});

function makeKit(): PresenceKit {
  const kit = new PresenceKit(new THREE.Group(), presenceKitBaseUrl());
  kits.push(kit);
  return kit;
}
function advance(kit: PresenceKit, frames: number, state = IDLE): void {
  for (let i = 0; i < frames; i += 1) kit.update(STEP, state);
}
type FxMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
function sigil(root: THREE.Object3D): FxMesh {
  return root.getObjectByName("presence-kit-sigil") as FxMesh;
}
function wisps(root: THREE.Object3D): FxMesh[] {
  return root.children.filter(child => child.name === "presence-kit-wisp") as FxMesh[];
}

describe("the ported presence kit", () => {
  it("loads only the two public textures, with no halo material or asset", () => {
    const kit = makeKit();
    expect(vi.mocked(THREE.TextureLoader.prototype.load).mock.calls.map(call => call[0])).toEqual([
      "/assets/immortality-cultivation/fx/presence-kit/sigil-formation.png",
      "/assets/immortality-cultivation/fx/presence-kit/wisps-qi-rise.atlas.png",
    ]);
    expect(vi.mocked(THREE.TextureLoader.prototype.load).mock.calls.some(call => /mandorla|rays|glints/.test(call[0]))).toBe(false);
    expect(kit.group.children.filter(child => child instanceof THREE.Mesh)).toHaveLength(4);
    expect(kit.group.children.some(child => /halo|mandorla|rays|glints/.test(child.name))).toBe(false);
    const material = sigil(kit.group).material;
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.depthWrite).toBe(false);
    expect(material.toneMapped).toBe(false);
    expect(sigil(kit.group).rotation.x).toBe(-Math.PI / 2);
    expect(sigil(kit.group).position.y).toBeCloseTo(0.06);
  });

  it("respects absolute, subpath and relative deployment bases", () => {
    for (const base of ["/", "/preview", "/preview/", "./", "https://media.test/game/"]) {
      const prefix = base.endsWith("/") ? base : base + "/";
      expect(presenceKitBaseUrl(base)).toBe(prefix + "assets/immortality-cultivation/fx/presence-kit/");
    }
  });

  it("is pale at idle, accents release, and fades the flare over at least 0.4 seconds", () => {
    const kit = makeKit();
    advance(kit, 60);
    const idle = kit.sigilAmount;
    kit.update(STEP, { ...IDLE, release: true });
    let peak = kit.sigilAmount;
    for (let i = 1; i < 60; i += 1) {
      kit.update(STEP, IDLE);
      peak = Math.max(peak, kit.sigilAmount);
      if (i === 23) expect(kit.sigilFlare).toBeGreaterThan(0.02);
    }
    expect(peak).toBeGreaterThan(idle + 0.3);
    expect(kit.sigilFlare).toBeLessThan(0.01);
    expect(sigil(kit.group).material.uniforms.uAmt!.value).toBe(kit.sigilAmount);
    expect(sigil(kit.group).material.uniforms.uFlare!.value).toBe(kit.sigilFlare);
  });

  // Max step is ~7.7 % of the full idle-to-flare range (2.47 since the owner's 23/11 "to và sáng hơn"; was 0.1 of 1.31).
  const MAX_STEP = 0.19;
  it("smooths adjacent keystrokes and release instead of jumping brightness", () => {
    const kit = makeKit();
    advance(kit, 60);
    let last = kit.sigilAmount;
    for (const typing01 of [0.2, 0.4, 0.6, 0.8, 1, 0]) {
      kit.update(STEP, { typing01, release: typing01 === 0, element: "kim" });
      expect(Math.abs(kit.sigilAmount - last)).toBeLessThanOrEqual(MAX_STEP);
      last = kit.sigilAmount;
    }
    for (let i = 0; i < 60; i += 1) {
      kit.update(STEP, IDLE);
      expect(Math.abs(kit.sigilAmount - last)).toBeLessThanOrEqual(MAX_STEP);
      last = kit.sigilAmount;
    }
  });

  it("normalizes and smoothly changes every elemental rim to at most 0.9 per channel", () => {
    const kit = makeKit();
    for (const element of ["kim", "moc", "thuy", "hoa", "tho", null] as const satisfies readonly (Element | null)[]) {
      for (let i = 0; i < 60; i += 1) {
        kit.update(STEP, { typing01: 0.8, release: false, element });
        for (const channel of [kit.wispTint.r, kit.wispTint.g, kit.wispTint.b]) {
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(0.9);
        }
      }
      for (const wisp of wisps(kit.group)) expect(wisp.material.uniforms.uTint!.value).toBe(kit.wispTint);
    }
  });

  it("fades the wisps in with typing and out when typing ends", () => {
    const kit = makeKit();
    expect(wisps(kit.group).every(wisp => !wisp.visible)).toBe(true);
    advance(kit, 60, { ...IDLE, typing01: 0.8 });
    const before = wisps(kit.group)[0]!.material.uniforms.uAmt!.value as number;
    expect(before).toBeGreaterThan(0.3);
    kit.update(STEP, IDLE);
    const next = wisps(kit.group)[0]!.material.uniforms.uAmt!.value as number;
    expect(next).toBeGreaterThan(0);
    expect(before - next).toBeLessThan(0.1);
    advance(kit, 120);
    expect(wisps(kit.group).every(wisp => !wisp.visible)).toBe(true);
  });

  it("keeps reduced motion to fades: no rotation, size pulse or flipbook animation", () => {
    const kit = makeKit();
    const mesh = sigil(kit.group);
    for (let i = 0; i < 120; i += 1) kit.update(STEP, { typing01: (i % 5) / 5, release: i === 30, element: "kim", reduced: true });
    expect(mesh.material.uniforms.uRot!.value).toBe(0);
    expect(mesh.scale.x).toBeCloseTo(1.8 * 2.88);
    expect(wisps(kit.group).map(wisp => wisp.material.uniforms.uFrame!.value)).toEqual([0, 7]);
    expect(kit.sigilAmount).toBeGreaterThan(0);
  });

  it("keeps the draw budget and one short-range, shadowless light stable across typing and releases", () => {
    const kit = makeKit();
    const children = kit.group.children.slice();
    const rim = kit.group.getObjectByName("presence-kit-rim") as THREE.PointLight;
    expect(rim.distance).toBe(3);
    expect(rim.castShadow).toBe(false);
    for (let i = 0; i < 180; i += 1) {
      kit.update(STEP, { typing01: i % 20 / 20, release: i % 60 === 0, element: "kim" });
      expect(kit.group.children).toEqual(children);
      expect(kit.group.children.filter(child => child instanceof THREE.Light)).toHaveLength(1);
      expect(kit.group.children.filter(child => child instanceof THREE.Mesh && child.visible).length).toBeLessThanOrEqual(4);
      expect(rim.intensity).toBeLessThanOrEqual(0.3);
    }
    expect(wisps(kit.group).every(wisp => wisp.geometry === sigil(kit.group).geometry)).toBe(true);
  });

  it("releases each owned material, texture and shared geometry exactly once", () => {
    const kit = makeKit();
    const meshes = [sigil(kit.group), ...wisps(kit.group)];
    const textureSpies = [...new Set(meshes.map(mesh => mesh.material.uniforms.map!.value as THREE.Texture))].map(texture => vi.spyOn(texture, "dispose"));
    const materialSpies = meshes.map(mesh => vi.spyOn(mesh.material, "dispose"));
    const geometry = vi.spyOn(meshes[0]!.geometry, "dispose");
    kit.dispose();
    kit.dispose();
    for (const spy of [...textureSpies, ...materialSpies, geometry]) expect(spy).toHaveBeenCalledTimes(1);
    expect(kit.group.parent).toBeNull();
  });
});

function world(seat = 0, typed = 0): World {
  return {
    tick: 1,
    seats: [0, 1].map(() => ({ loadout: { guard: "ward", tamPhap: "kiem-tam" } })),
    words: {
      seats: [0, 1].map(index => ({ locked: index === seat && typed > 0 ? 0 : -1 })),
      live: [{ seat, typed, text: "spell", slot: 1, state: "typing" }],
    },
  } as unknown as World;
}
function frame(): FrameInfo {
  return { dt: STEP, worldDt: STEP, now: 0, alpha: 1, local: {
    x: 0, z: 0, facingX: 0, facingZ: 1000, down: false, shield: 0, moveTarget: null,
  } as LocalState };
}
async function player(options: PlayerViewOptions = {}): Promise<PlayerView> {
  const root = new THREE.Group();
  root.name = "hero-a3";
  vi.mocked(loadHeroA3).mockResolvedValueOnce({ root, setLocomotion() {}, update() {}, play: () => 1 } as unknown as Walker);
  const renderer = { layers: { actors: new THREE.Group() } } as unknown as Renderer3D;
  const view = createPlayerView(renderer, options);
  views.push(view);
  await Promise.resolve();
  return view;
}
function cast(seat: number, state: "resolved" | "held" | "fizzled" = "resolved"): SimEvent {
  return { tick: 1, type: "cast", state, slot: 1, seat, actionId: 1, wordId: "spell", origin: { x: 0, z: 0 } };
}

describe("A3 game presence wiring", () => {
  it("selects arena presence only from the survival header, following the drawn hero root", async () => {
    const view = await player();
    const mesh = sigil(view.root);
    const info = frame();
    view.frame(world(), info);
    const heartSize = mesh.scale.x;
    const survival = { ...world(), tick: 2, header: { mode: "survival" } } as World;
    info.local.x = mToU(7.25);
    info.local.z = mToU(-3.5);
    view.frame(survival, info);
    expect(mesh.scale.x).toBe(heartSize * 2);
    expect(view.position.x).toBe(7.25);
    expect(view.position.z).toBe(-3.5);
    const at = mesh.getWorldPosition(new THREE.Vector3());
    expect(at.x).toBeCloseTo(view.position.x, 12);
    expect(at.z).toBeCloseTo(view.position.z, 12);
    expect(mesh.position.y).toBe(0.028);
    view.frame({ ...world(), header: { mode: "heart" } } as World, info);
    expect(mesh.position.y).toBe(0.06);
    expect(mesh.material.polygonOffset).toBe(false);
  });

  it("replaces only the player ground ring when A3 loads, and frees the kit with the hero", async () => {
    const view = await player();
    expect(view.root.getObjectByName("hero-a3")).toBeDefined();
    expect(view.root.getObjectByName("player-ground-ring")!.visible).toBe(false);
    const mesh = sigil(view.root);
    expect(mesh).toBeDefined();
    const texture = vi.spyOn(mesh.material.uniforms.map!.value as THREE.Texture, "dispose");
    const material = vi.spyOn(mesh.material, "dispose");
    const kit = view.root.getObjectByName("fx-presence-kit")!;
    view.dispose();
    views.pop();
    expect(texture).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
    expect(disposeHeroA3).toHaveBeenCalledTimes(1);
    expect(kit.parent).toBeNull();
  });

  it("keeps the original ground ring and loads no presence textures when disabled", async () => {
    const view = await player({ presence: false });
    expect(view.root.getObjectByName("player-ground-ring")!.visible).toBe(true);
    expect(view.root.getObjectByName("fx-presence-kit")).toBeUndefined();
    expect(THREE.TextureLoader.prototype.load).not.toHaveBeenCalled();
  });

  it("reads locked-word progress and resolved releases only for the local seat", async () => {
    const view = await player({ seat: 1 });
    const mesh = sigil(view.root);
    for (let i = 0; i < 60; i += 1) view.frame(world(0, 4), frame());
    const idle = mesh.material.uniforms.uAmt!.value as number;
    const kit = view.root.getObjectByName("fx-presence-kit")!;
    expect(wisps(kit).every(wisp => !wisp.visible)).toBe(true);
    for (let i = 0; i < 60; i += 1) view.frame(world(1, 4), frame());
    expect(mesh.material.uniforms.uAmt!.value).toBeGreaterThan(idle + 0.1);
    expect(wisps(kit).every(wisp => wisp.visible)).toBe(true);
    const tint = wisps(kit)[0]!.material.uniforms.uTint!.value as THREE.Color;
    expect(tint.b).toBeGreaterThan(tint.r); // Kiếm → Kim, not the default gold.
    view.onEvents([cast(0), cast(1, "held"), cast(1, "fizzled")], world());
    view.frame(world(), frame());
    expect(mesh.material.uniforms.uFlare!.value).toBe(0);
    view.onEvents([cast(1)], world());
    view.frame(world(), frame());
    expect(mesh.material.uniforms.uFlare!.value).toBeGreaterThan(0);
    // A later impact from the same skill does not extend the release tail.
    const impact: SimEvent = { tick: 2, type: "skill-fx", seat: 1, skill: "ngu-kiem-quyet", stage: "volley", x: 0, z: 0, toX: 0, toZ: 1, count: 5 };
    for (let i = 0; i < 60; i += 1) {
      view.onEvents([impact], world());
      view.frame(world(), frame());
    }
    expect(mesh.material.uniforms.uFlare!.value).toBeLessThan(0.01);
  });

  it("takes auto release from skill-fx only for the local seat", async () => {
    const view = await player();
    const auto: SimEvent = { tick: 1, type: "skill-fx", stage: "auto", seat: 1, skill: "phi-kiem", x: 0, z: 0, toX: 0, toZ: 1, count: 1 };
    view.onEvents([auto], world());
    view.frame(world(), frame());
    expect(sigil(view.root).material.uniforms.uFlare!.value).toBe(0);
    view.onEvents([{ ...auto, seat: 0 }], world());
    view.frame(world(), frame());
    expect(sigil(view.root).material.uniforms.uFlare!.value).toBeGreaterThan(0);
  });
});
