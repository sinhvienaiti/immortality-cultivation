import * as THREE from "three";
import { afterEach, describe, expect, it } from "vitest";
import type { BeastState } from "../../src/content/types";
import { BLAST, ENDS, REACHES, tickOf } from "../../src/content/data/void-clock";
import { VOID_SCALE } from "../../src/content/data/void-sword";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { CrowdInstance } from "../../src/view/crowd";
import { createOpenGround } from "../../src/view/open-ground";
import { touchFoe } from "../../src/view/world-touch";
import * as filmClock from "../../src/view/skills/forge/space/element-space-clock";
import { isleAt, isleStands } from "../../src/view/skills/forge/space/element-space-island";
import { lipAt, standing } from "../../src/view/skills/forge/space/element-space-rent";
import { Swept, tearsAt, X0, Z0, Z1 } from "../../src/view/skills/forge/space/element-space-swept";
import { VoidWorld } from "../../src/view/skills/forge/space/void-world";
import { VOID_LOOK } from "../../src/view/skills/forge/void-look";
import type { ForgePage } from "../../src/view/skills/forge/view";

const HERO = new THREE.Vector3(3, 0, -18), open: VoidWorld[] = [];
function field() {
  const scene = new THREE.Scene(), frame = new THREE.Group(); frame.position.copy(HERO); frame.scale.setScalar(VOID_SCALE); scene.add(frame, createOpenGround({ ...THANH_THACH_AI, arena: "open" }, { seed: 7 }));
  const world = new VoidWorld(scene, frame); open.push(world); return { scene, world };
}
const beast = (slot = 4, serial = 9) => ({ slot, serial }) as unknown as BeastState;
const drawn = (x: number, z: number): CrowdInstance => ({ x, y: 0, z, heading: 0, clip: 0, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: 0, size: 1.25, lift: .1, lean: 0, knockX: 0, knockZ: 0 });
afterEach(() => { for (const w of open.splice(0)) w.shut(); standing.u = 8.4; standing.y = 4.26; isleStands.value.set(0, REACHES); });

