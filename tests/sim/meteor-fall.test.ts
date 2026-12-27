// Meteor Fall (content/data/meteor-fall.ts): its law stands on the film's own ticks and places, and the film reads the same numbers.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METEOR, tickOf } from "../../src/content/data/meteor-clock";
import { METEOR_FALL, METEOR_SCALE } from "../../src/content/data/meteor-fall";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { ForgeFx, SkillSet, SlotId } from "../../src/content/types";
import { hashedFloats, hashWorldHex, HASH_SKIP } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const { effect } = METEOR_FALL, M = 1000 * METEOR_SCALE;
function play(foes: readonly { x: number; z: number }[] = Array.from({ length: 40 }, (_, i) => ({ x: (i % 8) * 2.2 - 7.7, z: -4 - 2.4 * Math.floor(i / 8) }))) {
  const rest = DEFAULT_SKILLS.filter((one) => one !== "hoi-kiem-ho-than"), { world, sink } = makeWorld({ mode: "survival", skills: ["thien-thach", "hoi-kiem-ho-than", rest[0], rest[1]] as unknown as SkillSet });
  world.heroes![0]!.x = 0; world.heroes![0]!.z = 0; world.seats[0]!.chanNguyenPm = 100_000;
  const beasts = foes.map((p) => { const beast = addBeast(world, "nham-vien", p); beast.hp = beast.hpMax = 1_000_000; return beast; });
  expect(resolveCast(world, castOf(world, 2 as SlotId, { aim: at(9, 3) }))).toBe(true);
  return { world, sink, beasts, fx: (): ForgeFx[] => sink.all.flatMap((e) => (e.type === "skill-fx" && e.forge ? [e.forge] : [])) };
}
describe("Meteor Fall", () => {
  it("strikes where and when the film does: three blows and the launch, six pieces, the core, the lake", () => {
    const s = effect.strikes; expect(s.map((b) => b.tick)).toEqual([...METEOR.beats, ...METEOR.falls, METEOR.hit, ...METEOR.pulses.map((p) => METEOR.hit + p)].map(tickOf));
    expect(s.slice(4, 10).map((b) => [b.acrossMm / M, -b.alongMm / M].map((v) => +v.toFixed(3) + 0))).toEqual(METEOR.places.map(([x, z]) => [x, z]));
    expect(s[10]).toMatchObject({ great: true, alongMm: 0, acrossMm: 0 }); expect(s.at(-1)!.tick).toBeLessThan(effect.endTick);
  });
  it("lets each piece strike harder and wider than the one before", () => {
    const six = effect.strikes.slice(4, 10); for (let i = 1; i < 6; i++) { expect(six[i]!.radiusMm).toBeGreaterThan(six[i - 1]!.radiusMm); expect(six[i]!.w100).toBeGreaterThan(six[i - 1]!.w100); expect(six[i]!.pushMm).toBeGreaterThan(six[i - 1]!.pushMm); }
    expect(effect.strikes[10]!.w100).toBeGreaterThan(3 * six[5]!.w100);
  });
  it("reads that clock in the film's code", () => {
    const film = readFileSync("src/view/skills/forge/meteor/meteor-fall.ts", "utf8"); for (const part of ["FALLS = METEOR.falls", "HIT = METEOR.hit", "PLACES = METEOR.places", "at: METEOR.beats"]) expect(film).toContain(part);
  });
  it("lands every blow in order, always to the north, hurts, and ends", () => {
    const { world, sink, fx } = play(); advance(world, effect.endTick + 1, [stepSkills]);
    const cast = fx()[0]!; expect(cast).toMatchObject({ stage: "forge-cast" }); if (cast.stage === "forge-cast") { expect(cast.toX - cast.x).toBe(0); expect(cast.toZ).toBeLessThan(cast.z); }
    expect(fx().filter((f) => f.stage === "forge-strike")).toHaveLength(effect.strikes.length); expect(fx().at(-1)!.stage).toBe("forge-end");
    expect(sink.all.reduce((sum, e) => sum + (e.type === "hit" && e.skill === "thien-thach" ? e.amount : 0), 0)).toBeGreaterThan(0);
  });
  it("plays the same twice and keeps whole numbers only", () => {
    const run = (): string => { const { world } = play(); advance(world, 600, [stepSkills]); expect(hashedFloats(world.skills, HASH_SKIP)).toEqual([]); return hashWorldHex(world); }; expect(run()).toBe(run());
  });
});
