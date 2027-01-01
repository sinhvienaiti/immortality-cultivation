// Source: games/dragon-hold/src/sim/shop.ts @06cd4e6 (adapted: wallets per seat, the 6 mechanism slots of canon §8.3 by kind, đan phù into 2 slots × 3; the same-break refund counts what was paid in that break)
/**
 * The shop (canon §8.3, §12.3, §14.3): in prep and breaks only — place a
 * mechanism on an empty slot of its kind (strip: Kiếm Thung; post: Lôi Phù
 * Trụ, Phong Ấn Võng), upgrade it (level 2: 70 % of the base price, level 3:
 * 100 %), sell it (70 % back; what was paid in this same break comes back
 * 100 %), buy đan phù (into a slot holding the same kind with room, else an
 * empty slot; 2 slots × 3). Fixed stock unless the replay opts into shop=2 (shop-ranks.ts). Every refusal emits `rejected` with a reason.
 * Owner: Lane 4.
 */
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { CONSUMABLES, MECHANISMS, SURVIVAL, matchMode } from "../content/rules";
import type { MechSlotState, ShopState, SimCommand, SimCommandType, World, WorldInit } from "../content/types";
import { earn, payCardInterest, spend } from "./economy";
import { cardParam } from "./card-effects";
import { emit } from "./events";
import { mulDiv, uToM } from "./fixed";
import { cardShopPrice, createStalls, refreshStalls, stockPrice, takeStock, validOffer, upgradePrice } from "./shop-ranks";
export { cardShopPrice, upgradePrice } from "./shop-ranks";
import { slotPoint } from "./mechanisms";

export function createShopState(init: WorldInit): ShopState {
  return init.header.shop === 2 ? { breakId: 0, stalls: createStalls(init) } : { breakId: 0 };
}

/** The full shop is open in prep and breaks (canon §14.3). */
export const shopOpen = (world: World): boolean => world.phase === "prep" || world.phase === "break";

function reject(world: World, command: SimCommandType, reason: string): void {
  emit(world, { type: "rejected", command, reason });
}

/** Formation Gift never books a payment or changes the mechanism's firing clock. */
export function grantFormationGift(world: World, seat: number): void {
  const built = world.mechanisms.slots.filter((slot) => slot.mech !== null && (slot.owner === undefined || slot.owner === seat));
  if (built.length === 0) {
    earn(world, seat, cardParam(world, "formation-gift", "noMechanismLinhSa", seat), "card");
    return;
  }
  const slot = built.filter((item) => item.level <= MECHANISMS.upgrades.length)
    .sort((a, b) => a.level - b.level || a.index - b.index)[0];
  if (!slot || slot.mech === null) return;
  slot.level += 1;
  mechEvent(world, slot, "upgraded", slot.mech);
}

/** What selling gives back now: 70 % of what was paid, 100 % of what was paid in this same break (canon §8.3). */
export function sellRefund(world: World, slot: MechSlotState): number {
  if (slot.mech === null || slot.paid === 0) return 0;
  const same = slot.breakId === world.shop.breakId ? slot.paidInBreak : 0;
  return mulDiv(slot.paid - same, MECHANISMS.refundPct, 100) + mulDiv(same, MECHANISMS.refundSameBreakPct, 100);
}

function mechEvent(world: World, slot: MechSlotState, stage: "built" | "upgraded" | "sold", mech: NonNullable<MechSlotState["mech"]>): void {
  const at = slotPoint(world, slot.index);
  emit(world, { type: "mechanism", stage, slot: slot.index, mech, level: slot.level, x: uToM(at.x), z: uToM(at.z) });
}

/** Books a payment into the slot's break (a new break starts its same-break amount from 0). */
function bookPaid(world: World, slot: MechSlotState, amount: number): void {
  if (slot.breakId !== world.shop.breakId) {
    slot.breakId = world.shop.breakId;
    slot.paidInBreak = 0;
  }
  slot.paid += amount;
  slot.paidInBreak += amount;
}

