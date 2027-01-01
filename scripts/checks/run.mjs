import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { relative, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { stripVTControlCharacters } from "node:util";
import { parseCLI } from "vitest/node";

// heavy.sh holds h/cpu-hold.<pid> until its child exits. Walk through pnpm
// and shell parents too. A second reservation can deadlock the FIFO queue.
function insideHeavy() {
  const root = process.env.HEAVY_ROOT || "/tmp/tg-heavy";
  for (let pid = process.ppid; pid > 1;) {
    if (existsSync(resolve(root, "h", "cpu-hold." + pid))) return true;
    pid = Number(execFileSync("ps", ["-p", String(pid), "-o", "ppid="], { encoding: "utf8" }));
  }
  return false;
}

const heavy = resolve("../../.local/bin/heavy.sh");
const prefix = existsSync(heavy) && !insideHeavy() ? [heavy, "--cores=2"] : [];
const args = process.argv.slice(2);
const testsOnly = args[0] === "--tests";
if (testsOnly) args.shift();
let child, interrupted = false;
function interrupt() {
  interrupted = true;
  if (child?.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }
}
// A stopped process can resume with all its timeouts expired. Discard that run.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGCONT", "SIGTSTP"]) process.on(signal, interrupt);

async function run(command, group, report) {
  const cmd = [...prefix, ...command];
  const start = performance.now();
  child = spawn(cmd[0], cmd.slice(1), {
    detached: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, IC_TEST_GROUP: group, IC_CHECK_REPORT: report },
  });
  let log = "";
  const capture = chunk => { log += chunk; };
  for (const stream of ["stdout", "stderr"]) {
    child[stream].setEncoding("utf8").on("data", capture);
    if (group !== "tsc" && (!report || options.reporter)) child[stream].pipe(process[stream], { end: false });
  }
  const code = await new Promise(done => {
    child.on("error", e => capture(e.message));
    child.on("close", (rc, signal) => {
      if (signal || [129, 130, 137, 143].includes(rc)) interrupted = true;
      done(rc);
    });
  });
  child = undefined;
  return { code, log, seconds: ((performance.now() - start) / 1000).toFixed(1) };
}

// Let Vitest distinguish positional filters from option values (e.g. -t).
const { filter, options } = parseCLI(["vitest", "run", ...args]);
const vitest = ["node_modules/.bin/vitest", "run"];
if (options.maxWorkers == null) vitest.push("--maxWorkers=2");

if (filter.length) {
  const perf = filter.filter(arg => /\.perf\.ts(:\d+)?$/.test(arg));
  const rules = filter.filter(arg => !perf.includes(arg));
  for (const group of ["rules", "perf"]) {
    const selected = group === "perf" ? perf : rules;
    if (!selected.length) continue;
    const result = await run([...vitest, ...args.filter(arg => !filter.includes(arg) || selected.includes(arg))], group);
    if (interrupted) {
      console.error("bị tạm dừng, chạy lại");
      process.exitCode = 130;
      break;
    }
    if (result.code !== 0) process.exitCode = result.code ?? 1;
  }
} else {
  const phases = [];
  if (!testsOnly) phases.push(["tsc", ["node_modules/.bin/tsc", "--noEmit", "--pretty", "false"]]);
  const checks = [...vitest, "--reporter=./scripts/checks/report.mjs", ...args];
  if (options.shard) phases.push(["Mảnh " + options.shard, checks]);
  else for (let i = 1; i <= 4; i++) phases.push([`Mảnh ${i}`, [...checks, `--shard=${i}/4`]]);
  phases.push(["perf", checks]);
  const dir = mkdtempSync(".checks-");
  const failures = [], lines = [];
  let passed = 0, skipped = 0;
  const reason = text => stripVTControlCharacters(text || "").split("\n")
    .map(s => s.trim()).find(s => s && !/^(heavy\.sh:|JSON report written)/.test(s)) || "thiếu kết quả";
  try {
    for (const [label, cmd] of phases) {
      if (interrupted) break;
      const tsc = label === "tsc", group = label === "perf" ? "perf" : "rules";
      const json = tsc ? undefined : resolve(dir, group + lines.length + ".json");
      const { code, log, seconds } = await run(cmd, tsc ? "tsc" : group, json);
      if (interrupted) break;
      let data;
      if (json && existsSync(json)) {
        try { data = JSON.parse(readFileSync(json, "utf8")); } catch { /* incomplete run */ }
      }
      // A killed worker leaves Vitest's pending rows incomplete. Preserve
      // the actual failure (including collection or hook hangs) in the summary.
      if (json && existsSync(json + ".limits")) {
        for (const message of readFileSync(json + ".limits", "utf8").trim().split("\n")) {
          const path = message.split(" ")[1];
          failures.push([label, message, "pnpm test " + path]);
        }
        lines.push(`${label} · lỗi · ${seconds} s`);
        continue;
      }
      if (data?.incomplete || (!tsc && code === 0 && !data)) {
        interrupted = true;
        break;
      }
      const before = failures.length;
      if (data) {
        passed += data.passed;
        skipped += data.skipped;
        for (const [name, message] of data.failures) {
          const path = name && relative(process.cwd(), name);
          failures.push([path || label, reason(message), path ? "pnpm test " + path : "scripts/checks/all.sh"]);
        }
      }
      const empty = data && data.passed + data.skipped === 0 && !options.passWithNoTests;
      if (before === failures.length && (code !== 0 || empty || (!tsc && data?.reason !== "passed"))) {
        failures.push([label, reason(log), tsc ? "pnpm exec tsc --noEmit" : "scripts/checks/all.sh"]);
      }
      lines.push(`${label} · ${before === failures.length ? "đạt" : "lỗi"} · ${seconds} s`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (interrupted) {
    console.error("bị tạm dừng, chạy lại · scripts/checks/all.sh");
    process.exitCode = 130;
  } else {
    lines.push(`${passed} bài đạt · ${skipped} tắt sẵn · ${failures.length} lỗi`);
    lines.push(failures.map(([path, why]) => path + " — " + why).join(" | ") || "Không có tệp hỏng");
    lines.push([...new Set(failures.map(([, , cmd]) => cmd))].join(" ; ") || "Không cần chạy lại");
    lines.push(failures.length ? "Kiểm tra thất bại" : "Kiểm tra hoàn tất");
    console.log(lines.join("\n"));
    process.exitCode = failures.length ? 1 : 0;
  }
}
