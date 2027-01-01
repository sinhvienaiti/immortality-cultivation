import { describe, expect, it } from "vitest";
import { RngStream } from "../../src/kit/platform/rng";
import { drawFromBag, EMPTY_BAG, randomWords, toWords, type BagState } from "../../src/scripture/sim/texts";

describe("scripture texts", () => {
  it("draws every item once per bag and never twice in a row", () => {
    const all = ["a", "b", "c", "d"];
    for (let seed = 0; seed < 40; seed += 1) {
      const rng = new RngStream(seed);
      let bag: BagState = EMPTY_BAG;
      const drawn: string[] = [];
      for (let i = 0; i < 40; i += 1) { const next = drawFromBag(all, bag, rng); drawn.push(next.id); bag = next.bag; }
      for (let i = 0; i < 40; i += 4) expect([...drawn.slice(i, i + 4)].sort()).toEqual(all);
      for (let i = 1; i < 40; i += 1) expect(drawn[i]).not.toBe(drawn[i - 1]);
    }
  });
  it("drops ids that left the library", () => {
    expect(drawFromBag(["b"], { left: ["a", "b"], last: null }, new RngStream(1)).id).toBe("b");
    expect(drawFromBag(["b"], { left: ["a"], last: "b" }, new RngStream(1)).id).toBe("b");
  });
  it("gives as many words as asked, without neighbours repeating", () => {
    const words = randomWords(["one", "two", "two", "three"], 100, new RngStream(5));
    expect(words).toHaveLength(100);
    for (let i = 1; i < 100; i += 1) expect(words[i]).not.toBe(words[i - 1]);
    expect(randomWords(["solo"], 3, new RngStream(1))).toEqual(["solo", "solo", "solo"]);
  });
  it("leaves only characters a keyboard has", () => {
    expect(toWords("“It’s  a café” —\nshe said…")).toEqual(['"It\'s', "a", 'cafe"', "-", "she", "said..."]);
  });
});
