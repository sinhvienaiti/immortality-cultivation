#!/usr/bin/env node
// Ice Meteor Rain v14 B in game, with the four-slot loadout (22/12/2026), from ice-meteor-v13-ingame. One private headless Chrome.
//   heavy.sh --gpu  node scripts/capture/ice-meteor-v14-ingame.mjs movie   virtual clock, 840 frames, offline sound
//   heavy.sh --perf node scripts/capture/ice-meteor-v14-ingame.mjs perf    real clock, no filming
import { execFileSync, spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/skills3-ingame/P3");
const mode = process.argv[2] ?? "movie", FRAMES = 840, NAME = process.env.NAME ?? "game";
/** Ticks after the cast kept as full-size PNG. */
const STILLS = [36, 66, 118, 240, 383, 480, 494, 504, 540, 614];
const FOUR = process.env.FOUR ?? "nguyet-nhan-lien-hoan,hoi-kiem-ho-than,frost-lance,van-kiem";
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: (command, args, options) => spawn(command, [...FLAGS, ...args], options) });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture: { step: capture.step, shot: (file, o) => capture.shot(file, { ...o, quality: 95 }) }, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
async function startVite() {
  // No watcher and no hot reload: an edit elsewhere must not restart the take.
  vite = await createServer({ root, cacheDir: join("/tmp", "vite-ice-v14-" + process.pid), server: { host: "127.0.0.1", port: 3087, strictPort: false, watch: null, hmr: false }, logLevel: "error",
    // LIGHT=0 serves the same game without v14's lotus light, to price it.
    plugins: process.env.LIGHT === "0" ? [{ name: "no-lotus-light", enforce: "pre", transform: (code, id) => id.endsWith("/ice-meteor-v13.ts") ? code.replace("assets, lotusLight());", "assets);") : null }] : [] });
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
/** What the page holds on the GPU, counted at the WebGL calls: every mip of every live texture, and the ice rain's own share by image URL. */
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
  wrap("texStorage2D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], 1, a[0] === G.TEXTURE_CUBE_MAP ? 6 : 1), src: "" }); });
  wrap("texStorage3D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], a[5], 1), src: "" }); });
  const image = a => a.find(x => x && typeof x === "object" && "width" in x);
  wrap("texSubImage2D", a => { const s = sizes.get(bound(a[0])), i = image(a); if (s && i?.src) s.src = i.src; });
  wrap("texImage2D", a => { const t = bound(a[0]), i = image(a), w = i ? i.width : a[3], h = i ? i.height : a[4]; if (!t) return;
    const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], w, h); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); if (i?.src) s.src = i.src; sizes.set(t, s); });
  wrap("compressedTexImage2D", a => { const t = bound(a[0]); if (!t) return; const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], a[3], a[4]); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); sizes.set(t, s); });
  window.__gpu = () => { let total = 0, ice = 0, iceN = 0; const files = []; for (const s of sizes.values()) { total += s.bytes; if (/ice-meteor-v13/.test(s.src)) { ice += s.bytes; iceN++; files.push([s.src.split("ice-meteor-v13/")[1], +(s.bytes / 1048576).toFixed(2)]); } }
    return { textures: sizes.size, totalMB: +(total / 1048576).toFixed(1), iceTextures: iceN, iceMB: +(ice / 1048576).toFixed(1), files, unknown }; };
  window.__links = [];
  wrap("linkProgram", function () { window.__links.push(performance.now()); });
  wrap("viewport", function () { if (this.canvas?.width >= 1000) window.__gl = this; });
}
async function boot(virtual) {
  await send("Page.navigate", { url: `${base}/?debug=1&mode=survival&wpm=35&seed=1&q=high&four=${FOUR}` });
  await loaded(virtual, "boot");
  if (virtual) await evaluate(`(${observeAudio.toString()})()`);
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused", { virtual });
  if (virtual) await tick(3); else await sleep(300);
  await loaded(virtual, "loadout");
  await until("__ic.world().seats[0].loadout.skills?.[2] === 'frost-lance'", { virtual });
  await sleep(6000); if (virtual) await tick(3);
  const state = await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,loadout:__ic.world().seats[0].loadout})");
  if (!state.gpu || /swiftshader|llvmpipe|software/i.test(state.gpu)) throw new Error("Hardware WebGL required: " + state.gpu);
  if (state.quality !== "high") throw new Error("Quality is " + state.quality);
  console.log(state);
  await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused", { virtual });
  // The crowd walks as in play. Only the hero's life, the start places and the foes' life are set here.
  await evaluate(`(async()=>{const [S,F,P,C]=await Promise.all(['skills','fixed','spawn','combat'].map(n=>import('/src/sim/'+n+'.ts')));const w=()=>window.__ic.world(),U=F.mToU;
    // Wave 5's mix (waves.ts): two thirds rats, then wolves, boars, apes and crows.
    const kindOf=k=>k%18===4?'nham-vien':k%18===11?'thiet-giap-tru':k%18===16?'hoa-nha':k%5===2?'phong-lang':'thach-thu';
    window.__cw={pins:[],pinUntil:-1,
      clear(){const W=w();for(const b of W.beasts.list)if(b.alive&&!b.boss)C.damageBeast(W,b,b.hp+1e6,'typed',{seat:0,source:'slot1',grade:'good',scaled:true});this.pins=[];},
      /** n foes in rows ahead of the hero, 4 to 27 m away; every other one keeps its own life, the others hp times more. */
      crowd(n,hp,all=false){const W=w(),h=W.heroes[0];this.pins=[];for(let k=0;k<n;k++){const row=k%10,col=Math.floor(k/10),cols=Math.ceil(n/10);
          const at={x:h.x+Math.round(U(1)*((col-(cols-1)/2)*3.5+((k*7)%5-2)*.5+(row%2)*1.2)),z:h.z-Math.round(U(1)*(4.5+row*2.45+((k*3)%4)*.35))};let b;
          for(const kind of [kindOf((k*7+col)%90),'phong-lang']){try{b=P.spawnBeast(W,kind,'A',{wave:W.wave??1,...at});break;}catch{}}
          if(b&&(all||k%2))b.hp=b.hpMax=b.hpMax*hp;if(b)this.pins.push([b,b.x,b.z,b.serial]);}return this.pins.length;},
      ready(){for(const s of w().skills.seats??[w().skills])if(s?.cooldownUntil)s.cooldownUntil[4]=0;},
      cast(){const W=w(),h=W.heroes[0];this.ready();return S.resolveCast(W,{seat:0,slot:4,actionId:900000+W.tick,wordId:'cap',tick:W.tick,channel:'typing',quality:'good',origin:{x:h.x,z:h.z},aim:{x:h.x,z:h.z-U(9)},state:'held',heldUntil:-1,target:null,node:null})?W.tick:0;},
      heal(){if(w().tick<this.pinUntil)for(const [b,x,z,s] of this.pins)if(b.alive&&b.serial===s){b.x=x;b.z=z;}const l=window.__ic.local();if(l)l.hp=l.hpMax;for(const h of w().heroes)h.hp=h.hpMax;},
      live:()=>w().beasts.list.filter(b=>b.alive).length};return true;})()`);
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
  const { ICE_METEOR_SOUNDS } = await import("/src/audio/ice-meteor-v13.ts");
  const { SOUNDS } = await import("/src/audio/catalog.ts");
  const required = [...ICE_METEOR_SOUNDS, ...SOUNDS.filter(c => c.id.startsWith("key-"))].flatMap(c => [...c.files ?? [], ...c.shortFiles ?? []]);
  const proto = RecordedCardAudio.prototype, { preload, play } = proto;
  let sink;
  window.__movieMissing = () => ({ reverb: !!window.__movieReverb?.buffer, context: sink?.context === window.__offline, files: required.filter(file => !sink?.buffers.has(file)) });
  window.__movieReady = () => window.__movieReverb?.buffer && sink?.context === window.__offline && required.every(file => sink.buffers.has(file));
  window.__takes = [];
  proto.preload = function (...args) { sink = this; return preload.apply(this, args); };
  proto.play = function (card, options) { this.onTake = take => window.__takes.push({ id: card.id, ...take }); return play.call(this, card, options); };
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
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource + `(${installOffline.toString()})(240);` });
  try { await boot(true); } finally { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
  try { await until("window.__movieReady()", { virtual: false }); }
  catch (e) { console.warn("Audio not ready", await evaluate("__movieMissing()")); throw e; }
  // The cursor rests 9 m ahead of the hero, as a player's would over the crowd.
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 540 });
  await evaluate(`(async()=>{const { slotEntry } = await import("/src/sim/words.ts");window.__slot4=()=>slotEntry(__ic.world(),0,4);__cw.clear();__cw.ready();return true;})()`);
  await tick(90);
  const word = await until("__slot4()?.state === 'ready' && __slot4().text");
  if (!/^[a-z]+$/i.test(word)) throw Error("Invalid slot 4 word: " + word);
  const gaps = Array.from(word.slice(1), (_, i) => 11 + [0, 2, -1, 1][i % 4]);
  const placed = await evaluate(`(()=>{const n=__cw.crowd(90,6);__cw.pinUntil=__ic.world().tick+${20 + gaps.reduce((a, b) => a + b, 0)};return n;})()`);
  await tick(8);
  frameDir = await capture.createFrames(out, ".frames-");
  filming = true;
  const probes = [], stills = [];
  let cast = 0;
  const advance = async count => {
    for (let i = 0; i < count && frames.length < FRAMES; i++) {
      await evaluate("__cw.heal()");
      await tick(1, 20000);
      const p = await evaluate(`(()=>{const w=__ic.world(),f=w.skills.frostLances??[];return {tick:w.tick,cast:f[0]?.castTick??0,at:f[0]?[f[0].at.x/60000,f[0].at.z/60000]:null,live:__cw.live(),phase:w.phase,draws:__ic.perf().drawCalls,links:__links.length,paused:__ic.state().paused,panel:__ic.state().panel};})()`);
      probes.push({ frame: frames.length - 1, ...p });
      const want = cast && STILLS.find(s => !stills.some(x => x.want === s) && p.tick - 1 - cast >= s);
      if (want) { const file = `still-${NAME}-${String(want).padStart(3, "0")}.png`; await capture.shot(join(out, file), { format: "png" }); stills.push({ want, age: p.tick - 1 - cast, frame: frames.length - 1, file }); }
    }
  };
  await advance(14);
  for (const [i, letter] of [...word.toLowerCase()].entries()) { if (i) await advance(gaps[i - 1]); await key(send, letter); }
  for (let n = 0; n < 60 && !cast; n++) { await advance(1); cast = probes.at(-1).cast; }
  if (!cast) throw Error("No typed cast: " + JSON.stringify(await evaluate("({slot:__slot4(),takes:__takes.slice(-5)})")));
  const castFrame = probes.at(-1).frame;
  console.log({ word, placed, cast, castFrame, at: probes.at(-1).at });
  await advance(FRAMES - frames.length);
  filming = false;
  const { takes, t0, elapsed, gpu } = await evaluate("({takes:__takes,t0:__offlineT0,elapsed:__offline.currentTime,gpu:__gpu()})");
  const first = frames[0].pageMs, last = frames.at(-1).pageMs, offset = (first - t0) / 1000;
  const cues = takes.filter(t => t.at >= offset - .02 && t.at < elapsed + 1 / 60).map(t => ({ ...t, videoS: +(t.at - offset).toFixed(3) }));
  const byId = cues.reduce((m, t) => (m[t.id] = (m[t.id] ?? 0) + 1, m), {});
  const result = { word, cast, castFrame, placed, stills, byId, gpu, probes, cues, exceptions, networkErrors };
  await writeFile(join(out, NAME + "-movie.json"), JSON.stringify(result));
  console.log("Movie", { frames: frames.length, stills, byId, gpu: { ...gpu, files: undefined }, lastTickAge: probes.at(-1).tick - cast, live: probes.filter((_, i) => i % 60 === 0).map(p => p.live), draws: Math.max(...probes.map(p => p.draws)), linksDuring: probes.at(-1).links - probes[0].links });
  const pcm = Buffer.from(await evaluate(`(${renderPcm.toString()})(${first},${last})`, 300000), "base64");
  if (pcm.length !== frames.length * 800 * 4) throw Error("Audio/video clock mismatch");
  const video = join(out, NAME + ".mp4");
  execFileSync(process.env.FFMPEG ?? "/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", "60", "-i", join(frameDir, "%06d.jpg"),
    "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:v", "libx264", "-threads", "4", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "60",
    "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", video], { input: pcm, maxBuffer: 1 << 28 });
  console.log(video);
}

