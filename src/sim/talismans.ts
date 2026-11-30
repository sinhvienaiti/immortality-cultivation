/** NGO_DAO_CANH §1.2, §4, §5.1: team loot, separate integer RNG and ground lifecycle. */
import { TALISMANS } from "../content/data/talismans";
import { TALISMAN_RULES } from "../content/rules";
import type { BeastState, GradeId, GroundTalisman, SlotId, HeroHpBand, PouchTalisman, ReplayHeader, TalismanId, TalismanDropReason, TalismanSource, TalismanTier, TalismansState, World } from "../content/types";
import { RngStream } from "../kit/platform/rng";
import { emit } from "./events";
import { dist2, mmToU, msToTicks, mulDivSym, uToM } from "./fixed";
import { clampToPlayfield } from "./survival-spawn";
import { TALISMAN_ENTRIES, ENTRIES_PER_SEAT, dealSlotWord, dealTalismanWord, isBanQuyetLive, releaseTalismanWord, slotEntry, syncTalismanWords } from "./words";
import { cardParam, cardValue } from "./card-effects";

// One-way dependency: words owns the router hook and never imports this module.
export { onTalismanWord } from "./words";

/** Local stream, distinct from cards; never extend the kit RNG_STREAMS. */
export const LOOT_SEED_SALT = 0x10a7_5eed;
export const TRIAL_SEED_SALT = 0x7a1a_1575;
const TIERS: readonly TalismanTier[] = ["mortal", "spirit", "heaven"];
const DEFINITIONS = Object.values(TALISMANS);
const POOLS = {
  mortal: DEFINITIONS.filter(row => row.tier === "mortal"),
  spirit: DEFINITIONS.filter(row => row.tier === "spirit"),
  heaven: DEFINITIONS.filter(row => row.tier === "heaven"),
};

export function createTalismansState(seed: number, seats: number, header?: ReplayHeader): TalismansState {
  const humanE = header?.seats.filter((s, i) => s.human ?? i === 0).map(s => s.profile.e) ?? [];
  const trialE = Math.max(1, Math.floor(humanE.length ? Math.min(...humanE) : header?.seats[0]?.profile.e ?? 35));
  return {
    rng: new RngStream((seed ^ LOOT_SEED_SALT) >>> 0), pityHalf: 0, lowHpForcedWave: -1,
    hpBand: Array<HeroHpBand>(seats).fill(0), ground: [], nextUid: 1, bossDrops: {},
    pouch: Array.from({ length: seats }, () => []), pouchSize: Array<number>(seats).fill(TALISMAN_RULES.pouch.max),
    slotState: Array.from({ length: seats }, () => Array.from({ length: 6 }, (_, slot) => ({ unlocked: slot === 1 || slot === 2, level: 0, grades: [] }))),
    realmCooldownUntil: 0, quickCooldownUntil: 0,
    pendingOpens: [], trialRng: new RngStream((seed ^ TRIAL_SEED_SALT) >>> 0), trialE,
    trialWordUses: {}, slot1Seen: [], strikeSnapshot: {}, nextStrikeId: 1, kills: {},
  };
}

/** 598: unlocks a spell without touching its definition or the pouch clocks. */
export function unlockSlot(world: World, seat: number, slot: SlotId): boolean {
  const state = world.talismans?.slotState[seat]?.[slot];
  if (!state || slot === 5 || slot < 1 || state.unlocked) return false;
  state.unlocked = true;
  emit(world, { type: "slot-state", seat, slot, ...state, grades: [...state.grades] });
  const entry = slotEntry(world, seat, slot);
  if (entry && world.words.awake[seat]) {
    entry.state = "cooldown";
    entry.until = Math.max(world.tick, world.skills.seats[seat]!.cooldownUntil[slot]!);
    if (world.tick >= entry.until) dealSlotWord(world, seat, slot);
  }
  return true;
}

