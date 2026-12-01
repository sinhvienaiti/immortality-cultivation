import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { BOSS_ASSETS } from "../../src/content/boss-assets";
import { loadBossModel } from "../../src/view/boss-model";
import { taotieCauldron } from "../../src/view/taotie-cauldron";
import type { CrowdInstance } from "../../src/view/crowd";

const root = resolve(import.meta.dirname, "../..");
/** Decode the real GLB skeleton/geometry/clips on CPU; image decode and GPU compilation need the browser. */
async function cpuLoad(url: string): Promise<GLTF> {
  const data = await readFile(resolve(root, "public", url.slice(1)));
  const loader = new GLTFLoader();
  loader.register(() => ({ name: "cpu-test-textures", loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return loader.parseAsync(Uint8Array.from(data).buffer, "");
}

describe("actual boss GLBs (CPU integration; not visual acceptance)", () => {
  for (const def of Object.values(BOSS_ASSETS)) {
    const missing = [def.url, ...(def.extraUrls ?? [])].some((url) => !existsSync(resolve(root, "public", url.slice(1))));
    it.skipIf(missing)(def.id + " loads, poses and disposes" + (missing ? " (CI media absent; run copy-boss-assets.mjs)" : ""), async () => {
      const model = await loadBossModel(def.id, 2500, cpuLoad);
      const scene = new THREE.Group(); scene.add(model.root);
      expect(model.root.visible).toBe(false);
      expect(model.heightM).toBe(2.5 * def.scale);
      const instance: CrowdInstance = { x: 0, y: 0, z: -10, heading: 0.2, size: 1, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0 };
      model.pose(instance, 1 / 60, 0);
      expect(model.root.visible).toBe(true);
      if (def.id === "taotie") {
        const cauldron = taotieCauldron(model.root);
        expect(cauldron.getAttribute("position").count).toBeGreaterThan(100);
        expect(cauldron.getAttribute("position").count).toBeLessThan(134279 * 3 / 2);
        expect(cauldron.getAttribute("skinIndex")).toBeUndefined();
        expect(cauldron.getAttribute("uv")).toBeDefined();
        expect(cauldron.boundingBox!.max.x - cauldron.boundingBox!.min.x).toBeCloseTo(2.8, 4);
        expect(model.root.getObjectByName("FX_MOUTH")).toBeDefined();
        expect(model.root.getObjectByName("FX_CAULDRON")).toBeDefined();
        cauldron.dispose();
      }
      if (def.id === "ninetails") {
        const mount = model.root.getObjectByName("tail_1")!.children.find((c) => (c as THREE.Group).isGroup)!;
        expect(mount.children).toHaveLength(9);
        const geometry = new Set<THREE.BufferGeometry>();
        mount.traverse((o) => { if ((o as THREE.Mesh).isMesh) geometry.add((o as THREE.Mesh).geometry); });
        expect(geometry.size).toBe(1);
      }
      const vertices = new Map<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, number[]>();
      model.root.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const a = (o as THREE.Mesh).geometry.getAttribute("position");
        vertices.set(a, [a.getX(0), a.getY(0), a.getZ(0)]);
      });
      model.attack(1);
      for (let i = 0; i < 90; i += 1) { instance.z += 0.01; model.pose(instance, 1 / 60, 0.6); }
      for (const [a, first] of vertices) expect([a.getX(0), a.getY(0), a.getZ(0)]).toEqual(first);
      model.root.updateMatrixWorld(true);
      model.root.traverse((o) => expect(o.matrixWorld.elements.every(Number.isFinite)).toBe(true));
      model.dispose();
      expect(scene.children).toHaveLength(0);
    });
  }

  it.skipIf(!existsSync(resolve(root, "public", BOSS_ASSETS.chiyou.url.slice(1))))("aligns Chiyou's actual ground-pound hand minimum with a two-second telegraph", async () => {
    const gltf = await cpuLoad(BOSS_ASSETS.chiyou.url);
    const clip = gltf.animations.find((a) => a.name === "Attack_Ground_Pound")!;
    const sampler = new THREE.AnimationMixer(gltf.scene);
    const action = sampler.clipAction(clip).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true; action.play();
    let minimum = Infinity;
    const p = new THREE.Vector3();
    for (let i = 0; i <= 120; i += 1) {
      sampler.setTime(clip.duration * i / 120);
      gltf.scene.updateMatrixWorld(true);
      minimum = Math.min(minimum, gltf.scene.getObjectByName("hand_r")!.getWorldPosition(p).y);
    }
    sampler.stopAllAction(); sampler.uncacheRoot(gltf.scene);
    // Use a fresh loaded rig for the actual game animator; a previously sampled pose is not a rest pose.
    const model = await loadBossModel("chiyou", 4000 / BOSS_ASSETS.chiyou.scale, cpuLoad);
    model.animator.attack(2);
    for (let i = 0; i < 120; i += 1) model.animator.update(1 / 60);
    model.root.updateMatrixWorld(true);
    expect(model.root.getObjectByName("hand_r")!.getWorldPosition(p).y).toBeCloseTo(minimum, 3);
    expect(model.animator.attackRate).toBeGreaterThanOrEqual(0.7);
    expect(model.animator.attackRate).toBeLessThanOrEqual(1.4);
    model.dispose();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
    });
  });
});
