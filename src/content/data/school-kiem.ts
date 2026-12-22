/**
 * Trường phái Kiếm (canon §12.1): đánh nền Phi Kiếm, ô 1 Ngự Kiếm Quyết,
 * ô 2 Nhất Tuyến Xuyên Vân, ô 3 Hồi Kiếm Hộ Thân or Lưu Quang Bộ, ô 4 Lạc
 * Kiếm Trận, ô 5 Thiên Hà Kiếm Vũ; tâm pháp Kiếm Tâm, Tích Kiếm; hit ticks
 * after the Cast tick of §12.1 / §23.3. W × 100 is P before M_q (ô 1's P is
 * rules.ts STRENGTH.pRefHp: 100 HP × g(K), canon §7.1). Numbers the canon
 * leaves open are marked "đề xuất" (docs/changelog/2026-10-25-m0a-lane-4.md).
 * Owner: Lane 4.
 */
import { FROST_LANCE } from "./frost-lance";
import type { Element, FeedbackTier, HitSource, SkillDef, Slot4Choice, TamPhapDef, TamPhapId } from "../types";

// Lane 4 fields on two content defs (reported for Lane 2 to fold into types.ts; in the defs so rulesHash covers them).
declare module "../types" {
  interface TamPhapDef {
    /** Kiếm Tâm: a Chớp word adds one sword at most every `extraEveryMs`, carrying 1 / `extraShareDiv` of the word. */
    readonly extraEveryMs?: number;
    readonly extraShareDiv?: number;
    /** Tích Kiếm: skill damage % in wave 1, + `perWavePct` per wave held, at most `capPct`. */
    readonly firstWavePct?: number;
    readonly perWavePct?: number;
    readonly capPct?: number;
  }
}

/** The school's element (canon §11: Kiếm = Kim): its typed skills count khắc; đánh nền, mechanisms, đan phù are vô hệ. */
export const SCHOOL_ELEMENT: Element = "kim";

