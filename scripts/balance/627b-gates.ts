/** Phiếu 627b: one durable open matrix before/after; legacy/fan controls after. */
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { matrix, talismanMatrix, evaluate, evaluateTalismans, key, fanGateMarkdown, median } from "./survival-gates";
import { trialControlMatrix } from "./survival-four-slot";
import { OPEN_ARENA_TUNING } from "../../src/content/rules";
import { survivalHeader, type SurvivalOptions, type SurvivalRun } from "./survival-bot";
const phase = process.argv[2];
const ticket641 = /^641-[1-3]$/.test(phase ?? "");
const final641 = "../../docs/codex-queue/641-gates.json";
if (ticket641 && existsSync(final641)) throw new Error("Đã có 641-gates.json: từ chối đo lại");
if (ticket641 && !process.argv.includes("--out-ticket=641")) throw new Error("641 cần --out-ticket=641");
if (phase !== "before" && phase !== "after" && !ticket641) throw new Error("Chọn before, after hoặc 641-1|641-2|641-3");
const stem = ticket641 ? phase : `627b-${phase}`;
const path = `scripts/balance/${stem}.json`;
const candidates = [
  ...matrix().map(o => ({ ...o, arena: "open" as const, measureArena: true })),
  ...[...talismanMatrix(), ...trialControlMatrix()].map(o => ({ ...o, arena: "open" as const })),
  ...((phase === "after" || ticket641) ? matrix().flatMap(o => [{ ...o, measureArena: true }, { ...o, arena: "fan" as const, measureArena: true }]) : []),
];
const options = [...new Map(candidates.map(o => [key(o), o])).values()];
const signature = createHash("sha256").update(JSON.stringify({ options, header: options.map(survivalHeader) })).digest("hex");
const report = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as { signature: string; runs: SurvivalRun[]; complete: boolean } : { signature, runs: [] as SurvivalRun[], complete: false };
if (report.signature !== signature) throw new Error("Nguồn đổi: không trộn hai cấu hình trong một lượt");
if (report.complete) throw new Error("Đã đo xong: không chạy thêm lượt");
const done = new Set(report.runs.map(key)), pending = options.filter(o => !done.has(key(o)));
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
    report.runs.push(await worker(o));
    if (report.runs.length % 20 === 0) { save(); console.log(`${phase}: ${report.runs.length}/${options.length}`); }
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
const reference = ticket641 ? JSON.parse(readFileSync("scripts/balance/627b-after.json", "utf8")) as { runs: SurvivalRun[] } : null;
const controlMismatches: string[] = [];
if (reference) for (const r of report.runs.filter(r => r.skillMode !== "talisman")) {
  const expected = reference.runs.find(e => key(e) === key(r));
  const stable = ({ timing, ...rest }: SurvivalRun) => rest;
  if (!expected || JSON.stringify(stable(r)) !== JSON.stringify(stable(expected))) controlMismatches.push(key(r));
}
const summary = { phase, ...(ticket641 ? { ticket: 641, tuning: OPEN_ARENA_TUNING } : {}), signature, matches: report.runs.length, elapsedSeconds: (performance.now() - started) / 1000,
  slots: evaluate(open), talisman: evaluateTalismans(talisman, 20, true, true, false, false, true, false, ticket641),
  arena: { medianArrivalSeconds: median(metrics.flatMap(m => m.arrivalTicks))! / 60,
    spawned: metrics.reduce((n,m) => n+m.spawned,0), arrived: metrics.reduce((n,m) => n+m.arrived,0),
    edges: Object.fromEntries((["top", "left", "right"] as const).map(e => [e, metrics.reduce((n,m) => n+(m.edges?.[e]??0),0)])) },
  legacyMatches: old.length, mismatches, fanMatches: fan.length, fanMismatches, controlMismatches,
  talismanOpen: { rulesHash: header.rulesHash, headerSha256: createHash("sha256").update(JSON.stringify(header)).digest("hex") } };
writeFileSync(`scripts/balance/${stem}-summary.json`, JSON.stringify(summary,null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
if (mismatches.length || fanMismatches.length || controlMismatches.length) process.exitCode = 1;
