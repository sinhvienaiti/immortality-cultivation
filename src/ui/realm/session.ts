/** View and grading share the final-string key interpreter. */
import type { TrialSheet } from "../../app/trial-build";
import type { TrialKey } from "../../content/types";
import { readTrial } from "../../app/trial-score";
export type RealmProgress = ReturnType<typeof readTrial>["progress"];
export function readProgress(sheet: TrialSheet, keys: readonly TrialKey[]): RealmProgress {
  return readTrial(sheet, keys, false).progress;
}
export function liveAccuracy(sheet: TrialSheet, p: RealmProgress): number {
  const answer = sheet.kind === "scripture" ? sheet.items.map(i=>i.answer).join(" ").split(" ")[p.item] : sheet.items[p.item]?.answer.toLowerCase();
  const right = [...p.current].filter((c,i)=>c===answer?.[i]).length;
  const total = p.total + p.current.length;
  return total ? (p.right+right)*100/total : 100;
}
