#!/usr/bin/env node
// Crescent Barrage w1 in the real game: ../../.local/bin/heavy.sh --gpu node scripts/capture/crescent-w1-ingame.mjs [look|perf]
// look: eight cast directions at the marks of the approved lab board, from the play camera, plus a 60 fps movie of one
// typed cast. perf: real frame times (heavy.sh --perf). Casts go through the sim's own resolveCast; foes are set ahead.
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { clockSource, createCapture, createStepper, key, run, sleep } from "./lib/capture-core.mjs";
import { createServer } from "vite";
import { navigateCapture } from "./capture-preflight.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../.."), reviewRoot = resolve(repo, "../typing-game-review");
const out = process.env.OUT_DIR ?? join(reviewRoot, "captures/tu-tien/crescent-w1-ingame");
const mode = process.argv[2] ?? "look", only = process.env.DIRS?.split(",").map(Number);
const FLAGS = ["--use-mock-keychain", "--password-store=basic", "--mute-audio"];
const exceptions = [], networkErrors = [], frames = [];
let vite, base, frameDir, filming = false;
const capture = createCapture({ root, reviewRoot, chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: (command, args, options) => spawn(command, [...FLAGS, ...args], options) });
const { send, evaluate } = capture;
const { tick } = createStepper({ capture, fps: 60, frameDir: () => frameDir, filming: () => filming, frames, onCount: () => {} });
async function startVite() {
  // No watcher and no hot reload: an edit elsewhere must not restart the take.
  vite = await createServer({ root, server: { host: "127.0.0.1", port: 3019, strictPort: false, watch: null, hmr: false }, logLevel: "error" });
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
  const url = `${base}/?debug=1&mode=survival&wpm=35&seed=1&q=${process.env.Q ?? "high"}`;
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
  await send("Page.bringToFront"); await press(960, 540);
  await until("window.__ic.state().phase === 'prep' && !window.__ic.state().paused", { virtual });
  await evaluate("(()=>{document.querySelector('.ic-change-skill, [aria-controls=ic-slot4-options]')?.click();const n=[...document.querySelectorAll('.ic-slot4-choice button')].find(n=>n.textContent.includes('Crescent'));if(!n)throw Error('no Crescent button');n.click();})()");
  await until("window.__ic.world().seats[0].loadout.slot4 === 'nguyet-nhan-lien-hoan'", { virtual });
  await sleep(6000); if (virtual) await tick(3);
  const gpu = await evaluate("window.__ic.state().gpu");
  if (!gpu || /swiftshader|llvmpipe|software/i.test(gpu)) throw new Error("Hardware WebGL required: " + gpu);
  await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().countdown && !window.__ic.state().paused", { virtual });
  // Keep the hero up and set a crowd ahead of each cast; nothing else in the sim is touched.
  await evaluate(`(async()=>{const [S,F,P,C]=await Promise.all(['skills','fixed','spawn','combat'].map(n=>import('/src/sim/'+n+'.ts')));const w=()=>window.__ic.world(),U=F.mToU;
    const kinds=['phong-lang','nham-vien','phong-lang','thiet-giap-tru','phong-lang'];
    window.__cw={crowd(deg,n,hold){const W=w(),h=W.heroes[0],a=deg*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a);
        for(let k=0;k<n;k++){const row=Math.floor(k/9),f=5+3.4*row+.7*(k%3),s=(k%9-4)*2.5+(row%2)*1.1,at={x:h.x+Math.round(U(1)*(dx*f-dz*s)),z:h.z+Math.round(U(1)*(dz*f+dx*s))};
          let b;for(const kind of [kinds[k%kinds.length],'phong-lang']){try{b=P.spawnBeast(W,kind,'A',{wave:W.wave??1,...at});break;}catch{}}
          if(b&&hold)b.hp=b.hpMax=b.hpMax*3;if(b)this.pins.push([b,b.x,b.z]);}},pins:[],pinUntil:-1,
      cast(deg,n=36,hold=true){const W=w(),h=W.heroes[0],a=deg*Math.PI/180,dx=Math.sin(a),dz=-Math.cos(a);
        for(const b of W.beasts.list)if(b.alive&&!b.boss)C.damageBeast(W,b,b.hp+1e6,'typed',{seat:0,source:'slot1',grade:'good',scaled:true});for(const s of W.skills.seats??[W.skills])if(s?.cooldownUntil)s.cooldownUntil[4]=0;
        this.pins=[];this.crowd(deg,n,hold);this.pinUntil=W.tick+315;
        const ok=S.resolveCast(W,{seat:0,slot:4,actionId:900000+W.tick,wordId:'cap',tick:W.tick,channel:'typing',quality:'good',origin:{x:h.x,z:h.z},aim:{x:h.x+Math.round(U(12)*dx),z:h.z+Math.round(U(12)*dz)},state:'held',heldUntil:-1,target:null,node:null});
        return {ok,tick:W.tick,live:W.beasts.list.filter(b=>b.alive).length};},
      heal(){/* the crowd waits in front, so the hero stays in view until the giant lands */if(w().tick<this.pinUntil)for(const [b,x,z] of this.pins)if(b.alive){b.x=x;b.z=z;}const l=window.__ic.local();if(l){l.hp=l.hpMax;}for(const h of w().heroes)h.hp=h.hpMax;}};return true;})()`);
}
const free = "(window.__cw.heal(),!(window.__ic.world().skills.crescents?.length))";
/** Seconds after the cast, as on the approved board. */
const MARKS = [["charge", .6], ["fly1", 1.25], ["fly3", 2.95], ["windup", 5.0], ["giant", 5.25], ["giant2", 5.6], ["fire", 6.3], ["fire2", 7.4]];
async function look() {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], report = [];
  await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
  await boot(true);
  for (let d = 0; d < 8; d++) {
    if (only && !only.includes(d)) continue;
    await until(free);
    const start = await evaluate(`window.__cw.cast(${d * 45})`);
    if (!start.ok) throw new Error("cast refused: " + JSON.stringify(start));
    const row = { dir: names[d], ...start, draws: [] };
    for (const [name, at] of MARKS) {
      while (await evaluate(`(window.__cw.heal(),window.__ic.world().tick-${start.tick})`) < at * 60) await tick();
      await capture.shot(join(out, `raw-${d}-${names[d]}-${name}.png`), { format: "png" });
      row.draws.push(await evaluate("window.__ic.perf().drawCalls ?? null"));
    }
    while (await evaluate(`(window.__cw.heal(),window.__ic.world().tick-${start.tick})`) < 8.9 * 60) await tick();
    report.push(row);
  }
  await writeFile(join(out, "look.json"), JSON.stringify({ report, exceptions, networkErrors }, null, 2) + "\n");
}
async function film() {
  await until(free);
  frameDir = await capture.createFrames(out, ".frames-");
  const start = await evaluate("window.__cw.cast(0)");
  if (!start.ok) throw new Error("cast refused");
  filming = true;
  while (await evaluate(`(window.__cw.heal(),window.__ic.world().tick-${start.tick})`) < 9 * 60) await tick();
  filming = false;
  await capture.encode({ out, frameDir, fps: 60, name: "crescent-w1-ingame-1080p60.mp4" });
}
async function perf() {
  await boot(false);
  const sample = (seconds, before = "") => evaluate(`new Promise(done=>{const a=[],d=[];let last,t0;${before};function f(t){t0??=t;if(last!==undefined){a.push(+(t-last).toFixed(2));d.push(window.__ic.perf().drawCalls??0);}last=t;window.__cw.heal();if(t-t0<${seconds * 1000})requestAnimationFrame(f);else done({a,d});}requestAnimationFrame(f);})`, 60000);
  await evaluate("window.__cw.crowd(0,90,true)");
  await until(free, { virtual: false });
  const live = await evaluate("window.__ic.world().beasts.list.filter(b=>b.alive).length");
  const stats = ({ a, d }) => { const s = [...a].sort((x, y) => x - y); return { frames: s.length, p50: s[s.length >> 1], p95: s[Math.ceil(s.length * .95) - 1], p99: s[Math.ceil(s.length * .99) - 1], max: s.at(-1), first10: a.slice(0, 10), draws: d.length ? { max: Math.max(...d), median: [...d].sort((x, y) => x - y)[d.length >> 1] } : null }; };
  const idle = stats(await sample(5));
  const casts = [];
  for (const deg of [0, 90]) {
    await until(free, { virtual: false });
    const before = await evaluate("window.__ic.memory()");
    casts.push({ deg, before, ...stats(await sample(8.8, `window.__cw.cast(${deg},90,true)`)), after: await evaluate("window.__ic.memory()") });
    await sleep(500);
  }
  const device = await evaluate("({gpu:window.__ic.state().gpu,quality:window.__ic.state().quality,dpr:devicePixelRatio})");
  await writeFile(join(out, "perf.json"), JSON.stringify({ clock: "real rAF", size: "1920x1080", device, live, idle, casts, exceptions, networkErrors }, null, 2) + "\n");
  console.log(JSON.stringify({ live, idle, casts }, null, 1));
}
let cleaning = false;
async function cleanup() { if (cleaning) return; cleaning = true; try { await capture.cleanup(); } finally { await vite?.close(); } }
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  await startVite(); await mkdir(out, { recursive: true });
  await writeFile(join(out, "ABOUT.md"), "purpose: Nguyệt Nhận w1 trong game thật, tám hướng ra chiêu ở camera chơi, phim một lượt, p95\nmade-by: Claude, gói V của docs/work/tasks/crescent-w1-ingame.md (games/immortality-cultivation/scripts/capture/crescent-w1-ingame.mjs)\ndoc: docs/work/tasks/crescent-w1-ingame.md\ndelete-when: Chủ dự án duyệt xong chiêu trong game\n");
  await capture.start();
  if (mode === "perf") await perf(); else { await look(); if (process.env.FILM !== "0") await film(); }
  if (exceptions.length || networkErrors.length) console.log("ERRORS", JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000));
  console.log("DONE " + out);
} catch (error) { console.error(error.stack, JSON.stringify({ exceptions: exceptions.map(e => e.exception?.description ?? e.text), networkErrors }).slice(0, 3000)); process.exitCode = 1; }
finally { await cleanup(); }
