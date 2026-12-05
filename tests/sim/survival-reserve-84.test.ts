import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SURVIVAL } from "../../src/content/rules";
import { createWorld, step } from "../../src/sim/world";
import { survivalWaveGroups, unusedSummonGroups } from "../../src/sim/survival-waves";
import { scheduleWave, onBeastGone, checkWaves } from "../../src/sim/waves";
import { spawnBeast, spawnGroup, stepSpawn } from "../../src/sim/spawn";
import { callW100 } from "../../src/sim/boss";
import { BOSSES } from "../../src/content/data/boss";
import { damageBeast } from "../../src/sim/combat";
import { testHeader } from "../local/fakes";
import type { SimEvent } from "../../src/content/types";

function earlyDeaths(seed: number, wave: number, cap = 200, howls = 0) {
  const world = createWorld(THANH_THACH_AI, seed, testHeader({ mode: "survival", arena: "open" }));
  Object.assign(world, { liveCap: cap });
  world.phase = "wave"; world.waves.index = wave; world.waves.startedAt = 0;
  world.waves.groupsTotal = survivalWaveGroups(world, wave).length;
  scheduleWave(world, wave);
  const spawns: SimEvent[] = [];
  const push = world.events.push.bind(world.events);
  world.events.push = (event: SimEvent) => { if (event.type === "spawn") spawns.push(event); push(event); };
  let peak = 0, pendingAfterBoss = false;
  for (let tick = 0; tick < 18_000; tick++) {
    world.cardOffer = undefined;
    // Hold a full cap for 10 seconds, then kill immediately; the sim still owns cleanup/spawning.
    if (tick > 600) for (const beast of world.beasts.list) if (beast.alive) {
      if (beast.tier === "general") beast.howls = howls;
      damageBeast(world, beast, 1_000_000, "typed", { source: "slot1", seat: 0, grade: "perfect", scaled: true });
    }
    step(world);
    peak = Math.max(peak, world.beasts.live + world.survival!.portalCount);
    if (world.waves.bossStarted && world.beasts.live === 0 && world.spawn.pending.length) {
      pendingAfterBoss = true; expect(world.phase).not.toBe("victory");
    }
    if ((world.phase as string) === "victory" || (wave < 6 && world.waves.endedThrough === wave)) break;
  }
  return { world, spawns, peak, pendingAfterBoss };
}

describe("xa84 unused summon reserve", () => {
  it("holds converted reserves at a full cap, then resumes through portals", () => {
    const world = createWorld(THANH_THACH_AI, 2, testHeader({ mode: "survival", arena: "open" }));
    Object.assign(world, { liveCap: 7 });
    world.phase = "wave"; world.waves.index = 4;
    const general = spawnBeast(world, "lang-dau-dan", "A", { wave: 4 });
    spawnGroup(world, { atMs: 0, species: "phong-lang", gate: "A", count: 6 }, { wave: 4, summoned: false });
    onBeastGone(world, general);
    world.tick = world.spawn.pending.at(-1)!.tick;
    stepSpawn(world);
    expect(world.spawn.pending.reduce((n, e) => n + e.group.count, 0)).toBe(6);
    expect(world.survival!.portalCount).toBe(0);
    // Free an ordinary beast; the still-live general cannot trigger a second refund.
    damageBeast(world, world.beasts.list[1]!, 1_000_000, "typed", { source: "slot1", seat: 0, grade: "perfect", scaled: true });
    step(world); stepSpawn(world);
    expect(world.survival!.portalCount).toBe(1);
    expect(world.beasts.live + world.survival!.portalCount).toBe(7);
  });
  it("does not refund a spent boss call or alter the campaign", () => {
    const world = createWorld(THANH_THACH_AI, 2, testHeader({ mode: "survival", arena: "open" }));
    world.waves.index = 6; world.waves.bossStarted = true;
    const boss = spawnBeast(world, "tuong-lieu", "A", { wave: 0 });
    const groups = unusedSummonGroups(world, boss);
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(9);
    expect(groups.every(g => !g.general && !g.elite && (!g.cluster || g.count === 7))).toBe(true);
    world.boss.summonedW100 = callW100(BOSSES["tuong-lieu"]);
    expect(unusedSummonGroups(world, boss)).toEqual([]);
    const campaign = createWorld(THANH_THACH_AI, 2, testHeader({ mode: "heart" }));
    campaign.waves.index = 6; campaign.waves.bossStarted = true;
    expect(unusedSummonGroups(campaign, spawnBeast(campaign, "thiet-boi-lang-vuong", "A", { wave: 0 }))).toEqual([]);
  });
  it("keeps a late general's replacements in its original wave", () => {
    const world = createWorld(THANH_THACH_AI, 2, testHeader({ mode: "survival", arena: "open" }));
    world.waves.index = 5;
    const general = spawnBeast(world, "lang-dau-dan", "A", { wave: 4 });
    onBeastGone(world, general);
    expect(world.spawn.pending.reduce((n, e) => n + e.group.count, 0)).toBe(6);
    expect(world.spawn.pending.every(e => e.wave === 4 && e.tick > world.tick)).toBe(true);
    expect(world.waves.groupsTotal).toBe(0);
  });
  it("does not win while a replacement portal holds the last beast", () => {
    const result = earlyDeaths(2, 6);
    result.world.phase = "boss";
    result.world.survival!.portalCount = 1;
    checkWaves(result.world);
    expect(result.world.phase).toBe("boss");
  });
  it.each([4, 6])("releases the entire unused reserve in wave %i", wave => {
    const result = earlyDeaths(2, wave);
    expect(result.spawns.length).toBe(SURVIVAL.waveCounts[wave - 1]);
    expect(result.world.spawn.pending).toHaveLength(0);
    expect(result.world.survival!.portalCount).toBe(0);
    if (wave === 6) { expect(result.pendingAfterBoss).toBe(true); expect(result.world.phase).toBe("victory"); }
  });
  it.each([40, 60, 133, 200, 7])("respects live plus portal cap %i", cap => {
    const result = earlyDeaths(7, 6, cap);
    expect(result.peak).toBeLessThanOrEqual(cap);
    expect(result.spawns).toHaveLength(50);
  });
  it("does not refund calls already used by a general", () => {
    // Account for calls without adding their beasts: only the unspent three should be queued.
    expect(earlyDeaths(2, 4, 200, 1).spawns).toHaveLength(39);
    expect(earlyDeaths(2, 4, 200, 2).spawns).toHaveLength(36);
  });
  it("replays the same spawn positions/ticks for the same seed", () => {
    expect(earlyDeaths(12, 6).spawns).toEqual(earlyDeaths(12, 6).spawns);
    expect(earlyDeaths(13, 6).spawns).not.toEqual(earlyDeaths(12, 6).spawns);
  });
});
