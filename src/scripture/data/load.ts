/** Reads the shared libraries (/typing-texts/, /vocabulary/); every failure falls back to the built-in passage. */
import { isAllowedEntry } from "../../kit/vocab/content-filter";
import type { VocabularyEntry } from "../../kit/vocab/types";
import { loadVocabularyGrammarIndex, loadVocabularyGrammarModule, loadVocabularyIndex, loadVocabularyPosCategory, loadVocabularyPosIndex, loadVocabularyTopic, loadVocabularyTopicIndex } from "../../kit/vocab/vocabulary";
import { toWords } from "../sim/texts";
import { toVietnameseWords } from "../sim/vietnamese";
import { FALLBACK_ID, FALLBACK_TEXT } from "./fallback";

export interface Passage { readonly id: string; readonly title: string; readonly words: readonly string[]; /** Words the passage was written to teach. */ readonly targets: readonly string[] }
export interface Loaded<T> { readonly items: readonly T[]; readonly offline: boolean }

export const PASSAGE_LEVELS = 20;
export const WORD_LEVELS = 100;
const TIMEOUT_MS = 6_000;

const file = (level: number) => String(level).padStart(3, "0") + ".json";

export async function json(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(url + " " + response.status);
  return response.json();
}

const list = (data: unknown, key: string): Record<string, unknown>[] => {
  const value = (data as Record<string, unknown> | null)?.[key];
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null) : [];
};

export function parsePassages(data: unknown): Passage[] {
  return list(data, "passages").flatMap((item) => {
    if (typeof item.id !== "string" || typeof item.text !== "string") return [];
    const words = toWords(item.text);
    return words.length < 10 ? [] : [{ id: item.id, title: typeof item.topic === "string" ? item.topic : item.id, words, targets: Array.isArray(item.targetWords) ? item.targetWords.filter((word): word is string => typeof word === "string") : [] }];
  });
}

/** Single plain words only: random words have no punctuation to hint at a phrase. */
export function parseWords(data: unknown): string[] {
  return list(data, "entries")
    .filter((item) => typeof item.en === "string" && /^[a-z]{2,}$/.test(item.en) && isAllowedEntry(item as unknown as VocabularyEntry))
    .map((item) => item.en as string);
}

const passages = new Map<number, Promise<Loaded<Passage>>>();
const words = new Map<number | string, Promise<Loaded<string>>>();

/** One request per level or shelf; a failed one is asked for again next time. */
function once<K extends number | string, T>(cache: Map<K, Promise<Loaded<T>>>, level: K, load: () => Promise<readonly T[]>, spare: () => readonly T[]): Promise<Loaded<T>> {
  let hit = cache.get(level);
  if (hit === undefined) {
    hit = load().then((items) => {
      if (items.length === 0) throw new Error("scripture: " + level + " is empty");
      return { items, offline: false };
    }).catch((error: unknown) => {
      console.warn("scripture: using the built-in text.", error);
      cache.delete(level);
      return { items: spare(), offline: true };
    });
    cache.set(level, hit);
  }
  return hit;
}

export const loadPassages = (level: number): Promise<Loaded<Passage>> =>
  once(passages, level, async () => parsePassages(await json("/typing-texts/levels/" + file(level))),
    () => [{ id: FALLBACK_ID, title: "the brush and the hill", words: toWords(FALLBACK_TEXT), targets: [] }]);

/** The words of this level and the one before it. */
export const loadWords = (level: number): Promise<Loaded<string>> =>
  once(words, level, async () => (await Promise.all([...new Set([Math.max(1, level - 1), level])].map((n) => json("/vocabulary/levels/" + file(n))))).flatMap(parseWords),
    spareWords);
const spareWords = () => [...new Set(toWords(FALLBACK_TEXT.toLowerCase()).map((word) => word.replace(/[^a-z]/g, "")).filter((word) => word.length > 1))];

// ── Words by topic, word type and grammar ───────────────────────────────────

export const SHELVES = ["topic", "type", "grammar"] as const;
export type ShelfKind = (typeof SHELVES)[number];
export interface Shelf { readonly id: string; readonly label: string; readonly group: string }
export type Catalog = Readonly<Record<ShelfKind, readonly Shelf[]>>;
/** Fewer words than this make a page of repeats. */
const SHELF_WORDS = 8;

let catalog: Promise<Catalog> | null = null;
const title = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replaceAll("-", " ");

/** What the library can be sorted by; null when it cannot be reached. */
export const loadCatalog = (): Promise<Catalog | null> =>
  (catalog ??= Promise.all([loadVocabularyTopicIndex(), loadVocabularyPosIndex(), loadVocabularyGrammarIndex()]).then(([topics, types, grammar]) => ({
    topic: topics.topics.filter((t) => t.count >= SHELF_WORDS).map((t) => ({ id: t.id, label: t.label, group: t.groupLabel ?? "" })),
    type: types.categories.filter((t) => t.entries.length >= SHELF_WORDS).map((t) => ({ id: t.id, label: title(t.id) + "s", group: "" })),
    grammar: grammar.modules.map((m) => ({ id: m.id, label: m.label, group: "" })),
  }))).catch((error: unknown) => {
    console.warn("scripture: no topics, word types or grammar.", error);
    catalog = null;
    return null;
  });

/** The words on one shelf, filtered like every other word. */
export const loadShelf = (kind: ShelfKind, id: string): Promise<Loaded<string>> =>
  once(words, kind + ":" + id, async () => {
    const index = await loadVocabularyIndex();
    const { entries } = kind === "topic" ? await loadVocabularyTopic(id, await loadVocabularyTopicIndex(), index)
      : kind === "type" ? await loadVocabularyPosCategory(id, await loadVocabularyPosIndex(), index)
        : await loadVocabularyGrammarModule(id, await loadVocabularyGrammarIndex(), await loadVocabularyTopicIndex(), index);
    return parseWords({ entries });
  }, spareWords);

// ── Everyday lessons (Vietnamese) ───────────────────────────────────────────

const EVERYDAY = "/typing-texts/everyday/";
export interface Lesson { readonly id: number; readonly title: string; readonly passages: number }
let lessons: Promise<readonly Lesson[]> | null = null;
const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

/** The lessons this server has; none when they have not been put there (scripts/scripture/everyday.mjs). */
export const loadLessons = (): Promise<readonly Lesson[]> =>
  (lessons ??= json(EVERYDAY + "index.json").then((data) => list(data, "lessons").flatMap((item) =>
    whole(item.id) && typeof item.title === "string" && whole(item.passages) && item.passages > 0 ? [{ id: item.id, title: item.title, passages: item.passages }] : [])).catch(() => []));

const lessonTexts = new Map<number, Promise<Loaded<Passage>>>();
export const loadLesson = (id: number): Promise<Loaded<Passage>> =>
  once(lessonTexts, id, async () => {
    const data = (await json(EVERYDAY + "lessons/" + file(id))) as { title?: unknown; passages?: unknown } | null;
    return (Array.isArray(data?.passages) ? data.passages : []).flatMap((text, n) =>
      typeof text === "string" && text.trim() !== "" ? [{ id: "everyday-" + id + "-" + n, title: String(data?.title), words: toVietnameseWords(text), targets: [] }] : []);
  }, () => []);
