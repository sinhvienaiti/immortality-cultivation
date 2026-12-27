/** Frees what a finished picture holds on the GPU: geometry, materials and every texture its materials or uniforms still point at. */
import * as THREE from "three";

const addTextures = (value: unknown, into: Set<THREE.Texture>): void => {
  if (Array.isArray(value)) { for (const one of value) addTextures(one, into); return; }
  // A render target frees its own texture; its picture may be another effect's input.
  if (value instanceof THREE.Texture && !value.isRenderTargetTexture) into.add(value);
};

/** What the renderer knows of a material: `onBeforeCompile` adds uniforms that the material itself never shows. */
export type Compiled = { get(material: THREE.Material): unknown };

function texturesOf(material: THREE.Material, into: Set<THREE.Texture>, compiled?: Compiled): void {
  for (const value of Object.values(material)) addTextures(value, into);
  if (material instanceof THREE.ShaderMaterial) for (const uniform of Object.values(material.uniforms)) addTextures(uniform?.value, into);
  const uniforms = (compiled?.get(material) as { uniforms?: Record<string, THREE.IUniform | undefined> } | undefined)?.uniforms;
  if (uniforms) for (const uniform of Object.values(uniforms)) addTextures(uniform?.value, into);
}

/** The given objects alone, not their children. Release each owner’s wrapper once. Three retains the shared Source until the last sampler user leaves. */
export function disposeParts(roots: Iterable<THREE.Object3D>, materials: Iterable<THREE.Material> = [], compiled?: Compiled): void {
  const geometries = new Set<THREE.BufferGeometry>(), owned = new Set<THREE.Material>(materials), textures = new Set<THREE.Texture>();
  for (const object of roots) {
    const { geometry, material } = object as THREE.Mesh;
    if (geometry) geometries.add(geometry);
    if (material) for (const one of Array.isArray(material) ? material : [material]) owned.add(one);
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  }
  for (const material of owned) { texturesOf(material, textures, compiled); material.dispose(); }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}

export function disposeTree(roots: Iterable<THREE.Object3D>, materials?: Iterable<THREE.Material>, compiled?: Compiled): void {
  const all: THREE.Object3D[] = [];
  for (const root of roots) root.traverse(object => all.push(object));
  disposeParts(all, materials, compiled);
}
