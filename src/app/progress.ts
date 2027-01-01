import { SOUL_RECORD } from "./classic";
import { BLUESTONE, availableBattle, battleId } from "../content/data/bluestone";
import { earnCultivation, recoverCultivation, type Cultivation } from "./cultivation-progress";
import type { Effort } from "./mastery";
import { validPathResult, validPathRun, type PathRun, type PathResult } from "./path-run";
import type { HuntResult } from "./hunt";
/** Persistent game state only. Learning, profile, key timing and replays stay outside this file. */
import { recoverRewards, type RewardState } from "./rewards";
import { advanceGoals, recoverGoals, type GoalProgress, type GoalResult } from "./goals";
import type { MechanismId, Preset, SimEvent, World } from "../content/types";
import type { ModeDefinition } from "../content/data/stage-m0a";
import { THU_HACH } from "../content/rules";
import { matchThuHach } from "../sim/economy";
import { recordShort, recoverShortBook, shortSummary, validShortBook, validShortSummary, type ShortBook, type ShortSummary } from "./short-records";
import type { ShortResult } from "./short-score";
import type { Outcome } from "../ui/results";

/** `.save` v1: progression (M1; M0a keeps no progression, canon §25). */
export interface SaveV1 {
  readonly v: 1;
  readonly realm: number;
  readonly tuVi: number;
  readonly congPhap: readonly { readonly id: string; readonly tier: number; readonly points: number; readonly ngoChieu: string | null }[];
  readonly daoQua: readonly string[];
  readonly phapBao: { readonly id: string; readonly level: number } | null;
  readonly mechLevels: Readonly<Partial<Record<MechanismId, number>>>;
  readonly thuLau: number;
  readonly vanKhi: number;
  readonly thuHach: number;
  readonly stars: Readonly<Record<string, number>>;
  readonly wavesPaid: Readonly<Record<string, readonly number[]>>;
}

export interface MatchSummary {
  readonly souls?: 1;
  readonly short?: ShortSummary;
  readonly hunt?: HuntResult;
  readonly paths?: PathResult;
  readonly id: string;
  readonly mode: string;
  readonly stage: string;
  readonly preset: Preset;
  readonly outcome: Outcome;
  readonly ticks: number;
  readonly waves: number;
  readonly kills: number;
  readonly words: number;
  readonly stars: number;
  readonly skills: readonly string[];
  readonly thuHach: number;
  readonly endedMs: number;
}

interface ModeRecord {
  readonly played: number;
  readonly won: number;
  readonly bestWaves: number;
  readonly bestKills: number;
  readonly bestStars: number;
}

export interface SaveV2 extends Omit<SaveV1, "v"> {
  readonly v: number;
  readonly revision: number;
  readonly short?: ShortBook;
  readonly paths?: PathRun;
  readonly goals?: GoalProgress;
  readonly cultivation?: Cultivation;
  readonly rewards?: RewardState;
  readonly createdMs: number;
  readonly updatedMs: number;
  readonly settledIds?: readonly string[];
  readonly recent: readonly MatchSummary[];
  readonly records: Readonly<Record<string, ModeRecord>>;
  readonly unlocks: readonly string[];
  readonly path: string | null;
}

