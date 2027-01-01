import { battleTarget, GOALS, type Goal, type GoalId } from "../content/data/goals";
import { equippedSkills } from "../content/data/skill-registry";
import { CARDS_RULES, SURVIVAL } from "../content/rules";
import type { ReplayHeader, StageDef } from "../content/types";
import type { Evidence } from "./goal-counter";
import type { MatchSummary } from "./progress";

export interface GoalAccess {
  readonly souls?: true;
  readonly ward: boolean;
  readonly picks: number;
  readonly mechanisms: number;
  readonly talisman: boolean;
  readonly posture: boolean;
  readonly numbered: boolean;
  readonly boss: string | null;
  readonly shortWords: boolean;
  readonly longWords: boolean;
}

/** Only the live app opens tickets. A replay may recount evidence, never settle it. */
export function eligibleBattle(header: ReplayHeader, source: "live" | "sample" | "replay" | "test"): boolean {
  return source === "live" && !header.devTools && header.seats.length === 1 && header.seats[0]?.human !== false;
}

export function goalAccess(header: ReplayHeader, stage: StageDef): GoalAccess {
  const survival = header.mode === "survival";
  const prefixes = new Set(header.deck.filter(({ text }) => text.length >= CARDS_RULES.wordMinLetters &&
    text.length <= CARDS_RULES.wordMaxLetters && /^[a-z]+$/.test(text) &&
    !["pass", "renew"].some(cmd => cmd.startsWith(text) || text.startsWith(cmd))).map(w => w.text.slice(0, 2)));
  const offers = Math.min(5, Math.max(0, stage.waves.length - 1)) + Number(stage.waves.length === 6 && !!stage.boss);
  return {
    ward: equippedSkills(header.loadout).some(entry => entry.def.effect.kind === "ward"),
    picks: survival && prefixes.size >= CARDS_RULES.offerSize ? offers : 0,
    shortWords: header.deck.some(w => w.text.length >= 3 && w.text.length <= 4),
    longWords: header.deck.some(w => w.text.length >= 5 && w.text.length <= 8),
    mechanisms: survival ? Math.min(stage.field.mechSlots.length, SURVIVAL.escort.slots) : stage.field.mechSlots.length,
    ...(header.souls ? { souls: true as const } : {}),
    talisman: header.skillMode === "talisman",
    posture: !!stage.boss || stage.waves.some(w => w.groups.some(g => !!g.elite || g.species === "lang-dau-dan")),
    numbered: survival, boss: stage.boss,
  };
}

function available(id: GoalId, a: GoalAccess): boolean {
  switch (id) {
    case "D04": return a.shortWords && a.longWords;
    case "W03": return a.longWords;
    case "A08": case "A19": case "A20": case "D06": case "W07": return a.ward;
    case "A09": case "A17": case "W06": return a.posture;
    case "A14": return a.numbered;
    case "A16": return !!a.boss && a.boss !== "chap-anh";
    case "A27": return a.boss === "thiet-boi-lang-vuong";
    case "A28": return a.boss === "tuong-lieu";
    case "A29": case "W08": return a.picks >= 3;
    case "A30": case "D07": return a.picks >= 1;
    case "A31": return a.mechanisms > 0;
    case "A32": return a.mechanisms >= 2;
    case "A33": case "A34": case "A35": return a.talisman || !!a.souls;
    default: return true;
  }
}

const DAY = 86400000;
// Monday 2026-12-21 UTC. The season calendar can supply another Monday.
export const SEASON_MONDAY = 20808;
const weekOf = (day: number) => Math.floor((day - 4) / 7);
const mod = (n: number, length: number) => ((n % length) + length) % length;
const catalog = new Map<string, Goal>(GOALS.map(g => [g.id, g]));
const ids = (prefix: string) => GOALS.filter(g => g.id.startsWith(prefix)).map(g => g.id);
const daily = ids("D"), weekly = ids("W");
const basicDays = daily.slice(0, 5), basicWeeks = weekly.slice(0, 5);

