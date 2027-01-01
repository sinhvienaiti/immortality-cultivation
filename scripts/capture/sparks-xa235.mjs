// One guarded browser per round. See xa235/ABOUT.md. Adapted from stack-xa213.
import { loadavg } from "node:os";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/load-time/xa235");
const [mode, tag, selection] = process.argv.slice(2);
const Q = "high";
const cases = {
  mirror: ["phan-than",2,5,[24,54,96,170]],
  sky: ["nhat-tuyen-khai-son",2,6.5,[48,99,155,260]],
  ward: ["hoi-kiem-ho-than",3,16.5,[70,230,550,880]],
  van: ["van-kiem",5,8.5,[64,202,335,443]],
  blade: ["ngu-kiem-giang",4,8.5,[60,141,266,426]],
  meteor: ["thien-thach",5,15,[150,336,550,720]],
};
let name, NAME, FOUR, slot, seconds, points;
if (!["sync","uncapped","stills"].includes(mode)) throw Error(mode);
const cacheDir = join(root, ".vite-xa235-" + process.pid);
const started = new Date().toISOString(), loads = [loadavg()[0]];
setInterval(() => loads.push(loadavg()[0]), 2000).unref();
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const uncapped = mode === "uncapped";
// Fit six fresh browser sessions in one five-minute GPU slot. Advance only
// prep and warning faster, then run the wave and measurements at normal speed.
const fastPrep = mode === "sync" && process.env.XA235_FAST_PREP === "1";
if (uncapped) FLAGS.push("--disable-gpu-vsync", "--disable-frame-rate-limit");
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: launchChrome });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture: { step: capture.step, shot: (file, o) => capture.shot(file, { ...o, quality: 95 }) }, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
function launchChrome(command, args, options) { return spawn(command, [...FLAGS, ...args], options); }
const variants = { name: "sparks-src", enforce: "pre", async load(id) {
  const from = join(root, "src") + "/";
  if (process.env.SRC && id.startsWith(from) && !id.includes("?"))
    return readFile(join(resolve(process.env.SRC), id.slice(from.length)), "utf8");
}, transform(code, id) {
  if (mode === "stills" && code.includes('this.mesh.name = "aegis17-sparks"'))
    return code.replace('this.mesh.name = "aegis17-sparks"', 'this.mesh.name = "aegis17-sparks"; for (const a of this.attr) ((globalThis as any).__arrays ??= new WeakSet()).add(a.array)');
  if (id.endsWith("/kit/three/stage.ts")) return code.replace("this.renderer.info.autoReset = false;", "this.renderer.info.autoReset = false; (globalThis as { __three?: unknown }).__three = this;");
} };
async function startVite() {
  // No watcher and no hot reload: an edit elsewhere must not restart the take.
  vite = await createServer({ root, plugins: [variants], cacheDir, server: { host: "127.0.0.1", port: 3099, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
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
    if (!capture.profile) throw Error("Profile closed");
    await sleep(15);
  }
};

/** Prep with every skill loaded. `four`: skip the profile's own set. */
async function prep(virtual, { four = FOUR, query = "", quality = Q } = {}) {
  await send("Page.navigate", { url: `${base}/?debug=1&mode=survival&wpm=${process.env.WPM ?? 35}&seed=${process.env.SEED ?? 1}&q=${quality}${four ? "&four=" + four : ""}${query}` });
  await loaded(virtual, "boot");
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused", { virtual });
  if (virtual) await tick(3); else await sleep(300);
  await loaded(virtual, "loadout");
  if (fastPrep) {
    await evaluate("__ic.setSpeed(8)");
    await until("__ic.world().tick >= 170", {virtual:false});
  } else await sleep(3000);
  if (virtual) await tick(3);
  const state = await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,loadout:__ic.world().seats[0].loadout})");
  if (!state.gpu || /swiftshader|llvmpipe|software/i.test(state.gpu)) throw new Error("Hardware WebGL required: " + state.gpu);
  if (state.quality !== quality) throw new Error("Quality is " + state.quality);
  return state;
}
async function begin(virtual) {
  await key(send, "Enter");
  if (fastPrep) {
    await until("__ic.state().phase === 'warning' && __ic.world().phaseEndsAt - __ic.world().tick <= 50", {virtual:false});
    await evaluate("__ic.setSpeed(1)");
  }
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
    cast(slot){const W=w();if(slot===5){W.seats[0].chanNguyenPm=100000;W.casts.prepared[0]=this.make(5);W2.applyCommand(W,{type:'ultimate',seat:0,origin:this.make(5).origin,aim:null});return W.casts.prepared[0]?0:W.tick;}
      return S.resolveCast(W,this.make(slot))?W.tick:0;},
    heal(){if(w().tick<this.pinUntil)for(const [b,x,z,s] of this.pins)if(b.alive&&b.serial===s){b.x=x;b.z=z;}const l=window.__ic.local();if(l)l.hp=l.hpMax;for(const h of w().heroes)h.hp=h.hpMax;},
    live:()=>w().beasts.list.filter(b=>b.alive).length};const W2=W;const { slotEntry } = await import("/src/sim/words.ts");window.__slot=n=>slotEntry(w(),0,n);return true;})()`);

function realtime(plan, seconds, sync) {
  const w = __ic.world(), gl = __three.renderer.getContext();
  __cw.clear();
  const placed = __cw.crowd(90,40,true);
  if (placed !== 90 || gl.drawingBufferWidth !== 1920 || gl.drawingBufferHeight !== 1080) throw Error("Bad crowd or resolution");
  return new Promise((done, reject) => {
    const pixel = new Uint8Array(4);
    let last, start, first, n = 0;
    const series = [];
    function f(t) {
      try {
        __cw.heal();
        if (last === undefined) { start=t; first=w.tick; }
        while (n < plan.length && w.tick-first >= plan[n][0]) {
          const tick = __cw.cast(plan[n][1]);
          if (!tick) throw Error("Refused slot " + plan[n][1]);
          plan[n++].push(tick-first);
        }
        if (last !== undefined && sync) gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if (last !== undefined) series.push([+((t-start)/1000).toFixed(5), +(sync ? performance.now()-t : t-last).toFixed(3), w.tick-first, __ic.perf().drawCalls, __cw.live(), gl.drawingBufferWidth]);
        last=t;
        if (t-start < seconds*1000) requestAnimationFrame(f);
        else done({ placed, first, plan, columns:["seconds","ms","tick","draws","live","width"], series });
      } catch(e) { reject(e); }
    }
    requestAnimationFrame(f);
  });
}
async function perf() {
  const device = await prep(false);
  if (device.loadout.skills.join() !== FOUR) throw Error(JSON.stringify(device));
  await begin(false); await help(); await evaluate("__cw.clear()");
  if (fastPrep) {
    await until("__ic.world().tick >= 679", {virtual:false});
    if (await evaluate("__ic.state().speed") !== 1) throw Error("Bad clock");
  } else await sleep(3000);
  const row = await evaluate(`(${realtime.toString()})([[0,${slot}]],${seconds},${!uncapped})`, 45000);
  const a = row.series.map(r=>r[1]).sort((x,y)=>x-y), q=p=>a[Math.ceil(a.length*p)-1];
  if (row.plan.some(p=>p.length!==3) || row.series.some(r=>r[5]!==1920)) throw Error("Incomplete take");
  const stats = {frames:a.length,p50:q(.5),p95:q(.95),worst:q(1),over17_5:a.filter(v=>v>17.5).length};
  console.log(NAME, stats, row.plan, Math.max(...loads));
  return { device, uncapped, ...stats, ...row };
}
async function checkpoints() {
  const rows = [];
  {
    const { loadout: { skills: four } } = await prep(true);
    if (four.join() !== FOUR) throw Error("Unexpected loadout " + four);
    await evaluate("window.__runClock = true"); await tick(6);
    await begin(true); await help();
    const castTick = Number(process.env.CAST_TICK ?? 680);
    await evaluate("__cw.clear(),__cw.ready(),true");
    await until(`__ic.world().tick >= ${castTick}`, {maxFrames: 800});
    const start = await evaluate("(__cw.clear(), __cw.crowd(90,40,true) === 90 && __ic.world().tick)");
    if (start !== castTick) throw Error("Missing crowd or cast tick: " + start);
    await evaluate(`(() => {
      const gl = __three.renderer.getContext(), original = gl.bufferSubData;
      window.__upload = [];
      gl.bufferSubData = function(...args) {
        const a=args[2];
        if(window.__arrays?.has(a)) __upload.push([__ic.world().tick,args[1],(args[4]??a.length)*a.BYTES_PER_ELEMENT,a.byteLength]);
        return original.apply(this,args);
      };
    })()`);
    const plan = [[0,slot]], samples = [], load = execFileSync("/usr/bin/uptime", { encoding: "utf8" }).trim();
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
      {
        state.image = NAME + "-" + at + ".png";
        await capture.shot(join(out, state.image), {format:"png"});
      }
      samples.push(state);
      console.log(name, at, state.tick, state.draws, Object.keys(state.costs ?? {}).length);
    }
    rows.push({name, four, skills: plan.map(([,slot]) => four[slot-2]), load, start, samples, uploads:await evaluate("__upload")});
  }
  return {rows};
}
let cleaning;
const cleanup = () => cleaning ??= (async()=>{
  try { await capture.cleanup(); }
  catch(e) {
    if (e.code !== "ENOTEMPTY" || !capture.profile) throw e;
    await sleep(250);
    await capture.cleanup();
  }
  finally { await vite?.close(); await rm(cacheDir, {recursive:true,force:true}); }
})();
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal,async()=>{await cleanup(); process.exit(130);});
setTimeout(async()=>{console.error("Timeout", NAME);await cleanup();process.exit(124);},285000).unref();
try {
  await startVite(); await capture.start();
  if (mode === "stills") {
    const source = clockSource.replace("now += 1000 / 60;", "if (window.__runClock) now += 1000 / 60;");
    if (source === clockSource) throw Error("Unexpected virtual clock");
    await send("Page.addScriptToEvaluateOnNewDocument", {source: source + "let xaSeed=123; Math.random=()=>((xaSeed=Math.imul(1664525,xaSeed)+1013904223>>>0)/4294967296);"});
  }
  const group = selection?.split(",") ?? Object.keys(cases);
  for (name of group.slice(0,3)) {
    NAME = tag + "-" + name;
    const [skill,where,duration,ticks] = cases[name];
    slot = where; seconds = duration; points = ticks;
    const skills = ["nguyet-nhan-lien-hoan","hoi-kiem-ho-than","nhat-tuyen-xuyen-van","van-kiem"];
    skills[slot-2] = skill; FOUR = skills.join();
    const result = mode === "stills" ? await checkpoints() : await perf();
    loads.push(loadavg()[0]);
    if (exceptions.length || networkErrors.length) throw Error(JSON.stringify({exceptions,networkErrors}).slice(0,2000));
    await writeFile(join(out, NAME+".json"),JSON.stringify({started, loads, fastPrep, source:process.env.SRC??"src",name,mode, ...result,exceptions,networkErrors}));
    await send("Page.navigate", {url:"about:blank"}); await sleep(300);
    await send("HeapProfiler.collectGarbage");
  }
  if (group.length > 3) process.exitCode = 75;
} catch(e) { console.error(e,exceptions.slice(0,2),networkErrors.slice(0,2)); process.exitCode=1; }
finally { await cleanup(); }
process.exit();
