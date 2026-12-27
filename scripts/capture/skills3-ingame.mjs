#!/usr/bin/env node
// The three new skills and a whole match in the built game (skills3-ingame P7, 22/12/2026). One private headless Chrome.
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs ward|ice|van   one typed cast over 90 foes, virtual clock, offline sound, stills at the approved film's moments (BOSS=taotie|tuong-lieu: with that boss on the field)
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs match          a real survival match played by typing: waves as they come, no help
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs pick           the four slots picked in prep
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs flow           pick, swap, reload, cast all four, win, restart, lose; numbers and stills
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs pair           both sword skills overlapping, filmed (OPTION=older: the lighter older ward)
//   heavy.sh --gpu  node scripts/capture/skills3-ingame.mjs swap           Frost Lance swapped out in prep: programs linked and worst frame from the start on
//   heavy.sh --perf node scripts/capture/skills3-ingame.mjs perf           frame times: none, each skill, both sword skills at once
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/skills3-ingame/P7");
const mode = process.argv[2] ?? "ward", NAME = process.env.NAME ?? mode, Q = process.env.Q ?? "high";
const FOUR = process.env.FOUR ?? "nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,van-kiem";
/** Per skill: slot, frames, seconds of the approved film shown on the board, and the film's lead before its cast (ticks). */
const TAKES = {
  ward: { slot: 3, frames: 1090, hp: 40, lead: 4, at: [.9, 1.55, 2.3, 3, 3.083, 3.2, 3.3, 4, 8.083, 8.25, 12.3, 12.95, 13.033, 13.083, 13.25, 13.6, 14.4, 15.6] },
  ice: { slot: 4, frames: 860, hp: 6, lead: 0, at: [.6, 1.1, 1.6, 2.15, 3, 3.9, 5, 6, 7, 8.1, 8.8, 9.25, 9.417, 9.6, 10, 10.8, 11.8] },
  van: { slot: 5, frames: 640, hp: 40, lead: 0, at: [.4, .7, 1, 1.317, 1.7, 1.883, 2.1, 2.55, 3.05, 3.417, 3.7, 4.6, 5.05, 5.217, 5.267, 5.383, 5.55, 5.8, 6.1, 6.6, 7] },
  // content/data/forge.ts, 23/12/2026 (FOUR names the skill in slot 4)
  // HP=6: they are let go once the word is typed, so the blows are seen to throw and kill. QUERY=&draft=all opens the laws that wait.
  forge: { slot: Number(process.env.SLOT ?? 4), frames: 620, hp: Number(process.env.HP ?? 40), lead: 0, forge: true, at: (process.env.AT ?? ".6,1.2,1.7,1.95,2.3,2.55,2.7,2.85,3.2,3.417,3.45,3.55,3.8,4.4,5.4,7").split(",").map(Number) },
};
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const uncapped = process.env.UNCAPPED === "1";
if (uncapped) FLAGS.push("--disable-gpu-vsync", "--disable-frame-rate-limit");
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
// Observe only CDP trace notifications, leaving request/response handling to capture-core.
const traceEvents = [];
let traceComplete;
function launchChrome(command, args, options) {
  const child = spawn(command, [...FLAGS, ...args], options);
  if (process.env.GC_TRACE === "1") {
    let buffer = "";
    child.stdio[4].on("data", data => {
      buffer += data.toString();
      for (let end; (end = buffer.indexOf("\0")) >= 0;) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        if (!line.includes('"Tracing.')) continue;
        const {method, params} = JSON.parse(line);
        if (method === "Tracing.dataCollected") {
          for (const e of params.value) if (/^xa203-|GC|CollectGarbage|^thread_name$/.test(e.name)) {
            const {pid, tid, ts, dur, ph, name} = e;
            traceEvents.push({pid, tid, ts, dur, ph, name, thread: e.args?.name});
          }
        } else if (method === "Tracing.tracingComplete") traceComplete(params);
      }
    });
  }
  return child;
}

async function finishTrace() {
  const completed = new Promise(resolve => { traceComplete = resolve; });
  await send("Tracing.end");
  const {dataLossOccurred} = await completed;
  const start = traceEvents.find(e => e.name === "xa203-start");
  const end = traceEvents.find(e => e.name === "xa203-end");
  if (!start || !end || dataLossOccurred) throw Error("Trace incomplete");
  const thread = traceEvents.filter(e => e.pid === start.pid && e.tid === start.tid);
  const events = thread.filter(e => e.ph === "X" && e.ts < end.ts && e.ts + e.dur >= start.ts && /GC|CollectGarbage/.test(e.name));
  if (!events.length) throw Error("No main-thread GC events");
  const worst = events.reduce((a,b) => a.dur > b.dur ? a : b);
  return {start, end, thread:thread.find(e => e.name === "thread_name")?.thread, worst, maxMs:worst.dur/1000, over4ms:events.filter(e => e.dur>4000).length, events};
}

async function memoryRun() {
  const rows = [], four = FOUR.split(",");
  const device = await prep(false, { query: process.env.QUERY ?? "" });
  for (const id of [four[2], "phi-kiem-tran", four[2], "phi-kiem-tran"]) {
    if (rows.length) {
      await evaluate("__ic.restart()");
      await until("__ic.ready && __ic.state().phase === 'prep' && document.querySelector('.ic-change-skill:not([hidden])') !== null", { virtual: false });
      four[2] = id;
      // Use the prep picker so the next restart inherits the change too.
      // A real pointer click avoids returning Enter focus to the trigger on close.
      await click(".ic-change-skill", 3, frames => sleep(frames * 16));
      await until(`document.querySelector('[data-pick-slot="4"]')?.getClientRects().length > 0`, {virtual:false});
      await evaluate(`document.querySelector('[data-pick-slot="4"]').click();
        document.querySelector('[data-pick-skill="${id}"]').click()`);
      await key(send, "Escape");
      await sleep(300);
      await loaded(false, "changed skill");
    }
    await begin(false);
    await sleep(1200);
    // CAST=<seconds>: the trials of `?try=a+b` are cast in every match and played that long; even matches also swap them away and back.
if (process.env.CAST) {
      const say = what => console.log(rows.length, what, Math.round(performance.now() / 1000) + " s"), there = () => until("globalThis.__try?.ready === true", { virtual: false, timeoutMs: 25000 }); say("begun"); await there(); say("ready");
      if (rows.length % 2) { const name = await evaluate("__try.name"); await evaluate("void __try.next(),true"); await sleep(50); await there(); say("away"); await evaluate(`void __try.take(${JSON.stringify(name)}),true`); await sleep(50); await there(); say("back"); }
      await evaluate("__try.cast(),true"); await sleep(Number(process.env.CAST) * 1000); say("cast"); }
    const row = await evaluate("({four:__ic.world().seats[0].loadout.skills,tick:__ic.world().tick,counts:__ic.memory(),gpu:{...__gpu(),files:undefined},groups:__gpuGroups()})");
    if (process.env.BORN) { row.now = await evaluate("performance.now()"); row.born = await evaluate("Object.fromEntries([" + process.env.BORN + "].map(mb => [mb, __gpuBorn(mb)]))"); await evaluate("window.__born = true"); }
    row.load = execFileSync("/usr/bin/uptime", { encoding: "utf8" }).trim();
    if (four.join() !== row.four.join()) throw Error("Missing change: " + row.four);
    rows.push(row); console.log({ ...row, groups: undefined, born: undefined });
    await writeFile(join(out, NAME + ".json"), JSON.stringify({ device, rows, exceptions, networkErrors }, null, 1) + "\n");
  }
}

const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: launchChrome });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture: { step: capture.step, shot: (file, o) => capture.shot(file, { ...o, quality: 95 }) }, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
/**
 * What to do when two big casts overlap (plan E8), tried here only; the game draws every layer. OPTION=older: the ward that is already up
 * drops its smoke, stones and bent air while another big skill plays. OPTION=scale85: the picture at 85 % of the width and height.
 */
const OPTION = process.env.OPTION;
const older = { name: "older-cast-lighter", enforce: "pre", transform(code, id) {
  if (OPTION !== "older" || !id.includes("/skills/sword-guard-v17.ts")) return null;
  const at = "    stage.lamps.set(this, 0, this.bulbAt[0]";
  if (!code.includes(at)) throw Error("OPTION=older: the ward's draw code moved");
  return code.replace(at, `    if ((globalThis as { __older?: boolean }).__older) {
      for (const key of CARD_KEYS) if (!/^(fault|branch)/.test(key)) c[key].mesh.visible = false;
      for (const child of this.group.children) if (child.name.startsWith("aegis17-rock")) child.visible = false;
      for (const mesh of this.client.warp.children) mesh.visible = false;
    }
` + at);
} };
/** SRC=base: the game as it was before the three skills (the clone's .base/src); SRC=<folder>: another copy of src, for a before and after. LAMPS=n: another number of permanent skill lamps. AA=1: a multisampled canvas, as before 22/12. DARK=1: dark lamps worked out in full. KEYS=1: the cache keys of programs linked in a take, beside their nearest earlier ones. For the frame times only. */
const variants = { name: "src-variants", enforce: "pre", async load(id) {
  const file = id.split("?")[0], from = join(root, "src") + "/";
  if (process.env.SRC && file.startsWith(from) && id === file) return await readFile(join(process.env.SRC === "base" ? join(root, ".base/src") : resolve(process.env.SRC), file.slice(from.length)), "utf8");
  return null;
}, transform: (code, id) => process.env.LAMPS && id.includes("/view/skill-lamps.ts") ? code.replace("SKILL_LAMPS = 4", "SKILL_LAMPS = " + Number(process.env.LAMPS)) : id.endsWith("/view/renderer.ts") ? code.replace("antialias: false", "antialias: " + (process.env.AA === "1")).replace("  skipDarkLights();", process.env.DARK === "1" ? "" : "  skipDarkLights();")
  : (process.env.KEYS || mode === "layers" || process.env.DPR) && id.includes("/kit/three/stage.ts") ? code.replace("this.renderer.info.autoReset = false;", "this.renderer.info.autoReset = false; (globalThis as { __three?: unknown }).__three = this;") : null };
