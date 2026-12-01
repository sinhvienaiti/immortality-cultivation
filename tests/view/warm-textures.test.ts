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
