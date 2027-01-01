import type { FrostLanceEffect, LotusRainRules, SkillDef } from "../types";

/**
 * Ice meteor rain, lab v13 (owner approved 22/12/2026). Ticks, grid and rings are the lab's own:
 * src/lab/ice-meteor-v13.ts `rain`, `dive`, `hit`, `end`, `cast()` and `waveRadius()`.
 * Kept outside RULES/SURVIVAL to preserve existing replay hashes.
 */
const effect: FrostLanceEffect = {
  kind: "frost-lance", rangeMm: 14_000, acquireMm: 21_500, releaseTick: 69, fallTicks: 48,
  rain: [
    [69,0,4,0],  [79,1,1,2],  [87,2,2,0],  [95,3,5,2],
    [109,1,0,1], [118,0,3,0], [126,3,4,2], [133,2,1,1],
    [146,2,0,0], [154,3,3,2], [161,1,2,2], [169,0,5,1],
    [180,3,4,1], [187,2,1,0], [194,0,3,1], [201,1,0,2],
    [211,0,5,0], [218,1,2,1], [226,3,5,1], [232,2,0,1],
    [240,3,3,2], [247,0,4,0], [253,2,2,0], [259,1,1,2],
    [266,1,0,0], [271,3,5,2], [277,2,1,1], [282,0,4,1],
    [289,2,0,2], [295,1,2,2], [300,0,3,0], [305,3,5,0],
    [311,0,5,1], [316,2,1,0], [322,3,4,2], [328,1,0,1],
    [340,2,2,0], [348,3,4,1], [358,1,1,2], [371,0,3,1],
  ],
  finishLaunch: 420, finishCue: 448, finishTick: 494, endTick: 671,
  colMm: 3800, rowMm: 6000, z0Mm: 3000, jitterXMm: 860, jitterZMm: 800,
  finishJitterXMm: 520, finishZMm: 300, finishJitterZMm: 360,
  rainRadiusMm: 3100, finishRadiusMm: 16_000,
  // Lab waveRadius(): R × (0.09 + 0.91 × (1 − (1 − t/T)³)), T = 0.23 s for the rain and 0.42 s for the finish.
  rainRingMm: [279, 849, 1336, 1748, 2090, 2369, 2591, 2762, 2891, 2981, 3041, 3076, 3094, 3099, 3100],
  finishRingMm: [1440, 3105, 4639, 6046, 7331, 8501, 9560, 10515, 11370, 12132, 12805, 13395, 13907, 14348, 14722, 15034, 15292, 15498, 15660, 15783, 15872, 15933, 15970, 15990, 15998, 16000],
  rainW100: 22, finishW100: 80, rainCapW100: 180, finishCapW100: 180, beastCastCapW100: 240, survivalDamagePm: 3800,
  // The visible throw of the lab (its recoilAt() multiplies 1380/1220/2350 by 0.75).
  pushLeadMm: 1035, pushRainMm: 915, pushFinishMm: 1763,
  rainSlow: { pm: 300, ticks: 60 },
  freezeMs: 2000, slowPct: 30, slowMs: 2000,
};

export const FROST_LANCE: Omit<SkillDef, "effect"> & { readonly effect: FrostLanceEffect } = {
  id: "frost-lance", school: "kiem", slot: 4, name: "Frost Lance", element: "thuy",
  cooldownMs: 12_000, castStyle: "ground",
  effect,
};

/**
 * The slower lotus rain, lab v16s1 (owner approved 22/12/2026, "Chậm 20 %"): the rain takes 7.00 s, its first contact comes at
 * 2.12 s and the whole cast lasts 12.35 s. The table is the approved film's own cast, frozen from the lab's `paced(labPlan(), 1.2)`:
 * beats of four (three quick blows, one heavy, a rest), neighbours in time never on the same ground. Only matches whose header says
 * `iceRain: "lotus"` use it; FROST_LANCE above keeps every older replay as it was. Damage, caps, radii and the finish are the same.
 */
export const LOTUS_RAIN: LotusRainRules = {
  fallTicks: 58,
  rain: [
    [69,0,4,0,0], [88,1,1,2,6], [97,2,2,0,7], [106,3,5,2,8],
    [115,1,0,1,1], [133,0,5,1,14], [141,3,4,2,10], [149,1,2,2,13],
    [157,2,0,0,2], [174,3,3,2,12], [181,2,1,1,11], [188,0,3,0,9],
    [195,3,4,1,3], [211,2,1,0,15], [218,0,3,1,16], [225,1,0,2,17],
    [232,0,5,0,4], [248,1,2,1,18], [255,3,5,1,19], [262,2,0,1,20],
    [269,3,3,2,21], [283,0,4,0,22], [290,1,1,2,24], [297,3,5,2,26],
    [304,1,0,0,25], [318,1,2,2,30], [325,2,2,0,23], [332,0,4,1,28],
    [339,2,0,2,29], [352,3,4,2,35], [359,0,3,0,31], [366,2,1,1,27],
    [373,0,5,1,33], [385,0,3,1,40], [392,3,5,0,32], [399,1,0,1,36],
    [406,2,2,0,37], [417,3,4,1,38], [424,1,1,2,39], [431,2,1,0,34],
  ],
  finishLaunch: 490, finishCue: 518, finishTick: 564, endTick: 741,
  // The old lead (228 ticks) on the stretched rain: 69 + (228 − 69) × 1.2.
  leadTicks: 260,
  // The lab's visible throws (its v13 throws × 1.45 / 1.75 / 2.05 by the weight of the blow, × 0.75 as above).
  pushLeadMm: 2122, pushRainMm: [1327, 1601, 1876],
};
