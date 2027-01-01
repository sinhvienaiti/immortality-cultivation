import { cpuMs, reference, idleMs } from "../perf";
import { twinWorld, populate, request, castNow, durable } from "./twin-pearl-fixture";
import { describe, expect, it } from "vitest";
import { stepSkills } from "../../src/sim/skills";
import { buildCastGeometry } from "../../src/sim/twin-pearl";
import { addBeast, advance } from "./combat-fixture";

describe("performance smoke: 60 beasts, two overlapping casts, three warmups", () => {
  it("prints geometry ms and tick µs/cast; fails only above 4× the target", () => {
    const builds: number[] = [], ticks: number[] = [];
    for (let run = 0; run < 12; run += 1) {
      const { world } = twinWorld();
      const beasts = populate(world, "two");
      for (let k = 0; k < 20; k += 1) beasts.push(addBeast(world, "phong-lang", { x: -15 + 30 * k / 19, z: -12 }));
      durable(beasts);
      const req = request(world);
      const unit = reference();
      const start = cpuMs();
      for (let k = 0; k < 20; k += 1) buildCastGeometry(world, req);
      const build = (cpuMs() - start) / 20;
      const a = castNow(world), b = castNow(world);
      a.pool.fill(10 ** 9); b.pool.fill(10 ** 9);
      const tickUnit = reference();
      const t0 = cpuMs();
      advance(world, 276, [stepSkills]);
      const perCast = (cpuMs() - t0) / (276 * 2);
      if (run >= 3) { builds.push(build / unit); ticks.push(perCast / tickUnit); }
    }
    const median = (a: number[]): number => a.sort((a, b) => a - b)[Math.floor(a.length / 2)]!;
    const buildRatio = median(builds), tickRatio = median(ticks);
    console.info(`Twin Pearl: normalized geometry median ${(buildRatio * idleMs).toFixed(4)} ms; tick median ${(tickRatio * idleMs * 1000).toFixed(2)} µs/cast (60 beasts, 2 casts, 3 warmups)`);
    expect(buildRatio).toBeLessThanOrEqual(0.8 / idleMs);
    expect(tickRatio).toBeLessThanOrEqual(0.2 / idleMs);
  });
});
