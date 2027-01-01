import { equippedSkills } from "../content/data/skill-registry";
import { OPEN_FRONT_BOSS } from "../content/data/boss";
import { SURVIVAL } from "../content/rules";
import { planGoals } from "./goals";
import type { SaveV2 } from "./progress";
import { gallery, type Keepsake } from "./reward-catalog";
import { admitNewSkills, FOUR_SKILLS_LIVE, skillSetOf } from "./skill-loadout";
import { onBattleSaved } from "./reward-journal";
import { loadKey } from "./storage";

export function classicPlan(save: SaveV2) {
  const skills = FOUR_SKILLS_LIVE ? skillSetOf(admitNewSkills(loadKey("loadout").value)) : undefined;
  return planGoals(save.goals, Date.now(), {
    ward: equippedSkills({ skills, guard: "ward" }).some(entry => entry.def.effect.kind === "ward"),
    souls: true, picks: 5, shortWords: true, longWords: true, posture: true, numbered: true,
    mechanisms: SURVIVAL.escort.slots, talisman: false, boss: OPEN_FRONT_BOSS.boss,
  });
}

function priority(item: Keepsake) {
  if (item.id.startsWith("set-")) return 0;
  if (item.kind === "title") return 2;
  if (item.id.startsWith("A")) return 1;
  if (item.kind === "frame") return 3;
  return item.id === "practice" ? 5 : 4;
}

export function newRewards(before: SaveV2, after: SaveV2) {
  const owned = new Set(gallery(before).map(item => item.id));
  // The gallery spans modes. Only the matching receipt knows how this achievement was earned.
  const { goals, rewards } = after;
  const lines = goals && rewards?.match === goals.lastMatch ? rewards.lines : undefined;
  return gallery(after).filter(item => item.id !== "record" && !owned.has(item.id))
    .map(item => {
      const line = item.id.startsWith("A") && lines?.find(l => l.layer === "milestone" && l.code === item.id);
      return line && line.reason ? { ...item, reason: line.reason } : item;
    })
    .sort((a, b) => priority(a) - priority(b));
}

// A timed-out exit can reach the mode map while the write is still pending.
let writes = Promise.resolve();
export const progressReady = () => writes;
export function watchRewards(match: string, saving: Promise<boolean>) {
  // Results and replay writes can overlap. Diff only this match's committed change.
  let gifts: Keepsake[] = [];
  const stop = onBattleSaved(({ before, after }) => {
    if (after.rewards?.match === match) gifts = newRewards(before, after);
  });
  const items = saving.then(ok => ok ? gifts : []).catch(() => []).finally(stop);
  writes = Promise.all([writes, items]).then(() => undefined);
  return items;
}

export async function exitRewards(items: Promise<Keepsake[]>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([items, new Promise<Keepsake[]>(resolve => {
      timer = setTimeout(() => resolve([]), 1000);
    })]);
  } catch { return []; }
  finally { clearTimeout(timer); }
}
