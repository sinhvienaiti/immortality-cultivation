/**
 * The run: keys in, state and events out (section 7). Pure and replayable:
 * the same config and the same inputs give the same events, however often the
 * page ticks. Times are whole ms of any steady clock; the engine keeps its own
 * active clock, which stands still when the player is idle or away.
 */
import { RngStream } from "../../kit/platform/rng";
import type { ScriptureMode, ScriptureResult } from "../contract";
import { GOLDEN, IDLE_MS, MAX_EXTRA, PACE_MIN_MS, PACE_WINDOW_MS, SURGE } from "../rules";
import { chestTier, dropChain, flowTier, paceX, settleInk, wordInk } from "./reward";
import { accuracyOf, consistencyOf, rawOf, wpmOf } from "./score";
import { bare } from "./texts";

export interface EngineConfig {
  readonly seed: number;
  readonly mode: ScriptureMode;
  readonly size: number;
  readonly textId: string | null;
  /** Long enough for the whole run: time runs end early if the words run out. */
  readonly words: readonly string[];
  /** Median WPM of the player's recent runs of this kind, or null. */
  readonly usual: number | null;
  /** "One more page" multiplier. */
  readonly more: number;
  /** Same-day repeat multiplier. */
  readonly repeat: number;
  /** Review multiplier; 1 on every other page. */
  readonly bonus: number;
}

export type EngineInput =
  | { readonly k: "char"; readonly c: string; readonly t: number }
  | { readonly k: "back" | "backWord" | "blur" | "tick"; readonly t: number };

export interface WordState {
  readonly target: string;
  typed: string;
  /** Any wrong key ever pressed on this word. */
  slipped: boolean;
  done: boolean;
  correct: boolean;
  /** Chain before this word was finished: going back to a wrong word restores it. */
  chainBefore: number;
  /** Active ms of each typed character. */
  times: number[];
}

export type RunSummary = Omit<ScriptureResult, "v" | "id" | "endedAt"> & {
  readonly ms: number;
  /** Before settlement. */
  readonly inkRaw: number;
  readonly seconds: readonly { readonly raw: number; readonly wpm: number; readonly errors: number }[];
};

export type EngineEvent =
  | { readonly type: "key"; readonly ok: boolean; readonly word: number; readonly pos: number }
  | { readonly type: "word"; readonly word: number; readonly correct: boolean; readonly clean: boolean; readonly ink: number; readonly total: number; readonly golden: boolean; readonly surge: boolean; readonly chain: number }
  | { readonly type: "chain"; readonly chain: number; readonly tier: number; readonly from: number }
  | { readonly type: "golden"; readonly phase: "shown" | "won" | "lost"; readonly word: number }
  | { readonly type: "surge"; readonly phase: "start" | "end" }
  | { readonly type: "end"; readonly summary: RunSummary };

export class Engine {
  readonly words: WordState[];
  index = 0;
  activeMs = 0;
  started = false;
  running = false;
  ended = false;
  chain = 0;
  bestChain = 0;
  ink = 0;
  correctWords = 0;
  cleanWords = 0;
  golden: number | null = null;
  /** Active ms the surge ends at, or null. */
  surgeEnd: number | null = null;

  private readonly goldenRng: RngStream;
  private readonly surgeRng: RngStream;
  private readonly limitMs: number;
  private clock = 0;
  private lastKey = 0;
  private rightKeys = 0;
  private allKeys = 0;
  private goodChars = 0;
  private readonly keysAt: number[] = [];
  private readonly errorsAt: number[] = [];
  private readonly goodAt: number[] = [];
  /** Active ms of every character that counts for WPM, in finishing order. */
  private goodTimes: number[] = [];
  private nextGolden: number;
  private nextSurge: number;
  private readonly missed = new Set<string>();
  private out: EngineEvent[] = [];

  constructor(readonly config: EngineConfig) {
    if (config.words.length === 0) throw new Error("engine: no words");
    this.words = config.words.map((target) => ({ target, typed: "", slipped: false, done: false, correct: false, chainBefore: 0, times: [] }));
    this.goldenRng = new RngStream(Math.imul(config.seed ^ 0x51ed270b, 0x9e3779b1));
    this.surgeRng = new RngStream(Math.imul(config.seed ^ 0x2f0b4c47, 0x85ebca6b));
    this.limitMs = config.mode === "time" ? config.size * 1000 : Infinity;
    this.nextGolden = this.goldenRng.int(GOLDEN.minMs, GOLDEN.maxMs);
    this.nextSurge = this.surgeRng.int(SURGE.minMs, SURGE.maxMs);
  }