export function buy(world: World, command: Extract<SimCommand, { type: "buy" }>): void {
  if (!shopOpen(world)) return reject(world, "buy", "phase");
  const def = CONSUMABLE_DEFS[command.item];
  const seat = world.consumables.seats[command.seat];
  if (def === undefined || seat === undefined || !validOffer(world, command.seat, command.item, command.offer)) return reject(world, "buy", "item");
  // The slot already holding this kind with room, else the first empty one.
  let slot = seat.slots.find((item) => item.item === command.item && item.count < CONSUMABLES.stack);
  if (slot === undefined && seat.slots.some((item) => item.item === command.item)) return reject(world, "buy", "full");
  slot ??= seat.slots.find((item) => item.item === null || item.count <= 0);
  if (slot === undefined) return reject(world, "buy", "full");
  const price = stockPrice(world, command.seat, command.item, command.offer);
  if (!spend(world, command.seat, price, "buy")) return reject(world, "buy", "linh-sa");
  slot.item = command.item;
  if (world.shop.stalls) {
    const rank = takeStock(world, command.seat, command.item, command.offer);
    (slot.ranks ??= []).push(rank);
    if (price === 0) emit(world, {type:"shop-free", seat:command.seat, item:command.item, rank});
  }
  slot.count += 1;
}

export function place(world: World, command: Extract<SimCommand, { type: "place" }>): void {
  if (!shopOpen(world)) return reject(world, "place", "phase");
  const survival = matchMode(world.header) === "survival";
  if (survival && (command.slot < 0 || command.slot >= SURVIVAL.escort.slots)) return reject(world, "place", "slot");
  const slot = world.mechanisms.slots.find((item) => item.index === command.slot);
  const kind = world.stage.field.mechSlots.find((item) => item.index === command.slot)?.kind;
  const def = MECHANISM_DEFS[command.mech];
  if (slot === undefined || (!survival && kind === undefined) || def === undefined) return reject(world, "place", "slot");
  if (slot.mech !== null) return reject(world, "place", "taken");
  if (!survival && def.slotKind !== kind) return reject(world, "place", "kind");
  if (!validOffer(world, command.seat, command.mech, command.offer)) return reject(world,"place","item");
  const price = stockPrice(world, command.seat, command.mech, command.offer);
  if (!spend(world, command.seat, price, "build")) return reject(world, "place", "linh-sa");
  if (world.shop.stalls) {
    slot.rank = takeStock(world, command.seat, command.mech, command.offer);
    slot.owner = command.seat;
  }
  slot.mech = command.mech;
  slot.level = 1;
  slot.paid = 0;
  slot.breakId = -1;
  bookPaid(world, slot, price);
  slot.nextFire = world.tick;
  mechEvent(world, slot, "built", command.mech);
}

export function upgrade(world: World, command: Extract<SimCommand, { type: "upgrade" }>): void {
  if (!shopOpen(world)) return reject(world, "upgrade", "phase");
  const slot = world.mechanisms.slots.find((item) => item.index === command.slot);
  if (slot === undefined || slot.mech === null) return reject(world, "upgrade", "empty");
  if (slot.owner !== undefined && slot.owner !== command.seat) return reject(world, "upgrade", "owner");
  const price = cardShopPrice(world, command.seat, upgradePrice(slot));
  if (price <= 0) return reject(world, "upgrade", "max");
  if (!spend(world, command.seat, price, "upgrade")) return reject(world, "upgrade", "linh-sa");
  slot.level += 1;
  bookPaid(world, slot, price);
  mechEvent(world, slot, "upgraded", slot.mech);
}

export function sell(world: World, command: Extract<SimCommand, { type: "sell" }>): void {
  if (!shopOpen(world)) return reject(world, "sell", "phase");
  const slot = world.mechanisms.slots.find((item) => item.index === command.slot);
  if (slot === undefined || slot.mech === null) return reject(world, "sell", "empty");
  if (slot.owner !== undefined && slot.owner !== command.seat) return reject(world, "sell", "owner");
  const mech = slot.mech;
  const refund = sellRefund(world, slot);
  slot.mech = null;
  slot.level = 0;
  slot.paid = 0;
  slot.paidInBreak = 0;
  slot.breakId = -1;
  slot.nextFire = 0;
  earn(world, command.seat, refund, "sell");
  mechEvent(world, slot, "sold", mech);
  if (world.shop.stalls) { delete slot.rank; delete slot.owner; }
}

/** waves.ts calls this when a break starts: the break number (same-break refunds, Thẻ Ôn's 3 a break). */
export function onBreakStart(world: World): void {
  world.shop.breakId += 1;
  payCardInterest(world);
  refreshStalls(world);
}
