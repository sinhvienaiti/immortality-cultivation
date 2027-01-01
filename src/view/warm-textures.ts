import { sizePicture, releasePicture, textureTier, textureLimit } from "./texture-budget";
import * as THREE from "three";
import { uploadSpread } from "./xiangliu-fx/preload";

const queues = new WeakMap<THREE.WebGLRenderer, Promise<unknown>>();

/** One GPU upload queue across concurrently loading boss, skill and formation presenters. */
export function queueGpuWarmup<T>(gl: THREE.WebGLRenderer, task: () => Promise<T>): Promise<T> {
  const loading = (queues.get(gl) ?? Promise.resolve()).catch(() => {}).then(task);
  queues.set(gl, loading);
  return loading;
}

// Start decode while previous uploads and shader work are in flight.
const decoded = new WeakMap<HTMLImageElement, Promise<void>>();
function decode(image: HTMLImageElement): Promise<void> {
  const existing = decoded.get(image);
  if (existing) return existing;
  const job = image.decode().catch(() => { decoded.delete(image); });
  decoded.set(image, job);
  return job;
}

export function warmTextures(gl: THREE.WebGLRenderer, textures: Iterable<THREE.Texture>, resume?: (completed: number) => Promise<void>, signal?: AbortSignal): Promise<void> {
  const batch = [...textures];
  for (const { image } of batch) {
    if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0 &&
        Math.max(image.width, image.height) <= textureLimit(textureTier())) void decode(image);
  }
  const frame = (): Promise<void> => new Promise(resolve => {
    if (typeof requestAnimationFrame === "undefined") setTimeout(resolve, 0);
    else requestAnimationFrame(() => resolve());
  });
  return queueGpuWarmup(gl, async () => {
    await uploadSpread(batch, async texture => {
      if (signal?.aborted || !texture.image || gl.getContext?.()?.isContextLost?.()) return;
      await sizePicture(texture);
      const image: unknown = texture.image;
      if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0) {
        await decode(image);
      }
      // Decode can resume in the same task as other loader completions. Give
      // large, indivisible WebGL uploads a fresh task and the entire slice.
      const size = image as { width?: number; height?: number };
      // KTX2 already has GPU-ready blocks. uploadSpread still enforces its slice
      // budget, including uploads delayed by driver work.
      if (!texture.mipmaps?.length && (size.width ?? 0) * (size.height ?? 0) >= 2048 * 2048) {
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
      if (signal?.aborted || gl.getContext?.()?.isContextLost?.()) return;
      if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap &&
          image.width * image.height >= 4096 * 2048 && texture.source.dataReady &&
          Math.max(image.width, image.height) <= gl.capabilities.maxTextureSize &&
          !texture.mipmaps?.length && !gl.properties.has(texture)) {
        // Allocate Three's normal immutable storage first. ImageBitmap already
        // owns orientation/premultiplication, so rows map directly to GPU rows.
        texture.source.dataReady = false;
        try { gl.initTexture(texture); } finally { texture.source.dataReady = true; }
        const region = new THREE.Box2(), dest = new THREE.Vector2();
        const mipmaps = texture.generateMipmaps;
        for (let y = 0; y < image.height; y += 1024) {
          await new Promise<void>(resolve => setTimeout(resolve, 0));
          if (signal?.aborted || gl.getContext?.()?.isContextLost?.()) {
            // initTexture already recorded this version with empty storage.
            texture.needsUpdate = true;
            return;
          }
          const end = Math.min(image.height, y + 1024);
          region.min.set(0, y); region.max.set(image.width, end);
          texture.generateMipmaps = mipmaps && end === image.height;
          try { gl.copyTextureToTexture(texture, texture, region, dest.set(0, y)); }
          finally { texture.generateMipmaps = mipmaps; }
        }
      } else gl.initTexture(texture);
      releasePicture(texture, gl);
    }, resume ?? frame);
  });
}
