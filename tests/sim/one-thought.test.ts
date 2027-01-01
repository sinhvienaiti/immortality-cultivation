import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BACK, BURST, CUTS, DRAW, EDGE, END, GO, HIT, HOME, MARK, MEND, OPEN, UP_FROM } from "../../src/content/data/one-thought-clock";
import { ONE_THOUGHT } from "../../src/content/data/one-thought";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "nhat-niem"];
function cast(start = 0, heroZ = 0) {
  const match = makeWorld({ mode: "survival", skills }), { world } = match;
  world.tick = start;
  Object.assign(world.heroes![0]!, at(0, heroZ));
  world.seats[0]!.chanNguyenPm = 100_000;
  world.casts.prepared[0] = castOf(world, 5);
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(3, heroZ - 7), aim: at(9, heroZ + 3) });
  expect(world.casts.prepared[0]).toBeNull();
  return match;
}

// Independent r5 film coordinates and times, in plan order (not chronological).
const lines = [
  [-90, 918, 1740, 102, 74, 13], [2010, 718, 150, 50, 96, 12],
  [1228, 1140, 1425, -60, 169, 10], [30, 322, 930, 566, 116, 8],
  [1130, 602, 1990, 330, 128, 8], [452, -60, 706, 1140, 155, 10],
  [2000, 985, 1010, 560, 143, 9], [-110, 640, 2030, 236, 197, 13],
] as const;
const EYE = { y: 43.8316, z: 26.5016, sin: 0.819152, cos: 0.573576, fx: 2.256064, fy: 4.010781 };
const toCourt = (px: number, py: number): [number, number] => {
  const x = (px / 960 - 1) / EYE.fx,
    y = (1 - py / 540) / EYE.fy,
    dy = -EYE.sin + y * EYE.cos,
    dz = -EYE.cos - y * EYE.sin,
    t = -EYE.y / dy;
  return [x * t, EYE.z + dz * t];
};
const { strikes } = ONE_THOUGHT.effect;
function target(world: ReturnType<typeof cast>["world"], x: number, z: number) {
  const foe = addBeast(world, "nham-vien", { x, z });
  foe.hp = foe.hpMax = 1_000_000;
  return foe;
}

