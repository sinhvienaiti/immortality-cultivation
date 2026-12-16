// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { describe, expect, it, vi } from "vitest";
import { createReplayHeader, loadMatch, matchRulesHash, optionsFromUrl, type MatchDeps, type MatchRequest } from "../../src/app/app";
import { createMatchRunner, stageOf } from "../../src/app/match";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { CARDS } from "../../src/content/data/cards";
import { TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS } from "../../src/content/data/talisman-cards";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { ELITE_TRAITS } from "../../src/content/data/elites";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { TWIN_PEARL } from "../../src/content/data/twin-pearl";
import { GRADES, TALISMANS, TRIALS } from "../../src/content/data/talismans";
import { CARDS_RULES, RULES, SURVIVAL, TALISMAN_RULES, contentHash, matchMode } from "../../src/content/rules";
import type { MatchMode } from "../../src/content/types";
import { coldDeck } from "../typing/world-fixture";

const stage = THANH_THACH_AI;
const legacy = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
const REQUEST: MatchRequest = {
  seed: 42,
  stage,
  preset: "balanced",
  pacing: true,
  loadout: { guard: "ward", tamPhap: "kiem-tam" },
  profile: { e: 35, a: 950, cv: 250 },
  records: [],
  level: 1,
  dueCount: 0,
  nowMs: 10_000_000,
};
const HEADER_KEYS = ["v", "gameId", "rulesHash", "seed", "stageId", "preset", "pacing", "seats", "deck", "newWordAllowance", "loadout"];

describe("survival mode metadata (SURVIVAL_PIVOT §8)", () => {
  it("preserves the legacy hash unless survival is explicitly selected", () => {
    expect(matchRulesHash(stage)).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, {})).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "heart" })).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "survival" })).toBe(contentHash([...legacy, SURVIVAL, CARDS, CARDS_RULES]));
  });

  it("keeps twin-pearl hashing and composes both opt-in tables", () => {
    expect(matchRulesHash(stage, { swordKey2: "twin-pearl" })).toBe(contentHash([...legacy, TWIN_PEARL]));
    expect(matchRulesHash(stage, { swordKey2: "twin-pearl", mode: "heart" })).toBe(contentHash([...legacy, TWIN_PEARL]));
    expect(matchRulesHash(stage, { swordKey2: "twin-pearl", mode: "survival" })).toBe(contentHash([...legacy, TWIN_PEARL, SURVIVAL, CARDS, CARDS_RULES]));
  });

  it("keeps the legacy header keys and bytes for omitted or heart mode", () => {
    const hash = contentHash(legacy);
    const expected = {
      v: 1, gameId: "immortality-cultivation", rulesHash: hash, seed: 42, stageId: stage.id,
      preset: "balanced", pacing: true, seats: [{ seat: 0, profile: { e: 35, a: 950, cv: 250 }, kPm: 1000 }],
      deck: [], newWordAllowance: 3, loadout: { guard: "ward", tamPhap: "kiem-tam" },
    };
    for (const request of [REQUEST, { ...REQUEST, mode: undefined }, { ...REQUEST, mode: "heart" as const }]) {
      const header = createReplayHeader(request, [], 3, 1000, hash);
      expect(Object.keys(header)).toEqual(HEADER_KEYS);
      expect(JSON.stringify(header)).toBe(JSON.stringify(expected));
    }
  });

  it("appends survival mode after loadout without adding it to loadout", () => {
    const header = createReplayHeader({ ...REQUEST, mode: "survival" }, [], 3, 1000, matchRulesHash(stage, { mode: "survival" }));
    expect(Object.keys(header)).toEqual([...HEADER_KEYS, "mode"]);
    expect(header.mode).toBe("survival");
    expect(Object.keys(header.loadout)).toEqual(["guard", "tamPhap"]);
  });

  it.each([undefined, "heart", "survival"] as const)("passes mode %s to the rules hash when loading a match", (mode: MatchMode | undefined) => {
    const rulesHash = vi.fn(matchRulesHash);
    const deps: MatchDeps = {
      ledger: () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) }),
      buildDeck: () => [],
      kPm: () => 1000,
      rulesHash,
    };
    const { header } = loadMatch({ ...REQUEST, mode }, deps);
    expect(rulesHash).toHaveBeenCalledExactlyOnceWith(stage, { mode });
    expect(header.rulesHash).toBe(contentHash(mode === "survival" ? [...legacy, SURVIVAL, CARDS, CARDS_RULES] : legacy));
    expect(header.mode).toBe(mode === "survival" ? "survival" : undefined);
  });

  it("defaults absent mode to heart", () => {
    expect(matchMode({})).toBe("heart");
    expect(matchMode({ mode: "heart" })).toBe("heart");
    expect(matchMode({ mode: "survival" })).toBe("survival");
  });

  it("accepts only the survival URL mode, including in production", () => {
    expect(optionsFromUrl("?mode=survival", false).mode).toBe("survival");
    expect(optionsFromUrl("?mode=survival", true).mode).toBe("survival");
    for (const search of ["", "?mode=x", "?mode=heart", "?mode=", "?mode=Survival"]) {
      expect(optionsFromUrl(search, false).mode).toBeUndefined();
    }
  });

  it("stores only integer survival numbers outside the legacy RULES object", () => {
    const check = (value: unknown, path: string): void => {
      if (typeof value === "number") {
        expect(Number.isInteger(value), path).toBe(true);
      } else {
        expect(value, path).not.toBeNull();
        expect(typeof value, path).toBe("object");
        for (const [key, child] of Object.entries(value as Record<string, unknown>)) check(child, path + "." + key);
      }
    };
    check(SURVIVAL, "SURVIVAL");
    expect(RULES).not.toHaveProperty("SURVIVAL");
    expect(Object.values(RULES)).not.toContain(SURVIVAL);
  });
});

