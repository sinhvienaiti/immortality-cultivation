/** xa28: summoned-only Taotie. Not included in legacy or open-front content hashes. */
import type { BossDef, TelegraphDef } from "../types";
import { BITE_ONLY } from "./beasts";
import { XIANGLIU_POSITION } from "./boss-position";

export const TAOTIE = {
  pull: "taotie-van-phe", stomp: "taotie-dong-dien-tran", cone: "taotie-phe-hon",
  heightMm: 13_230, mouthForwardMm: 10_100, stompForwardMm: 6000, swallowMs: 800,
  pullMm: 2500, pullMs: 500, radiusMm: 8000, waveRadiusMm: 8500, waveMs: 650, recoveryMs: 2400,
  sequence: ["taotie-van-phe", "taotie-dong-dien-tran", "taotie-phe-hon"],
  // xa34: final-boss escalation, +4% damage per meal, capped at +24% (60 HP -> 74 HP).
  devour: "taotie-devour-mechanism", devourTravel: "taotie-mechanism-travel",
  phase3HpPct: 33, devourEveryMs: 13_500, devourChargeMs: 1200, devourTravelMs: 800,
  devourRangeMm: 14_000, damagePerMealPm: 40, maxMeals: 6,
  // The 2.5 m ward also shields the escort's 3.5 m orbit against this attack alone.
  devourWardMarginMm: 1000,
} as const;
export const isTaotieWave = (id: string): boolean => /^taotie-wave-[123]$/.test(id);
const tell = (id: string, shape: "circle" | "cone", reach: number, width: number, chargeMs: number, hp: number): TelegraphDef => ({
  id, shape, sizeMm: { reach, width }, chargeMs, typedAnswer: false, answers: ["move", "ward"],
  strike: { formation: 0, formationPm: 0, playerHp: hp, knockMm: 0 },
});
export const TAOTIE_TELEGRAPHS: Readonly<Record<string, TelegraphDef>> = {
  [TAOTIE.devour]: tell(TAOTIE.devour, "circle", 0, 0, TAOTIE.devourChargeMs, 0),
  [TAOTIE.devourTravel]: tell(TAOTIE.devourTravel, "circle", 0, 0, TAOTIE.devourTravelMs, 0),
  [TAOTIE.pull]: tell(TAOTIE.pull, "circle", 8000, 16000, 1500, 15),
  "taotie-swallow": tell("taotie-swallow", "cone", 12000, 13856, 800, 0),
  "taotie-suction": tell("taotie-suction", "circle", 8000, 16000, 500, 0),
  [TAOTIE.stomp]: tell(TAOTIE.stomp, "circle", 8500, 17000, 2200, 0),
  // Full angle 60 degrees: half-width / reach = tan(30 degrees), rounded to mm.
  [TAOTIE.cone]: tell(TAOTIE.cone, "cone", 12000, 13856, 2200, 60),
  ...Object.fromEntries([1, 2, 3].map(n => [`taotie-wave-${n}`, tell(`taotie-wave-${n}`, "circle", 8500, 17000, TAOTIE.waveMs, 20)])),
};
export const TAOTIE_BOSS: BossDef = {
  id: "taotie", code: "V01T", name: "Taotie, the Devouring Maw (temporary model)", family: "thu", tier: "boss",
  w100: 6400, speedMm: 700, flying: false, armour: 0, resist: 0, element: "tho", groupSize: [1, 1],
  bitePerS: 0, attacks: TAOTIE.sequence, standOffMm: 0, capturesNodes: false, posture: 100, act: BITE_ONLY,
  placeholder: { gait: "quadruped", colour: "#477e6c", heightMm: 4000, lengthMm: 6000, widthMm: 4000 },
  phases: [60, TAOTIE.phase3HpPct, 0].map(untilHpPct => ({ untilHpPct, attacks: TAOTIE.sequence, summonEveryMs: null, speedPct: 0, chargeEveryMs: null })),
  summon: [], bossAct: { stationary: true, ...XIANGLIU_POSITION, meleeMm: 8000, chargeFromMm: 0, voXeEveryMs: 6000,
    voXe: TAOTIE.pull, charge: TAOTIE.stomp, summonCall: TAOTIE.cone },
};
