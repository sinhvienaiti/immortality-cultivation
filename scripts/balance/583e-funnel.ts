/** Re-run every gate identity through read-only hooks and compare the entire run. */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { gateSignature, key, matrix, talismanMatrix, type GateReport } from "./survival-gates";
import type { SurvivalOptions, SurvivalRun } from "./survival-bot";
import type { Funnel } from "./583e-observe";

interface Measured { options: SurvivalOptions; sameRun: boolean; mismatches: string[]; funnel: Funnel | null }
interface Report { signature: string; complete: boolean; elapsedSeconds: number; runs: Measured[]; failures: { key: string; error: string }[] }
const path = new URL("./583e-logs/funnel.json", import.meta.url);
const worker = fileURLToPath(new URL("./583e-worker.ts", import.meta.url));
function measure(options: SurvivalOptions): Promise<{ run: SurvivalRun; funnel: Funnel | null }> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ["--import", "tsx", worker, JSON.stringify(options)], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", v => out += v); p.stderr.on("data", v => err += v); p.once("error", reject);
    p.once("close", code => { if (code !== 0) return reject(new Error(err)); try { resolve(JSON.parse(out)); } catch (e) { reject(e); } });
  });
}
async function main() {
  const gates = JSON.parse(await readFile(new URL("../../../../docs/codex-queue/583e-gates.json", import.meta.url), "utf8")) as GateReport;
  const talismans = talismanMatrix(), slots = matrix();
  const sourceSignature = async () => {
    const a = await gateSignature(talismans, true), b = await gateSignature(slots);
    if (a !== gates.signature || b !== gates.slots?.signature) throw new Error("583e: nguồn đổi sau lượt cổng; chạy lại cổng trước khi đo");
    const hash = createHash("sha256").update(a).update(b);
    for (const name of ["583e-funnel.ts", "583e-worker.ts", "583e-hooks.ts", "583e-observe.ts", "583b-hooks.ts"])
      hash.update(await readFile(new URL(`./${name}`, import.meta.url)));
    return hash.digest("hex");
  };
  if (!gates.complete || !gates.slots?.complete || gates.runs.length !== 240 || gates.slots.runs.length !== 200) throw new Error("583e: cần đủ cổng 240/200 trước khi đo");
  const signature = await sourceSignature();
  let prior: Report | undefined;
  try { prior = JSON.parse(await readFile(path, "utf8")); } catch { /* first measurement */ }
  const report: Report = prior?.signature === signature ? { ...prior, complete: false, failures: [] }
    : { signature, complete: false, elapsedSeconds: 0, runs: [], failures: [] };
  const started = performance.now(), priorSeconds = report.elapsedSeconds;
  const identity = (o: SurvivalOptions) => `${o.skillMode ?? "slots"}:${key(o)}`;
  const done = new Set(report.runs.map(r => identity(r.options)));
  const tasks = [...talismans, ...slots].filter(o => !done.has(identity(o)));
  let next = 0, saves = Promise.resolve();
  const save = () => {
    report.elapsedSeconds = priorSeconds + (performance.now() - started) / 1000;
    report.runs.sort((a, b) => identity(a.options).localeCompare(identity(b.options), "en"));
    const body = JSON.stringify(report, null, 2) + "\n";
    saves = saves.then(async () => {
      const tmp = new URL(`./583e-logs/.funnel.${process.pid}.tmp`, import.meta.url);
      await writeFile(tmp, body); await rename(tmp, path);
    });
    return saves;
  };
  await save();
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < tasks.length) {
      const options = tasks[next++]!;
      try {
        const measured = await measure(options);
        const expected = (options.skillMode === "talisman" ? gates.runs : gates.slots!.runs).find(r => key(r) === key(options));
        if (!expected) throw new Error("missing plain run");
        const mismatches = Object.keys(expected).filter(k => !isDeepStrictEqual(measured.run[k as keyof SurvivalRun], expected[k as keyof SurvivalRun]));
        if (!isDeepStrictEqual(Object.keys(measured.run).sort(), Object.keys(expected).sort())) mismatches.push("keys");
        const f = measured.funnel;
        if (f && f.strikes.reduce((n, s) => n + s.crowdKills, 0) !== expected.talismanCrowdKills) mismatches.push("funnelCrowdKills");
        if (f && f.casts.length > expected.fires!) mismatches.push("funnelAttackCasts");
        if (f && f.trialOpens.length !== expected.grades!.length) mismatches.push("funnelTrialOpens");
        if ((options.skillMode === "talisman") !== (f !== null)) mismatches.push("funnelMode");
        report.runs.push({ options, sameRun: mismatches.length === 0, mismatches, funnel: f });
      } catch (error) { report.failures.push({ key: identity(options), error: String(error) }); }
      await save();
      if ((report.runs.length + report.failures.length) % 20 === 0) process.stdout.write(`Móc: ${report.runs.length}/440; lỗi ${report.failures.length}\n`);
    }
  }));
  if (await sourceSignature() !== signature) throw new Error("583e: nguồn đổi trong khi đo");
  report.complete = report.runs.length === 440 && report.failures.length === 0 && report.runs.every(r => r.sameRun);
  await save();
  process.stdout.write(`Móc ${report.complete ? "ĐẠT" : "TRƯỢT"}: ${report.runs.filter(r => r.sameRun && r.options.skillMode === "talisman").length}/240 phù; ${report.runs.filter(r => r.sameRun && r.options.skillMode !== "talisman").length}/200 ô; ${report.elapsedSeconds.toFixed(2)} s\n`);
  if (!report.complete) process.exitCode = 1;
}
await main();
