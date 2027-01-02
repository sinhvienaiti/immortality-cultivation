/**
 * The run: keys in, state and events out (section 7). Pure and replayable:
 * the same config and the same inputs give the same events, however often the
 * page ticks. Times are whole ms of any steady clock; the engine keeps its own
 * active clock, which stands still when the player is idle or away.
 */
import { RngStream } from "../../kit/platform/rng";
import type { ScriptureMode, ScriptureResult } from "../contract";
import { CHASE, FLEE, FLOOR, FOE, GIFT, GOLDEN, GOURD, IDLE_MS, MAX_EXTRA, PACE_MIN_MS, PACE_WINDOW_MS, SCORE, SETTLE, SURGE, TRAP, ZEN_MIN_LETTERS } from "../rules";
import { chestTier, dropChain, flowTier, paceX, settleInk, wordInk, wordPoints } from "./reward";
import { accuracyOf, consistencyOf, rawOf, wpmOf } from "./score";
import { bare } from "./texts";
import { baseAt, fits, sameWord } from "./vietnamese";

/** Where a mistake holds the caret: nowhere, at the letter, at the end of the word. */
export type StopOn = "off" | "letter" | "word";
/** Expert pages end at the first wrong word, Master pages at the first wrong key. */
export type Difficulty = "normal" | "expert" | "master";
/** What mistakes cost in accuracy: every one, one a letter however often it is missed, none in a word that ends up right. */
export type Mistakes = "all" | "once" | "forgive";
/** Held at a wrong letter: press the right one, or take the wrong one back first. */
export type Fix = "retype" | "back";
/** What Backspace reaches: back into a wrong word, the word in hand, nothing. */
export type Erase = "word" | "here" | "off";
/** The mistake or the limit that ended a page early. */
export type Reason = "word" | "key" | "speed" | "burst" | "accuracy";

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
  readonly stop?: StopOn;
  readonly difficulty?: Difficulty;
  readonly mistakes?: Mistakes;
  readonly fix?: Fix;
  /** Foes stand in the way and the gourd can be drunk. */
  readonly chase?: boolean;
  /** A space before the end of a word is a wrong key and goes nowhere. */
  readonly strict?: boolean;
  readonly quickEnd?: boolean;
  readonly wipe?: boolean;
  readonly erase?: Erase;
  /** The page ends below these; 0 asks for nothing. */
  readonly minWpm?: number;
  readonly minBurst?: number;
  readonly minAccuracy?: number;
  /** The player is the bandit: average WPM of the swordsman behind. */
  readonly flee?: number;
  /** The page is Vietnamese: words arrive whole from an input method ("text" inputs). */
  readonly vietnamese?: boolean;
}

export type EngineInput =
  | { readonly k: "char"; readonly c: string; readonly t: number; readonly wrongShift?: boolean }
  /** What the current word reads now, as an input method wrote it. */
  | { readonly k: "text"; readonly s: string; readonly t: number }
  /** "hint" shows one more letter of a hidden word; "end" closes a Zen page; "drink" empties a full gourd. */
  | { readonly k: "back" | "backWord" | "blur" | "tick" | "hint" | "end" | "drink"; readonly t: number };

export interface WordState {
  /** On a Zen page this is whatever was typed. */
  target: string;
  typed: string;
  /** Any wrong key ever pressed on this word. */
  slipped: boolean;
  done: boolean;
  correct: boolean;
  /** Chain before this word was finished: going back to a wrong word restores it. */
  chainBefore: number;
  /** Active ms of each typed character. */
  times: number[];
  /** Letters shown by hints. */
  hint: number;
  /** Input method pages: places already counted as right. */
  counted: boolean[];
  /** The wrong letter last pressed at each place. */
  wrong: string[];
  /** Mistakes that cost accuracy. */
  errors: number;
  /** Letters that have filled the gourd, so retyping them adds nothing. */
  poured: number;
}
const wordOf = (target: string): WordState => ({ target, typed: "", slipped: false, done: false, correct: false, chainBefore: 0, times: [], hint: 0, counted: [], wrong: [], errors: 0, poured: 0 });

/** What lies at a golden word of the chase. */
export type Gift = keyof typeof GIFT.ink;
const GIFTS: readonly Gift[] = ["chest", "bundle", "peach", "wine", "slipper"];

/** How the chase ended: the hero caught the bandit or not, the bandit was caught or got away. */
export type Outcome = "won" | "away" | "caught" | "free";

