#!/usr/bin/env node
/** Phiếu 602c: capture the open arena with real Chrome WebGL and a virtual 60 Hz rAF.
 * Run against an existing dev server. Each invocation gets its own review folder.
 * CAPTURE_FPS controls sampling; output is a ten-second 1080p60 MP4.
 */
import { writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFps, clockSource, createCapture, createStepper, outputDirectory, run, sleep } from "./lib/capture-core.mjs";
import { captureUrl, navigateCapture, prepareCapture } from "./capture-preflight.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const STILL_MIND_CAPTURE = process.env.STILL_MIND_CAPTURE === "1";
const preferredOut = STILL_MIND_CAPTURE
  ? resolve(reviewRoot, "captures/tu-tien/still-mind/632")
  : resolve(join(reviewRoot, "captures/tu-tien/arena-demo", new Date().toISOString().replaceAll(":", "-")));
const url = captureUrl(process.env.URL ?? "http://127.0.0.1:3018/?mode=survival&arena=open&skills=talisman&debug=1&wpm=35&seed=603");
url.searchParams.set("wpm", "35"); url.searchParams.set("seed", "603");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FRAME_BENCH = process.env.FRAME_BENCH === "1" || process.env.BENCH_ONLY === "1";
const EDGE_PAN_SHOT = process.env.EDGE_PAN_SHOT === "1";
const PRE_WAVE_SHOT = process.env.PRE_WAVE_SHOT === "1";
const CAPTURE_FPS = captureFps(STILL_MIND_CAPTURE ? 60 : 15);
let frameDir, frame = 0, filming = false;
const exceptions = [], networkErrors = [], summary = [], frames = [];
const capture = createCapture({ root, reviewRoot, chrome, headless: false, autoplay: true, exceptions, networkErrors });
const { send, evaluate } = capture;
const out = await outputDirectory({ root, preferred: preferredOut, ...(STILL_MIND_CAPTURE ? { explicit: process.env.OUT_DIR ?? preferredOut } : {}), topic: `arena-demo/${new Date().toISOString().replaceAll(":", "-")}` });
const stepper = createStepper({ capture, fps: CAPTURE_FPS, frameDir: () => frameDir,
  filming: () => filming, frames, onCount: count => { frame = count; } });
