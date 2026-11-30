#!/usr/bin/env node
/** Phiếu 613d. Một bước rAF ảo = một ảnh, 720 ảnh gốc → 1080p60.
 * START_SERVER=1 tự mở Vite 3018 và đóng sau khi quay. MEASURE_ONLY=1 chỉ đo, không ghi capture.
 * URL, OUT_DIR, CHROME_PATH, FFMPEG và ART_MAGICK có thể ghi đè.
 */
import { spawn } from "node:child_process";
import { readdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { captureFps, clockSource, closeProcess, createCapture, outputDirectory, run, sleep, meanLightness } from "./lib/capture-core.mjs";
import { captureUrl, navigateCapture, prepareCapture } from "./capture-preflight.mjs";

export class LabReloadError extends Error {}
export async function requireLabReady(evaluate, captureToken, frame) {
  let ready;
  try { ready = await evaluate(`Boolean(window.__wsLab?.ready && window.__wsCaptureTake === ${JSON.stringify(captureToken)})`); }
  catch (error) {
    if (!/context.*(destroyed|not found)|Cannot find context|navigat/i.test(error.message)) throw error;
  }
  if (!ready) throw new LabReloadError(`Word-style page reloaded or lost __wsLab at frame ${frame}`);
}

export async function captureReloadableTake(runTake, resetTake) {
  let reloaded = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return { metrics: await runTake(attempt), reloaded }; }
    catch (error) {
      if (!(error instanceof LabReloadError)) throw error;
      if (attempt === 1) throw new Error(`${error.message}; second reload: capture stopped after one retry`, { cause: error });
      reloaded = true; await resetTake(error);
    }
  }
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
  const preferredOut = join(reviewRoot, "captures/tu-tien/word-style/646");
  const url = captureUrl(process.env.URL ?? "http://127.0.0.1:3018/word-style-lab.html").href;
  const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const magick = process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick";
  const measureOnly = process.env.MEASURE_ONLY === "1";
  const FPS = 60, COUNT = 720, CAPTURE_FPS = captureFps(60), CAPTURE_EVERY = 60 / CAPTURE_FPS;
  let server, frameDir, serverError = "";
  const errors = [], frames = [], proofs = [];
  const capture = createCapture({ root, reviewRoot, chrome, headless: process.env.HEADLESS !== "0", exceptions: errors, networkErrors: errors });
  const { send, evaluate } = capture;
  const out = measureOnly ? undefined : await outputDirectory({ root, preferred: preferredOut, explicit: process.env.OUT_DIR ?? preferredOut, topic: "word-style/646" });
  let reloaded = false, captureToken;
  const requireLab = frame => requireLabReady(evaluate, captureToken, frame);
  const tick = () => capture.step();
  const shot = (path, clip) => capture.shot(path, { format: "png", clip });
  async function readRgb(path) {
    const child = spawn(magick, [path, "-crop", "520x72+700+750", "+repage", "-depth", "8", "rgb:-"], { stdio: ["ignore", "pipe", "pipe"] });
    const chunks = []; let error = "";
    child.stdout.on("data", data => chunks.push(data)); child.stderr.on("data", data => { error += data; });
    const code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("exit", resolve); });
    if (code !== 0) throw new Error(`Cannot read capture pixels: ${error}`);
    return Buffer.concat(chunks);
  }
  async function cleanup() {
    try { await capture.cleanup(); }
    finally { await closeProcess(server, true); }
  }
  async function startServer() {
    const address = new URL(url);
    if (address.hostname !== "127.0.0.1" || address.port !== "3018") throw new Error("START_SERVER=1 requires a URL on 127.0.0.1:3018; omit it for an existing server");
    server = spawn("pnpm", ["exec", "vite", "--host", "127.0.0.1", "--port", "3018", "--strictPort"], { cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout.on("data", data => { serverError = (serverError + data).slice(-3000); });
    server.stderr.on("data", data => { serverError = (serverError + data).slice(-3000); });
    server.on("error", error => { serverError += error.message; });
    const deadline = performance.now() + 15_000;
    while (performance.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`Vite stopped: ${serverError}`);
      try { if (serverError.includes("Local:") && (await fetch(url)).ok) return; } catch { /* Waiting for the server. */ }
      await sleep(100);
    }
    throw new Error(`Vite not ready: ${serverError}`);
  }
  let shuttingDown = false;
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
    if (shuttingDown) return; shuttingDown = true;
    await cleanup(); process.exit(signal === "SIGINT" ? 130 : 143);
  });
  try {
    await prepareCapture({ root, out, url });
    if (!measureOnly) {
      await writeFile(join(out, "ABOUT.md"), `purpose: Bản chuyển động Lôi ấn trên play-frame thật, ${12 * CAPTURE_FPS} ảnh gốc ở ${CAPTURE_FPS} fps\nmade-by: Codex, phiếu 613d\ndoc: docs/codex-queue/613d-report.md\ndelete-when: Chủ dự án duyệt xong hệ chữ dùng chung\n`);
      frameDir = await capture.createFrames(out, ".frames-613d-");
    }
    if (process.env.START_SERVER === "1") await startServer();
    await capture.start();
    // Measure a live rAF run first; virtual frame spacing is never a performance result.
    await navigateCapture(capture, url, { api: "__wsLab" });
    captureToken = "613d-live";
    await evaluate(`window.__wsCaptureTake = ${JSON.stringify(captureToken)}; window.__wsLab.reduce(false)`);
    await sleep(1000); await requireLab("live warmup");
    await evaluate("window.__wsLab.clearMetrics()"); await sleep(12_000);
    await requireLab("live measurement");
    const liveMetrics = await evaluate("window.__wsLab.metrics()");
    console.log("LIVE_METRICS", JSON.stringify(liveMetrics));
    await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
    const proofFrames = new Map([[0, "idle"], [66, "keystroke"], [96, "typed"], [108, "error"], [126, "corrected"], [184, "complete-onset"], [192, "complete"], [202, "complete-ring"], [360, "thunder"], [393, "thunder-ring"], [540, "jade"]]);
    const take = await captureReloadableTake(async attempt => {
      captureToken = `613d-${attempt}`;
      try {
        // An old ready=true document must not satisfy readiness while navigation commits.
        await evaluate("window.__wsLab = undefined; window.__wsCaptureTake = undefined");
        await navigateCapture(capture, url, { api: "__wsLab" });
        await evaluate(`window.__wsCaptureTake = ${JSON.stringify(captureToken)}`);
        await tick(); await evaluate("window.__wsLab.reduce(false); window.__wsLab.seek(0); window.__wsLab.clearMetrics()");
        for (let frame = 0; frame < COUNT; frame++) {
          await requireLab(frame);
          const before = await evaluate("window.__wsLab?.state().rendered");
          const clock = await tick();
          // Wait in real time here: another virtual step would skip the frame being captured.
          const state = await capture.waitFor(`!window.__wsLab?.ready || window.__wsCaptureTake !== ${JSON.stringify(captureToken)} ? { reloaded: true } : window.__wsLab.state().rendered === ${before + 1} && window.__wsLab.state()`, { label: `word-style renderer commit at frame ${frame}` });
          if (state.reloaded) throw new LabReloadError(`Word-style page reloaded during renderer commit at frame ${frame}`);
          if (!measureOnly) {
            // PNG is lossless: stills and the L* measurements refer to these exact captured pixels.
            if (frame % CAPTURE_EVERY === 0) await shot(join(frameDir, `${String(frames.length).padStart(6, "0")}.png`));
            const label = proofFrames.get(frame);
            if (label) {
              await shot(join(out, `state-${label}.png`));
              // Leave room for the 1.6-word ring, including the widest word's complete phase.
              await shot(join(out, `crop-${label}-100pct.png`), { x: 480, y: 500, width: 960, height: 560, scale: 1 });
              proofs.push({ frame, label, state });
            }
          }
          if (frame % CAPTURE_EVERY === 0) frames.push({ frame: frames.length, renderFrame: frame, pageMs: clock.now, stateMs: state.time, rendered: state.rendered });
          if (frame % 120 === 0) console.log(`FRAME ${frame}/${COUNT}`);
        }
        await requireLab(COUNT);
        return await evaluate("window.__wsLab.metrics()");
      } catch (error) {
        // A navigation may interrupt the CDP step/read before the next explicit probe.
        if (!(error instanceof LabReloadError)) {
          try { await requireLab(frames.length); }
          catch (probe) { if (probe instanceof LabReloadError) error = probe; else throw error; }
        }
        throw error;
      }
    }, async error => {
      reloaded = true;
      console.warn(`${error.message}; restarting once from frame 0`);
      if (frameDir) for (const name of await readdir(frameDir)) {
        if (!/^\d{6}\.png$/.test(name)) throw new Error(`Unexpected file in owned frame directory: ${name}`);
        await unlink(join(frameDir, name));
      }
      frames.length = 0; proofs.length = 0;
    });
    const virtualMetrics = take.metrics;
    reloaded = take.reloaded;
    await evaluate("window.__wsLab.reduce(true); window.__wsLab.seek(1500)");
    if (!measureOnly) await shot(join(out, "state-reduced-motion.png"));
    // Compare the same glyph on the same background with and without its lit material.
    // Disable periodic arcs so the face measurement cannot be inflated by bright decoration.
    const luminance = await evaluate(`(() => {
      const lab = window.__wsLab; lab.reduce(true);
      const c = document.querySelector('.ws-frame > canvas'), g = c.getContext('2d');
      const measure = () => {
        const p = g.getImageData(700, 750, 520, 72).data, values = [];
        for (let i = 0; i < p.length; i += 4) {
          if (p[i + 3] < 250) continue;
          const rgb = [p[i], p[i+1], p[i+2]].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
          const Y = .2126*rgb[0] + .7152*rgb[1] + .0722*rgb[2];
          values.push(Y > 216/24389 ? 116 * Math.cbrt(Y) - 16 : 24389/27 * Y);
        }
        return { meanL: values.reduce((s,v) => s+v,0)/values.length, pixels: values.length };
      };
      lab.seek(0); const idle = measure(); lab.seek(3400); const lit = measure();
      return { idle, lit, ratio: idle.meanL / lit.meanL, method: 'opaque glyph-face pixels; reduced motion; 1920x1080 canvas readback, D65 sRGB → CIE L*' };
    })()`);
    console.log("LUMINANCE", JSON.stringify(luminance));
    if (!measureOnly) {
      await evaluate("window.__wsLab.seek(0)"); await shot(join(out, "measure-idle.png"));
      const mask = await evaluate(`(() => {
        const p = document.querySelector('.ws-frame > canvas').getContext('2d').getImageData(700,750,520,72).data, mask = [];
        for (let i=0; i<p.length; i+=4) if (p[i+3] >= 250) mask.push(i/4);
        return mask;
      })()`);
      await evaluate("window.__wsLab.seek(3400)"); await shot(join(out, "measure-lit.png"));
      const idle = meanLightness(await readRgb(join(out, "measure-idle.png")), mask);
      const lit = meanLightness(await readRgb(join(out, "measure-lit.png")), mask);
      const capturedLuminance = { idle, lit, ratio: idle.meanL / lit.meanL,
        method: "L* D65 sRGB từ PNG chụp; cùng pixel mặt chữ có alpha >=250/255, reduced motion, vùng 520×72+700+750; loại caret và triện" };
      console.log("CAPTURED_LUMINANCE", JSON.stringify(capturedLuminance));
      await writeFile(join(out, "metrics.json"), JSON.stringify({ reloaded, branchAnchors: virtualMetrics.branchAnchors, ring: virtualMetrics.ring, errorLightness: virtualMetrics.errorLightness, errorHue: virtualMetrics.errorHue, errorMeasurement: virtualMetrics.errorMeasurement,
        arcCore: virtualMetrics.arcCore, sealVisibleWidth: virtualMetrics.sealVisibleWidth, liveMetrics, virtualMetrics, canvasLuminance: luminance, capturedLuminance }, null, 2) + "\n");
      await writeFile(join(out, "frames.json"), JSON.stringify({ fps: FPS, captureFps: CAPTURE_FPS, renderHz: 60, frameCount: frames.length, width: 1920, height: 1080,
        clock: "virtual-rAF", url, proofs, frames, errors }, null, 2) + "\n");
      if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`);
      if (capturedLuminance.ratio > .7) throw new Error(`Idle/lit L* ratio ${capturedLuminance.ratio} exceeds .7`);
      await capture.encode({ out, frameDir, fps: CAPTURE_FPS, name: "word-style-1080p60.mp4", format: "png", crf: 18 });
      await run(magick, ["montage", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", ...proofs.flatMap(p => ["-label", p.label, join(out, `crop-${p.label}-100pct.png`)]),
        "-pointsize", "18", "-fill", "#e5e0d1", "-background", "#182329", "-tile", "3x", "-geometry", "+8+24", join(out, "word-style-sheet.jpg")]);
    }
    if (errors.length) throw new Error(`Browser errors: ${JSON.stringify(errors)}`);
    console.log("PASS", JSON.stringify({ frames: frames.length, fps: FPS, captureFps: CAPTURE_FPS, out, liveMetrics, luminance }));
  } catch (error) {
    if (out) {
      await writeFile(join(out, "error.json"), JSON.stringify({ reloaded, error: error.message, browserError: capture.browserError, errors }, null, 2) + "\n");
      await writeFile(join(out, "frames.json"), JSON.stringify({ fps: FPS, captureFps: CAPTURE_FPS, renderHz: 60,
        frameCount: frames.length, width: 1920, height: 1080, clock: "virtual-rAF", url, proofs, frames, errors }, null, 2) + "\n");
    }
    console.error(error.stack ?? error.message); process.exitCode = 1;
  } finally {
    await cleanup();
    if (out?.startsWith(reviewRoot + "/") && frames.length) await run(process.execPath, [join(repo, "scripts/review-index.mjs")]);
  }

}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
