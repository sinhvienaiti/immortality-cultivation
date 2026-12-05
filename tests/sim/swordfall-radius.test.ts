import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { hashWorldHex } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

function sample(distances: number[], survival = false) {
  const { world, of } = makeWorld({ seed: 90, ...(survival ? { mode: "survival" as const } : {}) });
  setTamNhan(world, false);
  const beasts = distances.map(x => addBeast(world, "thiet-boi-lang-vuong", { x, z: -6 }));
  expect(resolveCast(world, castOf(world, 4, { actionId: 90, wordId: "xa90", quality: "good", aim: at(0, -6) }))).toBe(true);
  advance(world, 13, [stepSkills]);
  const radiusU = world.skills.zones[0]!.radiusU;
  const slowed = beasts.map(b => b.slows.some(s => s.source === "lac-kiem-tran" && s.pct === 20));
  advance(world, 300, [stepSkills]);
  const hits = of("hit").filter(e => e.source === "slot4");
  const damage = beasts.map(b => b.hpMax - b.hp);
  return { damage, slowed, radiusU, total: damage.reduce((a, b) => a + b, 0),
    uniqueVictims: damage.filter(d => d > 0).length, meanHitsPerScheduledBeat: hits.length / 10,
    ticks: [...new Set(hits.map(h => h.tick))], hash: hashWorldHex(world) };
}

describe("xa90 Swordfall Formation radius", () => {
  it("records the same fixed crowd before and after the radius change", () => {
    const result = sample([0, 1, 4, 5, 6, 6.5, 7.5]);
    console.info("XA90_FIXED_CROWD", JSON.stringify({ effect: kiemSkill(4).effect, ...result }));
    expect(sample([0, 1, 4, 5, 6, 6.5, 7.5])).toEqual(result);
  });

  it("hits and slows at 6.5 m, excludes 7.5 m, and repeats deterministically", () => {
    const result = sample([6.5, 7.5]);
    expect(result.damage).toEqual([500, 0]);
    expect(result.slowed).toEqual([true, false]);
    expect(result.ticks).toEqual([12, 42, 72, 102, 132, 162, 192, 222, 252, 282]);
    expect(sample([6.5, 7.5])).toEqual(result);
  });

  it("preserves damage, cap, slow, timing and targeting range", () => {
    expect(kiemSkill(4).effect).toEqual({ kind: "zone", radiusMm: 7000, durationMs: 5000,
      w100PerS: 110, slowPct: 20, capW100: 1600, rangeMm: 12000, openTick: 12, beatTicks: 30 });
    expect(sample([0, 1, 4, 5, 6, 6.5, 7.5]).total).toBe(1440);
  });

  it("retains the existing Survival area multiplier (7 m becomes 10.5 m)", () => {
    const result = sample([10.5, 10.5 + 1 / 60000], true);
    expect(result.radiusU).toBe(630000);
    expect(result.damage[0]).toBeGreaterThan(0);
    expect(result.damage[1]).toBe(0);
    expect(result.slowed).toEqual([true, false]);
  });
});