/** Store the grade history; slot 1 keeps its exact two-sword/whole-word rules. */
export function upgradeSlot(world: World, seat: number, slot: SlotId, gradeId: GradeId): boolean {
  const state = world.talismans?.slotState[seat]?.[slot];
  if (!state?.unlocked || slot > 4 || slot < 2 || gradeId === "backlash" || state.level >= 3) return false;
  state.grades.push(gradeId);
  state.level = state.grades.length;
  emit(world, { type: "slot-upgraded", seat, slot, level: state.level, gradeId });
  emit(world, { type: "slot-state", seat, slot, ...state, grades: [...state.grades] });
  return true;
}

/** Identity outside upgraded talisman slots; never mutates the world. */
export function slotUpgradeFactors(world: World, seat: number, slot: SlotId): { damagePm: number; sizePm: number; cooldownPm: number } {
  const state = world.talismans?.slotState[seat]?.[slot];
  const factors = { damagePm: 1000, sizePm: 1000, cooldownPm: 1000 };
  if (!state?.unlocked || state.level === 0 || slot < 2 || slot > 4) return factors;
  for (const grade of state.grades.slice(0, 3)) {
    if (grade === "backlash") continue;
    const delta = TALISMAN_RULES.slotUpgrade[grade];
    factors.damagePm += delta.damagePm; factors.sizePm += delta.sizePm; factors.cooldownPm += delta.cooldownPm;
  }
  const cap = TALISMAN_RULES.slotUpgradeCap;
  factors.damagePm = Math.min(1000 + cap.damagePm, factors.damagePm);
  factors.sizePm = Math.min(1000 + cap.sizePm, factors.sizePm);
  factors.cooldownPm = Math.max(1000 - cap.cooldownPm, factors.cooldownPm);
  return factors;
}

/** Every type now has the same tier-only role; fallback never opens a different slot. */
export function applyTalismanSlot(world: World, seat: number, talisman: TalismanId, uid: number, gradeId: GradeId): SlotId | undefined {
  if (!world.talismans || gradeId === "backlash") return;
  const primary = TALISMAN_RULES.tierSlot[TALISMANS[talisman].tier];
  if (unlockSlot(world, seat, primary)) {
    emit(world, { type: "slot-unlocked", seat, slot: primary, uid });
    return primary;
  }
  if (upgradeSlot(world, seat, primary, gradeId)) return primary;
  const fallback = ([2, 3, 4] as const).filter(slot => {
    const s = world.talismans!.slotState[seat]?.[slot]; return s?.unlocked && s.level < 3;
  }).sort((a, b) => world.talismans!.slotState[seat]![a]!.level - world.talismans!.slotState[seat]![b]!.level || a - b)[0];
  if (fallback !== undefined) { upgradeSlot(world, seat, fallback, gradeId); return fallback; }
  else emit(world, { type: "slot-maxed", seat, slot: primary, uid });
}

/** Exactly three RNG draws: chance, tier, type, also for a miss or a forced drop. */
export function drawTalisman(source: Exclude<TalismanSource, "boss">, rng: Pick<RngStream, "int">,
  options: { readonly hpBand?: HeroHpBand; readonly guaranteed?: boolean; readonly forceGuard?: boolean; readonly chanceBonusBps?: number; readonly spiritWeightBonusBps?: number } = {}): { readonly talisman: TalismanId; readonly reason: TalismanDropReason } | null {
  const rule = TALISMAN_RULES.drop[source];
  const chance = rng.int(0, 9999);
  const weights = TIERS.map(tier => tier === "spirit" ? Math.floor(rule.tierWeightsBps[tier] * (10000 + (options.spiritWeightBonusBps ?? 0)) / 10000) : rule.tierWeightsBps[tier]);
  let tierRoll = rng.int(0, weights.reduce((sum, n) => sum + n, 0) - 1);
  let tier: TalismanTier = "heaven";
  for (const candidate of TIERS) {
    tierRoll -= weights[TIERS.indexOf(candidate)]!;
    if (tierRoll < 0) { tier = candidate; break; }
  }
  if (options.forceGuard) tier = "mortal";
  const pool = options.forceGuard ? POOLS.mortal.filter(row => row.kind === "guard") : POOLS[tier];
  const weight = (guard: boolean): number => !options.forceGuard && tier === "mortal" && (options.hpBand ?? 0) > 0 && guard
    ? TALISMAN_RULES.lowHp.guardWeightMultiplier : 1;
  const total = pool.reduce((sum, row) => sum + weight(row.kind === "guard"), 0);
  let typeRoll = rng.int(0, total - 1);
  let id = pool[pool.length - 1]!.id;
  for (const row of pool) {
    typeRoll -= weight(row.kind === "guard");
    if (typeRoll < 0) { id = row.id; break; }
  }
  const chanceBps = Math.min(10000, Math.floor(rule.chanceBps * (10000 + (options.chanceBonusBps ?? 0)) / 10000));
  if (!options.forceGuard && !options.guaranteed && chance >= chanceBps) return null;
  const reason: TalismanDropReason = options.forceGuard ? "forced-low-hp" : source === "elite" || source === "general" ? source : options.guaranteed ? "pity" : "random";
  return { talisman: id, reason };
}

