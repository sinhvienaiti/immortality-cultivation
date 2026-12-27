// From the clone: npx vite build, then heavy.sh --gpu node scripts/capture/packaged-xa212.mjs time1 (also time2, time3).
// Run panels and skills1..skills9 on that release too. npx vite build --mode xa212 for bosses only.
// Each invocation owns one browser for <5 minutes. XA212_DIST can point at a separate test build.
import { spawn } from "node:child_process";
import { writeFile, mkdir, readdir, stat, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { createCapture, key, sleep } from "./lib/capture-core.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/load-time/xa225");
const mode = process.argv[2];
if (!/^(?:skills[1-9]|time[1-3]|panels|bosses)$/.test(mode)) throw Error("Expected skills1..skills9, panels, bosses or time1..time3");
const report = { mode, measures: [], checks: [], errors: [], warnings: [], network: [] };
const { network, errors } = report;
const pending = new Map(), active = new Set();
report.http = [];
// CDP transfers worker scripts to child targets. Count actual HTTP responses, including worker fetches.
function audit(s) {
  s.httpServer.prependListener("request", (req, res) => {
    const socket = req.socket, before = socket.bytesWritten;
    const row = { label, method: req.method, path: req.url };
    report.http.push(row);
    active.add(row);
    res.on("finish", () => {
      active.delete(row);
      row.status = res.statusCode;
      row.bytes = socket.bytesWritten - before;
      row.mime = res.getHeader("content-type");
      const path = req.url.split("?")[0];
      if (row.status >= 400 || path.includes("/art-src/") || (row.label !== "dev" && /^\/(?:src|@fs)\//.test(path)) ||
          (/^text\/html/.test(row.mime) && /\.[^/]+$/.test(path) && !path.endsWith(".html"))) errors.push(row);
    });
    res.on("close", () => { if (active.delete(row)) errors.push({ ...row, error: "aborted" }); });
  });
}
let label, base, server, child;
function event({ method, params: p }) {
  if (!method || !p) return;
  const row = pending.get(p.requestId);
  if (method === "Network.requestWillBeSent") {
    const url = p.request.url;
    const next = { label, url: /^(data:|blob:)/.test(url) ? url.slice(0, 80) : url, type: p.type };
    network.push(next);
    pending.set(p.requestId, next);
    if (new URL(url).pathname.includes("/art-src/")) errors.push(next);
  } else if (method === "Network.responseReceived" && row) {
    const { status, mimeType } = p.response;
    Object.assign(row, { status, mimeType });
    const path = new URL(p.response.url).pathname;
    if (status >= 400 || (mimeType === "text/html" && /\.[^/]+$/.test(path) && !/\.html$/.test(path))) errors.push(row);
  } else if (method === "Network.loadingFailed" || method === "Network.loadingFinished") {
    if (method.endsWith("Failed")) errors.push({ ...row, label, error: p.errorText, canceled: p.canceled });
    else if (row) row.bytes = p.encodedDataLength;
    pending.delete(p.requestId);
  } else if (method === "Runtime.consoleAPICalled" || method === "Log.entryAdded") {
    const level = p.entry?.level ?? p.type;
    if (["error", "assert", "warning"].includes(level)) {
      const text = p.entry?.text ?? p.args.map(a => a.value ?? a.description).join(" ");
      (level === "warning" ? report.warnings : errors).push({ label, level, text });
    }
  }
}
function launch(command, args, options) {
  child = spawn(command, ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-back-forward-cache",
    "--disable-features=DialMediaRouteProvider", ...args], options);
  let buffer = "";
  child.stdio[4].setEncoding("utf8").on("data", data => {
    buffer += data;
    for (let n; (n = buffer.indexOf("\0")) >= 0;) {
      const line = buffer.slice(0, n);
      buffer = buffer.slice(n + 1);
      if (line.includes('"method":')) event(JSON.parse(line));
    }
  });
  return child;
}
function observe() {
  const urls = new WeakMap(), read = Response.prototype.arrayBuffer, proto = BaseAudioContext.prototype;
  const decode = proto.decodeAudioData;
  window.audioCheck = { ok: 0, busy: 0, failures: [] };
  Response.prototype.arrayBuffer = async function () {
    const data = await read.call(this);
    urls.set(data, this.url);
    return data;
  };
  proto.decodeAudioData = function (data, ...args) {
    const result = decode.call(this, data, ...args);
    audioCheck.busy++;
    result.then(() => audioCheck.ok++, e => {
      audioCheck.failures.push([urls.get(data), String(e)]);
      console.error("decodeAudioData", urls.get(data), String(e));
    }).finally(() => audioCheck.busy--);
    return result;
  };
  window.slot = n => {
    const words = __ic.world().words;
    return words.live[words.seats[0].slots[n]];
  };
}
const cap = createCapture({ root, reviewRoot, launch, exceptions: errors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const { send, evaluate: ev } = cap;
const press = letter => key(send, letter);
const wait = async (test, ms = 30000) => {
  const deadline = Date.now() + ms;
  do {
    const value = await ev(test).catch(e => { throw Error(test + ": " + e.message); });
    if (value) return value;
    await sleep(30);
  } while (Date.now() < deadline);
  throw Error("Timeout " + test);
};
async function visit(name, path = "/?debug=1&mode=survival&wpm=35&seed=1&q=high") {
  label = name;
  await send("Page.navigate", { url: base + path });
  if (path.startsWith("/?")) {
    await wait("window.__ic?.ready && __ic.state().phase==='prep' && !__ic.state().paused", 55000);
    report.gpu = await ev("__ic.state().gpu");
    if (/swiftshader|software/i.test(report.gpu)) throw Error(report.gpu);
  }
}
async function start() {
  console.log("start", label);
  await press("Enter");
  await wait("__ic.state().phase==='wave' && !__ic.state().countdown && !__ic.state().paused && slot(1)?.state==='ready'");
}
async function finish(result) {
  if (/^(time|skills|bosses)/.test(mode)) {
    await wait("performance.getEntriesByName('boss-warm').length || !__ic.world().stage.boss", 45000);
  }
  await sleep(600);
  await wait("!audioCheck.busy");
  for (let n = 0; active.size && n < 100; n++) await sleep(80);
  if (active.size) throw Error("Pending " + JSON.stringify([...active].slice(-3)));
  const audio = await ev("audioCheck");
  if (!audio.ok || audio.failures.length || audio.busy) errors.push({ label, audio });
  report.checks.push({ label, result, audio });
  console.log(label, result, audio, errors.length);
  await send("Page.navigate", { url: "about:blank" });
  await sleep(200);
  await send("HeapProfiler.collectGarbage");
}
async function measure(name, origin) {
  base = origin;
  await send("Network.clearBrowserCache");
  await visit(name, name === "defense" ? "/?mode=heart&debug=1&wpm=35&seed=1&q=high" : undefined);
  const bytes = () => report.http.filter(r => r.label === name).reduce((n, r) => n + (r.bytes ?? 0), 0);
  const prep = await ev("performance.now()");
  const prepBytes = bytes();
  if (name === "release" && await ev("__ic.world().header.devTools===true")) throw Error("devTools in release");
  await start();
  const letter = await ev("slot(1).text[0]");
  await press(letter);
  const ms = await wait("slot(1).typed===1 && performance.now()");
  report.measures.push({ name, prep, prepBytes, ms, bytes: bytes(), letter, loadout: await ev("__ic.world().seats[0].loadout"), boss: await ev("__ic.world().stage.boss") });
  await finish(report.measures.at(-1));
}
async function size(dir) {
  let bytes = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    bytes += entry.isDirectory() ? await size(file) : (await stat(file)).size;
  }
  return bytes;
}
const origin = s => "http://127.0.0.1:" + s.httpServer.address().port;
const local = { host: "127.0.0.1", port: 4212, strictPort: false };
async function run() {
  await mkdir(out, { recursive: true });
  const outDir = process.env.XA212_DIST ?? "dist";
  server = await preview({ root, build: { outDir }, preview: local, logLevel: "error" });
  base = origin(server);
  audit(server);
  report.packageBytes = await size(resolve(root, outDir));
  process.env.TMPDIR = "/tmp"; // createCapture owns and deletes this fresh Chrome profile.
  await cap.start();
  await send("Log.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + observe.toString() + ")()" });
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  if (/^time[123]$/.test(mode)) {
    const release = base;
    await measure("release", release);
    await measure("defense", release);
  } else await scenarios();
}
const watchdog = setTimeout(() => child?.kill("SIGTERM"), 275000);
try { await run(); }
catch (e) {
  errors.push(String(e));
  console.error(e, await ev("window.__ic?.state()").catch(() => null));
} finally {
  clearTimeout(watchdog);
  try { await cap.cleanup(); }
  catch (e) {
    if (e.code !== "ENOTEMPTY" || !cap.profile?.startsWith("/tmp/capture-619-chrome-")) throw e;
    await rm(cap.profile, { recursive: true, force: true, maxRetries: 6 });
  }
  await server?.close();
  await writeFile(join(out, mode + ".json"), JSON.stringify(report, null, 1));
  console.log(network.length, "requests", report.warnings.length, "warnings", errors.length, "errors", errors.slice(0, 3));
  if (errors.length) process.exitCode = 1;
}

process.exit(process.exitCode ?? 0);

// skills1 through skills9 (three per browser at most). Tick offsets from the skill clocks.
async function scenarios() {
  const groups = [
    [["nhat-tuyen-xuyen-van", 76], ["lac-kiem-tran", 102], ["thien-ha-kiem-vu", 80]],
    [["nguyet-nhan-lien-hoan", 325], ["hoi-kiem-ho-than", 197], ["frost-lance", 567]],
    [["ngu-kiem-giang", 210], ["phi-kiem-tran", 246], ["nhat-tuyen-khai-son", 131]],
    [["thien-ha-tinh-ha", 382], ["phan-than", 96], ["hoa-long", 350]],
    [["thuy-long", 350], ["doc-long", 350], ["tho-long", 350]],
    [["phi-kinh", 461], ["thien-thach", 553], ["kiem-khong", 333]],
    [["ngu-kiem-quyet", 20], ["van-kiem", 319], ["nguyet-nhan-man-nguyet", 330]],
    [["loi-long", 350], ["chuong-ho-the", 240], ["kiem-tho", 260]],
    [["hoa-hai", 225], ["kiem-thuy", 185]],
  ];
  if (mode === "bosses") return bosses();
  if (mode === "panels") return panels();
  const group = groups[Number(mode.slice(6)) - 1];
  for (const [id, tick] of group) await cast(id, tick);
}
async function click(selector) {
  const el = 'document.querySelector(' + JSON.stringify(selector) + ')';
  await wait(el + "?.getClientRects().length");
  console.log("click", selector);
  await ev(el + ".dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}))");
  await sleep(150);
}
async function picture(name) {
  await cap.shot(join(out, name + ".jpg"), { quality: 91 });
}
async function cast(id, age) {
  await visit(id, "/?debug=1&mode=survival&wpm=35&seed=1&q=high&four=nhat-tuyen-xuyen-van,hoi-kiem-ho-than,lac-kiem-tran,thien-ha-kiem-vu");
  await sleep(1300);
  const slot = id === "ngu-kiem-quyet" ? 1 : id === "lac-kiem-tran" ? 2 : 4;
  if (slot !== 1) {
    await click(".ic-change-skill");
    await click('[data-pick-slot="' + slot + '"]');
    const book = await ev("Array.from(document.querySelectorAll('[data-pick-skill]'),b=>b.dataset.pickSkill)");
    if (book.length !== 25 || new Set(book).size !== 25 || !book.includes("hoa-hai") || !book.includes("kiem-thuy") || !book.includes(id)) throw Error("Skill book: " + book);
    report.book = book;
    if (id === "chuong-ho-the") {
      await wait('document.querySelector(".ic-loadout__total")?.textContent === "25 skills"');
      await picture("book");
    }
    await click('[data-pick-skill="' + id + '"]');
    console.log("picked", await ev("__ic.world().seats[0].loadout.skills"));
    await press("Escape");
    await sleep(450);
    await wait("__ic.ready && !__ic.state().panel && __ic.world().seats[0].loadout.skills[" + (slot - 2) + "]==='" + id + "'");
    await ev("document.activeElement.blur()");
  }
  await start();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 640, y: 215 });
  // Give energy words a full meter. Observe the actual resolved event, including its skill id.
  await ev(`(()=>{
    const w=__ic.world(), queue=w.events, push=queue.push;
    w.seats[0].chanNguyenPm=100000;
    window.resolved=[];
    queue.push=function(e){if(e.type==='cast' && e.state==='resolved') resolved.push(e);return push.call(this,e)};
  })()`);
  const word = await wait(`__ic.state().live>0 && slot(${slot})?.state==='ready' && slot(${slot}).text`, 14000);
  // Stage real first-wave targets in reach for the aimed casts (60,000 units per metre).
  await ev(`(()=>{
    const w=__ic.world(), hero=w.heroes[0];
    w.beasts.list.filter(b=>b.alive).slice(0,3).forEach((b,i)=>{
      b.x=hero.x+[0,-2,2][i]*60000; b.z=hero.z-(9+i)*60000;
    });
  })()`);
  console.log(id, slot, word);
  for (const letter of word) { await press(letter); await sleep(90); }
  await sleep(120);
  for (let i = 0; i < 16 && await ev("__ic.world().casts.prepared[0]!=null"); i++) {
    await press(" "); await sleep(180);
  }
  const result = await wait(`resolved.find(e=>e.slot===${slot} && e.skill==='${id}')`, 8500);
  const at = await wait(`__ic.world().tick >= ${result.tick + age} && __ic.world().tick`);
  await picture(id);
  await finish({ id, slot, word, result, at, sounds: await ev("__ic.events().sounds") });
}
async function panels() {
  await visit("panels");
  await ev("__ic.action('shop')");
  await wait("__ic.state().shop");
  await sleep(350);
  await picture("shop");
  await press("Escape");
  await wait("!__ic.state().shop");
  await click('button[data-panel="settings"]');
  await wait("__ic.state().panel==='settings'");
  await picture("settings");
  await finish(["shop", "settings"]);
  await visit("meditation", "/tinh-tu.html?debug=1&wpm=35&seed=1");
  await wait("window.__tt?.state().screen==='home'");
  await press("Enter");
  const state = await wait("__tt.state().screen!=='home' && __tt.state().screen");
  await sleep(500);
  await picture("meditation");
  await finish(state);
}
async function bosses() {
  for (const id of ["thiet-boi-lang-vuong", "tuong-lieu", "taotie"]) {
    await visit(id);
    await start();
    if (!await ev(`__ic.summonBoss(11,'${id}')`)) throw Error("Summon refused: build --mode xa212 and use debug=1");
    await wait(`__ic.world().beasts.list.some(b=>b.alive && b.species==='${id}')`);
    await wait("performance.getEntriesByName('boss-warm').length && __ic.ready && !__ic.state().paused", 45000);
    await sleep(4900);
    await picture(id);
    if (id === "taotie") {
      await ev("__ic.damageBoss(1e8)");
      // Fast-forward to the last wave's cleanup. The game decides victory and shows results.
      await wait(`((w)=>{
        if(w.phase==='wave') w.phase='boss';
        w.spawn.pending.length=0; w.survival.portalCount=0;
        for(const b of w.beasts.list) if(b.alive&&!b.boss)b.alive=false;
        return w.phase==='victory';
      })(__ic.world())`, 15000);
    } else if (id === "tuong-lieu") {
      await ev("__ic.send({type:'down',seat:0})");
      await wait("__ic.state().phase==='defeat'");
    }
    if (id !== "thiet-boi-lang-vuong") {
      await wait("__ic.state().panel==='results'");
      await sleep(750);
      await picture(await ev("__ic.state().phase"));
    }
    await finish(await ev("({phase:__ic.state().phase,panel:__ic.state().panel})"));
  }
}
