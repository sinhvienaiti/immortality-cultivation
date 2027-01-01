/** Static survival-card queries; no state or RNG changes. */
import { cardDefsFor } from "../content/data/talisman-cards";
import { CARDS_RULES, matchMode } from "../content/rules";
import type { BeastState, CardId, CardWordEffect, HitSource, World } from "../content/types";

/** C2's offers belong to seat 0. Never leak modifiers into heart or another seat. */
export function cardStacks(world: World, id: CardId, seat = 0): number {
  if (seat !== 0 || matchMode(world.header) !== "survival") return 0;
  let count = 0;
  for (const owned of world.cards?.owned ?? []) if (owned === id) count += 1;
  return Math.min(count, cardDefsFor(world)[id]?.max ?? 0);
}

export function cardParam(world: World, id: CardId, key: string, seat = 0): number {
  return cardStacks(world, id, seat) * (cardDefsFor(world)[id]?.params[key] ?? 0);
}

/** A limit/override is selected once, rather than multiplied by stacks. */
export function cardValue(world: World, id: CardId, key: string, seat = 0): number {
  return cardStacks(world, id, seat) > 0 ? cardDefsFor(world)[id]?.params[key] ?? 0 : 0;
}

/** The card part has its own +40% ceiling, before the canon's combined ceiling. */
export function cardDamagePm(world: World, seat: number, source: HitSource, word?: CardWordEffect, beast?: BeastState): number {
  const sword = source === "slot1" && world.souls && word;
  if (!sword && source !== "slot2" && source !== "slot4" && source !== "slot5") return 0;
  if (world.talismans && source === "slot5") return 0;
  const id = sword ? undefined : world.talismans
    ? source === "slot2" ? "piercing-thread" : world.seats[seat]?.loadout.slot4 === "nguyet-nhan-lien-hoan" ? "tide-crescent" : "heaven-seal"
    : source === "slot2" ? "piercing-thread" : source === "slot4" ? "tide-crescent" : "heaven-seal";
  let mechanisms = 0;
  for (const slot of world.mechanisms.slots) if (slot.mech !== null) mechanisms += 1;
  const resonance = Math.min(cardParam(world, "array-resonance", "damageMaxPm", seat),
    mechanisms * cardParam(world, "array-resonance", "damagePerMechanismPm", seat));
  return Math.min(CARDS_RULES.damageBonusMaxPm, (id ? cardParam(world, id, "damageBonusPm", seat) : 0)
    + resonance + cardParam(world, "glass-meridian", "damageBonusPm", seat) + (word?.bonusPm ?? 0)
    + (beast && beast.hp * 1000 < beast.hpMax * cardValue(world, "cull-the-weak", "targetBelowHpPm", seat)
      ? cardParam(world, "cull-the-weak", "damageBonusPm", seat) : 0));
}
