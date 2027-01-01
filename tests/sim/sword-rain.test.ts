import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { CLOSE, END, FALLEN, GREAT, GUSTS, HOME, JETS, KINGFALL, LAST, PLUNGE, STANDS, STOP, STROKE, STRUCK, SWEEP, THIN, WAYS } from "../../src/content/data/sword-rain-clock";
import { SWORD_RAIN, swordRainStrikes } from "../../src/content/data/sword-rain";
import type { SkillSet, World } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "mua-kiem"];
function cast(id = 2, start = 0) {
  const match = makeWorld({ mode: "survival", skills }), { world } = match;
  world.tick = start;
  world.skills.nextId = id;
  Object.assign(world.heroes![0]!, at(0, 0));
  world.seats[0]!.chanNguyenPm = 100_000;
  world.casts.prepared[0] = castOf(world, 5);
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(3, -7), aim: at(9, 3) });
  expect(world.casts.prepared[0]).toBeNull();
  return match;
}
function target(world: World, x: number, z: number) {
  const foe = addBeast(world, "nham-vien", { x, z });
  foe.hp = foe.hpMax = 1_000_000;
  return foe;
}

// Independent samples from r6, including late landings that overlap the next gust.
const samples = [
  [[153, 0, -15.6, .4], [182, 0, 16.69627432, -1.173642798],
   [183, 1, 18.9, -6.8], [211, 1, -13.728677383, 8.780583674],
   [204, 2, 20.6, -1.8], [225, 2, -9.6, -8.4]],
  [[153, 0, -20.2, 3.2], [204, 0, -15.6, -9.2],
   [186, 1, 15.4, -.6], [209, 1, -14.307417208, 2.827094489],
   [218, 2, 17.8, 4.4], [232, 2, 4.101985652, -13.938516596]],
] as const;