  get leftMs(): number { return Math.max(0, this.limitMs - this.activeMs); }
  get wordsLeft(): number { return this.words.length - this.index; }
  get wpm(): number { return wpmOf(this.goodChars, this.activeMs); }
  get accuracy(): number { return accuracyOf(this.rightKeys, this.allKeys); }

  input(input: EngineInput): EngineEvent[] {
    this.out = [];
    if (this.ended) return this.out;
    const t = Math.round(input.t);
    this.advance(t);
    if (this.ended) return this.out;
    if (input.k === "blur") this.running = false;
    else if (input.k !== "tick") this.key(input, t);
    return this.out;
  }

  /** Moves the active clock to `t`, stopping at the idle limit and at the end of a time run. */
  private advance(t: number): void {
    if (this.running) {
      const until = Math.min(t, this.lastKey + IDLE_MS);
      this.activeMs = Math.min(this.limitMs, this.activeMs + Math.max(0, until - this.clock));
      this.clock = Math.max(this.clock, until);
      if (t >= this.lastKey + IDLE_MS) this.running = false;
    }
    if (this.surgeEnd !== null && this.activeMs >= this.surgeEnd) {
      this.surgeEnd = null;
      this.out.push({ type: "surge", phase: "end" });
    }
    if (this.activeMs >= this.limitMs) this.finish();
  }

  private key(input: EngineInput, t: number): void {
    if (!this.started && input.k !== "char") return;
    if (input.k === "char" && !this.started && input.c === " ") return;
    this.started = true;
    this.running = true;
    // A frame may already have moved the clock past an event that waited in the queue.
    this.clock = Math.max(this.clock, t);
    this.lastKey = this.clock;
    if (input.k === "char") {
      if (input.c === " ") this.space();
      else this.letter(input.c);
    } else this.back(input.k === "backWord");
  }

  private press(ok: boolean, pos: number): void {
    const second = Math.floor(this.activeMs / 1000);
    this.allKeys += 1;
    this.keysAt[second] = (this.keysAt[second] ?? 0) + 1;
    if (ok) this.rightKeys += 1;
    else {
      this.errorsAt[second] = (this.errorsAt[second] ?? 0) + 1;
      const word = this.words[this.index]!;
      word.slipped = true;
      const name = bare(word.target);
      if (name !== "") this.missed.add(name);
    }
    this.out.push({ type: "key", ok, word: this.index, pos });
  }

  private letter(c: string): void {
    const word = this.words[this.index]!;
    const pos = word.typed.length;
    this.press(word.target[pos] === c, pos);
    if (pos >= word.target.length + MAX_EXTRA) return;
    word.typed += c;
    word.times.push(this.activeMs);
    if (this.index === this.words.length - 1 && word.typed === word.target) {
      this.close(false);
      this.finish();
    }
  }

  private space(): void {
    const word = this.words[this.index]!;
    if (word.typed === "") return;
    // A space is right only where the word is complete; too early it is a wrong key.
    this.press(word.typed.length >= word.target.length, word.typed.length);
    this.close(true);
    if (this.index === this.words.length) this.finish();
  }

  /** Finishes the current word and pays for it. */
  private close(space: boolean): void {
    const i = this.index;
    const word = this.words[i]!;
    const correct = word.typed === word.target;
    const clean = correct && !word.slipped;
    const from = flowTier(this.chain);
    word.done = true;
    word.correct = correct;
    word.chainBefore = this.chain;
    this.index += 1;
    const golden = this.golden === i;
    const surge = this.surgeEnd !== null;
    let ink = 0;
    if (correct) {
      this.correctWords += 1;
      if (clean) {
        this.cleanWords += 1;
        this.chain += 1;
        this.bestChain = Math.max(this.bestChain, this.chain);
      }
      for (const at of word.times) this.good(at);
      if (space) this.good(this.activeMs);
      ink = wordInk(word.target.length, this.chain, this.pace(), (golden && clean ? GOLDEN.x : 1) * (surge ? SURGE.x : 1));
      this.ink += ink;
    } else {
      this.chain = dropChain(this.chain);
      const name = bare(word.target);
      if (name !== "") this.missed.add(name);
    }
    this.out.push({ type: "word", word: i, correct, clean, ink, total: this.ink, golden: golden && clean, surge: surge && correct, chain: this.chain });
    this.chainMoved(from);
    if (golden) {
      this.golden = null;
      this.nextGolden = this.activeMs + this.goldenRng.int(GOLDEN.minMs, GOLDEN.maxMs);
      this.out.push({ type: "golden", phase: clean ? "won" : "lost", word: i });
    }
    this.openGolden();
    if (this.surgeEnd === null && this.activeMs >= this.nextSurge && this.chain >= SURGE.chain) {
      this.surgeEnd = this.activeMs + SURGE.lengthMs;
      this.nextSurge = this.activeMs + this.surgeRng.int(SURGE.minMs, SURGE.maxMs);
      this.out.push({ type: "surge", phase: "start" });
    }
  }

