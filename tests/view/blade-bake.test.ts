import * as THREE from "three";
import { expect, it } from "vitest";
import { bakeBlade, bladeFromObject } from "../../src/view/skills/blades";

it("welds across task boundaries exactly like the synchronous blade bake", async () => {
  const root = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32));
  const options = { keepUv: true, map: new THREE.Matrix4().makeScale(.4, 1, .5) };
  const expected = bladeFromObject(root, {}, options)!;
  const actual = (await bakeBlade(root, {}, options))!;
  expect(actual.index!.array).toEqual(expected.index!.array);
  for (const name of Object.keys(expected.attributes)) {
    expect(actual.getAttribute(name).array).toEqual(expected.getAttribute(name).array);
  }
  expect(actual.userData.bladeMap).toEqual(expected.userData.bladeMap);
});
