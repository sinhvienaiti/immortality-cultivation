import { KING_HUNT, huntSession, type HuntActivity, type HuntLeg } from "../content/data/hunt";
import { PACE, SAVE } from "../content/rules";
import type { Preset, SeatProfile } from "../content/types";
import type { Outcome } from "../ui/results";
import { gameStorage, PRESET_IDS, type JsonStore } from "./storage";

interface HuntStart {
  runId: string;
  seed: number;
  preset: Preset;
  profile: SeatProfile;
  unknown: boolean;
  flashEX1000: number;
  pacing: boolean;
  practice?: HuntLeg;
}

interface HuntRun extends HuntStart {
  v: 1;
  leg: HuntLeg;
  attempt: number;
  losses: number;
  phase: "active" | "rest" | "retry" | "done";
  clean: boolean;
  measuredK?: number;
  scored: string[];
}

const key = SAVE.prefix + "king-hunt";
const legIndex = (n: unknown) => n === 0 || n === 1;
function restore(raw: unknown): HuntRun | undefined {
  const r = raw as HuntRun;
  if (r?.v !== KING_HUNT.v || !legIndex(r.leg) || !PRESET_IDS.includes(r.preset) ||
      typeof r.runId !== "string" || !/^[a-z0-9-]{1,80}$/i.test(r.runId) || (r.seed >>> 0) !== r.seed ||
      !Number.isSafeInteger(r.attempt) || (r.phase === "rest" ? r.attempt !== 0 || r.leg !== 1 : r.attempt < 1) || !Number.isSafeInteger(r.losses) || r.losses < 0 ||
      !["active", "rest", "retry"].includes(r.phase) || (r.practice !== undefined && r.practice !== r.leg) ||
      ![r.clean, r.unknown, r.pacing].every(v => typeof v === "boolean") ||
      ![r.profile?.e, r.profile?.a, r.profile?.cv, r.flashEX1000].every(n => Number.isSafeInteger(n) && n >= 0) ||
      r.profile.e < 1 || r.profile.a > 1000 || r.profile.cv > 1000 ||
      (r.measuredK !== undefined && !(Number.isInteger(r.measuredK) && r.measuredK >= PACE.kMinPm && r.measuredK <= PACE.kMaxPm)) ||
      !Array.isArray(r.scored) || !r.scored.every(id => typeof id === "string")) return;
  return r;
}

export type HuntResult = { passed: boolean; bonus: boolean; practice: boolean };
export const huntMatchId = (a: HuntActivity) => [a.runId, a.leg, a.attempt].join(":");

/** Only the checkpoint crosses worlds. An active checkpoint on entry means an interrupted attempt. */
export function createHunt(store: JsonStore | null = gameStorage) {
  let run = restore(store?.readJson(key));
  let saved = true;
  function write(next: HuntRun) {
    run = next;
    // A separate practice fight never replaces the main checkpoint.
    if (run.practice === undefined) saved = store?.writeJson(key, run) ?? false;
  }
  function current(a: HuntActivity) {
    return run?.phase === "active" && a.runId === run.runId && a.leg === run.leg && a.attempt === run.attempt;
  }
  return {
    get checkpoint(): Readonly<HuntRun> | undefined { return run; },
    get saved() { return saved; },
    get suggestPractice() { return !!run && run.losses >= 2 && run.phase === "retry" && run.preset !== "relax"; },
    start(args: HuntStart, fresh = false) {
      const preset = args.practice === undefined ? args.preset : "relax";
      const resume = !fresh && run && run.phase !== "done" && run.preset === preset &&
        run.practice === args.practice ? run : undefined;
      const next: HuntRun = resume
        ? { ...resume, phase: "active", attempt: resume.attempt + 1, clean: resume.clean && resume.phase === "rest" }
        : { ...args, preset, seed: args.seed >>> 0, v: 1, leg: args.practice ?? 0, attempt: 1,
            phase: "active", clean: args.practice === undefined, losses: 0, scored: [] };
      write(next);
      return { ...huntSession(next.runId, next.seed, next.leg, next.attempt), run: next };
    },
    measure(a: HuntActivity, kPm: number) {
      if (current(a) && run?.unknown) write({ ...run, measuredK: kPm, unknown: false });
    },
    // Deduplicate combat completions on retries, independently for each leg.
    score(a: HuntActivity, wordId: string): boolean {
      if (!run || !current(a) || run.scored.includes(wordId)) return false;
      write({ ...run, scored: [...run.scored, wordId] });
      return true;
    },
    finish(a: HuntActivity, outcome: Outcome): HuntResult | undefined {
      if (!run || !current(a)) return;
      const won = outcome === "victory", practice = run.practice !== undefined;
      const passed = won && run.leg === 1 && !practice;
      const bonus = passed && run.clean && run.attempt === 1;
      if (!won) write({ ...run, phase: "retry", clean: false, losses: run.losses + Number(outcome === "defeat") });
      else if (passed || practice) write({ ...run, phase: "done" });
      else write({ ...run, phase: "rest", leg: 1, attempt: 0, losses: 0, scored: [] });
      return { passed, bonus, practice };
    },
  };
}
