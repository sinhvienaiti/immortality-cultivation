/**
 * Which skill a Cast plays, for skills.ts (what to resolve), cast.ts (the
 * `skill` of the `cast` event) and the reason of a refusal. Its own file so the
 * event code needs nothing of the resolver.
 */
import { skillIdOf, skillIn } from "../content/data/skill-registry";
import { SCHOOL_KIEM } from "../content/data/school-kiem";
import { TALISMANS } from "../content/data/talismans";
import { bellUntil } from "./wards";
import type { BaseSkillId, Cast, SkillDef, SkillId, World } from "../content/types";

/** The skill a slot Cast plays: the talisman's own, else what the slot holds. */
export function skillOfCast(world: World, cast: Pick<Cast, "seat" | "slot" | "talisman" | "gradeDamagePm" | "gradeSizePm">): SkillDef | null {
  if (typeof cast.slot !== "number") return null;
  if (cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined && cast.talisman && world.talismans) return SCHOOL_KIEM.find((def) => def.id === TALISMANS[cast.talisman!].skillId)!;
  return skillIn(world.seats[cast.seat]?.loadout ?? {}, cast.slot).def;
}

/** `cast.skill` of the events: absent for Ấn, Tẩy and the twin-pearl trial, which is no skill of the registry. */
export function castSkillId(world: World, cast: Cast): SkillId | BaseSkillId | undefined {
  const def = skillOfCast(world, cast);
  if (def === null || (def.effect.kind === "line" && world.skills.twinPearl !== undefined)) return undefined;
  return skillIdOf(def.id);
}

/** Why `resolveCast` refuses this Cast now when it is not a missing target (the reason of the `rejected` event), else null. */
export function castRefusal(world: World, cast: Cast): string | null {
  // One Myriad Swords a seat at a time (van-kiem.ts); the ready skill and the bar are kept.
  const def = skillOfCast(world, cast);
  if (def?.id === "chuong-ho-the" && bellUntil(world, cast.seat) > 0) return "busy";
  return def?.effect.kind === "van-kiem" && world.skills.vanKiem?.some((row) => row.seat === cast.seat) === true ? "busy" : null;
}
