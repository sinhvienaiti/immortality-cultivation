/** Which words come back, and when: a wrong word is due at once, each clean return waits longer. Pure. */
import type { RngStream } from "../../kit/platform/rng";
import { REVIEW } from "../rules";
import { bare, randomWords, shuffled } from "./texts";

export interface ReviewCard { readonly step: number; readonly due: number; readonly wrong: number }
export type ReviewDeck = Readonly<Record<string, ReviewCard>>;

/** Plain words only: "1990" or a lone letter teaches nothing. */
export const reviewable = (word: string): boolean => /^[a-z][a-z'-]+$/.test(word);

/** Each word typed to its end → was it clean every time? */
export function outcomes(words: readonly { readonly target: string; readonly done: boolean; readonly correct: boolean; readonly slipped: boolean }[]): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const word of words) {
    const name = bare(word.target);
    if (word.done && reviewable(name)) out.set(name, word.correct && !word.slipped && out.get(name) !== false);
  }
  return out;
}

export function noteOutcomes(deck: ReviewDeck, typed: ReadonlyMap<string, boolean>, now: number): ReviewDeck {
  const next = new Map(Object.entries(deck));
  for (const [word, clean] of typed) {
    const card = next.get(word);
    if (!clean) next.set(word, { step: 0, due: now, wrong: (card?.wrong ?? 0) + 1 });
    else if (card !== undefined && card.due <= now) {
      const days = REVIEW.days[card.step];
      if (days === undefined) next.delete(word);
      else next.set(word, { ...card, step: card.step + 1, due: now + days * 86_400_000 });
    }
  }
  const all = [...next];
  // Past the cap the words slipped on least go first.
  return Object.fromEntries(all.length <= REVIEW.keep ? all : all.sort((a, b) => b[1].wrong - a[1].wrong || a[1].due - b[1].due).slice(0, REVIEW.keep));
}

/** Words due now: the most slipped first, then the longest waiting. */
export const dueWords = (deck: ReviewDeck, now: number): string[] =>
  Object.entries(deck).filter(([, card]) => card.due <= now).sort((a, b) => b[1].wrong - a[1].wrong || a[1].due - b[1].due).map(([word]) => word);

/** How much of a page `count` due words make, each written twice. */
export const reviewShare = (count: number): number => Math.min(1, (2 * Math.min(count, REVIEW.words)) / REVIEW.minWords);

/** Every due word twice, filled up with fresh words. */
export function reviewPage(due: readonly string[], pool: readonly string[], rng: RngStream): string[] {
  const chosen = [...new Set(due)].slice(0, REVIEW.words);
  const passes = [...shuffled(chosen, rng), ...shuffled(chosen, rng)];
  const fresh = randomWords(pool.filter((word) => !chosen.includes(word)), Math.max(0, REVIEW.minWords - passes.length), rng);
  // Two whole passes, so a word is seldom met twice in a row; fresh words are spread between them.
  const words = [...passes];
  for (const word of fresh) words.splice(rng.int(0, words.length), 0, word);
  return words;
}
