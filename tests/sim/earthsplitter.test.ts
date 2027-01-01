import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BEATS, BURST, DOWN, END, FADE, GO, HEAVE, HIT, HUSH, LAND, SINK, SLAM, UP, tickOf } from "../../src/content/data/earth-clock";
import { EARTHSPLITTER } from "../../src/content/data/earthsplitter";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "kiem-tho"];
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

describe("Earthsplitter", () => {
  it("uses the r11 clock from cast and drops the film's 18 lead-in frames", () => {
    expect([DOWN, ...BEATS, GO, HIT, UP, SLAM, HUSH, BURST, LAND, HEAVE, SINK, FADE, END].map(tickOf))
      .toEqual([8, 26, 59, 90, 133, 137, 162, 194, 234, 240, 296, 335, 361, 449, 507]);
    expect(EARTHSPLITTER.effect.releaseTick).toBe(133);
    expect(EARTHSPLITTER.effect.strikes.filter(b => b.great)).toMatchObject([{ tick: 240, radiusMm: 18720 }]);
  });

  it("faces north from the original hero position, pushes five times and burns without drawing foes back", () => {
    const { world, of } = cast();
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: 0, z: 0, toX: 0, toZ: -10530 });
    Object.assign(world.heroes![0]!, at(7, 3));
    const foe = addBeast(world, "nham-vien", { x: 1, z: -10.53 });
    foe.hp = foe.hpMax = 1_000_000;
    for (const tick of [26, 59, 90, 137, 240]) {
      const x = foe.x;
      advance(world, tick + 1 - world.tick, [stepSkills]);
      expect(foe.x).toBeGreaterThan(x);
    }
    const after = { x: foe.x, z: foe.z };
    advance(world, 508 - world.tick, [stepSkills]);
    expect(foe).toMatchObject(after);
    const ticks = [26, 59, 90, 137, 240, 303, 319, 335];
    expect(of("hit").filter(e => e.skill === "kiem-tho").map(e => e.tick)).toEqual(ticks);
    expect(of("skill-fx").flatMap(e => e.forge?.stage === "forge-strike" ? [[e.tick, e.forge.x, e.forge.z, !!e.forge.great]] : []))
      .toEqual(ticks.map(t => [t, 0, t < 240 ? -10530 : -11960, t === 240]));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: 507, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("holds only foes inside the closing dome until the burst, respecting control budgets and longer holds", () => {
    const start = 37, { world, of } = cast(start);
    advance(world, 194, [stepSkills]);
    const spawn = (x: number, z: number) => {
      const foe = addBeast(world, "nham-vien", { x, z });
      foe.bornAt = start;
      return foe;
    };
    const inside = spawn(0, -28.6), outside = spawn(0, -28.601), limited = spawn(1, -13), capped = spawn(2, -13);
    const boss = spawn(3, -13), general = spawn(4, -13), longer = spawn(5, -13);
    limited.bornAt = world.tick - 13; // 35% of 20 ticks allows seven.
    capped.hardTicks = 68;
    boss.boss = true;
    general.tier = "general";
    longer.hardUntil = start + 270;
    const hp = inside.hp;
    advance(world, 1, [stepSkills]);
    expect(inside.hp).toBe(hp);
    expect(inside.hardUntil).toBe(start + 240);
    expect(limited.hardUntil).toBe(start + 201);
    expect(longer.hardUntil).toBe(start + 270);
    for (const b of [outside, capped, boss, general]) expect(b.hardUntil).toBe(-1);
    const late = spawn(6, -13);
    advance(world, 45, [stepSkills]);
    expect(late.hardUntil).toBe(-1);
    expect(world.tick).toBe(inside.hardUntil);
    expect(of("hit").some(e => e.tick === start + 194)).toBe(false);
  });

  it("ends pending blows when the match is lost", () => {
    const { world, of } = cast();
    advance(world, 150, [stepSkills]);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, 400, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike")).toHaveLength(4);
  });

  it("replays a real cast through the final jet with identical world and local hashes", () => {
    let jet = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      jet = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "kiem-tho" && e.forge?.stage === "forge-strike" && e.forge.k === 7);
      return jet;
    });
    expect(jet).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
