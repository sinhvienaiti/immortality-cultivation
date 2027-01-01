import type { WebGLRenderer } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { DamageAtlas } from "../../src/view/damage-atlas";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(decode: () => Promise<void>) {
  vi.useFakeTimers();
  const images: { src: string }[] = [];
  vi.stubGlobal("Image", class {
    src = "";
    decode() {
      images.push(this);
      return decode();
    }
  });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const gl = { initTexture: vi.fn(), compileAsync: vi.fn() };
  const atlas = new DamageAtlas();
  const done = vi.fn(), failed = vi.fn();
  void atlas.warm(gl as unknown as WebGLRenderer).then(done, failed);
  return { atlas, images, gl, warn, done, failed };
}

const broken = () => Promise.reject(new Error("decode failed"));

it("waits 1 s then 3 s for fresh images before warming the texture", async () => {
  let attempts = 0;
  const { atlas, images, gl, warn, done, failed } = fixture(() => ++attempts === 3 ? Promise.resolve() : broken());
  await vi.advanceTimersByTimeAsync(999);
  expect(images).toHaveLength(1);
  expect(failed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(images).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(2999);
  expect(images).toHaveLength(2);
  expect(done).not.toHaveBeenCalled();
  expect(gl.initTexture).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(new Set(images).size).toBe(3);
  expect(images.every((image) => image.src && image.src === images[0]!.src)).toBe(true);
  expect(gl.initTexture).toHaveBeenCalledTimes(1);
  expect(gl.compileAsync).toHaveBeenCalledTimes(1);
  expect(done).toHaveBeenCalledTimes(1);
  expect(warn).not.toHaveBeenCalled();
  atlas.dispose();
});

it("warns once and resolves without a texture after the third failure", async () => {
  const { atlas, images, gl, warn, done, failed } = fixture(broken);
  await vi.advanceTimersByTimeAsync(3999);
  expect(warn).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10000);
  expect(images).toHaveLength(3);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(done).toHaveBeenCalledTimes(1);
  expect(failed).not.toHaveBeenCalled();
  expect(gl.initTexture).not.toHaveBeenCalled();
  atlas.dispose();
});

it.each([500, 2000])("cancels the pending retry and releases warm on disposal at %i ms", async (ms) => {
  const { atlas, images, warn, done, failed } = fixture(broken);
  await vi.advanceTimersByTimeAsync(ms);
  expect(vi.getTimerCount()).toBe(1);
  atlas.dispose();
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toHaveBeenCalledTimes(1);
  expect(failed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(5000);
  expect(images).toHaveLength(ms < 1000 ? 1 : 2);
  expect(warn).not.toHaveBeenCalled();
});

it("releases warm even if the match ends mid-decode", async () => {
  let finish!: () => void;
  const { atlas, gl, warn, done, failed } = fixture(() => new Promise<void>((resolve) => { finish = resolve; }));
  atlas.dispose();
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toHaveBeenCalledTimes(1);
  finish();
  await vi.advanceTimersByTimeAsync(5000);
  expect(failed).not.toHaveBeenCalled();
  expect(gl.initTexture).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});
