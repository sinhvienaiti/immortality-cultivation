/** Vietnamese meanings from the shared vocabulary; a page without them is still a page. */
import type { VocabularyEntry } from "../../kit/vocab/types";
import { loadVocabularyIndex, loadVocabularyLevel, vocabularyUrl } from "../../kit/vocab/vocabulary";
import { findSpans, type Span } from "../sim/gloss";

export interface Glosses { readonly spans: readonly (Span | null)[]; readonly entries: ReadonlyMap<string, VocabularyEntry> }
export const NO_GLOSSES: Glosses = { spans: [], entries: new Map() };

type Library = { index: Awaited<ReturnType<typeof loadVocabularyIndex>>; levels: Record<string, number> };
let library: Promise<Library> | null = null;

async function openLibrary(): Promise<Library> {
  const [index, response] = await Promise.all([loadVocabularyIndex(), fetch(vocabularyUrl("lookup.json"))]);
  const data = (await response.json()) as { entries?: unknown };
  if (!response.ok || typeof data.entries !== "object" || data.entries === null) throw new Error("scripture: no vocabulary lookup");
  return { index, levels: data.entries as Record<string, number> };
}

/** Loads only the levels this page needs; the kit keeps each level once loaded. */
export async function loadGlosses(words: readonly string[]): Promise<Glosses> {
  try {
    library ??= openLibrary();
    const { index, levels } = await library;
    const inLibrary = (key: string) => Object.hasOwn(levels, key);
    const keys = new Set(findSpans(words, inLibrary).flatMap((span) => (span === null ? [] : [span.key])));
    const wanted = [...new Set([...keys].map((key) => levels[key]!))];
    const lists = await Promise.all(wanted.map((level) => loadVocabularyLevel(level, index)));
    const entries = new Map<string, VocabularyEntry>();
    for (const entry of lists.flat()) {
      const key = entry.en.toLowerCase();
      if (keys.has(key)) entries.set(key, entry);
    }
    // Again with what really loaded: filtered words have no entry.
    return { spans: findSpans(words, (key) => entries.has(key)), entries };
  } catch (error) {
    console.warn("scripture: no meanings for this page.", error);
    library = null;
    return NO_GLOSSES;
  }
}
