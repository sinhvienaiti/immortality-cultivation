/** Pages where words have to be found: fill the gaps, order a sentence, recall a word from its meaning, write what is heard. Pure. */
import type { RngStream } from "../../kit/platform/rng";
import { SPECIAL } from "../rules";
import { reviewable } from "./review";
import { bare, shuffled } from "./texts";

export type SpecialKind = "cloze" | "order" | "recall" | "listen";
export interface Range { readonly from: number; readonly to: number }
export interface Special {
  readonly kind: SpecialKind;
  readonly words: readonly string[];
  /** Places the player has to find. */
  readonly hidden: ReadonlySet<number>;
  /** Order pages: each sentence, and its hidden places in the mixed order they are shown in. */
  readonly sentences: readonly (Range & { readonly tiles: readonly number[] })[];
}

/** Random words, all of them to be found by their meaning or their sound. */
export const findPage = (kind: "recall" | "listen", words: readonly string[]): Special =>
  ({ kind, words, hidden: new Set(words.flatMap((word, i) => (reviewable(bare(word)) ? [i] : []))), sentences: [] });

const ENDS = /[.!?]["')]*$/;

export function sentencesOf(words: readonly string[]): Range[] {
  const out: Range[] = [];
  let from = 0;
  words.forEach((word, i) => { if (ENDS.test(word) || i === words.length - 1) { out.push({ from, to: i }); from = i + 1; } });
  return out;
}

/** A few sentences in a row with some of the lesson's own words hidden. */
export function clozePage(words: readonly string[], lesson: readonly string[], rng: RngStream): Special | null {
  const sentences = sentencesOf(words);
  // Only starts with enough text after them.
  const starts = sentences.filter((s) => words.length - s.from >= SPECIAL.clozeWords);
  const first = starts.length === 0 ? 0 : starts[rng.int(0, starts.length - 1)]!.from;
  const last = sentences.find((s) => s.to - first + 1 >= SPECIAL.clozeWords)?.to ?? words.length - 1;
  const part = words.slice(first, last + 1);
  const names = part.map(bare);
  const places = shuffled(part.map((_, i) => i).filter((i) => i > 0 && reviewable(names[i]!)), rng);
  const wanted = new Set(lesson.map(bare));
  const hidden = new Set<number>();
  const used = new Set<string>();
  const room = Math.max(1, Math.round(part.length * SPECIAL.clozeShare));
  for (const ok of [(name: string) => wanted.has(name), (name: string) => name.length >= SPECIAL.longWord]) for (const i of places) {
    const name = names[i]!;
    // Never two in a row: the words around a gap are what it is found by.
    if (hidden.size >= room || !ok(name) || used.has(name) || hidden.has(i - 1) || hidden.has(i + 1)) continue;
    hidden.add(i);
    used.add(name);
  }
  return hidden.size === 0 ? null : { kind: "cloze", words: part, hidden, sentences: [] };
}

/** Short sentences with every word but the first mixed up. */
export function orderPage(words: readonly string[], rng: RngStream): Special | null {
  const { min, max, sentences: count } = SPECIAL.order;
  const fit = sentencesOf(words).filter((s) => {
    const length = s.to - s.from + 1;
    return length >= min && length <= max && !words.slice(s.from, s.to + 1).some((word) => /["()]/.test(word));
  });
  if (fit.length === 0) return null;
  const out: string[] = [];
  const hidden = new Set<number>();
  const sentences = shuffled(fit, rng).slice(0, count).map((s) => {
    const from = out.length;
    out.push(...words.slice(s.from, s.to + 1));
    const places = Array.from({ length: out.length - from - 1 }, (_, i) => from + 1 + i);
    for (const i of places) hidden.add(i);
    let tiles = shuffled(places, rng);
    if (tiles.every((place, i) => place === places[i])) tiles = tiles.reverse();
    return { from, to: out.length - 1, tiles };
  });
  return { kind: "order", words: out, hidden, sentences };
}