/** Half-points are shared by all seats. An absent state makes every T2 hook inert. */
export function addPity(world: World, half: number): void {
  if (!world.talismans) return;
  world.talismans.pityHalf = Math.min(TALISMAN_RULES.pity.maxHalfPoints, Math.max(0, world.talismans.pityHalf + half));
}

/** Only a random drop or a spent pity guarantee resets the bar, even if rejected. */
export function dropTalisman(world: World, talisman: TalismanId, x: number, z: number, source: TalismanSource, reason: TalismanDropReason = source === "elite" || source === "general" || source === "boss" ? source : "random"): void {
  const state = world.talismans;
  if (!state) return;
  const tier = TALISMANS[talisman].tier;
  const at = clampToPlayfield(world, x, z);
  const uid = state.nextUid++;
  const expiresTick = world.tick + msToTicks(TALISMAN_RULES.ground.lifetimeMs[tier]);
  if (reason === "random" || reason === "pity") state.pityHalf = 0;
  emit(world, { type: "talisman-drop", uid, talisman, tier, x: uToM(at.x), z: uToM(at.z), source, reason });
  if (state.ground.length >= TALISMAN_RULES.ground.max) {
    let victim = -1;
    for (let index = 0; index < state.ground.length; index += 1) {
      const item = state.ground[index]!;
      const rank = TIERS.indexOf(TALISMANS[item.talisman].tier);
      if (TALISMANS[item.talisman].tier === "heaven") continue;
      const old = state.ground[victim];
      const oldRank = old ? TIERS.indexOf(TALISMANS[old.talisman].tier) : TIERS.length;
      if (!old || rank < oldRank || (rank === oldRank && (item.expiresTick < old.expiresTick || (item.expiresTick === old.expiresTick && item.uid < old.uid)))) victim = index;
    }
    // The same event removes either the old uid or this rejected new uid from readers.
    emit(world, { type: "talisman-replaced", uid: state.ground[victim]?.uid ?? uid });
    if (victim < 0) return;
    state.ground.splice(victim, 1);
  }
  state.ground.push({ uid, talisman, ...at, landTick: world.tick, expiresTick, blinkFromTick: expiresTick - msToTicks(TALISMAN_RULES.ground.blinkMs) });
}

/** Cleanup calls in store.list order; a boss only adds the kill point, never draws here. */
export function onTalismanKill(world: World, beast: BeastState): void {
  const state = world.talismans;
  if (!state || beast.summoned) return;
  const guaranteed = state.pityHalf >= TALISMAN_RULES.pity.maxHalfPoints;
  addPity(world, TALISMAN_RULES.pity.killHalfPoints);
  if (beast.tier === "boss") return;
  const hpBand = beast.killedBySeat < 0 ? 0 : state.hpBand[beast.killedBySeat] ?? 0;
  const forceGuard = hpBand === 2 && state.lowHpForcedWave !== world.waves.index;
  const source = beast.tier === "general" ? "general" : beast.elite !== null ? "elite" : beast.tier;
  const talisman = drawTalisman(source, state.rng, { hpBand, guaranteed, forceGuard,
    chanceBonusBps: cardParam(world, "talisman-seeker", "chanceBonusBps"), spiritWeightBonusBps: cardParam(world, "tide-crescent", "spiritWeightBonusBps") });
  if (forceGuard) state.lowHpForcedWave = world.waves.index;
  if (talisman !== null) dropTalisman(world, talisman.talisman, beast.x, beast.z, source, talisman.reason);
}

