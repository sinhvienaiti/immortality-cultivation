#!/usr/bin/env node
// Myriad Swords v13 in game (P5, 22/12/2026), from own-meteor-v14-ingame. One private headless Chrome.
//   heavy.sh --gpu node scripts/capture/van-kiem-v13-ingame.mjs front    virtual clock, offline sound, stills at the locked film's times
//   … north    the same from the north end of the field, where the lowered camera sees furthest
//   heavy.sh --gpu node scripts/capture/van-kiem-v13-ingame.mjs around   foes behind and beside the hero, for the owner
import { execFileSync, spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/skills3-ingame/P5");
const mode = process.argv[2] ?? "front", FRAMES = Number(process.env.FRAMES ?? 700), NAME = process.env.NAME ?? mode;
/** The locked film's own seconds. */
const LAB = mode === "north" ? [.7,1,1.317,1.7,2.1] : mode === "front" ? [.4,.7,1,1.317,1.7,1.883,2.1,2.3,2.55,2.95,3.05,3.417,3.7,4.6,4.8,5.05,5.217,5.267,5.383,5.55,5.8,6.1,6.6,7] : [1.317,2.55,3.05,3.7,5.267,5.8];
const STILLS = LAB.map(t => Math.round(t * 60)), HP = Number(process.env.HP ?? 40);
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
  vite = await createServer({ root, cacheDir: join("/tmp", "vite-van-v13-" + process.pid), server: { host: "127.0.0.1", port: 3095, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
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
  wrap("texStorage2D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], 1, a[0] === G.TEXTURE_CUBE_MAP ? 6 : 1), src: "" }); });
  wrap("texStorage3D", a => { const t = bound(a[0]); if (t) sizes.set(t, { bytes: storage(a[1], a[2], a[3], a[4], a[5], 1), src: "" }); });
  const image = a => a.find(x => x && typeof x === "object" && "width" in x);
  wrap("texSubImage2D", a => { const s = sizes.get(bound(a[0])), i = image(a); if (s && i?.src) s.src = i.src; });
  wrap("texImage2D", a => { const t = bound(a[0]), i = image(a), w = i ? i.width : a[3], h = i ? i.height : a[4]; if (!t) return;
    const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], w, h); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); if (i?.src) s.src = i.src; sizes.set(t, s); });
  wrap("compressedTexImage2D", a => { const t = bound(a[0]); if (!t) return; const s = sizes.get(t) ?? { bytes: 0, src: "", levels: {} }; (s.levels ??= {})[a[0] + ":" + a[1]] = cost(a[2], a[3], a[4]); s.bytes = Object.values(s.levels).reduce((x, y) => x + y, 0); sizes.set(t, s); });
  window.__gpu = () => { let total = 0, own = 0, ownN = 0; const files = []; for (const s of sizes.values()) { total += s.bytes; if (/van-kiem-v13/.test(s.src)) { own += s.bytes; ownN++; files.push([s.src.split("van-kiem-v13/")[1], +(s.bytes / 1048576).toFixed(2)]); } }
    return { textures: sizes.size, totalMB: +(total / 1048576).toFixed(1), vanTextures: ownN, vanMB: +(own / 1048576).toFixed(1), files, unknown }; };
  window.__links = [];
  wrap("linkProgram", function () { window.__links.push(performance.now()); });
  wrap("viewport", function () { if (this.canvas?.width >= 1000) window.__gl = this; });
}
async function boot(virtual) {
  await send("Page.navigate", { url: `${base}/?debug=1&mode=survival&wpm=35&seed=1&q=${process.env.Q ?? "high"}&four=${FOUR}` });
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
  if (state.quality !== (process.env.Q ?? "high")) throw new Error("Quality is " + state.quality);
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
      around(hp){const W=w(),h=W.heroes[0];this.pins=[];const at=[[8,5],[-9,4],[0,11],[6,10],[-7,9],[12,-1],[-13,0],[42,-4],[-42,2],[3,8],[-4,7],[10,8],[-11,8],[15,4]];
        for(let k=0;k<at.length;k++)for(let i=0;i<3;i++){const b=P.spawnBeast(W,i?'phong-lang':kindOf(k*7),'A',{wave:W.wave??1,x:h.x+Math.round(U(1)*(at[k][0]+(i%2)*1.3)),z:h.z+Math.round(U(1)*(at[k][1]+(i>1?1.2:0)))});if(b){b.hp=b.hpMax=b.hpMax*hp;this.pins.push([b,b.x,b.z,b.serial]);}}return this.pins.length;},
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
  const { SKILL_AUDIO } = await import("/src/audio/skill-sounds.ts"), VAN = SKILL_AUDIO["van-kiem"].sounds;
  const { SOUNDS } = await import("/src/audio/catalog.ts");
  const required = [...VAN, ...SOUNDS.filter(c => c.id.startsWith("key-"))].flatMap(c => [...c.files ?? [], ...c.shortFiles ?? []]);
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
  await evaluate(`(async()=>{const { slotEntry } = await import("/src/sim/words.ts");window.__slot5=()=>slotEntry(__ic.world(),0,5);__cw.clear();return true;})()`);
  await tick(90);
  await evaluate("__ic.world().seats[0].chanNguyenPm=100000,true");
  const word = await until("__slot5()?.state === 'ready' && __slot5().text");
  if (!/^[a-z]+$/i.test(word)) throw Error("Invalid energy word: " + word);
  const gaps = Array.from(word.slice(1), (_, i) => 5 + [0, 2, -1, 1][i % 4]);
  if (mode === "north") console.log("hero z", await evaluate(`(async()=>{const A=await import("/src/sim/arena.ts"),F=await import("/src/sim/fixed.ts"),w=__ic.world(),b=A.arenaBounds(w.stage),l=__ic.local();for(const h of [w.heroes[0],l])if(h)h.z=F.mmToU(b.minZMm+1500);return [b,l?Object.keys(l).join():null];})()`)), await tick(150);
  const placed = await evaluate(mode !== "around" ? `__cw.crowd(90,${HP},true)` : `__cw.around(${HP})`);
  await evaluate("__cw.pinUntil=1e9,true");
  await tick(8);
  frameDir = await capture.createFrames(out, ".frames-");
  filming = true;
  const probes = [], stills = [];
  let cast = 0;
  const advance = async count => {
    for (let i = 0; i < count && frames.length < FRAMES; i++) {
      await evaluate("__cw.heal()");
      await tick(1, 20000);
      const p = await evaluate(`(()=>{const w=__ic.world(),c=w.skills.vanKiem?.[0];return {tick:w.tick,cast:c?.castTick??0,live:__cw.live(),phase:w.phase,draws:__ic.perf().drawCalls,links:__links.length,at:Object.values(__ic.frame()?.points??{}).slice(0,3),arrows:[...document.querySelectorAll(".ic-offscreen-foe")].filter(b=>b.style.display==="block").map(b=>b.style.left+" "+b.style.top)};})()`);
      probes.push({ frame: frames.length - 1, ...p });
      const want = cast && STILLS.find(s => !stills.some(x => x.want === s) && p.tick - 1 - cast >= s);
      if (want) { const file = `still-${NAME}-${(want / 60).toFixed(3)}.png`; await capture.shot(join(out, file), { format: "png" }); stills.push({ want, age: p.tick - 1 - cast, frame: frames.length - 1, file }); }
    }
  };
  await advance(14);
  for (const [i, letter] of [...word.toLowerCase()].entries()) { if (i) await advance(gaps[i - 1]); await key(send, letter); }
  await advance(4); await key(send, " ");
  for (let n = 0; n < 60 && !cast; n++) { await advance(1); cast = probes.at(-1).cast; }
  if (!cast) throw Error("No typed cast: " + JSON.stringify(await evaluate("({slot:__slot5(),takes:__takes.slice(-5)})")));
  const castFrame = probes.at(-1).frame;
  console.log({ word, placed, cast, castFrame });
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

let cleaning = false;
async function cleanup() { if (cleaning) return; cleaning = true; try { await capture.cleanup(); } finally { await vite?.close(); execFileSync("/bin/rm", ["-rf", "/tmp/vite-van-v13-" + process.pid]); } }
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  await startVite(); await mkdir(out, { recursive: true });
  await capture.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + installGpu.toString() + ")()" });
  await movie();
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors: networkErrors.slice(0, 20) }).slice(0, 3000));
  await cleanup();
}
// Vite can keep a handle open after close(); the GPU queue must not wait for it.
process.exit();