export const HISTORY_LIMIT = 32;
const SETTLED_ID_LIMIT = 1024;
export function freshProgress(): SaveV2 {
  return {
    v: 2, revision: 0, createdMs: 0, updatedMs: 0, recent: [], records: {}, unlocks: [], path: null,
    realm: 0, tuVi: 0, congPhap: [], daoQua: [], phapBao: null, mechLevels: {},
    thuLau: 0, vanKhi: 0, thuHach: 0, stars: {}, wavesPaid: {},
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNonNegInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(v) && !Object.hasOwn(Object.prototype, v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(isId) && new Set(v).size === v.length;

function legacyFields(raw: Record<string, unknown>, recover = false): Omit<SaveV1, "v"> {
  const base = freshProgress();
  const congPhap = Array.isArray(raw.congPhap)
    ? raw.congPhap.filter(isRecord).flatMap((row) =>
        isId(row.id) && (recover || (isNonNegInt(row.tier) && isNonNegInt(row.points)))
          ? [{ ...(recover ? row : {}), id: row.id, tier: count(row.tier), points: count(row.points), ngoChieu: isId(row.ngoChieu) ? row.ngoChieu : null }]
          : [],
      )
    : base.congPhap;
  const phapBao = isRecord(raw.phapBao) && isId(raw.phapBao.id) && (recover || isNonNegInt(raw.phapBao.level))
    ? { ...(recover ? raw.phapBao : {}), id: raw.phapBao.id, level: count(raw.phapBao.level) } : null;
  const numbers = (value: unknown, signed = false): Record<string, number> =>
    isRecord(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => isId(entry[0]) && (signed ? Number.isSafeInteger(entry[1]) : isNonNegInt(entry[1])))) : {};
  const lists = (value: unknown): Record<string, number[]> =>
    isRecord(value)
      ? Object.fromEntries(Object.entries(value).flatMap(([key, list]) => (isId(key) && Array.isArray(list) ? [[key, list.filter(isNonNegInt)] as [string, number[]]] : [])))
      : {};
  return {
    realm: whole(raw.realm) ?? base.realm,
    tuVi: whole(raw.tuVi) ?? base.tuVi,
    congPhap,
    daoQua: Array.isArray(raw.daoQua) ? raw.daoQua.filter(isId) : base.daoQua,
    phapBao,
    mechLevels: numbers(raw.mechLevels),
    thuLau: whole(raw.thuLau) ?? base.thuLau,
    vanKhi: whole(raw.vanKhi) ?? base.vanKhi,
    thuHach: whole(raw.thuHach) ?? base.thuHach,
    stars: numbers(raw.stars, recover),
    wavesPaid: lists(raw.wavesPaid),
  };
}

function validSummary(row: unknown): row is MatchSummary {
  return isRecord(row) && Object.keys(row).length === 13 + Number(row.souls !== undefined) + Number(row.short !== undefined) + Number(row.hunt !== undefined) + Number(row.paths !== undefined)
    && (row.souls === undefined || (row.souls === 1 && row.mode === "survival"))
    && (row.paths === undefined || (row.mode === "hidden-paths" && validPathResult(row.paths)))
    && (row.hunt === undefined || (row.mode === "king-hunt" && isRecord(row.hunt) && Object.keys(row.hunt).length === 3
      && [row.hunt.passed, row.hunt.bonus, row.hunt.practice].every(v => typeof v === "boolean")
      && (!row.hunt.bonus || row.hunt.passed === true) && (!row.hunt.passed || (!row.hunt.practice && row.outcome === "victory"))))
    && (row.short === undefined || (validShortSummary(row.short) && isRecord(row.short) && row.short.id === row.mode)) && isId(row.id) && isId(row.mode) && isId(row.stage)
    && isId(row.preset)
    && (row.outcome === "victory" || row.outcome === "defeat" || row.outcome === "retreat")
    && [row.ticks, row.waves, row.kills, row.words, row.endedMs, row.thuHach].every(isNonNegInt)
    && isNonNegInt(row.stars) && row.stars <= 3 && ids(row.skills);
}

function validRecord(row: unknown): row is ModeRecord {
  return isRecord(row) && Object.keys(row).length === 5 && isNonNegInt(row.played) && isNonNegInt(row.won)
    && row.won <= row.played && isNonNegInt(row.bestWaves) && isNonNegInt(row.bestKills)
    && isNonNegInt(row.bestStars) && row.bestStars <= 3;
}

/** Keep the previous reader's contract as a version fence, never as a reason to reset progress. */
export function migrateProgress(raw: unknown): SaveV2 | null {
  if (!isRecord(raw) || !isNonNegInt(raw.v) || raw.v < 1) return null;
  const legacy = legacyFields(raw);
  if (raw.v === 1) {
    if (Object.hasOwn(raw, "checksum") || !Array.isArray(raw.congPhap) || !Array.isArray(raw.daoQua) ||
        !(raw.phapBao === null || isRecord(raw.phapBao)) || !isRecord(raw.mechLevels) ||
        !isRecord(raw.stars) || !isRecord(raw.wavesPaid) ||
        ![raw.realm, raw.tuVi, raw.thuLau, raw.vanKhi, raw.thuHach].every(isNonNegInt)) return null;
    const { v, ...fields } = raw;
    if (Object.keys(fields).every(k => Object.hasOwn(legacy, k))) return { ...freshProgress(), ...legacy };
    return migrateProgress({ ...freshProgress(), ...fields, v: 3 });
  }
  const incompatible = raw.v > 2 || "goals" in raw || "rewards" in raw || "cultivation" in raw || (Object.keys(raw).length !== Object.keys(freshProgress()).length + Number(raw.short !== undefined) + Number(raw.paths !== undefined) ||
      (raw.paths !== undefined && !validPathRun(raw.paths)) ||
      (raw.short !== undefined && !validShortBook(raw.short)) ||
      Object.entries(legacy).some(([key, v]) => JSON.stringify(raw[key]) !== JSON.stringify(v)) ||
      !isNonNegInt(raw.revision) || !isNonNegInt(raw.createdMs) || !isNonNegInt(raw.updatedMs) ||
      raw.createdMs > raw.updatedMs || !ids(raw.unlocks) || !(raw.path === null || isId(raw.path)) ||
      !Array.isArray(raw.recent) || raw.recent.length > HISTORY_LIMIT || !raw.recent.every(validSummary) ||
      !isRecord(raw.records) || !Object.entries(raw.records).every(([id, row]) => isId(id) && validRecord(row)));
  // Keep the original property order (including nested rows) for the checksum.
  if (!incompatible) return raw as unknown as SaveV2;

  const records: Record<string, ModeRecord> = {};
  if (isRecord(raw.records)) for (const [id, row] of Object.entries(raw.records)) {
    if (!isId(id) || !isRecord(row)) continue;
    records[id] = { ...row, played: count(row.played), won: count(row.won), bestWaves: count(row.bestWaves),
      bestKills: count(row.bestKills), bestStars: score(row.bestStars) };
  }
  const recent = Array.isArray(raw.recent) ? raw.recent.filter(isRecord).filter(row => isId(row.id)).map(row => ({
    ...row, mode: isId(row.mode) ? row.mode : "unknown", stage: isId(row.stage) ? row.stage : "unknown",
    preset: isId(row.preset) ? row.preset : "balanced", outcome: isId(row.outcome) ? row.outcome : "retreat",
    ticks: count(row.ticks), waves: count(row.waves), kills: count(row.kills), words: count(row.words),
    stars: score(row.stars), thuHach: count(row.thuHach), endedMs: count(row.endedMs),
    skills: Array.isArray(row.skills) ? row.skills.filter(isId) : [],
    short: isRecord(row.short) ? row.short : undefined, hunt: isRecord(row.hunt) ? row.hunt : undefined,
    paths: isRecord(row.paths) ? row.paths : undefined,
  })) : [];
  // Scores are history, not input to today's rules. Keep even retired codes and
  // the original checkpoint. Only the playable copy is interpreted by paths.ts.
  return { ...raw, ...legacyFields(raw, true), v: Math.max(3, raw.v), revision: count(raw.revision),
    createdMs: count(raw.createdMs), updatedMs: count(raw.updatedMs), records, recent,
    ...(raw.settledIds !== undefined ? { settledIds: Array.isArray(raw.settledIds)
      ? [...new Set(raw.settledIds.filter(isId))].slice(0, SETTLED_ID_LIMIT) : [] } : {}),
    goals: recoverGoals(raw.goals), rewards: recoverRewards(raw.rewards),
    cultivation: recoverCultivation(raw.cultivation, count(raw.realm), count(raw.tuVi)),
    short: recoverShortBook(raw.short), paths: isRecord(raw.paths) ? raw.paths : undefined,
    unlocks: Array.isArray(raw.unlocks) ? raw.unlocks.filter(isId) : [], path: isId(raw.path) ? raw.path : null,
  } as unknown as SaveV2;
}

/** A fraction is rounded down instead of starting again from zero. */
const whole = (v: unknown) => {
  const n = typeof v === "number" ? Math.floor(v) : v;
  return isNonNegInt(n) ? n : undefined;
};
const count = (v: unknown) => whole(v) ?? 0;
const score = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) ? v : 0;

/** Listen to resolved casts, not equipped slots, missed attempts or mirror effects. */
export function collectSkills(used: Set<string>, events: readonly SimEvent[], seat: number): void {
  for (const event of events) {
    if (event.type === "cast" && event.seat === seat && event.state === "resolved") {
      used.add(event.skill ?? (typeof event.slot === "number" ? "slot-" + event.slot : event.slot));
    }
  }
}

export function summarizeMatch(world: World, mode: ModeDefinition, seat: number, outcome: Outcome, stars: number,
  used: ReadonlySet<string>, id: string, endedMs: number, score?: ShortResult): MatchSummary {
  const earned = mode.reward === "harvest" ? matchThuHach(world, seat) : 0;
  const thuHach = outcome === "retreat" ? Math.floor(earned * THU_HACH.defeatKeepPct / 100) : earned;
  return {
    ...(world.header?.souls ? { souls: 1 as const } : {}),
    id, mode: mode.id, stage: world.stage.id, preset: world.preset, outcome, ticks: world.tick,
    waves: world.waves.endedThrough, kills: world.stats.kills, words: world.stats.words, stars,
    skills: [...used], thuHach, endedMs,
    ...(score ? { short: shortSummary(score, world.header.rulesHash, world.header.pacing) } : {}),
  };
}

export function playedCount(save: SaveV2): number {
  return Object.values(save.records).reduce((sum, record) => sum + record.played, 0);
}

export function hasSettled(save: SaveV2, id: string) {
  return save.recent.some(row => row.id === id) || !!save.settledIds?.includes(id);
}

// Transient evidence survives deferred settlement, never enters recent[].
export type Settlement = MatchSummary & { readonly effort?: Effort };
export function settle(save: SaveV2, { effort, ...result }: Settlement, goals?: GoalResult,
  later?: ReadonlySet<string>): SaveV2 {
  if (hasSettled(save, result.id)) return save;
  // Match counts can jump on import. Keep exact IDs beyond the 32 full summaries.
  if (goals || save.settledIds || save.recent.length >= HISTORY_LIMIT) {
    const ids = save.settledIds ?? save.recent.map(m => m.id);
    save = { ...save, settledIds: [result.id, ...ids].slice(0, SETTLED_ID_LIMIT) };
  }
  if (goals && result.outcome !== "retreat") save = { ...save, goals: advanceGoals(save.goals, result, goals) };
  // Move only the incoming row past known later finishes. On a tie or
  // clock rollback keep the existing last-write-first rule.
  const recent = [...save.recent];
  let index = 0;
  for (const row of recent) {
    if (!later?.has(row.id) || row.endedMs <= result.endedMs) break;
    index++;
  }
  recent.splice(index, 0, result);
  if (result.short || result.paths) {
    const history = { ...save, createdMs: save.createdMs || result.endedMs, updatedMs: Math.max(save.updatedMs, result.endedMs),
      recent: recent.slice(0, HISTORY_LIMIT) };
    return !result.short || result.outcome === "retreat" ? history : recordShort(history, result, result.short);
  }
  if (result.hunt) {
    const unlocks = new Set(save.unlocks);
    if (result.outcome === "victory" && !result.hunt.practice) unlocks.add(result.stage);
    if (result.hunt.bonus) unlocks.add("unbroken-hunt");
    return { ...save, createdMs: save.createdMs || result.endedMs, updatedMs: Math.max(save.updatedMs, result.endedMs),
      unlocks: [...unlocks], recent: recent.slice(0, HISTORY_LIMIT) };
  }
  const cleared = result.mode === BLUESTONE && result.outcome === "victory"
    && result.stage === battleId(availableBattle(save.unlocks)) && !save.unlocks.includes(result.stage);
  save = earnCultivation(save, result, effort);
  // Keep the in-memory version consistent with the first v3 field, even before encoding.
  if (save.v < 3 && save.cultivation) save = { ...save, v: 3 };
  const soul = result.mode === "survival" && result.souls === 1;
  const recordId = soul ? SOUL_RECORD : result.mode;
  const starId = soul ? SOUL_RECORD : result.stage;
  const best = save.records[recordId];
  const record: ModeRecord = {
    ...best,
    played: (best?.played ?? 0) + 1, won: (best?.won ?? 0) + Number(result.outcome === "victory"),
    bestWaves: Math.max(best?.bestWaves ?? 0, result.waves),
    bestKills: Math.max(best?.bestKills ?? 0, result.kills),
    bestStars: Math.max(best?.bestStars ?? 0, result.stars),
  };
  return {
    ...save,
    createdMs: save.createdMs || result.endedMs, updatedMs: Math.max(save.updatedMs, result.endedMs),
    ...(cleared ? { unlocks: [...save.unlocks, result.stage] } : {}),
    thuHach: save.thuHach + result.thuHach,
    stars: result.stars > (save.stars[starId] ?? 0) ? { ...save.stars, [starId]: result.stars } : save.stars,
    recent: recent.slice(0, HISTORY_LIMIT),
    records: { ...save.records, [recordId]: record },
  };
}
