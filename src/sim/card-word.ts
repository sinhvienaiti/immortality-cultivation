/** WAVE_CARDS C4: word authority, deterministic counters and typed elemental ingredients. */
import type { BeastState, CardId, CardWordEffect, Cast, EventOf, World } from "../content/types";
import { cardParam, cardStacks, cardValue } from "./card-effects";
import { areaVictims, beastByRef, createAreaHit, damageBeast, wHpOf } from "./combat";
import { emit } from "./events";
import { dist2, msToTicks, mulDiv, uToM } from "./fixed";
import { addPity } from "./talismans";

export const cardClean = (grade: string): boolean => grade === "flash" || grade === "perfect" || grade === "good";
export const cardSlot = (slot: unknown): boolean => typeof slot === "number" && slot >= 2 && slot <= 5;

/** Freeze ordinary talisman-slot cards once, including their delayed elemental tails. */
export function talismanSlotCard(world: World, cast: Cast): CardWordEffect | undefined {
  if (!world.talismans || !world.cards?.owned.length || cast.seat !== 0 || typeof cast.slot !== "number" || cast.slot < 2 || cast.slot > 4) return undefined;
  const cards = world.cards, seat = cast.seat, buff = cards.slotBuffs?.[seat]?.[cast.slot];
  const active = buff && world.tick < buff.untilTick;
  const flow = (cards.counters.streak ?? 0) >= (cardValue(world, "flowing-qi", "minStreak", seat) || 10);
  const clean = cardClean(cast.quality);
  return {
    // combat.ts's existing card-hit gate uses this skill archetype; Cast.talisman stays absent.
    talisman: cast.slot === 2 ? "cloudpiercer" : cast.slot === 3 ? (world.seats[seat]!.loadout.guard === "dash" ? "radiant-step" : "sword-ward")
      : world.seats[seat]!.loadout.slot4 === "nguyet-nhan-lien-hoan" ? "crescent-barrage" : "swordfall-formation",
    actionId: cast.actionId, letters: 0, perfect: world.tick < (cards.perfectUntilTick ?? 0), clean, stormUsed: false,
    bonusPm: (active ? buff.damagePm : 0) + (flow ? cardParam(world, "flowing-qi", "damageBonusPm", seat) : 0)
      + (clean && cards.counters.shield ? cardParam(world, "eternal-flow", "damageBonusPm", seat) : 0),
    critPm: buff && world.tick < buff.critUntilTick ? buff.critPm : 1000,
    // Deep's size is merged with the upgrade size by skills.ts, within the common cap.
    areaPm: 1000,
  };
}

/** Trial waves are settlement effects, centred on the hero, independent of the upgraded slot. */
export function onCardTrialApplied(world: World, seat: number, word: CardWordEffect): void {
  if (!world.talismans || !world.cards || !word.lexicon || !cardStacks(world, "grand-lexicon", seat)) return;
  const c = world.cards.counters;
  if (world.tick < (c.lexiconReady ?? 0)) return;
  c.lexiconReady = world.tick + msToTicks(cardValue(world, "grand-lexicon", "cooldownMs", seat));
  const hero = world.heroes?.[seat];
  if (hero) burst(world, seat, word, hero, "grand-lexicon");
}

/** Only Calm Mind is wave-local; every-N remainders survive a wave transition. */
export function syncCardWave(world: World): void {
  const cards = world.cards;
  if (!cards || cards.owned.length === 0 || cards.counters.wave === world.waves.index) return;
  if (cards.counters.wave === undefined) Object.assign(cards.counters, { streak: 0, perfect: 0, arc: 0, barrier: 0, lastWord: -1 });
  Object.assign(cards.counters, { wave: world.waves.index, forgiven: 0 });
}

/** Called after the router classifies a wrong key, before grade/completion. */
export function forgiveCardKey(world: World, seat: number): boolean {
  if (!cardStacks(world, "calm-mind", seat)) return false;
  syncCardWave(world);
  const c = world.cards!.counters;
  if ((c.forgiven ?? 0) >= cardValue(world, "calm-mind", "forgivenKeysPerWave", seat)) return false;
  c.forgiven = (c.forgiven ?? 0) + 1;
  return true;
}

export function breakCardStreak(world: World, seat: number): void {
  if (!world.cards?.owned.length || seat !== 0) return;
  syncCardWave(world);
  Object.assign(world.cards.counters, { streak: 0, perfect: 0, barrier: 0 });
}

