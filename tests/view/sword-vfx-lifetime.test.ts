import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Renderer3D } from "../../src/view/renderer";
import { SwordSkillFx, type SwordSkillTextures } from "../../src/view/skills/sword-skills";
import { createSwords } from "../../src/view/swords";

function rainFixture() {
  const layer = new THREE.Group(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
  camera.position.set(0, 40, 25); camera.lookAt(0, 0, -6); camera.updateMatrixWorld();
  const texture = new THREE.Texture();
  const textures = Object.fromEntries(["glow", "flare", "star", "spark", "trace", "slash", "mote", "smoke", "splash", "scorch", "ring", "shock", "halo", "twirl"].map(k => [k, texture])) as unknown as SwordSkillTextures;
  const fail = () => { throw Error("View-only rain must not run lab combat"); };
  const fx = new SwordSkillFx({ layer, camera,
    targets: { size: 0, hit: fail, nearest: fail, alive: () => false, x: () => 0, z: () => -8, midY: () => 1, radius: () => 1, tier: () => 1, inCircle: fail, inCapsule: fail },
    hand: out => { out.set(0, 1.2, 0); }, caster: out => { Object.assign(out, { x: 0, z: 0, fx: 0, fz: -1 }); },
    flash() {}, impulse() {}, hitStop() {}, play: fail, moveCaster: fail,
  }, textures, "medium", { externalSwords: 1 });
  const layers = fx as unknown as {
    gate: { mesh: THREE.Mesh; look: { alpha: number } };
    heaven: { mesh: THREE.InstancedMesh };
    worldGate: { mesh: THREE.InstancedMesh };
    rainStrips: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry> };
  };
  return { fx, layers, dispose() { fx.disposeWorld(); texture.dispose(); } };
}

describe("xa68 sword VFX lifetimes", () => {
  it("closes the gate and columns on the cast clock and returns the giant sword after the aftermath", () => {
    const { fx, layers, dispose } = rainFixture();
    fx.rainWorld(0, -8, 9, 1, false);
    expect(layers.gate.look.alpha).toBe(1); // Approved peak is unchanged.
    expect(layers.rainStrips.mesh.geometry.instanceCount).toBe(4);
    fx.rainWorld(0, -8, 9, 2.81, false);
    expect(layers.rainStrips.mesh.geometry.instanceCount).toBe(0);
    fx.rainWorld(0, -8, 9, 2.91, false);
    expect(layers.gate.mesh.visible).toBe(false);
    expect(layers.worldGate.mesh.count).toBe(0);
    fx.rainWorld(0, -8, 9, 3.91, false);
    expect(layers.heaven.mesh.count).toBe(0);
    expect(layers.rainStrips.mesh.geometry.instanceCount).toBe(0);
    dispose();
  });

  it("hides the preceding giant sword when a new rain starts before the old aftermath ends", () => {
    const { fx, layers, dispose } = rainFixture();
    fx.rainWorld(0, -8, 9, 2.1, false);
    expect(layers.heaven.mesh.count).toBe(1);
    fx.rainWorld(4, -12, 9, 0.1, false);
    expect(layers.heaven.mesh.count).toBe(0);
    fx.rainWorld(4, -12, 9, 1.75, false);
    expect(layers.heaven.mesh.count).toBe(1);
    dispose();
  });

  it("clears both the legacy glow and the entire ribbon history after its display-time peak during hit-stop and reuse", () => {
    const renderer = { layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
    const swords = createSwords(renderer, 1);
    const glow = renderer.layers.fx.getObjectByName("sword-glows") as THREE.Mesh;
    const ribbon = renderer.layers.fx.getObjectByName("sword-trails") as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    const head = glow.geometry.getAttribute("iHead");
    const ring = ribbon.material.uniforms.uRing!.value.image.data as Float32Array;
    swords.dress!(0);
    for (let batch = 0; batch < 3; batch++) {
      expect(swords.volley(1, 0, 0, 0, -8, false, 4, 5, 0.3)).toBe(1);
      swords.update(1 / 60);
      expect(head.getW(0)).toBeCloseTo(2.4);
      expect(ring.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
      for (let frame = 0; frame < 4; frame++) { swords.dress!(1 / 60); swords.update(0); }
      expect(head.getW(0)).toBe(0);
      expect(ring.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true);
      for (let frame = 0; frame < 300; frame++) { swords.dress!(1 / 60); swords.update(1 / 60); }
      expect(swords.live).toBe(0);
    }
    swords.dispose();
  });
});

it("releases both ribbon programs even when prewarm restored the light material", () => {
  const { fx, dispose } = rainFixture();
  const ribbon = fx.ribbonMesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const light = ribbon.material;
  let silk = light;
  fx.prewarmAura({ compile() { silk = ribbon.material; } } as unknown as THREE.WebGLRenderer, new THREE.Camera());
  expect(silk).not.toBe(light);
  expect(ribbon.material).toBe(light);
  const releases = [0, 0];
  [light, silk].forEach((mat, i) => mat.addEventListener("dispose", () => { releases[i] = releases[i]! + 1; }));
  dispose();
  expect(releases).toEqual([1, 1]);
});
