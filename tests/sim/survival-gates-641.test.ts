import { describe, expect, it } from "vitest";
import { runSurvival, type SurvivalRun } from "../../scripts/balance/survival-bot";
import { evaluateTalismans } from "../../scripts/balance/survival-gates";

const sample = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", maxTicks: 1 });
const score = (runs: SurvivalRun[]) => evaluateTalismans(runs, 20, true, true, false, false, true, false, true);
function population(bs = 16, bm = 20, cs = 17, cm = 20): SurvivalRun[] {
  return (["balanced", "challenge"] as const).flatMap(preset => (["stand", "mobile"] as const).flatMap(policy =>
    Array.from({ length: 20 }, (_, i) => ({ ...sample, seed: i + 1, preset, policy,
      arena: "open" as const, skillMode: "talisman" as const, endTick: 36000, realTimeMs: 720000,
      outcome: i < (preset === "balanced" ? (policy === "stand" ? bs : bm) : policy === "stand" ? cs : cm) ? "victory" as const : "defeat" as const,
    }))));
}
const windows = (runs: SurvivalRun[]) => score(runs).filter(g => g.id === "CB10 · thắng" || g.id.startsWith("641 ·"));

describe("641 open-arena thresholds", () => {
  it.each([[13, 16, 16, 19], [16, 20, 18, 20]])("accepts the inclusive windows %s/%s/%s/%s", (bs, bm, cs, cm) => {
    expect(windows(population(bs, bm, cs, cm)).every(g => g.pass)).toBe(true);
  });
  it.each([[12, 20, 17, 20], [17, 20, 17, 20], [16, 15, 17, 20], [16, 20, 15, 20], [16, 20, 19, 20], [16, 20, 17, 18]])("rejects the next seed outside each window %s/%s/%s/%s", (bs, bm, cs, cm) => {
    expect(windows(population(bs, bm, cs, cm)).some(g => !g.pass)).toBe(true);
  });
  it("keeps CB4 preset gaps independent of the win windows", () => {
    for (const [bs, bm, cs, cm, pass] of [[13, 17, 16, 19, true], [13, 18, 16, 20, false]] as const) {
      expect(score(population(bs, bm, cs, cm)).filter(g => g.id.startsWith("CB4")).every(g => g.pass)).toBe(pass);
    }
  });
  it("does not loosen historical 628 challenge pins, and rejects missing/timeout seeds", () => {
    const runs = population(16, 20, 16, 19);
    expect(windows(runs).every(g => g.pass)).toBe(true);
    expect(evaluateTalismans(runs, 20, true, true, false, false, true).filter(g => g.id.startsWith("628 · Thử thách")).every(g => !g.pass)).toBe(true);
    expect(windows(runs.slice(1)).every(g => g.pass)).toBe(false);
    expect(windows(runs.map(r => ({ ...r, outcome: "timeout" }))).every(g => !g.pass)).toBe(true);
  });
  it("checks every CB9 seed and reports the real-time limit", () => {
    const runs = population();
    const cb9 = (r: SurvivalRun[]) => score(r).find(g => g.id === "CB9")!.pass;
    expect(cb9(runs)).toBe(true);
    for (const endTick of [9 * 3600 - 1, 10.5 * 3600 + 1]) expect(cb9(runs.map((r, i) => i ? r : { ...r, endTick }))).toBe(false);
    expect(cb9(runs.map((r, i) => i ? r : { ...r, realTimeMs: 720001 }))).toBe(false);
  });
});
