/** Text choice: a shuffle bag that never repeats an item until all were drawn. Pure. */
import type { RngStream } from "../../kit/platform/rng";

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

/** Plain keyboard characters only, single spaces: everything left can be typed on a US layout. */
export function toWords(text: string): string[] {
  return text
    .normalize("NFKC")
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/\s*[—]\s*/g, " - ")
    .replace(/[‐‑‒–−]/g, "-")
    .normalize("NFD")
    .replace(/[^\x21-\x7e\s]/g, "")
    .split(/\s+/)
    .filter((word) => word !== "");
}
