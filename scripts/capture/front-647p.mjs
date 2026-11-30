#!/usr/bin/env node
/** 647p capture: survival front assault, real clock, headless 1920x1080. */
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createCapture, sleep, run } from "./lib/capture-core.mjs";
import { captureUrl, navigateCapture, prepareCapture } from "./capture-preflight.mjs";
const out = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/front-647p";
const root = new URL("../..", import.meta.url).pathname;
const exceptions = [], networkErrors = [];
const cap = createCapture({ root, reviewRoot: "/Volumes/SS990TPRO/htdocs/typing-game-review", chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors });
const { send, evaluate } = cap;
const frames = join(out, "raw-frames");
const url = captureUrl("http://127.0.0.1:3008/?mode=survival&arena=open&seed=1&q=high");
try {
  await mkdir(out, { recursive: true });
  const build = await prepareCapture({ root, out, url });
  await cap.start();
  await navigateCapture(cap, url);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter" });
  const t0 = performance.now(); const el = () => (performance.now() - t0) / 1000;
  await mkdir(frames, { recursive: true });
  let n = 0;
  const stills = []; const times = [3, 9, 15, 25, 40, 58]; let vidFps = 0;
  while (el() < 60) {
    if (times.length && el() >= times[0]) { const f = join(out, `still-${String(times.shift()).padStart(2, "0")}s.jpg`); await cap.shot(f, { quality: 90 }); stills.push(f); continue; }
    if (el() < 15) { await cap.shot(join(frames, String(++n).padStart(6, "0") + ".jpg"), { quality: 85 }); vidFps = n / el(); } else await sleep(50);
  }
  const state = await evaluate("JSON.stringify(window.__ic?.state())");
  await run("/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", vidFps.toFixed(3), "-i", join(frames, "%06d.jpg"), "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30", "-movflags", "+faststart", join(out, "front-647p-15s.mp4")]);
  await run("/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", ...stills.flatMap(s => ["-i", s]), "-filter_complex", "[0][1][2][3][4][5]xstack=inputs=6:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0,scale=2880:-1", "-q:v", "3", join(out, "contact-sheet.jpg")]);
  await writeFile(join(out, "run.json"), JSON.stringify({ url: url.href, build, frames: n, vidFps, exceptions: exceptions.length, networkErrors, finalState: state }, null, 1));
  console.log("ok", n, vidFps, exceptions.length);
} finally { await rm(frames, { recursive: true, force: true }); await cap.cleanup(); }
