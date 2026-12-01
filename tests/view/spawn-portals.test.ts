import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { SimEvent } from "../../src/content/types";
import type { FrameInfo } from "../../src/app/contracts";
import { SPAWN_PORTAL, createSpawnPortals } from "../../src/view/spawn-portals";
import { makeWorld } from "../sim/combat-fixture";

const event = (count = 2): Extract<SimEvent, { type: "spawn-portal" }> => ({ type: "spawn-portal", tick: 100, atTick: 148, x: 1, z: -10, count, species: "thach-thu", points: Array.from({ length: count }, (_, i) => ({ x: 1 + i * .3, z: -10 })) });

describe("spawn portals", () => {
  it("prepares survival warnings before wave one without showing or allocating a portal", () => {
    const { world } = makeWorld({ mode: "survival" });
    const loader = vi.fn(() => new THREE.Texture());
    const view = createSpawnPortals(new THREE.Group(), loader);
    view.frame(world, { alpha: 0 } as FrameInfo);
    expect(loader).toHaveBeenCalledExactlyOnceWith(SPAWN_PORTAL.texture);
    expect(view.active).toBe(0);
    expect(view.group.children.every(mesh => !mesh.visible)).toBe(true);
    view.onEvents([event()], world);
    expect(loader).toHaveBeenCalledTimes(1);
    view.dispose();
  });

  it("loads only the existing sigil, reuses at most 24 quads and keeps tint channels ≤ 0.9", () => {
    const { world } = makeWorld({ mode: "survival" });
    const texture = new THREE.Texture(), loader = vi.fn(() => texture);
    const view = createSpawnPortals(new THREE.Group(), loader);
    expect(loader).not.toHaveBeenCalled();
    view.onEvents([event(40)], world);
    view.update(110);
    expect(loader).toHaveBeenCalledExactlyOnceWith("/assets/immortality-cultivation/fx/presence-kit/sigil-formation.png");
    expect(view.group.children).toHaveLength(SPAWN_PORTAL.capacity);
    expect(view.active).toBe(24);
    const meshes = view.group.children as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
    const geometry = meshes[0]!.geometry;
    for (const mesh of meshes) {
      expect(mesh.geometry).toBe(geometry);
      expect(mesh.material.map).toBe(texture);
      for (const channel of mesh.material.color.toArray()) expect(channel).toBeLessThanOrEqual(.9);
      expect(mesh.position.y).toBeCloseTo(.055);
    }
    const ids = meshes.map(mesh => [mesh.uuid, mesh.material.uuid, mesh.geometry.uuid]);
    const poolChildren = view.group.children;
    for (let i = 0; i < 600; i += 1) view.update(100 + i / 10, .5);
    expect(view.group.children).toBe(poolChildren);
    expect(meshes.map(mesh => [mesh.uuid, mesh.material.uuid, mesh.geometry.uuid])).toEqual(ids);
    expect(loader).toHaveBeenCalledTimes(1);
    view.onEvents([event(40)], world);
    expect(view.group.children).toHaveLength(24);
    expect(loader).toHaveBeenCalledTimes(1);
    const disposeTexture = vi.spyOn(texture, "dispose"), disposeGeometry = vi.spyOn(geometry, "dispose");
    view.dispose();
    expect(disposeTexture).toHaveBeenCalledTimes(1);
    expect(disposeGeometry).toHaveBeenCalledTimes(1);
  });

  it("fades in over 0.15 s, peaks at atTick and fades out over 0.3 s", () => {
    const { world } = makeWorld({ mode: "survival" });
    const view = createSpawnPortals(new THREE.Group(), () => new THREE.Texture());
    view.onEvents([event(1)], world);
    const mesh = view.group.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    expect(mesh.position.x).toBe(1);
    expect(mesh.position.z).toBe(-10);
    expect(mesh.geometry.getAttribute("position").getY(0)).toBeCloseTo(0);
    expect(mesh.geometry.parameters.width).toBe(2.4);
    view.update(100); expect(mesh.material.opacity).toBe(0);
    view.update(104.5); const halfIn = mesh.material.opacity;
    expect(halfIn).toBeGreaterThan(0); expect(halfIn).toBeLessThan(.45);
    view.update(109); expect(mesh.material.opacity).toBeGreaterThanOrEqual(.45);
    expect(mesh.rotation.y).toBeGreaterThan(0);
    view.update(148); expect(mesh.material.opacity).toBeCloseTo(.9);
    view.update(157); expect(mesh.material.opacity).toBeCloseTo(.45);
    view.update(166); expect(mesh.visible).toBe(false); expect(view.active).toBe(0);
    view.onEvents([{ ...event(1), tick: 200, atTick: 248 }], world);
    view.update(209); expect(view.active).toBe(1);
    expect(view.group.children[0]).toBe(mesh);
    view.dispose();
  });

  it("does not create warnings or load images for legacy heart worlds", () => {
    const { world } = makeWorld();
    const loader = vi.fn(() => new THREE.Texture());
    const view = createSpawnPortals(new THREE.Group(), loader);
    view.onEvents([event()], world); view.update(120);
    expect(view.active).toBe(0);
    expect(loader).not.toHaveBeenCalled();
    view.dispose();
  });
});