describe("talisman mode metadata (NGO_DAO_CANH T1)", () => {
  it("pins xa104 Twin Pearl and xa90 heart and survival rule hashes", () => {
    // xa104 retimes Twin Pearl only; xa90 hashes without the variant stay unchanged.
    expect(matchRulesHash(stage)).toBe("c62a636f");
    expect(matchRulesHash(stage, { mode: "heart", skillMode: "slots" })).toBe("c62a636f");
    for (const skillMode of [undefined, "slots"] as const) {
      expect(matchRulesHash(stage, { mode: "survival", skillMode })).toBe("5be486a2");
      expect(matchRulesHash(stage, { mode: "survival", skillMode })).toBe(contentHash([...legacy, SURVIVAL, CARDS, CARDS_RULES]));
      expect(matchRulesHash(stage, { mode: "survival", skillMode, swordKey2: "twin-pearl" })).toBe("49d45781");
    }
    expect(matchRulesHash(stage, { swordKey2: "twin-pearl" })).toBe("cb8e0f02");
  });

  it("hashes all four talisman tables only for survival+talisman, after the legacy parts", () => {
    expect(matchRulesHash(stage, { mode: "survival", skillMode: "talisman" })).toBe(contentHash([...legacy, SURVIVAL, CARDS, CARDS_RULES, TALISMANS, TRIALS, GRADES, TALISMAN_RULES, TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS]));
    expect(matchRulesHash(stage, { mode: "survival", skillMode: "talisman" })).not.toBe("5be486a2");
    expect(matchRulesHash(stage, { mode: "survival", skillMode: "talisman", swordKey2: "twin-pearl" })).toBe(contentHash([...legacy, TWIN_PEARL, SURVIVAL, CARDS, CARDS_RULES, TALISMANS, TRIALS, GRADES, TALISMAN_RULES, TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS]));
    expect(matchRulesHash(stage, { skillMode: "talisman" })).toBe("c62a636f");
    expect(matchRulesHash(stage, { mode: "heart", skillMode: "talisman" })).toBe("c62a636f");
  });

  it.each([undefined, "heart", "survival"] as const)("keeps header bytes for %s mode when slots is explicit", mode => {
    const hash = matchRulesHash(stage, { mode });
    const plain = createReplayHeader({ ...REQUEST, mode }, coldDeck(), 8, 1000, hash);
    const slots = createReplayHeader({ ...REQUEST, mode, skillMode: "slots" }, coldDeck(), 8, 1000, hash);
    expect(JSON.stringify(slots)).toBe(JSON.stringify(plain));
    expect(Object.keys(slots)).not.toContain("skillMode");
  });

  it.each([undefined, "slots", "talisman"] as const)("passes request skillMode %s into rulesHash and writes only the talisman flag", skillMode => {
    const rulesHash = vi.fn(matchRulesHash);
    const deps: MatchDeps = {
      ledger: () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) }),
      buildDeck: () => [], kPm: () => 1000, rulesHash,
    };
    const { header } = loadMatch({ ...REQUEST, mode: "survival", skillMode }, deps);
    expect(rulesHash).toHaveBeenCalledExactlyOnceWith(stage, { mode: "survival", skillMode });
    expect(header.rulesHash).toBe(matchRulesHash(stage, { mode: "survival", skillMode }));
    expect(Object.keys(header)).toEqual([...HEADER_KEYS, "mode", ...(skillMode === "talisman" ? ["skillMode"] : [])]);
    expect(header.skillMode).toBe(skillMode === "talisman" ? "talisman" : undefined);
    expect(() => createMatchRunner(header)).not.toThrow();
  });

  it.each([undefined, "heart"] as const)("rejects %s+talisman before loading dependencies and on both runner paths", mode => {
    const request = { ...REQUEST, mode, skillMode: "talisman" as const };
    const ledger = vi.fn(() => { throw new Error("must reject before ledger"); });
    const deps: MatchDeps = { ledger, buildDeck: () => [], kPm: () => 1000, rulesHash: matchRulesHash };
    const message = "match: skillMode talisman needs survival";
    expect(() => loadMatch(request, deps)).toThrow(message);
    expect(ledger).not.toHaveBeenCalled();
    expect(() => createReplayHeader(request, [], 8, 1000, "b3cb2ecb")).toThrow(message);
    const header = { ...createReplayHeader(REQUEST, [], 8, 1000, "b3cb2ecb"), mode, skillMode: "talisman" as const };
    expect(() => stageOf(header)).toThrow(message);
    expect(() => createMatchRunner(header)).toThrow(message);
    expect(() => createMatchRunner(header, stage)).toThrow(message);
  });

  it.each([
    ["heart", { world: "d5491541", local: "41985141" }, { world: "f4dba692", local: "ff391c6e" }],
    ["survival", { world: "bd16d30a", local: "882177ac" }, { world: "7e6e1ebe", local: "77891086" }],
  ] as const)("retains pre-T1 %s world/local hashes for omitted and explicit slots", (mode, start, tick300) => {
    for (const skillMode of [undefined, "slots"] as const) {
      const header = createReplayHeader({ ...REQUEST, seed: 7, mode, skillMode }, coldDeck(), 8, 1000, matchRulesHash(stage, { mode, skillMode }));
      const runner = createMatchRunner(header);
      expect(runner.hashes()).toEqual(start);
      runner.send({ type: "start" });
      runner.input({ type: "arrows", mask: 8 });
      for (let tick = 0; tick < 300; tick += 1) runner.tick();
      expect(runner.hashes()).toEqual(tick300);
    }
  });
});
