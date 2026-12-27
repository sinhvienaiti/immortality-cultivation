import type { SkillSet } from "../types";

/** CHE_DO_VAN_HANH §§4–5. Keep v1 independent of newly featured skills. */
export const BORROWED_V1 = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] as const satisfies SkillSet;
export const TWIN_TIDE = {
  id: "twin-tide", v: 1, waves: [4, 6], minSlots: 2, bonusSlots: 3,
  text: {
    name: "Twin Tide", goal: "Use two skills well in each wave.", counter: "Skills used well",
    bonus: "Use three different skills well in both waves.", title: "Versatile",
    borrow: "Borrow set", missed: "Wave {wave} needs another skill", passed: "Both waves passed",
  },
} as const;
export const DAILY_TRIAL = {
  id: "daily-trial", v: 1, even: [1, 2, 3, 4], odd: [1, 2, 3, 5],
  thresholds: [75, 80], minWords: 3, minSeals: 3,
  text: {
    name: "Daily Trial", goal: "Earn three seals in four waves.", counter: "Seals",
    levels: { 75: "Practice", 80: "Standard" }, words: "{good} of {total}",
    rule: "Type at least 3 skill words per wave. Earn Good or better on {threshold}% of them.",
    bonus: "Earn all four seals.", title: "Steady Hand", missed: "Not enough seals",
    passed: "Daily Trial passed", suggest: "Try Practice at 75%", history: "Practice only",
  },
} as const;
export const SHORT_TEXT = {
  defeat: "You fell in battle", retreat: "Trial abandoned", retry: "Retry",
  review: "Review mistakes", best: "Personal best", unsaved: "Session only",
} as const;

export type Threshold = typeof DAILY_TRIAL.thresholds[number];
export type ShortActivity = { readonly v: 1; readonly runId: string; readonly attempt: number } & (
  | { readonly id: "twin-tide" }
  | { readonly id: "daily-trial"; readonly day: number; readonly threshold: Threshold; readonly practiceOnly: boolean }
);

/** The simulation and save reader share the same calendar, without a clock. */
export function validDay(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 10000101 || value > 99991231) return false;
  const year = Math.floor(value / 10000);
  const month = Math.floor(value / 100) % 100;
  const day = value % 100;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day >= 1 && day <= ([31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0);
}