const { tick } = stepper;
const waitFor = (expression, label) => capture.waitFor(expression, { label, advance: remaining => tick(1, remaining) });
const shot = file => capture.shot(file);
const HIDDEN_SELECTORS = [".ic-slot4-choice", ".ic-shop"];
async function key(key) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key === " " ? "Space" : key, ...(key.length === 1 ? { text: key } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key });
}
/** A pointer gesture lifts both the soft start veil and the focus/pause veil. */
async function dismissVeil() {
  await send("Page.bringToFront");
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
}
async function until(expression, maxFrames = 1800) {
  for (let n = 0; n < maxFrames; n++) {
    const value = await evaluate(expression); if (value) return value;
    await tick();
    // Boot fetches and image decodes still use the real browser/network clock.
    if (!filming) await sleep(10);
  }
  throw new Error(`Condition timed out: ${expression}; state=${JSON.stringify(await evaluate("window.__ic?.state()"))}`);
}
async function realUntil(expression, timeoutMs = 60000) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const value = await evaluate(expression);
    if (value) return value;
    await sleep(100);
  }
  throw new Error(`Real-clock condition timed out: ${expression}`);
}
async function frameBench(benchUrl, arena) {
  // This page has no virtual-clock preload. Measure real presentation intervals,
  // without screenshots, CDP stepping, or performance.now overrides.
  await navigateCapture(capture, benchUrl);
  await send("Page.bringToFront");
  const gpu = await evaluate("window.__ic.state().gpu");
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error(`Hardware WebGL unavailable: ${gpu}`);
  await dismissVeil();
  await key("Enter");
  await realUntil("window.__ic.state().phase === 'wave' && window.__ic.state().live > 0 && !window.__ic.state().paused", 90000);
  await sleep(1500);
  const before = await evaluate("window.__ic.state()");
  const timing = await evaluate(`new Promise(resolve => {
    const intervals = []; let previous;
    function sample(now) {
      if (previous !== undefined) intervals.push(now - previous);
      previous = now;
      if (intervals.length < 300) requestAnimationFrame(sample);
      else {
        const sorted = [...intervals].sort((a,b) => a-b);
        resolve({ samples: 300, medianMs: (sorted[149]+sorted[150])/2, p95Ms: sorted[284], intervals });
      }
    }
    requestAnimationFrame(sample);
  })`);
  const after = await evaluate("window.__ic.state()");
  if (after.phase !== "wave" || after.wave !== 1 || after.tick <= before.tick) throw new Error("Frame bench did not remain in active wave 1");
  const environment = await evaluate("({ userAgent: navigator.userAgent, dpr: devicePixelRatio, canvas: [...document.querySelectorAll('canvas')].map(c => ({ width: c.width, height: c.height })) })");
  const result = { arena, clock: "real-rAF", width: 1920, height: 1080, gpu, url: benchUrl.href, environment, before, after, ...timing };
  await writeFile(join(out, `frame-bench-${arena}.json`), JSON.stringify(result, null, 2) + "\n");
  summary.push({ frameBench: result });
  console.log(`${arena}: real rAF 300 frames: median=${timing.medianMs.toFixed(3)} ms, p95=${timing.p95Ms.toFixed(3)} ms; ${gpu}`);
  return result;
}
async function capturePreWave(readState = () => evaluate("window.__ic.state()")) {
  // Lift the focus veil before waiting/rendering; Enter is reserved for wave start.
  await dismissVeil();
  await sleep(1500); await tick(2);
  const state = await readState();
  if (state.paused !== false || state.phase !== "prep" || state.live > 0) throw new Error(`Pre-wave shot requires unpaused empty prep: ${JSON.stringify(state)}`);
  // Project the actual 11 m painted diameter using the locked play camera.
  const disc = await evaluate(`(() => {
    const tilt = 42 * Math.PI / 180, distance = 52.8, f = 1080 / (2 * Math.tan(28 * Math.PI / 360));
    const radiusX = 5.5 * f / distance;
    const nearY = f * 5.5 * Math.sin(tilt) / (distance - 5.5 * Math.cos(tilt));
    const farY = f * 5.5 * Math.sin(tilt) / (distance + 5.5 * Math.cos(tilt));
    const label = document.createElement('div'); label.id = 'arena-disc-measure';
    label.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;color:white;background:#152025dd;padding:8px;font:16px Arial;pointer-events:none';
    label.textContent = 'Formation 11 m: ' + (radiusX * 2).toFixed(1) + ' px wide (rx ' + radiusX.toFixed(1) + '), ' + (nearY + farY).toFixed(1) + ' px deep';
    document.body.append(label);
    return { diameterM: 11, widthPx: radiusX * 2, rxPx: radiusX, heightPx: nearY + farY };
  })()`);
  await shot(join(out, "arena-pre-wave.jpg"));
  await writeFile(join(out, "formation-measure.json"), JSON.stringify({ ...disc, state, method: "projection of painted 11 m diameter; 1920x1080 locked camera" }, null, 2) + "\n");
  await evaluate("document.getElementById('arena-disc-measure')?.remove()");
}
/** Ticket 632: a capture-only fixture; the existing sim emits the real pulse event. */
async function captureStillMind() {
  await sleep(1500); await tick(2);
  const fixture = await evaluate(`(() => {
    const w = window.__ic.world(), s = w.stillMind?.[0], h = w.heroes?.[0];
    if (!w.talismans || !s || !h || w.phase !== 'wave' || !w.header.devTools) return null;
    Object.assign(s, { layers: 3, stillTicks: 240, moveTicks: 0, x: h.x, z: h.z,
      typingTick: w.tick + 240, pulseTick: w.tick + 90 });
    return { tick: w.tick, stillMind: { ...s }, hero: { x: h.x, z: h.z } };
  })()`);
  if (!fixture) throw new Error("Still-mind capture requires a debug talisman wave");
  // Settle the 0.3 s fade before the first image; leave 0.75 s before the pulse.
  await tick(45);
  await shot(join(out, "still-mind-tier3.jpg"));
  const before = await evaluate("window.__ic.state()");
  const pulseEvents = await evaluate("window.__ic.events().tally['still-mind'] ?? 0");
  stepper.resetPageFrame(); filming = true;
  await tick(60); // Includes 15 pulse frames at the default 60 fps.
  await shot(join(out, "still-mind-pulse.jpg"));
  await tick(60); filming = false;
  const after = await evaluate("window.__ic.state()");
  const emitted = await evaluate("window.__ic.events().tally['still-mind'] ?? 0");
  if (emitted <= pulseEvents || after.tick <= before.tick || frame !== CAPTURE_FPS * 2)
    throw new Error("Still-mind capture did not advance through an authoritative pulse");
  const assetErrors = networkErrors.filter(row => JSON.stringify(row).includes("/still-mind-b/"));
  if (exceptions.length || assetErrors.length) throw new Error("Still-mind capture has runtime/asset errors");
  summary.push({ scenario: "still-mind-632", fixture, before, after, pulseEvents: emitted - pulseEvents,
    note: "Capture-only tier/timer fixture; unchanged sim emits pulse, unchanged player view consumes it." });
  await capture.encode({ out, frameDir, fps: CAPTURE_FPS, name: "still-mind-pulse-1080p60.mp4" });
  console.log(`PASS: still-mind tier 3 and pulse, ${frame} frames; ${out}`);
}
const cleanup = () => capture.cleanup();

