import { BufferAttribute, PerspectiveCamera, StreamDrawUsage, Texture } from "three";
import { RibbonPool } from "../../src/view/skills/fxkit";
import { expect, it } from "vitest";
import { uploadLivePrefix } from "../../src/view/buffer-upload";

it("keeps buffer capacity and reuses its range across renderer clears", () => {
  const array = new Float32Array(64), a = new BufferAttribute(array, 4);
  uploadLivePrefix(a, 3);
  const range = a.updateRanges[0];
  expect(range).toEqual({ start: 0, count: 12 });
  a.clearUpdateRanges(); // WebGLAttributes clears after submission.
  uploadLivePrefix(a, 10);
  expect(a.updateRanges[0]).toBe(range);
  expect(range?.count).toBe(40);
  expect(a.array).toBe(array);
  expect(a.count).toBe(16);
});

it("uploads the latest live values after shrinking, hiding and growing again", () => {
  const a = new BufferAttribute(new Float32Array(32), 4), gpu = new Float32Array(32);
  for (const items of [6, 2, 0, 8, 1]) {
    a.array.fill(items);
    const version = a.version;
    uploadLivePrefix(a, items);
    if (!items) { expect(a.version).toBe(version); continue; }
    expect(a.version).toBe(version + 1);
    const { start, count } = a.updateRanges[0]!;
    gpu.set(a.array.subarray(start, start + count), start);
    expect(Array.from(gpu.slice(0, items * 4))).toEqual(Array(items * 4).fill(items));
    expect(count).toBe(items * 4);
    a.clearUpdateRanges();
  }
});

it("replaces a pending larger range with the latest packed draw", () => {
  const a = new BufferAttribute(new Float32Array(64), 16);
  uploadLivePrefix(a, 4);
  uploadLivePrefix(a, 1);
  expect(a.updateRanges).toEqual([{ start: 0, count: 16 }]);
});

it("preallocates streamed ribbon attributes and keeps their identities while moving", () => {
  const pool = new RibbonPool(4, 8, new Texture()), camera = new PerspectiveCamera();
  camera.position.set(0, 5, 8); camera.updateMatrixWorld();
  const attributes = Object.values(pool.mesh.geometry.attributes) as BufferAttribute[];
  const arrays = attributes.map(a => a.array);
  for (const a of attributes) expect(a.usage).toBe(StreamDrawUsage);
  pool.start(0, 0, 1, 0, .16, 1, 1, 1, 1, .01);
  for (let i = 1; i <= 3; i++) {
    pool.push(0, i * .4, 1, 0); pool.update(1 / 60, camera);
    for (const [k, a] of attributes.entries()) {
      expect(a.array).toBe(arrays[k]);
      expect(a.updateRanges).toEqual([{ start: 0, count: 16 * a.itemSize }]);
      a.clearUpdateRanges();
    }
  }
  pool.mesh.geometry.dispose(); (pool.mesh.material as import("three").Material).dispose();
});
