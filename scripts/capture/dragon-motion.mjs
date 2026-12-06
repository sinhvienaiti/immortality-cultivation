// Energy dragon motion demo capture (06/12): fixed-step frames from the play camera, 1280×720 @ 30 fps, one clip per
// mode plus a neck close-up on the coil, then a frame-time bench (24 dragons + 200 foes). Run via .local/bin/heavy.sh --gpu.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const review = resolve(game, "../../../typing-game-review");
const out = join(review, "owner-review/2026-12-06/tu-tien/dragon-motion-demo");
const raw = join(review, "captures/tu-tien/dragon-motion-demo");
const url = process.env.URL ?? "http://127.0.0.1:3008/dragon-motion.html?ui=0";
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const d of [out, raw]) mkdirSync(d, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "dragon-motion-chrome-"));
const browser = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "--no-first-run", "--use-angle=metal", "--enable-gpu", "about:blank"], { stdio: "ignore" });
let socket, next = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((ok, fail) => { const id = ++next; pending.set(id, m => m.error ? fail(new Error(JSON.stringify(m.error))) : ok(m.result)); socket.send(JSON.stringify({ id, method, params })); });
const ev = async e => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value; };
const results = {};
try {
  const active = join(profile, "DevToolsActivePort");
  for (let i = 0; !existsSync(active) && i < 100; i++) await sleep(100);
  const port = readFileSync(active, "utf8").split("\n")[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(ok => socket.addEventListener("open", ok, { once: true }));
  socket.addEventListener("message", ({ data }) => { const m = JSON.parse(data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  for (let i = 0; i < 300 && !(await ev("Boolean(window.__dragon?.ready)").catch(() => false)); i++) await sleep(100);
  await ev("window.__dragon.pause(true)");
  const clips = [["1-dive", 1, "play", Number(process.env.DIVE_S ?? 2.2), Number(process.env.DIVE_STILL ?? .55)], ["2-coil", 2, "play", Number(process.env.COIL_S ?? 2.9), Number(process.env.COIL_STILL ?? 1.7)], ["3-burst", 3, "play", 2.4, .75], ["4-sea", 4, "play", 3.4, 1.0], ["5-coil-neck", 2, "neck", Number(process.env.COIL_S ?? 2.4), Number(process.env.COIL_STILL ?? 1.7)]];
  for (const [name, mode, cam, secs, still] of clips) {
    const dir = join(raw, name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
    await ev(`window.__dragon.cam(${JSON.stringify(cam)}); window.__dragon.mode(${mode}); window.__dragon.step(0)`);
    const n = Math.round(secs * 30);
    for (let f = 0; f < n; f++) {
      await ev("window.__dragon.step(1/30)");
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      writeFileSync(join(dir, String(f).padStart(4, "0") + ".jpg"), Buffer.from(shot.data, "base64"));
    }
    const clip = join(out, `dragon-${name}${process.env.SUFFIX ?? ""}.mp4`);
    if (spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", join(dir, "%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", clip]).status) throw new Error("ffmpeg " + name);
    copyFileSync(join(dir, String(Math.round(still * 30)).padStart(4, "0") + ".jpg"), join(out, `dragon-${name}${process.env.SUFFIX ?? ""}.jpg`));
    results[name] = await ev("window.__dragon.state()");
    console.log(name, n, "frames");
  }
  await ev("window.__dragon.cam('play'); window.__dragon.mode(4); window.__dragon.crowd(200); window.__dragon.step(.8)");
  results.bench24x200 = await ev("window.__dragon.bench(120)");
  results.bench24x200.state = await ev("window.__dragon.state()");
  writeFileSync(join(out, `metrics${process.env.SUFFIX ?? ""}.json`), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results.bench24x200));
} finally {
  socket?.close(); browser.kill("SIGTERM"); await sleep(800); rmSync(profile, { recursive: true, force: true });
}
