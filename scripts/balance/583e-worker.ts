/** Fresh process: script hooks add only an out-of-band report, including for slot controls. */
import { pathToFileURL } from "node:url";
import { installFunnelHooks } from "./583e-hooks";
import type { SurvivalOptions, SurvivalRun } from "./survival-bot";
import type { Funnel } from "./583e-observe";
export async function runJob(options: SurvivalOptions) {
  const hook = installFunnelHooks();
  try {
    const { runSurvival } = await import("./survival-bot");
    const { funnel583e, ...run } = runSurvival(options) as SurvivalRun & { funnel583e?: Funnel };
    return { run, funnel: funnel583e ?? null };
  } finally { hook.deregister(); }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.stdout.write(JSON.stringify(await runJob(JSON.parse(process.argv[2]!))) + "\n");
