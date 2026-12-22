// Dragon tube lab capture (07/12): play + side camera at 4 fixed flight times, 1280x720, plus contact sheets.
// Run via .local/bin/heavy.sh --gpu. Dev server on 3008.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = resolve(game, "../../../typing-game-review/captures/tu-tien/dragon-tube/" + (process.env.ROUND ?? "r3"));
const url = process.env.URL ?? "http://127.0.0.1:3008/dragon-tube-lab.html?pause=1";
const TIMES = (process.env.TIMES ?? "1,3,5,7").split(",").map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "prof-dragon-tube-"));
const browser = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "--no-first-run", "--use-angle=metal", "--enable-gpu", "about:blank"], { stdio: "ignore" });
let socket, next = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((ok, fail) => { const id = ++next; pending.set(id, m => m.error ? fail(new Error(JSON.stringify(m.error))) : ok(m.result)); socket.send(JSON.stringify({ id, method, params })); });
const ev = async e => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result?.value; };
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
  for (let i = 0; i < 300 && !(await ev("Boolean(window.__lab?.ready)").catch(() => false)); i++) await sleep(100);
  for (let i = 0; i < 200 && !(await ev("window.__lab.info.head.loaded")); i++) await sleep(100);
  await sleep(3000); // textures + HDRI
  const files = {};
  for (const cam of (process.env.CAMS ?? "play,side").split(",")) {
    files[cam] = [];
    for (const t of TIMES) {
      await ev(`window.__lab.cam(${JSON.stringify(cam)}); window.__lab.set(${t})`); await sleep(300);
      await ev(`window.__lab.set(${t})`);
      const shot = await send("Page.captureScreenshot", { format: "png" });
      const f = join(out, `${cam}-t${t}.png`); writeFileSync(f, Buffer.from(shot.data, "base64")); files[cam].push(f);
    }
    const args = []; for (const f of files[cam]) args.push("-i", f);
    spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args, "-filter_complex",
      files[cam].map((_, i) => `[${i}]scale=640:-1,drawtext=text='${cam} t=${TIMES[i]}s':x=8:y=8:fontsize=22:fontcolor=white[v${i}]`).join(";") + ";" +
      files[cam].map((_, i) => `[v${i}]`).join("") + "xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0", "-frames:v", "1", join(out, `sheet-${cam}.jpg`)]);
  }
  console.log(JSON.stringify({ info: await ev("window.__lab.info"), files }));
} finally {
  browser.kill("SIGKILL"); await sleep(500); rmSync(profile, { recursive: true, force: true }); socket?.close();
}