const markOlder = "globalThis.__older=(w=>(w.skills.aegis?.length??0)>0&&((w.skills.vanKiem?.length??0)+(w.skills.frostLances?.length??0))>0)(__ic.world());";
async function startVite() {
  // No watcher and no hot reload: an edit elsewhere must not restart the take.
  vite = await createServer({ root, plugins: [variants, older], cacheDir: join(root, "xa262/vite-skills3-" + process.pid), server: { host: "127.0.0.1", port: 3099, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
  await vite.listen();
  base = "http://127.0.0.1:" + vite.httpServer.address().port;
}
async function until(expression, { virtual = true, maxFrames = 3600, timeoutMs = 90000 } = {}) {
  const deadline = performance.now() + timeoutMs;
  for (let n = 0; n < maxFrames && performance.now() < deadline; n++) { const v = await evaluate(expression); if (v) return v; if (virtual) await tick(); else await sleep(40); }
  throw new Error("Capture condition timed out: " + expression + "; " + JSON.stringify(await evaluate("window.__ic?.state()")));
}
async function press(x, y) { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); }
const loaded = async (virtual, what) => {
  const deadline = performance.now() + 180000;
  for (;;) {
    if (await evaluate(`(${virtual} && window.__captureClock?.step(), window.__ic?.ready === true)`).catch(() => false)) return;
    if (performance.now() > deadline) throw new Error("not ready in 180 s: " + what);
    await sleep(15);
  }
};
/** What the page holds on the GPU, counted at the WebGL calls: every mip of every live texture, and the swords' own share by image URL. */
function installGpu() {
  const P = WebGL2RenderingContext.prototype, G = WebGL2RenderingContext, sizes = new Map(), units = {};
  let unit = 0;
  const px = { [G.R8]: 1, [G.RG8]: 2, [G.RGBA8]: 4, [G.SRGB8_ALPHA8]: 4, [G.RGBA16F]: 8, [G.RGBA32F]: 16, [G.R11F_G11F_B10F]: 4, [G.RGB9_E5]: 4, [G.R16F]: 2, [G.RG16F]: 4, [G.R32F]: 4, [G.DEPTH_COMPONENT24]: 4, [G.DEPTH_COMPONENT32F]: 4, [G.DEPTH24_STENCIL8]: 4, [G.DEPTH_COMPONENT16]: 2, [G.RGB10_A2]: 4, [G.RGBA]: 4, [G.RGB]: 4, [G.RGB8]: 4, [G.DEPTH_STENCIL]: 4,
    33776: .5, 33777: .5, 33778: 1, 33779: 1, 35916: .5, 35917: .5, 35918: 1, 35919: 1, 36492: 1, 36493: 1, 37492: .5, 37493: .5, 37496: 1, 37497: 1, 37808: 1, 37840: 1, 36283: .5, 36285: 1, 36494: 1, 36495: 1 };
  const unknown = {};
  const wrap = (name, fn) => { const real = P[name]; P[name] = function (...a) { const r = real.apply(this, a); try { fn.call(this, a); } catch (e) { unknown["error " + name] = String(e); } return r; }; };
  const base = t => t >= 34069 && t <= 34074 ? G.TEXTURE_CUBE_MAP : t, bound = t => units[unit + ":" + base(t)];
  wrap("activeTexture", a => { unit = a[0]; });
  wrap("bindTexture", a => { units[unit + ":" + a[0]] = a[1]; });
  wrap("deleteTexture", a => { sizes.delete(a[0]); });
  const cost = (f, w, h) => { if (px[f] === undefined) unknown[f] = (unknown[f] ?? 0) + 1; return (px[f] ?? 4) * w * h; };
  const storage = (levels, f, w, h, d, faces) => { let n = 0; for (let i = 0; i < levels; i++) n += cost(f, Math.max(1, w >> i), Math.max(1, h >> i)) * d * faces; return n; };
  wrap("texStorage2D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], 1, a[0] === G.TEXTURE_CUBE_MAP ? 6 : 1), src: "", at: performance.now(), stack: window.__born ? new Error().stack : "" }); });
  wrap("texStorage3D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], a[5], 1), src: "" }); });
  const image = a => a.find(x => x && typeof x === "object" && "width" in x);
  wrap("texSubImage2D", a => { const s = sizes.get(bound(a[0])), i = image(a); if (s && i?.src) s.src = i.src; });
  wrap("texImage2D", a => { const t = bound(a[0]), i = image(a), w = i ? i.width : a[3], h = i ? i.height : a[4]; if (!t) return;
    const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], w, h); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); if (i?.src) s.src = i.src; sizes.set(t, s); });
  wrap("compressedTexImage2D", a => { const t = bound(a[0]); if (!t) return; const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], a[3], a[4]); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); sizes.set(t, s); });
  window.__gpu = () => { let total = 0, own = 0, ownN = 0; const files = []; for (const s of sizes.values()) { total += s.bytes; if (/van-kiem-v13|sword-guard-v17|ice-meteor-v13/.test(s.src)) { own += s.bytes; ownN++; files.push([s.src.split("/").slice(-2).join("/"), +(s.bytes / 1048576).toFixed(2)]); } }
    return { textures: sizes.size, totalMB: +(total / 1048576).toFixed(1), skillTextures: ownN, skillMB: +(own / 1048576).toFixed(1), files, unknown }; };
  /** Live textures by image and size, to compare two moments and find what was not freed. */
  window.__gpuGroups = () => { const out = {}; for (const s of sizes.values()) { const k = (s.src ? s.src.split("/").slice(-2).join("/").slice(0, 80) : "made") + " " + (s.bytes / 1048576).toFixed(3); out[k] = (out[k] ?? 0) + 1; } return out; };
  /** Where the live textures of one size were made (set `__born` first): oldest first, project frames only. */
  window.__gpuBorn = mb => [...sizes.values()].filter(s => Math.abs(s.bytes / 1048576 - mb) < .01 && s.stack).map(s => [Math.round(s.at), s.stack.split("\n").filter(l => /src\//.test(l)).slice(0, 9).map(l => l.trim().replace(/^at /, "").replace(/https?:\/\/[^/]+\//, "").replace(/\?[^:)]*/, "")).join(" < ")]);
  window.__links = [];
  wrap("linkProgram", function (a) { window.__links.push(performance.now());
    // Which program: its name, its size and the switches that tell variants of one material apart.
    const text = this.getAttachedShaders(a[0]).map(sh => this.getShaderSource(sh)).join("\n"), pick = re => (text.match(re) ?? [])[1];
    (window.__linkNames ??= []).push([pick(/#define SHADER_NAME (\S*)/), text.length, "lights " + pick(/NUM_POINT_LIGHTS (\d+)|pointLights\[ (\d+) \]/), /ACESFilmicToneMapping\( color/.test(text) ? "tone" : "", /sRGBTransferOETF\( value/.test(text) ? "srgb" : "", ["USE_INSTANCING", "USE_SKINNING", "USE_ALPHATEST", "USE_MAP", "OPAQUE", "DOUBLE_SIDED", "USE_FOG", "USE_INSTANCING_COLOR", "FLAT_SHADED"].filter(d => text.includes("#define " + d + "\n")).join(" "), (text.match(/uniform [^;]+;/g) ?? []).map(u => u.split(" ").at(-1).slice(0, -1)).filter(u => !/^(projection|model|view|normal|camera|is)/.test(u)).slice(0, 14).join(" ")]); });
  wrap("viewport", function () { if (this.canvas?.width >= 1000) window.__gl = this; });
}
function installOffline(seconds) {
  window.AudioContext = window.webkitAudioContext = function CaptureAudioContext() {
    if (window.__offline) return window.__offline;
    const ctx = new OfflineAudioContext(2, seconds * 48000, 48000);
    window.__offlineT0 = performance.now();
    Object.defineProperties(ctx, {
      currentTime: { get: () => (performance.now() - window.__offlineT0) / 1000 },
      state: { get: () => "running" },
    });
    ctx.close = ctx.resume = ctx.suspend = async () => {};
    for (const kind of ["Gain", "WaveShaper", "Delay", "BiquadFilter", "Convolver", "BufferSource", "DynamicsCompressor"]) {
      const factory = "create" + kind, create = ctx[factory].bind(ctx);
      ctx[factory] = (...args) => {
        const node = create(...args);
        node.disconnect = () => {};
        if (kind === "BufferSource") {
          const stop = node.stop.bind(node);
          node.stop = at => stop(at ?? ctx.currentTime);
        }
        if (kind === "Convolver") window.__movieReverb = node;
        return node;
      };
    }
    return window.__offline = ctx;
  };
}


// Interleave only the movie window. The last image is displayed for one frame.
async function renderPcm(firstMs, lastMs) {
  const ctx = window.__offline, sample = ms => Math.round((ms - window.__offlineT0) * 48);
  const first = sample(firstMs), end = sample(lastMs) + 800;
  if (first < 0 || end > ctx.length || ctx.currentTime >= ctx.length / ctx.sampleRate) throw Error("Offline buffer too short");
  const audio = await ctx.startRendering();
  const pcm = new Int16Array((end - first) * 2);
  for (let channel = 0; channel < 2; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = first; i < end; i++)
      pcm[2 * (i - first) + channel] = Math.max(-32768, Math.min(32767, Math.round(data[i] * 32768)));
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}


/** Prep with every skill loaded. `four`: skip the profile's own set. */
async function prep(virtual, { four = FOUR, query = process.env.QUERY ?? "", quality = Q } = {}) {
  await send("Page.navigate", { url: `${base}/?debug=1&mode=${mode === "play" && process.env.GAME === "heart" ? "heart" : "survival"}&wpm=${process.env.WPM ?? 35}&seed=${process.env.SEED ?? 1}&q=${quality}${four ? "&four=" + four : ""}${query}` });
  await loaded(virtual, "boot");
  if (virtual) await evaluate(`(${observeAudio.toString()})()`);
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused", { virtual });
  if (virtual) await tick(3); else await sleep(300);
  await loaded(virtual, "loadout");
  await sleep(3000); if (virtual) await tick(3);
  const state = await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,loadout:__ic.world().seats[0].loadout})");
  if (!state.gpu || /swiftshader|llvmpipe|software/i.test(state.gpu)) throw new Error("Hardware WebGL required: " + state.gpu);
  if (state.quality !== quality) throw new Error("Quality is " + state.quality);
  return state;
}
async function begin(virtual) {
  await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused", { virtual });
}
/** A crowd set by hand and casts without typing, for the single takes and the frame times. The match film never calls it. */
const help = () => evaluate(`(async()=>{const [S,F,P,C,W]=await Promise.all(['skills','fixed','spawn','combat','world'].map(n=>import('/src/sim/'+n+'.ts')));const w=()=>window.__ic.world(),U=F.mToU;
  const kindOf=k=>k%18===4?'nham-vien':k%18===11?'thiet-giap-tru':k%18===16?'hoa-nha':k%5===2?'phong-lang':'thach-thu';
  window.__cw={pins:[],pinUntil:-1,
    clear(){const W=w();for(const b of W.beasts.list)if(b.alive&&!b.boss)C.damageBeast(W,b,b.hp+1e6,'typed',{seat:0,source:'slot1',grade:'good',scaled:true});this.pins=[];},
    crowd(n,hp,all=false){const W=w(),h=W.heroes[0];this.pins=[];for(let k=0;k<n;k++){const row=k%10,col=Math.floor(k/10),cols=Math.ceil(n/10);
        const at={x:h.x+Math.round(U(1)*((col-(cols-1)/2)*3.5+((k*7)%5-2)*.5+(row%2)*1.2)),z:h.z-Math.round(U(1)*(4.5+row*2.45+((k*3)%4)*.35))};let b;
        for(const kind of [kindOf((k*7+col)%90),'phong-lang']){try{b=P.spawnBeast(W,kind,'A',{wave:W.wave??1,...at});break;}catch{}}
        if(b&&(all||k%2))b.hp=b.hpMax=b.hpMax*hp;if(b)this.pins.push([b,b.x,b.z,b.serial]);}return this.pins.length;},
    ready(){for(const s of w().skills.seats??[w().skills])if(s?.cooldownUntil)s.cooldownUntil.fill(0);},
    make(slot){const W=w(),h=W.heroes[0];return {seat:0,slot,actionId:900000+W.tick*10+slot,wordId:'cap',tick:W.tick,channel:'typing',quality:'good',origin:{x:h.x,z:h.z},aim:{x:h.x,z:h.z-U(9)},state:'held',heldUntil:-1,target:null,node:null};},
    cast(slot){const W=w();W.seats[0].chanNguyenPm=100000;if(slot===5){W.casts.prepared[0]=this.make(5);W2.applyCommand(W,{type:'ultimate',seat:0,origin:this.make(5).origin,aim:null});return W.casts.prepared[0]?0:W.tick;}
      this.ready();return S.resolveCast(W,this.make(slot))?W.tick:0;},
    heal(){if(w().tick<this.pinUntil)for(const [b,x,z,s] of this.pins)if(b.alive&&b.serial===s){b.x=x;b.z=z;}const l=window.__ic.local();if(l)l.hp=l.hpMax;for(const h of w().heroes)h.hp=h.hpMax;},
    live:()=>w().beasts.list.filter(b=>b.alive).length};const W2=W;const { slotEntry } = await import("/src/sim/words.ts");window.__slot=n=>slotEntry(w(),0,n);return true;})()`);

async function observeAudio() {
  const { RecordedCardAudio } = await import("/src/audio/hooks.ts"), { SKILL_AUDIO } = await import("/src/audio/skill-sounds.ts"), { SOUNDS } = await import("/src/audio/catalog.ts");
  const mine = window.__ic.world()?.seats[0].loadout.skills ?? [];
  const required = [...mine.flatMap(id => SKILL_AUDIO[id].sounds), ...SOUNDS.filter(c => c.id.startsWith("key-"))].flatMap(c => [...c.files ?? [], ...c.shortFiles ?? []]);
  const proto = RecordedCardAudio.prototype, { preload, play } = proto;
  let sink;
  window.__movieMissing = () => ({ reverb: !!window.__movieReverb?.buffer, context: sink?.context === window.__offline, files: required.filter(file => !sink?.buffers.has(file)) });
  window.__movieReady = () => window.__movieReverb?.buffer && sink?.context === window.__offline && required.every(file => sink.buffers.has(file));
  window.__takes = [];
  proto.preload = function (...args) { sink = this; return preload.apply(this, args); };
  proto.play = function (card, options) { this.onTake = take => window.__takes.push({ id: card.id, ...take }); return play.call(this, card, options); };
}

/** Prep on the virtual clock with the sound graph recorded offline. */
async function movieBoot(seconds, options) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource + `(${installOffline.toString()})(${seconds});` });
  let state;
  try { state = await prep(true, options); } finally { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
  console.log(state);
  return state;
}
async function soundReady() {
  try { await until("window.__movieReady()", { virtual: false }); }
  catch (e) { console.warn("Audio not ready", await evaluate("__movieMissing()")); throw e; }
}
async function save(extra) {
  filming = false;
  const { takes, t0, elapsed, gpu } = await evaluate("({takes:__takes,t0:__offlineT0,elapsed:__offline.currentTime,gpu:__gpu()})");
  const first = frames[0].pageMs, last = frames.at(-1).pageMs, offset = (first - t0) / 1000;
  const cues = takes.filter(t => t.at >= offset - .02 && t.at < elapsed + 1 / 60).map(t => ({ ...t, videoS: +(t.at - offset).toFixed(3) }));
  const byId = cues.reduce((m, t) => (m[t.id] = (m[t.id] ?? 0) + 1, m), {});
  await writeFile(join(out, NAME + "-movie.json"), JSON.stringify({ ...extra, byId, gpu, cues, exceptions, networkErrors }));
  const pcm = Buffer.from(await evaluate(`(${renderPcm.toString()})(${first},${last})`, 600000), "base64");
  if (pcm.length !== frames.length * 800 * 4) throw Error("Audio/video clock mismatch");
  const video = join(out, NAME + ".mp4");
  execFileSync(process.env.FFMPEG ?? "/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-i", join(frameDir, "%06d.jpg"),
    "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:v", "libx264", "-threads", "4", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "60",
    "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", video], { input: pcm, maxBuffer: 1 << 29 });
  console.log(video, { frames: frames.length, byId });
}

/** One typed cast over 90 foes, held in place while the word is typed; stills at the film's moments. */
async function single(name) {
  const T = { ...TAKES[name], ...(process.env.FRAMES ? { frames: Number(process.env.FRAMES) } : {}) }, wants = T.at.map(s => ({ s, age: Math.round(s * 60) + T.lead }));
  await movieBoot(240, { query: process.env.QUERY ?? "" }); await begin(true); await help(); await soundReady();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 540 });
  // BOSS=taotie|tuong-lieu: that boss is on the field for the take, its model loaded; Xiangliu BOSS_AT metres ahead of the hero, Taotie at the west edge.
  if (process.env.BOSS && !(await evaluate(`__ic.summonBoss(${Number(process.env.BOSS_AT ?? 10)},${JSON.stringify(process.env.BOSS)})`))) throw Error("no boss");
  await evaluate("__cw.clear(),__cw.ready(),true"); await tick(process.env.BOSS ? 240 : 90);
  if (T.slot === 5) await evaluate("__ic.world().seats[0].chanNguyenPm=100000,true");
  const word = await until(`__slot(${T.slot})?.state === 'ready' && __slot(${T.slot}).text`);
  const gaps = Array.from(word.slice(1), (_, i) => (T.slot === 5 ? 5 : 11) + [0, 2, -1, 1][i % 4]);
  const placed = await evaluate(`(()=>{const n=__cw.crowd(90,${T.hp},${T.hp > 6});__cw.pinUntil=${T.hp > 6 ? "1e9" : `__ic.world().tick+${20 + gaps.reduce((a, b) => a + b, 0)}`};return n;})()`);
  await tick(T.slot === 5 ? 8 : 0);
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const probes = [], stills = []; let cast = 0;
  const live = T.forge ? "(w.skills.forge?.[0]??w.skills.crescents?.[0]??w.skills.mirrors?.[0])" : { 3: "w.skills.aegis?.[0]", 4: "w.skills.frostLances?.[0]", 5: "w.skills.vanKiem?.[0]" }[T.slot];
  const advance = async count => { for (let i = 0; i < count && frames.length < T.frames; i++) {
    await evaluate("__cw.heal()"); await tick(1, 20000);
    const p = await evaluate(`(()=>{const w=__ic.world(),c=${live};return {tick:w.tick,cast:c?.castTick??c?.tick??0,live:__cw.live(),phase:w.phase,draws:__ic.perf().drawCalls,links:__links.length};})()`);
    probes.push({ frame: frames.length - 1, ...p });
    const want = cast && wants.find(x => !stills.some(y => y.s === x.s) && p.tick - 1 - cast >= x.age);
    if (want) { const file = `still-${NAME}-${want.s.toFixed(3)}.png`; await capture.shot(join(out, file), { format: "png" }); stills.push({ ...want, got: p.tick - 1 - cast, frame: frames.length - 1, file }); }
  } };
  await advance(14);
  for (const [i, letter] of [...word.toLowerCase()].entries()) { if (i) await advance(gaps[i - 1]); await key(send, letter); }
  if (T.slot === 5) { await advance(4); await key(send, " "); }
  for (let n = 0; n < 60 && !cast; n++) { await advance(1); cast = probes.at(-1).cast; }
  if (!cast) throw Error("No typed cast: " + JSON.stringify(await evaluate(`({slot:__slot(${T.slot}),takes:__takes.slice(-5),skills:Object.keys(__ic.world().skills)})`)));
  const castFrame = probes.at(-1).frame;
  console.log({ word, placed, cast, castFrame });
  await advance(T.frames - frames.length);
  console.log({ draws: Math.max(...probes.map(p => p.draws)), linksDuring: probes.at(-1).links - probes[0].links, live: probes.filter((_, i) => i % 60 === 0).map(p => p.live) });
  await save({ word, cast, castFrame, placed, stills, probes });
}

