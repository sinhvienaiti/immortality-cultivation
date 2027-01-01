/** Blood Moon r4. The moon hangs 3.2 lab metres north of the blast. */
import { BEATS, BREAK, END, GO, tickOf } from "./blood-moon-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const BLOOD_MOON_SCALE = 1.3;
export const STRIKES = 5.4;
const mm = (metres: number): number => Math.round(metres * (1000 * BLOOD_MOON_SCALE)) + 0;

/** bloodmoon-blows.json, in film order: seconds, lab x, lab z, length, pierced a film foe. */
export const blows = [
  [4.934, -14.2, -6.4, 7.4, 0],
  [4.928, 13.6, -10, 7.2, 0],
  [4.846, -10.8, 1.2, 6.4, 0],
  [4.851, 11.8, 1, 6.8, 0],
  [4.958, 16.6, -3.4, 6, 0],
  [4.943, -4, -15.4, 6.4, 0],
  [4.957, 7, -15.4, 6.2, 0],
  [4.873, 4, -11.3, 5.1, 1],
  [4.807, 4.7, -6.5, 5.4, 1],
  [4.901, 10.2, -5.3, 5.4, 1],
  [4.805, 9.4, -3.1, 5.4, 1],
  [4.824, 11.1, 0.5, 5.6, 1],
  [4.787, 6.1, 1.5, 5.4, 1],
  [4.794, -5.6, 1.2, 5, 1],
  [4.881, -10.2, 0.4, 5.1, 1],
  [4.844, -9.3, -2.8, 5.1, 1],
  [4.913, -11.3, -5.4, 5.9, 1],
  [4.801, -4.9, -6.8, 5.2, 1],
  [4.783, -4.4, -9.6, 6, 1],
  [4.803, -0.1, -9, 6.1, 1],
  [4.764, 5.2, -3.8, 3.2, 1],
  [4.801, 3.2, -5.2, 3.1, 1],
  [4.817, 7.2, -5.8, 4, 1],
  [4.856, 1.2, -10.6, 3.1, 1],
  [4.833, -1.9, -9.9, 3.3, 1],
  [4.853, -7.1, -6.4, 3.6, 1],
  [4.859, 0.3, -13, 3.6, 1],
  [4.933, -0.7, -14.6, 3.5, 1],
  [4.974, 9, -10.8, 4.1, 1],
  [4.894, -7.7, -12, 3.9, 1],
  [4.912, 2.2, -15.7, 3.9, 1],
  [5.085, 10, -13.1, 3.6, 1],
  [4.975, -10.8, -12.1, 3.7, 1],
  [4.992, 0, -16.6, 3.5, 1],
  [5.029, -13.9, -2.9, 3.6, 1],
  [4.973, 8.5, -13.9, 3.5, 1],
  [5.023, 15, -1.4, 3.6, 1],
  [4.907, 14.6, -3.5, 3.9, 1],
  [4.984, -11.8, -13.8, 3.6, 1],
  [5.004, -1.5, -18.4, 3.5, 1],
  [5.043, -15.9, -4.7, 3.8, 1],
  [4.967, 12.3, -13.8, 4, 1],
  [5.088, -16.7, -2, 4.1, 1],
  [4.975, 14.5, -13.2, 3.4, 1],
  [4.798, -0.7, -1.8, 4, 0],
] as const;

function spear([at, x, z, length]: typeof blows[number]): ForgeStrike[] {
  const dz = z + 2.4, large = length >= 5.5;
  const pin = tickOf(BREAK + .022 * Math.sqrt(x * x + dz * dz));
  const spot = { acrossMm: mm(x), alongMm: mm(-dz), pushMm: 0 };
  return [
    { ...spot, tick: tickOf(at), radiusMm: mm(large ? 2 : 1.3), pin, w100: large ? 85 : 55, capW100: large ? 320 : 200 },
    { ...spot, tick: pin, radiusMm: mm(1.5), w100: 18, capW100: 65 },
  ];
}

const ring = (tick: number, inner: number): ForgeStrike => ({
  tick, alongMm: 0, acrossMm: 0, innerMm: mm(inner), radiusMm: mm(inner + 8),
  w100: 60, capW100: 220, pushMm: 1500, ...(inner === 0 ? { great: true } : {}),
});

export const BLOOD_MOON: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "tram-huyet-nguyet", name: "Blood Moon", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: mm(STRIKES), maxMm: mm(STRIKES), clusterMm: mm(24),
    releaseTick: tickOf(GO), endTick: tickOf(END), survivalDamagePm: 2600, bossCapW100: 320, posture: 40,
    strikes: [
      ...BEATS.map(at => ({ tick: tickOf(at), alongMm: mm(3.2), acrossMm: 0, radiusMm: mm(15),
        w100: 12, capW100: 45, pullMm: 600, pushMm: 0 })),
      ...blows.flatMap(spear),
      // Sample the pressure front at each band's midpoint. Spears land first on a tie.
      ring(286, 0), ring(299, 8), ring(311, 16),
    ].sort((a, b) => a.tick - b.tick),
  },
};
