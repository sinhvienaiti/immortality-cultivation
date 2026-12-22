#!/usr/bin/env node
// xa166, adapted from sword-array-v3-ingame. One private headless Chrome, virtual movie then real rAF.
// Run with ../../.local/bin/heavy.sh --perf node scripts/capture/cloudpiercer-v3-ingame.mjs
import { execFileSync, spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
import { navigateCapture } from "./capture-preflight.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/cloudpiercer-v3-ingame");
let mode = "movie";
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: (command, args, options) => spawn(command, [...FLAGS, ...args], options) });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
async function startVite() {
  // No watcher and no hot reload: an edit elsewhere must not restart the take.
  // Instrument the existing game call only in this capture server. No production debug API.
  const meter = { name: "cloudpiercer-cpu", enforce: "pre", transform(source, id) {
    if (!id.endsWith("/src/app/app.ts")) return;
    const call = "if (assetsReady) renderer.render(timing.dt);";
    if (!source.includes(call)) throw Error("Render call changed");
    return source.replace(call, `if (assetsReady) {
      const t = performance.now();
      renderer.render(timing.dt);
      window.__cpu?.push(performance.now() - t);
      if (window.__lineEvents) for (const e of events)
        if (e.stage === "line" || e.cleave) window.__lineEvents.push(e);
    }`);
  }};
  vite = await createServer({ root, plugins: [meter], server: { host: "127.0.0.1", port: 3019, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
  await vite.listen();
  base = "http://127.0.0.1:" + vite.httpServer.address().port;
}
async function until(expression, { virtual = true, maxFrames = 3600, timeoutMs = 90000 } = {}) {
  const deadline = performance.now() + timeoutMs;
  for (let n = 0; n < maxFrames && performance.now() < deadline; n++) { const v = await evaluate(expression); if (v) return v; if (virtual) await tick(); else await sleep(40); }
  throw new Error("Capture condition timed out: " + expression + "; " + JSON.stringify(await evaluate("window.__ic?.state()")));
}
async function press(x, y) { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); }
async function boot(virtual) {
  const url = `${base}/?debug=1&mode=survival&wpm=35&seed=1&q=${mode === "movie" ? "high" : process.env.Q ?? "high"}`;
  if (!virtual) await navigateCapture(capture, url);
  else {
    // The scene warm-up waits on animation frames: step the virtual clock while it loads.
    await send("Page.navigate", { url });
    const deadline = performance.now() + 120000;
    for (;;) {
      const ready = await evaluate("(window.__captureClock?.step(), window.__ic?.ready === true)").catch(() => false);
      if (ready) break;
      if (performance.now() > deadline) throw new Error("not ready in 120 s");
      await sleep(15);
    }
  }
  if (mode === "movie") await evaluate(`(${observeAudio.toString()})()`);
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused", { virtual });
  await evaluate("window.__lineEvents=[]");
  await sleep(6000); if (virtual) await tick(3);
  const gpu = await evaluate("window.__ic.state().gpu");
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error("Hardware WebGL required: " + gpu);
  await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused", { virtual });
  // Keep the hero up and set a crowd ahead of each cast; nothing else in the sim is touched.
  await evaluate(`(async()=>{const [S,F,P,C]=await Promise.all(['skills','fixed','spawn','combat'].map(n=>import('/src/sim/'+n+'.ts')));const w=()=>window.__ic.world(),U=F.mToU;
    const kinds=['phong-lang','nham-vien','phong-lang','thiet-giap-tru','phong-lang'];
    window.__cw={crowd(deg,n,hold){const W=w(),h=W.heroes[0],a=deg*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a);
        for(let k=0;k<n;k++){const row=Math.floor(k/9),f=3.3+2.3*row+.5*(k%3),s=(k%9-4)*1.8+(row%2 ? .35 : -.35),at={x:h.x+Math.round(U(1)*(dx*f-dz*s)),z:h.z+Math.round(U(1)*(dz*f+dx*s))};
          let b;for(const kind of [kinds[k%kinds.length],'phong-lang']){try{b=P.spawnBeast(W,kind,'A',{wave:W.wave??1,...at});break;}catch{}}
          if(b&&hold)b.hp=b.hpMax=b.hpMax*3;if(b)this.pins.push([b,b.x,b.z]);}},pins:[],pinUntil:-1,
      cast(deg,n=36,hold=true){const W=w(),h=W.heroes[0],a=deg*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a);
        for(const b of W.beasts.list)if(b.alive&&!b.boss)C.damageBeast(W,b,b.hp+1e6,'typed',{seat:0,source:'slot1',grade:'good',scaled:true});for(const s of W.skills.seats??[W.skills])if(s?.cooldownUntil)s.cooldownUntil[2]=0;
        this.pins=[];this.crowd(deg,n,hold);this.pinUntil=W.tick+69;
        const ok=S.resolveCast(W,{seat:0,slot:2,actionId:900000+W.tick,wordId:'cap',tick:W.tick,channel:'typing',quality:'good',origin:{x:h.x,z:h.z},aim:{x:h.x+Math.round(U(12)*dx),z:h.z+Math.round(U(12)*dz)},state:'held',heldUntil:-1,target:null,node:null});
        return {ok,tick:W.tick,live:W.beasts.list.filter(b=>b.alive).length};},
      heal(){/* the crowd waits in front, so the hero stays in view until the giant lands */if(w().tick<this.pinUntil)for(const [b,x,z] of this.pins)if(b.alive){b.x=x;b.z=z;}const l=window.__ic.local();if(l){l.hp=l.hpMax;}for(const h of w().heroes)h.hp=h.hpMax;}};return true;})()`);
}
const free = "(window.__cw.heal(),!window.__ic.world().skills.strikes.some(s=>s.kind==='line'))";

function installCounter() {
  window.__shaderLog = [];
  const proto = WebGL2RenderingContext.prototype;
  const link = proto.linkProgram;
  proto.linkProgram = function(program) {
    const source = this.getAttachedShaders(program).map(shader => this.getShaderSource(shader));
    window.__shaderLog.push({ at: performance.now(), shaders: source.map(s => s.match(/#define SHADER_NAME (.+)/)?.[1]),
      cleave: source.some(s => /laneZ|rockP|sideWave|varying vec3 paint/.test(s)) });
    return link.call(this, program);
  };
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

async function observeAudio() {
  const { RecordedCardAudio } = await import("/src/audio/hooks.ts");
  const { ARRAY_SOUNDS } = await import("/src/audio/sword-array-v3.ts");
  const { CRESCENT_SOUNDS } = await import("/src/audio/crescent-w1.ts");
  const { CLEAVE_CUES } = await import("/src/audio/cloudpiercer-v3.ts");
  const { SOUNDS } = await import("/src/audio/catalog.ts");
  const required = [...[...ARRAY_SOUNDS, ...CRESCENT_SOUNDS].filter(c=>CLEAVE_CUES.some(m=>m.id===c.id)), ...SOUNDS.filter(c => c.id.startsWith("key-"))]
    .flatMap(c => [...c.files ?? [], ...c.shortFiles ?? []]);
  const proto = RecordedCardAudio.prototype, { preload, play } = proto;
  let sink;
  window.__movieReady = () => window.__movieReverb?.buffer && sink?.context === window.__offline
    && required.every(file => sink.buffers.has(file));
  window.__takes = [];
  proto.preload = function (...args) {
    sink = this;
    return preload.apply(this, args);
  };
  proto.play = function (card, options) {
    this.onTake = take => window.__takes.push({ id: card.id, ...take });
    return play.call(this, card, options);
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

async function movie() {
  const seconds = 180;
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource + `(${installOffline.toString()})(${seconds});` });
  try { await boot(true); } finally { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
  await until("window.__movieReady()", { virtual: false });
  await until(free);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 305 });
  await evaluate(`(async () => {
    const { slotEntry } = await import("/src/sim/words.ts");
    const w = __ic.world();
    window.__slot2 = () => slotEntry(w, 0, 2);
    for (const seat of w.skills.seats ?? [w.skills]) if (seat?.cooldownUntil) seat.cooldownUntil[2] = 0;
  })()`);
  const word = await until("__slot2()?.state === 'ready' && __slot2().text");
  if (!/^[a-z]+$/i.test(word)) throw Error("Invalid slot 2 word: " + word);
  let seed = 1;
  const gaps = Array.from(word.slice(1), () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.round(3600 / (35 * 5) + 8 * (seed / 2 ** 32 - .5));
  });
  const typingFrames = gaps.reduce((a, b) => a + b, 0);
  const crowd = await evaluate(`(() => {
    __cw.crowd(0, 36, true);
    __cw.pinUntil = __ic.world().tick + ${60 + typingFrames + 68};
    return { count: __cw.pins.length, quality: __ic.state().quality, gpu: __ic.state().gpu };
  })()`);
  console.log({ word, gaps, crowd, seconds, profile: capture.profile });
  if (!crowd.count) throw Error("Crowd missing");
  frameDir = await capture.createFrames(out, ".frames-");
  filming = true;
  const ticks = [];
  const advance = async count => {
    for (let i = 0; i < count; i++) {
      await evaluate("__cw.heal()");
      await tick(1, 10000);
      ticks.push(await evaluate("__ic.world().tick"));
    }
  };
  await advance(60);
  for (const [i, letter] of [...word.toLowerCase()].entries()) {
    if (i) await advance(gaps[i - 1]);
    await key(send, letter);
  }
  let cast;
  for (let n = 0; n < 60 && !cast; n++) {
    await advance(1);
    cast = await evaluate("__ic.world().skills.strikes.find(s=>s.kind==='line')?.launchTick");
  }
  if (!cast) throw Error("No typed cast: " + JSON.stringify(await evaluate("({slot:__slot2(),takes:__takes.slice(-5)})")));
  const castFrame = frames.length - 1;
  console.log({ cast, castFrame });
  while (await evaluate(`__ic.world().tick - ${cast} < 392`)) {
    if (frames.length - castFrame > 720) throw Error("Simulation stopped during cast");
    await advance(1);
  }
  filming = false;
  const { takes, t0, elapsed } = await evaluate("({takes:__takes,t0:__offlineT0,elapsed:__offline.currentTime})");
  const first = frames[0].pageMs, last = frames.at(-1).pageMs;
  const offset = (first - t0) / 1000;
  const cues = takes.filter(t => t.at >= offset && t.at < elapsed + 1 / 60);
  const keys = cues.filter(t => t.bus === "typing" && t.id.startsWith("key-") &&
    t.at - offset >= .95 && t.at - offset <= castFrame / 60 + .15);
  const skill = cues.filter(t => t.id.startsWith("sword-array-v3:") || t.id === "crescent-w1:qislash-1");
  const strikes = skill.filter(t => t.id.includes(":fs-stake-"));
  const fall = skill.find(t => t.id === "sword-array-v3:ult-climax-boom");
  const byBus = {};
  for (const t of cues) byBus[t.bus] = (byBus[t.bus] ?? 0) + 1;
  const result = { word, cast, castFrame, ticks, lineEvents: await evaluate("__lineEvents"), offset, byBus, skill, keys: keys.length, frames: frames.length, crowd,
    programs: await evaluate("__shaderLog"), exceptions, networkErrors };
  console.log("Movie", { frames: frames.length, keys: keys.length, strikes: strikes.length, fall: !!fall, cues: skill.length });
  await writeFile(join(out, "movie.json"), JSON.stringify(result, null, 2));
  const hits = result.lineEvents.filter(e => e.cleave);
  if (!hits.length || hits.some(e => e.tick !== cast + 72) || keys.length !== word.length ||
      strikes.length !== 1 || !fall || skill.length !== 8) throw Error("Check timing, keys and takes in movie.json");
  const encoded = await evaluate(`(${renderPcm.toString()})(${first},${last})`, 300000);
  const pcm = Buffer.from(encoded, "base64");
  if (pcm.length !== frames.length * 800 * 4) throw Error("Audio/video clock mismatch");
  const owner = join(reviewRoot, "owner-review/2026-12-16/tu-tien/cloudpiercer-v3-ingame");
  await mkdir(owner, { recursive: true });
  const video = join(owner, "TRONG-GAME-CO-TIENG-1920x1080.mp4");
  const ffmpeg = process.env.FFMPEG ?? "/opt/homebrew/bin/ffmpeg";
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-framerate", "60", "-i", join(frameDir, "%06d.jpg"),
    "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:v", "libx264", "-threads", "4",
    "-crf", "18", "-pix_fmt", "yuv420p", "-r", "60", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
    "-movflags", "+faststart", video], { input: pcm });
  console.log(video);
  const lab = join(reviewRoot, "captures/tu-tien/cloudpiercer-v3/claude-r8-1920x1080-cloudpiercer-v3.mp4");
  const mag = (args, input) => execFileSync("/opt/homebrew/bin/magick", args, { input, maxBuffer: 64e6 });
  const rows = [];
  for (const t of [24, 58, 68, 72, 78, 92, 115, 174, 320]) {
    // The lab film has 0.30 s of lead. Use sim time for the game, including hit stop.
    const f = ticks.findIndex(v => v >= cast + t + 1);
    if (f < 0) throw Error("Missing tick " + t);
    const pics = [lab, video].map((file, i) => execFileSync(ffmpeg, ["-loglevel","error","-ss",
      ((i ? f : 18 + t) / 60).toFixed(6),"-i",file,"-frames:v","1","-vf","scale=960:540:flags=lanczos","-f","image2pipe","-vcodec","ppm","-"], { maxBuffer: 8e6 }));
    rows.push(mag(["ppm:-","+append","-background","#131e2b","-gravity","north","-splice","0x46",
      "-font","/System/Library/Fonts/Supplemental/Arial.ttf","-pointsize","24","-fill","#eef7ff","-gravity","NorthWest",
      "-annotate","+20+9","LAB   /   r8     ·     " + (t/60).toFixed(2) + " s",
      "-annotate","+980+9","GAME   /   High 1080p     ·     tick +" + t + "     ·     " + (f/60).toFixed(2) + " s trong phim","ppm:-"], Buffer.concat(pics)));
  }
  mag(["ppm:-","-append","-quality","94",join(owner,"LAB-GAME.jpg")], Buffer.concat(rows));
}
async function perf(round) {
  await boot(false);
  console.log("Real clock ready");
  const sample = (seconds, before = "") => evaluate(`new Promise(done=>{const a=[],d=[];window.__cpu=[];let last,t0;const cast=${before || "null"};function f(t){t0??=t;if(last!==undefined){a.push(+(t-last).toFixed(2));d.push(window.__ic.perf().drawCalls??0);}last=t;window.__cw.heal();if(t-t0<${seconds * 1000})requestAnimationFrame(f);else done({a,d,cpu:window.__cpu,cast});}requestAnimationFrame(f);})`, 60000);
  await evaluate("window.__cw.crowd(0,90,true);window.__cw.pinUntil=__ic.world().tick+330");
  await until(free, { virtual: false });
  const live = await evaluate("window.__ic.world().beasts.list.filter(b=>b.alive).length");
  const stats = ({ a, d, cpu, cast }) => {
    if (!cpu.length || (cast && !cast.ok)) throw Error("Invalid render/cast sample");
    const times = [...cpu].sort((x,y)=>x-y);
    const renderMs = { frames: times.length, median: times[times.length>>1], p95: times[Math.ceil(times.length*.95)-1], max: times.at(-1), over17_5: times.filter(t=>t>17.5).length };
    const s = [...a].sort((x, y) => x - y);
    return { cast, renderMs, over17_5: a.filter(t=>t>17.5).length, frames: s.length, p50: s[s.length >> 1],
      p95: s[Math.ceil(s.length * .95) - 1], p99: s[Math.ceil(s.length * .99) - 1], max: s.at(-1),
      first10: a.slice(0, 10), draws: d.length ? { max: Math.max(...d), median: [...d].sort((x, y) => x - y)[d.length >> 1] } : null };
  };
  await waitIdle();
  const idle = stats(await sample(5));
  const casts = [];
  for (const deg of [0, 90]) {
    await waitIdle();
    await until(free, { virtual: false });
    const before = await evaluate("(__shaderLog.length=0,window.__ic.memory())");
    casts.push({ deg, before, ...stats(await sample(6.5, `window.__cw.cast(${deg},90,true)`)), after: await evaluate("window.__ic.memory()"), programs: await evaluate("__shaderLog"), live: await evaluate("__cw.pins.length") });
    await sleep(500);
  }
  const device = await evaluate("({gpu:window.__ic.state().gpu,quality:window.__ic.state().quality,dpr:devicePixelRatio,canvas:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height])})");
  await writeFile(join(out, `perf-${round}.json`), JSON.stringify({ clock: "real rAF", size: "1920x1080", device, live, idle, casts, exceptions, networkErrors }, null, 2) + "\n");
  console.log("p95", idle.p95, casts.map(c=>[c.p95,c.over17_5,c.renderMs,c.programs.length,c.live]));
  if (device.quality !== "high" || !device.canvas.some(([w,h]) => w === 1920 && h === 1080) ||
      casts.some(c => c.cast.live !== 90 || c.programs.length || c.over17_5 || c.renderMs.over17_5)) process.exitCode = 1;
}
let cleaning = false;
async function cleanup() { if (cleaning) return; cleaning = true; try { await capture.cleanup(); } finally { await vite?.close(); } }
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
function busy() {
  return execFileSync("/bin/ps", ["-axo", "args="], { encoding: "utf8" }).split("\n")
    .some(line => /^(?:\/.*\/)?(?:Google Chrome|Chromium|chrome|headless_shell)\s+--/i.test(line.trim()) &&
      /--headless\b/.test(line) && !(capture.profile && line.includes(capture.profile)));
}
async function waitIdle() {
  const end = Date.now() + 1800000;
  while (busy()) {
    if (Date.now() > end) throw Error("GPU busy after 30 min");
    await sleep(5000);
  }
}
try {
  await waitIdle();
  await startVite(); await mkdir(out, { recursive: true });
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + installCounter.toString() + ")()" });
  console.log("Profile", capture.profile);
  await waitIdle();
  try { await movie(); } catch (error) { console.error("Movie failed", error); process.exitCode = 1; }
  await waitIdle();
  mode = "perf";
  for (let round = 1; round <= 2; round++) { await waitIdle(); await perf(round); }
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000));
} catch (error) {
  console.error(error.stack, JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000));
  process.exitCode = 1;
} finally { await cleanup(); }
