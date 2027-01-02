/** The mode's own save: one key, a backup slot with the last good value, and an upgrade function. */
import { gameStorage } from "../app/storage";
import type { ScriptureResult } from "./contract";
import { BASE_LOOKS, lookOf, PAGES, type LookKind } from "./data/treasures";
import { SHELVES } from "./data/load";
import { CUSTOM, FLEE, FLOOR, HISTORY_RUNS, LINE_CHARS, MORE, OWN_SIZE, PACE_WPM, SCORE, USUAL_RUNS } from "./rules";
import { moreX, pagesOpen, repeatX, type ChestOption } from "./sim/reward";
import { noteOutcomes, reviewable, type ReviewDeck } from "./sim/review";
import type { Difficulty, Erase, Fix, Mistakes, StopOn } from "./sim/engine";
import type { SpecialKind } from "./sim/special";
import { TYPING_FX_INTENSITIES, TYPING_FX_STYLES, type TypingFxIntensity, type TypingFxStyle } from "../kit/feedback/typing-fx/settings";
import { median } from "./sim/score";
import { EMPTY_BAG, toWords, type BagState } from "./sim/texts";
import { toVietnameseWords } from "./sim/vietnamese";

export const KEY = "immortality-cultivation:scripture:v1";
export const BACKUP = KEY + ":bak";

export const PLAY_MODES = ["time", "words", "passage", "custom", "review", "zen", "everyday"] as const;
export type PlayMode = (typeof PLAY_MODES)[number];
export const MEANINGS = ["always", "hold", "off"] as const;
export type Meaning = (typeof MEANINGS)[number];
export const VOLUMES = [25, 50, 75, 100] as const;
export const STOPS: readonly StopOn[] = ["off", "letter", "word"];
export const DIFFICULTIES: readonly Difficulty[] = ["normal", "expert", "master"];
export const MISTAKES: readonly Mistakes[] = ["all", "once", "forgive"];
export const FIXES: readonly Fix[] = ["retype", "back"];
export const ERASES: readonly Erase[] = ["word", "here", "off"];
/** Letters as the text has them, or all small, or all capitals. */
export const CASES = ["written", "lower", "upper"] as const;
/** What the new page key is: Tab then Enter, or Tab alone. */
/** The key that starts a new page by itself; off: Tab, then Enter. */
export const QUICK = ["off", "esc", "tab", "enter"] as const;
export const UNITS = ["wpm", "cpm", "wps", "cps", "wph"] as const;
export const NUMBER_SIZES = ["small", "large"] as const;
/** The next letter, or the word in hand with up to three ahead. */
export const HIGHLIGHTS = ["off", "letter", "word", "next", "two", "three"] as const;
export type Width = keyof typeof LINE_CHARS;
export const WIDTHS: readonly Width[] = ["narrow", "normal", "wide"];
export const GLIDES = ["off", "fast", "normal", "slow"] as const;
/** What becomes of a word once it is written. */
export const DONES = ["shown", "faded", "hidden", "dots"] as const;
/** Places to run through. "change" takes the next one after each finished page. */
export const PLACES = ["pine", "town", "wisteria", "rice", "palace", "city", "ghost"] as const;
export type Place = (typeof PLACES)[number];
/** How much of the scenery is seen, percent. */
export const SCENERIES = [100, 70, 45] as const;
/** How a page is worked: copied, or its words found. Which of them a mode has: practiceOf(). */
export const PRACTICES = ["copy", "recall", "listen", "cloze", "order"] as const;
export type Practice = (typeof PRACTICES)[number];
/** Page themes (ui/themes.ts), the computer's own light or dark, or the player's six colours. */
export const THEMES = ["night", "slate", "pine", "plum", "cinnabar", "gold", "sea", "raven", "lantern", "ember", "rain", "thunder", "fox", "lake", "smoke", "iron", "lotus", "copper", "serpent", "blood", "market", "bronze", "wolf", "dusk", "ocean",
  "day", "tea", "jade", "peach", "snow", "rice", "silk", "fog", "apricot", "celadon", "lilac", "sand", "porcelain", "persimmon", "leaf", "letter", "rouge", "system", "own"] as const;
