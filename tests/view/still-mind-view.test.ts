import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { SimEvent, World } from "../../src/content/types";
import { mToU } from "../../src/sim/fixed";
import { createPlayerView } from "../../src/view/player-view";
import type { Renderer3D } from "../../src/view/renderer";
import { StillMindView, stillMindBaseUrl } from "../../src/view/still-mind-view";
import { makeWorld } from "../sim/combat-fixture";
import { setup } from "../sim/realm-fixture";

vi.mock("../../src/view/hero-a3", () => ({
  loadHeroA3: () => new Promise(() => {}), disposeHeroA3: vi.fn(), HERO_A3_SLOT_CLIPS: {}, heroA3SlotClip: () => null,
}));
let fx: StillMindView;
const actors = new THREE.Group(), camera = new THREE.PerspectiveCamera();
const renderer = { camera, layers: { actors } } as unknown as Renderer3D;
const meshes = () => [...fx.pads, ...fx.halos, ...fx.motes, fx.pulse];
const alpha = (mesh: typeof fx.pulse) => mesh.material.uniforms.uAlpha!.value as number;
const advance = (w: World, seconds = .3, reduced = false, hz = 60) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) fx.update(w, 1 / hz, reduced);
};
const atTier = (tier: number) => { const w = setup(); w.stillMind![0]!.layers = tier; return w; };
const pulse = (tick = 10, seat = 0): SimEvent => ({ type: "still-mind", seat, stage: "pulse", layers: 3, tick });
beforeEach(() => {
  camera.quaternion.identity();
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
  fx = new StillMindView(renderer, 0);
});
afterEach(() => { fx.dispose(); vi.restoreAllMocks(); });

