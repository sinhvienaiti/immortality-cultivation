import { describe, expect, it, vi } from "vitest";
import * as rest from "../../src/sim/survival-rest";
import { runSurvival } from "../../scripts/balance/survival-bot";

// Run explicitly with XA89_BALANCE=1; this is the owner approval gate,
// not a change to the combat numbers when the gate fails.
// The published ic:balance entry point is a TODO. Compare the same seeded
// runner with the rest guard disabled (the previous rule), without editing data.
describe.runIf(process.env.XA89_BALANCE === "1")("xa89 Survival balance comparison", () => {
  it.each(["balanced", "challenge"] as const)("%s: safe rest adds at most five percentage points", async (preset) => {
    for (const policy of ["stand", "mobile"] as const) {
      let before = 0, after = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const options = { seed, preset, bot: "standard" as const, policy, arena: "open" as const };
        const legacy = vi.spyOn(rest, "survivalRest").mockReturnValue(false);
        try { before += Number(runSurvival(options).outcome === "victory"); }
        finally { legacy.mockRestore(); }
        after += Number(runSurvival(options).outcome === "victory");
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      console.info("xa89 balance", { preset, policy, seeds: 20, beforePct: before * 5, afterPct: after * 5, deltaPp: (after - before) * 5 });
      expect.soft((after - before) * 5, `${preset}/${policy}`).toBeLessThanOrEqual(5);
    }
  }, 120_000);
});
