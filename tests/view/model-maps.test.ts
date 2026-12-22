import * as THREE from "three";
import { expect, it } from "vitest";
import { prepareModelMaps, usePackedMetalness } from "../../src/view/model-maps";

it("shares texture sources across two loads of the same GLB with independent disposal", async () => {
  async function load(url: string) {
    const rm = new THREE.DataTexture();
    const material = new THREE.MeshStandardMaterial({
      map: new THREE.DataTexture(), normalMap: new THREE.DataTexture(), roughnessMap: rm, metalnessMap: rm,
    });
    await prepareModelMaps(new THREE.Mesh(new THREE.BufferGeometry(), material), url, "taotie");
    return material;
  }
  const a = await load("body.glb"), b = await load("body.glb"), c = await load("other.glb");
  for (const slot of ["map", "normalMap", "roughnessMap"] as const) {
    expect(a[slot]).not.toBe(b[slot]);
    expect(a[slot]!.source.uuid).toBe(b[slot]!.source.uuid);
    expect(a[slot]!.source.uuid).not.toBe(c[slot]!.source.uuid);
    a[slot]!.dispose();
    expect(b[slot]!.image).toBeDefined();
  }
  expect(b.metalnessMap).toBe(b.roughnessMap);
});

it("uses R for metallic on a cloned RG material while retaining its shader hooks", () => {
  const rm = new THREE.DataTexture(null, 1, 1, THREE.RGFormat);
  const m = new THREE.MeshStandardMaterial({ metalnessMap: rm, roughnessMap: rm }).clone();
  m.onBeforeCompile = s => { s.fragmentShader += "\n// existing hook"; };
  usePackedMetalness(m);
  const shader = { fragmentShader: "#include <metalnessmap_fragment>" } as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  expect(shader.fragmentShader).toContain("texelMetalness.r");
  expect(shader.fragmentShader).toContain("existing hook");
  expect(m.roughnessMap).toBe(rm);
});

it("ignores untextured sword fittings when sharing the hero body", async () => {
  const load = async () => {
    const scene = new THREE.Group();
    const map = new THREE.DataTexture();
    const body = new THREE.MeshStandardMaterial({ map, roughnessMap: new THREE.DataTexture() });
    scene.add(new THREE.Mesh(new THREE.BufferGeometry(), body), new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial()));
    await prepareModelMaps(scene, "hero.glb", "hero");
    return map.source.uuid;
  };
  expect(await load()).toBe(await load());
});
