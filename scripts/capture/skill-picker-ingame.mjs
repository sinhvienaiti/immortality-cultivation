#!/usr/bin/env node
// skills3-ingame P6: the four-slot picker and the skill bar in the real page.
// Run: ../../.local/bin/heavy.sh --gpu node scripts/capture/skill-picker-ingame.mjs [out folder]
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "../..");
const out = resolve(process.argv[2] ?? join(root, "../../../typing-game-review/captures/tu-tien/skills3-ingame/P6"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
await mkdir(out, { recursive: true });
const vite = await createServer({ root, configFile: join(root, "vite.config.ts"), logLevel: "error", cacheDir: await mkdtemp(join(tmpdir(), "p6-vite-")),
  server: { host: "127.0.0.1", port: 3047, strictPort: false, hmr: false, watch: null } });
await vite.listen();
const base = "http://127.0.0.1:" + vite.httpServer.address().port;
const profile = await mkdtemp(join(tmpdir(), "p6-chrome-"));
const chrome = spawn(process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--mute-audio", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const report = { base, sizes: [], errors: [] };
try {
  const ws = await new Promise((done, fail) => {
    let log = "";
    chrome.stderr.on("data", (part) => { log += part; const hit = /ws:\/\/[^\s]+/.exec(log); if (hit) done(hit[0]); });
    setTimeout(() => fail(new Error("Chrome did not start: " + log)), 20000);
  });
  const port = new URL(ws).port;
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((target) => target.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { waiting.get(message.id)?.(message); waiting.delete(message.id); }
    else if (message.method === "Runtime.exceptionThrown") report.errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    else if (message.method === "Network.responseReceived" && message.params.response.status >= 400) report.errors.push(message.params.response.status + " " + message.params.response.url);
  };
  const send = (method, params = {}) => new Promise((done, fail) => { const n = ++id; waiting.set(n, (m) => (m.error ? fail(new Error(method + ": " + m.error.message)) : done(m.result))); socket.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? expression);
    return result.result.value;
  };
  const until = async (expression, ms = 60000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await evaluate(expression)) return; await sleep(50); } throw new Error("timed out: " + expression + " " + JSON.stringify(await evaluate("window.__ic?.state()"))); };
  const click = async (selector) => {
    const p = await evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});n.scrollIntoView({block:"nearest"});const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...p, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
    await sleep(60);
  };
  const press = async (code, key, vk) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, code, key, windowsVirtualKeyCode: vk }); await sleep(60); };
  const shot = async (name) => { const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); await writeFile(join(out, name + ".jpg"), Buffer.from(data, "base64")); };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const measure = () => evaluate(`(()=>{
    const p=document.querySelector(".ic-loadout"),r=p.getBoundingClientRect(),g=p.querySelector(".ic-loadout__grid"),bar=document.querySelector("#ic-quyet .ic-bq").getBoundingClientRect();
    const cut=[...p.querySelectorAll("strong,small,.ic-loadout__blurb,.ic-loadout__where,p,h2,h3,button")].filter(n=>n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).display!=="inline").map(n=>n.className||n.textContent.slice(0,30));
    const outside=[...p.querySelectorAll(".ic-loadout__slot,.ic-loadout__done,.ic-loadout__title,.ic-loadout__hint")].filter(n=>{const b=n.getBoundingClientRect();return b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1}).map(n=>n.className);
    return {w:innerWidth,h:innerHeight,panel:[r.left,r.top,r.right,r.bottom].map(Math.round),barTop:Math.round(bar.top),cols:getComputedStyle(g).gridTemplateColumns.split(" ").length,grid:{client:g.clientHeight,scroll:g.scrollHeight},cut,outside,fits:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=bar.top+1};})()`);
  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable");
  await size(1280, 720);
  await send("Page.navigate", { url: base + "/?mode=heart&debug=1&q=high&wpm=35&seed=1&four=nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,van-kiem" });
  await until("window.__ic?.ready === true", 120000);
  await evaluate("document.body.click()"); await press("ShiftLeft", "Shift", 16);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused");
  await shot("01-prep-1280");
  await click(".ic-change-skill");
  const tick = await evaluate("window.__ic.state().tick");
  await sleep(1200);
  report.pausedTicks = await evaluate("window.__ic.state().tick") - tick;
  report.sizes.push(await measure()); await shot("02-open-1280");
  await click('[data-pick-slot="3"]'); await click('[data-pick-skill="lac-kiem-tran"]');
  await click('[data-pick-slot="2"]'); await click('[data-pick-skill="thien-ha-kiem-vu"]');
  report.afterTwo = await evaluate("window.__ic.world().seats[0].loadout.skills");
  report.readyWhileOpen = await evaluate("window.__ic.ready");
  await sleep(300); await shot("03-two-picks-1280"); report.sizes.push(await measure());
  for (const [w, h, scale, name] of [[1280, 720, 1.5, "04-text150-1280"], [1920, 1080, 1, "05-open-1920"], [1024, 640, 1, "06-open-1024"]]) {
    await size(w, h); await evaluate(`document.documentElement.style.setProperty("--ic-text-scale","${scale}");dispatchEvent(new Event("resize"))`); await sleep(500);
    report.sizes.push({ scale, ...(await measure()) }); await shot(name);
  }
  await size(1280, 720); await evaluate('document.documentElement.style.setProperty("--ic-text-scale","1");dispatchEvent(new Event("resize"))'); await sleep(300);
  await press("Enter", "Enter", 13);
  report.phaseAfterEnter = await evaluate("window.__ic.state().phase");
  const closed = Date.now();
  await press("Escape", "Escape", 27);
  await until("window.__ic.ready === false", 3000).catch(() => { report.noWarm = true; });
  await until("window.__ic.ready === true"); report.warmMs = Date.now() - closed;
  report.menu = await evaluate("window.__ic.state().menu");
  await sleep(400); await shot("07-bar-1280");
  // Two energy skills: finish one word, the other goes back to "Energy 100/100".
  await press("Enter", "Enter", 13);
  await until("window.__ic.state().phase === 'wave'", 30000);
  report.replaySame = await evaluate("window.__ic.replayCheck()?.same"); // before the bar is filled by hand
  await evaluate("window.__ic.world().seats[0].chanNguyenPm = 100000");
  await until("window.__ic.words().slots[1].text !== '' && window.__ic.words().slots[1].state === 'ready'", 20000);
  await sleep(200); await shot("08-both-energy-words");
  const word = await evaluate("window.__ic.words().slots[1].text");
  for (const letter of word) await press("Key" + letter.toUpperCase(), letter, letter.toUpperCase().charCodeAt(0));
  await sleep(700);
  report.energy = await evaluate("window.__ic.words().slots.filter((_,i)=>i===1||i===4).map(({label,state,note,text})=>({label,state,note,text}))");
  await shot("09-one-energy-ready");
  report.words = await evaluate("window.__ic.words().slots.map(({label,skill,state})=>({label,skill,state}))");
  socket.close();
} catch (error) { report.failed = String(error.stack ?? error); }
finally {
  chrome.kill(); await vite.close(); await sleep(800);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  await rm(vite.config.cacheDir, { recursive: true, force: true }).catch(() => {});
  await writeFile(join(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
}
