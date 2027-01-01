import { DEFAULT_SKILLS, visibleSkills } from "../content/data/skill-registry";
/** A run contains no world, inventory, key log or typed answers. Word IDs are local catalog keys. */
import { BEASTS, GENERALS } from "../content/data/beasts";
import { WORD_GARDEN } from "../content/data/garden";
import { HIDDEN_PATHS as rules, pathRoom, pathSession, pathSkills, type PathWay } from "../content/data/paths";
import { TWIN_TIDE } from "../content/data/short-modes";
import { M0A_WAVES } from "../content/data/waves";
import type { Preset, SkillSet } from "../content/types";
import type { Outcome } from "../ui/results";
import type { WaveCount } from "./short-score";

export interface Encounter { id: string; missed: boolean }
export interface PathStart { runId: string; seed: number; preset: Preset; skills: SkillSet }
export interface PathRun extends PathStart {
  v: 1;
  phase: "battle" | "fork" | "recall" | "makeup" | "done";
  route: PathWay[];
  awards: number[];
  attempt: number;
  seen: Encounter[];
  asked: string[];
  questions: string[];
  first: boolean[];
  correcting: boolean;
  lastPair: boolean;
  outcome?: Outcome;
}

export const seals = (r: PathRun) => r.awards.reduce((sum, n) => sum + n, 0);
export const needed = (total: number) => Math.ceil(total * WORD_GARDEN.pass[0] / WORD_GARDEN.pass[1]);
export const sessionFor = (r: PathRun) => pathSession(r.runId, r.seed, r.route, seals(r), r.attempt);
export const pathMatchId = (r: PathRun) => r.runId + ":" + (r.route.length + 1);
export function pathResult(r: PathRun) {
  const total = seals(r);
  const passed = r.outcome === "victory" && r.awards.length === 4 && total >= rules.required;
  return { route: r.route, awards: r.awards, seals: total, passed, bonus: passed && total >= rules.trailblazer };
}

export function beginPath(start: PathStart): PathRun {
  if (!pathSkills(start.skills)) throw new Error("paths: invalid skills");
  return { runId: start.runId, preset: start.preset, skills: [...start.skills], seed: start.seed >>> 0, v: 1, phase: "battle", attempt: 1,
    route: [], awards: [], seen: [], asked: [], questions: [], first: [], correcting: false, lastPair: false };
}

export function pathOptions(r: PathRun) {
  if (r.phase !== "fork") return [];
  return rules.commands.map(way => {
    const plan = pathRoom(r.route.length + 2, way);
    const groups = plan.waves.map(n => M0A_WAVES[n - 1]!.groups);
    const enemies = groups.map(row => [...new Set(row.map(g => (g.species === "lang-dau-dan" ?
      GENERALS[g.species] : BEASTS[g.species]).name))]);
    const total = way === "safe" ? r.questions.length : 0;
    const goal = way === "risk" ? rules.text.risk : !total ? rules.text.fallback : total === 1 ? rules.text.single :
      rules.text.safe.replace("{needed}", String(needed(total))).replace("{total}", String(total));
    return { ...plan, name: rules.text.rooms[plan.room - 1], enemies, seals: rules.seals[way], total, needed: needed(total), goal };
  });
}

export function canSwap(r: PathRun, skills: SkillSet) {
  return r.phase === "fork" && pathSkills(skills) && skills.filter((s, i) => s !== r.skills[i]).length <= 1;
}

export function choosePath(r: PathRun, way: PathWay, skills: SkillSet = r.skills): PathRun {
  if (!rules.commands.includes(way) || !canSwap(r, skills)) return r;
  return { ...r, phase: "battle", route: [...r.route, way], skills: [...skills], attempt: 1,
    questions: way === "safe" ? r.questions : [] };
}

/** First encounter order breaks ties by age. Recent mistakes are a single priority group. */
function selectWords(r: PathRun): string[] {
  const pool = r.seen.filter(w => !r.asked.includes(w.id));
  const mistakes = pool.filter(w => w.missed).map(w => w.id).sort();
  return [...mistakes, ...pool.filter(w => !w.missed).map(w => w.id)].slice(0, rules.maxQuestions);
}

