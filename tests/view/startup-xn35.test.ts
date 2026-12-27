import * as THREE from "three";
import { warmTextures } from "../../src/view/warm-textures";
import { afterEach, expect, it, vi } from "vitest";
import { firstFrame, firstImages, firstModules } from "../../src/view/first-frame";
import { loadPixels } from "../../src/view/asset-cache";
import { bossWarmup } from "../../src/view/boss-warmup";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("covers the opening models, maps, HUD atlases, key sounds and battle chunks once", () => {
  const list = [...firstFrame, ...firstImages, ...firstModules];
  expect(new Set(list).size).toBe(list.length);
  expect(firstModules).toEqual(expect.arrayContaining(["main", "stage", "match-panels", "sword-fx-bridge", "hero-formation-view"]));
  const paths = [...firstFrame, ...firstImages].map(url => url.split("/").pop());
  expect(paths).toEqual(expect.arrayContaining([
    "hero.glb", "blight-wolf.glb", "hall-a.wav",
    ...[1, 2, 3, 4].map(k => "key-letter-" + k + ".ogg"),
    "slot-energy-v8medium-round-grey.atlas.png",
  ]));
  expect(list.join(" ")).not.toMatch(/taotie|xiangliu|boss|hero\/sword/);
});

it.each([true, false])("joins one warmup before the boss, early promotion %s", async early => {
  vi.useFakeTimers();
  const order: string[] = [];
  const load = vi.fn(async () => {
    await new Promise(resolve => setTimeout(resolve, 5));
    order.push("uploaded");
  });
  const job = bossWarmup(load, () => !early);
  job.schedule(); job.schedule();
  await vi.advanceTimersByTimeAsync(40);
  expect(load).toHaveBeenCalledTimes(early ? 0 : 1);
  const summoned = job.promote().then(() => order.push("boss"));
  void job.promote();
  await vi.advanceTimersByTimeAsync(100);
  await summoned;
  expect(order).toEqual(["uploaded", "boss"]);
  expect(load).toHaveBeenCalledOnce();
});

it("decodes one URL once across sampler variants and releases only after both dispose", async () => {
  const bitmap = { close: vi.fn() };
  const decode = vi.fn(async () => bitmap);
  vi.stubGlobal("createImageBitmap", decode);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => new Blob() })));
  let done!: () => void;
  const loaded = new Promise<void>(resolve => { done = resolve; });
  const first = loadPixels("atlas.png", () => {}, () => {});
  const second = loadPixels("atlas.png", done, () => {});
  await loaded;
  expect(first.image).toBe(second.image);
  expect(decode).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledOnce();
  first.dispose(); expect(bitmap.close).not.toHaveBeenCalled();
  second.dispose(); await Promise.resolve(); expect(bitmap.close).toHaveBeenCalledOnce();
});

it("keeps every Frost Lance atlas row in order including the partial final tile", async () => {
  class Atlas { width = 4096; height = 2304; }
  vi.stubGlobal("ImageBitmap", Atlas);
  const image = new Atlas();
  const texture = new THREE.Texture(image as ImageBitmap);
  texture.generateMipmaps = false;
  const full = Array.from({ length: image.height }, (_, i) => i);
  const uploaded: number[] = [];
  const gl = {
    capabilities: { maxTextureSize: 8192 }, properties: { has: () => false },
    initTexture: () => expect(texture.source.dataReady).toBe(false),
    copyTextureToTexture(src: THREE.Texture, dest: THREE.Texture, rect: THREE.Box2, origin: THREE.Vector2) {
      expect(src.image).toBe(image); expect(dest).toBe(texture);
      expect([rect.min.x, rect.max.x, origin.x]).toEqual([0, image.width, 0]);
      expect(origin.y).toBe(uploaded.length);
      uploaded.push(...full.slice(rect.min.y, rect.max.y));
    },
  } as unknown as THREE.WebGLRenderer;
  await warmTextures(gl, [texture]);
  expect(uploaded).toEqual(full);
  expect(texture.generateMipmaps).toBe(false);
});

it("keeps the boss gate closed until the shared warmup settles, including cancellation during teardown", async () => {
  let uploaded!: () => void;
  const load = vi.fn(() => new Promise<void>(resolve => { uploaded = resolve; }));
  const job = bossWarmup(load, () => true);
  const first = job.promote();
  job.cancel();
  expect(job.promote()).toBe(first);
  expect(job.settled).toBe(false);
  uploaded();
  await first;
  expect(job.settled).toBe(true);
  expect(load).toHaveBeenCalledOnce();
});

it("only redirects byte-identical shipped assets", async () => {
  const { readFile } = await import("node:fs/promises");
  const { identicalFiles, sharedFile } = await import("../../src/view/shared-files");
  const root = "/assets/immortality-cultivation/";
  for (const [original, target] of Object.entries(identicalFiles)) {
    const path = sharedFile(root + original);
    expect(path).toBe(root + target);
    expect(sharedFile(path)).toBe(path);
    expect((await readFile("public" + root + original)).equals(await readFile("public" + path)), original).toBe(true);
  }
});