export type RunSummary = Omit<ScriptureResult, "v" | "id" | "endedAt"> & {
  readonly ms: number;
  /** Before settlement. */
  readonly inkRaw: number;
  /** Accuracy with every mistake in it: what the ink is settled by. */
  readonly strict: number;
  /** The page was ended by one of the player's own rules. */
  readonly failed: boolean;
  readonly reason: Reason | null;
  readonly outcome: Outcome | null;
  /** What the chase made of the ink. */
  readonly outcomeX: number;
  /** Where the points came from; they add up to `score`. */
  readonly points: Points;
  readonly seconds: readonly { readonly raw: number; readonly wpm: number; readonly errors: number }[];
};

/** `extra`: what flow and speed made of the words. `slips` is negative. */
export interface Points { words: number; extra: number; road: number; slips: number; finish: number }
const totalOf = (points: Points): number => points.words + points.extra + points.road + points.slips + points.finish;

export type EngineEvent =
  | { readonly type: "key"; readonly ok: boolean; readonly word: number; readonly pos: number }
  | { readonly type: "word"; readonly word: number; readonly correct: boolean; readonly clean: boolean; readonly ink: number; readonly total: number; readonly golden: boolean; readonly surge: boolean; readonly chain: number }
  | { readonly type: "chain"; readonly chain: number; readonly tier: number; readonly from: number }
  | { readonly type: "golden"; readonly phase: "shown" | "won" | "lost"; readonly word: number; readonly gift: Gift | null }
  | { readonly type: "surge"; readonly phase: "start" | "end" }
  | { readonly type: "foe"; readonly phase: "shown" | "bite" | "won"; readonly word: number }
  | { readonly type: "trap"; readonly phase: "shown" | "sprung" | "passed"; readonly word: number; readonly hidden: boolean }
  | { readonly type: "drink"; readonly phase: "start" | "end" }
  /** Points of the road; those of words are in `score`. */
  | { readonly type: "points"; readonly points: number }
  | { readonly type: "end"; readonly summary: RunSummary };

export const PLAIN_ACCURACY = SETTLE.find((step) => step.x === 1)!.from;

/** How a letter of a word stands: not typed, right, on its way to right (marks still to come), wrong, left out. */
export function letterState(word: WordState, pos: number, vietnamese: boolean): "" | "ok" | "part" | "no" | "miss" {
  const typed = word.typed[pos];
  if (typed === undefined) return word.done ? "miss" : "";
  if (typed === word.target[pos] || (word.done && word.correct)) return "ok";
  return vietnamese && !word.done && fits(word.typed, word.target, pos) ? "part" : "no";
}