function end(r: PathRun, outcome: Outcome): PathRun {
  return { ...r, phase: "done", outcome, seen: [], asked: [], questions: [], first: [], correcting: false };
}

function award(r: PathRun, amount: number): PathRun {
  const paid = { ...r, awards: [...r.awards, amount], first: [], correcting: false };
  if (paid.awards.length < 4) return { ...paid, phase: "fork", questions: selectWords(paid) };
  if (seals(paid) < rules.required && r.phase !== "makeup") {
    const questions = selectWords(paid);
    if (questions.length) return { ...paid, phase: "makeup", questions };
    if (r.lastPair) paid.awards[3] = rules.seals.safe;
  }
  return end(paid, "victory");
}

export function finishRoom(r: PathRun, outcome: Outcome, waves: readonly WaveCount[], met: readonly Encounter[]): PathRun {
  if (r.phase !== "battle") return r;
  if (outcome !== "victory") return end(r, outcome);
  const way = r.route.at(-1);
  const plan = pathRoom(r.route.length + 1, way);
  if (waves.length !== plan.waves.length) throw new Error("paths: incomplete room");
  const pair = (w: WaveCount) => new Set(w.slots).size >= TWIN_TIDE.minSlots;
  const seen = new Map(r.seen.map(w => [w.id, false]));
  for (const w of met) seen.set(w.id, w.missed || !!seen.get(w.id));
  const next = { ...r, lastPair: pair(waves.at(-1)!), seen: [...seen].map(([id, missed]) => ({ id, missed })) };
  if (!way) return award(next, rules.seals.entrance);
  if (way === "risk") return award(next, waves.slice(-2).every(pair) ? rules.seals.risk : 0);
  if (!r.questions.length) return award(next, next.lastPair ? rules.seals.safe : 0);
  return { ...next, phase: "recall" };
}

export function currentWord(r: PathRun) {
  return r.phase === "recall" || r.phase === "makeup" ? r.questions[r.first.length - Number(r.correcting)] : undefined;
}

/** Show or a failed first submission reveals the spelling. Correction never changes the first score. */
export function answerPath(r: PathRun, action: "submit" | "skip" | "show", input = ""): PathRun {
  const id = currentWord(r);
  if (!id || (r.correcting && action === "show")) return r;
  const wrote = action === "submit" && input.trim().toLowerCase() === id;
  const first = r.correcting ? r.first : [...r.first, wrote];
  const correcting = !wrote && action !== "skip";
  const next = { ...r, first, correcting };
  if (correcting || first.length < r.questions.length) return next;
  const earned = first.filter(Boolean).length >= needed(first.length) ? rules.seals.safe : 0;
  if (r.phase === "makeup") return end({ ...next, awards: [...r.awards.slice(0, 3), earned] }, "victory");
  return award({ ...next, asked: [...r.asked, ...r.questions] }, earned);
}

// Storage may contain codes introduced after this build. Only createPaths
// resolves those codes into a playable kit and a supported route.
const storedCode = (id: unknown) => typeof id === "string" &&
  /^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(id) && !Object.hasOwn(Object.prototype, id);

/** A playable copy. Preserve every usable slot, including those after a retired skill. */
export function playablePath(raw: PathRun | undefined): PathRun | undefined {
  if (!raw || !["balanced","relax","learn","challenge"].includes(raw.preset) || !Array.isArray(raw.skills) || raw.skills.length !== 4 || !Array.isArray(raw.route) ||
      !raw.route.every(way => rules.commands.includes(way)) || !Array.isArray(raw.awards)) return;
  const visible = visibleSkills().map(s => s.id);
  const spare = DEFAULT_SKILLS.filter(id => !raw.skills.includes(id) && visible.includes(id));
  const skills = raw.skills.map((id, i) => visible.includes(id) && raw.skills.indexOf(id) === i ? id : spare.shift());
  if (!pathSkills(skills)) return;
  const awards = raw.awards.map((n, i) => {
    if (!Number.isSafeInteger(n)) return n;
    if (!i) return rules.seals.entrance;
    const way = raw.route[i - 1];
    return way ? Math.min(rules.seals[way], Math.max(0, n)) : n;
  });
  const run = { ...raw, skills, awards };
  return validPathRun(run, true) ? run : undefined;
}

