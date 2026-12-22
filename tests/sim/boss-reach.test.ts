/** xa50: real integer sim, boss pursuit/relocation, default targeting and expanded footprint edges. */
import { describe, expect, it } from "vitest";
import { BOSSES } from "../../src/content/data/boss";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { SURVIVAL } from "../../src/content/rules";
import { stepBeasts } from "../../src/sim/beasts";
import { stepBoss } from "../../src/sim/boss";
import { placeBossNearHero, stepBossBurrow } from "../../src/sim/boss-approach";
import { dist, mToU, mmToU, msToTicks } from "../../src/sim/fixed";
import { HASH_SKIP, hashedFloats, hashWorldHex } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, at, castOf, makeWorld } from "./combat-fixture";

function setup() {
  const fx = makeWorld({ mode: "survival", realm: 0 });
  Object.assign(fx.world.heroes![0]!, at(0, 0));
  return fx;
}
function through(world: ReturnType<typeof setup>["world"], tick: number) {
  for (; world.tick <= tick; world.tick++) stepSkills(world);
}
const healthy = <T extends { hp: number; hpMax: number }>(beast: T): T => { beast.hp = beast.hpMax = 100000; return beast; };

describe("xa50 boss approach", () => {
  it("Taotie waits for its opening attack, moves at the data speed, stops at 12 m and follows a moving hero", () => {
    const { world } = setup(), hero = world.heroes![0]!;
    const boss = healthy(addBeast(world, "taotie", { z: -20 }));
    stepBoss(world);
    boss.x = 0; boss.z = mToU(-20);
    stepBeasts(world); expect(boss.z).toBe(mToU(-20));
    world.boss.strikes = 1;
    boss.telegraph = 42; stepBeasts(world); expect(boss.z).toBe(mToU(-20));
    boss.telegraph = -1;
    const rule = BOSSES.taotie.bossAct!.approach!;
    stepBeasts(world); expect(boss.z - mToU(-20)).toBe(rule.speedMmPerS);
    for (let k = 0; k < 1000; k++) { world.tick++; stepBeasts(world); }
    expect(dist(boss.x, boss.z, hero.x, hero.z)).toBeLessThanOrEqual(mmToU(rule.maxMm));
    expect(dist(boss.x, boss.z, hero.x, hero.z)).toBeGreaterThanOrEqual(mmToU(rule.minMm));
    hero.z = mToU(4);
    const z = boss.z; stepBeasts(world); expect(boss.z).toBeGreaterThan(z);
  });
  it("Xiangliu starts at 12 m; crossing 20 m sinks at the old pit and relocates only while hidden", () => {
    const { world } = setup(), hero = world.heroes![0]!;
    const boss = healthy(addBeast(world, "tuong-lieu", { z: -20 }));
    stepBoss(world);
    expect(dist(boss.x, boss.z, hero.x, hero.z)).toBe(mToU(12));
    const act = BOSSES["tuong-lieu"].bossAct!;
    hero.z = mToU(10); world.tick = boss.attackAt;
    const oldZ = boss.z;
    expect(stepBossBurrow(world, boss, act)).toBe(true);
    const burrow = world.boss.burrow!;
    world.tick = burrow.moveTick - 1; stepBossBurrow(world, boss, act); expect(boss.z).toBe(oldZ);
    world.tick++; stepBossBurrow(world, boss, act);
    expect(world.boss.burrow!.moved).toBe(true);
    expect(dist(boss.x, boss.z, hero.x, hero.z)).toBe(mToU(12));
    expect(boss.attackAt).toBe(burrow.endTick);
    world.tick = burrow.endTick; expect(stepBossBurrow(world, boss, act)).toBe(true);
    expect(world.boss.burrow).toBeUndefined();
    expect(act.spit!.travelMs).toBe(1000);
  });
  it("pursuit and relocation reproduce hashes and contain integer state", () => {
    const a = setup().world, b = setup().world;
    for (const world of [a, b]) {
      const boss = healthy(addBeast(world, "tuong-lieu"));
      stepBoss(world); world.tick = msToTicks(4000); world.heroes![0]!.z = mToU(15);
      stepBossBurrow(world, boss, BOSSES["tuong-lieu"].bossAct!);
      world.tick = world.boss.burrow!.moveTick;
      stepBossBurrow(world, boss, BOSSES["tuong-lieu"].bossAct!);
      placeBossNearHero(world, boss, 12000);
    }
    expect(hashWorldHex(a)).toBe(hashWorldHex(b));
    expect(hashedFloats(a, HASH_SKIP)).toEqual([]);
  });
});

