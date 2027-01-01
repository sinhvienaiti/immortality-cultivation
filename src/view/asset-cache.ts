import { recoverable, sizePicture } from "./texture-budget";
import { transferFile } from "./shared-files";
import * as THREE from "three";

const bitmaps = new Map<string, { refs: number; job: Promise<ImageBitmap> }>();
/** Samplers may differ. Share only the decoded, upright WebGL pixels. */
export function loadPixels(url: string, ready: () => void, failed: () => void): THREE.Texture {
  if (typeof createImageBitmap !== "function") return new THREE.TextureLoader().load(url, ready, undefined, failed);
  url = transferFile(url);
  const texture = new THREE.Texture();
  texture.name = url;
  const manager = THREE.DefaultLoadingManager;
  // A new match may join an older decode or start another for the same URL.
  // Track each sampler independently while still sharing the pixels.
  const ticket = url + "#" + texture.uuid;
  manager.itemStart(ticket);
  let entry = bitmaps.get(url);
  if (!entry) {
    // The typing strip also paints this glint through HTML and CSS. Join that
    // anonymous image request, retaining a separate, flipped bitmap for WebGL.
    const pixels = url.endsWith("/ui/typing-fx/glint.png")
      ? new THREE.ImageLoader().loadAsync(url)
      : fetch(url).then(response => {
          if (!response.ok) throw Error(url);
          return response.blob();
        });
    const job = pixels.then(image => createImageBitmap(image, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
    entry = { refs: 0, job };
    bitmaps.set(url, entry);
  }
  entry.refs++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    texture.removeEventListener("dispose", release);
    if (--entry.refs === 0) {
      bitmaps.delete(url);
      void entry.job.then(bitmap => bitmap.close(), () => {});
    }
  };
  texture.addEventListener("dispose", release);
  void entry.job.then(bitmap => {
    if (!released) {
      texture.image = bitmap;
      texture.needsUpdate = true;
      recoverable(texture, restoreBitmap(url), release);
    }
    ready();
  }, () => { release(); failed(); }).finally(() => manager.itemEnd(ticket));
  return texture;
}

// A reload must not retain the old decoder promise through its closure.
function restoreBitmap(url: string) {
  return async () => {
    const response = await fetch(url);
    if (!response.ok) throw Error(url);
    const bitmap = await createImageBitmap(await response.blob(), {
      imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none",
    });
    const copy = new THREE.Texture(bitmap);
    copy.name = url;
    await sizePicture(copy);
    if (copy.image !== bitmap) bitmap.close();
    return copy;
  };
}

interface Grid { cols: number; rows: number; frames: number; fps: number; loop: boolean; cell: [number, number]; trim?: { indices?: number[] } }
const grids = new Map<string, Promise<Grid>>();
export function loadGrid(url: string): Promise<Grid> {
  url = transferFile(url);
  const cached = grids.get(url);
  if (cached) return cached;
  const job = fetch(url).then(r => {
    if (r.ok === false) throw Error(url);
    return r.json() as Promise<Grid>;
  }).catch(error => { grids.delete(url); throw error; });
  if (typeof document !== "undefined") grids.set(url, job);
  return job;
}
