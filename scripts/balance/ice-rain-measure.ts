/**
 * Frost Lance on both of its schedules, in the bots' matches with the default four: wins, its share of the typed damage, what one cast
 * deals and how many blows find a foe. `tsx scripts/balance/ice-rain-measure.ts [seeds=20] [rains=older,lotus] [mode=survival|heart] [preset]`.
 * "older": the ticks of matches before 22/12/2026; "lotus": LOTUS_RAIN; "lotus-soft": the same with the older throws
 * (alone on the command line: it changes the table in memory before the sim reads it).
 * Prints JSON; writes nothing.
 */
import { LOTUS_RAIN, FROST_LANCE } from "../../src/content/data/frost-lance";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import type { World } from "../../src/content/types";

const seeds = Number(process.argv[2] ?? 20), rains = (process.argv[3] ?? "older,lotus").split(","), mode = process.argv[4] ?? "survival", preset = (process.argv[5] ?? "balanced") as "relax" | "balanced" | "challenge";
const round = (n: number): number => Math.round(n * 10) / 10;
const median = (values: number[]): number => { const s = [...values].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

if (rains.includes("lotus-soft")) {
  if (rains.length > 1) throw new Error("lotus-soft runs alone");
  const { pushLeadMm, pushRainMm } = FROST_LANCE.effect;
  Object.assign(LOTUS_RAIN, { pushLeadMm, pushRainMm: [pushRainMm, pushRainMm, pushRainMm] });
}
const { runM0a } = await import("./m0a-bot"), { runSurvival } = await import("./survival-bot");

for (const rain of rains) {
  const iceRain = rain === "older" ? {} : { iceRain: "lotus" as const };
  if (mode === "heart") {
    const runs = Array.from({ length: seeds }, (_, i) => runM0a({ seed: i + 1, preset, bot: "standard", pacing: true, skills: DEFAULT_SKILLS, ...iceRain }));
    console.log(JSON.stringify({ rain, mode, preset, wins: runs.filter((r) => r.outcome === "won").length + "/" + seeds, wave: round(mean(runs.map((r) => r.endWave))), hc8: runs.filter((r) => r.learning.repeats).length, learnOk: runs.filter((r) => r.learnOk).length }));
    continue;
  }
  const share: Record<string, number> = {}, perCast: number[] = [], rainCast: number[] = [], finishCast: number[] = [], found: number[] = [], bodies: number[] = [], boss: number[] = [];
  let wins = 0, typed = 0, waves = 0, casts = 0, cut = 0, kills = 0;
  const outcomes: string[] = [];
  for (let seed = 1; seed <= seeds; seed += 1) {
    const live = new Map<number, { rain: number; finish: number; boss: number; hit: Set<number>; bodies: Set<number> }>();
    const close = (id: number): void => { const c = live.get(id)!; perCast.push(c.rain + c.finish); rainCast.push(c.rain); finishCast.push(c.finish); found.push(c.hit.size); bodies.push(c.bodies.size); if (c.boss) boss.push(c.boss); live.delete(id); };
    const run = runSurvival({ seed, preset, bot: "standard", policy: "stand", arena: "open", skills: DEFAULT_SKILLS, ...iceRain }, (world: World) => {
      let last = 0;
      for (const e of world.events.lastTick()) {
        if (e.type === "hit" && e.skill !== undefined) { share[e.skill] = (share[e.skill] ?? 0) + e.amount; if (e.skill === "frost-lance") last = e.amount; if (e.skill === "frost-lance" && e.hpLeft <= 0) kills += 1; }
        const f = e.type === "skill-fx" ? e.frost : undefined;
        if (f?.stage === "frost-charge") { casts += 1; live.set(f.castId, { rain: 0, finish: 0, boss: 0, hit: new Set(), bodies: new Set() }); }
        else if (f?.stage === "frost-hit") {
          const c = live.get(f.castId)!; c.hit.add(f.k); c.bodies.add(f.beast.serial);
          if (f.k === 5) c.finish += last; else c.rain += last;
          if (world.beasts.list[f.beast.slot]?.boss) c.boss += last;
          last = 0;
        } else if (f?.stage === "frost-end") close(f.castId);
      }
      return false;
    });
    cut += live.size; typed += run.damage.typed; waves += run.endWave; outcomes.push((run.outcome === "victory" ? "V" : "D") + run.endWave);
    if (run.outcome === "victory") wins += 1;
  }
  console.log(JSON.stringify({ rain, mode, preset, wins: wins + "/" + seeds, wave: round(waves / seeds), sharePct: Object.fromEntries(Object.entries(share).map(([k, v]) => [k, round((100 * v) / typed)])),
    casts, cut, perCastMean: Math.round(mean(perCast)), perCastMedian: median(perCast), rainMean: Math.round(mean(rainCast)), finishMean: Math.round(mean(finishCast)), blowsThatHit: round(mean(found)), foes: round(mean(bodies)), bossMean: Math.round(mean(boss)), kills, outcomes: outcomes.join(" ") }));
}
