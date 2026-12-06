import { SIM } from "../rules";
import { DRAGON_RETURN } from "./dragon-return";

const ticks = (ms: number): number => Math.round(ms * SIM.tickHz / 1000);
const flight = ticks(1200);
const impact = flight + ticks(2800);

/** All coils finish together; the columns, not the full paths, are staggered. */
export const DRAGON_PATROL = {
  launchTicks: [0, ticks(250), ticks(500)],
  touchTick: 1,
  flight: { fromTick: flight, toTick: impact },
  groundTick: flight,
  pillarTicks: [impact, impact + ticks(100), impact + ticks(200)],
  endTick: impact + ticks(200) + ticks(1000),
  aftermathTicks: ticks(1000),
  revealTicks: ticks(900),
  bodyLengthMm: DRAGON_RETURN.bodyLengthMm,
  bodyRadiusMm: DRAGON_RETURN.bodyRadiusMm,
  touchRadiusMm: DRAGON_RETURN.touchRadiusMm,
  impactRadiusMm: 3000,
  orbitStartMm: 5000,
  orbitEndMm: 2500,
  orbitDegrees: 540,
  emptyCentreMm: 7500,
  sampleMm: DRAGON_RETURN.sampleMm,
  groundTopMm: DRAGON_RETURN.groundTopMm,
  rehitTicks: DRAGON_RETURN.rehitTicks,
  maxHits: DRAGON_RETURN.maxHits,
  bossCapW100: DRAGON_RETURN.bossCapW100,
  sideW100: DRAGON_RETURN.sideW100,
  sharesPct: DRAGON_RETURN.sharesPct,
} as const;
