import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { hashWorldHex } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

function sample(distances: number[]) {
  const { world, of } = makeWorld({ seed: 85 });
  setTamNhan(world, false);
  const beasts = distances.map(x => addBeast(world, "thiet-boi-lang-vuong", { x, z: -6 }));
  world.seats[0]!.chanNguyenPm = 100000;
  expect(resolveCast(world, castOf(world, 5, { actionId: 85, wordId: "xa85", quality: "good", aim: at(0, -6) }))).toBe(true);
  advance(world, 130, [stepSkills]);
  const damage = beasts.map(b => b.hpMax - b.hp);
  const volleys = of("skill-fx").filter(e => e.stage === "ultimate");
  return { damage, total: damage.reduce((a, b) => a + b, 0), meanVictims: volleys.reduce((a, e) => a + e.count, 0) / volleys.length,
    ticks: volleys.map(e => e.tick), hash: hashWorldHex(world) };
}

describe("xa85 Celestial Sword Rain radius", () => {
  it("hits at 10.5 m, excludes 11.5 m, and repeats deterministically", () => {
    const first = sample([0, 10.5, 11.5]);
    expect(first.damage).toEqual([225, 225, 0]);
    expect(first.ticks).toEqual([30, 75, 120]);
    expect(sample([0, 10.5, 11.5])).toEqual(first);
  });

  it("keeps the damage budget, per-beast cap and volley timing", () => {
    expect(kiemSkill(5).effect).toMatchObject({ kind: "ultimate", radiusMm: 11000, rangeMm: 14000,
      totalW100: 1000, perBeastCapW100: 250, posture: 40, hitTicks: [30, 75, 120] });
    const sparse = sample([0, 1, 2, 3]);
    const dense = sample([0, 1, 2, 3, 7, 8, 9, 10.5]);
    expect(sparse.total).toBe(900);
    expect(dense.total).toBe(912); // mulDiv rounds 300 / 8 to 38 per beast per volley.
    expect(dense.damage).toEqual(Array(8).fill(114));
    expect(dense.damage[0]).toBeLessThan(sparse.damage[0]!);
  });

  it("records the same fixed crowd for before/after comparison", () => {
    const result = sample([0, 1, 2, 3, 7, 8, 9, 10.5]);
    console.info("XA85_FIXED_CROWD", JSON.stringify({ effect: kiemSkill(5).effect, ...result }));
    expect(result.total).toBe(result.meanVictims === 4 ? 900 : 912);
  });
});
