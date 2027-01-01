import { it, expect } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { createWorld, stepMatch } from "../../src/sim/world";
import { spawnBeast } from "../../src/sim/spawn";
import { createLocal } from "../../src/local";
import { mmToU } from "../../src/sim/fixed";
import { testHeader } from "../local/fakes";

// xg16 #0 (seed 2653013854), tick 24179. Reproduces without any key, input or command.
it("keeps a survival boar inside the rectangular field after a ram past the hero", () => {
  const h = testHeader({mode:"survival"});
  const w = createWorld(THANH_THACH_AI,h.seed,h);
  const l = createLocal(0,w.stage,w.gPm,"survival");
  const edge = mmToU(w.stage.field.maxXMm);
  l.x = edge - mmToU(1000);
  l.z = -mmToU(15000);
  l.autoNext = 10000;
  const b = spawnBeast(w,"thiet-giap-tru","A",{wave:1,x:l.x-mmToU(5000),z:l.z});
  stepMatch(w,l,[],[]);
  const attack = w.telegraphs.active.find(t=>t.def === "thiet-giap-tru-ram")!;
  while (w.tick <= attack.strikeTick) stepMatch(w,l,[],[]);
  expect(b.x).toBeGreaterThan(l.x);
  expect(b.x).toBeLessThanOrEqual(edge);
});

// xg16 #11, tick 14929. The next melee slot can itself be outside the field.
it("keeps the melee destination in bounds one tick after a ram at the north edge", () => {
  const h = testHeader({mode:"survival"});
  const w = createWorld(THANH_THACH_AI,h.seed,h);
  const l = createLocal(0,w.stage,w.gPm,"survival");
  const edge = mmToU(w.stage.field.minZMm);
  l.x = mmToU(10000);
  l.z = edge + mmToU(1000);
  l.autoNext = 10000;
  const b = spawnBeast(w,"thiet-giap-tru","A",{wave:1,x:542804,z:edge});
  b.attackAt = 10000;
  stepMatch(w,l,[],[]);
  expect(w.survival!.claims[b.slot]!.slot).toBe(4);
  expect(b.z).toBeGreaterThanOrEqual(edge);
});
