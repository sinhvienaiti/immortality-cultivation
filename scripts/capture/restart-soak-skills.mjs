// xn27b: run via ../../.local/bin/heavy.sh --gpu node scripts/capture/restart-soak-skills.mjs --perf
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { closeProcess, createCapture, key, sleep } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/all-skills-soak");
const url = "http://127.0.0.1:3026/?mode=survival&arena=open&debug=1&q=medium&seed=1&wpm=45&preset=relax&skills=talisman&speed=3&review=0&speech=0";
const timeout = 60000;
const metrics = ["geometries", "textures", "programs"];
await mkdir(out, { recursive: true });
await writeFile(join(out, "ABOUT.md"), `purpose: Đo GPU, heap sau GC và Worker qua 10 lần khởi động lại với kỹ năng, phù, Taotie và Xiangliu.
made-by: Codex xn27b
doc: docs/codex-queue/xn27b-report.md
delete-when: Chủ dự án đã duyệt kết quả kiểm tra rò bộ nhớ.
`);
const file = join(out, "soak.json");
const runs = await readFile(file, "utf8").then(JSON.parse, e => {
  if (e.code !== "ENOENT") throw e;
  return [];
});
const run = { started: new Date().toISOString(), url, samples: [], exceptions: [], networkErrors: [], status: "Đang chạy" };
runs.push(run);
async function save() {
  await writeFile(file, JSON.stringify(runs, null, 2) + "\n");
  const lines = [
    "# Soak kỹ năng qua 10 lần khởi động lại", "",
    "## Danh mục từ mã nguồn", "",
    "- school-kiem.ts, types.ts · Flying Sword tự đánh. Ô 1 Sword Command, 2 Cloudpiercer, 3 Sword Ward (chu kỳ 4 và 8 dùng Radiant Step), 4 luân phiên " + choices.join(", ") + ". Ô 5 Celestial Sword Rain bị khóa trong chế độ phù (sim/cast.ts:123). Ice Meteor Rain chỉ có ở lab (lab/skills-main.ts:1200).",
    "- talismans.ts, realm.ts · " + talismans.join(", ") + ". Phù mở hoặc nâng ô, xác nhận bằng talisman-consumed. Không tính thay cho cast.resolved.",
    "- boss.ts, taotie.ts · Taotie: " + attacks.taotie.join(", ") + ". pull-tick là sự kiện strike của suction.",
    "- boss.ts, data/boss.ts · Xiangliu: " + attacks["tuong-lieu"].join(", ") + ". Không có pha nào bật charge. Độn thổ là di chuyển.",
    "", "Flying Sword: autoNext tăng cùng skill-fx (local/auto.ts:35, sim/combat.ts:377). Dash: cast.resolved và dashUntil (local/dash.ts:12). Đếm telegraph.start theo mã, cast.resolved theo từng từ gõ riêng. Sau khi trận mới sẵn sàng 3 giây, GC hai lần. GPU phải bằng nhau, heap ±3%, Worker về mức gốc."
  ];
  for (const [i, r] of runs.entries()) {
    lines.push("", `## Lần đo ${i+1} · ${r.status}`, "", `Worker ban đầu ${r.baseline ?? "—"}. Ngoại lệ ${r.exceptions.length}. Lỗi console ${r.partial?.errors?.length ?? r.samples.at(-1)?.errors.length ?? 0}. ${r.failure?.split("\n")[0] ?? ""}`, "",
      "|Chu kỳ|Boss|Geometry|Texture|Program|Heap (MiB)|Worker sống|Ô đã tung|Phù đã dùng|Đòn boss|Thiếu phủ|", "|---:|---|---:|---:|---:|---:|---:|---|---|---|---|");
    for (const s of r.samples) lines.push(`|${s.cycle}|${s.boss}|${s.geometries}|${s.textures}|${s.programs}|${(s.usedJSHeapSize/1048576).toFixed(2)}|${s.workers}|${s.skills.join(", ")}|${s.consumed.join(", ")}|${s.attacks.join(", ")}|${s.incomplete || "Không"}|`);
    const partial = r.partial?.progress;
    if (partial && r.samples.length < 10) {
      const n = r.samples.length + 1;
      lines.push(`|${n} (dừng)|${partial.attacks.length ? (n % 2 ? "taotie" : "tuong-lieu") : "—"}|—|—|—|—|—|${partial.skills.join(", ")}|${partial.consumed.join(", ")}|${partial.attacks.join(", ") || "—"}|Dừng|`);
    }
  }
  await writeFile(join(out, "TABLE.md"), lines.join("\n") + "\n");
}

