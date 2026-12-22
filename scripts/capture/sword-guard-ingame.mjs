#!/usr/bin/env node
// Sword Ward r16 in game (20/12/2026), adapted from sword-array-v3-ingame. One private headless Chrome,
// virtual clock at 60 frames a second, offline audio. Two typed casts of slot 3, each filmed to the
// end of the cast (17.2 s); foes attack the hero inside the ward so its blocks show.
// Run with ../../.local/bin/heavy.sh --gpu node scripts/capture/sword-guard-ingame.mjs
import { execFileSync, spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/sword-guard-ingame");
const owner = process.env.OWNER_DIR ?? join(reviewRoot, "owner-review/2026-12-20/tu-tien/sword-guard-ingame");
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const CAST_TICKS = 1040; // lab END 17.2 s = 1032 ticks, plus a little tail
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: (command, args, options) => spawn(command, [...FLAGS, ...args], options) });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
async function startVite() {
  vite = await createServer({ root, server: { host: "127.0.0.1", port: 3021, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
  await vite.listen();
  base = "http://127.0.0.1:" + vite.httpServer.address().port;
}
async function until(expression, { virtual = true, maxFrames = 3600, timeoutMs = 90000 } = {}) {
  const deadline = performance.now() + timeoutMs;
  for (let n = 0; n < maxFrames && performance.now() < deadline; n++) { const v = await evaluate(expression); if (v) return v; if (virtual) await tick(); else await sleep(40); }
  throw new Error("Capture condition timed out: " + expression + "; " + JSON.stringify(await evaluate("window.__ic?.state()")));
}
async function press(x, y) { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); }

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
        if (kind === "BufferSource") { const stop = node.stop.bind(node); node.stop = at => stop(at ?? ctx.currentTime); }
        if (kind === "Convolver") window.__movieReverb = node;
        return node;
      };
    }
    return window.__offline = ctx;
  };
}

async function observeAudio() {
  const { RecordedCardAudio } = await import("/src/audio/hooks.ts");
  const { GUARD_SOUNDS, guardMarks } = await import("/src/audio/sword-guard-r16.ts");
  const { ARRAY_SOUNDS } = await import("/src/audio/sword-array-v3.ts");
  const { SOUNDS } = await import("/src/audio/catalog.ts");
  const ids = new Set(guardMarks().map(m => m.id));
  window.__guardIds = [...ids];
  const required = [...GUARD_SOUNDS, ...ARRAY_SOUNDS].filter(c => ids.has(c.id))
    .concat(SOUNDS.filter(c => c.id.startsWith("key-")))
    .flatMap(c => [...c.files ?? [], ...c.shortFiles ?? []]);
  const proto = RecordedCardAudio.prototype, { preload, play } = proto;
  let sink;
  window.__movieMissing = () => required.filter(file => !sink?.buffers.has(file));
  window.__movieReady = () => window.__movieReverb?.buffer && sink?.context === window.__offline && required.every(file => sink.buffers.has(file));
  window.__takes = [];
  proto.preload = function (...args) { sink = this; return preload.apply(this, args); };
  proto.play = function (card, options) {
    this.onTake = take => window.__takes.push({ id: card.id, ...take });
    return play.call(this, card, options);
  };
}

