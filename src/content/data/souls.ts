import type { SkillEntry, SoulAuto, WordGroup } from "../types";

/** LINH_HON_TU, Classic trial. Ticks run at 60 Hz. */
export const SOULS = {
  cardRules: 2, // The soul draft and word effects changed. Keep other variants’ replay hashes intact.
  initial: 3, limit: 30, cooldownTicks: 90, refillTicks: 48,
  dropLimit: 3, dropTicks: 240, skyBeforeKill: 2, skyAfterKill: 3,
  caps: [4, 5, 6], thresholds: [30, 55],
  lifetime: 540, extraTicks: 30, extraAfter: 5,
  stream: { minLen: 3, maxLen: 8, groups: ["new", "learning", "due", "known", "weak"] as readonly WordGroup[] },
  byLength: [0, 0, 0, 1, 1, 2, 2, 2, 3],
  golden: {
    gapTicks: 3600, graceTicks: 30, streak: 6, bossQuietTicks: 600,
    baseTicks: 180, timePm: 1600, swiftPm: 360, revealAt: 3,
    clearGain: 8, swiftGain: 12, radiusM: 20, damagePm: 2000,
  },
  costs: { guard: 3, attack: 6, slot4: 9, energy: 18 },
  guardCooldownTicks: 480,
  swordDamagePm: 1000,
  slowSword: { maxPm: 1500, fullAt: 20, normalAt: 40 },
  auto: "phi-kiem",
  autos: ["phi-kiem", "kiem-hoan", "kiem-toa"] as const satisfies readonly SoulAuto[],
  orbit: { radiusMm: 1800, degreesPerTick: 1 },
  spread: { radiusMm: 2500, targets: 3 },
} as const;

export function soulCost(skill: Pick<SkillEntry, "role" | "source">): number {
  return SOULS.costs[skill.role === "attack" && skill.source === "slot4" ? "slot4" : skill.role];
}

export function soulCap(wpm: number): number {
  return SOULS.caps[wpm <= SOULS.thresholds[0] ? 0 : wpm <= SOULS.thresholds[1] ? 1 : 2];
}

/** Linear help for slow hands. Only the integer in the replay header sets the tier. */
export function soulSwordPm(wpm: number): number {
  const { fullAt, normalAt, maxPm } = SOULS.slowSword;
  const base = SOULS.swordDamagePm;
  if (wpm <= fullAt) return maxPm;
  if (wpm >= normalAt) return base;
  return base + Math.round((maxPm - base) * (normalAt - wpm) / (normalAt - fullAt));
}

export function isSoulAuto(id: unknown): id is SoulAuto {
  return SOULS.autos.some(auto => auto === id);
}

/** Measurement hand only. Bot preferences do not change a replay's rules hash. */
export const SOUL_HAND = {
  reactionMs: 450, switchMs: 300, errorPm: 40, urgentTicks: 120,
  considerTicks: 15, guardHpPm: 600, guardLookaheadTicks: 240,
  minFoes: 4, reserveSpace: 2, fallbackRangeMm: 14_000,
} as const;

/** A6. Kept outside SOULS so older soul replays retain their exact rules. */
// All chain energy values are in units of 1 / energyScale soul.
// Owner, 28/12/2026: "Thưởng rõ. Mỗi mốc được hồn ngay, người gõ chậm dễ thắng hơn hẳn" (xg35 set A).
export const WORD_CHAIN = {
  word: 1, golden: 3, energyScale: 1,
  milestones: [
    { at: 5, energy: 1, damagePm: 0 },
    { at: 10, energy: 2, damagePm: 30 },
    { at: 20, energy: 3, damagePm: 60 },
    { at: 35, energy: 4, damagePm: 90 },
    { at: 50, energy: 5, damagePm: 120 },
  ],
  repeat: 25,
  rhythm: { window: 6, history: 20, medianPm: 900, floorPm: 650, energy: 2 },
} as const;
