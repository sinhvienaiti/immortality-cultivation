// Word lanes follow the skill's role (skill-lanes.ts); the default four give canon §6.3's own table.
import { describe, expect, it } from "vitest";
import { DEFAULT_SKILLS, visibleSkills } from "../../src/content/data/skill-registry";
import { SLOTS } from "../../src/content/rules";
import type { Loadout, Preset, SkillSet, SlotId } from "../../src/content/types";
import { remeetTiming, slotPriority, slotWordRules } from "../../src/typing/skill-lanes";
import { isFolded, slotBand, slotGroups, takesBaseWords, takesFreshNew, takesRemeetings, type SlotAsk } from "../../src/typing/slots";

const loadout = (skills: SkillSet): Loadout => ({ guard: "ward", tamPhap: "kiem-tam", skills });
const DEFAULT = loadout(DEFAULT_SKILLS);
const lanes = (skills: SkillSet) => { const rules = slotWordRules(loadout(skills)); return [1, 2, 3, 4, 5].map((slot) => rules[slot as SlotId].lane); };
const ask = (slot: SlotId, over: Partial<SlotAsk> = {}): SlotAsk => ({ kind: "slot", slot, preset: "balanced", wpm: 30, wave: 1, ...over });
const allSets = (): SkillSet[] => {
  const ids = visibleSkills().map((s) => s.id), out: SkillSet[] = [];
  for (const a of ids) for (const b of ids) for (const c of ids) for (const d of ids) if (new Set([a, b, c, d]).size === 4) out.push([a, b, c, d]);
  return out;
};

describe("skill lanes", () => {
  it("the default four ask exactly like the canon table, for every slot, preset and wave", () => {
    const rules = slotWordRules(DEFAULT);
    expect(lanes(DEFAULT_SKILLS)).toEqual(["stream", "review", "guard", "fresh", "energy"]);
    for (const slot of [1, 2, 3, 4, 5] as const) {
      expect(rules[slot]).toMatchObject({ groups: SLOTS[slot].groups, minLen: SLOTS[slot].minLen, maxLen: SLOTS[slot].maxLen, folded: SLOTS[slot].folded });
      for (const preset of ["learn", "relax", "balanced", "challenge"] as Preset[]) for (const wave of [0, 1, 2, 3, 6]) {
        const old = ask(slot, { preset, wave }), now = { ...old, rule: rules[slot] };
        for (const read of [slotBand, slotGroups, isFolded, takesBaseWords, takesRemeetings, takesFreshNew] as ((a: SlotAsk) => unknown)[]) expect(read(now), read.name + slot).toEqual(read(old));
      }
    }
    for (const preset of ["relax", "balanced", "challenge"] as Preset[]) expect(slotPriority(DEFAULT, preset)).toEqual([3, 1, 2, 5, 4]);
    expect(slotPriority(DEFAULT, "learn")).toEqual([3, 1, 2, 4, 5]);
  });

  it("the attack in the highest slot brings the new words; one attack alone does both", () => {
    expect(lanes(["frost-lance", "nguyet-nhan-lien-hoan", "lac-kiem-tran", "nhat-tuyen-xuyen-van"])).toEqual(["stream", "review", "review", "review", "fresh"]);
    expect(lanes(["frost-lance", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"])).toEqual(["stream", "solo", "guard", "energy", "energy"]);
    const solo = slotWordRules(loadout(["frost-lance", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"]))[2];
    expect(solo).toMatchObject({ groups: ["new", "learning", "due"], remeet: true, fresh: true, folded: false });
    expect(slotWordRules(loadout(["van-kiem", "frost-lance", "hoi-kiem-ho-than", "nhat-tuyen-xuyen-van"]))[2]).toMatchObject({ lane: "energy", minLen: 5, maxLen: 8, folded: true });
  });

  it("without an attack ô 1 carries the new words", () => {
    // Needs the hidden Radiant Step: no visible set is without an attack, a replay may be.
    const rules = slotWordRules(loadout(["luu-quang-bo", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"]));
    expect(rules[1]).toMatchObject({ lane: "stream", groups: ["known", "due", "new", "learning"], minLen: 3, maxLen: 6, folded: false, remeet: true, fresh: true });
    const timing = remeetTiming(loadout(["luu-quang-bo", "hoi-kiem-ho-than", "van-kiem", "thien-ha-kiem-vu"]), false);
    expect(timing.everyMs).toBeGreaterThan(0);
  });

  it("the re-meeting clock follows the slowest reviewing skill: 112 s for the default four", () => {
    expect(remeetTiming(DEFAULT, false)).toEqual({ spanMs: 112_000, everyMs: 12_000 });
    expect(remeetTiming(loadout(["nhat-tuyen-xuyen-van", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"]), false)).toEqual({ spanMs: 102_000, everyMs: 12_000 });
  });

  it("every visible set in every order teaches new words somewhere and ranks each slot once", () => {
    const sets = allSets();
    const n = visibleSkills().length;
    expect(sets).toHaveLength(n * (n - 1) * (n - 2) * (n - 3)); // four of all, in every order
    // Plain checks: an expect() per set (over 700,000 calls) took 19 s and grew with every new skill.
    const wrong: string[] = [];
    const once = (order: readonly SlotId[]) => order.length === 5 && new Set(order).size === 5 && order.every((n) => n >= 1 && n <= 5);
    for (const set of sets) {
      const l = loadout(set), rules = Object.values(slotWordRules(l));
      if (rules.filter((r) => r.fresh).length !== 1) wrong.push(set.join() + " fresh");
      if (!rules.some((r) => r.remeet)) wrong.push(set.join() + " remeet");
      if (!rules.some((r) => r.base)) wrong.push(set.join() + " base");
      if (!once(slotPriority(l, "balanced")) || !once(slotPriority(l, "learn"))) wrong.push(set.join() + " priority");
    }
    expect(wrong).toEqual([]);
  });
});
