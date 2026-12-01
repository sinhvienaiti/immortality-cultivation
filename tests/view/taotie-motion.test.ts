import { describe, expect, it } from "vitest";
import { TAOTIE } from "../../src/content/data/taotie";
import { taotieMealLift, taotieMealProgress } from "../../src/view/taotie-motion";

describe("Taotie mechanism travel visibility", () => {
  it("clears the temporary rig at mid-flight instead of disappearing behind its torso", () => {
    const height = TAOTIE.heightMm / 1000;
    const y = height * .89 * taotieMealProgress(.5) + taotieMealLift(.5);
    expect(y).toBeGreaterThan(height + 1.5);
  });
  it("accelerates toward the cauldron and reaches contact only at the sim endpoint", () => {
    const first = taotieMealProgress(.25), last = taotieMealProgress(1) - taotieMealProgress(.75);
    expect(last).toBeGreaterThan(first * 3);
    expect(taotieMealProgress(0)).toBe(0); expect(taotieMealProgress(1)).toBe(1);
    expect(taotieMealLift(0)).toBe(0); expect(taotieMealLift(1)).toBeCloseTo(0);
  });
});
