/** 599: read-only baseline comparison and twenty-seed smoke; never rewrites fixtures. */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { matrix, key, median } from "./survival-gates";
import { runSurvival, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

async function slots() {
  const baseline = JSON.parse(readFileSync(new URL("../../../../docs/codex-queue/578-baseline-slots.json", import.meta.url), "utf8")) as { runs: SurvivalRun[] };
  const jobs = matrix(); let next = 0, compared = 0; const failures: string[] = [];
  async function worker() {
    while (next < jobs.length) {
      const options = jobs[next++]!;
      const run = await new Promise<SurvivalRun>((resolve, reject) => {
        const child = spawn(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./survival-bot.ts", import.meta.url)), JSON.stringify(options)], { stdio: ["ignore", "pipe", "pipe"] });
        let out = "", err = ""; child.stdout.on("data", d => { out += d; }); child.stderr.on("data", d => { err += d; });
        child.on("error", reject); child.on("close", code => { if (code) reject(new Error(err)); else { try { resolve(JSON.parse(out)); } catch (error) { reject(error); } } });
      });
      const expected = baseline.runs.find(r => key(r) === key(options));
      for (const field of ["seed", "checkpoints", "outcome", "endTick", "damage"] as const)
        if (JSON.stringify(run[field]) !== JSON.stringify(expected?.[field])) failures.push(`${key(options)}:${field}`);
      compared++;
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(JSON.stringify({ compared, failures })); if (failures.length || compared !== 200) process.exitCode = 1;
}
function smoke() {
  const rows = Array.from({ length: 20 }, (_, index) => {
    const opened: Partial<Record<3 | 4, number>> = {};
    const options: SurvivalOptions = { seed: index + 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman" };
    const run = runSurvival(options, world => {
      for (const slot of [3, 4] as const) if (world.talismans!.slotState[0]![slot]!.unlocked && opened[slot] === undefined) opened[slot] = world.tick;
      return false;
    });
    return { seed: options.seed, through3: run.endedThrough >= 3, endTick: run.endTick, outcome: run.outcome, opened };
  });
  const survivalPct = rows.filter(r => r.through3).length * 5;
  console.log(JSON.stringify({ survivalPct, pass: survivalPct >= 80, medianOpenSeconds: Object.fromEntries(([3, 4] as const).map(slot => [slot, { reached: rows.filter(r => r.opened[slot] !== undefined).length,
    seconds: median(rows.flatMap(r => r.opened[slot] === undefined ? [] : [r.opened[slot]! / 60])),
    allSeedsSeconds: median(rows.map(r => r.opened[slot] === undefined ? Infinity : r.opened[slot]! / 60)) }])), rows }));
  if (survivalPct < 80) process.exitCode = 1;
}
if (process.argv.includes("--smoke")) smoke(); else await slots();
