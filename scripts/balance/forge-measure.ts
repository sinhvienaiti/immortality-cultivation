/**
 * One skill at a time in the same loadout, real survival matches of the bots: how much each attack or energy skill gives next to the
 * ones that were there before. `tsx scripts/balance/forge-measure.ts [seeds=4] [preset=balanced] [ids=all] [damage per mille, forge skills only] [--evenHits] [--hitArea]`.
 * Mirror Selves is measured beside Bladefall, whose casts the selves copy: its row counts Bladefall's damage. Prints JSON lines; writes nothing.
 */
import { SKILL_REGISTRY, visibleSkills } from "../../src/content/data/skill-registry";
import type { Preset, SkillId, SkillSet, World } from "../../src/content/types";
import { runSurvival } from "./survival-bot";

const seeds = Number(process.argv[2] ?? 4), preset = (process.argv[3] ?? "balanced") as Preset, only = process.argv[4]?.split(","), pm = Number(process.argv[5] ?? 0);
const variants = {
  ...(process.argv.includes("--evenHits") ? { evenHits: 1 as const } : {}),
  ...(process.argv.includes("--hitArea") ? { hitArea: 1 as const } : {}),
};
// Explicit ids can measure a skill while its view is still hidden.
for (const entry of only ? SKILL_REGISTRY : visibleSkills()) {
  if (entry.role === "guard" || (only !== undefined && !only.includes(entry.id))) continue;
  const id = entry.id as SkillId;
  const set = (entry.role === "energy" ? ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", id] : [id, "hoi-kiem-ho-than", id === "frost-lance" ? "nguyet-nhan-lien-hoan" : id === "phan-than" ? "ngu-kiem-giang" : "frost-lance", "van-kiem"]) as unknown as SkillSet;
  if (pm > 0 && entry.def.effect.kind === "forge") (entry.def.effect as { survivalDamagePm: number }).survivalDamagePm = pm;
  const told: SkillId = id === "phan-than" ? "ngu-kiem-giang" : id;
  let casts = 0, dealt = 0, boss = 0, typed = 0, wins = 0, ticks = 0, words = 0;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const run = runSurvival({ ...variants, seed, preset, bot: "standard", policy: "stand", arena: "open", skills: set, iceRain: "lotus" }, (world: World) => {
      for (const e of world.events.lastTick()) {
        if (e.type === "cast" && e.state === "resolved" && typeof e.slot === "number" && e.slot > 1 && set[e.slot - 2] === told) casts += 1;
        else if (e.type === "skill-fx" && e.van?.stage === "van-charge" && id === "van-kiem") casts += 1;
        else if (e.type === "hit" && e.skill === told) { dealt += e.amount; if (world.beasts.list[e.beast.slot]?.boss) boss += e.amount; }
      }
      return false;
    });
    typed += run.damage.typed; ticks += run.endTick; words += run.stats.words; if (run.outcome === "victory") wins += 1;
  }
  console.log(JSON.stringify({ id, pm: pm || undefined, role: entry.role, wins: wins + "/" + seeds, casts: casts / seeds, perCast: Math.round(dealt / Math.max(1, casts)), bossPerCast: Math.round(boss / Math.max(1, casts)), sharePct: Math.round((1000 * dealt) / typed) / 10, typedPerMin: Math.round(typed / (ticks / 3600)), minutes: +(ticks / 3600 / seeds).toFixed(1), words: Math.round(words / seeds) }));
}
