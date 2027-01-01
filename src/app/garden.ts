import { WORD_GARDEN as rules } from "../content/data/garden";
import { SAVE } from "../content/rules";
import { bridgeSender, createLearningQueue, loadDeckSource, recallEvent, type DeckSource, type IcLearningEvent } from "./learning";
import { gardenWords, readBook, saveReview, usable, type GardenWord } from "./garden-book";
import { answerPattern } from "./word-book-model";
import { gameStorage, loadKey, type JsonStore } from "./storage";
import { loadTrialSources, type TrialSources } from "./trial-sources";

const key = SAVE.prefix + "word-garden";
interface FirstAnswer {
  wrote: boolean;
  at: number;
  delayed: boolean;
  previouslyCorrect: boolean;
}

interface Session {
  v: 1;
  version: number;
  words: readonly GardenWord[];
  sample: boolean;
  chunk: number;
  index: number;
  first: (FirstAnswer | null)[];
}

function steps(s: Session) {
  const order = [];
  for (let start = 0; start < s.words.length; start += s.chunk) {
    for (const round of ["recognize", "recall"] as const) {
      for (let i = start; i < Math.min(start + s.chunk, s.words.length); i++) order.push({ round, i });
    }
  }
  return order;
}

function resume(raw: unknown, version: number, source: DeckSource): Session | undefined {
  const s = raw as Session;
  if (s?.v !== rules.v || s.sample !== false || (!source.fallback && version && s.version !== version) ||
      !Array.isArray(s.words) || !s.words.length || s.words.length > rules.maxWords ||
      !s.words.every(w => usable(w) && (!w.sentence || typeof w.sentence === "string") &&
        (source.fallback || source.records.some(r => r.wordId === w.wordId && r.text === w.text))) ||
      (s.chunk !== rules.chunk && s.chunk !== rules.maxWords) || !Array.isArray(s.first) ||
      s.first.length !== s.words.length || !Number.isInteger(s.index) || s.index < 0 || s.index >= 2 * s.words.length) return;
  for (const [index, step] of steps(s).entries()) {
    if (step.round !== "recall") continue;
    const a = s.first[step.i];
    if (!a) { if (index < s.index || a !== null) return; }
    else if (index > s.index || (index === s.index && a.wrote) || !Number.isSafeInteger(a.at) ||
      ![a.wrote, a.delayed, a.previouslyCorrect].every(b => typeof b === "boolean")) return;
  }
  return s;
}

export interface GardenOptions {
  source: DeckSource;
  recent: readonly string[];
  wpm: number;
  trial?: TrialSources;
  now?: () => number;
  store?: JsonStore;
  send?: (event: IcLearningEvent) => void;
  dryRun?: boolean;
  pronounce?: (text: string) => void;
  prepare?: (texts: readonly string[]) => void;
}