describe("One Thought", () => {
  it("freezes at DRAW, opens all wounds at BURST and leaves the restoration harmless", () => {
    expect([DRAW, HOME, OPEN, BACK, GO, HIT, BURST, EDGE, UP_FROM, MEND, END])
      .toEqual([60, 214, 240, 253, 262, 272, 275, 292, 464, 660, 912]);
    const [x, z] = toCourt(1035, 412);
    expect(MARK).toEqual({ x: +x.toFixed(3), z: +z.toFixed(3) });
    expect(ONE_THOUGHT.effect).toMatchObject({ north: true, minMm: 14582, maxMm: 14582, clusterMm: 19500, releaseTick: 60, endTick: 912 });
    expect(strikes[0]).toMatchObject({ tick: 60, w100: 0, capW100: 0, pushMm: 0, pin: 275 });
    expect(strikes[0]!.radiusMm).toBeGreaterThan(Math.hypot(161830, 106540 + 14582));
    expect(strikes.every(b => !b.pullMm && b.tick < UP_FROM)).toBe(true);
    expect(strikes.filter(b => b.great)).toEqual([strikes.at(-4)]);
    const mark = { acrossMm: Math.round(x * 1300), alongMm: 0 };
    expect(strikes.at(-4)).toMatchObject({ ...mark, tick: 275, radiusMm: 6500, w100: 170, great: true });
    for (const [i, [inner, outer, w100]] of ([[0, 8, 90], [8, 15, 70], [15, 22, 50]] as const).entries()) {
      const wave = strikes.slice(-3)[i]!;
      const middle = (inner + outer) / 2;
      expect(wave).toMatchObject({ ...mark, innerMm: inner * 1300, radiusMm: outer * 1300, w100, tick: Math.round(275 + (middle - 3) / 1.7) });
      expect(Math.abs((wave.tick - 275) * 1.7 + 3 - middle)).toBeLessThanOrEqual(.85);
      expect(wave.pushMm).toBeGreaterThan(0);
    }
  });

  it("reprojects every ground sample, checking both visible ends and the normal of each cut", () => {
    let index = 1;
    expect(CUTS).toHaveLength(lines.length);
    for (const [i, [ax, ay, bx, by, at, takes]] of lines.entries()) {
      const cut = CUTS[i]!, [x0, z0] = toCourt(ax, ay), [x1, z1] = toCourt(bx, by);
      const length = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / length, dz = (z1 - z0) / length;
      const aside = { dx: Math.round(dx * 1e6), dz: Math.round(dz * 1e6) };
      expect(cut).toMatchObject({ at, takes, ...aside });
      // Intersect the line with all four edges in picture space before projecting.
      const u = [0, 1, -ax / (bx - ax), (1920 - ax) / (bx - ax), -ay / (by - ay), (1080 - ay) / (by - ay)]
        .filter(v => v >= 0 && v <= 1).sort((a, b) => a - b);
      const ends = u.map(v => [ax + v * (bx - ax), ay + v * (by - ay)] as const)
        .filter(([x, y]) => x >= -1e-6 && x <= 1920.000001 && y >= -1e-6 && y <= 1080.000001)
        .map(([x, y]) => toCourt(x, y));
      expect(ends).toHaveLength(2);
      const [a, b] = ends[0]!, [c, d] = ends[1]!;
      const count = Math.floor(Math.hypot(c - a, d - b) / 2) + 1;
      expect(cut.points).toHaveLength(count);
      for (const [j, point] of cut.points.entries()) {
        const offset = 2 * j - (count - 1);
        const x = (a + c) / 2 + dx * offset, z = (b + d) / 2 + dz * offset;
        expect(point).toEqual([+x.toFixed(7), +z.toFixed(7)]);
        expect(strikes[index++]).toMatchObject({ tick: 275, acrossMm: Math.round(1300 * x), alongMm: Math.round(-1300 * (z + 8.217)),
          radiusMm: 2080, once: 1, aside, w100: 60, pushMm: 1500 });
      }
    }
    expect(index).toBe(strikes.length - 4);
  });

  it("holds ordinary beasts across the whole arena without hurting or moving them", () => {
    const { world, of } = cast(1000);
    const far = target(world, -23, 7), boss = target(world, 0, -10), general = target(world, 5, -8);
    const elite = addBeast(world, "nham-vien", { x: 0, z: -8, elite: "cuong" });
    boss.boss = true;
    general.tier = "general";
    for (const foe of [far, boss, general, elite]) foe.bornAt = 0;
    advance(world, 60, [stepSkills]);
    expect(far.hardUntil).toBeLessThanOrEqual(world.tick);
    advance(world, 215, [stepSkills]);
    expect(far.hardUntil).toBe(1275);
    expect(far).toMatchObject(at(-23, 7));
    for (const foe of [elite, boss, general]) expect(foe.hardUntil).toBeLessThanOrEqual(1060);
    expect(of("hit")).toHaveLength(0);
  });

  it("counts a crossing once, the thrust once and the wave once, independent of hero movement", () => {
    const { world, of } = cast(37);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", toX: 0, toZ: -14582 });
    Object.assign(world.heroes![0]!, at(5, 3));
    const centre = target(world, 2.513, -14.582), miss = target(world, -23, -38);
    centre.tier = "general";
    advance(world, 913, [stepSkills]);
    expect(of("hit").map(e => [e.tick - 37, e.beast.serial])).toEqual([275, 275, 276].map(t => [t, centre.serial]));
    expect(miss.hp).toBe(miss.hpMax);
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: 949, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("throws foes to opposite sides of the blade", () => {
    const { world, of } = cast(), first = strikes[5]!, { dx, dz } = first.aside!;
    const x = first.acrossMm / 1000, z = (-14582 - first.alongMm) / 1000;
    const foes = [-1, 1].map(side => target(world, x, z + side * .2));
    advance(world, 276, [stepSkills]);
    expect(of("hit").map(e => e.tick)).toEqual([275, 275]);
    for (const [i, foe] of foes.entries()) {
      const side = i === 0 ? -1 : 1, before = at(x, z + side * .2);
      expect(foe.x - before.x).toBeCloseTo(-side * dz * .09, 0);
      expect(foe.z - before.z).toBeCloseTo(side * dx * .09, 0);
    }
  });

  it("pushes from MARK and never repeats a wave even across the band boundaries", () => {
    const { world, of } = cast();
    world.tick = 276;
    const foes = [10.4, 10.401, 19.5, 19.501, 28.6, 28.601].map(r => target(world, 2.513, -14.582 - r));
    advance(world, 10, [stepSkills]);
    expect(of("hit").map(e => [e.tick, e.beast.serial])).toEqual([276, 280, 280, 284, 284].map((t, i) => [t, foes[i]!.serial]));
    expect(foes[0]).toMatchObject(at(2.513, -26.482));
    expect(foes[5]!.hp).toBe(foes[5]!.hpMax);
  });

  it("releases pins and cancels every pending blow when the match ends mid-cut", () => {
    const { world, of } = cast(1000);
    const foe = target(world, 2.513, -14.582);
    foe.bornAt = 0;
    const original = foe.hardUntil;
    advance(world, 160, [stepSkills]);
    expect(foe.hardUntil).toBe(1275);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(foe.hardUntil).toBe(original);
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, 912, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike").map(e => e.tick)).toEqual([1060]);
    expect(of("hit").filter(e => e.skill === "nhat-niem")).toHaveLength(0);
  });

  it("replays a real cast through the last landing with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "nhat-niem" && e.forge?.stage === "forge-strike" && e.forge.k === strikes.length - 1);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
