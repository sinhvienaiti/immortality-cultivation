import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REDUCED_VFX, reducedParticleCount, reducedVfx } from "../../src/view/reduced-motion";
import { createFormation } from "../../src/view/fx/formation";
import { HeroFormations } from "../../src/view/skills/hero-formations";
import { SpriteBatch as XiangliuBatch } from "../../src/view/xiangliu-fx/skill-fx";
import { SpriteBatch, FlakeBatch } from "../../src/view/skills/frost-rain-parts";

describe.each(Object.keys(REDUCED_VFX) as (keyof typeof REDUCED_VFX)[])("%s reduced policy", system => {
  it("keeps the main shape, damage footprint and attack warning; drops camera and full-frame motion", () => {
    const motion = reducedVfx(system, true);
    expect(motion.rules).toEqual({ mainShape: "keep", damageArea: "keep", warningBeat: "keep",
      particles: "soften", debris: "soften", screenShake: "drop", fullFrameFlash: "drop", motionBlur: "drop" });
    expect(motion).toMatchObject({ count: .5, speed: .6, screenShake: false, fullFrameFlash: false, motionBlur: false });
    expect(reducedVfx(system, false)).toMatchObject({ count: 1, speed: 1, screenShake: true, fullFrameFlash: true, motionBlur: true });
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mockImages() {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, onLoad) => {
    const texture = new THREE.Texture(); queueMicrotask(() => onLoad?.(texture)); return texture;
  });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ cols: 8, rows: 4, frames: 32, fps: 12 }) })));
}

it("halves odd populations downward, including a single particle", () => {
  expect([0, 1, 5, 60].map(n => reducedParticleCount(n, true))).toEqual([0, 0, 2, 30]);
});

it("formation and hero arrays halve motes and mist while preserving size and the release beat", async () => {
  mockImages(); const form = createFormation({ element: "ice", radiusM: 4 });
  const layer = new THREE.Group(), hero = new HeroFormations(layer);
  try {
    await Promise.all([form.ready, hero.ready]);
    form.open(0); form.sample(1);
    const core = form.group.getObjectByName("formation-core") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const size = core.scale.x, base = core.material.uniforms.uI!.value;
    form.pulse(1); form.sample(1, 1, 1, true);
    expect(core.scale.x).toBe(size); expect(core.material.uniforms.uI!.value).toBeGreaterThan(base);
    expect(core.rotation.z).toBe(0);
    expect(form.group.children.filter(o => o.name.startsWith("formation-mist-") && o.visible)).toHaveLength(8);
    const motes = form.group.children.find(o => (o as THREE.Mesh).geometry?.getAttribute("iMote")) as THREE.Mesh<THREE.InstancedBufferGeometry>;
    expect(motes.geometry.instanceCount).toBe(30);
    const full = createFormation({ element: "ice", radiusM: 4 });
    try {
      await full.ready; full.open(0); full.sample(1, 1, .6);
      const other = full.group.children.find(o => (o as THREE.Mesh).geometry?.getAttribute("iMote")) as THREE.Mesh;
      expect(Array.from(motes.geometry.getAttribute("iMote").array)).toEqual(Array.from(other.geometry.getAttribute("iMote").array));
    } finally { full.dispose(); }
    hero.release("cast", "lac-kiem-tran", 0, 0, 0, 2);
    hero.sample(1, 0, 0, true);
    const heroMotes = layer.children[0]!.children.find(o => (o as THREE.Mesh).geometry?.getAttribute("iMote")) as THREE.Mesh<THREE.InstancedBufferGeometry>;
    expect(heroMotes.geometry.instanceCount).toBe(30);
    form.sample(1, 1, 1, false); expect(motes.geometry.instanceCount).toBe(60);
  } finally { form.dispose(); hero.dispose(); }
});

it("Frost particle and snow batches retain half the visible sprites and restore full counts live", () => {
  mockImages(); const group = new THREE.Group();
  const sprites = new SpriteBatch(group, "/xa43-glint.png", 20, 1, true);
  const snow = new FlakeBatch(group, "/xa43-snow.png", 20, 4, 4);
  for (const reduced of [false, true, false]) {
    sprites.begin(reduced); snow.begin(reduced);
    for (let i = 0; i < 10; i++) {
      sprites.add(i, 1, 0, 1, 1, 0, 1);
      snow.add(i, 1, 0, 1, 0, 1, 0, 1, 0, 0);
    }
    sprites.commit(); snow.commit();
    expect(sprites.mesh.count).toBe(reduced ? 5 : 10); expect(snow.mesh.count).toBe(reduced ? 5 : 10);
  }
  for (const mesh of [sprites.mesh, snow.mesh]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
});

it("Xiangliu halves particles, moves at 0.6 speed and keeps the original lifetime", () => {
  const full = new XiangliuBatch(8, [1, 1], true, 0, "full");
  const soft = new XiangliuBatch(8, [1, 1], true, 0, "soft");
  try {
    for (const batch of [full, soft]) for (let i = 0; i < 6; i++) {
      Object.assign(batch.spawn()!, { x: 0, y: 1, z: 0, vx: 10, vy: 0, vz: 0, life: 1 });
    }
    full.step(.1); soft.step(.1, true); full.flush(); soft.flush();
    expect(full.mesh.geometry.instanceCount).toBe(6); expect(soft.mesh.geometry.instanceCount).toBe(3);
    expect(soft.mesh.geometry.getAttribute("iPos").getX(0)).toBeCloseTo(full.mesh.geometry.getAttribute("iPos").getX(0) * .6);
    full.step(1); soft.step(1, true); full.flush(); soft.flush();
    expect(full.mesh.geometry.instanceCount).toBe(0); expect(soft.mesh.geometry.instanceCount).toBe(0);
  } finally { full.dispose(); soft.dispose(); }
});