it("loads only the seven B v2 components, respecting deployment base paths", () => {
  const paths = vi.mocked(THREE.TextureLoader.prototype.load).mock.calls.map(c => c[0]);
  expect(paths).toEqual(["lotus-pad-t1", "lotus-pad-t2", "lotus-pad-t3", "halo-t2", "halo-t3", "motes-gold", "petal-wave"]
    .map(name => stillMindBaseUrl() + name + ".png"));
  expect(stillMindBaseUrl("./preview")).toBe("./preview/assets/immortality-cultivation/fx/still-mind-b/");
  expect(stillMindBaseUrl("/preview/")).toBe("/preview/assets/immortality-cultivation/fx/still-mind-b/");
  for (const mesh of meshes()) {
    expect(mesh.geometry).toBeInstanceOf(THREE.PlaneGeometry);
    expect(mesh.material.uniforms.map!.value).toBeInstanceOf(THREE.Texture);
    expect(mesh.material.depthWrite).toBe(false);
    expect(mesh.material.depthTest).toBe(true);
  }
});
it.each([0, 1, 2, 3])("shows only the pad/halo matching tier %i, with motes only at tier 3", tier => {
  advance(atTier(tier));
  expect(fx.pads.map(mesh => mesh.visible)).toEqual([tier === 1, tier === 2, tier === 3]);
  expect(fx.halos.map(mesh => mesh.visible)).toEqual([tier === 2, tier === 3]);
  expect(fx.motes.some(mesh => mesh.visible)).toBe(tier === 3);
  expect(fx.group.visible).toBe(tier > 0);
  expect(fx.pulse.visible).toBe(false);
});
it("fades a new tier in and the preceding tier out over 0.3 s", () => {
  const w = atTier(1); advance(w, .15);
  expect(alpha(fx.pads[0]!)).toBeCloseTo(.55 / 2);
  advance(w, .15); expect(alpha(fx.pads[0]!)).toBeCloseTo(.55);
  w.stillMind![0]!.layers = 2; advance(w, .15);
  expect(alpha(fx.pads[0]!)).toBeCloseTo(.55 / 2);
  expect(alpha(fx.pads[1]!)).toBeCloseTo(.65 / 2);
  advance(w, .15);
  expect(fx.pads[0]!.visible).toBe(false); expect(alpha(fx.pads[1]!)).toBeCloseTo(.65);
});
it("fades every tier-3 layer out in 0.3 s when the layer is lost", () => {
  const w = atTier(3); advance(w);
  w.stillMind![0]!.layers = 0; advance(w, .15);
  expect(alpha(fx.pads[2]!)).toBeCloseTo(.75 / 2);
  expect(alpha(fx.halos[1]!)).toBeCloseTo(.4 / 2);
  expect(fx.motes.some(mesh => mesh.visible)).toBe(true);
  advance(w, .15);
  expect(meshes().every(mesh => !mesh.visible)).toBe(true); expect(fx.group.visible).toBe(false);
});
it.each([30, 60, 120])("finishes the tier fade in 0.3 s at %i Hz", hz => {
  advance(atTier(3), .3, false, hz);
  expect(alpha(fx.pads[2]!)).toBeCloseTo(.75, 8);
  expect(alpha(fx.halos[1]!)).toBeCloseTo(.4, 8);
});
it("billboards halos behind the hero and anchors pads under the correct seat", () => {
  const w = setup(2); w.stillMind![1]!.layers = 3;
  w.heroes![1]!.x = mToU(4); w.heroes![1]!.z = mToU(-2);
  fx.dispose(); fx = new StillMindView(renderer, 1);
  camera.rotation.set(-.65, .3, .1); advance(w);
  expect(fx.group.position.toArray()).toEqual([4, 0, -2]);
  for (const mesh of fx.halos) {
    expect(mesh.quaternion.equals(camera.quaternion)).toBe(true);
    const centre = mesh.position.clone().sub(new THREE.Vector3(0, mesh === fx.halos[0] ? 1.35 : 1.6, 0));
    expect(centre.applyQuaternion(camera.quaternion.clone().invert()).z).toBeCloseTo(-.9);
    expect(mesh.renderOrder).toBeLessThan(0);
  }
  for (const mesh of fx.pads) { expect(mesh.position.y).toBe(.075); expect(mesh.rotation.x).toBe(-Math.PI / 2); }
});
it("rotates pads slowly and raises the small painted gold motes", () => {
  const w = atTier(3); advance(w);
  const rotation = fx.pads[2]!.rotation.z, y = fx.motes[0]!.position.y;
  advance(w, .3);
  expect(fx.pads[2]!.rotation.z - rotation).toBeCloseTo(.025 * .3);
  expect(fx.motes[0]!.position.y).toBeGreaterThan(y);
  expect(fx.motes).toHaveLength(4);
});
it("reduced motion freezes rotation and drops motes immediately, retaining tier art", () => {
  const w = atTier(3); advance(w);
  const rotation = fx.pads[2]!.rotation.z;
  advance(w, .3, true);
  expect(fx.pads[2]!.rotation.z).toBe(rotation);
  expect(fx.motes.every(mesh => !mesh.visible && alpha(mesh) === 0)).toBe(true);
  expect(fx.pads[2]!.visible).toBe(true); expect(fx.halos[1]!.visible).toBe(true);
});
it("expands a 0.6 s petal wave from the feet, deduplicating old/other-seat events", () => {
  const w = atTier(3); advance(w);
  fx.onEvents([pulse(12, 1)]); fx.update(w, 0, false); expect(fx.pulse.visible).toBe(false);
  fx.onEvents([pulse()]); fx.update(w, 0, false);
  expect(fx.pulse.visible).toBe(true); expect(fx.pulse.scale.x).toBe(1);
  fx.update(w, .2, false); const size = fx.pulse.scale.x;
  fx.onEvents([pulse(), pulse(9)]); fx.update(w, .2, false);
  expect(fx.pulse.scale.x).toBeGreaterThan(size);
  fx.update(w, .2, false); expect(fx.pulse.visible).toBe(false);
  fx.onEvents([pulse(11)]); fx.update(w, 0, false); expect(fx.pulse.visible).toBe(true);
});
it("softens the pulse to a stationary fade with reduced motion", () => {
  const w = atTier(3); advance(w);
  fx.onEvents([pulse()]); fx.update(w, .1, true);
  const size = fx.pulse.scale.x, before = alpha(fx.pulse);
  fx.update(w, .2, true);
  expect(fx.pulse.scale.x).toBe(size); expect(alpha(fx.pulse)).toBeLessThan(before);
  fx.update(w, .3, true); expect(fx.pulse.visible).toBe(false);
});
it("hides an ongoing pulse within the layer-loss fade", () => {
  const w = atTier(3); advance(w); fx.onEvents([pulse()]); fx.update(w, .05, false);
  w.stillMind![0]!.layers = 0; advance(w);
  expect(fx.pulse.visible).toBe(false); expect(fx.group.visible).toBe(false);
});
it.each(["heart", "survival"] as const)("creates no still-mind layer or texture via the player in %s without the flag", mode => {
  const w = makeWorld({ mode }).world;
  expect(w.talismans).toBeUndefined();
  const count = vi.mocked(THREE.TextureLoader.prototype.load).mock.calls.length;
  const target = { camera, layers: { actors: new THREE.Group() } } as unknown as Renderer3D;
  const player = createPlayerView(target, { presence: false });
  try {
    player.onEvents([pulse()], w);
    player.frame(w, { dt: 1 / 60, worldDt: 1 / 60, alpha: 1, now: 0,
      local: { x: 0, z: 0, facingX: 0, facingZ: 1000, down: false, shield: 0, moveTarget: null } } as FrameInfo);
    expect(target.layers.actors.getObjectByName("still-mind")).toBeUndefined();
    expect(vi.mocked(THREE.TextureLoader.prototype.load).mock.calls).toHaveLength(count);
  } finally { player.dispose(); }
});
it("cannot leak stale tiers/pulses into a legacy world or one with no hero", () => {
  const w = atTier(3); advance(w); fx.onEvents([pulse()]);
  fx.update(makeWorld({ mode: "survival" }).world, 0, false);
  expect(fx.group.visible).toBe(false); expect(meshes().every(mesh => alpha(mesh) === 0)).toBe(true);
  w.heroes = []; fx.onEvents([pulse(11)]); fx.update(w, 0, false);
  expect(fx.group.visible).toBe(false);
});
it("disposes all meshes and the shared mote texture exactly once", () => {
  const materials = meshes().map(mesh => vi.spyOn(mesh.material, "dispose"));
  const geometries = meshes().map(mesh => vi.spyOn(mesh.geometry, "dispose"));
  const textures = [...new Set(meshes().map(mesh => mesh.material.uniforms.map!.value as THREE.Texture))]
    .map(map => vi.spyOn(map, "dispose"));
  expect(textures).toHaveLength(7);
  fx.dispose(); fx.dispose();
  for (const spy of [...materials, ...geometries, ...textures]) expect(spy).toHaveBeenCalledTimes(1);
  expect(fx.group.parent).toBeNull();
});
