import { TRIAL_TEMPLATES } from "../content/data/trial-templates";
import { WORD_GARDEN } from "../content/data/garden";
import { MATURE_WORDS, SENSITIVE_WORDS } from "../kit/vocab/content-filter";
import { isDeckText } from "../typing/fallback";
import type { ReviewWord } from "./garden-book";

export type Shelf = "New" | "Growing" | "Known";
export interface ErrorPattern {
  kind: "neighbor" | "spelling";
  /** Zero-based position of the first mismatch. No answer or key log. */
  position: number;
}

const keyboard = new Map<string, [number, number]>();
["qwertyuiop", "asdfghjkl", "zxcvbnm"].forEach((row, y) => {
  for (let x = 0; x < row.length; x++) keyboard.set(row[x]!, [x + [0, .25, .75][y]!, y]);
});

/** Describe the observed QWERTY pattern, never infer what the learner knows. */
export function keyPattern(text: string, position: number, typed: string): ErrorPattern | undefined {
  const a = keyboard.get(text[position]!), b = keyboard.get(typed);
  if (!a || !b || typed === text[position]) return;
  const dx = a[0] - b[0], dy = a[1] - b[1];
  return { kind: dx * dx + dy * dy <= 1.5625 ? "neighbor" : "spelling", position };
}

export function answerPattern(text: string, answer: string): ErrorPattern | undefined {
  if (!/^[a-z]+$/.test(answer) || text === answer) return;
  let position = 0;
  while (position < text.length && text[position] === answer[position]) position++;
  if (text.length === answer.length && text.slice(position + 1) === answer.slice(position + 1))
    return keyPattern(text, position, answer[position]!);
  // A missing, extra or transposed letter is a spelling practice cue.
  const rest = text.slice(position), typed = answer.slice(position);
  if (rest.slice(1) === typed || typed.slice(1) === rest ||
      (rest[0] === typed[1] && rest[1] === typed[0] && rest.slice(2) === typed.slice(2))) {
    return { kind: "spelling", position };
  }
}

const examples: Readonly<Record<string, string>> = WORD_GARDEN.examples;

const neutral = TRIAL_TEMPLATES.filter(t => t.pos === "neutral" && t.text.length <= 25 && !t.text.includes("{w2}"));

// ASCII sentences need a single token pass for both kit lists and exact word count.
function safeExample(text: string, sentence: string) {
  if (sentence.length > 120 || !/^[a-zA-Z0-9 ",.'!?-]+$/.test(sentence)) return false;
  const lower = sentence.toLowerCase();
  let hits = 0, start = 0;
  for (let i = 0; i <= lower.length; i++) {
    const code = lower.charCodeAt(i);
    if (code >= 97 && code <= 122) continue;
    if (i > start) {
      const token = lower.slice(start, i);
      if (SENSITIVE_WORDS.has(token) || MATURE_WORDS.has(token)) return false;
      if (token === text) hits++;
    }
    start = i + 1;
  }
  return hits === 1;
}

function example(text: string, sentence?: string): string {
  if (sentence && safeExample(text, sentence)) return sentence;
  if (Object.hasOwn(examples, text)) return examples[text]!;
  const index = (text.charCodeAt(0) + text.length) % neutral.length;
  for (let i = 0; i < neutral.length; i++) {
    const template = neutral[(index + i) % neutral.length]!.text;
    if (!template.toLowerCase().includes(text)) return template.replace("{w}", text);
  }
  return `I can spell “${text}”.`;
}

export interface BookFilter {
  initial?: string;
  shelf?: Shelf;
  search?: string;
}

function advice(pattern: ErrorPattern | null): string {
  if (!pattern) return "There is not enough typing detail to explain the error.";
  const n = pattern.position + 1;
  return pattern.kind === "neighbor" ? `Check letter ${n} for a neighboring key slip.` :
    `Practice the spelling from position ${n}.`;
}

function shelfOf(word: ReviewWord, now: number): Shelf {
  return word.missed ? "Growing" : word.last === undefined ? "New" :
    word.repeated && word.wrote && word.due > now ? "Known" : "Growing";
}

function entry(word: ReviewWord, shelf: Shelf) {
  const pattern = word.missed ? word.pattern ?? null : null;
  return {
    wordId: word.wordId, text: word.text, vi: word.vi, sentence: example(word.text, word.sentence),
    shelf, lastSeen: word.seenAt ?? word.last ?? null, mistakes: word.mistakes ?? null,
    due: word.due, pattern, advice: word.missed ? advice(pattern) : null,
  };
}

type Entry = ReturnType<typeof entry>;
function priority(word: ReviewWord) {
  return word.missed ? 0 : word.last !== undefined ? 1 : 2;
}

function before(a: ReviewWord, b: ReviewWord) {
  return priority(a) - priority(b) || a.due - b.due || (a.wordId < b.wordId ? -1 : 1);
}

/** Calendar week starts Monday UTC. Counts are distinct words, independent of filters. */
export function wordBookModel(book: readonly ReviewWord[], now: number, filter: BookFilter = {}) {
  const day = 86_400_000;
  // 1970-01-01 was a Thursday.
  const start = (Math.floor((now / day + 3) / 7) * 7 - 3) * day;
  const initial = filter.initial?.trim().toLowerCase(), search = filter.search?.trim().toLowerCase();
  const entries: Entry[] = [], next: ReviewWord[] = [];
  const counts = { New: 0, Growing: 0, Known: 0 };
  let seen = 0, reviewed = 0, written = 0;
  for (const word of book) {
    if (!isDeckText(word.text) || SENSITIVE_WORDS.has(word.text) || MATURE_WORDS.has(word.text)) continue;
    const shelf = shelfOf(word, now);
    counts[shelf]++;
    if (word.seenAt !== undefined) {
      if (word.seenAt >= start && word.seenAt <= now) seen++;
      if (word.last !== undefined && word.last >= start && word.last <= now) {
        reviewed++;
        if (word.wrote) written++;
      }
    }
    // Only prepare examples for visible words and the three recommendations.
    if ((!initial || word.text.startsWith(initial)) && (!filter.shelf || shelf === filter.shelf) &&
        (!search || word.text.includes(search) || word.vi.toLowerCase().includes(search))) entries.push(entry(word, shelf));
    if (word.due > now) continue;
    let i = 0;
    while (i < next.length && before(next[i]!, word) < 0) i++;
    if (i < 3) {
      next.splice(i, 0, word);
      if (next.length > 3) next.pop();
    }
  }
  const reviewNow = next.map(word => {
    const row = entry(word, shelfOf(word, now));
    const reason = row.pattern ? row.pattern.kind === "neighbor"
      ? `A neighboring key replaced letter ${row.pattern.position + 1}.`
      : `The spelling changed at position ${row.pattern.position + 1}.`
      : word.missed ? "This word needs another try, but the error details are missing."
      : row.shelf === "New" ? "You have not reviewed this word yet." : "This word is due for review.";
    return { ...row, reason };
  });
  return { entries, counts, week: seen || reviewed ? { start, seen, reviewed, written } : null, reviewNow };
}
