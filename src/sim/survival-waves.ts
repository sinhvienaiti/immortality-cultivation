/** Survival headcounts; the campaign plan and its analytic load filter stay untouched. */
import { BOSSES } from "../content/data/boss";
import { BEASTS, GENERALS } from "../content/data/beasts";
import { SURVIVAL, matchMode } from "../content/rules";
import type { BeastState, WaveGroupDef, World } from "../content/types";

export function survivalWaveGroups(world: World, wave: number): readonly WaveGroupDef[] {
  const def = world.stage.waves[wave - 1]!;
  // Custom scenarios retain their authored groups; this table owns the six M0a survival waves.
  const target = world.arena === "open" && world.stage.waves.length === 6 && def.id === `m0a-w${wave}` ? SURVIVAL.waveCounts[wave - 1] : undefined;
  if (target === undefined) return def.groups;
  const generalAdds = def.groups.reduce((sum, g) => {
    const howl = g.general ? GENERALS["lang-dau-dan"].howl : null;
    return sum + (howl ? howl.count * howl.perWave * g.count : 0);
  }, 0);
  // The open-front reserve stays fixed when a probe swaps only the final boss.
  const boss = wave === world.waves.total && world.stage.boss ? BOSSES["tuong-lieu"] : null;
  const bossAdds = boss ? 1 + boss.summon.reduce((sum, g) => sum + g.count, 0) * SURVIVAL.bossSummonCalls : 0;
  const budget = Math.max(0, target - generalAdds - bossAdds);
  const total = def.groups.reduce((sum, g) => sum + g.count, 0);
  const counts: number[] = def.groups.map(g => g.general || g.elite ? 1 : 0);
  let left = budget - counts.reduce((sum, n) => sum + n, 0);
  // Largest deficit first, stable ties by source order. A cluster is always seven beasts.
  while (left > 0) {
    let best = -1, score = -1_000_000;
    for (let i = 0; i < def.groups.length; i++) {
      const g = def.groups[i]!, unit = g.cluster ? 7 : 1;
      if (unit > left || counts[i]! + unit > g.count) continue;
      const deficit = budget * g.count - counts[i]! * total;
      if (deficit > score) { best = i; score = deficit; }
    }
    if (best < 0) break;
    const unit = def.groups[best]!.cluster ? 7 : 1;
    counts[best]! += unit; left -= unit;
  }
  return def.groups.flatMap((g, i) => counts[i]! > 0 ? [{ ...g, count: counts[i]! }] : []);
}

/** Cleanup calls once per dead summoner; spent calls never become replacement beasts. */
export function unusedSummonGroups(world: World, beast: BeastState): readonly WaveGroupDef[] {
  if (matchMode(world.header) !== "survival" || world.arena !== "open" || beast.summoned) return [];
  const wave = beast.tier === "boss" ? world.waves.total : beast.wave;
  const def = world.stage.waves[wave - 1];
  if (world.stage.waves.length !== 6 || def?.id !== `m0a-w${wave}`) return [];
  let budget = 0;
  if (beast.tier === "general" && beast.species === "lang-dau-dan") {
    const howl = GENERALS["lang-dau-dan"].howl;
    budget = Math.max(0, howl.perWave - beast.howls) * howl.count;
  } else if (beast.tier === "boss" && beast.species === world.stage.boss && world.waves.bossStarted) {
    const boss = BOSSES[world.stage.boss];
    const callWeight = boss.summon.reduce((sum, g) => sum + BEASTS[g.species].w100 * g.count, 0);
    const calls = callWeight > 0 ? Math.floor(world.boss.summonedW100 / callWeight) : 0;
    // Match survivalWaveGroups' fixed open-front reserve even when a probe swaps the boss.
    budget = Math.max(0, SURVIVAL.bossSummonCalls - calls) * BOSSES["tuong-lieu"].summon.reduce((sum, g) => sum + g.count, 0);
  }
  if (budget === 0) return [];
  const ordinary = def.groups.filter(g => !g.general);
  const total = ordinary.reduce((sum, g) => sum + g.count, 0);
  const counts = ordinary.map(() => 0);
  let left = budget;
  while (left > 0) {
    let best = -1, score = -1_000_000;
    for (let i = 0; i < ordinary.length; i++) {
      const g = ordinary[i]!, unit = g.cluster ? 7 : 1;
      if (unit > left) continue;
      const deficit = budget * g.count - counts[i]! * total;
      if (deficit > score) { best = i; score = deficit; }
    }
    if (best < 0) break;
    const unit = ordinary[best]!.cluster ? 7 : 1;
    counts[best]! += unit; left -= unit;
  }
  // Small groups retain the existing gate cadence; elites become ordinary beasts.
  return ordinary.flatMap((g, i) => {
    const unit = g.cluster ? 7 : 1;
    return Array.from({ length: counts[i]! / unit }, () => ({
      atMs: 0, gate: g.gate, species: g.species, count: unit, ...(g.cluster ? { cluster: true } : {}),
    }));
  });
}
