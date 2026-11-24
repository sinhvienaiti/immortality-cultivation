/** Survival-only fixture. Heart/replay fixtures are never read or written. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { runSurvival, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

export const GOLDEN_CASES: readonly SurvivalOptions[] = [
  { seed: 1, preset: "balanced", bot: "standard", policy: "stand" },
  { seed: 2, preset: "balanced", bot: "standard", policy: "mobile" },
  { seed: 3, preset: "balanced", bot: "no-type", policy: "no-type" },
];
export const GOLDEN_PATH = fileURLToPath(new URL("../../tests/sim/fixtures/survival-golden.json", import.meta.url));
export function goldenEntry(options: SurvivalOptions): SurvivalRun {
  return runSurvival({ ...options, minTicks: 3600 });
}
export async function main(): Promise<void> {
  const start = performance.now();
  const fixture = { v: 1, cases: GOLDEN_CASES.map((options) => ({ options, run: goldenEntry(options) })) };
  if (process.argv.includes("--update")) {
    await mkdir(dirname(GOLDEN_PATH), { recursive: true });
    await writeFile(GOLDEN_PATH, JSON.stringify(fixture, null, 2) + "\n");
    process.stdout.write(`Đã ghi ${GOLDEN_PATH}\n`);
  } else {
    const expected: unknown = JSON.parse(await readFile(GOLDEN_PATH, "utf8"));
    if (!isDeepStrictEqual(fixture, expected)) throw new Error("Golden survival khác fixture; chỉ --update sau khi chủ đích đổi luật/data hoặc bot.");
    process.stdout.write("Golden survival khớp cả ba trận đầy đủ.\n");
  }
  for (const entry of fixture.cases) process.stdout.write(`${entry.options.policy}, seed ${entry.options.seed}: ${entry.run.outcome}, tick ${entry.run.endTick}, đợt ${entry.run.endWave}\n`);
  process.stdout.write(`Thời gian: ${((performance.now() - start) / 1000).toFixed(3)} s\n`);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
