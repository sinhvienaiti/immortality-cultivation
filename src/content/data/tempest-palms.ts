/** Thousand Tempest Palms r6. The hero at (0, 3) faces the court at (0, -5). */
import { BLOWS, COURT_Z, END, FIRST, HIT, PAIR_X, PRESS, WAVE } from "./tempest-palms-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const TEMPEST_PALMS_SCALE = 1.3;
const mm = (metres: number) => Math.round(metres * (1000 * TEMPEST_PALMS_SCALE)) + 0;
const centre = mm(3 - COURT_Z);
const barrage = BLOWS.map(({ tick, x, z, size, great }, i): ForgeStrike => ({
  tick, once: 1 + Math.floor(i / 7), acrossMm: mm(x), alongMm: mm(COURT_Z - z), radiusMm: mm(size * .58),
  w100: great ? 60 : 40, capW100: great ? 240 : 160, pushMm: great ? 1350 : 900,
}));

// The two hands share a hit. The wave reaches only foes missed at contact.
const pair = [-PAIR_X, PAIR_X].map(x => ({ acrossMm: mm(x), alongMm: 0, radiusMm: mm(15.8) }));
const spots = pair.map(({ acrossMm, alongMm, radiusMm }) => ({ acrossMm, alongMm, halfMm: radiusMm }));

export const TEMPEST_PALMS: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "van-phong-van", name: "Thousand Tempest Palms", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: centre, maxMm: centre, clusterMm: mm(15), releaseTick: FIRST, endTick: END,
    survivalDamagePm: 700, bossCapW100: 320, posture: 40,
    strikes: [
      ...barrage,
      ...pair.map((disc): ForgeStrike => ({
        ...disc, tick: HIT, once: 4, great: true, pin: PRESS, w100: 120, capW100: 480, pushMm: 0,
      })),
      { tick: WAVE, once: 4, acrossMm: 0, alongMm: 0, spots, innerMm: 0, radiusMm: mm(22 - 15.8),
        w100: 60, capW100: 240, pushMm: 3000 },
      ...pair.map((disc): ForgeStrike => ({
        ...disc, tick: PRESS, once: 5, w100: 40, capW100: 160, pushMm: 1800,
      })),
    ],
  },
};
