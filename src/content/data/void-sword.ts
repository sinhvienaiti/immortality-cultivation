/** The law of Void Sword: blows on the film's own ticks and places (void-clock.ts). Damage: a first proposal, scripts/balance/forge-measure.ts. */
import { AXIS, BLAST, ENDS, FOLDS, HELD, REACHES, STEPS_IN, tickOf } from "./void-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

/** Size of the picture and of every radius and place beside the lab's film. */
export const VOID_SCALE = 1.3;
const mm = (metres: number): number => Math.round(metres * VOID_SCALE * 1000);
const blow = (story: number, radius: number, w100: number, capW100: number, more: Partial<ForgeStrike> = {}): ForgeStrike =>
  ({ tick: tickOf(story), alongMm: 0, acrossMm: 0, radiusMm: mm(radius), w100, capW100, pushMm: 0, ...more });
/** On the wound, `u` metres along the sword's line from the stab. */
const wound = (after: number, u: number): ForgeStrike => blow(BLAST + after, 4.5, 12, 45, { alongMm: mm(-u * AXIS.dz), acrossMm: mm(u * AXIS.dx) });

export const VOID_SWORD: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "kiem-khong", name: "Void Sword", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: mm(REACHES), maxMm: mm(REACHES), clusterMm: 14_000, releaseTick: tickOf(0), endTick: tickOf(BLAST + ENDS), survivalDamagePm: 1165, bossCapW100: 320, posture: 40,
    strikes: [
      // The stab drives the court down and throws what stands on it.
      blow(0, 11, 60, 220, { pushMm: 1500 }),
      // The hole: always harder, always nearer to its mouth.
      ...[.45, .85, 1.25, 1.6].map((at, i) => blow(at, 13, 8, 32, { pullMm: 900 + 250 * i })), blow(FOLDS, 14, 14, 55, { pullMm: 2200 }), blow((FOLDS + HELD) / 2, 14, 14, 55, { pullMm: 2200 }),
      blow(BLAST, 14, 170, 640, { pushMm: 4200, great: true }),
      // The wound burns while it closes.
      wound(STEPS_IN[0], 0), wound(STEPS_IN[2], 5), wound(STEPS_IN[4], 0),
    ],
  },
};
