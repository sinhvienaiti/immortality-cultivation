// xa72: one silent browser, serial timing/capture jobs, actual lab audio graph.
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createCapture, run } from "./lib/capture-core.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reviewRoot = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = reviewRoot + "/captures/tu-tien/ice-meteor-rain-xa72";
process.env.TMPDIR = "/tmp";
await mkdir(out, { recursive: true });
await writeFile(out + "/ABOUT.md", "purpose: Sửa trầm phóng và đo hiệu năng xa72.\nmade-by: Codex, làn A, 04/12/2026\ndoc: docs/codex-queue/xa72-report.md\ndelete-when: Chủ đã nghe và xem số đo.\n");
const exceptions = [], networkErrors = [];
const vite = await createServer({ root, configFile: root + "/vite.config.ts", configLoader: "runner",
  cacheDir: "/tmp/xa72-vite-cache", server: { host: "127.0.0.1", port: 3057, strictPort: true, hmr: false, watch: null } });
const cap = createCapture({ root, reviewRoot, headless: true, exceptions, networkErrors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (command, args, opts) => spawn(command, [...args.slice(0, -1), "--mute-audio", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--use-angle=metal", "--ignore-gpu-blocklist", args.at(-1)], opts) });
const meter = `(()=>{const native=requestAnimationFrame;window.__meter={armed:false,frames:[],cpu:[],gpu:[],calls:[],triangles:[],disjoint:0,pending:[],free:[],last:0};window.requestAnimationFrame=cb=>native(now=>{const m=__meter;if(!m.armed||cb.name!=='loop')return cb(now);const r=__lab.iceMeteorRain.renderer,gl=r.getContext(),e=gl.getExtension('EXT_disjoint_timer_query_webgl2');if(e){while(m.pending.length&&gl.getQueryParameter(m.pending[0],gl.QUERY_RESULT_AVAILABLE)){const q=m.pending.shift();if(gl.getParameter(e.GPU_DISJOINT_EXT))m.disjoint++;else m.gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);m.free.push(q);}}const q=e&&m.pending.length<8?(m.free.pop()||gl.createQuery()):null;if(q)gl.beginQuery(e.TIME_ELAPSED_EXT,q);const t=performance.now();cb(now);m.cpu.push(performance.now()-t);m.calls.push(r.info.render.calls);m.triangles.push(r.info.render.triangles);if(m.last)m.frames.push(now-m.last);m.last=now;if(q){gl.endQuery(e.TIME_ELAPSED_EXT);m.pending.push(q);}});})();`;
let closing = false, busy = false;
async function close() {
  if (closing) return; closing = true;
  const profile = cap.profile;
  try { await cap.cleanup(); } finally { await vite.close(); }
  await writeFile(out + "/cleanup-xa72.json", JSON.stringify({ profile, browserClosed: true, viteClosed: true, exceptions, networkErrors }, null, 2));
}
process.on("SIGTERM", () => close().finally(() => process.exit(0)));
process.on("SIGINT", () => close().finally(() => process.exit(0)));
await vite.listen(); await cap.start();
await cap.send("Page.addScriptToEvaluateOnNewDocument", { source: meter });
async function load(quality = "high", fixed = false) {
  vite.moduleGraph.invalidateAll();
  await cap.send("Network.setCacheDisabled", { cacheDisabled: true });
  const url = `http://127.0.0.1:3057/skills-lab.html?q=${quality}&dpr=1&ui=0&probe=0&fixed=${fixed ? 1 : 0}&xa72=${Date.now()}`;
  await cap.send("Page.navigate", { url });
  await new Promise(r => setTimeout(r, 800));
  await cap.waitFor(`location.href===${JSON.stringify(url)} && window.__lab?.ready && __lab.auraInfo().quality===${JSON.stringify(quality)}`, { label: "ice meteor lab", timeoutMs: 20000 });
  return cap.evaluate("__lab.iceMeteorRain.state()");
}
async function performance(label) {
  const result = { machine: "Mac mini M4", viewport: [1920, 1080], dpr: 1,
    method: "xa70 native rAF; 8.3 s warmup, 8 s idle, 24 s/three casts; full-frame ANGLE Metal GPU queries, no captures" };
  for (const quality of ["medium", "high"]) {
    await load(quality);
    await cap.evaluate("__lab.iceMeteorRain.audio.enabled=false;__lab.iceMeteorRain.crowd(200);__lab.iceMeteorRain.cast();new Promise(r=>setTimeout(r,8300))");
    const measure = (active, seconds) => cap.evaluate(`new Promise(resolve=>{const m=__meter;for(const k of ['frames','cpu','gpu','calls','triangles'])m[k]=[];m.disjoint=0;m.last=0;m.armed=true;${active ? "__lab.iceMeteorRain.cast();const casts=setInterval(()=>__lab.iceMeteorRain.cast(),8000);" : ""}setTimeout(()=>{m.armed=false;${active ? "clearInterval(casts);" : ""}const stats=a=>{a.sort((x,y)=>x-y);return {n:a.length,p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],p99:a[Math.ceil(a.length*.99)-1],max:a.at(-1)}};resolve({frames:stats(m.frames),cpu:stats(m.cpu),gpu:stats(m.gpu),drawCalls:stats(m.calls),triangles:stats(m.triangles),disjoint:m.disjoint,state:__lab.iceMeteorRain.state(),url:location.href});},${seconds * 1000})})`, 50000);
    result[quality] = { baseline: await measure(false, 8), active: await measure(true, 24) };
    await writeFile(out + `/performance-${label}-xa72.json`, JSON.stringify(result, null, 2));
    console.log("PERF", label, quality, JSON.stringify(result[quality].active));
  }
  return result;
}
async function capture(label, video = false) {
  await load("high", true);
  await cap.evaluate("__lab.iceMeteorRain.audio.enabled=false;__lab.iceMeteorRain.crowd(18);__lab.iceMeteorRain.cast();__lab.step(490);__lab.reset();__lab.soundRecord()");
  await cap.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", text: "m" });
  await cap.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM" });
  await cap.evaluate("__lab.iceMeteorRain.audio.unlock()");
  await cap.evaluate("Math.random=(()=>{let s=72;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}})();__lab.iceMeteorRain.audio.record();__lab.iceMeteorRain.audio.enabled=true;__lab.iceMeteorRain.cast();__lab.step(0)");
  const frames = video ? await cap.createFrames(out, "raw-xa72-") : null;
  for (let frame = 0; frame < 600; frame++) {
    if (frame === 300) await cap.evaluate("__lab.iceMeteorRain.cast()");
    if (frames) await cap.shot(frames + "/" + String(frame).padStart(6, "0") + ".jpg");
    if ([30, 52, 62, 90, 165].includes(frame)) await cap.shot(out + `/${label}-phase-${frame}-xa72.png`, { format: "png" });
    await cap.evaluate("__lab.step(2)");
    if (frame % 150 === 0) console.log("FRAME", label, frame);
  }
  await writeFile(out + `/${label}-events-xa72.json`, JSON.stringify(await cap.evaluate("({takes:__lab.iceMeteorRain.audio.takes(),state:__lab.iceMeteorRain.state()})"), null, 2));
  for (const [name, roles] of [["mix", null], ["release", ["release", "releaseBody", "releaseLow"]], ["impact", ["head", "body", "low", "tail"]]]) {
    const data = await cap.evaluate(`__lab.iceMeteorRain.audio.render(20,${JSON.stringify(roles ?? undefined)})`, 120000);
    await writeFile(out + `/${label}-${name}-xa72.wav`, Buffer.from(data, "base64"));
  }
  if (frames) await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-framerate", "30", "-i", frames + "/%06d.jpg", "-i", out + `/${label}-mix-xa72.wav`, "-t", "20", "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-pix_fmt", "yuv420p", "-af", "volume=-1dB", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-threads", "4", out + "/ice-meteor-rain-sfx-xa72.mp4"]);
  return { label, frames };
}
const server = http.createServer(async (req, res) => {
  if (busy) { res.writeHead(409); res.end("One GPU job at a time"); return; }
  busy = true;
  try {
    let body = ""; for await (const part of req) body += part;
    const a = body ? JSON.parse(body) : {}; let value;
    if (req.url === "/performance") value = await performance(a.label);
    else if (req.url === "/capture") value = await capture(a.label, a.video);
    else if (req.url === "/eval") value = await cap.evaluate(a.code, 120000);
    else if (req.url === "/close") { await close(); server.close(); value = true; }
    else throw new Error("Unknown route");
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ value }));
  } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.stack })); }
  finally { busy = false; }
}).listen(3058, "127.0.0.1");
console.log("XA72_READY", cap.profile);
