import { disposePrivate } from "./match-resources";
import { Texture, type Material } from "three";

// Cached models outlive a renderer. Their dispose listeners must not.
// Keep only weak handles so a dropped model (including an overlay) can still die.
const materials = new Set<WeakRef<Material>>();
export function trackBlade(material: Material) {
  materials.add(new WeakRef(material));
}
export function releaseBladeMaterials() {
  const textures = new Set<Texture>();
  for (const ref of materials) {
    const material = ref.deref();
    if (!material) { materials.delete(ref); continue; }
    for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    disposePrivate(material);
  }
  for (const texture of textures) disposePrivate(texture);
}