describe("xa50 hero target and footprints", () => {
  it.each([1, 2, 4, 5] as const)("slot %s prefers the boss in range; only Swordfall prioritizes it over explicit aim", slot => {
    for (const explicit of [false, true]) {
      const { world } = setup(); world.seats[0]!.chanNguyenPm = 100000;
      healthy(addBeast(world, "tuong-lieu", { x: 0, z: -12 }));
      for (let k = 0; k < 8; k++) {
        const crowd = healthy(addBeast(world, "nham-vien", { x: -4, z: -1 }));
        world.seats[0]!.softTarget = { slot: crowd.slot, serial: crowd.serial };
      }
      expect(resolveCast(world, castOf(world, slot, { aim: explicit ? at(-4, -1) : null }))).toBe(true);
      const strike = world.skills.strikes[0]!;
      expect(Math.sign(strike.to.x)).toBe(explicit && slot !== 4 ? -1 : 0);
      expect(strike.to.z).toBeLessThan(0);
    }
  });
  it("the ice meteor rain centres on a nearby boss, including behind the caster; no 40 m reach is added", () => {
    for (const z of [-12, 12]) {
      const { world, of } = setup(); world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: "frost-lance" };
      const boss = healthy(addBeast(world, "tuong-lieu", { z }));
      expect(resolveCast(world, castOf(world, 4))).toBe(true);
      const frost = world.skills.frostLances![0]!;
      expect(frost.at).toEqual({ x: boss.x, z: boss.z });
      // Final sizes: the lab's 3.1 m and 16 m never pass through heroArea.
      const charge = of("skill-fx").find(e => e.stage === "frost-charge")!.frost!;
      expect(charge.stage === "frost-charge" && charge.strikes.map(s => s.radiusMm)).toEqual(Array.from({ length: 41 }, (_, k) => k === 5 ? 16000 : 3100));
    }
    const { world } = setup(); healthy(addBeast(world, "tuong-lieu", { z: -30 }));
    expect(resolveCast(world, castOf(world, 2))).toBe(false);
  });
  it("preserves an explicit Frost aim behind the hero and accepts ultimate victims in the expanded 6–9 m annulus", () => {
    const frost = setup().world; Object.assign(frost, { arena: "open" }); frost.seats[0]!.loadout = { ...frost.seats[0]!.loadout, slot4: "frost-lance" };
    healthy(addBeast(frost, "tuong-lieu", { z: 12 }));
    expect(resolveCast(frost, castOf(frost, 4, { aim: at(0, 12) }))).toBe(true);
    expect(frost.skills.frostLances![0]!.at).toEqual(at(0, 12));
    const ultimate = setup().world; ultimate.seats[0]!.chanNguyenPm = 100000;
    healthy(addBeast(ultimate, "nham-vien", { x: 7, z: -10 }));
    expect(resolveCast(ultimate, castOf(ultimate, 5, { aim: at(0, -10) }))).toBe(true);
  });
  it("Sword Command splashes at exactly 2.8 m, excludes the next sim unit, and never double-hits line victims", () => {
    const { world, of } = setup();
    healthy(addBeast(world, "tuong-lieu", { z: -12 }));
    const inside = healthy(addBeast(world, "nham-vien", { x: 2.8, z: -12 }));
    const outside = healthy(addBeast(world, "nham-vien", { x: 2.8 + 1 / 60000, z: -12 }));
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    through(world, 15);
    expect(inside.hp).toBeLessThan(inside.hpMax); expect(outside.hp).toBe(outside.hpMax);
    const bossHits = of("hit").filter(e => e.beast.slot === 0);
    expect(bossHits).toHaveLength(1);
    expect(of("skill-fx").find(e => e.stage === "splash")?.radiusM).toBe(2.8);
  });
  it("Cloudpiercer width and Swordfall/Celestial radii use the same sim and event footprints", () => {
    for (const slot of [2, 4, 5] as const) {
      const { world, of } = setup(); world.seats[0]!.chanNguyenPm = 100000;
      healthy(addBeast(world, "tuong-lieu", { z: -12 }));
      const radius = slot === 2 ? 0.9 : slot === 4 ? 7 : 16.5;
      const inside = healthy(addBeast(world, "nham-vien", { x: radius, z: -12 }));
      const outside = healthy(addBeast(world, "nham-vien", { x: radius + 1 / 60000, z: -12 }));
      expect(resolveCast(world, castOf(world, slot))).toBe(true);
      through(world, slot === 5 ? 30 : slot === 4 ? 96 : 72);
      expect(inside.hp, String(slot)).toBeLessThan(inside.hpMax); expect(outside.hp, String(slot)).toBe(outside.hpMax);
      const fx = of("skill-fx").find(e => e.stage === (slot === 2 ? "line" : slot === 4 ? "zone-open" : "ultimate"))!;
      expect(slot === 2 ? fx.widthM! / 2 : fx.radiusM).toBe(radius);
    }
    expect(SURVIVAL.heroAreaPm).toBe(1500);
    expect(kiemSkill(4).effect).toMatchObject({ radiusMm: 7000 });
    expect(FROST_LANCE.effect).toMatchObject({ rainRadiusMm: 3100, finishRadiusMm: 16000 });
  });
});
