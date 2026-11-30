/** T6 application boundary: local human results wait for realm-close; bot answers are drafts only. */
import type { DeckWord, SimEvent, TrialKey, TrialResult } from "../content/types";
import type { TrialSheet } from "./trial-build";
import type { LearningSession } from "./learning";
import type { MatchRunner } from "./match";
import { scoreTrial, trialKeysDigest, type TrialItemScore } from "./trial-score";
import type { TrialSources } from "./trial-sources";

interface TrialRecordBase {
  readonly seat: number;
  readonly uid: number;
  readonly sheet: TrialSheet;
  readonly elapsedMs: number;
  readonly quit?: boolean;
}
export type TrialRecord = TrialRecordBase & (
  | { readonly bot: false; readonly keys: readonly TrialKey[]; readonly answers?: never }
  | { readonly bot: true; readonly keys: readonly TrialKey[]; readonly answers?: never }
  | { readonly bot: true; readonly answers: readonly TrialItemScore[]; readonly keys?: never }
);
export interface TrialLearning {
  submit(record: TrialRecord): boolean;
  timeout(command: TrialResult): boolean;
  onEvents(events: readonly SimEvent[]): void;
}

/** Intersect sheet provenance with the authoritative match deck (HC1), including cold-start assumed words. */
export function eligibleTrialSheet(sheet: TrialSheet, deck: readonly DeckWord[]): TrialSheet {
  const eligible = new Set(deck.filter(w => w.group !== "new" || w.assumed).map(w => w.wordId));
  return { ...sheet, encounteredWordIds: (sheet.encounteredWordIds ?? []).filter(id => eligible.has(id)) };
}

export function createTrialLearning(options: {
  readonly runner: MatchRunner;
  readonly learning: LearningSession;
  readonly localSeat: number;
  readonly versions: TrialSources["versions"];
}): TrialLearning {
  const { runner, learning, localSeat, versions } = options;
  const pending = new Map<number, TrialRecord>();
  const recordKeys = (seat: number, uid: number, keys: readonly TrialKey[]): void => runner.recordTrialKeys({
    seat, uid, keys, vocabVersion: versions.vocabulary, textsVersion: versions.typingTexts,
  });
  return {
    submit(record) {
      const seat = runner.header.seats.find(s => s.seat === record.seat);
      // An explicitly bot-marked record or an actual bot seat can never take the human path.
      if (record.bot || seat?.human === false) {
        if (!record.bot) return false;
        learning.trial(record, runner.header.deck);
        return true;
      }
      const realm = runner.world.talismans?.realm;
      if (!seat || record.seat !== localSeat || !realm || realm.uid !== record.uid || !realm.waitingSeats.includes(record.seat)) return false;
      const keys = record.keys.map(k => ({ ...k }));
      const { corrected: _corrected, ...score } = scoreTrial(record.sheet, keys, record.elapsedMs);
      if (!runner.send({ type: "trial-result", seat: record.seat, uid: record.uid, ...score, quit: record.quit === true })) return false;
      // Snapshot view-owned data now: rendering may clear/reuse it before the closing tick.
      const sheet: TrialSheet = structuredClone(record.sheet);
      pending.set(record.uid, { ...record, keys, sheet });
      recordKeys(record.seat, record.uid, keys);
      return true;
    },
    timeout(command) {
      if (!command.timedOut) return false;
      if (!runner.send({ ...command, keysDigest: trialKeysDigest([]) })) return false;
      recordKeys(command.seat, command.uid, []);
      return true;
    },
    onEvents(events) {
      for (const event of events) if (event.type === "realm-close") {
        const record = pending.get(event.uid);
        if (!record) continue;
        pending.delete(event.uid);
        learning.trial(record, runner.header.deck);
        learning.flush();
      }
    },
  };
}