/** Immediately after HP subtraction, including a lethal hit crossing both thresholds. */
export function onTalismanBossDamage(world: World, beast: BeastState): void {
  const state = world.talismans;
  if (!state || beast.tier !== "boss" || beast.summoned) return;
  for (let index = 0; index < TALISMAN_RULES.bossDrops.length; index += 1) {
    const threshold = TALISMAN_RULES.bossDrops[index]!;
    const bit = 1 << index;
    if (((state.bossDrops[beast.serial] ?? 0) & bit) !== 0 || beast.hp * 1000 > beast.hpMax * threshold.hpPm) continue;
    state.bossDrops[beast.serial] = (state.bossDrops[beast.serial] ?? 0) | bit;
    const pool = POOLS[threshold.tier];
    dropTalisman(world, pool[state.rng.int(0, pool.length - 1)]!.id, beast.x, beast.z, "boss");
  }
}

/** Index of the lowest-tier uid (ties: existing pouch order), or -1 for a free place. */
function swapIndex(world: World, seat: number, item: GroundTalisman): number {
  const state = world.talismans!;
  const pouch = state.pouch[seat]!;
  if (TALISMANS[item.talisman].tier === "heaven" && pouch.filter(p => TALISMANS[p.talisman].tier === "heaven").length >= TALISMAN_RULES.pouch.heavenMax) return -2;
  if (pouch.length < Math.min(4, state.pouchSize[seat]!)) return -1;
  let lowest = 0;
  for (let i = 1; i < pouch.length; i += 1) {
    if (TIERS.indexOf(TALISMANS[pouch[i]!.talisman].tier) < TIERS.indexOf(TALISMANS[pouch[lowest]!.talisman].tier)) lowest = i;
  }
  return pouch.length > 0 && TIERS.indexOf(TALISMANS[item.talisman].tier) > TIERS.indexOf(TALISMANS[pouch[lowest]!.talisman].tier) ? lowest : -2;
}

function stopMagnet(item: GroundTalisman): void {
  delete item.magnetSeat;
  delete item.magnetStartTick;
  delete item.magnetFromX;
  delete item.magnetFromZ;
}

function blocked(world: World, item: GroundTalisman): void {
  stopMagnet(item);
  if (!item.blocked) emit(world, { type: "talisman-blocked", uid: item.uid });
  item.blocked = true;
}

function take(world: World, seat: number, item: GroundTalisman, swap: number): void {
  const state = world.talismans!;
  const pouch = state.pouch[seat]!;
  state.ground.splice(state.ground.indexOf(item), 1);
  const old = swap >= 0 ? pouch.splice(swap, 1)[0]! : null;
  let wordIndex = old?.wordIndex ?? -1;
  if (old) {
    releaseTalismanWord(world, old.wordIndex);
    const at = clampToPlayfield(world, world.heroes![seat]!.x, world.heroes![seat]!.z);
    const expiresTick = Math.max(old.expiresTick, world.tick + msToTicks(TALISMAN_RULES.pickup.swapMinLifetimeMs));
    state.ground.push({ uid: old.uid, talisman: old.talisman, ...at, landTick: world.tick, expiresTick,
      blinkFromTick: expiresTick - msToTicks(TALISMAN_RULES.ground.blinkMs), leaveSeat: seat,
      backlashes: old.backlashes, sealedUntil: old.sealedUntil, readyPending: old.readyPending });
    emit(world, { type: "talisman-swap", seat, inUid: item.uid, outUid: old.uid });
  } else {
    for (const place of TALISMAN_ENTRIES.slice(0, state.pouchSize[seat])) {
      const index = seat * ENTRIES_PER_SEAT(world) + place;
      if (!pouch.some(p => p.wordIndex === index)) { wordIndex = index; break; }
    }
  }
  const held: PouchTalisman = { uid: item.uid, talisman: item.talisman, wordIndex, expiresTick: item.expiresTick,
    sealed: world.tick < (item.sealedUntil ?? 0), sealedUntil: item.sealedUntil ?? 0,
    backlashes: item.backlashes ?? 0, readyPending: item.readyPending ?? false };
  if (old) pouch.splice(swap, 0, held);
  else pouch.push(held);
  emit(world, { type: "talisman-pickup", seat, uid: item.uid });
}

