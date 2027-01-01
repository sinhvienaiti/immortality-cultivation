import * as THREE from "three";
import { SizedPicture } from "./shared-files";
import type { Quality } from "../content/types";

// Read the page-wide tier when a load begins, never midway
// through a batch. Existing samplers stay valid until the next match/loadout.
let tier: Quality = "high";
export function setTextureTier(next: Quality): void { tier = next; }
export function textureTier(): Quality { return tier; }
export function textureLimit(q: Quality, atlas = false): number {
  if (q === "low") return atlas ? 512 : 256;
  if (q === "medium") return atlas ? 1024 : 512;
  if (q === "high") return atlas ? 2048 : 768;
  return Infinity;
}

// Never mutate the transcoder's template. Clones of one tier share a Source,
// but a later higher tier must still be able to request the whole chain.
export function selectLevels(t: THREE.Texture, limit: number): void {
  if (!t.mipmaps?.length || !Number.isFinite(limit)) return;
  const levels = t.mipmaps as THREE.CompressedTextureMipmap[];
  const index = levels.findIndex(m => Math.max(m.width, m.height) <= limit);
  if (index <= 0) return;
  t.mipmaps = levels.slice(index);
  const { width, height } = levels[index]!;
  t.source = new THREE.Source({ width, height });
  t.needsUpdate = true;
}

/** Engravings and the two close-ups fill most of the 1080p view.
 * Keep the same exception on compressed loads, PNG fallback and restore. */
export function keepOriginal(q: Quality, path: string): boolean {
  return q === "high" && /\/(?:heaven-bell\/bell-(?:closed-[abc]|marks)|buddha\/(?:palm9\/hand8|palm26\/hand26))\.png(?:[?#]|$)/.test(path);
}

const sized = new WeakMap<THREE.Source, Promise<void>>();
/** Only immutable file pictures. Canvas, render targets, VAT, data maps and
 * video are live or use texel coordinates. Never resize those as photographs. */
export function sizePicture(t: THREE.Texture): Promise<void> | undefined {
  const image = t.image;
  // A worker result already belongs to the tier captured at request time.
  if (t instanceof SizedPicture || tier === "ultra" || !image || typeof createImageBitmap === "undefined" ||
      t.isRenderTargetTexture || t.mipmaps?.length || (t as THREE.VideoTexture).isVideoTexture) return;
  const html = typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement;
  if (!html && !(typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap)) return;
  const width = image.width, height = image.height;
  const path = html ? image.src : t.name;
  if (keepOriginal(tier, path)) return;
  const limit = textureLimit(tier, /atlas|sheet|flipbook|buddha|cloud-sea|damage-digits/.test(path));
  const ratio = limit / Math.max(width, height);
  if (!(ratio < 1)) return;
  const source = t.source;
  const pending = sized.get(source);
  if (pending) return pending;
  const job = createImageBitmap(image, {
    resizeWidth: Math.max(1, Math.round(width * ratio)), resizeHeight: Math.max(1, Math.round(height * ratio)),
    resizeQuality: "high", imageOrientation: html && t.flipY ? "flipY" : "from-image",
    premultiplyAlpha: t.premultiplyAlpha ? "premultiply" : "none", colorSpaceConversion: "none",
  }).then(bitmap => {
    if (source.data === image) { source.data = bitmap; t.needsUpdate = true; }
    else bitmap.close();
  }).catch(() => { sized.delete(source); });
  sized.set(source, job);
  return job;
}

// For private, immutable uploads only. Shared atlas clones and dynamic maps
// must never lose pixels that another sampler can still request.
type Reload = () => Promise<THREE.Texture>;
// A context loss invalidates only that renderer's uploads and restore jobs.
// Keep the renderer itself out of the texture's dispose callback.
interface Pictures { sleeping: Map<THREE.Texture, Reload>; attempt: number }
const renderers = new WeakMap<THREE.WebGLRenderer, Pictures>();
interface Picture { load: Reload; release?: () => void; owner?: Pictures }
const reloads = new WeakMap<THREE.Texture, Picture>();
export function recoverable(t: THREE.Texture, load: Reload, returnShared?: () => void): THREE.Texture {
  reloads.set(t, { load, release: returnShared });
  t.addEventListener("dispose", () => {
    reloads.get(t)?.owner?.sleeping.delete(t);
    reloads.delete(t);
  });
  return t;
}
export function releasePicture(t: THREE.Texture, gl: THREE.WebGLRenderer): void {
  const picture = reloads.get(t);
  if (!picture || picture.owner?.sleeping.has(t) || !gl.properties || gl.getContext?.()?.isContextLost?.()) return;
  const props = gl.properties.get(t) as { __version?: number; __webglTexture?: WebGLTexture };
  if (!props?.__webglTexture || props.__version !== t.version) return;
  const { width, height } = t.image;
  const release = picture.release;
  if (release) {
    release();
    picture.release = undefined;
    if (sized.has(t.source) && typeof ImageBitmap !== "undefined" && t.image instanceof ImageBitmap) t.image.close();
  } else if (typeof ImageBitmap !== "undefined" && t.image instanceof ImageBitmap) t.image.close();
  t.source.data = { width, height };
  t.mipmaps = [];
  let owner = renderers.get(gl);
  if (!owner) renderers.set(gl, owner = { sleeping: new Map(), attempt: 0 });
  picture.owner = owner;
  owner.sleeping.set(t, picture.load);
}
export function restorePictures(gl: THREE.WebGLRenderer): Promise<void> | undefined {
  const owner = renderers.get(gl);
  if (!owner?.sleeping.size) return;
  const { sleeping } = owner;
  const attempt = ++owner.attempt;
  const queue = [...sleeping].values();

  const worker = async () => {
    for (const [t, load] of queue) {
      if (attempt !== owner.attempt) return;
      if (!sleeping.has(t)) continue;
      const copy = await load();
      try {
        if (attempt !== owner.attempt || !sleeping.has(t) || gl.getContext().isContextLost()) {
          if (typeof ImageBitmap !== "undefined" && copy.image instanceof ImageBitmap) copy.image.close();
          continue;
        }
        // A sidecar may have become unavailable since the first upload.
        if ((t as THREE.CompressedTexture).isCompressedTexture !== (copy as THREE.CompressedTexture).isCompressedTexture)
          Object.assign(t, { isCompressedTexture: !!(copy as THREE.CompressedTexture).isCompressedTexture });
        t.source.data = copy.image;
        t.mipmaps = copy.mipmaps;
        t.format = copy.format;
        t.type = copy.type;
        t.generateMipmaps = copy.generateMipmaps;
        t.needsUpdate = true;
        sleeping.delete(t);
        gl.initTexture(t);
        releasePicture(t, gl);
      } finally { copy.dispose(); }
    }
  };
  return Promise.all([worker(), worker()]).then(() => {});
}
