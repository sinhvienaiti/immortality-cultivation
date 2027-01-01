import type { ModeDefinition } from "../content/data/stage-m0a";
import { BORROWED_V1, type ShortActivity, type Threshold } from "../content/data/short-modes";
import type { SkillSet } from "../content/types";

export interface ShortSession {
  readonly activity: ShortActivity;
  readonly seed: number;
}

export function utcDay(now: number): number | null {
  const d = new Date(now);
  const y = d.getUTCFullYear();
  return y >= 1000 && y <= 9999 ? y * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate() : null;
}

/** On retry keep the challenge, even after midnight. Only a fresh entry rolls a new one. */
export function openShortSession(mode: Pick<ModeDefinition, "goal" | "id">, now: number, lastDay: number, threshold: Threshold,
  seed: number, runId: string, previous?: ShortSession): ShortSession | undefined {
  if (!mode.goal) return;
  const attempt = (previous?.activity.attempt ?? 0) + 1;
  const common = { v: mode.goal.v, attempt, runId };
  if (mode.goal.id === "twin-tide") {
    return { seed: previous?.seed ?? seed, activity: { ...common, id: mode.goal.id } };
  }
  const today = utcDay(now);
  const retry = previous?.activity.id === "daily-trial" ? previous.activity : undefined;
  const day = retry?.day ?? today ?? (lastDay || 20261226);
  const rollback = today === null || today < lastDay;
  const practiceOnly = rollback || day !== today || retry?.practiceOnly === true;
  return { seed: day, activity: { ...common, id: mode.goal.id, day, practiceOnly,
    threshold: rollback ? 75 : threshold } };
}

export function shortLoadout(skills: SkillSet = BORROWED_V1) {
  return { guard: "ward", tamPhap: "kiem-tam", skills } as const;
}
