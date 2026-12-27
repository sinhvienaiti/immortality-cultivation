import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { World } from "../../src/content/types";
import { WorldSwordTargets } from "../../src/view/skills/sword-fx-bridge";
import { SwordSkillFx, type SwordSkillTextures } from "../../src/view/skills/sword-skills";
import type { Renderer3D } from "../../src/view/renderer";
import { createSwords } from "../../src/view/swords";

const fixture = () => ({ beasts: { list: [
  { slot: 0, serial: 1, alive: true, hp: 10, x: 60000, z: 0, boss: false },
  { slot: 1, serial: 2, alive: true, hp: 50, x: 4 * 60000, z: 0, boss: true },
  { slot: 2, serial: 3, alive: false, hp: 0, x: 0, z: 0, boss: false },
] } }) as unknown as World;

describe("xa60 authoritative sword bridge", () => {
  it("reads current health/positions, follows the boss in range and never writes the world", () => {
    const world = fixture(), targets = new WorldSwordTargets(); targets.world = world;
    const before = JSON.stringify(world);
    expect(targets.nearest(0, 0, 5)).toBe(1);
    expect(targets.nearest(0, 0, 2)).toBe(0);
    const out = new Int32Array(2);
    expect(targets.inCircle(0, 0, 1, out)).toBe(1);
    expect([...out].slice(0, 1)).toEqual([0]);
    expect(targets.inCapsule(0, 0, 4, 0, 0, out)).toBe(2);
    expect(targets.hit(1, 0, 1, 1, 0xffffff)).toBe(false);
    expect(JSON.stringify(world)).toBe(before);
    world.beasts.list[1]!.hp = 0;
    expect(targets.alive(1)).toBe(false); expect(targets.nearest(0, 0, 5)).toBe(0);
    world.beasts.list[0]!.x = 8 * 60000;
    expect(targets.x(0)).toBe(8);
    expect(targets.inCapsule(8, 0, 8, 0, 0, out)).toBe(1);
  });

  it("uses actors' actual body centre, including flyers, with a serial-checked fallback", () => {
    let drawn = true;
    const targets = new WorldSwordTargets((slot, serial, anchor, out) => {
      expect([slot, serial, anchor]).toEqual([0, 1, "center"]);
      if (!drawn) return false;
      Object.assign(out, { x: 2.5, y: 4.5, z: -9 }); return true;
    });
    targets.world = fixture();
    expect([targets.x(0), targets.midY(0), targets.z(0)]).toEqual([2.5, 4.5, -9]);
    drawn = false; expect(targets.x(0)).toBe(1);
  });

  it("runs the five phase artwork without scheduling a lab attack or touching target health", () => {
    const layer = new THREE.Group(), camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
    camera.position.set(0, 40, 25); camera.lookAt(0, 0, -6); camera.updateMatrixWorld();
    const fail = () => { throw Error("a game VFX helper tried to run lab combat"); };
    const texture = new THREE.Texture();
    const textures = Object.fromEntries(["glow", "flare", "star", "spark", "trace", "slash", "mote", "smoke", "splash", "scorch", "ring", "shock", "halo", "twirl"].map(k => [k, texture])) as unknown as SwordSkillTextures;
    const play = vi.fn();
    const fx = new SwordSkillFx({ layer, camera, targets: { size: 0, hit: fail, nearest: fail, alive: () => false, x: () => 0, z: () => -8, midY: () => 0.9, radius: () => 0.6, tier: () => 1, inCircle: fail, inCapsule: fail },
      hand: out => { out.set(0, 1.2, 0); }, caster: out => { Object.assign(out, { x: 0, z: 0, fx: 0, fz: -1 }); },
      flash() {}, impulse() {}, hitStop() {}, play, moveCaster: fail }, textures, "medium", { externalSwords: 2 });
    for (const slot of ["k1", "k2", "k4", "k5"] as const) {
      fx.releaseWorld(slot, 1);
      fx.updateWorld(1 / 60, () => {
        fx.swordWorld(0, slot, 0, 1.2, -2, 0, 0, -1, 1.1, 0, true, 1, 1 / 60);
        fx.impactWorld(slot, new THREE.Vector3(0, 1, -8), 0, -1, false);
        fx.zoneWorld(0, -8, 4.5, 1, true);
        fx.rainWorld(0, -8, 9, 1.9, true);
      });
    }
    fx.lineWorld(0, -14); fx.autoWorld(0);
    for (let i = 0; i < 90; i++) fx.updateWorld(1 / 60, () => {});
    expect(play).not.toHaveBeenCalled();
    fx.stopSwordWorld(0); fx.disposeWorld(); texture.dispose();
  });

  it("keeps the automatic sword's hit small while a big skill plays (owner 22/12)", () => {
    const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400), texture = new THREE.Texture(), flash = vi.fn();
    const textures = Object.fromEntries(["glow", "flare", "star", "spark", "trace", "slash", "mote", "smoke", "splash", "scorch", "ring", "shock", "halo", "twirl"].map(k => [k, texture])) as unknown as SwordSkillTextures;
    const none = () => 0;
    const fx = new SwordSkillFx({ layer: new THREE.Group(), camera, targets: { size: 0, hit: () => false, nearest: () => -1, alive: () => false, x: none, z: none, midY: none, radius: none, tier: () => 1, inCircle: none, inCapsule: none },
      hand: out => { out.set(0, 1.2, 0); }, caster: out => { Object.assign(out, { x: 0, z: 0, fx: 0, fz: -1 }); },
      flash, impulse() {}, hitStop() {}, play() {}, moveCaster() {} }, textures, "medium", { externalSwords: 2 });
    const parts = fx as unknown as Record<"groundShockAt" | "hitSparks" | "slashAt" | "rays", () => void>;
    const ring = vi.spyOn(parts, "groundShockAt"), sparks = vi.spyOn(parts, "hitSparks"), cut = vi.spyOn(parts, "slashAt"), rays = vi.spyOn(parts, "rays");
    const at = new THREE.Vector3(0, 1, -8);
    fx.impactWorld("auto", at, 0, -1, false, true);
    expect(sparks).toHaveBeenCalledTimes(1); expect(cut).toHaveBeenCalledTimes(1);
    expect(ring).not.toHaveBeenCalled(); expect(rays).not.toHaveBeenCalled(); expect(flash).not.toHaveBeenCalled();
    fx.impactWorld("auto", at, 0, -1, false);
    expect(ring).toHaveBeenCalled(); expect(rays).toHaveBeenCalled(); expect(flash).toHaveBeenCalled();
    fx.disposeWorld(); texture.dispose();
  });

  it("observes the existing pool matrix exactly and distinguishes a reused sword slot", () => {
    const renderer = { layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
    const swords = createSwords(renderer, 1, { trails: false });
    const seen: number[][] = [];
    const read = () => { seen.length = 0; swords.readPoses!((...pose) => seen.push(pose)); };
    swords.volley(1, 0, 0, 5, -8, false, 4.5, 4); swords.update(0.1); read();
    expect(seen).toHaveLength(1); expect(seen[0]![2]).toBe(4);
    const row = [...seen[0]!], matrix = new THREE.Matrix4();
    (renderer.layers.fx.getObjectByName("swords") as THREE.InstancedMesh).getMatrixAt(0, matrix);
    expect(row.slice(3, 6)).toEqual(matrix.elements.slice(12, 15));
    expect(Math.hypot(...row.slice(6, 9))).toBeCloseTo(1);
    for (let i = 0; i < 300; i++) swords.update(1 / 60);
    read(); expect(seen).toHaveLength(0);
    swords.volley(1, 0, 0, -5, -8, false, 9, 5); swords.update(0.1); read();
    expect(seen[0]![1]).toBeGreaterThan(row[1]!); expect(seen[0]![2]).toBe(5);
    swords.dispose();
  });
  it("lands the live Cloudpiercer and auto artwork on their 12/18 sim ticks without a random swarm delay", () => {
    for (const [kind, ticks] of [[2, 12], [6, 18]] as const) {
      const renderer = { layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
      const swords = createSwords(renderer, 1, { trails: false });
      swords.volley(1, 0, 0, 0, -14, false, 0, kind);
      let contacts = 0;
      for (let i = 0; i < ticks; i++) { swords.update(1 / 60); contacts += swords.impactCount; }
      // Float32 flight storage may cross its last fraction on the next render frame; never the old 0.6–1 s delay.
      if (!contacts) { swords.update(1 / 60); contacts += swords.impactCount; }
      expect(contacts).toBe(1);
      expect(swords.impactX[0]).toBe(0); expect(swords.impactZ[0]).toBe(-14);
      swords.dispose();
    }
  });

  it("ends the legacy rain glow after three display frames even while sword motion is frozen", () => {
    const renderer = { layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
    const swords = createSwords(renderer, 1);
    swords.dress!(0);
    swords.volley(1, 0, 0, 0, -8, false, 4, 5, 0.3);
    swords.update(1 / 60);
    const glow = renderer.layers.fx.getObjectByName("sword-glows") as THREE.Mesh;
    const head = glow.geometry.getAttribute("iHead");
    expect(head.getW(0)).toBeCloseTo(2.4); // Original peak is retained.
    const before: number[][] = [], after: number[][] = [];
    swords.readPoses!((...p) => before.push(p));
    for (let frame = 0; frame < 3; frame++) { swords.dress!(1 / 60); swords.update(0); }
    expect(head.getW(0)).toBe(0);
    swords.readPoses!((...p) => after.push(p));
    expect(after).toEqual(before); // No sim motion, sword count, pose or model change.
    expect(swords.live).toBe(1);
    swords.dispose();
  });

});
