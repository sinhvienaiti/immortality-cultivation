import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TIDEBREAKER, WATER_SCALE } from "../../src/content/data/tidebreaker";
import { BLOW, CALL, END, HIT, LEFT, MEETS, MEND, TURN, tickOf } from "../../src/content/data/water-clock";
import type { BeastState } from "../../src/content/types";
import type { CrowdInstance } from "../../src/view/crowd";
import { SKILL_VIEWS } from "../../src/view/skills/skill-views";
import type { ForgePage } from "../../src/view/skills/forge/view";
import { WATER_LOOK } from "../../src/view/skills/forge/water-look";
import { touchFoe } from "../../src/view/world-touch";
import { clearField, filmField, HERO } from "./film-field";

vi.mock("../../src/view/game-assets", () => ({
  gameImages: { loadAsync: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  gameModels: { loadAsync: async () => { const scene = new THREE.Group(), map = new THREE.DataTexture(new Uint8Array(4), 1, 1); map.userData.bladeTones = [.03, .5]; scene.add(new THREE.Mesh(new THREE.BoxGeometry(.08, 1, .03, 4, 40, 2), new THREE.MeshStandardMaterial({ map }))); return { scene }; } },
}));

const field = (reduced = false, aspect?: number) => filmField("kiem-thuy", WATER_LOOK, TIDEBREAKER.effect.minMm, reduced, aspect);
afterEach(clearField);
/** The corners of the picture on the ground, in the world. */
const corners = (camera: THREE.PerspectiveCamera) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => { const p = new THREE.Vector3(x, y, .5).unproject(camera).sub(camera.position); return p.multiplyScalar(-camera.position.y / p.y).add(camera.position); });

