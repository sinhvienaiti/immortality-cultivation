import { expect, it } from "vitest";
import { mToU } from "../../src/sim/fixed";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

it("locks an oblique stroke at cast, then hits and pushes only the beasts in its lane at +72", () => {
  const { world, of } = makeWorld({ mode: "survival" });
  const b = addBeast(world, "nham-vien", { x: 4, z: -4 });
  const other = addBeast(world, "nham-vien", { x: 6, z: -3 });
  b.hp = b.hpMax = other.hp = other.hpMax = 10000;
  expect(resolveCast(world, castOf(world, 2, { origin: at(0, 0), aim: at(8, -8) }))).toBe(true);
  advance(world, 72, [stepSkills]);
  b.x = mToU(3);
  other.x = mToU(4);
  other.z = mToU(-5.5);
  advance(world, 1, [stepSkills]);
  expect(of("hit").map(h => [h.beast.serial, h.tick, h.cleave])).toEqual([[b.serial, 72, { launchTick: 0, powerPm: 1000 }]]);
  const dx = b.x - mToU(3), dz = b.z + mToU(4);
  expect(dx + dz).toBeLessThan(0);
  expect(dx - dz).toBeGreaterThan(0);
  expect(Math.hypot(dx, dz) / mToU(1)).toBeCloseTo(6.2, 4);
  expect(other.hp).toBe(10000);
});

it("cancels a pending cleave on defeat before the blade lands", () => {
  const { world, of } = makeWorld();
  const b = addBeast(world, "nham-vien", { z: -4 });
  expect(resolveCast(world, castOf(world, 2))).toBe(true);
  expect(world.skills.strikes.some(s => s.kind === "line")).toBe(true);
  world.formation.heart = 0;
  step(world);
  expect(world.phase).toBe("defeat");
  expect(world.skills.strikes.some(s => s.kind === "line")).toBe(false);
  advance(world, 80, [stepSkills]);
  expect(of("hit").some(h => h.cleave)).toBe(false);
  expect(b.hp).toBe(b.hpMax);
});
