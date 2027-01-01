/**
 * Matches of the four slots (owner 22/12/2026), hashed. Written once, after every number of the set was locked; the older fixtures
 * hold matches from before the four slots and are neither read nor written here.
 * `tsx scripts/balance/four-skills-golden.ts` compares; `--write` creates a file that is missing and never touches one that is there.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { SkillSet } from "../../src/content/types";
import { runSurvival, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

/** The default four, and the four skills the default leaves out plus one: every visible skill is in one of the two. */
const OTHERS: SkillSet = ["nhat-tuyen-xuyen-van", "lac-kiem-tran", "thien-ha-kiem-vu", "van-kiem"];
const open = { arena: "open", bot: "standard", preset: "balanced" } as const;
export const FOUR_CASES: readonly SurvivalOptions[] = [
  { ...open, seed: 1, policy: "stand", skills: DEFAULT_SKILLS },
  { ...open, seed: 2, policy: "mobile", skills: DEFAULT_SKILLS },
  { ...open, seed: 3, policy: "stand", skills: OTHERS },
  // The films of 23/12/2026.
  { ...open, seed: 4, policy: "stand", skills: ["ngu-kiem-giang", "phi-kiem-tran", "nhat-tuyen-khai-son", "thien-ha-tinh-ha"] },
  { ...open, seed: 5, policy: "mobile", skills: ["phan-than", "nguyet-nhan-man-nguyet", "ngu-kiem-giang", "van-kiem"] },
  // One film per match in the same energy lane.
  ...(["hoa-long", "loi-long", "thuy-long", "doc-long", "tho-long", "phi-kinh", "thien-thach", "kiem-khong", "chuong-ho-the", "kiem-tho", "hoa-hai", "kiem-thuy", "tram-huyet-nguyet", "hoa-tu-quyet", "nhat-niem", "mua-kiem", "van-phong-van", "nhu-lai"] as const).map((id, i) => ({
    ...open, seed: 6 + i, policy: "stand" as const, skills: ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", id] as SkillSet, iceRain: "lotus" as const,
  })),
];
export const LEGACY_FOUR_PATH = fileURLToPath(new URL("../../tests/sim/fixtures/four-skills-golden.json", import.meta.url));

/** The same default four on the lotus rain's ticks, as the page plays them since 22/12/2026; its own file, for the first one is locked. */
export const LOTUS_CASES: readonly SurvivalOptions[] = [{ ...open, seed: 1, policy: "stand", skills: DEFAULT_SKILLS, iceRain: "lotus" }];
export const LEGACY_LOTUS_PATH = fileURLToPath(new URL("../../tests/sim/fixtures/lotus-rain-golden.json", import.meta.url));

// Keep the original matches locked for spacedPractice=0.
export const FOUR_PATH = fileURLToPath(new URL("../../tests/sim/fixtures/four-skills-practice-golden.json", import.meta.url));
export const LOTUS_PATH = fileURLToPath(new URL("../../tests/sim/fixtures/lotus-rain-practice-golden.json", import.meta.url));

export interface FourEntry { header: SurvivalRun["header"]; outcome: string; endTick: number; endWave: number; checkpoints: SurvivalRun["checkpoints"] }
export function fourEntry(options: SurvivalOptions, maxTicks?: number): FourEntry {
  const { header, outcome, endTick, endWave, checkpoints } = runSurvival({ ...options, minTicks: 3600, ...(maxTicks ? { maxTicks } : {}) });
  return JSON.parse(JSON.stringify({ header, outcome, endTick, endWave, checkpoints })) as FourEntry;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const [cases, path, legacy] of [
    [FOUR_CASES, LEGACY_FOUR_PATH, true], [LOTUS_CASES, LEGACY_LOTUS_PATH, true],
    [FOUR_CASES, FOUR_PATH, false], [LOTUS_CASES, LOTUS_PATH, false],
  ] as const) {
    const now = { v: 1, cases: cases.map((options) => ({ options, run: fourEntry(legacy ? { ...options, spacedPractice: false } : options) })) };
    if (!legacy && process.argv.includes("--write") && !existsSync(path)) writeFileSync(path, JSON.stringify(now, null, 1) + "\n");
    else if (!isDeepStrictEqual(JSON.parse(JSON.stringify(now)), JSON.parse(readFileSync(path, "utf8")))) throw new Error("the four-slot matches differ from " + path);
    for (const { options, run } of now.cases) console.log(`${legacy ? "legacy" : "practice"} ${options.policy} seed ${options.seed}: ${run.outcome}, tick ${run.endTick}, wave ${run.endWave}, ${run.checkpoints.at(-1)?.world}/${run.checkpoints.at(-1)?.local}`);
  }
}
