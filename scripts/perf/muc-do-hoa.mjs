// From the game copy: ../../.local/bin/heavy.sh --perf node scripts/perf/muc-do-hoa.mjs
// Real rAF, set A and cast schedule from scripts/capture/stack-xa213.mjs.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { createCapture, key, sleep } from "../capture/lib/capture-core.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const four = "frost-lance,hoi-kiem-ho-than,nguyet-nhan-lien-hoan,van-kiem";
const only = process.argv[2];
const cases = [
  ["medium", "medium", 0], ["high", "high", 0],
  ["high+msaa2", "high", 2], ["ultra", "ultra", 0],
].filter(c => !only || c[0] === only);
process.env.TMPDIR = "/tmp";
const exceptions = [], networkErrors = [];
const capture = createCapture({
  root, reviewRoot: resolve(root, "../../../typing-game-review"), headless: true, autoplay: true,
  chrome: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions, networkErrors,
  // capture-core supplies --headless=new, --no-first-run, --no-default-browser-check and a fresh --user-data-dir.
  launch: (command, args, opts) => spawn(command, [
    "--use-mock-keychain", "--password-store=basic", "--mute-audio",
    "--disable-features=DialMediaRouteProvider", ...args,
  ], opts),
});
const { send, evaluate } = capture;

// Run in the page. Keep imports and warm-up outside the timed interval.
async function measure(quality, samples) {
  const [skills, { mToU }, { spawnBeast }, { damageBeast }, { applyCommand }] =
    await Promise.all(["skills", "fixed", "spawn", "combat", "world"].map(n => import("/src/sim/" + n + ".ts")));
  const w = __ic.world(), stage = window.__xa284, gl = stage.renderer.getContext();
  const hero = w.heroes[0];
  function clear() {
    for (const b of w.beasts.list) if (b.alive && !b.boss) {
      damageBeast(w, b, b.hp + 1e6, "typed", { seat: 0, source: "slot1", grade: "good", scaled: true });
    }
  }
  function crowd(n, hp, all) {
    const cols = Math.ceil(n / 10);
    for (let k = 0; k < n; k++) {
      const row = k % 10, col = Math.floor(k / 10), i = (k * 7 + col) % 90;
      const kind = i % 18 === 4 ? "nham-vien" : i % 18 === 11 ? "thiet-giap-tru" :
        i % 18 === 16 ? "hoa-nha" : i % 5 === 2 ? "phong-lang" : "thach-thu";
      const b = spawnBeast(w, kind, "A", {
        wave: w.wave ?? 1,
        x: hero.x + mToU((col - (cols - 1) / 2) * 3.5 + ((k * 7) % 5 - 2) * .5 + (row % 2) * 1.2),
        z: hero.z - mToU(4.5 + row * 2.45 + ((k * 3) % 4) * .35),
      });
      if (all || k % 2) b.hp = b.hpMax = b.hpMax * hp;
    }
    return w.beasts.list.filter(b => b.alive).length;
  }
  function cast(slot) {
    const action = {
      seat: 0, slot, actionId: 900000 + w.tick * 10 + slot, wordId: "cap", tick: w.tick,
      channel: "typing", quality: "good", origin: { x: hero.x, z: hero.z }, aim: { x: hero.x, z: hero.z - mToU(9) },
      state: "held", heldUntil: -1, target: null, node: null,
    };
    if (slot !== 5) return skills.resolveCast(w, action);
    w.seats[0].chanNguyenPm = 100000;
    w.casts.prepared[0] = action;
    applyCommand(w, { type: "ultimate", seat: 0, origin: action.origin, aim: null });
    return !w.casts.prepared[0];
  }
  clear();
  await new Promise(done => setTimeout(done, 3000));
  clear();
  if (crowd(60,40,true) !== 60) throw Error("Expected 60 beasts");
  if (innerWidth !== 1920 || innerHeight !== 1080 || devicePixelRatio !== 2) throw Error("Unexpected viewport");
  const { renderTarget1, renderTarget2 } = stage.composer;
  if (renderTarget1.samples !== samples || renderTarget2.samples !== samples) throw Error("Unexpected MSAA");
  const allowed = quality === "medium" ? [1] : quality === "ultra" ? [2, 1.5] : [1.25, 1.5, 1.75, 2];
  const ratios = new Set(), times = [], casts = [];
  const plan = [[0, 2], [30, 3], [60, 4], [90, 5]];
  return new Promise((done, reject) => {
    let start, last, firstTick;
    function frame(t) {
      try {
        const dpr = stage.renderer.getPixelRatio();
        if (!allowed.includes(dpr) || gl.drawingBufferWidth !== 1920 * dpr || gl.drawingBufferHeight !== 1080 * dpr) {
          throw Error("Invalid buffer " + [dpr, gl.drawingBufferWidth, gl.drawingBufferHeight]);
        }
        ratios.add(dpr);
        if (start === undefined) { start = t; firstTick = w.tick; }
        else times.push(t - last);
        last = t;
        const local = __ic.local();
        if (local) local.hp = local.hpMax;
        hero.hp = hero.hpMax;
        while (casts.length < plan.length && w.tick - firstTick >= plan[casts.length][0]) {
          const slot = plan[casts.length][1];
          if (!cast(slot)) throw Error("Refused slot " + slot);
          casts.push(w.tick - firstTick);
        }
        if (t - start < 18000) return requestAnimationFrame(frame);
        if (casts.length !== 4 || !times.length || gl.isContextLost()) throw Error("Incomplete take");
        done({ times, casts, dpr: [...ratios] });
      } catch (error) { reject(error); }
    }
    requestAnimationFrame(frame);
  });
}

