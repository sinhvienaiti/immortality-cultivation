/** Tidebreaker, round 19. The breakers, current and outgoing surf share the blade's centre. */
import { AFTER, CALL, END, GO, HIT, MEETS, TURN, tickOf } from "./water-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const WATER_SCALE = 1.3;
const mm = (metres: number): number => Math.round(metres * WATER_SCALE * 1000);
const stab = mm(7.3 - 1.8); // water-sword.ts:102, AHEAD minus the offset towards the caster.
const blow = (at: number, radius: number, w100: number, capW100: number, motion: Partial<Pick<ForgeStrike, "pushMm" | "pullMm" | "great">> = {}): ForgeStrike =>
  ({ tick: tickOf(at), alongMm: 0, acrossMm: 0, radiusMm: mm(radius), w100, capW100, pushMm: 0, ...motion });

export const TIDEBREAKER: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "kiem-thuy", name: "Tidebreaker", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: stab, maxMm: stab, clusterMm: mm(27), releaseTick: tickOf(GO), endTick: tickOf(END),
    survivalDamagePm: 1200, bossCapW100: 320, posture: 40,
    strikes: [
      blow(MEETS, 24, 12, 45),
      // Every other pulse of foes()'s .20 s current, starting at CALL + .10.
      blow(CALL + .10, 20, 12, 45, { pullMm: 600 }),
      blow(CALL + .50, 20, 12, 45, { pullMm: 900 }),
      blow(CALL + .90, 20, 12, 45, { pullMm: 1100 }),
      blow(HIT, 15, 170, 640, { great: true, pushMm: 3400 }),
      blow(TURN + .24, 27, 60, 220, { pushMm: 5000 }),
      blow(AFTER[0] + .50, 25, 12, 45, { pushMm: 900 }),
      blow(AFTER[1] + .50, 17, 8, 32, { pushMm: 600 }),
    ],
  },
};
