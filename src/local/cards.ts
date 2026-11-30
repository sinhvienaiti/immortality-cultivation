/** Card HP and shield accounting lives here, never in the shared simulation (D34). */
import { CARDS_RULES } from "../content/rules";
import type { CardId, EventOf, LocalState, World } from "../content/types";
import { cardParam, cardStacks, cardValue } from "../sim/card-effects";
import { cardClean, cardSlot } from "../sim/card-word";
import { msToTicks, mulDiv } from "../sim/fixed";

function stateOf(local: LocalState) {
  return local.survival!.cards ??= { healX10000: 0, lifeX10000: 0, lifeSecondX10000: 0, lifeSecond: -1,
    jadeX10000: 0, overflowX10000: 0, shieldGranted: 0, shieldParts: [], goldenUsed: false, shieldActive: false };
}
const capX = (local: LocalState, pm: number): number => local.hpMax * pm * CARDS_RULES.healingAccumulatorScale / 1000;
const allowed = (local: LocalState, world: World): boolean => !!local.survival && !local.down && local.hp > 0 && world.phase !== "defeat";

function proc(local: LocalState, kind: CardId): void {
  local.events.push({ tick: local.tick, type: "card-proc", seat: local.seat, kind });
}

/** Total healing includes overheal, and keeps fractional HP until a whole HP is earned. */
export function healCard(local: LocalState, world: World, amountX: number, kind: CardId): number {
  if (!allowed(local, world) || amountX <= 0) return 0;
  const state = stateOf(local);
  const cap = capX(local, cardValue(world, "blood-ink", "healCapPerWaveHpPm", local.seat) || CARDS_RULES.healCapPerWaveHpPm);
  const accepted = Math.max(0, Math.min(amountX, cap - state.healX10000));
  const hp = Math.floor((state.healX10000 + accepted) / 10_000) - Math.floor(state.healX10000 / 10_000);
  state.healX10000 += accepted;
  const paid = Math.min(hp, local.hpMax - local.hp);
  local.hp += paid;
  if (accepted > 0) proc(local, kind);
  if (hp > paid && cardStacks(world, "eternal-flow", local.seat)) {
    state.overflowX10000 += (hp - paid) * cardValue(world, "eternal-flow", "overhealToShieldPm", local.seat) * 10;
    const shield = Math.floor(state.overflowX10000 / 10_000);
    state.overflowX10000 -= shield * 10_000;
    shieldCard(local, world, shield, 0, "eternal-flow");
  }
  return accepted;
}

/** Card grants have a separate wave budget and separate expiry from consumable shields. */
export function shieldCard(local: LocalState, world: World, hp: number, ticks: number, kind: CardId): void {
  if (!allowed(local, world) || hp <= 0) return;
  const state = stateOf(local);
  const cap = Math.floor(local.hpMax * CARDS_RULES.shieldCapPerWaveHpPm / 1000);
  const active = state.shieldParts.reduce((sum, part) => sum + part.hp, 0);
  const personal = kind === "rhythm-step" ? Math.floor(local.hpMax * cardValue(world, kind, "shieldMaxHpPm", local.seat) / 1000) : cap;
  const current = kind === "rhythm-step" ? state.shieldParts.filter((p) => p.kind === kind).reduce((sum, p) => sum + p.hp, 0) : active;
  const grant = Math.max(0, Math.min(hp, cap - state.shieldGranted, cap - active, personal - current));
  if (grant <= 0) return;
  state.shieldGranted += grant;
  state.shieldParts.push({ hp: grant, until: ticks > 0 ? local.tick + ticks : -1, kind });
  local.shield += grant;
  proc(local, kind);
}

/** Expire only our own layers; consumable expiry remains in consumables.ts. */
export function expireCardShields(local: LocalState): void {
  const state = local.survival?.cards;
  if (!state) return;
  let keep = 0;
  for (const part of state.shieldParts) {
    if (local.down || (part.until >= 0 && local.tick >= part.until)) local.shield = Math.max(0, local.shield - part.hp);
    else if (part.hp > 0) state.shieldParts[keep++] = part;
  }
  state.shieldParts.length = keep;
}

/** Shields absorb card portions first, preserving their independent expiry. */
export function consumeCardShield(local: LocalState, hp: number): void {
  for (const part of local.survival?.cards?.shieldParts ?? []) {
    const paid = Math.min(part.hp, hp);
    part.hp -= paid;
    hp -= paid;
    if (hp <= 0) break;
  }
}

