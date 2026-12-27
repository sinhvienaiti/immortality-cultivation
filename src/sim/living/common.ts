import { LIVING, type LivingHeader, type LivingId } from "../../content/data/living";
import { THANH_THACH_AI } from "../../content/data/stage-m0a";
import { checkActivity, matchRulesHash } from "../../content/match-rules";
import { createRng, type Rng, type RngStream } from "../../kit/platform/rng";

export function livingHeader<I extends LivingId>(id:I,seed:number,wpm:number,voice?:boolean): LivingHeader<I>;
export function livingHeader(id: LivingId, seed: number, wpm: number, voice = false): LivingHeader {
  if (!Object.hasOwn(LIVING, id) || seed !== (seed >>> 0) || !Number.isFinite(wpm) || wpm <= 0 ||
      typeof voice !== "boolean" || (voice && id !== "echo-forge")) throw new Error("living: invalid settings");
  if (id === "runaway-words" && (!Number.isInteger(wpm) || wpm < 10 || wpm > 150)) throw Error("living: invalid WPM");
  const activity: LivingHeader["activity"] = id === "runaway-words" ? { id, v: 1, wpm, voice }
    : { id, v: 1, band: wpm < 30 ? 25 : wpm < 53 ? 35 : 70, voice };
  return { kind: "living", activity, seed, stageId: THANH_THACH_AI.id, rulesHash: matchRulesHash(THANH_THACH_AI, { activity }) };
}

type Reason = "typing" | "order" | "escape" | "timeout";
export type CommonEvent =
  | { type: "miss"; word: string; reason: Reason }
  | { type: "end"; won: boolean };

export interface Session<E> {
  header: LivingHeader;
  rng: Rng;
  tick: number;
  result: "playing" | "won" | "lost";
  events: (CommonEvent | E)[];
  review: { word: string; reason: Reason; tick: number }[];
  typed: string;
  decisions: number;
  completed: number;
}

export function session<E>(header: LivingHeader, id: LivingId): Session<E> {
  checkActivity(header);
  if (header.kind !== "living" || header.activity.id !== id) throw new Error("living: wrong activity");
  return { header, rng: createRng(header.seed), tick: 0, result: "playing", events: [], review: [],
    typed: "", decisions: 0, completed: 0 };
}

export function shuffle<T>(rng: RngStream, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

export function begin(s: Session<unknown>): boolean {
  s.events.length = 0;
  if (s.result !== "playing") return false;
  s.tick++;
  return true;
}

export function end<E>(s: Session<E>, won: boolean): void {
  s.result = won ? "won" : "lost";
  s.events.push({ type: "end", won });
}

export function miss<E>(s: Session<E>, word: string, reason: Reason): void {
  s.events.push({ type: "miss", word, reason });
  if (!s.review.some(m => m.word === word && m.reason === reason)) s.review.push({ word, reason, tick: s.tick });
}

export function letter(key: string): string {
  return /^[a-zA-Z]$/.test(key) ? key.toLowerCase() : "";
}
