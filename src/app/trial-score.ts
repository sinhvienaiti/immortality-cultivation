/** T5/T6: one key interpreter for aggregate grading and per-target learning. */
import type { TrialKey } from "../content/types";
import type { TrialSheet } from "./trial-build";
export interface TrialScore {
  readonly corrected: number;
  readonly accBps: number;
  readonly speedBps: number;
  readonly questionErrors: number;
  readonly slips: number;
  readonly timedOut: boolean;
  readonly keysDigest: string;
  readonly longWordsCorrect?: number;
}
export interface TrialItemScore {
  /** Learning-item index: scripture targets are flattened in sheet/target order. */
  readonly itemIndex: number;
  readonly wordId: string;
  readonly correct: boolean;
  readonly responseMs: number;
}
type KeyInput = readonly (string | TrialKey)[];
const nameOf = (key: string | TrialKey): string => typeof key === "string" ? key : key.key;
const timeOf = (key: string | TrialKey): number => typeof key === "string" || !Number.isFinite(key.atMs) ? 0 : Math.max(0, Math.floor(key.atMs));
/** The original T5 digest: FNV-1a over JSON key names, UTF-16 code units. Times are auxiliary only. */
export function trialKeysDigest(keys: KeyInput): string {
  let h = 0x811c9dc5;
  const encoded = JSON.stringify(keys.map(nameOf));
  for (let i = 0; i < encoded.length; i++) h = Math.imul(h ^ encoded.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
const normalize = (s: string): string => s.toLowerCase().replace(/\s+/g, " ").trim();

/** Shared key interpreter. Live reads leave the current item editable; final reads grade it. */
export function readTrial(sheet: TrialSheet, keys: KeyInput, final = true) {
  const scripture = sheet.kind === "scripture";
  const rows = scripture ? sheet.items.map(i => i.answer).join(" ").split(" ").map(answer => ({answer, choices: undefined})) : sheet.items;
  let item = 0, current = "", slips = 0, corrected = 0, correct = 0, right = 0, total = 0;
  let questionErrors = 0, longWordsCorrect = 0, justSubmitted = false, lastAt = 0, startAt = 0;
  const answered: {index: number; correct: boolean; responseMs: number}[] = [];
  const answers: {text: string; correct: boolean}[] = [];
  const expected = (index: number) => scripture ? rows[index]!.answer : normalize(rows[index]!.answer);
  const typed = () => scripture ? current : normalize(current);
  const matches = (text: string, answer: string) => [...answer].filter((c,i) => text[i] === c).length;
  const commit = (attempted: boolean, separated = false) => {
    const answer = expected(item), text = typed(), ok = text === answer;
    right += matches(text, answer); total += answer.length;
    // The sentence separator occupies one final-answer character, independent of repair history.
    if (scripture && item < rows.length - 1) { total++; if (separated) right++; }
    if (ok) correct++; else { slips++; if (!scripture) questionErrors++; }
    if (attempted) {
      answered.push({index: item, correct: ok, responseMs: Math.max(0,lastAt-startAt)});
      answers.push({text: current, correct: ok}); startAt = lastAt;
      if (scripture && ok && (answer.match(/[a-z]/gi)?.length ?? 0) >= 8) longWordsCorrect++;
    }
    item++; current = ""; justSubmitted = true;
  };
  for (const input of keys) {
    const key = nameOf(input);
    if (key === "Escape" || item >= rows.length) break;
    lastAt = Math.max(lastAt,timeOf(input));
    if (key === "Backspace") {
      if (current.length && current.at(-1) !== expected(item)[current.length-1]) corrected++;
      current = current.slice(0,-1); continue;
    }
    if (key === "Enter" || key === " ") {
      if (scripture ? key === " " || current.length > 0 : !justSubmitted || current.length > 0) commit(true, true);
      continue;
    }
    if (key.length !== 1) continue;
    justSubmitted = false; current += scripture ? key : key.toLowerCase();
    const row = rows[item]!;
    if (!scripture && (row.choices ? row.choices.some(c => normalize(c) === typed()) : typed() === expected(item))) commit(true);
    // Exact final words finish naturally; incorrect final words wait for submission or timeout.
    else if (scripture && item === rows.length-1 && current === expected(item)) commit(true);
  }
  let complete = item >= rows.length;
  if (final && item < rows.length && current.length) {
    commit(scripture);
    if (scripture) complete = item >= rows.length;
  }
  const liveWrong = item < rows.length && [...typed()].some((c,i) => c !== expected(item)[i]);
  const progress = {item, current, slips: slips + (liveWrong ? 1 : 0), corrected, correct, total, right,
    complete, justSubmitted, answers};
  if (final) while (item < rows.length) commit(false);
  const accBps = total ? Math.floor(right*10000/total) : 0;
  return {accBps, slips, corrected, questionErrors, complete, answered, longWordsCorrect, progress};
}

/** Only answered learning targets. Synthetic missing-item penalties are for grading, never learning events. */
export function scoreItems(sheet: TrialSheet, keys: KeyInput): TrialItemScore[] {
  const { answered } = readTrial(sheet, keys);
  if (sheet.kind !== "scripture") return answered.flatMap(a => {
    const wordId = sheet.items[a.index]?.wordId;
    return wordId ? [{ itemIndex: a.index, wordId, correct: a.correct, responseMs: a.responseMs }] : [];
  });
  const out: TrialItemScore[] = [];
  let offset = 0, itemIndex = 0;
  for (const item of sheet.items) {
    for (const target of item.targets ?? []) {
      const a = answered.find(a => a.index === offset + target.tokenIndex);
      if (a) out.push({ itemIndex, wordId: target.wordId, correct: a.correct, responseMs: a.responseMs });
      itemIndex++;
    }
    offset += item.answer.split(" ").length;
  }
  return out;
}

export function scoreTrial(sheet: TrialSheet, keys: KeyInput, elapsedMs: number): TrialScore {
  const { accBps, slips, corrected, questionErrors, complete, longWordsCorrect } = readTrial(sheet, keys);
  const elapsed = Math.max(0, Math.floor(Number.isFinite(elapsedMs) ? elapsedMs : sheet.limitMs));
  const timedOut = elapsed > sheet.limitMs || (elapsed >= sheet.limitMs && !complete);
  const speedBps = Math.floor(sheet.expectedMs * 10000 / Math.max(1, elapsed));
  return { accBps, speedBps, questionErrors, slips, corrected, timedOut, keysDigest: trialKeysDigest(keys), ...(longWordsCorrect > 0 ? { longWordsCorrect } : {}) };
}
