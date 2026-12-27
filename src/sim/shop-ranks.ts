/** Optional §14.3 / D45 variant. Six stable cursors, independent seat draws. */
import { SHOP_ITEMS } from "../content/data/economy";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { RANKS, SHOP_V2 as RULE, STOCK, type StockCommand, type StockId, type Stall, type Rank } from "../content/data/shop-ranks";
import { MECHANISMS, CONSUMABLES, SURVIVAL, matchMode } from "../content/rules";
import type { MechSlotState, ConsumableId, MechanismId, World, WorldInit } from "../content/types";
import { createRng } from "../kit/platform/rng";
import { cardParam } from "./card-effects";
import { spend } from "./economy";
import { emit } from "./events";
import { mulDiv } from "./fixed";

export function isEscort(id: StockId): id is MechanismId {
  return Object.hasOwn(MECHANISM_DEFS, id);
}

function draw(seed: number, seat: number, rest: number, rolls: number, variable: boolean, prior?: Stall, keepWard = false): Stall {
  const rng = createRng((seed ^ RULE.salt ^ (seat << 24) ^ (rest << 8) ^ (rolls << 16)) >>> 0).loot;
  const [common, rare] = RULE.thresholds[Math.min(rest, RULE.thresholds.length - 1)]!;
  const ids = [...SHOP_ITEMS];
  const locked = prior?.held ? prior.heldOffer ?? ids.indexOf(prior.held) : -1;
  const ranks = ids.map((_, i): Rank => {
    const n = rng.int(0, 99);
    return i === locked ? prior!.ranks[i]! : n < common ? "Common" : n < rare ? "Rare" : "Epic";
  });
  if (variable) {
    // Keep the three tabs, healing and both attack options. Only one replacement.
    const choice = rng.int(0, 2);
    if (locked >= 0 && prior!.held !== ids[locked]) ids[locked] = prior!.held!;
    else if (choice === 1 && locked !== 2) ids[2] = "kiem-thung";
    else if (choice === 2 && locked !== 4 && !keepWard) ids[4] = "loi-hoa-phu";
    // The last two offers can swap when only the ward stack has room.
    // Holding that displaced ward must not remove the attacking talisman.
    if (ids[5] === "kim-than-phu") ids[4] = "loi-hoa-phu";
    else if (keepWard && ids[4] !== "kim-than-phu") ids[5] = "kim-than-phu";
    for (const [i,j] of [[0,2],[4,5]] as const) {
      if (ids[i] !== ids[j] || ranks[i] !== ranks[j]) continue;
      ranks[locked === j ? i : j] = ranks[i] === "Common" ? "Rare" : "Common";
    }
  }
  if (prior && ranks.every((r, i) => r === prior.ranks[i] && ids[i] === (prior.ids ?? SHOP_ITEMS)[i])) {
    const free = ids.map((_,i)=>i).filter(i=>i!==locked && ids.indexOf(ids[i]!)===ids.lastIndexOf(ids[i]!));
    const i = free[rng.int(0, free.length - 1)]!;
    ranks[i] = ranks[i] === "Common" ? "Rare" : "Common";
  }
  return { ...(variable ? { ids } : {}), ranks, rolls, held: rolls ? prior?.held ?? null : null,
    ...(variable && rolls && locked >= 0 ? { heldOffer: locked } : {}), bargain: null };
}

export function createStalls(init: WorldInit): Stall[] {
  return Array.from({ length: init.seats }, (_, seat) => draw(init.seed, seat, 0, 0, init.header.stock === 2));
}

export function upgradePrice(slot: MechSlotState): number {
  if (!slot.mech) return 0;
  const level = slot.level - 1;
  const pct = slot.rank ? RULE.upgradePct[level] : MECHANISMS.upgrades[level]?.pricePct;
  return pct === undefined ? 0 : mulDiv(MECHANISM_DEFS[slot.mech].price, pct, 100);
}

export function validOffer(world: World, seat: number, id: StockId, offer?: number): boolean {
  const ids = world.shop.stalls?.[seat]?.ids;
  return ids ? offer !== undefined && Number.isInteger(offer) && ids[offer] === id : offer === undefined;
}

export function cardShopPrice(world: World, seat: number, price: number): number {
  return mulDiv(price, 1000 - cardParam(world, "merchants-seal", "shopDiscountPm", seat), 1000);
}

export function stockRank(world: World, seat: number, id: StockId, offer?: number): Rank {
  return world.shop.stalls?.[seat]?.ranks[offer ?? SHOP_ITEMS.indexOf(id)] ?? "Common";
}

export function rankPrice(world: World, seat: number, id: StockId, rank: Rank): number {
  const base = (isEscort(id) ? MECHANISM_DEFS[id] : CONSUMABLE_DEFS[id]).price;
  return cardShopPrice(world, seat, mulDiv(base, RULE.pricePct[RANKS.indexOf(rank)]!, 100));
}

export function stockPrice(world: World, seat: number, id: StockId, offer?: number): number {
  const bargain = world.shop.stalls?.[seat]?.bargain;
  const price = rankPrice(world, seat, id, stockRank(world, seat, id, offer));
  return bargain?.id === id && bargain.offer === offer ? Math.min(price, bargain.price) : price;
}

