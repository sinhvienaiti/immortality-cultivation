/** The mode's own save: one key, a backup slot with the last good value, and an upgrade function. */
import { gameStorage } from "../app/storage";
import type { ScriptureResult } from "./contract";
import { BASE_LOOKS, lookOf, PAGES, type LookKind } from "./data/treasures";
import { SHELVES } from "./data/load";
import { CUSTOM, FLEE, HISTORY_RUNS, MORE, SIZES, USUAL_RUNS } from "./rules";
import { moreX, pagesOpen, repeatX, type ChestOption } from "./sim/reward";
import { noteOutcomes, reviewable, type ReviewDeck } from "./sim/review";
import type { Difficulty, Fix, Mistakes, StopOn } from "./sim/engine";
import type { SpecialKind } from "./sim/special";
import { TYPING_FX_INTENSITIES, TYPING_FX_STYLES, type TypingFxIntensity, type TypingFxStyle } from "../kit/feedback/typing-fx/settings";
import { median } from "./sim/score";
import { EMPTY_BAG, type BagState } from "./sim/texts";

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
/** How a page is worked: copied, or its words found. Which of them a mode has: practiceOf(). */
export const PRACTICES = ["copy", "recall", "listen", "cloze", "order"] as const;
export type Practice = (typeof PRACTICES)[number];
export const THEMES = ["day", "night", "system"] as const;
export const FONTS = ["clean", "book", "typewriter"] as const;
/** A second caret that runs at the player's own speed. */
export const PACES = ["off", "usual", "best"] as const;
export const SOURCES = ["level", ...SHELVES] as const;
/** What is read aloud: nothing, each word, each word and its meaning, the page from start to end. */
export const READS = ["off", "word", "meaning", "page"] as const;
export const READ_RATES = [0.8, 1, 1.2] as const;
export const LANGUAGES = ["en", "vi"] as const;
export type Motion = "system" | "full" | "reduce";
export const TEXT_SIZES = [100, 115, 130, 150] as const;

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
  rows: number;
  keyboard: boolean;
  swordsman: boolean;
  /** Foes on the road and the gourd, while the swordsman is on. */
  chase: boolean;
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
  font: (typeof FONTS)[number];
  /** The caret glides from letter to letter instead of jumping. */
  glide: boolean;
  pace: (typeof PACES)[number];
  liveSpeed: boolean;
  liveAccuracy: boolean;
  /** What a letter does when it is typed, and how much of it. */
  effect: TypingFxStyle;
  strength: TypingFxIntensity;
  readVolume: number;
}
export const ROLES = ["swordsman", "bandit"] as const;
export const ROWS = [3, 1] as const;

export const practicesOf = (mode: PlayMode): readonly Practice[] =>
  mode === "time" || mode === "words" || mode === "review" ? ["copy", "recall", "listen"] : mode === "passage" ? ["copy", "cloze", "order"] : ["copy"];
