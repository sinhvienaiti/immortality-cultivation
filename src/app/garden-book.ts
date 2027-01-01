import { WORD_GARDEN as rules } from "../content/data/garden";
import { TRIAL_DECK_WORDS } from "../content/data/trial-set";
import { contentHash, LEARNING_LEVELS, SAVE } from "../content/rules";
import { textHasBlockedWord } from "../kit/vocab/content-filter";
import { isDeckText } from "../typing/deck";
import type { DeckSource, MatchWord, WordBookEntry } from "./learning";
import type { ErrorPattern } from "./word-book-model";
import { withSaveLock, durableRead, gameStorage, quarantine, writeWithSpace, type JsonStore, type KeyStore } from "./storage";
import { splitSentences, type TrialPassage } from "./trial-build";

export interface GardenWord {
  wordId: string;
  text: string;
  vi: string;
  sentence?: string;
}

export interface ReviewWord extends GardenWord {
  missed: boolean;
  due: number;
  last?: number;
  wrote?: boolean;
  seenAt?: number;
  repeated?: boolean;
  missedAt?: number;
  mistakes?: number;
  pattern?: ErrorPattern;
}

const key = SAVE.prefix + "garden-book";
const safe = (text: string) => !textHasBlockedWord(text, { excludeMature: true });
export function usable(w: GardenWord): boolean {
  return !!w && typeof w.wordId === "string" && !!w.wordId && typeof w.text === "string" &&
    isDeckText(w.text) && safe(w.text) && typeof w.vi === "string" && !!w.vi.trim() &&
    !new RegExp("\\b" + w.text + "\\b", "i").test(w.vi);
}

const prefix = key + ".pending.";
interface Batch {
  kind: "review" | "match" | "import";
  words: ReviewWord[];
  at: number;
  visits?: [string, number][];
}
const waiting = new WeakMap<JsonStore, Map<string, Batch>>();
const localKeys = new WeakMap<JsonStore, Set<string>>();
let tab: string | undefined, sequence = 0;
const lastQueueTime = new WeakMap<JsonStore, number>();

// The browser has raw atomic reads/writes. Also support JSON-only in-memory stores.
function journal(store: JsonStore): KeyStore {
  return {
    getItem(k) {
      if (store.getItem) return store.getItem(k);
      const value = store.readJson(k);
      return value == null ? null : JSON.stringify(value);
    },
    setItem: (k, text) => store.setItem ? store.setItem(k, text) : store.writeJson(k, JSON.parse(text)),
    readItem: store.readItem?.bind(store), commitItem: store.commitItem?.bind(store),
  };
}

function parseBook(text: string) {
  // A cut during the last row can still leave a complete prefix of the word array.
  const end = text.lastIndexOf("}");
  for (const candidate of [text, text + "}", text + "]}", text + "}]}", text.slice(0, end + 1) + "]}"]) {
    try {
      const raw = JSON.parse(candidate);
      if (Array.isArray(raw?.words)) return { raw, torn: candidate !== text };
    } catch { /* try the next closing boundary */ }
  }
}

function validDetails(w: ReviewWord) {
  return (w.sentence === undefined || typeof w.sentence === "string") &&
    (w.repeated === undefined || typeof w.repeated === "boolean") &&
    [w.mistakes, w.seenAt, w.missedAt].every(n => n === undefined || (Number.isSafeInteger(n) && n >= 0)) &&
    (w.pattern === undefined || (w.pattern && ["neighbor", "spelling"].includes(w.pattern.kind) &&
      Number.isInteger(w.pattern.position) && w.pattern.position >= 0 && w.pattern.position <= w.text.length));
}

function readSlot(text: string | null | undefined, id: string) {
  let applied: string[] = [];
  const words: ReviewWord[] = [];
  const parsed = text != null && parseBook(text);
  let damaged = text != null;
  if (parsed) {
    const { checksum, ...data } = parsed.raw;
    try {
      damaged = parsed.torn || data.v !== 1 || (checksum !== undefined && checksum !== contentHash([data]));
    } catch { damaged = true; }
    if (!damaged && Array.isArray(data.applied)) applied = data.applied.filter((k: unknown) => typeof k === "string");
    for (const row of data.words) {
      if (!usable(row)) { damaged = true; continue; }
      const w = { ...row };
      if (!Number.isSafeInteger(w.due)) { w.due = 0; damaged = true; }
      if (typeof w.missed !== "boolean") { w.missed = true; damaged = true; }
      if (w.last !== undefined && (!Number.isSafeInteger(w.last) || typeof w.wrote !== "boolean")) {
        delete w.last;
        delete w.wrote;
        damaged = true;
      }
      if (!validDetails(w)) {
        delete w.sentence;
        delete w.mistakes;
        delete w.seenAt;
        delete w.repeated;
        delete w.missedAt;
        delete w.pattern;
        damaged = true;
      }
      words.push(w);
    }
  }
  return { text, id, words, damaged, applied };
}

