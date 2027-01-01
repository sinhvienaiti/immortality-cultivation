/**
 * Every set of four a player can pick, in real survival matches of the bots (skills3-ingame P7): no error, every skill of the set
 * cast, and the share of the typed damage each one gave. `tsx scripts/balance/skill-sets.ts [seeds=3] [preset=balanced] [--heart]`;
 * `--heart` adds the Heart bot, for HC8 (each new word met three times, 45 s apart, before wave 4). Prints JSON lines; writes nothing.
 */
import { visibleSkills } from "../../src/content/data/skill-registry";
import type { SkillId, SkillSet, World } from "../../src/content/types";
import { runSurvival } from "./survival-bot";
import { runM0a } from "./m0a-bot";

/** All sets of four, in registry order: C(7, 4) = 35 with Radiant Step hidden. */
export function everySet(ids: readonly SkillId[] = visibleSkills().map((s) => s.id)): SkillSet[] {
  const out: SkillSet[] = [];
  for (let a = 0; a < ids.length; a += 1) for (let b = a + 1; b < ids.length; b += 1) for (let c = b + 1; c < ids.length; c += 1) for (let d = c + 1; d < ids.length; d += 1) out.push([ids[a]!, ids[b]!, ids[c]!, ids[d]!]);
  return out;
}

if (process.argv[1]?.endsWith("skill-sets.ts")) {
  const seeds = Number(process.argv[2] ?? 3), preset = (process.argv[3] ?? "balanced") as "relax" | "balanced" | "challenge", heart = process.argv.includes("--heart");
  const total = { sets: 0, matches: 0, wins: 0, errors: 0, uncast: 0, heart: 0, heartWins: 0, hc8: 0, learnOk: 0 };
  for (const skills of everySet()) {
    const cast = new Map<string, number>(), share = new Map<string, number>(), rejected = new Map<string, number>(), row: Record<string, unknown> = { skills };
    let wins = 0, typed = 0, hc8 = 0, learnOk = 0, heartWins = 0;
    const errors: string[] = [];
    for (let seed = 1; seed <= seeds; seed += 1) {
      try {
        const run = runSurvival({ seed, preset, bot: "standard", policy: "stand", arena: "open", skills, iceRain: "lotus" }, (world: World) => {
          for (const e of world.events.lastTick()) {
            // Myriad Swords has no resolved cast event: its charge is the cast.
            if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number" && e.slot > 1) cast.set(skills[e.slot - 2]!, (cast.get(skills[e.slot - 2]!) ?? 0) + 1);
            else if (e.type === "skill-fx" && e.van?.stage === "van-charge") cast.set("van-kiem", (cast.get("van-kiem") ?? 0) + 1);
            else if (e.type === "hit" && e.skill !== undefined) share.set(e.skill, (share.get(e.skill) ?? 0) + e.amount);
          }
          return false;
        });
        if (run.outcome === "victory") wins += 1; if (run.outcome === "timeout") errors.push("seed " + seed + ": timeout");
        typed += run.damage.typed;
        for (const [k, n] of Object.entries(run.stats.rejected)) rejected.set(k, (rejected.get(k) ?? 0) + n);
        if (heart) {
          const h = runM0a({ seed, preset, bot: "standard", pacing: true, skills, iceRain: "lotus" });
          if (h.learning.repeats) hc8 += 1; if (h.learnOk) learnOk += 1; if (h.outcome === "won") heartWins += 1;
          if (h.learning.problems.length || h.castMismatchTicks || h.duplicateActions || h.outcome === "quit") errors.push("heart seed " + seed + ": " + JSON.stringify([h.learning.problems, h.castMismatchTicks, h.duplicateActions, h.outcome]));
          (row.heartRuns ??= [] as unknown[]) && (row.heartRuns as unknown[]).push([h.outcome, h.endWave, h.learning.newWords, h.learning.unsafe, h.learning.tier2Ticks, h.learning.maxLive, h.learning.met]);
        }
      } catch (error) { errors.push("seed " + seed + ": " + String((error as Error).stack ?? error)); }
    }
    const uncast = skills.filter((id) => !cast.get(id));
    Object.assign(row, { wins: wins + "/" + seeds, casts: Object.fromEntries(cast), sharePct: Object.fromEntries([...share].map(([k, v]) => [k, Math.round((1000 * v) / Math.max(1, typed)) / 10])), rejected: Object.fromEntries(rejected), ...(heart ? { hc8: hc8 + "/" + seeds, learnOk: learnOk + "/" + seeds, heartWins: heartWins + "/" + seeds } : {}), uncast, errors });
    total.sets += 1; total.matches += seeds; total.wins += wins; total.errors += errors.length; total.uncast += uncast.length; if (heart) { total.heart += seeds; total.heartWins += heartWins; total.hc8 += hc8; total.learnOk += learnOk; }
    console.log(JSON.stringify(row));
  }
  console.log(JSON.stringify({ total }));
}
