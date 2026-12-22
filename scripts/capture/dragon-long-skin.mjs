// Long-dragon skin capture (07/12, ?skin=long) on the v3 motion; adapted from dragon-motion-v3.mjs.
// Dragon motion demo v3 capture (06/12 evening): per skill one play-camera clip and one top-view clip with the drawn
// head paths, 1280×720 @ 30 fps, fixed-step frames; a contact sheet per clip for review. Run via .local/bin/heavy.sh --gpu.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const review = resolve(game, "../../../typing-game-review");
const ROUND = process.env.ROUND ?? "1";
const out = join(review, "captures/tu-tien/dragon-long-skin/round-" + ROUND);
const raw = join(out, "frames");
const url = process.env.URL ?? "http://127.0.0.1:3008/dragon-motion.html?ui=0&v=3&skin=" + (process.env.SKIN ?? "long");
const SUFFIX = "", ONLY = process.env.ONLY;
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
  const names = { 1: "song-long", 2: "bat-hoang", 3: "cuu-long" };
  for (const mode of (process.env.MODES ?? "1,2").split(",").map(Number)) for (const cam of (process.env.CAMS ?? "play").split(",")) {
    const name = `${mode}-${names[mode]}${cam === "top" ? "-top" : ""}`;
    if (ONLY && !name.includes(ONLY)) continue;
    const dir = join(raw, name); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
    await ev(`window.__dragon.cam(${JSON.stringify(cam)}); window.__dragon.mode(${mode}); window.__dragon.step(0)`);
    let f = 0, after = -1;
    for (; f < 30 * 12; f++) {
      await ev("window.__dragon.step(1/30)");
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      writeFileSync(join(dir, String(f).padStart(4, "0") + ".jpg"), Buffer.from(shot.data, "base64"));
      const st = await ev("window.__dragon.state()");
      if (after < 0 && st.v3.every(d => d.hitAt !== undefined)) after = f;
      if (after >= 0 && f - after >= 36) break;
    }
    const clip = join(out, `dragon-${name}${SUFFIX}.mp4`);
    if (spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", join(dir, "%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", clip]).status) throw new Error("ffmpeg " + name);
    // Contact sheet: 12 evenly spaced frames, 4×3, for review.
    const n = f + 1, step = Math.max(1, Math.floor(n / 12));
    spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", clip, "-vf", `select='not(mod(n\\,${step}))',scale=640:-1,tile=4x3`, "-frames:v", "1", join(out, `${name}-sheet.jpg`)]);
    if (mode === 1 && cam === "play") {
      const born = 0, mid = Math.floor((after > 0 ? after : f) * .6);
      const board = url.includes("skin=board"), end = after > 0 ? after : f;
      for (const [k, i] of board ? [["release", 20], ["flight", Math.floor(end * .42)], ["impact", Math.min(f, after + 12)]] : [["release", born + 45], ["flight", mid], ["impact", Math.min(f, after + 4)]]) copyFileSync(join(dir, String(i).padStart(4, "0") + ".jpg"), join(out, `still-${k}.jpg`));
    }
    results[name] = { frames: n, seconds: +(n / 30).toFixed(2), state: await ev("window.__dragon.state()") };
    console.log(name, n, "frames");
  }
  writeFileSync(join(out, "metrics.json"), JSON.stringify(results, null, 2));
  rmSync(raw, { recursive: true, force: true });
} finally {
  socket?.close(); browser.kill("SIGTERM"); await sleep(800); rmSync(profile, { recursive: true, force: true });
}