// A snapshot is idempotent. A queued attempt contributes its error count once.
function merge(old: ReviewWord | undefined, w: ReviewWord, batch?: Batch): ReviewWord {
  const attempt = batch && batch.kind !== "import";
  if (attempt && old?.last !== undefined && old.last > batch.at && w.last !== undefined && w.last < old.last)
    w = { ...w, last: Math.max(old.last, old.missedAt ?? 0) + 1 }; // Clock corrected after a future-dated answer.
  // The same for a word mistyped in a match: a recall dated in the future must not hide it.
  if (attempt && w.missed && w.missedAt !== undefined && old?.last !== undefined && old.last > Date.now() && w.missedAt <= old.last)
    w = { ...w, missedAt: old.last + 1 };
  if (!old) return w;
  const newer = (w.last ?? -1) > (old.last ?? -1);
  const tie = w.last === old.last;
  const replace = newer || (tie && w.missed && !old.missed);
  const result = replace ? { ...old, ...w } : { ...old };
  if (replace) {
    if (!w.pattern) delete result.pattern;
    if (attempt && w.wrote && old.wrote && !old.missed && old.last !== undefined &&
        w.last !== undefined && w.last - old.last >= rules.reviewMs) result.repeated = true;
    else if (!w.repeated) delete result.repeated;
  }
  // An unscored match can reopen a word but never move its last recall.
  const mistake = (row: ReviewWord) => row.missed ? row.missedAt ?? row.last ?? -1 : -1;
  const latest = mistake(w) > mistake(old) ? w : old;
  if (latest.missed && mistake(latest) >= (result.last ?? -1)) {
    result.missed = true;
    result.due = 0;
    delete result.repeated;
    if (latest.pattern) result.pattern = latest.pattern;
    else delete result.pattern;
    if (latest.missedAt !== undefined) result.missedAt = latest.missedAt;
    else delete result.missedAt;
  } else delete result.missedAt;
  if (w.seenAt !== undefined) result.seenAt = Math.max(old.seenAt ?? 0, w.seenAt);
  if (w.sentence && !result.sentence) result.sentence = w.sentence;
  if (w.mistakes !== undefined) result.mistakes = attempt ? (old.mistakes ?? 0) + w.mistakes :
    Math.max(old.mistakes ?? 0, w.mistakes);
  return result;
}

function pack(data: object) {
  return JSON.stringify({ ...data, checksum: contentHash([data]) });
}

function pendingBatch(text: string): Batch | undefined {
  try {
    const { checksum, ...data } = JSON.parse(text);
    if (checksum === contentHash([data]) && ["match", "review", "import"].includes(data.kind) &&
        Number.isSafeInteger(data.at) && Array.isArray(data.words) && data.words.every(validWord) &&
        (data.visits === undefined || (Array.isArray(data.visits) && data.visits.every((v: unknown) =>
          Array.isArray(v) && typeof v[0] === "string" && Number.isSafeInteger(v[1]))))) return data as Batch;
  } catch { /* Keep unreadable items for recovery. */ }
}

function validWord(w: ReviewWord) {
  return usable(w) && validDetails(w) && Number.isSafeInteger(w.due) && typeof w.missed === "boolean" &&
    (w.last === undefined || (Number.isSafeInteger(w.last) && typeof w.wrote === "boolean"));
}

function applyBatch(words: Map<string, ReviewWord>, batch: Batch) {
  for (const w of batch.words) words.set(w.wordId, merge(words.get(w.wordId), w, batch));
  for (const [id, at] of batch.visits ?? []) {
    const old = words.get(id);
    if (old && at > (old.seenAt ?? old.last ?? -1)) words.set(id, { ...old, seenAt: at });
  }
}

