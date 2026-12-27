/**
 * The skills the owner approved on 23/12/2026 whose picture is a lab module run as it is (view/skills/forge): ticks and sizes are
 * those of the films. Damage was set beside the older slot skills with
 * scripts/balance/forge-measure.ts (docs/work/tasks/ghep-8-chieu.md).
 */
import * as dragon from "./dragon-clock";
import { BREACH_TICK, END_TICK, filmSeed, whaleBlows } from "./sky-whale-clock";
import type { ForgeStrike, ForgeEffect, MirrorEffect, SkillDef } from "../types";
import { SCHOOL_KIEM } from "./school-kiem";

type ForgeDef = Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect };

/** Sword Command v7: five swords are fed in 1.85 s, four stakes 5 ticks apart, then the great one 3.4 s after the word. */
export const BLADEFALL: ForgeDef = {
  id: "ngu-kiem-giang", school: "kiem", slot: 4, name: "Bladefall", cooldownMs: 11_000, castStyle: "ground",
  effect: {
    kind: "forge", minMm: 11_000, maxMm: 14_500, clusterMm: 6000, releaseTick: 111, endTick: 501, survivalDamagePm: 3000, bossCapW100: 120, posture: 20,
    strikes: [
      { tick: 152, alongMm: 3300, acrossMm: -5500, radiusMm: 3200, w100: 25, capW100: 60, pushMm: 1400 },
      { tick: 157, alongMm: 3300, acrossMm: 5500, radiusMm: 3200, w100: 25, capW100: 60, pushMm: 1400 },
      { tick: 162, alongMm: -3600, acrossMm: -4600, radiusMm: 3200, w100: 25, capW100: 60, pushMm: 1400 },
      { tick: 167, alongMm: -3600, acrossMm: 4600, radiusMm: 3200, w100: 25, capW100: 60, pushMm: 1400 },
      { tick: 205, alongMm: 0, acrossMm: 0, radiusMm: 11_000, w100: 90, capW100: 300, pushMm: 4400, great: true },
    ],
  },
};

/** Flying Sword r6: a great sword goes up, comes down where it aimed, bursts into eighteen; they weave through the crowd, stake themselves and answer together. */
export const SWORDFLOCK: ForgeDef = {
  id: "phi-kiem-tran", school: "kiem", slot: 4, name: "Sword Flock", cooldownMs: 14_000, castStyle: "ground",
  effect: {
    kind: "forge", minMm: 11_000, maxMm: 14_500, clusterMm: 6000, releaseTick: 108, endTick: 660, survivalDamagePm: 2600, bossCapW100: 140, posture: 20,
    strikes: [
      { tick: 238, alongMm: 0, acrossMm: 0, radiusMm: 10_000, w100: 60, capW100: 200, pushMm: 3000 },
      ...[270, 296, 322, 348, 374, 400, 426].map((tick) => ({ tick, alongMm: 0, acrossMm: 0, radiusMm: 9000, w100: 8, capW100: 24, pushMm: 0 })),
      { tick: 546, alongMm: 0, acrossMm: 0, radiusMm: 11_000, w100: 80, capW100: 260, pushMm: 3600, great: true },
      { tick: 582, alongMm: 0, acrossMm: 0, radiusMm: 6000, w100: 40, capW100: 100, pushMm: 2400 },
    ],
  },
};

/** Cloudpiercer r3: the sword swells over two seconds and falls edge first along fourteen metres; the ground parts on both sides. */
export const SKYCLEAVE: ForgeDef = {
  id: "nhat-tuyen-khai-son", school: "kiem", slot: 2, name: "Skycleaver", cooldownMs: 9000, castStyle: "ground",
  effect: {
    kind: "forge", minMm: 7000, maxMm: 7000, clusterMm: 5000, releaseTick: 117, endTick: 426, survivalDamagePm: 2400, bossCapW100: 320, posture: 20,
    strikes: [
      { tick: 126, alongMm: 0, acrossMm: 0, radiusMm: 1800, lengthMm: 14_500, w100: 320, capW100: 640, pushMm: 5200, great: true },
      { tick: 135, alongMm: 0, acrossMm: 0, radiusMm: 4600, lengthMm: 14_500, w100: 40, capW100: 160, pushMm: 2200 },
    ],
  },
};

