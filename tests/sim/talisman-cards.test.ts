import { trialCopy } from "../../src/ui/run-cards-art";
/** T7: the talisman overlay must never replace the legacy catalogue or its rules. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS, cardDefsFor } from "../../src/content/data/talisman-cards";
import { GRADES, TALISMANS } from "../../src/content/data/talismans";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { CARDS_RULES, TALISMAN_RULES, contentHash } from "../../src/content/rules";
import type { BaseCardId, CardId, Cast, EventOf, GradeId, TalismanId, TrialResult, World } from "../../src/content/types";
import { RngStream } from "../../src/kit/platform/rng";
import { createLocal, stepLocal } from "../../src/local/index";
import { healCard, onCardShieldProc } from "../../src/local/cards";
import { cardDamagePm, cardParam } from "../../src/sim/card-effects";
import { onCardHit, onCardResolve, onCardWord, onCardTrialApplied, talismanSlotCard } from "../../src/sim/card-word";
import { applyCard, drawOffer } from "../../src/sim/cards";
import { bucketPm, scaleHit, wHpOf } from "../../src/sim/combat";
import { mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { acceptTrialResult, copyTrialResult, gradeTrial, onTrialGraded } from "../../src/sim/realm";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { drawTalisman, dropTalisman, startRealmCooldown, stepTalismans } from "../../src/sim/talismans";
import { applyCommand, step, stepMatch } from "../../src/sim/world";
import { cardDescription, cardIconId, cardIconScale, TALISMAN_CARD_ICON_FALLBACK } from "../../src/ui/run-cards";
import { makeWorld } from "./combat-fixture";
import { queue, result, setup } from "./realm-fixture";

function equipped(...ids: CardId[]): World { const w = setup(); w.cards!.owned.push(...ids); return w; }
function target(w: World, x = 3000, z = 0) {
  const b = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(x), z: mmToU(z) });
  b.hp = b.hpMax = 100000; return b;
}
function word(over: Partial<EventOf<"word-complete">> = {}): EventOf<"word-complete"> {
  return { type: "word-complete", tick: 0, seat: 0, slot: 2, word: 0, wordId: "silver", text: "silver", grade: "perfect", errors: 0,
    wrongKeys: 0, keyTicks: 60, responseMs: 1000, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing", ...over };
}
function graded(w: World, id: TalismanId = "cloudpiercer", grade: GradeId = "mastery", over: Partial<TrialResult> = {}): Cast {
  w.talismans!.pouch[0]!.splice(0);
  const uid = queue(w, id); step(w);
  const realm = w.talismans!.realm!;
  Object.assign(realm, { kind: "scripture" });
  realm.results[0] = result(uid, 0, { accBps: GRADES[grade].accBps, speedBps: GRADES[grade].speedBps, ...over });
  const card = onTrialGraded(w, realm, { grade, accBps: realm.results[0].accBps, speedBps: realm.results[0].speedBps }, 100);
  delete w.talismans!.realm;
  const def = SCHOOL_KIEM.find(s => s.id === TALISMANS[id].skillId)!;
  return { seat: 0, slot: def.slot as Cast["slot"], talisman: id, gradeDamagePm: GRADES[grade].damagePm, gradeSizePm: GRADES[grade].sizePm,
    actionId: 100, wordId: "", tick: w.tick, channel: "typing", quality: "good", origin: { x: 0, z: 0 }, aim: { x: mmToU(5000), z: 0 },
    state: "resolved", heldUntil: -1, target: null, node: null, ...(card ? { card } : {}) };
}

describe("T7 catalogue, draw and view boundaries", () => {
  it("keeps the original 39-card catalogue while the art manifest adds five dedicated icons", () => {
    const w = makeWorld({ mode: "survival" }).world;
    expect(cardDefsFor(w)).toBe(CARDS);
    expect(cardDefsFor(makeWorld().world)).toBe(CARDS);
    const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8"));
    expect(Object.keys(manifest.icons).sort()).toEqual([...Object.keys(CARDS), ...Object.keys(TALISMAN_CARD_ICON_FALLBACK)].sort());
    expect(Object.keys(CARDS)).toHaveLength(39);
  });
  it.each(Object.keys(TALISMAN_CARD_OVERRIDES) as BaseCardId[])("overlays %s only in talisman; legacy params/text stay intact", id => {
    const w = equipped(id), old = makeWorld({ mode: "survival" }).world;
    expect(cardDefsFor(old)[id]).toBe(CARDS[id]);
    expect(cardDefsFor(w)[id].params).toEqual(TALISMAN_CARD_OVERRIDES[id]!.params);
    expect(cardDefsFor(w)[id].description).toBe(TALISMAN_CARD_OVERRIDES[id]!.description);
    expect(cardDescription(w, id)).toBe(trialCopy[id] ?? TALISMAN_CARD_OVERRIDES[id]!.description);
    expect(cardDefsFor(old)[id]).toBe(CARDS[id]);
    expect(cardDefsFor(w)[id].max).toBe(CARDS[id].max);
    expect(cardDefsFor(w)[id].passiveDamage).toBe(CARDS[id].passiveDamage);
  });
  it("offers all five new cards only through talisman defs, preserving C1 rarity and gating", () => {
    const w = equipped(), defs = cardDefsFor(w), seen = new Set<CardId>();
    const counts = { common: 0, rare: 0, legendary: 0 }, rng = new RngStream(577);
    for (let i = 0; i < 10000; i++) {
      const offer = drawOffer([], 3, true, rng, defs);
      expect(new Set(offer).size).toBe(3);
      for (const id of offer) { counts[defs[id]!.rarity]++; seen.add(id); }
    }
    for (const [rarity, pm] of Object.entries(CARDS_RULES.rarityPm)) expect(Math.abs(counts[rarity as keyof typeof counts] / 30000 - pm / 1000)).toBeLessThanOrEqual(.01);
    for (const id of Object.keys(TALISMAN_NEW_CARDS) as CardId[]) {
      expect(seen.has(id)).toBe(true); expect(cardDefsFor(makeWorld().world)[id]).toBeUndefined();
    }
    expect(drawOffer([], 5, false, new RngStream(1), defs).some(id => defs[id]!.rarity === "legendary")).toBe(true);
    for (let i = 0; i < 100; i++) for (const id of drawOffer([], 1, false, rng, defs)) {
      expect(defs[id]!.rarity).not.toBe("legendary"); expect(defs[id]!.passiveDamage).toBe(false);
    }
  });
  it("resolves the five dedicated talisman icons", () => {
    const manifest = JSON.parse(readFileSync("public/assets/immortality-cultivation/ui/cards/manifest.json", "utf8"));
    for (const [id, base] of Object.entries(TALISMAN_CARD_ICON_FALLBACK)) {
      expect(cardIconId(id as CardId)).toBe(base); expect(manifest.icons[base]).toBeTruthy();
      expect(cardIconScale(id as CardId)).toBeGreaterThan(0);
      expect(base).toBe(id);
      expect(manifest.icons[id]).toMatch(new RegExp("/cards/(crystal/)?" + id + "[.]webp$"));
    }
  });
});

describe("T7 legacy cast helpers and trial arithmetic (not called by 599 settle)", () => {
  it.each<[CardId, "slot2" | "slot4", number]>([["piercing-thread", "slot2", 150], ["heaven-seal", "slot4", 150],
    ["tide-crescent", "slot4", 120]])("maps %s through ordinary %s rather than talisman tier", (card, source, pm) => {
    const w = equipped(card);
    if (card === "tide-crescent") w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    expect(cardDamagePm(w, 0, source)).toBe(pm);
    expect(cardDamagePm(w, 0, "slot5")).toBe(0); expect(cardDamagePm(w, 0, "slot1")).toBe(0);
  });
  it("Piercing Thread adds 2m; Echo Thread adds a 40% cloudpiercer at +300ms", () => {
    const w = equipped("piercing-thread", "echo-thread"), c = graded(w); resolveCast(w, c);
    expect(w.skills.strikes).toHaveLength(2);
    expect(w.skills.strikes[0]!.to.x).toBe(mulDiv(mmToU(16000), GRADES.mastery.sizePm, 1000));
    expect(w.skills.strikes[1]!.tick - w.skills.strikes[0]!.tick).toBe(18);
    expect(w.skills.strikes[1]!.echoFactorPm).toBe(400);
    const other = equipped("echo-thread"); resolveCast(other, graded(other, "sword-ward")); expect(other.skills.strikes).toHaveLength(0);
  });
  it("Lotus Ward adds a grade block and 0.5m push to Sword Ward", () => {
    const w = equipped("lotus-ward"), b = target(w, 1000); resolveCast(w, graded(w, "sword-ward"));
    expect(w.wards.list[0]!.charges).toBe(TALISMAN_RULES.guard.swordWardBlocks.mastery + 1);
    expect(b.x).toBe(mmToU(3000));
  });
  it("Heaven Seal adds 1m radius at contact", () => {
    const w = equipped("heaven-seal"), c = graded(w, "celestial-sword-rain");
    const b = target(w, 5000, 8000); resolveCast(w, c); w.tick = w.skills.strikes[0]!.tick; stepSkills(w);
    expect(b.hp).toBeLessThan(b.hpMax);
  });
  it("Qi Circulation changes only the shared realm clock to 24s; quick stays 12s", () => {
    const w = equipped("qi-circulation"); startRealmCooldown(w, false); startRealmCooldown(w, true);
    expect(w.talismans!.realmCooldownUntil).toBe(w.tick + 1440); expect(w.talismans!.quickCooldownUntil).toBe(w.tick + 720);
  });
  it("Flawless Edge reads the trial's errors, not the trigger word", () => {
    const w = equipped("flawless-edge"); expect(graded(w).card!.bonusPm).toBe(180);
    const bad = equipped("flawless-edge"); expect(graded(bad, "cloudpiercer", "mastery", { slips: 1 }).card!.bonusPm).toBe(0);
    expect(onCardWord(w, word(), 1)).toBeUndefined();
  });
  it.each<[CardId, GradeId, number]>([["severing-truth", "mastery", 1000], ["severing-truth", "heaven-sent", 1400],
    ["heaven-splitting-prose", "adept", 1000], ["heaven-splitting-prose", "mastery", 1400]])("%s uses team grade %s for crit", (id, grade, crit) => {
    const w = equipped(id); expect(graded(w, "cloudpiercer", grade).card!.critPm).toBe(crit);
  });
  it("Mirror Focus grants eight half-points only for perfect 6+ letter trigger words", () => {
    const w = equipped("mirror-focus"); onCardWord(w, word({ text: "silver" }), -1); expect(w.talismans!.pityHalf).toBe(8);
    onCardWord(w, word({ text: "short" }), -1); onCardWord(w, word({ wrongKeys: 1 }), -1); onCardWord(w, word({ slot: 1 }), -1);
    expect(w.talismans!.pityHalf).toBe(8); expect(w.skills.seats[0]!.cooldownUntil).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("Flowing Qi keeps the trigger-word streak and applies damage to the ordinary slot cast", () => {
    const w = equipped("flowing-qi"); for (let i = 0; i < 10; i++) onCardWord(w, word(), -1);
    expect(talismanSlotCard(w, { ...graded(w), talisman: undefined })!.bonusPm).toBe(100);
    const local = createLocal(0, w.stage, w.gPm, "survival"), x = local.x; stepLocal(local, w, [{ type: "arrows", mask: 8 }]);
    expect(local.x - x).toBe(5600);
  });
  it("Swift Brush uses the team speed boundary and never doubles trigger counters", () => {
    const w = equipped("swift-brush"); onCardWord(w, word(), -1); expect(w.talismans!.pityHalf).toBe(0);
    graded(w, "cloudpiercer", "mastery", { speedBps: 11499 }); expect(w.talismans!.pityHalf).toBe(0);
    graded(w, "cloudpiercer", "mastery", { speedBps: 11500 }); expect(w.talismans!.pityHalf).toBe(40);
    graded(w, "cloudpiercer", "backlash", { speedBps: 11500 }); expect(w.talismans!.pityHalf).toBe(80);
  });
  it.each<GradeId>(["adept", "mastery", "heaven-sent"])("Deep Incantation uses %s for damage and area", grade => {
    const w = equipped("deep-incantation"), c = graded(w, "cloudpiercer", grade), pass = grade !== "adept";
    expect(c.card!.bonusPm).toBe(pass ? 200 : 0); expect(c.card!.areaPm).toBe(pass ? 1200 : 1000);
  });
  it.each([0, 1, 3, 4, 18])("Scholar's Echo grants 50 permille per correct long word (%i), capped at 200", n => {
    const w = equipped("scholars-echo"), c = graded(w, "cloudpiercer", "mastery", { longWordsCorrect: n });
    expect(c.card!.bonusPm).toBe(Math.min(200, n * 50)); resolveCast(w, c); expect(w.skills.strikes).toHaveLength(1);
  });
  it("Grand Lexicon emits one 4W/4m scripture wave for a Heaven Mastery trial", () => {
    const w = equipped("grand-lexicon"), c = graded(w, "celestial-sword-rain"); const b = target(w, 0, 3999), outside = target(w, 0, 4001);
    const hp = b.hp; onCardTrialApplied(w, 0, c.card!); expect(hp - b.hp).toBe(scaleHit(w, 0, wHpOf(w, 400), null, "slot2", null, c.card, b));
    expect(outside.hp).toBe(outside.hpMax);
    const no = equipped("grand-lexicon"), t = target(no); resolveCast(no, graded(no)); expect(t.hp).toBe(t.hpMax);
  });
  it("Ember Ink, Cull, Array and Glass apply only to attributed talisman attacks, within 400 permille", () => {
    const w = equipped("ember-ink", "cull-the-weak", "array-resonance", "glass-meridian");
    const c = graded(w); const b = target(w); b.hp = 20000;
    Object.assign(w.mechanisms.slots[0]!, { mech: "kiem-thung" });
    expect(cardDamagePm(w, 0, "slot2", c.card, b)).toBe(400); expect(bucketPm(w, 0, "slot2", c.card, b)).toBeLessThanOrEqual(500);
    expect(cardDamagePm(w, 0, "mechanism", c.card, b)).toBe(0); expect(cardDamagePm(w, 0, "slot2", undefined, b)).toBe(400);
    onCardHit(w, b, 0, 10, c.card); expect(w.cards!.burns).toHaveLength(1);
  });
  it("caps stacked trial, long-word, streak and static rewards together at 400 permille", () => {
    const w = equipped("flawless-edge", "flawless-edge", "piercing-thread", "piercing-thread", "glass-meridian", "deep-incantation", "scholars-echo", "insight-resonance", "flowing-qi");
    for (let i = 0; i < 10; i++) onCardWord(w, word(), -1);
    graded(w); const c = graded(w, "cloudpiercer", "mastery", { longWordsCorrect: 18 });
    expect(c.card!.bonusPm).toBe(910); expect(cardDamagePm(w, 0, "slot2", c.card)).toBe(400);
    expect(cardDamagePm(w, 0, "slot1", c.card)).toBe(0);
    expect(cardDamagePm(w, 0, "mechanism", c.card)).toBe(0);
  });
  it("Arcing Qi attacks two beasts on every talisman cast, including guard casts", () => {
    const w = equipped("arcing-qi"), c = graded(w, "sword-ward"), a = target(w), b = target(w, 6000), outside = target(w, 10000);
    resolveCast(w, c); expect(a.hp).toBeLessThan(a.hpMax); expect(b.hp).toBeLessThan(b.hpMax); expect(outside.hp).toBe(outside.hpMax);
  });
  it("Storm Verse and Eternal Flow retain their duo effects on trial casts", () => {
    const w = equipped("storm-verse", "arcing-qi", "ember-ink", "eternal-flow"); const a = target(w), b = target(w, 4000);
    w.cards!.counters.shield = 1; const c = graded(w); expect(talismanSlotCard(w, c)!.bonusPm).toBe(200);
    onCardHit(w, a, 0, 10, c.card); onCardResolve(w, c);
    expect(w.events.drain().filter(e => e.type === "card-proc" && e.kind === "storm-verse")).toHaveLength(1);
    expect(b.hp).toBeLessThan(b.hpMax);
  });
});

describe("T7 five new cards and shared caps", () => {
  it("Talisman Seeker scales drop chance relatively; Tide Crescent reweights spirit without extra RNG draws", () => {
    const forced = (roll: number) => { const calls: [number, number][] = []; return { calls, int: (min: number, max: number) => { calls.push([min, max]); return calls.length === 1 ? roll : min; } }; };
    const roll = Math.floor(TALISMAN_RULES.drop.small.chanceBps * 1.1);
    const old = forced(roll), seeker = forced(roll);
    expect(drawTalisman("small", old)).toBeNull();
    expect(drawTalisman("small", seeker, { chanceBonusBps: 2500 })).not.toBeNull(); expect(seeker.calls).toHaveLength(3);
    const tide = forced(0); drawTalisman("small", tide, { spiritWeightBonusBps: 3000 });
    expect(tide.calls[1]![1]).toBe(10000 + Math.floor(TALISMAN_RULES.drop.small.tierWeightsBps.spirit * .3) - 1);
    expect(cardParam(equipped("talisman-seeker"), "talisman-seeker", "chanceBonusBps")).toBe(2500);
  });
  it.each([false, true])("Scribe's Blessing shares healCard's wave budget; Blood Ink=%s", blood => {
    const w = equipped("scribes-blessing", ...(blood ? ["blood-ink" as const] : [])), local = createLocal(0, w.stage, w.gPm, "survival");
    local.hp = 100; const cap = blood ? 300 : 200;
    healCard(local, w, local.hpMax * 180 * 10, "blood-drinker");
    for (let i = 0; i < 4; i++) onCardShieldProc(local, w, { type: "card-proc", tick: w.tick, seat: 0, kind: "scribes-blessing" });
    expect(local.survival!.cards!.healX10000).toBe(local.hpMax * cap * 10);
    expect(local.hp).toBe(100 + Math.floor(local.hpMax * cap / 1000));
  });
  it("Scribe's Blessing emits a proc at team Mastery and not at Adept", () => {
    const w = equipped("scribes-blessing"); graded(w, "cloudpiercer", "adept");
    expect(w.events.drain().some(e => e.type === "card-proc" && e.kind === "scribes-blessing")).toBe(false);
    graded(w); expect(w.events.drain().some(e => e.type === "card-proc" && e.kind === "scribes-blessing")).toBe(true);
  });
  it("Scribe's Blessing heals through the real closing-tick event boundary, once", () => {
    const w = equipped("scribes-blessing"), local = createLocal(0, w.stage, w.gPm, "survival"); local.hp = 100;
    const uid = queue(w); stepMatch(w, local, [], []); stepMatch(w, local, [], [result(uid)]);
    stepLocal(local, w, []); expect(local.hp).toBe(160);
    stepLocal(local, w, []); expect(local.hp).toBe(160);
    expect(local.survival!.cards!.healX10000).toBe(600000);
  });
  it("Afterglow Blades widens slot 1 by 30% for 6000ms without changing damage or sword count", () => {
    const w = equipped("afterglow-blades"), c = graded(w); resolveCast(w, c);
    expect(w.cards!.counters.afterglowUntil).toBe(w.tick + msToTicks(6000));
    expect(cardDamagePm(w, 0, "slot1", c.card)).toBe(0);
    target(w); const at = w.tick, b = target(w, 10000, 1000);
    const volley: Cast = { ...c, slot: 1, talisman: undefined, gradeDamagePm: undefined, gradeSizePm: undefined, card: undefined };
    resolveCast(w, volley); const hits = w.skills.strikes.filter(s => s.source === "slot1"); expect(hits).toHaveLength(5);
    for (w.tick = at; w.tick <= hits.at(-1)!.tick; w.tick++) stepSkills(w);
    expect(b.hp).toBeLessThan(b.hpMax);
  });
  it("Afterglow Blades restores the original hit width at the six-second deadline", () => {
    const w = equipped("afterglow-blades"), c = graded(w); resolveCast(w, c);
    w.skills.strikes.splice(0); w.tick = w.cards!.counters.afterglowUntil!;
    target(w); const b = target(w, 10000, 1000);
    const volley: Cast = { ...c, slot: 1, talisman: undefined, gradeDamagePm: undefined, gradeSizePm: undefined, card: undefined };
    resolveCast(w, volley); const end = w.skills.strikes.at(-1)!.tick;
    for (; w.tick <= end; w.tick++) stepSkills(w);
    expect(b.hp).toBe(b.hpMax);
  });
  it("Talisman Pouch grows to four through a real card pick and retains the one-Heaven cap", () => {
    const w = equipped(); w.phase = "break";
    w.cardOffer = { seat: 0, pick: 1, ids: ["talisman-pouch", "jade-dew", "iron-skin"], words: [{ wordId: w.header.deck[0]!.wordId, text: w.header.deck[0]!.text }, { wordId: w.header.deck[1]!.wordId, text: w.header.deck[1]!.text }, { wordId: w.header.deck[2]!.wordId, text: w.header.deck[2]!.text }], renewsThisBreak: 0 };
    applyCard(w, { type: "card", seat: 0, pick: 1, choice: "talisman-pouch" }); expect(w.talismans!.pouchSize[0]).toBe(4);
    w.phase = "wave";
    for (const id of ["cloudpiercer", "sword-ward", "radiant-step", "celestial-sword-rain"] as const) { dropTalisman(w, id, 0, 0, "elite"); stepTalismans(w); }
    expect(w.talismans!.pouch[0]).toHaveLength(4);
    dropTalisman(w, "celestial-sword-rain", 0, 0, "elite"); stepTalismans(w);
    expect(w.talismans!.pouch[0]!.filter(p => TALISMANS[p.talisman].tier === "heaven")).toHaveLength(1);
  });
  it("Insight Resonance rewards the second consecutive Mastery and resets on a lower grade", () => {
    const w = equipped("insight-resonance"); expect(graded(w).card!.bonusPm).toBe(0); expect(graded(w).card!.bonusPm).toBe(150);
    expect(graded(w).card!.bonusPm).toBe(0); graded(w, "cloudpiercer", "backlash"); expect(graded(w).card!.bonusPm).toBe(0);
  });
});

describe("T7 optional trial result field", () => {
  it("omits absent/zero values byte-for-byte and validates integer bounds through 18", () => {
    const w = equipped(), uid = queue(w); step(w); const realm = w.talismans!.realm!, old = result(uid);
    expect(copyTrialResult(old)).toEqual(old); expect(JSON.stringify(copyTrialResult(old))).toBe(JSON.stringify(old));
    expect(contentHash([copyTrialResult(old)])).toBe(contentHash([old]));
    expect(copyTrialResult({ ...old, longWordsCorrect: 0 })).not.toHaveProperty("longWordsCorrect");
    for (const n of [0, 18]) expect(acceptTrialResult(realm, [], { ...old, longWordsCorrect: n })).toBe(true);
    for (const n of [-1, .5, 19, NaN, Infinity]) expect(acceptTrialResult(realm, [], { ...old, longWordsCorrect: n })).toBe(false);
    expect(copyTrialResult({ ...old, longWordsCorrect: 3 }).longWordsCorrect).toBe(3);
  });
  it("uses the floored team mean, counting an absent field as zero", () => {
    const w = setup(2); w.cards!.owned.push("scholars-echo"); const uid = queue(w); step(w); const realm = w.talismans!.realm!;
    realm.results[0] = result(uid, 0, { longWordsCorrect: 7 }); realm.results[1] = result(uid, 1);
    const c = onTrialGraded(w, realm, gradeTrial(Object.values(realm.results), realm), 1)!;
    expect(c.bonusPm).toBe(150);
  });
  it("stores positive counts in hashed realm results and omits the legacy zero", () => {
    const a = setup(2), b = setup(2), uidA = queue(a), uidB = queue(b); step(a); step(b);
    applyCommand(a, result(uidA)); applyCommand(b, result(uidB, 0, { longWordsCorrect: 3 }));
    expect(a.talismans!.realm!.results[0]).not.toHaveProperty("longWordsCorrect");
    expect(b.talismans!.realm!.results[0]!.longWordsCorrect).toBe(3);
    expect(contentHash([a.talismans!.realm!.results])).not.toBe(contentHash([b.talismans!.realm!.results]));
  });
});

describe("606 real trial settlement keeps grade rewards and only Grand Lexicon can attack immediately", () => {
  it.each(["cloudpiercer", "sword-ward", "radiant-step", "swordfall-formation", "crescent-barrage", "celestial-sword-rain"] as const)("%s does not trigger any cast-linked card", id => {
    const w = equipped("afterglow-blades", "arcing-qi", "echo-thread", "grand-lexicon", "ember-ink", "storm-verse", "piercing-thread", "deep-incantation");
    const b = target(w), hp = b.hp; const uid = queue(w, id); step(w);
    step(w, [result(uid, 0, { longWordsCorrect: 8 })]);
    const lexicon = w.cards!.lastTrial?.[0]?.kind === "scripture" && w.cards!.lastTrial[0]!.tier === "heaven";
    if (lexicon) expect(b.hp).toBeLessThan(hp); else expect(b.hp).toBe(hp);
    expect(w.skills.strikes).toEqual([]); expect(w.skills.crescents ?? []).toEqual([]);
    expect(w.cards!.burns ?? []).toEqual([]); expect(w.cards!.counters.afterglowUntil ?? 0).toBe(0);
    expect(w.events.drain().some(e => e.type === "talisman-cast" || e.type === "card-proc" && ["arcing-qi", "storm-verse", "echo-thread"].includes(e.kind))).toBe(false);
    expect(w.talismans!.pouch[0]).toEqual([]);
  });
  it("Swift Brush and Scribe's Blessing still reward a real graded unlock exactly once", () => {
    const w = equipped("swift-brush", "scribes-blessing"), uid = queue(w, "swordfall-formation"); step(w); step(w, [result(uid)]);
    expect(w.talismans!.pityHalf).toBe(40);
    expect(w.talismans!.slotState[0]![3]).toEqual({ unlocked: true, level: 0, grades: [] });
    expect(w.events.drain().filter(e => e.type === "card-proc" && e.kind === "scribes-blessing")).toHaveLength(1);
  });
});