async function renderPcm(firstMs, lastMs) {
  const ctx = window.__offline, sample = ms => Math.round((ms - window.__offlineT0) * 48);
  const first = sample(firstMs), end = sample(lastMs) + 800;
  if (first < 0 || end > ctx.length || ctx.currentTime >= ctx.length / ctx.sampleRate) throw Error("Offline buffer too short");
  const audio = await ctx.startRendering();
  const pcm = new Int16Array((end - first) * 2);
  for (let channel = 0; channel < 2; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = first; i < end; i++) pcm[2 * (i - first) + channel] = Math.max(-32768, Math.min(32767, Math.round(data[i] * 32768)));
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

async function boot() {
  const url = `${base}/?debug=1&mode=survival&wpm=35&seed=1&q=high`;
  await send("Page.navigate", { url });
  const deadline = performance.now() + 120000;
  for (;;) {
    const ready = await evaluate("(window.__captureClock?.step(), window.__ic?.ready === true)").catch(() => false);
    if (ready) break;
    if (performance.now() > deadline) throw new Error("not ready in 120 s");
    await sleep(15);
  }
  await evaluate(`(${observeAudio.toString()})()`);
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused");
  const loadout = await evaluate("({loadout: __ic.world().seats[0].loadout, skillMode: __ic.world().header.skillMode ?? 'slots', mode: __ic.world().header.mode})");
  console.log("Loadout", loadout);
  if (loadout.loadout.guard !== "ward") throw Error("Slot 3 is not the ward: " + JSON.stringify(loadout));
  await sleep(6000); await tick(3);
  const gpu = await evaluate("window.__ic.state().gpu");
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error("Hardware WebGL required: " + gpu);
  await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused");
  // Capture helpers: keep the hero alive, clear the field, place foe groups. Nothing else in the sim is touched.
  await evaluate(`(async()=>{const [F,P,C,Wd]=await Promise.all(['fixed','spawn','combat','words'].map(n=>import('/src/sim/'+n+'.ts')));const w=()=>window.__ic.world(),U=F.mToU;
    const kinds=['phong-lang','nham-vien','phong-lang','thiet-giap-tru','phong-lang'];
    const spawn=(W,at,k,hp)=>{let b;for(const kind of [kinds[k%kinds.length],'phong-lang']){try{b=P.spawnBeast(W,kind,'A',{wave:W.wave??1,...at});break;}catch{}}if(b&&hp>1)b.hp=b.hpMax=b.hpMax*hp;return b;};
    window.__sg={pins:[],
      slot3:()=>Wd.slotEntry(w(),0,3),
      clear(){const W=w();for(const b of W.beasts.list)if(b.alive&&!b.boss)C.damageBeast(W,b,b.hp+1e6,'typed',{seat:0,source:'slot1',grade:'good',scaled:true});},
      ready(){const W=w();for(const s of W.skills.seats??[W.skills])if(s?.cooldownUntil)s.cooldownUntil[3]=0;},
      /** A cluster of n foes around a point dist m away at bearing deg (0 = up the field), held there until tick 'until'. */
      cluster(deg,dist,n,until){const W=w(),h=W.heroes[0],a=deg*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a);
        for(let k=0;k<n;k++){const r=k?1+1.1*Math.sqrt(k):0,t=k*2.4,f=dist+r*Math.cos(t),s=r*Math.sin(t),at={x:h.x+Math.round(U(1)*(dx*f-dz*s)),z:h.z+Math.round(U(1)*(dz*f+dx*s))};
          const b=spawn(W,at,k,1);if(b)this.pins.push([b,b.x,b.z,until]);}return this.pins.length;},
      /** n tough foes close behind and beside the hero: they walk in and strike the ward. */
      attackers(n){const W=w(),h=W.heroes[0];let c=0;for(let k=0;k<n;k++){const a=(110+140*k/(n-1))*Math.PI/180,d=3.4+.4*(k%2);
        if(spawn(W,{x:h.x+Math.round(U(d)*Math.sin(a)),z:h.z-Math.round(U(d)*Math.cos(a))},k+1,8))c++;}return c;},
      heal(){const t=w().tick;this.pins=this.pins.filter(p=>p[3]>t&&p[0].alive);for(const [b,x,z] of this.pins){b.x=x;b.z=z;}
        const l=window.__ic.local();if(l)l.hp=l.hpMax;for(const h of w().heroes)h.hp=h.hpMax;},
      probe(){const W=w(),ward=W.wards.list.find(x=>x.seat===0),a=W.skills.aegis??[];
        return {tick:W.tick,ward:ward?{id:ward.id,charges:ward.charges,until:ward.untilTick}:null,aegis:a.map(x=>({id:x.id,tick:x.tick,limit:x.limit,dealt:x.dealt})),live:W.beasts.list.filter(b=>b.alive).length};}};
    return true;})()`);
}

async function movie() {
  const seconds = 300;
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource + `(${installOffline.toString()})(${seconds});` });
  try { await boot(); } finally { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
  try { await until("window.__movieReady()", { virtual: false }); }
  catch (e) { console.warn("Audio not ready", await evaluate("__movieMissing()")); throw e; }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 305 });
  await evaluate("(__sg.clear(), __sg.ready(), true)");
  await tick(30);
  frameDir = await capture.createFrames(out, ".frames-");
  filming = true;
  const probes = [];
  const advance = async count => {
    for (let i = 0; i < count; i++) {
      await evaluate("__sg.heal()");
      await tick(1, 10000);
      probes.push({ frame: frames.length - 1, ...(await evaluate("__sg.probe()")) });
    }
  };
  const casts = [];
  await advance(60);
  for (let round = 0; round < 2; round++) {
    await evaluate("(__sg.ready(), true)");
    const word = await until("__sg.slot3()?.state === 'ready' && __sg.slot3().text");
    if (!/^[a-z]+$/i.test(word)) throw Error("Invalid slot 3 word: " + word);
    let seed = 1 + round;
    const gaps = Array.from(word.slice(1), () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return Math.round(3600 / (35 * 5) + 8 * (seed / 2 ** 32 - .5)); });
    // The close attackers walk in while the word is typed.
    const attackers = await evaluate("__sg.attackers(6)");
    const before = await evaluate("(__ic.world().skills.aegis ?? []).length");
    for (const [i, letter] of [...word.toLowerCase()].entries()) { if (i) await advance(gaps[i - 1]); await key(send, letter); }
    let cast;
    for (let n = 0; n < 60 && !cast; n++) {
      await advance(1);
      cast = await evaluate(`(() => { const a = __ic.world().skills.aegis ?? []; return a.length > ${before} || (a.length && a.at(-1).tick > __ic.world().tick - 2 && a.at(-1).tick > ${casts.at(-1)?.cast ?? -1}) ? a.at(-1).tick : 0; })()`);
    }
    if (!cast) throw Error("No typed cast: " + JSON.stringify(await evaluate("({slot:__sg.slot3(),probe:__sg.probe(),takes:__takes.slice(-5)})")));
    const castFrame = probes.find(p => p.tick === cast)?.frame ?? frames.length - 1;
    // Foe clusters for each sword, placed before its plan/charge ticks and held until just before its strike.
    const held = [await evaluate(`__sg.cluster(-28, 11.5, 9, ${cast + 191})`)];
    console.log({ round, word, gaps, attackers, cast, castFrame, held });
    while (await evaluate(`__ic.world().tick - ${cast} < ${CAST_TICKS}`)) {
      const age = await evaluate(`__ic.world().tick - ${cast}`);
      if (age >= 280 && held.length === 1) held.push(await evaluate(`__sg.cluster(30, 11, 9, ${cast + 491})`));
      if (age >= 580 && held.length === 2) held.push(await evaluate(`__sg.cluster(0, 12.5, 12, ${cast + 791})`));
      if (frames.length - castFrame > CAST_TICKS + 200) throw Error("Simulation stopped during cast");
      await advance(1);
    }
    casts.push({ round, word, cast, castFrame, attackers, held });
  }
  await advance(20);
  filming = false;
  const { takes, t0, elapsed, guardIds } = await evaluate("({takes:__takes,t0:__offlineT0,elapsed:__offline.currentTime,guardIds:__guardIds})");
  const first = frames[0].pageMs, last = frames.at(-1).pageMs;
  const offset = (first - t0) / 1000;
  const ids = new Set(guardIds);
  const cues = takes.filter(t => t.at >= offset && t.at < elapsed + 1 / 60).map(t => ({ ...t, videoS: +(t.at - offset).toFixed(3) }));
  const guard = cues.filter(t => ids.has(t.id));
  const blocksAudio = cues.filter(t => t.id === "kiem-ward-block");
  // Block moments from the sim: a charge lost on the live ward.
  const blocks = [];
  for (let i = 1; i < probes.length; i++) {
    const a = probes[i - 1].ward, b = probes[i].ward;
    if (a && (!b || b.id === a.id) && (b?.charges ?? 0) < a.charges && (b || probes[i].tick < a.until)) blocks.push({ frame: probes[i].frame, tick: probes[i].tick, ward: a.id, left: b?.charges ?? 0 });
  }
  const perCast = casts.map(c => ({ ...c,
    cues: guard.filter(t => t.videoS >= c.castFrame / 60 - .05 && t.videoS < (c.castFrame + CAST_TICKS) / 60).length,
    blocks: blocks.filter(b => b.tick >= c.cast && b.tick < c.cast + 300) }));
  const result = { frames: frames.length, casts: perCast, blocks, blocksAudio: blocksAudio.map(t => t.videoS), guardCues: guard.length,
    byId: guard.reduce((m, t) => (m[t.id] = (m[t.id] ?? 0) + 1, m), {}), probes, exceptions, networkErrors };
  await writeFile(join(out, "movie.json"), JSON.stringify(result, null, 2));
  console.log("Movie", { frames: frames.length, guardCues: guard.length, perCast: perCast.map(c => ({ cast: c.cast, castFrame: c.castFrame, cues: c.cues, blocks: c.blocks.length })), blocksAudio: blocksAudio.length });
  const encoded = await evaluate(`(${renderPcm.toString()})(${first},${last})`, 300000);
  const pcm = Buffer.from(encoded, "base64");
  if (pcm.length !== frames.length * 800 * 4) throw Error("Audio/video clock mismatch");
  await mkdir(owner, { recursive: true });
  const video = join(owner, "TRONG-GAME-CAMERA-CHOI-1920x1080.mp4");
  const ffmpeg = process.env.FFMPEG ?? "/opt/homebrew/bin/ffmpeg";
  execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-framerate", "60", "-i", join(frameDir, "%06d.jpg"),
    "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", "pipe:0", "-c:v", "libx264", "-threads", "4",
    "-crf", "18", "-pix_fmt", "yuv420p", "-r", "60", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
    "-movflags", "+faststart", video], { input: pcm });
  console.log(video);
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
  const end = Date.now() + 1200000;
  while (busy()) { if (Date.now() > end) throw Error("GPU busy after 20 min"); await sleep(5000); }
}
try {
  await waitIdle();
  await startVite(); await mkdir(out, { recursive: true });
  await capture.start();
  console.log("Profile", capture.profile);
  await movie();
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000));
} catch (error) {
  console.error(error.stack, JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000));
  process.exitCode = 1;
} finally { await cleanup(); }
