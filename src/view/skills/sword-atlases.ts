import { sharedPool } from "../match-resources";
import * as THREE from "three";

import { hasSidecar, loadArt } from "../ktx2-assets";

// Only immutable sRGB cards with the same sampler (anisotropy 4) belong here.
interface Atlas {
  texture: THREE.Texture;
  ready: Promise<THREE.Texture>;
  refs: number;
}
const cache = new Map<string, Atlas>();
sharedPool(function* () { for (const atlas of cache.values()) yield atlas.texture; });
const base = "/assets/immortality-cultivation/fx/sword/";
// copy-sword-fx-assets publishes these two files twice from the same originals.
const aliases = new Map([
  [base + "mass/lab/vfx/metal-components/shockring.v1-try1-round.png", base + "impact/shockring-round.png"],
  [base + "mass/lab/vfx/metal-ult/impact-crack-b.png", base + "impact/metal-crack-radial.png"],
]);

/** One lease per effect and URL, including loads still in flight. */
export class SwordAtlases {
  private readonly held = new Map<string, Atlas>();
  private readonly loader = new THREE.TextureLoader();

  acquire(path: string): Atlas {
    const url = aliases.get(path) ?? path;
    const own = this.held.get(url);
    if (own) return own;
    let atlas = cache.get(url);
    if (!atlas) {
      if (hasSidecar(url)) {
        // Mass rain awaits ready. Synchronous ground maps keep their TextureLoader handle.
        const entry: Atlas = {
          texture: new THREE.Texture(), refs: 0,
          ready: loadArt(url, path => this.loader.loadAsync(path), true).then(texture => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            entry.texture = texture;
            if (!entry.refs) texture.dispose();
            return texture;
          }),
        };
        atlas = entry;
      } else {
        let resolve!: (texture: THREE.Texture) => void, reject!: (error: unknown) => void;
        const ready = new Promise<THREE.Texture>((yes, no) => { resolve = yes; reject = no; });
        const texture = this.loader.load(url, resolve, undefined, reject);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        atlas = { texture, ready, refs: 0 };
      }
      cache.set(url, atlas);
      void atlas.ready.catch(() => { if (cache.get(url) === atlas) cache.delete(url); });
    }
    atlas.refs++;
    this.held.set(url, atlas);
    return atlas;
  }

  dispose(): void {
    for (const [url, atlas] of this.held) {
      if (--atlas.refs > 0) continue;
      if (cache.get(url) === atlas) cache.delete(url);
      atlas.texture.dispose();
    }
    this.held.clear();
  }
}
