/** Survival headcounts; the campaign plan and its analytic load filter stay untouched. */
import { BOSSES } from "../content/data/boss";
import { GENERALS } from "../content/data/beasts";
import { SURVIVAL } from "../content/rules";
import type { WaveGroupDef, World } from "../content/types";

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