function pendingItems(store: JsonStore) {
  const disk = journal(store);
  const batches = new Map<string, Batch>();
  let blocked = false;
  // Scan pending items first. Another writer may finish between this scan and the slot reads.
  const ids = new Set(localKeys.get(store));
  try {
    for (const k of store.keys?.() ?? []) if (k.startsWith(prefix)) ids.add(k);
  } catch { blocked = true; }
  for (const id of [...ids].sort()) {
    const text = durableRead(disk, id);
    if (text === null || text === "null") {
      localKeys.get(store)?.delete(id);
      continue;
    }
    if (text === undefined) { blocked = true; continue; }
    const batch = pendingBatch(text);
    // Leave damaged items untouched. They must not block unrelated words.
    if (batch) batches.set(id, batch);
  }
  return { disk, batches, blocked };
}

function mergeSlots(disk: KeyStore, batches: Map<string, Batch>) {
  const main = readSlot(durableRead(disk, key), key);
  const backup = durableRead(disk, key + ".bak");
  const mirror = backup === main.text ? { ...main, id: key + ".bak" } : readSlot(backup, key + ".bak");
  const applied = new Set([...main.applied, ...mirror.applied]);
  const words = new Map<string, ReviewWord>();
  function add(rows: ReviewWord[]) {
    for (const w of rows) words.set(w.wordId, merge(words.get(w.wordId), w));
  }
  add(main.words);
  if (backup !== main.text) add(mirror.words);
  for (const [id, batch] of batches) {
    if (!applied.has(id)) applyBatch(words, batch);
  }
  return { words, slots: [main, mirror] };
}

/** Re-read inside the progress lock. Receipts survive a crash between either write and cleanup. */
export function flushBook(store: JsonStore = gameStorage): Promise<boolean> {
  return withSaveLock(() => {
    const { disk, batches, blocked } = pendingItems(store);
    if (blocked || !batches.size) return !blocked && !waiting.get(store)?.size;
    const { words, slots } = mergeSlots(disk, batches);
    for (const slot of slots) {
      if (slot.text === undefined || (slot.damaged && slot.text !== null && !quarantine(disk, slot.id, slot.text))) return false;
    }
    const text = pack({ v: 1, words: [...words.values()], applied: [...batches.keys()] });
    for (const slot of slots) if (!writeWithSpace(disk, slot.id, text)) return false;
    for (const id of batches.keys()) {
      if (store.removeItem ? store.removeItem(id) : disk.setItem(id, "null")) localKeys.get(store)?.delete(id);
    }
    return true;
  }).catch(() => false);
}

export function readBook(store: JsonStore = gameStorage): ReviewWord[] {
  const { disk, batches } = pendingItems(store);
  const { words } = mergeSlots(disk, batches);
  if (batches.size) void flushBook(store);
  for (const batch of waiting.get(store)?.values() ?? []) applyBatch(words, batch);
  return [...words.values()];
}

// Each item has one writer and is immutable, so cleaning another tab's item cannot erase its next write.
function enqueue(batch: Batch, store: JsonStore): boolean {
  const disk = journal(store);
  const queue = waiting.get(store) ?? new Map<string, Batch>();
  const ids = localKeys.get(store) ?? new Set<string>();
  waiting.set(store, queue);
  localKeys.set(store, ids);
  if (batch.words.length || batch.visits?.length) {
    if (!batch.words.every(validWord)) return false;
    tab ??= crypto.getRandomValues(new Uint32Array(4)).join("-");
    // Replay closed tabs in time order while preserving local order across clock resets.
    const queued = Math.max(lastQueueTime.get(store) ?? 0, batch.at);
    lastQueueTime.set(store, queued);
    const id = prefix + String(queued).padStart(16, "0") + "." + tab + "." + String(++sequence).padStart(12, "0");
    queue.set(id, batch);
  }
  for (const [id, item] of queue) {
    let text: string;
    try { text = pack(item); } catch { queue.delete(id); return false; }
    if (!writeWithSpace(disk, id, text)) return false;
    ids.add(id);
    queue.delete(id);
  }
  void flushBook(store);
  return true;
}

export function saveReview(entries: ReviewWord[], store: JsonStore): boolean {
  const words = entries.map(w => w.last === undefined ? w : { ...w, seenAt: w.last });
  return enqueue({ kind: "review", words, at: Date.now() }, store);
}

