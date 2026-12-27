/** Heaven Bell, round 15: a ward of one minute that breaks only at its end. The siege is part of the film, never an attack on the player. */
import { BURST_AT, END_AT, LAND, POUR, SHEAR_AT, SIZE, tickOf } from "./bell-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const BELL_SCALE = 1.3;
/** Round 15b (owner, 26/12/2026: "quái nên bị chặn ở ngoài chuông … quái sẽ đánh vào chuông thay vì vào nhân vật"): the bell's foot on the court is a wall and has its own armour.
 * `radiusMm` is the widest of the mesh's foot (heaven-bell-forms-shape.ts SIDE[0] × SIZE × BELL_SCALE; tests/view/heaven-bell.test.ts holds them together). */
export const BELL_WALL = {
  radiusMm: Math.round(3.92 * SIZE * BELL_SCALE * 1000),
  /** Who stands inside when it lands is carried out in 0.4 s; deeper than `slackMm` counts as inside, less is held at once. */
  outTicks: 24, slackMm: 250,
  /** A foe this near to the wall strikes it; those behind walk round it at a third of their pace. */
  reachMm: 300, waitMm: 2600,
  /** HP on the hero's own scale, × g(K), and how long after the call it holds whatever strikes it (25 s). Found by bots (scripts/balance/bell-armour.ts): it lives its whole minute in
   * six to eight casts of ten at 25 to 70 words a minute, and under a boss or in a swarm it gives way between 25 and 45 s. */
  armourHp: 540, holdTicks: 1500,
  /** It cracks when this worn (‰, the larger of time used and armour lost): first cracks, many, near its end. */
  cracksPm: [700, 850, 950],
  /** The picture and the sound hear of at most one bite in this many ticks: four a second. */
  tellTicks: 15,
} as const;
const blow = (at: number, metres: number, w100: number, capW100: number, pushMm: number, great?: true): ForgeStrike =>
  ({ tick: tickOf(at), alongMm: 0, acrossMm: 0, radiusMm: Math.round(metres * BELL_SCALE * 1000), w100, capW100, pushMm, ...(great ? { great } : {}) });

export const HEAVEN_BELL: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "chuong-ho-the", name: "Heaven Bell", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: 0, maxMm: 0, clusterMm: 0, releaseTick: tickOf(POUR), endTick: tickOf(END_AT),
    survivalDamagePm: 1575, bossCapW100: 320, posture: 40, wall: BELL_WALL,
    strikes: [
      // Lip at the toll, outer limit of near2 at the wrench, then BellWave.front(1.10).
      blow(LAND, 3.75 * SIZE, 60, 220, 1500),
      blow(SHEAR_AT, 11, 60, 220, 1800),
      blow(BURST_AT, 2.6 + 20.4, 170, 640, 4200, true),
    ],
  },
};
