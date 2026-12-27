/** Fire Sea, round 10. The court stays where the caster raised the fireball. */
import { BREAK, BURNS, END, HIT, LANDS, RELEASE, SWELLS, tickOf } from "./fire-sea-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const FIRE_SEA_SCALE = 1.3;
const mm = (metres: number): number => Math.round(metres * FIRE_SEA_SCALE * 1000);
const centre = mm(6.5);
// fire-sea-storm.ts:197 snaps FOOT (0, -1) to the nearest paving joint. Freeze that point for the sim.
const mouth = { acrossMm: mm(-.309936), alongMm: mm(.9728015) };
const blow = (at: number, radius: number, w100: number, capW100: number, pushMm = 0, extra: Partial<Pick<ForgeStrike, "great" | "alongMm" | "acrossMm">> = {}): ForgeStrike =>
  ({ tick: tickOf(at), alongMm: 0, acrossMm: 0, radiusMm: mm(radius), w100, capW100, pushMm, ...extra });

export const FIRE_SEA: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "hoa-hai", name: "Fire Sea", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: centre, maxMm: centre, clusterMm: mm(15), releaseTick: tickOf(RELEASE), endTick: tickOf(END),
    survivalDamagePm: 1350, bossCapW100: 320, posture: 40,
    strikes: [
      blow(SWELLS[0], 6.4, 12, 45, 400),
      blow(SWELLS[1], 9.6, 12, 45, 500),
      blow(SWELLS[2], 13.4, 12, 45, 600),
      blow(HIT, 15, 170, 640, 4200, { great: true }),
      ...BURNS.map(at => blow(at, 13.2, 12, 45)),
      blow(BREAK, 9, 60, 220, 1500, mouth),
      ...LANDS.map(at => blow(at, 13.4, 12, 45)),
    ],
  },
};
