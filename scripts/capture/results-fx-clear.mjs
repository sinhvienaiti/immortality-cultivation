/** xa116: one isolated silent browser; JSON-line CDP commands on stdin. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
const out = process.env.RESULTS_FX_OUT ?? "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-08/tu-tien/results-fx-clear";
const native = true;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = await mkdtemp("/tmp/prof-xa116-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-gpu-blocklist", "--use-angle=metal",
  ...(!native ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []), "--autoplay-policy=no-user-gesture-required",
  "--window-size=1280,720", `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let serial = 0, session, buffer = "", errors = "";
const pending = new Map(), listeners = new Map(), exceptions = [], networkErrors = [], warnings = [];
chrome.stderr.on("data", d => { errors = (errors + d).slice(-3000); });
chrome.on("exit", (code, signal) => { for (const done of pending.values()) done({error:{message:`Chrome exited: ${code ?? signal} ${errors}`}}); pending.clear(); });
const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
  if (chrome.exitCode !== null || chrome.signalCode !== null) return reject(Error(`Chrome exited: ${chrome.exitCode ?? chrome.signalCode} ${errors}`));
  const id = ++serial, timeout = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method} ${errors}`)); }, 60000);
  pending.set(id, m => { clearTimeout(timeout); m.error ? reject(Error(`${method}: ${m.error.message}`)) : resolve(m.result); });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(!browser && session ? { sessionId: session } : {}) }) + "\0");
});
chrome.stdio[4].on("data", d => {
  buffer += d.toString(); let at;
  while ((at = buffer.indexOf("\0")) >= 0) {
    const raw = buffer.slice(0, at); buffer = buffer.slice(at + 1); if (!raw) continue;
    const m = JSON.parse(raw);
    if (m.id) { const done = pending.get(m.id); pending.delete(m.id); done?.(m); }
    else {
      listeners.get(m.method)?.(m.params);
      if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails);
      if (m.method === "Runtime.consoleAPICalled" && ["warning","error"].includes(m.params.type) && warnings.length < 40) warnings.push(m.params.args.map(a=>a.value??a.description??"").join(" ").slice(0,1000));
      if (m.method === "Network.responseReceived" && m.params.response.status >= 400) networkErrors.push(`${m.params.response.status} ${m.params.response.url}`);
    }
  }
});
const evaluate = async expression => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
};
if (process.env.CONTROL === "1") globalThis.__perfControl = { send, evaluate, setSession: value => { session = value; } };
const wait = async expression => {
  for (let i = 0; i < 120; i++) { const r = await evaluate(expression); if (r) return r; await sleep(500); }
  throw Error(`Wait failed: ${expression}`);
};


const input = process.env.XA144_AUTO === "1" ? {
  async *[Symbol.asyncIterator]() {
    yield JSON.stringify({ method: "Page.navigate", params: { url: "http://127.0.0.1:3198/?mode=heart&debug=1&q=medium&wpm=60&seed=116&review=0&speech=0" } });
    yield JSON.stringify({ measureXa144: true });
    yield JSON.stringify({ close: true });
  },
  close() {},
} : createInterface({ input: process.stdin });
try {
  const target = await send("Target.createTarget", { url: "about:blank" }, true);
  session = (await send("Target.attachToTarget", { targetId: target.targetId, flatten: true }, true)).sessionId;
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width:1280, height:720, deviceScaleFactor:1, mobile:false });
  await send("Emulation.setFocusEmulationEnabled", { enabled:true });
  console.log("READY");
  for await (const line of input) {
    if (!line.trim()) continue;
    try {
      const cmd = JSON.parse(line);
      if (cmd.close) break;
      let result;
      if (cmd.measureXa145) {
        const fixture = JSON.parse(await readFile("/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-08/tu-tien/results-fx-clear/xa127-fixture.json", "utf8"));
        await wait("window.__ic?.ready");
        await evaluate(fixture.source);
        const rows = [];
        for (const cast of [false, false, false, true, true, true]) {
          const index = rows.filter(row => row.cast === cast).length + 1;
          await evaluate(`setupCase(${cast})`);
          const prefix = cast ? `xa145-results-${index}` : `results-clean-${index}`;
          const shot = await send("Page.captureScreenshot", { format: "png" });
          await writeFile(join(out, prefix + (cast ? "-0500ms" : "") + ".png"), Buffer.from(shot.data, "base64"));
          const sand = await evaluate(`(() => {
            const row = [...document.querySelectorAll(".ic-results__line")].find(row => row.textContent.includes("Spirit Sand"));
            const cell = row?.querySelector("b"), rect = cell?.getBoundingClientRect();
            return rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height, text: cell.textContent } : null;
          })()`);
          await wait("runs.at(-1).two");
          if (cast) {
            const two = await send("Page.captureScreenshot", { format: "png" });
            await writeFile(join(out, prefix + "-2000ms.png"), Buffer.from(two.data, "base64"));
          }
          const row = { cast, index, ...await evaluate("runs.at(-1)"), spiritSandCell: sand };
          rows.push(row);
          await writeFile(join(out, "xa145-runs.json"), JSON.stringify(rows, null, 2));
          await writeFile(join(out, "pool-counts.json"), JSON.stringify({ ticket: "xa145", runs: rows.filter(r => r.cast), clean: rows.filter(r => !r.cast) }, null, 2));
          await writeFile(join(out, "replays.json"), JSON.stringify({ ticket: "xa145", idle: rows.filter(r => !r.cast).map(r => r.drawTwo), runs: rows.filter(r => r.cast).map(r => ({ replay: r.index, drawCalls: [r.drawBefore, r.drawHalf, r.drawTwo], before: r.before, after: r.two })) }, null, 2));
          console.log(JSON.stringify({ progress: { cast, index, draw: [row.drawBefore, row.drawHalf, row.drawTwo], presence: row.active.presence, liveHalf: Object.values(row.half).map(p => p.live) } }));
          if (cast && (row.drawHalf !== rows[0].drawHalf || row.drawTwo !== rows[0].drawTwo)) throw Error("xa145 draw mismatch: stop and inspect draw owners in this browser");
        }
        await send("Page.navigate", { url: "http://127.0.0.1:3198/?mode=heart&debug=1&q=medium&wpm=60&seed=116&review=0&speech=0&boss=taotie" });
        await sleep(1000); await wait("window.__ic?.ready");
        await evaluate(fixture.source.replaceAll('"vuong-vo"', '"taotie"').replace('await sleep(250)', 'await sleep(5000)'));
        await evaluate("setupCase(true)"); await wait("runs.at(-1).two");
        const boss = await evaluate("runs.at(-1)");
        await writeFile(join(out, "xa145-boss.json"), JSON.stringify(boss, null, 2));
        const shot = await send("Page.captureScreenshot", { format: "png" });
        await writeFile(join(out, "xa145-boss-results.png"), Buffer.from(shot.data, "base64"));
        result = { runs: rows.length, boss, exceptions, networkErrors };
      }
      else if (cmd.measureXa129 || cmd.measureXa144) {
        const ticket = cmd.measureXa144 ? "xa144" : "xa129";
        const fixture = JSON.parse(await readFile(join(out, "xa127-fixture.json"), "utf8"));
        await wait("window.__ic?.ready");
        await evaluate(fixture.source);
        const rows = [];
        for (const cast of [false, false, false, true, true, true]) {
          const index = rows.filter(r => r.cast === cast).length + 1;
          await evaluate(`setupCase(${cast})`);
          const prefix = cast ? `${ticket}-results-${index}` : `results-clean-${index}`;
          const shot = await send("Page.captureScreenshot", { format: "png" });
          await writeFile(join(out, prefix + (cast ? "-0500ms" : "") + ".png"), Buffer.from(shot.data, "base64"));
          await wait("runs.at(-1).two");
          if (cast) {
            const two = await send("Page.captureScreenshot", { format: "png" });
            await writeFile(join(out, prefix + "-2000ms.png"), Buffer.from(two.data, "base64"));
          }
          const row = await evaluate("runs.at(-1)");
          rows.push({ cast, index, ...row });
          await writeFile(join(out, ticket + "-runs.json"), JSON.stringify(rows, null, 2));
          console.log(JSON.stringify({ progress: { cast, index, liveHalf: Object.values(row.half).map(p => p.live), draw: [row.drawBefore,row.drawHalf,row.drawTwo] } }));
        }
        const runs = rows.filter(r => r.cast);
        await writeFile(join(out, "pool-counts.json"), JSON.stringify({ ticket, runs, clean: rows.filter(r => !r.cast) }, null, 2));
        await writeFile(join(out, "replays.json"), JSON.stringify({ ticket, idle: rows.filter(r => !r.cast).map(r => r.drawTwo), runs: runs.map(r => ({ replay:r.index, drawCalls:[r.drawBefore,r.drawHalf,r.drawTwo], before:r.before, after:r.two })) }, null, 2));
        if (cmd.measureXa144) {
          await send("Page.navigate", { url: "http://127.0.0.1:3198/?mode=heart&debug=1&q=medium&wpm=60&seed=116&review=0&speech=0&boss=taotie" });
          await sleep(1000); await wait("window.__ic?.ready");
          const source = fixture.source.replaceAll('"vuong-vo"', '"taotie"').replace('await sleep(250)', 'await sleep(5000)');
          await evaluate(source); await evaluate("setupCase(true)"); await wait("runs.at(-1).two");
          const boss = await evaluate("runs.at(-1)");
          await writeFile(join(out, "xa144-boss.json"), JSON.stringify(boss, null, 2));
          const shot = await send("Page.captureScreenshot", { format: "png" });
          await writeFile(join(out, "xa144-boss-results.png"), Buffer.from(shot.data, "base64"));
        }
        result = { runs: rows.length, exceptions, networkErrors };
      }
      else if (cmd.shot) { const shot = await send("Page.captureScreenshot", { format:"png" }); await writeFile(join(out, cmd.shot + ".png"), Buffer.from(shot.data,"base64")); result = cmd.shot; }
      else if (cmd.method) result = await send(cmd.method, cmd.params ?? {});
      else result = await evaluate(cmd.eval);
      if (cmd.save) await writeFile(join(out, cmd.save), JSON.stringify(result,null,2));
      console.log(JSON.stringify({result, exceptions, networkErrors}));
    } catch (error) { console.log(JSON.stringify({error:String(error)})); }
  }
} finally {
  input.close();
  await send("Browser.close", {}, true).catch(()=>{});
  if (chrome.exitCode === null && chrome.signalCode === null) { await Promise.race([once(chrome,"exit"),sleep(4000)]); }
  if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill("SIGTERM"); await once(chrome,"exit"); }
  await rm(profile,{recursive:true,force:true});
}
