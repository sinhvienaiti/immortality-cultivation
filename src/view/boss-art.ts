import { sharedFile, transferFile } from "./shared-files";
import * as THREE from "three";

import { loadArt, hasSidecar } from "./ktx2-assets";
import { loadKtx2Behind } from "./boss-load";

interface Entry { ready: Promise<THREE.Texture>; refs: number; close?: (image: ImageBitmap) => void }
const sources = new Map<string, Entry>();
const wood = "/assets/immortality-cultivation/fx/xiangliu/wood-ult/";

/** Keep samplers local. Three shares a GL allocation only for identical Source + sampler. */
export class BossArt {
  private readonly held = new Map<string, { entry: Entry; ready: Promise<THREE.Texture> }>();
  private readonly loader = new THREE.TextureLoader();

  constructor(private readonly load: (url: string) => Promise<THREE.Texture> = url => this.loader.loadAsync(url),
    private readonly close?: (image: ImageBitmap) => void) {}

  acquire(path: string): Promise<THREE.Texture> {
    const url = path === wood + "sprout-leaf.png" ? wood + "leaf.png" : sharedFile(path);
    const own = this.held.get(url);
    if (own) return own.ready;
    let entry = sources.get(url);
    if (!entry) {
      // These two stamps can already be in the page image cache for the hero.
      // The worker has its own fetch cache. Decode the shared <img> once per lease.
      const shared = url.endsWith("/fx/sword/impact/metal-crack-radial.png") ||
        url.endsWith("/fx/forge/vfx/metal-ult/explosion-01-nofire.atlas.png");
      const ready = shared && this.close ? this.sharedStamp(url)
        : hasSidecar(url) ? loadArt(url, file => this.load(transferFile(file)), !this.close, loadKtx2Behind) : this.load(transferFile(url));
      entry = { ready, refs: 0, close: this.close };
      sources.set(url, entry);
      void ready.catch(() => { if (sources.get(url) === entry) sources.delete(url); });
    }
    entry.refs++;
    const ready = entry.ready.then(source => {
      const t = source.clone();
      t.name = url.slice(url.lastIndexOf("/") + 1);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    this.held.set(url, { entry, ready });
    void ready.catch(() => {
      if (this.held.get(url)?.ready !== ready) return;
      this.held.delete(url);
      entry.refs--;
    });
    return ready;
  }

  private async sharedStamp(url: string): Promise<THREE.Texture> {
    const image = await new THREE.ImageLoader().loadAsync(url);
    const bitmap = await createImageBitmap(image, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false;
    return texture;
  }

  dispose(): void {
    for (const [url, { entry, ready }] of this.held) {
      const last = --entry.refs === 0;
      if (last && sources.get(url) === entry) sources.delete(url);
      void ready.then(t => {
        t.dispose();
        if (last && t.image?.close) entry.close?.(t.image);
      }, () => {});
    }
    this.held.clear();
  }
}