/** minute: Heaven Bell r15, called by typing over foes that are free to bite; the call and the first seconds it stands (two more skills cast inside), a cut marked by the clock, the last four seconds, the siege and the burst.
 * SEG=from-to,from-to: seconds after the cast to film; STILLS=a,b: a still at each; PAIR=a: the same moment again without the bell.
 * r15b: DO=30:<script>;34:<script>: what else happens and when (HIT=30: the armour is emptied then); LABEL=0: no clock on the picture. The clock's words follow the end that really comes. */
async function minute() {
  const segments = (process.env.SEG ?? "-0.5-11,51.6-64.2").split(",").map(x => { const m = x.match(/^(-?[\d.]+)-([\d.]+)$/); return [Number(m[1]), Number(m[2])]; }), wants = (process.env.STILLS ?? "").split(",").filter(Boolean).map(Number), pairs = (process.env.PAIR ?? "").split(",").filter(Boolean).map(Number);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__errs=[];for(const k of ['error','warn']){const was=console[k];console[k]=(...a)=>{if(__errs.length<12)__errs.push(a.map(String).join(' ').slice(0,1500));was.apply(console,a)}}" });
  await movieBoot(200, { four: "nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,chuong-ho-the" }); await begin(true); await help(); await soundReady(); console.log("console", JSON.stringify(await evaluate("__errs")).slice(0, 2500));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 1070 }); await evaluate("__cw.clear(),__cw.ready(),true"); await tick(60);
  await evaluate("__ic.world().seats[0].chanNguyenPm=100000,true"); const word = await until("__slot(5)?.state === 'ready' && __slot(5).text");
  await evaluate(`__cw.crowd(${process.env.CROWD ?? 60},30,true)`); await tick(8);
  await evaluate(`(()=>{const d=document.createElement('div');d.id='bell-clock';d.style.cssText='position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:99999;font:600 21px system-ui;color:#fff;background:#0009;padding:5px 16px;border-radius:6px';document.body.append(d);window.__say=t=>{d.textContent=t};window.__bites=0;${process.env.LABEL === "0" ? "d.style.display='none';" : ""}return true})()`);
  frameDir = await capture.createFrames(out, ".frames-"); let cast = 0, now = -1; const runs = [], log = [], done = new Set(), names = [[0, "Đang gọi chuông"], [2.5, "Chuông đứng hộ thể"], [52.2, "Sắp hết hiệu lực"], [56.2, "Tay ma phá chuông"], [60, "Vỡ, vàng trở về"]]; let skip = 0, strain = 0;
  const one = async () => {
    await evaluate(`__cw.heal(),__say(${JSON.stringify(cast ? names.filter(x => x[0] <= Math.max(0, now + skip) && !(x[0] === 52.2 && skip)).at(-1)[1] + "   " + Math.max(0, now).toFixed(1).replace(".", ",") + " s" : "Gõ chữ để gọi")})`);
    await tick(1, 20000); const p = await evaluate("(()=>{const w=__ic.world(),c=w.skills.forge?.[0];return {tick:w.tick,cast:c?.castTick??0,live:__cw.live(),ms:0,guard:!!c,links:__links.length,skip:(c?.wall?.skip??0)/60,armour:c?.wall?c.wall.armour/c.wall.full:1}})()"); if (!cast && p.cast) cast = p.cast; if (p.guard) { skip = p.skip; strain = Math.max(1 - p.armour, now / 60); } now = cast ? (p.tick - 1 - cast) / 60 : -1; log.push({ s: +now.toFixed(3), live: p.live, links: p.links, armour: +p.armour.toFixed(3), strain: +strain.toFixed(3) });
    for (const s of wants) if (cast && !done.has(s) && now >= s) { done.add(s); await capture.shot(join(out, `still-${NAME}-${s}.png`), { format: "png" }); }
    for (const s of pairs) if (cast && !done.has("p" + s) && now >= s) { done.add("p" + s); const was = filming; filming = false; await capture.shot(join(out, `pair-${NAME}-${s}-bell.png`), { format: "png" }); await evaluate("__bellShown(false)"); await tick(1, 20000); await capture.shot(join(out, `pair-${NAME}-${s}-none.png`), { format: "png" }); await evaluate("__bellShown(true)"); filming = was; }
  };
  await evaluate("(()=>{window.__bellShown=on=>{globalThis.__noBell=!on;return true};return true})()");
  filming = segments[0][0] < 0; for (const letter of word.toLowerCase()) { await key(send, letter); await one(); await one(); await one(); } await key(send, " "); for (let i = 0; i < 40 && !cast; i++) await one(); if (!cast) throw Error("no cast"); console.log({ word, cast });
  const events = [[4.2, "__cw.cast(2)"], [7.2, "__cw.cast(4)"], ...(process.env.CROWD ? [] : [[49.5, "__cw.crowd(50,30,true)"]]), ...(process.env.HIT ? [[Number(process.env.HIT), "(__ic.send({type:'bell-hit',seat:0,hp:1e6}),1)"]] : []), ...(process.env.DO ?? "").split(";").filter(Boolean).map(x => [Number(x.slice(0, x.indexOf(":"))), x.slice(x.indexOf(":") + 1)])], end = Math.max(...segments.map(x => x[1]));
  let last = -9, still = 0, answered = 0; while (now < end && now >= 0) { const on = segments.some(([a, b]) => now >= a && now < b); if (on && !filming || on && !runs.length) runs.push([frames.length, 0]); filming = on; for (const e of events) if (!e[2] && now >= e[0]) { e[2] = true; log.push({ s: now, did: e[1], got: await evaluate(e[1]) }); } await one(); if (!on && process.env.LOUD) console.log(now); // A card offer stops the rules (and the bell with them): it is answered by typing, off the film.
    if (now === last && ++still > 20) { const was = filming; filming = false; const o = await evaluate("({phase:__ic.world().phase,offer:__ic.world().cardOffer?.words?.map(w=>w.text)??null,tick:__ic.world().tick,paused:__ic.state().paused})"); console.log("stands", now, JSON.stringify(o)); if (o.phase === "break" && ++answered < 9) { await key(send, "Escape"); await tick(20, 20000); await evaluate("__ic.send({type:'continue'}),true"); await tick(10, 20000); still = 0; filming = was; continue; } if (!o.offer || ++answered > 6) { await capture.shot(join(out, "stuck.png"), { format: "png" }); throw Error("the match stands still"); } await tick(200, 20000); for (const letter of o.offer[0].toLowerCase()) { await key(send, letter); await tick(8, 20000); } await tick(120, 20000); still = 0; filming = was; } else if (now !== last) still = 0; last = now; }
  filming = false; if (runs.length) runs[0][0] = 0; runs.forEach((r, i) => { r[1] = i + 1 < runs.length ? runs[i + 1][0] : frames.length; });
  await writeFile(join(out, NAME + ".json"), JSON.stringify({ word, cast, runs, log: log.filter((x, i) => i % 30 === 0 || x.did), links: [log[0].links, log.at(-1).links], exceptions, networkErrors }, null, 1));
  if (!frames.length || process.env.NOFILM) { console.log(runs, frameDir); return; }
  // One render of the whole sound (an offline context renders once), cut where the picture is cut.
  const first = frames[0].pageMs, all = Buffer.from(await evaluate(`(${renderPcm.toString()})(${first},${frames.at(-1).pageMs})`, 600000), "base64"), parts = runs.map(([a, b]) => { const fit = Buffer.alloc((b - a) * 3200), at = Math.round((frames[a].pageMs - first) * 48) * 4; all.copy(fit, 0, at, Math.min(all.length, at + fit.length)); return fit; });
  execFileSync("/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-i", join(frameDir, "%06d.jpg"), "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:v", "libx264", "-threads", "4", "-preset", "slow", "-b:v", process.env.RATE ?? "8200k", "-maxrate", "12M", "-bufsize", "16M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(out, NAME + ".mp4")], { input: Buffer.concat(parts), maxBuffer: 1 << 30 });
  console.log(join(out, NAME + ".mp4"), frames.length, runs);
}