export function cardProc(world: World, seat: number, kind: CardId, at?: { x: number; z: number }): void {
  emit(world, { type: "card-proc", seat, kind, ...(at ? { x: uToM(at.x), z: uToM(at.z) } : {}) });
}

function reduceCooldown(world: World, seat: number, slot: number, ticks: number): void {
  const cooldowns = world.skills.seats[seat]!.cooldownUntil;
  if ((cooldowns[slot] ?? 0) <= world.tick) return;
  cooldowns[slot] = Math.max(world.tick, cooldowns[slot]! - ticks);
  for (const entry of world.words.live) {
    if (entry.seat === seat && entry.kind === "slot" && entry.slot === slot && entry.state === "cooldown") entry.until = cooldowns[slot]!;
  }
}

/** The event is also the local healing authority. Slot 1 never advances a proc counter. */
export function onCardWord(world: World, event: EventOf<"word-complete">, actionId: number): CardWordEffect | undefined {
  if (!world.cards?.owned.length || event.seat !== 0) return undefined;
  syncCardWave(world);
  if (!cardSlot(event.slot)) return undefined;
  const c = world.cards.counters;
  const seat = event.seat;
  const perfect = event.wrongKeys === 0;
  const clean = cardClean(event.grade);
  if (perfect) c.streak = (c.streak ?? 0) + 1;
  else Object.assign(c, { streak: 0, perfect: 0, barrier: 0 });
  if (world.talismans) {
    if (perfect && event.text.length >= (cardValue(world, "mirror-focus", "minLetters", seat) || 6)) addPity(world, cardValue(world, "mirror-focus", "pityHalf", seat));
    if (cardStacks(world, "rhythm-step", seat) && (c.lastWord ?? -1) >= 0 && world.tick - c.lastWord! <= msToTicks(cardValue(world, "rhythm-step", "withinMs", seat))) cardProc(world, seat, "rhythm-step");
    if (cardStacks(world, "unbroken-barrier", seat) && perfect) {
      c.barrier = (c.barrier ?? 0) + 1;
      const n = cardValue(world, "unbroken-barrier", "everyStreakWords", seat);
      while (c.barrier >= n) { c.barrier -= n; cardProc(world, seat, "unbroken-barrier"); }
    }
    c.lastWord = world.tick;
    return undefined;
  }
  const weight = cardStacks(world, "swift-brush", seat) && event.keyTicks <= msToTicks(cardValue(world, "swift-brush", "withinMs", seat))
    ? cardValue(world, "swift-brush", "counterWords", seat) : 1;
  let critPm = 1000;
  if (cardStacks(world, "severing-truth", seat) && perfect) {
    c.perfect = (c.perfect ?? 0) + weight;
    const n = cardValue(world, "severing-truth", "consecutivePerfectWords", seat);
    while (c.perfect >= n) { c.perfect -= n; critPm = cardValue(world, "severing-truth", "critMultiplierPm", seat); }
  }
  if (cardStacks(world, "heaven-splitting-prose", seat) && event.text.length >= cardValue(world, "heaven-splitting-prose", "minLetters", seat)) {
    critPm = cardValue(world, "severing-truth", "critMultiplierPm", seat) || 1400;
  }
  const long = cardStacks(world, "deep-incantation", seat) && event.text.length >= cardValue(world, "deep-incantation", "minLetters", seat);
  const flow = (c.streak ?? 0) >= (cardValue(world, "flowing-qi", "minStreak", seat) || 10);
  const bonusPm = (perfect ? cardParam(world, "flawless-edge", "damageBonusPm", seat) : 0)
    + (flow ? cardParam(world, "flowing-qi", "damageBonusPm", seat) : 0)
    + (long ? cardParam(world, "deep-incantation", "damageBonusPm", seat) : 0)
    + (clean && c.shield ? cardParam(world, "eternal-flow", "damageBonusPm", seat) : 0);
  if (cardStacks(world, "mirror-focus", seat) && perfect && event.text.length >= cardValue(world, "mirror-focus", "minLetters", seat)) {
    let best = 2;
    const cooldowns = world.skills.seats[seat]!.cooldownUntil;
    for (let slot = 3; slot <= 5; slot += 1) if (cooldowns[slot]! > cooldowns[best]!) best = slot;
    const soul = world.souls?.[seat];
    const ticks = msToTicks(cardValue(world, "mirror-focus", "cooldownReductionMs", seat));
    if (soul && soul.readyAt > cooldowns[best]!) soul.readyAt = Math.max(world.tick, soul.readyAt - ticks);
    else reduceCooldown(world, seat, best, ticks);
  }
  if (cardStacks(world, "arcing-qi", seat)) c.arc = (c.arc ?? 0) + weight;
  // Local applies shields from this notice, so HP never enters the sim.
  if (cardStacks(world, "rhythm-step", seat) && (c.lastWord ?? -1) >= 0 && world.tick - c.lastWord! <= msToTicks(cardValue(world, "rhythm-step", "withinMs", seat))) cardProc(world, seat, "rhythm-step");
  if (cardStacks(world, "unbroken-barrier", seat) && perfect) {
    c.barrier = (c.barrier ?? 0) + 1;
    const n = cardValue(world, "unbroken-barrier", "everyStreakWords", seat);
    while (c.barrier >= n) { c.barrier -= n; cardProc(world, seat, "unbroken-barrier"); }
  }
  c.lastWord = world.tick;
  return { actionId, letters: event.text.length, bonusPm, critPm, areaPm: 1000 + (long ? cardParam(world, "deep-incantation", "areaBonusPm", seat) : 0), perfect, clean, stormUsed: false };
}

