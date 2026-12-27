/** What a bot reads of a slot: the role of the skill it holds, never the slot's number. Older loadouts give the old answers. */
import { skillIn } from "../../src/content/data/skill-registry";
import { SIM, SLOTS, SURVIVAL } from "../../src/content/rules";
import type { Loadout, PointU, SkillRole, SkillSet, SlotId, World } from "../../src/content/types";
import { slotWordRules } from "../../src/typing/skill-lanes";
import { areaVictims } from "../../src/sim/combat";
import { groundPoint } from "../../src/sim/skills";
import { canCastVanKiem } from "../../src/sim/van-kiem";

/** Role of the skill in `slot`; "stream" for ô 1, null for words outside the slots. */
export function slotRole(world: World, seat: number, slot: SlotId | null | undefined): SkillRole | "stream" | null {
  if (slot === null || slot === undefined) return null;
  return slot === 1 ? "stream" : skillIn(world.seats[seat]!.loadout, slot).role;
}

/** The slot holds a skill that puts a ward up (not the dash). */
export function wardSlot(world: World, seat: number, slot: SlotId | null | undefined): boolean {
  return slot !== null && slot !== undefined && slot !== 1 && skillIn(world.seats[seat]!.loadout, slot).def.effect.kind === "ward";
}

/** Attack skills from `first` up, one step per two slots: ô 2 first, ô 4 next, as the bots always did. */
export const attackRank = (slot: SlotId, first: number): number => first + (slot - 2) / 2;

/** This slot may bring a word nobody has met (the canon's ô 4; four-slot matches: the lane that is not folded and is "fresh"). */
export function bringsNew(loadout: Loadout, slot: SlotId | null): boolean {
  if (slot === null) return false;
  if (loadout.skills === undefined) return slot === 4 && !SLOTS[slot].folded;
  const rule = slotWordRules(loadout)[slot];
  return !rule.folded && rule.fresh;
}

/** A person presses Space when a target exists, rather than flooding rejected presses every tick. */
export function ultimateTarget(world: World, seat: number, origin: PointU, minFoes = 1): boolean {
  const slot = world.casts.prepared[seat]?.slot;
  if (typeof slot !== "number") return false;
  const { id, def: { effect } } = skillIn(world.seats[seat]!.loadout, slot);
  if (effect.kind === "van-kiem") {
    const near = areaVictims(world, origin.x, origin.z, effect.acquireMm * SIM.uPerMm);
    return canCastVanKiem(world, seat, origin) && (near.length >= minFoes || near.some((beast) => beast.boss));
  }
  if (id === "phi-kinh" && effect.kind === "forge") return areaVictims(world, origin.x, origin.z - effect.maxMm * SIM.uPerMm, effect.strikes[0]!.radiusMm * SIM.uPerMm).length >= minFoes;
  if (effect.kind === "forge" && effect.north) return areaVictims(world, origin.x, origin.z - effect.maxMm * SIM.uPerMm, Math.max(...effect.strikes.filter((blow) => blow.great).map((blow) => blow.radiusMm)) * SIM.uPerMm).length >= minFoes;
  // Starfall lands on a crowd within its reach of the hero.
  if (effect.kind === "forge") return areaVictims(world, origin.x, origin.z, Math.max(effect.maxMm, effect.strikes.at(-1)!.radiusMm) * SIM.uPerMm).length >= minFoes;
  if (effect.kind !== "ultimate") return false;
  const radius = effect.radiusMm * SIM.uPerMm;
  const point = groundPoint(world, null, origin, SURVIVAL.pushes.ultimate.clusterRangeMm * SIM.uPerMm, radius);
  return point !== null && areaVictims(world, point.x, point.z, radius).length > 0;
}

/** One name per set, for the keys and the filters of the gate reports; the four ids in slot order. */
export const setName = (skills: SkillSet): string => skills.join("+");
