/** xa35: repeatable production bundle/load/first-boss measurements; owns its preview and Chrome. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createCapture, key, sleep, takeSkill } from "./lib/capture-core.mjs";

const root = new URL("../..", import.meta.url).pathname;
const review = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = join(review, "owner-review/2026-12-01/tu-tien/bundle-split");
const label = process.env.LABEL ?? "before";
if (!["before", "after"].includes(label)) throw Error("LABEL must be before or after");
const port = label === "before" ? 3022 : 3023;
const runs = Number(process.env.RUNS ?? 5);
if (!Number.isInteger(runs) || runs < 0) throw Error("RUNS must be a nonnegative integer");
const dist = process.env.BUNDLE_DIST ?? join(root, "dist");
const summary = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], median: sorted[Math.floor(sorted.length / 2)], max: sorted.at(-1) };
};
await mkdir(out, { recursive: true });
const chunks = [];
for (const file of (await readdir(join(dist, "assets"))).filter(f => f.endsWith(".js")).sort()) {
  const code = await readFile(join(dist, "assets", file));
  chunks.push({ file, bytes: code.length, gzipBytes: gzipSync(code).length });
}
await writeFile(join(out, `chunks-${label}.json`), JSON.stringify(chunks, null, 2) + "\n");
if (label === "before" && !process.env.BUNDLE_DIST) {
  // Reflinks preserve the exact baseline for paired re-runs without copying its media bytes.
  await cp(dist, join(out, "baseline-dist"), { recursive: true, mode: 2 });
}

let previewLog = "";
const preview = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--outDir", dist], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
for (const pipe of [preview.stdout, preview.stderr]) pipe.on("data", data => { previewLog += data; });
const results = [];
try {
  for (let i = 0; i < 100; i++) {
    if (preview.exitCode !== null) throw Error(previewLog);
    if (previewLog.includes("http://127.0.0.1:")) break;
    await sleep(100);
  }
  for (const boss of ["xiangliu", "taotie"]) for (let run = 0; run < runs; run++) {
    const exceptions = [], networkErrors = [];
    const cap = createCapture({ root, reviewRoot: review, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, exceptions, networkErrors });
    try {
      await cap.start();
      await cap.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cap.send("Page.addScriptToEvaluateOnNewDocument", { source: `
        window.__bundleFrames = [];
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => raf(time => {
          const previous = window.__bundleLastRaf; window.__bundleLastRaf = time;
          const at = performance.now(); callback(time);
          if (window.__bundleMeasuring) window.__bundleFrames.push({ at, time, interval: previous ? time - previous : 0, cpu: performance.now() - at });
        });
        const ready = setInterval(() => {
          if (window.__ic?.ready) { window.__bundleReady = performance.now(); clearInterval(ready); }
        }, 5);
      ` });
      await cap.send("Page.navigate", { url: `http://127.0.0.1:${port}/?mode=survival&arena=open&boss=${boss}&debug=1&q=high&seed=1&wpm=70&review=0&speech=0` });
      await cap.waitFor("window.__bundleReady > 0", { timeoutMs: 20000 });
      const load = await cap.evaluate(`(() => {
        const n = performance.getEntriesByType('navigation')[0];
        return { readyMs: window.__bundleReady, domContentLoadedMs: n.domContentLoadedEventEnd, loadMs: n.loadEventEnd,
          js: performance.getEntriesByType('resource').filter(r => r.name.endsWith('.js')).map(r => ({ name: r.name.split('/').at(-1), bytes: r.decodedBodySize, end: r.responseEnd })) };
      })()`);
      // Same replayable fixture as xa29. Re-run the existing prep gate for the actual boss identity.
      await cap.evaluate(`(() => {
        const w = window.__ic.world(); w.header.devTools = true; w.stage.boss = ${JSON.stringify(boss === "xiangliu" ? "tuong-lieu" : "taotie")};
        window.__bundlePrep = performance.now();
        ${takeSkill()};
        // The warm-up starts on the next frame; before it the game still says ready.
        return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))));
      })()`);
      await cap.waitFor("window.__ic.ready", { timeoutMs: 20000 });
      const prepMs = await cap.evaluate("performance.now() - window.__bundlePrep");
      await key(cap.send, "Enter");
      await cap.waitFor("window.__ic.state().phase === 'wave' && !window.__ic.state().paused", { timeoutMs: 20000 });
      await sleep(1000);
      const summon = await cap.evaluate(`(() => {
        window.__bundleMeasuring = true; window.__bundleSummon = performance.now();
        return window.__ic.summonBoss(${boss === "xiangliu" ? 24 : 8}, ${JSON.stringify(boss === "xiangliu" ? "tuong-lieu" : "taotie")});
      })()`);
      if (!summon) throw Error("boss summon rejected");
      await sleep(3500);
      const first = await cap.evaluate(`(() => {
        window.__bundleMeasuring = false;
        const at = window.__bundleSummon, frames = window.__bundleFrames.filter(f => f.at >= at && f.at <= at + 3000);
        return { frames, gpu: window.__ic.perf().gpu, state: window.__ic.state(),
          lateJs: performance.getEntriesByType('resource').filter(r => r.name.endsWith('.js') && r.startTime >= at).map(r => r.name),
          events: window.__ic.events() };
      })()`);
      // Include the entry frame's gap from the preceding rAF, even if a pre-frame microtask stalled.
      const intervals = first.frames.map(f => f.interval).filter(ms => ms > 0);
      const result = { boss, run, load, prepMs, firstBossFrameMs: summary(intervals), firstBossCpuMs: summary(first.frames.map(f => f.cpu)), ...first, exceptions, networkErrors };
      results.push(result);
      await writeFile(join(out, `timing-${label}.json`), JSON.stringify(results, null, 2) + "\n");
      console.log(JSON.stringify({ label, boss, run, readyMs: load.readyMs, loadMs: load.loadMs, prepMs, worstFrame: result.firstBossFrameMs.max, worstCpu: result.firstBossCpuMs.max, gpu: first.gpu, exceptions: exceptions.length, networkErrors: networkErrors.length, lateJs: first.lateJs }));
      if (exceptions.length || first.lateJs.length || /SwiftShader|llvmpipe/i.test(first.gpu)) throw Error("Invalid production measurement");
    } finally {
      const profile = cap.profile;
      try { await cap.cleanup(); }
      catch (error) { if (error.code !== "ENOTEMPTY") throw error; await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }); }
    }
  }
  if (label === "after") {
    const exceptions = [], networkErrors = [], smoke = {};
    const cap = createCapture({ root, reviewRoot: review, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, exceptions, networkErrors });
    try {
      await cap.start();
      await cap.send("Page.navigate", { url: `http://127.0.0.1:${port}/tinh-tu.html?debug=1&wpm=70` });
      await cap.waitFor("window.__tt?.state().screen === 'home'", { timeoutMs: 20000 });
      smoke.tinhTu = await cap.evaluate("window.__tt.state()");
      await key(cap.send, "Enter");
      await cap.waitFor("window.__tt.state().screen !== 'home'", { timeoutMs: 20000 });
      smoke.tinhTuAfterEnter = await cap.evaluate("window.__tt.state().screen");
      await cap.send("Page.navigate", { url: `http://127.0.0.1:${port}/?mode=survival&arena=open&skills=talisman&debug=1&q=high&seed=1&wpm=70&review=0&speech=0` });
      await cap.waitFor("window.__ic?.ready", { timeoutMs: 20000 });
      await key(cap.send, "Enter");
      await cap.waitFor("window.__ic.state().banQuyetLive && !window.__ic.state().paused && window.__ic.world().tick > 120", { timeoutMs: 20000 });
      let trigger = await cap.evaluate("window.__ic.world().header.devTools = true; window.__ic.realmDemo('question', 'mortal')");
      // A successful pickup can precede the next word-deal tick in the real-clock host.
      if (!trigger) trigger = await cap.waitFor("(() => { const w = window.__ic.world(), item = w.talismans.pouch[0].at(-1); return item && w.words.live[item.wordIndex]?.text; })()", { timeoutMs: 20000 });
      await sleep(500);
      for (const letter of trigger) { await key(cap.send, letter); await sleep(85); }
      await cap.waitFor("window.__ic.trialState().open && document.querySelector('[data-role=realm]')?.hidden === false", { timeoutMs: 20000 });
      smoke.realm = await cap.evaluate("({ trial: window.__ic.trialState(), paused: window.__ic.state().paused })");
      if (smoke.realm.trial.kind !== "question") throw Error("Wrong realm trial");
      await cap.send("Page.navigate", { url: `http://127.0.0.1:${port}/bench.html?case=base&q=high` });
      await cap.waitFor("window.__icBenchFrame >= 3 || window.__icBench?.error", { timeoutMs: 20000 });
      smoke.bench = await cap.evaluate("({ frame: window.__icBenchFrame, error: window.__icBench?.error ?? null })");
      if (smoke.bench.error) throw Error(smoke.bench.error);
      smoke.exceptions = exceptions; smoke.networkErrors = networkErrors;
      await writeFile(join(out, "smoke-after.json"), JSON.stringify(smoke, null, 2) + "\n");
      if (exceptions.length || networkErrors.length) throw Error("Optional-page smoke failed");
      console.log("Optional-page smoke passed: Tinh Tu keyboard flow, Realm of Insight first open and bench rendering");
    } finally {
      const profile = cap.profile;
      try { await cap.cleanup(); }
      catch (error) { if (error.code !== "ENOTEMPTY") throw error; await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }); }
    }
  }
} finally {
  const ended = once(preview, "exit");
  if (preview.exitCode === null) { preview.kill("SIGTERM"); await ended; }
  await writeFile(join(out, `preview-${label}.log`), previewLog);
}
