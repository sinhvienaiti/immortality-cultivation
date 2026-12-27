/** Earthsplitter, round 11. All distances follow the film, scaled from the caster. */
import { BEATS, BURST, END, FLOW, GO, HEAVE, HIT, SLAM, SPLASH, tickOf } from "./earth-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const EARTH_SCALE = 1.3;
const mm = (metres: number): number => Math.round(metres * EARTH_SCALE * 1000);
// earth-sword.ts:79 (T, C, P), :36 (REACH) and :254 (the closing rock).
const stab = mm(8.1), pit = mm(9.2), REACH = 14.4;
export const EARTH_DOME = {
  tick: tickOf(SLAM), holdTicks: tickOf(BURST) - tickOf(SLAM),
  alongMm: mm(10) - stab, acrossMm: 0, radiusMm: mm(12),
} as const;

const blow = (at: number, centre: number, radius: number, w100: number, capW100: number, pushMm = 0, great?: true): ForgeStrike =>
  ({ tick: tickOf(at), alongMm: centre - stab, acrossMm: 0, radiusMm: mm(radius), w100, capW100, pushMm, ...(great ? { great } : {}) });

export const EARTHSPLITTER: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "kiem-tho", name: "Earthsplitter", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: stab, maxMm: stab, clusterMm: mm(REACH), releaseTick: tickOf(GO), endTick: tickOf(END),
    survivalDamagePm: 1200, bossCapW100: 320, posture: 40,
    strikes: [
      // Slabs rise in widening waves (earth-cracks.ts:36).
      blow(BEATS[0], stab, 7.2, 12, 45, 400),
      blow(BEATS[1], stab, 10.8, 12, 45, 500),
      blow(BEATS[2], stab, 17, 12, 45, 600),
      blow(HIT, stab, 5, 60, 220, 1500),
      blow(BURST, pit, REACH, 170, 640, 4200, true),
      // The flow spreads from the lip before the final jet (earth-sword.ts:256).
      blow(SPLASH, pit, 8, 12, 45),
      blow(FLOW, pit, 11, 12, 45),
      blow(HEAVE, pit, 7.5, 60, 220),
    ],
  },
};
