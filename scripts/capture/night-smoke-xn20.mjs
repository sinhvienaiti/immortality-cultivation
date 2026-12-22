import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { createCapture, closeProcess, key, sleep, poll } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/night-smoke-xn20");
const url = "http://127.0.0.1:3027/?debug=1&mode=survival&preset=balanced&seed=1&q=medium&review=0&speech=0";
await mkdir(out, { recursive: true });
await writeFile(join(out, "ABOUT.md"), `purpose: Kiểm tra trận Balanced, Pause, Settings, Results và lưu replay trên bản dựng 1280×720.
made-by: Codex xn20
doc: docs/codex-queue/xn20-report.md
delete-when: Khi chủ dự án đã xem xong bằng chứng xn20.
`);
const data = { url, checks: {}, consoleErrors: [], exceptions: [], networkErrors: [], canceled: [] };
const save = () => writeFile(join(out, "smoke.json"), JSON.stringify(data, null, 2) + "\n");
function check(name, ok, detail) {
  data.checks[name] = { status: ok ? "PASS" : "FAIL", detail };
  console.log(name, data.checks[name]);
}
const capture = createCapture({
  root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions: data.exceptions,
  launch(command, args, options) {
    const child = spawn(command, [...args.map(a => a.startsWith("--window-size") ? "--window-size=1280,720" : a),
      "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--mute-audio"], options);
    const decoder = new StringDecoder();
    const urls = new Map();
    let rest = "";
    child.stdio[4].on("data", chunk => {
      const lines = (rest + decoder.write(chunk)).split("\0");
      rest = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const { method, params: p } = JSON.parse(line);
        if (method === "Runtime.consoleAPICalled" && ["error","assert"].includes(p.type))
          data.consoleErrors.push(p.args.map(a => a.value ?? a.description));
        if (method === "Log.entryAdded" && p.entry.level === "error") data.consoleErrors.push(p.entry.text);
        if (method === "Network.requestWillBeSent") urls.set(p.requestId, p.request.url);
        if (method === "Network.responseReceived" && p.response.status >= 400)
          data.networkErrors.push([p.response.status, p.response.url]);
        if (method === "Network.loadingFailed")
          (p.canceled ? data.canceled : data.networkErrors).push([p.errorText, urls.get(p.requestId)]);
      }
    });
    return child;
  },
});
const { send, evaluate, shot } = capture;
const press = k => key(send, k);
const snap = name => shot(join(out, name + ".png"), { format: "png" });
async function wait(expr, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evaluate(expr, Math.max(1, end - Date.now()))) return;
    await sleep(150);
  }
  throw Error("timeout " + expr);
}
function bot() {
  const ic = window.__ic, w = ic.world();
  ic.setSpeed(4); // Chỉ có hiệu lực ở bản dev.
  window.xn20World = w;
  const timer = setInterval(() => {
    if (ic.world() !== w || ic.state().finished) return clearInterval(timer);
    if (w.cardOffer) ic.send({ type:"card", seat:0, pick:w.cardOffer.pick, choice:"pass" });
    if (w.phase === "prep") return ic.send({ type:"start" });
    if (ic.state().paused) return;
    const words = w.words.live.filter(t => t.seat === 0 && t.kitSlot >= 0 && !t.jammed);
    const word = words.find(t => t.state === "typing") ?? words.find(t => t.state === "ready");
    if (!word) return;
    const letter = word.text[word.typed]?.toLowerCase().charCodeAt(0) - 97;
    const {x,z} = ic.local();
    if (letter >= 0 && letter < 26)
      ic.send({type:"key", seat:0, letter, ms:Math.round(performance.now()), origin:{x,z}, aim:null});
    else ic.send({type:"release", seat:0});
  }, 420);
}
const temp = await mkdtemp("/tmp/xn20-");
const downloads = join(temp, "downloads");
let vite, stage = "preview";
async function smoke() {
  await mkdir(downloads);
  vite = spawn("pnpm", ["exec","vite","preview","--port","3027","--strictPort","--host","127.0.0.1"],
    {cwd:root, detached:true, stdio:["ignore","pipe","inherit"]});
  let output = "";
  vite.stdout.on("data", b => output += b);
  await poll(() => {
    if (vite.exitCode !== null) throw Error("Preview exited");
    return output.includes("3027");
  }, {label:"preview", timeoutMs:15000});
  stage = "boot";
  process.env.TMPDIR = temp;
  await capture.start();
  await send("Log.enable");
  await send("Browser.setDownloadBehavior", {behavior:"allow", downloadPath:downloads}, false);
  await send("Emulation.setDeviceMetricsOverride", {width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate", {url});
  await wait("window.__ic?.state().paceCard || window.__ic?.ready", 60000);
  if (await evaluate("__ic.state().paceCard")) await press("Enter");
  await wait("__ic.ready && !document.querySelector('.ic-boot')", 90000);
  await press("Shift");
  await wait("!__ic.state().paused");
  stage = "Pause xn07/xn12";
  await evaluate("__ic.action('escape')");
  await wait("__ic.state().menu");
  const pause = await evaluate(`(() => {
    const panel = document.querySelector('.ic-menu');
    const rect = panel.getBoundingClientRect();
    const row = [...panel.querySelectorAll('.ic-menu__list .ic-menu__item')].find(b => b.innerText.includes('Difficulty'));
    return {rect:rect.toJSON(), difficulty:row?.innerText, fits:rect.width>0 && rect.height>0 &&
      rect.left>=0 && rect.top>=0 && rect.right<=1280 && rect.bottom<=720};
  })()`);
  check(stage, pause.fits && pause.difficulty?.includes("Balanced"), pause);
  await snap("pause");
  await press("Escape");
  await wait("!__ic.state().paused");
  stage = "Balanced";
  await evaluate("__ic.send({type:'start'})");
  await wait("__ic.state().phase !== 'prep' && __ic.state().tick > 5");
  check(stage, await evaluate("__ic.world().preset === 'balanced'"), await evaluate("__ic.world().preset"));
  stage = "Settings/Sound xn11";
  const visible = await evaluate(`['settings','sound'].map(k => {
    const b = document.querySelector('button[data-panel='+k+']'), r = b?.getBoundingClientRect();
    return !!r && b.checkVisibility({opacityProperty:true,visibilityProperty:true}) && r.width>0 && r.height>0 &&
      r.left>=0 && r.top>=0 && r.right<=1280 && r.bottom<=720;
  })`);
  check(stage, visible.every(Boolean), visible);
  await snap("play");
  if (visible[0]) {
    await evaluate("document.querySelector('button[data-panel=settings]').click()");
    await wait("__ic.state().panel === 'settings'");
    const panel = ".kit-qs__dialog[data-panel=settings]";
    const text = await evaluate(`document.querySelector('${panel}').innerText`);
    check("Typing effects xn11", /Typing effects/i.test(text), text);
    await snap("settings");
    await evaluate(`document.querySelector('${panel} .kit-qs__close').click()`);
  }
  stage = "Results xn01/xn17";
  await wait("!__ic.state().paused");
  await evaluate(`(${bot})()`);
  await save();
  await wait("__ic.state().panel === 'results'", 720000);
  await sleep(1600);
  data.match = await evaluate("(({preset,phase,tick,words,kills,outcome,wave})=>({preset,phase,tick,words,kills,outcome,wave}))(__ic.state())");
  const results = await evaluate(`(() => {
    const root = document.querySelector('[data-ui=results]');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const lines = [];
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (el.checkVisibility() && !el.closest('.ic-book__vi')) lines.push(walker.currentNode.data);
    }
    return lines.join('\\n');
  })()`);
  check(stage, /Beast Cores/i.test(results) && /Gold left/i.test(results) &&
    !/[đĐ\p{M}]/u.test(results.normalize("NFD")) && data.match.words > 0, results);
  await snap("results");
  stage = "Save replay xn05";
  const clicked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('[data-ui=results] button')].find(b => /Save replay/i.test(b.innerText));
    if (!b) return false;
    b.click(); return true;
  })()`);
  if (clicked) {
    try {
      const file = await poll(async () => (await readdir(downloads)).find(f => f.endsWith(".json")),
        {label:"download", timeoutMs:15000});
      const replay = JSON.parse(await readFile(join(downloads,file),"utf8"));
      check(stage, !!replay.header && !!replay.body, {file, keys:Object.keys(replay)});
    } catch (e) { check(stage,false,String(e)); }
  } else check(stage,false,"Thiếu nút đã thêm ở xn05");
  stage = "Enter xn10/xn17";
  await press("Enter");
  await wait("__ic.ready && __ic.world() !== window.xn20World && !__ic.state().finished && __ic.state().panel !== 'results'", 60000);
  check(stage,true,await evaluate("__ic.state().phase"));
}
let timer;
try {
  await Promise.race([smoke(), new Promise((_,reject) => {
    timer = setTimeout(() => reject(Error("timeout")), 880000);
  })]);
} catch (e) {
  check(stage,false,String(e));
  data.lastState = await evaluate("__ic.state()", 1500).catch(() => null);
} finally {
  clearTimeout(timer);
  try { await capture.cleanup(); }
  finally {
    await closeProcess(vite,true);
    await rm(temp,{recursive:true,force:true});
  }
  check("console", !data.consoleErrors.length && !data.exceptions.length, [data.consoleErrors.length,data.exceptions.length]);
  check("network", !data.networkErrors.length && !data.canceled.length, [data.networkErrors.length,data.canceled.length]);
  await save();
  process.exit(Object.values(data.checks).some(c => c.status === "FAIL") ? 1 : 0);
}
