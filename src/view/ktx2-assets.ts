import { disposeTree } from "./dispose-tree";
import { readTexture } from "./shared-files";
import type { Mesh, MeshStandardMaterial } from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Texture, TextureLoader, DefaultLoadingManager } from "three";
import { approvedMaps, swordTones } from "./compressed-assets";
import { textureTranscoder } from "../kit/three/model-loader";

declare const __IC_RELEASE__: boolean;

const base = "/assets/immortality-cultivation/";
const root = "/assets/immortality-cultivation/vfx/buddha/";
const filmMaps = [
  "palm9/hand8.png", "palm9/sea8.png", "palm9/puffs8.png", "palm9/ceil9.png", "palm9/roof8.png",
  "palm16/low-wall.jpg", "palm16/low-bits.png", "palm16/low-wave.png", "palm16/low-wave2.png",
  "palm18/beasts18.png", "palm20/puffs20.png", "palm26/hand26.png", "palm14/burst11.png",
  "palm19/floor19.jpg", "art-src/third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg",
].map(path => root + path);

const approved = new Set([
  ...approvedMaps,
  "mechanisms/loi-phu-tru.glb",
  "mechanisms/phong-an-vong.glb",
  "ground/arena-edge/ultra/bac-them.glb",
  "ground/arena-edge/ultra/vach-doc.glb",
  "ground/arena-edge/ultra/vach-ngang.glb",
  "ground/arena-edge/ultra/bai-da.glb",
  "ground/open-v1/floor-slab.v2.webp",
  "ground/open-v1/floor-slab.v2-normal.png",
  "ground/open-v1/floor-slab.v2-roughness.png",
  "ground/open-v1/edge-cluster-a.webp",
  "ground/open-v1/edge-cluster-b.webp",
  "ground/open-v1/edge-cluster-c.webp",
  "ground/open-v1/edge-cluster-d.webp",
  "ground/cliff-altar-v2/bonsai-pine-a.png",
  "ground/cliff-altar-v2/bonsai-pine-c.png",
  "ground/cliff-altar-v1/balustrade-a.png",
  "ground/cliff-altar-v1/balustrade-b.png",
  "ground/cliff-altar-v1/balustrade-c.png",
  "vfx/buddha/palm9/sky8.jpg",
  "vfx/buddha/palm9/light8.jpg",
  "vfx/buddha/palm9/robe8.jpg",
  "vfx/buddha/palm16/low-sky.jpg",
  "vfx/buddha/palm16/low-light.jpg",
  "vfx/buddha/palm18/low-ground18.png",
  "vfx/buddha/palm18/court18.jpg",
  "vfx/buddha/palm26/pose-b-26.png",
  "vfx/buddha/palm26/pose-d-26.png",
  "ground/cliff-altar-v1/cloud-sea.png",
  "fx/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
  "hero/sword-fx-medium.glb",
  "hero/hero.glb",
  "fx/sword/mass/concept/sword-rain-v3/big/debris-alpha.png",
  "fx/sword/mass/lab/vfx/metal-components/sword-streak.v1-try3.alpha.png",
  "fx/sword/mass/lab/vfx/metal-components/sheath.v1-try1.png",
  "fx/xiangliu/cutin-mat/cutin-ember-drift.atlas.png",
  "fx/xiangliu/thunder/thunder-scorch-crack-top.atlas.png",
  "fx/xiangliu/meta/meditation-heart-demon-smoke-loop.atlas.png",
  "beasts/kings/xiangliu/lava-pit.png",
  "fx/xiangliu/thunder/thunder-pillar.atlas.png",
  "fx/xiangliu/beast/beast-death-ink-smoke.atlas.png",
  "fx/xiangliu/earth/earth-big-burst.atlas.png",
  "fx/xiangliu/light/light-column-loop-w2.atlas.png",
  "fx/xiangliu/thunder/thunder-five-lingering-arcs-wg.atlas.png",
  "fx/xiangliu/fire/fire-twinkle-set.atlas.png",
  "fx/xiangliu/blast/blast-shadow.atlas.png",
].map(path => base + path));
for (const path of filmMaps) approved.add(path);

export function hasSidecar(url: string): boolean { return approved.has(url); }

