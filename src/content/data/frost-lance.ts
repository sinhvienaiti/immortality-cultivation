import type { FrostLanceEffect, SkillDef } from "../types";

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
