import { cpuMs, reference, idleMs } from "../perf";
import { play } from "./core-world-fixture";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { SIM_BUDGET } from "../../src/content/rules";
import type { StageDef } from "../../src/content/types";
import { spawnGroup } from "../../src/sim/spawn";
import { createWorld, step } from "../../src/sim/world";
import { fake, testHeader } from "../local/fakes";

describe("world: speed (canon §18.4)", () => {
  it("steps 300 beasts in ≤ 0.3 ms headless (Lane 2's systems with fake lanes) and plays the stage ≥ 200× real time", () => {
    fake.killAtU = -1;
    const stage: StageDef = { ...THANH_THACH_AI, liveCap: SIM_BUDGET.beasts };
    const header = testHeader();
    const world = createWorld(stage, header.seed, header);
    world.phase = "wave";
    world.waves.index = 1;
    while (world.beasts.live < SIM_BUDGET.beasts) {
      const gate = (["A", "B", "sky"] as const)[world.beasts.live % 3]!;
      spawnGroup(world, { atMs: 0, gate, species: gate === "sky" ? "hoa-nha" : "phong-lang", count: 5 }, { wave: 1, summoned: false });
    }
    for (let k = 0; k < 120; k += 1) step(world, []);
    const steps = 600;
    const unit = reference();
    const start = cpuMs();
    for (let k = 0; k < steps; k += 1) step(world, []);
    const perStepMs = (cpuMs() - start) / steps;
    expect(world.beasts.live).toBe(SIM_BUDGET.beasts);
    expect(perStepMs / unit).toBeLessThanOrEqual(SIM_BUDGET.stepMicros / 1000 / idleMs);

    const matchUnit = reference();
    const match = cpuMs();
    const run = play(testHeader());
    const elapsed = cpuMs() - match;
    const realMs = (run.world.tick * 1000) / 60;
    console.info({ perStepMs, unit, elapsed, matchUnit, realMs });
    expect(elapsed / matchUnit).toBeLessThanOrEqual(realMs / SIM_BUDGET.realtimeFactor / idleMs);
  });
});