async function until(condition, timeout = 90000) {
  const end = performance.now() + timeout;
  do {
    try {
      if (await evaluate(condition)) return;
    } catch (error) {
      // Page.navigate can complete before the old JS context disappears.
      if (!/context was destroyed|Cannot find context/i.test(error.message)) throw error;
    }
    await sleep(40);
  } while (performance.now() < end);
  throw Error("Timed out waiting for " + condition);
}

async function take(base, label, quality, samples) {
  const url = base + "/?debug=1&mode=survival&wpm=35&seed=1&q=" + quality + "&four=" + four + (samples === 2 ? "&msaa=2" : "");
  console.log("Preparing", label);
  await send("Page.navigate", { url: "about:blank" });
  await until("location.href === 'about:blank'");
  await send("Storage.clearDataForOrigin", { origin: base, storageTypes: "local_storage" });
  await send("Page.navigate", { url });
  await until("window.__ic?.ready === true", 180000);
  await send("Page.bringToFront");
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: 960, y: 540, button: "left", clickCount: 1 });
  }
  await until("__ic.state().phase === 'prep' && !__ic.state().paused");
  await sleep(300);
  await until("__ic.ready", 180000);
  await sleep(3000);
  const device = await evaluate("({gpu:__ic.state().gpu,quality:__ic.state().quality,four:__ic.world().seats[0].loadout.skills.join()})");
  if (!device.gpu || /swiftshader|llvmpipe|software/i.test(device.gpu) || device.quality !== quality || device.four !== four) {
    throw Error(JSON.stringify(device));
  }
  await key(send, "Enter");
  await until("__ic.state().phase === 'wave' && !__ic.state().countdown && !__ic.state().paused");
  const { times, casts, dpr } = await evaluate("(" + measure.toString() + ")('" + quality + "'," + samples + ")", 60000);
  if (exceptions.length || networkErrors.length) throw Error(JSON.stringify({ exceptions, networkErrors }).slice(0, 2000));
  times.sort((a, b) => a - b);
  const n = times.length;
  console.log(label, {
    medianMs: +((times[(n - 1) >> 1] + times[n >> 1]) / 2).toFixed(3),
    p95Ms: +times[Math.ceil(n * .95) - 1].toFixed(3),
    over20ms: times.filter(ms => ms > 20).length, frames: n, dpr, samples, casts,
  });
}

const cacheDir = await mkdtemp(join(root, ".vite-xa284-"));
let vite, cleaning;
const cleanup = () => cleaning ??= (async () => {
  try {
    try { await capture.cleanup(); }
    catch (error) {
      if (error.code !== "ENOTEMPTY") throw error;
      await sleep(250);
      await capture.cleanup();
    }
  } finally {
    await vite?.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
})();
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await cleanup(); process.exit(130); });
try {
  vite = await createServer({
    root, cacheDir, logLevel: "error",
    server: { host: "127.0.0.1", port: 3099, strictPort: false, watch: null, hmr: false },
    plugins: [{ name: "xa284-stage", enforce: "pre", transform(code, id) {
      if (id.endsWith("/kit/three/stage.ts")) return code.replace("this.renderer.info.autoReset = false;",
        "this.renderer.info.autoReset = false; (globalThis as any).__xa284 = this;");
    } }],
  });
  await vite.listen();
  await capture.start();
  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 2, mobile: false });
  for (const row of cases) await take("http://127.0.0.1:" + vite.httpServer.address().port, ...row);
} finally { await cleanup(); }
