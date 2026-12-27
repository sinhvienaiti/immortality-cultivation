/** Flame Decree r5. The caster at (0, 3) writes around (0, -4), facing north. */
import { BANDS, BLOWS, BURST, END, strokes } from "./flame-decree-clock";
import type { ForgeEffect, ForgeStrike, SkillDef } from "../types";

export const FLAME_DECREE_SCALE = 1.3;
const mm = (m: number) => Math.round(m * (1000 * FLAME_DECREE_SCALE)) + 0;
const centre = mm(7);
const cutReach = [1.2, 1, 1.3, 1.7], burstReach = [3.6, 2.1, 3, 4.4];
const medium = { w100: 60, capW100: 220, pushMm: 1500 };
const heavy = { w100: 110, capW100: 410, pushMm: 2600 };

const spots = strokes.flatMap(row => row.map(([, x, z, half]) =>
  ({ acrossMm: mm(x), alongMm: mm(-(z + 4)), halfMm: mm(half) })));

const blows = strokes.flatMap((row, i) => row.flatMap(([u, x, z, half, dx, dz, cutTick]): ForgeStrike[] => {
  const at = { acrossMm: mm(x), alongMm: mm(-(z + 4)), aside: { dx, dz } };
  const burst = BURST[i]!;
  return [
    { ...at, ...(i === 3 ? heavy : medium), once: i + 1, tick: cutTick, radiusMm: mm(half + cutReach[i]!) },
    { ...at, ...heavy, once: i + 5, tick: Math.round(burst.at + u / burst.run), radiusMm: mm(half + burstReach[i]!),
      ...(i === 3 ? { great: true } : {}) },
  ];
}));

const waves = BANDS.map(([tick, inner, outer]): ForgeStrike => ({
  ...medium, tick, acrossMm: 0, alongMm: 0, spots, innerMm: mm(inner), radiusMm: mm(outer),
}));

export const FLAME_DECREE: Omit<SkillDef, "effect"> & { readonly effect: ForgeEffect } = {
  id: "hoa-tu-quyet", name: "Flame Decree", school: "kiem", slot: 5, cooldownMs: 0, castStyle: "ground",
  effect: {
    kind: "forge", north: true, minMm: centre, maxMm: centre, clusterMm: mm(15), releaseTick: BLOWS[0].cut, endTick: END,
    survivalDamagePm: 900, bossCapW100: 320, posture: 40,
    strikes: [...blows, ...waves].sort((a, b) => a.tick - b.tick),
  },
};
