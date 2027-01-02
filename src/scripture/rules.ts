/**
 * Every number of Scripture Ascent (CHE_DO_GO_THUONG.md section 5). All of
 * them are trial values: change them here, then run scripts/scripture/balance.ts.
 */
export const SIZES = {
  time: [15, 30, 60, 120],
  words: [10, 25, 50, 100],
} as const;
/** A size of the player's own, in seconds or words. */
export const OWN_SIZE = { time: [5, 600], words: [5, 500] } as const;
/** Page speed and accuracy wait for `graceMs`. Word speed uses the same WPM range from the second word. */
export const FLOOR = { graceMs: 8_000, wpm: [5, 200], accuracy: [50, 100] } as const;

/** Chain of clean words → flow multiplier (5.2). */
export const FLOW = [
  { chain: 0, x: 1 },
  { chain: 5, x: 1.2 },
  { chain: 15, x: 1.5 },
  { chain: 30, x: 1.9 },
  { chain: 60, x: 2.4 },
  { chain: 100, x: 3 },
] as const;

/** WPM of the last 10 s over the player's own usual WPM → pace multiplier (5.2). `below` is exclusive. */
export const PACE = [
  { below: 0.8, x: 0.9 },
  { below: 1, x: 1 },
  { below: 1.1, x: 1.15 },
  { below: 1.2, x: 1.3 },
  { below: Infinity, x: 1.5 },
] as const;
export const PACE_WINDOW_MS = 10_000;
/** Before this much active time the window is too short to judge speed: pace stays 1. */
export const PACE_MIN_MS = 5_000;
export const USUAL_RUNS = 10;

/** Accuracy (percent, `from` inclusive) → settlement multiplier (5.3). */
export const SETTLE = [
  { from: 98, x: 1.5 },
  { from: 95, x: 1.2 },
  { from: 90, x: 1 },
  { from: 85, x: 0.6 },
  { from: 70, x: 0.25 },
  { from: 0, x: 0 },
] as const;

export const GOLDEN = { minMs: 8_000, maxMs: 15_000, notice: 3, minLetters: 3, search: 4, x: 5 } as const;
/**
 * In the chase a golden word has something at it: a chest on the road, or a present the lady throws back.
 * Each pays `ink` times the word; a peach gives `peachMs` to a time page (`peachM` metres on the others), wine fills the gourd
 * like `wine` right keys, a slipper hits the bandit for `slipperM` metres. Shown `notice` words ahead: a throw takes its time.
 */
export const GIFT = { ink: { chest: 5, bundle: 4, peach: 2, wine: 2, slipper: 2 }, peachMs: 2_000, peachM: 6, wine: 30, slipperM: 8, notice: 5 } as const;
/** The chase: a foe guards a word every `every` words; each wrong key at it costs `biteMs` of a time page, `bites` times at most. */
export const FOE = { first: 4, every: [5, 9], notice: 3, minLetters: 3, search: 4, biteMs: 1_000, bites: 3 } as const;
/** The gourd fills with `keys` right keys (a foe is worth `foe` of them). Drunk, it lasts `lengthMs`. */
export const GOURD = { keys: 90, foe: 10, lengthMs: 10_000 } as const;
/**
 * Traps lie between the foes. A seen one marks its word, a hidden one does not.
 * The first wrong key there springs it: `backM` metres lost, then `safeMs` in which nothing more can hit.
 * Words are counted from the last trap of the same sort.
 */
export const TRAP = { seen: { first: 9, every: [12, 18] }, hidden: { first: 17, every: [25, 30] }, notice: 4, minLetters: 3, search: 5, apart: 3, pour: 6, backM: 12, safeMs: 1_000 } as const;
/**
 * The road to the kidnapper, in metres. He runs at `speed` of the player's usual pace, or of this page's when there is none yet;
 * every new right key is `key` metres, `swift` times as much on a drink. He starts `perSecond` metres ahead for each second
 * the page should last, so a page about a tenth faster than usual catches him near its end. Catching him wins the page:
 * the ink is paid as if it had been written to the end (`fillMax` at most), times `winX`.
 */
