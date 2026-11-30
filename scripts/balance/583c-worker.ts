/** 583c: isolated table-only point, without source rewriting or loader hooks. */
import { pathToFileURL } from "node:url";
import { TALISMAN_RULES } from "../../src/content/rules";
import { runSurvival, type SurvivalOptions } from "./survival-bot";
export interface Job { options: SurvivalOptions; dropScale?: number }
export function runJob(job: Job) {
  if (job.options.skillMode !== "talisman" && job.dropScale !== undefined) throw new Error("583c refuses overrides in slots");
  if (job.dropScale !== undefined && job.dropScale !== 1) throw new Error("583c only permits the approved drop ×1.0 point");
  const before = JSON.parse(JSON.stringify(TALISMAN_RULES.drop));
  try {
    if (job.dropScale === 1) for (const [source, chance] of [["swarm", 30], ["small", 150], ["medium", 400]] as const)
      Object.assign(TALISMAN_RULES.drop[source], { chanceBps: chance });
    return { run: runSurvival(job.options), rules: JSON.parse(JSON.stringify(TALISMAN_RULES)) };
  } finally { Object.assign(TALISMAN_RULES.drop, before); }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.stdout.write(JSON.stringify(runJob(JSON.parse(process.argv[2]!))) + "\n");
