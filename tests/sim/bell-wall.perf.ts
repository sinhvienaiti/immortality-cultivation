import { describe, expect, it } from "vitest";
import { cpuMs, reference, idleMs } from "../perf";
import { M, FOOT, setup, cast, far, ring, run, inside } from "./bell-wall-fixture";

describe("the wall of Heaven Bell", () => {
  it("is a ring of foes, not a heap: two hundred of them stand apart round it", () => {
    const { world } = setup(); cast(world); run(world, 180); const foes = ring(world, "thach-thu", 200, 8);
    run(world, 900, () => { world.skills.forge![0]!.wall!.armour = 1e9; });
    const unit = reference();
    const from = cpuMs();
    run(world, 120, () => { world.skills.forge![0]!.wall!.armour = 1e9; });
    const slow = (cpuMs() - from) / 120;
    expect(inside(world)).toEqual([]);
    const hero = world.heroes![0]!, front = foes.filter(b => far(b, hero) < FOOT + .35 + .3), sides = new Set(front.map(b => Math.floor((Math.atan2(b.z - hero.z, b.x - hero.x) + Math.PI) / (Math.PI / 6))));
    expect(front.length).toBeGreaterThan(30); expect(sides.size).toBeGreaterThanOrEqual(12);
    let close = 0; for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) if (Math.hypot(foes[i]!.x - foes[j]!.x, foes[i]!.z - foes[j]!.z) / M < .35) close++;
    expect(close).toBeLessThan(20);
    expect(slow / unit).toBeLessThan(4 / idleMs);
  });
});
