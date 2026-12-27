import { LEARNING_LEVELS, contentHash } from "../content/rules";
import type { CoreRecord } from "./learning";
import { HAND, type Soul } from "../content/data/word-souls";
import { soulOf } from "../ui/word-soul";
import { COLLECTIONS } from "./reward-catalog";

export const RANKS = ["Uncollected", "Sprout", "Awake", "Radiant", "Spirit"] as const;
export interface Spirit {
  name: string;
  meaning: string;
  soul: Soul;
  firstMs: number;
  win: string | null;
  rank: number;
  dueMs: number | null;
  paid: boolean;
  awaitingFirst?: true;
  missed: boolean;
}
export type SpiritBook = Readonly<Record<string, Spirit>>;
export type Reading = CoreRecord & { dueMs: number | null; retry?: true };
export type Snapshot = Record<string, Reading>;
export interface Encounter {
  name: string;
  meaning: string;
  firstMs: number;
  clean: boolean;
  missed: boolean;
  corrected: boolean;
  fresh: boolean;
  seenOnly?: boolean;
  before: Reading | null;
}

export function spiritRank(record: CoreRecord): number {
  if (record.mastery < LEARNING_LEVELS.weakMastery) return 0;
  if (record.mastery < LEARNING_LEVELS.knownMastery) return 1;
  return record.recalls >= LEARNING_LEVELS.recallsToHide ? 3 : 2;
}

export function spirits(book: SpiritBook, nowMs: number) {
  return Object.values(book).filter(s => s.rank > 0 && Object.hasOwn(HAND, s.soul)).map(s => ({
    ...s, level: RANKS[s.rank]!, faded: s.dueMs !== null && s.dueMs <= nowMs,
  }));
}

export function collections(book: SpiritBook) {
  return COLLECTIONS.map(set => ({ ...set, missing: set.words.filter(name => !book[name]?.rank || !Object.hasOwn(HAND, book[name]!.soul)) }));
}

export type SpiritEvent =
  | { type: "spirit-born"; spirit: Spirit }
  | { type: "spirit-ranked"; spirit: Spirit; from: number }
  | { type: "set-complete"; id: string };

export function advanceBook(book: SpiritBook, words: readonly Encounter[], after: Snapshot | null,
  match: string, won: boolean) {
  const events: SpiritEvent[] = [];
  const fresh: string[] = [], due: string[] = [], recovered: string[] = [];

  const next = { ...book };
  for (const w of words) {
    const prev = next[w.name];
    if (!after) {
      // The opening lookup proved this word was new. Do not pay until the portal returns.
      if (w.fresh && !prev?.paid && !w.seenOnly) next[w.name] = {
        name: w.name, meaning: w.meaning, firstMs: w.firstMs, soul: soulOf(w.name), rank: 0, win: null,
        dueMs: null, paid: false, missed: w.missed, ...prev, awaitingFirst: true,
      };
      continue;
    }
    if (prev && (w.seenOnly || !Object.hasOwn(HAND, prev.soul))) continue;
    const reading = after[w.name] ?? w.before;
    const wasDue = !!w.before?.due && w.clean;
    // A missed new spelling will already have a learning record on its next attempt.
    const pending = (w.fresh || prev?.awaitingFirst) && !prev?.paid;
    const first = !!pending && w.clean;
    if (first) fresh.push(w.name);
    else if (wasDue) due.push(w.name);
    if (w.corrected || ((prev?.missed || w.before?.retry) && w.clean)) recovered.push(w.name);
    // Crossing Radiant in this settlement cannot also count as a later due return.
    const prior = prev?.rank ?? 0;
    const rank = w.seenOnly ? 0 : prior === 3 && wasDue ? 4 :
      Math.max(prior, reading ? spiritRank(reading) : 0, w.before ? spiritRank(w.before) : 0);
    const spirit: Spirit = {
      ...prev,
      name: w.name, meaning: w.meaning || prev?.meaning || "", soul: prev?.soul ?? soulOf(w.name),
      firstMs: Math.min(prev?.firstMs ?? w.firstMs, w.firstMs),
      win: prev?.win ?? (won && w.clean ? match : null),
      rank, dueMs: reading ? reading.dueMs : prev?.dueMs ?? null,
      paid: !!prev?.paid || first, missed: w.missed,
      ...(pending && !first ? { awaitingFirst: true } : {}),
    };
    if (first) delete spirit.awaitingFirst;
    next[w.name] = spirit;
    if (rank > prior) events.push(prior === 0 ? { type: "spirit-born", spirit } :
      { type: "spirit-ranked", spirit, from: prior });
  }
  return { book: words.some(w => next[w.name] !== book[w.name]) ? next : book, events, fresh, due, recovered };
}

export const validTime = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
export const validCode = (id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(id);

export function packBook(book: SpiritBook, revision = 0, match = "") {
  const key = contentHash(revision ? [1, book, revision, match] : [1, book]);
  return { key, text: JSON.stringify({ v: 1, key, book, ...(revision ? { revision, match } : {}) }) };
}

/** Verify the original bytes first. Repair only individual entries, preserving extension fields. */
export function inspectBook(text: string) {
  try {
    const data = JSON.parse(text);
    const revision = validTime(data.revision) ? data.revision : 0;
    if (data.v !== 1 || !data.book || typeof data.book !== "object" || Array.isArray(data.book) ||
        contentHash(revision ? [1, data.book, revision, data.match] : [1, data.book]) !== data.key) return null;
    const book: Record<string, Spirit> = {};
    for (const [name, s] of Object.entries(data.book as SpiritBook)) {
      if (!validCode(name) || Object.hasOwn(Object.prototype, name) || !s || typeof s !== "object" || Array.isArray(s)) continue;
      const row: Spirit = { ...s, name, meaning: typeof s.meaning === "string" ? s.meaning : "",
        soul: validCode(s.soul) ? s.soul : soulOf(name), firstMs: validTime(s.firstMs) ? s.firstMs : 0,
        win: validCode(s.win) ? s.win : null, rank: validTime(s.rank) ? Math.min(RANKS.length - 1, s.rank) : 0,
        dueMs: validTime(s.dueMs) ? s.dueMs : null, paid: s.paid === true, missed: s.missed === true };
      if (row.paid || row.awaitingFirst !== true) delete row.awaitingFirst;
      book[name] = row;
    }
    return { key: data.key as string, book, revision, match: data.match as string | undefined, repaired: JSON.stringify(data.book) !== JSON.stringify(book) };
  } catch { return null; }
}

export function unpackBook(text: string, key: string): SpiritBook | null {
  const row = inspectBook(text);
  return row?.key === key ? row.book : null;
}
