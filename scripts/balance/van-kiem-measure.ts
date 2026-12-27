/**
 * Myriad Swords in real survival matches of the bots: who its swords aim at, what they find, where the great one lands, what a
 * cast deals. `tsx scripts/balance/van-kiem-measure.ts [seeds=4] [pm=1000,2000,3000,4000] [presets=balanced] [minFoes=1] [skill in ô 5=van-kiem]`.
 * Prints JSON; writes nothing. The damage sweep changes the numbers in memory only.
 */
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import type { Preset, SkillId, World } from "../../src/content/types";
import { within, mmToU } from "../../src/sim/fixed";
import { VAN_GREAT_K } from "../../src/sim/van-kiem";
import { runSurvival, type SurvivalOptions, type SurvivalRun } from "./survival-bot";

const EFFECT = VAN_KIEM.effect as { -readonly [K in keyof typeof VAN_KIEM.effect]: (typeof VAN_KIEM.effect)[K] };
const seeds = Number(process.argv[2] ?? 4), sweep = (process.argv[3] ?? "1000").split(",").map(Number), presets = (process.argv[4] ?? "balanced").split(",") as Preset[], minFoes = Number(process.argv[5] ?? 1);
/** Another energy skill in ô 5 gives only its share of the typed damage, to compare with. */
const skill = (process.argv[6] ?? "van-kiem") as SkillId;
const pct = (part: number, whole: number): number => (whole === 0 ? 0 : Math.round((1000 * part) / whole) / 10);
const median = (values: number[]): number => { const s = [...values].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };

interface Tally {
  casts: number; cancelled: number; aims: number[]; swords: number; swordEmpty: number; swordFoes: number; great: number; greatDefault: number; greatEmpty: number; greatFoes: number;
  /** A live boss at the great blow, and the great blow missing it. */
  boss: number; bossMissed: number; liveNear: number; perCast: number[]; bossPerCast: number[];
}

function play(options: SurvivalOptions): { run: SurvivalRun; tally: Tally } {
  const t: Tally = { casts: 0, cancelled: 0, aims: [0, 0, 0], swords: 0, swordEmpty: 0, swordFoes: 0, great: 0, greatDefault: 0, greatEmpty: 0, greatFoes: 0, boss: 0, bossMissed: 0, liveNear: 0, perCast: [], bossPerCast: [] };
  const damage = new Map<number, number>(), onBoss = new Map<number, number>();
  let current = -1;
  // stopWhen runs after every tick: the last tick's events are still readable there.
  const watch = (world: World): boolean => {
    for (const e of world.events.lastTick()) {
      if (e.type === "hit" && e.skill === "van-kiem") {
        damage.set(current, (damage.get(current) ?? 0) + e.amount);
        if (world.beasts.list[e.beast.slot]?.boss) onBoss.set(current, (onBoss.get(current) ?? 0) + e.amount);
      }
      if (e.type !== "skill-fx" || e.van === undefined) continue;
      const van = e.van;
      if (van.stage === "van-charge") {
        t.casts += 1; current = van.castId; damage.set(current, 0); onBoss.set(current, 0);
        const hero = world.heroes![0]!;
        t.liveNear += world.beasts.list.filter((b) => b.alive && within(b.x, b.z, hero.x, hero.z, mmToU(17_000))).length;
      } else if (van.stage === "van-pull") t.aims[world.skills.vanKiem!.find((c) => c.id === van.castId)!.swords[van.k]!.aim]! += 1;
      else if (van.stage === "van-merge") {
        const hero = world.heroes![0]!;
        if (Math.round(hero.x / 60) === van.x && Math.round((hero.z - mmToU(EFFECT.bigDefaultMm)) / 60) === van.z) t.greatDefault += 1;
      } else if (van.stage === "van-end" && van.cancelled) t.cancelled += 1;
      else if (van.stage === "van-impact" && van.k < VAN_GREAT_K) { t.swords += 1; t.swordFoes += e.count; if (e.count === 0) t.swordEmpty += 1; }
      else if (van.stage === "van-impact") {
        t.great += 1; t.greatFoes += e.count; if (e.count === 0) t.greatEmpty += 1;
        const boss = world.beasts.list.find((b) => b.alive && b.boss);
        if (boss) { t.boss += 1; if (!within(boss.x, boss.z, van.x * 60, van.z * 60, mmToU(EFFECT.bigRadiusMm))) t.bossMissed += 1; }
      }
    }
    return false;
  };
  const run = runSurvival(options, watch);
  t.perCast = [...damage.values()]; t.bossPerCast = [...onBoss.values()].filter((v) => v > 0);
  return { run, tally: t };
}

for (const preset of presets) for (const policy of ["stand", "mobile"] as const) for (const pm of sweep) {
  EFFECT.survivalDamagePm = pm;
  const rows = Array.from({ length: seeds }, (_, i) => play({ seed: i + 1, preset, bot: "standard", policy, arena: "open", skills: [DEFAULT_SKILLS[0], DEFAULT_SKILLS[1], DEFAULT_SKILLS[2], skill], ultimateFoes: minFoes }));
  const sum = (of: (t: Tally) => number): number => rows.reduce((n, r) => n + of(r.tally), 0);
  const typed = rows.reduce((n, r) => n + r.run.damage.typed, 0), slot5 = rows.reduce((n, r) => n + r.run.damage.typedBySlot[5]!, 0);
  const swords = sum((t) => t.swords), great = sum((t) => t.great), pulls = [0, 1, 2].map((i) => sum((t) => t.aims[i]!)), all = pulls.reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ skill, preset, policy, pm, minFoes, ultimates: rows.reduce((n, x) => n + x.run.stats.ultimates, 0) / seeds, wins: rows.filter((r) => r.run.outcome === "victory").length + "/" + seeds, castsPerMatch: sum((t) => t.casts) / seeds, cancelled: sum((t) => t.cancelled),
    aimPct: { zone: pct(pulls[0]!, all), nearest: pct(pulls[1]!, all), none: pct(pulls[2]!, all) }, swordEmptyPct: pct(sum((t) => t.swordEmpty), swords), foesPerSword: +(sum((t) => t.swordFoes) / swords).toFixed(2),
    greatDefaultPct: pct(sum((t) => t.greatDefault), great), greatEmptyPct: pct(sum((t) => t.greatEmpty), great), foesPerGreat: +(sum((t) => t.greatFoes) / great).toFixed(1),
    greatMissesBoss: sum((t) => t.bossMissed) + "/" + sum((t) => t.boss), liveNearAtCast: +(sum((t) => t.liveNear) / sum((t) => t.casts)).toFixed(1),
    medianHpPerCast: median(rows.flatMap((r) => r.tally.perCast)), medianHpOnBoss: median(rows.flatMap((r) => r.tally.bossPerCast)), slot5OfTypedPct: pct(slot5, typed) }));
}
