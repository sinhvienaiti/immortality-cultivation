import * as THREE from "three";
import { expect, it } from "vitest";
import { createGpuNeck } from "../../src/view/gpu-neck";

it("retains material shading hooks and reuses per-neck uniforms without changing the curve inputs", () => {
  const material = new THREE.MeshStandardMaterial();
  material.customProgramCacheKey = () => "original-look";
  material.onBeforeCompile = shader => { shader.uniforms.original = { value: 7 }; };
  const neck = createGpuNeck(material, 48);
  const shader = { uniforms: {}, vertexShader: "#include <beginnormal_vertex>\n#include <begin_vertex>\nvRigRest = position;", fragmentShader: "unchanged" } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const points = Array.from({ length: 49 }, (_, i) => new THREE.Vector3(i / 48, i * 2, -i));
  const before = points.map(p => p.toArray());
  neck.update(points, points, points, points, 6.5, .2);
  const data = shader.uniforms.xlP!.value as Float32Array;
  expect([...data.slice(0, 6)]).toEqual([0, 0, -0, Math.fround(1 / 48), 2, -1]);
  neck.update(points, points, points, points, 7, .3);
  expect(shader.uniforms.xlP!.value).toBe(data);
  expect(shader.uniforms.xlLength!.value).toBe(7); expect(shader.uniforms.xlSlide!.value).toBe(.3);
  expect(points.map(p => p.toArray())).toEqual(before);
  expect(shader.uniforms.original!.value).toBe(7); expect(shader.fragmentShader).toBe("unchanged");
  expect(shader.vertexShader).toContain("vRigRest = transformed;");
  expect(material.customProgramCacheKey()).toBe("original-look:gpu-neck-48");
});