/** The special kind the chosen mode is worked as, or null for copying. */
export function practiceOf(options: Options, mode = options.mode): SpecialKind | null {
  const { practice } = options;
  return practice === "copy" || !practicesOf(mode).includes(practice) ? null : practice;
}
export interface RunRow { id: string; at: number; kind: string; wpm: number; accuracy: number; ink: number }
export interface Save {
  v: 1;
  options: Options;
  runs: RunRow[];
  /** Best WPM per kind, kept after its run left the history. */
  best: Record<string, number>;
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
      read: "off", readRate: 1, rows: 3, keyboard: false, swordsman: true, chase: true, role: "swordsman", hunter: 0, specials: true, textLanguage: "en", lesson: 0,
      practice: "copy", mistakes: "all", fix: "retype", theme: "day", font: "clean", glide: true, pace: "off", liveSpeed: false, liveAccuracy: false, effect: "minimal", strength: "normal", readVolume: 100 },
    runs: [], best: {}, lifetime: 0, ink: 0,
    owned: BASE_LOOKS.map((look) => look.id),
    worn: { ink: "ink-jade", caret: "caret-needle", aura: "aura-moon", title: "title-novice" },
    more: { count: 0, last: 0 }, repeats: { day: "", played: {} }, bags: {}, text: "", review: {}, lessons: {}, pending: null,
  };
}

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback);
const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);
const level = (value: unknown, max: number, fallback: number) => (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= max ? (value as number) : fallback);
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);
const name = (value: unknown, fallback: string): string => (typeof value === "string" && /^[a-z][a-z.-]*$/.test(value) ? value : fallback);
const counts = (value: unknown): Record<string, number> => (isObject(value) ? Object.fromEntries(Object.entries(value).filter(([, n]) => count(n) > 0)) as Record<string, number> : {});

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
  const more = isObject(value.more) ? value.more : {};
  const repeats = isObject(value.repeats) ? value.repeats : {};
  return {
    v: 1,
    options: {
      mode: mode === "custom" && text.trim() === "" ? base.options.mode : mode,
      time: pick<number>(options.time, SIZES.time, base.options.time),
      words: pick<number>(options.words, SIZES.words, base.options.words),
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
      rows: pick<number>(options.rows, ROWS, 3),
      keyboard: flag(options.keyboard, false),
      swordsman: flag(options.swordsman, base.options.swordsman),
      chase: flag(options.chase, base.options.chase),
      role: pick(options.role, ROLES, "swordsman"),
      hunter: count(options.hunter) === 0 ? 0 : Math.min(FLEE.wpm[1], Math.max(FLEE.wpm[0], Math.round(count(options.hunter)))),
      specials: flag(options.specials, true),
      textLanguage: pick(options.textLanguage, LANGUAGES, "en"),
      lesson: Math.floor(count(options.lesson)),
      practice: pick(options.practice, PRACTICES, "copy"),
      mistakes: pick(options.mistakes, MISTAKES, "all"),
      fix: pick(options.fix, FIXES, "retype"),
      theme: pick(options.theme, THEMES, "day"),
      font: pick(options.font, FONTS, "clean"),
      glide: flag(options.glide, true),
      pace: pick(options.pace, PACES, "off"),
      liveSpeed: flag(options.liveSpeed, false),
      liveAccuracy: flag(options.liveAccuracy, false),
      effect: pick(options.effect, TYPING_FX_STYLES, base.options.effect),
      strength: pick(options.strength, TYPING_FX_INTENSITIES, base.options.strength),
      readVolume: pick<number>(options.readVolume, VOLUMES, 100),
    },
    runs: (Array.isArray(value.runs) ? value.runs : []).filter((row): row is RunRow =>
      isObject(row) && typeof row.id === "string" && typeof row.kind === "string" && [row.at, row.wpm, row.accuracy, row.ink].every((n) => typeof n === "number" && Number.isFinite(n))).slice(-HISTORY_RUNS),
    best: counts(value.best),
    lifetime,
    ink: count(value.ink),
    owned: [...owned],
    worn,
    more: { count: count(more.count), last: count(more.last) },
    repeats: { day: typeof repeats.day === "string" ? repeats.day : "", played: counts(repeats.played) },
    bags: isObject(value.bags) ? Object.fromEntries(Object.entries(value.bags).flatMap(([key, bag]) =>
      isObject(bag) && Array.isArray(bag.left) ? [[key, { left: bag.left.filter((id): id is string => typeof id === "string"), last: typeof bag.last === "string" ? bag.last : null } satisfies BagState]] : [])) : {},
    text,
    review: isObject(value.review) ? Object.fromEntries(Object.entries(value.review).flatMap(([word, card]) =>
      isObject(card) && reviewable(word) ? [[word, { step: Math.floor(count(card.step)), due: count(card.due), wrong: count(card.wrong, 1) }]] : [])) : {},
    lessons: counts(value.lessons),
    pending: Array.isArray(value.pending) ? value.pending.filter((o): o is ChestOption =>
      isObject(o) && ((o.kind === "treasure" && typeof o.id === "string" && lookOf(o.id) !== undefined) || (o.kind === "fragment" && count(o.words) > 0))) : null,
  };
}

function read(store: Store, key: string): Save | null {
  try { return upgrade(JSON.parse(store.getItem(key) ?? "null")); } catch { return null; }
}

export const loadSave = (store: Store = disk): Save => read(store, KEY) ?? read(store, BACKUP) ?? freshSave();

export function writeSave(save: Save, store: Store = disk): void {
  const last = store.getItem(KEY);
  // Only a readable value may become the backup.
  if (last !== null && read(store, KEY) !== null) store.setItem(BACKUP, last);
  store.setItem(KEY, JSON.stringify(save));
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

export interface RunNews { readonly newBest: boolean; readonly best: number; readonly usual: number | null; readonly pages: readonly number[] }

/** Writes a finished run into the save. `rate`: the repeat multiplier it was played with. `whole`: false for a page that ended at a mistake. */
export function recordRun(save: Save, result: ScriptureResult, rate: number, kind = kindOf(result.mode, result.size), whole = true): RunNews {
  const usual = usualWpm(save, kind);
  const before = save.best[kind];
  const counted = whole && result.accuracy >= 70 && result.words >= 10;
  // Free writing has no speed to beat.
  const newBest = counted && result.mode !== "zen" && result.wpm > (before ?? 0);
  if (newBest) save.best[kind] = result.wpm;
  // A few stray keys are no measure of anyone's usual speed.
  if (counted) save.runs = [...save.runs, { id: result.id, at: result.endedAt, kind, wpm: result.wpm, accuracy: result.accuracy, ink: result.ink }].slice(-HISTORY_RUNS);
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
  return { newBest: newBest && before !== undefined, best: save.best[kind] ?? result.wpm, usual, pages: pagesFrom(save, pagesBefore) };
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