let shuttingDown = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
  if (shuttingDown) return; shuttingDown = true; await cleanup(); process.exit(signal === "SIGINT" ? 130 : 143);
});
await writeFile(join(out, "ABOUT.md"), STILL_MIND_CAPTURE
  ? "purpose: Xem đài sen tầng 3 và một nhịp đẩy; mẫu trạng thái chỉ trong script quay\nmade-by: Codex, phiếu 632\ndoc: docs/codex-queue/632-report.md\ndelete-when: Chủ dự án duyệt xong Tĩnh Tâm Hộ Thể B v2\n"
  : `purpose: Quay sân mở ở khoảng 20 giây trong đợt 1; clip 10 giây, chụp ${CAPTURE_FPS} fps, xuất 1080p60\nmade-by: Script Codex, phiếu 615b\ndoc: docs/codex-queue/615b-report.md\ndelete-when: Chủ dự án duyệt xong sân mở\n`);
try {
  await prepareCapture({ root, out, url });
  frameDir = await capture.createFrames(out, ".frames-arena-");
  await capture.start();
  if (FRAME_BENCH) {
    // Matched browser/profile/seed/settings; only the arena URL parameter changes.
    const legacyUrl = new URL(url); legacyUrl.searchParams.delete("arena");
    const openUrl = new URL(url); openUrl.searchParams.set("arena", "open");
    const legacy = await frameBench(legacyUrl, "legacy");
    const open = await frameBench(openUrl, "open");
    await writeFile(join(out, "frame-bench.json"), JSON.stringify({ legacy, open, deltaMedianMs: open.medianMs - legacy.medianMs, deltaP95Ms: open.p95Ms - legacy.p95Ms }, null, 2) + "\n");
  }
  if (process.env.BENCH_ONLY === "1") {
    console.log(`PASS: real frame bench; ${out}`);
  } else {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
    await navigateCapture(capture, url);
    await send("Page.bringToFront");
    // Hide only the two debug/prep panels; no game source or state is changed.
    await evaluate(`(() => {
      const style=document.createElement('style');
      style.textContent=${JSON.stringify(HIDDEN_SELECTORS.join(",") + "{display:none!important}")};
      document.head.append(style);
    })()`);
    if (await evaluate("window.__ic.world().arena") !== "open") throw new Error("Capture requires the open arena");
    const gpu=await evaluate("window.__ic.state().gpu");
    if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error(`Hardware WebGL unavailable: ${gpu}`);
    if (PRE_WAVE_SHOT) await capturePreWave(() => waitFor("!window.__ic.state().paused && window.__ic.state().phase === 'prep' && window.__ic.state()", "unpaused pre-wave view"));
    await dismissVeil();
    await key("Enter");
    // COUNTDOWN_MS is performance.now()-based, even while world ticks are paused.
    await tick(200);
    await waitFor("!window.__ic.state().countdown && window.__ic.state().banQuyetLive && !window.__ic.state().paused", "arena input after countdown");
    await until("window.__ic.state().phase === 'wave' && window.__ic.state().wave === 1 && window.__ic.state()", 1800);
    if (STILL_MIND_CAPTURE) {
      await captureStillMind();
    } else {
      const waveStartTick=await evaluate("window.__ic.world().waves.startedAt");
      if (!Number.isFinite(waveStartTick)) throw new Error("Missing authoritative wave start tick");
      const startTick=waveStartTick;
      await until(`window.__ic.state().tick >= ${startTick + 1200}`, 1500);
      const before=await waitFor("window.__ic.state().phase === 'wave' && window.__ic.state().wave === 1 && window.__ic.state().live > 0 && window.__ic.state()", "live arena wave 1");
      if (before.phase !== "wave" || before.wave !== 1 || before.live < 1) throw new Error(`No live wave 1: ${JSON.stringify(before)}`);
      const hidden=await waitFor(`(() => { const panels = Object.fromEntries(${JSON.stringify(HIDDEN_SELECTORS)}.map(selector=>[selector,document.querySelectorAll(selector).length > 0 && [...document.querySelectorAll(selector)].every(n=>getComputedStyle(n).display==='none')])); return Object.values(panels).every(Boolean) && panels; })()`, "debug panels to be hidden");
      if (Object.values(hidden).some(value=>!value)) throw new Error("Debug panels remain visible");
      await shot(join(out, "arena-wave1-20s.jpg"));
      // Align the sample boundary so exactly CAPTURE_FPS * 10 distinct frames are saved.
      stepper.resetPageFrame(); filming=true;
      await tick(600);
      filming=false;
      const after=await capture.waitFor(`window.__ic.state().tick >= ${before.tick + 590} && window.__ic.state()`, { label: "arena world to commit captured ticks" });
      if(after.tick-before.tick < 590 || after.wave !== 1 || after.phase !== "wave") throw new Error(`Wave stalled during capture: ${JSON.stringify(after)}`);
      summary.push({gpu,hidden,waveStartTick:startTick,before,after});
      if (EDGE_PAN_SHOT) {
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1919, y: 500 });
        await tick(600);
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 500 });
        await tick(2);
        await shot(join(out, "arena-pan-right.jpg"));
        summary.push({ edgePan: "right limit; released at centre", state: await evaluate("window.__ic.state()") });
      }
      if(frame !== CAPTURE_FPS*10) throw new Error(`Expected ${CAPTURE_FPS*10} frames, got ${frame}`);
      filming = false;
      if (exceptions.length) throw new Error(`Runtime exceptions: ${JSON.stringify(exceptions)}`);
      await capture.encode({ out, frameDir, fps: CAPTURE_FPS, name: "arena-demo-1080p60.mp4" });
      console.log(`PASS: ${frame} frames, ${gpu}; ${out}`);
    }
  }
} catch (error) {
  await writeFile(join(out, "error.json"), JSON.stringify({ error: error.message, browserError: capture.browserError, exceptions, networkErrors, summary }, null, 2) + "\n");
  console.error(error.message); process.exitCode = 1;
} finally {
  try { await writeFile(join(out, "frames.json"), JSON.stringify({ width: 1920, height: 1080, fps: 60, captureFps: CAPTURE_FPS, renderHz: 60, clock: process.env.BENCH_ONLY === "1" ? "real-rAF" : "virtual-rAF", audio: false, url: url.href, frameCount: frame, summary, frames, exceptions, networkErrors }, null, 2) + "\n");
  } finally { await cleanup(); }
}