export function resetCardWave(local: LocalState): void {
  const state = local.survival?.cards;
  if (!state) return;
  Object.assign(state, { healX10000: 0, jadeX10000: 0, overflowX10000: 0, lifeX10000: 0, lifeSecondX10000: 0, lifeSecond: -1, shieldGranted: 0, goldenUsed: false });
}

export function onCardWordLocal(local: LocalState, world: World, event: EventOf<"word-complete">): void {
  if (event.seat !== local.seat || !allowed(local, world)) return;
  if (cardStacks(world, "blood-ink", local.seat)) {
    local.hp = Math.max(0, local.hp - mulDiv(local.hpMax, cardValue(world, "blood-ink", "wordCostHpPm", local.seat), 1000));
  }
  if (!allowed(local, world) || !cardSlot(event.slot) || !cardClean(event.grade)) return;
  const survival = local.survival!;
  if (survival.healPerCleanWordPm <= 0) return;
  const state = stateOf(local);
  const capPm = cardValue(world, "jade-dew", "healCapPerWaveHpPm", local.seat) || 100;
  const pm = Math.max(0, Math.min(survival.healPerCleanWordPm, capPm - survival.cleanWordHealPm));
  survival.cleanWordHealPm += pm;
  // Accumulate at ×10,000 rather than round each word (K1 and reduced max HP included).
  const accepted = healCard(local, world, Math.min(capX(local, pm), capX(local, capPm) - state.jadeX10000), "jade-dew");
  const before = Math.floor(state.jadeX10000 / 10_000);
  state.jadeX10000 += accepted;
  survival.cleanWordHealedHp += Math.floor(state.jadeX10000 / 10_000) - before;
}

export function onCardLifesteal(local: LocalState, world: World, event: EventOf<"card-lifesteal">): void {
  if (event.seat !== local.seat || !allowed(local, world) || !cardStacks(world, "blood-drinker", local.seat)) return;
  const state = stateOf(local);
  const second = Math.floor(event.tick / 60);
  if (state.lifeSecond !== second) { state.lifeSecond = second; state.lifeSecondX10000 = 0; }
  const multiplier = cardValue(world, "blood-ink", "lifestealMultiplierPm", local.seat) || 1000;
  const amount = Math.floor(event.damage * cardValue(world, "blood-drinker", "lifestealPm", local.seat) * multiplier / 100);
  const want = Math.max(0, Math.min(amount, capX(local, cardValue(world, "blood-drinker", "healCapPerSecondHpPm", local.seat)) - state.lifeSecondX10000,
    capX(local, cardValue(world, "blood-drinker", "healCapPerWaveHpPm", local.seat)) - state.lifeX10000));
  const accepted = healCard(local, world, want, "blood-drinker");
  state.lifeX10000 += accepted;
  state.lifeSecondX10000 += accepted;
}

export function onCardShieldProc(local: LocalState, world: World, event: EventOf<"card-proc">): void {
  if (event.seat !== local.seat || !allowed(local, world)) return;
  const kind = event.kind;
  if (kind === "scribes-blessing" && world.talismans && cardStacks(world, kind, local.seat)) {
    healCard(local, world, capX(local, cardValue(world, kind, "healHpPm", local.seat)), kind);
    return;
  }
  if (kind !== "rhythm-step" && kind !== "unbroken-barrier") return;
  if (!cardStacks(world, kind, local.seat)) return;
  shieldCard(local, world, Math.floor(local.hpMax * cardValue(world, kind, "shieldHpPm", local.seat) / 1000),
    msToTicks(cardValue(world, kind, "shieldDurationMs", local.seat)), kind);
}

export function stepLocalCards(local: LocalState, world: World): void {
  if (!local.survival || !world.cards?.owned.length || local.seat !== 0) return;
  expireCardShields(local);
  const state = stateOf(local);
  if (allowed(local, world) && cardStacks(world, "golden-body-seal", local.seat) && !state.goldenUsed
    && local.hp * 1000 < local.hpMax * cardValue(world, "golden-body-seal", "belowHpPm", local.seat)) {
    state.goldenUsed = true;
    shieldCard(local, world, Math.floor(local.hpMax * cardValue(world, "golden-body-seal", "shieldHpPm", local.seat) / 1000),
      msToTicks(cardValue(world, "golden-body-seal", "durationMs", local.seat)), "golden-body-seal");
  }
  if (cardStacks(world, "eternal-flow", local.seat)) {
    const active = local.shield > 0;
    if (active !== state.shieldActive) {
      state.shieldActive = active;
      local.outbox.push({ type: "card-shield", seat: local.seat, active });
    }
  }
}
