/** Phiếu 647: ma trận trước/sau riêng; đối chứng sân cũ/quạt không đổi. */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { matrix, talismanMatrix, evaluate, evaluateTalismans, key, fanGateMarkdown, median } from "./survival-gates";
import { trialControlMatrix } from "./survival-four-slot";
import { OPEN_ARENA_TUNING } from "../../src/content/rules";
import { survivalHeader, type SurvivalOptions, type SurvivalRun } from "./survival-bot";
const phase = process.argv[2];
if (phase !== "before" && phase !== "after") throw new Error("Chọn before hoặc after");
const stem = `647-${phase}`;
const path = `scripts/balance/${stem}.json`;
const candidates = [
  ...matrix().map(o => ({ ...o, arena: "open" as const, measureArena: true })),
  ...[...talismanMatrix(), ...trialControlMatrix()].map(o => ({ ...o, arena: "open" as const })),
  ...((phase === "after") ? matrix().flatMap(o => [{ ...o, measureArena: true }, { ...o, arena: "fan" as const, measureArena: true }]) : []),
];
const options = [...new Map(candidates.map(o => [key(o), o])).values()];
const signature = createHash("sha256").update(JSON.stringify({ options, header: options.map(survivalHeader) })).digest("hex");
interface Failure { options: SurvivalOptions; error: string }
const report = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as { signature: string; runs: SurvivalRun[]; complete: boolean; failures?: Failure[] } : { signature, runs: [] as SurvivalRun[], complete: false, failures: [] as Failure[] };
if (report.signature !== signature) throw new Error("Nguồn đổi: không trộn hai cấu hình trong một lượt");
if (report.complete) throw new Error("Đã đo xong: không chạy thêm lượt");
const done = new Set(report.runs.map(key)), pending = options.filter(o => !done.has(key(o)));
// Retry prior failures on a resumed run; retain every failure of this attempt.
report.failures = [];
const failures = report.failures;
const save = () => writeFileSync(path, JSON.stringify(report) + "\n");
const started = performance.now();
function worker(o: SurvivalOptions): Promise<SurvivalRun> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/balance/survival-bot.ts", JSON.stringify(o)], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", b => { stdout += b; }); child.stderr.on("data", b => { stderr += b; });
    child.on("error", reject); child.on("close", code => { if (code) reject(new Error(stderr)); else { try { resolve(JSON.parse(stdout)); } catch (e) { reject(e); } } });
  });
}
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < pending.length) {
    const o = pending[next++]!;
    try { report.runs.push(await worker(o)); }
    catch (error) { failures.push({ options: o, error: error instanceof Error ? error.message : String(error) }); }
    const attempted = report.runs.length + failures.length;
    if (attempted % 20 === 0) { save(); console.log(`${phase}: ${attempted}/${options.length}; hoàn thành ${report.runs.length}, lỗi ${failures.length}`); }
  }
}));
report.complete = report.runs.length === options.length; save();
const open = report.runs.filter(r => r.arena === "open" && r.skillMode !== "talisman");
const talisman = report.runs.filter(r => r.skillMode === "talisman");
const old = report.runs.filter(r => !r.arena), fan = report.runs.filter(r => r.arena === "fan");
const baseline = JSON.parse(readFileSync("../../docs/codex-queue/578-baseline-slots.json", "utf8")) as { runs: SurvivalRun[] };
const mismatches: string[] = [];
for (const r of old) {
  const expected = baseline.runs.find(e => key(e) === key(r));
  for (const field of ["seed", "checkpoints", "outcome", "endTick", "damage"] as const) if (JSON.stringify(r[field]) !== JSON.stringify(expected?.[field])) mismatches.push(`${key(r)}:${field}`);
}
const fanPrior = readFileSync("../../docs/codex-queue/602-gates.md", "utf8");
const fanMismatches = fan.length ? fanGateMarkdown(old, fan, [], [], 4, 0).split("\n").filter(l => /^\| (CB|Tới|Thú)/.test(l) && !fanPrior.split("\n").includes(l)) : [];
const metrics = open.map(r => r.arenaMetrics!);
const header = survivalHeader({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skillMode: "talisman" });
const arrival = median(metrics.flatMap(m => m.arrivalTicks));
const summary = { phase, ticket: 647, tuning: OPEN_ARENA_TUNING, signature, matches: report.runs.length, expected: options.length,
  attempted: report.runs.length + failures.length, complete: report.complete, failures,
  elapsedSeconds: (performance.now() - started) / 1000,
  slots: evaluate(open), talisman: evaluateTalismans(talisman, 20, true, true, false, false, true, false, true),
  arena: { medianArrivalSeconds: arrival === null ? null : arrival / 60,
    spawned: metrics.reduce((n,m) => n+m.spawned,0), arrived: metrics.reduce((n,m) => n+m.arrived,0),
    edges: Object.fromEntries((["top", "left", "right"] as const).map(e => [e, metrics.reduce((n,m) => n+(m.edges?.[e]??0),0)])) },
  legacyMatches: old.length, mismatches, fanMatches: fan.length, fanMismatches,
  talismanOpen: { rulesHash: header.rulesHash, headerSha256: createHash("sha256").update(JSON.stringify(header)).digest("hex") } };
writeFileSync(`scripts/balance/${stem}-summary.json`, JSON.stringify(summary,null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if (failures.length || mismatches.length || fanMismatches.length) process.exitCode = 1;