interface Row {
  readonly value: number;
  readonly earnedMs: number | null;
  readonly seen: boolean;
  readonly battles?: number;
}
type Rows = Partial<Record<GoalId, Row>>;
interface Period {
  day: number;
  rows: Rows;
  distinct: readonly string[];
  seasonWeeks: number;
}
export interface GoalProgress {
  readonly paused?: Period;
  readonly periods?: readonly Period[];
  readonly lastDay?: number;
  readonly day: number;
  readonly rows: Rows;
  readonly distinct: readonly string[];
  readonly marks: number;
  readonly weeks: number;
  readonly seasonWeeks: number;
  readonly souvenirs: number;
  readonly lastMatch: string;
  readonly latest: readonly GoalId[];
}
export interface GoalPlan {
  readonly day: number;
  readonly previousDay?: number;
  readonly monday: number;
  readonly daily: readonly GoalId[];
  readonly weekly: readonly GoalId[];
  readonly access: GoalAccess;
}

export const WRITTEN_DAYS = 60;

// Most recently written first. Legacy saves carry just the active and paused dates.
function periods(p: GoalProgress | undefined): readonly Period[] {
  if (!p) return [];
  if (p.periods?.length) return p.periods;
  const current = { day: p.day, distinct: p.distinct, seasonWeeks: p.seasonWeeks,
    rows: Object.fromEntries(Object.entries(p.rows).filter(([id]) => /^[DW]/.test(id))) };
  return p.paused ? [current, p.paused] : [current];
}

/** Pin both periods at battle entry. */
export function planGoals(previous: GoalProgress | undefined, nowMs: number, access: GoalAccess,
  monday = SEASON_MONDAY): GoalPlan {
  const opened = Math.max(0, Math.floor(nowMs / DAY));
  const last = previous?.day ?? opened;
  const day = last > opened && last - opened <= 2 ? last : opened;
  const d = day - monday, w = Math.floor(d / 7);
  const choose = (pool: GoalId[], start: number, fallback: GoalId[], except: GoalId[]) => {
    const i = mod(start, pool.length);
    return [...pool.slice(i), ...pool.slice(0, i), ...fallback].find(id =>
      catalog.get(id)!.enabled && !except.includes(id) && available(id, access))!;
  };
  const first = choose(basicDays, d, [], []);
  const pair = [choose(basicWeeks, w, [], [])];
  pair.push(choose(basicWeeks, w + 1, [], pair));
  return { day, previousDay: previous?.day, monday, access,
    daily: [first, choose(daily.slice(5), d, basicDays, [first])],
    weekly: [...pair, choose(["W09", "W10", "W06", "W07", "W08"], w, basicWeeks, pair)],
  };
}

function done(rows: Rows, prefix: string): number {
  return Object.entries(rows).filter(([id, row]) => catalog.get(id)?.enabled && id.startsWith(prefix) && row.earnedMs != null).length;
}

function currentRows(p: GoalProgress | undefined, day: number): Rows {
  if (!p) return {};
  const rows = { ...p.rows };
  const history = periods(p);
  const today = history.find(row => row.day === day);
  const week = history.find(row => weekOf(row.day) === weekOf(day));
  for (const id of [...daily, ...weekly]) {
    const row = (id.startsWith("D") ? today : week)?.rows[id];
    if (row) rows[id] = row;
    else delete rows[id];
  }
  return rows;
}

export interface GoalResult {
  readonly plan: GoalPlan;
  readonly evidence: Evidence;
  readonly playedAtOpen: number;
}