function fits(world: World, seat: number, id: ConsumableId): boolean {
  const slots = world.consumables.seats[seat]!.slots;
  const stack = slots.find(s => s.item === id);
  return stack ? stack.count < CONSUMABLES.stack : slots.some(s => !s.item || !s.count);
}

export function placement(world: World, id: MechanismId): number {
  const survival = matchMode(world.header) === "survival";
  return world.mechanisms.slots.find(s => !s.mech && (survival ? s.index < SURVIVAL.escort.slots :
    world.stage.field.mechSlots.some(t => t.index === s.index && t.kind === MECHANISM_DEFS[id].slotKind)))?.index ?? -1;
}

export function stockModel(world: World, seat: number) {
  const stall = world.shop.stalls?.[seat];
  const balance = world.economy.wallets[seat]!.linhSa;
  const items = (stall?.ids ?? SHOP_ITEMS).map((id, i) => {
    const offer = stall?.ids ? i : undefined;
    const def = isEscort(id) ? MECHANISM_DEFS[id] : CONSUMABLE_DEFS[id];
    const rank = stockRank(world, seat, id, offer);
    const price = stockPrice(world, seat, id, offer);
    const { category, effects } = STOCK[id];
    const full = isEscort(id) ? placement(world, id) < 0 : !fits(world, seat, id);
    const state = {
      full, short: Math.max(0, price - balance), held: stall?.held === id && stall.heldOffer === offer,
      owned: isEscort(id) ? world.mechanisms.slots.filter(s => s.mech === id && (s.owner === undefined || s.owner === seat)).length :
        world.consumables.seats[seat]!.slots.find(s => s.item === id)?.count ?? 0,
      available: !full && price <= balance && !world.cardOffer && (world.phase === "prep" || world.phase === "break"),
    };
    return { ...(offer === undefined ? {} : { offer }), id, name: def.name, category, rank, effect: effects[RANKS.indexOf(rank)]!, price, state };
  });
  return { items, message: stall?.message, word: RULE.word, fee: stall ? RULE.fees[stall.rolls] ?? null : null, limit: RULE.fees.length };
}

// Once at deal time, never after spending. Only non-resellable stock can be marked down.
function refresh(world: World, seat: number, rolls: number): void {
  const stalls = world.shop.stalls!;
  const onlyWard = !rolls && fits(world,seat,"kim-than-phu") && !fits(world,seat,"hoi-xuan-dan") && !fits(world,seat,"loi-hoa-phu");
  const stall = draw(world.seed, seat, world.shop.breakId, rolls, world.header.stock === 2, stalls[seat], onlyWard);
  if (rolls && stalls[seat]!.message) stall.message = stalls[seat]!.message;
  stalls[seat] = stall;
  if (rolls) return;
  const money = world.economy.wallets[seat]!.linhSa;
  const cheapest = stockModel(world,seat).items.filter(i=>!isEscort(i.id) && !i.state.full).sort((a,b)=>a.price-b.price)[0];
  if (!cheapest) {
    const canUpgrade = world.mechanisms.slots.some(slot => {
      const cost = cardShopPrice(world, seat, upgradePrice(slot));
      return (slot.owner === undefined || slot.owner === seat) && cost > 0 && cost <= money;
    });
    if (!canUpgrade) stall.message = "Pouch full";
  } else if (!isEscort(cheapest.id) && money < cheapest.price) {
    stall.bargain = { id: cheapest.id, price: money, ...(stall.ids ? {offer: cheapest.offer} : {}) };
  }
}

export function refreshStalls(world: World): void {
  world.shop.stalls?.forEach((_, seat) => refresh(world, seat, 0));
}

export function takeStock(world: World, seat: number, id: StockId, offer?: number): Rank {
  const stall = world.shop.stalls![seat]!;
  if (stall.held === id && stall.heldOffer === offer) { stall.held = null; delete stall.heldOffer; }
  if (stall.bargain?.id === id && stall.bargain.offer === offer) stall.bargain = null;
  return stockRank(world, seat, id, offer);
}

export function stockCommand(world: World, cmd: StockCommand): void {
  const reject = (reason: string) => emit(world, { type: "rejected", command: cmd.type, reason });
  const stall = world.shop.stalls?.[cmd.seat];
  if (!stall || world.cardOffer || (world.phase !== "prep" && world.phase !== "break")) return reject("phase");
  if (cmd.type === "shop-hold") {
    if (!SHOP_ITEMS.includes(cmd.item) || !validOffer(world, cmd.seat, cmd.item, cmd.offer) || world.economy.wallets[cmd.seat]!.linhSa >= stockPrice(world, cmd.seat, cmd.item, cmd.offer)) return reject("item");
    if (stall.held === cmd.item && stall.heldOffer === cmd.offer) return;
    stall.held = cmd.item;
    if (cmd.offer !== undefined) stall.heldOffer = cmd.offer;
    emit(world, { type:"shop-held", seat:cmd.seat, item:cmd.item, rank:stockRank(world,cmd.seat,cmd.item,cmd.offer) });
    return;
  }
  const fee = RULE.fees[stall.rolls];
  if (cmd.word !== RULE.word || fee === undefined) return reject("roll");
  if (!spend(world, cmd.seat, fee, "shop-roll")) return reject("linh-sa");
  refresh(world, cmd.seat, stall.rolls + 1);
  emit(world, {type:"shop-rolled", seat:cmd.seat, fee});
}
