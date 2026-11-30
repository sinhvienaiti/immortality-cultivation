/** Remeasure only the unchanged Heaven controls after correcting sub-millisecond rounding. */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evaluateTalismans, key, markdown, type GateReport } from "./survival-gates";
import { trialControlMatrix } from "./survival-four-slot";
import type { SurvivalOptions, SurvivalRun } from "./survival-bot";

const rulesPath = new URL("../../src/content/rules.ts", import.meta.url);
const original = readFileSync(rulesPath, "utf8");
const tableStart = original.indexOf("export const TALISMAN_RULES = {"), tableEnd = original.indexOf("\n} as const;", tableStart);
const originalTable = original.slice(tableStart, tableEnd);
function replaceTable(table: string): void {
  const current = readFileSync(rulesPath, "utf8");
  const start = current.indexOf("export const TALISMAN_RULES = {"), end = current.indexOf("\n} as const;", start);
  writeFileSync(rulesPath, current.slice(0, start) + table + current.slice(end));
}
const configs = JSON.parse(readFileSync(new URL("./600-logs/configurations.json", import.meta.url), "utf8")) as { round: number; slotCooldownPm: Record<number, number>; realmMs: number; randomDropMultiplier: number }[];
function worker(options: SurvivalOptions): Promise<SurvivalRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./survival-bot.ts", import.meta.url)), JSON.stringify(options)], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = ""; child.stdout.on("data", d => { out += d; }); child.stderr.on("data", d => { err += d; });
    child.on("error", reject); child.on("close", code => { if (code) reject(new Error(err)); else { try { resolve(JSON.parse(out)); } catch (error) { reject(error); } } });
  });
}
try {
  for (const round of process.argv.slice(2).map(Number)) {
    const config = configs.find(c => c.round === round)!;
    let table = originalTable.replace(/slotCooldownPm: \{[^}]+\}/, `slotCooldownPm: { 2: ${config.slotCooldownPm[2]}, 3: ${config.slotCooldownPm[3]}, 4: ${config.slotCooldownPm[4]} }`)
      .replace(/realmMs: [0-9_]+,/, `realmMs: ${config.realmMs},`);
    for (const [kind, chance] of [["swarm", 30], ["small", 150], ["medium", 400]] as const)
      table = table.replace(new RegExp(`(${kind}: \\{\\s+chanceBps: )\\d+`), `$1${Math.round(chance * config.randomDropMultiplier)}`);
    replaceTable(table);
    const path = new URL(`./600-logs/round${round}.json`, import.meta.url), report = JSON.parse(readFileSync(path, "utf8")) as GateReport;
    const pending = trialControlMatrix().filter(o => o.trialMode === "always-heaven"), runs: SurvivalRun[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < pending.length) runs.push(await worker(pending[next++]!));
    }));
    const mismatches: string[] = [];
    for (const run of runs) {
      const prior = report.runs.find(r => key(r) === key(run))!;
      for (const field of ["checkpoints", "outcome", "endTick", "damage"] as const)
        if (JSON.stringify(prior[field]) !== JSON.stringify(run[field])) mismatches.push(`${key(run)}:${field}`);
      if (run.trials!.some(t => t.score.speedBps < 12000 || t.score.slips !== 0)) throw new Error("Heaven answer violates 1.2x / zero-slips contract");
    }
    report.runs = [...report.runs.filter(r => r.trialMode !== "always-heaven"), ...runs].sort((a, b) => key(a).localeCompare(key(b), "en"));
    report.gates = evaluateTalismans(report.runs, 20, true);
    report.signature = `${report.signature}-heaven-floor-corrected`;
    writeFileSync(path, JSON.stringify(report, null, 2) + "\n");
    writeFileSync(new URL(`./600-logs/round${round}.md`, import.meta.url), markdown(report));
    console.log(JSON.stringify({ round, remeasured: runs.length, mismatches }));
  }
} finally { replaceTable(originalTable); }
