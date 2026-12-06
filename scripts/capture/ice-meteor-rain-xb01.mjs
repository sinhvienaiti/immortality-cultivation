// xb01: one silent browser, serial timing/capture jobs, actual lab audio graph.
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createCapture } from "./lib/capture-core.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reviewRoot = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = reviewRoot + "/captures/tu-tien/ice-meteor-rain-xb01";
process.env.TMPDIR = "/tmp";
await mkdir(out, { recursive: true });
await writeFile(out + "/ABOUT.md", "purpose: Đo âm xb01 trên một Chrome im lặng; dùng lại hình xa72.\nmade-by: Codex, làn A, 07/12/2026\ndoc: docs/codex-queue/xb01-report.md\ndelete-when: Chủ đã nghe và xem số đo.\n");
const exceptions = [], networkErrors = [];
const vite = await createServer({ root, configFile: root + "/vite.config.ts", configLoader: "runner",
  cacheDir: "/tmp/xb01-vite-cache", server: { host: "127.0.0.1", port: 3067, strictPort: true, hmr: false, watch: null } });
const cap = createCapture({ root, reviewRoot, headless: true, exceptions, networkErrors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (command, args, opts) => spawn(command, [...args.slice(0, -1), "--mute-audio", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--use-angle=metal", "--ignore-gpu-blocklist", args.at(-1)], opts) });
let closing = false, busy = false;
async function close() {
  if (closing) return; closing = true;
  const profile = cap.profile;
  try { await cap.cleanup(); } finally { await vite.close(); }
  await writeFile(out + "/cleanup-xb01.json", JSON.stringify({ profile, browserClosed: true, viteClosed: true, exceptions, networkErrors }, null, 2));
}
process.on("SIGTERM", () => close().finally(() => process.exit(0)));
process.on("SIGINT", () => close().finally(() => process.exit(0)));
await vite.listen(); await cap.start();
await cap.send("Page.navigate", { url: "http://127.0.0.1:3067/skills-lab.html?fixed=1&q=high&ui=0" });
// xb01-audio replays the saved xa72 clock even if another lane's visual lab is broken.
const server = http.createServer(async (req, res) => {
  if (busy) { res.writeHead(409); res.end("One GPU job at a time"); return; }
  busy = true;
  try {
    let body = ""; for await (const part of req) body += part;
    const a = body ? JSON.parse(body) : {}; let value;
    if (req.url === "/eval") value = await cap.evaluate(a.code, 120000);
    else if (req.url === "/close") { await close(); server.close(); value = true; }
    else throw new Error("Unknown route");
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ value }));
  } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.stack })); }
  finally { busy = false; }
}).listen(3068, "127.0.0.1");
console.log("XB01_READY", cap.profile);