/** Only successful resolution triggers attacks; held retries cannot duplicate a word. */
export function onCardResolve(world: World, cast: Cast): void {
  if (world.talismans) {
    if (!cast.card || cast.seat !== 0 || !cardSlot(cast.slot) || cast.slot === 5) return;
    const c = world.cards!.counters, seat = cast.seat;
    if (cardStacks(world, "afterglow-blades", seat)) c.afterglowUntil = world.tick + msToTicks(cardValue(world, "afterglow-blades", "durationMs", seat));
    if (cast.card.lexicon && cardStacks(world, "grand-lexicon", seat) && world.tick >= (c.lexiconReady ?? 0)) {
      c.lexiconReady = world.tick + msToTicks(cardValue(world, "grand-lexicon", "cooldownMs", seat));
      burst(world, seat, cast.card, cast.aim ?? cast.origin, "grand-lexicon");
    }
    if (cardStacks(world, "arcing-qi", seat)) {
      const targets = world.beasts.list.filter(b => b.alive).sort((a, b) => dist2(a.x, a.z, cast.origin.x, cast.origin.z) - dist2(b.x, b.z, cast.origin.x, cast.origin.z) || a.serial - b.serial);
      if (targets[0]) cardProc(world, seat, "arcing-qi", targets[0]);
      const hit = new Set<number>();
      for (const b of targets.slice(0, cardValue(world, "arcing-qi", "targets", seat))) lightning(world, seat, cast.card, b, hit);
    }
    return;
  }
  if (!cast.card || !cardSlot(cast.slot)) return;
  const seat = cast.seat;
  if (!world.souls && cardStacks(world, "qi-circulation", seat)) {
    for (let slot = 2; slot <= 5; slot += 1) if (slot !== cast.slot) reduceCooldown(world, seat, slot, msToTicks(cardValue(world, "qi-circulation", "cooldownReductionMs", seat)));
  }
  const letters = cast.card.letters;
  const c = world.cards!.counters;
  const targets = world.beasts.list.filter((b) => b.alive).sort((a, b) => dist2(a.x, a.z, cast.origin.x, cast.origin.z) - dist2(b.x, b.z, cast.origin.x, cast.origin.z) || a.serial - b.serial);
  const first = targets[0];
  if (!first) return;
  if (cardStacks(world, "grand-lexicon", seat) && letters >= cardValue(world, "grand-lexicon", "minLetters", seat) && world.tick >= (c.lexiconReady ?? 0)) {
    c.lexiconReady = world.tick + msToTicks(cardValue(world, "grand-lexicon", "cooldownMs", seat));
    burst(world, seat, cast.card, first, "grand-lexicon");
  }
  const n = cardValue(world, "arcing-qi", "everyWords", seat);
  if (n > 0) while ((c.arc ?? 0) >= n) {
    c.arc! -= n;
    cardProc(world, seat, "arcing-qi", first);
    const hit = new Set<number>();
    for (const b of targets.slice(0, cardValue(world, "arcing-qi", "targets", seat))) {
      lightning(world, seat, cast.card, b, hit);
    }
  }
}

function burst(world: World, seat: number, word: CardWordEffect, at: { x: number; z: number }, kind: "grand-lexicon" | "storm-verse"): void {
  cardProc(world, seat, kind, at);
  const area = createAreaHit();
  for (const beast of areaVictims(world, at.x, at.z, cardValue(world, kind, "radiusU", seat))) {
    damageBeast(world, beast, wHpOf(world, cardValue(world, kind, "w100", seat)), "typed", { seat, source: "slot2", grade: null, area, card: word, cardSecondary: true });
  }
}

