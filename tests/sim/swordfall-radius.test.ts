import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { hashWorldHex } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

function sample(distances: number[], survival = false) {
  const { world, of } = makeWorld({ seed: 90, ...(survival ? { mode: "survival" as const } : {}) });
  setTamNhan(world, false);
  expect(resolveCast(world, castOf(world, 4, { actionId: 90, wordId: "xa90", quality: "good", aim: at(0, -10) }))).toBe(true);
  advance(world, 96, [stepSkills]);
  // Isolate pulse boundaries from boss targeting and the six earlier strikes.
  const beasts = distances.map(x => addBeast(world, "thiet-boi-lang-vuong", { x, z: -10 }));
  advance(world, 1, [stepSkills]);
  const radiusU = world.skills.zones[0]!.radiusU;
  const slowed = beasts.map(b => b.slows.some(s => s.source === "lac-kiem-tran" && s.pct === 20));
  advance(world, 287, [stepSkills]);
  const hits = of("hit").filter(e => e.source === "slot4" && e.tick >= 96);
  const pulseHits = beasts.map(b => hits.filter(h => h.beast.serial === b.serial).length);
  const damage = beasts.map(b => b.hpMax - b.hp);
  return { pulseHits, damage, slowed, radiusU, total: damage.reduce((a, b) => a + b, 0),
    uniqueVictims: damage.filter(d => d > 0).length, meanHitsPerScheduledBeat: hits.length / 10,
    ticks: [...new Set(hits.map(h => h.tick))], hash: hashWorldHex(world) };
}

describe("xa90 Swordfall Formation radius", () => {
  it("records the same fixed crowd before and after the radius change", () => {
    const result = sample([0, 1, 4, 5, 6, 6.5, 7.5]);
    console.info("XA90_FIXED_CROWD", JSON.stringify({ effect: kiemSkill(4).effect, ...result }));
    expect(sample([0, 1, 4, 5, 6, 6.5, 7.5])).toEqual(result);
  });

  it("pulses and slows at 6.5 m, excludes 7.5 m from pulses, and repeats deterministically", () => {
    const result = sample([6.5, 7.5]);
    expect(result.damage[0]).toBeGreaterThanOrEqual(540);
    expect(result.pulseHits).toEqual([10, 0]);
    expect(result.slowed).toEqual([true, false]);
    expect(result.ticks).toEqual([96, 126, 156, 186, 216, 246, 276, 306, 336, 366]);
    expect(sample([6.5, 7.5])).toEqual(result);
  });

  it("preserves damage, cap, slow, timing and targeting range", () => {
    expect(kiemSkill(4).effect).toEqual({ kind: "zone", radiusMm: 7000, durationMs: 5000,
      w100PerS: 120, slowPct: 20, capW100: 1600, rangeMm: 14000, openTick: 0, beatTicks: 30,
      releaseTick: 48, stakeTick: 84, staggerTicks: 2, stakeRadiusMm: 2000, stakeW100: 50, stakePushMm: 600,
      firstBeatTick: 96, fallTick: 384, fallRadiusMm: 9000, fallW100: 200, fallPushMm: 2500 });
    expect(sample([0, 1, 4, 5, 6, 6.5, 7.5]).total).toBe(1440);
  });

  it("matches the 7 m lab field in Survival", () => {
    const result = sample([7, 7 + 1 / 60000], true);
    expect(result.radiusU).toBe(420000);
    expect(result.damage[0]).toBeGreaterThan(0);
    expect(result.ticks).toHaveLength(10);
    expect(result.pulseHits).toEqual([10, 0]);
    expect(result.slowed).toEqual([true, false]);
  });
});
