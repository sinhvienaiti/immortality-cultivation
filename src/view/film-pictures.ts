import * as THREE from "three";
import { loadArt } from "./ktx2-assets";
import { loadFullMap } from "./basis-pool";
import { keepOriginal, recoverable, sizePicture, textureTier } from "./texture-budget";

// One immutable owner per painting. An alias of the cloud in the last shot
// uses premultiplied alpha, so leave that file on the original loader.
const loader = new THREE.TextureLoader();
async function read(url: string, flipY: boolean): Promise<THREE.Texture> {
  const t = await loadArt(url, path => loader.loadAsync(path), flipY,
    keepOriginal(textureTier(), url) ? loadFullMap : undefined);
  t.name = url;
  t.flipY = flipY;
  // Detach the immutable template before releasing this private copy.
  if (t.mipmaps?.length) t.source = new THREE.Source({ width: t.image.width, height: t.image.height });
  await sizePicture(t);
  return t;
}
export async function filmPicture(path: string, flipY = false): Promise<THREE.Texture> {
  const url = new URL(path, "https://game.invalid").pathname;
  if (url.endsWith("/wisps8.png")) return loader.loadAsync(url);
  const load = () => read(url, flipY);
  return recoverable(await load(), load);
}
export const filmLoader = { loadAsync: (url: string) => filmPicture(url) };

/** Only the red channel of this greyscale painting is sampled. */
export async function crackMask(url: string): Promise<THREE.Texture> {
  if (typeof OffscreenCanvas === "undefined") return loader.loadAsync(url);
  const load = async () => {
    const image = await new THREE.ImageLoader().loadAsync(url);
    const { width, height } = image;
    const ctx = new OffscreenCanvas(width, height).getContext("2d");
    if (!ctx) throw Error("No mask decoder");
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const bytes = new Uint8Array(width * height);
    for (let i = 0; i < bytes.length; i++) bytes[i] = rgba[i * 4]!;
    const t = new THREE.DataTexture(bytes, width, height, THREE.RedFormat);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  try { return recoverable(await load(), load); }
  catch { return loader.loadAsync(url); }
}
