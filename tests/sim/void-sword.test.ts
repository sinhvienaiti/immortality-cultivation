// Void Sword (content/data/void-sword.ts): its law stands on the film's own ticks, and the film reads the same clock.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BLAST, ENDS, hastens, tickOf } from "../../src/content/data/void-clock";
import { VOID_SWORD } from "../../src/content/data/void-sword";
import { SIM } from "../../src/content/rules";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { ForgeFx, SkillSet, SlotId } from "../../src/content/types";
import { hashedFloats, hashWorldHex, HASH_SKIP } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const { effect } = VOID_SWORD;
function play(foes: readonly { x: number; z: number }[] = Array.from({ length: 40 }, (_, i) => ({ x: (i % 8) * 2.2 - 7.7, z: -4 - 2.4 * Math.floor(i / 8) }))) {
  const rest = DEFAULT_SKILLS.filter((one) => one !== "hoi-kiem-ho-than"), { world, sink } = makeWorld({ mode: "survival", skills: ["kiem-khong", "hoi-kiem-ho-than", rest[0], rest[1]] as unknown as SkillSet });
  world.heroes![0]!.x = 0; world.heroes![0]!.z = 0; world.seats[0]!.chanNguyenPm = 100_000;
  const beasts = foes.map((p) => { const beast = addBeast(world, "nham-vien", p); beast.hp = beast.hpMax = 1_000_000; return beast; });
  expect(resolveCast(world, castOf(world, 2 as SlotId, { aim: at(9, 3) }))).toBe(true);
  return { world, sink, beasts, fx: (): ForgeFx[] => sink.all.flatMap((e) => (e.type === "skill-fx" && e.forge ? [e.forge] : [])) };
}
describe("Void Sword", () => {
  it("stabs, draws in, bursts and ends on the film's ticks", () => {
    expect([tickOf(0), tickOf(BLAST), tickOf(BLAST + ENDS)]).toEqual([167, 354, 577]); expect(hastens(0)).toBe(0);
    const s = effect.strikes; expect(s[0]!.tick).toBe(167); expect(s.filter((b) => b.great).map((b) => b.tick)).toEqual([354]); for (let i = 1; i < s.length; i++) expect(s[i]!.tick).toBeGreaterThan(s[i - 1]!.tick); expect(s.at(-1)!.tick).toBeLessThan(effect.endTick);
  });
  it("reads that clock in the film's code", () => {
    expect(readFileSync("src/view/skills/forge/space/element-space-clock.ts", "utf8")).toContain("content/data/void-clock");
  });
  it("draws foes in between the stab and the burst, never through the middle, then throws them out", () => {
    const { world, fx, beasts } = play(), first = fx()[0]!; if (first.stage !== "forge-cast") throw new Error("no cast"); const cx = first.toX, cz = first.toZ, far = (): number[] => beasts.map((b) => Math.hypot(b.x / SIM.uPerMm - cx, b.z / SIM.uPerMm - cz));
    const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length; advance(world, tickOf(0) + 2, [stepSkills]); const open = mean(far()); advance(world, tickOf(BLAST) - tickOf(0) - 4, [stepSkills]); const held = far(); expect(mean(held)).toBeLessThan(open - 1500); expect(Math.min(...held)).toBeGreaterThan(300);
    advance(world, 6, [stepSkills]); expect(mean(far())).toBeGreaterThan(mean(held) + 1500);
  });
  it("lands every blow in order, hurts, and ends", () => {
    const { world, sink, fx } = play(); advance(world, effect.endTick + 1, [stepSkills]); expect(fx().filter((f) => f.stage === "forge-strike")).toHaveLength(effect.strikes.length); expect(fx().at(-1)!.stage).toBe("forge-end");
    expect(sink.all.reduce((sum, e) => sum + (e.type === "hit" && e.skill === "kiem-khong" ? e.amount : 0), 0)).toBeGreaterThan(0);
  });
  it("plays the same twice and keeps whole numbers only", () => {
    const run = (): string => { const { world } = play(); advance(world, 500, [stepSkills]); expect(hashedFloats(world.skills, HASH_SKIP)).toEqual([]); return hashWorldHex(world); }; expect(run()).toBe(run());
  });
});
