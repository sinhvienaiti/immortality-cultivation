#!/usr/bin/env node
/** Phiếu 603: quay game thật bằng phím CDP, đồng hồ rAF ảo 60 Hz.
 * Chạy khi Vite dev đã mở ở 3008; OUT_DIR mặc định trong thư mục review cạnh repo.
 * Không tự bật server. Không sửa sim, không dùng __ic.submitTrial/send để chơi.
 */
import { writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFps, clockSource, createCapture, createStepper, outputDirectory, run, sleep, key as dispatchKey, still as captureStill, trialAnswers, typeTrialItem, waitForItemReady } from "./lib/capture-core.mjs";
import { captureUrl, navigateCapture, prepareCapture } from "./capture-preflight.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const preferredOut = resolve(join(reviewRoot, "captures/tu-tien/realm-demo"));
const url = captureUrl(process.env.URL ?? "http://127.0.0.1:3008/?mode=survival&skills=talisman&debug=1");
url.searchParams.set("wpm", "35"); url.searchParams.set("seed", "603");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const magick = process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick";
const CAPTURE_FPS = captureFps(15);
let frameDir, frame = 0, filming = false;
const exceptions = [], networkErrors = [], summary = [], frames = [];
const sheets = [];
const capture = createCapture({ root, reviewRoot, chrome, headless: true, autoplay: true, exceptions, networkErrors });
const { send, evaluate } = capture;
const out = await outputDirectory({ root, preferred: preferredOut, topic: "realm-demo" });
const stepper = createStepper({ capture, fps: CAPTURE_FPS, frameDir: () => frameDir,
  filming: () => filming, frames, onCount: count => { frame = count; } });
const { tick } = stepper;
const waitFor = (expression, label) => capture.waitFor(expression, { label, advance: remaining => tick(1, remaining) });
const shot = file => capture.shot(file);
const key = value => dispatchKey(send, value);
const realmWaitFor = (expression, options) => capture.waitFor(expression, { ...options, advance: remaining => tick(1, remaining) });
const still = label => captureStill({ send, waitFor: realmWaitFor, out, shot, sheets, frame }, label);
async function typeText(text, interval = 2, midway) {
  for (let i = 0; i < text.length; i++) {
    await tick(interval); await key(text[i]);
    if (i === Math.floor(text.length / 2)) await midway?.();
  }
}
const cleanup = () => capture.cleanup();

