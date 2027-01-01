/** Paired, stationary Classic runs. JSON lines on stdout, progress on stderr. */
import { SOULS, isSoulAuto } from "../../src/content/data/souls";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { admitNewSkills, defaultLoadout, skillSetOf } from "../../src/app/skill-loadout";
import { DEFAULT_SKILLS, skillById } from "../../src/content/data/skill-registry";
import { isBanQuyetLive } from "../../src/sim/words";
import { runSurvival } from "./survival-bot";

const arg = (key: string, fallback: string) =>
  process.argv.find(a => a.startsWith("--" + key + "="))?.split("=")[1] ?? fallback;
const jobs = Number(arg("jobs", "2")), worker = Number(arg("worker", "-1"));
const count = Number(arg("count", "100")), start = Number(arg("start", "1"));
const speeds = arg("speeds", "20,35,60").split(",").map(Number);
const declared = arg("declared-wpm", "");
const declaredWpm = declared === "" ? undefined : Number(declared);
// Match the dev trial. Pass --chain=0 for the pre-chain pairs, --loadout=fresh for a new save.
const chain = arg("chain", "1"), loadout = arg("loadout", "fixed");
if (!["0", "1"].includes(chain) || !["fixed", "fresh"].includes(loadout)) throw new Error("Use --chain=0|1 and --loadout=fixed|fresh");
const skills = loadout === "fresh" ? skillSetOf(admitNewSkills(defaultLoadout())) : DEFAULT_SKILLS;
const modes = arg("modes", "old,souls").split(",");
if (![jobs, count, start, declaredWpm ?? 1, ...speeds].every(n => Number.isSafeInteger(n) && n > 0) || jobs > 2)
  throw new Error("Use positive integers and one or two workers");
if (modes.some(m => !isSoulAuto(m) && !["old", "souls", "idle", "random", "no-guard", "old-no-guard"].includes(m))) throw new Error("Unknown mode");
if (worker < 0) {
  let n = 0;
  await Promise.all(Array.from({ length: jobs }, (_, i) => new Promise<void>((resolve, reject) => {
    const child = fork(fileURLToPath(import.meta.url), [...process.argv.slice(2), "--worker=" + i]);
    child.on("message", row => {
      console.log(JSON.stringify(row));
      if (++n % 50 === 0) console.error(n, "runs", Math.round(process.uptime()), "s");
    });
    child.on("exit", code => code === 0 ? resolve() : reject(new Error("Worker failed " + i)));
  })));
  if (n !== count * speeds.length * modes.length) throw new Error("Missing runs");
} else {
  for (let seed = start + worker; seed < start + count; seed += jobs) for (const wpm of speeds) for (const mode of modes) {
    const casts = [0, 0, 0, 0];
    let missed = 0, gain = 0, overflow = 0, balance = 0, empty = 0, live = 0;
    let bossHp = -1, bossMax = 0;
    const noGuard = mode === "no-guard" || mode === "old-no-guard";
    const souls = mode === "old" || mode === "old-no-guard" ? undefined : 1;
    const run = runSurvival({ seed, wpm, declaredWpm, souls, wordChain: souls && chain === "1" ? 1 : undefined,
      auto: isSoulAuto(mode) ? mode : undefined,
      soulTrial: noGuard ? "no-guard" : mode === "random" ? "random" : "type",
      preset: "balanced", bot: "standard", skills,
      arena: "open", policy: mode === "idle" ? "no-type" : "stand", iceRain: "lotus", evenHits: 1, hitArea: 1 }, world => {
      const state = world.souls?.[0];
      if (state) balance = state.balance;
      if (world.phase === "boss" && world.tick % 30 === 0) {
        const boss = world.beasts.list.find(b => b.alive && b.boss);
        if (boss) { bossHp = boss.hp; bossMax = Math.max(bossMax, bossHp); }
      }
      if (isBanQuyetLive(world, 0)) {
        live++;
        if (state ? !state.bubbles.length : !world.words.live.some(w => w.kitSlot >= 0 && !w.jammed)) empty++;
      }
      let len = 0;
      for (const event of world.events.lastTick()) {
        if (event.type === "word-complete") len = event.text.length;
        if (event.type === "cast" && event.state === "resolved" && typeof event.slot === "number" && event.slot >= 2)
          casts[event.slot - 2]!++;
        if (event.type === "word-released" && !["done", "down", "phase"].includes(event.reason)) missed++;
        if (event.type === "soul-gain") gain += event.amount;
        if (event.type === "soul-word") {
          if (!SOULS.byLength[len]) throw new Error("Missing completion for " + event.wordId);
          overflow += SOULS.byLength[len]! - event.gain;
        }
      }
      return false;
    });
    if (noGuard && skills.some((id, i) => skillById(id).role === "guard" && casts[i]))
      throw new Error("Unexpected guard in " + mode + " seed " + seed);
    if (run.outcome === "timeout" || run.stats.movedTicks || (isSoulAuto(mode) && run.header.loadout.auto !== mode))
      throw new Error("Invalid stationary run " + [seed, wpm, mode].join("/"));
    if (declaredWpm !== undefined && run.header.seats[0]!.profile.e !== declaredWpm)
      throw new Error("Unexpected declared speed");
    process.send!({ seed, wpm, declaredWpm, mode, chain: run.header.wordChain ?? 0, hash: run.header.rulesHash, skills,
      outcome: run.outcome, ticks: run.endTick, live, empty, casts, missed, gain,
      overflow, balance, bossHp, bossMax, words: run.stats.words, keys: run.stats.keys, kills: run.stats.kills,
      auto: run.damage.auto, sword: run.damage.slot1, slots: run.damage.typedBySlot });
  }
}
