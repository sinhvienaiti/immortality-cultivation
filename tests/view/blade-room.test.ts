import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { bladeRoom } from "../../src/view/blade-room";

it("rebakes blade reflections after each context loss and stops listening at teardown", () => {
  const canvas = new EventTarget();
  const targets: THREE.WebGLRenderTarget[] = [];
  const spy = vi.spyOn(THREE.PMREMGenerator.prototype, "fromScene").mockImplementation(() => {
    const target = new THREE.WebGLRenderTarget(4, 4);
    targets.push(target);
    return target;
  });
  try {
    const blade = new THREE.MeshStandardMaterial();
    const other = new THREE.MeshStandardMaterial();
    const env = bladeRoom({ domElement: canvas, compile: vi.fn() } as unknown as THREE.WebGLRenderer, [blade, other]);
    blade.envMap = env.texture;
    for (let i = 1; i <= 2; i++) {
      canvas.dispatchEvent(new Event("webglcontextrestored"));
      expect(blade.envMap).toBe(targets[i]!.texture);
      expect(other.envMap).toBeNull();
    }
    const dispose = vi.spyOn(targets[2]!, "dispose");
    env.dispose();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(dispose).toHaveBeenCalledOnce();
    expect(targets).toHaveLength(3);
  } finally { spy.mockRestore(); }
});
