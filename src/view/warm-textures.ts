import type * as THREE from "three";
import { uploadSpread } from "./xiangliu-fx/preload";

const queues = new WeakMap<THREE.WebGLRenderer, Promise<unknown>>();

/** One GPU upload queue across concurrently loading boss, skill and formation presenters. */
export function queueGpuWarmup<T>(gl: THREE.WebGLRenderer, task: () => Promise<T>): Promise<T> {
  const loading = (queues.get(gl) ?? Promise.resolve()).catch(() => {}).then(task);
  queues.set(gl, loading);
  return loading;
}

export function warmTextures(gl: THREE.WebGLRenderer, textures: Iterable<THREE.Texture>): Promise<void> {
  const batch = [...textures];
  const frame = (): Promise<void> => new Promise(resolve => {
    if (typeof requestAnimationFrame === "undefined") setTimeout(resolve, 0);
    else requestAnimationFrame(() => resolve());
  });
  return queueGpuWarmup(gl, async () => {
    await uploadSpread(batch, async texture => {
      if (!texture.image) return;
      const image: unknown = texture.image;
      if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0) {
        await image.decode().catch(() => undefined);
      }
      gl.initTexture(texture);
    }, frame);
  });
}
