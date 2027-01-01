import { disposePrivate } from "./match-resources";
/** Release private GPU resources, including samplers reachable only through shader uniforms. */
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
export function disposeParts(roots: Iterable<THREE.Object3D>, materials: Iterable<THREE.Material> = [], compiled?: Compiled, extra: Iterable<THREE.Texture> = []): void {
  const geometries = new Set<THREE.BufferGeometry>(), owned = new Set<THREE.Material>(materials), textures = new Set<THREE.Texture>(extra);
  for (const object of roots) {
    const { geometry, material } = object as THREE.Mesh;
    if (geometry) geometries.add(geometry);
    if (material) for (const one of Array.isArray(material) ? material : [material]) owned.add(one);
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  }
  for (const material of owned) { texturesOf(material, textures, compiled); disposePrivate(material); }
  for (const geometry of geometries) disposePrivate(geometry);
  for (const texture of textures) disposePrivate(texture);
}

export function disposeTree(roots: Iterable<THREE.Object3D>, materials?: Iterable<THREE.Material>, compiled?: Compiled, extra?: Iterable<THREE.Texture>): void {
  const all: THREE.Object3D[] = [];
  for (const root of roots) root.traverse(object => all.push(object));
  disposeParts(all, materials, compiled, extra);
}
