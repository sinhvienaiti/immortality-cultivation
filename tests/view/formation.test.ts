import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFormation, FORMATION_ELEMENTS, FORMATION_LAYERS, FORMATION_ROOT } from "../../src/view/fx/formation";

describe("Formation layer manifest", () => {
  it("covers the fourteen elements and the approved sword array with public URLs only", () => {
    expect(Object.keys(FORMATION_LAYERS)).toEqual([...FORMATION_ELEMENTS]);
    expect(new Set(FORMATION_ELEMENTS).size).toBe(15);
    for (const layers of Object.values(FORMATION_LAYERS)) for (const url of Object.values(layers)) {
      expect(url.startsWith(FORMATION_ROOT)).toBe(true); expect(url).not.toContain("art-src");
      expect(url).not.toMatch(/-ring-burst-(v2|m)/);
    }
  });
  it("handles flat metal paths and keeps the owner's three sword try2 selections", () => {
    expect(FORMATION_LAYERS.metal.core).toBe(FORMATION_ROOT + "sigils/metal-crack.png");
    expect(FORMATION_LAYERS.metal.grid).toBe(FORMATION_ROOT + "sigils/metal-hex.png");
    expect(FORMATION_LAYERS.sword.core).toBe(FORMATION_ROOT + "sigils/sword/sword-core.v1-try2.png");
    expect(FORMATION_LAYERS.sword.grid).toContain("sword-blades.v1-try2.png");
    expect(FORMATION_LAYERS.sword.arcs).toContain("sword-arcs.v1-try2.png");
    expect(FORMATION_LAYERS.sword.ring).toBe(FORMATION_LAYERS.metal.ring);
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mockImages(missing = false): void {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, onLoad, _progress, onError) => {
    const texture = new THREE.Texture();
    queueMicrotask(() => { if (missing) onError?.(new Error("missing")); else onLoad?.(texture); });
    return texture;
  });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: !missing, json: async () => ({ cols: 8, rows: 4, frames: 32, fps: 12 }) })));
}
describe("Formation view lifecycle", () => {
  it("unfolds, pulses and closes on caller time without allocating new materials or geometry", async () => {
    mockImages(); const form = createFormation({ element: "fire", radiusM: 4 });
    try {
      await form.ready;
      const core = form.group.getObjectByName("formation-core") as THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
      const geometry = core.geometry, material = core.material;
      form.open(10); expect(form.group.visible).toBe(false);
      form.update(0.5); expect(form.group.visible).toBe(true); expect(core.scale.x).toBeCloseTo(8 * (0.48 + 3 * 0.025));
      const base = material.uniforms.uI!.value as number; form.pulse(); expect(material.uniforms.uI!.value).toBeGreaterThan(base);
      form.close(11); form.sample(10.8); expect(form.group.visible).toBe(true);
      form.sample(12); expect(form.group.visible).toBe(false);
      expect(core.geometry).toBe(geometry); expect(core.material).toBe(material);
    } finally { form.dispose(); form.dispose(); }
  });
  it("shares the plane but keeps instance buffers and independent uniforms safe across disposal", async () => {
    mockImages(); const a = createFormation({ element: "ice", radiusM: 4 }), b = createFormation({ element: "ice", radiusM: 4, onGround: false });
    try {
      await Promise.all([a.ready, b.ready]);
      const core = (f: typeof a) => f.group.getObjectByName("formation-core") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      expect(core(a).geometry).toBe(core(b).geometry); expect(core(a).material).not.toBe(core(b).material);
      const mote = a.group.children.find(o => (o as THREE.Mesh).geometry?.getAttribute("iMote")) as THREE.Mesh;
      expect(mote.geometry.getAttribute("position")).not.toBe(core(a).geometry.getAttribute("position"));
      const planeDisposed = vi.fn(); core(b).geometry.addEventListener("dispose", planeDisposed);
      a.dispose(); expect(planeDisposed).not.toHaveBeenCalled(); b.open(0); b.update(1); expect(b.group.visible).toBe(true);
      b.setHole(1, 2, 3); expect(core(b).material.uniforms.uHole!.value.toArray()).toEqual([1, 2, 3]);
      const tex = core(b).material.uniforms.uTex!.value as THREE.Texture; expect(tex.generateMipmaps).toBe(true);
      const ring = b.group.getObjectByName("formation-ring") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      expect((ring.material.uniforms.uTex!.value as THREE.Texture).generateMipmaps).toBe(false);
      b.group.updateMatrixWorld(true); const normal = new THREE.Vector3(0, 0, 1).transformDirection(core(b).matrixWorld); expect(normal.z).toBeCloseTo(1);
      b.dispose(); expect(planeDisposed).toHaveBeenCalledTimes(1);
    } finally { a.dispose(); b.dispose(); }
  });
  it("resolves missing optional media quietly and draws no loaded layer", async () => {
    mockImages(true); const form = createFormation({ element: "sword", radiusM: 3 });
    try {
      await expect(form.ready).resolves.toBeDefined(); form.open(0); form.update(1);
      for (const name of ["core", "grid", "arcs", "ring"]) expect(form.group.getObjectByName(`formation-${name}`)!.visible).toBe(false);
      for (const object of form.group.children) {
        const mat = (object as THREE.Mesh).material as THREE.ShaderMaterial;
        if (object.name.startsWith("formation-mist")) expect(mat.uniforms.uI!.value).toBe(0);
      }
    } finally { form.dispose(); }
  });
});