describe("Tidebreaker on the game's field", () => {
  it("plays the law's clock at the law's size, to the law's end", async () => {
    expect(WATER_LOOK.scale).toBe(WATER_SCALE); expect(SKILL_VIEWS["kiem-thuy"].backdropTicks).toBe(tickOf(END));
    const { view, start, to } = await field(), inner = view.inner as { clock: number }; start(); to(tickOf(HIT) + 1); expect(inner.clock * 60).toBeCloseTo(tickOf(HIT) + 1, 6); to(tickOf(END) - 1); expect(view.live).toBe(true); to(tickOf(END) + 1); expect(view.live).toBe(false);
  });

  it("falls and tears the sea open where the rules strike", async () => {
    const { start, to, find, inWorld } = await field(); start(); to(tickOf(BLOW) + 30); expect(find("ws-crown").visible).toBe(true); const at = inWorld(find("ws-crown").material.uniforms.uAt!.value as THREE.Vector3); expect(at.x).toBeCloseTo(HERO.x, 5); expect(at.z).toBeCloseTo(HERO.z - TIDEBREAKER.effect.minMm / 1000, 5);
  });

  it("covers the whole picture with the sea, also on a wide screen and with the eye off to one side, and puts it away only when its surf has left every corner", async () => {
    for (const [aspect, aside] of [[16 / 9, 0], [64 / 27, 0], [16 / 9, 22]] as const) {
      const { camera, start, to, find, inWorld } = await field(false, aspect); camera.position.x += aside; camera.updateMatrixWorld(); start(); to(tickOf(CALL) + 20); const sea = find("ws-deep"), u = sea.material.uniforms, mid = inWorld(u.uSelf!.value as THREE.Vector3), seen = corners(camera); sea.geometry.computeBoundingBox(); const box = sea.geometry.boundingBox!;
      expect(u.uWallOn!.value).toBe(0); for (const c of seen) { const x = (c.x - mid.x) / WATER_SCALE, z = (c.z - mid.z) / WATER_SCALE; expect(Math.hypot(x, z)).toBeLessThan(74); expect(Math.abs(x)).toBeLessThan(box.max.x); expect(z).toBeGreaterThan(box.min.z); }
      const sword = new THREE.Vector3(HERO.x, 0, HERO.z - TIDEBREAKER.effect.minMm / 1000), far = Math.max(...seen.map(c => c.distanceTo(sword))) / WATER_SCALE; let hole = 0; to(tickOf(LEFT) + 80, () => { if (sea.visible) hole = (u.uHole!.value as THREE.Vector4).x; }); expect(sea.visible).toBe(false); expect(hole).toBeGreaterThan(far - 1);
    }
  }, 60_000);

  it("works out what will fly over the first second instead of in one frame, and has all of it before it is due", async () => {
    const { view, start, to } = await field(), left = () => (view.inner as { film: { tasks: unknown[] } }).film.tasks.length; start(); expect(left()).toBeGreaterThan(20); to(tickOf(MEETS) - 6); expect(left()).toBe(0);
  });

  it("breaks the game's own ground: it is photographed once, in full light, without foes, plants and effects", async () => {
    const { scene, start, to, find, shots, foeMesh, other } = await field(); start(); expect(shots).toHaveLength(1); expect(shots[0]).toContain("ground-field"); for (const n of ["foe", "ice", "open-scatter-a", "water-sword"]) expect(shots[0]).not.toContain(n);
    expect(foeMesh.visible && other.visible && scene.getObjectByName("open-scatter")!.visible).toBe(true); to(tickOf(HIT)); expect(find("band-floor").visible).toBe(false); expect(scene.getObjectByName("open-formation-disc")!.visible).toBe(true);
    to(tickOf(BLOW) + 20); expect(shots).toHaveLength(1); expect(find("band-floor").visible).toBe(true); expect(scene.getObjectByName("open-formation-disc")!.visible).toBe(false); expect(foeMesh.renderOrder).toBeGreaterThan(5.3); expect(other.renderOrder).toBeGreaterThan(foeMesh.renderOrder);
  });

  it("keeps the slabs as dark as the ground beside them while another skill darkens the world", async () => {
    const { start, to, find, levels } = await field(), dim = () => find("band-floor").material.uniforms.uDim!.value as number; start(); to(tickOf(TURN) + 90); const own = dim(); levels.light = .1; to(tickOf(TURN) + 92); expect(dim()).toBeLessThan(own * .3); levels.light = 1; to(tickOf(TURN) + 94); expect(dim()).toBeCloseTo(own, 1);
  });

  it("gives everything back at its end, and when it is stopped at any moment", async () => {
    const { scene, view, start, to, lamps, dims, other, foeMesh } = await field(), disc = scene.getObjectByName("open-formation-disc")!, plants = scene.getObjectByName("open-scatter")!.children.map(o => (o as THREE.InstancedMesh).instanceMatrix.array.slice());
    const whole = () => { expect(disc.visible).toBe(true); expect([foeMesh.renderOrder, other.renderOrder]).toEqual([0, 1]); expect(lamps.lights.every(l => l.intensity === 0)).toBe(true); expect(dims.at(-1)).toBe(1); expect(scene.getObjectByName("water-sword")!.visible).toBe(false); scene.getObjectByName("open-scatter")!.children.forEach((o, i) => expect((o as THREE.InstancedMesh).instanceMatrix.array).toEqual(plants[i])); };
    for (const age of [20, tickOf(MEETS), tickOf(HIT) + 1, tickOf(BLOW) + 40, tickOf(TURN) + 40, tickOf(MEND) + 20]) { start(); to(age); view.clear(false); whole(); }
    start(); to(tickOf(BLOW) + 6); expect(lamps.lights.some(l => l.intensity > 0)).toBe(true); to(tickOf(END) + 2); whole();
  }, 60_000);

  it("only bends the picture of a foe: the sea lifts him, he is drawn home when it is over, and the rules' place is never touched", async () => {
    const { start, to } = await field(), foe = { slot: 4, serial: 9, species: "phong-lang" } as unknown as BeastState, drawn = (): CrowdInstance => ({ x: 4, y: 0, z: -30, heading: 0, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1.25, lift: 0, lean: 0, knockX: 0, knockZ: 0 }); let high = 0, aside = 0; start();
    to(tickOf(END) + 2, () => { const d = drawn(); touchFoe(foe, d); expect([d.x, d.z]).toEqual([4, -30]); expect(Math.abs(d.size - 1.25)).toBeLessThan(1e-3); high = Math.max(high, d.lift!); aside = Math.max(aside, Math.hypot(d.knockX!, d.knockZ!)); }); expect(high).toBeGreaterThan(1); expect(aside).toBeLessThan(2.6); // two breakers at once; where he stands stays the rules'
    const after = drawn(); touchFoe(foe, after); expect(after).toEqual(drawn());
  });

  it("keeps the stone under the hero still where he steps, and leaves the film as it is while he stands", async () => {
    const { man, start, to, find } = await field(), stand = () => find("band-floor").material.uniforms.uStand!.value as THREE.Vector3; start(); to(tickOf(BLOW) + 10); expect(stand().z).toBe(0); to(tickOf(BLOW) + 40, () => { man.z -= .1; }); expect(stand().z).toBe(1);
  });

  it("raises one sea only: beside a self of the hero nothing is drawn, and it ends with the law", () => {
    const parent = new THREE.Group(), self = WATER_LOOK.make(parent, { echo: true } as unknown as ForgePage, "", false); self.cast(1); expect(self.active).toBe(true); expect(parent.children[0]!.children).toHaveLength(0);
    for (let i = 0; i < tickOf(END) - 1; i++) self.update(1 / 60); expect(self.active).toBe(true); self.update(2 / 60); expect(self.active).toBe(false);
  });

  it("runs with reduced motion", async () => { const { view, start, to } = await field(true); start(); to(tickOf(END) + 2); expect(view.live).toBe(false); });
});
