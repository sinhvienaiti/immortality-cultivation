import { type Source, Texture } from "three";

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

// Resolve these aliases only AFTER choosing the format. Identical originals can
// have different sidecars (or none). Never change a tier, sampler or fallback.
const transfers: Readonly<Record<string, string>> = {
  "fx/cloudpiercer-v3/lab/models/stress-props/rock-boulder.glb": "fx/forge/models/stress-props/rock-boulder.glb",
  "fx/cloudpiercer-v3/lab/tex/star_05.png": "fx/forge/tex/star_05.png",
  "fx/cloudpiercer-v3/lab/tex/star_06.png": "fx/forge/tex/star_06.png",
  "fx/cloudpiercer-v3/lab/tex/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/recolor/crack-a.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-a.v1-white.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/recolor/crack-b.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-b.v1-white.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/recolor/glint-white.png": "fx/forge/vfx/flying-sword-v3/recolor/glint-white.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/recolor/rays-white.png": "fx/forge/vfx/flying-sword-v3/recolor/rays-white.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png",
  "fx/cloudpiercer-v3/lab/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png",
  "fx/cloudpiercer-v3/lab/vfx/metal-components/caster-seal.v1-try2.alpha.png": "fx/forge/vfx/metal-components/caster-seal.v1-try2.alpha.png",
  "fx/cloudpiercer-v3/lab/vfx/metal-components/core-burst.v1-try1.alpha.png": "fx/sword/mass/lab/vfx/metal-components/core-burst.v1-try1.alpha.png",
  "fx/cloudpiercer-v3/lab/vfx/metal-components/sword-streak.v1-try2.alpha.png": "fx/forge/vfx/metal-components/sword-streak.v1-try2.alpha.png",
  "fx/cloudpiercer-v3/lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb": "fx/sword/mass/lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
  "fx/forge/tex/circle_05.png": "ui/typing-fx/circle_05.png",
  "fx/forge/vfx/palms/burst-star-mask.png": "fx/sword/impact/burst-star-mask.png",
  "fx/forge/vfx/palms/cracked-brush-burst-mask.png": "fx/sword/impact/cracked-brush-burst-mask.png",
  "fx/formation/sigils/dark/dark-hex.png": "fx/xiangliu/sigils/dark-hex.png",
  "fx/formation/sigils/fire/fire-hex.png": "fx/xiangliu/sigils/fire-hex.png",
  "fx/formation/sigils/metal-crack.png": "fx/sword/sigils/metal-crack.png",
  "fx/formation/sigils/poison/poison-hex.png": "fx/xiangliu/sigils/poison-hex.png",
  "fx/formation/sigils/sword/sword-core.v1-try2.png": "fx/forge/vfx/sigils/sword/sword-core.v1-try2.png",
  "fx/formation/sigils/sword/sword-core.v1-try2.uastc.ktx2": "fx/forge/vfx/sigils/sword/sword-core.v1-try2.uastc.ktx2",
  "fx/frost-lance/demo2d/d2-cracks-radial-glow.png": "fx/sword/mass/vfx/frost-lance-demo2d/d2-cracks-radial-glow.png",
  "fx/frost-lance/ice-snow/snow-puff-atlas.png": "fx/ice-meteor-v13/vfx/ice-snow/snow-puff-atlas.png",
  "fx/frost-lance/ice-snow/snowflakes-atlas.png": "fx/ice-meteor-v13/vfx/ice-snow/snowflakes-atlas.png",
  "fx/frost-lance/ice-snow/snowflakes-soft-atlas.png": "fx/ice-meteor-v13/vfx/ice-snow/snowflakes-soft-atlas.png",
  "fx/frost-lance/ice-ult/cracked-surface.png": "fx/ice-meteor-v13/vfx/ice-ult/cracked-surface.png",
  "fx/frost-lance/ice-ult/dust.png": "fx/formation/ice-ult/dust.png",
  "fx/frost-lance/ice/ice-ring-burst.atlas.png": "fx/formation/ice/ice-ring-burst.atlas.png",
  "fx/frost-lance/ice/ice-ring-burst.json": "fx/formation/ice/ice-ring-burst.json",
  "fx/frost-lance/light/light-column-loop-w2.atlas.png": "fx/xiangliu/light/light-column-loop-w2.atlas.png",
  "fx/frost-lance/metal-ult/impact-crack-b-glow.png": "fx/xiangliu/metal-ult/impact-crack-b-glow.png",
  "fx/frost-lance/metal-ult/impact-crack-b.png": "fx/sword/impact/metal-crack-radial.png",
  "fx/frost-lance/sigils/ice/ice-arcs.png": "fx/formation/sigils/ice/ice-arcs.png",
  "fx/frost-lance/sigils/ice/ice-crack.png": "fx/formation/sigils/ice/ice-crack.png",
  "fx/frost-lance/sigils/ice/ice-hex.png": "fx/formation/sigils/ice/ice-hex.png",
  "fx/frost-lance/world/world-cloud-sea-loop.atlas.png": "fx/forge/vfx/world/world-cloud-sea-loop.atlas.png",
  "fx/frost-lance/world/world-cloud-sea-loop.json": "fx/forge/vfx/world/world-cloud-sea-loop.json",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-a.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-a.v1-white.png",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-b.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-b.v1-white.png",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-e.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-e.v1-white.png",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-f.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-f.v1-white.png",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png",
  "fx/ice-meteor-v13/vfx/flying-sword-v3/rings-v1/shockring-d.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/shockring-d.v1.png",
  "fx/metal/metal-cb-sparks.atlas.png": "fx/forge/vfx/metal/metal-cb-sparks.atlas.png",
  "fx/metal/metal-ring-burst.atlas.png": "fx/formation/metal/metal-ring-burst.atlas.png",
  "fx/metal/metal-ring-burst.json": "fx/formation/metal/metal-ring-burst.json",
  "fx/metal/metal-sparkle.atlas.png": "fx/forge/vfx/metal/metal-sparkle.atlas.png",
  "fx/presence-kit/sigil-formation.png": "fx/forge/vfx/presence-kit/sigil-formation.png",
  "fx/still-mind/circle_02.png": "ui/typing-fx/circle_02.png",
  "fx/still-mind/sigil-formation.png": "fx/forge/vfx/presence-kit/sigil-formation.png",
  "fx/still-mind/wisps-qi-rise.atlas.png": "fx/presence-kit/wisps-qi-rise.atlas.png",
  "fx/sword-array-v3/models/stress-props/cliff-rock-a.glb": "fx/forge/models/stress-props/cliff-rock-a.glb",
  "fx/sword-array-v3/models/stress-props/cliff-rock-b.glb": "fx/forge/models/stress-props/cliff-rock-b.glb",
  "fx/sword-array-v3/models/stress-props/rock-boulder.glb": "fx/forge/models/stress-props/rock-boulder.glb",
  "fx/sword-array-v3/tex/scorch_02.png": "fx/forge/tex/scorch_02.png",
  "fx/sword-array-v3/tex/smoke_01.png": "fx/forge/tex/smoke_01.png",
  "fx/sword-array-v3/tex/star_06.png": "fx/forge/tex/star_06.png",
  "fx/sword-array-v3/tex/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/recolor/crack-a.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-a.v1-white.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/recolor/crack-f.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-f.v1-white.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/recolor/glint-white.png": "fx/forge/vfx/flying-sword-v3/recolor/glint-white.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/recolor/rays-white.png": "fx/forge/vfx/flying-sword-v3/recolor/rays-white.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png",
  "fx/sword-array-v3/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png",
  "fx/sword-array-v3/vfx/metal-components/core-burst.v1-try2.alpha.png": "fx/forge/vfx/metal-components/core-burst.v1-try2.alpha.png",
  "fx/sword-array-v3/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb": "fx/sword/mass/lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
  "fx/sword-array-v3/vfx/sigils/sword/sword-arcs.v1-try2.png": "fx/formation/sigils/sword/sword-arcs.v1-try2.png",
  "fx/sword-array-v3/vfx/sigils/sword/sword-blades.v1-try2.png": "fx/formation/sigils/sword/sword-blades.v1-try2.png",
  "fx/sword-array-v3/vfx/sigils/sword/sword-core.v1-try2.png": "fx/forge/vfx/sigils/sword/sword-core.v1-try2.png",
  "fx/sword-guard-r16/models/stress-props/cliff-rock-a.glb": "fx/forge/models/stress-props/cliff-rock-a.glb",
  "fx/sword-guard-r16/models/stress-props/cliff-rock-b.glb": "fx/forge/models/stress-props/cliff-rock-b.glb",
  "fx/sword-guard-r16/models/stress-props/rock-boulder.glb": "fx/forge/models/stress-props/rock-boulder.glb",
  "fx/sword-guard-r16/tex/scorch_02.png": "fx/forge/tex/scorch_02.png",
  "fx/sword-guard-r16/tex/smoke_01.png": "fx/forge/tex/smoke_01.png",
  "fx/sword-guard-r16/tex/star_05.png": "fx/forge/tex/star_05.png",
  "fx/sword-guard-r16/tex/star_06.png": "fx/forge/tex/star_06.png",
  "fx/sword-guard-r16/tex/trace_06.png": "fx/sword/tex/trace_06.png",
  "fx/sword-guard-r16/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg": "fx/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
  "fx/sword-guard-r16/vfx/flying-sword-v3/recolor/crack-a.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-a.v1-white.png",
  "fx/sword-guard-r16/vfx/flying-sword-v3/recolor/crack-f.v1-white.png": "fx/forge/vfx/flying-sword-v3/recolor/crack-f.v1-white.png",
  "fx/sword-guard-r16/vfx/flying-sword-v3/recolor/glint-white.png": "fx/forge/vfx/flying-sword-v3/recolor/glint-white.png",
  "fx/sword-guard-r16/vfx/flying-sword-v3/recolor/rays-white.png": "fx/forge/vfx/flying-sword-v3/recolor/rays-white.png",
  "fx/sword-guard-r16/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/dustring-a.v1.png",
  "fx/sword-guard-r16/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png": "fx/forge/vfx/flying-sword-v3/rings-v1/shockring-a.v1.png",
  "fx/sword-guard-r16/vfx/metal-components/core-burst.v1-try2.alpha.png": "fx/forge/vfx/metal-components/core-burst.v1-try2.alpha.png",
  "fx/sword-guard-r16/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb": "fx/sword/mass/lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
  "fx/sword-guard-r16/vfx/sigils/sword/sword-arcs.v1-try2.png": "fx/formation/sigils/sword/sword-arcs.v1-try2.png",
  "fx/sword-guard-r16/vfx/sigils/sword/sword-blades.v1-try2.png": "fx/formation/sigils/sword/sword-blades.v1-try2.png",
  "fx/sword-guard-r16/vfx/sigils/sword/sword-core.v1-try2.png": "fx/forge/vfx/sigils/sword/sword-core.v1-try2.png",
  "fx/sword-guard-v17/swords/ember-vow.runtime.glb": "fx/forge/swords/galaxy/ember-vow.glb",
  "fx/sword-guard-v17/swords/royal.glb": "fx/forge/swords/galaxy/royal.glb",
  "fx/sword/mass/concept/sword-rain-v3/big/debris-alpha.png": "fx/forge/vfx/concept/sword-rain-v3/big/debris-alpha.png",
  "fx/sword/mass/lab/tex/light_01.png": "fx/sword/tex/light_01.png",
  "fx/sword/mass/lab/vfx/metal-components/sheath.v1-try1.png": "fx/sword/aura/metal-sheath.png",
  "fx/sword/mass/lab/vfx/metal-components/shockring.v1-try1-round.png": "fx/sword/impact/shockring-round.png",
  "fx/sword/mass/lab/vfx/metal-ult/impact-crack-b-glow.png": "fx/xiangliu/metal-ult/impact-crack-b-glow.png",
  "fx/sword/mass/lab/vfx/metal-ult/impact-crack-b.png": "fx/sword/impact/metal-crack-radial.png",
  "fx/sword/tex/smoke_07.png": "fx/forge/tex/smoke_07.png",
  "fx/van-kiem-v13/swords/c003.glb": "fx/forge/swords/c003.glb",
  "fx/van-kiem-v13/swords/c009.glb": "fx/forge/swords/c009.glb",
  "fx/van-kiem-v13/swords/c010.glb": "fx/forge/swords/c010.glb",
  "fx/van-kiem-v13/swords/c017.glb": "fx/forge/swords/c017.glb",
  "fx/van-kiem-v13/swords/c064.glb": "fx/forge/swords/c064.glb",
  "fx/xiangliu/cutin-mat/cutin-ember-drift.atlas.png": "fx/forge/vfx/cutin-mat/cutin-ember-drift.atlas.png",
  "fx/xiangliu/wood-ult/leaf.png": "fx/forge/vfx/wood-ult/leaf.png",
  "fx/xiangliu/wood-ult/sprout-leaf.png": "fx/forge/vfx/wood-ult/leaf.png",
  "hero/sword-fx-medium.glb": "hero/sword-fx-high.glb",
  "ui/thunder-seal-v3/arc-loop-2.atlas.json": "ui/thunder-seal-v3/arc-loop-1.atlas.json",
  "ui/thunder-seal-v3/arc-loop-3.atlas.json": "ui/thunder-seal-v3/arc-loop-1.atlas.json",
  "ui/thunder-seal-v3/burst-2.atlas.json": "ui/thunder-seal-v3/burst-1.atlas.json",
  "ui/thunder-seal-v3/burst-3.atlas.json": "ui/thunder-seal-v3/burst-1.atlas.json",
  "ui/thunder-seal-v3/strike-2.atlas.json": "ui/thunder-seal-v3/strike-1.atlas.json",
  "ui/thunder-seal-v3/strike-3.atlas.json": "ui/thunder-seal-v3/strike-1.atlas.json",
  "vfx/buddha/art-src/lab/vfx/cloud-puffs/cloud01.png": "fx/xiangliu/cloud-puffs/cloud01.png",
  "vfx/buddha/art-src/third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg": "fx/third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg"
};
// The release build copies unique textures from working folders to runtime URLs.
export const releaseCopies: Readonly<Record<string, string>> = {
  "vfx/buddha/art-src/lab/vfx/cloud-puffs/cloud03.png": "vfx/buddha/cloud03.png",
};

