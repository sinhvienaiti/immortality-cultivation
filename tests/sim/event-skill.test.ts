// `skill` on the `cast` and `hit` events; cooldown on the physical slot, damage by the skill's own family.
import { describe, expect, it } from "vitest";
import { DEFAULT_SKILLS, PRIORITY_SLOTS, skillById } from "../../src/content/data/skill-registry";
import type { Slot4Choice, SkillSet, SlotId } from "../../src/content/types";
import { createLocal, stepLocal } from "../../src/local/index";
import { applyAuto, stepAutoHits } from "../../src/sim/combat";
import { emitCast } from "../../src/sim/cast";
import { hashWorldHex } from "../../src/sim/hash";
import { msToTicks } from "../../src/sim/fixed";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, type TestOptions } from "./combat-fixture";

/** Casts `slot` at a row of tough beasts and returns the hits of the next `ticks`. */
function play(slot: SlotId, options: TestOptions, ticks = 420) {
  const match = makeWorld(options);
  for (let n = 0; n < 5; n += 1) addBeast(match.world, "lang-dau-dan", { x: n - 2, z: -6 });
  match.world.seats[0]!.chanNguyenPm = 100_000;
  emitCast(match.world, castOf(match.world, slot, { aim: at(0, -6), actionId: 900, wordId: "word900" }));
  const cooldown = [...match.world.skills.seats[0]!.cooldownUntil];
  advance(match.world, ticks, [stepSkills]);
  return { ...match, cooldown, hits: match.of("hit"), cast: match.of("cast")[0]! };
}

describe("event.skill", () => {
  it("Crescent Barrage in ô 2 cools ô 2 and deals the slot4 family's damage, like in ô 4", () => {
    const two = play(2, { skills: DEFAULT_SKILLS }), four = play(4, { skills: ["lac-kiem-tran", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"] });
    expect(two.cast).toMatchObject({ state: "resolved", slot: 2, skill: "nguyet-nhan-lien-hoan" });
    expect(two.cooldown[2]).toBe(msToTicks(11_000));
    expect(two.cooldown[4]).toBe(0);
    expect(four.cooldown[4]).toBe(msToTicks(11_000));
    expect(two.hits.length).toBeGreaterThan(0);
    for (const hit of two.hits) expect(hit).toMatchObject({ source: "slot4", skill: "nguyet-nhan-lien-hoan" });
    expect(two.hits.map((h) => [h.tick, h.amount, h.beast.serial])).toEqual(four.hits.map((h) => [h.tick, h.amount, h.beast.serial]));
  });

  it("an equipped skill plays the same in the new loadout as in the old one, hash for hash", () => {
    const old: SkillSet = ["nhat-tuyen-xuyen-van", "hoi-kiem-ho-than", "lac-kiem-tran", "thien-ha-kiem-vu"];
    for (const slot of [1, 2, 3, 4, 5] as const) for (const mode of ["heart", "survival"] as const) {
      const before = play(slot, { mode }), now = play(slot, { mode, skills: old });
      expect(now.hits, mode + slot).toEqual(before.hits);
      delete (now.world.seats[0]!.loadout as { skills?: SkillSet }).skills;
      expect(hashWorldHex(now.world), mode + slot).toBe(hashWorldHex(before.world));
    }
  });

  it("names the skill of every slot in older loadouts too, and of đánh nền", () => {
    const wanted: [SlotId, TestOptions & { slot4?: Slot4Choice }, string, string][] = [
      [1, {}, "ngu-kiem-quyet", "slot1"], [2, {}, "nhat-tuyen-xuyen-van", "slot2"], [4, {}, "lac-kiem-tran", "slot4"], [5, {}, "thien-ha-kiem-vu", "slot5"],
      [5, { skills: ["frost-lance", "hoi-kiem-ho-than", "lac-kiem-tran", "nhat-tuyen-xuyen-van"] }, "nhat-tuyen-xuyen-van", "slot2"],
      [2, { skills: ["frost-lance", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"] }, "frost-lance", "slot4"],
      [5, { skills: ["frost-lance", "van-kiem", "lac-kiem-tran", "hoi-kiem-ho-than"] }, "hoi-kiem-ho-than", "slot3"],
    ];
    for (const [slot, options, skill, source] of wanted) {
      const { cast, hits } = play(slot, options);
      expect(cast.skill, skill).toBe(skill);
      expect(hits.length, skill).toBeGreaterThan(0);
      for (const hit of hits) expect([hit.skill, hit.source]).toEqual([skill, source]);
    }
    const auto = makeWorld();
    const beast = addBeast(auto.world, "phong-lang", { x: 0, z: -4 });
    applyAuto(auto.world, { type: "auto", seat: 0, beast: { slot: beast.slot, serial: beast.serial }, origin: at(0, 0) });
    advance(auto.world, 60, [stepAutoHits]);
    expect(auto.of("hit")[0]).toMatchObject({ source: "auto", skill: "phi-kiem" });
  });

  it("is absent for Ấn and Tẩy", () => {
    const { world, of } = makeWorld({ skills: DEFAULT_SKILLS });
    const beast = addBeast(world, "phong-lang");
    emitCast(world, castOf(world, "seal", { target: { slot: beast.slot, serial: beast.serial } }));
    emitCast(world, castOf(world, "cleanse", { node: "tam-nhan" }));
    expect(of("cast")).toHaveLength(2);
    for (const event of of("cast")) expect(event).not.toHaveProperty("skill");
  });

  it("survival shortens Sword Ward's cooldown in any slot", () => {
    const { world } = makeWorld({ mode: "survival", skills: ["frost-lance", "van-kiem", "lac-kiem-tran", "hoi-kiem-ho-than"] });
    expect(resolveCast(world, castOf(world, 5))).toBe(true);
    expect(world.skills.seats[0]!.cooldownUntil[5]).toBe(msToTicks(skillById("hoi-kiem-ho-than").survivalCooldownMs!));
  });

  it("Myriad Swords spends the bar, names itself on every hit and hits as the slot5 family", () => {
    const { cast, cooldown, hits, world } = play(5, { skills: DEFAULT_SKILLS }, 480);
    expect(cast).toMatchObject({ state: "resolved", slot: 5, skill: "van-kiem" });
    expect(cooldown[5]).toBe(world.tick - 480);
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) expect(hit).toMatchObject({ source: "slot5", skill: "van-kiem" });
  });
});

describe("the dash listens to the skill, not to ô 3", () => {
  const dashed = (options: TestOptions, slot: SlotId, strip = false): boolean => {
    const { world, sink } = makeWorld(options);
    const local = createLocal(0, world.stage, world.gPm);
    emitCast(world, castOf(world, slot, { origin: { x: local.x, z: local.z } }));
    if (strip) for (const event of sink.all) delete (event as { skill?: string }).skill;
    world.events.endTick?.();
    world.tick += 1;
    stepLocal(local, world, []);
    return local.dashUntil > world.tick;
  };

  it("glides from any slot that holds Radiant Step, never for another skill", () => {
    expect(PRIORITY_SLOTS).toEqual([2, 3, 4, 5]);
    const set: SkillSet = ["luu-quang-bo", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"];
    expect(dashed({ skills: set }, 2)).toBe(true);
    expect(dashed({ skills: set, guard: "dash" }, 3)).toBe(false);
  });

  it("older events without `skill` keep the old rule", () => {
    expect(dashed({ guard: "dash" }, 3)).toBe(true);
    expect(dashed({ guard: "dash" }, 3, true)).toBe(true);
    expect(dashed({ guard: "ward" }, 3, true)).toBe(false);
  });
});
