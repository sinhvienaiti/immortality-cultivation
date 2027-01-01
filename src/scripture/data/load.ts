/** Reads the shared libraries (/typing-texts/, /vocabulary/); every failure falls back to the built-in passage. */
import { isAllowedEntry } from "../../kit/vocab/content-filter";
import type { VocabularyEntry } from "../../kit/vocab/types";
import { toWords } from "../sim/texts";
import { FALLBACK_ID, FALLBACK_TEXT } from "./fallback";

export interface Passage { readonly id: string; readonly title: string; readonly words: readonly string[] }
export interface Loaded<T> { readonly items: readonly T[]; readonly offline: boolean }

export const PASSAGE_LEVELS = 20;
export const WORD_LEVELS = 100;
const TIMEOUT_MS = 6_000;

const file = (level: number) => String(level).padStart(3, "0") + ".json";

async function json(url: string): Promise<unknown> {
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
    return words.length < 10 ? [] : [{ id: item.id, title: typeof item.topic === "string" ? item.topic : item.id, words }];
  });
}

/** Single plain words only: random words have no punctuation to hint at a phrase. */
export function parseWords(data: unknown): string[] {
  return list(data, "entries")
    .filter((item) => typeof item.en === "string" && /^[a-z]{2,}$/.test(item.en) && isAllowedEntry(item as unknown as VocabularyEntry))
    .map((item) => item.en as string);
}

const passages = new Map<number, Promise<Loaded<Passage>>>();
const words = new Map<number, Promise<Loaded<string>>>();

/** One request per level; a failed level is asked for again next time. */
function once<T>(cache: Map<number, Promise<Loaded<T>>>, level: number, load: () => Promise<readonly T[]>, spare: () => readonly T[]): Promise<Loaded<T>> {
  let hit = cache.get(level);
  if (hit === undefined) {
    hit = load().then((items) => {
      if (items.length === 0) throw new Error("scripture: level " + level + " is empty");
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
    () => [{ id: FALLBACK_ID, title: "the brush and the hill", words: toWords(FALLBACK_TEXT) }]);

/** The words of this level and the one before it. */
export const loadWords = (level: number): Promise<Loaded<string>> =>
  once(words, level, async () => (await Promise.all([...new Set([Math.max(1, level - 1), level])].map((n) => json("/vocabulary/levels/" + file(n))))).flatMap(parseWords),
    () => [...new Set(toWords(FALLBACK_TEXT.toLowerCase()).map((word) => word.replace(/[^a-z]/g, "")).filter((word) => word.length > 1))]);
