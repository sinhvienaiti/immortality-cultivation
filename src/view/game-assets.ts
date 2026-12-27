import { readTexture, sharedFile } from "./shared-files";
import { TextureLoader, type Mesh, type MeshStandardMaterial, type Source, type Texture } from "three";
import { assetAliases } from "./compressed-assets";
import { hasSidecar, loadArt, loadBlade } from "./ktx2-assets";
import { ktx2Enabled, loadModel, textureTranscoder } from "../kit/three/model-loader";
import { imageHashes, modelHashes } from "./texture-hashes";

const root = "/assets/immortality-cultivation/";
function assetKey(url: string): string {
  const path = new URL(url, "https://game.invalid").pathname;
  return path.startsWith(root) ? path.slice(root.length) : path;
}

// Share immutable pixels only. Each owner keeps its Texture, sampler and dispose event.
// WebGLTextures reference-counts the underlying allocation per Source + sampler (usedTimes).
const sources = new Map<string, WeakRef<Source>>();
// CompressedTexture keeps block data outside Source. Keep the CPU copy shared too.
const levels = new WeakMap<Source, Texture["mipmaps"]>();
export function sharePixels(t: Texture, hash: string): void {
  const key = [hash, t.format, t.type, t.image?.width, t.image?.height].join(":");
  const source = sources.get(key)?.deref();
  if (source) {
    t.source = source;
    if (levels.has(source)) t.mipmaps = levels.get(source);
  } else {
    sources.set(key, new WeakRef(t.source));
    if (t.mipmaps?.length) levels.set(t.source, t.mipmaps);
  }
}

// Resolve only byte-identical aliases, including the lab copy of the platinum blade.
function canonical(url: string): string {
  const key = assetKey(url);
  const candidate = root + (assetAliases[key] ?? key);
  return hasSidecar(candidate) ? candidate : sharedFile(url);
}

const loader = new TextureLoader();
export const gameImages = {
  async loadAsync(url: string): Promise<Texture> {
    const path = canonical(url);
    const hash = imageHashes[assetKey(url)] ?? path;
    const read = () => hasSidecar(path) ? loadArt(path, () => loader.loadAsync(url), true) : loader.loadAsync(path);
    return readTexture(path, async () => {
      const texture = await read();
      sharePixels(texture, hash);
      return texture;
    });
  },
};

// Three's file loader coalesces simultaneous reads only. The hand and skill swords,
// and several rock kits, join at different times and modify their own geometry.
// Parse the same bytes separately so disposal and material changes stay independent.
type ModelReads = Map<string, Promise<ArrayBuffer>>;
// Only the two small cliff rocks (169 kB) cross loadout changes on this renderer.
// Drop the much larger sword and boulder bytes as soon as the warmup ends.
const rocks = new WeakMap<object, ModelReads>();
let reads: { batch: ModelReads; cliffs: ModelReads } | undefined;
export function beginModelReads(view: object): () => void {
  const cliffs = rocks.get(view) ?? new Map<string, Promise<ArrayBuffer>>();
  rocks.set(view, cliffs);
  const current = reads = { batch: new Map<string, Promise<ArrayBuffer>>(), cliffs };
  return () => { if (reads === current) reads = undefined; };
}
async function readModel(url: string) {
  if (!reads || !/\/(?:hero\/sword|stress-props\/(?:cliff-rock-[ab]|rock-boulder))(?:\.uastc)?\.glb$/.test(url)) return loadModel(url);
  const batch = url.includes("/cliff-rock-") ? reads.cliffs : reads.batch;
  let bytes = batch.get(url);
  if (!bytes) {
    bytes = fetch(url).then(response => {
      if (!response.ok) throw Error(url);
      return response.arrayBuffer();
    }).catch(error => { batch.delete(url); throw error; });
    batch.set(url, bytes);
  }
  const [data, { GLTFLoader }, { MeshoptDecoder }, basis] = await Promise.all([bytes,
    import("three/examples/jsm/loaders/GLTFLoader.js"), import("three/examples/jsm/libs/meshopt_decoder.module.js"), textureTranscoder()]);
  const decoder = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (basis) decoder.setKTX2Loader(basis);
  return decoder.parseAsync(data, url.slice(0, url.lastIndexOf("/") + 1));
}

export async function loadGameModel(url: string, load: typeof loadModel = loadModel) {
  const path = canonical(url);
  const read = load === loadModel && typeof document !== "undefined" ? readModel : load;
  const gltf = typeof document !== "undefined" && hasSidecar(path) && ktx2Enabled()
    ? await loadBlade(path, file => read(file === path ? sharedFile(url) : file))
    : await read(sharedFile(url));
  const hashes = modelHashes[assetKey(url)];
  if (hashes) gltf.scene.traverse(node => {
    const m = (node as Mesh).material as MeshStandardMaterial;
    if (!m) return;
    for (const slot of ["map", "normalMap", "roughnessMap"] as const) {
      const t = m[slot], hash = hashes[slot];
      if (t && hash) sharePixels(t, hash);
    }
  });
  return gltf;
}

export const gameModels = { loadAsync: (url: string) => loadGameModel(url) };
