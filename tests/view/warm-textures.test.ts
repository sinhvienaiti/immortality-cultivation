import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { warmTextures } from "../../src/view/warm-textures";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("shares one upload queue, decodes before upload and yields between costly resources", async () => {
  let now = 0, frames = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => { frames++; cb(now); }, 0));
  class Image { complete = true; naturalWidth = 1; decode = vi.fn(async () => {}); }
  vi.stubGlobal("HTMLImageElement", Image);
  const images = [new Image(), new Image()];
  const textures = images.map(image => new THREE.Texture(image as unknown as HTMLImageElement));
  const uploads: THREE.Texture[] = [], slices: number[] = [];
  const gl = { initTexture: (texture: THREE.Texture) => {
    expect((texture.image as Image).decode).toHaveBeenCalled();
    uploads.push(texture); slices.push(frames); now += 8;
  } } as unknown as THREE.WebGLRenderer;
  await Promise.all([warmTextures(gl, textures), warmTextures(gl, textures)]);
  expect(uploads).toEqual([...textures, ...textures]); expect(slices).toEqual([0, 1, 2, 3]);
});

it("retries failed uploads and lets the renderer handle version changes and disposed resources", async () => {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const init = vi.fn().mockImplementationOnce(() => { throw Error("upload failed"); });
  const gl = { initTexture: init } as unknown as THREE.WebGLRenderer;
  await expect(warmTextures(gl, [texture])).rejects.toThrow("upload failed");
  await warmTextures(gl, [texture]);
  await warmTextures(gl, [texture]);
  expect(init).toHaveBeenCalledTimes(3);
  texture.needsUpdate = true;
  await warmTextures(gl, [texture]);
  expect(init).toHaveBeenCalledTimes(4);
  texture.dispose(); await warmTextures(gl, [texture]);
  expect(init).toHaveBeenCalledTimes(5);
  const next = { initTexture: vi.fn() } as unknown as THREE.WebGLRenderer;
  await warmTextures(next, [texture]);
  expect(next.initTexture).toHaveBeenCalledOnce();
});

it("allocates one bitmap and copies contiguous rows before resolving, with mipmaps last", async () => {
  class Bitmap { width = 4096; height = 2305; }
  vi.stubGlobal("ImageBitmap", Bitmap);
  const texture = new THREE.Texture(new Bitmap() as ImageBitmap);
  const rows: number[][] = [];
  const initTexture = vi.fn(() => expect(texture.source.dataReady).toBe(false));
  const gl = {
    initTexture, properties: { has: () => false }, capabilities: { maxTextureSize: 8192 },
    copyTextureToTexture(src: THREE.Texture, dst: THREE.Texture, region: THREE.Box2, pos: THREE.Vector2) {
      expect(src).toBe(texture); expect(dst).toBe(texture);
      rows.push([region.min.y, region.max.y, pos.y, Number(dst.generateMipmaps)]);
    },
  } as unknown as THREE.WebGLRenderer;
  await warmTextures(gl, [texture, texture]);
  expect(initTexture).toHaveBeenCalledOnce();
  expect(rows).toEqual([[0,1024,0,0],[1024,2048,1024,0],[2048,2305,2048,1]]);
  expect(texture.source.dataReady).toBe(true);
  expect(texture.generateMipmaps).toBe(true);
});

it("uploads large pre-encoded blocks without a timer per image and keeps the frame budget", async () => {
  let now = 0, frames = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames++; callback(now); });
  const timer = vi.spyOn(globalThis, "setTimeout");
  const textures = [0, 1].map(() => new THREE.CompressedTexture(
    [{ data: new Uint8Array(16), width: 2048, height: 2048 }], 2048, 2048,
    THREE.RGBA_ASTC_4x4_Format,
  ));
  const slices: number[] = [];
  const gl = { initTexture: () => { slices.push(frames); now += 7; } } as unknown as THREE.WebGLRenderer;
  await warmTextures(gl, textures);
  expect(timer).not.toHaveBeenCalled();
  expect(slices).toEqual([0, 1]);
});

it("invalidates a bitmap interrupted by context loss and retries the whole queue on re-entry", async () => {
  class Bitmap { width = 4096; height = 2304; }
  vi.stubGlobal("ImageBitmap", Bitmap);
  const map = new THREE.Texture(new Bitmap() as ImageBitmap);
  const tail = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  let lost = false, interrupt = true;
  const rows: number[] = [], initTexture = vi.fn();
  const gl = {
    properties: { has: () => false }, capabilities: { maxTextureSize: 8192 },
    getContext: () => ({ isContextLost: () => lost }), initTexture,
    copyTextureToTexture(_src: THREE.Texture, _dst: THREE.Texture, region: THREE.Box2) {
      rows.push(region.min.y);
      if (interrupt) lost = true;
    },
  } as unknown as THREE.WebGLRenderer;
  const version = map.version;
  await warmTextures(gl, [map, tail]);
  expect(rows).toEqual([0]);
  expect(initTexture).toHaveBeenCalledExactlyOnceWith(map);
  expect(map.version).toBeGreaterThan(version);
  expect(map.generateMipmaps).toBe(true);
  expect(map.source.dataReady).toBe(true);
  lost = interrupt = false;
  await warmTextures(gl, [map, tail]);
  expect(rows).toEqual([0, 0, 1024, 2048]);
  expect(initTexture.mock.calls.map(([t]) => t)).toEqual([map, map, tail]);
});
