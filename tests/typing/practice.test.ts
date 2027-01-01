import { describe, expect, it } from "vitest";
import { defaultMatchDeps, loadMatch, optionsFromUrl, type MatchRequest } from "../../src/app/app";
import { parseLookup, recordsFrom } from "../../src/app/learning";
import { DEFAULT_SKILLS, visibleSkills } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { loadKey, saveKey, storageKey } from "../../src/app/storage";
import { openCardOffer } from "../../src/sim/cards";
import { createWorld } from "../../src/sim/world";
import { deckUseOf } from "../../src/sim/words";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { practiceLengths, rememberMistakes } from "../../src/typing/practice";
import { slotWordRules } from "../../src/typing/skill-lanes";
import { slotAccepts } from "../../src/typing/slots";
import { BASE_TEXTS } from "./world-fixture";

const request: MatchRequest = {
  mode: "survival", seed: 267, stage: THANH_THACH_AI, preset: "balanced", pacing: true,
  loadout: { guard: "ward", tamPhap: "kiem-tam", skills: DEFAULT_SKILLS },
  profile: { e: 70, a: 950, cv: 250 }, level: 1, dueCount: 0, nowMs: 1000,
  records: [...BASE_TEXTS, "red", "car", "pot", "river", "raven", "breadth", "forest", "valley"].map(text =>
    ({ text, wordId: text, level: 1, mastery: 0, recalls: 0, group: "new" })),
};
const load = (changes: Partial<MatchRequest> = {}) => loadMatch({ ...request, ...changes }, {
  ...defaultMatchDeps(), ledger: () => createNewWordLedger({ v: 1, entries: [] }),
}).header;

describe("Classic ledger on retry", () => {
  const main = storageKey("newwords");
  const seed = ["weather", "sun", "rain", "cloud", "hot", "dry"]
    .map(wordId => ({ wordId, channel: "tinh-tu" as const, firstSeenMs: 100 }));
  const drink = { wordId: "drink", channel: "slot4" as const, firstSeenMs: 200 };
  const easy = { wordId: "easy", text: "easy", level: 1, mastery: 0, recalls: 0, group: "new" } as const;
  const classic: MatchRequest = { ...request, souls: 1, wordChain: 1, spacedPractice: true,
    records: [...request.records.slice(0, BASE_TEXTS.length), easy] };

  it.each(["cold", "drink"])("counts the pending word and the other tab's %s before drawing", wordId => {
    const data = new Map([[main, JSON.stringify({ v: 1, entries: seed })]]);
    const getItem = (key: string) => data.get(key) ?? null;
    let writes = 0;
    const tab = { getItem, setItem: () => { writes++; return false; } };
    const other = { getItem, setItem: (key: string, text: string) => { data.set(key, text); return true; } };
    const pending = { v: 1, entries: [drink] } as const;
    expect(saveKey("newwords", pending, 200, tab)).toBe(false);
    const next = { wordId, channel: "card" as const, firstSeenMs: 300 };
    expect(saveKey("newwords", { v: 1, entries: [next] }, 300, other)).toBe(true);
    writes = 0;
    const { ledger, header } = loadMatch(classic, defaultMatchDeps(tab));
    expect(writes).toBe(0);
    expect(ledger.snapshot().entries).toEqual([...seed, drink, ...(wordId === "cold" ? [next] : [])]);
    expect(header.newWordAllowance).toBe(wordId === "cold" ? 0 : 1);
    expect(header.deck.filter(w => w.group === "new").map(w => w.wordId)).toEqual(wordId === "cold" ? [] : ["easy"]);
    expect(loadKey("newwords", tab).value.entries).toEqual([...seed, drink]);
  });

  it("expires the pending meeting before merging a renewal from another channel", () => {
    const renewed = { ...drink, channel: "card", firstSeenMs: 400 };
    let text: string | null = null;
    const tab = { getItem: (key: string) => key === main ? text : null, setItem: () => false };
    expect(saveKey("newwords", { v: 1, entries: [drink] }, 200, tab)).toBe(false);
    text = JSON.stringify({ v: 1, entries: [renewed] });
    const open = (nowMs: number) => loadMatch({ ...classic, nowMs }, defaultMatchDeps(tab)).ledger.snapshot();
    expect(open(1_200_199).entries).toEqual([drink]);
    expect(open(1_200_200).entries).toEqual([renewed]);
  });
});

