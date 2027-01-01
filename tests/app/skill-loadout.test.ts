// The four priority slots in the save (owner 22/12/2026): new skills enter once, the player's picks stay.
import { describe, expect, it } from "vitest";
import { createReplayHeader, matchRulesHash, optionsFromUrl, type MatchRequest } from "../../src/app/app";
import { FOUR_SKILLS_LIVE, admitNewSkills, defaultLoadout, loadoutAccepted, markViewed, migrateLoadout, parseSkillSet, pickSkill, skillSetOf } from "../../src/app/skill-loadout";
import { loadKey, migrate, openLoadout, saveKey, storageKey, type KeyStore } from "../../src/app/storage";
import { DEFAULT_SKILLS, SKILL_REGISTRY, skillById, skillRulesPart } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { SkillEntry, SkillId } from "../../src/content/types";
import { applyCommand, createWorld } from "../../src/sim/world";
import { coldDeck } from "../typing/world-fixture";

const fake = (id: string, addedOn = "2027-01-05"): SkillEntry => ({ ...skillById("frost-lance"), id: id as SkillId, addedOn });
/** The eight rows of 22/12/2026, when every profile counted them as seen. */
const EIGHT = SKILL_REGISTRY.filter((s) => s.addedOn <= "2026-12-22");
const NINE = [...EIGHT, fake("skill-9")];
function memory(initial: Record<string, string> = {}): KeyStore & { data: Map<string, string>; writes: number } {
  const data = new Map(Object.entries(initial));
  const store = { data, writes: 0, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { store.writes += 1; data.set(k, v); return true; } };
  return store;
}

