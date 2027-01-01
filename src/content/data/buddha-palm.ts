import type { ForgeEffect, SkillDef } from "../types";

// r17, 60 Hz. After the rest (431..551), low26 finishes its last press
// at k = 20.6. Sutra's clock crosses it between ticks 559 and 560.
export const TOUCH = 364, PRESS = 560, END = 846;
const disc = { acrossMm: 0, alongMm: 0, radiusMm: 26_000 };

export const BUDDHA_PALM: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "nhu-lai", name: "Buddha Palm", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: 0, maxMm: 0, clusterMm: disc.radiusMm, releaseTick: 22, endTick: END,
    pressure: { radiusMm: disc.radiusMm, touch: TOUCH, press: PRESS, slowPct: 50 },
    survivalDamagePm: 1100, bossCapW100: 320, posture: 50,
    strikes: [
      { ...disc, tick: TOUCH, once: 1, great: true, w100: 180, capW100: 720, pushMm: 4200 },
      { ...disc, tick: TOUCH, once: 1, innerMm: disc.radiusMm, radiusMm: 32_000, w100: 30, capW100: 120, pushMm: 0 },
      { ...disc, tick: PRESS, once: 2, w100: 90, capW100: 360, pushMm: 0 },
    ],
  },
};
