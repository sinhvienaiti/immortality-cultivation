import { HAND, type Soul } from "../content/data/word-souls";
import { INFERRED } from "../content/data/word-souls-inferred";

export const SOULS = Object.keys(HAND) as Soul[];
const index = new Map<string, Soul>();
for (const group of [INFERRED, HAND] as Partial<Record<Soul, string>>[]) {
  for (const soul of SOULS) {
    const list = group[soul];
    if (list) for (const word of list.split(" ")) index.set(word, soul);
  }
}

/** Resolve once on assignment. A custom deck can contain words outside the shared catalogue. */
export function soulOf(text: string): Soul {
  return index.get(text) ?? "calm";
}
