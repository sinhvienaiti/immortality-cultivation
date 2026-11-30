/** T5: versioned source loading lives outside sim; T6/T11 persist versions in trial-keys. */
import type { TrialPassage, TrialVocabulary } from "./trial-build";
export interface TrialSources {
  readonly vocab: TrialVocabulary;
  readonly passages: readonly TrialPassage[];
  readonly versions: { readonly vocabulary: number; readonly typingTexts: number | null };
}
type Index = { readonly version: number; readonly levels: readonly { readonly level: number; readonly file: string }[] };
type FetchJson = (url: string) => Promise<unknown>;
const fetchJson: FetchJson = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("trial source: " + response.status + " " + url);
  return response.json();
};

export async function loadTrialSources(levels: readonly number[], load: FetchJson = fetchJson): Promise<TrialSources> {
  const [vi, ti, lookup, pos] = await Promise.all([
    load("/vocabulary/index.json") as Promise<Index>,
    load("/typing-texts/index.json").catch(() => null) as Promise<Index | null>,
    load("/vocabulary/lookup.json") as Promise<{ readonly entries: Readonly<Record<string, number>> }>,
    load("/vocabulary/parts-of-speech/index.json").catch(() => null) as Promise<{ readonly categories: readonly { readonly id: string; readonly tokens: readonly string[] }[] } | null>,
  ]);
  const selected = new Set(levels);
  const [vl, tl] = await Promise.all([
    Promise.all(vi.levels.filter(l => selected.has(l.level)).map(l => load("/vocabulary/" + l.file) as Promise<{ readonly entries: TrialVocabulary["entries"] }>)),
    Promise.all((ti?.levels ?? []).filter(l => selected.has(l.level)).map(l => (load("/typing-texts/" + l.file) as Promise<{ readonly passages: readonly TrialPassage[] }>).catch(() => ({ passages: [] })))),
  ]);
  const partsOfSpeech: Record<string, string[]> = {};
  for (const category of pos?.categories ?? []) for (const token of category.tokens) (partsOfSpeech[token] ??= []).push(category.id);
  return { vocab: { entries: vl.flatMap(l => l.entries), lookup: lookup.entries, partsOfSpeech }, passages: tl.flatMap(l => l.passages),
    versions: { vocabulary: vi.version, typingTexts: ti?.version ?? null } };
}
