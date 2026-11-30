import { describe, expect, it } from "vitest";
import { runSurvival, type SurvivalRun } from "../../scripts/balance/survival-bot";
import { evaluate, evaluateTalismans } from "../../scripts/balance/survival-gates";
import { SURVIVAL } from "../../src/content/rules";

const sample = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", maxTicks: 1 });
function population(balancedWins = 16, challengeWins = 17, skillMode?: "slots" | "talisman"): SurvivalRun[] {
  return (["balanced", "challenge"] as const).flatMap(preset => (["stand", "mobile"] as const).flatMap(policy =>
    Array.from({ length: 20 }, (_, i) => ({ ...sample, seed: i + 1, preset, policy, skillMode,
      outcome: policy === "mobile" || i < (preset === "balanced" ? balancedWins : challengeWins) ? "victory" as const : "defeat" as const,
    }))));
}
const gates628 = (runs: SurvivalRun[]) => evaluateTalismans(runs, 20, true, true, false, false, true);

describe("628 preset gate isolation", () => {
  it("accepts exactly 20 points for balanced talismans and 15 for challenge, rejecting the next seed", () => {
    const gates = evaluate(population(16, 17, "talisman"));
    expect(gates.find(g => g.id === "CB4 · Cân bằng")).toMatchObject({ pass: true, threshold: "≤ 20 điểm % (Ngộ Đạo Cảnh §5)" });
    expect(gates.find(g => g.id === "CB4 · Thử thách")).toMatchObject({ pass: true, threshold: "≤ 15 điểm % (Ngộ Đạo Cảnh §5)" });
    expect(evaluate(population(15, 16, "talisman")).filter(g => g.id.startsWith("CB4")).every(g => !g.pass)).toBe(true);
    expect(evaluate(population(20, 20, "talisman")).filter(g => g.id.startsWith("CB4")).every(g => g.pass)).toBe(true);
    const incomplete = population(16, 17, "talisman").filter(r => !(r.preset === "balanced" && r.policy === "mobile" && r.seed === 20));
    expect(evaluate(incomplete).find(g => g.id === "CB4 · Cân bằng")?.pass).toBe(false);
  });
  it.each([undefined, "slots"] as const)("keeps the original CB4 threshold and report bytes for %s", skillMode => {
    const gates = evaluate(population(16, 17, skillMode));
    expect(gates.find(g => g.id === "CB4 · Cân bằng")).toEqual({ id: "CB4 · Cân bằng", value: "20.00 điểm % (đứng 80.00 %, đi 100.00 %)", threshold: "≤ 15 điểm % (SURVIVAL.gates)", pass: false });
    expect(gates.find(g => g.id === "CB4 · Thử thách")?.pass).toBe(true);
    expect(SURVIVAL.gates.cb4WinGapMaxPct).toBe(15);
  });
  it("uses 65–80 for 628 CB10, retaining the historical 60 lower bound outside strict tickets", () => {
    for (const wins of [12, 13, 16, 17]) {
      const runs = population(wins, 17, "talisman");
      expect(gates628(runs).find(g => g.id === "CB10 · thắng")?.pass).toBe(wins >= 13 && wins <= 16);
      expect(evaluateTalismans(runs).find(g => g.id === "CB10 · thắng")?.pass).toBe(wins >= 12 && wins <= 16);
    }
  });
  it("pins challenge 85/100 and carries the same strict windows as 614b with a 628 label", () => {
    const runs = population(16, 17, "talisman");
    const strict = gates628(runs).filter(g => g.id.startsWith("628 ·"));
    expect(strict).toHaveLength(3);
    expect(strict.every(g => g.pass)).toBe(true);
    expect(strict.map(g => g.threshold)).toEqual([
      "80–100 %; 20 seed (phiếu 628)", "85–85 %; 20 seed (phiếu 628)", "100–100 %; 20 seed (phiếu 628)",
    ]);
    expect(strict.map(g => ({ ...g, id: g.id.replace("628", "614b"), threshold: g.threshold.replace("628", "614b") })))
      .toEqual(evaluateTalismans(runs, 20, true, true, false, true).filter(g => g.id.startsWith("614b ·")));
    expect(gates628(population(16, 16, "talisman")).find(g => g.id === "628 · Thử thách · stand")?.pass).toBe(false);
    const mobileLoss = runs.map(r => r.preset === "challenge" && r.policy === "mobile" && r.seed === 1 ? { ...r, outcome: "defeat" as const } : r);
    expect(gates628(mobileLoss).find(g => g.id === "628 · Thử thách · mobile")?.pass).toBe(false);
    expect(gates628([]).every(g => !g.pass)).toBe(true);
  });
});

// Ticket 622 must enter the same scoring path while preserving historical labels.
describe("622 strict ticket", () => {
  it("keeps the 628 windows, preset gaps and character scoring with a 622 label", () => {
    for (const wins of [12, 13, 15, 16, 17]) {
      const runs = population(wins, 17, "talisman");
      const expected = gates628(runs).map(g => ({ ...g,
        id: g.id.replace("628", "622"), threshold: g.threshold.replace("628", "622") }));
      expect(evaluateTalismans(runs, 20, true, true, false, false, false, true)).toEqual(expected);
    }
  });
});
