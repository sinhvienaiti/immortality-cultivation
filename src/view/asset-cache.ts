import { sharedFile } from "./shared-files";
import * as THREE from "three";

const bitmaps = new Map<string, { refs: number; job: Promise<ImageBitmap> }>();
/** Samplers may differ. Share only the decoded, upright WebGL pixels. */
export function loadPixels(url: string, ready: () => void, failed: () => void): THREE.Texture {
  if (typeof createImageBitmap !== "function") return new THREE.TextureLoader().load(url, ready, undefined, failed);
  url = sharedFile(url);
  const texture = new THREE.Texture();
  texture.name = url;
  const manager = THREE.DefaultLoadingManager;
  let entry = bitmaps.get(url);
  if (!entry) {
    manager.itemStart(url);
    // The typing strip also paints this glint through HTML and CSS. Join that
    // anonymous image request, retaining a separate, flipped bitmap for WebGL.
    const pixels = url.endsWith("/ui/typing-fx/glint.png")
      ? new THREE.ImageLoader().loadAsync(url)
      : fetch(url).then(response => {
          if (!response.ok) throw Error(url);
          return response.blob();
        });
    const job = pixels.then(image => createImageBitmap(image, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }))
      .finally(() => manager.itemEnd(url));
    entry = { refs: 0, job };
    bitmaps.set(url, entry);
  }
  entry.refs++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (--entry.refs === 0) {
      bitmaps.delete(url);
      void entry.job.then(bitmap => bitmap.close(), () => {});
    }
  };
  texture.addEventListener("dispose", release);
  void entry.job.then(bitmap => {
    if (!released) { texture.image = bitmap; texture.needsUpdate = true; }
    ready();
  }, () => { release(); failed(); });
  return texture;
}

interface Grid { cols: number; rows: number; frames: number; fps: number; loop: boolean; cell: [number, number]; trim?: { indices?: number[] } }
const grids = new Map<string, Promise<Grid>>();
export function loadGrid(url: string): Promise<Grid> {
  const cached = grids.get(url);
  if (cached) return cached;
  const job = fetch(url).then(r => {
    if (r.ok === false) throw Error(url);
    return r.json() as Promise<Grid>;
  }).catch(error => { grids.delete(url); throw error; });
  if (typeof document !== "undefined") grids.set(url, job);
  return job;
}