describe("new skills enter the priority slots", () => {
  it("a new profile holds the three new skills and Crescent Barrage, all seen", () => {
    const save = defaultLoadout();
    expect(skillSetOf(save)).toEqual([...DEFAULT_SKILLS]);
    expect(save.slots.map((s) => s.since)).toEqual([1, 2, 3, 4]);
    expect(save.seen).toHaveLength(8);
    expect(new Set(save.seen)).toEqual(new Set(EIGHT.map((s) => s.id)));
    expect(admitNewSkills(save, EIGHT)).toBe(save);
  });

  it("a ninth skill takes slot 2 once; the skill it pushed out can be picked back and stays", () => {
    const store = memory();
    saveKey("loadout", markViewed(defaultLoadout()), 0, store);
    let save = openLoadout(store, NINE);
    expect(skillSetOf(save)).toEqual(["skill-9", "hoi-kiem-ho-than", "frost-lance", "van-kiem"]);
    expect(save.unviewed).toEqual(["skill-9"]);
    save = pickSkill(markViewed(save), 2, "nguyet-nhan-lien-hoan", NINE);
    expect(save.unviewed).toEqual([]);
    // The game's own registry does not know the fake id, so the stored value goes through the nine-row one here.
    const again = admitNewSkills(migrateLoadout(JSON.parse(JSON.stringify(save)), NINE)!, NINE);
    expect(skillSetOf(again)).toEqual(["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"]);
    expect(again.seen).toContain("skill-9");
  });

  it("a tenth skill then takes the oldest attack slot, keeping the guard", () => {
    const save = pickSkill(admitNewSkills(defaultLoadout(), NINE), 2, "nguyet-nhan-lien-hoan", NINE);
    expect(skillSetOf(admitNewSkills(save, [...NINE, fake("skill-10", "2027-02-01")]))).toEqual(["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "skill-10", "van-kiem"]);
  });

  it("several at once enter by day, then registry order; hidden ones never", () => {
    const registry = [...EIGHT, fake("late", "2027-03-01"), fake("a", "2027-01-01"), fake("b", "2027-01-01"), { ...fake("secret", "2026-12-30"), hidden: true as const }];
    const save = admitNewSkills(defaultLoadout(), registry);
    expect(skillSetOf(save)).toEqual(["a", "hoi-kiem-ho-than", "late", "van-kiem"]);
    expect(save.slots.map((s) => s.since)).toEqual([5, 2, 6, 4]);
    expect(save.seen).not.toContain("secret");
  });

  it("the six of 23/12/2026 enter together: the last four hold the slots, all six are new to the player", () => {
    const save = admitNewSkills(defaultLoadout(), SKILL_REGISTRY.filter(s => s.addedOn <= "2026-12-23"));
    expect(skillSetOf(save)).toEqual(["thien-ha-tinh-ha", "phan-than", "nhat-tuyen-khai-son", "nguyet-nhan-man-nguyet"]);
    expect(save.unviewed).toHaveLength(6);
    expect(save.seen).toHaveLength(14);
  });

  it("admits Ember alone and badges all six once, preserving an older player's attack and guard", () => {
    const before = { ...defaultLoadout(), seen: SKILL_REGISTRY.filter(s => s.addedOn < "2026-12-24").map(s => s.id) };
    const six = SKILL_REGISTRY.filter(s => s.addedOn <= "2026-12-24"), save = admitNewSkills(before, six);
    expect(skillSetOf(save)).toEqual([...DEFAULT_SKILLS.slice(0, 3), "hoa-long"]);
    expect(save.unviewed).toEqual(["hoa-long", "loi-long", "thuy-long", "doc-long", "tho-long", "phi-kinh"]);
    expect(admitNewSkills(save, six)).toBe(save);
    const noEnergy = pickSkill(before, 5, "phan-than");
    expect(skillSetOf(admitNewSkills(noEnergy, six))).toEqual(["hoa-long", "hoi-kiem-ho-than", "frost-lance", "phan-than"]);
    const old = skillSetOf(admitNewSkills(defaultLoadout(), six));
    expect(old).toContain("hoi-kiem-ho-than");
    expect(old).toContain("hoa-long");
    expect(old.some(id => skillById(id).role === "attack")).toBe(true);
  });

  it("Meteor Fall takes the energy slot of a player who has the six, and nothing else", () => {
    const save = admitNewSkills({ ...defaultLoadout(), seen: SKILL_REGISTRY.filter(s => s.addedOn < "2026-12-25").map(s => s.id) }, SKILL_REGISTRY.filter(s => s.addedOn <= "2026-12-25"));
    expect(skillSetOf(save)).toEqual([...DEFAULT_SKILLS.slice(0, 3), "thien-thach"]); expect(save.unviewed).toEqual(["thien-thach"]);
  });

  it("uses the first book visit as baseline, including on saves with a backlog", () => {
    const store = memory();
    const old = admitNewSkills(defaultLoadout());
    expect(old.unviewed.length).toBeGreaterThan(1);
    saveKey("loadout", old, 0, store);
    const first = openLoadout(store);
    expect(first.slots).toEqual(old.slots);
    expect(first.unviewed).toEqual([]);
    expect(openLoadout(store).unviewed).toEqual([]);
    saveKey("loadout", markViewed(first), 0, store);
    const later = openLoadout(store, [...SKILL_REGISTRY, fake("skill-9", "2027-02-01")]);
    expect(later.unviewed).toEqual(["skill-9"]);
    expect(markViewed(later).unviewed).toEqual([]);
  });

  it("the first open writes the seen list down, the next ones write nothing", () => {
    const store = memory();
    openLoadout(store);
    expect(store.writes).toBe(1);
    expect(JSON.parse(store.data.get(storageKey("loadout"))!)).toEqual({ ...admitNewSkills(defaultLoadout()), unviewed: [] });
    openLoadout(store);
    expect(store.writes).toBe(1);
  });
});

describe("the player's own choice", () => {
  it("swaps two equipped skills, both keeping their age", () => {
    const save = pickSkill(defaultLoadout(), 2, "van-kiem");
    expect(skillSetOf(save)).toEqual(["van-kiem", "hoi-kiem-ho-than", "frost-lance", "nguyet-nhan-lien-hoan"]);
    expect(save.slots.map((s) => s.since)).toEqual([4, 2, 3, 1]);
    expect(save.seq).toBe(4);
  });

  it("takes any skill in any slot, never a hidden one", () => {
    const save = pickSkill(defaultLoadout(), 3, "thien-ha-kiem-vu");
    expect(save.slots[1]).toEqual({ id: "thien-ha-kiem-vu", since: 5 });
    expect(pickSkill(save, 3, "thien-ha-kiem-vu")).toBe(save);
    expect(pickSkill(save, 3, "luu-quang-bo")).toBe(save);
  });

  it("is saved only once the sim holds it", () => {
    const save = defaultLoadout(), next = pickSkill(save, 4, "lac-kiem-tran");
    const header = createReplayHeader({ ...REQUEST, loadout: { guard: "ward", tamPhap: "kiem-tam", skills: skillSetOf(save) } }, coldDeck(), 8, 1000, "00000000");
    const world = createWorld(THANH_THACH_AI, 7, header);
    expect([loadoutAccepted(save, world), loadoutAccepted(next, world)]).toEqual([true, false]);
    applyCommand(world, { type: "loadout", seat: 0, guard: "ward", tamPhap: "kiem-tam", skills: skillSetOf(next) });
    expect(loadoutAccepted(next, world)).toBe(true);
    expect(loadoutAccepted(next, createWorld(THANH_THACH_AI, 7, { ...header, loadout: { guard: "ward", tamPhap: "kiem-tam" } }))).toBe(false);
  });
});

describe(".loadout key", () => {
  it("is one of the save keys and round-trips", () => {
    const store = memory(), save = pickSkill(defaultLoadout(), 4, "lac-kiem-tran");
    expect(loadKey("loadout", store)).toEqual({ value: defaultLoadout(), from: "default" });
    expect(saveKey("loadout", save, 0, store)).toBe(true);
    expect(loadKey("loadout", store)).toEqual({ value: save, from: "key" });
  });

  it("drops unknown, hidden and repeated skills; an empty slot takes an unused default", () => {
    const raw = { v: 1, seq: 9, slots: [{ id: "frost-lance", since: 7 }, { id: "gone", since: 8 }, { id: "frost-lance", since: 9 }, { id: "luu-quang-bo", since: 2 }], seen: ["frost-lance", "gone"], unviewed: ["gone", "frost-lance"] };
    const save = migrate("loadout", JSON.stringify(raw))!;
    expect(skillSetOf(save)).toEqual(["frost-lance", "hoi-kiem-ho-than", "nguyet-nhan-lien-hoan", "van-kiem"]);
    expect(save.seq).toBe(9);
    expect(save.unviewed).toEqual(["frost-lance"]);
    expect(save.seen).not.toContain("gone");
  });

  it("refuses what is no loadout and never makes settings of it", () => {
    for (const text of ["{", "null", "[]", "{}", '{"v":2,"slots":[]}', '{"v":1}']) expect(migrate("loadout", text)).toBeNull();
  });
});

const REQUEST: MatchRequest = {
  seed: 7, stage: THANH_THACH_AI, preset: "balanced", pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam" },
  profile: { e: 35, a: 950, cv: 250 }, records: [], level: 1, dueCount: 0, nowMs: 10_000_000,
};

describe("?four= and the header", () => {
  it("is live: every match plays the player's four slots", () => {
    expect(FOUR_SKILLS_LIVE).toBe(true);
  });

  it("reads four skills in slot order, and nothing else", () => {
    const four = "nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,van-kiem";
    expect(optionsFromUrl("?four=" + four, false).four).toEqual([...DEFAULT_SKILLS]);
    expect(optionsFromUrl("?four=" + four + "&skills=talisman&mode=survival", false).four).toBeUndefined();
    expect(optionsFromUrl("", false)).not.toHaveProperty("four");
    for (const text of [null, "", "frost-lance", four + ",lac-kiem-tran", "frost-lance,frost-lance,van-kiem,hoi-kiem-ho-than", "luu-quang-bo,hoi-kiem-ho-than,frost-lance,van-kiem"]) expect(parseSkillSet(text)).toBeUndefined();
  });

  it("writes `skills` into the header only when given, and hashes the registry only then", () => {
    const old = createReplayHeader(REQUEST, coldDeck(), 8, 1000, "00000000");
    expect(Object.keys(old.loadout)).toEqual(["guard", "tamPhap"]);
    const header = createReplayHeader({ ...REQUEST, loadout: { ...REQUEST.loadout, skills: DEFAULT_SKILLS } }, coldDeck(), 8, 1000, "00000000");
    expect(Object.keys(header.loadout)).toEqual(["guard", "tamPhap", "skills"]);
    expect(matchRulesHash(THANH_THACH_AI)).toBe("6b6e80f0");
    expect(matchRulesHash(THANH_THACH_AI, { fourSkills: true })).not.toBe("6b6e80f0");
    expect(skillRulesPart()).toEqual(skillRulesPart());
  });
});
