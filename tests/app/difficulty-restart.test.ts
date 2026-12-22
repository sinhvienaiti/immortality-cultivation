import { expect, it } from "vitest";
import { createReplayHeader, resolvePreset } from "../../src/app/app";
import { createMatchRunner } from "../../src/app/match";
import { defaultValue } from "../../src/app/storage";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { cycle, rows } from "../../src/ui/settings/rows";

it("applies the menu choice to a fresh world and replay without changing the running match", () => {
  let settings = defaultValue("settings");
  const start = () => createMatchRunner(createReplayHeader({
    seed: 42, stage: THANH_THACH_AI, preset: resolvePreset(settings.preset), pacing: true,
    loadout: { guard: "ward", tamPhap: "kiem-tam" },
    profile: { e: 35, a: 950, cv: 250 },
    records: [], level: 1, dueCount: 0, nowMs: 0,
  }, [], 0, 1000, "0badc0de"));
  const running = start();
  running.tick();
  settings = {...settings,preset:resolvePreset(cycle(rows.general[0]!,running.world.preset,1) as typeof settings.preset)};
  const restarted = start();
  expect(running.world.preset).toBe("balanced");
  expect(running.replay().header.preset).toBe("balanced");
  expect(restarted.world.preset).toBe("challenge");
  expect(restarted.replay().header.preset).toBe("challenge");
});
