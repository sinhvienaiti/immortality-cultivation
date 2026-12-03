// xa71: one silent Chrome for both permitted mix rounds; fixed-step images and the actual browser audio graph.
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdir, writeFile, copyFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createCapture, run } from "./lib/capture-core.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reviewRoot = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = reviewRoot + "/captures/tu-tien/ice-meteor-rain-sfx";
const owner = reviewRoot + "/owner-review/2026-12-04/tu-tien/ice-meteor-rain-sfx";
process.env.TMPDIR = "/tmp";
await mkdir(out, { recursive: true }); await mkdir(owner, { recursive: true });
const exceptions = [], networkErrors = [];
const vite = await createServer({ root, configFile: root + "/vite.config.ts", configLoader: "runner",
  cacheDir: "/tmp/xa71-vite-cache", server: { host: "127.0.0.1", port: 3055, strictPort: true, hmr: false, watch: null } });
const cap = createCapture({ root, reviewRoot, headless: true, autoplay: false, exceptions, networkErrors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (command, args, opts) => spawn(command, [...args.slice(0, -1), "--mute-audio", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--use-angle=metal", "--ignore-gpu-blocklist", args.at(-1)], opts) });
let closing = false;
async function close() { if (closing) return; closing = true; await cap.cleanup(); await vite.close(); }
process.on("SIGTERM", () => close().finally(() => process.exit(0)));
process.on("SIGINT", () => close().finally(() => process.exit(0)));
await vite.listen(); await cap.start();
async function load() {
  vite.moduleGraph.invalidateAll();
  await cap.send("Page.navigate", { url: "http://127.0.0.1:3055/skills-lab.html?fixed=1&q=high&dpr=1&ui=0&probe=0&xa71=" + Date.now() });
  await new Promise(r => setTimeout(r, 500));
  await cap.waitFor("window.__lab?.ready", { label: "xa70 lab", timeoutMs: 20000 });
  // A real input event unlocks the context. No autoplay override is used.
  await cap.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 1000, y: 700, button: "left", clickCount: 1 });
  await cap.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 1000, y: 700, button: "left", clickCount: 1 });
  return cap.evaluate("__lab.iceMeteorRain.state()");
}
async function capture(round, video = true) {
  if (![1, 2].includes(round)) throw new Error("At most two mix rounds");
  await load();
  await cap.evaluate("__lab.iceMeteorRain.audio.enabled = false; __lab.iceMeteorRain.crowd(18); __lab.iceMeteorRain.cast(); __lab.step(490); __lab.reset(); __lab.soundRecord()");
  // Preloaded by lab.ready; unlock on a user gesture, then log visual edges during fixed steps.
  await cap.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", text: "m" });
  await cap.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM" });
  await cap.evaluate("__lab.iceMeteorRain.audio.unlock()");
  const live = await cap.evaluate("__lab.iceMeteorRain.audio.state()");
  await cap.evaluate("__lab.iceMeteorRain.audio.record(); __lab.iceMeteorRain.audio.enabled = true; __lab.iceMeteorRain.cast(); __lab.step(0)");
  const frames = video ? await cap.createFrames(out, "raw-xa71-") : null;
  for (let frame = 0; frame < 600; frame++) {
    if (frame === 300) await cap.evaluate("__lab.iceMeteorRain.cast()");
    if (frames) await cap.shot(frames + "/" + String(frame).padStart(6, "0") + ".jpg", { quality: 80 });
    await cap.evaluate("__lab.step(2)");
    if (frame % 150 === 0) console.log("FRAME", round, frame);
  }
  const takes = await cap.evaluate("__lab.iceMeteorRain.audio.takes()");
  const state = await cap.evaluate("__lab.iceMeteorRain.state()");
  await writeFile(out + `/round-${round}-events.json`, JSON.stringify({ live, takes, state, exceptions, networkErrors }, null, 2));
  for (const [label, roles] of [["mix", null], ["impact", ["head", "body", "low", "tail"]], ["charge", ["gather"]], ["release", ["release"]], ["travel", ["travel"]], ["aftermath", ["sweetener"]]]) {
    const data = await cap.evaluate(`__lab.iceMeteorRain.audio.render(20, ${JSON.stringify(roles ?? undefined)})`, 120000);
    await writeFile(out + `/round-${round}-${label}.wav`, Buffer.from(data, "base64"));
  }
  if (frames) {
    const path = out + `/round-${round}.mp4`;
    await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-framerate", "30", "-i", frames + "/%06d.jpg", "-i", out + `/round-${round}-mix.wav`, "-t", "20", "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-pix_fmt", "yuv420p", "-af", "volume=-1dB", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-threads", "4", path]);
    await copyFile(path, owner + "/ice-meteor-rain-sfx.mp4");
    for (const apply of [false, true]) await run(process.execPath, [root + "/../../tools/capture-prune/prune.mjs", frames, "--min-age-min", "0", "--review-root", reviewRoot, ...(apply ? ["--apply"] : [])]);
    return { path, bytes: (await stat(path)).size, state, live };
  }
  return { state, live };
}
const server = http.createServer(async (req, res) => {
  try {
    let body = ""; for await (const part of req) body += part;
    const a = body ? JSON.parse(body) : {}; let value;
    if (req.url === "/load") value = await load();
    else if (req.url === "/capture") value = await capture(a.round, a.video !== false);
    else if (req.url === "/eval") value = await cap.evaluate(a.code, 120000);
    else if (req.url === "/close") { await close(); server.close(); value = true; }
    else throw new Error("Unknown route");
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ value }));
  } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.stack })); }
}).listen(3056, "127.0.0.1");
console.log("XA71_READY", cap.profile);
