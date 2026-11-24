// S3 uses the real world, beasts, pressure, local movement and replay pipeline.
import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SURVIVAL, matchMode } from "../../src/content/rules";
import type { BeastState, ReplayEntry, ReplayHeader, SpeciesId, World } from "../../src/content/types";
import { createLocal } from "../../src/local/index";
import { effectiveSpeedPm } from "../../src/sim/beasts";
import { dist, mToU, mmToU } from "../../src/sim/fixed";
import { HASH_SKIP, hashedFloats, hashWorldHex } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { separationRadiusU } from "../../src/sim/survival-seek";
import { createWorld, runLog, step, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

const SPECIES: SpeciesId[] = ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru", "lang-dau-dan"];

function setup(header: ReplayHeader = testHeader({ mode: "survival" })) {
  return createWorld(THANH_THACH_AI, header.seed, header);
}

function beastAt(world: World, species: SpeciesId, xM: number, zM: number, cluster = -1): BeastState {
  const hero = world.heroes?.[0] ?? { x: 0, z: 0 };
  return spawnBeast(world, species, "A", { wave: 1, x: hero.x + mToU(xM), z: hero.z + mToU(zM), cluster });
}

function circle(world: World, count: number, mixed = false, radius = 8): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (i * Math.PI * 2) / count;
    const species = !mixed ? "phong-lang" : i % 5 < 2 ? "thach-thu" : i % 5 < 4 ? "phong-lang" : "thiet-giap-tru";
    beastAt(world, species, Math.cos(angle) * radius, Math.sin(angle) * radius, species === "thach-thu" ? Math.floor(i / 10) : -1);
  }
}

function advance(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) step(world);
}

function shared(world: World, a: BeastState, b: BeastState): boolean {
  const ca = world.survival!.claims[a.slot]!;
  const cb = world.survival!.claims[b.slot]!;
  return a.tier === "swarm" && b.tier === "swarm" && a.cluster >= 0 && a.cluster === b.cluster && ca.slot >= 0 && ca.hero === cb.hero && ca.slot === cb.slot;
}

function minSeparation(world: World): number {
  let min = Infinity;
  for (const a of world.beasts.list) {
    for (const b of world.beasts.list) {
      if (a.slot >= b.slot || shared(world, a, b)) continue;
      min = Math.min(min, dist(a.x, a.z, b.x, b.z) / (separationRadiusU(a) + separationRadiusU(b)));
    }
  }
  return min;
}

