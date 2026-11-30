/** T5: replayable presentation only. Timing and word selection belong to the sim. */
import type { DeckWord, TalismanRealm, TrialKind } from "../content/types";
import { TRIAL_TEMPLATES } from "../content/data/trial-templates";
import { RngStream } from "../kit/platform/rng";

export interface TrialItem {
  /** Optional only for legacy T5 sheets; new sheets always identify their target(s). */
  readonly wordId?: string;
  readonly targets?: readonly { readonly wordId: string; readonly tokenIndex: number }[];
  readonly prompt: string;
  readonly answer: string;
  readonly hintVi?: string;
  readonly choices?: readonly string[];
}
export interface TrialSheet {
  readonly items: readonly TrialItem[];
  readonly kind: TrialKind;
  readonly encounteredWordIds?: readonly string[];
  readonly limitMs: number;
  readonly expectedMs: number;
  readonly allowedSlips: number;
}
export interface TrialVocabulary {
  readonly entries: readonly { readonly id: string; readonly en: string; readonly vi: string; readonly ipa?: string }[];
  /** Full vocabulary/lookup.json entries, not just the selected deck. */
  readonly lookup: Readonly<Record<string, number>>;
  readonly partsOfSpeech?: Readonly<Record<string, readonly string[]>>;
}
export interface TrialPassage { readonly id: string; readonly targetWords: readonly string[]; readonly text: string }

/** Keep common title abbreviations and dotted abbreviations attached, including inside quotes. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (!/[.!?]/.test(text[i]!)) continue;
    const prefix = text.slice(start, i + 1);
    if (text[i] === "." && (/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc)\.|\b(?:e\.g|i\.e)\.)$/i.test(prefix)
      || /[A-Za-z]\.[A-Za-z]/.test(text.slice(i - 1, i + 2)))) continue;
    let end = i + 1;
    while (end < text.length && /[.!?"'”’)]/.test(text[end]!)) end++;
    if (end < text.length && !/\s/.test(text[end]!)) continue;
    const sentence = text.slice(start, end).trim();
    if (sentence) out.push(sentence);
    start = end; i = end - 1;
  }
  const tail = text.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

const tokens = (s: string): string[] => s.trim().split(/\s+/).filter(Boolean);
const contains = (s: string, w: string): boolean => {
  const parts: readonly string[] = s.toLowerCase().match(/[a-z]+/g) ?? [];
  return parts.includes(w.toLowerCase());
};
const tokenContains = (token: string, text: string): boolean => {
  const parts: readonly string[] = token.toLowerCase().match(/[a-z]+/g) ?? [];
  return parts.includes(text.toLowerCase());
};
const hasAll = (s: string, words: readonly string[]): boolean => words.every(w => contains(s, w));

function template(words: readonly string[], count: number | undefined, vocab: TrialVocabulary, rng: RngStream): string {
  const w = words[0]!;
  const pos = vocab.partsOfSpeech?.[w] ?? [];
  const rows = TRIAL_TEMPLATES.filter(t => (t.pos === "neutral" || pos.includes(t.pos)) && t.text.includes("{w2}") === (words.length > 1))
    .map(t => ({ ...t, rendered: t.text.replaceAll("{w}", w).replaceAll("{w2}", words[1] ?? w) }))
    .filter(t => count === undefined || tokens(t.rendered).length === count);
  const preferred = rows.filter(t => t.pos !== "neutral");
  const pool = preferred.length ? preferred : rows;
  if (!pool.length) throw new Error("trial: no template for sentence length " + count);
  return pool[rng.int(0, pool.length - 1)]!.rendered;
}

function sentence(words: readonly string[], count: number | undefined, vocab: TrialVocabulary, passages: readonly TrialPassage[], rng: RngStream): string {
  const candidates: string[] = [];
  for (const passage of passages) {
    const sentences = splitSentences(passage.text);
    for (let i = 0; i < sentences.length; i++) {
      const a = sentences[i]!;
      if (hasAll(a, words)) candidates.push(a);
      if (i + 1 < sentences.length) {
        const joined = a + " " + sentences[i + 1]!;
        if (hasAll(joined, words)) candidates.push(joined);
      }
    }
  }
  // Stable lexical tie-breaks use source order, never a host locale.
  candidates.sort((a, b) => tokens(a).length - tokens(b).length);
  if (count === undefined && candidates.length) return candidates[0]!;
  if (count !== undefined) {
    const exact = candidates.find(s => tokens(s).length === count);
    if (exact) return exact;
    // A one-word trim is safe only for a trailing discourse adverb; otherwise use authored prose.
    for (const s of candidates) if (tokens(s).length === count + 1 && /\s(?:today|yesterday|now|here|again|together)[.!?]?$/.test(s)) {
      const trimmed = s.replace(/\s(?:today|yesterday|now|here|again|together)([.!?]?)$/, "$1");
      if (hasAll(trimmed, words)) return trimmed;
    }
  }
  return template(words, count, vocab, rng);
}

function shuffle<T>(items: readonly T[], rng: RngStream): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

/** Reject dictionary collisions. The deterministic swap search also covers repeated leading letters. */
function scramble(word: string, lookup: TrialVocabulary["lookup"], rng: RngStream): string | undefined {
  const anchor = word.length >= 7;
  const from = anchor ? 1 : 0, to = anchor ? word.length - 1 : word.length;
  const valid = (s: string): boolean => s !== word && !Object.hasOwn(lookup, s);
  for (let attempt = 0; attempt < 20; attempt++) {
    const a = [...word];
    const inner = shuffle(a.slice(from, to), rng);
    a.splice(from, inner.length, ...inner);
    const s = a.join(""); if (valid(s)) return s;
  }
  for (let i = from; i < to; i++) for (let j = i + 1; j < to; j++) {
    const a = [...word]; [a[i], a[j]] = [a[j]!, a[i]!];
    const s = a.join(""); if (valid(s)) return s;
  }
  // No valid anagram exists (e.g. all permutations are real words): retain the meaning question.
  return undefined;
}