/** Dev pickup shares the ordinary pouch binding, ready word and UID lifecycle. */
export function grantTalisman(world: World, seat: number, talisman: TalismanId): boolean {
  if (!Object.hasOwn(TALISMANS, talisman)) return false;
  const state = world.talismans, def = TALISMANS[talisman];
  const pouch = state?.pouch[seat];
  if (!state || !def || !pouch || !isBanQuyetLive(world, seat) || world.cardOffer || state.realm || state.pendingOpens.length
    || world.tick < state.realmCooldownUntil || world.tick < state.quickCooldownUntil
    || pouch.length >= Math.min(4, state.pouchSize[seat]!)
    || (def.tier === "heaven" && pouch.filter(p => TALISMANS[p.talisman].tier === "heaven").length >= TALISMAN_RULES.pouch.heavenMax)) return false;
  const expiresTick = world.tick + msToTicks(TALISMAN_RULES.ground.lifetimeMs[def.tier]);
  const item: GroundTalisman = { uid: state.nextUid++, talisman, x: 0, z: 0, landTick: world.tick, expiresTick,
    blinkFromTick: expiresTick - msToTicks(TALISMAN_RULES.ground.blinkMs) };
  state.ground.push(item); take(world, seat, item, -1);
  syncTalismanWords(world, seat);
  dealTalismanWord(world, seat, pouch[pouch.length - 1]!.wordIndex);
  return true;
}

/** Starts one independent team clock. Releases partial input immediately, before any further keys. */
export function startRealmCooldown(world: World, quick: boolean): void {
  const state = world.talismans;
  if (!state) return;
  if (quick) state.quickCooldownUntil = Math.max(state.quickCooldownUntil, world.tick + msToTicks(TALISMAN_RULES.cooldown.quickMs));
  else state.realmCooldownUntil = Math.max(state.realmCooldownUntil, world.tick + msToTicks(cardValue(world, "qi-circulation", "realmCooldownMs") || TALISMAN_RULES.cooldown.realmMs));
  for (const pouch of state.pouch) for (const item of pouch) if (TALISMANS[item.talisman].quick === quick) item.readyPending = false;
  syncTalismanWords(world);
}

/** A successful cast spends its uid, releasing the trigger and fixed pouch place. */
export function consumeTalisman(world: World, seat: number, uid: number): void {
  const pouch = world.talismans?.pouch[seat];
  const index = pouch?.findIndex(p => p.uid === uid) ?? -1;
  if (!pouch || index < 0) return;
  const item = pouch.splice(index, 1)[0]!;
  releaseTalismanWord(world, item.wordIndex);
  emit(world, { type: "talisman-consumed", seat, uid });
}

