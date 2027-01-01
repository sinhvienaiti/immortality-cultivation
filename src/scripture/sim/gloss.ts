/** Finds the dictionary word, or two-word phrase, each place of a page belongs to. Pure. */
import { bare } from "./texts";

/** `exact` false: the page has another form of the word ("helped" for "help"). */
export interface Span { readonly from: number; readonly to: number; readonly key: string; readonly exact: boolean }

const MIN_BASE = 3;
const undouble = (word: string) => (/([^aeiouls])\1$/.test(word) ? [word.slice(0, -1)] : []);

/** Likely dictionary forms of a regular ending, best first. */
export function baseForms(word: string): string[] {
  const forms: string[] = [];
  const cut = (end: string, put = "") => { if (word.endsWith(end)) forms.push(word.slice(0, -end.length) + put); };
  cut("'s");
  cut("ies", "y");
  cut("ied", "y");
  for (const end of ["ed", "ing"]) if (word.endsWith(end)) {
    const stem = word.slice(0, -end.length);
    forms.push(...undouble(stem), stem, stem + "e");
  }
  if (!/(ss|us|is)$/.test(word)) { cut("s"); cut("es"); }
  return [...new Set(forms)].filter((form) => form.length >= MIN_BASE);
}

/** One entry per word of the page; a phrase gives the same span to both its words. */
export function findSpans(words: readonly string[], has: (key: string) => boolean): (Span | null)[] {
  const names = words.map(bare);
  const out: (Span | null)[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const name = names[i]!;
    // A comma or full stop between two words means they are no phrase.
    const pair = i + 1 < words.length && /[a-z]$/i.test(words[i]!) && /^[a-z]/i.test(words[i + 1]!) ? name + " " + names[i + 1]! : "";
    if (pair !== "" && has(pair)) {
      const span = { from: i, to: i + 1, key: pair, exact: true };
      out.push(span, span);
      i += 1;
      continue;
    }
    const key = name === "" ? undefined : has(name) ? name : baseForms(name).find(has);
    out.push(key === undefined ? null : { from: i, to: i, key, exact: key === name });
  }
  return out;
}
