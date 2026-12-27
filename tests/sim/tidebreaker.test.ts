import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { AFTER, BLOW, CALL, DRY, END, FADE, GO, HIT, LEFT, MEETS, MEND, RAISE, STILL, STROKE, TURN, tickOf } from "../../src/content/data/water-clock";
import { TIDEBREAKER } from "../../src/content/data/tidebreaker";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "kiem-thuy"];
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

describe("Tidebreaker", () => {
  const ticks = [70, 80, 104, 128, 145, 238, 325, 377];
  it("uses the r19 cast clock, with the thrust at film frame 163 after 18 lead-in frames", () => {
    expect([STROKE, MEETS, CALL, RAISE, STILL, GO, HIT, BLOW, TURN, LEFT, ...AFTER, DRY, MEND, FADE, END].map(tickOf))
      .toEqual([10, 70, 74, 120, 137, 141, 145, 148, 223, 294, 295, 347, 399, 432, 450, 492]);
    const { strikes, releaseTick, endTick } = TIDEBREAKER.effect;
    expect([releaseTick, endTick]).toEqual([141, 492]);
    expect(strikes.map(b => b.tick)).toEqual(ticks);
    expect(strikes.map(b => b.radiusMm)).toEqual([31200, 26000, 26000, 26000, 19500, 35100, 32500, 22100]);
    expect(strikes.map(b => b.w100)).toEqual([12, 12, 12, 12, 170, 60, 12, 8]);
    expect(strikes.filter(b => b.pullMm).map(b => b.tick)).toEqual([80, 104, 128]);
    expect(strikes.filter(b => b.great).map(b => b.tick)).toEqual([145]);
  });

  it("anchors north of the caster, pulls three times, then pushes only outward and leaves the field quiet", () => {
    const start = 37, { world, of } = cast(start);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: 0, z: 0, toX: 0, toZ: -7150 });
    Object.assign(world.heroes![0]!, at(7, 3));
    const foe = addBeast(world, "nham-vien", { x: 6, z: -7.15 });
    foe.hp = foe.hpMax = 1_000_000;
    const positions = [6, 5.4, 4.5, 3.4, 6.8, 11.8, 12.7, 13.3];
    for (const [i, tick] of ticks.entries()) {
      advance(world, start + tick + 1 - world.tick, [stepSkills]);
      expect(foe).toMatchObject(at(positions[i]!, -7.15));
    }
    advance(world, start + 493 - world.tick, [stepSkills]);
    expect(foe).toMatchObject(at(13.3, -7.15));
    expect(of("hit").filter(e => e.skill === "kiem-thuy").map(e => e.tick - start)).toEqual(ticks);
    expect(of("skill-fx").flatMap(e => e.forge?.stage === "forge-strike" ? [[e.tick - start, e.forge.x, e.forge.z, !!e.forge.great]] : []))
      .toEqual(ticks.map(t => [t, 0, -7150, t === 145]));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: start + 492, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("catches the edge of the current, stops short of the blade and leaves bosses and generals in place", () => {
    const { world } = cast();
    advance(world, 80, [stepSkills]);
    const spawn = (x: number, z = -7.15) => {
      const foe = addBeast(world, "nham-vien", { x, z });
      foe.hp = foe.hpMax = 1_000_000;
      return foe;
    };
    const near = spawn(2), edge = spawn(0, -33.15), outside = spawn(0, -33.151), boss = spawn(3), general = spawn(4);
    boss.boss = true;
    general.tier = "general";
    advance(world, 65, [stepSkills]);
    expect(near).toMatchObject(at(1.5, -7.15));
    expect(edge.hp).toBeLessThan(edge.hpMax);
    expect(outside.hp).toBe(outside.hpMax);
    advance(world, 233, [stepSkills]);
    expect(boss).toMatchObject(at(3, -7.15));
    expect(general).toMatchObject(at(4, -7.15));
  });

  it("ends pending blows when the match is lost", () => {
    const { world, of } = cast();
    advance(world, 150, [stepSkills]);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, 400, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike")).toHaveLength(5);
  });

  it("replays a real cast through the final wave with identical world and local hashes", () => {
    let wave = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      wave = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "kiem-thuy" && e.forge?.stage === "forge-strike" && e.forge.k === 7);
      return wave;
    });
    expect(wave).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
