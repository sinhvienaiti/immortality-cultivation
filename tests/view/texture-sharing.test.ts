import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { disposeTree } from "../../src/view/dispose-tree";
import { gameImages, sharePixels } from "../../src/view/game-assets";
import { modelHashes } from "../../src/view/texture-hashes";

it("one decoded crack across URLs, independent sampler lifetimes", async () => {
  const load = vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
  try {
    const [a,b] = await Promise.all(["forge", "sword-array-v3"].map(dir =>
      gameImages.loadAsync("/assets/immortality-cultivation/fx/"+dir+"/vfx/flying-sword-v3/recolor/crack-a.v1-white.png")));
    expect(load).toHaveBeenCalledTimes(1);
    expect(a).not.toBe(b);
    expect(a!.source).toBe(b!.source);
    const release = vi.spyOn(b!, "dispose");
    const mesh = (map: THREE.Texture) => new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({ map }));
    disposeTree([mesh(a!)]);
    expect(release).not.toHaveBeenCalled();
    disposeTree([mesh(b!)]);
    expect(release).toHaveBeenCalledTimes(1);
  } finally { load.mockRestore(); }
});
it("shares platinum pixels across geometry variants, never across formats", () => {
  const pairs = Object.entries(modelHashes).filter(([path]) => path.includes("platinum."));
  expect(pairs.length).toBeGreaterThanOrEqual(5);
  const sources = pairs.map(([,hashes]) => {
    const map = new THREE.Texture();
    sharePixels(map, hashes.map!);
    return map.source;
  });
  expect(new Set(sources).size).toBe(1);
  const other = new THREE.Texture();
  other.format = THREE.RGFormat;
  sharePixels(other, pairs[0]![1].map!);
  expect(other.source).not.toBe(sources[0]);
});

it("shares mip data as well as the source for compressed clones", () => {
  const a = new THREE.CompressedTexture([{data: new Uint8Array(16), width: 4, height: 4}], 4, 4);
  const b = a.clone();
  b.source = new THREE.Source(a.image);
  sharePixels(a, "compressed");
  sharePixels(b, "compressed");
  expect(a.source).toBe(b.source);
  expect(a.mipmaps).toBe(b.mipmaps);
});
