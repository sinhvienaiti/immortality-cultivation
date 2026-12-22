import type { Mesh, MeshStandardMaterial } from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Texture } from "three";
import { textureTranscoder } from "../kit/three/model-loader";

const base = "/assets/immortality-cultivation/";
const approved = new Set([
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

/** The encoder bakes the PNG row flip. Compressed block uploads ignore UNPACK_FLIP_Y. */
export async function loadArt(url: string, original: (url: string) => Promise<Texture>, flipY: boolean): Promise<Texture> {
  try {
    const loader = await supported(url);
    if (loader) {
      const texture = await loader.loadAsync(url.replace(/\.png$/, ".uastc.ktx2"));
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
      let complete = true;
      model.scene.traverse(node => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as MeshStandardMaterial;
        if (!m.map || !m.normalMap || !m.roughnessMap || !m.metalnessMap) complete = false;
      });
      if (complete) return model;
    }
  } catch {
    // The original GLB has embedded maps and needs no transcoder.
  }
  return original(url);
}
