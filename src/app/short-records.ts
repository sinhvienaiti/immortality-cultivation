import { MODES } from "../content/data/stage-m0a";
import type { Preset } from "../content/types";
import { validDay, type Threshold } from "../content/data/short-modes";
import type { ShortResult } from "./short-score";
import type { MatchSummary, SaveV2 } from "./progress";

interface Rank {
  passed: boolean;
  seals: number;
  good: number;
  total: number;
}

export type ShortSummary = { passed: boolean; bonus: boolean } & (
  | { id: "twin-tide"; slots: number }
  | ({ id: "daily-trial"; day: number; threshold: Threshold; practiceOnly: boolean; rulesHash: string; pacing: boolean } & Rank)
);

export interface ShortBook {
  lastDay: number;
  stamps: readonly number[];
  daily: Readonly<Record<string, Rank>>;
  twin: Readonly<Partial<Record<Preset, number>>>;
}

export function shortSummary(result: ShortResult, rulesHash: string, pacing: boolean): ShortSummary {
  const { activity: a, passed, bonus, slots, seals, good, total } = result;
  return a.id === "twin-tide" ? { id: a.id, passed, bonus, slots }
    : { id: a.id, passed, bonus, day: a.day, threshold: a.threshold, practiceOnly: a.practiceOnly, rulesHash, pacing, seals, good, total };
}

/** The hash includes the ordered kit and the rule version. No word or timing data. */
export function dailyKey(s: Extract<ShortSummary, { id: "daily-trial" }>, preset: Preset): string {
  return [s.day, s.threshold, preset, Number(s.pacing), s.rulesHash].join(":");
}

export function compareDaily(a: Rank, b: Rank): number {
  return Number(a.passed) - Number(b.passed) || a.seals - b.seals ||
    a.good * (b.total || 1) - b.good * (a.total || 1);
}

export function suggestPractice(save: SaveV2, day: number): boolean {
  let misses = 0;
  for (const row of save.recent) {
    const s = row.short;
    if (s?.id !== "daily-trial" || s.day !== day || s.practiceOnly || s.threshold !== 80) continue;
    if (s.passed) break;
    if (row.outcome === "victory" && ++misses >= 2) return true;
  }
  return false;
}

export function rememberDay(save: SaveV2, day: number): SaveV2 {
  const book = save.short ?? { lastDay: 0, stamps: [], daily: {}, twin: {} };
  return book.lastDay >= day ? save : { ...save, short: { ...book, lastDay: day } };
}

export function recordShort(save: SaveV2, row: MatchSummary, s: ShortSummary): SaveV2 {
  const book: ShortBook = save.short ?? { lastDay: 0, stamps: [], daily: {}, twin: {} };
  const unlocks = new Set(save.unlocks);
  if (s.id === "twin-tide") {
    if (s.passed) unlocks.add("twin-tide");
    if (s.bonus) unlocks.add("versatile");
    const best = Math.max(book.twin[row.preset] ?? 0, s.slots);
    return { ...save, unlocks: [...unlocks], short: { ...book, twin: { ...book.twin, [row.preset]: best } } };
  }
  if (s.practiceOnly) return save;
  const lastDay = Math.max(s.day, book.lastDay);
  const stamps = new Set(book.stamps);
  if (s.passed) stamps.add(s.day);
  if (s.bonus) unlocks.add("steady-hand");
  const key = dailyKey(s, row.preset);
  const daily = { ...book.daily };
  const old = daily[key];
  if (!old || compareDaily(s, old) > 0) {
    const { passed, seals, good, total } = s;
    daily[key] = { ...old, passed, seals, good, total };
  }
  // Reserve space for xa261's history and other modes within the save.
  const keys = Object.keys(daily);
  if (keys.length > 900) {
    for (const k of keys.sort().slice(0, -900)) delete daily[k];
  }
  return { ...save, unlocks: [...unlocks], short: { ...book, lastDay, daily,
    stamps: [...stamps].sort((a, b) => b - a).slice(0, 365) } };
}

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const rank = (v: unknown) => object(v) && typeof v.passed === "boolean" && count(v.seals, 4)
  && count(v.total, 1000000) && count(v.good, v.total) && (!v.passed || v.seals >= 3);

export function validShortSummary(v: unknown): boolean {
  if (!object(v) || typeof v.passed !== "boolean" || typeof v.bonus !== "boolean" || (v.bonus && !v.passed)) return false;
  // History may reuse either record format under a later mode ID.
  // The containing summary validates the ID and its agreement with mode.
  const unknown = typeof v.id === "string" && !MODES.some(m => m.id === v.id);
  if (v.id === "twin-tide" || (unknown && "slots" in v)) return Object.keys(v).length === 4 && count(v.slots, 10);
  return (v.id === "daily-trial" || unknown) && Object.keys(v).length === 11 && rank(v) && validDay(v.day)
    && (v.threshold === 75 || v.threshold === 80) && typeof v.practiceOnly === "boolean" && typeof v.pacing === "boolean"
    && typeof v.rulesHash === "string" && /^[0-9a-f]{8}$/.test(v.rulesHash);
}

export function validShortBook(v: unknown): v is ShortBook {
  return object(v) && Object.keys(v).length === 4 && (v.lastDay === 0 || validDay(v.lastDay))
    && Array.isArray(v.stamps) && v.stamps.every(validDay) && new Set(v.stamps).size === v.stamps.length
    && object(v.twin) && Object.entries(v.twin).every(([key, n]) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(key) && count(n, 10))
    && object(v.daily) && Object.entries(v.daily).every(([key, r]) =>
      /^\d{8}:(75|80):[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}:[01]:[0-9a-f]{8}$/.test(key) && validDay(Number(key.slice(0, 8))) && object(r) && Object.keys(r).length === 4 && rank(r));
}

/** Historical thresholds, rankings and preset names need not match today's table. */
export function recoverShortBook(v: unknown): ShortBook | undefined {
  if (!object(v)) return undefined;
  const score = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) ? n : 0;
  const daily: Record<string, Rank> = {};
  if (object(v.daily)) for (const [key, row] of Object.entries(v.daily)) {
    if (!object(row) || Object.hasOwn(Object.prototype, key)) continue;
    daily[key] = { ...row, passed: row.passed === true, seals: score(row.seals), good: score(row.good), total: score(row.total) };
  }
  return { ...v, lastDay: validDay(v.lastDay) ? v.lastDay : 0, daily,
    stamps: Array.isArray(v.stamps) ? v.stamps.filter(validDay) : [],
    twin: object(v.twin) ? Object.fromEntries(Object.entries(v.twin).map(([key, n]) => [key, score(n)])) : {} };
}
