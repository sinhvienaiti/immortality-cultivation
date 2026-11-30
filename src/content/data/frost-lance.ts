import type { SkillDef } from "../types";

/** Owner-approved frost rain, xa2 (29/11/2026). Kept outside RULES/SURVIVAL to preserve existing replay hashes. */
export const FROST_LANCE: SkillDef = {
  id: "frost-lance", school: "kiem", slot: 4, name: "Frost Lance", element: "thuy",
  cooldownMs: 12_000, castStyle: "ground",
  effect: {
    kind: "frost-lance", chargeTicks: 30, falls: 5, fallTicks: 24, staggerTicks: 20, spacingMm: 5000, jitterMm: 500,
    rangeMm: 14_000, radiusMm: 5000,
    ringMm: [529, 1452, 2184, 2765, 3226, 3592, 3882, 4113, 4296, 4441, 4556, 4648, 4721, 4778, 4824, 4861, 4889, 4912, 4930, 4945, 4956, 4965, 4972, 4978, 4982, 4986, 4989, 4991, 4993, 4995, 5000],
    w100: 120, castCapW100: 360, survivalDamagePm: 3800,
    freezeMs: 2000, slowPct: 30, slowMs: 2000, pushMm: 1500,
  },
};
