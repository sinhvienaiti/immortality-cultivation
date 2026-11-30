import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { PointU, WaveGroupDef } from "../../src/content/types";
import { SURVIVAL } from "../../src/content/rules";
import { insideArena } from "../../src/sim/arena";
import { dist, dist2, mmToU as u } from "../../src/sim/fixed";
import { HASH_SKIP, hashedFloats, hashWorldHex, hashLocalHex } from "../../src/sim/hash";
import { spawnBeast, spawnGroup } from "../../src/sim/spawn";
import { FRONT_SPAWN_BAND, selectSurvivalSpawn } from "../../src/sim/survival-spawn";
import { createWorld, step } from "../../src/sim/world";
import { createMatchRunner, rebuild } from "../../src/app/match";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const setup = (seed = 647) => {
  const header = testHeader({ mode: "survival", arena: "open", seed, deck: coldDeck() });
  return createWorld(THANH_THACH_AI, seed, header);
};
const group: WaveGroupDef = { species: "phong-lang", gate: "A", count: 7, cluster: true, atMs: 0 };
const inFront = (p: PointU): void => {
  expect(p.x).toBeGreaterThanOrEqual(u(FRONT_SPAWN_BAND.minXMm));
  expect(p.x).toBeLessThanOrEqual(u(FRONT_SPAWN_BAND.maxXMm));
  expect(p.z).toBeGreaterThanOrEqual(u(FRONT_SPAWN_BAND.minZMm));
  expect(p.z).toBeLessThanOrEqual(u(FRONT_SPAWN_BAND.maxZMm));
  expect(insideArena(p.x, p.z, "open")).toBe(true);
  expect(Number.isSafeInteger(p.x) && Number.isSafeInteger(p.z)).toBe(true);
};

describe("647h front survival", () => {
  it.each(["front", "ring"] as const)("records and rebuilds the %s flag deterministically", spawn => {
    const world = setup();
    const header = { ...world.header, spawn };
    const runner = createMatchRunner(header); runner.send({ type: "start" });
    for (let i = 0; i < 1200; i++) runner.tick();
    const copy = rebuild(header, runner.log, 1200, false);
    expect(copy.world.header.spawn).toBe(spawn);
    expect(copy.hashes()).toEqual({ world: hashWorldHex(runner.world), local: hashLocalHex(runner.local) });
    expect(copy.world.beasts.nextSerial).toBeGreaterThan(1);
  });

  it("puts 100% of 14,000 deterministic ground/flying/elite/boss members in the front band across the full width", () => {
    const a = setup(), b = setup();
    a.heroes!.push({ x: u(18000), z: u(-40000) });
    b.heroes!.push({ x: u(18000), z: u(-40000) });
    let minX = Infinity, maxX = -Infinity, members = 0;
    const species = ["phong-lang", "hoa-nha", "lang-dau-dan", "thiet-boi-lang-vuong"] as const;
    for (let i = 0; i < 2000; i++) {
      const spec = { ...group, species: species[i % 4]!, gate: i % 2 ? "sky" as const : "A" as const, cluster: i % 2 === 0 };
      const p = selectSurvivalSpawn(a, spec);
      expect(selectSurvivalSpawn(b, spec)).toEqual(p);
      expect(p.source).toBe("front"); expect(p.points).toHaveLength(7);
      for (const q of p.points) {
        inFront(q); members++;
        minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
        for (const h of a.heroes!) expect(dist2(q.x, q.z, h.x, h.z)).toBeGreaterThanOrEqual(u(SURVIVAL.spawn.minDistMm) * u(SURVIVAL.spawn.minDistMm));
      }
    }
    expect(members).toBe(14000);
    expect(minX).toBeLessThan(u(-39500)); expect(maxX).toBeGreaterThan(u(39500));
    expect(hashedFloats(a, HASH_SKIP)).toEqual([]);
  });

  it("keeps a bounded fallback in the front band when heroes occupy the entire strip", () => {
    const world = setup();
    world.heroes!.splice(0, 1, ...Array.from({ length: 33 }, (_, i) => ({ x: u(FRONT_SPAWN_BAND.minXMm + i * (FRONT_SPAWN_BAND.maxXMm - FRONT_SPAWN_BAND.minXMm) / 32), z: u(FRONT_SPAWN_BAND.maxZMm) })));
    const at = selectSurvivalSpawn(world, group);
    expect(at.fallback).toBe(true); expect(at.source).toBe("front");
    expect(at.points).toHaveLength(group.count); at.points.forEach(inFront);
  });

  it("leaves at least 8 s of normal walking before the 5.5 m formation disc, even at boss chase speed", () => {
    const speedMmPerS = SURVIVAL.hero.speedMmPerS * SURVIVAL.boss.chaseSpeedPm / 1000;
    const world = setup();
    for (let i = 0; i < 1000; i++) for (const point of selectSurvivalSpawn(world, group).points) {
      const hero = world.heroes![0]!;
      expect((dist(point.x, point.z, hero.x, hero.z) / u(1) - 5500) / speedMmPerS).toBeGreaterThanOrEqual(8);
    }
    // Exercise the shortest central route through the real movement loop as well.
    const beast = spawnBeast(world, "phong-lang", "A", { wave: 1, x: 0, z: u(FRONT_SPAWN_BAND.maxZMm) });
    for (let tick = 0; tick < 8 * 60; tick++) step(world);
    expect(dist(beast.x, beast.z, world.heroes![0]!.x, world.heroes![0]!.z)).toBeGreaterThan(u(5500));
  });

  it("uses front placement for released packs, elites, generals, sky groups, direct bosses and summons", () => {
    for (const spec of [group, { ...group, elite: "cuong" as const }, { ...group, species: "lang-dau-dan" as const, general: true },
      { ...group, species: "hoa-nha" as const, gate: "sky" as const }]) {
      const world = setup();
      const beasts = spawnGroup(world, spec, { wave: 1, summoned: false });
      expect(beasts).toHaveLength(spec.count); beasts.forEach(inFront);
      const summoned = spawnGroup(world, spec, { wave: 1, summoned: true });
      expect(summoned).toHaveLength(spec.count); summoned.forEach(inFront);
    }
    const world = setup();
    const boss = spawnBeast(world, "thiet-boi-lang-vuong", "A", { wave: 6 });
    expect(boss.boss).toBe(true); inFront(boss);
  });

  it("reserves every queued portal in front and moves ground and flying beasts toward the hero", () => {
    const world = setup(); step(world, [{ type: "start" }]);
    let portalMembers = 0;
    for (let i = 0; i < 1200; i++) {
      step(world);
      for (const p of world.survival!.portals) for (const q of p.points) { inFront(q); portalMembers++; }
    }
    expect(portalMembers).toBeGreaterThan(0);
    for (const species of ["phong-lang", "hoa-nha"] as const) {
      const world = setup(), hero = world.heroes![0]!;
      const beast = spawnBeast(world, species, species === "hoa-nha" ? "sky" : "A", { wave: 1 });
      const before = dist(beast.x, beast.z, hero.x, hero.z);
      for (let i = 0; i < 120; i++) step(world);
      expect(dist(beast.x, beast.z, hero.x, hero.z)).toBeLessThan(before - u(1000));
    }
  });
});
