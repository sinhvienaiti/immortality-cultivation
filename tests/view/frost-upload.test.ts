import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { FlakeBatch, ShellBatch, SpriteBatch } from "../../src/view/skills/frost-rain-parts";

afterEach(() => vi.restoreAllMocks());

it("uploads only live frost instances, skips empty pools and refills without stale particles", () => {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, onLoad) => {
    const texture = new THREE.Texture(); queueMicrotask(() => onLoad?.(texture)); return texture;
  });
  const parent = new THREE.Group();
  const sprites = new SpriteBatch(parent, "upload-test-sprite", 8, 1, true);
  const flakes = new FlakeBatch(parent, "upload-test-flake", 8, 4, 4);
  const shells = new ShellBatch(parent, "upload-test-shell", "upload-test-mask", 8);
  const pools = [sprites, flakes, shells];
  const add = (): void => {
    sprites.add(1, 2, 3, 4, 5, 6, 0.5, 0.25);
    flakes.add(1, 2, 3, 4, 5, 6, 7, 0.5, 0.25, 0.75);
    shells.add(1, 2, 3, 4, 5, 0.5, 0.25);
  };
  try {
    for (const pool of pools) pool.begin();
    add();
    for (const pool of pools) {
      pool.commit();
      expect(pool.mesh.count).toBe(1);
      const attributes = Object.entries(pool.mesh.geometry.attributes).filter(([name]) => name.startsWith("i")).map(([, value]) => value as THREE.BufferAttribute);
      for (const attr of attributes) {
        expect(attr.updateRanges).toEqual([{ start: 0, count: attr.itemSize }]);
      }
      const versions = attributes.map(attr => attr.version);
      pool.begin(); pool.commit();
      expect(attributes.map(attr => attr.version)).toEqual(versions);
      expect(pool.mesh.count).toBe(0); expect(pool.mesh.visible).toBe(false);
    }
    for (const pool of pools) pool.begin();
    add(); add();
    for (const pool of pools) {
      pool.commit();
      expect(pool.mesh.count).toBe(2); expect(pool.mesh.visible).toBe(true);
      for (const [name, value] of Object.entries(pool.mesh.geometry.attributes)) {
        if (!name.startsWith("i")) continue;
        const attr = value as THREE.BufferAttribute;
        expect(attr.updateRanges).toEqual([{ start: 0, count: 2 * attr.itemSize }]);
        expect(Array.from(attr.array.slice(0, attr.itemSize))).toEqual(Array.from(attr.array.slice(attr.itemSize, 2 * attr.itemSize)));
      }
    }
  } finally {
    for (const pool of pools) { pool.mesh.geometry.dispose(); (pool.mesh.material as THREE.Material).dispose(); }
  }
});
