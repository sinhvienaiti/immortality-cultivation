/** 583e: profile-scaled quick deadlines, specified before the rule change. */
import { describe, expect, it } from "vitest";
import { TALISMAN_RULES } from "../../src/content/rules";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { drawTrial } from "../../src/sim/realm";
import { createWorld, stepMatch } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { hashWorldHex, hashLocalHex } from "../../src/sim/hash";
import { rebuild } from "../../src/app/match";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

function profile(e: number) {
  const base = testHeader();
  const header = testHeader({ mode: "survival", skillMode: "talisman",
    deck: [{ ...coldDeck()[0]!, text: "water", group: "known", assumed: true }],
    seats: [{ ...base.seats[0]!, human: true, profile: { ...base.seats[0]!.profile, e } }] });
  return createWorld(THANH_THACH_AI, header.seed, header);
}

describe("583e quick deadline by snapshotted E", () => {
  it.each([15, 25, 35, 60])("uses E=%i for both quick kinds with thinking included once", e => {
    const w = profile(e), kinds = new Set<string>();
    expect(w.talismans!.trialE).toBe(e);
    for (let i = 0; i < 8; i++) {
      const trial = drawTrial(w, "mortal", true)!; kinds.add(trial.kind);
      const expected = Math.floor(6 * 12000 / e) + 2000 + 1500;
      expect(trial.expectedMs).toBe(expected);
      expect(trial.wordIdx).toHaveLength(1);
      expect(trial.limitMs).toBe(Math.min(12000, Math.floor(expected * 1600 / 1000)));
      expect(trial.trialLimitMs).toBe(trial.limitMs);
    }
    expect(kinds).toEqual(new Set(["question", "truth"]));
  });
  it("caps E=15 at exactly 12 seconds without adding thinking a second time", () => {
    const trial = drawTrial(profile(15), "mortal", true)!;
    expect(trial.expectedMs).toBe(8300);
    expect(Math.floor(trial.expectedMs * 1.6)).toBeGreaterThan(12000);
    expect(trial.limitMs).toBe(12000);
    expect(TALISMAN_RULES.quick.maxMs).toBe(12000);
  });
  it.each([25, 35, 60])("matches ordinary-trial time/expectation at uncapped E=%i", e => {
    const w = profile(e), quick = drawTrial(w, "mortal", true)!;
    let ordinary;
    do { ordinary = drawTrial(w, "mortal", false)!; } while (ordinary.kind !== "question" && ordinary.kind !== "truth");
    expect(ordinary.expectedMs).toBe(quick.expectedMs);
    expect(quick.limitMs).toBeLessThan(12000);
    expect(quick.limitMs / quick.expectedMs).toBe(ordinary.limitMs / ordinary.expectedMs);
    expect(quick.limitMs).toBe(Math.floor(quick.expectedMs * 1600 / 1000));
  });
});

it("583e live, runLog and both rebuild paths have identical hashes", () => {
  const run = runSurvival({ seed: 10, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true });
  expect(run.trials!.some(t => t.items === 1 && ["question", "truth"].includes(t.kind))).toBe(true);
  expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  expect(rebuild(run.header, run.log!, run.endTick, false).hashes()).toEqual({ world: run.checkpoints.at(-1)!.world, local: run.checkpoints.at(-1)!.local });
});

it.each(["heart", "survival"] as const)("583e preserves pinned %s/slots bytes", mode => {
  const header = testHeader({ mode, skillMode: "slots", deck: coldDeck(), newWordAllowance: 8 });
  const w = createWorld(THANH_THACH_AI, header.seed, header), local = createLocal(0, THANH_THACH_AI, w.gPm, mode);
  for (let tick = 0; tick < 600; tick++) stepMatch(w, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], tick === 0 ? [{ type: "start" }] : []);
  expect(Object.hasOwn(w, "talismans")).toBe(false);
  expect([hashWorldHex(w), hashLocalHex(local)]).toEqual(mode === "heart" ? ["8ec23f68", "725f950c"] : ["95fb5a3e", "52a95931"]);
});
