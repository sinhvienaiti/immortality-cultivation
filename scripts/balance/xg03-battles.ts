/** Dry-run battle sample. Reuse actual mistakes as the trial corpus. */
import { fork } from "node:child_process";
import { writeFileSync } from "node:fs";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { runSurvival } from "./survival-bot";

const profiles = ["novice", "standard", "fast"] as const;
const [out, jobs, lane] = process.argv.slice(2);
if (!out || jobs !== "--jobs=2") throw Error("Expected output directory and --jobs=2");
if (!lane) {
  for (const id of ["1", "2"]) {
    const child = fork(process.argv[1]!, [out, jobs, id]);
    child.once("exit", code => { if (code !== 0) process.exitCode = 1; });
  }
} else {
  for (const bot of profiles) {
    const rows = [];
    for (let seed = Number(lane); seed <= 24; seed += 2) {
      const missed = new Set<string>();
      let boss = false;
      const run = runSurvival({ seed, bot, policy: "mobile", preset: "balanced", arena: "open",
        skills: DEFAULT_SKILLS, iceRain: "lotus" }, w => {
        for (const e of w.events.lastTick()) {
          if (e.type === "word-complete" && e.errors) missed.add(e.text);
        }
        boss ||= !!w.boss.defeated;
        return false;
      });
      rows.push({ seed, waves: run.endedThrough, outcome: run.outcome, boss: boss || run.outcome === "victory",
        rules: run.header.rulesHash, missed: [...missed] });
    }
    writeFileSync(out + "/" + bot + "-" + lane + ".json", JSON.stringify(rows, null, 2) + "\n");
    console.log(bot, lane, rows.map(r => r.boss ? "V" : r.waves).join(" "));
  }
}
