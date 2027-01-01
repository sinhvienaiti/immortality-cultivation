import { WRITTEN_DAYS } from "./goals";
import { goalReason, GOALS } from "../content/data/goals";
import { SET_GIFTS, SKILL_GIFTS } from "./reward-catalog";
import type { MatchSummary, SaveV2 } from "./progress";
import { advanceBook, collections, validCode, validTime, type Encounter, type Snapshot,
  type SpiritBook, type SpiritEvent } from "./word-spirits";

export interface RewardState {
  day: number;
  raw: number;
  paused?: { day: number; raw: number };
  days?: { day: number; raw: number }[];
  quarter: number;
  count: number;
  owned: readonly string[];
  latest: readonly string[];
  match: string;
  book: string | null;
  debt?: string[];
  firstDue?: string[];
  firstMissed?: string[];
  pointsDue?: number;
  lines?: RewardLine[];
}

const codes = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v.filter(validCode))] : [];
const count = (n: unknown) => validTime(n) ? n : 0;

export function recoverRewards(input: unknown): RewardState | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const s = input as RewardState;
  return { ...s,
    ...(s.days !== undefined ? { days: Array.isArray(s.days) ? s.days.filter(row => validTime(row?.day))
      .slice(0, WRITTEN_DAYS).map(row => ({ day: row.day, raw: count(row.raw) })) : [] } : {}),
    ...(s.paused !== undefined ? { paused: s.paused && validTime(s.paused.day)
      ? { day: s.paused.day, raw: count(s.paused.raw) } : undefined } : {}),
    ...(s.pointsDue !== undefined ? { pointsDue: count(s.pointsDue) } : {}),
    ...(s.firstDue !== undefined ? { firstDue: codes(s.firstDue) } : {}),
    ...(s.firstMissed !== undefined ? { firstMissed: codes(s.firstMissed) } : {}),
    ...(s.debt !== undefined ? { debt: codes(s.debt) } : {}),
    ...(s.lines !== undefined ? { lines: Array.isArray(s.lines) ? s.lines.filter(l => l?.type === "reward-line" &&
      validCode(l.code) && typeof l.name === "string" && typeof l.reason === "string") : [] } : {}),
    day: count(s.day), raw: count(s.raw), count: count(s.count), quarter: Math.min(3, count(s.quarter)),
    match: validCode(s.match) ? s.match : "", owned: codes(s.owned), latest: codes(s.latest),
    book: typeof s.book === "string" && /^[0-9a-f]{8}$/.test(s.book) ? s.book : null };
}
export function validRewards(input: unknown): input is RewardState {
  return !!input && JSON.stringify(recoverRewards(input)) === JSON.stringify(input);
}

export interface BattleEvidence {
  words: Encounter[];
  reviews: number;
  streak: number;
  saves: number;
  online: boolean;
}
export interface RewardLine {
  type: "reward-line";
  layer: "battle" | "skill" | "milestone";
  code: string;
  name: string;
  reason: string;
  amount?: number;
  words?: readonly string[];
}
export type RewardEvent = RewardLine | SpiritEvent;

export function capReason(quarter: number) {
  return "After 300 today, every 4 points give you 1 Ink Qi. You have " + quarter + " of 4 points for the next one.";
}

// Carry exact quarters across matches and days. Only whole units enter the existing wallet.
export function credit(old: RewardState | undefined, openedDay: number, amount: number,
  day = Math.max(old?.day ?? 0, openedDay)) {
  const history = old?.days?.length ? old.days : old ? [{ day: old.day, raw: old.raw }, ...(old.paused ? [old.paused] : [])] : [];
  const prior = history.find(d => d.day === openedDay)?.raw ?? 0;
  const full = Math.min(amount, Math.max(0, 300 - prior));
  const quarters = (old?.quarter ?? 0) + amount - full;
  const days = [{ day: openedDay, raw: prior + amount }, ...history.filter(row => row.day !== openedDay)].slice(0, WRITTEN_DAYS);
  const raw = day === openedDay ? prior + amount : old?.raw ?? 0;
  return { days, day, raw, quarter: quarters % 4, paid: full + Math.floor(quarters / 4) };
}

