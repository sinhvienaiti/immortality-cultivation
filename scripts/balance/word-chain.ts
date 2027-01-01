/** One shard per process. Use the same [first, last) indices for both arms. */
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { SIM } from "../../src/content/rules";
import { runSurvival } from "./survival-bot";

const [arm, start, end, speed, errorPct] = process.argv.slice(2);
const speeds = [20, 40, 60, 90];
const on = arm === "on";
if (!["on", "off"].includes(arm!) || !Number.isSafeInteger(Number(start)) || Number(start) < 0 ||
    !Number.isSafeInteger(Number(end)) || Number(end) <= Number(start) ||
    (speed !== undefined && !speeds.includes(Number(speed))) ||
    (errorPct !== undefined && ![2, 8].includes(Number(errorPct)))) {
  throw new Error("Expected on|off first last [wpm [errorPercent]]");
}
for (let i = Number(start); i < Number(end); i++) {
  const seed = 350001 + Math.floor(i / 8);
  const wpm = speeds[Math.floor(i / 2) % speeds.length]!;
  const error = i % 2 ? 80 : 20;
  if ((speed && wpm !== Number(speed)) || (errorPct && error !== Number(errorPct) * 10)) continue;
  let energy = 0, marks = 0, steady = 0, clock = 0, bonus = 0;
  const run = runSurvival({ seed, wpm, soulErrorPm: error, souls: 1, wordChain: on ? 1 : undefined,
    soulTrial: "type", preset: "balanced", bot: "standard", skills: DEFAULT_SKILLS, arena: "open",
    policy: "stand", iceRain: "lotus", evenHits: 1, hitArea: 1 }, world => {
    const s = world.souls![0]!;
    if (s.clock !== clock) {
      clock = s.clock;
      if (s.chain?.steady) steady++;
    }
    for (const e of world.events.lastTick()) {
      if (e.type === "soul-gain") energy += e.amount;
      if (e.type === "chain-milestone") marks++;
      if (e.type === "chain-milestone" || e.type === "rhythm-reward") bonus += e.gain;
    }
    return false;
  });
  if (run.outcome === "timeout" || run.stats.movedTicks || !run.stats.words || !!run.header.wordChain !== on ||
      run.header.seats[0]!.profile.e !== wpm || run.header.seats[0]!.profile.a !== 1000 - error) throw new Error("Invalid run " + i);
  console.log(JSON.stringify({ i, seed, wpm, error, arm, hash: run.header.rulesHash, win: Number(run.outcome === "victory"),
    energy, marks, seconds: steady / SIM.tickHz, bonus, words: run.stats.words, ticks: run.endTick }));
}
