import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TalismanTier } from "../../src/content/types";
import { TalismanLight, TalismanLightArt, talismanStrands } from "../../src/view/talisman-light";

afterEach(() => vi.restoreAllMocks());

function setup() {
  const textures: THREE.Texture[] = [];
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => {
    const texture = new THREE.Texture(); textures.push(texture); return texture as never;
  });
  const parent = new THREE.Group(), art = new TalismanLightArt(() => {}), light = new TalismanLight(parent, art);
  const group = parent.children[0]!, meshes = group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  const step = (seconds: number, reduced = false) => { for (let t = 0; t < seconds - 1e-6; t += .05) light.update(.05, new THREE.PerspectiveCamera(), 1, reduced); };
  const strands = () => meshes.filter(mesh => mesh.visible && mesh.material.uniforms.life);
  return { textures, parent, art, light, group, meshes, step, strands };
}

describe("ground talisman light", () => {
  it.each([["mortal", 3, 2], ["spirit", 4, 3], ["heaven", 5, 4]] as const)("%s shows %i strands, %i in reduced motion", (tier: TalismanTier, full, still) => {
    const { light, step, strands } = setup();
    light.show(1, 2, 3, tier); step(.5);
    expect(strands()).toHaveLength(full);
    step(.05, true);
    expect(strands()).toHaveLength(still);
    expect(talismanStrands(["mortal", "spirit", "heaven"].indexOf(tier), true)).toBe(still);
  });

  it("holds still in reduced motion", () => {
    const { light, step, strands } = setup();
    light.show(1, 0, 0, "heaven"); step(1.2, true);
    const read = () => strands().map(mesh => [...mesh.position.toArray(), mesh.material.uniforms.time!.value, mesh.material.uniforms.amount!.value]);
    const before = read(); step(1, true);
    expect(read()).toEqual(before);
  });

  it("melts where the item lay, then is free for the next drop", () => {
    const { light, group, step } = setup();
    expect(light.busy).toBe(false);
    light.show(7, 4, 5, "spirit"); step(.6);
    light.release(); step(.25);
    expect(group.visible).toBe(true); expect(light.busy).toBe(true);
    expect(group.position.toArray()).toEqual([4, 0, 5]);
    step(.35);
    expect(group.visible).toBe(false); expect(light.busy).toBe(false);
  });

  it("frees its materials, then the shared art", () => {
    const { textures, parent, art, light, meshes } = setup();
    const freed = vi.fn(), shared = vi.fn(), all = [...meshes];
    for (const mesh of all) mesh.material.addEventListener("dispose", freed);
    light.dispose();
    expect(freed).toHaveBeenCalledTimes(all.length); expect(parent.children).toHaveLength(0);
    for (const item of [art.plane, ...textures]) (item as THREE.Texture).addEventListener("dispose", shared);
    art.dispose();
    expect(shared).toHaveBeenCalledTimes(3);
  });
});