export type ThemeId = (typeof THEMES)[number];
export const COLORS = ["ground", "ink", "later", "typed", "wrong", "accent"] as const;
export type OwnColors = Record<(typeof COLORS)[number], string>;
/** "own": a font of the player's computer, by its name. */
export const FONTS = ["clean", "plain", "book", "novel", "wide", "typewriter", "computer", "own"] as const;
export const WEIGHTS = ["light", "medium", "bold"] as const;
/** What is behind the words: the theme's plain ground, or some of the scenery. */
/** What lies between the scenery and the words: the theme's ground, a veil of it, hardly anything. */
export const BACKDROPS = ["plain", "clear", "mist"] as const;
/** Another theme after each finished page: none, any, only dark or only light ones. */
export const SHUFFLES = ["off", "any", "night", "day"] as const;
/** A second caret that runs at the player's own speed, or at one they set. */
export const PACES = ["off", "usual", "best", "last", "own"] as const;
/** What the caret looks like; "bar" wears the shapes from the chests. */
export const PACE_SHAPES = ["same", "bar", "block", "frame", "under"] as const;
/** One endless row that runs under a caret standing still: with each letter, or with each word. */
export const TAPES = ["off", "letter", "word"] as const;
/** The small keyboard: what lights up, its letters, its size, how the rows stand. */
export const KEY_LIGHTS = ["next", "press", "off"] as const;
export const KEY_CASES = ["lower", "upper"] as const;
export const KEY_SIZES = ["small", "normal", "large"] as const;
export const KEY_SHAPES = ["stagger", "grid", "split"] as const;
/** What a wrong key sounds like: softer, as any other, not at all. */
export const SLIPS = ["soft", "any", "none"] as const;
/** Seconds before the end of a timed page at which it says so; 0: never. */
export const WARNS = [0, 3, 5, 10] as const;
export const CARETS = ["bar", "block", "frame", "under", "off"] as const;
/** A wrong letter: marked, with what was typed under it, or what was typed in its place. */
export const TYPOS = ["mark", "below", "instead", "both"] as const;
export const TIMES = ["number", "bar", "both", "flash"] as const;
export const ORDERS = ["written", "shuffled"] as const;
export const SOURCES = ["level", ...SHELVES] as const;
/** What is read aloud: nothing, each word, each word and its meaning, the page from start to end. */
export const READS = ["off", "word", "meaning", "page"] as const;
export const READ_RATES = [0.8, 1, 1.2] as const;
export const LANGUAGES = ["en", "vi"] as const;
export type Motion = "system" | "full" | "reduce";
export const TEXT_SIZES = [100, 115, 130, 150, 175] as const;

