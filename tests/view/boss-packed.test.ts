import type { Mesh, MeshStandardMaterial } from "three";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { loadModelBehind, retainBossLoader } from "../../src/view/boss-load";

const scope = { URL } as typeof self;
beforeAll(async () => {
  vi.stubGlobal("self", scope);
  await import("../../src/view/boss-load.worker");
});
afterEach(() => vi.unstubAllGlobals());

function fixture(material: object = { normalTexture: { index: 0 } }) {
  const url = "https://game.test/assets/beasts/kings/boss.glb";
  const uri = (digit: string) => "../../model-buffers/" + digit.repeat(64) + ".bin";
  const text = JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [material, { normalTexture: { index: 0 } }], textures: [{ source: 0 }],
    images: [{ bufferView: 0, mimeType: "image/png" }],
    accessors: [{ bufferView: 1, componentType: 5126, count: 3, type: "VEC3", min: [0,0,0], max: [1,1,0] }],
    bufferViews: [{ buffer: 1, byteLength: 3 }, { buffer: 0, byteOffset: 4, byteLength: 36 }],
    buffers: [{ uri: uri("a"), byteLength: 40 }, { uri: uri("b"), byteLength: 4 }],
  });
  const file = new ArrayBuffer(20 + Math.ceil(text.length / 4) * 4);
  [0x46546c67, 2, file.byteLength, file.byteLength - 20, 0x4e4f534a].forEach((n, i) => new DataView(file).setUint32(i*4, n, true));
  new Uint8Array(file, 20).set(new TextEncoder().encode(text.padEnd(file.byteLength - 20)));
  const position = [0,0,0, 1,0,0, 0,1,0];
  const files = new Map<string, ArrayBuffer>([[url, file],
    [new URL(uri("a"), url).href, new Float32Array([99, ...position]).buffer],
    [new URL(uri("b"), url).href, new Uint8Array([1,2,3,0]).buffer]]);
  const reads: string[] = [], close = vi.fn();
  vi.stubGlobal("ProgressEvent", Event);
  const native = fetch;
  vi.stubGlobal("fetch", async (request: Request | string) => {
    const key = String(request instanceof Request ? request.url : request);
    if (key.startsWith("blob:")) return native(key);
    reads.push(key);
    return files.has(key) ? new Response(files.get(key)) : new Response(null, { status: 404 });
  });
  vi.stubGlobal("createImageBitmap", async (source: Blob, options: ImageBitmapOptions) => {
    if (options.resizeWidth) return { width: options.resizeWidth, height: options.resizeHeight };
    expect([...new Uint8Array(await source.arrayBuffer())]).toEqual([1,2,3]);
    return { width: 1024, height: 512, close };
  });
  vi.stubGlobal("self", scope);
  const transfers: number[][] = [];
  vi.stubGlobal("Worker", class {
    onmessage?: (event: MessageEvent) => void;
    postMessage(data: unknown) {
      const reply = (value: unknown, options?: WindowPostMessageOptions) => {
        transfers.push((options?.transfer ?? []).filter(t => t instanceof ArrayBuffer).map(t => t.byteLength));
        this.onmessage?.(new MessageEvent("message", { data: value }));
      };
      self.postMessage = reply as typeof self.postMessage;
      self.onmessage!(new MessageEvent("message", { data }));
    }
    terminate() {}
  });
  return { url, files, reads, transfers, position, close, image: new URL(uri("b"), url).href };
}

it("reads a packed boss once in the worker and hands Three the geometry and resized map", async () => {
  const { url, files, reads, transfers, position, close } = fixture();
  const release = retainBossLoader();
  try {
    const gltf = await loadModelBehind(url, { maxSize: 256 });
    expect(reads.sort()).toEqual([...files.keys()].sort());
    expect(transfers).toEqual([[files.get(url)!.byteLength, 40]]);
    const mesh = gltf.scene.children[0] as Mesh;
    expect([...mesh.geometry.getAttribute("position").array]).toEqual(position);
    expect((mesh.material as MeshStandardMaterial).normalMap?.image).toMatchObject({ width: 256, height: 128 });
    expect(close).toHaveBeenCalledOnce();
  } finally { release(); }
});

it("rejects a short image buffer before decode and can retry on the same worker", async () => {
  const { url, files, image, reads } = fixture();
  const release = retainBossLoader();
  try {
    const original = files.get(image)!;
    files.set(image, original.slice(0, 2));
    await expect(loadModelBehind(url)).rejects.toThrow("Wrong size");
    expect(reads.sort()).toEqual([...files.keys()].sort());
    files.set(image, original);
    const model = await loadModelBehind(url);
    expect(model.scene.children).toHaveLength(1);
  } finally { release(); }
});

it("uses the page if the browser refuses to construct a worker", async () => {
  const { url, files, reads } = fixture();
  vi.stubGlobal("Worker", class { constructor() { throw new Error("blocked"); } });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const model = await loadModelBehind(url);
    expect(model.scene.children).toHaveLength(1);
    expect(reads.sort()).toEqual([...files.keys()].sort());
  } finally { warn.mockRestore(); }
});

it.each([
  ["normalMap", { normalTexture: { index: 0 } }],
  ["map", { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
  ["roughnessMap", { pbrMetallicRoughness: { metallicRoughnessTexture: { index: 0 } } }],
] as const)("rejects a missing %s on the page and retries the same URL", async (slot, material) => {
  const { url, files, image, reads } = fixture(material);
  vi.stubGlobal("Worker", undefined);
  const original = files.get(image)!;
  files.delete(image);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(loadModelBehind(url).then(() => "accepted")).rejects.toThrow(slot);
    expect(reads).toHaveLength(3);
    files.set(image, original);
    reads.length = 0;
    const gltf = await loadModelBehind(url);
    const m = (gltf.scene.children[0] as Mesh).material as MeshStandardMaterial;
    expect(m[slot]?.image.width).toBe(1024);
    if (slot === "roughnessMap") expect(m.metalnessMap).toBe(m.roughnessMap);
    expect(reads.sort()).toEqual([...files.keys()].sort());
  } finally { log.mockRestore(); }
});

it("does not require an image referenced only by an unused material on the page", async () => {
  const { url, files, image, reads } = fixture({});
  vi.stubGlobal("Worker", undefined);
  files.delete(image);
  const gltf = await loadModelBehind(url);
  const mesh = gltf.scene.children[0] as Mesh;
  expect((mesh.material as MeshStandardMaterial).normalMap).toBeNull();
  expect(reads.sort()).toEqual([...files.keys()].sort());
});

it("rejects if both worker and page fail to decode a required map", async () => {
  const { url, reads } = fixture();
  const release = retainBossLoader();
  vi.stubGlobal("createImageBitmap", async () => { throw Error("decode"); });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await expect(loadModelBehind(url).then(() => "accepted")).rejects.toThrow("normalMap");
    expect(reads).toHaveLength(6);
  } finally { release(); warn.mockRestore(); log.mockRestore(); }
});
