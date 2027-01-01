import { lightning, tribulation } from "../sim/tribulation";
import { isDeckText } from "../typing/deck";
import { cultivationStatus, promote } from "./cultivation-progress";
import { gameStorage, commitProgress, loadKey, type KeyStore } from "./storage";
import { readBook, type ReviewWord } from "./garden-book";
import type { DeckSource, MatchWord } from "./learning";

export function trialWords(book: readonly ReviewWord[], source: DeckSource | null, recent: readonly MatchWord[], now: number) {
  const words = new Set<string>();
  for (const w of recent) if (w.errors || w.sloppy) words.add(w.text);
  for (const w of book) if (w.missed) words.add(w.text);
  for (const w of recent) if (w.wasDue) words.add(w.text);
  for (const w of book) if (w.due <= now) words.add(w.text);
  if (source && !source.fallback) {
    for (const w of source.records) if (w.group === "due" || w.group === "weak") words.add(w.text);
  }
  return [...words].filter(isDeckText);
}

export function openTribulation(words: readonly string[], wpm: number, store?: KeyStore) {
  const { realm, ready } = cultivationStatus(loadKey("save", store).value);
  if (!ready) return { reason: "not-ready" } as const;
  const bolts = lightning(words, wpm);
  if (!bolts.length) return { reason: "no-words" } as const;
  let trial = tribulation(bolts);
  return {
    name: "Tribulation", realm,
    status: () => trial.status(),
    advance: (tick: number, key?: string) => trial.advance(tick, key),
    retry() {
      if (trial.status().state === "failed") trial = tribulation(bolts);
      return trial.status();
    },
    claim() {
      if (trial.status().state !== "passed") return Promise.resolve(false);
      return commitProgress(save => promote(save, realm), store);
    },
  } as const;
}

// Called by a results host after the deferred match save. No input or clock
// from the next battle is consumed by this standalone activity.
export function cultivationHost(context: () => { source: DeckSource | null; recent: readonly MatchWord[]; wpm: number }) {
  let pending = Promise.resolve(true);
  return {
    watch(saved: Promise<{ progress: boolean }>) { pending = saved.then(result => result.progress); },
    async read() {
      const saved = await pending;
      return { saved, ...cultivationStatus(loadKey("save").value) };
    },
    async open() {
      if (!await pending) return { reason: "save-failed" } as const;
      const { source, recent, wpm } = context();
      return openTribulation(trialWords(readBook(gameStorage), source, recent, Date.now()), wpm);
    },
  };
}
