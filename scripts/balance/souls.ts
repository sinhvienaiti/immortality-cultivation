/** Classic trial: 50 seeds at 35 WPM, then three more cohorts. No files or learning writes. */
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SOULS } from "../../src/content/data/souls";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { wordsWave } from "../../src/sim/words";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { rebuildSurvival, runSurvival } from "./survival-bot";

const arg = (key: string, fallback: number) => Number(process.argv.find(a => a.startsWith("--" + key + "="))?.split("=")[1] ?? fallback);
const jobs = arg("jobs", 2), worker = arg("worker", -1), count = arg("count", 200);
const counts = () => ({ sky: 0, ground: 0 });
const sources = () => ({ waves: counts(), lastWave: counts(), boss: counts() });
type Result = { sources: ReturnType<typeof sources>; seed: number; wpm: number; won: boolean; words: number; spends: number; gained: number; baseline: number; checks: number; opens: number; swift: number; clear: number; expired: number; ticks: number; keys: number; typingTicks: number; guessed: number };
if (worker < 0) {
  const rows: Result[] = [];
  await Promise.all(Array.from({ length: jobs }, (_, i) => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [...process.argv.slice(2), "--worker=" + i]);
    child.on("message", (row: Result) => {
      rows.push(row);
      if (rows.length % 25 === 0) console.log("Verified", rows.length);
    });
    child.on("exit", code => code === 0 ? resolve() : reject(new Error("Worker failed " + i)));
  })));
  if (new Set(rows.map(row => row.seed)).size !== count) throw new Error("Missing runs");
  for (const wpm of [20, 35, 60, 45]) {
    const group = rows.filter(r => r.wpm === wpm);
    if (!group.length) continue;
    const total = sources();
    const report = (name: string, { ground, sky }: ReturnType<typeof counts>) =>
      console.log(wpm, "WPM", name, { ground, sky, pct: ground + sky ? (100 * ground / (ground + sky)).toFixed(2) : "n/a" });
    const all = counts();
    for (const key of ["waves", "lastWave", "boss"] as const) {
      for (const row of group) {
        total[key].ground += row.sources[key].ground;
        total[key].sky += row.sources[key].sky;
      }
      report(key, total[key]);
      all.ground += total[key].ground;
      all.sky += total[key].sky;
    }
    report("all", all);
  }
  console.log("seed,wpm,gained,baseline");
  for (const r of rows.sort((a, b) => a.seed - b.seed)) console.log([r.seed, r.wpm, r.gained, r.baseline].join(","));
  for (const speed of [20, 35, 60, 45]) {
    const group = rows.filter(r => r.wpm === speed);
    if (!group.length) continue;
    const counts = group.map(r => r.opens).sort((a,b) => a-b);
    const sum = (key: keyof Omit<Result, "won" | "sources">) => group.reduce((n, r) => n + r[key], 0);
    const median = (counts[Math.floor((counts.length-1)/2)]! + counts[Math.floor(counts.length/2)]!) / 2;
    const swiftPct = 100 * sum("swift") / sum("opens");
    console.log({ speed, matches: group.length, median,
      soulsPerMatch: sum("gained") / group.length, withoutGolden: sum("baseline") / group.length,
      opens: sum("opens"), swift: sum("swift"), clear: sum("clear"), expired: sum("expired"),
      swiftPct, ticks: sum("ticks"), rawWpm: 720 * sum("keys") / sum("typingTicks"), guessed: sum("guessed") });
    if (count === 200 && ((speed === 35 && (median < 4 || median > 6)) ||
        (speed !== 45 && !(swiftPct >= 25 && swiftPct <= 60)))) process.exitCode = 1;
  }
  const standard = rows.filter(r => r.wpm === 35);
  console.log({ verified: rows.length, standard35: standard.length, wins35: standard.filter(r => r.won).length,
    words: rows.reduce((n, r) => n + r.words, 0), spends: rows.reduce((n, r) => n + r.spends, 0),
    checks: rows.reduce((n, r) => n + r.checks, 0) });
} else {
  for (let seed = worker + 1; seed <= count; seed += jobs) {
    const wpm = seed <= 50 ? 35 : seed <= 100 ? 20 : seed <= 150 ? 60 : 45;
    // Keep the standard 50 on Flying Sword and exercise every pattern in the replay cohorts.
    const auto = process.argv.includes("--rotate") && seed > 50 ? SOULS.autos[(seed - 51) % SOULS.autos.length] : undefined;
    const opts = { souls: 1, auto, seed, wpm, preset: "balanced", bot: "standard", skills: DEFAULT_SKILLS,
      arena: "open", policy: wpm !== 45 ? "stand" : "mobile", iceRain: "lotus", evenHits: 1, hitArea: 1, recordLog: true } as const;
    // Same hand and seed, still using souls. Suppress only sentence spawns in the control.
    let baseline = 0, gained = 0;
    const control = runSurvival({ ...opts, recordLog: false }, world => {
      world.souls![0]!.nextGoldenAt = Number.MAX_SAFE_INTEGER;
      for (const e of world.events.lastTick()) {
        if (e.type === "golden-open") throw Error("Control spawned a sentence");
        if (e.type === "soul-gain") baseline += e.amount;
      }
      return false;
    });
    if (control.outcome === "timeout") throw Error("Control stalled " + seed);
    const run = runSurvival(opts);
    if (run.outcome === "timeout" || !run.stats.words || !run.header.souls) throw new Error("Stalled seed " + seed);
    let checks = 0, spends = 0, nextId = 1;
    const births = sources();
    let boss = false, lastKillWave = -1;
    let swift = 0, clear = 0, expired = 0;
    let keys = 0, typingTicks = 0, guessed = 0, strokes = 0;
    const ids = new Set<number>();
    const end = rebuildSurvival(JSON.parse(JSON.stringify(run)), (world, local) => {
      for (const s of world.souls!) {
        const initials = s.bubbles.map(b => b.text[0]!.toLowerCase());
        if (s.golden) initials.push(s.golden.text[0]!.toLowerCase());
        if (new Set(initials).size !== initials.length) throw Error("Duplicate initial " + seed + " at " + world.tick);
      }
      for (const event of world.events.lastTick()) {
        if (event.type === "soul-gain") gained += event.amount;
        if (event.type === "soul-spend") spends++;
        if (event.type === "golden-open") {
          if (ids.has(event.id)) throw Error("Repeated sentence " + seed);
          ids.add(event.id);
          strokes = 0;
        }
        if (event.type === "golden-progress") strokes++;
        if (event.type === "golden-done") {
          if (event.elapsedTicks <= 120) throw Error("Skipped reading time");
          typingTicks += event.elapsedTicks - 120;
          keys += strokes;
          if (event.hiddenErrors === 0) guessed++;
          if (event.tier === "Swift") swift++;
          else clear++;
        }
        if (event.type === "golden-gone") expired++;
      }
      // Count new visible ids once, even across pauses. Boss and the last wave share an index.
      const state = world.souls![0]!;
      if (world.phase === "boss") boss = true;
      const wave = wordsWave(world);
      if (state.nextId !== nextId && state.lastKillWave === wave) {
        const bucket = boss ? births.boss : wave === world.waves.total ? births.lastWave : births.waves;
        for (const b of state.bubbles) {
          if (b.id < nextId || b.from === "seal") continue;
          // Sky refills run before cleanup, so sky on the first kill tick is still pre-kill.
          if (b.from === "ground" || lastKillWave === wave) bucket[b.from]++;
        }
      }
      lastKillWave = state.lastKillWave;
      nextId = state.nextId;
      const mark = run.checkpoints[checks];
      if (mark && world.tick === mark.tick) {
        if (mark.world !== hashWorldHex(world) || mark.local !== hashLocalHex(local)) throw new Error("Hash mismatch " + seed + " at " + mark.tick);
        checks++;
      }
    });
    if (checks !== run.checkpoints.length || end.local !== run.checkpoints.at(-1)!.local) throw new Error("Replay mismatch " + seed);
    process.send!({ sources: births, seed, wpm, won: run.outcome === "victory", words: run.stats.words, spends, gained, baseline, checks, opens: ids.size, swift, clear, expired, keys, typingTicks, guessed, ticks: end.tick } satisfies Result);
  }
}