function installMeter() {
  const meter = window.__soak = { workers: 0, created: 0, errors: [] };
  const report = console.error.bind(console);
  console.error = (...args) => { meter.errors.push(args.map(String).join(" ")); report(...args); };
  window.Worker = class extends Worker {
    #live = true;
    constructor(...args) {
      super(...args);
      meter.workers++;
      meter.created++;
    }
    terminate() {
      super.terminate();
      if (this.#live) { this.#live = false; meter.workers--; }
    }
  };
}

const choices = ["frost-lance", "nguyet-nhan-lien-hoan", "lac-kiem-tran"];
const talismans = ["celestial-sword-rain", "sword-ward", "swordfall-formation", "radiant-step", "crescent-barrage", "cloudpiercer"];
const attacks = {
  taotie: ["taotie-van-phe", "taotie-suction", "taotie-dong-dien-tran",
    ...[1, 2, 3].flatMap(i => ["taotie-lob-" + i, "taotie-wave-" + i]),
    "taotie-phe-hon", "taotie-beam-travel", "taotie-beam-pull", "taotie-devour-mechanism", "taotie-mechanism-travel"],
  "tuong-lieu": ["tuong-lieu-cuu-dau-kich", "tuong-lieu-doc-cau", "vuong-goi-dan"],
};

// Runs in the page. Read local counters only through the dev hook.
function driver({ guard, boss, slot4, talismans, required }) {
  const ic = window.__ic;
  const names = ["Sword Command", "Cloudpiercer", guard === "dash" ? "Radiant Step" : "Sword Ward", slot4];
  const progress = window.__soak.progress = { skills: [], consumed: [], attacks: [], evidence: [] };
  const { skills, consumed, evidence } = progress;
  let lastAuto = 0, lastFx = 0;
  let pending, summoned = false, nextGrant = 0, nextKey = 0;
  const queue = [];
  function type(text) {
    for (const key of text.toLowerCase()) {
      for (const event of ["keydown", "keyup"])
        window.dispatchEvent(new KeyboardEvent(event, { key, code: "Key" + key.toUpperCase(), cancelable: true }));
    }
    nextKey = performance.now() + 105;
  }
  return () => {
    const now = performance.now(), bar = ic.words(), { tally, casts, telegraphs } = ic.events();
    const local = ic.local(), fx = tally["skill-fx"] ?? 0;
    if (!progress.auto && local.autoNext > lastAuto && fx > lastFx) {
      progress.auto = { autoNext: local.autoNext, lastAuto, fx, lastFx };
      skills.push("Flying Sword");
    }
    lastAuto = local.autoNext;
    lastFx = fx;
    if (local.dashUntil > 0) progress.dashUntil = local.dashUntil;
    progress.maxEnergy = Math.max(progress.maxEnergy ?? 0, bar?.chanNguyen ?? 0);
    if (bar?.chanNguyen >= 100 && progress.ultimateSent === undefined)
      progress.ultimateSent = ic.send({ type: "ultimate", seat: 0, origin: { x: local.x, z: local.z }, aim: null });
    const resolved = casts.resolved ?? 0;
    const seen = required.filter(id => telegraphs[id]);
    progress.attacks = seen;
    const ended = tally.defeat ? "defeat" : tally.victory ? "victory" : "";
    const stage = summoned ? boss + " " + seen.join(",") : "Phù " + consumed.length + ", ô " + skills.length;
    const wait = { stage };
    if (!ended && (tally["card-offer"] ?? 0) > (tally["card-pass"] ?? 0)) {
      ic.send({ type: "card", seat: 0, pick: tally["card-offer"], choice: "pass" });
      return wait;
    }
    if (ended) {
      if (pending?.uid && tally["talisman-consumed"] > consumed.length) consumed.push(pending.id);
      if (pending?.skill && resolved > pending.before && !skills.includes(pending.skill)) skills.push(pending.skill);
      return { ...progress, done: true, incomplete: ended, casts, tally, telegraphs };
    }
    if (pending?.uid) {
      if ((tally["talisman-consumed"] ?? 0) > consumed.length) {
        consumed.push(pending.id);
        evidence.push(pending);
        pending = null;
      } else {
        if (!pending.submitted && (tally["realm-open"] ?? 0) > consumed.length)
          pending.submitted = ic.send({ type: "trial-result", uid: pending.uid, seat: 0, accBps: 10000,
            speedBps: 10000, questionErrors: 0, slips: 0, timedOut: false, quit: false, keysDigest: "00000000" });
        // The next trigger may have changed during a card offer or a wave transition.
        if (!pending.submitted && now >= nextKey && bar?.live && (tally["realm-open"] ?? 0) === consumed.length) {
          const cell = document.querySelector('[data-pouch-uid="' + pending.uid + '"]');
          const word = cell?.ariaLabel?.split("; type ")[1];
          if (word && cell.style.getPropertyValue("--pouch-opacity") === "1") {
            ic.send({ type: "release", seat: 0 });
            type(pending.word = word);
          }
        }
        return wait;
      }
    }
    if (pending) {
      if (resolved > pending.before) {
        if (!skills.includes(pending.skill)) {
          skills.push(pending.skill);
          evidence.push({ ...pending, resolved });
        }
        pending = null;
      } else if ((casts.fizzled ?? 0) > pending.fizzled || now - pending.at > 400 && !bar.slots.some(s => s.state === "held")) {
        pending = null;
      } else return wait;
    }
    if (summoned && seen.length === required.length)
      return { ...progress, done: true, casts, tally, telegraphs };
    if (!bar?.live) {
      if (tally["card-pass"]) ic.send({ type: "continue" });
      return wait;
    }
    if (!summoned && consumed.length === talismans.length && names.every(n => skills.includes(n)) && progress.auto && (guard !== "dash" || progress.dashUntil)) {
      if (!ic.summonBoss(13.5, boss)) throw Error("Không triệu hồi được " + boss);
      // Relax, realm 0, solo open arena: 5,655 HP. Cross the 30% threshold.
      if (!ic.damageBoss(4040)) throw Error("Không hạ được HP boss");
      summoned = true;
      return wait;
    }
    if (now < nextKey) return wait;
    if (queue.length === 0 && consumed.length < talismans.length && now >= nextGrant) {
      // Grant the quick and normal triggers together before either cooldown starts.
      nextGrant = now + 600;
      for (let i = consumed.length; i < talismans.length; i++) {
        const id = talismans[i];
        const tier = i === 0 ? "heaven" : i === 2 || i === 4 ? "spirit" : "mortal";
        const word = ic.realmDemo("scripture", tier, id);
        if (!word) break;
        queue.push({ id, word });
        if (i !== 0 && i !== 2) break;
      }
      if (queue.length) return wait;
    }
    if (queue.length) {
      const entry = queue[0];
      const cells = [...document.querySelectorAll("[data-pouch-uid]")].filter(n =>
        n.ariaLabel?.split("; type ")[0].toLowerCase().replaceAll(" ", "-") === entry.id);
      const cell = cells.find(n => n.ariaLabel.endsWith("; type " + entry.word)) ?? cells.at(-1);
      const word = cell?.ariaLabel?.split("; type ")[1];
      if (!word || cell.style.getPropertyValue("--pouch-opacity") !== "1") return wait;
      pending = { ...queue.shift(), word, uid: Number(cell.dataset.pouchUid) };
      type(pending.word);
      return wait;
    }
    const order = summoned ? (boss === "taotie" ? [] : [2]) : [2, 3, 1, 0];
    const ready = order.filter(i => !(i === 2 && guard === "dash" && skills.includes(names[i])) && bar.slots[i].state === "ready" && bar.slots[i].text);
    const i = ready.find(i => !skills.includes(names[i])) ?? ready[0];
    if (i !== undefined) {
      const cell = bar.slots[i];
      pending = { skill: names[i], effect: cell.effect, word: cell.text, before: resolved, fizzled: casts.fizzled ?? 0, at: now };
      type(cell.text);
    }
    return wait;
  };
}

const profileDir = process.env.TMPDIR = await mkdtemp("/tmp/prof-xn27b-");
const capture = createCapture({ root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  exceptions: run.exceptions, networkErrors: run.networkErrors,
  launch: (cmd, args, opts) => spawn(cmd, [...args, "--use-mock-keychain", "--password-store=basic",
    "--disable-features=DialMediaRouteProvider", "--mute-audio", "--use-angle=metal", "--ignore-gpu-blocklist",
    "--enable-precise-memory-info", "--js-flags=--expose-gc"], opts) });
const evaluate = expression => capture.evaluate(expression, timeout);
async function ready() {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    if (await capture.evaluate("window.__ic?.ready === true", Math.max(1, end - performance.now()))) return;
    await sleep(100);
  }
  throw Error("Quá 60 giây chờ __ic.ready");
}

