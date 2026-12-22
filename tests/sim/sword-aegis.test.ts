import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import type { BeastState, MatchMode, SpeciesId, World } from "../../src/content/types";
import { scaleHit, wHpOf } from "../../src/sim/combat";
import { mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, hashedFloats } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { aegisDef, cancelAegis, type AegisCast } from "../../src/sim/sword-aegis";
import { speciesDef } from "../../src/sim/targeting";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

const M = 60_000;
const def = aegisDef();

function setup(mode: MatchMode = "heart") {
  const fx = makeWorld({ mode });
  for (const seat of fx.world.seats) seat.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: "lac-kiem-tran" };
  for (const hero of fx.world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  setTamNhan(fx.world, false);
  const aegis = (stage?: string) => fx.of("skill-fx").filter((e) => e.skill === "hoi-kiem-ho-than" && (stage === undefined || e.stage === stage));
  return { ...fx, aegis };
}
function cast(world: World, quality: "ok" | "good" = "ok", origin = at(0, 0)): AegisCast {
  expect(resolveCast(world, castOf(world, 3, { quality, origin }))).toBe(true);
  return world.skills.aegis!.at(-1)!;
}
function tough(world: World, x: number, z: number, hp = 1e8, species: SpeciesId = "lang-dau-dan"): BeastState {
  const beast = addBeast(world, species, { x, z });
  beast.hp = beast.hpMax = hp;
  return beast;
}
const run = (world: World, ticks: number) => advance(world, ticks, [stepSkills]);
const metres = (e: { toX: number; toZ: number }) => [Math.round(e.toX * 100) / 100 + 0, Math.round(e.toZ * 100) / 100 + 0];

