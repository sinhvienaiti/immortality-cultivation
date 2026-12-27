import { disposeTree } from "./dispose-tree";
import { readTexture } from "./shared-files";
import type { Mesh, MeshStandardMaterial } from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Texture, TextureLoader, DefaultLoadingManager } from "three";
import { approvedMaps, swordTones } from "./compressed-assets";
import { textureTranscoder } from "../kit/three/model-loader";

const base = "/assets/immortality-cultivation/";
const approved = new Set([
  ...approvedMaps,
  "hero/sword-fx-medium.glb",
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

export function hasSidecar(url: string): boolean { return approved.has(url); }

async function supported(url: string) {
  if (!approved.has(url) || new URLSearchParams(globalThis.location?.search).get("ktx2") === "0") return null;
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
      const file = url.replace(/\.(?:png|webp)$/, ".uastc.ktx2");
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
  DefaultLoadingManager.itemStart(url);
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
    .finally(() => DefaultLoadingManager.itemEnd(url));
  return target;
}