/** minuteperf: what the standing bell costs. Real time, no frame cap (UNCAPPED=1): the same pinned crowd without the bell, then under it, the bell hidden and shown in turn; the worst frames of the call, the siege and the burst. */
async function minutePerf() {
  // r15b: what a long frame was made of: calls of the graphics driver over 4 ms and the browser's own long-frame records. NOBELL=1: the same minute without the bell. The armour is kept whole, so the bell stands its minute.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{window.__slowGl=[];window.__loaf=[];const P=WebGL2RenderingContext.prototype;for(const k of ["linkProgram","getProgramParameter","getProgramInfoLog","getShaderParameter","getActiveUniform","getUniformLocation","compileShader","texImage2D","texSubImage2D","texStorage2D","texImage3D","texSubImage3D","compressedTexImage2D","compressedTexSubImage2D","bufferData","bufferSubData","readPixels","getError","finish","drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","clear","generateMipmap","clientWaitSync","checkFramebufferStatus"]){const was=P[k];P[k]=function(...a){const t=performance.now(),r=was.apply(this,a),d=performance.now()-t;if(d>4)__slowGl.push([k,+d.toFixed(1),+t.toFixed(0)]);return r}}try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.duration>50)__loaf.push([+e.startTime.toFixed(0),+e.duration.toFixed(0),+(e.renderStart-e.startTime).toFixed(0),e.scripts.map(x=>[x.invokerType,x.sourceFunctionName,+x.duration.toFixed(0)]).slice(0,3)])}).observe({type:"long-animation-frame"})}catch{}})()` });
  const device = await prep(false, { four: "nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,chuong-ho-the" }); await begin(false); await help(); await sleep(1500);
  await evaluate("(()=>{__cw.clear();__cw.crowd(40,60,true);window.__log=[];let was=performance.now();const f=now=>{const w=__ic.world(),c=w.skills.forge?.[0];__cw.heal();if(c?.wall&&!c.wall.skip){c.wall.armour=c.wall.full;c.wall.owed=0}__log.push([now-was,c?(w.tick-c.castTick)/60:window.__from?(w.tick-__from)/60:-1,(globalThis.__links??[]).length,now]);was=now;requestAnimationFrame(f)};requestAnimationFrame(f);return true})()");
  await sleep(9000); await evaluate(process.env.NOBELL === "1" ? "(window.__from=__ic.world().tick)" : "__cw.cast(5)"); let age = 0; const cut = [];
  const med = a => { const b = [...a].sort((x, y) => x - y); return +(b[Math.floor(b.length / 2)] ?? 0).toFixed(3); };
  const PARTS = process.env.PARTS === "1", costs = {};
  while (age < Number(process.env.END ?? 63.7)) { await sleep(250); if (PARTS && age > 6 && age < 40) { const names = await evaluate("(()=>{window.__kids=[];__bellGroup?.getObjectByName?.('heaven-bell-skill')?.children.forEach((c,i)=>{if(c.visible)__kids.push(c)});return __kids.map((c,i)=>i+':'+(c.name||c.type)+':'+(c.material?.name||'')+':'+(c.geometry?.index?.count??c.geometry?.attributes?.position?.count??0)+'x'+(c.geometry?.instanceCount??c.count??1))})()"); if (!names.length) { console.log("no scene handle", await evaluate("Object.keys(__ic).join(' ')")); break; } for (let round = 0; round < 3; round++) for (let k = -1; k < names.length; k++) { await evaluate(`(__kids.forEach((c,i)=>c.traverse(o=>o.layers.set(i===${k}?31:0))),true)`); await sleep(120); const from = await evaluate("__log.length"); await sleep(420); (costs[names[k] ?? "all"] ??= []).push(...(await evaluate(`__log.slice(${from}).map(x=>x[0])`))); } await evaluate("(__kids.forEach(c=>c.traverse(o=>o.layers.set(0))),true)"); console.log(Object.entries(costs).map(([n, l]) => n + " " + med(l)).join("\n")); return; } const st = await evaluate("({phase:__ic.world().phase,age:__log.at(-1)[1],card:__ic.world().cardOffer?.words?.[0]?.text??null})"); if (st.age < 0) break; age = st.age; if (st.phase === "break") { await key(send, "Escape"); await sleep(300); await evaluate("__ic.send({type:'continue'}),true"); await sleep(200); }  }
  { const why = await evaluate("({log:__log.filter(x=>x[0]>50&&x[1]>0).map(x=>x.map(v=>+v.toFixed(2))),gl:__slowGl.slice(-400),loaf:__loaf})"); for (const [ms, age, links, now] of why.log) console.log("LONG", JSON.stringify({ age, ms: Math.round(ms), links, gl: why.gl.filter(g => g[2] > now - ms - 20 && g[2] < now + 5), loaf: why.loaf.filter(l => l[0] + l[1] > now - ms - 5 && l[0] < now + 5) })); const ends = (await evaluate("__log.map(x=>[x[0],x[1]])")).filter(x => x[1] >= 59 && x[1] < 62).map(x => x[0]); console.log("WINDOW 59-62", ends.length, "longest", Math.max(0, ...ends).toFixed(1), "over 25:", ends.filter(x => x > 25).length); }
  const log = (await evaluate("__log")).map(x => [x[0], x[1], 0, x[2]]), mean = a => +(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(3);
  // The half second after each change is left out.
  const pick = (a, b, no) => log.filter(([, s, n], i) => s >= a && s < b && (no === undefined || n === no && (s / 1.5) % 1 > .3)).map(x => x[0]), row = (name, list) => ({ name, n: list.length, median: med(list), mean: mean(list), max: +Math.max(0, ...list).toFixed(1), over25: list.filter(x => x > 25).length });
  const rows = [row("before", log.filter(x => x[1] < 0).slice(-Math.min(1200, log.length)).map(x => x[0])), row("call 0-2.5", pick(0, 2.5)), row("stand, bell shown 9-44", pick(9, 44, 0)), row("stand, bell hidden 9-44", pick(9, 44, 1)), row("warning 52.2-56.2", pick(52.25, 56.2)), row("siege 56.2-60", pick(56.2, 60)), row("burst 60-63.4", pick(60, 63.4))];
  const jumps = log.flatMap((x, i) => i && x[3] !== log[i - 1][3] && x[1] > .1 ? [[+x[1].toFixed(2), +x[0].toFixed(0), log[i - 1][3], x[3]]] : []); console.log("links", JSON.stringify(jumps)); for (const j of jumps.filter(j => j[1] > 60 || j[0] > 50 || j[0] > 4 && process.env.END)) console.log(j[0], (await evaluate(`JSON.stringify(__links.slice(${j[2]},${j[3]})).slice(0,600)`)));
  await writeFile(join(out, NAME + ".json"), JSON.stringify({ device, rows, slow: log.filter(x => x[0] > 25).map(x => [x[1].toFixed(2), x[0].toFixed(1)]), exceptions }, null, 1)); console.log(rows.map(r => JSON.stringify(r)).join("\n")); console.log(JSON.stringify(log.filter(x => x[0] > 25 && x[1] >= 0).map(x => [+x[1].toFixed(2), +x[0].toFixed(1)]).slice(0, 20)));
}

/** try: a lab skill on trial (src/view/skills/try-skills.ts, TRY=<name>), started `PRE` frames into the film over 90 pinned foes. ONLY=<ticks>: stills of those ticks instead of a film. */
async function tryFilm() {
  const total = Number(process.env.FRAMES ?? 730), pre = Number(process.env.PRE ?? 18), only = process.env.ONLY?.split(",").map(Number);
  if (process.env.REDUCED === "1") await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await movieBoot(240, { query: "&try=" + (process.env.TRY ?? "fire-sea") + (process.env.QUERY ?? "") }); await begin(true); await help();
  await until("window.__try?.ready === true || !!window.__try?.problem", { virtual: false }); { const why = await evaluate("__try.problem"); if (why) throw Error("trial: " + why); }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 540 });
  await evaluate("__cw.clear(),__cw.ready(),true"); await tick(90);
  const placed = await evaluate(`(()=>{const n=__cw.crowd(90,40,true);__cw.pinUntil=1e9;return n;})()`); await tick(8);
  const from = Number(process.env.FROM ?? 0); // a long skill is filmed in two turns: this one starts at that frame
  if (!only && !from) { frameDir = await capture.createFrames(out, ".frames-"); filming = true; }
  const links = await evaluate("__links.length"), probes = []; let cast = -1;
  for (let f = 0; f < (only ? pre + Math.max(...only) + 2 : total); f++) {
    if (from && f === from && !only) { frameDir = await capture.createFrames(out, ".frames-"); filming = true; }
    if (f === pre) { await evaluate("__try.cast(),true"); cast = await evaluate("__try.tick"); }
    await evaluate("__cw.heal()"); await tick(1, 20000);
    if (f % 30 === 0) probes.push(await evaluate("(()=>({draws:__ic.perf().drawCalls,links:__links.length}))()"));
    if (only && cast >= 0) { const now = await evaluate("__ic.world().tick") - cast; if (only.includes(now)) await capture.shot(join(out, `try-${NAME}-${String(now).padStart(4, "0")}.jpg`), { format: "jpeg", quality: 92 }); }
  }
  console.log({ placed, cast, linksDuring: (await evaluate("__links.length")) - links, names: await evaluate(`__linkNames.slice(${links}).map(n=>n[0]+' '+n[1])`), draws: Math.max(...probes.map(p => p.draws)), gpu: await evaluate("({...__gpu(),files:undefined})"), exceptions: exceptions.slice(0, 3), networkErrors: networkErrors.slice(0, 5) });
  if (!only) await save({ cast, castFrame: pre, probes });
}