export function validPathRun(value: unknown, allowExtensions = false): value is PathRun {
  const r = value as PathRun;
  const ids = (v: unknown, limit: number): v is string[] => Array.isArray(v) && v.length <= limit &&
    v.every(id => typeof id === "string" && /^[a-z]{3,8}$/.test(id)) && new Set(v).size === v.length;
  if (r?.v !== 1 || (!allowExtensions && Object.keys(r).length !== 15 + Number(r.outcome !== undefined)) || typeof r.runId !== "string" || !/^[a-z0-9-]{1,80}$/i.test(r.runId) ||
      r.seed !== (r.seed >>> 0) || !storedCode(r.preset) ||
      !Array.isArray(r.skills) || r.skills.length !== 4 || new Set(r.skills).size !== 4 ||
      !r.skills.every(storedCode) ||
      !Number.isSafeInteger(r.attempt) || r.attempt < 1 ||
      !Array.isArray(r.route) || r.route.length > 3 || !r.route.every(storedCode) ||
      !Array.isArray(r.awards) || r.awards.length > 4 || !r.awards.every((n, i) => !i ? n === 1 :
        n === 0 || n === rules.seals[r.route[i - 1]!] || (!rules.commands.includes(r.route[i - 1]!) && (n === 1 || n === 2)) || (i === 3 && n === 1 && seals(r) === 2)) ||
      !Array.isArray(r.seen) || !r.seen.every(w => w && (allowExtensions || Object.keys(w).length === 2) && typeof w.missed === "boolean") ||
      !ids(r.seen.map(w => w.id), 512) || !ids(r.asked, 9) || !ids(r.questions, 3) ||
      ![...r.asked, ...r.questions].every(id => r.seen.some(w => w.id === id)) ||
      r.questions.some(id => r.asked.includes(id)) || typeof r.lastPair !== "boolean" ||
      !Array.isArray(r.first) || !r.first.every(b => typeof b === "boolean") || typeof r.correcting !== "boolean" ||
      (r.correcting && r.first.at(-1) !== false) || (r.phase !== "done" && r.outcome !== undefined)) return false;
  const step = r.route.length;
  // A newer branch may carry a quiz. Known risk rooms still cannot.
  const way = r.route.at(-1);
  const allowsQuestions = way !== undefined && way !== "risk";
  if (r.phase === "recall" || r.phase === "makeup") return !!currentWord(r) && (r.phase === "recall"
    ? allowsQuestions && r.awards.length === step : step === 3 && r.awards.length === 4 && seals(r) === 1);
  if (r.first.length || r.correcting) return false;
  if (r.phase === "fork") return step < 3 && r.awards.length === step + 1;
  if (r.phase === "battle") return r.awards.length === step && (!r.questions.length || allowsQuestions);
  return r.phase === "done" && (r.outcome === "victory" ? step === 3 && r.awards.length === 4 :
    (r.outcome === "defeat" || r.outcome === "retreat") && r.awards.length === step);
}

export type PathResult = ReturnType<typeof pathResult>;

export function validPathResult(value: unknown): value is PathResult {
  const p = value as PathResult;
  return !!p && Object.keys(p).length === 5 && Array.isArray(p.route) && p.route.length <= 3 &&
    p.route.every(storedCode) && Array.isArray(p.awards) && p.awards.length <= p.route.length + 1 &&
    p.awards.every(n => n === 0 || n === 1 || n === 2) && p.seals === p.awards.reduce<number>((sum, n) => sum + n, 0) &&
    p.passed === (p.awards.length === 4 && p.seals >= rules.required) && p.bonus === (p.passed && p.seals >= rules.trailblazer);
}
