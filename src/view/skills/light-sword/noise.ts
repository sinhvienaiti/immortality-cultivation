import { grainPixels } from "../forge/grain";
import { ownedElsewhere } from "../../match-resources";
// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts sha256 96496269a171 @22/12/2026 (buildNoise unchanged).
/** The one grain texture of the light-sword family, shared by every kit on a stage. */
import * as THREE from "three";

/** Tileable grain: R fbm, G ridged fbm (filaments), B fine fbm, A cells. Built once per stage (createNoise). */
export function buildNoise(size = 256): THREE.DataTexture {
  const px = grainPixels(size);
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export interface SharedNoise {
  /** The uniform every shader reads; null until the first kit asks for it. */
  readonly uniform: { value: THREE.Texture | null };
  /** Builds the texture once (a kit does this; tens of milliseconds, so in prep). */
  ensure(): THREE.Texture;
  dispose(): void;
}

export function createNoise(build: () => THREE.Texture = buildNoise): SharedNoise {
  const uniform: { value: THREE.Texture | null } = { value: null };
  return {
    uniform,
    ensure: () => uniform.value ??= ownedElsewhere(build()),
    dispose() { uniform.value?.dispose(); uniform.value = null; },
  };
}
