/**
 * A finished word goes home: picture and sound read these same numbers, in ms from the last letter. They are the sound's
 * own table (src/audio/soul-absorb.ts of games/.wt-ic-hon-am-2, 27/12); when the two are merged, import that one.
 * Letters burst and are drawn in, one held breath of silence (`gap`), then the hit: energy, flash and sound on one frame.
 */
export const SOUL_ABSORB_MS = {
  release: 20, hit: 440, hitFast: 400, hitFull: 370, goldHit: 520,
  gap: 35, milestoneGap: 60, merge: 120,
  /** After the hit: qi opens, folds back in and settles. */
  settle: 620,
} as const;
const elemental = { ...SOUL_ABSORB_MS, hit: 640, hitFast: 580, hitFull: 540, goldHit: 700 };
export interface SoulHit { readonly hit: number; readonly gap: number }

/** When a word with this streak lands. `last`: how long ago the word before it lands or landed (negative: still to come). */
export function soulHit(chain: number, last = Infinity, struck = false): SoulHit {
  const T = struck ? elemental : SOUL_ABSORB_MS, mile = chain >= 10 && chain % 10 === 0;
  const hit = mile ? T.hit : chain > 10 ? T.hitFull : chain >= 5 ? T.hitFast : T.hit;
  return { hit: hit + last < T.merge ? T.merge - last : hit, gap: mile ? T.milestoneGap : T.gap };
}
export const soulAbsorbEndMs = (h: SoulHit) => h.hit + SOUL_ABSORB_MS.settle;
/** Drops of an ordinary word (a golden sentence will bring its own count). */
export const soulDrops = (letters: number) => Math.min(9, Math.max(5, letters + 2));
/** Souls of this word already received at `ms`: the counter moves on the hit. */
export const soulsReceived = (ms: number, gain: number, h: SoulHit) => ms >= h.hit ? gain : 0;