/** Called only after settle accepts a new ID. The caller commits the book pointer with this result. */
export function award(before: SaveV2, settled: SaveV2, result: MatchSummary, day: number, data: BattleEvidence,
  book: SpiritBook, after: Snapshot | null) {
  const old = before.rewards;
  const owned = new Set(old?.owned);
  const events: RewardEvent[] = [];
  const latest: string[] = [];
  function line(layer: RewardLine["layer"], code: string, name: string, reason: string, amount?: number, words?: string[]) {
    latest.push(code);
    events.push({ type: "reward-line", layer, code, name, reason, amount, words });
  }
  const online = data.online && after !== null;
  const update = advanceBook(book, data.online ? data.words : [], online ? after : null, result.id, result.outcome === "victory");
  const count = (old?.count ?? 0) + 1;
  line("battle", "record", "Battle Record", "You typed " + result.words + (result.words === 1 ? " word" : " words") + " in battle " + count + ".", result.words);
  if (update.fresh.length) line("battle", "first", "New words", update.fresh.length === 1
    ? "You typed this word correctly for the first time."
    : "You typed these words correctly for the first time.", update.fresh.length, update.fresh);
  const reviews = online ? data.reviews : 0;
  const total = update.fresh.length + update.due.length + reviews;
  const { paid, ...cap } = credit(old, day, total, settled.goals?.lastMatch === result.id ? settled.goals.day : undefined);
  if (total) {
    const why = ["You earned " + total + (total === 1 ? " point." : " points.")];
    if (update.fresh.length) why.push("New words gave you " + update.fresh.length + ".");
    if (update.due.length) why.push("Words due for review gave you " + update.due.length + ".");
    if (reviews) why.push("Review cards gave you " + reviews + ".");
    if (cap.days[0]!.raw > 300) why.push(capReason(cap.quarter));
    line("battle", "ink", "Ink Qi", why.join(" "), paid, update.due);
  }
  events.push(...update.events);
  if (result.outcome !== "retreat") {
    const fixed = new Set([...update.recovered, ...data.words.filter(w => w.corrected).map(w => w.name)]);
    for (const gift of SKILL_GIFTS) {
      const amount = gift.id === "clean" ? (data.streak >= 5 ? data.streak : 0) : gift.id === "rescue" ? data.saves : fixed.size || (data.streak >= 10 ? data.streak : 0);
      if (!amount) continue;
      const first = !owned.has(gift.id);
      owned.add(gift.id);
      const reason = gift.id !== "return" ? gift.reason : fixed.size
        ? "You typed a word correctly after a mistake." : "You typed ten words in a row without mistakes.";
      line("skill", gift.id, gift.name, reason + (first ? " You can see it in your gallery." : ""), amount,
        gift.id === "return" && fixed.size ? [...fixed] : undefined);
    }
  }
  if (online) for (const set of collections(update.book)) {
    const gift = SET_GIFTS.find(g => g.id === "set-" + set.id)!;
    if (set.missing.length || owned.has(gift.id)) continue;
    owned.add(gift.id);
    events.push({ type: "set-complete", id: set.id });
    line("milestone", gift.id, gift.name, gift.reason);
  }
  const g = settled.goals;
  if (g?.lastMatch === result.id) {
    const week = Math.floor((day - 4) / 7);
    for (const goal of GOALS) if (g.latest.includes(goal.id)) {
      const period = goal.id.startsWith("D") ? "." + day : goal.id.startsWith("W") ? "." + week : "";
      line("milestone", goal.id + period, goal.name, goalReason(goal.id, result.souls === 1));
    }
    if (g.marks > (before.goals?.marks ?? 0)) line("milestone", "mark." + day, "Practice Mark", "You finished a daily task.");
    if (g.weeks > (before.goals?.weeks ?? 0)) line("milestone", "week." + week, "Three Ways", "You finished two weekly tasks.");
    if (g.souvenirs > (before.goals?.souvenirs ?? 0)) line("milestone", "season." + g.souvenirs, "Two Moons", "You finished two weeks in one season.");
  }
  const rewards: RewardState = { ...old, ...cap, count, owned: [...owned], latest, match: result.id, book: old?.book ?? null };
  rewards.lines = events.filter(e => e.type === "reward-line").map(({ words, ...line }) => line);
  return { save: { ...settled, rewards, vanKhi: settled.vanKhi + paid }, events, book: update.book };
}
