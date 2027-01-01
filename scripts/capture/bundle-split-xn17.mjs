/** xn17: run from the game root via ../../.local/bin/heavy.sh --gpu node scripts/capture/bundle-split-xn17.mjs */
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { closeProcess, createCapture, key, sleep } from "./lib/capture-core.mjs";

const reviewRoot = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = reviewRoot + "/captures/tu-tien/bundle-xn17";
await mkdir(out, { recursive: true });
await writeFile(out + "/ABOUT.md", "purpose: Đo kích thước chunk và kiểm tra tải trận xn17\nmade-by: Codex\ndoc: docs/codex-queue/xn17-report.md\ndelete-when: Sau khi chủ dự án duyệt xn17\n");
process.env.TMPDIR = "/tmp";
const report = { runs: [], requests: [], exceptions: [], networkErrors: [], consoleErrors: [] };
const requests = new Map();
let scenario;
const cap = createCapture({
  root: process.cwd(), reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions: report.exceptions, networkErrors: report.networkErrors,
  launch(cmd, args, opts) {
    const chrome = spawn(cmd, ["--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--mute-audio", ...args], opts);
    let buffer = "";
    chrome.stdio[4].on("data", data => {
      buffer += data.toString();
      const messages = buffer.split("\0");
      buffer = messages.pop();
      for (const message of messages) {
        if (!message) continue;
        const { method, params: p } = JSON.parse(message);
        if (method === "Runtime.consoleAPICalled" && p.type === "error") report.consoleErrors.push(p.args);
        if (method === "Network.requestWillBeSent" && /\.js(?:\?|$)/.test(p.request.url)) {
          const row = { scenario, url: p.request.url };
          report.requests.push(row);
          requests.set(p.requestId, row);
        }
        const row = requests.get(p?.requestId);
        if (row && method === "Network.responseReceived") row.status = p.response.status;
        if (row && method === "Network.loadingFailed") row.error = p.errorText;
        if (row && method === "Network.loadingFinished") row.finished = true;
      }
    });
    return chrome;
  },
});
const preview = spawn("pnpm", ["exec", "vite", "preview", "--host", "127.0.0.1", "--port", "3024", "--strictPort"], { detached: true, stdio: ["ignore", "pipe", "inherit"] });
let log = "";
preview.stdout.on("data", data => { log += data; });
const { send, evaluate, waitFor } = cap;
const press = code => key(send, code);
try {
  for (let i = 0; i < 150 && !log.includes("127.0.0.1:3024"); i++) {
    if (preview.exitCode !== null) throw Error(log);
    await sleep(100);
  }
  if (!log.includes("127.0.0.1:3024")) throw Error("Preview timeout");
  await cap.start();
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    performance.setResourceTimingBufferSize(3000);
    const timer = setInterval(() => {
      if (window.__ic?.ready) { window.__readyMs = performance.now(); clearInterval(timer); }
    }, 5);` });
  for (scenario of ["balanced", "survival"]) {
    const url = "http://127.0.0.1:3024/?" + (scenario === "survival" ? "mode=survival&arena=open&" : "mode=heart&") + "debug=1&q=medium&seed=1&review=0&speech=0";
    await send("Page.navigate", { url });
    await waitFor(`location.href === "${url}" && window.__ic && (window.__ic.ready || !!document.querySelector('.ic-pace__row'))`, { timeoutMs: 20000 });
    await evaluate(`document.querySelector('.ic-pace__row[data-wpm="35"]')?.click()`);
    await waitFor("window.__readyMs > 0", { timeoutMs: 20000 });
    const run = await evaluate(`({ readyMs: window.__readyMs, preset: __ic.state().preset, boss: __ic.world().stage.boss,
      js: performance.getEntriesByType("resource").filter(r => r.name.endsWith(".js")).map(r => ({ file: r.name.split("/").pop(), end: r.responseEnd })) })`);
    report.runs.push({ scenario, ...run });
    console.log(scenario, run.preset, run.boss, run.readyMs, run.js.find(r => r.file.startsWith("boss-model-")));
    await press("Shift");
    if (scenario === "balanced") {
      await press("Escape");
      await waitFor("!!document.querySelector('.ic-menu-veil:not([hidden]) .is-cursor')");
      await press("ArrowUp");
      await press("Enter");
      await press("Enter");
      await waitFor("!!document.querySelector('.ic-results:not([hidden])')?.getClientRects().length", { timeoutMs: 10000 });
      report.resultsVisible = true;
    } else {
      await press("Enter");
      await waitFor("__ic.state().phase === 'wave' && !__ic.state().paused", { timeoutMs: 15000 });
      await sleep(20000);
      report.endPhase = await evaluate("__ic.state().phase");
    }
  }
  if (report.runs[0].preset !== "balanced" || !report.runs[1].js.some(j => j.file.startsWith("taotie-boss-") && j.end > 0 && j.end < report.runs[1].readyMs) ||
      report.runs.some(r => !r.js.some(j => j.file.startsWith("boss-model-") && j.end > 0 && j.end < r.readyMs)) ||
      report.requests.some(r => !r.finished || r.error || r.status >= 400) ||
      report.exceptions.length || report.consoleErrors.length || report.networkErrors.length) throw Error("Check browser.json");
} catch (error) {
  report.error = error.message;
  throw error;
} finally {
  await writeFile(out + "/browser.json", JSON.stringify(report, null, 2) + "\n");
  const profile = cap.profile;
  try {
    await cap.cleanup();
  } catch (error) {
    if (error.code !== "ENOTEMPTY" || !profile) throw error;
    await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  } finally { await closeProcess(preview, true); }
  console.log(report.requests.length, "JS requests", report.exceptions.length, "exceptions", report.consoleErrors.length, "console errors", report.networkErrors);
}