export function buildTrial(realm: TalismanRealm, deck: readonly DeckWord[], vocab: TrialVocabulary, passages: readonly TrialPassage[]): TrialSheet {
  const rng = new RngStream(realm.seedForView);
  const targets = realm.wordIdx.map(i => { const w = deck[i]; if (!w) throw new Error("trial: deck index " + i); return w; });
  const gloss = (w: DeckWord): string | undefined => vocab.entries.find(e => e.id === w.wordId || e.en.toLowerCase() === w.text)?.vi;
  const items: TrialItem[] = [];
  if (realm.kind === "scripture") {
    const answer = sentence(targets.map(w => w.text), realm.sentenceWords, vocab, passages, rng);
    items.push({ prompt: answer, answer, targets: targets.map(w => ({ wordId: w.wordId,
      tokenIndex: tokens(answer).findIndex(token => tokenContains(token, w.text)) })) });
  } else for (const w of targets) {
    const hintVi = gloss(w);
    if (realm.kind === "mend") {
      const full = sentence([w.text], undefined, vocab, passages, rng);
      const prompt = full.replace(new RegExp("\\b" + w.text + "\\b", "gi"), "____");
      items.push({ wordId: w.wordId, prompt: `Complete the sentence: ${prompt} (${w.text[0]}...)`, answer: w.text, hintVi });
    } else if (realm.kind === "truth") {
      const scrambled = scramble(w.text, vocab.lookup, rng);
      items.push({ wordId: w.wordId, prompt: scrambled ? `Restore the word: ${scrambled}` : "Type the English word.", answer: w.text, hintVi });
    } else {
      const used = new Set([w.text[0]]);
      const distractors = shuffle(deck.filter(d => d.group !== "new"), rng).filter(d => {
        if (used.has(d.text[0])) return false;
        used.add(d.text[0]); return true;
      }).slice(0, 3);
      const choices = !realm.forceTypedQuestion && distractors.length === 3 && rng.int(0, 1) === 1
        ? shuffle([w.text, ...distractors.map(d => d.text)], rng) : undefined;
      items.push({ wordId: w.wordId, prompt: choices ? "Type the first two letters of your choice." : "Type the English word.", answer: w.text, hintVi, ...(choices ? { choices } : {}) });
    }
  }
  return { items, encounteredWordIds: deck.filter(w => w.group !== "new" || w.assumed).map(w => w.wordId), kind: realm.kind, limitMs: realm.limitMs, expectedMs: realm.expectedMs, allowedSlips: realm.allowedSlips };
}
