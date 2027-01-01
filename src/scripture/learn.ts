/** What the page teaches goes to the portal's learning core through the kit bridge; alone, it waits in this mode's own queue. */
import { gameStorage } from "../app/storage";
import { createLearningBridge, type LearningBridge } from "../kit/learning/bridge";
import { normalizeLearningEntityId, type LearningEvent } from "../kit/learning/events";
import { textHasBlockedWord } from "../kit/vocab/content-filter";
import type { Glosses } from "./data/gloss";
import type { WordState } from "./sim/engine";
import { reviewable } from "./sim/review";

/** The id the portal knows the game by; the mode has none of its own. */
const GAME_ID = "immortality-cultivation";
/** Apart from the game's queue, so a long page cannot push battle events out of it. */
export const QUEUE_KEY = GAME_ID + ":scripture:learning-queue:v1";

/** One event per dictionary word and page: its first time through. `hinted`: places whose meaning was on screen. */
export function learningEvents(words: readonly WordState[], glosses: Glosses, hinted: ReadonlySet<number>, occurredAt: string): LearningEvent[] {
  const seen = new Set<string>();
  const events: LearningEvent[] = [];
  glosses.spans.forEach((span, i) => {
    if (span === null || !span.exact || span.from !== i || seen.has(span.key)) return;
    const part = words.slice(span.from, span.to + 1);
    if (!part.every((word) => word.done)) return;
    seen.add(span.key);
    const correct = part.every((word) => word.correct && !word.slipped);
    const from = words[span.from - 1]?.times.at(-1) ?? part[0]!.times[0];
    const to = part.at(-1)!.times.at(-1);
    events.push({
      version: 1, entityType: "vocabulary", entityId: normalizeLearningEntityId(span.key), gameId: GAME_ID, activityType: "typing",
      result: correct ? "correct" : "wrong", occurredAt,
      ...(from === undefined || to === undefined ? {} : { responseMs: Math.max(0, Math.round(to - from)) }),
      hintUsed: part.some((_, n) => hinted.has(span.from + n)), replayUsed: false, expectedAnswer: glosses.entries.get(span.key)!.en,
      ...(correct ? {} : { errorType: "spelling" as const }),
    });
  });
  return events;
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
