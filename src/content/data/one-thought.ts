/** One Thought r5. The hero at (0, 3) faces north. MARK is east of the cast centre. */
import { BURST, CUTS, DRAW, END, MARK } from "./one-thought-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const ONE_THOUGHT_SCALE = 1.3;
const mm = (m: number) => Math.round(m * (1000 * ONE_THOUGHT_SCALE)) + 0;
const centre = mm(3 - MARK.z);
const mark = { acrossMm: mm(MARK.x), alongMm: 0 };

// One wound even at a crossing. Do not share that hit with the thrust or wave.
const cuts = CUTS.flatMap(({ dx, dz, points }) => points.map(([x, z]): ForgeStrike => ({
  tick: BURST, once: 1, aside: { dx, dz }, acrossMm: mm(x), alongMm: mm(MARK.z - z),
  radiusMm: mm(1.6), w100: 60, capW100: 220, pushMm: 1500,
})));

const bands = [[0, 8, 90, 340], [8, 15, 70, 260], [15, 22, 50, 190]] as const;
const waves = bands.map(([inner, outer, w100, capW100]): ForgeStrike => ({
  ...mark, tick: BURST + Math.round(((inner + outer) / 2 - 3) / 1.7),
  innerMm: mm(inner), radiusMm: mm(outer), w100, capW100, pushMm: 1500,
}));

export const ONE_THOUGHT: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "nhat-niem", name: "One Thought", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: centre, maxMm: centre, clusterMm: mm(15), releaseTick: DRAW, endTick: END,
    survivalDamagePm: 1100, bossCapW100: 320, posture: 40,
    strikes: [
      // The open arena spans 162 × 107 m. Include the offset from the caster even at opposite corners.
      { tick: DRAW, acrossMm: 0, alongMm: 0, radiusMm: 210_000, w100: 0, capW100: 0, pushMm: 0, pin: BURST },
      ...cuts,
      { ...mark, tick: BURST, radiusMm: mm(5), w100: 170, capW100: 640, pushMm: 4200, great: true },
      ...waves,
    ],
  },
};
