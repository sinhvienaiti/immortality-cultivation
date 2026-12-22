/** 606: real settlement and ordinary four-slot casts, with legacy gates kept separately. */
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { cardDefsFor, TALISMAN_CARD_OVERRIDES } from "../../src/content/data/talisman-cards";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { SURVIVAL, TALISMAN_RULES } from "../../src/content/rules";
import type { CardId, Cast, EventOf, GradeId, SlotId, TalismanId, TrialResult, World } from "../../src/content/types";
import { cardDamagePm } from "../../src/sim/card-effects";
import { forgiveCardKey, onCardWord, onCardResolve } from "../../src/sim/card-word";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { drawTalisman, slotUpgradeFactors, stepTalismans, unlockSlot, upgradeSlot } from "../../src/sim/talismans";
import { spawnBeast } from "../../src/sim/spawn";
import { step, stepMatch } from "../../src/sim/world";
import { stepWords } from "../../src/sim/words";
import { mmToU, msToTicks } from "../../src/sim/fixed";
import { hashWorldHex, hashedFloats, HASH_SKIP } from "../../src/sim/hash";
import { createLocal, stepLocal } from "../../src/local/index";
import { healCard, onCardShieldProc } from "../../src/local/cards";
import { applyCard } from "../../src/sim/cards";
import { damagePlayer } from "../../src/local/zones";
import { earn } from "../../src/sim/economy";
import { onBreakStart, cardShopPrice } from "../../src/sim/shop";
import { stepMechanisms } from "../../src/sim/mechanisms";
import { cardParam } from "../../src/sim/card-effects";
import { makeWorld } from "./combat-fixture";
import { queue, result, setup } from "./realm-fixture";