describe("Sword Rain", () => {
  it("rounds the r6 clock at 60 Hz and projects each gust onto the ground", () => {
    const ticks = (s: number) => Math.round(s * 60);
    expect([STOP, ...GUSTS, ...SWEEP, THIN, LAST, STRUCK, PLUNGE, KINGFALL, STROKE, STANDS, HOME, CLOSE, END])
      .toEqual([1.6, 2.36, 2.88, 3.4, .28, .28, .36, 4.02, 4.02, 4.98, 6.55, 6.6, 5 / 60, 3.45, 6.55 + 4 / 60, 10, 12.05].map(ticks));
    expect(GREAT).toEqual([[148, 153, 158, 151], [179, 185, 190, 182], [211, 215, 218, 222, 209, 224, 212, 220]]);
    expect(WAYS).toEqual([[.74, -.17], [-.74, -.17], [.05, -.905]].map(v => v.map(c => Math.round(1e6 * c / Math.hypot(...v)))));
    expect(SWORD_RAIN.effect).toMatchObject({ north: true, minMm: 9360, maxMm: 9360, clusterMm: 19500, releaseTick: 142, endTick: 723 });
  });

  for (const i of [0, 1] as const) it(`lands only the ground blades of seed ${38 + i}, relative to the cast`, () => {
    const { world, of } = cast(10 + i, 37), blows = swordRainStrikes(10 + i);
    expect(FALLEN[i]).toHaveLength(61 - i);
    expect(new Set(JETS[i]).size).toBe(14);
    expect(blows).toHaveLength(76 - i);
    expect(of("skill-fx")[0]).toMatchObject({ count: blows.length, forge: { castId: 10 + i, toX: 0, toZ: -9360 } });
    const gusts = blows.slice(0, -16);
    expect([1, 2, 3].map(k => gusts.filter(b => b.once === k).length)).toEqual(i ? [21, 23, 15] : [22, 16, 22]);
    for (const [tick, k, x, z] of samples[i]) {
      const [dx, dz] = WAYS[k];
      expect(gusts).toContainEqual(expect.objectContaining({ tick, once: k + 1, way: { dx, dz },
        acrossMm: Math.round(x * 1300), alongMm: Math.round((-4.2 - z) * 1300), radiusMm: 1690, w100: 30 }));
    }
    const king = i ? { acrossMm: -9620, alongMm: -260 } : { acrossMm: 7020, alongMm: 260 };
    expect(blows.at(-16)).toMatchObject({ ...king, tick: 241, radiusMm: 5850, w100: 110 });
    expect(blows.at(-15)).toMatchObject({ ...king, tick: 299, radiusMm: 7800, w100: 80, pushMm: 0 });
    expect(blows.at(-14)).toMatchObject({ ...king, tick: 397, once: 4, radiusMm: 9100, w100: 180, great: true });
    expect(blows.at(-13)).toMatchObject(i ? { acrossMm: 12220, alongMm: 7540 } : { acrossMm: -12480, alongMm: 5460 });
    expect(blows.slice(-13).every(b => b.tick === 397 && b.once === 4 && b.radiusMm === 4160 && b.w100 === 90 && !b.great)).toBe(true);
    Object.assign(world.heroes![0]!, at(-4, 3));
    const miss = target(world, -23, -38);
    advance(world, 724, [stepSkills]);
    const landed = of("skill-fx").flatMap(({ tick, forge }) =>
      forge?.stage === "forge-strike" ? [[tick - 37, forge.x, forge.z]] : []);
    expect(landed).toEqual(blows.map(b => [b.tick, b.acrossMm, -9360 - b.alongMm]));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: 760, stage: "forge-end" });
    expect(miss.hp).toBe(miss.hpMax);
    expect(world.skills.forge).toHaveLength(0);
  });

  it("hits once per gust even inside two overlapping blades, and pushes along the hand", () => {
    for (const [k, tick, x, z] of [[0, 160, 5.7945, -13.777], [1, 189, -8.1995, -20.1165], [2, 224, -9.395, -13.0515]] as const) {
      const { world, of } = cast();
      world.tick = tick;
      const fixed = target(world, x, z), pushed = target(world, x, z);
      fixed.tier = "general";
      const [dx, dz] = WAYS[k], before = at(x, z);
      advance(world, 1, [stepSkills]);
      expect(pushed.x - before.x).toBeCloseTo(dx * .048, 0);
      expect(pushed.z - before.z).toBeCloseTo(dz * .048, 0);
      advance(world, 6, [stepSkills]);
      expect(of("hit").filter(e => e.beast.serial === fixed.serial).map(e => e.tick)).toEqual([tick]);
    }
  });

  it("hits on landing, lightning and plunge only, with no push from the bolt", () => {
    const { world, of } = cast();
    world.tick = 241;
    const foe = target(world, 7.02, -10.62);
    advance(world, 59, [stepSkills]);
    expect(foe).toMatchObject(at(7.02, -13.22));
    advance(world, 424, [stepSkills]);
    expect(foe).toMatchObject(at(7.02, -17.42));
    expect(of("hit").map(e => e.tick)).toEqual([241, 299, 397]);
  });

  it("gives the king priority over a jet, and the first jet priority over its neighbour", () => {
    const { world, of } = cast();
    world.tick = 397;
    const king = target(world, 15.35, -8.06), pair = target(world, -17.55, -1.43);
    advance(world, 327, [stepSkills]);
    expect(of("hit").map(e => e.beast.serial)).toEqual([king.serial, pair.serial]);
    expect(king.x).toBeGreaterThan(at(15.35, 0).x);
    expect(pair.x).toBeGreaterThan(at(-17.55, 0).x);
    expect(king.hp).toBeLessThan(pair.hp);
  });

  it("cancels the rest of the storm when the match ends after the first gust", () => {
    const { world, of } = cast(2, 1000);
    const foe = target(world, 7.02, -9.62);
    advance(world, 183, [stepSkills]);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    const hp = foe.hp;
    advance(world, 723, [stepSkills]);
    expect(foe.hp).toBe(hp);
    expect(of("skill-fx").some(e => e.stage === "forge-strike" && e.tick > 1183)).toBe(false);
  });

  it("replays a real plunge with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "mua-kiem" && e.forge?.stage === "forge-strike" && e.forge.great);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