describe("survival seek (S3)", () => {
  it.each([4, 8])("settles twenty wolves into six bites and an outer orbit after ten seconds (spawn radius %s m)", (radius) => {
    const world = setup();
    // Radius 8 is clamped by the old field edge: owners must also get past settled bites.
    circle(world, 20, false, radius);
    for (let tick = 0; tick < 600; tick += 1) {
      step(world);
      expect(world.survival!.slots[0]!.filter((serial) => serial >= 0).length).toBeLessThanOrEqual(6);
      expect(world.beasts.list.filter((beast) => beast.mode === "bite").length).toBeLessThanOrEqual(6);
    }
    expect(world.beasts.list.filter((beast) => beast.mode === "bite")).toHaveLength(6);
    const hero = world.heroes![0]!;
    for (const beast of world.beasts.list) {
      const radius = dist(beast.x, beast.z, hero.x, hero.z);
      if (beast.mode === "bite") expect(Math.abs(radius - mmToU(1400))).toBeLessThanOrEqual(2);
      else {
        expect(beast.mode).toBe("walk");
        expect(Math.abs(radius - mmToU(2600))).toBeLessThanOrEqual(mmToU(300));
      }
    }
  });

  it("keeps sixty mixed swarm, small and medium beasts separated after fifteen seconds", () => {
    const world = setup();
    circle(world, 60, true);
    advance(world, 900);
    expect(world.beasts.live).toBe(60);
    expect(minSeparation(world)).toBeGreaterThanOrEqual(0.8);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
    const f = world.stage.field;
    for (const beast of world.beasts.list) {
      expect(beast.x).toBeGreaterThanOrEqual(mmToU(f.minXMm));
      expect(beast.x).toBeLessThanOrEqual(mmToU(f.maxXMm));
      expect(beast.z).toBeGreaterThanOrEqual(mmToU(f.minZMm));
      expect(beast.z).toBeLessThanOrEqual(mmToU(f.maxZMm));
    }
  });

  it("moves the herd right with five seconds of real arrow movement", () => {
    const world = setup();
    circle(world, 20);
    const local = createLocal(0, world.stage, world.gPm, matchMode(world.header));
    const meanX = () => world.beasts.list.reduce((sum, beast) => sum + beast.x, 0) / world.beasts.list.length;
    const before = meanX();
    const heroBefore = world.heroes![0]!.x;
    for (let tick = 0; tick < 300; tick += 1) stepMatch(world, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], []);
    expect(world.heroes![0]!.x).toBeGreaterThan(heroBefore + mToU(5));
    expect(meanX()).toBeGreaterThan(before + mToU(3));
    expect(world.beasts.list.every((beast) => beast.target === null)).toBe(true);
  });

  it("keeps the ape at 9–11 m and retreats for a full second when approached inside 6 m", () => {
    const world = setup();
    const ape = beastAt(world, "nham-vien", 14, 0);
    // Exercise movement independently of S5's stationary throw windups.
    ape.attackAt = 1_000_000;
    advance(world, 900);
    const hero = world.heroes![0]!;
    const range = () => dist(ape.x, ape.z, hero.x, hero.z);
    expect(range()).toBeGreaterThanOrEqual(mmToU(9000) - 2);
    expect(range()).toBeLessThanOrEqual(mmToU(11_000));
    expect(ape.mode).toBe("throw");
    hero.x = ape.x - mToU(5);
    const before = range();
    step(world);
    expect(ape.mode).toBe("leave");
    expect(ape.modeUntil).toBe(world.tick - 1 + 60);
    expect(range()).toBeGreaterThan(before);
    advance(world, 59);
    expect(ape.mode).toBe("leave");
    advance(world, 600);
    expect(ape.mode).toBe("throw");
    expect(range()).toBeGreaterThanOrEqual(mmToU(9000) - 2);
    expect(range()).toBeLessThanOrEqual(mmToU(11_000));
  });

  it("never bites, throws, dives, rams or captures the formation in sixty seconds", () => {
    const world = setup();
    world.heroes![0]!.x = 0;
    world.heroes![0]!.z = 0;
    for (let i = 0; i < 25; i += 1) beastAt(world, SPECIES[i % 5]!, (i % 5) * 0.4, Math.floor(i / 5) * 0.4);
    const heart = world.formation.heart;
    advance(world, 3600);
    expect(world.formation.heart).toBe(heart);
    expect(world.stats.heartLost).toBe(0);
    const attacks = world.events.drain().filter((e) => e.type === "telegraph" && e.stage === "strike");
    expect(attacks.length).toBeGreaterThan(0);
    expect(world.formation.nodes.every((node) => node.capturedBy === null)).toBe(true);
    expect(attacks.some((e) => e.type === "telegraph" && e.def === "thiet-giap-tru-ram")).toBe(true);
  });

  it("replays 1,800 real match ticks to the same world hash", () => {
    const world = setup();
    const local = createLocal(0, world.stage, world.gPm, matchMode(world.header));
    const log: ReplayEntry[] = [];
    for (let tick = 0; tick < 1800; tick += 1) {
      const inputs = tick === 100 ? [{ type: "arrows" as const, mask: 8 }]
        : tick === 400 ? [{ type: "arrows" as const, mask: 0 }]
        : tick === 1000 ? [{ type: "move-to" as const, point: { x: mToU(-3), z: mToU(3) } }] : [];
      stepMatch(world, local, inputs, tick === 0 ? [{ type: "start" }] : [], log);
    }
    expect(world.beasts.list.length).toBeGreaterThan(0);
    expect(log.length).toBeGreaterThan(1);
    const replay = runLog(world.header, log, 1800);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(world));
    expect(replay.world.survival).toEqual(world.survival);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
  });

  it.each([undefined, "heart"] as const)("keeps the pre-S3 600-tick heart hash (mode %s)", (mode) => {
    const world = setup(mode === undefined ? testHeader() : testHeader({ mode }));
    for (const [i, species] of SPECIES.entries()) {
      spawnBeast(world, species, "A", { wave: 1, x: mmToU(-12_000 + i * 3000), z: mmToU(14_000) });
    }
    advance(world, 600);
    expect(world.beasts.live).toBe(6);
    expect("survival" in world).toBe(false);
    // Captured before S3 source edits, 23/11/2026, header seed 7, prep throughout.
    expect(hashWorldHex(world)).toBe("a9c61424");
  });

  it("reports average Node step cost for ninety beasts over six hundred ticks", () => {
    const world = setup();
    circle(world, 90, true);
    const begin = performance.now();
    advance(world, 600);
    const msPerTick = (performance.now() - begin) / 600;
    console.info(`S3 PERF 90 beasts / 600 ticks: ${msPerTick.toFixed(4)} ms/tick`);
    expect(world.beasts.live).toBe(90);
  });

  it("reserves two adjacent cells per medium, with at most three medium bites", () => {
    const world = setup();
    for (let i = 0; i < 8; i += 1) beastAt(world, "thiet-giap-tru", (i % 4) - 2, Math.floor(i / 4) + 2);
    advance(world, 600);
    const slots = world.survival!.slots[0]!;
    expect(new Set(slots.filter((serial) => serial >= 0)).size).toBeLessThanOrEqual(3);
    for (const beast of world.beasts.list) {
      const claim = world.survival!.claims[beast.slot]!;
      if (claim.slot < 0) continue;
      expect(slots[claim.slot]).toBe(beast.serial);
      expect(slots[(claim.slot + 1) % 6]).toBe(beast.serial);
    }
    expect(world.beasts.list.filter((beast) => beast.mode === "bite").length).toBeLessThanOrEqual(3);
  });

  it("lets a whole swarm share at most two cells and preserves them when the owner dies", () => {
    const world = setup();
    for (let i = 0; i < 8; i += 1) beastAt(world, "thach-thu", 2 + i * 0.05, 0, 42);
    advance(world, 300);
    const slots = world.survival!.slots[0]!;
    expect(slots.filter((serial) => serial >= 0)).toHaveLength(2);
    expect(new Set(world.survival!.claims.map((claim) => claim.slot)).size).toBe(2);
    expect(world.beasts.list.every((beast) => beast.mode === "bite")).toBe(true);
    const owner = world.beasts.list.find((beast) => beast.serial === slots.find((serial) => serial >= 0))!;
    owner.alive = false;
    step(world);
    expect(slots.includes(owner.serial)).toBe(false);
    expect(slots.filter((serial) => serial >= 0)).toHaveLength(2);
  });

  it("targets the closest hero and breaks equal distance ties by seat number", () => {
    const first = testHeader().seats[0]!;
    const world = setup(testHeader({ mode: "survival", seats: [{ ...first, seat: 7 }, { ...first, seat: 2 }] }));
    world.heroes![0] = { x: mToU(-2), z: 0 };
    world.heroes![1] = { x: mToU(2), z: 0 };
    const wolf = spawnBeast(world, "phong-lang", "A", { wave: 1, x: 0, z: 0 });
    step(world);
    expect(world.survival!.claims[wolf.slot]!.hero).toBe(1);
    world.heroes![0]!.x = wolf.x - mToU(1);
    world.heroes![1]!.x = wolf.x + mToU(3);
    step(world);
    expect(world.survival!.claims[wolf.slot]!.hero).toBe(0);
  });

  it("releases claims before the hard-control early continue and after a distant push", () => {
    const world = setup();
    const wolf = beastAt(world, "phong-lang", 1.4, 0);
    const waiting = beastAt(world, "phong-lang", 2.6, 0);
    step(world);
    expect(world.survival!.claims[wolf.slot]!.slot).toBeGreaterThanOrEqual(0);
    wolf.hardUntil = world.tick + 60;
    step(world);
    expect(wolf.mode).toBe("stunned");
    expect(world.survival!.claims[wolf.slot]!.slot).toBe(-1);
    expect(world.survival!.slots[0]!.includes(wolf.serial)).toBe(false);
    expect(world.survival!.claims[waiting.slot]!.slot).toBeGreaterThanOrEqual(0);
    waiting.x += mToU(10);
    step(world);
    expect(world.survival!.claims[waiting.slot]!.slot).toBe(-1);
  });

  it("keeps bite points fixed and separates exact overlaps of different clusters", () => {
    const world = setup();
    const wolf = beastAt(world, "phong-lang", 1.4, 0);
    step(world);
    expect(wolf.mode).toBe("bite");
    const before = { x: wolf.x, z: wolf.z };
    for (let i = 0; i < 2; i += 1) beastAt(world, "thach-thu", 1.4, 0, i);
    step(world);
    expect({ x: wolf.x, z: wolf.z }).toEqual(before);
    expect(minSeparation(world)).toBeGreaterThanOrEqual(0.8);
  });

  it("flies toward the hero, hovers at its attack range and never separates from ground beasts", () => {
    const world = setup();
    const crow = beastAt(world, "hoa-nha", 5, 0);
    advance(world, 300);
    const hero = world.heroes![0]!;
    expect(dist(crow.x, crow.z, hero.x, hero.z)).toBeLessThanOrEqual(mmToU(3000));
    expect(crow.mode).toBe("dive");
    const wolf = beastAt(world, "phong-lang", 0, 0);
    wolf.x = crow.x;
    wolf.z = crow.z;
    wolf.hardUntil = world.tick + 20;
    const before = { x: crow.x, z: crow.z };
    step(world);
    expect({ x: crow.x, z: crow.z }).toEqual(before);
    expect({ x: wolf.x, z: wolf.z }).toEqual(before);
    expect(world.survival!.claims[crow.slot]!.slot).toBe(-1);
  });

  it("uses the survival base speed before existing slows, frenzy and general aura", () => {
    const world = setup();
    world.heroes![0] = { x: mToU(12), z: 0 };
    const speeds = [2400, 3200, 3000, 1800, 1600, 2400];
    for (const [i, species] of SPECIES.entries()) {
      const beast = beastAt(world, species, 0, 0);
      expect(effectiveSpeedPm(world, beast, [])).toBe(speeds[i]! * 1000);
    }
    const wolf = world.beasts.list[1]!;
    const general = world.beasts.list[5]!;
    wolf.elite = "cuong";
    wolf.slows.push({ source: "test", pct: 20, until: 100 });
    expect(effectiveSpeedPm(world, wolf, [general])).toBe(Math.round(3200 * 1000 * 1.3 * 1.15 * 0.8));
    expect(SURVIVAL.beasts.phongLang.frenzySpeedMmPerS).toBe(3800);
  });

  it("hashes ring decisions and rebuilds scratch when stepping worlds interleaved", () => {
    const a = setup();
    const b = setup();
    circle(a, 20);
    circle(b, 60, true);
    advance(a, 100);
    const expected = setup();
    circle(expected, 20);
    advance(expected, 200);
    for (let tick = 0; tick < 100; tick += 1) { step(b); step(a); }
    expect(hashWorldHex(a)).toBe(hashWorldHex(expected));
    const hash = hashWorldHex(a);
    a.survival!.slots[0]![0] = -2;
    expect(hashWorldHex(a)).not.toBe(hash);
  });
});
