import type { Source, Texture } from "three";

const root = "/assets/immortality-cultivation/";
/** Identical published files. Only the URL is shared, never the owner's sampler or geometry. */
export const identicalFiles: Record<string, string> = {
  "fx/xiangliu/fire/fire-ring-burst.atlas.png": "fx/formation/fire/fire-ring-burst.atlas.png",
  "fx/xiangliu/fire/fire-ring-burst.atlas.uastc.ktx2": "fx/formation/fire/fire-ring-burst.atlas.uastc.ktx2",
  "fx/ice-meteor-v13/vfx/ice-ult/dust.png": "fx/formation/ice-ult/dust.png",
  "fx/ice-meteor-v13/tex/star_07.png": "ui/typing-fx/star_07.png",
  "fx/ice-meteor-v13/tex/circle_05.png": "ui/typing-fx/circle_05.png",
  "fx/ice-meteor-v13/tex/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/formation/ice-ult/glint.png": "ui/typing-fx/glint.png",
  "fx/frost-lance/ice-ult/glint.png": "ui/typing-fx/glint.png",
  "fx/sword/mass/lab/tex/star_07.png": "ui/typing-fx/star_07.png",
  "fx/forge/tex/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/k1/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/forge/tex/light_01.png": "fx/sword/tex/light_01.png",
  "fx/forge/vfx/metal-ult/impact-crack-b.png": "fx/sword/impact/metal-crack-radial.png",
  "fx/xiangliu/metal-ult/impact-crack-b.png": "fx/sword/impact/metal-crack-radial.png",
  "fx/xiangliu/metal-ult/explosion-01-nofire.atlas.png": "fx/forge/vfx/metal-ult/explosion-01-nofire.atlas.png",
  "fx/xiangliu/orb/poison-impact.atlas.png": "fx/xiangliu/poison/poison-impact.atlas.png",
  "fx/xiangliu/orb/dark-impact.atlas.png": "fx/xiangliu/dark/dark-impact.atlas.png",
  "fx/cloudpiercer-v3/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg": "fx/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
};
for (const name of ["star_07", "circle_02", "circle_05"]) {
  for (const dir of ["k1", "sword/tex"]) identicalFiles[`fx/${dir}/${name}.png`] = `ui/typing-fx/${name}.png`;
}
for (const name of ["tex/scorch_02.png", "tex/smoke_01.png", "models/stress-props/cliff-rock-a.glb", "models/stress-props/cliff-rock-b.glb"]) {
  identicalFiles["fx/cloudpiercer-v3/lab/" + name] = "fx/forge/" + name;
}
for (const name of ["tex/smoke_01.png", "vfx/flying-sword-v3/recolor/rays-white.png", "models/stress-props/cliff-rock-a.glb", "models/stress-props/cliff-rock-b.glb"]) {
  identicalFiles["fx/ice-meteor-v13/" + name] = "fx/forge/" + name;
}
export function sharedFile(url: string): string {
  if (!url.startsWith(root)) return url;
  const key = url.includes("..") ? new URL(url, "https://game.invalid").pathname : url;
  const alias = identicalFiles[key.slice(root.length)];
  return alias ? root + alias : url;
}

// Keep the original only as long as its pixels are live. Each owner can change
// its sampler and dispose its texture without invalidating another owner.
const originals = new WeakMap<Source, Texture>();
const live = new Map<string, WeakRef<Source>>();
const pending = new Map<string, Promise<Texture>>();
export async function readTexture(key: string, read: () => Promise<Texture>): Promise<Texture> {
  const source = live.get(key)?.deref();
  const original = source && originals.get(source);
  if (original) return original.clone();
  let job = pending.get(key);
  if (!job) {
    job = read().then(texture => {
      originals.set(texture.source, texture);
      live.set(key, new WeakRef(texture.source));
      return texture;
    }).finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return (await job).clone();
}
