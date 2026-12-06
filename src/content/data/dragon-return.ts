import { SIM } from "../rules";
import { TWIN_PEARL } from "./twin-pearl";

const ticks = (ms: number): number => Math.round(ms * SIM.tickHz / 1000);
const flight = ticks(400);
const impact = flight + ticks(2600);

/** Offsets from release F0; the early touch is independent of the reveal. */
export const DRAGON_RETURN = {
  launchTicks: [0, ticks(150)],
  touchTick: 1,
  flight: { fromTick: flight, toTick: impact },
  impactTick: impact,
  endTick: impact + ticks(500),
  revealTicks: ticks(800),
  bodyLengthMm: 11_000,
  bodyRadiusMm: TWIN_PEARL.heads.radiusMm,
  touchRadiusMm: TWIN_PEARL.touch.radiusMm,
  impactRadiusMm: 4000,
  reachMm: 13_000,
  outboundRadiusMm: 3250,
  returnRadiusMm: 4500,
  impactForwardMm: 1500,
  sampleMm: 250,
  groundTopMm: TWIN_PEARL.groundTopMm,
  rehitTicks: TWIN_PEARL.rehitTicks,
  maxHits: TWIN_PEARL.maxHits,
  bossCapW100: TWIN_PEARL.bossCapW100,
  sideW100: TWIN_PEARL.pool.sideW100,
  sharesPct: { touch: 15, body: 45, impact: 40 },
} as const;

/** Integer quarter-circle, millionths, one degree per entry; no runtime trig. */
export const DRAGON_SIN = [
  0, 17452, 34899, 52336, 69756, 87156, 104528, 121869, 139173, 156434,
  173648, 190809, 207912, 224951, 241922, 258819, 275637, 292372, 309017, 325568,
  342020, 358368, 374607, 390731, 406737, 422618, 438371, 453990, 469472, 484810,
  500000, 515038, 529919, 544639, 559193, 573576, 587785, 601815, 615661, 629320,
  642788, 656059, 669131, 681998, 694658, 707107, 719340, 731354, 743145, 754710,
  766044, 777146, 788011, 798636, 809017, 819152, 829038, 838671, 848048, 857167,
  866025, 874620, 882948, 891007, 898794, 906308, 913545, 920505, 927184, 933580,
  939693, 945519, 951057, 956305, 961262, 965926, 970296, 974370, 978148, 981627,
  984808, 987688, 990268, 992546, 994522, 996195, 997564, 998630, 999391, 999848,
  1000000,
] as const;