async function supported(url: string) {
  if (!hasSidecar(url) || new URLSearchParams(globalThis.location?.search).get("ktx2") === "0") return null;
  // Release builds omit art-src. Keep the original URL for the shared JPG and cache key.
  if (typeof __IC_RELEASE__ !== "undefined" && __IC_RELEASE__ && url.startsWith(root + "art-src/")) return null;
  const loader = await textureTranscoder();
  const caps = loader?.workerConfig;
  return caps && (caps.astcSupported || caps.bptcSupported || caps.etc2Supported || caps.dxtSupported) ? loader : null;
}

type Transcoder = NonNullable<Awaited<ReturnType<typeof supported>>>;
/** The encoder bakes the PNG row flip. Compressed block uploads ignore UNPACK_FLIP_Y. `read`: how the sidecar is fetched. */
export async function loadArt(url: string, original: (url: string) => Promise<Texture>, flipY: boolean,
  read: (loader: Transcoder, file: string) => Promise<Texture> = (loader, file) => loader.loadAsync(file)): Promise<Texture> {
  try {
    const loader = await supported(url);
    if (loader) {
      const file = url.replace(/\.(?:png|webp|jpg)$/, ".uastc.ktx2");
      // The boss and its fire formation use the same blocks via two different loaders.
      // Share only a live source. Each caller retains its own flip flag and sampler.
      const texture = await (url === base + "fx/formation/fire/fire-ring-burst.atlas.png"
        ? readTexture(file, () => read(loader, file)) : read(loader, file)) as Texture & { isCompressedTexture?: boolean };
      if (texture.isCompressedTexture) {
        texture.flipY = flipY;
        return texture;
      }
      texture.dispose();
    }
  } catch {
    // An optional sidecar may be missing or unreadable. Keep the original loader's error semantics.
  }
  return original(url);
}

export async function loadBlade(url: string, original: (url: string) => Promise<GLTF>): Promise<GLTF> {
  try {
    if (await supported(url)) {
      const model = await original(url.replace(/\.glb$/, ".uastc.glb"));
      // GLTFLoader can resolve with null maps when a texture request fails.
      const key = url.slice(base.length);
      const albedoOnly = key === "fx/forge/models/stress-props/rock-boulder.glb";
      let complete = true, textured = false;
      model.scene.traverse(node => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as MeshStandardMaterial[]) {
          if (key === "hero/hero.glb" && !m.map && !m.normalMap && !m.roughnessMap) continue;
          if (key.startsWith("mechanisms/") && m.name === "glow" && !m.emissiveMap) complete = false;
          if (!m.map || (!albedoOnly && (!m.normalMap || !m.roughnessMap || !m.metalnessMap))) complete = false;
          if (m.map) {
            textured = true;
            const pair = swordTones[key];
            if (pair) m.map.userData.bladeTones = pair;
          }
        }
      });
      if (complete && textured) return model;
      disposeTree([model.scene]);
    }
  } catch {
    // The original GLB has embedded maps and needs no transcoder.
  }
  return original(url);
}

/** Ground and formation uniforms keep the handle returned at construction.
 * Only replace the pixel storage on completion, preserving their sampler settings.
 * Texture.clone() preserves the subclass, including the compressed upload path. */
class PendingArt extends Texture {
  get isCompressedTexture(): boolean { return !!this.mipmaps?.length; }
}
export function loadArtHandle(url: string, ready?: () => void, failed?: () => void): Texture {
  const target = new PendingArt();
  target.name = url;
  let disposed = false;
  target.addEventListener("dispose", () => { disposed = true; });
  // A late result from a closed match must not settle a new handle for the same URL.
  const ticket = url + "#" + target.uuid;
  DefaultLoadingManager.itemStart(ticket);
  void loadArt(url, path => new TextureLoader().loadAsync(path), true).then(src => {
    if (disposed) { src.dispose(); failed?.(); return; }
    try {
      target.source = src.source;
      target.mipmaps = src.mipmaps;
      target.format = src.format;
      target.type = src.type;
      target.generateMipmaps &&= src.generateMipmaps;
      target.needsUpdate = true;
    } finally { src.dispose(); }
    ready?.();
  }, () => { DefaultLoadingManager.itemError(url); failed?.(); })
    .finally(() => DefaultLoadingManager.itemEnd(ticket));
  return target;
}
