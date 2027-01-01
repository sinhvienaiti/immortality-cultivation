/** What the page teaches goes to the portal's learning core through the kit bridge; alone, it waits in this mode's own queue. */
import { gameStorage } from "../app/storage";
import { createLearningBridge, type LearningBridge } from "../kit/learning/bridge";
import { normalizeLearningEntityId, type LearningEvent } from "../kit/learning/events";
import { textHasBlockedWord } from "../kit/vocab/content-filter";
import type { Glosses } from "./data/gloss";
import type { WordState } from "./sim/engine";
import { reviewable } from "./sim/review";
import type { Special } from "./sim/special";
import { textIdOf } from "./sim/texts";

/** The id the portal knows the game by; the mode has none of its own. */
const GAME_ID = "immortality-cultivation";
/** Apart from the game's queue, so a long page cannot push battle events out of it. */
export const QUEUE_KEY = GAME_ID + ":scripture:learning-queue:v1";

/**
 * One event per dictionary word and page: its first time through. `hinted`: places whose meaning was on screen.
 * `special`: hidden words are a harder exercise, where the meaning or the sound is the question and a shown
 * letter the hint; `replayed`: places heard more than once; an order page is about its sentences, not its words.
 */
export function learningEvents(words: readonly WordState[], glosses: Glosses, hinted: ReadonlySet<number>, occurredAt: string, special: Special | null = null, passage = "", replayed: ReadonlySet<number> = new Set()): LearningEvent[] {
  if (special?.kind === "order") return sentenceEvents(words, special, occurredAt, passage);
  const seen = new Set<string>();
  const events: LearningEvent[] = [];
  const hidden = (i: number) => special?.hidden.has(i) === true;
  // A hidden word speaks for itself, even if the page has it in the open too.
  const order = glosses.spans.map((_, i) => i).sort((a, b) => Number(hidden(b)) - Number(hidden(a)) || a - b);
  for (const i of order) {
    const span = glosses.spans[i]!;
    if (span === null || !span.exact || span.from !== i || seen.has(span.key)) continue;
    const part = words.slice(span.from, span.to + 1);
    if (!part.every((word) => word.done)) continue;
    seen.add(span.key);
    const correct = part.every((word) => word.correct && !word.slipped);
    const from = words[span.from - 1]?.times.at(-1) ?? part[0]!.times[0];
    const to = part.at(-1)!.times.at(-1);
    events.push({
      version: 1, entityType: "vocabulary", entityId: normalizeLearningEntityId(span.key), gameId: GAME_ID, activityType: hidden(i) ? special!.kind : "typing",
      result: correct ? "correct" : "wrong", occurredAt,
      ...(from === undefined || to === undefined ? {} : { responseMs: Math.max(0, Math.round(to - from)) }),
      hintUsed: hidden(i) ? part.some((word) => word.hint > 0) : part.some((_, n) => hinted.has(span.from + n)), replayUsed: part.some((_, n) => replayed.has(span.from + n)), expectedAnswer: glosses.entries.get(span.key)!.en,
      ...(correct ? {} : { errorType: "spelling" as const }),
    });
  }
  return events;
}

/** One event per sentence put in order to its end. */
function sentenceEvents(words: readonly WordState[], special: Special, occurredAt: string, passage: string): LearningEvent[] {
  return special.sentences.flatMap(({ from, to }) => {
    const part = words.slice(from, to + 1);
    if (!part.every((word) => word.done)) return [];
    const found = part.slice(1);
    return [{
      version: 1 as const, entityType: "sentence" as const, entityId: normalizeLearningEntityId(passage + ":" + textIdOf(part.map((word) => word.target))), gameId: GAME_ID, activityType: "sentence-builder",
      result: found.every((word) => word.correct && !word.slipped) ? "correct" as const : "wrong" as const, occurredAt,
      responseMs: Math.max(0, Math.round((part.at(-1)!.times.at(-1) ?? 0) - (part[0]!.times[0] ?? 0))),
      hintUsed: found.some((word) => word.hint > 0), replayUsed: false, expectedAnswer: part.map((word) => word.target).join(" "),
    }];
  });
}

export class Learning {
  private readonly bridge: LearningBridge;
  /** While a page is sent the queue lives in memory: one write, not one per word. */
  private batch: { value: unknown; changed: boolean } | null = null;

  constructor() {
    this.bridge = createLearningBridge({
      gameId: GAME_ID,
      queueKey: QUEUE_KEY,
      storage: {
        readJson: (key) => (this.batch === null ? gameStorage.readJson(key) : this.batch.value),
        writeJson: (key, value) => {
          if (this.batch === null) return gameStorage.writeJson(key, value);
          this.batch = { value, changed: true };
          return true;
        },
      },
    });
  }

  send(events: readonly LearningEvent[]): void {
    if (events.length === 0) return;
    this.batch = { value: gameStorage.readJson(QUEUE_KEY), changed: false };
    for (const event of events) this.bridge.sendAttempt(event);
    const { value, changed } = this.batch;
    this.batch = null;
    if (changed) gameStorage.writeJson(QUEUE_KEY, value);
  }

  /** Words the portal says are due, from every game; none when played alone. */
  async due(): Promise<string[]> {
    if (!this.bridge.embedded) return [];
    try {
      const result = (await this.bridge.query({ entityType: "vocabulary", sort: "smart-priority", page: 1, pageSize: 25, filters: { dueOnly: true } })) as { items?: unknown } | null;
      return (Array.isArray(result?.items) ? result.items : []).flatMap((item: { entityId?: unknown } | null) =>
        typeof item?.entityId === "string" && reviewable(item.entityId) && !textHasBlockedWord(item.entityId) ? [item.entityId] : []);
    } catch (error) {
      console.warn("scripture: the portal gave no review words.", error);
      return [];
    }
  }

  dispose(): void { this.bridge.dispose(); }
}
