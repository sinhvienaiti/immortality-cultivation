import { describe, expect, it } from "vitest";
import { M0A_WAVES } from "../../src/content/data/waves";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { GATES, STAGE_M0A, SURVIVAL } from "../../src/content/rules";
import { createWorld, step } from "../../src/sim/world";
import { survivalWaveGroups } from "../../src/sim/survival-waves";
import { callW100 } from "../../src/sim/boss";
import { BOSSES } from "../../src/content/data/boss";
import { checkWaves, scheduleWave } from "../../src/sim/waves";
import { enqueueGroup, spawnBeast, spawnGroup, stepSpawn } from "../../src/sim/spawn";
import { damageBeast } from "../../src/sim/combat";
import { mmToU } from "../../src/sim/fixed";
import { testHeader } from "../local/fakes";
import { runSurvival } from "../../scripts/balance/survival-bot";

const setup = (mode: "survival" | "heart" = "survival", preset = "balanced" as const) => createWorld(THANH_THACH_AI, 1, testHeader({ mode, preset, ...(mode === "survival" ? { arena: "open" as const } : {}) }));

describe("xa52 survival waves", () => {
  it("budgets 20–50 heads, including clusters, generals, the boss and its bounded adds", () => {
    const world = setup(), totals: number[] = [];
    for (let wave = 1; wave <= 6; wave++) {
      const groups = survivalWaveGroups(world, wave);
      expect(groups.length).toBeGreaterThan(1);
      expect(groups.filter(g => g.cluster).every(g => g.count === 7)).toBe(true);
      expect(groups.every(g => M0A_WAVES[wave - 1]!.groups.some(old => old.atMs === g.atMs && old.gate === g.gate && old.species === g.species && old.count >= g.count))).toBe(true);
      const total = groups.reduce((sum, g) => sum + g.count, 0) + (wave === 4 || wave === 6 ? 6 : 0) + (wave === 6 ? 1 + 9 * SURVIVAL.bossSummonCalls : 0);
      totals.push(total);
      expect(total).toBeGreaterThanOrEqual(20); expect(total).toBeLessThanOrEqual(50);
    }
    expect(totals).toEqual([20, 28, 36, 42, 47, 50]);
  });
  it("preserves the campaign groups, timing and live cap", () => {
    const world = setup("heart");
    expect(STAGE_M0A.liveCap).toBe(90); expect(world.liveCap).toBe(90);
    for (let wave = 1; wave <= 6; wave++) {
      world.spawn.pending.length = 0; scheduleWave(world, wave);
      expect(world.spawn.pending.map(e => e.group)).toEqual(M0A_WAVES[wave - 1]!.groups);
    }
    expect(M0A_WAVES.map(w => w.groups.reduce((n, g) => n + g.count, 0))).toEqual([45,57,71,73,92,107]);
  });
  it("advances a timed survival wave with survivors, retaining them into the next wave", () => {
    const world = setup();
    world.phase = "wave"; world.waves.index = 1; world.waves.startedAt = 0;
    world.waves.groupsTotal = world.waves.groupsSpawned = 1;
    const survivors = spawnGroup(world, { atMs: 0, gate: "A", species: "thach-thu", count: 7, cluster: true }, { wave: 1, summoned: false });
    world.tick = 60 * 60; checkWaves(world);
    expect(world.waves.endedThrough).toBe(1); expect(world.phase).toBe("break");
    world.cardOffer = undefined; world.tick = world.phaseEndsAt; step(world);
    world.tick = world.phaseEndsAt; step(world);
    expect(world.waves.index).toBe(2);
    for (let i = 0; i < 600; i++) step(world);
    expect(world.waves.liveByWave[1]).toBe(7); expect(world.waves.liveByWave[2]).toBeGreaterThan(0);
    expect(survivors.every(b => b.alive)).toBe(true);
  });
  it("reserves portals at 200 and releases a waiting group only when capacity is free", () => {
    const world = setup(); expect(world.liveCap).toBe(200);
    const g = { atMs: 0, gate: "A" as const, species: "thach-thu" as const, count: 200 };
    spawnGroup(world, g, { wave: 1, summoned: false });
    enqueueGroup(world, { ...g, count: 1 }, 2, 0); stepSpawn(world);
    expect(world.beasts.live).toBe(200); expect(world.spawn.pending).toHaveLength(1);
    const b = world.beasts.list[0]!; b.x = mmToU(20_000); damageBeast(world, b, 1_000_000, "typed", { source: "slot1", seat: 0, grade: "perfect", scaled: true }); step(world);
    stepSpawn(world); expect(world.spawn.pending).toHaveLength(0);
    expect(world.beasts.live + world.survival!.portalCount).toBe(200);
  });
  it("limits actual final-boss summons to the reserved nine beasts", () => {
    const world = setup(); world.phase = "boss"; world.waves.index = 6; world.waves.bossStarted = true;
    spawnBeast(world, "tuong-lieu", "A", { wave: 0 });
    for (let tick = 0; tick < 120 * 60; tick++) step(world);
    expect(world.boss.summonedW100).toBe(callW100(BOSSES["tuong-lieu"]));
    expect(world.beasts.list.filter(b => b.summoned)).toHaveLength(9);
  });
  it.each([["balanced", "slots"], ["balanced", "talisman"], ["challenge", "slots"], ["challenge", "talisman"]] as const)("no-type loses all 20 seeds by wave three in %s/%s", (preset, skillMode) => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = runSurvival({ seed, preset, bot: "no-type", policy: "no-type", arena: "open", skillMode });
      expect(run.outcome, `seed ${seed}`).toBe("defeat"); expect(run.endWave).toBeLessThanOrEqual(GATES.cb1LoseByWave);
    }
  }, 120_000);
});
