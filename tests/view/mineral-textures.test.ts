import { Texture, TextureLoader, SRGBColorSpace, type WebGLRenderer } from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { retainBossLoader } from "../../src/view/boss-load";
import { gameImages } from "../../src/view/game-assets";
import { setTextureTier, sizePicture, textureTier } from "../../src/view/texture-budget";
import { uploadBehind } from "../../src/view/upload-behind";

const root = "/assets/immortality-cultivation/fx/";
const path = (id: string) => root + "third-party/ambientcg/" + id + "/" + id + "_2K-JPG_Color.jpg";
const rock = path("Rock030");
const scope = {} as typeof self;
const initial = textureTier();
let leave: () => void;
class Picture {
  height: number;
  close = vi.fn(() => { this.width = this.height = 0; });
  constructor(public width: number) { this.height = width; }
}
const decode = vi.fn(async (_blob: Blob, options: ImageBitmapOptions) => new Picture(options.resizeWidth!));
const read = vi.fn(async (_file: string) => new Response(new Blob(["test"], { type: "image/jpeg" })));
const transfer = vi.fn();

beforeEach(async () => {
  setTextureTier("high");
  leave = retainBossLoader();
  vi.stubGlobal("self", scope);
  await import("../../src/view/boss-load.worker");
  vi.stubGlobal("Worker", class {
    onmessage?: (event: MessageEvent) => void;
    postMessage(data: unknown) {
      scope.postMessage = ((result: unknown, options?: WindowPostMessageOptions) => {
        transfer(options?.transfer);
        this.onmessage?.(new MessageEvent("message", { data: result }));
      }) as typeof scope.postMessage;
      scope.onmessage!(new MessageEvent("message", { data }));
    }
    terminate() {}
  });
  vi.stubGlobal("fetch", read);
  vi.stubGlobal("ImageBitmap", Picture);
  vi.stubGlobal("createImageBitmap", decode);
});

afterEach(() => {
  leave();
  setTextureTier(initial);
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("decodes Rock030 once across both films and closes only after the last sampler", async () => {
  const [a, b] = await Promise.all([
    gameImages.loadAsync(rock.replace(root, root + "forge/vfx/../../")), gameImages.loadAsync(rock),
  ]);
  const c = await gameImages.loadAsync(rock), clone = c.clone();
  const pixels = a.image as Picture;
  expect(read).toHaveBeenCalledExactlyOnceWith(rock, { cache: "force-cache" });
  expect(decode).toHaveBeenCalledExactlyOnceWith(expect.any(Blob), {
    resizeWidth: 768, resizeHeight: 768, resizeQuality: "high",
    imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none",
  });
  expect(transfer).toHaveBeenCalledExactlyOnceWith([pixels]);
  expect(new Set([a, b, c, clone].map(t => t.source)).size).toBe(1);
  a.colorSpace = SRGBColorSpace;
  expect(b.colorSpace).not.toBe(a.colorSpace);
  a.dispose(); a.dispose(); b.dispose(); c.dispose();
  expect(clone.image.width).toBe(768);
  clone.dispose();
  expect(pixels.close).toHaveBeenCalledOnce();
  const fresh = await gameImages.loadAsync(rock);
  expect(fresh.image).not.toBe(pixels);
  expect(fresh.image.width).toBe(768);
  expect(decode).toHaveBeenCalledTimes(2);
  fresh.dispose();
});

it("keeps one decode in flight and freezes the size before the quality changes", async () => {
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  read.mockImplementationOnce(async () => { await gate; return new Response("first"); });
  const high = gameImages.loadAsync(path("Ground037"));
  setTextureTier("low");
  const low = gameImages.loadAsync(path("Ground037"));
  await vi.waitFor(() => expect(read).toHaveBeenCalledOnce());
  resume();
  const [a, b] = await Promise.all([high, low]);
  await sizePicture(a);
  expect(a.image.width).toBe(768);
  expect(b.image.width).toBe(256);
  expect(decode).toHaveBeenCalledTimes(2);
  a.dispose();
  expect(b.image.width).toBe(256);
  b.dispose();
});

it("returns a late load on exit without invalidating a live match or its re-upload", async () => {
  const controller = new AbortController(), initTexture = vi.fn();
  const gl = { initTexture } as unknown as WebGLRenderer;
  const closing = gameImages.loadAsync(rock).then(async t => {
    await uploadBehind(gl, t, undefined, controller.signal);
    t.dispose();
  });
  const live = gameImages.loadAsync(rock);
  controller.abort();
  await closing;
  expect(initTexture).not.toHaveBeenCalled();
  const t = await live;
  const pixels = t.image as Picture;
  await uploadBehind(gl, t);
  await uploadBehind({ initTexture } as unknown as WebGLRenderer, t);
  expect(initTexture).toHaveBeenCalledTimes(2);
  expect(pixels.width).toBe(768);
  expect(decode).toHaveBeenCalledOnce();
  t.dispose();
  expect(pixels.close).toHaveBeenCalledOnce();
});

it("recovers from worker failures, rejects wrong dimensions and leaves Ultra alone", async () => {
  const fallback = vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  read.mockResolvedValueOnce(new Response(null, { status: 404 }));
  const wrong = new Picture(2048);
  decode.mockResolvedValueOnce(wrong);
  const a = await gameImages.loadAsync(path("Moss001"));
  const b = await gameImages.loadAsync(path("Ground037"));
  expect(wrong.close).toHaveBeenCalledOnce();
  const c = await gameImages.loadAsync(rock);
  expect(c.image.width).toBe(768);
  setTextureTier("ultra");
  const d = await gameImages.loadAsync(rock);
  expect(fallback.mock.calls.map(args => args[0])).toEqual([path("Moss001"), path("Ground037"), rock]);
  expect(read).toHaveBeenCalledTimes(3);
  for (const t of [a, b, c, d]) t.dispose();
});
