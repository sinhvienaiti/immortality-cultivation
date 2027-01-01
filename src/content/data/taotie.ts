/** xa28: summoned-only Taotie. Not included in legacy or open-front content hashes. */
import type { BossDef, TelegraphDef } from "../types";
import { BITE_ONLY } from "./beasts";
import { XIANGLIU_POSITION } from "./boss-position";

export const TAOTIE = {
  pull: "taotie-van-phe", stomp: "taotie-dong-dien-tran", cone: "taotie-phe-hon",
  heightMm: 13_230, mouthForwardMm: 10_100, stompForwardMm: 6000, swallowMs: 500,
  // The beats of the films approved on 23/12/2026 (view/skills/forge/taotie-*.ts): wind-up of each attack, the beam's way to the hero, the
  // toll that closes the three cauldrons.
  pullChargeMs: 1150, stompChargeMs: 1800, beamChargeMs: 1450, beamFlightMs: 450, toll: "taotie-toll", tollMs: 460, tollRadiusMm: 5400,
  pullMm: 2500, pullMs: 500, radiusMm: 8000, waveRadiusMm: 2500, waveMs: 650, recoveryMs: 2400,
  flightMs: 600, lobStaggerMs: 300, beamWidthMm: 3500,
  lobOffsetsMm: [[-5400, -3000], [5200, -3800], [400, 4200]],
  sequence: ["taotie-van-phe", "taotie-dong-dien-tran", "taotie-phe-hon"],
  // xa34: final-boss escalation, +4% damage per meal, capped at +24% (60 HP -> 74 HP).
  devour: "taotie-devour-mechanism", devourTravel: "taotie-mechanism-travel",
  phase3HpPct: 33, devourEveryMs: 13_500, devourChargeMs: 1200, devourTravelMs: 800,
  devourRangeMm: 14_000, damagePerMealPm: 40, maxMeals: 6,
  // The 2.5 m ward also shields the escort's 3.5 m orbit against this attack alone.
  devourWardMarginMm: 1000,
} as const;
export const isTaotieWave = (id: string): boolean => /^taotie-wave-[123]$/.test(id);
const tell = (id: string, shape: "circle" | "cone" | "line", reach: number, width: number, chargeMs: number, hp: number): TelegraphDef => ({
  id, shape, sizeMm: { reach, width }, chargeMs, typedAnswer: false, answers: ["move", "ward"],
  strike: { formation: 0, formationPm: 0, playerHp: hp, knockMm: 0 },
});
export const TAOTIE_TELEGRAPHS: Readonly<Record<string, TelegraphDef>> = {
  [TAOTIE.devour]: tell(TAOTIE.devour, "circle", 0, 0, TAOTIE.devourChargeMs, 0),
  [TAOTIE.devourTravel]: tell(TAOTIE.devourTravel, "circle", 0, 0, TAOTIE.devourTravelMs, 0),
  [TAOTIE.pull]: tell(TAOTIE.pull, "circle", 8000, 16000, TAOTIE.pullChargeMs, 0),
  "taotie-suction": tell("taotie-suction", "circle", 8000, 16000, TAOTIE.pullMs, 15),
  "taotie-pull-tick": tell("taotie-pull-tick", "circle", 8000, 16000, 0, 0),
  [TAOTIE.stomp]: tell(TAOTIE.stomp, "circle", 2500, 5000, TAOTIE.stompChargeMs, 0),
  [TAOTIE.toll]: tell(TAOTIE.toll, "circle", TAOTIE.tollRadiusMm, TAOTIE.tollRadiusMm * 2, TAOTIE.tollMs, 40),
  [TAOTIE.cone]: tell(TAOTIE.cone, "line", 40000, TAOTIE.beamWidthMm, TAOTIE.beamChargeMs, 0),
  "taotie-beam-travel": tell("taotie-beam-travel", "line", 40000, TAOTIE.beamWidthMm, TAOTIE.beamFlightMs, 60),
  "taotie-beam-pull": tell("taotie-beam-pull", "line", 40000, TAOTIE.beamWidthMm, TAOTIE.swallowMs, 0),
  ...Object.fromEntries([1, 2, 3].flatMap(n => [
    [`taotie-lob-${n}`, tell(`taotie-lob-${n}`, "line", 40000, 0, TAOTIE.flightMs + (n - 1) * TAOTIE.lobStaggerMs, 0)],
    [`taotie-wave-${n}`, tell(`taotie-wave-${n}`, "circle", TAOTIE.waveRadiusMm, TAOTIE.waveRadiusMm * 2, TAOTIE.waveMs, 20)],
  ])),
};
export const TAOTIE_BOSS: BossDef = {
  id: "taotie", code: "V01T", name: "Taotie, the Devouring Maw", family: "thu", tier: "boss",
  w100: 6400, speedMm: 700, flying: false, armour: 0, resist: 0, element: "tho", groupSize: [1, 1],
  bitePerS: 0, attacks: TAOTIE.sequence, standOffMm: 0, capturesNodes: false, posture: 100, act: BITE_ONLY,
  placeholder: { gait: "quadruped", colour: "#477e6c", heightMm: 4000, lengthMm: 6000, widthMm: 4000 },
  phases: [60, TAOTIE.phase3HpPct, 0].map(untilHpPct => ({ untilHpPct, attacks: TAOTIE.sequence, summonEveryMs: null, speedPct: 0, chargeEveryMs: null })),
  summon: [], bossAct: { stationary: true, ...XIANGLIU_POSITION, meleeMm: 8000, chargeFromMm: 0, voXeEveryMs: 6000,
    approach: { speedMmPerS: 1100, minMm: 10_000, maxMm: 12_000 },
    voXe: TAOTIE.pull, charge: TAOTIE.stomp, summonCall: TAOTIE.cone },
};