export interface Options {
  mode: PlayMode;
  time: number;
  words: number;
  wordLevel: number;
  passageLevel: number;
  textSize: number;
  motion: Motion;
  /** The Vietnamese meaning under the line. */
  meaning: Meaning;
  /** A keyboard sound id, "off", or null for the catalogue's own default. */
  sound: string | null;
  volume: number;
  punctuation: boolean;
  numbers: boolean;
  stop: StopOn;
  difficulty: Difficulty;
  /** Mistakes stay out of sight until the page ends. */
  blind: boolean;
  /** Where random words come from, and the chosen shelf of each kind. */
  source: (typeof SOURCES)[number];
  topic: string;
  type: string;
  grammar: string;
  read: (typeof READS)[number];
  readRate: number;
  rows: (typeof ROWS)[number];
  lift: (typeof LIFTS)[number];
  away: boolean;
  tape: (typeof TAPES)[number];
  keyboard: boolean;
  keyLight: (typeof KEY_LIGHTS)[number];
  keyCase: (typeof KEY_CASES)[number];
  keySize: (typeof KEY_SIZES)[number];
  keyShape: (typeof KEY_SHAPES)[number];
  swordsman: boolean;
  /** Foes on the road and the gourd, while the swordsman is on. */
  chase: boolean;
  /** How much the three on the road say to each other. */
  talk: (typeof TALKS)[number];
  /** Who the player runs as, and the average WPM of the swordsman behind a bandit (0: the player's own usual speed). */
  role: (typeof ROLES)[number];
  hunter: number;
  /** A special page after every few ordinary ones. */
  specials: boolean;
  /** Language of the player's own text. */
  textLanguage: (typeof LANGUAGES)[number];
  lesson: number;
  practice: Practice;
  mistakes: Mistakes;
  fix: Fix;
  theme: (typeof THEMES)[number];
  colors: OwnColors;
  font: (typeof FONTS)[number];
  fontName: string;
  weight: (typeof WEIGHTS)[number];
  backdrop: (typeof BACKDROPS)[number];
  /** How the caret goes from letter to letter; off: it jumps. */
  glide: (typeof GLIDES)[number];
  pace: (typeof PACES)[number];
  paceWpm: number;
  paceShape: (typeof PACE_SHAPES)[number];
  /** "Same page again" runs beside the speed of the run before it. */
  paceRepeat: boolean;
  caret: (typeof CARETS)[number];
  typos: (typeof TYPOS)[number];
  /** How the time or the words left are shown. */
  leftStyle: (typeof TIMES)[number];
  /** The words to come and the written ones trade colours. */
  swap: boolean;
  shuffle: (typeof SHUFFLES)[number];
  /** Order of the player's own text. */
  order: (typeof ORDERS)[number];
  liveSpeed: boolean;
  liveAccuracy: boolean;
  wordSpeed: boolean;
  numberSize: (typeof NUMBER_SIZES)[number];
  /** What a letter does when it is typed, and how much of it. */
  effect: TypingFxStyle;
  strength: TypingFxIntensity;
  readVolume: number;
  letters: (typeof CASES)[number];
  strict: boolean;
  quickEnd: boolean;
  wipe: boolean;
  oppositeShift: boolean;
  erase: Erase;
  /** The page ends below these; 0: no limit. */
  minWpm: number;
  minBurst: number;
  minAccuracy: number;
  quick: (typeof QUICK)[number];
  unit: (typeof UNITS)[number];
  decimals: boolean;
  showLeft: boolean;
  showFlow: boolean;
  showScore: boolean;
  showInk: boolean;
  showGoal: boolean;
  caps: boolean;
  hints: boolean;
  highlight: (typeof HIGHLIGHTS)[number];
  /** Letters typed past the end of a word. */
  extra: boolean;
  width: Width;
  done: (typeof DONES)[number];
  scenery: number;
  place: Place | "change";
  /** A wrong key has its own sound. */
  slip: (typeof SLIPS)[number];
  warn: number;
}
export const TALKS = ["off", "some", "often"] as const;
export const ROLES = ["swordsman", "bandit"] as const;
export const ROWS = [3, 1, "all"] as const;
export const LIFTS = ["smooth", "jump"] as const;

export const practicesOf = (mode: PlayMode): readonly Practice[] =>
  mode === "time" || mode === "words" || mode === "review" ? ["copy", "recall", "listen"] : mode === "passage" ? ["copy", "cloze", "order"] : ["copy"];
/** The special kind the chosen mode is worked as, or null for copying. */
export function practiceOf(options: Options, mode = options.mode): SpecialKind | null {
  const { practice } = options;
  return practice === "copy" || !practicesOf(mode).includes(practice) ? null : practice;
}
export interface RunRow { id: string; at: number; kind: string; wpm: number; accuracy: number; ink: number; /** Older pages have none. */ score?: number }
export interface Save {
  v: 1;
  options: Options;
  runs: RunRow[];
  /** Best WPM per kind, kept after its run left the history. */
  best: Record<string, number>;
  /** Best score per scoreKind, oldest record first. */
  bestScore: Record<string, number>;
  /** Words that count towards Scripture Pages. */
  lifetime: number;
  ink: number;
  owned: string[];
  worn: Record<LookKind, string>;
  more: { count: number; last: number };
  repeats: { day: string; played: Record<string, number> };
  bags: Record<string, BagState>;
  /** The player's own text, as written. */
  text: string;
  review: ReviewDeck;
  /** Everyday: lesson → its next passage. */
  lessons: Record<string, number>;
  /** A chest shown but not chosen from yet. */
  pending: ChestOption[] | null;
}

