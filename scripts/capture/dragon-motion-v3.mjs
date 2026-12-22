// Dragon motion demo v3 capture (06/12 evening): per skill one play-camera clip and one top-view clip with the drawn
// head paths, 1280×720 @ 30 fps, fixed-step frames; a contact sheet per clip for review. Run via .local/bin/heavy.sh --gpu.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const review = resolve(game, "../../../typing-game-review");
const xa = process.argv.includes("--xa151");
const topic = join(review,"captures/tu-tien/twin-dragon-xa151");
const out = xa ? topic : process.env.OUT ?? join(review, "owner-review/2026-12-06/tu-tien/dragon-motion-demo");
const raw = xa ? topic : process.env.RAW ?? join(review, "captures/tu-tien/dragon-motion-demo/v3");
const url = process.env.URL ?? (xa ? "http://127.0.0.1:44151/dragon-motion.html?v=xa151&ui=0&fixed=1&dpr=1" : "http://127.0.0.1:3008/dragon-motion.html?ui=0&v=3");
const SUFFIX = process.env.SUFFIX ?? "-v3", ONLY = process.env.ONLY;
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const d of [out, raw]) mkdirSync(d, { recursive: true });
const profile = mkdtempSync(join("/tmp", "dragon-motion-chrome-"));
const browser = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--use-mock-keychain", "--password-store=basic",
  "--disable-features=DialMediaRouteProvider", "--mute-audio", ...(xa ? ["--enable-webgl-developer-extensions"] : []), "--use-angle=metal", "--enable-gpu", "about:blank"], { stdio: "ignore" });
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
  if (xa) await captureTwin();
  else await captureV3();
} finally {
  socket?.close(); browser.kill("SIGTERM"); await sleep(800); rmSync(profile, { recursive: true, force: true });
}

async function captureV3() {
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  for (let i = 0; i < 300 && !(await ev("Boolean(window.__dragon?.ready)").catch(() => false)); i++) await sleep(100);
  await ev("window.__dragon.pause(true)");
  const names = { 1: "song-long", 2: "bat-hoang", 3: "cuu-long" };
  for (const mode of [1, 2, 3]) for (const cam of ["play", "top"]) {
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
    spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", clip, "-vf", `select='not(mod(n\\,${step}))',scale=640:-1,drawtext=text='%{n}':x=8:y=8:fontsize=22:fontcolor=white,tile=4x3`, "-frames:v", "1", join(raw, `${name}-sheet.jpg`)]);
    results[name] = { frames: n, seconds: +(n / 30).toFixed(2), state: await ev("window.__dragon.state()") };
    console.log(name, n, "frames");
  }
  writeFileSync(join(raw, `metrics${SUFFIX}.json`), JSON.stringify(results, null, 2));
}

// heavy.sh --gpu node scripts/capture/dragon-motion-v3.mjs --xa151 --perf
// Keep this browser and profile through all review rounds. stdin: r1..r5, perf, quit.
async function captureTwin() {
  console.log("Chrome", profile);
  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  socket.addEventListener("message", ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === "Runtime.exceptionThrown" || (m.method === "Runtime.consoleAPICalled" && m.params.type === "error"))
      console.error(data.slice(0, 1800));
  });
  const board = join(game, "art-src/lab/vfx/dragon-vfx/long/board-twin-3pha.v2.jpg");
  const run = (cmd, args) => {
    const r = spawnSync(cmd, args, { cwd: topic, encoding: "utf8" });
    if (r.status !== 0) throw Error(cmd + " " + r.stderr);
  };
  async function load(extra = "") {
    await send("Page.navigate", { url: "about:blank" });
    await sleep(180);
    await send("Page.navigate", { url: url + extra });
    for (let i = 0; i < 300; i++) {
      if (await ev("!!window.__dragon?.ready").catch(() => false)) {
        await ev("window.__dragon.pause(true);window.__dragon.seek(0)");
        return;
      }
      await sleep(100);
    }
    throw Error("Lab not ready");
  }
  async function record(name) {
    const encoder = spawn(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-framerate",
        "30",
        "-vcodec",
        "mjpeg",
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        name + ".mp4",
      ],
      { cwd: topic, stdio: ["pipe", "ignore", "inherit"] },
    );
    const done = once(encoder, "close");
    const ticks = [];
    try {
      for (let i = 0; i <= 165; i++) {
        const st = await ev(`__dragon.seek(${i}/30);__dragon.state()`);
        ticks.push({ frame: i, heads: st.v3, calls: st.drawCalls, triangles: st.triangles });
        const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 96 });
        if (!encoder.stdin.write(Buffer.from(shot.data, "base64"))) await once(encoder.stdin, "drain");
        if (i % 45 === 0) console.log(name, i);
      }
    } finally {
      encoder.stdin.end();
    }
    if ((await done)[0]) throw Error("encoder failed");
    writeFileSync(join(topic, name + ".json"), JSON.stringify({ state: await ev("__dragon.state()"), ticks }));
    const sheet = (label, select, scale, tile) =>
      run("ffmpeg", [
        "-y",
        "-loglevel",
        "error",
        "-i",
        name + ".mp4",
        "-vf",
        `select='${select}',${scale},tile=${tile}`,
        "-frames:v",
        "1",
        "-q:v",
        "1",
        name + "-" + label + ".jpg",
      ]);
    const pick = (frames) => frames.map((i) => "eq(n," + i + ")").join("+");
    sheet("motion", "not(mod(n,7))", "scale=480:270", "4x6");
    sheet("phases", pick([11, 18, 43, 58, 73, 96, 109, 116, 120, 124, 130, 141]), "scale=760:428", "3x4");
    sheet("triptych", pick([40, 101, 124]), "scale=920:518,crop=920:513", "3x1");
    sheet("body", pick([59, 91]), "crop=1400:800", "1x2");
    run("magick", [board, name + "-triptych.jpg", "-append", "-quality", "95", name + "-board.jpg"]);
  }
  const input = createInterface({ input: process.stdin });
  console.log("Ready for r1..r5, perf or quit");
  for await (const line of input) {
    const [cmd, extra = ""] = line.trim().split(" ");
    if (cmd === "quit") break;
    try {
      await load(extra);
      if (/^r[1-5]$/.test(cmd)) await record(cmd);
      if (cmd === "perf") {
        const data = await ev("__dragon.bench()");
        writeFileSync(join(topic, "perf.json"), JSON.stringify(data, null, 2));
        console.log(JSON.stringify(data).slice(0, 1700));
      }
      console.log("done", cmd, JSON.stringify(await ev("__dragon.state()")).slice(0, 850));
    } catch (err) {
      console.error(err);
    }
  }
  input.close();
  process.stdin.pause();
}
