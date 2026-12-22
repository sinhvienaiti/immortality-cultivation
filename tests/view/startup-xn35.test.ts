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
    "hero.glb", "sword.glb", "blight-wolf.glb", "hall-a.wav",
    ...["sRGB", "normal", "ORM"].map(k => "sword." + k + ".uastc.ktx2"),
    ...[1, 2, 3, 4].map(k => "key-letter-" + k + ".ogg"),
    "slot-energy-v8medium-round-grey.atlas.png", "slot-energy-v8medium-square.atlas.png",
  ]));
  expect(list.join(" ")).not.toMatch(/taotie|xiangliu|boss/);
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
