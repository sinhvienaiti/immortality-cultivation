#!/usr/bin/env node
// Xiangliu emergence (owner 06/12): run with ../../.local/bin/heavy.sh --gpu node scripts/capture/xiangliu-emerge.mjs
// One Vite server and one headless Chrome. Part 1 measures real-rAF frame cost (CPU + a 1-pixel readPixels GPU sync) at
// 1920 x 1080 High before, during and after the emergence; part 2 films the emergence on the virtual 60 fps clock at the
// play camera and keeps five phase stills, a sheet and an mp4.
import { spawn, execFileSync } from "node:child_process";
import { mkdir, writeFile, rm, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, closeProcess, createCapture, createStepper, key, run, sleep } from "./lib/capture-core.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT ?? join(reviewRoot, "owner-review/2026-12-06/tu-tien/xiangliu-emerge");
const working = join(reviewRoot, "captures/tu-tien/xiangliu-emerge");
const exceptions = [], networkErrors = [], frames = [];
const PHASES = [["1-charge", .45], ["2-release", .92], ["3-travel", 1.6], ["4-impact", 1.27], ["5-aftermath", 3.7]];
let vite, base, frameDir, filming = false;

// One GPU job at a time: wait for any other headless Chrome to finish first.
for (let i = 0; ; i++) {
  let busy = "";
  try { busy = execFileSync("pgrep", ["-f", "headless=new"]).toString().trim(); } catch { busy = ""; }
  if (!busy) break;
  if (i === 0) console.log("Waiting for another headless Chrome to finish:", busy.split("\n").join(","));
  if (i > 720) throw new Error("Another GPU capture is still running after 60 min");
  await sleep(5000);
}
const profile = await mkdtemp(join(tmpdir(), "xl-emerge-chrome-"));
const capture = createCapture({ root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch(command, args, options) { return spawn(command, args.map(a => a.startsWith("--user-data-dir=") ? `--user-data-dir=${profile}` : a), options); } });
const { send, evaluate } = capture;
const stepper = createStepper({ capture, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });

