/** xa44: production preview, native rAF, bounded minute samples and an owned browser. */
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createCapture, closeProcess, key, sleep } from "./lib/capture-core.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "owner-review/2026-12-02/tu-tien/soak");
const label = process.env.LABEL ?? "baseline";
const seconds = Number(process.env.SECONDS ?? 1200);
const restarts = Number(process.env.RESTARTS ?? 3);
if (!/^[a-z0-9-]+$/.test(label) || !Number.isFinite(seconds) || seconds < 60
  || !Number.isInteger(restarts) || restarts < 0 || restarts > 20) throw Error("Invalid soak options");

// Weak references avoid making discarded scenes/renderers live because of the meter.
function meter() {
  const m = window.__soak = { scenes: [], renderer: null, frames: [], previous: 0, measuring: false,
    started: 0, marks: [], bossSeen: [], wavesSeen: [], maxLive: 0, botErrors: [], grant: 0 };
  window.__THREE_DEVTOOLS__ = new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener("observe", e => {
    if (e.detail.isScene) m.scenes.push(new WeakRef(e.detail));
    if (e.detail.isWebGLRenderer) m.renderer = new WeakRef(e.detail);
  });
  const frame = time => {
    if (m.measuring && m.previous && m.frames.length < 10000) m.frames.push(time - m.previous);
    m.previous = m.measuring ? time : 0;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  m.snapshot = () => {
    const renderer = m.renderer?.deref();
    if (!renderer) throw Error("Three renderer was not observed");
    m.scenes = m.scenes.filter(ref => ref.deref());
    const scenes = m.scenes.map(ref => {
      const scene = ref.deref(), types = {}, names = {};
      let objects = 0, visible = 0;
      scene.traverse(node => {
        objects++; if (node.visible) visible++;
        types[node.type] = (types[node.type] ?? 0) + 1;
        if (node.name) names[node.name] = (names[node.name] ?? 0) + 1;
      });
      return { uuid: scene.uuid, name: scene.name, objects, visible, types, names };
    }).sort((a, b) => b.objects - a.objects);
    const sorted = m.frames.slice().sort((a, b) => a - b);
    const memory = performance.memory;
    return { elapsedSeconds: (performance.now() - m.started) / 1000,
      heap: memory ? { used: memory.usedJSHeapSize, total: memory.totalJSHeapSize, limit: memory.jsHeapSizeLimit } : null,
      renderer: { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        programs: renderer.info.programs.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
      sceneObjects: scenes[0]?.objects ?? 0, scenes,
      frames: { count: sorted.length, p50Ms: sorted[Math.floor(sorted.length * .5)] ?? null,
        p95Ms: sorted[Math.floor(sorted.length * .95)] ?? null, maxMs: sorted.at(-1) ?? null },
      state: window.__ic.state(), events: window.__ic.events(),
      pools: { beasts: window.__ic.world().beasts.list.length, words: window.__ic.world().words.live.length,
        frost: window.__ic.world().skills.frostLances?.length ?? 0,
        talismanGround: window.__ic.world().talismans?.ground.length ?? 0,
        killRecords: Object.keys(window.__ic.world().talismans?.kills ?? {}).length,
        strikeSnapshots: Object.keys(window.__ic.world().talismans?.strikeSnapshot ?? {}).length,
        bossDropRecords: Object.keys(window.__ic.world().talismans?.bossDrops ?? {}).length },
      bot: { errors: m.botErrors, waves: m.wavesSeen, bosses: m.bossSeen, maxLive: m.maxLive,
        marks: m.marks, skillFx: m.skillFx, activeBosses: window.__ic.world().beasts.list.filter(b => b.alive && b.boss).map(b => ({ species: b.species, hp: b.hp, hpMax: b.hpMax })) },
    };
  };
}

function bot() {
  const ic = window.__ic, m = window.__soak;
  m.skillFx = {};
  const events = ic.world().events, push = events.push;
  events.push = function(event) {
    if (event.type === "skill-fx") {
      const key = event.skill + ":" + event.stage;
      m.skillFx[key] = (m.skillFx[key] ?? 0) + 1;
    }
    return push.call(this, event);
  };
  let nextKey = 0, nextGrant = 25000, mask = 0, moveAt = 0, nextBoss = 0, bossIndex = 0;
  let protectedBoss = -1, bossBorn = 0;
  const summon = ic.summonBoss;
  ic.summonBoss = (...args) => {
    const ok = summon(...args);
    for (const b of ic.world().beasts.list) if (b.alive && b.boss && b.hpMax < 1000000) { b.hpMax = 1000000; b.hp = 850000; }
    return ok;
  };
  const mark = (name, data = {}) => m.marks.push({ name, seconds: (performance.now() - m.started) / 1000, ...data });
  const setMask = next => {
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].forEach((code, i) => {
      if ((mask & (1 << i)) !== (next & (1 << i))) window.dispatchEvent(new KeyboardEvent(next & (1 << i) ? "keydown" : "keyup", { key: code, code, bubbles: true }));
    });
    mask = next;
  };
  const start = performance.now();
  m.timer = setInterval(() => {
    try {
      const w = ic.world(), l = ic.local(), now = performance.now(), elapsed = now - start;
      if (m.stopped) { setMask(0); return; }
      if (ic.state().finished) { mark("unexpected-finish", { phase: w.phase }); m.stopped = true; return; }
      // Explicit debug pressure fixture: keep the solo seat alive while the real sim advances at 1x.
      l.hpMax = 1000000; l.hp = l.hpMax; w.formation.heart = w.formation.heartMax;
      m.maxLive = Math.max(m.maxLive, w.beasts.live);
      if (!m.wavesSeen.includes(w.waves.index)) { m.wavesSeen.push(w.waves.index); mark("wave", { wave: w.waves.index }); }
      const bosses = w.beasts.list.filter(b => b.alive && b.boss);
      for (const b of bosses) {
        if (!m.bossSeen.includes(b.species)) { m.bossSeen.push(b.species); mark("boss", { species: b.species }); }
        // A typed burst can exceed 30% of a normal boss between two timer callbacks.
        // Keep the debug-only boss alive, exercising each HP phase before the long phase-three hold.
        if (protectedBoss !== b.serial) { protectedBoss = b.serial; bossBorn = now; b.hpMax = 1000000; mark("debug-boss-hp", { species: b.species, hpMax: b.hpMax }); }
        b.hp = Math.ceil(b.hpMax * (now - bossBorn < 20000 ? .85 : now - bossBorn < 40000 ? .55 : .30));
      }
      if (w.phase === "boss" && bosses.length && elapsed > nextBoss) {
        if (bossIndex === 0) { nextBoss = elapsed + 120000; bossIndex++; }
        else {
          const species = bossIndex % 2 ? "taotie" : "tuong-lieu";
          for (const b of bosses) ic.damageBoss(b.hpMax * 100);
          w.waves.bossStarted = false; w.stage.boss = species;
          mark("debug-boss-replace", { species, ok: ic.summonBoss(species === "taotie" ? 8 : 24, species) });
          bossIndex++; nextBoss = elapsed + 120000;
        }
      }
      if (w.cardOffer) ic.send({ type: "card", seat: 0, pick: w.cardOffer.pick, choice: "pass" });
      if (w.phase === "prep" || w.phase === "break") { ic.send({ type: "start" }); return; }
      if (w.talismans?.realm) {
        const r = w.talismans.realm;
        if (!ic.trialState().open) return;
        ic.send({ type: "trial-result", uid: r.uid, seat: 0, accBps: 10000, speedBps: 10000, questionErrors: 0, slips: 0, timedOut: false, quit: false, keysDigest: "00000000" });
        return;
      }
      if (elapsed >= nextGrant && w.talismans) {
        const talisman = ["swordfall-formation", "celestial-sword-rain", "crescent-barrage", "cloudpiercer"][m.grant++ % 4];
        ic.send({ type: "dev-grant-talisman", seat: 0, talisman });
        mark("debug-talisman", { talisman }); nextGrant = elapsed + 20000;
      }
      if (now > moveAt) {
        moveAt = now + 250;
        const distance = b => (b.x - l.x) ** 2 + (b.z - l.z) ** 2;
        const target = w.talismans?.ground.filter(d => !d.picked).sort((a, b) => distance(a) - distance(b))[0]
          ?? (w.phase === "boss" ? bosses[0] : null);
        if (target) {
          const dx = target.x - l.x, dz = target.z - l.z;
          const margin = target.boss ? 480000 : 18000;
          setMask((Math.abs(dx) > margin ? dx > 0 ? 8 : 4 : 0) | (Math.abs(dz) > margin ? dz > 0 ? 2 : 1 : 0));
        } else setMask(0);
      }
      if (now < nextKey || l.down) return;
      const nearest = w.beasts.list.filter(b => b.alive).sort((a, b) => (a.x-l.x)**2+(a.z-l.z)**2-(b.x-l.x)**2-(b.z-l.z)**2)[0];
      const aim = nearest ? { x: nearest.x, z: nearest.z } : null;
      if (w.words.live.some(t => t.seat === 0 && t.slot === 5 && t.state === "held")) ic.send({ type: "ultimate", seat: 0, origin: { x: l.x, z: l.z }, aim });
      const words = w.words.live.filter(t => t.seat === 0 && t.kitSlot >= 0 && !t.jammed && ["ready", "typing"].includes(t.state));
      const word = words.find(t => t.state === "typing") ?? words.sort((a, b) =>
        (a.kind === "talisman" ? -30 : a.slot === 4 ? -20 : a.slot === 2 ? -10 : a.slot) -
        (b.kind === "talisman" ? -30 : b.slot === 4 ? -20 : b.slot === 2 ? -10 : b.slot))[0];
      if (!word) return;
      const letter = word.text[word.typed]?.toLowerCase().charCodeAt(0) - 97;
      if (letter >= 0 && letter < 26) { ic.send({ type: "key", seat: 0, letter, ms: Math.round(now), origin: { x: l.x, z: l.z }, aim }); nextKey = now + 70; }
      else ic.send({ type: "release", seat: 0 });
    } catch (e) { if (m.botErrors.length < 10) m.botErrors.push(String(e.stack)); }
  }, 30);
  m.stopBot = () => {
    m.stopped = true; clearInterval(m.timer); setMask(0);
    ic.summonBoss = summon; events.push = push;
  };
}

const exceptions = [], networkErrors = [], samples = [];
const capture = createCapture({ root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors,
  launch: (command, args, options) => spawn(command, [...args, "--use-angle=metal", "--ignore-gpu-blocklist", "--enable-precise-memory-info", "--disable-background-timer-throttling"], options) });
let preview, failure;
const result = { label, seconds, clock: "native-rAF, 1x simulation", quality: "medium", viewport: { width: 1920, height: 1080, dpr: 1 },
  revision: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
  dirty: execFileSync("git", ["status", "--short", "--untracked-files=no"], { cwd: root, encoding: "utf8" }),
  fixture: "Solo debug max HP 1,000,000 with health/heart refilled; boss max HP 1,000,000, held at 85%/55%/30% for phases; bosses alternate every 120 s after natural waves; slots 3/4 unlocked; talisman every 20 s; no clock replacement.", samples, exceptions, networkErrors };
const save = () => writeFile(join(out, label === "baseline" ? "soak.json" : `soak-${label}.json`), JSON.stringify(result, null, 2) + "\n");
async function sample(kind) {
  const before = await capture.evaluate("window.__soak.snapshot()");
  await capture.evaluate("window.__soak.measuring = false");
  await capture.send("HeapProfiler.collectGarbage");
  const after = await capture.evaluate("window.__soak.snapshot()");
  const dom = await capture.send("Memory.getDOMCounters");
  const row = { kind, ...before, heapAfterGC: after.heap, scenesAfterGC: after.scenes.length, dom };
  samples.push(row); await save();
  console.log(JSON.stringify({ label, kind, seconds: row.elapsedSeconds, heapMiB: row.heap.used / 1048576,
    retainedMiB: row.heapAfterGC.used / 1048576, ...row.renderer, objects: row.sceneObjects, p95: row.frames.p95Ms,
    phase: row.state.phase, wave: row.state.wave, words: row.state.words, live: row.state.live, commands: row.state.commands }));
  await capture.evaluate("window.__soak.frames.length = 0; window.__soak.previous = 0; window.__soak.measuring = true");
  return row;
}
try {
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "ABOUT.md"), "purpose: Phiếu xa44: soak 20 phút trên bản build, Chrome headless GPU Metal, medium, rAF thật. Đo mỗi phút heap trước/sau GC, renderer.info, đối tượng scene và p95 khung hình.\nmade-by: Codex, phiếu xa44\ndoc: docs/codex-queue/xa44-report.md\ndelete-when: Chủ dự án đã xem số đo và chốt kiểm tra rò bộ nhớ\nreference: Không tạo ảnh; ice-crack.png chỉ là tài nguyên game sẵn có.\n");
  let log = "", base;
  for (const port of [3022, 3023]) {
    log = "";
    preview = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    preview.stdout.on("data", d => log += d); preview.stderr.on("data", d => log += d);
    for (let i = 0; i < 100 && preview.exitCode === null; i++) { if (log.includes(`http://127.0.0.1:${port}`)) { base = `http://127.0.0.1:${port}`; break; } await sleep(100); }
    if (base) break; await closeProcess(preview); if (!log.includes("already in use")) throw Error(log);
  }
  if (!base) throw Error("Ports 3022–3023 unavailable");
  result.url = `${base}/?mode=survival&skills=talisman&arena=open&debug=1&q=medium&seed=44&wpm=70&review=0&speech=0`;
  await capture.start();
  result.browser = await capture.send("Browser.getVersion", {}, false);
  await capture.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${meter.toString()})()` });
  await capture.send("Page.navigate", { url: result.url });
  await capture.waitFor("window.__ic?.ready === true", { timeoutMs: 20000 });
  await capture.evaluate("window.__ic.world().header.devTools = true; window.__ic.send({type:'loadout',seat:0,guard:'ward',tamPhap:'kiem-tam',slot4:'frost-lance'})");
  await capture.evaluate("for (const slot of [3,4]) window.__ic.world().talismans.slotState[0][slot].unlocked = true");
  await capture.waitFor("window.__ic.ready", { timeoutMs: 20000 });
  if (/swiftshader|llvmpipe|software/i.test(await capture.evaluate("window.__ic.state().gpu"))) throw Error("Hardware GPU required");
  await key(capture.send, "Enter");
  await capture.waitFor("!window.__ic.state().countdown && !window.__ic.state().paused", { timeoutMs: 20000 });
  result.startedAt = new Date().toISOString();
  await capture.evaluate(`window.__soak.started=performance.now(); window.__soak.measuring=true; (${bot.toString()})()`);
  const start = performance.now();
  await sample("start");
  for (let minute = 1; minute <= Math.ceil(seconds / 60); minute++) {
    const due = start + Math.min(seconds, minute * 60) * 1000;
    while (performance.now() < due) {
      await sleep(Math.min(1000, due - performance.now()));
      const controlPath = join(out, `control-${label}.json`);
      let control;
      try { control = JSON.parse(await readFile(controlPath, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
      if (control) {
        const value = await capture.evaluate(control.expression);
        (result.controls ??= []).push({ at: (performance.now() - start) / 1000, ...control, value });
        await unlink(controlPath); await save(); console.log(JSON.stringify({ control: control.id, value }));
      }
    }
    const row = await sample("minute");
    if (row.state.finished) throw Error("Match ended before the soak duration");
  }
  result.coverage = await capture.evaluate("({marks:window.__soak.marks,bosses:window.__soak.bossSeen,waves:window.__soak.wavesSeen,maxLive:window.__soak.maxLive,botErrors:window.__soak.botErrors,skillFx:window.__soak.skillFx,events:window.__ic.events()})");
  const coverage = result.coverage;
  if (seconds >= 1200 && (![1,2,3,4,5,6].every(wave => coverage.waves.includes(wave))
    || !["tuong-lieu", "taotie"].every(boss => coverage.bosses.includes(boss))
    || (coverage.skillFx["frost-lance:frost-charge"] ?? 0) < 10
    || (coverage.events.tally["talisman-consumed"] ?? 0) < 8)) throw Error("Incomplete soak workload coverage");
  await capture.evaluate("window.__soak.stopBot(); delete window.__soak.stopBot");
  // Quiescence and fresh match lifecycles distinguish active pools/caches from leaked resources.
  for (let i = 1; i <= restarts; i++) {
    await capture.evaluate("window.__ic.restart()");
    await capture.waitFor("window.__ic.ready", { timeoutMs: 20000 });
    await sleep(3000); await sample(`restart-${i}`);
  }
  result.finishedAt = new Date().toISOString();
  if (exceptions.length || networkErrors.length || result.coverage.botErrors.length) throw Error("Browser/bot errors recorded");
} catch (error) { failure = error; result.failure = error.stack; }
finally { await save(); try { await capture.cleanup(); } finally { await closeProcess(preview); } }
if (failure) throw failure;