describe("four-slot Survival practice", () => {
  it("defaults to xa274 B even without retries and keeps the full ledger allowance", () => {
    const header = load();
    expect(load({ spacedPractice: true })).toEqual(header);
    const { spacedPractice } = optionsFromUrl("?mode=survival&spacedPractice=0", false);
    expect(spacedPractice).toBe(false);
    const legacy = load({ spacedPractice });
    expect(legacy).not.toHaveProperty("spacedPractice");
    expect(load({ spacedPractice, mistakes: ["river"] })).toEqual(legacy);
    expect(legacy.deck.filter(row => row.group === "new")).toHaveLength(8);
    expect(header.rulesHash).not.toBe(legacy.rulesHash);
    expect(header.newWordAllowance).toBe(8);
    expect(header.spacedPractice).toEqual([]);
    const fresh = header.deck.filter(row => row.group === "new");
    expect(fresh).toHaveLength(3);
    expect(fresh.every(row => row.text.length >= 5 && row.text.length <= 7)).toBe(true);
  });

  it("never switches on for Chapter 1, paths, talismans, old kits or other activities", () => {
    const common = { v: 1, attempt: 1, runId: "test" } as const;
    const excluded: Partial<MatchRequest>[] = [
      { mode: undefined }, { mode: "heart" }, { skillMode: "talisman" }, { path: "sword" }, { path: "sigil" },
      { loadout: { ...request.loadout, skills: undefined } },
      { activity: { ...common, id: "twin-tide" } },
      { activity: { ...common, id: "daily-trial", day: 20261226, threshold: 80, practiceOnly: false } },
      { activity: { ...common, id: "king-hunt", runSeed: 1, leg: 0 } },
      { activity: { ...common, id: "hidden-paths", runSeed: 1, room: 1, route: [], seals: 0 } },
    ];
    for (const changes of excluded) {
      const legacy = load({ ...changes, spacedPractice: false });
      expect(legacy).not.toHaveProperty("spacedPractice");
      expect(load(changes)).toEqual(legacy);
      expect(load({ ...changes, spacedPractice: true, mistakes: ["river"] })).toEqual(legacy);
    }
  });

  it("reads a v1 ledger and learned words without retry timestamps or save writes", () => {
    const snapshot = { v: 1, entries: [{ wordId: "river", firstSeenMs: 900, channel: "slot4" }] };
    const deps = defaultMatchDeps({
      getItem: key => key === storageKey("newwords") ? JSON.stringify(snapshot) : null,
      setItem: () => { throw Error("unexpected save"); },
    });
    const core = parseLookup({ records: { river: { mastery: 92 } } }, request.nowMs);
    const { records } = recordsFrom(request.records.map(({ text }) =>
      ({ id: text, en: text, level: 1, vi: "", ipa: "" })), core);
    const { header, ledger } = loadMatch({ ...request, records }, deps);
    expect(header.newWordAllowance).toBe(7);
    expect(ledger.snapshot()).toEqual(snapshot);
    expect(header.deck.find(w => w.wordId === "river")).toMatchObject({ mastery: 92, group: "known", assumed: false });
    expect(header.spacedPractice).toEqual([]);
  });

  it("keeps recent mistakes in the replay, clears a clean retry and expires local errors", () => {
    const pending = new Map<string, number>();
    rememberMistakes(pending, [{ wordId: "bird", errors: 1, count: 2 }, { wordId: "cloud", errors: 2, count: 3 }]);
    rememberMistakes(pending, [{ wordId: "bird", errors: 0, count: 1 }]);
    const wrong = "2026-12-02", correct = "2026-12-01";
    const lookup = parseLookup({ records: { river: { lastWrongAt: wrong, lastCorrectAt: correct }, bird: { lastWrongAt: correct, lastCorrectAt: wrong } } }, 0);
    expect(lookup.get("bird")?.retry).toBeUndefined();
    const records = request.records.map(row => ({ ...row, group: "due" as const, retry: lookup.get(row.text)?.retry }));
    const header = load({ spacedPractice: true, records, mistakes: pending.keys() });
    expect(header.spacedPractice!.map(index => header.deck[index]!.wordId).sort()).toEqual(["cloud", "river"]);
    expect(header.rulesHash).toBe(load().rulesHash);
    const clean = records.map(({ retry, ...row }) => row);
    expect(load({ records, spacedPractice: false, mistakes: pending.keys() }))
      .toEqual(load({ records: clean, spacedPractice: false }));
    rememberMistakes(pending, []);
    expect(pending.has("cloud")).toBe(true);
    rememberMistakes(pending, []);
    expect(pending.size).toBe(0);
  });

  it("selects lengths the fresh lane and a return lane both accept for each selectable skill", () => {
    for (const skill of visibleSkills()) {
      const rest = DEFAULT_SKILLS.filter(id => id !== skill.id);
      const loadout = { ...request.loadout, skills: [rest[0]!, rest[1]!, rest[2]!, skill.id] as const };
      const lanes = slotWordRules(loadout);
      for (const wpm of [25, 35, 70]) for (const n of practiceLengths(loadout, wpm, "balanced")) {
        const word = { text: "a".repeat(n), wordId: "test", group: "new" as const, assumed: false, mastery: 0, recalls: 0 };
        for (const count of [0, 1]) expect(([1, 2, 3, 4, 5] as const).some(slot =>
          slotAccepts({ kind: "slot", slot, wave: 1, preset: "balanced", wpm, rule: lanes[slot] }, word, count))).toBe(true);
      }
    }
  });

  it("keeps cards from taking an outstanding introduction and separates initials", () => {
    const header = load({ spacedPractice: true });
    const world = createWorld(THANH_THACH_AI, header.seed, header);
    world.phase = "break";
    const fresh = header.deck.findIndex(w => w.group === "new");
    deckUseOf(world, 0, fresh).meetings = 2;
    for (const wordId of ["apple", "chair", header.deck[fresh]!.wordId]) world.cards!.seenWords.push({ seat: 0, wordId });
    openCardOffer(world);
    expect(world.cardOffer).toBeUndefined();
    world.cards!.seenWords.push({ seat: 0, wordId: "bread" }, { seat: 0, wordId: "cloud" });
    openCardOffer(world);
    expect(world.cardOffer!.words.map(w => w.text[0]).sort()).toEqual(["a", "b", "c"]);
    expect(deckUseOf(world, 0, fresh).meetings).toBe(2);
  });
});