async function startVite() {
  for (const port of [3019, 3020, 3021, 3022]) {
    let log = "", exited = false;
    vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    vite.stdout.on("data", b => { log += b; }); vite.stderr.on("data", b => { log += b; }); vite.once("exit", () => { exited = true; });
    const deadline = performance.now() + 15000;
    while (!exited && performance.now() < deadline) { if (log.includes("http://127.0.0.1:" + port)) { base = "http://127.0.0.1:" + port; return; } await sleep(100); }
    await closeProcess(vite); vite = undefined;
    if (!/already in use/.test(log)) throw new Error("Vite unavailable: " + log.trim());
  }
  throw new Error("All permitted Vite ports are busy");
}
async function until(expression, { virtual, timeoutMs = 120000 } = {}) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const v = await evaluate(expression); if (v) return v;
    if (virtual) await stepper.tick(); else await sleep(50);
  }
  throw new Error("Timed out: " + expression + " " + JSON.stringify(await evaluate("window.__ic?.state?.()").catch(() => null)));
}
async function boot(virtual) {
  await evaluate("window.__xlOldPage = true").catch(() => {});
  await send("Page.navigate", { url: `${base}/?mode=survival&arena=open&debug=1&q=high&seed=1&wpm=35&review=0&speech=0` });
  // Wait for the new page: the old one can still answer right after the navigate command.
  await until("!window.__xlOldPage && window.__ic?.ready === true", { virtual, timeoutMs: 180000 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
  if (virtual) await stepper.tick(3); else await sleep(300);
  await key(send, "Enter");
  await until("window.__ic?.state?.().phase === 'wave' && !window.__ic.state().paused", { virtual, timeoutMs: 60000 });
  const gpu = await evaluate("window.__ic.state().gpu");
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error("Hardware WebGL required: " + gpu);
  // Fixture: the hero cannot die; foes and the boss hold their attacks so the take shows only the emergence.
  await evaluate(`(()=>{const w=window.__ic.world(),l=window.__ic.local();l.autoNext=1e6;l.hp=l.hpMax=1e5;
    window.__xlHold=setInterval(()=>{for(const b of w.beasts.list)if(b.alive)b.attackAt=w.tick+100000;},20);})()`);
}
const summon = "(()=>{const ok=window.__ic.summonBoss(12);return ok;})()";

const stats = list => { const s = list.map(f => f.ms).sort((a, b) => a - b); return { samples: s.length, p50Ms: s[Math.floor(s.length / 2)] ?? null, p95Ms: s[Math.max(0, Math.ceil(s.length * .95) - 1)] ?? null, maxMs: s.at(-1) ?? null }; };
/** One real-clock take; `off` hides the emergence (window.__xlEmergeOff) so the same rise is measured without it. */
async function measureOnce(off) {
  await boot(false);
  await sleep(1500);
  if (off) await evaluate("window.__xlEmergeOff = true");
  const meter = `(()=>{const c=document.querySelector('canvas'),gl=c.getContext('webgl2'),px=new Uint8Array(4),raf=window.requestAnimationFrame.bind(window);
    const m=window.__xlMeter={frames:[],armed:true};
    window.requestAnimationFrame=cb=>raf(t=>{const at=performance.now();cb(t);if(m.armed){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      const e=window.__xlEmerge;m.frames.push({ms:performance.now()-at,age:e?e.age:-2});}});})()`;
  await evaluate(meter);
  await sleep(3000); // before the boss
  if (!await evaluate(summon)) throw new Error("summon refused");
  await until("(window.__xlEmerge?.age ?? -1) >= 0", { timeoutMs: 120000 });
  await until("(window.__xlEmerge?.age ?? -1) > 9.5", { timeoutMs: 60000 });
  const data = await evaluate("(()=>{window.__xlMeter.armed=false;return window.__xlMeter.frames;})()");
  const first = data.findIndex(f => f.age >= 0);
  // The first 0.25 s of the rise holds the model's first-pose hitch (present with or without the emergence).
  return { beforeBoss: stats(data.slice(0, Math.max(0, first)).filter(f => f.age < 0)), rise: stats(data.filter(f => f.age >= .25 && f.age < 5.8)),
    dense: stats(data.filter(f => f.age >= .8 && f.age < 3.2)), bossIdleAfter: stats(data.filter(f => f.age >= 6.3)) };
}
async function measure() {
  const on = await measureOnce(false), off = await measureOnce(true);
  const device = await evaluate("({gpu:window.__ic.state().gpu,quality:window.__ic.state().quality,dpr:devicePixelRatio,w:innerWidth,h:innerHeight})");
  const d = (a, b) => a !== null && b !== null ? +(a - b).toFixed(2) : null;
  const result = { method: "real rAF; sample = one rAF callback's CPU + gl.readPixels(1 px) GPU sync; two takes, emergence on and off (window.__xlEmergeOff)", device,
    on, off, emergenceCostP95Ms: { rise: d(on.rise.p95Ms, off.rise.p95Ms), dense: d(on.dense.p95Ms, off.dense.p95Ms) } };
  await writeFile(join(out, "perf-high-1080p.json"), JSON.stringify(result, null, 2) + "\n");
  console.log("PERF", JSON.stringify({ on: on.dense, off: off.dense, cost: result.emergenceCostP95Ms }));
  return result;
}

async function film() {
  await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
  await boot(true);
  await stepper.tick(60);
  if (!await evaluate(summon)) throw new Error("summon refused");
  await until("(window.__xlEmerge?.age ?? -1) >= 0", { virtual: true, timeoutMs: 240000 });
  frameDir = await capture.createFrames(working, ".frames-emerge-"); // raw frames live under captures/ and are pruned
  filming = true;
  const stills = [], todo = [...PHASES].sort((a, b) => a[1] - b[1]);
  let screen = null;
  while (true) {
    const age = await evaluate("window.__xlEmerge?.age ?? -1");
    if (todo.length && age >= todo[0][1]) {
      const [name] = todo.shift();
      await capture.shot(join(out, name + ".png"), { format: "png" });
      stills.push({ name, age });
      if (name === "4-impact") screen = await evaluate("window.__xlEmerge?.screen() ?? null");
    }
    if (age > 6.2) break;
    if (frames.length > 600) throw new Error("Emergence clock lost (page reloaded?) after 600 frames; age=" + age);
    await stepper.tick();
  }
  filming = false;
  await capture.encode({ out, frameDir, fps: 60, name: "xiangliu-emerge-1080p60.mp4" });
  return { stills, screen };
}

async function sheet(screen) {
  // 3 x 2: the five phases at the play camera (960 x 540 each) and a 2x crop of the impact around the pit (ImageMagick).
  const font = "/System/Library/Fonts/Supplemental/Arial.ttf";
  const cx = Math.round(Math.min(1440, Math.max(480, (screen?.x ?? .5) * 1920))), cy = Math.round(Math.min(810, Math.max(270, (screen?.y ?? .3) * 1080 - 120)));
  const names = PHASES.map(p => p[0]).sort();
  const tile = (args, text) => ["(", ...args, "-font", font, "-pointsize", "34", "-fill", "white", "-undercolor", "#000000a0", "-annotate", "+16+42", ` ${text} `, ")"];
  const tiles = names.map(n => tile([join(out, n + ".png"), "-resize", "960x540"], n.replace(/^\d-/, "").toUpperCase()));
  tiles.push(tile([join(out, "4-impact.png"), "-crop", `960x540+${cx - 480}+${cy - 270}`, "+repage"], "IMPACT 2x crop"));
  const row = list => ["(", ...list.flat(), "+append", ")"];
  await run("/opt/homebrew/bin/magick", [...row(tiles.slice(0, 3)), ...row(tiles.slice(3)), "-append", "-quality", "88", join(out, "xiangliu-emerge-5-phase-sheet.jpg")]);
}

let cleaning = false;
async function cleanup() {
  if (cleaning) return; cleaning = true;
  try { await capture.cleanup(); } finally { try { await closeProcess(vite); } finally { await rm(profile, { recursive: true, force: true }); } }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  await mkdir(out, { recursive: true }); await mkdir(working, { recursive: true });
  await writeFile(join(working, "ABOUT.md"), "purpose: ảnh thô tạm của lượt chụp Tương Liễu trồi lên (tự xoá sau khi dựng clip)\nmade-by: Claude, 06/12/2026\ndoc: owner-review/2026-12-06/tu-tien/xiangliu-emerge/ABOUT.md\ndelete-when: Sau khi chủ dự án duyệt hiệu ứng trồi lên\n");
  await startVite();
  await capture.start();
  const perf = process.env.SKIP_PERF ? null : await measure();
  const take = await film();
  await sheet(take.screen);
  await writeFile(join(out, "capture.json"), JSON.stringify({ perf, ...take, frames: frames.length, exceptions, networkErrors }, null, 2) + "\n");
  if (exceptions.length || networkErrors.some(e => String(e).includes("/fx/xiangliu/"))) throw new Error("Runtime/asset errors: " + JSON.stringify({ exceptions, networkErrors }).slice(0, 2000));
  console.log("PASS: " + out);
} catch (error) {
  await writeFile(join(out, "error.json"), JSON.stringify({ error: String(error.stack), exceptions, networkErrors }, null, 2) + "\n").catch(() => {});
  await capture.shot(join(out, "error.jpg")).catch(() => {});
  console.error(error.stack); process.exitCode = 1;
} finally { await cleanup(); }
