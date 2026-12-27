/** The law of Meteor Fall: blows on the film's own ticks and places (meteor-clock.ts). Damage: a first proposal, scripts/balance/forge-measure.ts. */
import { METEOR, tickOf } from "./meteor-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

/** Size of the picture and of every radius and place beside the lab's film: the game's eye stands further off, at 1.3 it looks as the owner saw it. */
export const METEOR_SCALE = 1.3;
const mm = (metres: number): number => Math.round(metres * METEOR_SCALE * 1000);
/** `right` of and `ahead` of the cast's middle, in the film's metres. */
const blow = (at: number, radius: number, w100: number, capW100: number, pushMm: number, right = 0, ahead = 0, great?: true): ForgeStrike =>
  ({ tick: tickOf(at), alongMm: mm(ahead), acrossMm: mm(right), radiusMm: mm(radius), w100, capW100, pushMm, ...(great ? { great } : {}) });

export const METEOR_FALL: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "thien-thach", name: "Meteor Fall", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: mm(METEOR.ahead), maxMm: mm(METEOR.ahead), clusterMm: 14_000, releaseTick: tickOf(METEOR.beats[3]), endTick: tickOf(METEOR.end), survivalDamagePm: 1360, bossCapW100: 320, posture: 40,
    strikes: [
      ...METEOR.beats.map((at, i) => blow(at, METEOR.reach[i]!, 6, 24, 700 + 300 * i, METEOR.hand.right, METEOR.hand.ahead - METEOR.ahead)),
      ...METEOR.falls.map((at, i) => blow(at, METEOR.blasts[i]!, 18 + 4 * i, 60 + 14 * i, 1200 + 260 * i, METEOR.places[i]![0], -METEOR.places[i]![1])),
      blow(METEOR.hit, 12, 170, 640, 4200, 0, 0, true),
      ...METEOR.pulses.map((after) => blow(METEOR.hit + after, 9, 12, 45, 0)),
    ],
  },
};