export type Store = { getItem(key: string): string | null; setItem(key: string, value: string): boolean };
const disk: Store = { getItem: (key) => gameStorage.getItem?.(key) ?? null, setItem: (key, value) => gameStorage.setItem?.(key, value) === true };

export function freshSave(): Save {
  return {
    v: 1,
    options: { mode: "time", time: 60, words: 50, wordLevel: 2, passageLevel: 1, textSize: 100, motion: "system", meaning: "always", sound: null, volume: 75,
      punctuation: false, numbers: false, stop: "off", difficulty: "normal", blind: false, source: "level", topic: "everyday.greetings", type: "noun", grammar: "time.present",
      read: "off", readRate: 1, rows: 3, keyboard: false, swordsman: true, chase: true, talk: "some", role: "swordsman", hunter: 0, specials: true, textLanguage: "en", lesson: 0,
      practice: "copy", mistakes: "all", fix: "retype", theme: "night", colors: { ground: "#16181d", ink: "#f2f3f5", later: "#8d93a1", typed: "#8fd6a8", wrong: "#ff9a94", accent: "#f0c674" }, font: "clean", fontName: "", weight: "light", backdrop: "clear", glide: "normal", pace: "off", paceWpm: 60, caret: "bar", typos: "mark", leftStyle: "number", swap: false, shuffle: "off", order: "written", liveSpeed: false, liveAccuracy: false, effect: "minimal", strength: "normal", readVolume: 100,
      wordSpeed: false, numberSize: "small",
      quickEnd: false, minBurst: 0, wipe: false, oppositeShift: false, lift: "smooth", away: true,
      letters: "written", strict: false, erase: "word", minWpm: 0, minAccuracy: 0, quick: "off", unit: "wpm", decimals: false, showLeft: true, showFlow: true, showScore: true, showInk: false, showGoal: false,
      caps: true, hints: true, highlight: "word", extra: true, width: "normal", done: "shown", scenery: 100, place: "change", slip: "soft", warn: 0,
      tape: "off", keyLight: "next", keyCase: "lower", keySize: "normal", keyShape: "stagger", paceShape: "same", paceRepeat: false },
    runs: [], best: {}, bestScore: {}, lifetime: 0, ink: 0,
    owned: BASE_LOOKS.map((look) => look.id),
    worn: { ink: "ink-jade", caret: "caret-needle", aura: "aura-moon", title: "title-novice" },
    more: { count: 0, last: 0 }, repeats: { day: "", played: {} }, bags: {}, text: "", review: {}, lessons: {}, pending: null,
  };
}

/** A font's name as it may stand in a style: letters, digits, spaces and a few marks. */
export const fontName = (text: string): string => text.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60);

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback);
const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
const level = (value: unknown, max: number, fallback: number) => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= max ? (value as number) : fallback);
const within = (value: unknown, [min, max]: readonly [number, number], fallback: number): number => (Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fallback);
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);
const name = (value: unknown, fallback: string): string => (typeof value === "string" && /^[a-z][a-z.-]*$/.test(value) ? value : fallback);
const counts = (value: unknown): Record<string, number> => (isObject(value) ? Object.fromEntries(Object.entries(value).filter(([, n]) => count(n) > 0)) as Record<string, number> : {});
const indices = (value: unknown) => Object.fromEntries(Object.entries(counts(value)).filter(([, n]) => Number.isSafeInteger(n)));

