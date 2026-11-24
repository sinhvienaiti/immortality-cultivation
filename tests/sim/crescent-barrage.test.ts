import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import type { Grade, PointU, World } from "../../src/content/types";
import { wHpOf } from "../../src/sim/combat";
import { crescentReachU } from "../../src/sim/crescent-barrage";
import { HASH_SKIP, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

const ID = "nguyet-nhan-lien-hoan";
function barrage() {
  const fx = makeWorld();
  fx.world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: ID };
  setTamNhan(fx.world, false);
  return fx;
}
function fire(world: World, quality: Grade = "good") {
  expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18), actionId: 530, quality }))).toBe(true);
  return world.skills.crescents![0]!;
}
function along(a: PointU, b: PointU, metres: number) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: Math.round(a.x + (b.x - a.x) * metres * 60000 / len), z: Math.round(a.z + (b.z - a.z) * metres * 60000 / len) };
}
function beastAt(world: World, p: PointU) {
  const b = addBeast(world, "nham-vien");
  b.x = p.x; b.z = p.z; b.hp = b.hpMax = 10000;
  return b;
}

describe("Crescent Barrage approved v13", () => {
  it("launches 20 blades in the exact four irregular waves, rounded once from the lab clock", () => {
    const { world, of } = barrage();
    const state = fire(world);
    expect(state.blades.map(b => b.angleMdeg)).toEqual([-71000, -38000, -9000, 24000, 75000, 47000, 18000, -15000, -52000, -62000, 70000, -27000, 33000, 0, -22000, 22000, -44000, 44000, -66000, 66000]);
    expect(state.blades.map(b => b.launchTick)).toEqual([15, 18, 20, 23, 33, 35, 38, 40, 43, 49, 51, 53, 55, 64, 66, 69, 71, 73, 76, 78]);
    expect(state.blades.map(b => b.widthMm)).toEqual([...Array(13).fill(2000), ...Array(7).fill(2200)]);
    advance(world, 125, [stepSkills]);
    const launched = of("skill-fx").filter(e => e.stage === "crescent-launch");
    expect(launched).toHaveLength(20);
    expect(launched.map(e => e.tick)).toEqual(state.blades.map(b => b.launchTick));
    expect(of("skill-fx").filter(e => e.stage === "crescent-end")).toHaveLength(20);
    expect(world.skills.crescents).toEqual([]);
  });

  it("matches inverse quadratic easeOut contacts, rounds to nearest tick, and deterministically replays integer state", () => {
    const run = () => {
      const fx = barrage(); const { world } = fx;
      const state = fire(world); state.blades.splice(1);
      const b = state.blades[0]!;
      for (const d of [2, 6, 12, 17]) beastAt(world, along(b.at, b.to, d));
      advance(world, 70, [stepSkills]);
      expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]);
      return { events: fx.of("skill-fx"), hash: hashWorldHex(world) };
    };
    const a = run(); expect(run()).toEqual(a);
    const hits = a.events.filter(e => e.stage === "crescent-hit");
    expect(hits.map(h => h.tick - 15)).toEqual([2, 6, 12, 17].map(d => Math.round(45 * (1 - Math.sqrt(1 - d / 18)))));
    for (let d = 0; d <= 18000; d += 100) {
      const tick = Math.floor(45 * (1 - Math.sqrt(1 - d / 18000)) + 0.5 + 1e-9);
      expect(crescentReachU(tick, 1080000)).toBeGreaterThanOrEqual(d * 60);
      if (tick > 0) expect(crescentReachU(tick - 1, 1080000)).toBeLessThan(d * 60);
    }
  });

  it("pierces four in line order at 100/80/60/40%, ignores armour, and leaves the fifth untouched", () => {
    const { world, of } = barrage(); const state = fire(world); state.blades.splice(1);
    const blade = state.blades[0]!;
    const beasts = [2, 4, 6, 8, 10].map(d => beastAt(world, along(blade.at, blade.to, d)));
    for (const b of beasts) b.armour = 3;
    advance(world, 70, [stepSkills]);
    expect(beasts.map(b => b.hpMax - b.hp)).toEqual([20, 16, 12, 8, 0]);
    expect(of("hit").map(e => [e.damageType, e.source])).toEqual(Array(4).fill(["typed", "slot4"]));
    expect(of("skill-fx").filter(e => e.stage === "crescent-hit").map(e => e.crescent?.beast?.serial)).toEqual(beasts.slice(0, 4).map(b => b.serial));
  });

  it("shares the 3.6 W cast and 1.2 W beast caps across all 20 blades even with grade and bucket bonuses", () => {
    const { world, of } = barrage();
    const state = fire(world, "flash");
    setTamNhan(world, true);
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, tamPhap: "tich-kiem" };
    world.waves.endedThrough = 8;
    for (const blade of state.blades) for (const d of [2, 4, 6, 8]) beastAt(world, along(blade.at, blade.to, d));
    world.skills.seats[0]!.tichKiemPm = 240;
    advance(world, 125, [stepSkills]);
    const hits = of("hit");
    const total = hits.reduce((sum, h) => sum + h.amount, 0);
    expect(total).toBe(wHpOf(world, 360));
    for (const b of world.beasts.list) expect(hits.filter(h => h.beast.serial === b.serial).reduce((sum, h) => sum + h.amount, 0)).toBeLessThanOrEqual(wHpOf(world, 120));
  });

  it("uses one shared 60% swarm-cluster budget for the complete cast", () => {
    const { world, of } = barrage(); const state = fire(world);
    const blade = state.blades[0]!;
    for (let i = 0; i < 7; i += 1) {
      const b = beastAt(world, along(blade.at, blade.to, 2 + i * 0.2));
      b.cluster = 530; b.hp = b.hpMax = 10;
    }
    advance(world, 125, [stepSkills]);
    expect(of("hit").reduce((sum, h) => sum + h.amount, 0)).toBeLessThanOrEqual(42);
  });

  it("launches once when the launch tick was skipped and hashes the launched flag", () => {
    const { world, of } = barrage(); const state = fire(world);
    const hash = hashWorldHex(world); state.blades[0]!.launched = true;
    expect(hashWorldHex(world)).not.toBe(hash); state.blades[0]!.launched = false;
    world.tick = 20; stepSkills(world); stepSkills(world);
    expect(of("skill-fx").filter(e => e.stage === "crescent-launch")).toHaveLength(3);
  });

  it("blocks a second cast for exactly 11 seconds", () => {
    const { world } = barrage(); fire(world);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(660);
    world.tick = 659;
    const before = hashWorldHex(world);
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18) }))).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
    world.tick = 660;
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18) }))).toBe(true);
  });

  it("retains Swordfall Formation as the default with the original zone timing and damage", () => {
    const { world, of } = makeWorld();
    expect(world.seats[0]!.loadout.slot4).toBeUndefined();
    expect(kiemSkill(4).id).toBe("lac-kiem-tran");
    const beast = addBeast(world, "nham-vien");
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -6) }))).toBe(true);
    advance(world, 14, [stepSkills]);
    expect(world.skills.crescents).toBeUndefined();
    expect(of("skill-fx").find(e => e.stage === "zone-open")?.tick).toBe(12);
    expect(world.skills.zones).toHaveLength(1);
    expect(beast.hp).toBeLessThan(beast.hpMax);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(720);
  });
});