/** trys: several trials one after the other in one page (LIST='meteor:40,90;bell:60,150'), stills of those ticks; what the page holds on the GPU after each, and at the end the first one again. */
async function trySeveral() {
  const list = process.env.LIST.split(";").map(r => { const [name, ticks] = r.split("="); return { name, ticks: ticks.split(",").map(Number) }; });
  await movieBoot(400, { query: "&try=" + list[0].name + (process.env.QUERY ?? "") }); await begin(true); await help();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 540 }); await evaluate("__cw.clear(),__cw.ready(),true"); await tick(60);
  await evaluate("(__cw.crowd(90,40,true),__cw.pinUntil=1e9,true)"); const rows = [];
  // LEAK=1: every geometry the card holds is noted with the trial that brought it; those of a trial already taken away are told.
  if (process.env.LEAK) await evaluate(`(async()=>{const url=performance.getEntriesByType("resource").map(r=>r.name).find(n=>/deps\\/three\\.js/.test(n)),P=(await import(url)).BufferGeometry.prototype,add=P.addEventListener,held=window.__held=new Map();window.__turn=0;
    P.addEventListener=function(type,f){if(type==="dispose"&&!held.has(this)){held.set(this,{turn:window.__turn,what:this.type+" "+this.name+" "+Object.keys(this.attributes).join("/")+" "+(this.index?.count??this.attributes.position?.count)});add.call(this,"dispose",()=>held.delete(this));}return add.call(this,type,f);};
    window.__stale=()=>{const o={};for(const h of held.values())if(h.turn&&h.turn<window.__turn){const k=h.turn+" "+h.what;o[k]=(o[k]??0)+1;}return o;};return true})()`);
  for (const { name, ticks } of list) {
    if (process.env.LEAK) await evaluate("(window.__turn++,true)");
    await evaluate(`(__try.name!==${JSON.stringify(name)}&&void __try.take(${JSON.stringify(name)}),true)`); await sleep(60); await until("__try.ready === true || !!__try.problem", { virtual: false, timeoutMs: 40000 });
    const problem = await evaluate("__try.problem"); if (problem) { rows.push({ name, problem }); console.log(name, "PROBLEM", problem); continue; }
    const links = await evaluate("__links.length"); await evaluate("__try.cast(),true"); const cast = await evaluate("__try.tick"), last = Math.max(...ticks);
    for (let n = 0; n < last + 20; n++) { await evaluate("__cw.heal()"); await tick(1, 20000); const now = await evaluate("__ic.world().tick") - cast; if (ticks.includes(now)) await capture.shot(join(out, `try-${name.replace(/[^a-z0-9-]/g, "_")}-${String(now).padStart(4, "0")}.jpg`), { format: "jpeg", quality: 92 }); if (now > last) break; }
    if (process.env.LEAK) console.log("stale", await evaluate("window.__stale()")); const row = { name, links: (await evaluate("__links.length")) - links, linked: await evaluate(`__linkNames.slice(${links}).map(n=>n[0]+' '+n[1]).slice(0,6)`), gpu: await evaluate("({...__gpu(),files:undefined,unknown:undefined})"), counts: await evaluate("__ic.memory()"), errors: exceptions.length + networkErrors.length }; rows.push(row); console.log(JSON.stringify(row));
  }
  console.log({ exceptions: exceptions.slice(0, 3), networkErrors: networkErrors.slice(0, 5) }); await writeFile(join(out, NAME + "-list.json"), JSON.stringify(rows, null, 1));
}

/** mirror: the selves are called, then the hero casts two skills and they cast them too. */
async function mirrorFilm() {
  const total = Number(process.env.FRAMES ?? 1000), at = Object.fromEntries((process.env.PLAN ?? "14:2,150:3,440:4").split(",").map(row => row.split(":").map(Number)));
  await movieBoot(240); await begin(true); await help(); await soundReady();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 420 });
  await evaluate(`(async()=>{const K=await import("/src/sim/skills.ts"),F=await import("/src/sim/fixed.ts");window.__mirrorCast=slot=>{const w=__ic.world(),h=w.heroes[0];w.skills.seats[0].cooldownUntil[slot]=0;
    return K.resolveCast(w,{seat:0,slot,actionId:900000+w.tick,wordId:'cap',tick:w.tick,channel:'typing',quality:'good',origin:{x:h.x,z:h.z},aim:{x:h.x,z:h.z-F.mToU(12)},state:'held',heldUntil:-1,target:null,node:null});};__cw.clear();return true;})()`);
  await tick(90); await evaluate("(()=>{const n=__cw.crowd(90,40,true);__cw.pinUntil=1e9;return n;})()");
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const links = await evaluate("__links.length"), cast = [];
  if (process.env.PROBE) {
    await evaluate(`__mirrorCast(2)`); await tick(135);
    console.log("PROBE", JSON.stringify(await evaluate(`(()=>{const out={selves:null,player:[]};const scene=__three.scene;if(!scene)return Object.keys(__ic);
      scene.traverse(o=>{if(o.name==="mirror-selves"){out.selves={visible:o.visible,children:o.children.map(c=>c.name+":"+c.visible+":"+c.children.length)};}
        if(o.name==="player"){o.traverse(m=>{if(m.isMesh)out.player.push([m.name,m.type,m.visible]);});}});return out;})()`)));
    return;
  }
  while (frames.length < total) { if (at[frames.length]) cast.push(await evaluate(`__mirrorCast(${at[frames.length]})`)); await evaluate("__cw.heal()"); await tick(1, 20000); }
  console.log({ cast, linksDuring: (await evaluate("__links.length")) - links });
  await save({ cast });
}

/** boss: Taotie on the field with a few dozen foes, his three attacks in turn, the hero standing where he is (BOSS, FRAMES, BOSS_AT). */
async function bossFilm() {
  const id = process.env.BOSS ?? "taotie", total = Number(process.env.FRAMES ?? 1260);
  await movieBoot(240); await begin(true); await help(); await soundReady();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 300 });
  if (!(await evaluate(`__ic.summonBoss(${Number(process.env.BOSS_AT ?? 13)},${JSON.stringify(id)})`))) throw Error("no boss");
  await evaluate("__cw.clear(),true"); await tick(300);
  await evaluate(`(()=>{const w=__ic.world(),b=w.beasts.list.find(b=>b.alive&&b.boss);w.boss.strikes=0;b.attackAt=w.tick+40;return true;})()`);
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const probes = [];
  while (frames.length < total) { await evaluate("__cw.heal()"); await tick(1, 20000); probes.push(await evaluate(`(()=>{const w=__ic.world();return {tick:w.tick,defs:w.telegraphs.active.map(t=>t.def),links:__links.length};})()`)); }
  const starts = []; probes.forEach((p, i) => p.defs.forEach(d => { if (!probes[i - 1]?.defs.includes(d)) starts.push([i, d]); }));
  console.log(JSON.stringify(starts), { linksDuring: probes.at(-1).links - probes[0].links });
  await save({ starts });
}

/** The keys a steady typist would press: finish the locked word, else the skill slot that waited longest, else ô 1; Space once three foes are near. */
const installTypist = () => evaluate(`(()=>{const last={},casts=[];let next=0,seen=0;
  window.__typist={casts,step(gap){const s=__ic.state(),w=__ic.world();
    for(const e of w.events?.lastTick?.()??[]){if(e.tick<seen)continue;if(e.type==='cast'&&e.state==='resolved'&&typeof e.slot==='number')casts.push([e.tick,e.slot]),last[e.slot]=e.tick;if(e.type==='skill-fx'&&e.van?.stage==='van-charge')casts.push([e.tick,5]);}
    seen=w.tick;
    if(s.paused||s.countdown||w.phase==='victory'||w.phase==='defeat'||w.tick<next)return null;
    const offer=w.cardOffer;if(offer){const t=offer.words[0].text;this.card=this.card?.pick===offer.pick?this.card:{pick:offer.pick,n:0,from:w.tick+200};if(this.card.n>=t.length&&w.tick>next+120)this.card.n=0;if(w.tick<this.card.from||this.card.n>=t.length)return null;next=w.tick+gap;return t[this.card.n++];}
    const h=w.heroes?.[0]??__ic.local();if(w.casts.prepared[0]&&w.beasts.list.filter(b=>b.alive&&Math.hypot(b.x-h.x,b.z-h.z)<60000*15).length>=${process.env.FOES ?? 3}){next=w.tick+20;return ' ';}
    const L=w.words.live.filter(x=>x.seat===0&&x.kitSlot>=0&&!x.jammed&&(x.state==='ready'||x.state==='typing')),lock=w.words.sessions[0].router.lock;
    let x=L.find(y=>y.kitSlot===lock);const fresh=!x;
    if(!x){const r=y=>y.slot===null||y.slot===undefined?-1:y.slot===5?0:y.slot===1?1e9:(last[y.slot]??0)+1;x=L.sort((a,b)=>r(a)-r(b))[0];}
    if(!x)return null;const c=x.text[x.typed];next=w.tick+(x.typed+1>=x.text.length?gap+14:gap+[0,2,-1,1][x.typed%4]);return c;}};return true;})()`);

