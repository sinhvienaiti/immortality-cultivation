import { describe, expect, it } from "vitest";
import { RngStream } from "../../src/kit/platform/rng";
import { ALL_LOOKS, CHEST_LOOKS, PAGES } from "../../src/scripture/data/treasures";
import { PAGE_WORDS } from "../../src/scripture/rules";
import { chestOptions, chestTier, dropChain, flowX, moreX, nextGoal, pagesOpen, paceX, repeatX, settleInk, settleX, wordInk } from "../../src/scripture/sim/reward";

describe("scripture reward tables", () => {
  it("flow follows the chain and a wrong word costs one tier", () => {
    expect([0, 4, 5, 15, 30, 60, 100, 400].map(flowX)).toEqual([1, 1, 1.2, 1.5, 1.9, 2.4, 3, 3]);
    expect([0, 3, 7, 29, 59, 150].map(dropChain)).toEqual([0, 0, 0, 5, 15, 60]);
  });
  it("pace compares with the player's own usual speed", () => {
    expect([39, 40, 49, 50, 55, 60].map((wpm) => paceX(wpm, 50))).toEqual([0.9, 1, 1, 1.15, 1.3, 1.5]);
    expect(paceX(200, null)).toBe(1);
  });
  it("settles on accuracy", () => {
    expect([100, 98, 97.9, 95, 90, 85, 70, 69.9, 0].map(settleX)).toEqual([1.5, 1.5, 1.2, 1.2, 1, 0.6, 0.25, 0, 0]);
    expect(settleInk(100, { accuracy: 98, wpm: 60, more: 1.2, repeat: 0.6, bonus: 1 })).toBe(108);
    expect(settleInk(100, { accuracy: 90, wpm: 60, more: 1, repeat: 1, bonus: 1.25 })).toBe(125);
    expect(settleInk(100, { accuracy: 100, wpm: 251, more: 1, repeat: 1, bonus: 1 })).toBe(0);
  });
  it("word ink is letters × flow × pace × boosts", () => {
    expect(wordInk(6, 15, 1.15, 1)).toBe(10);
    expect(wordInk(6, 0, 1, 10)).toBe(60);
  });
  it("more pages add 10 % each up to 50 %; a repeated text pays less", () => {
    expect([0, 1, 5, 9].map(moreX)).toEqual([1, 1.1, 1.5, 1.5]);
    expect([0, 1, 2, 3, 20].map(repeatX)).toEqual([1, 0.6, 0.3, 0.1, 0.1]);
  });
  it("gives no chest under ten words or without ink, and a small one to a tiny run", () => {
    const run = { words: 60, wpm: 60, usual: 60, ms: 60_000 };
    expect(chestTier(0, run)).toBe(0);
    expect(chestTier(5000, { ...run, words: 9 })).toBe(0);
    expect(chestTier(5000, { ...run, words: 19 })).toBe(1);
    expect(chestTier(5000, run)).toBe(4);
  });
  it("offers three different things, never an owned one", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const owned = CHEST_LOOKS.slice(0, seed % 13).map((look) => look.id);
      const options = chestOptions(3, CHEST_LOOKS, owned, new RngStream(seed));
      expect(options).toHaveLength(3);
      expect(new Set(options.map((o) => JSON.stringify(o))).size).toBe(3);
      for (const option of options) if (option.kind === "treasure") {
        expect(owned).not.toContain(option.id);
        expect(CHEST_LOOKS.find((look) => look.id === option.id)!.rarity).toBeLessThanOrEqual(3);
      }
    }
    expect(chestOptions(0, CHEST_LOOKS, [], new RngStream(1))).toEqual([]);
  });
  it("names one goal: the page when near, otherwise the next flow step", () => {
    expect(nextGoal(462, 3, 1, true)).toEqual({ kind: "page", page: 0, left: 38 });
    expect(nextGoal(100, 3, 1, true)).toEqual({ kind: "flow", x: 1.2, left: 2 });
    expect(nextGoal(100, 200, 1, true)).toEqual({ kind: "page", page: 0, left: 400 });
    expect(nextGoal(100, 3, 1, false)).toEqual({ kind: "page", page: 0, left: 400 });
    expect(nextGoal(499, 0, 0.1, true)).toEqual({ kind: "page", page: 0, left: 10 });
    expect(nextGoal(1e6, 0, 1, false)).toEqual({ kind: "none" });
  });
  it("every page has a reward and ids are unique", () => {
    expect(PAGES).toHaveLength(PAGE_WORDS.length);
    expect(pagesOpen(1500)).toBe(2);
    expect(new Set(ALL_LOOKS.map((look) => look.id)).size).toBe(ALL_LOOKS.length);
  });
});