function lightning(world: World, seat: number, word: CardWordEffect, target: BeastState, hit: Set<number>): void {
  const radius = cardValue(world, "tribulation-conduit", "spreadU", seat);
  const victims = radius ? areaVictims(world, target.x, target.z, radius) : [target];
  const area = createAreaHit();
  for (const b of victims) {
    if (hit.has(b.serial)) continue;
    hit.add(b.serial);
    const burning = world.cards?.burns?.some((burn) => burn.target.serial === b.serial && burn.target.slot === b.slot && burn.until > world.tick);
    const amount = mulDiv(wHpOf(world, cardValue(world, "arcing-qi", "w100", seat)), 1000 + cardParam(world, "tribulation-conduit", "lightningBonusPm", seat), 1000);
    const dealt = damageBeast(world, b, amount, "typed", { seat, source: "slot2", grade: null, area, card: word, cardSecondary: true });
    if (dealt > 0 && burning && cardStacks(world, "storm-verse", seat) && !word.stormUsed) {
      word.stormUsed = true;
      burst(world, seat, word, b, "storm-verse");
    }
  }
}

export function cardVulnerablePm(world: World, beast: BeastState): number {
  return world.cards?.vulnerable?.find((v) => v.target.slot === beast.slot && v.target.serial === beast.serial && v.until > world.tick)?.pm ?? 0;
}

/** Effective typed HP only. Secondary ingredients cannot recursively apply burn/crit debuffs. */
export function onCardHit(world: World, beast: BeastState, seat: number, damage: number, word?: CardWordEffect, secondary = false): void {
  if (cardStacks(world, "blood-drinker", seat)) emit(world, { type: "card-lifesteal", seat, damage });
  if (!word || secondary) return;
  if (word.critPm > 1000 && cardStacks(world, "shatter-armor", seat)) {
    const list = world.cards!.vulnerable ??= [];
    let v = list.find((row) => row.target.serial === beast.serial && row.target.slot === beast.slot);
    if (!v) { v = { target: { slot: beast.slot, serial: beast.serial }, until: 0, pm: 0 }; list.push(v); }
    v.until = world.tick + msToTicks(cardValue(world, "shatter-armor", "durationMs", seat));
    v.pm = cardValue(world, "shatter-armor", "vulnerablePm", seat);
    cardProc(world, seat, "shatter-armor", beast);
  }
  if (word.perfect && cardStacks(world, "ember-ink", seat)) {
    const radius = cardValue(world, "tribulation-conduit", "spreadU", seat);
    for (const b of radius ? areaVictims(world, beast.x, beast.z, radius) : [beast]) {
      const burns = world.cards!.burns ??= [];
      if (burns.some((row) => row.target.serial === b.serial && row.target.slot === b.slot && row.word.actionId === word.actionId)) continue;
      // Refresh, never stack the same burn; store immutable word attribution for its tail.
      const old = burns.findIndex((row) => row.target.serial === b.serial && row.target.slot === b.slot);
      if (old >= 0) burns.splice(old, 1);
      burns.push({ target: { slot: b.slot, serial: b.serial }, seat, word, next: world.tick + 60,
        until: world.tick + msToTicks(cardValue(world, "ember-ink", "burnDurationMs", seat)),
        amount: mulDiv(wHpOf(world, cardValue(world, "ember-ink", "burnW100", seat)), 1000 + cardParam(world, "tribulation-conduit", "burnBonusPm", seat), 2000) });
      cardProc(world, seat, "ember-ink", b);
    }
  }
}

export function stepCardEffects(world: World): void {
  const cards = world.cards;
  if (!cards) return;
  if (cards.burns) {
    let keep = 0;
    for (const burn of cards.burns) {
      const beast = beastByRef(world, burn.target);
      if (!beast) continue;
      while (world.tick >= burn.next && burn.next <= burn.until) {
        burn.next += 60;
        damageBeast(world, beast, burn.amount, "typed", { seat: burn.seat, source: "slot2", grade: null, card: burn.word, cardSecondary: true, dot: true });
      }
      if (beast.alive && burn.next <= burn.until) cards.burns[keep++] = burn;
    }
    cards.burns.length = keep;
  }
  if (cards.vulnerable) cards.vulnerable = cards.vulnerable.filter((v) => v.until > world.tick && beastByRef(world, v.target));
}