/** A match as it is played: the waves' own foes, the player's own life, words typed at a steady hand. Filmed from the first full energy bar. */
async function match() {
  const GAP = Number(process.env.GAP ?? 10), SECONDS = Number(process.env.SECONDS ?? 75), PM = Number(process.env.FROM_PM ?? 88000), WAVE = Number(process.env.WAVE ?? 2);
  // review=0: the word card of a break would hold the world until it is answered.
  await movieBoot(Number(process.env.OFFLINE ?? 520), { query: "&review=0" }); await begin(true); await soundReady(); await installTypist();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 470 });
  const turn = async () => { const k = await evaluate(`__typist.step(${GAP})`); if (k) await key(send, k); await tick(1, 20000); };
  let state, stuck = -1;
  for (let n = 0; n < 26000; n++) {
    await turn();
    if (n % 30 === 0) { state = await evaluate("(()=>{const w=__ic.world();return {tick:w.tick,phase:w.phase,wave:w.waves.index,pm:w.seats[0].chanNguyenPm,hp:__ic.local().hp,live:w.beasts.live,casts:__typist.casts.length};})()"); if (n % 600 === 0) console.log(JSON.stringify(state)); }
    if (state.phase === "defeat" || state.phase === "victory") throw Error("match ended before the film: " + JSON.stringify(state));
    if (n % 600 === 0) { if (stuck === state.tick) { await writeFile(join(out, "stuck.png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); throw Error("the match stands still: " + (await evaluate("JSON.stringify([__ic.state(),__ic.world().cardOffer])"))); } stuck = state.tick; }
    if (state.phase === "wave" && state.wave >= WAVE && state.pm >= PM) break;
  }
  console.log("filming from", state);
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const probes = [];
  while (frames.length < SECONDS * 60) {
    await turn();
    if (frames.length % 6 === 0) probes.push(await evaluate("(()=>{const w=__ic.world();return {tick:w.tick,phase:w.phase,wave:w.waves.index,hp:__ic.local().hp,live:w.beasts.live,draws:__ic.perf().drawCalls};})()"));
  }
  const casts = await evaluate("__typist.casts"), replay = await evaluate("(()=>{const r=__ic.replayCheck();return r&&{same:r.same};})()");
  const from = probes[0].tick;
  const inFilm = casts.filter(([t]) => t >= from).map(([t, slot]) => [+((t - from) / 60).toFixed(2), slot]);
  console.log({ inFilm, replay, maxLive: Math.max(...probes.map(p => p.live)), draws: Math.max(...probes.map(p => p.draws)), end: probes.at(-1) });
  await save({ from: state, casts, inFilm, replay, probes });
}

/** The two sword skills at once, over 90 foes that stay: the ward, and 3 s later Myriad Swords, whose great blade meets the ward's second sword. */
async function pair() {
  await movieBoot(120); await begin(true); await help(); await soundReady();
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 540 });
  await evaluate("__cw.clear(),__cw.ready(),true"); await tick(90);
  await evaluate("__cw.crowd(90,40,true),__cw.pinUntil=1e9,true"); await tick(2);
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const second = Number(process.env.SECOND ?? 5), at = Number(process.env.SECOND_AT ?? 180), casts = []; let draws = 0;
  while (frames.length < 1020) {
    if (frames.length === 12) casts.push(await evaluate("__cw.cast(3)"));
    if (frames.length === 12 + at) casts.push(await evaluate(`__cw.cast(${second})`));
    await evaluate(markOlder + "__cw.heal()"); await tick(1, 20000);
    draws = Math.max(draws, await evaluate("__ic.perf().drawCalls"));
  }
  console.log({ casts, draws }); await save({ casts, draws, option: OPTION ?? null });
}

const box = selector => evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)return null;n.scrollIntoView({block:"nearest"});const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
const skills = () => evaluate("__ic.world().seats[0].loadout.skills");
/** The pointer travels before it clicks, so the film can be followed. */
let mouse = { x: 960, y: 540 };
async function click(selector, steps, wait) {
  const to = await box(selector); if (!to) throw Error("no " + selector);
  for (let i = 1; i <= steps; i++) { const e = i / steps, s = e * e * (3 - 2 * e); await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mouse.x + (to.x - mouse.x) * s, y: mouse.y + (to.y - mouse.y) * s }); await wait(1); }
  mouse = to; await wait(6); await press(to.x, to.y); await wait(2);
}

/** The picker in prep, on the virtual clock: open, change two slots, swap them, close, start. */
async function pick() {
  await movieBoot(120, { four: "" }); await soundReady().catch(() => {});
  frameDir = await capture.createFrames(out, ".frames-"); filming = true;
  const log = [], wait = n => tick(n, 20000), note = async what => log.push([frames.length, what, await skills()]);
  // A dot follows the pointer: headless Chrome draws no cursor. In the film only.
  await evaluate(`(()=>{const d=document.createElement('div');d.style.cssText='position:fixed;z-index:99999;width:18px;height:18px;margin:-9px 0 0 -9px;border:2px solid #fff;border-radius:50%;background:rgba(255,255,255,.35);pointer-events:none;left:960px;top:540px';document.body.append(d);addEventListener('pointermove',e=>{d.style.left=e.clientX+'px';d.style.top=e.clientY+'px'},true);addEventListener('mousemove',e=>{d.style.left=e.clientX+'px';d.style.top=e.clientY+'px'},true);return true;})()`);
  await note("prep"); await wait(50);
  await click(".ic-change-skill", 30, wait); await wait(60); await note("open");
  await click('[data-pick-slot="4"]', 30, wait); await wait(24);
  await click('[data-pick-skill="nhat-tuyen-xuyen-van"]', 34, wait); await wait(50); await note("Cloudpiercer in slot 4");
  await click('[data-pick-slot="2"]', 30, wait); await wait(24);
  await click('[data-pick-skill="hoi-kiem-ho-than"]', 34, wait); await wait(60); await note("Sword Ward and Crescents changed places");
  await key(send, "Escape"); await wait(20);
  for (let n = 0; n < 900 && !(await evaluate("__ic.ready")); n++) { await wait(1); await sleep(15); }
  await wait(70); await note("closed");
  await key(send, "Enter"); await wait(170); await note("wave");
  console.log(JSON.stringify(log), await evaluate("({phase:__ic.state().phase,saved:Object.entries(localStorage).filter(([k])=>/skill|loadout|profile/i.test(k)).map(([k,v])=>[k,v.slice(0,300)])})"));
  await save({ log });
}

// xa262: one complete match through CDP input, with optional footage of the opening.
async function play(){
  const film=process.env.FILM, mode=process.env.GAME==='heart'?'heart':'survival'
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false})
  await send('Page.addScriptToEvaluateOnNewDocument',{source:clockSource.replace('now += 1000 / 60;', 'now += (window.stride||1)*1000 / 60;')})
  console.log(await prep(true,{query:'&review=0&speech=0'+(process.env.QUERY??'')}))
  await begin(true); await installTypist()
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:640,y:280})
  await evaluate('window.stride=4')
  const chosen=new Set();let waiting=0;const rows=[];let old=-1,video,count=0
  if(film) video=spawn('/opt/homebrew/bin/ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','15','-vcodec','mjpeg','-i','-','-an','-vcodec','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-crf','17',join(out,NAME+'.mp4')],{stdio:['pipe','ignore','inherit']})
  try{
  for(let n=0;n<18000;n++){
    const s=await evaluate(`(()=>{__captureClock.step();const w=__ic.world();return [w.tick,w.phase,w.waves.index,w.beasts.live,__ic.local().hp,w.stats.kills,__typist.step(16),w.header.feel, w.formation.heart, w.cardOffer?.pick, w.feel?.streak]})()`,20000)
    if(s[6])await key(send,s[6])
    if(n%150===0){
      console.log(n,...s);rows.push(s)
      if(s[0]===old)throw Error('stuck '+JSON.stringify(await evaluate('__ic.state()')))
      old=s[0]
    }
    if(s[1]==='break'&&s[7]&&!s[9]&&!chosen.has(s[2])&&++waiting>=75){
      const target=await evaluate("(()=>{const a=document.querySelector('.ic-camp-qi:not(:disabled)')??document.querySelector('.ic-camp-gold');if(!a)return null;const r=a.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,a.textContent]})()")
      if(target){
        if(s[2]===1)await capture.shot(join(out,NAME+'-camp.jpg'))
        await press(target[0],target[1]);console.log('camp',target,await evaluate('__ic.world().feel.picked'))
        chosen.add(s[2]);waiting=0
      }
    }
    if(film&&count<1350){
      const data=Buffer.from((await send("Page.captureScreenshot",{format:'jpeg',quality:87,optimizeForSpeed:true})).data,'base64')
      if(!video.stdin.write(data))await new Promise(r=>video.stdin.once('drain',r))
      if(++count===1350){video.stdin.end();console.log('film',s)}
    }
    if(['victory','defeat'].includes(s[1])){
      await tick(75)
      await capture.shot(join(out,NAME+'-end.jpg'))
      const replay=await evaluate('(()=>{const r=__ic.replayCheck();return r&&{same:r.same}})()',30000)
      console.log('end',s,replay)
      await writeFile(join(out,NAME+'.json'),JSON.stringify({mode,rows,s,replay,exceptions,networkErrors,count}))
      return
    }
  }
  throw Error('too long')
  }finally{if(video&&!video.stdin.writableEnded)video.stdin.end()}
}

/** D5: pick, swap, reload, play all four, win, restart, lose. Real clock, no film. */
async function flow() {
  const report = {}, wait = n => sleep(n * 16), still = name => capture.shot(join(out, "flow-" + name + ".jpg"), { quality: 90 });
  await prep(false, { four: "" }); report.first = await skills();
  await click(".ic-change-skill", 6, wait); await wait(30);
  await click('[data-pick-slot="4"]', 6, wait); await click('[data-pick-skill="nhat-tuyen-xuyen-van"]', 6, wait);
  await click('[data-pick-slot="2"]', 6, wait); await click('[data-pick-skill="hoi-kiem-ho-than"]', 6, wait);
  report.picked = await skills(); await still("1-picked");
  await key(send, "Escape"); await wait(30);
  await prep(false, { four: "" }); report.afterReload = await skills(); await still("2-after-reload");
  // Back to the new four, by hand again.
  await click(".ic-change-skill", 6, wait); await wait(30);
  await click('[data-pick-slot="4"]', 6, wait); await click('[data-pick-skill="frost-lance"]', 6, wait);
  await click('[data-pick-slot="2"]', 6, wait); await click('[data-pick-skill="nguyet-nhan-lien-hoan"]', 6, wait);
  report.back = await skills(); await key(send, "Escape"); await wait(30); await loaded(false, "new skills");
  report.ends = [];
  for (const [ending, reduced] of [["win", false], ["lose", false], ["win", true], ["lose", true]].filter(([e]) => !process.env.ENDS || e === process.env.ENDS)) {
    if (reduced) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (report.ends.length) { await prep(false, { four: "" }); }
    await begin(false); await help(); await installTypist(); await sleep(500);
    const cast = {};
    await evaluate("__cw.clear(),__cw.crowd(60,30,true),__cw.pinUntil=1e9,true");
    for (const slot of [2, 4, 3, 5]) {
      if (slot === 5) await evaluate("__ic.world().seats[0].chanNguyenPm=100000,true");
      const word = await until(`(__cw.heal(),__slot(${slot})?.state === 'ready' && __slot(${slot}).text)`, { virtual: false });
      const before = await evaluate("__ic.world().tick");
      for (const letter of word) { await key(send, letter); await sleep(60); }
      if (slot === 5) { await sleep(120); await key(send, " "); }
      await sleep(slot === 5 ? 2600 : 700); await evaluate("__cw.heal()");
      cast[slot] = await evaluate(`(()=>{const s=__ic.world().skills;return {after:__ic.world().tick-${before},state:__slot(${slot})?.state,ward:s.aegis?.length??0,ice:s.frostLances?.length??0,van:s.vanKiem?.length??0};})()`);
    }
    await still(`3-${ending}${reduced ? "-reduced" : ""}-all-four`);
    // The match ends while the ward and the swords are on screen.
    // A win is the real one: the boss enters and falls, in its own phase and with no portal left; the sim then ends the match itself.
    if (ending === "win") { await evaluate("__ic.summonBoss(14)"); await sleep(400); await evaluate("__ic.damageBoss(1e8)"); await until("((w)=>{if(w.phase==='wave')w.phase='boss';w.waves.bossStarted=true;w.spawn.pending.length=0;w.survival.portalCount=0;__cw.clear();return w.phase==='victory';})(__ic.world())", { virtual: false, timeoutMs: 15000 }); }
    await evaluate(ending === "win" ? "true" : "(__ic.local().hp=1,__ic.local().hpMax=__ic.local().hpMax,true)");
    if (ending === "lose") await evaluate("__ic.send({type:'down',seat:0}),(async()=>{const l=__ic.local();l.hp=0;l.down=true;})()");
    await sleep(900); await still(`4-${ending}${reduced ? "-reduced" : ""}-at-once`);
    await sleep(4500); await still(`5-${ending}${reduced ? "-reduced" : ""}-after`);
    report.ends.push({ ending, reduced, cast, state: await evaluate("(()=>{const s=__ic.state();return {phase:s.phase,panel:s.panel,veil:s.veil,replay:null};})()"), memory: await evaluate("__ic.memory()"), errors: exceptions.length });
    console.log(JSON.stringify(report.ends.at(-1)));
  }
  await send("Emulation.setEmulatedMedia", { features: [] });
  await writeFile(join(out, NAME + ".json"), JSON.stringify({ ...report, exceptions, networkErrors }, null, 1) + "\n");
  console.log(JSON.stringify(report));
}