/** Any stored value → a valid save; null when it is not one of ours. A later version adds its step here. */
export function upgrade(value: unknown): Save | null {
  if (!isObject(value) || value.v !== 1) return null;
  const base = freshSave();
  const options = isObject(value.options) ? value.options : {};
  const owned = new Set([...base.owned, ...(Array.isArray(value.owned) ? value.owned.filter((id): id is string => typeof id === "string" && lookOf(id) !== undefined) : [])]);
  const lifetime = count(value.lifetime);
  for (const page of PAGES.slice(0, pagesOpen(lifetime))) owned.add(page.look.id);
  const worn = { ...base.worn };
  if (isObject(value.worn)) for (const kind of Object.keys(worn) as LookKind[]) {
    const id = value.worn[kind];
    if (typeof id === "string" && owned.has(id) && lookOf(id)?.kind === kind) worn[kind] = id;
  }
  const text = typeof value.text === "string" ? value.text.slice(0, CUSTOM.chars) : "";
  const mode = pick(options.mode, PLAY_MODES, base.options.mode);
  const textLanguage = pick(options.textLanguage, LANGUAGES, "en");
  const empty = mode === "custom" && (textLanguage === "vi" ? toVietnameseWords(text) : toWords(text)).length === 0;
  const more = isObject(value.more) ? value.more : {};
  const repeats = isObject(value.repeats) ? value.repeats : {};
  // Saves from before the themes: over the scenery their page was always dark, and its top row fuller.
  const old = options.backdrop === undefined;
  const colors = isObject(options.colors) ? options.colors : {};
  return {
    v: 1,
    options: {
      mode: empty ? base.options.mode : mode,
      time: within(options.time, OWN_SIZE.time, base.options.time),
      words: within(options.words, OWN_SIZE.words, base.options.words),
      wordLevel: level(options.wordLevel, 100, base.options.wordLevel),
      passageLevel: level(options.passageLevel, 20, base.options.passageLevel),
      textSize: pick<number>(options.textSize, TEXT_SIZES, 100),
      motion: pick(options.motion, ["system", "full", "reduce"] as const, "system"),
      meaning: pick(options.meaning, MEANINGS, "always"),
      sound: typeof options.sound === "string" ? options.sound : null,
      volume: pick<number>(options.volume, VOLUMES, base.options.volume),
      punctuation: flag(options.punctuation, false),
      numbers: flag(options.numbers, false),
      stop: pick(options.stop, STOPS, "off"),
      difficulty: pick(options.difficulty, DIFFICULTIES, "normal"),
      blind: flag(options.blind, false),
      source: pick(options.source, SOURCES, "level"),
      topic: name(options.topic, base.options.topic),
      type: name(options.type, base.options.type),
      grammar: name(options.grammar, base.options.grammar),
      read: pick(options.read, READS, "off"),
      readRate: pick<number>(options.readRate, READ_RATES, 1),
      rows: pick(options.rows, ROWS, 3),
      lift: pick(options.lift, LIFTS, "smooth"),
      away: flag(options.away, true),
      tape: pick(options.tape, TAPES, "off"),
      keyboard: flag(options.keyboard, false),
      keyLight: pick(options.keyLight, KEY_LIGHTS, "next"),
      keyCase: pick(options.keyCase, KEY_CASES, "lower"),
      keySize: pick(options.keySize, KEY_SIZES, "normal"),
      keyShape: pick(options.keyShape, KEY_SHAPES, "stagger"),
      swordsman: flag(options.swordsman, base.options.swordsman),
      chase: flag(options.chase, base.options.chase),
      talk: pick(options.talk, TALKS, "some"),
      role: pick(options.role, ROLES, "swordsman"),
      hunter: count(options.hunter) === 0 ? 0 : Math.min(FLEE.wpm[1], Math.max(FLEE.wpm[0], Math.round(count(options.hunter)))),
      specials: flag(options.specials, true),
      textLanguage,
      lesson: Math.floor(count(options.lesson)),
      practice: pick(options.practice, PRACTICES, "copy"),
      mistakes: pick(options.mistakes, MISTAKES, "all"),
      fix: pick(options.fix, FIXES, "retype"),
      theme: old && options.theme === "day" && options.swordsman !== false ? "night" : pick(options.theme, THEMES, "night"),
      colors: Object.fromEntries(COLORS.map((key) => [key, typeof colors[key] === "string" && /^#[0-9a-f]{6}$/.test(colors[key]) ? colors[key] : base.options.colors[key]])) as OwnColors,
      font: pick(options.font, FONTS, "clean"),
      fontName: typeof options.fontName === "string" ? fontName(options.fontName) : "",
      weight: pick(options.weight, WEIGHTS, "light"),
      backdrop: pick(options.backdrop, BACKDROPS, "clear"),
      // It was on or off at first.
      glide: options.glide === false ? "off" : pick(options.glide, GLIDES, "normal"),
      pace: pick(options.pace, PACES, "off"),
      paceWpm: within(options.paceWpm, PACE_WPM, base.options.paceWpm),
      paceShape: pick(options.paceShape, PACE_SHAPES, "same"),
      paceRepeat: flag(options.paceRepeat, false),
      caret: pick(options.caret, CARETS, "bar"),
      typos: pick(options.typos, TYPOS, "mark"),
      leftStyle: pick(options.leftStyle, TIMES, "number"),
      swap: flag(options.swap, false),
      shuffle: pick(options.shuffle, SHUFFLES, "off"),
      order: pick(options.order, ORDERS, "written"),
      liveSpeed: flag(options.liveSpeed, false),
      liveAccuracy: flag(options.liveAccuracy, false),
      wordSpeed: flag(options.wordSpeed, false),
      numberSize: pick(options.numberSize, NUMBER_SIZES, "small"),
      effect: pick(options.effect, TYPING_FX_STYLES, base.options.effect),
      strength: pick(options.strength, TYPING_FX_INTENSITIES, base.options.strength),
      readVolume: pick<number>(options.readVolume, VOLUMES, 100),
      letters: pick(options.letters, CASES, "written"),
      strict: flag(options.strict, false),
      erase: pick(options.erase, ERASES, "word"),
      quickEnd: flag(options.quickEnd, false),
      wipe: flag(options.wipe, false),
      oppositeShift: flag(options.oppositeShift, false),
      minWpm: within(options.minWpm, FLOOR.wpm, 0),
      minBurst: within(options.minBurst, FLOOR.wpm, 0),
      minAccuracy: within(options.minAccuracy, FLOOR.accuracy, 0),
      // "restart" is the name in older saves: "tab", or "enter" for Tab and then Enter.
      quick: pick(options.quick, QUICK, (options as Record<string, unknown>).restart === "tab" ? "tab" : "off"),
      unit: pick(options.unit, UNITS, "wpm"),
      decimals: flag(options.decimals, false),
      showLeft: flag(options.showLeft, true),
      showFlow: flag(options.showFlow, true),
      showScore: flag(options.showScore, true),
      showInk: !old && flag(options.showInk, false),
      showGoal: !old && flag(options.showGoal, false),
      caps: flag(options.caps, true),
      hints: flag(options.hints, true),
      highlight: pick(options.highlight, HIGHLIGHTS, "word"),
      extra: flag(options.extra, true),
      width: pick(options.width, WIDTHS, "normal"),
      done: pick(options.done, DONES, "shown"),
      scenery: pick<number>(options.scenery, SCENERIES, 100),
      place: pick(options.place, ["change", ...PLACES], "change"),
      // It was a switch in older saves: off meant "like any key".
      slip: pick(options.slip, SLIPS, (options as Record<string, unknown>).slip === false ? "any" : "soft"),
      warn: pick<number>(options.warn, WARNS, 0),
    },
    runs: (Array.isArray(value.runs) ? value.runs : []).filter((row): row is RunRow =>
      isObject(row) && typeof row.id === "string" && typeof row.kind === "string" && [row.at, row.wpm, row.accuracy, row.ink].every((n) => typeof n === "number" && Number.isFinite(n))).slice(-HISTORY_RUNS),
    best: counts(value.best),
    bestScore: counts(value.bestScore),
    lifetime,
    ink: count(value.ink),
    owned: [...owned],
    worn,
    more: { count: count(more.count), last: count(more.last) },
    repeats: { day: typeof repeats.day === "string" ? repeats.day : "", played: indices(repeats.played) },
    bags: isObject(value.bags) ? Object.fromEntries(Object.entries(value.bags).flatMap(([key, bag]) =>
      isObject(bag) && Array.isArray(bag.left) ? [[key, { left: bag.left.filter((id): id is string => typeof id === "string"), last: typeof bag.last === "string" ? bag.last : null } satisfies BagState]] : [])) : {},
    text,
    review: isObject(value.review) ? Object.fromEntries(Object.entries(value.review).flatMap(([word, card]) =>
      isObject(card) && reviewable(word) ? [[word, { step: Math.floor(count(card.step)), due: count(card.due), wrong: count(card.wrong, 1) }]] : [])) : {},
    lessons: indices(value.lessons),
    pending: Array.isArray(value.pending) ? value.pending.filter((o): o is ChestOption =>
      isObject(o) && ((o.kind === "treasure" && typeof o.id === "string" && lookOf(o.id) !== undefined) || (o.kind === "fragment" && count(o.words) > 0))) : null,
  };
}

function read(store: Store, key: string): Save | null {
  try {
    const raw: unknown = JSON.parse(store.getItem(key) ?? "null");
    const save = upgrade(raw);
    return save && isObject(raw) && Object.keys(raw).some(k => k !== "v" && Object.hasOwn(save, k)) ? save : null;
  } catch { return null; }
}

export const loadSave = (store: Store = disk): Save => read(store, KEY) ?? read(store, BACKUP) ?? freshSave();

export function writeSave(save: Save, store: Store = disk): void {
  const last = store.getItem(KEY);
  // Only a readable value may become the backup.
  if (last !== null && read(store, KEY) !== null) store.setItem(BACKUP, last);
  store.setItem(KEY, JSON.stringify(save));
}

/** The choices as text, to keep or to take to another machine. */
export const optionsText = (save: Save): string => JSON.stringify({ scripture: 1, options: save.options });

/** Takes choices written by optionsText(); false when the text holds none. Anything unknown in it falls back. */
export function takeOptions(save: Save, text: string): boolean {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return false; }
  if (!isObject(value) || value.scripture !== 1 || !isObject(value.options)) return false;
  const input = value.options;
  const { options } = upgrade({ v: 1, options: { backdrop: "clear", ...input }, text: save.text })!;
  if (!Object.entries(options).some(([key, choice]) => input[key] === choice) && typeof input.glide !== "boolean") return false;
  Object.assign(save.options, options);
  return true;
}

// ── Rules over the save ─────────────────────────────────────────────────────

/** Runs compare only with runs of the same kind; "+p" and "+n": with punctuation, with numbers. */
export const kindOf = (mode: string, size: number, dress: { readonly punctuation: boolean; readonly numbers: boolean } = { punctuation: false, numbers: false }): string =>
  (mode === "time" || mode === "words" ? mode + ":" + size + (dress.punctuation ? "+p" : "") + (dress.numbers ? "+n" : "") : mode);
export const usualWpm = (save: Save, kind: string): number | null => median(save.runs.filter((run) => run.kind === kind).slice(-USUAL_RUNS).map((run) => run.wpm));

export function dayOf(now: number): string {
  const date = new Date(now);
  return date.getFullYear() + "-" + (date.getMonth() + 1) + "-" + date.getDate();
}
export const inARow = (save: Save, now: number): number => (now - save.more.last <= MORE.restMs ? save.more.count : 0);
export const moreAt = (save: Save, now: number): number => moreX(inARow(save, now));
export const repeatAt = (save: Save, textId: string | null, now: number): number =>
  textId === null ? 1 : repeatX(save.repeats.day === dayOf(now) ? save.repeats.played[textId] ?? 0 : 0);

/** A page typed again from choice pays as its second time, even when it was never counted. */
export function playedOnce(save: Save, textId: string, now: number): void {
  const day = dayOf(now);
  if (save.repeats.day !== day) save.repeats = { day, played: {} };
  save.repeats.played[textId] ??= 1;
}

/**
 * Scores compare only between pages with the same chances: the same size or the same text, and the same road
 * (foes and presents, a flight, or none).
 */
export const scoreKind = (kind: string, textId: string | null, road: "chase" | "flee" | "calm"): string =>
  kind + (textId === null || kind.includes(":") ? "" : "#" + textId) + (road === "chase" ? "" : "~" + road);

/** `before`: the score to beat, null on the first page of its sort. */
export interface ScoreNews { readonly record: boolean; readonly before: number | null }
export function recordScore(save: Save, kind: string, score: number, counted: boolean): ScoreNews {
  const before = save.bestScore[kind] ?? null;
  const record = counted && score > (before ?? 0);
  if (record) {
    delete save.bestScore[kind];
    save.bestScore[kind] = score;
    // Only records of single texts grow without end.
    const kinds = Object.keys(save.bestScore).filter((name) => name.includes("#"));
    for (const old of kinds.slice(0, Math.max(0, kinds.length - SCORE.keep))) delete save.bestScore[old];
  }
  return { record: record && before !== null, before };
}

export interface RunNews { /** Whether the page entered the history. */ readonly counted: boolean; readonly newBest: boolean; readonly best: number; readonly usual: number | null; readonly pages: readonly number[] }

/** Writes a finished run into the save. `rate`: the repeat multiplier it was played with. `whole`: false for a page that ended at a mistake. */
export function recordRun(save: Save, result: ScriptureResult, rate: number, kind = kindOf(result.mode, result.size), whole = true): RunNews {
  const usual = usualWpm(save, kind);
  const before = save.best[kind];
  const counted = whole && result.accuracy >= 70 && result.words >= 10;
  // Free writing has no speed to beat.
  const newBest = counted && result.mode !== "zen" && result.wpm > (before ?? 0);
  if (newBest) save.best[kind] = result.wpm;
  // A few stray keys are no measure of anyone's usual speed.
  if (counted) save.runs = [...save.runs, { id: result.id, at: result.endedAt, kind, wpm: result.wpm, accuracy: result.accuracy, ink: result.ink, score: result.score }].slice(-HISTORY_RUNS);
  const row = inARow(save, result.endedAt);
  const pagesBefore = pagesOpen(save.lifetime);
  if (result.ink > 0) {
    save.ink += result.ink;
    addWords(save, result.words * rate);
  }
  if (result.ink > 0 && result.words >= 10) save.more = { count: row + 1, last: result.endedAt };
  if (result.textId !== null) {
    const day = dayOf(result.endedAt);
    if (save.repeats.day !== day) save.repeats = { day, played: {} };
    save.repeats.played[result.textId] = (save.repeats.played[result.textId] ?? 0) + 1;
  }
  return { counted, newBest: newBest && before !== undefined, best: save.best[kind] ?? result.wpm, usual, pages: pagesFrom(save, pagesBefore) };
}

/** Slipped words come back; clean ones wait longer. */
export function noteWords(save: Save, typed: ReadonlyMap<string, boolean>, now: number): void {
  save.review = noteOutcomes(save.review, typed, now);
}

const pagesFrom = (save: Save, before: number): number[] => Array.from({ length: pagesOpen(save.lifetime) - before }, (_, i) => before + i);

function addWords(save: Save, words: number): void {
  const before = pagesOpen(save.lifetime);
  // Thousandths: repeated texts add tenths of a word, which floats do not sum exactly.
  save.lifetime = Math.round((save.lifetime + words) * 1000) / 1000;
  for (const page of pagesFrom(save, before)) own(save, PAGES[page]!.look.id);
}

function own(save: Save, id: string): void {
  if (!save.owned.includes(id)) save.owned.push(id);
}

/** Takes one thing from the pending chest and puts it on. Returns Pages the fragment opened. */
export function takeChest(save: Save, index: number): number[] {
  const option = save.pending?.[index];
  save.pending = null;
  if (option === undefined) return [];
  const before = pagesOpen(save.lifetime);
  if (option.kind === "fragment") addWords(save, option.words);
  else {
    own(save, option.id);
    const look = lookOf(option.id);
    if (look !== undefined) save.worn[look.kind] = look.id;
  }
  return pagesFrom(save, before);
}

export const emptyBag = EMPTY_BAG;