/** No world, speed meter or input log. The host edits a field locally and submits only on Enter. */
export function createGarden(options: GardenOptions) {
  const { source, recent, trial, wpm, store = gameStorage, now = Date.now } = options;
  const book = readBook(store);
  const version = trial?.versions.vocabulary ?? 0;
  const prior = resume(store.readJson(key), version, source);
  function begin(): Session {
    const set = gardenWords(source, book, recent, now(), trial?.passages);
    return { ...set, v: 1, version, chunk: wpm < rules.slowBelow ? rules.chunk : rules.maxWords,
      index: 0, first: set.words.map(() => null) };
  }
  const s = prior ?? begin();
  options.prepare?.(s.words.map(w => w.text));
  const order = steps(s);
  const practice = options.dryRun || s.sample;
  let saved = true, closed = false, shownAt = now();
  let sender: ReturnType<typeof bridgeSender> | undefined;
  const drafts: IcLearningEvent[] = [];
  const queue = createLearningQueue(options.send ?? (event => (sender ??= bridgeSender()).send(event)));
  function persist() {
    if (!practice) saved = store.writeJson(key, s.index === order.length ? null : s) && saved;
  }
  if (!prior) persist();

  function prompt(): { round: "recognize" | "recall"; index: number; vi: string; correcting: boolean;
    wordId?: string; text?: string; sentence?: string } | null {
    const step = order[s.index];
    if (!step || closed) return null;
    const { round, i } = step;
    const { wordId, text, vi, sentence } = s.words[i]!;
    const visible = round === "recognize" || !!s.first[i];
    return { round, index: i, vi, correcting: !!s.first[i],
      ...(visible ? { wordId, text, sentence } : { sentence: sentence?.replace(new RegExp("\\b" + text + "\\b", "gi"), "____") }) };
  }

  function act(action: "submit" | "show" | "skip", input = "") {
    const step = order[s.index];
    if (!step || closed || (action === "show" && (step.round === "recognize" || s.first[step.i]))) return;
    const { i, round } = step;
    const word = s.words[i]!;
    const answer = input.trim().toLowerCase();
    const correct = action === "submit" && answer === word.text;
    if (correct) options.pronounce?.(word.text);
    const at = now();
    if (round === "recall" && !s.first[i]) {
      const old = book.find(w => w.wordId === word.wordId);
      s.first[i] = { wrote: correct, at, delayed: old?.last !== undefined && at - old.last >= rules.reviewMs,
        previouslyCorrect: old?.wrote === true };
      if (!practice) saved = saveReview([{ ...word,
        mistakes: action === "submit" ? (correct ? 0 : 1) : undefined,
        pattern: action === "submit" && !correct ? answerPattern(word.text, answer) : undefined,
        missed: !correct, last: at, wrote: correct, due: correct ? at + rules.reviewMs : 0 }], store) && saved;
    }
    if (correct || action === "skip") s.index++;
    persist();
    // The gloss is visible even on the first recall. Only the local first-answer score measures self-writing.
    if (action === "submit" && !s.sample) {
      const event = recallEvent(word, correct, {
        activity: "review-card", hintUsed: true, responseMs: at - shownAt, userAnswer: "", occurredAt: new Date(at).toISOString(),
      }, { dryRun: !!options.dryRun, bot: false, wave: 0 });
      if (event.dryRun) drafts.push(event);
      else queue.push(event);
    }
    shownAt = at;
    return { correct, differences: action === "submit" && !correct ?
      Array.from({ length: Math.max(answer.length, word.text.length) }, (_, n) =>
        ({ typed: answer[n] ?? "", expected: word.text[n] ?? "", same: answer[n] === word.text[n] })) : [] };
  }
  function result() {
    if (s.index !== order.length) return null;
    const total = s.words.length;
    const written = s.first.filter(a => a?.wrote).length;
    const needed = Math.ceil(total * rules.pass[0] / rules.pass[1]);
    const delayed = s.first.filter(a => a?.delayed);
    return { written, total, needed, passed: written >= needed, sample: s.sample, immediateOnly: total === 1,
      delayed: { total: delayed.length, repeated: delayed.filter(a => a?.wrote && a.previouslyCorrect).length,
        recovered: delayed.filter(a => a?.wrote && !a.previouslyCorrect).length },
      rows: s.words.map((word, i) => ({ ...word, ...s.first[i]! })) };
  }
  return {
    prompt, result, drafts, sample: s.sample, total: s.words.length, resumed: !!prior,
    get saved() { return saved; },
    submit: (input: string) => act("submit", input), show: () => act("show"), skip: () => act("skip"),
    dispose() { closed = true; sender?.dispose(); },
  };
}

export async function openGarden(wpm: number, level: number, speech?: Pick<GardenOptions, "pronounce" | "prepare">) {
  const [source, trial] = await Promise.all([
    loadDeckSource(level, { excludeMature: true }),
    loadTrialSources([level - 1, level, level + 1]).catch(() => undefined),
  ]);
  return createGarden({ source, trial, wpm, ...speech, recent: loadKey("newwords").value.entries.map(w => w.wordId) });
}
