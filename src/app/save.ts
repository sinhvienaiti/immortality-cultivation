/** Match persistence (canon §23). Learning and progress are independent. */
import { commitBattle, saveResult, type ReplayRetry } from "./reward-journal";
import type { BattleTicket } from "./reward-battle";
import type { GoalResult } from "./goals";
import type { MatchRunner } from "./match";
import type { Settlement } from "./progress";
import { saveReplay } from "./replay-store";
import type { SkillProfile } from "../kit/balance/profile";
import { commitProgress, encode, loadKey, MAX_PROGRESS_CHARS, migrate, saveKey, type KeyStore, type NewWordsV1, type SettingsV1 } from "./storage";

export interface MatchSave {
  /** The profile after kit/balance updateSkill with this match's measures. */
  readonly skill: SkillProfile;
  /** The ledger snapshot after every `take` of this match (typing/new-word-ledger.ts). */
  readonly newWords: NewWordsV1;
}

/** After a match (win, loss or retreat): learning results never wait on this (canon §23.1). */
export function saveAfterMatch(save: MatchSave, nowMs: number = Date.now(), store?: KeyStore): { readonly skill: boolean; readonly newwords: boolean } {
  return {
    skill: saveKey("skill", save.skill, nowMs, store),
    newwords: saveNewWords(save.newWords, nowMs, store),
  };
}

/** `.newwords` after the ledger took a word (canon §6.4: the sliding window survives a reload); entries over 20 minutes old are dropped. */
export function saveNewWords(snapshot: NewWordsV1, nowMs: number = Date.now(), store?: KeyStore): boolean {
  return saveKey("newwords", snapshot, nowMs, store);
}

export function loadSettings(store?: KeyStore): SettingsV1 {
  return loadKey("settings", store).value;
}

export function saveSettings(settings: SettingsV1, store?: KeyStore, patch?: Partial<SettingsV1>,
  previousKeys?: SettingsV1["keymap"]): boolean {
  return saveKey("settings", settings, Date.now(), store, patch, previousKeys);
}

/** Single JSON file. No deck, replay, typed text, settings or personal profile. */
export function exportProgress(store?: KeyStore): string {
  const save = loadKey("save", store).value;
  if (!save.rewards?.debt && !save.rewards?.pointsDue) return encode("save", save, 0);
  const { debt, firstDue, firstMissed, pointsDue, ...rewards } = save.rewards;
  return encode("save", { ...save, rewards }, 0);
}

/** Replace, never add balances. Keep the destination in the rotation, with a local revision sequence. */
export async function importProgress(text: string, store?: KeyStore): Promise<boolean> {
  if (text.length > MAX_PROGRESS_CHARS) return false;
  const imported = migrate("save", text, true);
  if (!imported) return false;
  // A progress export carries no private word book. Keep the destination's local pointer.
  return commitProgress(current => {
    if (!imported.rewards && !current.rewards?.book && !current.rewards?.debt && !current.rewards?.pointsDue) return imported;
    const rewards = imported.rewards ?? current.rewards!;
    return { ...imported, rewards: { ...rewards, book: current.rewards?.book ?? null,
      debt: current.rewards?.debt, pointsDue: current.rewards?.pointsDue, firstDue: current.rewards?.firstDue,
      firstMissed: current.rewards?.firstMissed } };
  }, store);
}

export { saveResult };

/** The finished runner is immutable. Defer even copying its log until after the results frame. */
export async function saveFinishedMatch(summary: Settlement, runner: Pick<MatchRunner, "replay">, store?: KeyStore,
  evidence?: GoalResult | BattleTicket) {
  const replayAhead = new Set<string>();
  const retry: ReplayRetry = { ahead: replayAhead };
  const pending = evidence && "data" in evidence
    ? commitBattle({ summary, ticket: evidence }, store, undefined, replayAhead, retry) : undefined;
  const goals = evidence && "plan" in evidence ? evidence : undefined;
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const progress = await (pending ?? saveResult(summary, store, goals, undefined, retry));
  try {
    if (!progress) {
      // Bind just the immutable log, never the runner, trial keys or results screen.
      if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        const { header, body, tail } = runner.replay();
        if (tail.length) retry.save = saveReplay.bind(null, summary.id, { header, body, tail }, store, replayAhead,
          summary.mode === "survival" ? { endedMs: summary.endedMs, prior: retry.prior } : undefined);
      }
      return { progress, replay: false };
    }
    return { progress, replay: await saveReplay(summary.id, runner.replay(), store, replayAhead) };
  } catch { return { progress, replay: false }; }
}
