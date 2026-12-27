import { PACE } from "../content/rules";
import type { DeckWord, LiveWord, SimCommand, TalismansState } from "../content/types";

declare module "../content/types" {
  interface ReplayHeader {
    /** Opt in to timed, exact suffixes. Older headers have no such field. */
    readonly carry?: 1;
  }
  interface WordsState {
    readonly carry?: Carry[];
  }
}

const MAX_US = 2_200_000;

interface Stroke {
  readonly letter: number;
  readonly tick: number;
  readonly previous: number;
  // Lossless for responseMs without putting floats in hashed state.
  readonly ms: string;
  readonly us: number;
  target: number;
}

export interface LockSnapshot {
  readonly a: number;
  readonly firstLocked: boolean;
  readonly firstTick: number;
  readonly lastTick: number;
  readonly touched: number;
  readonly pauseWave: number;
  readonly firstMs: string;
  readonly lastMs: string;
}

/** Only A touches the kit until B wins. Keep the original clock for every B key. */
export interface Alternative extends LockSnapshot {
  readonly b: number;
  readonly prefix: Stroke[];
  readonly shared: (Pick<Stroke, "letter" | "tick" | "previous" | "ms"> & Pick<RoutedKey, "origin" | "aim">)[];
}

export interface Carry {
  alternative?: Alternative;
  /** A mismatch can be erased without deleting the preceding tail letter. */
  correction?: { rest: string; held: Stroke[]; lock?: LockSnapshot };
  readonly beatUs: number;
  readonly gaps: number[];
  readonly held: Stroke[];
  limitUs: number;
  lastUs: number;
  rest: string;
}

/** Four beats of profile weight damp short samples. Ignore pauses and sub-key bursts. */
export function carryLimit(s: Carry, pacePm: number, spreadPm: number, capUs: number): number {
  let sum = 4 * s.beatUs;
  for (const gap of s.gaps) sum += gap;
  const mean = Math.round(sum / (4 + s.gaps.length));
  let deviation = 0;
  for (const gap of s.gaps) deviation += Math.abs(gap - mean);
  const spread = Math.round(deviation / (2 + s.gaps.length));
  return Math.max(250_000, Math.min(capUs, Math.round((pacePm * mean + spreadPm * spread) / 1000)));
}

function deadline(s: Carry): number {
  return carryLimit(s, 2500, 2500, MAX_US);
}

export function createCarry(wpm: number): Carry {
  const beatUs = Math.round(PACE.perCharS * 1_000_000 / (wpm > 0 ? wpm : PACE.unknownWpm));
  const state: Carry = { beatUs, gaps: [], held: [], limitUs: 0, lastUs: -1, rest: "" };
  state.limitUs = deadline(state);
  return state;
}

export function resetCarry(s: Carry, rest = ""): void {
  delete s.alternative;
  delete s.correction;
  s.held.length = 0;
  s.rest = rest;
}

export function copyCarry(s: Readonly<Carry>, rest: string): Carry {
  const { alternative, correction, ...clock } = s;
  return { ...clock, gaps: s.gaps.slice(), held: s.held.slice(), rest };
}

function expireHeld(s: Carry, us: number): void {
  while (s.held.length && us - s.held[0]!.us > MAX_US) s.held.shift();
}

export function backCarry(s: Carry, ms?: number): boolean {
  if (!s.correction && !s.rest && !s.held.length) return false;
  const us = ms === undefined ? s.lastUs : Math.round(ms * 1000);
  if (us < s.lastUs || us - s.lastUs > s.limitUs) {
    resetCarry(s);
    return false;
  }
  if (s.correction) {
    s.rest = s.correction.rest;
    s.held.splice(0, s.held.length, ...s.correction.held);
    delete s.correction;
    s.lastUs = us;
    expireHeld(s, us);
    return true;
  }
  expireHeld(s, us);
  const last = s.held.pop();
  if (last) {
    s.rest = String.fromCharCode(97 + last.letter) + s.rest;
    s.lastUs = us;
  }
  return true;
}

/** The current gap must be judged against earlier samples, never itself. */
export function takeCarry(s: Carry, letter: number, ms: number, tick = -1, previous = -1, target = -1): boolean {
  delete s.correction;
  const us = Math.round(ms * 1000);
  const gap = us - s.lastUs;
  if (s.lastUs < 0 || gap < 0 || gap > MAX_US || !Number.isSafeInteger(us)) {
    resetCarry(s);
    s.gaps.length = 0;
  } else {
    expireHeld(s, us);
    if (gap >= 40_000) {
      if (s.gaps.length === 8) s.gaps.shift();
      s.gaps.push(gap);
    }
  }
  const match = gap <= s.limitUs && s.rest.charCodeAt(0) === letter + 97;
  s.lastUs = Number.isSafeInteger(us) ? us : -1;
  s.limitUs = deadline(s);
  if (match) s.held.push({ letter, tick, previous, target, ms: String(ms), us });
  s.rest = match ? s.rest.slice(1) : "";
  return match;
}

/** Oldest eligible start wins. dropLive invalidates even same-tick re-deals. */
export function prefixStart(s: Carry, letter: number, live: readonly LiveWord[], fresh: LiveWord | null) {
  let prefix = String.fromCharCode(97 + letter);
  let start = s.held.length;
  for (let i = start - 1; i >= 0; i--) {
    const key = s.held[i]!;
    prefix = String.fromCharCode(97 + key.letter) + prefix;
    const word = live[key.target];
    if (word && word.kitSlot >= 0 && word.born <= key.tick && word.text.startsWith(prefix)) start = i;
  }
  const other = live[s.held[start]?.target ?? -1];
  return { start, alternative: fresh && other && other !== fresh ? other : null };
}

// MatchRunner.send is synchronous and returns no word state. A temporary output
// slot lets the router observe a later loss without a global or a sim → UI import.
// The router detaches it before returning. Only panel handoff data belongs in a replay.
export const carryReceipt = Symbol("carryReceipt");
export interface CarryReceipt {
  state?: Readonly<Carry>;
  locked?: Readonly<Pick<LiveWord, "text" | "typed">>;
  trials?: Readonly<Pick<TalismansState, "realm">>;
  deck?: readonly DeckWord[];
}

export type RoutedKey = Extract<SimCommand, { type: "key" }> & {
  [carryReceipt]?: CarryReceipt;
  /** A panel already handled the tail. Do not consume it twice on return. */
  readonly carryEnded?: 1;
  /** A partial panel tail returns to the sim before the first live key. */
  readonly carryResume?: Pick<Carry, "rest" | "lastUs" | "limitUs">;
};
