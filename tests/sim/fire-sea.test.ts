import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BREAK, BURNS, END, HIT, HUSH, LANDS, RELEASE, SHUT, SPREAD, SWELLS, WALL, WELLS, tickOf } from "../../src/content/data/fire-sea-clock";
import { FIRE_SEA } from "../../src/content/data/fire-sea";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "hoa-hai"];
function cast(start = 0) {
  const match = makeWorld({ mode: "survival", skills }), { world } = match;
  world.tick = start;
  Object.assign(world.heroes![0]!, at(0, 0));
  world.seats[0]!.chanNguyenPm = 100_000;
  world.casts.prepared[0] = castOf(world, 5);
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(3, -7), aim: at(9, 3) });
  expect(world.casts.prepared[0]).toBeNull();
  return match;
}

describe("Fire Sea", () => {
  const ticks = [30, 74, 118, 180, 210, 258, 286, 351, 385];
  it("follows the r10 cast clock, with contact at film frame 198 after 18 lead-in frames", () => {
    expect([...SWELLS, HUSH, RELEASE, HIT, ...WALL, ...SPREAD, BREAK, ...WELLS.map(([t]) => t), SHUT, END].map(tickOf))
      .toEqual([30, 74, 118, 148, 173, 180, 198, 236, 218, 274, 286, 371, 416, 459, 540]);
    expect([...BURNS, ...LANDS].map(tickOf)).toEqual([210, 258, 351, 385]);
    const { strikes, releaseTick, endTick } = FIRE_SEA.effect;
    expect([releaseTick, endTick]).toEqual([173, 540]);
    expect(strikes.map(b => b.tick)).toEqual(ticks);
    expect(strikes.map(b => b.radiusMm)).toEqual([8320, 12480, 17420, 19500, 17160, 17160, 11700, 17420, 17420]);
    expect(strikes.map(b => b.w100)).toEqual([12, 12, 12, 170, 12, 12, 60, 12, 12]);
    expect(strikes.map(b => b.pushMm)).toEqual([400, 500, 600, 4200, 0, 0, 1500, 0, 0]);
    expect(strikes.some(b => b.pullMm !== undefined)).toBe(false);
    expect(strikes.filter(b => b.great).map(b => b.tick)).toEqual([180]);
  });

  it("holds the court north of the cast, pushes out and stops dealing damage before the court closes", () => {
    const start = 37, { world, of } = cast(start);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: 0, z: 0, toX: 0, toZ: -8450 });
    Object.assign(world.heroes![0]!, at(7, 3));
    const foe = addBeast(world, "nham-vien", { x: 3, z: -8.45 });
    foe.hp = foe.hpMax = 1_000_000;
    const positions = [3.4, 3.9, 4.5, 8.7, 8.7, 8.7];
    for (const [i, x] of positions.entries()) {
      advance(world, start + ticks[i]! + 1 - world.tick, [stepSkills]);
      expect(foe).toMatchObject(at(x, -8.45));
    }
    advance(world, start + 287 - world.tick, [stepSkills]);
    expect(foe.x).toBeGreaterThan(at(8.7, 0).x);
    expect(foe.z).toBeGreaterThan(at(0, -8.45).z);
    const { x, z } = foe;
    advance(world, start + 541 - world.tick, [stepSkills]);
    expect(foe).toMatchObject({ x, z });
    expect(of("hit").filter(e => e.skill === "hoa-hai").map(e => e.tick - start)).toEqual(ticks);
    expect(of("skill-fx").flatMap(e => e.forge?.stage === "forge-strike" ? [[e.tick - start, e.forge.x, e.forge.z, !!e.forge.great]] : []))
      .toEqual(ticks.map(t => t === 286 ? [t, -403, -9715, false] : [t, 0, -8450, t === 180]));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: start + 540, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("hits the rim of the impact and the offset vent, leaving bosses and generals in place", () => {
    const { world } = cast();
    const spawn = (x: number, z: number) => {
      const foe = addBeast(world, "nham-vien", { x, z });
      foe.hp = foe.hpMax = 1_000_000;
      return foe;
    };
    const boss = spawn(3, -8.45), general = spawn(4, -8.45);
    boss.boss = true;
    general.tier = "general";
    for (const [tick, z] of [[180, -27.95], [286, -21.415]] as const) {
      advance(world, tick - world.tick, [stepSkills]);
      const x = tick === 180 ? 0 : -.403;
      const edge = spawn(x, z), outside = spawn(x, z - .001);
      advance(world, 1, [stepSkills]);
      expect(edge.hp).toBeLessThan(edge.hpMax);
      expect(edge.z).toBeLessThan(at(x, z).z);
      expect(outside.hp).toBe(outside.hpMax);
    }
    advance(world, 254, [stepSkills]);
    expect(boss).toMatchObject(at(3, -8.45));
    expect(general).toMatchObject(at(4, -8.45));
  });

  it("ends pending blows when the match is lost", () => {
    const { world, of } = cast();
    advance(world, 181, [stepSkills]);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, 400, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike")).toHaveLength(4);
  });

  it("replays a real cast through the last landing with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "hoa-hai" && e.forge?.stage === "forge-strike" && e.forge.k === 8);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