export const CHASE = { perSecond: 0.5, startM: [14, 60], nearM: 5, farM: 120, firstWpm: 40, firstSpeed: 0.75, winX: 1.2, fillMax: 1.5, key: 0.6, speed: 0.94, floorWpm: 15, swift: 1.5, biteM: 4 } as const;
/**
 * The other side of the chase: the player is the bandit, the swordsman runs behind at a set average speed, now a little
 * faster, now slower (`sway` of it over `swayMs`), after a start of `graceMs`. A wrong key trips the bandit: `tripM` lost.
 * Getting away from a swordsman no slower than `fair` of the usual speed pays `freeX`.
 */
export const FLEE = { startM: 15, farM: 80, key: 0.6, sway: 0.15, swayMs: 9_000, graceMs: 1_500, tripM: 1.5, dangerM: 6, fair: 0.9, freeX: 1.2, wpm: [10, 200] } as const;
/**
 * The score: the same for everyone, unlike ink, which is measured by the player's own speed. A right word pays `letter` a
 * letter × flow × (1 + WPM of the last 10 s / 100), `slipped` of it after a wrong key; a wrong key costs `slip`.
 * Felled foes, seen traps and presents pay flat; a page without a slip adds `clean` of it all. Grades: points a minute.
 */
export const SCORE = { letter: 10, slipped: 0.5, slip: 20, foe: 100, trap: 60, gift: 150, clean: 0.1, minWords: 10, floorMs: 2_000, keep: 400, grades: [["C", 0], ["B", 3_000], ["A", 6_000], ["S", 10_000], ["SS", 15_000]] } as const;
export const SURGE = { minMs: 25_000, maxMs: 40_000, lengthMs: 8_000, chain: 15, x: 2 } as const;

/**
 * Chest tier 1–4 by settled ink over the player's own par (letters they would
 * type at their usual speed in the same time), so a slow typist earns chests
 * as well as a fast one.
 */
export const CHEST = {
  ratio: [0.15, 1.1, 2, 3.4],
  /** Fewer correct words than this: no chest at all. */
  minWords: 10,
  /** Fewer correct words than this: tier 1 at most, so 10-word runs are no chest farm. */
  smallRunWords: 20,
  options: 3,
  /** A scroll fragment moves the lifetime count this many words per chest tier. */
  fragmentWords: 15,
} as const;

/** "One more page": each run in a row adds `step`, up to `max`; a longer rest than `restMs` resets it. */
export const MORE = { step: 0.1, max: 0.5, restMs: 10 * 60_000 } as const;
/** The same passage on the same day: 1st, 2nd, 3rd, then the last value. */
export const REPEAT = [1, 0.6, 0.3, 0.1] as const;

/** Review pages: `bonus` ink when every word is due (less as fresh words fill the page); days a clean word waits, step by step. */
export const REVIEW = { bonus: 0.25, words: 25, minWords: 20, days: [1, 3, 7, 16], keep: 300 } as const;
/**
 * Special pages: one after every `every` ordinary pages, in turn. A cloze page has about `clozeWords` words with
 * `clozeShare` of them hidden (the lesson's own words first, then words of `longWord` letters or more).
 */
export const SPECIAL = { every: 3, clozeWords: 45, clozeShare: 0.14, longWord: 5, order: { min: 5, max: 10, sentences: 3 } } as const;
/** Random words with numbers or punctuation: one number in `numberEvery` words, sentences of `sentence` words. */
export const DRESS = { numberEvery: 9, sentence: [5, 11] } as const;
/** Zen pays one ink a letter for each new word of at least this many letters. */
export const ZEN_MIN_LETTERS = 2;
/** The player's own text. */
export const CUSTOM = { chars: 20_000, words: 2_000 } as const;

export const IDLE_MS = 5_000;
export const MAX_REWARD_WPM = 250;
/** Extra letters kept on a word; further ones only count as wrong keys. */
export const MAX_EXTRA = 8;
/** The pace caret at a speed of the player's own. */
export const PACE_WPM = [10, 250] as const;
export const LINE_CHARS = { narrow: 42, normal: 62, wide: 86 } as const;
export const REST_REMINDER_MS = 40 * 60_000;
export const HISTORY_RUNS = 200;
/** The live goal names the next Page when it is this close, otherwise the next flow step. */
export const PAGE_GOAL_WORDS = 60;

/** Lifetime words that open each Scripture Page (names and unlocks: data/treasures.ts). */
export const PAGE_WORDS = [500, 1_500, 4_000, 8_000, 14_000, 22_000, 32_000, 45_000] as const;
