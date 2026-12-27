import { cpuMs, reference, idleMs } from "../perf";
import { FIELD_RT, STEPS, stageWorld, GATE_A, GATE_B } from "./beasts-stage-fixture";
import { describe, expect, it } from "vitest";
import type { SpeciesId } from "../../src/content/types";
import { U, addBeast, calls, run } from "./beasts-fixture";

describe.skipIf(FIELD_RT === null)("beasts on the real Thanh Thạch Ải field (Lane 2's flow field)", () => {
  it("steps 300 beasts (Lane 5's part of the tick) in linear time (canon §18.4 budget: ≤ 0.3 ms for the whole step)", () => {
    const { world } = stageWorld();
    (world as { liveCap: number }).liveCap = 300;
    const mix: SpeciesId[] = ["thach-thu", "thach-thu", "phong-lang", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru"];
    for (let n = 0; n < 300; n += 1) {
      const species = n === 0 ? "lang-dau-dan" : mix[n % mix.length]!;
      const gate = species === "hoa-nha" ? "sky" : n % 2 === 0 ? "A" : "B";
      const at = gate === "sky" ? { x: U(n % 4 === 0 ? -24 : 24), z: U(-44) } : gate === "A" ? GATE_A : GATE_B;
      addBeast(world, species, { x: at.x + U((n % 7) / 10), z: at.z + U((n % 5) / 10), gate, elite: n % 50 === 7 ? "hoi-nguyen" : null });
    }
    run(world, 120, STEPS);
    const unit = reference();
    const t0 = cpuMs();
    run(world, 600, STEPS);
    const perTickMs = (cpuMs() - t0) / 600;
    console.log("lane 5 steps, 300 beasts: " + perTickMs.toFixed(3) + " ms a tick, ratio " + perTickMs / unit);
    expect(world.beasts.live).toBe(300 + calls.spawns.reduce((sum, c) => sum + c.count, 0));
    // Vitest's module transform about doubles the cost (bundled with esbuild it measured ~0.09 ms, lane 5 changelog);
    // this bound catches an O(n²) slip, not the budget itself (Lane 7's headless gate measures the whole step).
    expect(perTickMs / unit).toBeLessThan(0.6 / idleMs);
  });
});