/** Crescent Barrage x1: the six sweeps of w1; before the sixth a moon grows on the hand in three swells, so it leaves .75 s later. */
const W1 = SCHOOL_KIEM.find((skill) => skill.id === "nguyet-nhan-lien-hoan")!;
export const FULLMOON: SkillDef = {
  ...W1, id: "nguyet-nhan-man-nguyet", name: "Full Moon Barrage",
  effect: W1.effect.kind === "crescent-barrage" ? { ...W1.effect, launchTicks: [51, 102, 153, 204, 255, 351] } : W1.effect,
};

/** Celestial Sword Rain with the star ending: eighty swords over three seconds, then the great one falls and a galaxy unfolds from it. */
export const STARFALL: ForgeDef = {
  id: "thien-ha-tinh-ha", school: "kiem", slot: 5, name: "Starfall Sword Rain", cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", minMm: 9000, maxMm: 14_000, clusterMm: 11_000, releaseTick: 60, endTick: 576, survivalDamagePm: 2000, bossCapW100: 300, posture: 40,
    strikes: [
      ...Array.from({ length: 10 }, (_, k) => ({ tick: 126 + 14 * k, alongMm: 0, acrossMm: 0, radiusMm: 12_500, w100: 10, capW100: 42, pushMm: 700 })),
      { tick: 375, alongMm: 0, acrossMm: 0, radiusMm: 12_000, w100: 170, capW100: 640, pushMm: 5000, great: true },
    ],
  },
};

/** Mirror Selves (owner 23/12/2026: "phân thân dùng y hệt theo"): three selves of light cast what he casts for twelve seconds, each for half. */
export const MIRROR: Omit<SkillDef, "effect"> & { readonly effect: MirrorEffect } = {
  id: "phan-than", school: "kiem", slot: 3, name: "Mirror Selves", cooldownMs: 35_000, castStyle: "short",
  effect: { kind: "mirror", arriveTick: 110, untilTick: 830, damagePm: 500,
    selves: [{ xMm: -11_500, zMm: -1200, delay: 7 }, { xMm: 11_500, zMm: -1200, delay: 13 }, { xMm: 0, zMm: -7000, delay: 19 }] },
};

function coiling(id: string, name: string, pushMm: number, survivalDamagePm = 2200): ForgeDef {
  return {
    id, name, school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
    effect: {
      kind: "forge", minMm: 7000, maxMm: 9000, clusterMm: 10_000, releaseTick: dragon.tick(dragon.GO), endTick: dragon.tick(dragon.END),
      survivalDamagePm, bossCapW100: 320, posture: 40,
      strikes: [
        ...dragon.turns.map(tick => ({ tick, alongMm: 0, acrossMm: 0, radiusMm: dragon.RING * 1000, w100: 18, capW100: 75, pushMm: 0 })),
        { tick: dragon.tick(dragon.HIT), alongMm: 0, acrossMm: 0, radiusMm: dragon.BLAST * 1000, w100: 240, capW100: 800, pushMm, great: true },
      ],
    },
  };
}
export const EMBER = coiling("hoa-long", "Ember Dragon", 3400);
export const THUNDER = coiling("loi-long", "Thunder Dragon", 1800, 1800);
export const TIDE = coiling("thuy-long", "Tide Dragon", 2400, 1800);
export const VENOM = coiling("doc-long", "Venom Dragon", 3000, 1900);
export const STONE = coiling("tho-long", "Stone Dragon", 5000, 3000);

// The film is aligned with the field axes. Offsets are relative to the great blow.
export function whaleStrikes(castId: number): ForgeStrike[] {
  const blows = whaleBlows(filmSeed(castId));
  return blows.map(({ tick, reach, x, z, lane }): ForgeStrike => ({
    tick, radiusMm: reach * 1000, acrossMm: Math.round(x * 1000), alongMm: Math.round((blows[0]!.z - z) * 1000),
    ...(lane ? { w100: 0, capW100: 0, pushMm: 1600 } : { w100: 310, capW100: 1000, pushMm: 2400, great: true }),
  }));
}
export const WHALE: ForgeDef = {
  id: "phi-kinh", name: "Sky Whale", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", minMm: 2100, maxMm: 2100, clusterMm: 14_000, releaseTick: BREACH_TICK, endTick: END_TICK,
    survivalDamagePm: 2200, bossCapW100: 310, posture: 40, strikes: whaleStrikes(0),
  },
};
