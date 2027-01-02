/** Text choice: a shuffle bag that never repeats an item until all were drawn. Pure. */
import type { RngStream } from "../../kit/platform/rng";
import { DRESS } from "../rules";

export interface BagState { readonly left: readonly string[]; readonly last: string | null }
export const EMPTY_BAG: BagState = { left: [], last: null };

export function shuffled<T>(items: readonly T[], rng: RngStream): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Draws one id. Ids no longer in `all` are dropped; a refill never starts with the last id drawn. */
export function drawFromBag(all: readonly string[], bag: BagState, rng: RngStream): { id: string; bag: BagState } {
  if (all.length === 0) throw new Error("texts: empty bag");
  let left = bag.left.filter((id) => all.includes(id));
  if (left.length === 0) {
    left = shuffled(all, rng);
    if (left.length > 1 && left[0] === bag.last) left.push(left.shift()!);
  }
  const id = left[0]!;
  return { id, bag: { left: left.slice(1), last: id } };
}

/** `count` random words from the pool, bag by bag. */
export function randomWords(pool: readonly string[], count: number, rng: RngStream): string[] {
  const unique = [...new Set(pool)];
  const out: string[] = [];
  let bag = EMPTY_BAG;
  // Walk whole shuffles instead of re-filtering the bag per word.
  while (out.length < count) {
    const first = drawFromBag(unique, { left: [], last: bag.last }, rng);
    out.push(first.id, ...first.bag.left);
    bag = { left: [], last: out[out.length - 1]! };
  }
  return out.slice(0, count);
}

export interface Dress { readonly punctuation: boolean; readonly numbers: boolean }

/** Puts numbers among random words and writes them as sentences. */
export function dressWords(words: readonly string[], dress: Dress, rng: RngStream): string[] {
  const length = () => rng.int(DRESS.sentence[0], DRESS.sentence[1]);
  let left = length();
  let first = true;
  return words.map((plain, i) => {
    const word = dress.numbers && rng.int(1, DRESS.numberEvery) === 1 ? String(rng.int(0, 10 ** rng.int(1, 4) - 1)) : plain;
    if (!dress.punctuation) return word;
    const start = first ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    left -= 1;
    first = left <= 0 || i === words.length - 1;
    if (first) { left = length(); return start + "...?!"[rng.int(0, 4)]!; }
    const roll = rng.int(1, 30);
    return roll <= 4 ? start + "," : roll === 5 ? start + ";" : roll === 6 ? start + ":" : roll === 7 ? '"' + start + '"' : roll === 8 ? "(" + start + ")" : start;
  });
}

/** A word as the dictionary and the review list know it: lower case, no punctuation around it. */
export const bare = (word: string): string => word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** The same words always give the same id, so the same-day repeat rule also holds for the player's own text. */
export function textIdOf(words: readonly string[]): string {
  let hash = 0x811c9dc5;
  for (const c of words.join(" ")) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  return "text-" + (hash >>> 0).toString(36);
}

/** Plain keyboard characters only, single spaces: everything left can be typed on a US layout. */
export function toWords(text: string): string[] {
  return text
    .normalize("NFKC")
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/\s*[—]\s*/g, " - ")
    .replace(/[‐‑‒–−]/g, "-")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[^\x21-\x7e\s]/g, "")
    .split(/\s+/)
    .filter((word) => word !== "");
}
