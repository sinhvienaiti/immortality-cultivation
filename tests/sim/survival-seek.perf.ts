import { cpuMs, reference } from "../perf";
import { setup, circle, advance } from "./survival-seek-fixture";
import { describe, expect, it } from "vitest";

describe("survival seek (S3)", () => {
  it("reports average Node step cost for ninety beasts over six hundred ticks", () => {
    const world = setup();
    circle(world, 90, true);
    const unit = reference();
    const begin = cpuMs();
    advance(world, 600);
    const msPerTick = (cpuMs() - begin) / 600;
    console.info(`S3 PERF 90 beasts / 600 ticks: ${msPerTick.toFixed(4)} ms/tick, ${msPerTick / unit} units/tick`);
    expect(world.beasts.live).toBe(90);
  });
});