/** Inside the same locked write as the rest of the result. Only W01 keeps IDs. */
export function advanceGoals(p: GoalProgress | undefined, result: MatchSummary, { plan, evidence }: GoalResult): GoalProgress {
  const day = plan.day;
  const history = periods(p);
  const active = history.find(row => weekOf(row.day) === weekOf(day));
  const rows = currentRows(p, day);
  const season = (n: number) => Math.floor((n - plan.monday) / 28);
  const seasonCount = (n: number) => history.find(row => season(row.day) === season(n))?.seasonWeeks ?? 0;
  let seasonWeeks = seasonCount(day);
  const hadMark = done(rows, "D") >= 1, hadWeek = done(rows, "W") >= 2;
  const latest: GoalId[] = [];
  let distinct = active?.distinct ?? [];
  for (const g of GOALS) {
    const id = g.id, prior = rows[id], weekly = id.startsWith("W");
    if (!g.enabled || prior?.earnedMs != null) continue;
    if (id.startsWith("D") && !plan.daily.includes(id)) continue;
    if (weekly && !plan.weekly.includes(id)) continue;
    if (!available(id, plan.access)) continue;
    const n = evidence.counts[id] ?? 0, before = prior?.value ?? 0;
    let value = weekly && id !== "W08" ? before + n : Math.max(before, n);
    if (id === "W01") {
      distinct = [...new Set([...distinct, ...evidence.distinct])].slice(0, g.min);
      value = distinct.length;
    }
    if (!value) continue;
    const target = battleTarget(id);
    const qualified = weekly && id !== "W08" ? n > 0 : n >= g.min;
    const battles = Math.min(target, (prior?.battles ?? 0) + Number(qualified));
    const earned = value >= g.min && battles === target;
    if (earned && id === "W01") distinct = [];
    rows[id] = { ...prior, ...(target > 1 ? { battles } : {}), value: Math.min(g.min, value),
      earnedMs: earned ? result.endedMs : null, seen: false };
    if (earned) latest.push(id);
  }
  const mark = !hadMark && done(rows, "D") >= 1, week = !hadWeek && done(rows, "W") >= 2;
  if (week) seasonWeeks++;
  const period = { day, distinct, seasonWeeks,
    rows: Object.fromEntries(Object.entries(rows).filter(([id]) => /^[DW]/.test(id))) };
  // A clock correction was planned against the active day. A late tab was not.
  const current = p && p.day > day && plan.previousDay !== p.day ? p.day : day;
  const { paused, ...prior } = p ?? {};
  const next: GoalProgress = { ...prior, day: current, rows, distinct, lastMatch: result.id, lastDay: day, latest,
    periods: [period, ...history.filter(row => row.day !== day)].slice(0, WRITTEN_DAYS),
    marks: (p?.marks ?? 0) + Number(mark), weeks: (p?.weeks ?? 0) + Number(week),
    seasonWeeks, souvenirs: (p?.souvenirs ?? 0) + Number(week && seasonWeeks === 2) };
  if (current === day) return next;
  return { ...next, rows: currentRows(next, current),
    distinct: weekOf(current) === weekOf(day) ? distinct : p!.distinct,
    seasonWeeks: season(current) === season(day) ? seasonWeeks : seasonCount(current) };
}

const soulRules: Partial<Record<GoalId, string>> = {
  A14: "In one wave, get Good or better on 3 words in a row. Use 3 different lengths.",
  A19: "After a block, type a word to cast Sword Command next.",
  A33: "Finish a golden sentence.",
  A34: "Get Swift on a golden sentence.",
  A35: "Finish a golden sentence without a wrong key.",
};

function displayGoal(rows: Rows, g: Goal, souls = false) {
  const row = rows[g.id], target = battleTarget(g.id);
  const repeated = target > 1 && (!g.id.startsWith("W") || g.id === "W08");
  const rule = souls ? soulRules[g.id] ?? g.description.replace(/skill word/g, "soul word") : g.description;
  const description = repeated ? rule + " Do this in " + target + " battles." :
    target > 1 ? rule + " Do this over 2 or more battles." : rule;
  const battles = row?.battles ?? 0;
  const showBattles = repeated || (target > 1 && row?.value === g.min && battles < target);
  return { ...g, description, value: showBattles ? battles : row?.value ?? 0, min: showBattles ? target : g.min };
}

/** Keep the plan order and the earned rows, even after a date change. */
export function goalBoard(progress: GoalProgress | undefined, plan: GoalPlan) {
  const rows = currentRows(progress, plan.day);
  const entry = (id: GoalId) => ({
    ...displayGoal(rows, catalog.get(id)!, plan.access.souls), done: rows[id]?.earnedMs != null,
  });
  return { daily: plan.daily.map(entry), weekly: plan.weekly.map(entry) };
}

export function activeGoals(p: GoalProgress | undefined, plan: GoalPlan) {
  const rows = currentRows(p, plan.day);
  return GOALS.filter(g => g.enabled && rows[g.id]?.earnedMs == null && (g.id.startsWith("A")
    ? available(g.id, plan.access) : plan.daily.includes(g.id) || plan.weekly.includes(g.id)))
    .map(g => displayGoal(rows, g, plan.access.souls)).sort((a, b) => b.value / b.min - a.value / a.min);
}

export function goalTotals(p: GoalProgress | undefined, plan: GoalPlan) {
  const rows = currentRows(p, plan.day);
  return { threeWays: !!p?.weeks, achieved: done(rows, "A"), total: GOALS.filter(g => g.enabled && g.id.startsWith("A")).length,
    daily: Math.min(1, done(rows, "D")), weekly: Math.min(2, done(rows, "W")),
    marks: p?.marks ?? 0, weeks: p?.weeks ?? 0, souvenirs: p?.souvenirs ?? 0 };
}

