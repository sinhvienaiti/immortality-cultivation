/**
 * Frozen data of the retired five-fall Frost Lance (xa2 to xa12). The game plays the ice meteor rain now
 * (src/content/data/frost-lance.ts); the old picture stays in the library and in its lab, so it reads its
 * numbers and event shape here and never from FROST_LANCE or SimEvent["frost"].
 */
import type { BeastRef, SimEvent } from "../../content/types";

export interface LegacyFrostEffect {
  readonly chargeTicks: number; readonly falls: number; readonly fallTicks: number; readonly staggerTicks: number;
  readonly spacingMm: number; readonly jitterMm: number; readonly rangeMm: number; readonly radiusMm: number;
  readonly ringMm: readonly number[];
  readonly freezeMs: number; readonly slowPct: number; readonly slowMs: number; readonly pushMm: number;
}
export const LEGACY_FROST_EFFECT: LegacyFrostEffect = {
  chargeTicks: 30, falls: 5, fallTicks: 24, staggerTicks: 20, spacingMm: 5000, jitterMm: 500,
  rangeMm: 14_000, radiusMm: 5000,
  ringMm: [529, 1452, 2184, 2765, 3226, 3592, 3882, 4113, 4296, 4441, 4556, 4648, 4721, 4778, 4824, 4861, 4889, 4912, 4930, 4945, 4956, 4965, 4972, 4978, 4982, 4986, 4989, 4991, 4993, 4995, 5000],
  freezeMs: 2000, slowPct: 30, slowMs: 2000, pushMm: 1500,
};

export interface LegacyFrostMeta {
  readonly castId: number;
  readonly castTick: number;
  readonly launchTick: number;
  readonly impactTick: number;
  readonly radiusMm: number;
  readonly blocks?: readonly { x: number; z: number; impactTick: number; radiusMm: number }[];
  readonly block?: number;
  readonly beast?: BeastRef;
  readonly holdTicks?: number;
}
export type LegacyFrostEvent = Omit<Extract<SimEvent, { type: "skill-fx" }>, "frost"> & { readonly frost?: LegacyFrostMeta };
