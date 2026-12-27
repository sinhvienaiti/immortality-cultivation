import { it, expect } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { createWorld, step } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

import { nearestHero } from "../../src/sim/survival-seek";
import { spawnBeast } from "../../src/sim/spawn";

// #43 and #66 reduce to two local down commands, with no player input.
it.each([0, 540])("ends survival when the last teammate falls %i ticks later", gap => {
  const first = testHeader().seats[0]!;
  const h = testHeader({mode:"survival", seats:[first, {...first, seat:1}]});
  const w = createWorld(THANH_THACH_AI, h.seed, h);
  const down = (seat:number) => ({ type:"down" as const, seat, origin:{x:0,z:0} });
  if (gap) {
    step(w,[down(1)]);
    while (w.tick < gap) step(w);
    expect(w.phase).not.toBe("defeat");
    step(w,[down(0)]);
  } else step(w,[down(1), down(0)]);
  expect(w.phase).toBe("defeat");
});

// #1548: the boss and its escort kept targeting a fallen hero indefinitely.
it("switches to the surviving teammate even when the fallen seat is closest", () => {
  const first = testHeader().seats[0]!;
  const h = testHeader({mode:"survival", seats:[first, {...first, seat:1}]});
  const w = createWorld(THANH_THACH_AI, h.seed, h);
  const origin = { ...w.heroes![0]! };
  w.heroes![1]!.x += 600000;
  const b = spawnBeast(w, "thach-thu", "A", { wave:1, ...origin });
  expect(nearestHero(w,b)).toBe(0);
  step(w,[{type:"down", seat:0, origin}]);
  expect(nearestHero(w,b)).toBe(1);
});
