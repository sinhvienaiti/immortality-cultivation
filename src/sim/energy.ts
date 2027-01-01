/**
 * Chân Nguyên and the slots that spend it (canon §6.6, D42; owner 22/12/2026:
 * any priority slot may hold an energy skill, two of them share the one bar).
 * A full bar opens the word of every energy slot; the first one finished is
 * ready for Space and the others give their words back, so one bar never pays
 * for two. Older loadouts have one energy skill, in ô 5, and play as before.
 */
import { PRIORITY_SLOTS, skillIn } from "../content/data/skill-registry";
import { CHAN_NGUYEN } from "../content/rules";
import type { SlotId, World } from "../content/types";
import { bellUntil } from "./wards";
import { dropLive, slotEntry } from "./words";

/** `slot` holds a skill paid with Chân Nguyên. */
export function isEnergySlot(world: World, seat: number, slot: SlotId | null): boolean {
  if (slot === null || slot === 1) return false;
  const loadout = world.seats[seat]?.loadout;
  return loadout === undefined ? slot === 5 : skillIn(loadout, slot).role === "energy";
}

export const energySlots = (world: World, seat: number): readonly SlotId[] => PRIORITY_SLOTS.filter((slot) => isEnergySlot(world, seat, slot));

/** The bar of `seat` is full. */
export const energyFull = (world: World, seat: number): boolean => (world.seats[seat]?.chanNguyenPm ?? 0) >= CHAN_NGUYEN.full * 1000;

/** The bar is full and no energy skill of the seat is ready yet. */
export const energyWordOpen = (world: World, seat: number, slot?: SlotId): boolean => energyFull(world, seat) && world.casts.prepared[seat] == null && (slot === undefined || slotBusyUntil(world, seat, slot) === 0);

/** The tick until which an energy slot waits for its own skill to end, whatever the bar holds: a Heaven Bell that still stands (wards.ts). 0: it does not wait. */
export function slotBusyUntil(world: World, seat: number, slot: SlotId | null): number {
  const until = slot === null ? 0 : bellUntil(world, seat), loadout = world.seats[seat]?.loadout;
  return until > 0 && loadout !== undefined && slot !== null && slot !== 1 && skillIn(loadout, slot).id === "chuong-ho-the" ? until : 0;
}

/**
 * `keepSlot`'s word is finished: the other energy slots drop theirs and wait
 * for the next full bar. Not words.ts releaseWord, which deals a word again at once.
 */
export function releaseOtherEnergy(world: World, seat: number, keepSlot: SlotId): void {
  for (const slot of energySlots(world, seat)) {
    if (slot === keepSlot) continue;
    const entry = slotEntry(world, seat, slot);
    if (entry === null || (entry.state !== "waiting" && entry.state !== "ready" && entry.state !== "typing")) continue;
    dropLive(world, entry, "replaced");
    entry.state = "cooldown";
    entry.until = -1;
    entry.next = -1;
    const wall = world.wall;
    if (wall.wordFirstMs !== undefined) wall.wordFirstMs[entry.index] = -1;
    if (wall.wordLastMs !== undefined) wall.wordLastMs[entry.index] = -1;
  }
}
