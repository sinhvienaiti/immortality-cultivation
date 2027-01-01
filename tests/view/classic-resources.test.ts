import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { Renderer3D } from "../../src/view/renderer";
import { createStageView } from "../../src/view/stage";
import { createGroundTalismans } from "../../src/view/talisman-ground";
import { createTelegraphView } from "../../src/view/telegraphs";
import { TestDocument } from "../ui/word-fx-dom";

function host(): Renderer3D {
  const ownerDocument = Object.assign(new TestDocument(), { querySelector: () => null });
  return { canvas: { ownerDocument }, layers: { ground: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D;
}

it("releases the stage ramp once without invalidating the other stage", () => {
  const open = () => {
    const view = createStageView(host());
    const maps = new Set<THREE.Texture>();
    view.group.traverse(node => {
      if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshToonMaterial && node.material.gradientMap)
        maps.add(node.material.gradientMap);
    });
    expect(maps.size).toBe(1);
    const disposed = vi.fn();
    [...maps][0]!.addEventListener("dispose", disposed);
    return { view, disposed };
  };
  const a = open(), b = open();
  a.view.dispose();
  expect(a.disposed).toHaveBeenCalledTimes(1);
  expect(b.disposed).not.toHaveBeenCalled();
  b.view.dispose();
  expect(b.disposed).toHaveBeenCalledTimes(1);
});

for (const [name, create] of [
  ["telegraphs", createTelegraphView],
  ["talismans", (r: Renderer3D) => createGroundTalismans(r, 0, () => false)],
] as const) {
  it(`releases the ${name} sprite buffer once and leaves Three and the other pool intact`, () => {
    const loader = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
    const shared = new THREE.Sprite().geometry;
    const touched = vi.fn();
    shared.addEventListener("dispose", touched);
    const open = () => {
      const r = host(), view = create(r);
      const sprites: THREE.Sprite[] = [];
      r.layers.fx.traverse(o => { if (o instanceof THREE.Sprite) sprites.push(o); });
      expect(sprites.length).toBeGreaterThan(1);
      expect(new Set(sprites.map(s => s.geometry)).size).toBe(1);
      const geometry = sprites[0]!.geometry, disposed = vi.fn();
      geometry.addEventListener("dispose", disposed);
      return { view, disposed, geometry };
    };
    try {
      const a = open(), b = open();
      expect(a.geometry === shared).toBe(false);
      a.view.dispose();
      expect(a.disposed).toHaveBeenCalledTimes(1);
      expect(b.disposed).not.toHaveBeenCalled();
      b.view.dispose();
      expect(b.disposed).toHaveBeenCalledTimes(1);
      expect(touched).not.toHaveBeenCalled();
    } finally {
      shared.removeEventListener("dispose", touched);
      loader.mockRestore();
    }
  });
}