/**
 * Frost Lance taken out in prep, then the fight: shader programs linked and frame times from the start on, real clock. Twice: with the
 * picker closed first, and with prep ending while it is still open.
 */
async function swap() {
  const wait = n => sleep(n * 16), report = [];
  for (const how of ["closed", "open"]) {
    await evaluate("localStorage.clear()").catch(() => {}); await prep(false, { four: "" });
    await click(".ic-change-skill", 6, wait); await wait(30);
    await click('[data-pick-slot="4"]', 6, wait); await click('[data-pick-skill="nhat-tuyen-xuyen-van"]', 6, wait);
    const row = { how, held: await skills(), linksInPrep: await evaluate("__links.length") };
    if (how === "closed") { await key(send, "Escape"); await wait(30); await loaded(false, "picked"); await sleep(1500); }
    row.linksWarm = await evaluate("__links.length");
    await evaluate(`(()=>{const w=window.__watch={frames:[],from:performance.now(),links:__links.length,ready:[]};let last;(function f(t){if(last!==undefined)w.frames.push([Math.round(t-w.from),+(t-last).toFixed(1),__ic.ready,__links.length]);last=t;requestAnimationFrame(f)})(performance.now());return true;})()`);
    if (how === "closed") await key(send, "Enter"); else await evaluate("__ic.send({type:'start'})");
    await sleep(1000); await loaded(false, "start");
    await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused", { virtual: false });
    row.waveAt = await evaluate("Math.round(performance.now()-__watch.from)"); await help(); await evaluate("__cw.clear(),__cw.crowd(60,40,true),true");
    for (const slot of [2, 3, 4, 5]) { row["cast" + slot] = await evaluate(`__cw.cast(${slot})`); await sleep(slot === 5 ? 6000 : 2500); }
    const frames = await evaluate("__watch.frames"), fight = frames.filter(f => f[0] >= row.waveAt), ready = frames.filter(f => f[2]);
    Object.assign(row, { linksFromStart: frames.at(-1)[3] - row.linksWarm, linksInFight: frames.at(-1)[3] - fight[0][3], loadingFrames: frames.length - ready.length,
      worstWhileReady: ready.sort((a, b) => b[1] - a[1])[0], worstInFight: [...fight].sort((a, b) => b[1] - a[1]).slice(0, 3), fightFrames: fight.length, linked: await evaluate(`__linkNames.slice(${row.linksWarm}).slice(0,30)`) });
    report.push(row); console.log(JSON.stringify(row));
  }
  await writeFile(join(out, NAME + ".json"), JSON.stringify({ report, exceptions, networkErrors }, null, 1) + "\n");
}