let shuttingDown = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => {
  if (shuttingDown) return; shuttingDown = true; await cleanup(); process.exit(signal === "SIGINT" ? 130 : 143);
});
await writeFile(join(out, "ABOUT.md"), `purpose: Quay bốn thử thách Ngộ Đạo Cảnh trong game thật: chụp ${CAPTURE_FPS} fps, xuất 1080p60, đồng hồ 60 Hz\nmade-by: Script Codex, phiếu 607c\ndoc: docs/codex-queue/607c-report.md\ndelete-when: Chủ dự án duyệt xong màn thử thách và cut-in\n`);
try {
  await prepareCapture({ root, out, url });
  frameDir = await capture.createFrames(out, ".frames-realm-");
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
  const scenarios = [
    { kind: "scripture", tier: "heaven", grade: "Heaven-Sent", pace: .65 },
    { kind: "mend", tier: "spirit", grade: "Mastery", pace: 1 },
    { kind: "question", tier: "mortal", grade: "Novice", pace: 1.4, correctedTypo: true },
    { kind: "truth", tier: "mortal", grade: "Backlash", quit: true },
  ];
  for (const scenario of scenarios) {
    // Fresh match preserves the live cooldown between takes.
    filming = false; stepper.resetPageFrame();
    await navigateCapture(capture, url);
    await send("Page.bringToFront");
    await key("Enter"); await tick(200);
    await waitFor("window.__ic.state().banQuyetLive && !window.__ic.state().paused", "realm input after countdown");
    // Pre-decode the authored cut-ins before recording their first appearance.
    await evaluate(`Promise.all(${JSON.stringify(["cloudpiercer.v2-try2", "swordfall-formation.v2-try1", "crescent-barrage.v2-try1", "celestial-sword-rain.v2-try1"])}.map(name => new Promise((resolve, reject) => { const i = new Image(); i.onload = resolve; i.onerror = () => reject(new Error(name)); i.src = '/assets/immortality-cultivation/ui/cutins/cutin-' + name + '.png'; })))`);
    const trigger = await evaluate(`window.__ic.realmDemo(${JSON.stringify(scenario.kind)}, ${JSON.stringify(scenario.tier)})`);
    if (!trigger) throw new Error(`realmDemo rejected ${scenario.kind}; use a dev server and debug=1`);
    filming = true; const startFrame = frame;
    await tick(30); await still(`${scenario.kind}-pouch`); await typeText(trigger, 5);
    // The sim trial exists before follow() opens the input view on a render frame.
    const trial = await waitFor(`window.__ic.trialState().open && document.querySelector('[data-role="realm"]')?.hidden === false && window.__ic.trialState()`, "realm view and trial sheet");
    if (trial.kind !== scenario.kind || trial.tier !== scenario.tier) throw new Error(`Wrong trial ${JSON.stringify(trial)}`);
    const frozenTick = await evaluate("window.__ic.world().tick");
    await still(`${scenario.kind}-open`);
    if (scenario.quit) { await tick(60); await key("Escape"); }
    else {
      const items = trial.sheet.items;
      const answers = trialAnswers(trial.sheet);
      const keyCount = answers.reduce((n, a) => n + a.length, 0);
      // Grade is produced by the actual key record. A corrected typo is not a failed answer.
      await waitForItemReady({ waitFor: realmWaitFor }, 0);
      if (scenario.correctedTypo) {
        const initials = (items[0].choices ?? [items[0].answer]).map(a => a[0].toLowerCase());
        const typo = [..."zqxjabcdefghijklmnopqrstuvwxyz"].find(c => !initials.includes(c));
        await key(typo); await tick(3); await key("Backspace");
      }
      const totalFrames = Math.ceil(trial.sheet.expectedMs * scenario.pace * 60 / 1000);
      const interval = Math.max(1, Math.floor((totalFrames - (scenario.correctedTypo ? 3 : 0)) / keyCount));
      const slack = Math.max(0, totalFrames - interval * keyCount - (scenario.correctedTypo ? 3 : 0));
      await tick(slack);
      for (let i = 0; i < answers.length; i++) {
        const expectedIndex = scenario.kind === "scripture" ? answers[0].split(" ").length : i + 1;
        await typeTrialItem({ waitFor: realmWaitFor, typeText }, { answer: answers[i], index: i, expectedIndex,
          finalItem: i === answers.length - 1, interval,
          midway: scenario.kind === "scripture" ? () => still(`${scenario.kind}-typing`) : undefined });
        if (await evaluate(`window.__ic.trialState().open && window.__ic.world().tick !== ${frozenTick}`)) throw new Error("World advanced during the realm");
        // Non-scripture items auto-commit at the full correct answer. No extra Enter.
        if (i === 0 && scenario.kind !== "scripture") await still(`${scenario.kind}-typing`);
      }
    }
    // A final commit frame may already have resumed the world; only an open realm must stay frozen.
    if (await evaluate(`window.__ic.trialState().open && window.__ic.world().tick !== ${frozenTick}`)) throw new Error("World advanced during the realm");
    const badge = await waitFor(`(() => { const n = document.querySelector('[data-role="cutin"]'); return n && !n.hidden && n.querySelector('[data-role="grade-badge"]')?.textContent; })()`, "result grade badge");
    if (badge !== scenario.grade) throw new Error(`${scenario.kind}: expected ${scenario.grade}, got ${badge}`);
    await tick(12); await still(`${scenario.kind}-${badge}`); await tick(108);
    const resumedTick = await waitFor(`window.__ic.world().tick > ${frozenTick} && window.__ic.world().tick`, "world to resume after result");
    if (resumedTick <= frozenTick) throw new Error("World did not resume");
    const parity = await evaluate("window.__ic.replayCheck()");
    if (!parity?.same) throw new Error("Live/rebuild mismatch");
    summary.push({ ...scenario, trigger, startFrame, endFrame: frame, frozenTick, resumedTick, result: badge, parity });
    console.log(`PASS ${scenario.kind}: ${badge}`);
  }
  filming = false;
  if (exceptions.length) throw new Error(`Runtime exceptions: ${JSON.stringify(exceptions)}`);
  await capture.encode({ out, frameDir, fps: CAPTURE_FPS, name: "realm-demo-1080p60.mp4" });
  await run(magick, ["montage", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", ...sheets.flatMap(s => ["-label", s.label, s.path]), "-pointsize", "19", "-fill", "#eee0c3", "-background", "#15212a", "-thumbnail", "480x270", "-tile", "4x", "-geometry", "+8+12", join(out, "realm-demo-sheet.jpg")]);
  // Keep the proof stills for owner review; cleanup removes only this run's raw frame directory.
} catch (error) {
  await writeFile(join(out, "error.json"), JSON.stringify({ error: error.message, browserError: capture.browserError, exceptions, networkErrors, summary }, null, 2) + "\n");
  console.error(error.message); process.exitCode = 1;
} finally {
  try { await writeFile(join(out, "frames.json"), JSON.stringify({ width: 1920, height: 1080, fps: 60, captureFps: CAPTURE_FPS, renderHz: 60, clock: "virtual-rAF", audio: false, url: url.href, frameCount: frame, summary, sheets: sheets.map(({ label, frame }) => ({ label, frame })), frames, exceptions, networkErrors }, null, 2) + "\n");
  } finally { await cleanup(); }
}
