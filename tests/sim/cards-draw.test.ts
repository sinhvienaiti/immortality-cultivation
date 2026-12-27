import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { CARDS_RULES } from "../../src/content/rules";
import type { CardId, CardRarity } from "../../src/content/types";
import { RngStream, rngState } from "../../src/kit/platform/rng";
import { createLocal } from "../../src/local/index";
import { CARDS_SEED_SALT, applyCard, createCardsState, drawOffer, openCardOffer } from "../../src/sim/cards";
import { HASH_SKIP, hashLocalHex, hashWorld, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

const cards = Object.values(CARDS);
const legendary = cards.filter((card) => card.rarity === "legendary").map((card) => card.id);
const maxed = (rarity: CardRarity): CardId[] => cards.filter((card) => card.rarity === rarity).flatMap((card) => Array<CardId>(card.max).fill(card.id));

describe("card word prefixes (585)", () => {
  const safe = ["river", "ribbon", "stone", "flame", "crane", "guard", "guardian", "pathway", "redwood", "nerve"];
  const blocked = ["pa", "pass", "passage", "passable", "re", "renew", "renewal", "renewed", "renewing", "renewable"];
  function setup(seed: number, seen = [...safe, ...blocked]) {
    const header = testHeader({ seed, mode: "survival", deck: [...seen, "unseen", "foreign", "unmet"].map(text => ({
      wordId: text, text, group: text === "unmet" ? "new" : "known", mastery: 90, recalls: 3, assumed: false,
    })) });
    const world = createWorld(stage, seed, header);
    world.phase = "break";
    world.cards!.seenWords.push(...seen.map(wordId => ({ seat: 0, wordId })), { seat: 1, wordId: "foreign" });
    world.economy.wallets[0]!.linhSa = 10000;
    world.events.drain();
    return world;
  }

  it("allows partial command prefixes on first draw and both renewals", () => {
    const world = setup(585, ["pathway", "redwood", "guard", ...blocked]);
    openCardOffer(world);
    for (let renewal = 0; renewal <= 2; renewal++) {
      expect(world.cardOffer!.words.map(word => word.text).sort()).toEqual(["guard", "pathway", "redwood"]);
      if (renewal < 2) applyCard(world, { type: "card", seat: 0, pick: 1, choice: "renew" });
    }
  });

  it("uses the existing no-offer fallback after filtering, with no RNG or learning changes", () => {
    const world = setup(585, ["river", "stone", ...blocked]);
    const before = JSON.stringify({ cards: world.cards, words: world.words.deckUse, rng: rngState(world.rng) });
    openCardOffer(world);
    expect(world.cardOffer).toBeUndefined();
    expect(world.events.drain()).toEqual([]);
    expect(JSON.stringify({ cards: world.cards, words: world.words.deckUse, rng: rngState(world.rng) })).toBe(before);
  });

  it("keeps HC1/HC8, two-letter separation and byte-identical draws across 10,000 offers", async () => {
    let samples = 0;
    const covered = new Set<string>();
    const conflicts = [];
    for (let seed = 1; samples < 10000; seed++) {
      if (seed % 25 === 0) await new Promise<void>(resolve => setImmediate(resolve));
      const a = setup(seed), b = setup(seed);
      const beforeKit = rngState(a.rng);
      const beforeLearning = JSON.stringify({ use: a.words.deckUse, newUsed: a.words.newUsed, seen: a.cards!.seenWords });
      for (let pick = 1; pick <= 6 && samples < 10000; pick++) {
        openCardOffer(a); openCardOffer(b);
        for (let renewal = 0; renewal <= 2 && samples < 10000; renewal++) {
          const offer = a.cardOffer!;
          expect(offer).toMatchObject({ pick, renewsThisBreak: renewal });
          const texts = offer.words.map(word => word.text);
          expect(new Set(texts.map(text => text.slice(0, 2))).size).toBe(3);
          const targets = [...texts, "pass", "renew"];
          for (let i = 0; i < targets.length; i++) {
            for (let j = 0; j < targets.length; j++) {
              if (i !== j && targets[i]!.startsWith(targets[j]!)) conflicts.push({ seed, pick, renewal, targets, i, j });
            }
          }
          for (const word of offer.words) {
            expect(safe).toContain(word.text);
            expect(a.header.deck).toContainEqual(expect.objectContaining(word));
            expect(a.cards!.seenWords).toContainEqual({ seat: 0, wordId: word.wordId });
          }
          expect(rngState(a.rng)).toEqual(beforeKit);
          expect(JSON.stringify({ use: a.words.deckUse, newUsed: a.words.newUsed, seen: a.cards!.seenWords })).toBe(beforeLearning);
          // JSON is the replay encoding: compare notices, offer and dedicated RNG byte for byte.
          expect(JSON.stringify({ offer, events: a.events.drain(), cards: a.cards })).toBe(JSON.stringify({ offer: b.cardOffer, events: b.events.drain(), cards: b.cards }));
          covered.add(`${pick}/${renewal}`); samples++;
          if (renewal < 2) for (const world of [a, b]) applyCard(world, { type: "card", seat: 0, pick, choice: "renew" });
        }
        for (const world of [a, b]) applyCard(world, { type: "card", seat: 0, pick, choice: "pass" });
      }
    }
    expect(conflicts).toEqual([]);
    expect(samples).toBe(10000); expect(covered.size).toBe(18);
  });
});

describe("survival card catalogue and draw (551 / WAVE_CARDS)", () => {
  it("contains all 39 stable English ids with the 18/16/5 split and five reused slot icons", () => {
    expect(cards).toHaveLength(39);
    expect(cards.filter((card) => card.rarity === "common")).toHaveLength(18);
    expect(cards.filter((card) => card.rarity === "rare")).toHaveLength(16);
    expect(legendary).toHaveLength(5);
    expect(CARDS["avarice-incense"].name).toBe("Avarice Incense");
    expect(cards.filter((card) => card.max === 2).map((card) => card.id)).toEqual([
      "piercing-thread", "lotus-ward", "tide-crescent", "heaven-seal", "flawless-edge", "iron-skin",
    ]);
    for (const [id, card] of Object.entries(CARDS)) {
      expect(card.id).toBe(id);
      expect(card.id).toBe(card.name.toLowerCase().replace(/'/g, "").replace(/ /g, "-"));
      expect(card.max).toBeGreaterThanOrEqual(1);
      for (const value of Object.values(card.params)) expect(Number.isSafeInteger(value), card.id).toBe(true);
      for (const required of card.requires ?? []) expect(cardDefsFor()[required]).toBeDefined();
    }
    const icons = cards.filter((card) => card.icon !== undefined);
    expect(icons.map((card) => card.params.slot)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(icons.map((card) => card.icon)).size).toBe(5);
    for (const card of icons) expect(existsSync(new URL(`../../public/assets/immortality-cultivation/ui/slots/icons/${card.icon}`, import.meta.url)), card.id).toBe(true);
  });

  it("uses integer HP-permille, sim u, ms and W100 for the design numbers", () => {
    expect(CARDS["wide-sky-volley"].params).toEqual({ slot: 1, widthU: 186_000, lengthBonusU: 120_000 });
    expect(CARDS["arcing-qi"].params).toEqual({ everyWords: 4, targets: 2, w100: 250 });
    expect(CARDS["jade-dew"].params).toEqual({ cleanWordHealHpPm: 4, healCapPerWaveHpPm: 120 });
    expect(CARDS["blood-drinker"].params).toEqual({ lifestealPm: 15, healCapPerSecondHpPm: 10, healCapPerWaveHpPm: 180 });
    expect(CARDS["blood-ink"].params).toEqual({ wordCostHpPm: 2, healCapPerWaveHpPm: 300, lifestealMultiplierPm: 1500 });
    expect(CARDS_RULES.rarityPm).toEqual({ common: 600, rare: 320, legendary: 80 });
    expect(CARDS_RULES.renewPrices).toEqual([0, 25, 50]);
    expect(CARDS_RULES).toMatchObject({
      offerSize: 3, guaranteedLegendaryPick: 5, maxRenewsPerBreak: 2, passLinhSa: 30,
      damageBonusMaxPm: 400, healCapPerWaveHpPm: 200, bloodInkHealCapPerWaveHpPm: 300,
      shieldCapPerWaveHpPm: 150, shieldMaxHpPm: 150, wordMinLetters: 5, wordMaxLetters: 8,
    });
    expect(hashedFloats({ CARDS, CARDS_RULES })).toEqual([]);
  });

  it("matches 60/32/8 percent within one percentage point across 10,000 offers", () => {
    const counts = { common: 0, rare: 0, legendary: 0 };
    const rng = new RngStream(551);
    for (let sample = 0; sample < 10_000; sample += 1) {
      const offer = drawOffer([], 3, true, rng);
      expect(new Set(offer).size).toBe(3);
      for (const id of offer) counts[cardDefsFor()[id]!.rarity] += 1;
    }
    for (const rarity of ["common", "rare", "legendary"] as const) {
      expect(Math.abs(counts[rarity] / 30_000 - CARDS_RULES.rarityPm[rarity] / 1000), rarity).toBeLessThanOrEqual(0.01);
    }
  });

  it.each([1, 2])("excludes legendary and all five passive-damage cards at pick %i, reweighting 600:320", (pick) => {
    expect(cards.filter((card) => card.passiveDamage).map((card) => card.id)).toEqual([
      "grand-lexicon", "ember-ink", "arcing-qi", "tribulation-conduit", "storm-verse",
    ]);
    const violations = [];
    const counts = { common: 0, rare: 0 };
    const rng = new RngStream(551 + pick);
    // Even synthetic ownership of all duo prerequisites cannot bypass the early-pick gate.
    const owned: CardId[] = ["ember-ink", "arcing-qi", "unbroken-barrier", "jade-dew", "deep-incantation", "severing-truth"];
    for (let sample = 0; sample < 10_000; sample += 1) {
      const offer = drawOffer(owned, pick, false, rng);
      for (const id of offer) {
        const card = cardDefsFor()[id]!;
        if (card.passiveDamage !== false) violations.push({ sample, id, field: "passiveDamage" });
        if (card.rarity === "legendary") violations.push({ sample, id, field: "rarity" });
        counts[card.rarity as "common" | "rare"] += 1;
      }
    }
    expect(violations).toEqual([]);
    expect(Math.abs(counts.common / 30_000 - 600 / 920)).toBeLessThanOrEqual(0.01);
  });

  it("draws identical offers and RNG states for the same seed and sequence, including renewals", () => {
    const a = createCardsState(1234);
    const b = createCardsState(1234);
    for (let pick = 1; pick <= 6; pick += 1) {
      for (let renewal = 0; renewal <= 2; renewal += 1) {
        expect(drawOffer(a.owned, pick, a.seenLegendary, a.rng)).toEqual(drawOffer(b.owned, pick, b.seenLegendary, b.rng));
        expect(a.rng.state).toBe(b.rng.state);
      }
    }
    expect(drawOffer([], 3, true, new RngStream(1))).not.toEqual(drawOffer([], 3, true, new RngStream(2)));
  });

  it("removes maxed stacks and preserves caller ownership and definitions", () => {
    const owned: CardId[] = ["wide-sky-volley", "piercing-thread", "piercing-thread"];
    const frozen = Object.freeze([...owned]);
    const before = JSON.stringify(CARDS);
    const rng = new RngStream(12);
    for (let sample = 0; sample < 1000; sample += 1) {
      const offer = drawOffer(frozen, 3, true, rng);
      expect(offer).not.toContain("wide-sky-volley");
      expect(offer).not.toContain("piercing-thread");
    }
    // A max-2 card with one stack remains eligible, but never repeats inside one offer.
    const others = cards.filter((card) => card.id !== "piercing-thread").flatMap((card) => Array<CardId>(card.max).fill(card.id));
    const remaining = others.filter((id) => id !== "calm-mind" && id !== "flowing-qi");
    expect(new Set(drawOffer([...remaining, "piercing-thread"], 3, true, rng))).toEqual(new Set(["piercing-thread", "calm-mind", "flowing-qi"]));
    expect(frozen).toEqual(owned);
    expect(JSON.stringify(CARDS)).toBe(before);
  });

  it.each([
    ["storm-verse", "ember-ink", "arcing-qi"],
    ["eternal-flow", "unbroken-barrier", "jade-dew"],
    ["heaven-splitting-prose", "deep-incantation", "severing-truth"],
  ] as const)("requires both roots of %s and admits it at pick 3", (duo, first, second) => {
    expect(CARDS[duo].requires).toEqual([first, second]);
    expect(CARDS[duo].minPick).toBe(3);
    const otherLegends = legendary.filter((id) => id !== duo);
    for (const roots of [[], [first], [second]] as readonly (readonly CardId[])[]) {
      const draw = drawOffer([...otherLegends, ...roots], 5, false, new RngStream(7));
      expect(draw).not.toContain(duo);
      expect(draw.events).toEqual([{ type: "card-guarantee-skipped", pick: 5, reason: "no-eligible-legendary" }]);
    }
    expect(drawOffer([...otherLegends, first, second], 2, false, new RngStream(7))).not.toContain(duo);
    // Only this legendary remains, so an upper-bound rarity roll must find it even before the guarantee.
    const topRoll = { int: (_min: number, max: number) => max };
    expect(drawOffer([...otherLegends, first, second], 3, false, topRoll)[0]).toBe(duo);
  });

  it("guarantees one eligible legendary at pick 5 while none has been seen", () => {
    const rng = new RngStream(5);
    for (let sample = 0; sample < 1000; sample += 1) {
      const offer = drawOffer([], 5, false, rng);
      expect(offer.some((id) => cardDefsFor()[id]!.rarity === "legendary")).toBe(true);
      expect(new Set(offer).size).toBe(3);
      expect(offer.events).toEqual([]);
    }
    const lowRoll = { int: (min: number) => min };
    for (const pick of [3, 4, 6]) expect(drawOffer([], pick, false, lowRoll).some((id) => cardDefsFor()[id]!.rarity === "legendary")).toBe(false);
    expect(drawOffer([], 5, true, lowRoll).some((id) => cardDefsFor()[id]!.rarity === "legendary")).toBe(false);
  });

  it("redistributes exhausted rarity weights and reports an impossible guarantee", () => {
    const owned = maxed("legendary");
    const offer = drawOffer(owned, 5, false, new RngStream(8));
    expect(offer.every((id) => cardDefsFor()[id]!.rarity !== "legendary")).toBe(true);
    expect(offer.events).toEqual([{ type: "card-guarantee-skipped", pick: 5, reason: "no-eligible-legendary" }]);
    expect(drawOffer(owned, 5, true, new RngStream(8)).events).toEqual([]);
    // With common and legendary exhausted, all three must be distinct rares.
    const rareOnly = drawOffer([...owned, ...maxed("common")], 3, true, new RngStream(8));
    expect(rareOnly.every((id) => cardDefsFor()[id]!.rarity === "rare")).toBe(true);
    expect(new Set(rareOnly).size).toBe(3);
    const counts = { common: 0, rare: 0 };
    const rng = new RngStream(9);
    for (let sample = 0; sample < 10_000; sample += 1) {
      for (const id of drawOffer(owned, 3, true, rng)) counts[cardDefsFor()[id]!.rarity as "common" | "rare"] += 1;
    }
    expect(Math.abs(counts.common / 30_000 - 600 / 920)).toBeLessThanOrEqual(0.01);
  });

  it("redistributes again when a rarity empties partway through the same offer", () => {
    const owned = [...maxed("legendary"), ...maxed("common")].filter((id) => id !== "calm-mind");
    const offer = drawOffer(owned, 3, true, { int: (min) => min });
    expect(offer[0]).toBe("calm-mind");
    expect(cardDefsFor()[offer[1]]!.rarity).toBe("rare");
    expect(cardDefsFor()[offer[2]]!.rarity).toBe("rare");
    expect(new Set(offer).size).toBe(3);
  });

  it("fails explicitly without advancing RNG when fewer than three distinct cards remain", () => {
    const rng = new RngStream(15);
    const owned = cards.flatMap((card) => Array<CardId>(card.max).fill(card.id));
    expect(() => drawOffer(owned, 6, true, rng)).toThrow("fewer than three eligible cards");
    for (const pick of [0, -1, 1.5, NaN]) expect(() => drawOffer([], pick, false, rng)).toThrow("pickIndex");
    expect(rng.state).toBe(15);
  });
});

describe("survival-only card state and heart hash compatibility", () => {
  it("seeds and hashes the dedicated RNG, ownership and counters without shifting kit streams", () => {
    const header = testHeader({ mode: "survival" });
    const world = createWorld(stage, header.seed, header);
    const heart = createWorld(stage, header.seed, { ...header, mode: "heart" });
    expect(world.cards).toEqual({ rng: new RngStream((world.seed ^ CARDS_SEED_SALT) >>> 0), owned: [], pick: 0, renewsTotal: 0, seenLegendary: false, counters: {}, seenWords: [] });
    const beforeKit = rngState(world.rng);
    expect(beforeKit).toEqual(rngState(heart.rng));
    const before = hashWorld(world);
    drawOffer(world.cards!.owned, 3, false, world.cards!.rng, cardDefsFor(world));
    expect(hashWorld(world)).not.toBe(before);
    expect(rngState(world.rng)).toEqual(beforeKit);
    let previous = hashWorld(world);
    world.cards!.owned.push("jade-dew");
    expect(hashWorld(world)).not.toBe(previous);
    previous = hashWorld(world);
    world.cards!.counters.cleanWords = 1;
    expect(hashWorld(world)).not.toBe(previous);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
  });

  it.each([undefined, "heart"] as const)("keeps cards/cardOffer absent and pre-C1 hashes at mode %s", (mode) => {
    const header = testHeader({ mode });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm);
    expect(Object.hasOwn(world, "cards")).toBe(false);
    expect(Object.hasOwn(world, "cardOffer")).toBe(false);
    expect(hashWorldHex(world)).toBe("643efb57");
    expect(hashLocalHex(local)).toBe("41985141");
    for (let tick = 0; tick < 300; tick += 1) {
      stepMatch(world, local, tick === 10 ? [{ type: "arrows", mask: 8 }] : tick === 200 ? [{ type: "arrows", mask: 0 }] : [], tick === 0 ? [{ type: "start" }] : []);
    }
    expect(Object.hasOwn(world, "cards")).toBe(false);
    expect(Object.hasOwn(world, "cardOffer")).toBe(false);
    expect(hashWorldHex(world)).toBe("168f1f6e");
    expect(hashLocalHex(local)).toBe("f6e272f8");
  });
});
