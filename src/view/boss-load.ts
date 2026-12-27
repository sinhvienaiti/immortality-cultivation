import * as THREE from "three";
import type { GLTF, GLTFParser } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadModel, textureTranscoder } from "../kit/three/model-loader";
import { backstage } from "./backstage";
import { knownDigest } from "./basis-pool";
import { loadGameModel } from "./game-assets";
import type { BossJob, ReadFile } from "./boss-load.worker";
import type { UnpackedGlb, UnpackOptions } from "./glb-unpack";
import { knownChannels } from "./model-maps";
import { neckTube, type NeckTube, type NeckTubeInput } from "./neck-tube";

const IDLE_MS = 4000;
let worker: Worker | null = null, serial = 0, resting: ReturnType<typeof setTimeout> | undefined;
const pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();

// Chrome can synchronously release worker resources on the main thread.
// Share the loader throughout live matches. Keep the idle timeout for standalone loads.
let matches = 0;
export function retainBossLoader(): () => void {
  clearTimeout(resting);
  matches++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--matches === 0 && pending.size === 0) stop();
  };
}

function stop(error?: string): void {
  clearTimeout(resting);
  worker?.terminate(); worker = null;
  const lost = [...pending.values()]; pending.clear();
  for (const job of lost) job.reject(new Error(error ?? "Boss loader stopped"));
}
type Request = BossJob extends infer Job ? Job extends BossJob ? Omit<Job, "id"> : never : never;
function ask<T>(job: Request): Promise<T> {
  clearTimeout(resting);
  if (!worker) {
    worker = new Worker(new URL("./boss-load.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; value?: unknown; error?: string }>) => {
      const waiter = pending.get(data.id); pending.delete(data.id);
      if (data.error !== undefined) waiter?.reject(new Error(data.error)); else waiter?.resolve(data.value);
      if (matches === 0 && pending.size === 0) resting = setTimeout(() => stop(), IDLE_MS);
    };
    worker.onerror = event => stop(event.message || "Boss loader failed");
  }
  return new Promise<T>((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    worker!.postMessage({ ...job, id });
  });
}

/** One neck's tube, welded in the worker; on the spot where there is none (tests), or when it fails. */
export async function buildNeckTube(input: NeckTubeInput): Promise<NeckTube> {
  if (typeof Worker === "undefined") return neckTube(input);
  try { return await ask<NeckTube>({ neck: input }); }
  catch { return backstage.run(() => neckTube(input)); }
}

type Basis = NonNullable<Awaited<ReturnType<typeof textureTranscoder>>>;
/** Hands a KTX2 file to the transcoder pool in the shared slice. */
function transcodeBehind(basis: Basis, { bytes, key }: ReadFile): Promise<THREE.Texture> {
  return backstage.run(() => new Promise<THREE.Texture>((resolve, reject) => {
    if (key) knownDigest(bytes, key);
    basis.parse(bytes, resolve, reject);
  }));
}
/** A KTX2 picture read and hashed in the worker: on the page both copy the file, and a cached set arrives all at once. */
export async function loadKtx2Behind(basis: Basis, url: string): Promise<THREE.Texture> {
  if (typeof Worker === "undefined") return basis.loadAsync(url);
  return transcodeBehind(basis, await ask<ReadFile>({ read: url }));
}

/** Whether pictures can be decoded in the worker here. */
export const decodesBehind = (): boolean => typeof Worker !== "undefined" && typeof createImageBitmap !== "undefined";
/** A picture decoded with its rows in the order WebGL wants. Asked for on the page, createImageBitmap decodes aside but
 * turns the rows on the page's own thread: 17 ms for a 3072² atlas, and a cached set arrives all at once. */
export async function decodeBehind(url: string, flipY: boolean): Promise<ImageBitmap> {
  try { return await ask<ImageBitmap>({ decode: url, flipY }); }
  catch { return createImageBitmap(await (await fetch(url)).blob(), { imageOrientation: flipY ? "flipY" : "from-image", premultiplyAlpha: "none", colorSpaceConversion: "none" }); }
}

/** Loads a GLB behind the live game: the file is taken apart in the worker, three's loader builds what is left. */
export async function loadModelBehind(url: string, options: UnpackOptions = {}): Promise<GLTF> {
  if (typeof Worker === "undefined" || typeof createImageBitmap === "undefined") return loadModel(url);
  const parts = await ask<UnpackedGlb | null>({ unpack: url, options }).catch((error: unknown) => { console.warn("Boss file read again on the page", error); return null; });
  if (!parts) return loadModel(url);
  const [{ GLTFLoader }, { MeshoptDecoder }, basis] = await Promise.all([
    import("three/examples/jsm/loaders/GLTFLoader.js"), import("three/examples/jsm/libs/meshopt_decoder.module.js"), textureTranscoder()]);
  const pictures = parts.pictures.map(picture => {
    if (!picture) return null;
    const ready = picture.bytes && basis
      ? transcodeBehind(basis, { bytes: picture.bytes, key: picture.key })
      : picture.bitmap ? Promise.resolve(fromBitmap(picture.bitmap, picture.channels)) : Promise.reject(new Error("No transcoder"));
    // Handled where the parser asks for it; a map no material reads must not surface as an unhandled rejection.
    ready.catch(() => {});
    return ready.then(texture => { texture.userData.mimeType = picture.mime; return texture; });
  });
  for (const picture of pictures) picture?.catch(() => {});
  await backstage.turn(true);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (basis) loader.setKTX2Loader(basis);
  // GLTFParser serves a picture it has read before from this cache, as a clone that shares the pixels.
  loader.register(parser => {
    const cache = (parser as GLTFParser & { sourceCache: Record<number, Promise<THREE.Texture>> }).sourceCache;
    pictures.forEach((picture, i) => { if (picture) cache[i] = picture; });
    return { name: "IC_unpacked_pictures" };
  });
  return loader.parseAsync(parts.glb, THREE.LoaderUtils.extractUrlBase(url));
}

/** A boss GLB through the game's own lookup (sidecars, shared pixels), read behind the live game. */
export function loadBossGltf(url: string): Promise<GLTF> { return loadGameModel(url, file => loadModelBehind(file)); }

function fromBitmap(bitmap: ImageBitmap, channels?: Uint8Array<ArrayBuffer>): THREE.Texture {
  if (channels) knownChannels(bitmap, channels);
  const texture = new THREE.Texture(bitmap as unknown as HTMLImageElement);
  texture.needsUpdate = true;
  return texture;
}