describe("Sword Ward r16 stabs (sword-aegis.ts)", () => {
  it("keeps the lab's beats: charge 1 + 5k s, release + 2 s, contact + 0.2 s, aim 0.3 s before release, plan 0.6 s after", () => {
    for (let k = 0; k < 3; k += 1) {
      const c = 1 + 5 * k, r = c + 0.45 + 1.3 + 0.25;
      expect(def.chargeTicks[k]).toBe(Math.round(c * 60));
      expect(def.releaseTicks[k]).toBe(Math.round(r * 60));
      expect(def.contactTicks[k]).toBe(Math.round((r + 0.2) * 60));
      expect(def.aimTicks[k]).toBe(Math.round((r - 0.3) * 60));
      if (k > 0) expect(def.planTicks[k - 1]).toBe(Math.round((r - 5 + 0.6) * 60));
    }
    expect(def.ringMm).toEqual([8500, 8500, 11_000]);
    // Lab yaw ±0.44 rad at 11 m.
    expect(Math.hypot(def.defaultXMm[0]!, def.defaultZMm[0]!)).toBeCloseTo(11_000, -1);
    expect(Math.atan2(def.defaultXMm[1]!, -def.defaultZMm[1]!)).toBeCloseTo(0.44, 3);
    const ward = kiemSkill(3, "ward").effect;
    expect(ward.kind === "ward" && ward.durationMs === 5000 && ward.charges === 3).toBe(true);
  });

  it("emits open, plan, charge, aim and strike on the lab's ticks and ends after the third blast", () => {
    const { world, aegis } = setup();
    const t0 = world.tick;
    cast(world);
    expect(world.wards.list.length).toBe(1);
    run(world, 800);
    const ticks = (stage: string) => aegis(stage).map((e) => e.tick - t0);
    expect(ticks("aegis-open")).toEqual([0]);
    expect(ticks("aegis-plan")).toEqual([216, 516]);
    expect(ticks("aegis-charge")).toEqual([60, 360, 660]);
    expect(ticks("aegis-aim")).toEqual([162, 462, 762]);
    expect(ticks("aegis-strike")).toEqual([192, 492, 792]);
    expect(aegis("aegis-strike").map((e) => e.radiusM)).toEqual([8.5, 8.5, 11]);
    expect(world.skills.aegis).toEqual([]);
    // No foes: each sword lands on its default bearing, 11 m away.
    expect(aegis("aegis-strike").map(metres)).toEqual([[-4.68, -9.95], [4.68, -9.95], [0, -11]]);
  });

  it("aims at the densest cluster 8–16 m away, near 11 m, and away from earlier blasts", () => {
    const { world, aegis } = setup();
    tough(world, 0, -5); tough(world, 0.5, -5); tough(world, -0.5, -5); // too near
    tough(world, 0, -18); tough(world, 0.5, -18); tough(world, 1, -18); // too far
    for (const dx of [0, 1, 2]) tough(world, 9 + dx, -6);
    tough(world, -7, -9);
    cast(world);
    expect(metres(aegis("aegis-open")[0]!)).toEqual([9, -6]);
    run(world, 300);
    // Sword 1 plans after the first blast: the same pack is fined 3 points, the lone foe wins.
    expect(metres(aegis("aegis-plan")[0]!)).toEqual([-7, -9]);
  });

  it("re-aims at the live foes within 3 m and stays 8.5 m from the hero", () => {
    const { world, aegis } = setup();
    const a = tough(world, 10, 0);
    cast(world);
    run(world, 150);
    a.x = 9 * M; a.z = 2 * M;
    tough(world, 11, 2);
    run(world, 20);
    expect(metres(aegis("aegis-aim")[0]!)).toEqual([10, 2]);
    // A foe that walked in close: the shot still lands 8.5 m out.
    const { world: w2, aegis: a2 } = setup();
    const b = tough(w2, 0, -10);
    cast(w2);
    run(w2, 150);
    b.z = -7.5 * M;
    run(w2, 20);
    expect(metres(a2("aegis-aim")[0]!)).toEqual([0, -8.5]);
  });

  it("deals 0.6 / 0.6 / 1.0 W at the centre, 48 % at the ring's edge, nothing outside, under one 4 W cap", () => {
    const { world, aegis } = setup();
    const centre = tough(world, 0, -11);
    const edge = tough(world, 8.4, -11);
    const out = tough(world, 0, -20);
    cast(world);
    run(world, 200);
    const element = speciesDef(centre.species).element;
    expect(1e8 - centre.hp).toBe(scaleHit(world, 0, wHpOf(world, 60), "ok", "slot3", element));
    const edgeHp = 1e8 - edge.hp;
    // 1 − 0.52 × 8.4 / 8.5 = 0.486, within the integer rounding of a 49 HP hit.
    expect(edgeHp / (1e8 - centre.hp)).toBeCloseTo(0.486, 1);
    expect(out.hp).toBe(1e8);
    expect(world.shares.typedBySlot[3]).toBe((1e8 - centre.hp) + edgeHp);
    expect(aegis("aegis-strike")[0]!.count).toBe(2);
    expect(aegis("aegis-hit").length).toBe(2);
    // The cap holds over all three blasts of one cast.
    const { world: w2 } = setup();
    for (let i = 0; i < 40; i += 1) tough(w2, (i % 8) - 3.5, -11 - Math.floor(i / 8));
    const state = cast(w2);
    run(w2, 800);
    expect(state.dealt).toBeLessThanOrEqual(wHpOf(w2, def.capW100));
    expect(state.dealt).toBeGreaterThan(wHpOf(w2, def.capW100) - wHpOf(w2, 100));
    expect(w2.shares.typedBySlot[3]).toBe(state.dealt);
  });

  it("survival: throws foes 3.7 m × power (the last blast 4.6 m), tosses the near ones, follows the hero", () => {
    const { world, aegis } = setup("survival");
    const near = tough(world, 0, -12, 1e8, "thach-thu");
    const far = tough(world, 6, -11, 1e8, "thach-thu");
    cast(world);
    run(world, 200);
    const hits = aegis("aegis-hit");
    const hitNear = hits.find((e) => e.aegis!.beast!.serial === near.serial)!;
    const hitFar = hits.find((e) => e.aegis!.beast!.serial === far.serial)!;
    expect(hitNear.aegis!.follow).toBe(true);
    expect(hitNear.aegis!.lift).toBe(true);
    expect(hitFar.aegis!.lift).toBeUndefined();
    // Generals and bosses are thrown but never tossed.
    expect(aegisDef().liftMm).toBe(4500);
    expect(hitNear.aegis!.pushMm).toBe(mulDiv(3700, hitNear.aegis!.powerPm!, 1000));
    expect(Math.hypot(near.x / M - hitNear.x, near.z / M - hitNear.z)).toBeGreaterThan(1);
    // The hero walks: sword 1 plans from where the hero stands now.
    world.heroes![0]!.x = 40 * M;
    run(world, 30);
    expect(metres(aegis("aegis-plan")[0]!)).toEqual([44.69, -9.95]);
  });

  it("a recast, a fall or the match's end drops the swords not yet shot; one in flight still lands", () => {
    const { world, aegis } = setup();
    const first = cast(world);
    run(world, 185); // sword 0 left at 180, lands at 192
    cast(world);
    expect(aegis("aegis-cancel").map((e) => e.aegis!.k)).toEqual([1]);
    expect(first.limit).toBe(1);
    run(world, 10);
    expect(aegis("aegis-strike").filter((e) => e.aegis!.castId === first.id).length).toBe(1);
    // The seat falls before sword 0 leaves.
    const { world: w2, aegis: a2 } = setup();
    cast(w2);
    run(w2, 100);
    w2.seats[0]!.downUntil = w2.tick + 600;
    run(w2, 700);
    expect(a2("aegis-cancel").map((e) => e.aegis!.k)).toEqual([0]);
    expect(a2("aegis-strike")).toEqual([]);
    // The match ends.
    const { world: w3, aegis: a3 } = setup();
    cast(w3);
    run(w3, 400);
    cancelAegis(w3);
    expect(a3("aegis-cancel").map((e) => e.aegis!.k)).toEqual([1]);
    expect(w3.skills.aegis).toEqual([]);
  });

  it("keeps the world's hashed state integer", () => {
    const { world } = setup("survival");
    for (let i = 0; i < 12; i += 1) tough(world, (i % 4) * 1.3 - 2, -10 - Math.floor(i / 4) * 1.1, 5000);
    cast(world, "good");
    run(world, 800);
    expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]);
  });
});
