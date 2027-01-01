#!/usr/bin/env node
/** Living creatures (breath, looks, gait) before/after, at the real play camera and in crops of it.
 * ../../.local/bin/heavy.sh --gpu node scripts/capture/beast-breath.mjs <scene> <tag> <outDir>
 * GAME_ROOT: the game copy to serve (default this one). SCENE crowd | rest | taotie | xiangliu | mixed.
 * SIZE=1280x720, FPS=30, SECS=8, CROP="x,z,widthM,heightY" (centre on the ground, metres), KEEP=1 keeps the raw frames.
 * Virtual 60 Hz clock, so two copies of the game see the same view time. Muted.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { clockSource, closeProcess, createCapture, key, run, sleep } from "./lib/capture-core.mjs";
const here = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const root = resolve(process.env.GAME_ROOT ?? here);
const [scene = "crowd", tag = "after", out = join(here, "tmp/beast-breath")] = process.argv.slice(2);
const [W, H] = (process.env.SIZE ?? "1280x720").split("x").map(Number);
const FPS = Number(process.env.FPS ?? 30), SECS = Number(process.env.SECS ?? 8), WARM = Number(process.env.WARM ?? 2);
const port = Number(process.env.PORT ?? 3231);
const crop = process.env.CROP?.split(",").map(Number);
const exceptions = [], networkErrors = [];
const capture = createCapture({ root: here, reviewRoot: "/Volumes/SS990TPRO/htdocs/typing-game-review", headless: true, autoplay: true, exceptions, networkErrors,
  chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch: (cmd, args, options) => spawn(cmd, [...(scene === "perf" ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []), "--use-mock-keychain", "--password-store=basic", "--mute-audio", ...args], options) });
const { send, evaluate, shot } = capture;
const cache = await mkdtemp(join(tmpdir(), "breath-vite-"));
let vite, frames;
const tick = async (n = 1) => { for (let i = 0; i < n; i++) if (scene === "perf") await sleep(16); else await capture.step(20000); };
const until = async (expression, max = 2400, virtual = true) => {
  for (let i = 0; i < max; i++) { const v = await evaluate(expression); if (v) return v; if (virtual) await tick(); await sleep(virtual ? 5 : 100); }
  throw new Error("timed out: " + expression + " " + JSON.stringify(await evaluate("window.__ic?.state()")));
};
try {
  await mkdir(out, { recursive: true });
  vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, stdio: "ignore", env: { ...process.env, IC_VITE_CACHE_DIR: cache } });
  for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/`).then(r => r.ok, () => false)) break; await sleep(200); }
  await capture.start();
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  if (process.env.REDUCED === "1") await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  if (scene !== "perf") await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__scenes=[];window.__THREE_DEVTOOLS__=new EventTarget();window.__THREE_DEVTOOLS__.addEventListener('observe',e=>{if(e.detail.isScene)window.__scenes.push(e.detail)});` });
  const url = `http://127.0.0.1:${port}/?mode=survival&arena=open&skills=talisman&debug=1&wpm=35&seed=${process.env.SEED ?? 603}&q=high&review=0&speech=0`;
  await send("Page.navigate", { url });
  await until("window.__ic?.ready === true", 900, true);
  const click = async () => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: W / 2, y: H / 2, button: "left", clickCount: 1 }); };
  await send("Page.bringToFront"); await click(); await sleep(1500); await tick(3); await key(send, "Enter");
  await until("window.__ic.state().phase === 'wave' && !window.__ic.state().paused && !window.__ic.state().countdown", 3000);
  // The crowd: the five real families at fixed spots, no auto attack, a hero who cannot fall. View-only staging of a debug match.
  await evaluate(`(async () => {
    const { spawnBeast } = await import('/src/sim/spawn.ts');
    const w = window.__ic.world(), U = 60000;
    const hold = () => { const l = window.__ic.local(), h = w.heroes[0]; l.autoNext = 1e9; l.hp = l.hpMax = 1e6; w.phaseEndsAt = -1; w.spawn.pending.length = 0; for (const b of w.beasts.list) if (b.alive && (b.__still || (${scene === "mixed" || scene === "kinds"} && !b.boss))) b.attackAt = w.tick + 100000; };
    window.__hold = hold; hold();
    for (const b of w.beasts.list) if (b.alive) { b.alive = false; b.freed = true; }
    window.__put = (species, dx, dz, still, elite = null) => {
      const b = spawnBeast(w, species, species === 'hoa-nha' ? 'sky' : 'A', { wave: 1, summoned: false, cluster: -1, elite });
      const h = w.heroes[0]; b.x = h.x + Math.round(dx * U); b.z = h.z + Math.round(dz * U); b.hp = b.hpMax = 1e9;
      if (still) { const x = b.x, z = b.z; for (const [k, v] of [['mode', 'hold'], ['x', x], ['z', z]]) Object.defineProperty(b, k, { configurable: true, get: () => v, set() {} }), b.__still = true; }
      return b;
    };
  })()`);
  const still = scene === "rest";
  const kinds = process.env.KINDS?.split(",") ?? ["phong-lang", "thach-thu", "thiet-giap-tru", "nham-vien", "hoa-nha"];
  const crowd = async () => {
    const spots = [];
    let k = 0;
    if (scene === "mixed") for (const [x, z] of [[-13, -4], [-10, 1], [-15, 3], [-7, -6], [13, -4], [10, 1], [15, 3], [7, -6], [-11, 7], [-5, 6], [11, 7], [5, 6], [-17, -2], [17, -2], [-12, -9], [12, -9], [-18, -14], [18, -14], [-20, -6], [20, -6]]) spots.push([kinds[k++ % 5], x * 1.15, z]);
    else if (scene === "rest") for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) spots.push([kinds[k++ % 5], -14 + i * 3.5, -9 + r * 5 - (i % 2)]);
    else for (let i = 0; i < 26; i++) { const a = i * 2.399963, d = 13 + (i % 5) * 1.6; spots.push([kinds[k++ % 5], Math.sin(a) * d * 1.2, Math.cos(a) * d * .7 - 2]); }
    await evaluate(`${JSON.stringify(spots)}.forEach(s => window.__put(s[0], s[1], s[2], ${still}))`);
    // A few that stand and watch, so rest and walk are seen side by side.
    if (scene === "mixed") await evaluate(`[["phong-lang",-9.5,-3],["thiet-giap-tru",9.5,-3.5],["thach-thu",-7.5,-1],["nham-vien",-14,-9],["phong-lang",12,-7]].forEach(s => window.__put(s[0], s[1], s[2], true))`);
  };
  if (scene === "rest" || scene === "crowd") await crowd();
  if (process.env.PUT) await evaluate(process.env.PUT);
  if (scene === "taotie" || scene === "mixed" || scene === "xiangliu" || process.env.BOSS) {
    const id = process.env.BOSS ?? (scene === "xiangliu" ? "tuong-lieu" : "taotie");
    await evaluate(`window.__ic.summonBoss(${scene === "mixed" ? 15 : 13.5}, '${id}')`);
    await until("(() => { const w = window.__ic.world(); return w.beasts.list.some(b => b.alive && b.boss); })()", 1200);
    await until("window.__ic.world().boss.phase === 1", 1200);
    if (id === "taotie") await evaluate("(() => { const w = window.__ic.world(), h = w.heroes[0]; for (const b of w.beasts.list) if (b.alive && b.boss) { b.x = h.x; b.z = h.z - 11.5 * 60000; } })()");
    // At rest unless ATTACK=1: the breath is what is judged here.
    if (process.env.ATTACK !== "1") await evaluate(`(() => { const w = window.__ic.world(); window.__quiet = () => { for (const b of w.beasts.list) if (b.alive && b.boss) b.attackAt = w.tick + 100000; }; })()`);
  }
  if (scene === "perf") {
    // 100 beasts walking and biting round the hero, plus Taotie: real clock, no frame cap. CPU: the app's own meter.
    await evaluate(`(() => { const k = ${JSON.stringify(kinds)}; for (let i = 0; i < 100; i++) { const a = i * 2.399963, d = 9 + (i % 10); window.__put(k[i % 5], Math.sin(a) * d * 1.3, Math.cos(a) * d * .7 - 3, false); } setInterval(window.__hold, 50); })()`);
    await sleep(9000);
    const result = await evaluate(`new Promise(done => {
      const info = window.__THREE_RENDERER, a = []; let last = performance.now(), cpu = 0;
      const f = t => { const n = performance.now(); a.push(n - last); last = n; if (a.length < 1500) requestAnimationFrame(f); else { a.sort((x, y) => x - y); const p = window.__ic.perf();
        done({ medianMs: a[750], p95Ms: a[1425], meanMs: a.reduce((x, y) => x + y) / a.length, cpuMeanMs: p.cpuMeanMs, cpuP95Ms: p.cpuP95Ms, drawCalls: p.drawCalls, triangles: p.triangles, gpu: p.gpu, quality: p.quality, live: window.__ic.state().live }); } };
      requestAnimationFrame(f); })`, 60000);
    console.log("PERF", tag, JSON.stringify(result));
    await shot(join(out, `perf-${tag}.jpg`));
    process.exitCode = 0;
  } else {
  const step = async () => { await evaluate("window.__hold(); window.__quiet?.()"); await tick(); };
  // Real time for the models to arrive, then virtual time to settle.
  for (let i = 0; i < 40; i++) { await step(); await sleep(100); }
  for (let i = 0; i < WARM * 60; i++) await step();
  if (scene === "mixed") { await crowd(); for (let i = 0; i < 20; i++) await step(); }
  const zoom = (area) => evaluate(`(() => {
    window.__crop = ${JSON.stringify(area)}; if (window.__cropOn) return; window.__cropOn = true;
    const h = window.__ic.world().heroes[0], ox = h.x / 60000, oz = h.z / 60000;
    const scene = window.__scenes.find(s => { let n = 0; s.traverse(o => { if (o.name === 'crowd') n++; }); return n; });
    const before = scene.onBeforeRender, V = scene.position.constructor;
    scene.onBeforeRender = function (...a) {
      before.apply(this, a); const cam = a[2], [cx, cz, wide, y] = window.__crop;
      if (!cam.isPerspectiveCamera || Math.abs(cam.fov - 28) > 3) return;
      const p = new V(ox + cx, y, oz + cz).applyMatrix4(cam.matrixWorldInverse), f = ${H} / 2 / Math.tan(cam.fov * Math.PI / 360);
      const px = ${W} / 2 + p.x / -p.z * f, py = ${H} / 2 - p.y / -p.z * f, w = wide / -p.z * f, hh = w * ${H} / ${W};
      cam.setViewOffset(${W}, ${H}, px - w / 2, py - hh / 2, w, hh); cam.updateMatrixWorld(true);
      for (const n of ['telegraph']) scene.traverse(o => { if (o.name.includes(n)) o.visible = false; });
      if (!window.__cropHide) { window.__cropHide = true; const st = document.createElement('style'); st.textContent = 'body *:not(canvas){visibility:hidden!important} canvas:first-of-type{visibility:visible!important}'; document.head.append(st); }
    };
  })()`);
  const film = async (name, area) => {
  await step();
  frames = await mkdtemp(join(out, `.frames-${scene}-${tag}-`));
  const total = SECS * FPS;
  for (let f = 0; f < total; f++) {
    for (let i = 0; i < 60 / FPS; i++) await step();
    await shot(join(frames, String(f).padStart(6, "0") + ".jpg"), { quality: 88 });
  }
  await run("/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "%06d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-threads", "4", join(out, name + ".mp4")]);
  await writeFile(join(out, name + ".json"), JSON.stringify({ url, root, W, H, FPS, SECS, crop: area, state: await evaluate("window.__ic.state()"), hash: await evaluate("window.__ic.hash()"), exceptions, networkErrors }, null, 1));
  console.log("PASS", name, "exceptions", exceptions.length, exceptions.slice(0, 2).map(e => e.exception?.description?.slice(0, 300)), networkErrors.slice(0, 3));
  if (process.env.KEEP !== "1") { await rm(frames, { recursive: true, force: true }); frames = undefined; }
  };
  if (scene === "kinds") {
    // One kind at a time: two that stand, one that walks past.
    const area = [-14, 0, 10, 0.6];
    await zoom(area);
    for (const kind of kinds) {
      await evaluate(`(() => { for (const b of window.__ic.world().beasts.list) if (b.alive && !b.boss) { b.alive = false; b.freed = true; } window.__put('${kind}', -15.4, -1.7, true); window.__put('${kind}', -11.6, -1.2, true); window.__put('${kind}', -20.2, 1.7, false); })()`);
      for (let i = 0; i < 70; i++) await step(); // The last kind dissolves.
      await film(`${kind}-${tag}`, area);
    }
  } else {
    if (crop) await zoom(crop);
    await film(`${scene}-${process.env.NAME ?? ""}${tag}`, crop);
  }
  }
} catch (error) { await shot(join(out, `error-${scene}-${tag}.jpg`)).catch(() => {}); console.error(error.stack, JSON.stringify(exceptions.slice(0, 2)).slice(0, 800)); process.exitCode = 1; }
finally {
  if (frames && process.env.KEEP !== "1") await rm(frames, { recursive: true, force: true });
  await capture.cleanup().catch(e => console.error(e.message)); await closeProcess(vite); await rm(cache, { recursive: true, force: true });
}
