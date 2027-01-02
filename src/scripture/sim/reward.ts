/** Reward tables as functions (section 5.2–5.5). Pure. */
import type { RngStream } from "../../kit/platform/rng";
import { CHEST, FLOW, MAX_REWARD_WPM, MORE, PACE, PAGE_GOAL_WORDS, PAGE_WORDS, REPEAT, SCORE, SETTLE } from "../rules";

export type ChestTier = 0 | 1 | 2 | 3 | 4;

/** Index into FLOW. */
export function flowTier(chain: number): number {
  let tier = 0;
  for (let i = 1; i < FLOW.length; i += 1) if (chain >= FLOW[i]!.chain) tier = i;
  return tier;
}
export const flowX = (chain: number): number => FLOW[flowTier(chain)]!.x;
/** One wrong word costs one tier, never the whole chain. */
export const dropChain = (chain: number): number => FLOW[Math.max(0, flowTier(chain) - 1)]!.chain;

/** `usual` null (first runs of a kind): 1. */
export function paceX(wpm: number, usual: number | null): number {
  if (usual === null || usual <= 0) return 1;
  const ratio = wpm / usual;
  return PACE.find((step) => ratio < step.below)!.x;
}

export const settleX = (accuracy: number): number => SETTLE.find((step) => accuracy >= step.from)?.x ?? 0;

/** `playedToday`: finished runs of this text today before this one. */
export const repeatX = (playedToday: number): number => REPEAT[Math.min(playedToday, REPEAT.length - 1)]!;
export const moreX = (runsInARow: number): number => 1 + Math.min(MORE.max, MORE.step * runsInARow);

export function wordInk(letters: number, chain: number, pace: number, boost: number): number {
  return Math.round(letters * flowX(chain) * pace * boost);
}

/** `wpm`: speed of the last ten seconds. */
export const wordPoints = (letters: number, chain: number, wpm: number, clean: boolean): number =>
  Math.round(letters * SCORE.letter * flowX(chain) * (1 + Math.min(MAX_REWARD_WPM, wpm) / 100) * (clean ? 1 : SCORE.slipped));

export type Grade = (typeof SCORE.grades)[number][0];
/** `score` without the bonus at the end. Null for a page too short to say anything. */
export function gradeOf(score: number, words: number, ms: number): Grade | null {
  if (words < SCORE.minWords || ms <= 0) return null;
  const rate = (score * 60_000) / ms;
  return SCORE.grades.filter(([, from]) => rate >= from).at(-1)?.[0] ?? null;
}

export function settleInk(ink: number, run: { accuracy: number; wpm: number; more: number; repeat: number; bonus: number }): number {
  if (run.wpm > MAX_REWARD_WPM) return 0;
  return Math.round(ink * settleX(run.accuracy) * run.more * run.repeat * run.bonus);
}

export function chestTier(ink: number, run: { words: number; wpm: number; usual: number | null; ms: number }): ChestTier {
  if (ink <= 0 || run.words < CHEST.minWords) return 0;
  const par = ((run.usual ?? run.wpm) * 5 * run.ms) / 60_000;
  if (par <= 0) return 0;
  const ratio = ink / par;
  let tier = 0;
  for (const step of CHEST.ratio) if (ratio >= step) tier += 1;
  return (run.words < CHEST.smallRunWords ? Math.min(1, tier) : tier) as ChestTier;
}

export interface Treasure { readonly id: string; readonly rarity: 1 | 2 | 3 | 4 }
export type ChestOption = { readonly kind: "treasure"; readonly id: string } | { readonly kind: "fragment"; readonly words: number };

/** Two unowned treasures of the chest's tier or below (rarest first) and a fragment; fragments fill the gaps. */
export function chestOptions(tier: ChestTier, all: readonly Treasure[], owned: readonly string[], rng: RngStream): ChestOption[] {
  if (tier === 0) return [];
  const left = all.filter((item) => item.rarity <= tier && !owned.includes(item.id));
  for (let i = left.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [left[i], left[j]] = [left[j]!, left[i]!];
  }
  left.sort((a, b) => b.rarity - a.rarity);
  const options: ChestOption[] = left.slice(0, CHEST.options - 1).map((item) => ({ kind: "treasure", id: item.id }));
  for (let n = 1; options.length < CHEST.options; n += 1) options.push({ kind: "fragment", words: CHEST.fragmentWords * tier * n });
  return options;
}

export const pagesOpen = (lifetime: number): number => PAGE_WORDS.filter((words) => lifetime >= words).length;

export type Goal =
  | { readonly kind: "page"; readonly page: number; readonly left: number }
  | { readonly kind: "flow"; readonly x: number; readonly left: number }
  | { readonly kind: "none" };

/** The one goal on screen. `rate`: how much of a page word each word is worth (a repeated text counts less). */
export function nextGoal(lifetime: number, chain: number, rate: number, live: boolean): Goal {
  const page = pagesOpen(Math.floor(lifetime));
  const at = PAGE_WORDS[page];
  const pageLeft = at === undefined ? Infinity : Math.ceil((at - lifetime) / rate - 1e-9);
  const step = FLOW[flowTier(chain) + 1];
  if (pageLeft <= PAGE_GOAL_WORDS || !live || step === undefined) {
    return at === undefined ? { kind: "none" } : { kind: "page", page, left: pageLeft };
  }
  return { kind: "flow", x: step.x, left: step.chain - chain };
}
