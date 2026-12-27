import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { runSurvival } from "./survival-bot";

const [version, lane] = process.argv.slice(2);
if (!["before","after"].includes(version!) || !["0","1"].includes(lane!)) throw Error("before|after 0|1");
const file = ".xg27-final-" + version + lane + ".jsonl";
const done = new Set(existsSync(file) ? readFileSync(file,"utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line).key) : []);
for (let seed = 1 + Number(lane); seed <= 200; seed += 2) {
  for (const card of ["normal","ember-ink","shatter-armor"] as const) for (const [wpm, bot] of [[20,"novice"], [35,"standard"], [60,"fast"]] as const) {
    const key = card + "-" + wpm + "-" + seed;
    if (done.has(key)) continue;
    let ready = card === "normal";
    const run = runSurvival({seed, bot, wpm, policy:"stand", arena:"open", skills:DEFAULT_SKILLS, preset:"balanced", iceRain:"lotus",
      ...(version === "after" ? { evenHits: 1 as const } : {})}, world => {
      if (!ready && world.cards) {
        // Supply a critical source so Shatter Armor can actually activate.
        if (card === "shatter-armor") world.cards.owned.push("severing-truth", card);
        if (card === "ember-ink") world.cards.owned.push(card);
        ready = true;
      }
      return false;
    });
    if (!ready) throw Error("missing cards " + key);
    if (run.header.seats[0]!.profile.e !== wpm) throw Error(key);
    appendFileSync(file, JSON.stringify({key, outcome:run.outcome, win: Number(run.outcome === "victory"), tick:run.endTick, peak:run.stats.maxLive,
      hash:run.header.rulesHash, last:run.checkpoints.at(-1)})+"\n");
  }
}
