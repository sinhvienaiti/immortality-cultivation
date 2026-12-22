// xn19: run via ../../.local/bin/heavy.sh --gpu node scripts/capture/restart-soak-boss.mjs --perf
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { closeProcess, createCapture, key, sleep } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/restart-soak-v2");
const url = "http://127.0.0.1:3026/?mode=survival&arena=open&debug=1&q=medium&seed=1&review=0&speech=0";
const timeout = 60000;
const metrics = ["geometries", "textures", "programs", "usedJSHeapSize"];
await mkdir(out, { recursive: true });
await writeFile(join(out, "ABOUT.md"), `purpose: Đo GPU, heap sau GC và Worker qua 10 lần khởi động lại với Taotie và Xiangliu.
made-by: Codex xn19
doc: docs/codex-queue/xn19-report.md
delete-when: Chủ dự án đã duyệt kết quả kiểm tra rò bộ nhớ.
`);
const file = join(out, "soak.json");
const runs = await readFile(file, "utf8").then(JSON.parse, e => {
  if (e.code !== "ENOENT") throw e;
  return [];
});
const run = { started: new Date().toISOString(), url, samples: [], exceptions: [], networkErrors: [], status: "Đang chạy" };
runs.push(run);
async function save() {
  await writeFile(file, JSON.stringify(runs, null, 2) + "\n");
  const lines = ["# Khởi động lại với hai boss", "", "Đo sau khi trận mới sẵn sàng 3 giây và GC hai lần. So sánh chu kỳ 10 với 2, ngưỡng tăng 5%."];
  for (const [i, r] of runs.entries()) {
    lines.push("", `## Lần đo ${i+1} · ${r.status}`, "", `Worker ban đầu ${r.baseline ?? "—"}. Ngoại lệ ${r.exceptions.length}. Lỗi console ${r.samples.at(-1)?.errors.length ?? 0}. ${r.failure ?? ""}`, "",
      "|Chu kỳ|Boss|Geometry|Texture|Program|Heap (MiB)|Worker sống|", "|---:|---|---:|---:|---:|---:|---:|");
    for (const s of r.samples) lines.push(`|${s.cycle}|${s.boss}|${s.geometries}|${s.textures}|${s.programs}|${(s.usedJSHeapSize/1048576).toFixed(2)}|${s.workers}|`);
  }
  await writeFile(join(out, "TABLE.md"), lines.join("\n") + "\n");
}

function installMeter() {
  const meter = window.__soak = { workers: 0, created: 0, errors: [] };
  const report = console.error.bind(console);
  console.error = (...args) => { meter.errors.push(args.map(String).join(" ")); report(...args); };
  window.Worker = class extends Worker {
    #live = true;
    constructor(...args) {
      super(...args);
      meter.workers++;
      meter.created++;
    }
    terminate() {
      super.terminate();
      if (this.#live) { this.#live = false; meter.workers--; }
    }
  };
}

process.env.TMPDIR = "/tmp";
const capture = createCapture({ root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions: run.exceptions, networkErrors: run.networkErrors,
  launch: (cmd, args, opts) => spawn(cmd, [...args, "--use-mock-keychain", "--password-store=basic",
    "--disable-features=DialMediaRouteProvider", "--mute-audio", "--use-angle=metal", "--ignore-gpu-blocklist",
    "--enable-precise-memory-info", "--js-flags=--expose-gc"], opts) });
const evaluate = expression => capture.evaluate(expression, timeout);
async function ready() {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    if (await capture.evaluate("window.__ic?.ready === true", Math.max(1, end - performance.now()))) return;
    await sleep(100);
  }
  throw Error("Quá 60 giây chờ __ic.ready");
}

let vite;
try {
  vite = spawn("pnpm", ["exec", "vite", "--port", "3026", "--strictPort"], { cwd: root, detached: true, stdio: ["ignore","pipe","pipe"] });
  let log = "";
  for (const pipe of [vite.stdout, vite.stderr]) pipe.on("data", data => log += data);
  vite.on("error", e => log += e.message);
  const end = performance.now() + timeout;
  while (!log.includes(new URL(url).origin)) {
    if (vite.exitCode !== null || performance.now() >= end) throw Error("Vite 3026: " + log);
    await sleep(100);
  }
  await capture.start();
  // CDP Network retains blob response bodies across restarts. Keep Runtime exception tracking.
  await capture.send("Network.disable");
  run.networkTracking = false;
  await capture.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${installMeter})()` });
  await capture.send("Page.navigate", { url }, true, timeout);
  // A clean profile with no wpm parameter must pick a pace before the first match exists.
  const boot = await evaluate(`new Promise(resolve => {
    const check = () => {
      if (window.__ic?.state().paceCard) resolve("pace");
      else if (window.__ic?.ready) resolve("ready");
      else setTimeout(check, 100);
    };
    check();
  })`);
  if (boot === "pace") await key(capture.send, "Enter");
  await ready();
  run.gpu = await evaluate("__ic.perf().gpu");
  if (/swiftshader|llvmpipe|software/i.test(run.gpu)) throw Error(run.gpu);
  await sleep(3000);
  run.baseline = await evaluate("__soak.workers");
  for (let cycle = 1; cycle <= 10; cycle++) {
    const boss = cycle <= 5 ? "taotie" : "tuong-lieu";
    await ready();
    if (!await evaluate(`__ic.summonBoss(13.5, "${boss}") && __ic.world().beasts.list.some(b => b.alive && b.species === "${boss}")`))
      throw Error("Không triệu hồi được " + boss);
    await sleep(15000);
    const active = await evaluate("({ ...__ic.memory(), phase: __ic.state().phase, paused: __ic.state().paused, frames: __ic.perf().frames })");
    await evaluate("__ic.restart()");
    await ready();
    await sleep(3000);
    const sample = await evaluate("gc(); gc(); ({...__ic.memory(), usedJSHeapSize: performance.memory.usedJSHeapSize, ...__soak})");
    run.samples.push({ cycle, boss, active, ...sample });
    console.log(cycle, boss, sample.geometries, sample.textures, sample.programs, sample.usedJSHeapSize, sample.workers, sample.errors.length);
    await save();
  }
  const failed = metrics.filter(k => run.samples[9][k] > run.samples[1][k] * 1.05);
  if (run.samples.some(s => s.workers !== run.baseline)) failed.push("Worker");
  if (run.networkErrors.length || run.exceptions.length || run.samples.at(-1).errors.length) failed.push("console");
  if (failed.length) throw Error(failed.join(", "));
  run.status = "PASS";
} catch (e) {
  run.status = "FAIL";
  run.failure = e.message;
  process.exitCode = 1;
  console.error(e);
} finally {
  try { await capture.cleanup(); } finally {
    try { await closeProcess(vite, true); } finally { await save(); }
  }
}
