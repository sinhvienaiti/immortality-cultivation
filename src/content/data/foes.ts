import type { FoeRule, SpeciesId } from "../types";

/** The first ordinary carrier of each family per wave, plus every elite. */
export const FOES = {
  version: 3, windup: 300, slowWindup: 480, secondDelay: 180, shieldPct: 20,
  short: 4, longDeckWpm: 65, drain: 5000, pin: 120, diveRangeMm: 9000,
  eliteHit: 45, generalHit: 45, splash: 60,
  carriers: {
    "thiet-giap-tru": "shell", "hoa-nha": "swoop", "thach-thu": "nest", "lang-dau-dan": "echo",
  } as Partial<Record<SpeciesId, FoeRule>>,
  // Only crows can dive. A shell and a colony never stack on the same carrier.
  pairs: {
    "hoa-nha": [["swoop", "echo"], ["swoop", "shell"]],
    "thiet-giap-tru": [["shell", "echo"], ["echo", "shell"]],
    "thach-thu": [["nest", "echo"], ["echo", "nest"]],
    ground: [["shell", "echo"], ["nest", "echo"]],
  },
} as const;
