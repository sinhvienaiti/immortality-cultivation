import * as T from "three";
import { HERO_ASSETS } from "../../../src/content/hero-assets";
import { loadSwordModels, overlayModel } from "../../../src/view/skills/blades";
import { profileTexture } from "../../../src/view/skills/sword-aura";

// Only exact cache entries qualify, never every texture with the same URL or type.
export async function sharedResources(id: string) {
  const resources: (T.Material | T.Texture)[] = [];
  if (id === "thien-ha-kiem-vu") {
    const model = HERO_ASSETS.sword;
    const { full, lod } = await loadSwordModels({ model, swarm: model.replace(".glb", "-fx-high.glb") });
    resources.push(profileTexture(full.aura));
    for (const blade of [full, lod]) {
      resources.push(overlayModel(blade).material);
      for (const v of Object.values(blade.material)) if (v instanceof T.Texture) resources.push(v);
    }
  }
  if (["thien-thach", "hoa-tu-quyet", "van-phong-van", "mua-kiem"].includes(id)) {
    const { volumeNoise } = await import("../../../src/view/skills/volume-noise");
    resources.push(volumeNoise());
  }
  return resources;
}