  private chainMoved(from: number): void {
    const tier = flowTier(this.chain);
    if (tier !== from) this.out.push({ type: "chain", chain: this.chain, tier, from });
  }

  private good(at: number): void {
    this.goodChars += 1;
    this.goodTimes.push(at);
  }

  /** Speed over the last 10 s, in the same measure as the usual WPM: correct words only. */
  private pace(): number {
    if (this.activeMs < PACE_MIN_MS) return 1;
    const from = this.activeMs - PACE_WINDOW_MS;
    this.goodTimes = this.goodTimes.filter((at) => { if (at > from) return true; this.goodOld(at); return false; });
    return paceX(wpmOf(this.goodTimes.length, Math.min(this.activeMs, PACE_WINDOW_MS)), this.config.usual);
  }

  private goodOld(at: number): void {
    const second = Math.floor(at / 1000);
    this.goodAt[second] = (this.goodAt[second] ?? 0) + 1;
  }

  /** Shows a golden word early enough that it is reached 8–15 s after the last one, never less than 3 words ahead. */
  private openGolden(): void {
    if (this.golden !== null || this.index === 0) return;
    const perWord = this.activeMs / this.index;
    if (this.activeMs + perWord * GOLDEN.notice < this.nextGolden) return;
    const first = this.index + GOLDEN.notice;
    for (let i = first; i < Math.min(this.words.length, first + GOLDEN.search); i += 1) {
      if (this.words[i]!.target.length < GOLDEN.minLetters) continue;
      this.golden = i;
      this.out.push({ type: "golden", phase: "shown", word: i });
      return;
    }
  }

  private back(whole: boolean): void {
    let word = this.words[this.index]!;
    if (word.typed === "") {
      const before = this.words[this.index - 1];
      // Only a wrong word can be reopened; it was never paid, so nothing is taken back.
      if (before === undefined || before.correct) return;
      const from = flowTier(this.chain);
      this.index -= 1;
      word = before;
      word.done = false;
      this.chain = word.chainBefore;
      this.chainMoved(from);
      if (!whole) return;
    }
    const keep = whole ? 0 : word.typed.length - 1;
    word.typed = word.typed.slice(0, keep);
    word.times.length = keep;
  }

  private finish(): void {
    if (this.ended) return;
    const last = this.words[this.index];
    // The bell may ring between the last letter and the space: the word still counts.
    if (last !== undefined && last.typed === last.target) this.close(false);
    this.ended = true;
    this.running = false;
    if (this.surgeEnd !== null) {
      this.surgeEnd = null;
      this.out.push({ type: "surge", phase: "end" });
    }
    this.out.push({ type: "end", summary: this.summary() });
  }

  private summary(): RunSummary {
    const { config } = this;
    const ms = this.activeMs;
    for (const at of this.goodTimes) this.goodOld(at);
    this.goodTimes = [];
    const wpm = wpmOf(this.goodChars, ms);
    const accuracy = this.accuracy;
    const ink = settleInk(this.ink, { accuracy, wpm, more: config.more, repeat: config.repeat, bonus: config.bonus });
    const seconds: RunSummary["seconds"][number][] = [];
    let sum = 0;
    for (let i = 0; i < Math.ceil(ms / 1000); i += 1) {
      const end = Math.min(ms, (i + 1) * 1000);
      sum += this.goodAt[i] ?? 0;
      seconds.push({ raw: rawOf(this.keysAt[i] ?? 0, Math.max(500, end - i * 1000)), wpm: wpmOf(sum, end), errors: this.errorsAt[i] ?? 0 });
    }
    return {
      mode: config.mode, size: config.size, textId: config.textId,
      wpm, raw: rawOf(this.allKeys, ms), accuracy, consistency: consistencyOf(this.keysAt, ms),
      words: this.correctWords, cleanWords: this.cleanWords, bestChain: this.bestChain,
      ink, chest: chestTier(ink, { words: this.correctWords, wpm, usual: config.usual, ms }),
      missed: [...this.missed], ms, inkRaw: this.ink, seconds,
    };
  }
}