/** Casts by tick from the first; the swords' worst case is Myriad Swords' great blade meeting the ward's second sword. */
const PERF = { none: [[], 11], crescents: [[[0, 2]], 6], ward: [[[0, 3]], 16.5], ice: [[[0, 4]], 12.6], van: [[[0, 5]], 8.5], "ward+van": [[[0, 3], [180, 5]], 16.5], "ward+ice": [[[0, 3], [60, 4]], 16.5], "ice+van": [[[0, 4], [240, 5]], 12.6], all: [[[0, 3], [40, 4], [80, 2], [120, 5]], 16.5] };
// Slot 2 Mirror Selves, slot 3 Bladefall. The three copies arrive at ticks 127, 133 and 139.
PERF["mirror+forge"] = [[[0, 2], [120, 3]], 16.5];
PERF.taotie = [[], 21];
// Longer than crescents and van so the last blows at ticks 582 and 375 and their aftermath are included.
PERF.flock = [[[0, 2]], 12.6];
PERF.starfall = [[[0, 5]], 12.6];
// Keep both endings inside the sample. Ice hits at about 9.4 s, Starfall at 6.25 s.
PERF["ice+starfall"] = [[[0, 4], [190, 5]], 14];
PERF.sky = [[[0, 3]], 9];
PERF.moon = [[[0, 3]], 10];
PERF.mirror = [[[0, 2], [120, 4]], 16.5];
// Slot 0: the lab skill on trial (QUERY='&try=fire-sea').
PERF.try = [[[0, 0]], 12.5];
// A separate frozen-frame experiment. Time repeated full draws and draws without one
// visible layer, fence each with readPixels, reverse order on alternate repetitions.
// No time step or scene update between the two sides of a pair.
function measureLayers(rounds) {
  const stage = window.__three, gl = stage.renderer.getContext(), pixel = new Uint8Array(4);
  const layers = new Map();
  function add(key, object, property = "visible") {
    if (!layers.has(key)) layers.set(key, []);
    layers.get(key).push([object, property]);
  }
  stage.scene.traverseVisible(o => {
    if (!o.material || o.count === 0 || o.geometry?.instanceCount === 0) return;
    let parent = o;
    while (parent && !/^(forge-|mirror-selves|xa195-v13)/.test(parent.name)) parent = parent.parent;
    if (!parent) return;
    const name = o.name || (o.isSkinnedMesh ? "bodies" : "order-" + o.renderOrder);
    const root = parent.name.replace(/-echo-\d+$/, "");
    add(root + "/" + name.replace(/^(xa191\/(?:lotus|breath)|galaxy-cloud-sea-)\d+$/, "$1"), o);
  });
  stage.composer.passes.forEach((pass, i) => {
    if (pass.enabled && pass.material?.uniforms?.tWarp) add("RefractPass-" + i, pass, "enabled");
  });
  const draw = () => {
    const start = window.__wsRealNow();
    stage.render(0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return window.__wsRealNow() - start;
  };
  const entries = [...layers], costs = {};
  draw(); draw();
  for (let r = 0; r < rounds; r++) {
    for (const [key, list] of entries.reverse()) {
      let full;
      if (r % 2 === 0) full = draw();
      for (const [o, prop] of list) o[prop] = false;
      const without = draw();
      for (const [o, prop] of list) o[prop] = true;
      full ??= draw();
      (costs[key] ??= []).push([+full.toFixed(3), +without.toFixed(3)]);
    }
  }
  draw();
  return costs;
}

// AT is a comma-separated list of simulation ticks from the first cast.
async function checkpoints() {
  const rows = [], points = process.env.AT.split(",").map(Number);
  // Warm-up polls depend on load time. Keep their rAF callbacks, but do not
  // advance the phase of camera shake while waiting for files or shaders.
  const source = clockSource.replace("now += 1000 / 60;", "if (window.__runClock) now += 1000 / 60;");
  if (source === clockSource) throw Error("Unexpected virtual clock");
  await send("Page.addScriptToEvaluateOnNewDocument", { source });
  for (const name of process.env.ROWS.split(",")) {
    const { loadout: { skills: four } } = await prep(true);
    if (four.join() !== FOUR) throw Error("Unexpected loadout " + four);
    await evaluate("window.__runClock = true"); await tick(6);
    await begin(true); await help();
    const castTick = Number(process.env.CAST_TICK ?? 396);
    await evaluate("__cw.clear(),__cw.ready(),true");
    await until(`__ic.world().tick >= ${castTick}`, {maxFrames: 500});
    const start = await evaluate("(__cw.clear(), __cw.crowd(90,40,true) === 90 && __ic.world().tick)");
    if (start !== castTick) throw Error("Missing crowd or cast tick: " + start);
    const plan = PERF[name][0], samples = [], load = execFileSync("/usr/bin/uptime", { encoding: "utf8" }).trim();
    for (const at of points) {
      const state = await evaluate(`(() => {
        const plan = ${JSON.stringify(plan)}, w = __ic.world();
        const cast = window.__checkpointCasts ??= [];
        for(let i = 0; i < 1800; i++) {
          const age = w.tick - ${start};
          while(cast.length < plan.length && age >= plan[cast.length][0]) {
            const slot = plan[cast.length][1];
            if (!__cw.cast(slot)) throw Error("Cast failed at " + age);
            cast.push([age,slot]);
          }
          if (age >= ${at}) return {age, tick:w.tick, cast, draws:__ic.perf().drawCalls};
          __cw.heal(); __captureClock.step();
        }
        throw Error("No checkpoint");
      })()`, 40000);
      if (state.age !== at) throw Error("Missed tick " + at);
      if (mode === "layers") state.costs = await evaluate(`(${measureLayers.toString()})(${Number(process.env.ROUNDS ?? 4)})`, 30000);
      else {
        state.image = NAME + "-" + name + "-" + at + ".png";
        await capture.shot(join(out, state.image), { format: "png" });
      }
      samples.push(state);
      console.log(name, at, state.tick, state.draws, Object.keys(state.costs ?? {}).length);
    }
    rows.push({name, four, skills: plan.map(([,slot]) => four[slot-2]), load, start, samples});
    await writeFile(join(out, NAME + ".json"), JSON.stringify({source:process.env.SRC ?? "src", seed:process.env.SEED ?? 1, rows, exceptions, networkErrors}, null, 1));
  }
}

async function perf() {
  const quality = process.env.Q ?? "high", rows = [], names = (process.env.ROWS ?? "none,ward,ice,van,ward+van").split(","), clocks = (process.env.CLOCKS ?? "raf,sync").split(",");
  const trace = process.env.GC_TRACE === "1";
  if (trace && names.length * clocks.length !== 1) throw Error("Trace one take separately");
  let device;
  const saveRows = async () => {
    const file = (process.env.PERF ?? "perf-" + quality + (OPTION ? "-" + OPTION : "")) + ".json";
    const memory = await evaluate("({gpu:{...__gpu(),files:undefined},memory:__ic.memory()})");
    await writeFile(join(out, file), JSON.stringify({ device, source: process.env.SRC ?? "src", seed: process.env.SEED ?? 1, memory, rows, exceptions, networkErrors }, null, 1) + "\n");
  };
  if (process.env.DPR) await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: Number(process.env.DPR), mobile: false });
  if (OPTION === "scale85") await send("Emulation.setDeviceMetricsOverride", { width: 1632, height: 918, deviceScaleFactor: 1, mobile: false });
  // A trial that never opened would be timed as the bare game: refuse it.
  const there = async () => { await until("globalThis.__try?.ready === true || !!globalThis.__try?.problem", { virtual: false, timeoutMs: 25000 }); const why = await evaluate("__try.problem"); if (why) throw Error("trial: " + why); };
  const take = async (plan, seconds, sync) => (plan.some(p => !p[1]) && await there(), await evaluate(`new Promise(done=>{const a=[],d=[],age=[],live=[],plan=${JSON.stringify(plan)};let last,first=0,links,tri=0,n=0,minRatio=Infinity,below2=0;const gl=window.__gl;__cw.clear();const placed=__cw.crowd(90,40,true);let t0;
    function f(t){${markOlder}__cw.heal();const W=__ic.world();if(t0===undefined){t0=t;links=__links.length;first=W.tick;if(${trace})performance.mark("xa203-start");}
      while(n<plan.length&&W.tick>=first+plan[n][0]){plan[n][2]=plan[n][1]?__cw.cast(plan[n][1]):(__try.cast(),W.tick);n++;}
      if(last!==undefined){const ratio=window.__three?.renderer.getPixelRatio() ?? gl.drawingBufferWidth/innerWidth;minRatio=Math.min(minRatio,ratio);if(ratio<2)below2+=t-last;
        if(${sync}){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));a.push(+(performance.now()-t).toFixed(2));}else a.push(+(t-last).toFixed(2));d.push(__ic.perf().drawCalls);tri=Math.max(tri,__ic.perf().triangles);age.push(W.tick-first);live.push(__cw.live());}
      last=t;if(t-t0<${seconds * 1000})requestAnimationFrame(f);else {if(${trace})performance.mark("xa203-end");done({a,d,age,live,placed,plan,minRatio,secondsBelow2:below2/1000,links:__links.length-links,linked:__linkNames.slice(links),tri});}}
    requestAnimationFrame(f);})`, 90000));
  const stats = ({ a, d, age, live, ...r }) => { const s = [...a].sort((x, y) => x - y), q = p => s[Math.max(0, Math.ceil(s.length * p) - 1)], worst = a.indexOf(s.at(-1));
    // Two seconds at a time: where in the cast the frames are dear.
    const spans = []; for (let at = 0; at < age.at(-1); at += 120) { const part = a.filter((_, i) => age[i] >= at && age[i] < at + 120).sort((x, y) => x - y); if (part.length) spans.push([at, +(part.reduce((x, y) => x + y, 0) / part.length).toFixed(1), part[Math.ceil(part.length * .95) - 1]]); }
    return { ...r, frames: s.length, mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p50: q(.5), p95: q(.95), p99: q(.99), worst: s.at(-1), worstAtTick: age[worst], over17_5: s.filter(x => x > 17.5).length, over25: s.filter(x => x > 25).length, draws: { median: [...d].sort((x, y) => x - y)[d.length >> 1], max: Math.max(...d) }, live: [Math.min(...live), Math.max(...live)], spans }; };
  // THRICE=<seconds>: the film of slot 5 three times running in one match (a long cast; what grows is seen from take to take).
  if (process.env.THRICE) {
    ({ device } = { device: await prep(false, { quality, query: process.env.QUERY ?? "" }) });
    await begin(false); await help(); await evaluate("__cw.clear()"); await sleep(9000);
    for (let i = 0; i < 3; i++) { await evaluate("__cw.ready(),true"); const row = stats(await take([[0, 5, 0]], Number(process.env.THRICE), false)); const g = await evaluate("(()=>{const i=__three?.renderer?.info??{};return {gpu:{...__gpu(),files:undefined},geometries:i.memory?.geometries,textures:i.memory?.textures,programs:i.programs?.length};})()"); rows.push({ name: "film-" + (i + 1), ...row, ...g }); console.log(JSON.stringify({ i, p95: row.p95, worst: row.worst, over25: row.over25, links: row.links, plan: row.plan, live: row.live, ...g })); await saveRows(); await sleep(2500); }
    return;
  }
  for (const clock of clocks) for (const name of names) {
    if (name === "ready") {
      await send("Page.navigate", { url: `${base}/?debug=1&mode=survival&wpm=${process.env.WPM ?? 35}&seed=${process.env.SEED ?? 1}&q=${quality}&four=${FOUR}` });
      await loaded(false, "boot");
      const row = await evaluate("({name:'ready',readyMs:performance.now(),four:__ic.world().seats[0].loadout.skills,quality:__ic.state().quality,gpu:__ic.state().gpu})");
      if (process.env.KEYS) row.warpLinks = await evaluate("__linkNames.filter(x => /uZ uWide uGain|uLobe uLean uNoise uNoise uLens|uTail uSpread uNoise uNoise uSpread|uSeed uNoise uNoise uFreq/.test(x[6]))");
      rows.push(row); console.log(JSON.stringify(row)); continue;
    }
    const { loadout: { skills: four } } = await prep(false, { quality, query: process.env.QUERY ?? "" });
    if (four.join() !== FOUR) throw Error("Loadout mismatch: " + four);
    await begin(false); await help(); await evaluate("__cw.clear()"); await sleep(3000);
    if (name === "taotie") {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 300 });
      if (!await evaluate("__ic.summonBoss(13,'taotie')")) throw Error("no boss");
    }
    if (name === "taotie" || (name === "mirror+forge" || name === "mirror")) {
      // Observe the sim on the same frames as take(), including brief telegraphs between attacks.
      await evaluate(`(() => {
        const heal = __cw.heal.bind(__cw);
        __cw.attacks = new Set(); __cw.concurrent = 0;
        __cw.heal = () => {
          heal();
          const w = __ic.world();
          for (const t of w.telegraphs.active) if (t.def.startsWith("taotie-")) __cw.attacks.add(t.def);
          __cw.concurrent = Math.max(__cw.concurrent, w.skills.forge?.length ?? 0);
        };
      })()`);
    }
    if ((name === "mirror+forge" || name === "mirror") && process.env.PROBE) {
      // Optional release trace. With CLOCKS=sync the next heal also sees the previous frame's readPixels wait.
      await evaluate(`(() => {
        let start, last, uploaded = 0, uploadMs = 0;
        const heal = __cw.heal, gl = __gl, upload = gl.texSubImage2D.bind(gl);
        __cw.release = [];
        gl.texSubImage2D = (...args) => {
          const t = performance.now(); upload(...args); uploaded++; uploadMs += performance.now() - t;
        };
        __cw.heal = () => {
          heal();
          const now = performance.now(), tick = __ic.world().tick;
          start ??= tick;
          if (tick - start >= 78 && tick - start <= 101) {
            const { drawCalls, triangles } = __ic.perf();
            __cw.release.push({ age: tick - start, ms: +(now - last).toFixed(2), drawCalls, triangles, uploaded, uploadMs: +uploadMs.toFixed(2), links: __links.length });
          }
          last = now; uploaded = uploadMs = 0;
        };
      })()`);
    }
    if (trace) await send("Tracing.start", {categories:"v8,disabled-by-default-v8.gc,blink.user_timing,devtools.timeline", transferMode:"ReportEvents"});
    const [plan, seconds] = PERF[name], row = { name, quality, four, skills: plan.map(([, slot]) => four[slot - 2]), uncapped, started: new Date().toISOString(), clock: clock === "sync" ? "sync render ms" : "rAF interval ms", load: execFileSync("/usr/bin/uptime", { encoding: "utf8" }).split("averages:")[1].trim(), ...stats(await take(plan.map(p => [...p]), seconds, clock === "sync")) };
    if (trace) row.gc = await finishTrace();
    if (row.plan.some(([, , tick]) => !tick) || row.placed !== 90) throw Error("Incomplete scenario: " + JSON.stringify(row));
    if (name === "taotie") {
      row.attacks = await evaluate("[...__cw.attacks]");
      if (!["taotie-van-phe", "taotie-dong-dien-tran", "taotie-phe-hon"].every(def => row.attacks.includes(def))) throw Error("incomplete boss sequence: " + row.attacks);
    }
    if (name === "mirror+forge" || name === "mirror") {
      row.concurrent = await evaluate("__cw.concurrent");
      if (process.env.PROBE) row.release = await evaluate("__cw.release");
      if (row.concurrent < 4) throw Error("missing copies: " + row.concurrent);
    }
    if (process.env.KEYS) row.keys = await evaluate(`(()=>{const p=__three.renderer.info.programs,late=p.slice(-${row.links}||p.length),cut=k=>k.split(",");
      return late.map(q=>{const a=cut(q.cacheKey);let best=null;for(const r of p){if(r===q||late.includes(r)&&r.id>=q.id)continue;const b=cut(r.cacheKey);if(b[0]!==a[0]||b[1]!==a[1]||b.length!==a.length)continue;const d=a.flatMap((v,i)=>v!==b[i]?[[i,b[i].slice(0,60),v.slice(0,60)]]:[]);if(!best||d.length<best.length)best=d;}return {id:q.id,name:q.name,type:q.type,key:q.cacheKey.slice(0,200),diff:best};});})()`);
    rows.push(row); console.log(JSON.stringify({ ...row, gc: row.gc?.worst, spans: undefined }));
    device ??= await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,dpr:devicePixelRatio,size:[__gl.drawingBufferWidth,__gl.drawingBufferHeight]})");
    await saveRows(); // Keep the first take even if the next load runs out of time.
  }
  if (!device) await saveRows();
}

let cleaning;
/** One clean-up, awaited by whoever asks: a stop during a take ends both the signal's way and the script's own. */
const cleanup = () => cleaning ??= sweep();
async function sweep() {
  try {
    try { await capture.cleanup(); }
    catch (error) {
      // Chrome's network service can finish a profile write just after the browser exits.
      if (error.code !== "ENOTEMPTY" || !capture.profile) throw error;
      await sleep(150);
      await capture.cleanup();
    }
  } finally {
    await vite?.close();
    execFileSync("/bin/rm", ["-rf", join(root, "xa262/vite-skills3-" + process.pid)]);
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  setTimeout(async () => {
    if (cleaning) return;
    console.error("Performance slot timeout");
    await cleanup();
    process.exit(124);
  }, mode.startsWith("minute") ? 1500000 : mode === "play" ? 685000 : 275000).unref();
  await startVite(); await mkdir(out, { recursive: true });
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + installGpu.toString() + ")()" });
  await (mode === "minute" ? minute() : mode === "minuteperf" ? minutePerf() : mode === "play" ? play() : mode === "memory" ? memoryRun() : mode === "layers" || mode === "stills" ? checkpoints() : mode === "trys" ? trySeveral() : mode === "try" ? tryFilm() : mode === "match" ? match() : mode === "boss" ? bossFilm() : mode === "mirror" ? mirrorFilm() : mode === "pick" ? pick() : mode === "flow" ? flow() : mode === "swap" ? swap() : mode === "pair" ? pair() : mode === "perf" ? perf() : single(mode));
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors: networkErrors.slice(0, 20) }).slice(0, 3000));
  await cleanup();
}
// Vite can keep a handle open after close(); the GPU queue must not wait for it.
process.exit();
