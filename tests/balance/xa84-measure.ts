/** xa84: xa53 matrix with read-only per-wave counts; no production scripts are changed. */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { survivalHeader, type SurvivalOptions, type SurvivalRun } from "../../scripts/balance/survival-bot";

const label = process.argv[2];
if (!label || !/^[a-z0-9-]+$/.test(label)) throw new Error("Chọn tên lượt đo");
const seeds = Number(process.env.SEEDS ?? 20), pilot = process.env.PILOT === "1";
if (!Number.isInteger(seeds) || seeds < 20) throw new Error("SEEDS: ít nhất 20");
const out = "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-05/tu-tien/final-wave-50/";
const options: SurvivalOptions[] = [];
for (const skillMode of ["slots", "talisman"] as const) {
  for (const preset of ["balanced", "challenge"] as const) {
    for (const bot of preset === "challenge" ? ["no-type"] as const : pilot ? ["standard"] as const : ["novice", "standard", "fast", "no-type"] as const) {
      for (const policy of process.env.FULL === "1" && bot !== "no-type" ? ["stand", "mobile"] as const : [bot === "no-type" ? "no-type" : "stand"] as const) {
        for (let seed = 1; seed <= seeds; seed++) options.push({ seed, preset, bot, policy, arena: "open", measureArena: true,
          ...(skillMode === "slots" ? { slot4: "frost-lance" } : { skillMode, botAsHuman: true }) });
      }
    }
  }
}
const root = fileURLToPath(new URL("../../", import.meta.url));
const fingerprint = createHash("sha256").update(JSON.stringify(options.map(survivalHeader)));
for (const folder of ["src", "scripts/balance"]) {
  const files = readdirSync(root + folder, { recursive: true }).map(String).filter(path => path.endsWith(".ts")).sort();
  for (const path of files) fingerprint.update(folder + "/" + path).update(readFileSync(root + folder + "/" + path));
}
const signature = fingerprint.digest("hex");
interface Row { job: SurvivalOptions; run: SurvivalRun; flow: { p: number; i: number; o: number; s: number; n: number } }
interface Report { signature: string; complete: boolean; rows: Row[]; failures: { job: SurvivalOptions; error: string }[] }
const path = out + "balance-" + label + ".json";
const report: Report = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as Report : { signature, complete: false, rows: [], failures: [] };
if (report.signature !== signature) throw new Error("Luật đổi: dùng tên lượt mới, không trộn cấu hình");
const done = new Set(report.rows.map(row => JSON.stringify(row.job)));
const pending = options.filter(job => !done.has(JSON.stringify(job)));
report.failures = [];
const save = (): void => { writeFileSync(path, JSON.stringify(report) + "\n"); };
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < pending.length) {
    const job = pending[next++]!;
    try {
      const row = await new Promise<Omit<Row, "job">>((resolve, reject) => {
        const child = spawn(process.execPath, ["--import", "tsx", "tests/balance/xa84-worker.ts", JSON.stringify({ boss: null, options: job })], { stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "", stderr = "";
        child.stdout.on("data", b => { stdout += b; }); child.stderr.on("data", b => { stderr += b; });
        child.on("error", reject); child.on("close", code => {
          if (code) reject(new Error(stderr));
          else { try { resolve(JSON.parse(stdout) as Omit<Row, "job">); } catch (error) { reject(error); } }
        });
      });
      report.rows.push({ ...row, job });
    } catch (error) { report.failures.push({ job, error: String(error) }); }
    save(); console.log(`${label}: ${report.rows.length}/${options.length}; lỗi ${report.failures.length}`);
  }
}));
report.complete = report.rows.length === options.length && report.failures.length === 0; save();
const groups = new Map<string, Row[]>();
for (const row of report.rows) {
  const key = [row.job.skillMode ?? "slots", row.job.preset, row.job.bot, row.job.policy].join(":");
  const group = groups.get(key) ?? []; group.push(row); groups.set(key, group);
}
const mean = (values: number[]): number => values.reduce((sum, n) => sum + n, 0) / values.length;
const median = (values: number[]): number => { values.sort((a, b) => a - b); const m = values.length >> 1; return values.length % 2 ? values[m]! : (values[m - 1]! + values[m]!) / 2; };
const summary = [...groups].map(([key, rows]) => {
  const runs = rows.map(row => row.run), preset = rows[0]!.job.preset;
  const winPct = runs.filter(run => run.outcome === "victory").length * 100 / runs.length;
  const timeouts = runs.filter(run => run.outcome === "timeout").length;
  const hpPct = median(runs.map(run => run.hp * 100 / run.hpMax));
  const p = mean(rows.map(row => row.flow.p / 10)), i = mean(rows.map(row => row.flow.i / 10)), o = mean(rows.map(row => row.flow.o / 10));
  const bands = preset === "balanced" ? { win: [75, 90], s: [35, 65], p: [15, 35], i: 10, o: 8 }
    : preset === "challenge" ? { win: [50, 75], s: [15, 45], p: [30, 50], i: 5, o: 15 }
    : { win: [92, 100], s: [70, 100], p: [5, 15], i: 20, o: 3 };
  const between = (v: number, band: number[]): boolean => v >= band[0]! && v <= band[1]!;
  return { key, seeds: runs.length, winPct, timeouts, hpPct, pressurePct: p, idlePct: i, overloadPct: o,
    maxLive: Math.max(...runs.map(run => run.stats.maxLive)), endSeconds: { min: Math.min(...runs.map(run => run.endTick / 60)), max: Math.max(...runs.map(run => run.endTick / 60)) }, endWaves: [...new Set(runs.map(run => run.endWave))], cb1: runs.every(run => run.outcome === "defeat" && run.endWave <= 3), bands,
    gates: { complete: report.complete && runs.length === seeds && timeouts === 0,
      win: between(winPct, bands.win), safety: timeouts === 0 && between(hpPct, bands.s),
      pressureDiagnostic: between(p, bands.p), idle: i <= bands.i, overloadLowerBound: o <= bands.o } };
});
writeFileSync(out + "balance-" + label + "-summary.json", JSON.stringify({ signature, complete: report.complete, summary,
  note: "Dải BALANCE.md §3; P và O dùng observer xa45, có giới hạn ghi trong ABOUT.md; không thay nghiệm thu người thật B9." }, null, 2) + "\n");
if (!report.complete) process.exitCode = 1;