export interface Trap { readonly id: number; readonly word: number; readonly roll: number; readonly hidden: boolean }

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
  readonly points: Points = { words: 0, extra: 0, road: 0, slips: 0, finish: 0 };
  get score(): number { return totalOf(this.points); }
  golden: number | null = null;
  /** What the golden word holds; null on pages without a chase. */
  gift: Gift | null = null;
  /** The last key was refused: stop-on-mistake holds the caret. */
  held = false;
  /** Active ms the surge ends at, or null. */
  surgeEnd: number | null = null;
  /** The foe ahead or being fought: it stands at `word` and falls when a word from there on is right. */
  foe: { readonly id: number; readonly word: number; readonly roll: number; bites: number } | null = null;
  /** Traps ahead, at most one seen and one hidden. */
  traps: readonly Trap[] = [];
  /** Metres between the swordsman and the bandit, whichever the player is. */
  gapM: number;
  /** How full the gourd is, 0–1. */
  get charge(): number { return this.drops / GOURD.keys; }
  private drops = 0;
  private roadAt = 0;
  private roadGap: number;
  /** Active ms the drink wears off at, or null. */
  hasteEnd: number | null = null;

  private readonly goldenRng: RngStream;
  private readonly surgeRng: RngStream;
  private readonly foeRng: RngStream;
  private readonly giftRng: RngStream;
  private nextFoe: number = FOE.first;
  private foes = 0;
  private readonly trapRng: RngStream;
  private readonly nextTrap: { seen: number; hidden: number } = { seen: TRAP.seen.first, hidden: TRAP.hidden.first };
  private trapCount = 0;
  /** Active ms until which nothing on the road can hit again. */
  private safeUntil = 0;
  /** Level with the bandit: the page is won. */
  private reached = false;
  private caught = false;
  private limitMs: number;
  private clock = 0;
  private lastKey = 0;
  /** Active time at each word boundary since the last pause, including words we can reopen. */
  private readonly closedAt: number[] = [];
  private rightKeys = 0;
  private allKeys = 0;
  /** Mistakes taken out of the accuracy again. */
  private forgiven = 0;
  /** Mistakes never counted in it: the same letter missed again. */
  private repeated = 0;
  private goodChars = 0;
  private readonly keysAt: number[] = [];
  private readonly errorsAt: number[] = [];
  private readonly goodAt: number[] = [];
  /** Active ms of every character that counts for WPM, in finishing order. */
  private goodTimes: number[] = [];
  private nextGolden: number;
  private nextSurge: number;
  private readonly missed = new Set<string>();
  private readonly written = new Set<string>();
  private readonly zen: boolean;
  private reason: Reason | null = null;
  private out: EngineEvent[] = [];

  constructor(readonly config: EngineConfig) {
    if (config.words.length === 0 && config.mode !== "zen") throw new Error("engine: no words");
    this.zen = config.mode === "zen";
    this.words = this.zen ? [wordOf("")] : config.words.map(wordOf);
    this.goldenRng = new RngStream(Math.imul(config.seed ^ 0x51ed270b, 0x9e3779b1));
    this.surgeRng = new RngStream(Math.imul(config.seed ^ 0x2f0b4c47, 0x85ebca6b));
    this.foeRng = new RngStream(Math.imul(config.seed ^ 0x3c6ef372, 0xc2b2ae35));
    this.trapRng = new RngStream(Math.imul(config.seed ^ 0x6a09e667, 0x9e3779b1));
    this.giftRng = new RngStream(Math.imul(config.seed ^ 0x1f83d9ab, 0x85ebca6b));
    this.gapM = config.flee !== undefined ? FLEE.startM : this.startM();
    this.roadGap = this.gapM;
    this.limitMs = config.mode === "time" ? config.size * 1000 : Infinity;
    this.nextGolden = this.goldenRng.int(GOLDEN.minMs, GOLDEN.maxMs);
    this.nextSurge = this.surgeRng.int(SURGE.minMs, SURGE.maxMs);
  }

  get leftMs(): number { return Math.max(0, this.limitMs - this.activeMs); }
  get wordsLeft(): number { return this.words.length - this.index; }
  get wpm(): number { return wpmOf(this.goodChars, this.activeMs); }
  get accuracy(): number { return accuracyOf(this.rightKeys, this.allKeys - this.forgiven - this.repeated); }
  private get strict(): number { return accuracyOf(this.rightKeys, this.allKeys); }

  /** A longer page gives the bandit a longer start. */
  private startM(): number {
    const { mode, size, words, usual } = this.config;
    const letters = words.reduce((sum, word) => sum + word.length + 1, 0);
    const seconds = mode === "time" ? size : (letters * 12) / Math.max(CHASE.floorWpm, usual ?? CHASE.firstWpm);
    return Math.min(CHASE.startM[1], Math.max(CHASE.startM[0], seconds * CHASE.perSecond));
  }

  input(input: EngineInput): EngineEvent[] {
    this.out = [];
    if (this.ended) return this.out;
    const t = Math.round(input.t);
    this.advance(t);
    if (this.ended) return this.out;
    if (input.k === "blur") this.running = false;
    else if (input.k === "drink") this.drink();
    else if (input.k !== "tick") {
      this.key(input, t);
      this.roadAt = this.activeMs;
      this.roadGap = this.gapM;
    }
    return this.out;
  }

  /** Moves the active clock to `t`, stopping at the idle limit and at the end of a time run. */
  private advance(t: number): void {
    if (this.running) {
      // The swordsman does not wait for an idle bandit.
      const idle = this.config.flee === undefined ? this.lastKey + IDLE_MS : Infinity;
      const until = Math.min(t, idle);
      this.activeMs = Math.min(this.limitMs, this.activeMs + Math.max(0, until - this.clock));
      this.clock = Math.max(this.clock, until);
      this.stopAtFloor();
      // Recompute from the last key. Intermediate frames must not change the pace or distance.
      this.gapM = this.roadGap;
      this.flee(this.roadAt);
      this.hunt(this.roadAt);
      if (t >= idle) this.running = false;
    }
    if (this.surgeEnd !== null && this.activeMs >= this.surgeEnd) {
      this.surgeEnd = null;
      this.out.push({ type: "surge", phase: "end" });
    }
    if (this.hasteEnd !== null && this.activeMs >= this.hasteEnd) this.sober();
    if (this.caught || this.activeMs >= this.limitMs || this.floorReason() !== null) this.finish();
  }

  private floorReason(): Reason | null {
    if (this.zen || this.activeMs < FLOOR.graceMs) return null;
    if (this.wpm < (this.config.minWpm ?? 0)) return "speed";
    return this.accuracy < (this.config.minAccuracy ?? 0) ? "accuracy" : null;
  }

  /** Between keys accuracy is constant and WPM can only fall. */
  private stopAtFloor(): void {
    if (this.floorReason() === null) return;
    const min = this.config.minWpm ?? 0;
    let from: number = FLOOR.graceMs;
    let to = this.activeMs;
    if (this.accuracy < (this.config.minAccuracy ?? 0)) to = from;
    while (from < to) {
      const mid = Math.floor((from + to) / 2);
      if (wpmOf(this.goodChars, mid) < min) to = mid;
      else from = mid + 1;
    }
    this.activeMs = to;
  }

  /** Metres the swordsman behind has run by then. */
  private hunted(ms: number): number {
    const { sway, swayMs, graceMs } = FLEE;
    const turn = (2 * Math.PI) / swayMs;
    const run = ms - graceMs * (1 - Math.exp(-ms / graceMs)) + (sway / turn) * (1 - Math.cos(turn * ms));
    return ((this.config.flee! * 5) / 60_000) * FLEE.key * run;
  }

  /** He may reach the bandit between two ticks: the page ends at that very moment. */
  private hunt(before: number): void {
    if (this.config.flee === undefined || this.activeMs === before) return;
    const far = this.gapM + this.hunted(before);
    if (far > this.hunted(this.activeMs)) { this.gapM = far - this.hunted(this.activeMs); return; }
    let from = before;
    let to = this.activeMs;
    while (to - from > 1) {
      const middle = Math.floor((from + to) / 2);
      if (this.hunted(middle) < far) from = middle; else to = middle;
    }
    this.activeMs = to;
    this.gapM = 0;
    this.caught = true;
  }

  private drink(): void {
    if (this.charge < 1 || this.hasteEnd !== null) return;
    this.drops = 0;
    this.hasteEnd = this.activeMs + GOURD.lengthMs;
    this.out.push({ type: "drink", phase: "start" });
  }

  private sober(): void {
    this.hasteEnd = null;
    this.out.push({ type: "drink", phase: "end" });
  }

  /** The kidnapper runs while the clock does. */
  private flee(before: number): void {
    if (this.config.chase !== true || this.activeMs === before) return;
    const { usual } = this.config;
    const wpm = usual ?? Math.max(CHASE.floorWpm, this.wpm);
    this.move(((this.activeMs - before) * ((wpm * 5) / 60) * CHASE.key * (usual === null ? CHASE.firstSpeed : CHASE.speed)) / 1000);
  }

  private move(metres: number): void {
    this.gapM = Math.min(CHASE.farM, Math.max(CHASE.nearM, this.gapM + metres));
  }

  /** Text to be read is written to its end; the bandit then runs at arm's length. */
  private get whole(): boolean { return this.config.mode === "passage" || this.config.mode === "custom"; }

  /** A right letter typed for the first time: one step closer, one drop more. */
  private stride(): void {
    if (this.config.flee !== undefined) this.gapM = Math.min(FLEE.farM, this.gapM + FLEE.key);
    if (this.config.chase !== true) return;
    this.pour(1);
    this.move(-CHASE.key * (this.hasteEnd === null ? 1 : CHASE.swift));
    if (this.gapM <= CHASE.nearM) this.reached = true;
  }

  /** The gourd fills only between two drinks. */
  private pour(keys: number): void {
    if (this.hasteEnd === null) this.drops = Math.min(GOURD.keys, this.drops + keys);
  }

  private trip(): void {
    if (this.config.flee === undefined) return;
    this.gapM -= FLEE.tripM;
    if (this.gapM <= 0) { this.gapM = 0; this.caught = true; }
  }

  /** A wrong key in front of a foe: it strikes back and a time page loses a second. */
  private bite(): void {
    const { foe } = this;
    if (foe === null || this.index < foe.word || foe.bites >= FOE.bites || this.activeMs < this.safeUntil) return;
    foe.bites += 1;
    this.limitMs = Math.max(this.activeMs, this.limitMs - FOE.biteMs);
    this.move(CHASE.biteM);
    this.out.push({ type: "foe", phase: "bite", word: this.index });
  }

  /** Puts the next foe at a word long enough for a fight, a few words ahead of the caret. */
  private openFoe(): void {
    if (this.config.chase !== true || this.foe !== null || this.index + FOE.notice < this.nextFoe) return;
    const first = Math.max(this.nextFoe, this.index + 1);
    for (let i = first; i < Math.min(this.words.length, first + FOE.search); i += 1) {
      if (this.words[i]!.target.length < FOE.minLetters || this.near(i, this.traps)) continue;
      this.foes += 1;
      this.foe = { id: this.foes, word: i, roll: this.foeRng.float(), bites: 0 };
      this.out.push({ type: "foe", phase: "shown", word: i });
      return;
    }
  }

  /** Does a word stand too close to one of these, or to the golden word? */
  private near(i: number, others: readonly { readonly word: number }[]): boolean {
    return others.some(({ word }) => Math.abs(word - i) < TRAP.apart) || (this.gift !== null && this.golden !== null && Math.abs(this.golden - i) < TRAP.apart);
  }

  /** What the golden word held is the player's. */
  private take(gift: Gift): void {
    if (gift === "peach") {
      if (this.config.mode === "time") this.limitMs += GIFT.peachMs;
      else this.move(-GIFT.peachM);
    } else if (gift === "wine") this.pour(GIFT.wine);
    else if (gift === "slipper") this.move(-GIFT.slipperM);
  }

  /** One danger at a time: a trap keeps its distance from the foe and from the other trap. */
  private openTraps(): void {
    if (this.config.chase !== true) return;
    for (const hidden of [false, true]) {
      const next = this.nextTrap[hidden ? "hidden" : "seen"];
      if (this.index + TRAP.notice < next || this.traps.some((trap) => trap.hidden === hidden)) continue;
      const first = Math.max(next, this.index + TRAP.notice);
      for (let i = first; i < Math.min(this.words.length, first + TRAP.search); i += 1) {
        if (this.words[i]!.target.length < TRAP.minLetters) continue;
        if (this.near(i, this.foe === null ? this.traps : [...this.traps, this.foe])) continue;
        this.trapCount += 1;
        this.traps = [...this.traps, { id: this.trapCount, word: i, roll: this.trapRng.float(), hidden }];
        this.out.push({ type: "trap", phase: "shown", word: i, hidden });
        break;
      }
    }
  }

  private closeTrap(trap: Trap, phase: "sprung" | "passed"): void {
    const sort = trap.hidden ? "hidden" : "seen";
    this.traps = this.traps.filter((other) => other !== trap);
    this.nextTrap[sort] = trap.word + this.trapRng.int(TRAP[sort].every[0], TRAP[sort].every[1]);
    this.out.push({ type: "trap", phase, word: trap.word, hidden: trap.hidden });
  }

  /** A wrong key on a trap's word. A drink carries the player over it; a foe in the way comes first. */
  private spring(): void {
    const trap = this.traps.find(({ word }) => word === this.index);
    if (trap === undefined || this.hasteEnd !== null || this.activeMs < this.safeUntil || (this.foe !== null && this.index >= this.foe.word)) return;
    this.closeTrap(trap, "sprung");
    this.safeUntil = this.activeMs + TRAP.safeMs;
    this.move(TRAP.backM);
  }

  private key(input: EngineInput, t: number): void {
    if (input.k === "hint") return this.hint();
    if (input.k === "end") { if (this.zen && this.started) this.finish(); return; }
    if (!this.started && ((input.k !== "char" && input.k !== "text") || (input.k === "char" ? input.c === " " : input.s === ""))) return;
    this.held = false;
    if (!this.running) this.closedAt.length = 0;
    this.started = true;
    this.running = true;
    // A frame may already have moved the clock past an event that waited in the queue.
    this.clock = Math.max(this.clock, t);
    this.lastKey = this.clock;
    if (input.k === "char") {
      if (input.c === " ") this.space();
      else this.letter(input.c, input.wrongShift === true);
    } else if (input.k === "text") this.text(input.s);
    else this.back(input.k === "backWord");
    if ((this.reached && !this.whole) || this.caught || this.activeMs >= this.limitMs || this.floorReason() !== null) this.finish();
  }

  private press(ok: boolean, pos: number): void {
    const second = Math.floor(this.activeMs / 1000);
    this.allKeys += 1;
    this.keysAt[second] = (this.keysAt[second] ?? 0) + 1;
    if (ok) {
      this.rightKeys += 1;
      const word = this.words[this.index]!;
      if (pos >= word.poured) { word.poured = pos + 1; this.stride(); }
    } else {
      this.errorsAt[second] = (this.errorsAt[second] ?? 0) + 1;
      const word = this.words[this.index]!;
      word.slipped = true;
      if (this.config.mistakes === "once" && word.wrong[pos] !== undefined) this.repeated += 1;
      else word.errors += 1;
      word.wrong[pos] ??= "";
      this.miss(word);
      // A page never owes points.
      if (!this.zen) this.points.slips -= Math.min(SCORE.slip, this.score);
    }
    this.out.push({ type: "key", ok, word: this.index, pos });
    if (!ok) { this.bite(); this.spring(); this.trip(); }
  }

  /** Is the word as the page has it? */
  private right(word: WordState): boolean {
    return this.config.vietnamese === true ? sameWord(word.typed, word.target) : word.typed === word.target;
  }

  /** Keep the error and the gourd credit when the player has to start the word again. */
  private wipe(word: WordState): boolean {
    if (!this.config.wipe || this.zen || this.config.vietnamese) return false;
    word.typed = "";
    word.times.length = 0;
    this.held = true;
    return true;
  }

  private letter(c: string, wrongShift: boolean): void {
    const word = this.words[this.index]!;
    const pos = word.typed.length;
    const letters = this.config.stop === "letter";
    const back = letters && this.config.fix === "back";
    if (back && pos > 0 && word.typed[pos - 1] !== word.target[pos - 1]) {
      // The wrong letter is still there: nothing goes past it.
      this.press(false, pos - 1);
      this.held = true;
      return;
    }
    if (this.zen && !wrongShift) word.target += c;
    const ok = !wrongShift && word.target[pos] === c;
    this.press(ok, pos);
    const wiped = !ok && this.wipe(word);
    if (!ok && this.config.difficulty === "master") return this.fail("key");
    if (wiped || wrongShift) { this.held = true; return; }
    this.held = !ok && letters;
    if ((this.held && !back) || pos >= word.target.length + MAX_EXTRA) return;
    word.typed += c;
    word.times.push(this.activeMs);
    if (!this.zen) this.last(word);
  }

  /** The last word ends the page by itself. */
  private last(word: WordState): void {
    if (this.index !== this.words.length - 1) return;
    const { quickEnd, mode, vietnamese, stop = "off" } = this.config;
    const quick = quickEnd && mode !== "time" && !this.zen && !vietnamese && stop === "off" && word.typed.length === word.target.length;
    if (quick || this.right(word)) this.endWord(false);
  }

  /**
   * An input method rewrites letters it already wrote, so a place of the word
   * counts as one right key however often it is rewritten, and a wrong letter
   * once, whatever marks it gets. Marks are judged at the end of the word.
   */
  private text(written: string): void {
    const word = this.words[this.index]!;
    const s = written.slice(0, word.target.length + MAX_EXTRA);
    const old = word.typed;
    if (s === old) return;
    let same = 0;
    while (same < s.length && s[same] === old[same]) same += 1;
    word.typed = s;
    word.times.length = Math.min(word.times.length, s.length);
    while (word.times.length < s.length) word.times.push(this.activeMs);
    for (let pos = same; pos < s.length; pos += 1) {
      const ok = fits(s, word.target, pos);
      if (ok) {
        if (word.counted[pos] !== true) this.press(true, pos);
        word.counted[pos] = true;
      } else if (word.wrong[pos] !== baseAt(s, pos)) {
        this.press(false, pos);
        word.wrong[pos] = baseAt(s, pos);
        const master = this.config.difficulty === "master";
        if (master || this.caught || this.activeMs >= this.limitMs) {
          word.typed = s.slice(0, pos + 1);
          word.times.length = pos + 1;
          if (master) this.fail("key");
          return;
        }
      }
    }
    this.last(word);
  }

  private hint(): void {
    const word = this.words[this.index];
    if (word === undefined || word.typed.length >= word.target.length) return;
    word.hint = Math.max(word.hint, word.typed.length + 1);
    word.slipped = true;
    this.miss(word);
  }

  private miss(word: WordState): void {
    const name = bare(word.target);
    if (name !== "") this.missed.add(name);
  }

  private fail(reason: Reason): void {
    this.reason = reason;
    this.finish();
  }

  private space(): void {
    const word = this.words[this.index]!;
    const { stop = "off", difficulty = "normal", strict = false } = this.config;
    if (strict && !this.zen && word.typed.length < word.target.length) {
      this.press(false, word.typed.length);
      this.wipe(word);
      if (difficulty === "master") return this.fail("key");
      this.held = true;
      return;
    }
    if (word.typed === "") return;
    const right = this.right(word);
    // A space is right only where the word is complete; too early it is a wrong key. Where mistakes stop the caret, a wrong word is not complete.
    // Marks are judged here, so on a Vietnamese page a wrong word is a wrong space too.
    const ok = stop === "off" && this.config.vietnamese !== true ? word.typed.length >= word.target.length : right;
    this.press(ok, word.typed.length);
    const wiped = !ok && this.wipe(word);
    if (!ok && difficulty === "master") return this.fail("key");
    if (wiped) return;
    this.held = !right && stop !== "off";
    if (this.held) return;
    this.endWord(true);
  }

  /** Only a typed boundary counts, never a word collected when the bell rings. */
  private endWord(space: boolean): void {
    const i = this.index;
    const word = this.words[i]!;
    const { difficulty = "normal", minBurst = 0 } = this.config;
    this.close(space);
    if (this.zen) this.words.push(wordOf(""));
    else if (!word.correct && difficulty !== "normal") return this.fail("word");
    else if (minBurst > 0) {
      const from = this.closedAt[i - 1];
      this.closedAt[i] = this.activeMs;
      if (from !== undefined && this.activeMs > from && wpmOf(word.typed.length + (space ? 1 : 0), this.activeMs - from) < minBurst) return this.fail("burst");
    }
    if (this.index === this.words.length) this.finish();
  }

  /** Finishes the current word and pays for it. */
  private close(space: boolean): void {
    const i = this.index;
    const word = this.words[i]!;
    if (this.zen) return this.closeZen(word, space);
    const correct = this.right(word);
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
      if (this.config.mistakes === "forgive") { this.forgiven += word.errors; word.errors = 0; }
      this.correctWords += 1;
      if (clean) {
        this.cleanWords += 1;
        this.chain += 1;
        this.bestChain = Math.max(this.bestChain, this.chain);
      }
      for (const at of word.times) this.good(at);
      if (space) this.good(this.activeMs);
      const points = wordPoints(word.target.length, this.chain, this.recentWpm(), clean);
      const plain = Math.min(points, Math.round(word.target.length * SCORE.letter * (clean ? 1 : SCORE.slipped)));
      this.points.words += plain;
      this.points.extra += points - plain;
      ink = wordInk(word.target.length, this.chain, this.pace(), (golden && clean ? (this.gift === null ? GOLDEN.x : GIFT.ink[this.gift]) : 1) * (surge ? SURGE.x : 1));
      this.ink += ink;
    } else {
      this.chain = dropChain(this.chain);
      this.miss(word);
    }
    this.out.push({ type: "word", word: i, correct, clean, ink, total: this.ink, golden: golden && clean, surge: surge && correct, chain: this.chain });
    this.chainMoved(from);
    if (golden) {
      const { gift } = this;
      if (clean && gift !== null) { this.take(gift); this.earn(SCORE.gift); }
      this.golden = this.gift = null;
      this.nextGolden = this.activeMs + this.goldenRng.int(GOLDEN.minMs, GOLDEN.maxMs);
      this.out.push({ type: "golden", phase: clean ? "won" : "lost", word: i, gift });
    }
    this.openGolden();
    if (correct && this.foe !== null && i >= this.foe.word) {
      this.foe = null;
      this.nextFoe = this.index + this.foeRng.int(FOE.every[0], FOE.every[1]);
      this.pour(GOURD.foe);
      this.out.push({ type: "foe", phase: "won", word: i });
      this.earn(SCORE.foe);
    }
    for (const trap of this.traps) if (trap.word <= i) {
      if (correct && !trap.hidden) { this.pour(TRAP.pour); this.earn(SCORE.trap); }
      this.closeTrap(trap, "passed");
    }
    this.openFoe();
    this.openTraps();
    if (this.surgeEnd === null && this.activeMs >= this.nextSurge && this.chain >= SURGE.chain) {
      this.surgeEnd = this.activeMs + SURGE.lengthMs;
      this.nextSurge = this.activeMs + this.surgeRng.int(SURGE.minMs, SURGE.maxMs);
      this.out.push({ type: "surge", phase: "start" });
    }
  }

  /** Free writing: a word pays its letters once a page; no chain, no speed. */
  private closeZen(word: WordState, space: boolean): void {
    word.done = true;
    word.correct = true;
    for (const at of word.times) this.good(at);
    if (space) this.good(this.activeMs);
    const name = bare(word.typed);
    const fresh = name.length >= ZEN_MIN_LETTERS && !this.written.has(name);
    const ink = fresh ? name.length : 0;
    if (fresh) {
      this.written.add(name);
      this.correctWords += 1;
      this.cleanWords += 1;
      this.ink += ink;
    }
    this.out.push({ type: "word", word: this.index, correct: true, clean: true, ink, total: this.ink, golden: false, surge: false, chain: 0 });
    this.index += 1;
  }

  private chainMoved(from: number): void {
    const tier = flowTier(this.chain);
    if (tier !== from) this.out.push({ type: "chain", chain: this.chain, tier, from });
  }

  private good(at: number): void {
    this.goodChars += 1;
    this.goodTimes.push(at);
  }

  private earn(points: number): void {
    this.points.road += points;
    this.out.push({ type: "points", points });
  }

  /** The speed the score sees: short starts are not taken for bursts. */
  private recentWpm(): number {
    const from = this.activeMs - PACE_WINDOW_MS;
    return wpmOf(this.goodTimes.filter((at) => at > from).length, Math.min(PACE_WINDOW_MS, Math.max(SCORE.floorMs, this.activeMs)));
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
    const { chase = false, flee } = this.config;
    const notice = chase ? GIFT.notice : GOLDEN.notice;
    const perWord = this.activeMs / this.index;
    if (this.activeMs + perWord * notice < this.nextGolden) return;
    const first = this.index + notice;
    for (let i = first; i < Math.min(this.words.length, first + GOLDEN.search); i += 1) {
      if (this.words[i]!.target.length < GOLDEN.minLetters || this.near(i, this.foe === null ? this.traps : [...this.traps, this.foe])) continue;
      this.golden = i;
      // A bandit has his hands full: he only ever finds a chest.
      this.gift = chase ? GIFTS[this.giftRng.int(0, GIFTS.length - 1)]! : flee !== undefined ? "chest" : null;
      this.out.push({ type: "golden", phase: "shown", word: i, gift: this.gift });
      return;
    }
  }

  private back(whole: boolean): void {
    const { erase = "word" } = this.config;
    if (erase === "off") return;
    let word = this.words[this.index]!;
    if (word.typed === "") {
      if (erase === "here") return;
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
    if (this.zen) word.target = word.typed;
  }

  private finish(): void {
    if (this.ended) return;
    this.reason ??= this.floorReason();
    const last = this.words[this.index];
    // The bell may ring between the last letter and the space: the word still counts.
    if (last !== undefined && last.typed !== "" && this.reason === null && this.right(last)) this.close(false);
    this.ended = true;
    this.running = false;
    if (this.surgeEnd !== null) {
      this.surgeEnd = null;
      this.out.push({ type: "surge", phase: "end" });
    }
    if (this.hasteEnd !== null) this.sober();
    this.out.push({ type: "end", summary: this.summary() });
  }

  private summary(): RunSummary {
    const { config, zen } = this;
    const ms = this.activeMs;
    for (const at of this.goodTimes) this.goodOld(at);
    this.goodTimes = [];
    const wpm = wpmOf(this.goodChars, ms);
    const { accuracy, strict } = this;
    // Zen has nothing to be right about: its ink is settled as it stands.
    const outcome = this.reason !== null ? null : config.flee !== undefined ? (this.caught ? "caught" : "free") : config.chase === true ? (this.reached ? "won" : "away") : null;
    const outcomeX = this.outcomeX(outcome);
    if (this.reason === null && !zen) {
      const earned = this.score;
      this.points.finish = Math.round(earned * (outcomeX - 1) + (this.allKeys === this.rightKeys && this.correctWords >= SCORE.minWords ? earned * SCORE.clean : 0));
    }
    const ink = settleInk(this.ink, { accuracy: zen ? PLAIN_ACCURACY : strict, wpm, more: config.more, repeat: config.repeat, bonus: config.bonus * outcomeX });
    const seconds: RunSummary["seconds"][number][] = [];
    let sum = 0;
    for (let i = 0; i < Math.ceil(ms / 1000); i += 1) {
      const end = Math.min(ms, (i + 1) * 1000);
      sum += this.goodAt[i] ?? 0;
      seconds.push({ raw: rawOf(this.keysAt[i] ?? 0, Math.max(500, end - i * 1000)), wpm: wpmOf(sum, end), errors: this.errorsAt[i] ?? 0 });
    }
    return {
      mode: config.mode, size: zen ? this.correctWords : config.size, textId: config.textId,
      wpm, raw: rawOf(this.allKeys, ms), accuracy, consistency: consistencyOf(this.keysAt, ms),
      words: this.correctWords, cleanWords: this.cleanWords, bestChain: this.bestChain,
      ink, score: this.score, points: { ...this.points }, chest: zen ? 0 : chestTier(ink, { words: this.correctWords, wpm, usual: config.usual, ms }),
      missed: [...this.missed], ms, inkRaw: this.ink, strict, failed: this.reason !== null, reason: this.reason, outcome, outcomeX, seconds,
    };
  }

  private outcomeX(outcome: Outcome | null): number {
    const { mode, size, usual, flee } = this.config;
    if (outcome === "won") {
      const whole = mode === "time" ? (size * 1000) / Math.max(1, this.activeMs) : this.words.length / Math.max(1, this.index);
      return CHASE.winX * Math.min(CHASE.fillMax, Math.max(1, whole));
    }
    return outcome === "free" && flee! >= FLEE.fair * (usual ?? CHASE.firstWpm) ? FLEE.freeX : 1;
  }
}
