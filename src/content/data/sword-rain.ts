/** Sword Rain r6. The caster at (0, 3) faces north towards (0, -4.2). */
import { END, FALLEN, GUSTS, HOME, JETS, LAST, STRUCK, WAYS } from "./sword-rain-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const SWORD_RAIN_SCALE = 1.3;
const mm = (m: number) => Math.round(m * (1000 * SWORD_RAIN_SCALE)) + 0;
const centre = mm(7.2);
const position = (x: number, z: number) => ({ acrossMm: mm(x), alongMm: mm(-4.2 - z) });

function plan(layout: 0 | 1): ForgeStrike[] {
  const row = FALLEN[layout], [, , x, z] = row[0], king = position(x, z);
  // Gusts overlap in time. Group by the hand that sent the blade, never by tick.
  const gusts = row.slice(1).map(([tick, gust, x, z]): ForgeStrike => {
    const [dx, dz] = WAYS[gust];
    return { ...position(x, z), tick, once: gust + 1, way: { dx, dz },
      radiusMm: mm(1.3), w100: 30, capW100: 110, pushMm: 800 };
  });
  // Resolve the king first so a foe caught in two jets gets the stronger blow.
  const plunge = JETS[layout].map((index): ForgeStrike => {
    const [, , x, z] = row[index];
    return { ...position(x, z), tick: HOME, once: 4, ...(index === 0
      ? { radiusMm: mm(7), w100: 180, capW100: 680, pushMm: 4200, great: true }
      : { radiusMm: mm(3.2), w100: 90, capW100: 340, pushMm: 2100 }) };
  });
  return [
    ...gusts.sort((a, b) => a.tick - b.tick),
    { ...king, tick: LAST, radiusMm: mm(4.5), w100: 110, capW100: 410, pushMm: 2600 },
    { ...king, tick: STRUCK, radiusMm: mm(6), w100: 80, capW100: 300, pushMm: 0 },
    ...plunge,
  ];
}

const layouts = [plan(0), plan(1)] as const;
export const swordRainStrikes = (castId: number): readonly ForgeStrike[] => layouts[castId % 2 === 0 ? 0 : 1];

export const SWORD_RAIN: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "mua-kiem", name: "Sword Rain", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: centre, maxMm: centre, clusterMm: mm(15), releaseTick: GUSTS[0], endTick: END,
    survivalDamagePm: 3900, bossCapW100: 320, posture: 40, strikes: swordRainStrikes(0),
  },
};