function equipped(...ids: CardId[]) { const w = setup(); w.cards!.owned.push(...ids); unlockSlot(w, 0, 3); unlockSlot(w, 0, 4); return w; }
function target(w: World, x = 5000, z = 0) { const b = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(x), z: mmToU(z) }); b.hp = 200000; b.hpMax = 1000000; return b; }
function cast(w: World, slot: SlotId, extra: Partial<Cast> = {}): Cast {
  return { seat: 0, slot, actionId: w.casts.nextAction[0]!++, wordId: "test", tick: w.tick, channel: "typing", quality: "good",
    origin: { x: 0, z: 0 }, aim: { x: mmToU(5000), z: 0 }, state: "held", heldUntil: -1, target: null, node: null, ...extra };
}
function settle(w: World, id: TalismanId = "cloudpiercer", grade: GradeId = "heaven-sent", over: Partial<TrialResult> = {}) {
  w.tick = Math.max(w.tick, w.talismans!.realmCooldownUntil, w.talismans!.quickCooldownUntil);
  stepTalismans(w); stepWords(w);
  const uid = queue(w, id); step(w); Object.assign(w.talismans!.realm!, { kind: "scripture" });
  const scores = { "heaven-sent": [9800, 11500], mastery: [9500, 9500], adept: [9000, 7500], novice: [8000, 5000], backlash: [0, 0] };
  const [accBps, speedBps] = scores[grade]!;
  step(w, [result(uid, 0, { accBps, speedBps, longWordsCorrect: 4, ...over })]);
}
function word(w: World, slot: SlotId = 2): EventOf<"word-complete"> {
  return { type: "word-complete", tick: w.tick, seat: 0, slot, word: 0, wordId: "silver", text: "silver", grade: "perfect", errors: 0,
    wrongKeys: 0, keyTicks: 60, responseMs: 1000, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing" };
}
function snapshot(w: World, slot: 2 | 4 = 2) {
  target(w); w.skills.seats[0]!.cooldownUntil[slot] = 0;
  const c = cast(w, slot); expect(resolveCast(w, c)).toBe(true);
  return slot === 4 && w.seats[0]!.loadout.slot4 === "nguyet-nhan-lien-hoan" ? w.skills.crescents!.at(-1)!.card! : w.skills.strikes.at(-1)!.card!;
}

describe("606 four-slot card source and geometry", () => {
  it.each(Object.keys(TALISMAN_CARD_OVERRIDES) as (keyof typeof CARDS)[])("%s keeps slots/heart catalogue and identity", id => {
    for (const w of [makeWorld().world, makeWorld({ mode: "survival" }).world]) expect(cardDefsFor(w)[id]).toBe(CARDS[id]);
    const def = cardDefsFor(equipped())[id];
    for (const k of ["name", "rarity", "icon", "max", "requires"] as const) expect(def[k]).toEqual(CARDS[id][k]);
  });
  it.each([["piercing-thread", 2, 150], ["heaven-seal", 4, 150], ["tide-crescent", 4, 120]] as const)("%s uses the matching ordinary source", (id, slot, pm) => {
    const w = equipped(id); if (id === "tide-crescent") w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    expect(cardDamagePm(w, 0, `slot${slot}`)).toBe(pm);
    for (const s of ["slot1", "slot5", "auto", "mechanism"] as const) expect(cardDamagePm(w, 0, s)).toBe(0);
    expect(cardDamagePm(w, 1, `slot${slot}`)).toBe(0);
  });
  it("Tide does not buff the zone; Heaven Seal does not buff Crescent", () => {
    const w = equipped("tide-crescent"); expect(cardDamagePm(w, 0, "slot4")).toBe(0);
    w.cards!.owned.splice(0, 1, "heaven-seal"); w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    expect(cardDamagePm(w, 0, "slot4")).toBe(0);
  });
  it("Piercing extends the line by 2m; Echo is 40% at +18 ticks", () => {
    const w = equipped("piercing-thread", "echo-thread"); snapshot(w);
    expect(w.skills.strikes).toHaveLength(2); const [a, b] = w.skills.strikes;
    expect(a!.to.x).toBe(mmToU(16000)); expect(b!.tick - a!.tick).toBe(18); expect(b!.echoFactorPm).toBe(400);
  });
  it("Lotus adds a block and 0.5m push on ordinary ward", () => {
    const w = equipped("lotus-ward"), b = target(w, 1000); expect(resolveCast(w, cast(w, 3))).toBe(true);
    expect(w.wards.list[0]!.charges).toBe(SURVIVAL.ward.blocks + 1); expect(b.x).toBe(mmToU(SURVIVAL.ward.pushMm + 500));
    expect(w.skills.strikes).toEqual([]);
  });
  it("Heaven Seal adds one meter to the ordinary zone", () => {
    const w = equipped("heaven-seal"); snapshot(w, 4); stepSkills(w);
    expect(w.skills.zones[0]!.radiusU).toBe(mmToU(8000));
    expect(w.skills.zones[0]!.stakeRadiusU).toBe(mmToU(3000));
    expect(w.skills.zones[0]!.fallRadiusU).toBe(mmToU(10000));
  });
});

describe("606 settlement persists temporary slot rewards", () => {
  it.each([["flawless-edge", 180, 1000, 1000], ["severing-truth", 0, 1400, 1000], ["deep-incantation", 200, 1000, 1200],
    ["scholars-echo", 200, 1000, 1000], ["heaven-splitting-prose", 0, 1400, 1000]] as const)("%s reaches the upgraded slot then expires", (id, damage, crit, size) => {
    const w = equipped(id); settle(w); const at = w.tick - 1;
    expect(w.cards!.slotBuffs?.[0]?.[2]).toMatchObject({ untilTick: at + msToTicks(20000), damagePm: damage, critPm: crit, sizePm: size });
    const c = snapshot(w); expect(cardDamagePm(w, 0, "slot2", c)).toBe(damage); expect(c.critPm).toBe(crit);
    expect(cardDamagePm(w, 0, "slot4", snapshot(w, 4))).toBe(0);
    w.tick = at + msToTicks(id === "heaven-splitting-prose" ? 10000 : 20000);
    const expired = snapshot(w); expect(expired.critPm).toBe(1000); expect(cardDamagePm(w, 0, "slot2", expired)).toBe(0);
  });
  it("writes the actual fallback slot, including newly unlocked slots; all-maxed cannot buff slot2", () => {
    const w = equipped("flawless-edge"); for (let n = 0; n < 3; n++) upgradeSlot(w, 0, 2, "mastery");
    settle(w); expect(w.cards!.slotBuffs?.[0]?.[3]?.damagePm).toBe(180); expect(w.cards!.slotBuffs?.[0]?.[2]).toBeUndefined();
    const fresh = setup(); fresh.cards!.owned.push("deep-incantation"); settle(fresh, "swordfall-formation");
    expect(fresh.cards!.slotBuffs?.[0]?.[3]?.sizePm).toBe(1200);
    for (const slot of [3, 4] as const) while (upgradeSlot(w, 0, slot, "mastery")) { /* cap */ }
    delete w.cards!.slotBuffs; settle(w); expect(w.cards!.slotBuffs).toBeUndefined();
  });
  it("Insight rewards only the second consecutive Mastery and lower grades reset it", () => {
    const w = equipped("insight-resonance"); settle(w); expect(snapshot(w).bonusPm).toBe(0);
    settle(w); expect(snapshot(w).bonusPm).toBe(150); settle(w, "cloudpiercer", "adept"); expect(snapshot(w).bonusPm).toBe(0);
  });
  it("Backlash never writes buffs; errors prevent Flawless and Ember", () => {
    const w = equipped("flawless-edge", "ember-ink"); settle(w, "cloudpiercer", "mastery", { slips: 1 });
    expect(snapshot(w).bonusPm).toBe(0); expect(snapshot(w).perfect).toBe(false);
    const b = equipped("deep-incantation"); settle(b, "cloudpiercer", "backlash", { quit: true }); expect(b.cards!.slotBuffs).toBeUndefined();
  });
  it("Deep size multiplies the grade size but never exceeds +350 permille, without changing upgrade factors", () => {
    const w = equipped("deep-incantation"); settle(w); settle(w); settle(w);
    const factors = slotUpgradeFactors(w, 0, 2); snapshot(w); const strike = w.skills.strikes.at(-1)!;
    expect(strike.slotDamagePm).toBe(factors.damagePm); expect(strike.slotSizePm! * strike.card!.areaPm / 1000).toBeLessThanOrEqual(1350);
    expect(strike.slotSizePm! * strike.card!.areaPm / 1000).toBe(1350);
  });
  it("Grand Lexicon fires once around the hero on Heaven Scripture Mastery", () => {
    const w = equipped("grand-lexicon"), b = target(w, 3000), out = target(w, 4001);
    settle(w, "celestial-sword-rain", "mastery"); expect(b.hp).toBeLessThan(200000); expect(out.hp).toBe(200000);
    expect(w.events.drain().filter(e => e.type === "card-proc" && e.kind === "grand-lexicon")).toHaveLength(1);
    expect(w.cards!.lastTrial?.[0]).toMatchObject({ kind: "scripture", longWordsCorrect: 4 });
  });
});

describe("606 ordinary slot proc effects and shared ceilings", () => {
  it("Flowing Qi uses the trigger streak for ordinary slot damage and speed", () => {
    const w = equipped("flowing-qi"); for (let i = 0; i < 10; i++) onCardWord(w, word(w), i);
    const c = snapshot(w); expect(cardDamagePm(w, 0, "slot2", c)).toBe(100);
    const l = createLocal(0, w.stage, w.gPm, "survival"), x = l.x; stepLocal(l, w, [{ type: "arrows", mask: 8 }]); expect(l.x - x).toBe(5600);
  });
  it.each([2, 3, 4] as const)("Arcing and Afterglow trigger on slot %i; Ember uses latest perfect trial for 20s", slot => {
    const w = equipped("arcing-qi", "afterglow-blades", "ember-ink"); settle(w); const b = target(w), b2 = target(w, 6000), out = target(w, 10000);
    expect(resolveCast(w, cast(w, slot))).toBe(true); expect(b.hp).toBeLessThan(200000); expect(b2.hp).toBeLessThan(200000); expect(out.hp).toBe(200000);
    expect(w.cards!.counters.afterglowUntil).toBe(w.tick + 360);
    if (slot === 2) { for (let i = 0; i < 73; i++) { w.tick++; stepSkills(w); } expect(w.cards!.burns!.length).toBeGreaterThan(0); }
    w.tick = w.cards!.perfectUntilTick!; expect(snapshot(w).perfect).toBe(false);
  });
  it("Storm explodes once per ordinary slot cast against a burning beast", () => {
    const w = equipped("ember-ink", "arcing-qi", "storm-verse"); settle(w); target(w); snapshot(w);
    for (let i = 0; i < 73; i++) { w.tick++; stepSkills(w); }
    w.skills.seats[0]!.cooldownUntil[2] = 0; snapshot(w);
    expect(w.events.drain().filter(e => e.type === "card-proc" && e.kind === "storm-verse")).toHaveLength(1);
  });
  it.each(["cull-the-weak", "array-resonance", "glass-meridian", "eternal-flow"] as const)("%s reaches ordinary attacks", id => {
    const w = equipped(id), b = target(w); Object.assign(w.mechanisms.slots[0]!, { mech: "kiem-thung" }); w.cards!.counters.shield = 1;
    const c = snapshot(w); expect(cardDamagePm(w, 0, "slot2", c, b)).toBe(({ "cull-the-weak": 200, "array-resonance": 60, "glass-meridian": 220, "eternal-flow": 200 })[id]);
  });
  it("all card damage, including trial buffs, shares the +400 permille bucket", () => {
    const w = equipped("flawless-edge", "flawless-edge", "piercing-thread", "piercing-thread", "deep-incantation", "scholars-echo", "insight-resonance", "flowing-qi", "glass-meridian", "cull-the-weak", "array-resonance", "eternal-flow");
    Object.assign(w.mechanisms.slots[0]!, { mech: "kiem-thung" }); settle(w); settle(w); for (let i = 0; i < 10; i++) onCardWord(w, word(w), i);
    w.cards!.counters.shield = 1; const c = snapshot(w), b = target(w);
    expect(c.bonusPm).toBeGreaterThan(400); expect(cardDamagePm(w, 0, "slot2", c, b)).toBe(400);
    expect(cardDamagePm(w, 0, "slot1", c, b)).toBe(0); expect(cardDamagePm(w, 0, "mechanism", c, b)).toBe(0);
  });
  it("Scribe and Eternal excess healing share 200 permille per wave", () => {
    const w = equipped("scribes-blessing", "eternal-flow"), l = createLocal(0, w.stage, w.gPm, "survival"); l.hp = l.hpMax - 10;
    for (let n = 0; n < 10; n++) onCardShieldProc(l, w, { type: "card-proc", tick: w.tick, seat: 0, kind: "scribes-blessing" });
    expect(l.survival!.cards!.healX10000).toBe(l.hpMax * 200 * 10); expect(l.shield).toBe(95);
    expect(healCard(l, w, 99999999, "jade-dew")).toBe(0); expect(l.shield).toBe(95);
  });
  it("ordinary slot card metadata never grants talisman kill attribution", () => {
    const w = equipped("ember-ink"); settle(w); const b = target(w); b.hp = 1;
    const c = cast(w, 2); expect(resolveCast(w, c)).toBe(true); expect(c.talisman).toBeUndefined();
    for (let t = 0; t < 73; t++) { w.tick++; stepSkills(w); }
    expect(b.alive).toBe(false); expect(w.talismans!.kills[b.serial]!.talisman).toBe(false);
  });
  it("an unresolved cast cannot proc, and a delayed snapshot survives expiry", () => {
    const w = equipped("flawless-edge", "afterglow-blades"); settle(w); const until = w.cards!.slotBuffs![0]![2]!.untilTick;
    expect(resolveCast(w, cast(w, 2, { aim: null }))).toBe(false); expect(w.cards!.counters.afterglowUntil).toBeUndefined();
    w.tick = until - 1; const c = snapshot(w); w.tick = until; expect(cardDamagePm(w, 0, "slot2", c)).toBe(180); expect(snapshot(w).bonusPm).toBe(0);
  });
});

/** Every catalogue entry must change an observable gameplay result, not just a stored buff. */
function exercise600(id: CardId, enabled: boolean, crescent: boolean): string {
  const w = equipped(), l = createLocal(0, w.stage, w.gPm, "survival");
  if (crescent) w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
  const observed: unknown[] = [];
  function flush() {
    w.events.endTick?.(); w.tick++; stepLocal(l, w, []);
    for (const e of w.events.drain()) {
      if (e.type === "hit") observed.push(["hit", e.source, e.amount]);
      if (e.type === "card-proc") observed.push(["proc", e.kind]);
      if (e.type === "ward") observed.push(["ward", e.stage, e.charges]);
    }
  }
  function pick(card: CardId) {
    w.phase = "break";
    const words = w.header.deck.slice(0, 3).map(({ wordId, text }) => ({ wordId, text }));
    w.cardOffer = { seat: 0, pick: ++w.cards!.pick, ids: [card, "calm-mind", "jade-dew"],
      words: [words[0]!, words[1]!, words[2]!], renewsThisBreak: 0 };
    applyCard(w, { type: "card", seat: 0, pick: w.cards!.pick, choice: card }); flush(); w.phase = "wave";
  }
  const dependencies: Partial<Record<CardId, CardId[]>> = {
    "shatter-armor": ["severing-truth"], "tribulation-conduit": ["ember-ink", "arcing-qi"],
    "storm-verse": ["ember-ink", "arcing-qi"], "eternal-flow": ["unbroken-barrier", "jade-dew"],
    "heaven-splitting-prose": ["deep-incantation", "severing-truth"],
  };
  for (const dep of dependencies[id] ?? []) pick(dep);
  if (enabled) pick(id);
  w.tick = 100; l.tick = 100;
  // Formation Gift must be picked before placing a mechanism to exercise its currency path.
  Object.assign(w.mechanisms.slots[0]!, { mech: "kiem-thung", level: 1, axisPm: { x: 1000, z: 0 } });
  target(w, 3000); target(w, 3500); target(w, 5000, 1000); target(w, 14000, 1000);
  for (const talisman of ["cloudpiercer", "cloudpiercer", "celestial-sword-rain", "celestial-sword-rain"] as const) {
    w.talismans!.realmCooldownUntil = 0; w.talismans!.quickCooldownUntil = 0;
    settle(w, talisman, id === "heaven-splitting-prose" ? "mastery" : "heaven-sent"); stepLocal(l, w, []);
  }
  l.hp = 200; w.cards!.counters.shield = 1;
  const start = w.tick;
  for (let t = 0; t < 600; t++) {
    w.tick = start + t;
    if (t % 15 === 0) { const e = word(w); w.events.push(e); onCardWord(w, e, t); }
    if (t === 0) observed.push(["forgive", forgiveCardKey(w, 0), cardShopPrice(w, 0, 100)]);
    if (t === 0 || t === 400) resolveCast(w, cast(w, 2));
    if (t === 40) resolveCast(w, cast(w, 3));
    if (t === 80) resolveCast(w, cast(w, 4));
    // Refill the corridor after Cloudpiercer clears it, including a target at the wide volley edge.
    if (t === 120) { target(w, 3000); target(w, 14000, 1000); resolveCast(w, cast(w, 1)); }
    if (t === 399) target(w, 3000);
    if (t === 200) { damagePlayer(l, 50, w); earn(w, 0, 100, "kill"); }
    if (t === 550) {
      onBreakStart(w); w.events.push({ type: "phase", tick: w.tick, phase: "break", wave: w.waves.index, endsAtTick: w.tick + 900 });
    }
    stepSkills(w); stepMechanisms(w); flush();
    if (t % 40 === 0) observed.push([l.hp, l.hpMax, l.shield, l.x, l.z]);
  }
  // A boundary roll observes Seeker's relative chance through the real drop routine.
  let draws = 0;
  const drop = drawTalisman("small", { int: (min: number) => ++draws === 1 ? TALISMAN_RULES.drop.small.chanceBps : min },
    { chanceBonusBps: cardParam(w, "talisman-seeker", "chanceBonusBps") });
  observed.push([drop !== null, w.economy.wallets[0]!.linhSa, w.talismans!.pityHalf, w.talismans!.pouchSize[0],
    w.talismans!.realmCooldownUntil, l.hp, l.shield, w.wards.list.map(x => [x.charges, x.radiusU]),
    w.skills.strikes.map(x => [x.source, x.to.x, x.to.z])]);
  expect(hashedFloats(w, HASH_SKIP, "world")).toEqual([]);
  return JSON.stringify(observed);
}

describe("606 no dead cards: full catalogue, two loadouts, 600 simulated ticks each", () => {
  const ids = Object.keys(cardDefsFor(setup())) as CardId[];
  it("covers all 44 talisman cards", () => expect(ids).toHaveLength(44));
  it.each(ids)("%s has an observable trigger in at least one four-slot loadout", id => {
    const results = [false, true].map(crescent => exercise600(id, true, crescent) !== exercise600(id, false, crescent));
    expect(results.some(Boolean), id).toBe(true);
  });
});