/** canon §12.1 table; ô 3 has two defs, the loadout picks one. */
export const SCHOOL_KIEM: readonly SkillDef[] = [
  {
    id: "phi-kiem",
    school: "kiem",
    slot: "auto",
    name: "Flying Sword",
    cooldownMs: 1200,
    castStyle: "move",
    // 1 sword every 1.2 s, 0.25 W physical, 10 m; lands +18 ticks after the command.
    effect: { kind: "auto", everyMs: 1200, w100: 25, rangeMm: 10_000, hitTick: 18 },
  },
  {
    id: "ngu-kiem-quyet",
    school: "kiem",
    slot: 1,
    name: "Sword Command",
    cooldownMs: 0,
    castStyle: "move",
    // One word split over 5 swords side by side, launched together +15/+16/+17/+18/+19 (owner 23/11); 20 × 2.5 m line, −12 % per beast, floor 40 %; ≤ 2 bands (owner 23/11: wider, farther).
    effect: { kind: "line-volley", swords: 5, staggerTicks: 1, firstHitTick: 15, rangeMm: 12_000, lengthMm: 20_000, widthMm: 2500, falloffPct: 12, floorPct: 40, wordPct: 100, maxBands: 2 },
  },
  {
    id: "nhat-tuyen-xuyen-van",
    school: "kiem",
    slot: 2,
    name: "Cloudpiercer",
    cooldownMs: 6000,
    castStyle: "move",
    // 14 × 1.2 m line: 8 W on the first beast, −15 % each next (floor 40 %), Thế −20; lands +72.
    effect: { kind: "line", lengthMm: 14_000, widthMm: 1200, w100: 800, falloffPct: 15, floorPct: 40, posture: 20, hitTick: 72 },
  },
  {
    id: "hoi-kiem-ho-than",
    school: "kiem",
    slot: 3,
    name: "Sword Ward",
    cooldownMs: 15_000,
    castStyle: "move",
    // A `ward` r 2 m at the Cast's origin, 5 s, 3 blocks (canon §9.1).
    // Lab r16 (owner 13/12/2026, in game 20/12): three orbiting swords stab clusters 8–16 m away at 3.2 / 8.2 / 13.2 s.
    // Plan: docs/work/tasks/sword-guard-r16-ingame.md (sim: sword-aegis.ts). 0.6 / 0.6 / 1.0 W, cap 4 W: 1.2 W broke 561 and CB9.
    effect: { kind: "ward", radiusMm: 2000, durationMs: 5000, charges: 3, aegis: {
      chargeTicks: [60, 360, 660], aimTicks: [162, 462, 762], releaseTicks: [180, 480, 780], contactTicks: [192, 492, 792], planTicks: [216, 516],
      ringMm: [8500, 8500, 11_000], w100: [60, 60, 100], pushMm: [3700, 3700, 4600], falloffPm: 520, capW100: 400,
      searchMinMm: 8000, searchMaxMm: 16_000, preferMm: 11_000, clusterMm: 5000, repeatMm: 5000, aimMm: 3000, minRangeMm: 8500, liftMm: 4500,
      defaultXMm: [-4685, 4685, 0], defaultZMm: [-9952, -9952, -11_000],
    } },
  },
  {
    id: "luu-quang-bo",
    school: "kiem",
    slot: 3,
    name: "Radiant Step",
    cooldownMs: 8000,
    castStyle: "move",
    // Glide 5 m, 0.3 s unpushable; `local` applies it on its own `cast resolved` (local/dash.ts).
    effect: { kind: "dash", distanceMm: 5000, unpushableMs: 300 },
  },
  {
    id: "lac-kiem-tran",
    school: "kiem",
    slot: 4,
    name: "Swordfall Formation",
    cooldownMs: 12_000,
    castStyle: "ground",
    // xa158c r7: six staggered stakes, ten pulses and the collapse share one budget.
    effect: { kind: "zone", radiusMm: 7000, durationMs: 5000, w100PerS: 120, slowPct: 20, capW100: 1600,
      rangeMm: 14_000, openTick: 0, releaseTick: 48, stakeTick: 84, staggerTicks: 2, stakeRadiusMm: 2000,
      stakeW100: 50, stakePushMm: 600, firstBeatTick: 96, beatTicks: 30, fallTick: 384,
      fallRadiusMm: 9000, fallW100: 200, fallPushMm: 2500 },
  },
  {
    id: "nguyet-nhan-lien-hoan",
    school: "kiem",
    slot: 4,
    name: "Crescent Barrage",
    cooldownMs: 11_000,
    castStyle: "ground",
    // Approved lab w1, owner 16/12/2026 ("Đưa vào game"): six wide sweeps, the sixth a giant. Plan: docs/work/tasks/crescent-w1-ingame.md.
    effect: {
      kind: "crescent-barrage",
      launchTicks: [51, 102, 153, 204, 255, 306],
      anglesMdeg: [-8000, 6000, -4000, 8000, -6000, 0],
      budgetPm: [125, 250, 375, 500, 625, 1000],
      flightTicks: 71, heavyFlightTicks: 85,
      widthMm: 25_000, heavyWidthMm: 41_600, apexMm: 500,
      aimRadiusMm: 2000, aimRangeMm: 18_000,
      w100: 15, heavyW100: 45, bossW100: 10, bossHeavyW100: 30,
      castCapW100: 360, beastCapW100: 120, bossCapW100: 80,
      pushMm: 3000,
    },
  },
  {
    id: "thien-ha-kiem-vu",
    school: "kiem",
    slot: 5,
    name: "Celestial Sword Rain",
    cooldownMs: 0,
    castStyle: "ground",
    // Owner-approved lab radius (04/12/2026): 3 volleys in 2 s, r 11 m at the cursor or the densest cluster in 14 m: 10 W shared evenly, ≤ 2.5 W a beast, cluster cap 60 %, Thế −40.
    effect: { kind: "ultimate", radiusMm: 11000, rangeMm: 14_000, totalW100: 1000, perBeastCapW100: 250, posture: 40, hitTicks: [30, 75, 120] },
  },
];

/** canon §12.1 tâm pháp (S Kiếm Tâm, R Tích Kiếm). */
export const TAM_PHAP: Readonly<Record<TamPhapId, TamPhapDef>> = {
  "kiem-tam": { id: "kiem-tam", name: "Sword Heart", kind: "S", extraEveryMs: 3000, extraShareDiv: 3 },
  "tich-kiem": { id: "tich-kiem", name: "Gathering Blades", kind: "R", firstWavePct: -8, perWavePct: 4, capPct: 24 },
};

/**
 * Feedback tier T0–T5 (canon §21.1) of a `hit` by its source: presentation only, never a rule (đề xuất của vòng
 * này, chờ chủ dự án xác nhận; Lane 6's feedback profile may override). A Chớp or Hoàn hảo word goes one tier up.
 */
export const HIT_TIER: Readonly<Record<HitSource, FeedbackTier>> = {
  auto: 0,
  slot1: 1,
  slot2: 2,
  slot3: 2,
  slot4: 1,
  slot5: 3,
  seal: 2,
  cleanse: 1,
  mechanism: 0,
  consumable: 2,
  formation: 2,
};

/** The skill def of a slot (ô 3 by the loadout's guard), or of đánh nền. */
export function kiemSkill(slot: SkillDef["slot"], guard: "ward" | "dash" = "ward", slot4: Slot4Choice = "lac-kiem-tran"): SkillDef {
  if (slot === 4 && slot4 === "frost-lance") return FROST_LANCE;
  const def = SCHOOL_KIEM.find((skill) => skill.slot === slot && (slot !== 3 || skill.effect.kind === guard) && (slot !== 4 || skill.id === slot4));
  if (def === undefined) throw new Error("school-kiem: no skill for slot " + String(slot));
  return def;
}
