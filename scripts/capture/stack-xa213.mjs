// One take per process. Run via .local/bin/heavy.sh --perf from this game's copy.
// SET=A|B|C NAME=... [UNCAPPED=1] [SRC=.base-xa213/src] node scripts/capture/stack-xa213.mjs perf
// For layers/stills, AT is ticks since first cast. Shared setup adapted from skills3-ingame.
import { loadavg } from "node:os";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/load-time/xa213");
const mode = process.argv[2] ?? "perf", name = process.env.SET ?? "A", NAME = process.env.NAME ?? mode + "-" + name, Q = "high";
const sets = {
  A: "frost-lance,hoi-kiem-ho-than,nguyet-nhan-lien-hoan,van-kiem",
  B: "phan-than,lac-kiem-tran,nhat-tuyen-xuyen-van,thien-thach",
  C: "nguyet-nhan-man-nguyet,frost-lance,hoi-kiem-ho-than,kiem-khong",
};
const FOUR = sets[name];
if (!FOUR || !["stills","layers","pair","perf"].includes(mode)) throw Error("Unknown set or mode");
const PERF = Object.fromEntries(Object.keys(sets).map(k => [k, [[[0,2],[30,3],[60,4],[90,5]],18]]));
const cacheDir = join(root, ".vite-xa213-" + process.pid);
const started = new Date().toISOString(), loads = [loadavg()[0]];
setInterval(() => loads.push(loadavg()[0]), 2000).unref();
process.env.TMPDIR = "/tmp";
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio", "--disable-features=DialMediaRouteProvider"];
const uncapped = process.env.UNCAPPED === "1";
if (uncapped) FLAGS.push("--disable-gpu-vsync", "--disable-frame-rate-limit");
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: launchChrome });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture: { step: capture.step, shot: (file, o) => capture.shot(file, { ...o, quality: 95 }) }, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
function launchChrome(command, args, options) { return spawn(command, [...FLAGS, ...args], options); }
const variants = { name: "stack-src", enforce: "pre", async load(id) {
  const from = join(root, "src") + "/";
  if (process.env.SRC && id.startsWith(from) && !id.includes("?"))
    return readFile(join(resolve(process.env.SRC), id.slice(from.length)), "utf8");
}, transform(code, id) {
  if (mode === "layers" && id.endsWith("/meteor-fall-half.ts"))
    return code.replace("this.due = true;", "this.due = true; (globalThis as any).__xaFire = this;");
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
    cast(slot){const W=w();if(slot===5){W.seats[0].chanNguyenPm=100000;W.casts.prepared[0]=this.make(5);W2.applyCommand(W,{type:'ultimate',seat:0,origin:this.make(5).origin,aim:null});return W.casts.prepared[0]?0:W.tick;}
      return S.resolveCast(W,this.make(slot))?W.tick:0;},
    heal(){if(w().tick<this.pinUntil)for(const [b,x,z,s] of this.pins)if(b.alive&&b.serial===s){b.x=x;b.z=z;}const l=window.__ic.local();if(l)l.hp=l.hpMax;for(const h of w().heroes)h.hp=h.hpMax;},
    live:()=>w().beasts.list.filter(b=>b.alive).length};const W2=W;const { slotEntry } = await import("/src/sim/words.ts");window.__slot=n=>slotEntry(w(),0,n);return true;})()`);

function probe() {
  const log = window.xaLog = [], stage = __three, gl = stage.renderer.getContext();
  const tick0=__ic.world().tick, stamp=()=>performance.now();
  const record = (key, ms, info)=>log.push({at:__ic.world().tick-tick0, key,ms:+ms.toFixed(3),info});
  let curr;
  stage.scene.traverse(o=>{
    if(!o.material)return;
    const old=o.onBeforeRender;
    o.onBeforeRender=function(...args){curr=this.name||this.parent?.name||"?";return old.apply(this,args);};
  });
  for(const k of ["linkProgram","getProgramParameter","useProgram","drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced","texImage2D","texSubImage2D","bufferData","bufferSubData","texStorage2D","bindFramebuffer","clear","getUniformLocation"]) {
    const orig=gl[k];gl[k]=function(...args){
      const now=stamp(),v=orig.apply(this,args),ms=stamp()-now;
      if(k==="linkProgram"||ms>3)record(k,ms,[curr, k==="linkProgram"? gl.getAttachedShaders(args[0]).map(sh=>gl.getShaderSource(sh).slice(-220)) : null]);
      return v;
    };
  }
  const render=stage.render;
  stage.render=function(...args){
    const t=stamp(); const r=render.apply(this,args),m=stamp();
    if(m-t>8)record("stage.render",m-t,stage.renderer.info.programs.length);
    return r;
  };
  new PerformanceObserver(list=>{for(const e of list.getEntries())record('longtask',e.duration,e.startTime);}).observe({type:'longtask'});
  return true;
}

function realtime(plan, seconds) {
  const w = __ic.world(), gl = __three.renderer.getContext();
  __cw.clear();
  const placed = __cw.crowd(90,40,true);
  if (placed !== 90 || gl.drawingBufferWidth !== 1920 || gl.drawingBufferHeight !== 1080) throw Error("Bad crowd or resolution");
  return new Promise((done, reject) => {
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
        if (last !== undefined) series.push([+((t-start)/1000).toFixed(5), +(t-last).toFixed(3), w.tick-first, __ic.perf().drawCalls, __cw.live(), gl.drawingBufferWidth]);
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
  await begin(false); await help(); await evaluate("__cw.clear()"); await sleep(3000);
  const [plan,seconds] = PERF[name];
  if (process.env.PROBE) await evaluate(`(${probe.toString()})()`);
  const row = await evaluate(`(${realtime.toString()})(${JSON.stringify(plan)},${seconds})`, 45000);
  if (process.env.PROBE) row.probe = await evaluate("xaLog");
  const a = row.series.map(r=>r[1]).sort((x,y)=>x-y), q=p=>a[Math.ceil(a.length*p)-1];
  if (row.plan.some(p=>p.length!==3) || row.series.some(r=>r[5]!==1920)) throw Error("Incomplete take");
  const stats = {frames:a.length,p50:q(.5),p95:q(.95),worst:q(1),over17_5:a.filter(v=>v>17.5).length};
  console.log(NAME, stats, row.plan, Math.max(...loads));
  return { device, uncapped, ...stats, ...row };
}
// A paired measurement keeps simulation, camera and the ordering of all other layers fixed.
// Re-arm the meteor's two off-screen passes before every redraw, just as in the live view.
function measureLayers(rounds, focus) {
  const stage = window.__three, gl = stage.renderer.getContext(), pixel = new Uint8Array(4);
  const layers = new Map(), members = {}, fire = window.__xaFire;
  const roots = /^(xa195-v13|sword-guard-v17|van-kiem-v13|crescent-barrage-w1|mirror-selves|array-v3|cloudpiercer-v3|meteor-fall|element-gather|space-world|forge-|ground$|actors$|fx$)/;
  function add(key, object, property = "visible") {
    if (!layers.has(key)) layers.set(key, []);
    layers.get(key).push([object, property]);
  }
  stage.scene.traverseVisible(o => {
    if (!o.material || o.count === 0 || o.geometry?.instanceCount === 0) return;
    let parent = o;
    while (parent && !roots.test(parent.name)) parent = parent.parent;
    const root = (parent?.name || "other").replace(/-echo-\d+$/, "").replace(/-w1-\d+$/, "-w1");
    const key = (o.name || (o.isSkinnedMesh ? "bodies" : "order-" + o.renderOrder)).replace(/\d+$/, "");
    (members[root] ??= {})[key] = ((members[root] ?? {})[key] ?? 0) + 1;
    if (focus && !new RegExp(focus).test(root)) return;
    add(focus ? root + "/" + key : root, o);
  });
  if (fire && fire.quads.some(q=>q.visible)) fire.quads.forEach((q,i)=>{
    if(q.visible) add("fire-volume-" + i,q);
  });
  if (!focus) stage.composer.passes.forEach((pass, i) => {
    if (i && pass.enabled && i < stage.composer.passes.length-1)
      add((pass.material?.uniforms?.tWarp ? "Refract" : pass.constructor.name) + "-" + i, pass, "enabled");
  });
  const due = fire?.quads.some(q=>q.visible);
  const draw = () => {
    if (fire) fire.due = due;
    const start = window.__wsRealNow();
    stage.composer.render(0);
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
  return {costs, members};
}
// Swap shader source on a frozen frame. Both materials share the exact same uniform objects.
// Alternating order and a single GPU fence after each batch reduce driver jitter.
function pairedShader({mesh, edits}, rounds) {
  const stage=window.__three, gl=stage.renderer.getContext(), pixel=new Uint8Array(4);
  const changes=[];
  stage.scene.traverseVisible(o=>{
    if (o.name!==mesh || !o.material) return;
    const current=o.material, before=current.clone();
    before.uniforms=current.uniforms;
    for (const [property,recent,original] of edits) {
      if (!before[property].includes(recent)) throw Error("Missing shader section "+recent.slice(0,40));
      before[property]=before[property].replace(recent,()=>original);
    }
    changes.push({o,current,before});
  });
  if (!changes.length) throw Error("Invisible "+mesh);
  const draw = key => {
    for(const c of changes)c.o.material=c[key];
    const t=window.__wsRealNow();
    for(let i=0;i<3;i++)stage.render(0);
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    return +((window.__wsRealNow()-t)/3).toFixed(4);
  };
  const pairs=[];
  draw("before");draw("current");draw("before");draw("current");
  for(let i=0;i<rounds;i++){
    pairs.push(i%2 ? [draw("current"),draw("before")].reverse() : [draw("before"),draw("current")]);
  }
  for(const c of changes){c.o.material=c.current;c.before.dispose();}
  return {mesh,pairs};
}

// AT is a comma-separated list of simulation ticks from the first cast.
async function checkpoints() {
  const rows = [], points = process.env.AT.split(",").map(Number);
  // Warm-up polls depend on load time. Keep their rAF callbacks, but do not
  // advance the phase of camera shake while waiting for files or shaders.
  const source = clockSource.replace("now += 1000 / 60;", "if (window.__runClock) now += 1000 / 60;");
  if (source === clockSource) throw Error("Unexpected virtual clock");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: source + "let xaSeed=123; Math.random=()=>((xaSeed=Math.imul(1664525,xaSeed)+1013904223>>>0)/4294967296);" });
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
      if (mode === "pair") {
        const spec = JSON.stringify(JSON.parse(await readFile(process.env.PAIR, "utf8")));
        Object.assign(state, await evaluate(`(${pairedShader.toString()})(${spec},${Number(process.env.ROUNDS??16)})`,30000));
      } else if (mode === "layers") Object.assign(state, await evaluate(`(${measureLayers.toString()})(${Number(process.env.ROUNDS ?? 4)},${JSON.stringify(process.env.FOCUS ?? "")})`, 30000));
      else {
        state.image = NAME + "-" + name + "-" + at + ".png";
        await capture.shot(join(out, state.image), { format: "png" });
      }
      samples.push(state);
      console.log(name, at, state.tick, state.draws, Object.keys(state.costs ?? {}).length);
    }
    rows.push({name, four, skills: plan.map(([,slot]) => four[slot-2]), load, start, samples});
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
setTimeout(async()=>{console.error("Timeout", NAME);await cleanup();process.exit(124);},86000).unref();
try {
  if (loads[0] <= 12) {
    await startVite(); await mkdir(out,{recursive:true}); await capture.start();
    const result = mode==="perf" ? await perf() : await checkpoints();
    loads.push(loadavg()[0]);
    if (exceptions.length || networkErrors.length) throw Error(JSON.stringify({exceptions,networkErrors}).slice(0,2000));
    if (Math.max(...loads)<=12) {
      // A long frame can cross a cast tick. Keep the trace separately and retake it.
      const late = result.plan?.some(([target,,tick]) => tick !== target);
      const file = (late ? "lech-" + Date.now() + "-" : "") + NAME + ".json";
      await writeFile(join(out, file), JSON.stringify({started, loads, source:process.env.SRC??"src", name, mode, ...result, exceptions,networkErrors}));
      if (late) { console.error("Missed cast tick",result.plan); process.exitCode=75; }
    }
  }
  if (Math.max(...loads)>12) { console.log("High load",NAME,loads); process.exitCode=75; }
} catch(e) { console.error(e,exceptions.slice(0,2),networkErrors.slice(0,2)); process.exitCode=1; }
finally { await cleanup(); }
process.exit();