export function rememberBook(book: readonly WordBookEntry[], words: readonly MatchWord[], store = gameStorage): boolean {
  const at = Date.now();
  const match = new Map(words.map(w => [w.wordId, w]));
  const entries = book.flatMap(({ wordId, text, kind, vi }) => {
    const detail = match.get(wordId);
    const errors = detail && (detail.count || detail.errors || detail.answerErrors !== undefined)
      ? detail.errors + (detail.answerErrors ?? 0) : undefined;
    const missed = !!(errors || detail?.sloppy || kind === "mistyped");
    const seenAt = detail?.seenAt ?? at;
    const word = { wordId, text, vi: vi?.trim() ?? "", missed, due: 0, seenAt,
      missedAt: missed ? detail?.missedAt ?? seenAt : undefined, mistakes: errors, pattern: detail?.pattern };
    return usable(word) ? [word] : [];
  });
  // Clean repeats may be absent from the results list. Refresh only words already in the book.
  const visits: [string, number][] = [];
  for (const w of entries) match.delete(w.wordId);
  for (const w of match.values()) if (w.seenAt !== undefined) visits.push([w.wordId, w.seenAt]);
  return enqueue({ kind: "match", words: entries, at, visits }, store);
}

export function exportBook(store: JsonStore = gameStorage): string {
  return pack({ v: 1, words: readBook(store) });
}

export function importBook(text: string, store: JsonStore = gameStorage): boolean {
  const slot = readSlot(text, key);
  return !slot.damaged && enqueue({ kind: "import", words: slot.words, at: Date.now() }, store);
}

const samples = rules.sample.map(text => ({
  wordId: text, text, vi: TRIAL_DECK_WORDS.find(w => w.level === 1 && w.en === text)!.vi, sentence: rules.examples[text],
})).filter(usable);

export function studySentence(text: string, passages: readonly TrialPassage[]) {
  const re = new RegExp("\\b" + text + "\\b", "gi");
  return Object.hasOwn(rules.examples, text)
      ? rules.examples[text as keyof typeof rules.examples]
      : passages.filter(p => p.targetWords.includes(text)).flatMap(p => splitSentences(p.text))
        .find(s => s.length <= 120 && safe(s) && s.match(re)?.length === 1);
}

export function gardenWords(source: DeckSource, book: ReviewWord[], recent: readonly string[], now: number,
  passages: readonly TrialPassage[] = []) {
  const saved = new Map(book.map(w => [w.wordId, w]));
  const fresh = new Set(recent);
  const candidates = new Map<string, { word: GardenWord; rank: number; mastery: number }>();
  const meanings = new Map<string, Set<string>>();
  function add(word: GardenWord, mastery: number, due: boolean, met: boolean) {
    if (!usable(word)) return;
    const vi = word.vi.trim().toLowerCase();
    const texts = meanings.get(vi) ?? new Set<string>();
    texts.add(word.text);
    meanings.set(vi, texts);
    const old = saved.get(word.wordId);
    if (old && old.due > now) return;
    if (!old && !met && !fresh.has(word.wordId)) return;
    const rank = old?.missed ? 0 : mastery < LEARNING_LEVELS.weakMastery ? 1 : 2;
    if (rank === 2 && !due && !old) return;
    candidates.set(word.wordId, { word, rank, mastery });
  }
  const available = new Set(source.records.map(w => w.wordId));
  for (const { wordId, text, mastery, group } of source.records) {
    add({ wordId, text, vi: source.gloss.get(wordId)?.vi.trim() ?? "" }, mastery, group === "due", group !== "new");
  }
  // If the vocabulary pack itself is down, the local book still has the checked spelling and gloss.
  if (source.fallback) for (const { wordId, text, vi } of book) {
    if (!available.has(wordId)) add({ wordId, text, vi }, 0, true, true);
  }
  const seen = new Set<string>();
  const words: GardenWord[] = [];
  for (const { word } of [...candidates.values()].sort((a, b) => a.rank - b.rank || a.mastery - b.mastery ||
      (a.word.wordId < b.word.wordId ? -1 : 1))) {
    if (seen.has(word.text) || meanings.get(word.vi.trim().toLowerCase())!.size > 1) continue;
    seen.add(word.text);
    const sentence = studySentence(word.text, passages);
    words.push({ ...word, sentence });
    if (words.length === rules.maxWords) break;
  }
  return words.length ? { words, sample: false } : { words: samples, sample: true };
}
