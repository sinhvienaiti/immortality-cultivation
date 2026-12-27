import { afterEach, expect, it, vi } from "vitest";
import { runSurvival } from "../../scripts/balance/survival-bot";

vi.mock("../../scripts/balance/survival-bot", () => ({
  runSurvival: vi.fn(() => ({ outcome: "victory", stats: { words: 1, movedTicks: 0 }, header: { souls: 1 }, damage: {} })),
  rebuildSurvival: vi.fn(() => { throw new Error("stop before replay"); }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("uses even hits for both the sentence control and the replay run", async () => {
  vi.stubGlobal("process", { ...process, argv: ["node", "souls", "--worker=0", "--count=1"] });
  await expect(import("../../scripts/balance/souls")).rejects.toThrow("stop before replay");
  expect(vi.mocked(runSurvival).mock.calls.map(([o]) => o.evenHits)).toEqual([1, 1]);
});

it("uses even hits on both sides of each ordinary / souls pair", async () => {
  vi.stubGlobal("process", { ...process, argv: ["node", "pairs", "--worker=0", "--count=1", "--speeds=20"], send: vi.fn() });
  await import("../../scripts/balance/soul-pairs");
  expect(vi.mocked(runSurvival).mock.calls.map(([o]) => [o.souls, o.evenHits])).toEqual([[undefined, 1], [1, 1]]);
});
