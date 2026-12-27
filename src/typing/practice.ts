import type { Loadout, Preset } from "../content/types";
import { slotWordRules } from "./skill-lanes";
import { meanLengthX10, slotLengths } from "./slots";

/** Keep the first wave's introductions early enough for two spaced returns, even at high E. */
export const PRACTICE = { balanceBelowWpm: 45, perMatch: 3, gapMs: 10_000, lastIntroMs: 40_000, repeatLimit: 5, retryMatches: 3 } as const;

export function practiceLengths(loadout: Loadout, wpm: number, preset: Preset): readonly [number, number] {
  const rules = slotWordRules(loadout);
  const slot = ([1, 2, 3, 4, 5] as const).find(id => rules[id].fresh)!;
  return slotLengths({ kind: "slot", slot, preset, wpm, wave: 1, rule: rules[slot] });
}

/** Later mistypes are local only (§17). Keep them available across immediate retries on this page. */
export function rememberMistakes(pending: Map<string, number>, words: readonly { wordId: string; count: number; errors: number }[]): void {
  for (const [id, left] of pending) {
    if (left <= 1) pending.delete(id);
    else pending.set(id, left - 1);
  }
  for (const word of words) {
    if (word.errors > 0) pending.set(word.wordId, PRACTICE.retryMatches);
    else if (word.count > 0) pending.delete(word.wordId);
  }
}

/** Only reviews incur debt. A shorter deal can pay it off, never bank credit. */
export function reviewDebt(previous: number, wpm: number, length: number, retry: boolean): number {
  const delta = length * 10 - meanLengthX10(wpm);
  return Math.max(0, previous + (retry ? delta : Math.min(0, delta)));
}
