/** Run with tsx scripts/balance/bluestone.ts [battle numbers] [seed count]. JSON lines, no save or learning writes. */
import { pathToFileURL } from "node:url";
import { passLesson } from "../../src/app/pass-lesson";
import { admitNewSkills, defaultLoadout, skillSetOf } from "../../src/app/skill-loadout";
import { BATTLES } from "../../src/content/data/bluestone";
import { SIM } from "../../src/content/rules";
import { botParams } from "../../src/kit/balance/typist";
import { slotRole } from "./bot-skills";
import { mobileArrows, runSurvival } from "./survival-bot";

const skills = skillSetOf(admitNewSkills(defaultLoadout()));

export function playBattle(n: number, bot: "novice" | "standard" | "fast", seed: number, recordLog = false) {
  const lesson = passLesson(n);
  const run = runSurvival({
    battle: n, bot, seed, recordLog, arena: "open", preset: "balanced", policy: "mobile", path: "sword", skills, iceRain: "lotus",
    // Follow the seal with a strike. Save a prepared ultimate for a falling wolf.
    xd01: n !== 3 ? undefined : {
      choose(w, fallback) {
        if (fallback?.kind !== "seal" || !fallback.beast) return fallback;
        const target = w.beasts.list[fallback.beast.slot];
        if ((target?.posture?.value ?? 40) > 5) return fallback;
        const ready = w.words.live.filter(word => word.kitSlot >= 0 && !word.jammed && word.state === "ready");
        return ready.find(word => slotRole(w, 0, word.slot) === "attack") ?? ready.find(word => word.slot === 1) ?? fallback;
      },
      release: w => w.beasts.list.some(b => b.alive && b.elite && b.mode === "downed"),
      observe() {},
    },
    // Glance every 1.5 s, one half-second step when there is a warning.
    steer: (w, l) => w.tick % 90 === 0 && w.telegraphs.active.length ? mobileArrows(w, l) : 0,
  }, (w, l) => {
    lesson.observe(w.events.lastTick(), l, w.seats[0]!.loadout);
    return false;
  });
  return { run, lesson };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const trials = Number(process.argv[3] ?? 20);
  for (const [index, battle] of BATTLES.entries()) {
    const n = index + 1;
    if (process.argv[2] && !process.argv[2].includes(String(n))) continue;
    for (const bot of ["novice", "standard", "fast"] as const) {
      for (let seed = 1; seed <= trials; seed++) {
        const { run, lesson } = playBattle(n, bot, seed);
        console.log(JSON.stringify({ battle: n, name: battle.name, wpm: botParams(bot).wpm, seed, outcome: run.outcome,
          ticks: run.endTick, seconds: Math.round(run.endTick / SIM.tickHz), correct: lesson.count, hints: lesson.hints }));
      }
    }
  }
}
