import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BURST, CLOSE, DOWN, END, HIT, tickOf } from "../../src/content/data/earth-clock";
import { EARTH_DOME, EARTH_SCALE, EARTHSPLITTER } from "../../src/content/data/earthsplitter";
import type { BeastState } from "../../src/content/types";
import { CLIP, createCrowd, type CrowdInstance } from "../../src/view/crowd";
import type { Renderer3D } from "../../src/view/renderer";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import { EARTH_LOOK } from "../../src/view/skills/forge/earth-look";
import type { ForgePage } from "../../src/view/skills/forge/view";
import { touchFoe } from "../../src/view/world-touch";
import { clearField, filmField, HERO } from "./film-field";

vi.mock("../../src/view/game-assets", () => ({
  gameImages: { loadAsync: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  gameModels: { loadAsync: async () => { const scene = new THREE.Group(), map = new THREE.DataTexture(new Uint8Array(4), 1, 1); map.userData.bladeTones = [.03, .5]; scene.add(new THREE.Mesh(new THREE.BoxGeometry(.08, 1, .03, 4, 40, 2), new THREE.MeshStandardMaterial({ map }))); return { scene }; } },
}));

const field = (reduced = false) => filmField("kiem-tho", EARTH_LOOK, 10530, reduced);
afterEach(clearField);

describe("Earthsplitter on the game's field", () => {
  it("plays the law's clock at the law's size, to the law's end", async () => {
    expect(EARTH_LOOK.scale).toBe(EARTH_SCALE); expect(SKILL_VIEWS["kiem-tho"].backdropTicks).toBe(tickOf(END));
    const { view, start, to } = await field(), inner = view.inner as { clock: number }; start(); to(tickOf(HIT) + 1); expect(inner.clock * 60).toBeCloseTo(tickOf(HIT) + 1, 6); to(tickOf(END) - 1); expect(view.live).toBe(true); to(tickOf(END) + 1); expect(view.live).toBe(false);
  });

  it("stabs, closes and bursts where the rules strike", async () => {
    const { start, to, find, inWorld } = await field(), at = (name: string) => inWorld(find(name).material.uniforms.uAt!.value as THREE.Vector3), stab = HERO.z - EARTHSPLITTER.effect.minMm / 1000, great = EARTHSPLITTER.effect.strikes.find(s => s.great)!; start();
    to(200); expect(at("es-teeth").z).toBeCloseTo(stab - EARTH_DOME.alongMm / 1000, 1); expect(at("es-teeth").x).toBeCloseTo(HERO.x, 5); to(300); expect(at("es-pit-wall").z).toBeCloseTo(stab - great.alongMm / 1000, 1); expect((find("es-pit-wall").material.uniforms.uR!.value as number) * EARTH_SCALE * 1000).toBeLessThan(great.radiusMm);
  });

  it("breaks the game's own ground: it is photographed without foes, plants and effects, and nothing of a lab court is drawn", async () => {
    const { scene, start, to, find, shots, foeMesh, other } = await field(); start(); expect(shots).toHaveLength(1); expect(shots[0]).toContain("ground-field"); for (const n of ["foe", "ice", "open-scatter-a", "earth-sword"]) expect(shots[0]).not.toContain(n);
    expect(foeMesh.visible && other.visible && scene.getObjectByName("open-scatter")!.visible).toBe(true); to(tickOf(DOWN) + 2); expect(shots).toHaveLength(1); expect(find("band-floor").visible).toBe(true); expect(find("band-floor").material.uniforms.uPrint!.value).toBeInstanceOf(THREE.Texture);
    expect(foeMesh.renderOrder).toBeGreaterThan(5.3); expect(other.renderOrder).toBeGreaterThan(foeMesh.renderOrder); // they stand on the broken floor
  });

  it("takes that picture in full light while another skill has darkened the world, and keeps the pieces as dark as the ground beside them", async () => {
    const { start, to, find, levels, sun, taken, lamps } = await field(); levels.light = .25; sun.intensity = 1.5 * .25; lamps.set("ice", 0, HERO, new THREE.Color(0x88aaff), 40); start(); expect(taken.slice(-2)).toEqual([1.5, 0]); expect([sun.intensity, lamps.lights[0]!.intensity]).toEqual([.375, 40]);
    const dim = () => find("band-floor").material.uniforms.uDim!.value as number; to(60); expect(dim()).toBe(.25); levels.light = 1; to(61); expect(dim()).toBeGreaterThan(.4); lamps.drop("ice");
  });

  it("gives everything back at its end, and when it is stopped at any moment", async () => {
    const { scene, view, start, to, lamps, dims, other, foeMesh } = await field(), disc = scene.getObjectByName("open-formation-disc")!, plants = scene.getObjectByName("open-scatter")!.children.map(o => (o as THREE.InstancedMesh).instanceMatrix.array.slice());
    const whole = () => { expect(disc.visible).toBe(true); expect([foeMesh.renderOrder, other.renderOrder]).toEqual([0, 1]); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(dims.at(-1)).toBe(1); expect(scene.getObjectByName("earth-sword")!.visible).toBe(false); scene.getObjectByName("open-scatter")!.children.forEach((o, i) => expect((o as THREE.InstancedMesh).instanceMatrix.array).toEqual(plants[i])); };
    for (const age of [20, 150, 230, tickOf(BURST) + 2, 330, tickOf(CLOSE) + 20]) { start(); to(age); view.clear(false); whole(); }
    start(); to(tickOf(BURST) + 6); expect(lamps.lights.some(l => l.intensity > 0)).toBe(true); to(tickOf(END) + 2); whole();
  }, 60_000);

  it("only bends the picture of a foe: he is drawn home when it is over, and the rules' place is never touched", async () => {
    const { start, to } = await field(), foe = { slot: 4, serial: 9 } as unknown as BeastState, drawn = (): CrowdInstance => ({ x: 4, y: 0, z: -30, heading: 0, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1.25, lift: 0, lean: 0, knockX: 0, knockZ: 0 }); let low = 0; start();
    to(tickOf(END) + 2, () => { const d = drawn(); touchFoe(foe, d); expect([d.x, d.z]).toEqual([4, -30]); expect(Math.abs(d.size - 1.25)).toBeLessThan(1e-3); low = Math.min(low, d.lift!); }); expect(low).toBeLessThan(-1); /* he stands over the melt and goes down with it */
    const after = drawn(); touchFoe(foe, after); expect(after).toEqual(drawn());
  });

  it("fades the contact shadow of a foe who goes down with the melt, instead of blowing it up over the hole", () => {
    const crowd = createCrowd({ layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() } } as unknown as Renderer3D, "procedural", { capacity: 4, models: false, openArena: () => true }); crowd.add(0, "phong-lang");
    try {
      const mesh = crowd.group.getObjectByName("crowd-shadows") as THREE.Mesh<THREE.InstancedBufferGeometry>, data = mesh.geometry.getAttribute("iData"), at = (lift: number) => { crowd.set(0, { x: 0, y: 0, z: -10, heading: 0, clip: CLIP.move, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1, lift }); crowd.update(0); return mesh.geometry.instanceCount ? [data.getX(0), data.getY(0)] : null; };
      const [size] = at(0)!; expect(at(-.5)).toEqual([size, .5]); for (const deep of [-1, -2.8, -2.86, -4]) expect(at(deep)).toBeNull(); expect(at(0)).toEqual([size, 1]);
    } finally { crowd.dispose(); }
  });

  it("keeps the stone under the hero still where he steps, and leaves the film as it is while he stands", async () => {
    const { man, start, to, find } = await field(), stand = () => find("band-floor").material.uniforms.uStand!.value as THREE.Vector3; start(); to(60); expect(stand().z).toBe(0); to(90, () => { man.z -= .1; }); expect(stand().z).toBe(1); to(92); const at = stand(); expect(at.x).toBeCloseTo(0, 5); expect(at.y).toBeCloseTo(9.2 - 3 / EARTH_SCALE, 1);
  });

  it("raises one mountain only: beside a self of the hero nothing is drawn, and it ends with the law", () => {
    const parent = new THREE.Group(), self = EARTH_LOOK.make(parent, { echo: true } as unknown as ForgePage, "", false); self.cast(1); expect(self.active).toBe(true); expect(parent.children[0]!.children).toHaveLength(0);
    for (let i = 0; i < tickOf(END) - 1; i++) self.update(1 / 60); expect(self.active).toBe(true); self.update(2 / 60); expect(self.active).toBe(false);
  });

  it("runs with reduced motion", async () => { const { view, start, to } = await field(true); start(); to(tickOf(END) + 2); expect(view.live).toBe(false); });
});
