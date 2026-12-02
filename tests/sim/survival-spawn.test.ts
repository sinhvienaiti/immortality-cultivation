// Survival S4: real sim, locked portals, reserved capacity, and the pre-change heart baseline.
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { FIELD, SURVIVAL, matchMode } from "../../src/content/rules";
import type { LocalInput, PointU, Preset, ReplayEntry, ReplayHeader, StageDef, WaveGroupDef, World } from "../../src/content/types";
import { createRng } from "../../src/kit/platform/rng";
import { createLocal } from "../../src/local/index";
import { damageBeast } from "../../src/sim/combat";
import { dist2, mToU, mmToU, msToTicks, mulDiv, uToM } from "../../src/sim/fixed";
import { HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { enqueueGroup, liveRoom, spawnGroup, stepSpawn } from "../../src/sim/spawn";
import { selectSurvivalSpawn } from "../../src/sim/survival-spawn";
import { scheduleWave, spawnMs } from "../../src/sim/waves";
import { createWorld, runLog, step, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

const group: WaveGroupDef = { atMs: 0, species: "phong-lang", gate: "A", count: 4 };
const setup = (header: ReplayHeader = testHeader({ mode: "survival" }), stage: StageDef = THANH_THACH_AI) => createWorld(stage, header.seed, header);

function geometryValid(world: World, points: readonly PointU[]): boolean {
  const hero = world.heroes![0]!;
  const field = world.stage.field;
  const rule = SURVIVAL.spawn;
  const radius = mmToU(rule.minDistMm);
  return points.every((p) => Number.isSafeInteger(p.x) && Number.isSafeInteger(p.z)
    && dist2(p.x, p.z, hero.x, hero.z) >= radius * radius
    && p.x >= mmToU(field.minXMm + 1000) && p.x <= mmToU(field.maxXMm - 1000)
    && p.z >= mmToU(field.minZMm + 1000) && p.z <= mmToU(field.maxZMm - 1000)
    && Math.abs(p.x - hero.x) <= mmToU(20_000 - rule.frameMarginMm)
    && Math.abs(p.z - hero.z) <= mmToU(13_000 - rule.frameMarginMm)
    && p.z - hero.z <= mmToU(rule.hudSouthLimitMm));
}

function killAll(world: World): void {
  for (const beast of world.beasts.list) if (beast.alive) damageBeast(world, beast, 1_000_000, "typed", { source: "slot1", seat: 0, grade: "perfect", scaled: true });
}

describe("survival spawn geometry (S4)", () => {
  it("keeps every member legal in 10,000 seeded ground placements, including corners and edges", () => {
    const positions = [
      [0, 3000], [-23000, -43000], [23000, -43000], [-23000, 7000], [23000, 7000],
      [-23999, -43999], [23999, -43999], [-23999, 7999], [23999, 7999],
      [-23999, -18000], [23999, -18000], [0, -43999], [0, 7999],
    ];
    const worlds = positions.map(([x, z], index) => {
      const world = setup(testHeader({ mode: "survival", seed: 100 + index }));
      world.heroes![0] = { x: mmToU(x!), z: mmToU(z!) };
      return world;
    });
    const fallbacks = new Array<number>(positions.length).fill(0);
    let failures = 0;
    let spreadFailures = 0;
    for (let i = 0; i < 10_000; i += 1) {
      const index = i % worlds.length;
      const world = worlds[index]!;
      const cluster = i % 2 === 0;
      const count = [1, 2, 7, 12][i % 4]!;
      const placed = selectSurvivalSpawn(world, { ...group, count, cluster });
      if (placed.points.length !== count || !geometryValid(world, placed.points)) failures += 1;
      if (placed.fallback) fallbacks[index]! += 1;
      const spread = mmToU(cluster ? FIELD.clusterSpreadMm : FIELD.packSpreadMm);
      if (!placed.points.every((p) => Math.abs(p.x - placed.x) <= spread && p.z >= placed.z && p.z - placed.z <= spread)) spreadFailures += 1;
    }
    console.info("S4 ground fallback / 10000:", fallbacks.reduce((a, b) => a + b, 0), "by hero:", fallbacks);
    expect(fallbacks.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(failures).toBe(0);
    expect(spreadFailures).toBe(0);
    expect(worlds.every((w) => hashedFloats(w, HASH_SKIP).length === 0)).toBe(true);
  });

  it("draws the arc count once per wave from the spawn stream", () => {
    const world = setup();
    const rng = createRng(0).spawn;
    for (let wave = 1; wave <= 6; wave += 1) {
      world.waves.index = wave;
      rng.state = world.rng.spawn.state;
      const expected = rng.int(SURVIVAL.spawn.arcsMin, SURVIVAL.spawn.arcsMax);
      selectSurvivalSpawn(world, group);
      expect(world.survival!.spawnArcs).toBe(expected);
      expect(world.survival!.spawnWave).toBe(wave);
      for (let i = 0; i < 10; i += 1) selectSurvivalSpawn(world, group);
      expect(world.survival!.spawnArcs).toBe(expected);
      expect(world.survival!.spawnWave).toBe(wave);
    }
  });

  it("keeps 10,000 sky fans on the upper edge, clamped inside the northern field boundary", () => {
    const positions = [
      [0, 3000], [-23000, -43000], [23000, -43000], [-23000, 7000], [23000, 7000],
      [-23999, -43999], [23999, -43999], [-23999, 7999], [23999, 7999],
      [-23999, -18000], [23999, -18000], [0, -43999], [0, 7999],
    ];
    const worlds = positions.map(([x, z], index) => {
      const world = setup(testHeader({ mode: "survival", seed: 200 + index }));
      world.heroes![0] = { x: mmToU(x!), z: mmToU(z!) };
      return world;
    });
    let failures = 0;
    let edgeFailures = 0;
    const fallbacks = new Array<number>(positions.length).fill(0);
    for (let i = 0; i < 10_000; i += 1) {
      const index = i % worlds.length;
      const world = worlds[index]!;
      // Both the sky gate and the species select the upper-edge policy.
      const def: WaveGroupDef = { ...group, gate: i % 2 ? "sky" : "A", species: "hoa-nha", count: [1, 2, 7, 12][i % 4]! };
      const placed = selectSurvivalSpawn(world, def);
      if (placed.points.length !== def.count || !geometryValid(world, placed.points)) failures += 1;
      if (placed.z !== Math.max(mmToU(world.stage.field.minZMm + 1000), world.heroes![0]!.z - mmToU(13_000 - SURVIVAL.spawn.frameMarginMm))) edgeFailures += 1;
      if (placed.fallback) fallbacks[index]! += 1;
    }
    console.info("S4 sky fallback / 10000:", fallbacks.reduce((a, b) => a + b, 0), "by hero:", fallbacks);
    expect(fallbacks.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(failures).toBe(0);
    expect(edgeFailures).toBe(0);
    const atSkyGate = selectSurvivalSpawn(worlds[0]!, { ...group, gate: "sky" });
    expect(atSkyGate.z).toBe(worlds[0]!.heroes![0]!.z - mmToU(13_000 - SURVIVAL.spawn.frameMarginMm));
  });
});

describe("survival spawn portals (S4)", () => {
  it("warns at the due tick and emits beasts at the same locked positions exactly 48 ticks later", () => {
    const world = setup();
    const def = { ...group, cluster: true, elite: "cuong" as const };
    enqueueGroup(world, def, 1, 13);
    world.events.drain();
    world.tick = 12; stepSpawn(world);
    expect(world.events.drain()).toEqual([]);
    world.tick = 13; stepSpawn(world);
    const events = world.events.drain();
    const portal = events.find((e) => e.type === "spawn-portal")!;
    expect(portal).toMatchObject({ type: "spawn-portal", tick: 13, atTick: 61, count: 4, species: "phong-lang" });
    expect(events.some((e) => e.type === "spawn")).toBe(false);
    expect(world.beasts.live).toBe(0);
    const saved = world.survival!.portals[0]!;
    const points = saved.points.map((p) => ({ ...p }));
    expect(portal.points).toEqual(points.map((p) => ({ x: uToM(p.x), z: uToM(p.z) })));
    expect(world.survival!.portalCount).toBe(4);
    expect(geometryValid(world, points)).toBe(true);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
    const hash = hashWorldHex(world);
    saved.points[0] = { ...saved.points[0]!, x: saved.points[0]!.x + 1 };
    expect(hashWorldHex(world)).not.toBe(hash);
    saved.points[0] = { ...points[0]! };
    // Movement during the warning must not cause a second placement or RNG draw.
    world.heroes![0]!.x += mToU(4);
    const rng = world.rng.spawn.state;
    for (let tick = 14; tick < 61; tick += 1) {
      world.tick = tick; stepSpawn(world);
      expect(world.beasts.live).toBe(0);
    }
    world.tick = 61; stepSpawn(world);
    expect(world.beasts.list.map((b) => ({ x: b.x, z: b.z }))).toEqual(points);
    expect(world.events.drain().filter((e) => e.type === "spawn").map((e) => ({ x: e.x, z: e.z }))).toEqual(portal.points);
    expect(world.beasts.list.map((b) => b.bornAt)).toEqual([61, 61, 61, 61]);
    expect(world.beasts.list.map((b) => b.elite)).toEqual(["cuong", null, null, null]);
    expect(world.beasts.list.every((b) => b.cluster === saved.cluster)).toBe(true);
    expect(world.rng.spawn.state).toBe(rng);
    expect(world.survival!.portalCount).toBe(0);
    expect(world.survival!.portals).toEqual([]);
  });

  it("holds the last wave open until its final portal opens and those beasts die", () => {
    const stage = { ...THANH_THACH_AI, boss: null, waves: [{ ...THANH_THACH_AI.waves[0]!, groups: [group] }] };
    const world = setup(testHeader({ mode: "survival" }), stage);
    world.phase = "wave";
    world.waves.index = 1;
    world.waves.startedAt = -1;
    world.waves.groupsTotal = 2;
    world.waves.groupsSpawned = 1;
    spawnGroup(world, { ...group, count: 1 }, { wave: 1, summoned: false });
    killAll(world);
    enqueueGroup(world, group, 1, 0);
    for (let tick = 0; tick < 48; tick += 1) {
      step(world);
      expect(world.phase).toBe("wave");
      expect(world.waves.groupsSpawned).toBe(1);
      expect(world.waves.endedThrough).toBe(0);
      expect(world.waves.liveByWave[1]).toBe(0);
    }
    step(world);
    expect(world.waves.groupsSpawned).toBe(2);
    expect(world.waves.liveByWave[1]).toBe(group.count);
    expect(world.phase).toBe("wave");
    killAll(world); step(world);
    expect(world.waves.liveByWave[1]).toBe(0);
    expect(world.waves.endedThrough).toBe(1);
    expect(world.phase).toBe("victory");
  });

  it.each([["relax", 133], ["balanced", 200]] as const)("reserves %s capacity for portals before immediate boss calls (cap %i)", (preset, cap) => {
    const world = setup(testHeader({ mode: "survival", preset }));
    expect(world.liveCap).toBe(cap);
    enqueueGroup(world, { ...group, count: cap - 1 }, 1, 0);
    stepSpawn(world);
    expect(world.beasts.live).toBe(0);
    expect(world.survival!.portalCount).toBe(cap - 1);
    expect(liveRoom(world)).toBe(1);
    const rng = world.rng.spawn.state;
    expect(spawnGroup(world, { ...group, count: 2 }, { wave: 0, summoned: true })).toEqual([]);
    expect(world.rng.spawn.state).toBe(rng);
    const summoned = spawnGroup(world, { ...group, count: 1 }, { wave: 0, summoned: true });
    expect(summoned).toHaveLength(1);
    expect(summoned[0]!.summoned).toBe(true);
    expect(geometryValid(world, summoned)).toBe(true);
    expect(liveRoom(world)).toBe(0);
    enqueueGroup(world, { ...group, gate: "B", count: 2 }, 1, 0);
    for (let tick = 1; tick <= 48; tick += 1) {
      world.tick = tick; stepSpawn(world);
      expect(world.beasts.live + world.survival!.portalCount).toBeLessThanOrEqual(cap);
    }
    expect(world.beasts.live).toBe(cap);
    expect(world.spawn.pending).toHaveLength(1);
    expect(world.spawn.capWaitTicks).toBeGreaterThan(0);
    killAll(world); step(world); step(world);
    expect(world.spawn.pending).toEqual([]);
    expect(world.survival!.portalCount).toBe(2);
    for (let i = 0; i < 100; i += 1) {
      spawnGroup(world, { ...group, count: 1 }, { wave: 0, summoned: true });
      step(world);
      expect(world.beasts.live + world.survival!.portalCount).toBeLessThanOrEqual(cap);
    }
  });

  it.each(["learn", "challenge"] as Preset[])("uses the configured %s cap independently of the campaign stage ceiling", (preset) => {
    expect(setup(testHeader({ mode: "survival", preset })).liveCap).toBe(SURVIVAL.cap.live[preset]);
    expect(setup(testHeader({ mode: "survival", preset }), { ...THANH_THACH_AI, liveCap: 20 }).liveCap).toBe(SURVIVAL.cap.live[preset]);
  });

  it("places the boss itself on the ellipse immediately without adding a portal", () => {
    const world = setup();
    world.phase = "boss";
    step(world);
    expect(world.waves.bossStarted).toBe(true);
    const event = world.events.drain().find((e) => e.type === "spawn")!;
    expect(event.species).toBe("thiet-boi-lang-vuong");
    expect(geometryValid(world, [{ x: mToU(event.x), z: mToU(event.z) }])).toBe(true);
    expect(world.survival!.portalCount).toBe(0);
  });

  it("stretches wave offsets 10 percent before rounding to integer ticks, retaining heart offsets", () => {
    for (const mode of ["heart", "survival"] as const) {
      const world = setup(testHeader({ mode }));
      world.tick = 123;
      scheduleWave(world, 2);
      const groups = world.stage.waves[1]!.groups;
      expect(world.spawn.pending.map((p) => p.tick)).toEqual(groups.map((g) => {
        const ms = spawnMs(world, g.atMs);
        return 123 + msToTicks(mode === "survival" ? mulDiv(ms, SURVIVAL.spawn.durationStretchPm, 1000) : ms);
      }));
      expect(world.spawn.pending.every((p) => Number.isSafeInteger(p.tick))).toBe(true);
    }
  });

  it("replays 3,600 real ticks with movement and spawn portals identically", () => {
    const header = testHeader({ mode: "survival" });
    const world = setup(header);
    const local = createLocal(0, THANH_THACH_AI, world.gPm, matchMode(header));
    const log: ReplayEntry[] = [];
    let portals = 0;
    for (let tick = 0; tick < 3600; tick += 1) {
      const inputs: LocalInput[] = tick % 300 === 0 ? [{ type: "arrows", mask: [8, 1, 4, 2][Math.floor(tick / 300) % 4]! }] : [];
      stepMatch(world, local, inputs, tick === 0 ? [{ type: "start" }] : [], log);
      portals += world.events.drain().filter((e) => e.type === "spawn-portal").length;
    }
    const replayed = runLog(header, log, 3600);
    expect(portals).toBeGreaterThan(0);
    expect(hashWorldHex(replayed.world)).toBe(hashWorldHex(world));
    expect(hashLocalHex(replayed.local)).toBe(hashLocalHex(local));
    expect(replayed.world.survival).toEqual(world.survival);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
  });

  it.each(["legacy", "heart"] as const)("retains the pre-S4 %s hash after 600 ticks in wave one", (mode) => {
    const world = setup(mode === "legacy" ? testHeader() : testHeader({ mode: "heart" }));
    const local = createLocal(0, THANH_THACH_AI, world.gPm);
    for (let tick = 0; tick < 600; tick += 1) stepMatch(world, local, [], tick === 0 ? [{ type: "start" }] : []);
    expect(world.waves.index).toBe(1);
    expect(hashWorldHex(world)).toBe("55120f8a");
    expect(hashLocalHex(local)).toBe("2d5a4c76");
    expect("survival" in world).toBe(false);
    expect(world.events.drain().some((e) => e.type === "spawn-portal")).toBe(false);
  });
});