describe("Void Sword on the game's field", () => {
  it("keeps one clock for the film and the law", () => {
    expect(filmClock.BLAST).toBe(BLAST); expect(filmClock.tickOf).toBe(tickOf); expect(VOID_LOOK.scale).toBe(VOID_SCALE);
  });

  it("moves the plants in its own metres and puts every one back to the bit", () => {
    const { scene, world } = field(), mesh = scene.getObjectByName("open-scatter")!.children.find(o => (o as THREE.InstancedMesh).count > 0) as THREE.InstancedMesh, was = (mesh.instanceMatrix.array as Float32Array).slice();
    const row = world.open().find(k => k.rows.name === mesh.name)!, a = row.rows.instanceMatrix.array;
    expect(a[12]).toBeCloseTo((was[12]! - HERO.x) / VOID_SCALE, 4); expect(a[14]).toBeCloseTo((was[14]! - HERO.z) / VOID_SCALE, 4);
    a[12]! += 2; row.rows.instanceMatrix.needsUpdate = true; expect((mesh.instanceMatrix.array as Float32Array)[12]).toBeCloseTo(was[12]! + 2 * VOID_SCALE, 3);
    world.shut(); expect(mesh.instanceMatrix.array).toEqual(was);
  });

  it.each([true, false])("restores the field after overlapping cuts (first cast ends first: %s)", firstOut => {
    const { scene, world } = field(), second = new VoidWorld(scene, new THREE.Group());
    open.push(second);
    const mesh = scene.getObjectByName("open-scatter")!.children.find(o => (o as THREE.InstancedMesh).count > 0) as THREE.InstancedMesh;
    const before = mesh.instanceMatrix.array.slice();
    const move = (view: VoidWorld, amount: number) => {
      const { instanceMatrix } = view.open().find(k => k.rows.name === mesh.name)!.rows;
      instanceMatrix.array[12]! += amount;
      instanceMatrix.needsUpdate = true;
      return mesh.instanceMatrix.array[12];
    };
    const a = move(world, 2), b = move(second, 4);
    (firstOut ? world : second).shut();
    expect.soft(mesh.instanceMatrix.array[12]).toBe(firstOut ? b : a);
    (firstOut ? second : world).shut();
    expect(mesh.instanceMatrix.array[12]).toBe(before[12]);
    expect(mesh.instanceMatrix.array).toEqual(before);
  });

  it("keeps the disc hidden until both cuts release it", () => {
    const { scene, world } = field(), second = new VoidWorld(scene, new THREE.Group());
    open.push(second);
    const disc = scene.getObjectByName("open-formation-disc")!;
    world.open(); second.open();
    world.disc(false); second.disc(false); second.disc(false);
    world.shut();
    expect(disc.visible).toBe(false);
    second.shut();
    expect(disc.visible).toBe(true);
  });

  it("draws a foe where the film has carried it, and leaves the rules' place alone", () => {
    const { world } = field(), foe = beast(); world.open(); const first = drawn(5, -30); touchFoe(foe, first); expect(first.knockX).toBe(0); expect(first.size).toBe(1.25);
    world.foes.begin(); const o = foe.slot * 16, a = world.foes.array; expect(a[o + 12]).toBeCloseTo((5 - HERO.x) / VOID_SCALE, 5); a[o + 12]! += 1; a[o + 13]! += .5;
    const next = drawn(5, -30); touchFoe(foe, next); expect(next.knockX).toBeCloseTo(VOID_SCALE, 4); expect(next.lift).toBeCloseTo(.1 + .5 * VOID_SCALE, 4); expect(next.x).toBe(5); expect(next.size).toBeCloseTo(1.25, 4);
  });

  it("hides what the hole has swallowed, forgets the dead, and lets go of the crowd at the end", () => {
    const { world } = field(), foe = beast(); world.open(); touchFoe(foe, drawn(5, -30)); world.foes.begin(); const o = foe.slot * 16; for (const k of [0, 5, 10]) world.foes.array[o + k]! *= .0001;
    const gone = drawn(5, -30); touchFoe(foe, gone); expect(gone.size).toBeLessThan(.01);
    for (let i = 0; i < 6; i++) world.foes.begin(); expect(world.foes.array.slice(o, o + 16).every(v => v === 0)).toBe(true);
    world.shut(); const after = drawn(5, -30); touchFoe(foe, after); expect(after.size).toBe(1.25); expect(after.knockX).toBe(0);
  });

  it("puts the painted disc away only while its pieces carry it", () => {
    const { scene, world } = field(), disc = scene.getObjectByName("open-formation-disc")!; world.open(); world.disc(false); expect(disc.visible).toBe(false); world.disc(false); world.disc(true); expect(disc.visible).toBe(true);
    world.disc(false); world.shut(); expect(disc.visible).toBe(true);
  });

  it("sweeps in all the ground that the eye sees, and all of it by the same moment", () => {
    // The play camera (open-arena.ts: 28 degrees, 55 down, 52.8 m, looking 6.7 m ahead of the hero) in the skill's metres, from the stab; 16:9.
    const pitch = 55 * Math.PI / 180, half = Math.tan(14 * Math.PI / 180), eye = new THREE.Vector3(0, 52.8 * Math.sin(pitch), -6.705 + 52.8 * Math.cos(pitch)).divideScalar(VOID_SCALE);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const d = new THREE.Vector3(sx * half * 16 / 9, 0, 0).addScaledVector(new THREE.Vector3(0, Math.cos(pitch), -Math.sin(pitch)), sy * half).add(new THREE.Vector3(0, -Math.sin(pitch), -Math.cos(pitch))), p = eye.clone().addScaledVector(d, -eye.y / d.y);
      expect(Swept.holds(p.x, p.z + REACHES), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
    }
    expect(tearsAt(Math.hypot(X0, Math.max(-Z0, Z1)))).toBeLessThan(.92);
  });

  it("keeps the ground under the hero wherever he has stepped", () => {
    expect(isleAt(0, REACHES)).toBeGreaterThan(2); expect(isleAt(6, REACHES)).toBeLessThan(0);
    isleStands.value.set(4, REACHES - 1); expect(isleAt(4, REACHES - 1)).toBeGreaterThan(2); expect(isleAt(0, REACHES + 1)).toBeLessThan(isleAt(4, REACHES - 1));
  });

  it("never opens the wound under him", () => {
    const wide = Math.max(lipAt(8.4, 1, .9), lipAt(8.4, -1, .9)); expect(wide).toBeGreaterThan(.3); const middle = lipAt(0, 1, .9);
    standing.u = 8.4; standing.y = .4; expect(lipAt(8.4, 1, .9)).toBeLessThan(.02); expect(lipAt(8.4, -1, .9)).toBeLessThan(.02); expect(lipAt(0, 1, .9)).toBeCloseTo(middle, 1);
  });

  it("tears one hole only: beside a self of the hero nothing is drawn, and it ends with the law", () => {
    const parent = new THREE.Group(), self = VOID_LOOK.make(parent, { echo: true } as unknown as ForgePage, "", false); self.cast(1); expect(self.active).toBe(true); expect(parent.children[0]!.children).toHaveLength(0);
    for (let i = 0; i < tickOf(BLAST + ENDS) - 1; i++) self.update(1 / 60); expect(self.active).toBe(true); self.update(2 / 60); expect(self.active).toBe(false); expect(self.clock).toBe(0);
  });
});
