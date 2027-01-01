import { describe, expect, it } from "vitest";
import { accuracyOf, consistencyOf, median, rawOf, wpmOf } from "../../src/scripture/sim/score";

describe("scripture score", () => {
  it("counts five characters as a word", () => {
    expect(wpmOf(250, 60_000)).toBe(50);
    expect(rawOf(100, 15_000)).toBe(80);
    expect(wpmOf(10, 0)).toBe(0);
  });
  it("accuracy is right keys over all keys", () => {
    expect(accuracyOf(95, 100)).toBe(95);
    expect(accuracyOf(0, 0)).toBe(0);
  });
  it("consistency is 100 for a steady hand and falls with the spread", () => {
    expect(consistencyOf([5, 5, 5, 5], 4000)).toBe(100);
    // Mean 5, sd 5: coefficient 1.
    expect(consistencyOf([10, 0, 10, 0], 4000)).toBe(0);
    expect(consistencyOf([6, 4], 2000)).toBeCloseTo(80);
    // A part-second counts from half a second, scaled.
    expect(consistencyOf([4, 4, 2], 2500)).toBe(100);
    expect(consistencyOf([4, 4, 1], 2400)).toBe(100);
    expect(consistencyOf([], 0)).toBe(0);
  });
  it("median", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});