export function newlyEarned(p: GoalProgress | undefined, matchId: string): Goal[] {
  if (!p || p.lastMatch !== matchId) return [];
  const priority = (g: Goal) => ({ P: 0, K: 1, X: 2, H: 3 }[g.reward[0]!] ?? 4);
  const rows = currentRows(p, p.lastDay ?? p.day);
  return GOALS.filter(g => g.enabled && p.latest.includes(g.id))
    .sort((a, b) => priority(a) - priority(b) || (a.id < b.id ? -1 : 1))
    .slice(0, 3).filter(g => !rows[g.id]?.seen);
}

export function markGoalsSeen(p: GoalProgress, shown: readonly GoalId[], matchId: string): GoalProgress {
  if (p.lastMatch !== matchId) return p;
  const rows = { ...p.rows };
  const history = periods(p).map(row => ({ ...row, rows: { ...row.rows } }));
  const day = p.lastDay ?? p.day;
  for (const id of shown) if (p.latest.includes(id)) {
    const row = id.startsWith("A") ? rows : history.find(item =>
      id.startsWith("D") ? item.day === day : weekOf(item.day) === weekOf(day))?.rows;
    if (row?.[id]) row[id] = { ...row[id], seen: true };
  }
  const next = { ...p, rows, periods: history };
  return { ...next, rows: currentRows(next, p.day) };
}

const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const nat = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const count = (n: unknown) => nat(n) ? n : 0;
const idsOnly = (xs: unknown): string[] => Array.isArray(xs)
  ? [...new Set(xs.filter(x => typeof x === "string" && x.length && x.length <= 128))] : [];

function recoverRows(input: unknown): Rows {
  const rows: Rows = {};
  if (object(input)) for (const [id, row] of Object.entries(input)) {
    if (!object(row) || Object.hasOwn(Object.prototype, id)) continue;
    const goal = catalog.get(id);
    const earnedMs = nat(row.earnedMs) ? row.earnedMs : null;
    const value = goal?.enabled ? Math.min(goal.min, count(row.value)) : count(row.value);
    const battles = goal && row.battles !== undefined ? Math.min(battleTarget(goal.id), count(row.battles)) : undefined;
    rows[id as GoalId] = { ...row, ...(battles !== undefined ? { battles } : {}), value, earnedMs, seen: earnedMs !== null && row.seen === true };
  }
  return rows;
}

/** A changed threshold is not evidence that a prize was won or lost. */
export function recoverGoals(input: unknown): GoalProgress | undefined {
  if (!object(input)) return;
  const rows = recoverRows(input.rows);
  const weeks = count(input.weeks);
  const history = Array.isArray(input.periods) ? input.periods.flatMap(row =>
    object(row) && nat(row.day) ? [{ ...row, day: row.day, rows: recoverRows(row.rows),
      distinct: idsOnly(row.distinct).slice(0, catalog.get("W01")!.min), seasonWeeks: Math.min(4, count(row.seasonWeeks)) }] : [])
    .slice(0, WRITTEN_DAYS) : [];
  const latest = idsOnly(input.latest).filter(id => (id.startsWith("A") || !history.length
    ? rows : history[0]!.rows)[id as GoalId]?.earnedMs != null) as GoalId[];
  const distinct = rows.W01?.earnedMs != null ? [] : idsOnly(input.distinct).slice(0, catalog.get("W01")!.min);
  const paused = object(input.paused) && nat(input.paused.day) ? { day: input.paused.day,
    rows: recoverRows(input.paused.rows), distinct: idsOnly(input.paused.distinct),
    seasonWeeks: Math.min(4, count(input.paused.seasonWeeks)) } : undefined;
  return { ...input, ...(input.periods !== undefined ? { periods: history } : {}),
    ...(input.lastDay !== undefined ? { lastDay: count(input.lastDay) } : {}), ...(input.paused !== undefined ? { paused } : {}), day: count(input.day), rows, distinct, marks: count(input.marks), weeks,
    seasonWeeks: Math.min(4, weeks, count(input.seasonWeeks)), souvenirs: Math.min(Math.floor(weeks / 2), count(input.souvenirs)),
    lastMatch: typeof input.lastMatch === "string" && input.lastMatch.length <= 128 ? input.lastMatch : "", latest };
}

export function validGoals(x: unknown): x is GoalProgress {
  return object(x) && JSON.stringify(recoverGoals(x)) === JSON.stringify(x);
}
