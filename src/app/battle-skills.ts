import { equippedSkills } from "../content/data/skill-registry";
import type { SkillId, World } from "../content/types";
import { cardValue } from "../sim/card-effects";

/** The skills any seat can cast now. */
export const wantedSkills = (world: World, preview = false): Set<SkillId> => {
  const out = new Set<SkillId>();
  for (const [index, player] of (world.seats ?? []).entries()) {
    for (const entry of equippedSkills(player.loadout)) if (entry !== undefined) out.add(entry.id);
    // Echo cards answer with a Cloudpiercer line, whatever the slots hold.
    if (player.loadout.skills !== undefined && (cardValue(world, "echo-thread", "echoDamagePm", index) || cardValue(world, "scholars-echo", "echoDamagePm", index))) out.add("nhat-tuyen-xuyen-van");
  }
  // Talismans cast the first set from any slot.
  if (world.talismans || !world.seats) for (const id of ["nhat-tuyen-xuyen-van", "lac-kiem-tran", "hoi-kiem-ho-than"] as const) if (world.talismans || id === "nhat-tuyen-xuyen-van") out.add(id);
  if (world.header?.testSkill && (preview || world.skills?.forge?.some(c => c.skill === world.header.testSkill))) out.add(world.header.testSkill);
  return out;
};