async function perf() {
  await boot(false);
  await evaluate("__cw.clear()"); await sleep(3000);
  const gpu = await evaluate("__gpu()"), memory = await evaluate("__ic.memory()");
  // One take: the same 90 foes, 0, 1 or 2 casts. sync: a 1-pixel read ends each frame, so the time covers the GPU too.
  const take = (casts, sync) => evaluate(`new Promise(done=>{const a=[],d=[],age=[],live=[];let last,first=0,second=0,links,halted=0;const phases={};__cw.clear();
    const seconds=${casts === 2 ? 454 / 60 + 11.4 : 11.4},gl=window.__gl;const n=__cw.crowd(90,40,true);let t0;
    function f(t){__cw.heal();const W=__ic.world();
      if(t0===undefined){t0=t;links=__links.length;if(${casts})first=__cw.cast();}
      if(${casts}===2&&!second&&W.tick>=first+454)second=__cw.cast();
      if(last!==undefined){if(${sync}){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));a.push(+(performance.now()-t).toFixed(2));}else a.push(+(t-last).toFixed(2));d.push(__ic.perf().drawCalls);age.push(W.tick-first);live.push(__cw.live());}
      last=t;const g=__ic.state();if(g.paused)halted++;phases[g.phase]=(phases[g.phase]??0)+1;
      if(t-t0<seconds*1000)requestAnimationFrame(f);else done({a,d,age,live,n,first,second,links:__links.length-links,halted,phases,lastAge:W.tick-first,tri:__ic.perf().triangles});}
    requestAnimationFrame(f);})`, 90000);
  const stats = ({ a, d, age, live, ...r }) => { const s = [...a].sort((x, y) => x - y), q = p => s[Math.max(0, Math.ceil(s.length * p) - 1)], worst = a.indexOf(s.at(-1));
    return { ...r, frames: s.length, mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p50: q(.5), p95: q(.95), p99: q(.99), worst: s.at(-1), worstAtTick: age[worst], over17_5: s.filter(x => x > 17.5).length, over25: s.filter(x => x > 25).length, draws: { median: [...d].sort((x, y) => x - y)[d.length >> 1], max: Math.max(...d) }, live: [Math.min(...live), Math.max(...live)] }; };
  const rows = [];
  // A fresh match for every take, so each one runs inside wave 1.
  for (const [name, casts, sync] of [["none", 0, false], ["one", 1, false], ["two", 2, false], ["none", 0, true], ["one", 1, true], ["two", 2, true]].filter((_, i) => !process.env.ROWS || process.env.ROWS.split(",").includes(String(i)))) {
    if (rows.length) { await boot(false); await evaluate("__cw.clear()"); await sleep(3000); }
    const row = { name, clock: sync ? "sync render ms" : "rAF interval ms", load: execFileSync("/usr/bin/uptime", { encoding: "utf8" }).split("averages:")[1].trim(), ...stats(await take(casts, sync)) };
    rows.push(row); console.log(JSON.stringify(row));
  }
  const after = await evaluate("({gpu:__gpu(),memory:__ic.memory()})");
  const device = await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,dpr:devicePixelRatio,size:[__gl.drawingBufferWidth,__gl.drawingBufferHeight]})");
  await writeFile(join(out, (process.env.PERF ?? "perf") + ".json"), JSON.stringify({ device, before: { gpu, memory }, after, rows, exceptions, networkErrors }, null, 1) + "\n");
  console.log(device, gpu, after.gpu.totalMB, memory, after.memory);
}
let cleaning = false;
async function cleanup() { if (cleaning) return; cleaning = true; try { await capture.cleanup(); } finally { await vite?.close(); execFileSync("/bin/rm", ["-rf", "/tmp/vite-ice-v14-" + process.pid]); } }
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  await startVite(); await mkdir(out, { recursive: true });
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + installGpu.toString() + ")()" });
  await (mode === "perf" ? perf() : movie());
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors: networkErrors.slice(0, 20) }).slice(0, 3000));
  await cleanup();
}
