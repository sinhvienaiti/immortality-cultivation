// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOLDEN_CASES, GOLDEN_PATH } from "../../scripts/balance/survival-golden";
import { runSurvival, survivalHeader, type SurvivalRun } from "../../scripts/balance/survival-bot";

const fixture = JSON.parse(readFileSync(GOLDEN_PATH, "utf8")) as { v: number; cases: { run: SurvivalRun }[] };

describe("survival golden (full matches live in the script)", () => {
  for (const [index, options] of GOLDEN_CASES.entries()) {
    it(`${options.policy}, seed ${options.seed}: always reaches and hashes tick 3600`, () => {
      const actual = runSurvival({ ...options, maxTicks: 3600, minTicks: 3600 });
      const expected = fixture.cases[index]!.run;
      expect(actual.simulatedTicks).toBe(3600);
      expect(actual.header.mode).toBe("survival");
      expect(actual.header).toEqual(expected.header);
      expect(actual.checkpoints).toHaveLength(6);
      expect(actual.checkpoints.at(-1)?.tick).toBe(3600);
      expect(actual.checkpoints).toEqual(expected.checkpoints.filter((p) => p.tick <= 3600));
      if (expected.endTick <= 3600) {
        expect(actual.outcome).toBe(expected.outcome);
        expect(actual.endTick).toBe(expected.endTick);
      }
    }, 60_000);
  }
  it("all hands receive the same deck for a seed", () => {
    const base = GOLDEN_CASES[0]!;
    const deck = survivalHeader(base).deck;
    for (const bot of ["child", "fast", "no-type"] as const) expect(survivalHeader({ ...base, bot }).deck).toEqual(deck);
  });
});