let vite;
try {
  vite = spawn("pnpm", ["exec", "vite", "--port", "3026", "--strictPort"], { cwd: root, detached: true, stdio: ["ignore","pipe","pipe"] });
  let log = "";
  for (const pipe of [vite.stdout, vite.stderr]) pipe.on("data", data => log += data);
  vite.on("error", e => log += e.message);
  const end = performance.now() + timeout;
  while (!log.includes(new URL(url).origin)) {
    if (vite.exitCode !== null || performance.now() >= end) throw Error("Vite 3026: " + log);
    await sleep(100);
  }
  await capture.start();
  // CDP Network retains blob response bodies across restarts. Keep Runtime exception tracking.
  await capture.send("Network.disable");
  run.networkTracking = false;
  await capture.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${installMeter})()` });
  await capture.send("Page.navigate", { url }, true, timeout);
  await ready();
  await sleep(3000);
  run.baseline = await evaluate("__soak.workers");
  for (let cycle = 1; cycle <= 10; cycle++) {
    const boss = cycle % 2 ? "taotie" : "tuong-lieu";
    const guard = cycle % 4 === 0 ? "dash" : "ward";
    const slot4 = choices[(cycle - 1) % choices.length];
    await ready();
    if (!await evaluate(`__ic.send({type:"loadout",seat:0,guard:"${guard}",tamPhap:"kiem-tam",slot4:"${slot4}"})`))
      throw Error("Không gửi được loadout");
    await ready();
    await evaluate('__ic.send({type:"place",seat:0,slot:0,mech:"kiem-thung"})');
    await key(capture.send, "Enter");
    const config = { guard, boss, slot4, talismans, required: attacks[boss] };
    await evaluate(`__soak.step = (${driver})(${JSON.stringify(config)}); true`);
    let end = performance.now() + timeout, previous = "", result;
    for (;;) {
      if (performance.now() >= end) throw Error("Quá 60 giây: " + previous);
      result = await capture.evaluate("__soak.step()", Math.max(1, end - performance.now()));
      if (result.done) break;
      if (result.stage !== previous) {
        console.log(cycle, result.stage);
        previous = result.stage;
        end = performance.now() + timeout;
      }
      if (performance.now() >= end) throw Error("Quá 60 giây: " + previous);
      await sleep(45);
    }
    if (!result.incomplete) await sleep(1200);
    await evaluate("delete __soak.step; delete __soak.progress; __ic.restart()");
    await ready();
    await sleep(3000);
    const sample = await evaluate("gc(); gc(); ({...__ic.memory(), usedJSHeapSize: performance.memory.usedJSHeapSize, ...__soak})");
    run.samples.push({ cycle, boss, guard, slot4, ...result, ...sample });
    console.log(cycle, boss, sample.geometries, sample.textures, sample.programs, sample.usedJSHeapSize, sample.workers, sample.errors.length);
    await save();
  }
  const failed = metrics.filter(k => run.samples[9][k] !== run.samples[1][k]);
  run.heapDelta = run.samples[9].usedJSHeapSize / run.samples[1].usedJSHeapSize - 1;
  if (Math.abs(run.heapDelta) > .03) failed.push("heap");
  if (run.samples.filter(s => s.incomplete).length > 2 || run.samples[1].incomplete || run.samples[9].incomplete ||
      !run.samples.some(s => s.dashUntil && s.skills.includes("Radiant Step")) ||
      !choices.every(id => run.samples.some(s => s.skills.includes(id)))) failed.push("thiếu phủ");
  if (run.baseline !== 0 || run.samples.some(s => s.workers !== run.baseline)) failed.push("Worker");
  if (run.networkErrors.length || run.exceptions.length || run.samples.at(-1).errors.length) failed.push("console");
  if (failed.length) throw Error(failed.join(", "));
  run.status = "PASS";
} catch (e) {
  run.status = "FAIL";
  run.failure = e.message.split("\n")[0];
  run.partial = await capture.evaluate("({progress:window.__soak?.progress,errors:window.__soak?.errors,words:window.__ic?.words(),events:window.__ic?.events()})", 3000).catch(() => null);
  process.exitCode = 1;
  console.error(run.failure);
} finally {
  try { await capture.cleanup(); } finally {
    try { await closeProcess(vite, true); } finally { try { await save(); } finally { await rm(profileDir, { recursive: true, force: true }); } }
  }
}