export function transferFile(url: string): string {
  if (!url.startsWith(root) || /[?#]/.test(url)) return url;
  const key = url.includes("..") ? new URL(url, "https://game.invalid").pathname : url;
  const file = key.slice(root.length);
  const copy = import.meta.env?.PROD && import.meta.env.MODE !== "xa212" ? releaseCopies[file] : undefined;
  const target = copy ?? transfers[file] ?? identicalFiles[file];
  return target ? root + target : url;
}

// Keep the original only as long as its pixels are live. Each owner can change
// its sampler and dispose its texture without invalidating another owner.
const originals = new WeakMap<Source, Texture>();
const live = new Map<string, WeakRef<Source>>();
const pending = new Map<string, Promise<Texture>>();
// The template is weakly held. Only its sampler clones own these pixels,
// including clones made by Three. Keep them alive across context restores.
export class SizedPicture extends Texture {
  private owners = { count: 0 };
  override clone(): this {
    const copy = super.clone();
    const owners = copy.owners = this.owners;
    owners.count++;
    const release = () => {
      copy.removeEventListener("dispose", release);
      if (--owners.count) return;
      originals.delete(copy.source);
      copy.image.close();
      copy.image = null;
    };
    copy.addEventListener("dispose", release);
    return copy;
  }
}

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