/** Backlash always seals against the full realm clock, including a quick guard. */
export function applyBacklash(world: World, seat: number, uid: number): void {
  const state = world.talismans;
  const pouch = state?.pouch[seat];
  const index = pouch?.findIndex(p => p.uid === uid) ?? -1;
  if (!state || !pouch || index < 0) return;
  const item = pouch[index]!;
  item.backlashes = Math.min(TALISMAN_RULES.aftermath.backlashesBeforeDissolve, item.backlashes + 1);
  if (item.backlashes >= TALISMAN_RULES.aftermath.backlashesBeforeDissolve) {
    pouch.splice(index, 1);
    releaseTalismanWord(world, item.wordIndex);
    emit(world, { type: "talisman-burn", seat, uid });
    return;
  }
  item.sealed = true;
  // Backlash always costs thirty team seconds, even with Qi Circulation or quick guards.
  state.realmCooldownUntil = Math.max(state.realmCooldownUntil, world.tick + msToTicks(TALISMAN_RULES.cooldown.realmMs));
  item.sealedUntil = state.realmCooldownUntil;
  item.readyPending = false;
  syncTalismanWords(world);
  emit(world, { type: "talisman-seal", seat, uid });
}

/** Expire, then collect after local movement, immediately before cleanup makes this tick's drops. */
export function stepTalismans(world: World): void {
  const state = world.talismans;
  if (!state) return;
  // Seals expire even while the word bar sleeps between waves or during a down.
  for (const pouch of state.pouch) for (const item of pouch) if (item.sealed && world.tick >= item.sealedUntil) item.sealed = false;
  for (let index = 0; index < state.ground.length; index += 1) {
    const item = state.ground[index]!;
    if (world.tick < item.expiresTick) continue;
    emit(world, { type: "talisman-expire", uid: item.uid });
    state.ground.splice(index, 1);
    index -= 1;
  }
  const radius = mmToU(TALISMAN_RULES.pickup.rangeMm);
  const attract = mmToU(TALISMAN_RULES.pickup.attractMm);
  const flight = msToTicks(TALISMAN_RULES.pickup.attractMs);
  // Snapshot: swapped-out drops stay on the ground until a later tick.
  for (const item of [...state.ground]) {
    if (item.leaveSeat !== undefined) {
      const hero = world.heroes?.[item.leaveSeat];
      if (hero && dist2(item.x, item.z, hero.x, hero.z) > attract * attract) delete item.leaveSeat;
    }
    const automatic = world.tick - item.landTick >= msToTicks(TALISMAN_RULES.pickup.autoMagnetMs);
    let seat = item.magnetSeat ?? -1;
    let nearest = automatic ? Number.MAX_SAFE_INTEGER : attract * attract + 1;
    if (seat < 0) {
      for (let i = 0; i < world.seats.length; i += 1) {
        const hero = world.heroes?.[i];
        if (!hero || (!automatic && item.leaveSeat === i) || !isBanQuyetLive(world, i)) continue;
        const distance = dist2(item.x, item.z, hero.x, hero.z);
        if (distance < nearest) { seat = i; nearest = distance; }
      }
    }
    if (seat < 0) continue;
    const hero = world.heroes?.[seat];
    if (!hero || !isBanQuyetLive(world, seat)) { stopMagnet(item); continue; }
    const pouchKey = `${seat}:${state.pouchSize[seat]}:${state.pouch[seat]!.map(p => p.uid).join(",")}`;
    if (item.blocked && item.blockedPouch === pouchKey) continue;
    const swap = swapIndex(world, seat, item);
    if (swap === -2) { blocked(world, item); item.blockedPouch = pouchKey; continue; }
    delete item.blockedPouch;
    item.blocked = false;
    if (item.magnetSeat !== undefined) {
      const elapsed = Math.min(flight, world.tick - item.magnetStartTick!);
      const at = clampToPlayfield(world, item.magnetFromX! + mulDivSym(hero.x - item.magnetFromX!, elapsed, flight),
        item.magnetFromZ! + mulDivSym(hero.z - item.magnetFromZ!, elapsed, flight));
      item.x = at.x; item.z = at.z;
      if (elapsed >= flight) take(world, seat, item, swap);
    } else if (nearest <= radius * radius) take(world, seat, item, swap);
    else {
      item.magnetSeat = seat; item.magnetStartTick = world.tick; item.magnetFromX = item.x; item.magnetFromZ = item.z;
      emit(world, { type: "talisman-magnet", seat, uid: item.uid });
    }
  }
}
