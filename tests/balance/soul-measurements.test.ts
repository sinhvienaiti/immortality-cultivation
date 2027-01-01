import { afterEach, expect, it, vi } from "vitest";
import { admitNewSkills, defaultLoadout, skillSetOf } from "../../src/app/skill-loadout";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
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

it.each([
  { args: [], skills: DEFAULT_SKILLS, chain: 1 },
  { args: ["--chain=0"], skills: DEFAULT_SKILLS, chain: undefined },
  { args: ["--loadout=fresh"], skills: skillSetOf(admitNewSkills(defaultLoadout())), chain: 1 },
])("matches trial rules on the souls side only, paired loadout $args", async ({ args, skills, chain }) => {
  vi.resetModules();
  vi.stubGlobal("process", { ...process, argv: ["node", "pairs", "--worker=0", "--count=1", "--speeds=20", ...args], send: vi.fn() });
  await import("../../scripts/balance/soul-pairs");
  expect(vi.mocked(runSurvival).mock.calls.map(([o]) => [o.souls, o.wordChain, o.evenHits, o.skills]))
    .toEqual([[undefined, undefined, 1, skills], [1, chain, 1, skills]]);
});
