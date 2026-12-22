import { expect, it } from "vitest";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { arrayCentre, arrayStakes } from "../../src/sim/sword-array";
import { mmToU } from "../../src/sim/fixed";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

it("locks the centre in [9,14] m, even at the origin, and rotates a regular hexagon without RNG", () => {
  const origin = at(2, -1);
  expect(arrayCentre(origin, origin, mmToU(14000))).toEqual(at(2, -10));
  expect(arrayCentre(origin, at(30, -1), mmToU(14000))).toEqual(at(16, -1));
  for (let seed = 0; seed < 72; seed++) {
    const ring = arrayStakes(origin, seed, 1);
    expect(new Set(ring.map(p => p.angleDeg)).size).toBe(6);
    for (const p of ring) {
      const a = p.angleDeg * Math.PI / 180;
      expect(Math.abs(p.x - origin.x - Math.cos(a) * mmToU(6000))).toBeLessThan(1);
      expect(Math.abs(p.z - origin.z - Math.sin(a) * mmToU(6000))).toBeLessThan(1);
    }
  }
});

it("uses the six announced locations in launch order, then the ten pulses and the 9 m collapse", () => {
  const { world, of } = makeWorld();
  setTamNhan(world, false);
  expect(resolveCast(world, castOf(world, 4, { aim: at(0, -10), quality: "good" }))).toBe(true);
  advance(world, 1, [stepSkills]);
  const open = of("skill-fx").find(e => e.stage === "zone-open")!;
  expect([open.tick, open.toX, open.toZ, open.radiusM]).toEqual([0, 0, -10, 7]);
  const foes = open.array!.stakes!.map(p => {
    const b = addBeast(world, "nham-vien");
    b.x = p.x; b.z = p.z; b.hp = b.hpMax = 10000;
    return b;
  });
  advance(world, 94, [stepSkills]);
  expect(of("hit").map(h => [h.tick, h.beast.serial, h.amount])).toEqual(foes.map((b, i) => [84 + 2 * i, b.serial, 45]));
  for (const b of foes) b.x = mmToU(18000);
  const middle = addBeast(world, "nham-vien", { z: -10 });
  middle.hp = middle.hpMax = 10000;
  const edge = addBeast(world, "nham-vien", { z: -10, x: 9 });
  const outside = addBeast(world, "nham-vien", { z: -10, x: 9 + 1 / 60000 });
  advance(world, 290, [stepSkills]);
  const hits = of("skill-fx").filter(e => e.stage === "zone-hit");
  expect(hits.filter(e => e.array!.kind === "pulse").map(e => e.tick)).toEqual(Array.from({length: 10}, (_, k) => 96 + k * 30));
  expect(hits.filter(e => e.array!.kind === "fall").map(e => e.tick)).toEqual([384, 384]);
  expect(edge.hp).toBeLessThan(edge.hpMax);
  expect(outside.hp).toBe(outside.hpMax);
  expect(world.skills.zones).toHaveLength(0);
});

it("pushes out from a stake and from the collapse only in Survival", () => {
  for (const mode of ["survival", "heart"] as const) {
    const { world } = makeWorld({ mode });
    resolveCast(world, castOf(world, 4, { aim: at(0, -10) }));
    advance(world, 1, [stepSkills]);
    const stake = world.skills.zones[0]!.stakes[0]!;
    const b = addBeast(world, "nham-vien");
    b.hp = b.hpMax = 10000; b.x = stake.x + mmToU(100); b.z = stake.z;
    advance(world, 84, [stepSkills]);
    expect(b.x - stake.x).toBe(mmToU(mode === "survival" ? 700 : 100));
    b.x = mmToU(8500); b.z = mmToU(-10000);
    advance(world, 300, [stepSkills]);
    expect(b.x).toBe(mmToU(mode === "survival" ? 11000 : 8500));
  }
});
