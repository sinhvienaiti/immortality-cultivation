/** The capture scripts' loadout command against the sim's own rules (scripts/capture/lib/capture-core.mjs takeSkill). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { createMatchRunner } from "../../src/app/match";
import { testHeader } from "../local/fakes";
// @ts-expect-error Node-only .mjs capture tooling is outside the game TypeScript graph.
import { FOUR, takeSkill } from "../../scripts/capture/lib/capture-core.mjs";

const page = (loadout: object) => {
  const runner = createMatchRunner(testHeader({ mode: "survival", loadout: { guard: "ward", tamPhap: "kiem-tam", ...loadout } }), stage);
  vi.stubGlobal("__ic", { world: () => runner.world, state: () => ({ phase: runner.world.phase }), send: (c: never) => runner.send(c) });
  return runner.world;
};
const run = (code: string): unknown => (0, eval)(code);
afterEach(() => { vi.unstubAllGlobals(); });

describe("takeSkill", () => {
  it("knows the game's own four", () => { expect(FOUR).toEqual(DEFAULT_SKILLS); });
  it("sends the four slots, or slot 4 in an older match", () => {
    const four = page({ skills: DEFAULT_SKILLS });
    expect(run(takeSkill())).toBe(true); expect(four.seats[0]!.loadout.skills).toEqual(DEFAULT_SKILLS); expect(four.seats[0]!.loadout.slot4).toBeUndefined();
    run(takeSkill("lac-kiem-tran", "dash")); expect(four.seats[0]!.loadout).toMatchObject({ guard: "dash", skills: ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "lac-kiem-tran", "van-kiem"] });
    const old = page({}); run(takeSkill()); expect(old.seats[0]!.loadout.slot4).toBe("frost-lance");
  });
  it("stops the script when the match refuses it", () => {
    const w = page({ skills: DEFAULT_SKILLS }); expect(() => run(takeSkill("no-such-skill"))).toThrow("loadout refused");
    w.phase = "wave"; expect(() => run(takeSkill("lac-kiem-tran"))).toThrow("loadout refused");
  });
});
